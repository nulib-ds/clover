import { trusted } from "../../../../core/trusted";

/**
 * Reading an MPEG-DASH manifest (an MPD) for Clover's DASH player (`player.ts`), loaded
 * with it: what it plays, and why not where it cannot. It reads a static MPD of one
 * Period, as archives publish films on demand: its video, with the CEA-608 captions it
 * says the video carries, its audio, and its captions and subtitles: WebVTT or TTML files
 * whole, or WebVTT or TTML in MP4 segments (`wvtt`, `stpp`), one track a set. Languages
 * are BCP 47's, where an MPD writes ISO 639-2's (`ita` is `it`). Each Representation's
 * segments come from a SegmentTemplate (by
 * `$Number$` or `$Time$`, with or without a SegmentTimeline), a SegmentList, or a
 * SegmentBase and its segment index (`sidx`), what each level of the MPD sets inherited
 * by the levels inside it, and its addresses from the BaseURL at each level. It refuses,
 * saying why, a live MPD (`dynamic`), several Periods, and a kind of media all of whose
 * sets it may not play: protected (`ContentProtection`), or marked as needing what it
 * does not do (`EssentialProperty`, but for the color schemes a set may name).
 */

/** A byte range, both ends included, as DASH writes one (`0-999`). */
export type ByteRange = [number, number];

/** Bytes to load: a whole file, or a part of one. */
export interface Part {
  url: string;
  range?: ByteRange;
}

/** A segment, and the time it covers, in seconds on the presentation's time. */
export interface Segment extends Part {
  start: number;
  end: number;
}

/** A Representation of video or audio: one quality of it. */
export interface Representation {
  id: string;
  /** Its type as Media Source Extensions take it: `video/mp4; codecs="avc1.42c015"`. */
  type: string;
  /** Bits per second, as the MPD declares. */
  bandwidth: number;
  /** Its frame's width, for a video; else 0. */
  width: number;
  /** Its initialization segment, where it has one apart from its segments. */
  init?: Part;
  /** Seconds added to its media's own times, to place them on the presentation's. */
  offset: number;
  /** Its segments, as the MPD lists them or as they are worked out from it. */
  segments?: () => Segment[];
  /** Or its segment index (`sidx`), to be read first: a SegmentBase. */
  index?: Part;
}

/** Video or audio in one language and role, its Representations lowest bandwidth first. */
export interface Track {
  representations: Representation[];
  lang?: string;
  /** Its role is the main one. */
  main: boolean;
  /** It is audio that describes the video for those who cannot see it. */
  described: boolean;
  /** For a video, the CEA-608 channels its set says it carries. */
  captions?: Channel608[];
}

/** A channel of CEA-608 captions in a video: 1 (CC1) to 4 (CC4), and its language. */
export interface Channel608 {
  channel: number;
  lang?: string;
}

/** Captions or subtitles an MPD names beside its video and audio. */
export type TimedText = {
  kind: "captions" | "subtitles";
  lang?: string;
  label?: string;
} & (
  | {
      /** A WebVTT or TTML file, whole. */
      format: "vtt" | "ttml";
      url: string;
    }
  | {
      /** WebVTT or TTML in MP4, in segments as the video's are. */
      format: "wvtt" | "stpp";
      representation: Representation;
    }
);

/** What an MPD holds that Clover's player plays. */
export interface Presentation {
  /** Seconds. */
  duration: number;
  video: Track[];
  audio: Track[];
  text: TimedText[];
}

/** The most segments worked out for one Representation: past it, the MPD is refused. */
const MOST_SEGMENTS = 100_000;

/** A purpose of audio that DASH takes from TV-Anytime: 1 describes, 2 captions. */
const PURPOSE = "urn:tva:metadata:cs:AudioPurposeCS:2007";

/** CEA-608 captions in the video, as SCTE 214 names them. */
const CEA608 = "urn:scte:dash:cc:cea-608:2015";

/** The three ways a Representation's segments are found. */
const ADDRESSING = ["SegmentTemplate", "SegmentList", "SegmentBase"];

const children = (node: Element | undefined, name: string): Element[] =>
  node
    ? Array.from(node.children).filter((each) => each.localName === name)
    : [];

const child = (node: Element | undefined, name: string): Element | undefined =>
  children(node, name)[0];

/** An attribute as a number, else `fallback`. */
const numberOf = (
  node: Element | undefined,
  name: string,
  fallback: number,
) => {
  const value = node?.getAttribute(name);
  const number = value ? Number(value) : NaN;
  return Number.isFinite(number) ? number : fallback;
};

/** An ISO 8601 duration, as DASH writes one (`PT2M55.04S`), in seconds. */
export function seconds(value?: string | null): number | undefined {
  const found =
    /^P(?:([\d.]+)Y)?(?:([\d.]+)M)?(?:([\d.]+)D)?(?:T(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?)?$/.exec(
      value?.trim() ?? "",
    );
  if (!found) return undefined;
  const [years, months, days, hours, minutes, secs] = found
    .slice(1)
    .map((part) => Number(part ?? 0));
  return (
    (((years * 365 + months * 30 + days) * 24 + hours) * 60 + minutes) * 60 +
    secs
  );
}

/**
 * A segment's address from its template: `$RepresentationID$`, `$Number$`, `$Time$` and
 * `$Bandwidth$`, each with its width where one is given (`$Number%05d$`), and `$$` for
 * a dollar sign.
 */
export const fill = (
  template: string,
  values: Record<string, string | number>,
): string =>
  template.replace(
    /\$(\w*)(?:%0(\d+)d)?\$/g,
    (whole, name: string, width?: string) =>
      name === ""
        ? "$"
        : name in values
          ? String(values[name]).padStart(Number(width ?? 0), "0")
          : whole,
  );

/** A language as BCP 47 writes it, where an MPD writes ISO 639-2's three letters (`ita`). */
const tagOf = (value: string): string => {
  try {
    return Intl.getCanonicalLocales(value)[0] ?? value;
  } catch {
    return value;
  }
};

/**
 * The CEA-608 channels a video's set says it carries (`CC1=eng;CC3=spa`), or languages
 * alone, which take CC1 and CC3 where there are two, else CC1 onward, as Shaka Player
 * reads them; none where it says nothing.
 */
function channelsOf(levels: Element[]): Channel608[] | undefined {
  const named = levels
    .flatMap((level) => children(level, "Accessibility"))
    .find((each) => each.getAttribute("schemeIdUri") === CEA608);
  if (!named) return undefined;
  const entries = (named.getAttribute("value") ?? "")
    .split(";")
    .map((entry) => entry.trim())
    .filter(Boolean);
  return entries.flatMap((entry, k) => {
    // A channel by name with its language, by name alone, or a language alone.
    const [name, language = ""] =
      entry.includes("=") || /^CC\d$/i.test(entry)
        ? entry.split("=")
        : [`CC${entries.length === 2 ? k * 2 + 1 : k + 1}`, entry];
    const channel = Number(/^CC([1-4])$/i.exec(name.trim())?.[1]);
    return channel
      ? [
          {
            channel,
            lang: language.trim() ? tagOf(language.trim()) : undefined,
          },
        ]
      : [];
  });
}

/** The address a level of the MPD gives with its BaseURL, against the one around it. */
const based = (node: Element | undefined, base: string): string => {
  const own = child(node, "BaseURL")?.textContent?.trim();
  return own ? new URL(own, base).href : base;
};

const rangeOf = (value?: string | null): ByteRange | undefined => {
  const found = value ? /^(\d+)-(\d+)$/.exec(value.trim()) : null;
  return found ? [Number(found[1]), Number(found[2])] : undefined;
};

/**
 * Whether a set or a Representation is not this player's to play: protected, or marked
 * as needing what it does not do, as a trick mode's set or a thumbnails' is. A color
 * scheme (CICP) asks nothing of it.
 */
const withheld = (node: Element): boolean =>
  children(node, "ContentProtection").length > 0 ||
  children(node, "EssentialProperty").some(
    (property) =>
      !/^urn:mpeg:mpegB:cicp:/.test(property.getAttribute("schemeIdUri") ?? ""),
  );

/**
 * The times of a Representation's segments, as `[time, duration]` in its timescale: from
 * a SegmentTimeline, where it has one, else `count` of one duration from `first`.
 */
function timesOf(
  timeline: Element | undefined,
  length: number,
  first: number,
  count: number,
  until: number,
): Array<[number, number]> {
  const times: Array<[number, number]> = [];
  const add = (time: number, duration: number) => {
    if (times.length >= MOST_SEGMENTS) throw new Error("too many segments");
    times.push([time, duration]);
  };
  if (!timeline) {
    if (!(length > 0)) throw new Error("no segment duration");
    for (let k = 0; k < count; k++) add(first + k * length, length);
    return times;
  }
  const entries = children(timeline, "S");
  let time = 0;
  entries.forEach((entry, at) => {
    time = numberOf(entry, "t", time);
    const duration = numberOf(entry, "d", 0);
    if (!(duration > 0)) throw new Error("a segment with no duration");
    let repeat = numberOf(entry, "r", 0);
    // Repeated until the next entry's time, or the end of the Period.
    if (repeat < 0) {
      const next = entries[at + 1];
      const end = next?.hasAttribute("t") ? numberOf(next, "t", 0) : until;
      repeat = Math.ceil((end - time) / duration) - 1;
    }
    for (let k = 0; k <= repeat; k++, time += duration) add(time, duration);
  });
  return times;
}

/**
 * How a Representation's segments are found, what it inherits from its set and Period
 * read nearest first: its segments, its initialization segment, or its segment index.
 */
function addressed(
  levels: Element[],
  url: string,
  values: Record<string, string | number>,
  periodStart: number,
  periodLength: number,
): Pick<Representation, "init" | "offset" | "segments" | "index"> | undefined {
  // The nearest level's way; each attribute from the nearest level that sets it.
  const nearest = levels.find((level) =>
    ADDRESSING.some((each) => child(level, each)),
  );
  if (!nearest) return undefined;
  const kind = ADDRESSING.find((each) => child(nearest, each))!;
  const nodes = levels
    .map((level) => child(level, kind))
    .filter((node): node is Element => Boolean(node));
  const read = (attribute: string) =>
    nodes.find((node) => node.hasAttribute(attribute))?.getAttribute(attribute);
  const inner = (element: string) =>
    nodes.map((node) => child(node, element)).find(Boolean);
  const scale = Number(read("timescale")) || 1;
  const shift = Number(read("presentationTimeOffset")) || 0;
  const offset = periodStart - shift / scale;
  const at = (time: number) => offset + time / scale;
  const initNode = inner("Initialization");
  const init: Part | undefined = initNode
    ? {
        url: new URL(initNode.getAttribute("sourceURL") ?? "", url).href,
        range: rangeOf(initNode.getAttribute("range")),
      }
    : undefined;

  if (kind === "SegmentBase") {
    const index = rangeOf(read("indexRange"));
    if (!index) return undefined;
    return {
      offset,
      init:
        init ?? (index[0] > 0 ? { url, range: [0, index[0] - 1] } : undefined),
      index: { url, range: index },
    };
  }

  const length = Number(read("duration"));
  const timeline = inner("SegmentTimeline");
  const until = shift + periodLength * scale;
  let listed: () => Segment[];
  if (kind === "SegmentTemplate") {
    const media = read("media");
    if (!media) return undefined;
    const first = Number(read("startNumber") ?? 1);
    const last = Number(read("endNumber"));
    const count = Math.min(
      Math.ceil((periodLength * scale) / length),
      Number.isFinite(last) ? last - first + 1 : Infinity,
    );
    listed = () => {
      let number = first;
      return timesOf(timeline, length, shift, count, until).map(
        ([time, duration]) => ({
          url: new URL(
            fill(media, { ...values, Number: number++, Time: time }),
            url,
          ).href,
          start: at(time),
          end: at(time + duration),
        }),
      );
    };
    const initialization = read("initialization");
    return {
      offset,
      init: initialization
        ? { url: new URL(fill(initialization, values), url).href }
        : init,
      segments: once(listed),
    };
  }
  const entries =
    nodes
      .map((node) => children(node, "SegmentURL"))
      .find((found) => found.length) ?? [];
  listed = () => {
    const times = timesOf(timeline, length, shift, entries.length, until);
    return entries.slice(0, times.length).map((entry, k) => ({
      url: new URL(entry.getAttribute("media") ?? "", url).href,
      range: rangeOf(entry.getAttribute("mediaRange")),
      start: at(times[k][0]),
      end: at(times[k][0] + times[k][1]),
    }));
  };
  return { offset, init, segments: once(listed) };
}

/** A list worked out once, the first time it is asked for. */
const once = <T>(make: () => T): (() => T) => {
  let made: { value: T } | undefined;
  return () => (made ??= { value: make() }).value;
};

/** What an MPD holds that Clover's player plays, or why it cannot: it throws, saying so. */
export function readMpd(text: string, address: string): Presentation {
  // XML, in a document of its own, where nothing runs (a Trusted Types sink).
  const doc = new DOMParser().parseFromString(trusted(text), "application/xml");
  const mpd = doc.documentElement;
  if (
    mpd?.localName !== "MPD" ||
    doc.getElementsByTagName("parsererror").length
  )
    throw new Error("not an MPD");
  if (mpd.getAttribute("type") === "dynamic") throw new Error("a live stream");
  const periods = children(mpd, "Period");
  if (periods.length !== 1) throw new Error(`${periods.length} periods`);
  const [period] = periods;
  const periodStart = seconds(period.getAttribute("start")) ?? 0;
  const duration =
    seconds(mpd.getAttribute("mediaPresentationDuration")) ??
    periodStart + (seconds(period.getAttribute("duration")) ?? 0);
  if (!(duration > 0)) throw new Error("no duration");
  const periodLength =
    seconds(period.getAttribute("duration")) ?? duration - periodStart;
  const periodBase = based(period, based(mpd, address));

  const found: Presentation = { duration, video: [], audio: [], text: [] };
  const seen = { video: 0, audio: 0 };
  for (const set of children(period, "AdaptationSet")) {
    const nodes = children(set, "Representation");
    const attribute = (name: string, node?: Element) =>
      node?.getAttribute(name) ?? set.getAttribute(name) ?? "";
    const mime = attribute("mimeType", nodes[0]);
    const codecs = attribute("codecs", nodes[0]);
    const kind =
      set.getAttribute("contentType") ||
      (/^(wvtt|stpp)/.test(codecs) || mime === "application/ttml+xml"
        ? "text"
        : mime.split("/")[0]);
    const roles = children(set, "Role").map(
      (role) => role.getAttribute("value") ?? "",
    );
    const purposes = children(set, "Accessibility")
      .filter((each) => each.getAttribute("schemeIdUri") === PURPOSE)
      .map((each) => each.getAttribute("value"));
    const setBase = based(set, periodBase);
    const lang = (node?: Element) => {
      const value = attribute("lang", node);
      return value ? tagOf(value) : undefined;
    };

    if (kind === "text") {
      if (withheld(set)) continue;
      const label =
        set.getAttribute("label") ||
        child(set, "Label")?.textContent?.trim() ||
        undefined;
      // One track a set: the first of its Representations that the player reads.
      for (const node of nodes) {
        if (withheld(node)) continue;
        const url = based(node, setBase);
        const type = attribute("mimeType", node);
        const codec = attribute("codecs", node);
        const about = {
          kind:
            roles.includes("caption") || purposes.includes("2")
              ? ("captions" as const)
              : ("subtitles" as const),
          lang: lang(node),
          label: node.getAttribute("label") || label,
        };
        const inMp4 = /^(wvtt|stpp)/.exec(codec)?.[1] as
          | "wvtt"
          | "stpp"
          | undefined;
        if (inMp4 && !/^(text\/vtt|application\/ttml\+xml)$/.test(type)) {
          const id = node.getAttribute("id") ?? "";
          const bandwidth = numberOf(node, "bandwidth", 0);
          const ways = addressed(
            [node, set, period],
            url,
            { RepresentationID: id, Bandwidth: bandwidth },
            periodStart,
            periodLength,
          );
          if (!ways) continue;
          found.text.push({
            ...about,
            format: inMp4,
            representation: {
              id,
              type: `${type || "application/mp4"}; codecs="${codec}"`,
              bandwidth,
              width: 0,
              ...ways,
            },
          });
          break;
        }
        // A file whole, never one in segments, nor one with no address of its own.
        const whole =
          type === "text/vtt"
            ? ("vtt" as const)
            : type === "application/ttml+xml"
              ? ("ttml" as const)
              : undefined;
        if (
          whole &&
          url !== address &&
          !ADDRESSING.some((each) => child(node, each) || child(set, each))
        ) {
          found.text.push({ ...about, format: whole, url });
          break;
        }
      }
      continue;
    }
    if (kind !== "video" && kind !== "audio") continue;
    seen[kind] += 1;
    if (withheld(set)) continue;
    const representations: Representation[] = [];
    for (const node of nodes) {
      if (withheld(node)) continue;
      const id = node.getAttribute("id") ?? "";
      const bandwidth = numberOf(node, "bandwidth", 0);
      const url = based(node, setBase);
      const ways = addressed(
        [node, set, period],
        url,
        { RepresentationID: id, Bandwidth: bandwidth },
        periodStart,
        periodLength,
      );
      if (!ways) continue;
      const type = attribute("mimeType", node);
      const codec = attribute("codecs", node);
      representations.push({
        id,
        type: codec ? `${type}; codecs="${codec}"` : type,
        bandwidth,
        width: numberOf(node, "width", numberOf(set, "width", 0)),
        ...ways,
      });
    }
    if (!representations.length) continue;
    representations.sort((a, b) => a.bandwidth - b.bandwidth);
    found[kind].push({
      representations,
      lang: lang(),
      main: roles.includes("main"),
      described:
        kind === "audio" &&
        (roles.includes("description") || purposes.includes("1")),
      ...(kind === "video" && { captions: channelsOf([set, ...nodes]) }),
    });
  }
  // A kind of media the MPD has but none of whose sets this plays, played without it, would mislead.
  for (const kind of ["video", "audio"] as const)
    if (seen[kind] && !found[kind].length)
      throw new Error(`no ${kind} this player may play`);
  if (!found.video.length && !found.audio.length)
    throw new Error("no video or audio");
  return found;
}

/**
 * The segments a segment index (`sidx`) lists, its bytes those of the index range that
 * begins at `at` in the file, which it finds after any other box there. Refused: an index
 * that lists another index, as a long file may.
 */
export function readIndex(
  bytes: Uint8Array,
  at: number,
  url: string,
  offset: number,
): Segment[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const long = (p: number) =>
    view.getUint32(p) * 2 ** 32 + view.getUint32(p + 4);
  for (let box = 0; box + 8 <= bytes.byteLength; ) {
    let size = view.getUint32(box);
    let p = box + 8;
    if (size === 1) {
      size = long(p);
      p += 8;
    }
    if (size < 8) break;
    if (String.fromCharCode(...bytes.subarray(box + 4, box + 8)) !== "sidx") {
      box += size;
      continue;
    }
    const version = bytes[p];
    const timescale = view.getUint32(p + 8) || 1;
    p += 12;
    let time = version ? long(p) : view.getUint32(p);
    let byte =
      at + box + size + (version ? long(p + 8) : view.getUint32(p + 4));
    p += version ? 16 : 8;
    const count = view.getUint16(p + 2);
    p += 4;
    const segments: Segment[] = [];
    for (let k = 0; k < count; k++, p += 12) {
      const reference = view.getUint32(p);
      if (reference >>> 31) throw new Error("an index of indexes");
      const length = reference & 0x7fffffff;
      const duration = view.getUint32(p + 4);
      segments.push({
        url,
        range: [byte, byte + length - 1],
        start: offset + time / timescale,
        end: offset + (time + duration) / timescale,
      });
      byte += length;
      time += duration;
    }
    return segments;
  }
  throw new Error("no segment index");
}
