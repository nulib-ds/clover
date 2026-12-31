/*
 * PDF.js's worker, a stand-in here, as jsdom has none. The real one runs in browsers alone
 * (`e2e/specs/pdf-engine.spec.ts`).
 */
import type { PDFWorkerParameters } from "pdfjs-dist/types/src/display/api";

/** PDF.js's own code, which makes of a worker the line its documents take. */
const { create, asked } = vi.hoisted(() => {
  /** What the line answers of the worker's own asking, by name. */
  const asked = new Map<string, (data: any) => unknown>();
  const create = vi.fn(({ port }: PDFWorkerParameters) => ({
    port,
    messageHandler: {
      on: (name: string, answer: (data: any) => unknown) =>
        asked.set(name, answer),
    },
    destroy: vi.fn(),
  }));
  return { create, asked };
});
vi.mock("./pdfjs/pdfjs-display.mjs", () => ({ PDFWorker: { create } }));
vi.mock("./pdfjs/pdfjs-worker-text.mjs", () => ({ default: "the worker" }));
vi.mock("./pdfjs/pdfjs-decoders-text.mjs", () => ({ default: "decoders;" }));
vi.mock("./data", () => ({
  pdfData: vi.fn(async (name: string) => `${name}'s bytes`),
}));

class StandIn {
  onmessage: (() => void) | null = null;
  onerror: ((event: { message?: string }) => void) | null = null;
  terminate = vi.fn();
  constructor(readonly url: unknown) {
    began.push(this);
    // The page's probe says at once whether a `blob:` starts one.
    if (began.length === 1 && `${url}`.startsWith("blob:"))
      queueMicrotask(() =>
        blobs ? this.onmessage!() : this.onerror!({ message: "" }),
      );
  }
}

/** Each worker begun, a `blob:`'s probe the first. */
let began: StandIn[];
/** Whether the page lets a worker start from a `blob:`. */
let blobs: boolean;
/** The code each `blob:` holds, by its address. */
let made: Map<string, Blob>;
let warn: ReturnType<typeof vi.spyOn>;

const read = (blob: Blob) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(blob);
  });

beforeEach(() => {
  vi.resetModules();
  began = [];
  blobs = true;
  create.mockClear();
  made = new Map();
  vi.stubGlobal("Worker", StandIn);
  URL.createObjectURL = vi.fn((blob: Blob) => {
    const url = `blob:http://localhost/${made.size}`;
    made.set(url, blob);
    return url;
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

type Held = Awaited<ReturnType<typeof import("./worker").holdPdfJs>>;

const load = async (url?: unknown) => {
  const { setPdfWorkerUrl } = await import("../../core/pdf-config");
  setPdfWorkerUrl(url as string);
  return import("./worker");
};
/** The worker itself, once it is begun, the probe before it where there is one. */
const theWorker = (at: number) =>
  vi.waitFor(() => {
    expect(began[at]).toBeDefined();
    return began[at];
  });

describe("where it starts from", () => {
  it("is Clover's own code, from a blob: the page lets it start from", async () => {
    const { holdPdfJs } = await load();
    const holding = holdPdfJs();
    const worker = await theWorker(1);
    expect(await read(made.get(worker.url as string)!)).toBe("the worker");
    expect(create).not.toHaveBeenCalled();
    worker.onmessage!();
    expect((await holding).line.port).toBe(worker);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(worker.url);
    expect(warn).not.toHaveBeenCalled();
  });

  it("has PDF.js's decoders before it where WebAssembly can't run", async () => {
    vi.stubGlobal("WebAssembly", undefined);
    const { holdPdfJs, webAssemblyRuns } = await load();
    expect(webAssemblyRuns()).toBe(false);
    void holdPdfJs();
    const worker = await theWorker(1);
    expect(await read(made.get(worker.url as string)!)).toBe(
      "decoders;the worker",
    );
  });

  it("has them where the policy lets WebAssembly compile and not start, as Safari's does", async () => {
    vi.stubGlobal("WebAssembly", {
      Module: class {},
      Instance: class {
        constructor() {
          throw new Error("Refused to create a WebAssembly object");
        }
      },
    });
    const { webAssemblyRuns } = await load();
    expect(webAssemblyRuns()).toBe(false);
  });

  it("has them where the policy lets WebAssembly start once and never again, as Firefox does in a frame its page wrote", async () => {
    let started = 0;
    vi.stubGlobal("WebAssembly", {
      Module: class {},
      Instance: class {
        constructor() {
          if (started++)
            throw new Error("call to WebAssembly.Module() blocked");
        }
      },
    });
    const { webAssemblyRuns } = await load();
    expect(webAssemblyRuns()).toBe(false);
    // Asked once for the page's life, however many PDFs it opens.
    expect(webAssemblyRuns()).toBe(false);
    expect(started).toBe(2);
  });

  it("is the page's address where it gives one, with no blob:", async () => {
    const { holdPdfJs } = await load("/static/pdf-worker.js");
    const holding = holdPdfJs();
    const worker = await theWorker(0);
    expect(worker.url).toBe(`${location.origin}/static/pdf-worker.js`);
    worker.onmessage!();
    await holding;
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("leaves a blob: of the page's own for the next time it starts", async () => {
    const own = `blob:${location.origin}/the-page's`;
    const { holdPdfJs } = await load(own);
    const holding = holdPdfJs();
    const worker = await theWorker(0);
    expect(worker.url).toBe(own);
    worker.onmessage?.();
    await holding;
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  it("loads an address on another host from a blob:, told where it is", async () => {
    const { holdPdfJs } = await load("https://cdn.example.org/a/worker.js?v=1");
    void holdPdfJs();
    const worker = await theWorker(1);
    const code = (await read(made.get(worker.url as string)!)) as string;
    const scope: any = {};
    const importScripts = vi.fn();
    new Function("self", "importScripts", code)(scope, importScripts);
    expect(scope.cloverPdfWorker).toBe(
      "https://cdn.example.org/a/worker.js?v=1",
    );
    expect(importScripts).toHaveBeenCalledWith(scope.cloverPdfWorker);
  });

  it("loads its own host's from a blob: in a frame of no origin, sandboxed", async () => {
    vi.stubGlobal("origin", "null");
    const { holdPdfJs } = await load("/pdf-worker.js");
    void holdPdfJs();
    const { url } = await theWorker(1);
    expect(await read(made.get(url as string)!)).toContain(
      `"${location.origin}/pdf-worker.js"`,
    );
  });

  it("is a TrustedScriptURL as the page made it", async () => {
    const trusted = { toJSON: () => "/pdf-worker.js" };
    const { holdPdfJs } = await load(trusted);
    void holdPdfJs();
    expect((await theWorker(0)).url).toBe(trusted);
  });
});

describe("the page's one worker", () => {
  it("is every document's, and ends with the last of them", async () => {
    const { holdPdfJs } = await load("/pdf-worker.js");
    const both = [holdPdfJs(), holdPdfJs()];
    (await theWorker(0)).onmessage!();
    const [first, second] = await Promise.all(both);
    expect(began).toHaveLength(1);
    expect(second.line).toBe(first.line);

    // One closes as the next opens: it stays.
    first.letGo();
    const third = await holdPdfJs();
    second.letGo();
    expect(began[0].terminate).not.toHaveBeenCalled();
    third.letGo();
    expect(began[0].terminate).toHaveBeenCalledTimes(1);
    expect(first.line.destroy).toHaveBeenCalledTimes(1);

    // The next PDF starts another.
    const next = holdPdfJs();
    (await theWorker(1)).onmessage!();
    expect((await next).line.port).toBe(began[1]);
  });

  it.each([
    ["is given up on", ({ giveUp }: Held) => giveUp()],
    ["fails", () => began[0].onerror!({ message: "out of memory" })],
  ])("is another's for the next once it %s", async (_, end) => {
    const { holdPdfJs } = await load("/pdf-worker.js");
    const both = [holdPdfJs(), holdPdfJs()];
    (await theWorker(0)).onmessage!();
    const [first, second] = await Promise.all(both);
    end(first);
    const next = holdPdfJs();
    (await theWorker(1)).onmessage!();
    const third = await next;
    expect(third.line.port).toBe(began[1]);
    // It ends with the last that has it, and takes nothing of the other's.
    first.letGo();
    expect(began[0].terminate).not.toHaveBeenCalled();
    second.letGo();
    expect(began[0].terminate).toHaveBeenCalledTimes(1);
    const fourth = await holdPdfJs();
    expect(fourth.line).toBe(third.line);
  });

  it("is answered when it asks for a decoder of its own accord", async () => {
    const { holdPdfJs } = await load("/pdf-worker.js");
    const holding = holdPdfJs();
    (await theWorker(0)).onmessage!();
    await holding;
    await expect(
      asked.get("FetchBinaryData")!({ filename: "jbig2.wasm" }),
    ).resolves.toBe("jbig2.wasm's bytes");
  });

  it("goes where PDF.js itself can't go on", async () => {
    const { holdPdfJs } = await load("/pdf-worker.js");
    create.mockImplementationOnce(() => {
      throw new Error("no line");
    });
    const holding = holdPdfJs();
    const worker = await theWorker(0);
    worker.onmessage!();
    await expect(holding).rejects.toThrow("no line");
    expect(worker.terminate).toHaveBeenCalled();
  });
});

describe("a worker that does not start", () => {
  it("is an error where it is refused, says how to serve it, and is tried again", async () => {
    const { holdPdfJs } = await load("/pdf-worker.js");
    const refused = holdPdfJs();
    (await theWorker(0)).onerror!({ message: "" });
    await expect(refused).rejects.toThrow("refused");
    expect(began[0].terminate).toHaveBeenCalled();
    expect(warn.mock.calls[0][0]).toContain("setPdfWorkerUrl");
    expect(warn.mock.calls[0][0]).toContain("@nulib/clover/pdf-decoders.js");
    expect(warn.mock.calls[0][0]).toContain("each time you upgrade");

    const again = holdPdfJs();
    (await theWorker(1)).onmessage!();
    await expect(again).resolves.toBeDefined();
  });

  it("is one that says nothing for half a minute", async () => {
    const { holdPdfJs } = await load("/pdf-worker.js");
    vi.useFakeTimers();
    const silent = holdPdfJs();
    const rejects = expect(silent).rejects.toThrow("never started");
    await vi.advanceTimersByTimeAsync(29_999);
    expect(began[0].terminate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await rejects;
    expect(began[0].terminate).toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("is never begun where the page refuses a blob:, which the console explains", async () => {
    blobs = false;
    const { holdPdfJs } = await load();
    await expect(holdPdfJs()).rejects.toThrow("No worker starts");
    // The probe alone.
    expect(began).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("setPdfWorkerUrl");
  });
});
