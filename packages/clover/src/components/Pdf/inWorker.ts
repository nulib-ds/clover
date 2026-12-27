/*
 * What Clover adds to PDF.js's worker. `build/pdfjs.mjs` compiles this into it, first, so
 * the methods below are there before any of PDF.js runs, and puts calls to `decoder` and
 * the `unread` pair where PDF.js's own code has something else. No page loads it.
 */
import * as missing from "./missing";

/** What the worker's own scope holds besides: `lib.dom` describes a page's. */
interface WorkerScope {
  /** Where this worker is served from, where it was started from a `blob:` that loads it. */
  cloverPdfWorker?: string;
  /** The JavaScript decoders, by PDF.js's names for their files, once they have loaded. */
  cloverPdfDecoders?: Record<string, Decoder>;
  location: { href: string };
  importScripts(url: unknown): void;
  postMessage(message: unknown): void;
  trustedTypes?: {
    createPolicy(
      name: string,
      rules: { createScriptURL(url: string): string },
    ): { createScriptURL(url: string): unknown };
  };
}
/** A decoder, given what it calls back, gives what WebAssembly's instance would. */
type Decoder = (imports: unknown) => unknown;

const scope = globalThis as unknown as WorkerScope;

/** `helper(this, …)` as a method. */
const method = (helper: (self: any, ...rest: any[]) => unknown) =>
  function (this: unknown, ...rest: unknown[]) {
    return helper(this, ...rest);
  };

/**
 * Gives this scope each method the browser lacks, not enumerable, as its own are: PDF.js
 * stops at a property its loops over an object or a list would meet. One the browser has
 * is left alone.
 */
const GIVEN: [object, string, (...rest: any[]) => unknown][] = [
  [Promise, "withResolvers", missing.withResolvers],
  [Promise, "try", missing.promiseTry],
  [URL, "parse", missing.parseUrl],
  [Map.prototype, "getOrInsert", method(missing.getOrInsert)],
  [Map.prototype, "getOrInsertComputed", method(missing.getOrInsertComputed)],
  [
    WeakMap.prototype,
    "getOrInsertComputed",
    method(missing.getOrInsertComputed),
  ],
  [Math, "sumPrecise", missing.sumPrecise],
  [Uint8Array.prototype, "toHex", method(missing.toHex)],
  [
    ArrayBuffer.prototype,
    "transferToFixedLength",
    method(missing.transferToFixedLength),
  ],
];
for (const [target, name, value] of GIVEN)
  if (!(name in target))
    Object.defineProperty(target, name, {
      value,
      configurable: true,
      writable: true,
    });

/**
 * A document closed as PDF.js reads it leaves promises refused that nothing in PDF.js
 * hears, dozens of them on a slow line, each an error in the page's console. (Firefox
 * says so all the same.)
 */
addEventListener("unhandledrejection", (event) => {
  if (/^Worker was terminated/.test(event.reason?.message))
    event.preventDefault();
});

/** The decoders' address, beside this worker's: `…/pdf-worker.js`, `…/pdf-decoders.js`. */
export const decodersUrl = (worker: string) =>
  worker.replace(/^([^?#]*)worker([^/?#]*)(?=[?#]|$)/, "$1decoders$2");

let policy: { createScriptURL(url: string): unknown } | undefined;

/** Loads the decoders' file, by an address of a type where the page's policy asks for one. */
function loadDecoders(url: string) {
  try {
    policy ??= scope.trustedTypes?.createPolicy("clover", {
      createScriptURL: (address) => address,
    });
  } catch {
    // The page keeps the name from it: the address as it is.
  }
  scope.importScripts(policy?.createScriptURL(url) ?? url);
}

/**
 * One of PDF.js's decoders in JavaScript, by its name for the file, where WebAssembly can't
 * run (Safari before 16.4, or a page whose policy refuses it): for scans in black and
 * white, and for JPEG 2000. From this scope's globals, where the page sent them with this
 * worker (`worker.ts`), else from the file beside this one, by its own address, so no
 * page's policy needs `script-src blob:`. PDF.js would `import()` it, which no worker that
 * is a classic script can in every browser.
 */
export async function decoder(file: string): Promise<Decoder> {
  if (!scope.cloverPdfDecoders) {
    const worker = scope.cloverPdfWorker ?? scope.location.href;
    const url = decodersUrl(worker);
    try {
      // Its own address again would start this worker inside itself.
      if (url === worker) throw new Error(`No decoders beside ${worker}`);
      loadDecoders(url);
    } catch (error) {
      console.warn(
        "Clover: some pictures in a PDF need PDF.js's decoders in JavaScript, which could not be loaded. Serve @nulib/clover/pdf-decoders.js beside pdf-worker.js, each by its own name and both from one version of Clover.",
      );
      throw error;
    }
  }
  return scope.cloverPdfDecoders![file];
}

/** What of PDF.js's reader of a page this reads. */
interface Evaluator {
  pageIndex: number;
  /** `g_` and the document's id. */
  idFactory: { getDocId(): string };
}

/** Tells the page of a picture PDF.js gave up on, which it would leave out in silence. */
export function unread(evaluator: Evaluator, width: unknown, height: unknown) {
  scope.postMessage({
    cloverUnread: {
      docId: evaluator.idFactory.getDocId().slice(2),
      pageIndex: evaluator.pageIndex,
      width: Number(width) || 0,
      height: Number(height) || 0,
    },
  });
}

/** One of PDF.js's dictionaries, as far as this reads one. */
interface Dict {
  get(key: string, other?: string): any;
}

/**
 * The same of an object PDF.js left out for an error, where it is a picture: a mask that
 * could not be read, as a scan in black and white often is.
 */
export function unreadObject(
  evaluator: Evaluator,
  objects: Dict,
  name: string,
) {
  let dict: Dict | undefined;
  try {
    dict = objects.get(name)?.dict;
    if (dict?.get("Subtype")?.name !== "Image") return;
  } catch {
    // What could not be read at all says nothing of what it was.
    return;
  }
  unread(evaluator, dict.get("W", "Width"), dict.get("H", "Height"));
}
