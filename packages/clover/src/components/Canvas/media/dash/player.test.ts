import {
  box,
  ccData,
  initSegment,
  mediaSegment,
  nalSample,
  sei,
  wvttSample,
} from "../../../../fixtures/mp4";
import type { TextCue } from "./cues";
import { type DashOptions, playDash } from "./player";

/*
 * Media Source Extensions as far as Clover's DASH player drives them: jsdom has none. A
 * segment's bytes here carry the times it covers (`segment`, or `timed` before an MP4
 * one), which the fake buffer keeps as buffered, moved by its `timestampOffset`; an
 * initialization segment carries none.
 */

const ADDRESS = "https://example.org/stream/video.mpd";
const AT = "https://example.org/stream/";

/** A segment of `size` bytes covering `start` to `end` of its media's own time. */
const segment = (start: number, end: number, size = 64) => {
  const bytes = new ArrayBuffer(Math.max(size, 16));
  new Float64Array(bytes, 0, 2).set([start, end]);
  return bytes;
};

/** An MP4 media segment, after a box that says to the fake buffer what it covers. */
const timed = (start: number, end: number, media: Uint8Array) =>
  buffer(
    new Uint8Array([
      ...box("free", new Uint8Array(new Float64Array([start, end]).buffer)),
      ...media,
    ]),
  );

/** Bytes as a file's answer gives them. */
const buffer = (bytes: Uint8Array) => bytes.slice().buffer as ArrayBuffer;

class FakeSourceBuffer extends EventTarget {
  updating = false;
  timestampOffset = 0;
  ranges: Array<[number, number]> = [];
  appended: number[] = [];
  /** The bytes of each append, as the buffer was given them. */
  given: Uint8Array[] = [];
  changeType = vi.fn((type: string) => {
    this.type = type;
  });
  constructor(public type: string) {
    super();
  }
  get buffered() {
    const ranges = this.ranges;
    return {
      length: ranges.length,
      start: (k: number) => ranges[k][0],
      end: (k: number) => ranges[k][1],
    } as TimeRanges;
  }
  private later(change: () => void) {
    if (this.updating) throw new DOMException("busy", "InvalidStateError");
    this.updating = true;
    setTimeout(() => {
      change();
      this.updating = false;
      this.dispatchEvent(new Event("updateend"));
    });
  }
  appendBuffer(bytes: ArrayBuffer) {
    this.appended.push(bytes.byteLength);
    this.given.push(new Uint8Array(bytes.slice(0)));
    this.later(() => {
      const type =
        bytes.byteLength >= 8
          ? String.fromCharCode(...new Uint8Array(bytes, 4, 4))
          : "";
      if (bytes.byteLength < 16 || type === "ftyp") return;
      const [start, end] = new Float64Array(bytes, type === "free" ? 8 : 0, 2);
      this.ranges = merge([
        ...this.ranges,
        [start + this.timestampOffset, end + this.timestampOffset],
      ]);
    });
  }
  remove(from: number, to: number) {
    this.later(() => {
      this.ranges = this.ranges.flatMap(
        ([start, end]): Array<[number, number]> =>
          end <= from || start >= to
            ? [[start, end]]
            : [
                ...(start < from ? [[start, from] as [number, number]] : []),
                ...(end > to ? [[to, end] as [number, number]] : []),
              ],
      );
    });
  }
}

const merge = (ranges: Array<[number, number]>) =>
  ranges
    .sort((a, b) => a[0] - b[0])
    .reduce<Array<[number, number]>>((all, [start, end]) => {
      const last = all[all.length - 1];
      if (last && start <= last[1] + 1e-6) last[1] = Math.max(last[1], end);
      else all.push([start, end]);
      return all;
    }, []);

const sources: FakeMediaSource[] = [];

class FakeMediaSource extends EventTarget {
  static supported = (type: string) => !type.includes("unplayable");
  static isTypeSupported = (type: string) => FakeMediaSource.supported(type);
  readyState: ReadyState = "closed";
  duration = NaN;
  sourceBuffers: FakeSourceBuffer[] = [];
  endOfStream = vi.fn(() => {
    this.readyState = "ended";
  });
  constructor() {
    super();
    sources.push(this);
  }
  addSourceBuffer(type: string) {
    const buffer = new FakeSourceBuffer(type);
    this.sourceBuffers.push(buffer);
    return buffer;
  }
}

/** A page's `fetch` answering from `files`, by address, else 404. */
function site(
  files: Record<
    string,
    string | ArrayBuffer | ((init?: RequestInit) => Response)
  >,
) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const file = files[url];
    if (typeof file === "function") return file(init);
    return file === undefined
      ? new Response("Not found", { status: 404 })
      : new Response(file);
  });
}

const FIXTURE = `<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT6S">
  <Period>
    <AdaptationSet contentType="video" mimeType="video/mp4">
      <SegmentTemplate timescale="1000" duration="2000" startNumber="0" initialization="init.mp4" media="part-$Number$.m4s"/>
      <Representation id="video" codecs="vp09.00.10.08" bandwidth="61840" width="160" height="120"/>
    </AdaptationSet>
  </Period>
</MPD>`;

const FILES = {
  [ADDRESS]: FIXTURE,
  [`${AT}init.mp4`]: new ArrayBuffer(8),
  [`${AT}part-0.m4s`]: segment(0, 2),
  [`${AT}part-1.m4s`]: segment(2, 4),
  [`${AT}part-2.m4s`]: segment(4, 6),
};

let video: HTMLVideoElement;

function play(
  page: ReturnType<typeof site>,
  options: Partial<DashOptions> = {},
) {
  const failed = vi.fn();
  const captions = vi.fn();
  // Each cue as a track keeps it: its times and its text, as the element's reader makes it.
  const cues = vi.fn((track: TextTrack, given: TextCue[]) =>
    given.map(
      ({ id, start, end, raw }) =>
        ({
          id,
          startTime: start,
          endTime: end,
          text: raw,
          track,
        }) as unknown as TextTrackCue,
    ),
  );
  const player = playDash(video, ADDRESS, {
    request: () => ({ fetch: page }),
    captions,
    cues,
    failed,
    ...options,
  });
  return { player, failed, captions, cues };
}

/** The addresses asked for, in order. */
const asked = (page: ReturnType<typeof site>) =>
  page.mock.calls.map(([url]) => url.replace(AT, ""));

/** Time passing, each reader the player loads when it needs it loaded meanwhile. */
async function pass(ms: number) {
  for (let at = 0; at < ms; at += 250) {
    await vi.advanceTimersByTimeAsync(Math.min(250, ms - at));
    await vi.dynamicImportSettled();
  }
}

/** The element's text tracks, as the player makes them, and a choice of one as `useCaptionTracks` makes it. */
function withTracks() {
  const tracks = Object.assign(new EventTarget(), {
    items: [] as Array<{
      kind: string;
      label: string;
      language: string;
      mode: string;
    }>,
  });
  vi.spyOn(HTMLMediaElement.prototype, "textTracks", "get").mockReturnValue(
    tracks as unknown as TextTrackList,
  );
  video.addTextTrack = vi.fn((kind, label = "", language = "") => {
    const track = { kind, label, language, mode: "hidden" };
    tracks.items.push(track);
    return track as unknown as TextTrack;
  });
  const choose = (track: { mode: string }) => {
    track.mode = "hidden";
    tracks.dispatchEvent(new Event("change"));
  };
  return { tracks, choose };
}

const objectUrls = Object.getOwnPropertyDescriptors(URL);

beforeEach(() => {
  vi.useFakeTimers();
  sources.length = 0;
  vi.stubGlobal("MediaSource", FakeMediaSource);
  vi.stubGlobal("ManagedMediaSource", undefined);
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    // Open once the element is given its address, as a browser opens one.
    value: (source: FakeMediaSource) => {
      setTimeout(() => {
        source.readyState = "open";
        source.dispatchEvent(new Event("sourceopen"));
      });
      return "blob:https://example.org/dash";
    },
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  video = document.createElement("video");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const name of ["createObjectURL", "revokeObjectURL"] as const) {
    const own = objectUrls[name];
    if (own) Object.defineProperty(URL, name, own);
    else delete (URL as unknown as Record<string, unknown>)[name];
  }
});

describe("playDash", () => {
  it("plays an MPD through Media Source Extensions, only the play head's segment before the first play", async () => {
    const page = site(FILES);
    const { failed } = play(page);
    await vi.advanceTimersByTimeAsync(1000);
    expect(video.getAttribute("src")).toBe("blob:https://example.org/dash");
    const [source] = sources;
    expect(source.duration).toBe(6);
    const [buffer] = source.sourceBuffers;
    expect(buffer.type).toBe('video/mp4; codecs="vp09.00.10.08"');
    expect(asked(page)).toEqual(["video.mpd", "init.mp4", "part-0.m4s"]);
    expect(buffer.ranges).toEqual([[0, 2]]);

    video.dispatchEvent(new Event("play"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked(page)).toEqual([
      "video.mpd",
      "init.mp4",
      "part-0.m4s",
      "part-1.m4s",
      "part-2.m4s",
    ]);
    expect(buffer.ranges).toEqual([[0, 6]]);
    expect(source.endOfStream).toHaveBeenCalledTimes(1);
    expect(failed).not.toHaveBeenCalled();
  });

  it("puts each fragment's tfdt ahead of its trun before WebKit is given it, as an older packager left it after", async () => {
    const fragments = [
      {
        track: 1,
        time: 0,
        samples: [{ data: Uint8Array.of(1, 2, 3), duration: 2000 }],
      },
    ];
    const page = site({
      ...FILES,
      [`${AT}part-0.m4s`]: timed(
        0,
        2,
        mediaSegment(fragments, { tfdtLast: true }),
      ),
    });
    play(page);
    await vi.advanceTimersByTimeAsync(1000);
    const [buffer] = sources[0].sourceBuffers;
    expect(buffer.ranges).toEqual([[0, 2]]);
    expect(buffer.given[1]).toEqual(
      new Uint8Array(timed(0, 2, mediaSegment(fragments))),
    );
  });

  it("asks through the page's fetch, with the request's credentials and headers", async () => {
    const page = site(FILES);
    play(page, {
      request: () => ({
        fetch: page,
        credentials: "include",
        headers: { Authorization: "Bearer token" },
      }),
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(page).toHaveBeenCalledWith(
      ADDRESS,
      expect.objectContaining({
        credentials: "include",
        headers: { Authorization: "Bearer token" },
      }),
    );
  });

  it("follows a seek from where the play head is", async () => {
    const page = site(FILES);
    play(page);
    await vi.advanceTimersByTimeAsync(1000);
    video.currentTime = 4.5;
    video.dispatchEvent(new Event("seeking"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked(page)).toEqual([
      "video.mpd",
      "init.mp4",
      "part-0.m4s",
      "part-2.m4s",
    ]);
    expect(sources[0].sourceBuffers[0].ranges).toEqual([
      [0, 2],
      [4, 6],
    ]);
  });

  it("asks from the play head where it has moved past what was given, before the seek is told", async () => {
    // A browser moves the play head at once and fires `seeking` a task later (WebKit).
    const page = site(FILES);
    play(page);
    await vi.advanceTimersByTimeAsync(1000);
    video.currentTime = 4.5;
    await vi.advanceTimersByTimeAsync(300);
    expect(asked(page)).toEqual([
      "video.mpd",
      "init.mp4",
      "part-0.m4s",
      "part-2.m4s",
    ]);
    expect(sources[0].sourceBuffers[0].ranges).toEqual([
      [0, 2],
      [4, 6],
    ]);
  });

  it("asks once for an MPD that answers 404, and says the stream failed", async () => {
    const page = site({});
    const { failed } = play(page);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(asked(page)).toEqual(["video.mpd"]);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(sources).toEqual([]);
  });

  it("asks again after an answer that is no 4xx, as hls.js does, up to four times", async () => {
    const page = site({ [ADDRESS]: () => new Response("", { status: 503 }) });
    const { failed } = play(page);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(asked(page)).toEqual(Array(4).fill("video.mpd"));
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it("asks once for what CORS refuses while the browser is online, and again while it is offline", async () => {
    const refused = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const online = play(refused as unknown as ReturnType<typeof site>);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(refused).toHaveBeenCalledTimes(1);
    expect(online.failed).toHaveBeenCalledTimes(1);

    refused.mockClear();
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const offline = play(refused as unknown as ReturnType<typeof site>);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(refused).toHaveBeenCalledTimes(4);
    expect(offline.failed).toHaveBeenCalledTimes(1);
  });

  it("asks again for a segment that takes too long to begin to answer", async () => {
    let first = true;
    const page = site({
      ...FILES,
      [`${AT}part-0.m4s`]: (init) => {
        if (!first) return new Response(segment(0, 2));
        first = false;
        // Never answers, until the time-out lets it go, as a browser's fetch is let go.
        return new Promise<Response>((_, refuse) =>
          init?.signal?.addEventListener("abort", () =>
            refuse(new DOMException("Aborted", "AbortError")),
          ),
        ) as unknown as Response;
      },
    });
    const { failed } = play(page);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(asked(page).filter((url) => url === "part-0.m4s")).toHaveLength(2);
    expect(sources[0].sourceBuffers[0].ranges).toEqual([[0, 2]]);
    expect(failed).not.toHaveBeenCalled();
  });

  it("says the stream failed where nothing in it is this browser's to play", async () => {
    const page = site({
      [ADDRESS]: FIXTURE.replace("vp09.00.10.08", "unplayable"),
    });
    const { failed } = play(page);
    await vi.advanceTimersByTimeAsync(1000);
    expect(failed).toHaveBeenCalledWith(
      new Error("nothing in it this browser plays"),
    );
    expect(sources).toEqual([]);
    expect(video.hasAttribute("src")).toBe(false);
  });

  it("starts the audio in the defined language, never in one that describes the video", async () => {
    const audio = (lang: string, extra = "") => `
      <AdaptationSet mimeType="audio/mp4" lang="${lang}">${extra}
        <SegmentTemplate timescale="1" duration="2" media="${lang}$RepresentationID$-$Number$.m4s"/>
        <Representation id="${extra ? "-ad" : ""}" codecs="mp4a.40.2" bandwidth="96000"/>
      </AdaptationSet>`;
    const page = site({
      ...FILES,
      [ADDRESS]: FIXTURE.replace(
        "</Period>",
        `${audio("en")}${audio(
          "it",
          '<Role schemeIdUri="urn:mpeg:dash:role:2011" value="description"/>',
        )}${audio("it")}</Period>`,
      ),
      [`${AT}it-1.m4s`]: segment(0, 2),
    });
    play(page, { language: "it" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sources[0].sourceBuffers.map(({ type }) => type)).toEqual([
      'video/mp4; codecs="vp09.00.10.08"',
      'audio/mp4; codecs="mp4a.40.2"',
    ]);
    expect(asked(page)).toContain("it-1.m4s");
    expect(asked(page)).not.toContain("it-ad-1.m4s");
  });

  it("starts on the quality the measured speed carries, and rises as it measures more", async () => {
    const qualities = FIXTURE.replace(
      /<Representation[^>]*\/>/,
      `<Representation id="low" codecs="avc1.4d401e" bandwidth="300000" width="640"/>
       <Representation id="high" codecs="avc1.4d401e" bandwidth="3000000" width="1920"/>`,
    ).replace(
      'initialization="init.mp4" media="part-$Number$.m4s"',
      'initialization="$RepresentationID$/init.mp4" media="$RepresentationID$/part-$Number$.m4s"',
    );
    const slowly = (bytes: ArrayBuffer) => () =>
      new Promise<Response>((done) =>
        setTimeout(() => done(new Response(bytes)), 100),
      ) as unknown as Response;
    const page = site({
      [ADDRESS]: qualities,
      [`${AT}low/init.mp4`]: new ArrayBuffer(8),
      [`${AT}high/init.mp4`]: new ArrayBuffer(8),
      // 400 kB in a tenth of a second.
      [`${AT}low/part-0.m4s`]: slowly(segment(0, 2, 400_000)),
      [`${AT}high/part-1.m4s`]: segment(2, 4),
      [`${AT}high/part-2.m4s`]: segment(4, 6),
    });
    const { failed } = play(page);
    await vi.advanceTimersByTimeAsync(1000);
    video.dispatchEvent(new Event("play"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked(page)).toEqual([
      "video.mpd",
      "low/init.mp4",
      "low/part-0.m4s",
      "high/init.mp4",
      "high/part-1.m4s",
      "high/part-2.m4s",
    ]);
    expect(failed).not.toHaveBeenCalled();
  });

  it("offers the MPD's WebVTT files as text tracks, each loaded once chosen", async () => {
    const { tracks } = withTracks();
    const page = site({
      ...FILES,
      [ADDRESS]: FIXTURE.replace(
        "</Period>",
        `<AdaptationSet contentType="text" mimeType="text/vtt" lang="en">
          <Role schemeIdUri="urn:mpeg:dash:role:2011" value="caption"/>
          <Representation id="cc" bandwidth="256"><BaseURL>captions-en.vtt</BaseURL></Representation>
        </AdaptationSet></Period>`,
      ),
    });
    const { captions } = play(page);
    await vi.advanceTimersByTimeAsync(1000);
    expect(video.addTextTrack).toHaveBeenCalledWith("captions", "", "en");
    const [track] = tracks.items;
    // Kept from view until `useCaptionTracks` is told it is chosen.
    expect(track.mode).toBe("disabled");
    tracks.dispatchEvent(new Event("change"));
    expect(captions).not.toHaveBeenCalled();

    track.mode = "hidden";
    tracks.dispatchEvent(new Event("change"));
    tracks.dispatchEvent(new Event("change"));
    expect(captions).toHaveBeenCalledTimes(1);
    expect(captions).toHaveBeenCalledWith(track, `${AT}captions-en.vtt`);
  });

  it("reads a chosen track's WebVTT in MP4 around the play head, each cue once, and asks again after a seek for what it could not have", async () => {
    const { tracks, choose } = withTracks();
    const text = (time: number, samples: Array<[number, string[]]>) =>
      buffer(
        mediaSegment([
          {
            track: 1,
            time,
            samples: samples.map(([duration, words]) => ({
              duration,
              data: wvttSample(words.map((payload) => ({ payload }))),
            })),
          },
        ]),
      );
    const page = site({
      ...FILES,
      [ADDRESS]: FIXTURE.replace(
        "</Period>",
        `<AdaptationSet contentType="text" mimeType="application/mp4" lang="en">
          <SegmentTemplate timescale="1000" duration="2000" startNumber="0" initialization="text/init.mp4" media="text/part-$Number$.m4s"/>
          <Representation id="text" codecs="wvtt" bandwidth="256"/>
        </AdaptationSet></Period>`,
      ),
      [`${AT}text/init.mp4`]: buffer(
        initSegment([{ id: 1, timescale: 1000, codec: "wvtt" }]),
      ),
      [`${AT}text/part-0.m4s`]: text(0, [
        [500, []],
        [1500, ["Hello"]],
      ]),
      [`${AT}text/part-1.m4s`]: text(2000, [
        [1000, ["Hello"]],
        [1000, ["World"]],
      ]),
    });
    const texts = () => asked(page).filter((url) => url.startsWith("text/"));
    const { cues } = play(page);
    await pass(1000);
    expect(video.addTextTrack).toHaveBeenCalledWith("subtitles", "", "en");
    expect(texts()).toEqual([]);

    // Before the first play, the segment at the play head alone.
    choose(tracks.items[0]);
    await pass(1000);
    expect(texts()).toEqual(["text/init.mp4", "text/part-0.m4s"]);
    expect(cues).toHaveBeenCalledTimes(1);
    expect(cues).toHaveBeenLastCalledWith(tracks.items[0], [
      { start: 0.5, end: 2, settings: "", raw: "Hello" },
    ]);

    video.dispatchEvent(new Event("play"));
    await pass(1000);
    expect(texts()).toEqual([
      "text/init.mp4",
      "text/part-0.m4s",
      "text/part-1.m4s",
      "text/part-2.m4s",
    ]);
    // "Hello" goes on in the next segment: the same cue, longer.
    expect(cues).toHaveBeenCalledTimes(2);
    expect(cues).toHaveBeenLastCalledWith(tracks.items[0], [
      { start: 3, end: 4, settings: "", raw: "World" },
    ]);
    const [hello] = cues.mock.results[0].value as TextTrackCue[];
    expect(hello.endTime).toBe(3);

    video.currentTime = 4.5;
    video.dispatchEvent(new Event("seeking"));
    await pass(1000);
    expect(texts().filter((url) => url === "text/part-2.m4s")).toHaveLength(2);
    expect(cues).toHaveBeenCalledTimes(2);
  });

  it("reads a TTML file the MPD names once it is chosen", async () => {
    const { tracks, choose } = withTracks();
    const page = site({
      ...FILES,
      [ADDRESS]: FIXTURE.replace(
        "</Period>",
        `<AdaptationSet mimeType="application/ttml+xml" lang="de">
          <Representation id="de" bandwidth="256"><BaseURL>subs/de.ttml</BaseURL></Representation>
        </AdaptationSet></Period>`,
      ),
      [`${AT}subs/de.ttml`]: `<tt xmlns="http://www.w3.org/ns/ttml"><body><p begin="1s" end="2s">Hallo</p></body></tt>`,
    });
    const { cues } = play(page);
    await pass(1000);
    expect(video.addTextTrack).toHaveBeenCalledWith("subtitles", "", "de");
    expect(asked(page)).not.toContain("subs/de.ttml");
    choose(tracks.items[0]);
    choose(tracks.items[0]);
    await pass(1000);
    expect(asked(page).filter((url) => url === "subs/de.ttml")).toHaveLength(1);
    expect(cues).toHaveBeenCalledWith(tracks.items[0], [
      { start: 1, end: 2, settings: "", raw: "Hallo" },
    ]);
  });

  it("reads the CEA-608 captions in H.264, a track for each channel the MPD names or the video turns out to carry", async () => {
    const { tracks } = withTracks();
    /** A video segment of 1 s samples, each carrying its pairs. */
    const captioned = (
      start: number,
      frames: Array<Array<[number, number, number]>>,
    ) =>
      timed(
        start,
        start + frames.length,
        mediaSegment([
          {
            track: 1,
            time: start * 1000,
            samples: frames.map((pairs) => ({
              duration: 1000,
              data: nalSample([
                ...(pairs.length ? [sei([ccData(pairs)])] : []),
                Uint8Array.of(0x65, 0x88),
              ]),
            })),
          },
        ]),
      );
    const page = site({
      [ADDRESS]: FIXTURE.replace(
        'codecs="vp09.00.10.08"',
        'codecs="avc1.4d401e"',
      ).replace(
        "<SegmentTemplate",
        '<Accessibility schemeIdUri="urn:scte:dash:cc:cea-608:2015" value="CC1=eng"/><SegmentTemplate',
      ),
      [`${AT}init.mp4`]: buffer(
        initSegment([{ id: 1, timescale: 1000, codec: "avc1" }]),
      ),
      // CC1 and CC3 load a caption each ("HI", "OLA"), shown at 1 s.
      [`${AT}part-0.m4s`]: captioned(0, [
        [
          [0, 0x14, 0x20],
          [0, 0x14, 0x70],
          [0, 0x48, 0x49],
          [1, 0x15, 0x20],
          [1, 0x14, 0x70],
          [1, 0x4f, 0x4c],
          [1, 0x41, 0],
        ],
        [
          [0, 0x14, 0x2f],
          [1, 0x15, 0x2f],
        ],
      ]),
      // CC3's goes at 3 s, CC1's at 5 s.
      [`${AT}part-1.m4s`]: captioned(2, [[], [[1, 0x15, 0x2c]]]),
      [`${AT}part-2.m4s`]: captioned(4, [[], [[0, 0x14, 0x2c]]]),
    });
    const { cues, failed } = play(page);
    await pass(1000);
    expect(
      tracks.items.map(({ kind, label, language }) => [kind, label, language]),
    ).toEqual([
      ["captions", "", "en"],
      ["captions", "CC3", ""],
    ]);
    // What is shown as far as the video is read.
    expect(cues.mock.calls).toEqual([
      [
        tracks.items[0],
        [{ id: "1", start: 1, end: 2, settings: "line:85%", raw: "HI" }],
      ],
      [
        tracks.items[1],
        [{ id: "2", start: 1, end: 2, settings: "line:85%", raw: "OLA" }],
      ],
    ]);

    video.dispatchEvent(new Event("play"));
    await pass(1000);
    expect(cues).toHaveBeenCalledTimes(2);
    const [[hi], [ola]] = cues.mock.results.map(
      ({ value }) => value as TextTrackCue[],
    );
    expect([hi.endTime, ola.endTime]).toEqual([5, 3]);
    expect(failed).not.toHaveBeenCalled();
  });

  it("asks for nothing more once let go", async () => {
    const page = site(FILES);
    const { player, failed } = play(page);
    await vi.advanceTimersByTimeAsync(1000);
    player.destroy();
    video.dispatchEvent(new Event("play"));
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked(page)).toEqual(["video.mpd", "init.mp4", "part-0.m4s"]);
    expect(failed).not.toHaveBeenCalled();
  });
});
