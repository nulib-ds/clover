import { requestsThrough } from "./mapRequests";

const STYLE = "https://tiles.example.org/styles/liberty";
const TILE = "https://tiles.example.org/planet/14/4200/6090.pbf";

/** MapLibre's own error for a request that failed, as its loader throws it. */
class AJAXError extends Error {
  constructor(
    readonly status: number,
    readonly statusText: string,
    readonly url: string,
    readonly body: Blob,
  ) {
    super(`AJAXError: ${statusText} (${status}): ${url}`);
  }
}

/** MapLibre, as far as its requests go: the loaders registered, by their scheme. */
const mapLibre = () => {
  const loaders: Record<string, (...given: any[]) => Promise<any>> = {};
  return {
    loaders,
    addProtocol: vi.fn((scheme: string, load: (typeof loaders)[string]) => {
      loaders[scheme] = load;
    }),
    removeProtocol: vi.fn((scheme: string) => {
      delete loaders[scheme];
    }),
    AJAXError,
  };
};

/** A map's requests over a page's `fetch`, and the loader MapLibre was given for them. */
const through = (
  fetch: typeof globalThis.fetch | undefined,
  more: {
    credentials?: RequestCredentials;
    headers?: Record<string, string>;
  } = {},
) => {
  const maplibre = mapLibre();
  const requests = requestsThrough(maplibre, () => ({ ...more, fetch }));
  const [scheme] = maplibre.addProtocol.mock.calls[0];
  return {
    ...requests,
    maplibre,
    scheme,
    /** As MapLibre asks: the address the map's `transformRequest` gave it. */
    load: (url: string, asked: object = {}, abort = new AbortController()) =>
      maplibre.loaders[scheme](
        { ...asked, url: requests.transform(url)!.url },
        abort,
      ),
  };
};

describe("requestsThrough", () => {
  it("gives each address on the web a scheme of the map's own, and leaves the rest alone", () => {
    const { transform, scheme } = through(vi.fn());
    expect(scheme).toMatch(/^clover-map-\d+$/);
    expect(transform(STYLE)).toEqual({ url: `${scheme}://${STYLE}` });
    expect(transform("http://localhost:8080/tiles/1/0/0.png")).toEqual({
      url: `${scheme}://http://localhost:8080/tiles/1/0/0.png`,
    });
    // One written from the page: where the page is.
    expect(transform("/styles/own.json")).toEqual({
      url: `${scheme}://${location.origin}/styles/own.json`,
    });
    // Neither asks a server.
    expect(transform("data:application/json,{}")).toBeUndefined();
    expect(transform("blob:https://page.example.org/1234")).toBeUndefined();
  });

  it("asks for a style through the page's fetch, parsed, with what MapLibre caches by", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ version: 8 }), {
          headers: {
            "Cache-Control": "max-age=3600",
            Expires: "Thu, 10 Dec 2026 20:00:00 GMT",
          },
        }),
    );
    const { load } = through(fetch);
    const abort = new AbortController();
    await expect(load(STYLE, { type: "json" }, abort)).resolves.toEqual({
      data: { version: 8 },
      cacheControl: "max-age=3600",
      expires: "Thu, 10 Dec 2026 20:00:00 GMT",
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(STYLE, {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal: abort.signal,
    });
  });

  it("asks for tiles, glyphs and images as bytes, and for the rest as text", async () => {
    const fetch = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    const { load } = through(fetch);
    for (const type of ["arrayBuffer", "image"]) {
      const { data } = await load(TILE, {
        type,
        headers: { accept: "image/webp,*/*" },
      });
      expect(data).toBeInstanceOf(ArrayBuffer);
      expect([...new Uint8Array(data)]).toEqual([1, 2, 3]);
    }
    // The headers MapLibre set, and no `Accept` of Clover's over one it has.
    expect(fetch).toHaveBeenLastCalledWith(
      TILE,
      expect.objectContaining({ headers: { accept: "image/webp,*/*" } }),
    );
    const text = vi.fn(async () => new Response("plain"));
    await expect(
      through(text).load(TILE, { type: "string" }),
    ).resolves.toMatchObject({ data: "plain" });
    await expect(through(text).load(TILE)).resolves.toMatchObject({
      data: "plain",
    });
  });

  // A basemap's server is someone else's: what a page sends the resource's is not sent
  // to it, as MapLibre sends neither.
  it("sends a basemap's server neither the request's credentials nor its headers", async () => {
    const fetch = vi.fn(async () => new Response("{}"));
    const { load } = through(fetch, {
      credentials: "include",
      headers: { Authorization: "Bearer token" },
    });
    await load(STYLE, { type: "json" });
    expect(fetch).toHaveBeenCalledWith(STYLE, {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal: expect.any(AbortSignal),
    });
    // What MapLibre itself was told to send is sent.
    await load(STYLE, {
      type: "json",
      credentials: "include",
      cache: "reload",
    });
    expect(fetch).toHaveBeenLastCalledWith(
      STYLE,
      expect.objectContaining({ credentials: "include", cache: "reload" }),
    );
  });

  it("reads the page's request as each is asked for", async () => {
    const first = vi.fn(async () => new Response("one"));
    const second = vi.fn(async () => new Response("two"));
    let fetch = first;
    const maplibre = mapLibre();
    const { transform } = requestsThrough(maplibre, () => ({ fetch }));
    const [scheme] = maplibre.addProtocol.mock.calls[0];
    const load = () =>
      maplibre.loaders[scheme](
        { url: transform(TILE)!.url },
        new AbortController(),
      );
    await expect(load()).resolves.toMatchObject({ data: "one" });
    fetch = second;
    await expect(load()).resolves.toMatchObject({ data: "two" });
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });

  it("says an answer that is an error as MapLibre's own loader does, under the address asked for", async () => {
    const response = new Response("No such style.", {
      status: 404,
      statusText: "Not Found",
    });
    const cancel = vi.spyOn(response.body!, "cancel");
    const { load } = through(async () => response);
    const error = await load(STYLE, { type: "json" }).catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toBeInstanceOf(AJAXError);
    // Not the map's scheme: a style that never loads is told by its address (`MapView`).
    expect(error).toMatchObject({
      status: 404,
      statusText: "Not Found",
      url: STYLE,
    });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("says no answer the same way, with no status", async () => {
    const { load } = through(() =>
      Promise.reject(new TypeError("Failed to fetch")),
    );
    const error = await load(TILE, { type: "arrayBuffer" }).catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toBeInstanceOf(AJAXError);
    expect(error).toMatchObject({
      status: 0,
      statusText: "Failed to fetch",
      url: TILE,
    });
  });

  it("lets a request MapLibre aborts fail as aborted, never as an error of the map's", async () => {
    const abort = new AbortController();
    const fetch = vi.fn(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          ),
        ),
    );
    const { load } = through(fetch as unknown as typeof globalThis.fetch);
    const loading = load(TILE, { type: "arrayBuffer" }, abort);
    abort.abort();
    const error = await loading.catch((thrown: unknown) => thrown);
    expect(error).not.toBeInstanceOf(AJAXError);
    expect(error).toMatchObject({ name: "AbortError" });

    // And one aborted as its answer came: nothing of it is given.
    const late = new AbortController();
    const answered = through(async () => {
      late.abort();
      return new Response("late");
    });
    await expect(answered.load(TILE, {}, late)).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("gives each map a scheme of its own, and lets it go with the map", () => {
    const one = through(vi.fn());
    const other = through(vi.fn());
    expect(one.scheme).not.toBe(other.scheme);
    one.stop();
    expect(one.maplibre.removeProtocol).toHaveBeenCalledWith(one.scheme);
    expect(one.maplibre.loaders).toEqual({});
    expect(other.maplibre.loaders[other.scheme]).toBeDefined();
  });
});
