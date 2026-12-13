import type {
  HlsConfig,
  LoaderCallbacks,
  LoaderConfiguration,
  LoaderContext,
  RetryConfig,
} from "hls.js";

import type { CloverRequest } from "../../../core/request";
import { streamLoader } from "./streamLoader";

const PLAYLIST = "https://streams.example.org/video/master.m3u8";
const SEGMENT = "https://streams.example.org/video/segment-1.ts";
const TRIES_ONCE_MORE: RetryConfig = {
  maxNumRetry: 1,
  retryDelayMs: 100,
  maxRetryDelayMs: 1_000,
};

/** How hls.js asks a loader to load: how long to wait, and whether to try again. */
const config = (
  retries: {
    errorRetry?: RetryConfig | null;
    timeoutRetry?: RetryConfig | null;
  } = {},
): LoaderConfiguration => ({
  loadPolicy: {
    maxTimeToFirstByteMs: 1_000,
    maxLoadTimeMs: 5_000,
    timeoutRetry: null,
    errorRetry: null,
    ...retries,
  },
  maxRetry: 0,
  timeout: 5_000,
  retryDelay: 0,
  maxRetryDelay: 0,
});

/** What hls.js hears of a load. */
const hears = () => ({
  onSuccess: vi.fn(),
  onError: vi.fn(),
  onTimeout: vi.fn(),
  onAbort: vi.fn(),
  onProgress: vi.fn(),
});

const asked = (
  url: string,
  responseType = "text",
  more: Partial<LoaderContext> = {},
): LoaderContext => ({ url, responseType, ...more });

/** A loader as hls.js makes one, over a page's request. */
const loaderOver = (request: CloverRequest | undefined) =>
  new (streamLoader(() => request))({} as HlsConfig);

const loads = (
  loader: ReturnType<typeof loaderOver>,
  context: LoaderContext,
  retries?: Parameters<typeof config>[0],
) => {
  const heard = hears();
  loader.load(
    context,
    config(retries),
    heard as LoaderCallbacks<LoaderContext>,
  );
  return heard;
};

/** A request that is answered only when its test says, and fails as it is aborted. */
const pending = () => {
  let answer!: (response: Response) => void;
  let signal: AbortSignal | undefined;
  const fetch = vi.fn(
    (_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        answer = resolve;
        signal = init?.signal ?? undefined;
        signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
      }),
  );
  return {
    fetch: fetch as unknown as typeof globalThis.fetch,
    asks: fetch,
    answer: (response: Response) => answer(response),
    signal: () => signal,
  };
};

afterEach(() => vi.useRealTimers());

describe("streamLoader", () => {
  it("asks for a playlist through the page's fetch, with the request's credentials and headers", async () => {
    const response = new Response("#EXTM3U\n", { headers: { age: "3" } });
    const fetch = vi.fn(async () => response);
    const loader = loaderOver({
      fetch,
      credentials: "include",
      headers: { Authorization: "Bearer token" },
    });
    const context = asked(PLAYLIST, "text", {
      headers: { "CMCD-Object": "m" },
    });
    const heard = loads(loader, context);
    await vi.waitFor(() => expect(heard.onSuccess).toHaveBeenCalled());

    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(PLAYLIST, {
      credentials: "include",
      headers: { "CMCD-Object": "m", Authorization: "Bearer token" },
      signal: expect.any(AbortSignal),
    });
    // The answer names no address, as one a page's `fetch` makes may not: the one asked.
    expect(heard.onSuccess).toHaveBeenCalledWith(
      { url: PLAYLIST, data: "#EXTM3U\n", code: 200 },
      loader.stats,
      context,
      response,
    );
    expect(heard.onProgress).toHaveBeenCalledWith(
      loader.stats,
      context,
      "#EXTM3U\n",
      response,
    );
    expect(heard.onProgress.mock.invocationCallOrder[0]).toBeLessThan(
      heard.onSuccess.mock.invocationCallOrder[0],
    );
    expect(heard.onError).not.toHaveBeenCalled();
    const { stats } = loader;
    expect(stats.loaded).toBe(8);
    expect(stats.total).toBe(8);
    expect(stats.aborted).toBe(false);
    expect(stats.loading.start).toBeGreaterThan(0);
    expect(stats.loading.first).toBeGreaterThanOrEqual(stats.loading.start);
    expect(stats.loading.end).toBeGreaterThanOrEqual(stats.loading.first);
    expect(loader.getResponseHeader?.("age")).toBe("3");
    expect(loader.getCacheAge?.()).toBe(3);
    expect(loader.getResponseHeader?.("etag")).toBeNull();
  });

  it("gives the address an answer names, as a redirect's is the one a playlist's own addresses start from", async () => {
    const response = new Response("#EXTM3U\n");
    Object.defineProperty(response, "url", {
      value: "https://cdn.example.org/video/master.m3u8",
    });
    const loader = loaderOver({ fetch: async () => response });
    const heard = loads(loader, asked(PLAYLIST));
    await vi.waitFor(() => expect(heard.onSuccess).toHaveBeenCalled());
    expect(heard.onSuccess.mock.calls[0][0]).toMatchObject({
      url: "https://cdn.example.org/video/master.m3u8",
    });
  });

  it("asks for a segment as bytes, and for a part of a file by its range", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5]);
    const fetch = vi.fn(async () => new Response(bytes, { status: 206 }));
    const loader = loaderOver({ fetch });
    const context = asked(SEGMENT, "arraybuffer", {
      rangeStart: 100,
      rangeEnd: 105,
    });
    const heard = loads(loader, context);
    await vi.waitFor(() => expect(heard.onSuccess).toHaveBeenCalled());

    // hls.js's range ends past its last byte; a request's ends on it.
    expect(fetch).toHaveBeenCalledWith(SEGMENT, {
      credentials: "same-origin",
      headers: { Range: "bytes=100-104" },
      signal: expect.any(AbortSignal),
    });
    const [{ data, code }] = heard.onSuccess.mock.calls[0];
    expect(data).toBeInstanceOf(ArrayBuffer);
    expect([...new Uint8Array(data)]).toEqual([1, 2, 3, 4, 5]);
    expect(code).toBe(206);
    expect(loader.stats.total).toBe(5);
  });

  it("says how much of a segment has come as it comes, as hls.js's own loader does", async () => {
    // A segment in two pieces, the second when the test says.
    let rest!: () => void;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        rest = () => {
          controller.enqueue(new Uint8Array([4, 5]));
          controller.close();
        };
      },
    });
    const fetch = vi.fn(async () => new Response(body));
    const loader = loaderOver({ fetch });
    const heard = loads(loader, asked(SEGMENT, "arraybuffer"));

    // hls.js reads this count while a segment loads, to tell one that comes slowly.
    await vi.waitFor(() => expect(loader.stats.loaded).toBe(3));
    expect(loader.stats.loading.first).toBeGreaterThan(0);
    expect(loader.stats.loading.end).toBe(0);
    expect(heard.onSuccess).not.toHaveBeenCalled();

    rest();
    await vi.waitFor(() => expect(heard.onSuccess).toHaveBeenCalled());
    const [{ data }] = heard.onSuccess.mock.calls[0];
    expect([...new Uint8Array(data)]).toEqual([1, 2, 3, 4, 5]);
    expect(loader.stats.loaded).toBe(5);
    expect(loader.stats.total).toBe(5);
  });

  it("counts nothing of an answer that goes on coming after its request was let go", async () => {
    // An answer a page's own `fetch` made, which hears nothing of the request's signal.
    let rest!: () => void;
    const letGo = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        rest = () => controller.enqueue(new Uint8Array([4, 5]));
      },
      cancel: letGo,
    });
    const fetch = vi.fn(async () => new Response(body));
    const loader = loaderOver({ fetch });
    const heard = loads(loader, asked(SEGMENT, "arraybuffer"));
    await vi.waitFor(() => expect(loader.stats.loaded).toBe(3));

    loader.abort();
    rest();
    await vi.waitFor(() => expect(letGo).toHaveBeenCalled());
    expect(loader.stats.loaded).toBe(3);
    expect(heard.onSuccess).not.toHaveBeenCalled();
    expect(heard.onError).not.toHaveBeenCalled();
  });

  it("reads a segment whole where its answer has no body to read a piece at a time", async () => {
    const response = {
      ok: true,
      status: 200,
      statusText: "",
      url: "",
      headers: new Headers(),
      body: null,
      arrayBuffer: async () => new Uint8Array([7, 8]).buffer,
    } as unknown as Response;
    const loader = loaderOver({ fetch: vi.fn(async () => response) });
    const heard = loads(loader, asked(SEGMENT, "arraybuffer"));
    await vi.waitFor(() => expect(heard.onSuccess).toHaveBeenCalled());
    const [{ data, url }] = heard.onSuccess.mock.calls[0];
    expect([...new Uint8Array(data)]).toEqual([7, 8]);
    expect(url).toBe(SEGMENT);
    expect(loader.stats.loaded).toBe(2);
  });

  it("asks through the browser's own fetch where the page's request has none by then", async () => {
    const own = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("#EXTM3U\n"));
    const heard = loads(loaderOver(undefined), asked(PLAYLIST));
    await vi.waitFor(() => expect(heard.onSuccess).toHaveBeenCalled());
    expect(own).toHaveBeenCalledWith(PLAYLIST, expect.anything());
    own.mockRestore();
  });

  it("reads the page's request as each load begins", async () => {
    let request: CloverRequest = { headers: { Authorization: "Bearer one" } };
    const fetch = vi.fn(async () => new Response("#EXTM3U\n"));
    const Loader = streamLoader(() => ({ ...request, fetch }));
    for (const token of ["one", "two"]) {
      request = { headers: { Authorization: `Bearer ${token}` } };
      const heard = hears();
      new Loader({} as HlsConfig).load(
        asked(PLAYLIST),
        config(),
        heard as LoaderCallbacks<LoaderContext>,
      );
      await vi.waitFor(() => expect(heard.onSuccess).toHaveBeenCalled());
      expect(fetch).toHaveBeenLastCalledWith(
        PLAYLIST,
        expect.objectContaining({
          headers: { Authorization: `Bearer ${token}` },
        }),
      );
    }
  });

  it("says an answer that is an error, its body let go, and does not try a 4xx again", async () => {
    const response = new Response("No such stream.", {
      status: 404,
      statusText: "Not Found",
    });
    const cancel = vi.spyOn(response.body!, "cancel");
    const fetch = vi.fn(async () => response);
    const loader = loaderOver({ fetch });
    const context = asked(PLAYLIST);
    const heard = loads(loader, context, { errorRetry: TRIES_ONCE_MORE });
    await vi.waitFor(() => expect(heard.onError).toHaveBeenCalled());

    expect(heard.onError).toHaveBeenCalledWith(
      { code: 404, text: "Not Found" },
      context,
      response,
      loader.stats,
    );
    expect(cancel).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
    expect(heard.onSuccess).not.toHaveBeenCalled();
    expect(loader.stats.loading.end).toBe(0);
  });

  it("says no answer as a request reads it, with no status", async () => {
    const loader = loaderOver({
      fetch: () => Promise.reject(new TypeError("Failed to fetch")),
    });
    const context = asked(SEGMENT, "arraybuffer");
    const heard = loads(loader, context, { errorRetry: TRIES_ONCE_MORE });
    await vi.waitFor(() => expect(heard.onError).toHaveBeenCalled());
    // Not tried again while the browser is online: CORS, most likely.
    expect(heard.onError).toHaveBeenCalledWith(
      { code: 0, text: "Failed to fetch" },
      context,
      null,
      loader.stats,
    );
  });

  it("tries again as the load's policy says, after a server's error", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(new Response("#EXTM3U\n"));
    const loader = loaderOver({ fetch });
    const heard = loads(loader, asked(PLAYLIST), {
      errorRetry: TRIES_ONCE_MORE,
    });
    await vi.advanceTimersByTimeAsync(99);
    expect(fetch).toHaveBeenCalledOnce();
    expect(heard.onError).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(heard.onSuccess).toHaveBeenCalledOnce();
    expect(heard.onError).not.toHaveBeenCalled();
    expect(loader.stats.retry).toBe(1);
    expect(loader.stats.aborted).toBe(false);
  });

  it("says the error once its tries are spent, each a little longer after the last", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => new Response("", { status: 500 }));
    const loader = loaderOver({ fetch });
    const heard = loads(loader, asked(PLAYLIST), {
      errorRetry: { ...TRIES_ONCE_MORE, maxNumRetry: 2 },
    });
    await vi.advanceTimersByTimeAsync(100);
    expect(fetch).toHaveBeenCalledTimes(2);
    // The second wait is twice the first.
    await vi.advanceTimersByTimeAsync(199);
    expect(fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(heard.onError).toHaveBeenCalledOnce();
    expect(heard.onError.mock.calls[0][0]).toEqual({ code: 500, text: "" });
    expect(loader.stats.retry).toBe(2);
  });

  it("leaves whether to try again to the policy's own rule, where it has one", async () => {
    const shouldRetry = vi.fn(() => false);
    const fetch = vi.fn(async () => new Response("", { status: 503 }));
    const loader = loaderOver({ fetch });
    const heard = loads(loader, asked(PLAYLIST), {
      errorRetry: { ...TRIES_ONCE_MORE, shouldRetry },
    });
    await vi.waitFor(() => expect(heard.onError).toHaveBeenCalled());
    expect(fetch).toHaveBeenCalledOnce();
    expect(shouldRetry).toHaveBeenCalledWith(
      expect.objectContaining({ maxNumRetry: 1 }),
      0,
      false,
      { url: PLAYLIST, data: undefined, code: 503 },
      true,
    );
  });

  it("says a load that did not begin in time, its request let go", async () => {
    vi.useFakeTimers();
    const { fetch, signal } = pending();
    const loader = loaderOver({ fetch });
    const context = asked(SEGMENT, "arraybuffer");
    const heard = loads(loader, context);
    await vi.advanceTimersByTimeAsync(999);
    expect(heard.onTimeout).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(heard.onTimeout).toHaveBeenCalledWith(loader.stats, context, null);
    expect(signal()?.aborted).toBe(true);
    expect(loader.stats.aborted).toBe(true);
    // The request it let go fails, and nothing more is said of it.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(heard.onTimeout).toHaveBeenCalledOnce();
    expect(heard.onError).not.toHaveBeenCalled();
  });

  it("tries a load that did not come in time again, as its policy says", async () => {
    vi.useFakeTimers();
    const first = pending();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementationOnce(first.fetch)
      .mockResolvedValueOnce(new Response("#EXTM3U\n"));
    const loader = loaderOver({ fetch });
    const heard = loads(loader, asked(PLAYLIST), {
      timeoutRetry: TRIES_ONCE_MORE,
    });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(first.signal()?.aborted).toBe(true);
    expect(heard.onTimeout).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(heard.onSuccess).toHaveBeenCalledOnce();
    expect(heard.onTimeout).not.toHaveBeenCalled();
    expect(heard.onError).not.toHaveBeenCalled();
  });

  it("says a load that began and did not end in time", async () => {
    vi.useFakeTimers();
    // An answer whose body never comes.
    const response = {
      ok: true,
      status: 200,
      url: SEGMENT,
      headers: new Headers(),
      arrayBuffer: () => new Promise<ArrayBuffer>(() => undefined),
    } as unknown as Response;
    const loader = loaderOver({ fetch: async () => response });
    const context = asked(SEGMENT, "arraybuffer");
    const heard = loads(loader, context);
    // Longer than an answer may take to begin: it began. All of it has the time left
    // of the whole load's, which the test's own clock has a moment of already.
    await vi.advanceTimersByTimeAsync(4_900);
    expect(heard.onTimeout).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(heard.onTimeout).toHaveBeenCalledWith(
      loader.stats,
      context,
      response,
    );
    expect(heard.onSuccess).not.toHaveBeenCalled();
  });

  it("lets a request go as hls.js aborts it, and says nothing more of it", async () => {
    const { fetch, answer, signal } = pending();
    const loader = loaderOver({ fetch });
    const context = asked(SEGMENT, "arraybuffer");
    const heard = loads(loader, context);
    loader.abort();
    expect(heard.onAbort).toHaveBeenCalledWith(loader.stats, context, null);
    expect(signal()?.aborted).toBe(true);
    expect(loader.stats.aborted).toBe(true);

    answer(new Response(new Uint8Array([1])));
    await new Promise((done) => setTimeout(done, 20));
    expect(heard.onSuccess).not.toHaveBeenCalled();
    expect(heard.onError).not.toHaveBeenCalled();
    expect(heard.onTimeout).not.toHaveBeenCalled();
  });

  it("says nothing once it is destroyed, not even that it was aborted", async () => {
    const { fetch, signal } = pending();
    const loader = loaderOver({ fetch });
    const heard = loads(loader, asked(PLAYLIST));
    loader.destroy();
    expect(signal()?.aborted).toBe(true);
    expect(loader.context).toBeNull();
    await new Promise((done) => setTimeout(done, 20));
    for (const said of Object.values(heard))
      expect(said).not.toHaveBeenCalled();
  });

  it("loads once, as hls.js's own loaders do", async () => {
    const loader = loaderOver({ fetch: async () => new Response("#EXTM3U\n") });
    const heard = loads(loader, asked(PLAYLIST));
    await vi.waitFor(() => expect(heard.onSuccess).toHaveBeenCalled());
    expect(() => loads(loader, asked(PLAYLIST))).toThrow(
      "Loader can only be used once.",
    );
  });
});
