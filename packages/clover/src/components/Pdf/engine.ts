/*
 * PDF.js, as Clover shows a PDF with it: the one module a PDF's view imports for all of it.
 * PDF.js itself loads as a PDF is opened, its worker and its data with it, so what this adds
 * to the view's own chunk is small.
 *
 *   const { pdf, TextLayer, id } = await openPdf({ url, request, signal, onUnread, onLost });
 *   const page = await pdf.getPage(1);
 *   const viewport = page.getViewport({ scale });
 *   await page.render({ canvas, viewport, pageColors }).promise;
 *   const words = page.streamTextContent({ includeMarkedContent: true });
 *   await new TextLayer({ textContentSource: words, container, viewport }).render();
 *   page.cleanup();
 *
 * - `pdf` is PDF.js's own document (`PDFDocumentProxy`). Its pages, their structure
 *   (`getStructTree()`) and links (`getAnnotations()`), and its metadata, page labels and
 *   destinations are reached through it, by PDF.js's own API.
 * - `id` is the document's, its own on this page whatever else there has PDF.js: a prefix
 *   for the ids a view makes of the PDF's.
 * - `onUnread` hears of each picture PDF.js gave up on, which it leaves out as it paints a
 *   page, in silence, so the view can say so. A page painted again from what PDF.js kept of
 *   it says nothing again; after `page.cleanup()` it does.
 * - What PDF.js is asked for waits as long as its part of the file does (`file.ts`). Once
 *   that has been asked for in vain a few times, it is lost (`isLost()`), which `onLost`
 *   hears of, as the PDF opens too, until `again()` asks for it again, or it comes.
 * - Aborting `signal` stops the opening, and closes the document once it is open, as
 *   `close()` does. The worker ends with the page's last document.
 * - A PDF that can't be opened rejects with a `PdfError`: its `reason` says which of a few,
 *   and its `message` why, in plain English.
 *
 * The file is asked for as the page's `request` has it, in ranges where the server answers
 * them, so a long PDF's first page comes first. Where the page gives a `fetch` of its own,
 * or wants no credentials sent, the file comes whole before it shows.
 */
import type { PDFDocumentProxy, PDFPageProxy, TextLayer } from "pdfjs-dist";

import {
  type CloverRequest,
  type CloverRequestError,
  isCorsError,
} from "../../core/request";
import { pdfData } from "./data";
import { pdfFile } from "./file";
import { type Display, holdPdfJs, warnOf, webAssemblyRuns } from "./worker";

export type { PDFDocumentProxy, PDFPageProxy };

/** What kept a PDF from opening. */
export type PdfFailure =
  /** The file's server answered, without the headers that let this page read it. */
  | "cors"
  /** The file's server answered with an error. One that doesn't answer is waited for. */
  | "request"
  /** What came is not a PDF, or is too damaged to read. */
  | "format"
  /** The PDF asks for a password. */
  | "password"
  /** PDF.js did not start: it did not load, or the page's policy refuses its worker. */
  | "engine";

export class PdfError extends Error {
  constructor(
    readonly reason: PdfFailure,
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "PdfError";
  }
}

/** A picture PDF.js gave up on: its page, from 0, and its size, 0 where it has none. */
export interface UnreadPicture {
  pageIndex: number;
  width: number;
  height: number;
}

export interface PdfRequest {
  /** The PDF's address, `http:` or `https:`. */
  url: string;
  request?: CloverRequest;
  signal?: AbortSignal;
  onUnread?: (picture: UnreadPicture) => void;
  /** Part of the file is lost, as `isLost` says. */
  onLost?: () => void;
}

export interface OpenPdf {
  pdf: PDFDocumentProxy;
  TextLayer: typeof TextLayer;
  id: string;
  /** Part of the file that is waited for doesn't come, though it was asked for again. */
  isLost: () => boolean;
  /** Asks again for what is lost. */
  again: () => void;
  close: () => Promise<void>;
}

/** The most pixels a canvas holds in every browser: iOS's limit, past which one is blank. */
const CANVAS_MOST = 16_777_216;
/** The most in one of a PDF's pictures: past any scan, short of what fills the memory. */
const PICTURE_MOST = 2 ** 30;
/** The most pages: past any PDF, short of what fills the memory, each having a place. */
const PAGES_MOST = 100_000;
/** How long a document has to close before its worker is given up on. */
const CLOSING = 5_000;

export async function openPdf(wanted: PdfRequest): Promise<OpenPdf> {
  const { url, request, signal, onUnread, onLost = () => {} } = wanted;
  if (signal?.aborted) throw signal.reason;
  const asking = new AbortController();
  const file = pdfFile({ url, request, signal: asking.signal, onLost });
  /** How to let go of each thing the document has taken, in the order it took them. */
  const held: (() => unknown)[] = [() => asking.abort()];
  let closing: Promise<void> | undefined;
  const close = () =>
    (closing ??= (async () => {
      while (held.length) await held.pop()!();
    })());
  /** Let go of when the document closes: at once where the opening was stopped meanwhile. */
  const hold = (letGo: () => unknown) => {
    if (closing) {
      void letGo();
      throw signal!.reason;
    }
    held.push(letGo);
  };

  const open = async () => {
    // Asked for as PDF.js starts, and awaited once it runs: a failure before then is heard.
    const whole =
      request?.fetch || request?.credentials === "omit"
        ? file.whole()
        : undefined;
    whole?.catch(() => {});

    const { display, line, stuck, giveUp, letGo } = await holdPdfJs().catch(
      (error) => {
        throw new PdfError("engine", "PDF.js could not start.", error);
      },
    );
    hold(letGo);
    const from = whole ? { data: await whole } : { url: file.url };
    if (closing) throw signal!.reason;

    const task = display.getDocument({
      ...from,
      docBaseUrl: url,
      worker: line,
      verbosity: 0,
      useWasm: webAssemblyRuns(),
      useWorkerFetch: false,
      BinaryDataFactory: CloverData,
      CanvasFactory:
        typeof OffscreenCanvas === "undefined"
          ? checkedCanvases(display.DOMCanvasFactory)
          : undefined,
      canvasMaxAreaInBytes: CANVAS_MOST * 4,
      maxImageSize: PICTURE_MOST,
      // A font the PDF does not carry is the system's nearest; XFA forms are not shown.
      useSystemFonts: true,
      enableXfa: false,
    });
    const { port } = line;
    const hear = ({ data }: MessageEvent) => {
      const picture = data?.cloverUnread;
      if (picture?.docId === task.docId) onUnread?.(picture);
    };
    port.addEventListener("message", hear);
    hold(() => {
      port.removeEventListener("message", hear);
      return within(CLOSING, task.destroy(), giveUp);
    });
    const pdf = await Promise.race([task.promise, stuck]);
    if (!pdf) {
      // The PDF before it never let the worker go: it is opened on another.
      void close();
      return openPdf(wanted);
    }
    if (pdf.numPages > PAGES_MOST)
      throw new Error(`It says that it has ${pdf.numPages} pages.`);
    const { TextLayer } = display;
    const { isLost, again } = file;
    return { pdf, TextLayer, id: task.docId, isLost, again, close };
  };

  return new Promise((resolve, reject) => {
    signal?.addEventListener(
      "abort",
      () => {
        reject(signal.reason);
        void close();
      },
      { once: true },
    );
    open().then(resolve, (error) => {
      void close();
      reject(signal?.aborted ? error : why(error, file.refusal()));
    });
  });
}

/** PDF.js's way to ask for its data, and Clover's to answer it. */
class CloverData {
  fetch({ filename }: { filename: string }) {
    return pdfData(filename);
  }
}

/**
 * PDF.js's canvases for a browser without OffscreenCanvas (Firefox before 105, Safari
 * before 16.4), where its worker can't bring a large picture down to size, so the page gets
 * it whole. One past what every browser holds is tried with a pixel: where that does not
 * take, the page fails to paint, which the view can say, where it would have come out blank.
 */
const checkedCanvases = (Canvases: Display["DOMCanvasFactory"]) =>
  class extends Canvases {
    create(width: number, height: number) {
      const made = super.create(width, height);
      if (width * height <= CANVAS_MOST) return made;
      const context: CanvasRenderingContext2D = made.context;
      context.fillRect(0, 0, 1, 1);
      const [, , , painted] = context.getImageData(0, 0, 1, 1).data;
      if (!painted)
        throw new Error(`A canvas of ${width} by ${height} stays blank here`);
      context.clearRect(0, 0, 1, 1);
      return made;
    }
  };

/** Settles with the wait, or without it once the time is up, which it says. */
const within = (time: number, wait: Promise<unknown>, isUp: () => void) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      isUp();
      resolve();
    }, time);
    wait
      .catch(() => {})
      .then(() => {
        clearTimeout(timer);
        resolve();
      });
  });

/** What kept a PDF from opening: its server, or what PDF.js's error says, by its name. */
function why(error: any, refusal?: CloverRequestError): PdfError {
  if (error instanceof PdfError) return error;
  if (refusal)
    return new PdfError(
      isCorsError(refusal) ? "cors" : "request",
      refusal.message,
      refusal,
    );
  if (error?.name === "PasswordException")
    return new PdfError("password", "The PDF asks for a password.", error);
  // A page that serves the worker itself, and has not copied it again.
  if (/ does not match the Worker version /.test(error?.message)) {
    warnOf(
      "PDF.js's worker is not of the installed version of @nulib/clover",
      error,
    );
    return new PdfError(
      "engine",
      "PDF.js's worker is of another version.",
      error,
    );
  }
  return new PdfError(
    "format",
    "The file is no PDF that PDF.js can read.",
    error,
  );
}
