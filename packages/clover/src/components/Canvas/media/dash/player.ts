import {
  type CloverRequest,
  cloverFetch,
  discardBody,
} from "../../../../core/request";
import { startingLanguage } from "../../../../i18n/languages";
import type { Cea608 } from "./cea608";
import { NEAR, type TextCue, joined, wordsOf } from "./cues";
import {
  type InitTrack,
  captionPairs,
  carriesCaptions,
  readInit,
  samplesOf,
  tfdtFirst,
} from "./mp4";
import {
  type Part,
  type Representation,
  type Segment,
  type TimedText,
  type Track,
  readIndex,
  readMpd,
} from "./mpd";

/**
 * Clover's own MPEG-DASH player, loaded only when a DASH stream plays (`useMediaElement`),
 * as hls.js is for HLS. It plays a static MPD of one Period (`mpd.ts`) through Media
 * Source Extensions, or Safari's managed ones where those alone are there (an iPhone
 * from iOS 17.1), so the element plays a `blob:` address.
 *
 * - Every request goes through Clover's request (`cloverFetch`): the page's own `fetch`
 *   where it gives one, else the browser's, with the request's credentials and headers.
 *   A request is tried again as hls.js tries one: after a time-out, an answer that is no
 *   4xx, or none at all while the browser is offline.
 * - Before the first play it loads only the segments at the play head, so the view shows
 *   its first frame; once played, it keeps 30 seconds ahead and 30 behind, and follows
 *   every seek from there.
 * - The video's quality is the best that the measured speed carries, and no wider than
 *   the video is shown (zoomed in, or full screen, it may be wider). The audio is in the
 *   defined language, by the rule every choice of language starts by, never one that
 *   describes the video unless it is all there is.
 * - Its captions and subtitles are text tracks of the element's, after the Manifest's: a
 *   WebVTT or TTML file the MPD names, loaded once it is chosen; WebVTT or TTML in MP4
 *   segments (`wvtt`, `stpp`), loaded around the play head while it is chosen; and the
 *   CEA-608 captions in the video (H.264, HEVC), read from every video segment it loads,
 *   a track for each channel the MPD names or the video turns out to carry. Their readers
 *   load only for a stream that has them (`text.ts`, `cea608.ts`).
 * - It says once that the stream cannot go on (`failed`): its MPD, or a segment, could
 *   not be had, or nothing in it is this browser's to play.
 */

/** What Clover gives its DASH player. */
export interface DashOptions {
  /** How Clover asks for things, read as each request is made. */
  request: () => CloverRequest | undefined;
  /** The language to start the audio in (a Root's `language`), else the visitor's. */
  language?: string;
  /** Puts a WebVTT file's cues on its track: Clover's own captions' reader. */
  captions: (track: TextTrack, url: string) => void;
  /**
   * Puts cues on a track, as Clover's reader of WebVTT puts a file's, and gives back the
   * cues it made, in their order: the stream's own captions (`wvtt`, `stpp`, TTML,
   * CEA-608).
   */
  cues: (track: TextTrack, cues: TextCue[]) => TextTrackCue[];
  /** Said once, as the stream cannot go on. */
  failed: (error: unknown) => void;
}

export interface DashPlayer {
  /** Asks for nothing more, and lets go of all it listens to. */
  destroy(): void;
}

/** Seconds kept ahead of the play head while it plays, as hls.js keeps, and behind it. */
const AHEAD = 30;
const BEHIND = 30;
/** Tries at a request: the first, and three more. */
const TRIES = 4;
/** Milliseconds a request may take to begin to answer, and then to finish. */
const FIRST_BYTE = 10_000;
const WHOLE = 120_000;
/** Bytes a second, until one is measured: hls.js's first guess, 500 kbps. */
const FIRST_ESTIMATE = 62_500;
/** An answer this small says more of the wait than of the speed: not measured. */
const SMALLEST_MEASURED = 16_000;
/** A gap this small (seconds) in what is buffered, just ahead of the play head, is stepped over. */
const SMALL_GAP = 0.5;

/** A segment the play head will reach, or within a hair of it. */
const HAIR = 0.001;
/** Seconds between one segment's end and the next one's start, past which the video breaks off. */
const BREAK = 0.05;

/** Video or audio as it plays: its qualities, and the buffer the element plays it from. */
interface Stream {
  representations: Representation[];
  video: boolean;
  buffer: SourceBuffer;
  /** The type the buffer was made for, or last changed to. */
  type: string;
  /** The Representation whose initialization segment the buffer has. */
  init?: Representation;
  /** The end of the last segment given, on the presentation's time; none: from the play head. */
  edge?: number;
  /** It has been given its last segment. */
  ended: boolean;
  busy: boolean;
  /** Its request on the way, which a seek lets go. */
  controller?: AbortController;
}

type Source = MediaSource & { streaming?: boolean };

/** WebVTT or TTML in MP4, read while its track is chosen. */
interface Reading {
  track: TextTrack;
  format: "wvtt" | "stpp";
  representation: Representation;
  /** What its initialization segment says, once read. */
  tracks?: InitTrack[];
  /** Its segments read, and those that could not be, until the next seek; by their start. */
  read: Set<number>;
  missed: Set<number>;
  busy: boolean;
}

/** A segment by its start, in milliseconds, whatever quality it came in. */
const keyOf = (segment: Segment) => Math.round(segment.start * 1000);

/** Plays an MPD in the element. */
export function playDash(
  video: HTMLVideoElement,
  address: string,
  options: DashOptions,
): DashPlayer {
  let over = false;
  let played = false;
  /** Seeks so far: what a step began before one is not given. */
  let seeks = 0;
  let estimate = FIRST_ESTIMATE;
  let measured = 0;
  let media: Source | undefined;
  let streams: Stream[] = [];
  /** The presentation's length, past which no cue lasts. */
  let length = Infinity;
  const asking = new Set<AbortController>();
  const indexes = new Map<Representation, Promise<Segment[]>>();
  const undo: Array<() => void> = [];
  /** What each video quality's initialization segment says of its tracks. */
  const videoTracks = new Map<Representation, InitTrack[]>();
  const readings: Reading[] = [];
  let text: Promise<typeof import("./text")> | undefined;
  /** The video's CEA-608 captions: their decoder, once a segment carries some, and its work in order. */
  let decoder: Promise<Cea608> | undefined;
  let decoding = Promise.resolve();
  /** The video segments read for captions, by their start, and where the last one read ends. */
  const listened = new Set<number>();
  let listenedTo: number | undefined;
  /** Each CEA-608 channel's track. */
  const channels = new Map<number, TextTrack>();
  /** Each track's cues as `place` gave them: by their words, and by their reader's `id`. */
  const placed = new Map<
    TextTrack,
    { runs: Map<string, TextTrackCue[]>; ids: Map<string, TextTrackCue> }
  >();

  const on = <E extends Event>(
    target: EventTarget,
    type: string,
    listener: (event: E) => void,
  ) => {
    target.addEventListener(type, listener as EventListener);
    undo.push(() =>
      target.removeEventListener(type, listener as EventListener),
    );
  };

  const stop = () => {
    if (over) return;
    over = true;
    asking.forEach((controller) => controller.abort());
    asking.clear();
    undo.splice(0).forEach((each) => each());
  };

  const fail = (error: unknown) => {
    if (over) return;
    stop();
    options.failed(error);
  };

  /** A file or a part of one, whole, tried again as hls.js tries a load. */
  const get = async (part: Part, owner?: Stream) => {
    for (let tries = 1; ; tries++) {
      if (over) throw new Error("stopped");
      const controller = new AbortController();
      asking.add(controller);
      if (owner) owner.controller = controller;
      let late = false;
      const wait = (ms: number) =>
        setTimeout(() => {
          late = true;
          controller.abort();
        }, ms);
      let timer = wait(FIRST_BYTE);
      const began = performance.now();
      try {
        const response = await cloverFetch(options.request(), part.url, {
          signal: controller.signal,
          headers: part.range
            ? { Range: `bytes=${part.range[0]}-${part.range[1]}` }
            : {},
        });
        clearTimeout(timer);
        timer = wait(WHOLE);
        if (!response.ok) {
          discardBody(response);
          throw Object.assign(
            new Error(`${part.url} answered ${response.status}`),
            { status: response.status },
          );
        }
        const bytes = await response.arrayBuffer();
        // An answer made by the page's `fetch` may name no address: the one asked for.
        return {
          bytes,
          url: response.url || part.url,
          ms: performance.now() - began,
        };
      } catch (error) {
        const status = (error as { status?: number }).status;
        const again =
          tries < TRIES &&
          (late ||
            (!controller.signal.aborted &&
              (status
                ? status < 400 || status > 499
                : navigator.onLine === false)));
        if (!again) throw error;
      } finally {
        clearTimeout(timer);
        asking.delete(controller);
      }
      await new Promise((done) =>
        setTimeout(done, Math.min(1000 * 2 ** (tries - 1), 8000)),
      );
    }
  };

  /** A change to a buffer, once the buffer has made it. */
  const settle = (buffer: SourceBuffer, change: () => void) =>
    new Promise<void>((done, refused) => {
      const end = (event: Event) => {
        buffer.removeEventListener("updateend", end);
        buffer.removeEventListener("error", end);
        if (event.type === "error")
          refused(new Error("the browser could not take a segment"));
        else done();
      };
      buffer.addEventListener("updateend", end);
      buffer.addEventListener("error", end);
      try {
        change();
      } catch (error) {
        buffer.removeEventListener("updateend", end);
        buffer.removeEventListener("error", end);
        refused(error);
      }
    });

  const remove = (stream: Stream, from: number, to: number) => {
    const end = Math.min(to, media?.duration ?? to);
    return end > Math.max(from, 0)
      ? settle(stream.buffer, () =>
          stream.buffer.remove(Math.max(from, 0), end),
        )
      : Promise.resolve();
  };

  /** A segment into its buffer; where the buffer is full, what is behind the play head goes first. */
  const append = async (stream: Stream, bytes: ArrayBuffer) => {
    try {
      await settle(stream.buffer, () => stream.buffer.appendBuffer(bytes));
    } catch (error) {
      if ((error as Error | null)?.name !== "QuotaExceededError") throw error;
      await remove(stream, 0, video.currentTime - 2);
      await settle(stream.buffer, () => stream.buffer.appendBuffer(bytes));
    }
  };

  /** The end of the buffered range the time is in, if it is in one. */
  const endAt = (ranges: TimeRanges, time: number) => {
    for (let k = 0; k < ranges.length; k++)
      if (ranges.start(k) <= time + 0.1 && time <= ranges.end(k))
        return ranges.end(k);
    return undefined;
  };

  const segmentsOf = (representation: Representation): Promise<Segment[]> => {
    if (representation.segments)
      return Promise.resolve(representation.segments());
    let index = indexes.get(representation);
    if (!index) {
      const part = representation.index!;
      index = get(part).then(({ bytes }) =>
        readIndex(
          new Uint8Array(bytes),
          part.range![0],
          part.url,
          representation.offset,
        ),
      );
      indexes.set(representation, index);
    }
    return index;
  };

  /**
   * The quality to load next: the best the measured speed carries, with room to spare,
   * and, for video, no wider than the frame it is shown in.
   */
  const choose = ({ representations, video: isVideo }: Stream) => {
    const room = isVideo
      ? video.getBoundingClientRect().width * (globalThis.devicePixelRatio || 1)
      : 0;
    let chosen = representations[0];
    for (const representation of representations) {
      if (representation.bandwidth > estimate * 8 * 0.7) break;
      chosen = representation;
      if (room && representation.width >= room) break;
    }
    return chosen;
  };

  const measure = (size: number, ms: number) => {
    if (size < SMALLEST_MEASURED || ms <= 0) return;
    const rate = (size / ms) * 1000;
    estimate = measured++ ? estimate * 0.7 + rate * 0.3 : rate;
  };

  const endIfAll = () => {
    if (
      media?.readyState === "open" &&
      streams.every((stream) => stream.ended && !stream.buffer.updating)
    )
      media.endOfStream();
  };

  /** Gives a stream its next segment, where the play head is near enough to want it. */
  const step = async (stream: Stream) => {
    if (
      stream.busy ||
      stream.ended ||
      over ||
      !media ||
      media.readyState === "closed" ||
      media.streaming === false
    )
      return;
    const time = video.currentTime;
    const here = endAt(stream.buffer.buffered, time);
    /*
     * From the play head where it has moved past what was given, out of what is buffered:
     * a browser moves it at once and says `seeking` a task later (WebKit), and what comes
     * next after the last segment given is then behind it.
     */
    if (
      stream.edge === undefined ||
      (here === undefined && stream.edge < time - HAIR)
    )
      stream.edge = here ?? time;
    const edge = stream.edge;
    const mark = seeks;
    const next = (list: Segment[]) =>
      list.find((each) => each.end > edge + HAIR);
    stream.busy = true;
    try {
      // Whether one is wanted, by the quality it has; which quality, only then.
      const wanted = next(await segmentsOf(stream.init ?? choose(stream)));
      if (mark !== seeks) return;
      // Before the first play, only what shows the frame at the play head.
      if (wanted && wanted.start > time + (played ? AHEAD : 0)) return;
      const representation = choose(stream);
      const segment = wanted && next(await segmentsOf(representation));
      if (mark !== seeks) return;
      if (!segment) {
        stream.ended = true;
        return endIfAll();
      }
      if (stream.init !== representation) {
        if (representation.type !== stream.type && stream.buffer.changeType) {
          stream.buffer.changeType(representation.type);
          stream.type = representation.type;
        }
        if (stream.buffer.timestampOffset !== representation.offset)
          stream.buffer.timestampOffset = representation.offset;
        if (representation.init) {
          const { bytes } = await get(representation.init, stream);
          if (stream.video)
            videoTracks.set(representation, readInit(new Uint8Array(bytes)));
          await append(stream, bytes);
        }
        stream.init = representation;
        if (mark !== seeks) return;
      }
      const { bytes, ms } = await get(segment, stream);
      measure(bytes.byteLength, ms);
      if (mark !== seeks || over) return;
      tfdtFirst(new Uint8Array(bytes));
      await append(stream, bytes);
      if (stream.video) listen(representation, segment, bytes);
      stream.edge = segment.end;
      // What is far behind the play head goes.
      const behind = video.currentTime - BEHIND;
      const kept = stream.buffer.buffered;
      if (kept.length && kept.start(0) < behind)
        await remove(stream, 0, behind);
    } catch (error) {
      // A seek let its request go: the next step asks from where the play head is now.
      if (mark === seeks) fail(error);
    } finally {
      stream.busy = false;
    }
  };

  /** Over a small gap in what is buffered, as a stream's first frames may leave one. */
  const overGap = () => {
    if (video.seeking || video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA)
      return;
    const time = video.currentTime;
    const ranges = video.buffered;
    for (let k = 0; k < ranges.length; k++) {
      if (ranges.start(k) <= time && time < ranges.end(k)) return;
      if (ranges.start(k) > time && ranges.start(k) - time < SMALL_GAP) {
        video.currentTime = ranges.start(k) + HAIR;
        return;
      }
    }
  };

  /**
   * Cues onto a track, each once: a cue that goes on where one with the same words ends,
   * or that a segment read again gives again, lengthens it; one with an `id` given again
   * is that cue, changed.
   */
  const place = (track: TextTrack, cues: TextCue[]) => {
    if (over) return;
    const own = placed.get(track) ?? { runs: new Map(), ids: new Map() };
    placed.set(track, own);
    const fresh: TextCue[] = [];
    for (const each of joined(cues)) {
      const cue = { ...each, end: Math.min(each.end, length) };
      if (!(cue.end > cue.start)) continue;
      const known = cue.id
        ? own.ids.get(cue.id)
        : own.runs
            .get(wordsOf(cue))
            ?.find(
              (run) =>
                cue.start <= run.endTime + NEAR &&
                cue.end >= run.startTime - NEAR,
            );
      if (!known) fresh.push(cue);
      else if (cue.id) {
        known.endTime = cue.end;
        const written = known as TextTrackCue & { text?: string };
        if (written.text !== undefined && written.text !== cue.raw)
          written.text = cue.raw;
      } else {
        if (cue.start < known.startTime) known.startTime = cue.start;
        if (cue.end > known.endTime) known.endTime = cue.end;
      }
    }
    if (!fresh.length) return;
    options.cues(track, fresh).forEach((made, k) => {
      const cue = fresh[k];
      if (cue.id) own.ids.set(cue.id, made);
      else
        own.runs.set(wordsOf(cue), [
          ...(own.runs.get(wordsOf(cue)) ?? []),
          made,
        ]);
    });
  };

  /**
   * A text track of the element's, not shown, as `useCaptionTracks` keeps every track the
   * media adds until one is chosen; it alone writes their modes from here on.
   */
  const trackOf = (kind: TextTrackKind, label: string, lang: string) => {
    const track = video.addTextTrack(kind, label, lang);
    track.mode = "disabled";
    return track;
  };
  const tracksHere =
    typeof video.addTextTrack === "function" &&
    typeof video.textTracks?.addEventListener === "function";

  const reader = () => (text ??= import("./text"));

  /** A chosen text track's next segment in MP4, around the play head as the video's are. */
  const readText = async (reading: Reading) => {
    if (reading.busy || over || reading.track.mode === "disabled") return;
    const time = video.currentTime;
    const { representation, read, missed } = reading;
    reading.busy = true;
    let at: number | undefined;
    try {
      const segment = (await segmentsOf(representation)).find(
        (each) =>
          each.end > time + HAIR &&
          each.start <= time + (played ? AHEAD : 0) + HAIR &&
          !read.has(keyOf(each)) &&
          !missed.has(keyOf(each)),
      );
      if (!segment) return;
      at = keyOf(segment);
      reading.tracks ??= representation.init
        ? readInit(new Uint8Array((await get(representation.init)).bytes))
        : [];
      const [{ bytes }, { stppCues, wvttCues }] = await Promise.all([
        get(segment),
        reader(),
      ]);
      const samples = samplesOf(
        new Uint8Array(bytes),
        reading.tracks,
        segment.range?.[0],
      );
      place(
        reading.track,
        (reading.format === "wvtt" ? wvttCues : stppCues)(
          samples,
          representation.offset,
        ),
      );
      read.add(at);
    } catch {
      // Not had, or not read: asked for again after the next seek.
      if (at !== undefined) missed.add(at);
    } finally {
      reading.busy = false;
    }
  };

  /** A CEA-608 channel's track: the one the MPD names, else one made as it first shows words. */
  const channelOf = (channel: number) => {
    let track = channels.get(channel);
    if (!track && tracksHere) {
      track = trackOf("captions", `CC${channel}`, "");
      channels.set(channel, track);
    }
    return track;
  };

  /**
   * A video segment's CEA-608 captions, read in the order the segments play: where it
   * follows the last one read, the decoder goes on from it; else it starts again. Each
   * segment once, by its time, whatever quality it came in.
   */
  const listen = (
    representation: Representation,
    segment: Segment,
    bytes: ArrayBuffer,
  ) => {
    const tracks = videoTracks.get(representation);
    if (!tracks?.some(carriesCaptions) || listened.has(keyOf(segment))) return;
    listened.add(keyOf(segment));
    const found = samplesOf(new Uint8Array(bytes), tracks, segment.range?.[0])
      .map((sample) => ({
        time: sample.start + representation.offset,
        pairs: captionPairs(sample.data, sample.track),
      }))
      .filter(({ pairs }) => pairs.length)
      .sort((a, b) => a.time - b.time);
    const before = listenedTo;
    listenedTo = segment.end;
    if (!found.length && !decoder) return;
    const made = (decoder ??= import("./cea608").then(
      ({ Cea608: Decoder }) => new Decoder(),
    ));
    decoding = decoding
      .then(async () => {
        const cea = await made;
        if (before === undefined || Math.abs(segment.start - before) > BREAK)
          cea.reset(before ?? segment.start);
        for (const { time, pairs } of found)
          for (let k = 0; k < pairs.length; k += 3)
            cea.feed(time, pairs[k], pairs[k + 1], pairs[k + 2]);
        cea.flush(segment.end);
        const given = new Map<number, TextCue[]>();
        for (const [channel, cue] of cea.take())
          given.set(channel, [...(given.get(channel) ?? []), cue]);
        for (const [channel, cues] of given) {
          const track = channelOf(channel);
          if (track) place(track, cues);
        }
      })
      .catch(() => undefined);
  };

  const tick = () => {
    if (over) return;
    overGap();
    streams.forEach((stream) => void step(stream));
    readings.forEach((reading) => void readText(reading));
  };

  const sought = () => {
    seeks += 1;
    for (const stream of streams) {
      stream.controller?.abort();
      stream.edge = undefined;
      stream.ended = false;
    }
    readings.forEach(({ missed }) => missed.clear());
    tick();
  };

  /**
   * The MPD's captions and subtitles, as text tracks after the Manifest's: a file loaded
   * once it is chosen, segments while it is; then the CEA-608 channels it names.
   */
  const texts = (list: TimedText[], captions: Track["captions"]) => {
    if (!tracksHere) return;
    const waiting = new Map<TextTrack, TimedText & { url: string }>();
    for (const timed of list) {
      const track = trackOf(timed.kind, timed.label ?? "", timed.lang ?? "");
      if ("url" in timed) waiting.set(track, timed);
      else
        readings.push({
          track,
          format: timed.format,
          representation: timed.representation,
          read: new Set(),
          missed: new Set(),
          busy: false,
        });
    }
    for (const { channel, lang } of captions ?? [])
      channels.set(
        channel,
        trackOf("captions", lang ? "" : `CC${channel}`, lang ?? ""),
      );
    if (waiting.size || readings.length)
      on(video.textTracks, "change", () => {
        for (const [track, timed] of waiting)
          if (track.mode !== "disabled") {
            waiting.delete(track);
            if (timed.format === "vtt") options.captions(track, timed.url);
            else
              void get({ url: timed.url })
                .then(async ({ bytes }) => {
                  const { ttmlCues } = await reader();
                  place(track, ttmlCues(new TextDecoder().decode(bytes)));
                })
                .catch(() => undefined);
          }
        tick();
      });
  };

  const start = async () => {
    const { bytes, url } = await get({ url: address });
    if (over) return;
    const plan = readMpd(new TextDecoder().decode(bytes), url);
    const scope = globalThis as {
      ManagedMediaSource?: typeof MediaSource;
      MediaSource?: typeof MediaSource;
    };
    const Kind = scope.ManagedMediaSource ?? scope.MediaSource;
    if (!Kind) throw new Error("no Media Source Extensions");
    length = plan.duration;
    const tracks = [videoOf(plan.video), audioOf(plan.audio, options.language)];
    const playable = tracks.map(
      (track) =>
        track?.representations.filter(({ type }) =>
          Kind.isTypeSupported(type),
        ) ?? [],
    );
    // Video this browser cannot play would leave its sound alone, or sound its video.
    if (tracks.some((track, k) => track && !playable[k].length))
      throw new Error("nothing in it this browser plays");
    const source: Source = new Kind();
    media = source;
    // Managed, it plays only so (hls.js does the same): AirPlay would take the element's address.
    if (Kind === scope.ManagedMediaSource) video.disableRemotePlayback = true;
    const object = URL.createObjectURL(source);
    await new Promise((opened) => {
      source.addEventListener("sourceopen", opened, { once: true });
      video.src = object;
    });
    URL.revokeObjectURL(object);
    if (over) return;
    source.duration = plan.duration;
    streams = playable.flatMap((representations, k) =>
      representations.length
        ? [
            {
              representations,
              video: k === 0,
              buffer: source.addSourceBuffer(representations[0].type),
              type: representations[0].type,
              ended: false,
              busy: false,
            },
          ]
        : [],
    );
    // What a managed buffer lets go of by itself, ahead of the play head, is asked for again.
    for (const stream of streams)
      on<Event & { removedRanges?: TimeRanges }>(
        stream.buffer,
        "bufferedchange",
        ({ removedRanges }) => {
          const time = video.currentTime;
          for (let k = 0; k < (removedRanges?.length ?? 0); k++)
            if (
              removedRanges!.end(k) > time &&
              removedRanges!.start(k) < (stream.edge ?? time)
            ) {
              stream.edge = undefined;
              stream.ended = false;
            }
        },
      );
    on(video, "seeking", sought);
    on(video, "play", () => {
      played = true;
      tick();
    });
    // Starved as it plays: slower than measured.
    on(video, "waiting", () => {
      if (!video.seeking) estimate /= 2;
    });
    // The element failed of itself (a segment it could not decode), and says so.
    on(video, "error", stop);
    on(source, "startstreaming", tick);
    const timer = setInterval(tick, 250);
    undo.push(() => clearInterval(timer));
    texts(plan.text, tracks[0]?.captions);
    tick();
  };

  start().catch(fail);
  return { destroy: stop };
}

/** The video to play: the one in the main role, else the first. */
const videoOf = (tracks: Track[]) =>
  tracks.find((track) => track.main) ?? tracks[0];

/**
 * The audio to play: of those that do not describe the video (unless they all do), the
 * one in the language to start in, where there are several, else in the main role, else
 * the first.
 */
function audioOf(tracks: Track[], language?: string) {
  const usual = tracks.filter((track) => !track.described);
  const pool = usual.length ? usual : tracks;
  const tags = [
    ...new Set(pool.flatMap((track) => (track.lang ? [track.lang] : []))),
  ];
  const tag = tags.length > 1 ? startingLanguage(tags, language) : undefined;
  const fits = tag ? pool.filter((track) => track.lang === tag) : pool;
  return fits.find((track) => track.main) ?? fits[0];
}
