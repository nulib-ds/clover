import {
  type CloverRequest,
  cloverFetch,
  discardBody,
} from "../../core/request";

/** How MapLibre asks a loader for a resource (its `RequestParameters`), as far as is read. */
interface Asked {
  url: string;
  headers?: Record<string, string>;
  method?: string;
  body?: string;
  type?: "string" | "json" | "arrayBuffer" | "image";
  credentials?: RequestCredentials;
  cache?: RequestCache;
}

/** What MapLibre is given of it. */
interface Answered {
  data: unknown;
  cacheControl: string | null;
  expires: string | null;
}

/** MapLibre, as far as is used here: its protocols, and the error its own loader throws. */
interface MapLibre {
  addProtocol: (
    scheme: string,
    load: (asked: Asked, abort: AbortController) => Promise<Answered>,
  ) => void;
  removeProtocol: (scheme: string) => void;
  AJAXError: new (
    status: number,
    statusText: string,
    url: string,
    body: Blob,
  ) => Error;
}

/** Each map's scheme is its own: the next one's number. */
let made = 0;

/**
 * MapLibre's own requests, asked for through the `fetch` a page gives Clover
 * (`request.fetch`), as Clover asks for everything else: a basemap's style, its tiles,
 * sprites and glyphs, and a source's data. MapLibre asks for those itself, some of them
 * from its worker, where no `fetch` of a page's reaches. So each address on the web is
 * given a scheme of this map's own as MapLibre is about to ask for it (`transform`, the
 * map's `transformRequest`), and MapLibre hands every address with that scheme to the
 * loader registered for it (`addProtocol`), on the main thread, its worker's too.
 *
 * Only the `fetch` is the page's: a request's credentials and headers are for the
 * resource's servers, and a basemap's is someone else's, so neither is sent to it, as
 * MapLibre sends neither.
 *
 * It answers as MapLibre's own loader does: JSON parsed, tiles, glyphs and images as
 * bytes, the rest as text, with the headers MapLibre caches by. An answer that is an
 * error, or no answer, is MapLibre's `AJAXError` under the address asked for, so what
 * reads an error's address (a style that never loads, `MapView`) still does.
 */
export function requestsThrough(
  maplibre: MapLibre,
  request: () => CloverRequest | undefined,
): {
  /** The map's `transformRequest`. */
  transform: (url: string) => { url: string } | undefined;
  /** Lets the scheme go, with the map. */
  stop: () => void;
} {
  const scheme = `clover-map-${(made += 1)}`;
  const prefix = `${scheme}://`;
  maplibre.addProtocol(scheme, async (asked, abort) => {
    const url = asked.url.slice(prefix.length);
    const headers = { ...asked.headers };
    if (
      asked.type === "json" &&
      !Object.keys(headers).some((name) => name.toLowerCase() === "accept")
    )
      headers.Accept = "application/json";
    let response: Response;
    try {
      response = await cloverFetch({ fetch: request()?.fetch }, url, {
        headers,
        signal: abort.signal,
        ...(asked.method &&
          asked.method !== "GET" && { method: asked.method, body: asked.body }),
        ...(asked.credentials && { credentials: asked.credentials }),
        ...(asked.cache && { cache: asked.cache }),
      });
    } catch (error) {
      if (abort.signal.aborted) throw error;
      throw new maplibre.AJAXError(
        0,
        (error as Error | null)?.message ?? "",
        url,
        new Blob(),
      );
    }
    if (!response.ok) {
      discardBody(response);
      throw new maplibre.AJAXError(
        response.status,
        response.statusText,
        url,
        new Blob(),
      );
    }
    const data: unknown =
      asked.type === "json"
        ? await response.json()
        : asked.type === "arrayBuffer" || asked.type === "image"
          ? await response.arrayBuffer()
          : await response.text();
    // Not `throwIfAborted`, which is a version past the oldest Chrome Clover is built for.
    if (abort.signal.aborted) throw new DOMException("", "AbortError");
    return {
      data,
      cacheControl: response.headers.get("Cache-Control"),
      expires: response.headers.get("Expires"),
    };
  });
  return {
    transform: (url) => {
      let address = url;
      // One written from the page: where the page is.
      if (!/^[a-z][a-z\d+.-]*:/i.test(url)) {
        try {
          address = new URL(url, location.href).href;
        } catch {
          return undefined;
        }
      }
      // An address on the web alone: a `data:` or a `blob:` one asks no server.
      return /^https?:/i.test(address) ? { url: prefix + address } : undefined;
    },
    stop: () => maplibre.removeProtocol(scheme),
  };
}
