/*
 * Opening a PDF and closing it, PDF.js and its worker stood in for: neither runs in jsdom.
 * Both run in browsers, over real PDFs, in `e2e/specs/pdf-engine.spec.ts`.
 */
import { type PdfRequest, openPdf } from "./engine";
import { holdPdfJs } from "./worker";

/** What PDF.js was asked to open, and each one's end, a test's to give. */
const { asked, tasks, port, letGo, giveUp, pdfJs } = vi.hoisted(() => {
  const asked: Record<string, any>[] = [];
  const tasks: {
    docId: string;
    promise: Promise<unknown>;
    destroy: ReturnType<typeof vi.fn>;
    open: (pdf: unknown) => void;
    fail: (error: unknown) => void;
  }[] = [];
  const port = new EventTarget();
  const letGo = vi.fn();
  const giveUp = vi.fn();
  const stuck = new Promise<void>(() => {});
  const display = {
    TextLayer: class {},
    DOMCanvasFactory: class {
      create(width: number, height: number) {
        return {
          canvas: { width, height },
          context: contextOf(width * height),
        };
      }
    },
    getDocument(source: Record<string, any>) {
      let open!: (pdf: unknown) => void;
      let fail!: (error: unknown) => void;
      const promise = new Promise((resolve, reject) => {
        open = resolve;
        fail = reject;
      });
      const docId = `abc_d${tasks.length}`;
      const destroy = vi.fn(async () => {});
      asked.push(source);
      tasks.push({ docId, promise, destroy, open, fail });
      return tasks.at(-1);
    },
  };
  return {
    asked,
    tasks,
    port,
    letGo,
    giveUp,
    pdfJs: { display, line: { port }, stuck, giveUp, letGo },
  };
});

vi.mock("./worker", async (original) => ({
  ...(await original<typeof import("./worker")>()),
  holdPdfJs: vi.fn(async () => pdfJs),
  webAssemblyRuns: () => true,
}));

/** A canvas of a browser that holds 16,777,216 pixels, as iOS does: past it, blank. */
function contextOf(pixels: number) {
  return {
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    getImageData: () => ({ data: [0, 0, 0, pixels > 16_777_216 ? 0 : 255] }),
  };
}

const URL_ = "https://example.org/report.pdf";
/** PDF.js's errors reach a page by their names. */
const named = (name: string, more = {}) =>
  Object.assign(new Error(name), { name, ...more });

/** Asks for the file as PDF.js does, and fails as it does where that fails. */
async function askFor(
  source: Record<string, any>,
  task: (typeof tasks)[number],
) {
  const headers = { get: () => null };
  await source.url
    .cloverFetch(headers, new AbortController())
    .catch(() => task.fail(named("UnknownErrorException")));
}

/** Opens one, once PDF.js has been asked for it. */
async function opening(request: Partial<PdfRequest> = {}) {
  const at = tasks.length;
  const opened = openPdf({ url: URL_, ...request });
  // A test looks at how it ends, later.
  opened.catch(() => {});
  await vi.waitFor(() => expect(tasks[at]).toBeDefined());
  return { opened, task: tasks[at], source: asked[at] };
}

beforeEach(() => {
  // A test that asks for a file says what answers it.
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("no server"))),
  );
  asked.length = tasks.length = 0;
  letGo.mockClear();
  giveUp.mockClear();
  vi.mocked(holdPdfJs).mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("a PDF opened", () => {
  it("is PDF.js's document, its TextLayer and an id of its own", async () => {
    const { opened, task, source } = await opening();
    const pdf = { numPages: 3 };
    task.open(pdf);
    const { id, ...open } = await opened;
    expect(open.pdf).toBe(pdf);
    expect(open.TextLayer).toBeTypeOf("function");
    expect(id).toBe(task.docId);
    // On Clover's one worker, with nothing PDF.js would load from an address.
    expect(source.worker.port).toBe(port);
    expect(source).toMatchObject({
      docBaseUrl: URL_,
      enableXfa: false,
      useSystemFonts: true,
      useWorkerFetch: false,
      useWasm: true,
      verbosity: 0,
    });
    for (const address of ["cMapUrl", "standardFontDataUrl", "wasmUrl"])
      expect(source).not.toHaveProperty(address);
  });

  it("is asked for by PDF.js, with the page's headers and cookies", async () => {
    const fetched = vi.fn(async () => new Response("%PDF-"));
    vi.stubGlobal("fetch", fetched);
    const headers = { Authorization: "Bearer test" };
    const { source, task } = await opening({
      request: { credentials: "include", headers },
    });
    expect(source.url.href).toBe(URL_);
    expect(source).not.toHaveProperty("data");
    expect(fetched).not.toHaveBeenCalled();
    await askFor(source, task);
    expect(fetched).toHaveBeenCalledWith(
      URL_,
      expect.objectContaining({
        credentials: "include",
        headers: expect.objectContaining(headers),
      }),
    );
  });

  it("says what of its file is lost, and asks for it again", async () => {
    vi.useFakeTimers();
    const onLost = vi.fn();
    const { opened, source, task } = await opening({ onLost });
    void askFor(source, task);
    // Once asked why it failed.
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(onLost).toHaveBeenCalledTimes(1);
    task.open({});
    const { again } = await opened;
    vi.mocked(fetch).mockResolvedValueOnce(new Response("%PDF-"));
    const times = vi.mocked(fetch).mock.calls.length;
    again();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(times + 1);
  });

  it.each([
    ["by the page's own fetch", (fetch: any) => ({ fetch }), "same-origin"],
    [
      "with no credentials, where the page wants none sent",
      (fetch: any) => {
        vi.stubGlobal("fetch", fetch);
        return { credentials: "omit" as const };
      },
      "omit",
    ],
  ])("is asked for %s", async (_, requestWith, credentials) => {
    const fetched = vi.fn(async () => new Response("%PDF-"));
    const { source, task } = await opening({ request: requestWith(fetched) });
    // By PDF.js, which shows a page before the whole of it has come.
    expect(source).not.toHaveProperty("data");
    expect(fetched).not.toHaveBeenCalled();
    await askFor(source, task);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched).toHaveBeenCalledWith(
      URL_,
      expect.objectContaining({ credentials }),
    );
  });

  it("says which pictures PDF.js gave up on, of its own alone", async () => {
    const onUnread = vi.fn();
    const { opened, task } = await opening({ onUnread });
    task.open({});
    const { close } = await opened;
    const say = (docId: string) =>
      port.dispatchEvent(
        new MessageEvent("message", {
          data: { cloverUnread: { docId, pageIndex: 2, width: 9, height: 4 } },
        }),
      );
    say(task.docId);
    say("abc_another");
    // PDF.js's own messages go by.
    port.dispatchEvent(new MessageEvent("message", { data: { action: "x" } }));
    expect(onUnread).toHaveBeenCalledTimes(1);
    expect(onUnread).toHaveBeenCalledWith(
      expect.objectContaining({ pageIndex: 2, width: 9, height: 4 }),
    );
    await close();
    say(task.docId);
    expect(onUnread).toHaveBeenCalledTimes(1);
  });

  it("is given its data by Clover, from no address", async () => {
    const { source } = await opening();
    const data = new source.BinaryDataFactory({});
    // The stand-in for PDF.js's data, which jsdom's tests leave out.
    await expect(data.fetch({ filename: "78-H.bcmap" })).rejects.toThrow(
      "not in this build",
    );
  });

  it("fails to paint what a browser would leave blank, where PDF.js can't tell", async () => {
    const { CanvasFactory } = (await opening()).source;
    const canvases = new CanvasFactory({});
    expect(canvases.create(4096, 4096).canvas.width).toBe(4096);
    expect(() => canvases.create(4097, 4096)).toThrow("4097 by 4096");
    // With OffscreenCanvas its worker brings such a picture down to size.
    vi.stubGlobal("OffscreenCanvas", class {});
    expect((await opening()).source.CanvasFactory).toBeUndefined();
  });
});

describe("a PDF closed", () => {
  it("lets go of its document, then of the worker, once", async () => {
    const { opened, task } = await opening();
    task.open({});
    const { close } = await opened;
    let destroyed!: () => void;
    task.destroy.mockReturnValue(
      new Promise<void>((done) => (destroyed = done)),
    );
    const closing = close();
    expect(task.destroy).toHaveBeenCalledTimes(1);
    expect(letGo).not.toHaveBeenCalled();
    destroyed();
    await closing;
    await close();
    expect(task.destroy).toHaveBeenCalledTimes(1);
    expect(letGo).toHaveBeenCalledTimes(1);
  });

  it("lets go of the worker where the document never answers", async () => {
    const { opened, task } = await opening();
    task.open({});
    const { close } = await opened;
    task.destroy.mockReturnValue(new Promise(() => {}));
    vi.useFakeTimers();
    void close();
    await vi.advanceTimersByTimeAsync(4_999);
    expect(letGo).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(letGo).toHaveBeenCalledTimes(1);
    // The next PDF starts another.
    expect(giveUp).toHaveBeenCalledTimes(1);
  });

  it("is what its signal does, once it is open", async () => {
    const stop = new AbortController();
    const { opened, task } = await opening({ signal: stop.signal });
    task.open({});
    await opened;
    stop.abort();
    expect(task.destroy).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(letGo).toHaveBeenCalledTimes(1));
  });
});

describe("an opening stopped", () => {
  it("never begins where it was stopped already", async () => {
    await expect(
      openPdf({ url: URL_, signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(holdPdfJs).not.toHaveBeenCalled();
  });

  it("asks PDF.js for nothing, and lets go of the worker as it comes", async () => {
    let started!: () => void;
    vi.mocked(holdPdfJs).mockReturnValueOnce(
      new Promise<any>((resolve) => {
        started = () => resolve(pdfJs);
      }),
    );
    const stop = new AbortController();
    const opened = openPdf({ url: URL_, signal: stop.signal });
    stop.abort();
    await expect(opened).rejects.toMatchObject({ name: "AbortError" });
    expect(letGo).not.toHaveBeenCalled();
    started();
    await vi.waitFor(() => expect(letGo).toHaveBeenCalledTimes(1));
    expect(tasks).toHaveLength(0);
  });

  it("stops the file too, where the page fetches it", async () => {
    let signal!: AbortSignal;
    const fetch: any = vi.fn((_, init) => {
      signal = init.signal;
      return new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason)),
      );
    });
    const stop = new AbortController();
    const { opened, source, task } = await opening({
      request: { fetch },
      signal: stop.signal,
    });
    void askFor(source, task);
    expect(signal.aborted).toBe(false);
    stop.abort();
    await expect(opened).rejects.toMatchObject({ name: "AbortError" });
    expect(signal.aborted).toBe(true);
    expect(task.destroy).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(letGo).toHaveBeenCalledTimes(1));
  });

  it("closes the document PDF.js is opening", async () => {
    const stop = new AbortController();
    const { opened, task } = await opening({ signal: stop.signal });
    stop.abort();
    await expect(opened).rejects.toMatchObject({ name: "AbortError" });
    expect(task.destroy).toHaveBeenCalledTimes(1);
    // PDF.js's own end to it is no one's error.
    task.fail(named("AbortException"));
    await vi.waitFor(() => expect(letGo).toHaveBeenCalledTimes(1));
  });
});

it("opens on another worker, where the one it was given has stopped answering", async () => {
  let isStuck!: () => void;
  const stuck = new Promise<void>((resolve) => (isStuck = resolve));
  vi.mocked(holdPdfJs).mockResolvedValueOnce({ ...pdfJs, stuck } as never);
  const { opened, task } = await opening();
  task.destroy.mockReturnValue(new Promise(() => {}));
  isStuck();
  await vi.waitFor(() => expect(tasks).toHaveLength(2));
  expect(task.destroy).toHaveBeenCalledTimes(1);
  const pdf = {};
  tasks[1].open(pdf);
  expect((await opened).pdf).toBe(pdf);
  expect(tasks[1].destroy).not.toHaveBeenCalled();
});

describe("a PDF that can't be opened says why", () => {
  it.each([
    ["password", named("PasswordException"), "password"],
    ["format", named("InvalidPDFException"), "no PDF"],
  ])("%s", async (reason, error, message) => {
    const { opened, task } = await opening();
    task.fail(error);
    await expect(opened).rejects.toMatchObject({ name: "PdfError", reason });
    await expect(opened).rejects.toThrow(message);
    // It takes nothing with it.
    await vi.waitFor(() => expect(letGo).toHaveBeenCalledTimes(1));
    expect(task.destroy).toHaveBeenCalledTimes(1);
  });

  it("cors, where the server answers a page it lets read nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_, { mode }) => {
        if (mode === "no-cors") return new Response();
        throw new TypeError("Failed to fetch");
      }),
    );
    const { opened, source, task } = await opening();
    await askFor(source, task);
    await expect(opened).rejects.toMatchObject({ reason: "cors" });
    await expect(opened).rejects.toThrow("CORS");
  });

  it("request, where the server answers with an error", async () => {
    const fetched = vi.fn(async () => new Response("", { status: 404 }));
    vi.stubGlobal("fetch", fetched);
    const { opened, source, task } = await opening();
    await askFor(source, task);
    await expect(opened).rejects.toMatchObject({ reason: "request" });
    await expect(opened).rejects.toThrow(`${URL_} answered 404`);
    // At once: it isn't asked for again to know.
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it("format, where the file came and PDF.js still failed", async () => {
    const { opened, task } = await opening();
    task.fail(named("UnknownErrorException"));
    await expect(opened).rejects.toMatchObject({ reason: "format" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("request, where the page's own fetch is answered with an error", async () => {
    const fetch: any = vi.fn(async () => new Response("", { status: 403 }));
    const { opened, source, task } = await opening({ request: { fetch } });
    await askFor(source, task);
    await expect(opened).rejects.toMatchObject({ reason: "request" });
    await expect(opened).rejects.toThrow(`${URL_} answered 403`);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(letGo).toHaveBeenCalledTimes(1));
  });

  it("format, where it says that it has more pages than any PDF does", async () => {
    const { opened, task } = await opening();
    task.open({ numPages: 100_000_000 });
    await expect(opened).rejects.toMatchObject({ reason: "format" });
    await vi.waitFor(() => expect(letGo).toHaveBeenCalledTimes(1));
  });

  it("engine, where the worker's file is an earlier version's, which the console explains", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { opened, task } = await opening();
    const error = named("UnknownErrorException", {
      message:
        'The API version "6.5.438" does not match the Worker version "6.4.0".',
    });
    task.fail(error);
    await expect(opened).rejects.toMatchObject({
      reason: "engine",
      cause: error,
    });
    expect(warn.mock.calls).toEqual([
      [expect.stringContaining("setPdfWorkerUrl"), error],
    ]);
    expect(warn.mock.calls[0][0]).toContain("version");
    expect(warn.mock.calls[0][0]).toContain(
      "Copy both again each time you upgrade Clover.",
    );
    warn.mockRestore();
  });

  it("engine, where the worker can't start, and the file is never asked for", async () => {
    const fetch: any = vi.fn();
    const refused = new Error("refused");
    vi.mocked(holdPdfJs).mockRejectedValueOnce(refused);
    const opened = openPdf({ url: URL_, request: { fetch } });
    await expect(opened).rejects.toMatchObject({
      reason: "engine",
      cause: refused,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
