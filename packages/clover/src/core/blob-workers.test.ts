/*
 * A strict Content Security Policy refuses a worker from a `blob:` URL (`worker-src`), or
 * from a string at all (Trusted Types): the page is asked first, once, of a worker of
 * nothing.
 */
const workers = (start: (worker: Record<string, any>) => void) =>
  vi.stubGlobal(
    "Worker",
    class {
      terminate = vi.fn();
      constructor() {
        queueMicrotask(() => start(this as Record<string, any>));
      }
    },
  );

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.resetModules();
  URL.createObjectURL = vi.fn(() => "blob:probe");
  URL.revokeObjectURL = vi.fn();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("blobWorkersAllowed", () => {
  it("is yes where the worker starts, asked once for the page", async () => {
    workers((worker) => worker.onmessage());
    const { blobWorkersAllowed } = await import("./blob-workers");
    await expect(blobWorkersAllowed("the map's")).resolves.toBe(true);
    await expect(blobWorkersAllowed("a PDF's")).resolves.toBe(true);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:probe");
    expect(warn).not.toHaveBeenCalled();
  });

  it("is no where the page refuses it, each that asks saying so once", async () => {
    workers((worker) => worker.onerror());
    const { blobWorkersAllowed } = await import("./blob-workers");
    await expect(blobWorkersAllowed("the map's")).resolves.toBe(false);
    await expect(blobWorkersAllowed("the map's")).resolves.toBe(false);
    await expect(blobWorkersAllowed("a PDF's")).resolves.toBe(false);
    expect(warn.mock.calls).toEqual([["the map's"], ["a PDF's"]]);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("is no where half a minute brings no answer, and asked again", async () => {
    vi.useFakeTimers();
    let ended: Record<string, any> | undefined;
    workers((worker) => (ended = worker));
    const { blobWorkersAllowed } = await import("./blob-workers");
    const asking = blobWorkersAllowed("a PDF's");
    await vi.advanceTimersByTimeAsync(29_999);
    expect(ended!.terminate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expect(asking).resolves.toBe(false);
    expect(ended!.terminate).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:probe");
    expect(warn.mock.calls).toEqual([["a PDF's"]]);

    workers((worker) => worker.onmessage());
    await expect(blobWorkersAllowed("a PDF's")).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is no where Trusted Types refuse a worker from a string", async () => {
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          throw new TypeError("This document requires 'TrustedScriptURL'");
        }
      },
    );
    const { blobWorkersAllowed } = await import("./blob-workers");
    await expect(blobWorkersAllowed("the map's")).resolves.toBe(false);
  });
});
