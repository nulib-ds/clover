import { blobWorkersAllowed } from "../../core/blob-workers";
import { getPdfWorkerUrl } from "../../core/pdf-config";
import { pdfData } from "./data";
import { ownWorker } from "./ownWorker";

export type Display = typeof import("./pdfjs/pdfjs-display.mjs");

/** How long a worker has to say that it runs, its file on a slow line. */
const WAIT = 30_000;

/** What a page can do where the worker does not start. */
const SERVE =
  "Serve @nulib/clover/pdf-worker.js and @nulib/clover/pdf-decoders.js from your site, side by side and by those names, allow it in the page's Content Security Policy (worker-src), and name the first with setPdfWorkerUrl, as a TrustedScriptURL where the page asks for Trusted Types. Copy both again each time you upgrade Clover.";

/** Tells the page's author why no PDF is shown. */
export const warnOf = (what: string, error: unknown) =>
  console.warn(`Clover: ${what}, so no PDF is shown. ${SERVE}`, error);

/** The smallest module of WebAssembly with SIMD, as PDF.js's image decoders are. */
const SIMD = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8,
  0, 65, 0, 253, 15, 253, 98, 11,
]);

let runs: boolean | undefined;

/**
 * Whether WebAssembly runs here: not in Safari before 16.4, nor where the page's Content
 * Security Policy refuses it (no `'wasm-unsafe-eval'`). Asked once, by starting a module of
 * nothing, as Safari's policy lets one compile and refuses only its start, so PDF.js never
 * tries it, and never loads it, for each picture. Started twice, as in a frame that has its
 * policy from the page that wrote it, Firefox lets the first through, and none after it.
 */
export function webAssemblyRuns(): boolean {
  if (runs === undefined) {
    const start = () => new WebAssembly.Instance(new WebAssembly.Module(SIMD));
    try {
      start();
      runs = !!start();
    } catch {
      runs = false;
    }
  }
  return runs;
}

/** Code for a worker, at a `blob:` address, where the page's policy lets one start there. */
async function blobUrl(code: readonly string[]): Promise<string> {
  const allowed = await blobWorkersAllowed(
    `Clover: this page's Content Security Policy refuses a worker from a blob: URL, as PDF.js's needs one here. ${SERVE}`,
  );
  if (!allowed) throw new Error("No worker starts from a blob: URL here.");
  return URL.createObjectURL(new Blob([...code], { type: "text/javascript" }));
}

/**
 * What the worker starts from: the address the page gives (`setPdfWorkerUrl()`), else
 * Clover's own copy (`ownWorker.ts`), its address or its code. A browser starts no worker
 * from an address of another origin, as a CDN's is, or its own host's to a sandboxed frame
 * (`self.origin`; `location`'s is its host's there still): code that loads it does, told the
 * address, to find the decoders beside it (`inWorker.ts`).
 */
async function source() {
  const from = getPdfWorkerUrl() ?? (await ownWorker(!webAssemblyRuns()));
  if (typeof from !== "string") return from;
  const { href, origin } = new URL(from, document.baseURI);
  return origin === self.origin
    ? href
    : [
        `self.cloverPdfWorker=${JSON.stringify(href)};importScripts(self.cloverPdfWorker)`,
      ];
}

/** A worker, once it has said that it runs. Refused, or silent too long, it is put away. */
async function start(): Promise<Worker> {
  const from = await source();
  const made = Array.isArray(from) ? await blobUrl(from) : undefined;
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<Worker>((resolve, reject) => {
      // A TrustedScriptURL goes as it is: `lib.dom` does not know a Worker takes one.
      const started = (worker = new Worker((made ?? from) as string));
      started.onmessage = () => resolve(started);
      started.onerror = ({ message }) =>
        reject(new Error(message || "Its worker was refused."));
      timer = setTimeout(
        () => reject(new Error("Its worker never started.")),
        WAIT,
      );
    });
  } catch (error) {
    worker?.terminate();
    warnOf("PDF.js's worker did not start", error);
    throw error;
  } finally {
    clearTimeout(timer);
    if (worker) worker.onmessage = worker.onerror = null;
    if (made) URL.revokeObjectURL(made);
  }
}

/** PDF.js as the page runs it: its own code, and its line to the page's one worker. */
interface PdfJs {
  display: Display;
  line: InstanceType<Display["PDFWorker"]>;
}

/** PDF.js running, how many documents have it, and whether its worker stopped answering. */
let shared: ReturnType<typeof share> | null = null;

function share() {
  let isStuck!: () => void;
  const stuck = new Promise<void>((resolve) => (isStuck = resolve));
  return { users: 0, started: startPdfJs(), stuck, isStuck };
}

async function startPdfJs(): Promise<PdfJs> {
  const loading = import("./pdfjs/pdfjs-display.mjs");
  // Awaited once the worker runs: a failure before then is not left unheard.
  loading.catch(() => {});
  const port = await start();
  try {
    const display = await loading;
    const line = display.PDFWorker.create({ port, verbosity: 0 });
    // The decoders are one for every document, so the worker asks for them on its own.
    line.messageHandler.on(
      "FetchBinaryData",
      ({ filename }: { filename: string }) => pdfData(filename),
    );
    return { display, line };
  } catch (error) {
    port.terminate();
    throw error;
  }
}

/**
 * PDF.js for a document, on the page's one worker, which starts for the first document and
 * ends once the last lets it go, so a move from one PDF to the next keeps it. Never on the
 * page's own thread, where PDF.js would hold everything up: a worker that does not start is
 * an error, and the next PDF tries again. One that fails later, or is given up on, is the
 * documents' that have it, and ends with them: the next PDF starts another.
 */
export async function holdPdfJs() {
  const mine = (shared ??= share());
  mine.users += 1;
  const leave = () => {
    if (shared === mine) shared = null;
  };
  const { display, line } = await mine.started.catch((error) => {
    leave();
    throw error;
  });
  const { port } = line;
  port.onerror = leave;
  return {
    display,
    line,
    /** Settles once a document has given up on the worker, which answers no other either. */
    stuck: mine.stuck,
    giveUp() {
      leave();
      mine.isStuck();
    },
    letGo() {
      mine.users -= 1;
      if (mine.users) return;
      leave();
      line.destroy();
      port.terminate();
    },
  };
}
