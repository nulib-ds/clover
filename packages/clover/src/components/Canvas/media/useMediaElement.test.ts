import { renderHook, waitFor } from "@testing-library/react";

import type { MediaPlacement } from "../layout";
import { hls, sendHlsError } from "../testing/hls";
import {
  STREAM_FAILED,
  streamFailed,
  useMediaElement,
} from "./useMediaElement";

vi.mock("hls.js", () => import("../testing/hls"));

const media = (src: string, format?: string): MediaPlacement => ({
  id: src,
  kind: "video",
  src,
  format,
  placement: { x: 0, y: 0, width: 1920, height: 1080 },
  captions: [],
});

const STREAM = "https://example.org/stream/master.m3u8";

beforeAll(() => {
  // jsdom has no media pipeline.
  Object.defineProperty(HTMLMediaElement.prototype, "load", {
    configurable: true,
    value: () => undefined,
  });
});

beforeEach(() => {
  vi.clearAllMocks();
  hls.supported = true;
});

afterEach(() => vi.restoreAllMocks());

describe("useMediaElement", () => {
  it("plays HLS through hls.js, even where the browser claims native HLS", async () => {
    // Chromium answers "maybe" for HLS now; that no longer means Safari.
    vi.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue(
      "maybe",
    );
    const { result } = renderHook(() =>
      useMediaElement(media(STREAM, "application/x-mpegURL"), {}),
    );
    await waitFor(() => expect(hls.attachMedia).toHaveBeenCalled());
    expect(hls.loadSource).toHaveBeenCalledWith(STREAM);
    expect(hls.attachMedia).toHaveBeenCalledWith(result.current);
    expect(result.current?.getAttribute("src")).toBeNull();
  });

  /*
   * A stream plays through Media Source Extensions, so the element fires no `error` of
   * its own when its playlist answers 401, 403 or 404, or CORS refuses it: hls.js gives
   * up, and the element is told, and marked, from then on.
   */
  it("says at the element when hls.js gives up on its stream, and nothing of what it recovers from", async () => {
    const { result } = renderHook(() => useMediaElement(media(STREAM), {}));
    await waitFor(() => expect(hls.attachMedia).toHaveBeenCalled());
    // Heard from before the playlist is asked for.
    expect(hls.on).toHaveBeenCalledWith("hlsError", expect.any(Function));
    expect(hls.on.mock.invocationCallOrder[0]).toBeLessThan(
      hls.loadSource.mock.invocationCallOrder[0],
    );
    const video = result.current!;
    const sent = vi.fn();
    video.addEventListener(STREAM_FAILED, sent);

    // A segment it may try again, or find in another rendition: hls.js's own.
    sendHlsError({ fatal: false, details: "fragLoadError" });
    expect(sent).not.toHaveBeenCalled();
    expect(streamFailed(video)).toBe(false);

    sendHlsError({ fatal: true, details: "manifestLoadError" });
    expect(sent).toHaveBeenCalledTimes(1);
    expect(streamFailed(video)).toBe(true);
  });

  it("starts another source on another element, which nothing has failed", async () => {
    const { result, rerender } = renderHook(
      ({ src }) => useMediaElement(media(src), {}),
      { initialProps: { src: STREAM } },
    );
    await waitFor(() => expect(hls.attachMedia).toHaveBeenCalled());
    const failed = result.current!;
    sendHlsError({ fatal: true, details: "manifestLoadError" });
    expect(streamFailed(failed)).toBe(true);

    rerender({ src: "https://example.org/stream/other.m3u8" });
    await waitFor(() => expect(hls.attachMedia).toHaveBeenCalledTimes(2));
    expect(hls.destroy).toHaveBeenCalledTimes(1);
    expect(result.current).not.toBe(failed);
    expect(streamFailed(result.current!)).toBe(false);
  });

  it("asks for a stream through the page's fetch, where its request has one", async () => {
    const page = vi.fn(async () => new Response("#EXTM3U\n"));
    renderHook(() =>
      useMediaElement(media(STREAM), {
        request: { fetch: page, headers: { Authorization: "Bearer token" } },
      }),
    );
    await waitFor(() => expect(hls.attachMedia).toHaveBeenCalled());
    // hls.js's own loader asks by XMLHttpRequest, which no `fetch` of a page's sees.
    expect(hls.made).toHaveBeenCalledWith({ loader: expect.any(Function) });
    const [[{ loader: Loader }]] = hls.made.mock.calls;
    const loaded = vi.fn();
    new Loader({}).load(
      { url: STREAM, responseType: "text" },
      { loadPolicy: { maxLoadTimeMs: 5_000 } },
      { onSuccess: loaded, onError: vi.fn(), onTimeout: vi.fn() },
    );
    await waitFor(() => expect(loaded).toHaveBeenCalled());
    expect(page).toHaveBeenCalledWith(
      STREAM,
      expect.objectContaining({
        headers: { Authorization: "Bearer token" },
      }),
    );
  });

  it("asks for one by hls.js's own loader, with the request's credentials and headers, where it has none", async () => {
    renderHook(() =>
      useMediaElement(media(STREAM), {
        request: {
          credentials: "include",
          headers: { Authorization: "Bearer token" },
        },
      }),
    );
    await waitFor(() => expect(hls.attachMedia).toHaveBeenCalled());
    expect(hls.made).toHaveBeenCalledWith({ xhrSetup: expect.any(Function) });
    const [[{ xhrSetup }]] = hls.made.mock.calls;
    const xhr = { withCredentials: false, setRequestHeader: vi.fn() };
    xhrSetup(xhr);
    expect(xhr.withCredentials).toBe(true);
    expect(xhr.setRequestHeader).toHaveBeenCalledWith(
      "Authorization",
      "Bearer token",
    );
  });

  it("falls back to native HLS where hls.js cannot run", async () => {
    hls.supported = false;
    const { result } = renderHook(() => useMediaElement(media(STREAM), {}));
    await waitFor(() =>
      expect(result.current?.getAttribute("src")).toBe(STREAM),
    );
    expect(hls.attachMedia).not.toHaveBeenCalled();
  });

  it("plays other video directly, without loading hls.js", async () => {
    const { result } = renderHook(() =>
      useMediaElement(media("https://example.org/film.mp4", "video/mp4"), {}),
    );
    expect(result.current?.getAttribute("src")).toBe(
      "https://example.org/film.mp4",
    );
    await Promise.resolve();
    expect(hls.loadSource).not.toHaveBeenCalled();
  });

  it("makes every caption track hidden, its cues live for Clover to draw", async () => {
    // jsdom has no text tracks: a list that fires `change` as a browser's does.
    const tracks = Object.assign(new EventTarget(), {
      items: [{ mode: "disabled" }, { mode: "disabled" }] as Array<{
        mode: string;
      }>,
    });
    const iterable = new Proxy(tracks, {
      get: (target, key) =>
        key === Symbol.iterator
          ? () => target.items[Symbol.iterator]()
          : key === "length"
            ? target.items.length
            : typeof key === "string" && /^\d+$/.test(key)
              ? target.items[Number(key)]
              : ((target as any)[key]?.bind?.(target) ?? (target as any)[key]),
    });
    vi.spyOn(HTMLMediaElement.prototype, "textTracks", "get").mockReturnValue(
      iterable as unknown as TextTrackList,
    );
    renderHook(() =>
      useMediaElement(media("https://example.org/film.mp4", "video/mp4"), {}),
    );
    await waitFor(() =>
      expect(tracks.items.map((t) => t.mode)).toEqual(["hidden", "hidden"]),
    );
    // What shows from then on is `useCaptionTracks`' to keep.
  });

  it("asks for no CORS: the browser shows the element itself", () => {
    const { result } = renderHook(() =>
      useMediaElement(media("https://example.org/film.mp4", "video/mp4"), {}),
    );
    expect(result.current?.crossOrigin).toBeNull();
  });

  it("is no stop of its own: the viewport is the recording's (Firefox tabs to any video)", () => {
    const { result } = renderHook(() =>
      useMediaElement(media("https://example.org/film.mp4", "video/mp4"), {}),
    );
    expect(result.current?.tabIndex).toBe(-1);
  });

  it("names each caption track in the reader's language, of its kind, for the system player's menu", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("WEBVTT\n"));
    const { result } = renderHook(() =>
      useMediaElement(
        {
          ...media("https://example.org/film.mp4", "video/mp4"),
          captions: [
            {
              id: "https://example.org/film.vtt",
              label: { en: ["Captions"], it: ["Sottotitoli"] },
              language: "it",
              kind: "subtitles",
            },
          ],
        },
        { language: "it" },
      ),
    );
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(result.current?.querySelector("track")?.label).toBe("Sottotitoli");
    expect(result.current?.querySelector("track")?.kind).toBe("subtitles");
  });
});
