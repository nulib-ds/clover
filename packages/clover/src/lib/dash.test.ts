import { isDash, playsDash } from "./dash";

describe("isDash", () => {
  it("knows an MPD by its path, its query and fragment set aside", () => {
    expect(isDash("https://example.org/vod/film.mp4/manifest.mpd")).toBe(true);
    expect(isDash("https://example.org/manifest.MPD?token=abc#t=10")).toBe(
      true,
    );
    expect(isDash("https://example.org/film.mp4?as=manifest.mpd")).toBe(false);
    expect(isDash("https://example.org/master.m3u8")).toBe(false);
  });

  it("knows one by DASH's MIME type, as Europeana writes a stream's format", () => {
    expect(isDash("https://example.org/stream", "application/dash+xml")).toBe(
      true,
    );
    expect(
      isDash(
        "https://example.org/stream",
        "Application/DASH+XML; charset=utf-8",
      ),
    ).toBe(true);
    expect(isDash("https://example.org/film.mp4", "video/mp4")).toBe(false);
    expect(isDash(undefined, undefined)).toBe(false);
  });
});

describe("playsDash", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("plays where Media Source Extensions are, or Safari's managed ones alone", () => {
    vi.stubGlobal("MediaSource", undefined);
    vi.stubGlobal("ManagedMediaSource", undefined);
    expect(playsDash()).toBe(false);
    vi.stubGlobal("MediaSource", { isTypeSupported: () => true });
    expect(playsDash()).toBe(true);
    vi.stubGlobal("MediaSource", undefined);
    vi.stubGlobal("ManagedMediaSource", { isTypeSupported: () => true });
    expect(playsDash()).toBe(true);
  });
});
