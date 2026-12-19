import { trusted } from "../../../../core/trusted";
import { NEAR, type TextCue, escaped } from "./cues";
import { type Sample, boxesIn } from "./mp4";

/**
 * Captions and subtitles a DASH stream carries as text, for Clover's DASH player, which
 * loads this only for a stream that has some: WebVTT in MP4 (`wvtt`) and TTML in MP4
 * (`stpp`), as ISO/IEC 14496-30 puts them in samples, and a TTML file whole. Their cues
 * are WebVTT's as the element takes them (`cues.ts`): TTML's words alone, escaped, its
 * styles and regions left to the cue's defaults, and an image's subtitles not read.
 */

/** Seconds to place a sample's cues on the presentation's time (a Representation's `offset`). */
type Offset = number;

const decoder = () => new TextDecoder();

/**
 * A `wvtt` track's cues: each a sample's, for as long as the sample lasts, its settings and
 * its text as WebVTT wrote them (`vttc`: `sttg`, `payl`). A cue across several samples
 * comes once from each; the player joins them.
 */
export function wvttCues(samples: Sample[], offset: Offset): TextCue[] {
  const read = decoder();
  const cues: TextCue[] = [];
  for (const { data, start, end } of samples)
    for (const cue of boxesIn(data).filter((box) => box.type === "vttc")) {
      let settings = "";
      let raw = "";
      for (const part of boxesIn(data, cue.body, cue.end)) {
        const text = read.decode(data.subarray(part.body, part.end));
        if (part.type === "sttg") settings = text.trim();
        else if (part.type === "payl") raw = text.replace(/\s+$/, "");
      }
      if (raw)
        cues.push({ start: start + offset, end: end + offset, settings, raw });
    }
  return cues;
}

/**
 * An `stpp` track's cues: each sample a TTML document, its times on the track's media
 * timeline (ISO/IEC 14496-30), else, where every cue of it ends before the sample begins
 * and within as long as it lasts, on the sample's own, as some packagers write them. Only
 * what is shown while the sample lasts.
 */
export function stppCues(samples: Sample[], offset: Offset): TextCue[] {
  const read = decoder();
  const cues: TextCue[] = [];
  for (const { data, start, end } of samples) {
    // The document alone, where images or fonts follow it in the sample.
    const text = read.decode(data);
    const close = /<\/(?:[\w.-]+:)?tt\s*>/.exec(text);
    const found = ttmlCues(
      close ? text.slice(0, close.index + close[0].length) : text,
    );
    const length = end - start;
    const own =
      start > NEAR &&
      found.every((cue) => cue.end <= start + NEAR && cue.end <= length + NEAR);
    for (const cue of found) {
      const from = cue.start + (own ? start : 0);
      const to = cue.end + (own ? start : 0);
      const begins = length > 0 ? Math.max(from, start) : from;
      const ends = length > 0 ? Math.min(to, end) : to;
      if (ends > begins)
        cues.push({ ...cue, start: begins + offset, end: ends + offset });
    }
  }
  return cues;
}

const TTP = "http://www.w3.org/ns/ttml#parameter";
const XML = "http://www.w3.org/XML/1998/namespace";

/** An element's interval, and whether white space in it is kept as written. */
interface Scope {
  begin: number;
  end: number;
  keep: boolean;
}

/** A piece of a paragraph's words, when it is shown, and whether its white space is kept. */
interface Piece {
  text: string;
  begin: number;
  end: number;
  keep: boolean;
}

/**
 * A TTML document's cues, their times as it gives them: each paragraph (`p`) a cue, or
 * several where its spans are timed apart, its line breaks (`br`) kept. Times inherit as
 * TTML's do: a child's from its parent's begin, the children of a `seq` one after
 * another; and are read in each form TTML writes (`00:00:01.5`, `00:00:01:12`, `1.5s`,
 * `30f`, `90000t`), by its frame rate, sub-frames and ticks. None from a file that is not
 * TTML.
 */
export function ttmlCues(xml: string): TextCue[] {
  // XML, in a document of its own, where nothing runs (a Trusted Types sink).
  const doc = new DOMParser().parseFromString(trusted(xml), "application/xml");
  const tt = doc.documentElement;
  if (tt?.localName !== "tt" || doc.getElementsByTagName("parsererror").length)
    return [];
  const parameter = (name: string) =>
    tt.getAttributeNS(TTP, name) || tt.getAttribute(`ttp:${name}`);
  const named = Number(parameter("frameRate"));
  const [times, per] = (parameter("frameRateMultiplier") ?? "1 1")
    .split(/\s+/)
    .map(Number);
  const frames = (named || 30) * ((times || 1) / (per || 1));
  const subFrames = Number(parameter("subFrameRate")) || 1;
  const ticks =
    Number(parameter("tickRate")) || (named ? frames * subFrames : 1);
  /** Seconds in each unit an offset time may count. */
  const units: Record<string, number> = {
    h: 3600,
    m: 60,
    s: 1,
    ms: 0.001,
    f: 1 / frames,
    t: 1 / ticks,
  };

  const time = (value: string | null): number | undefined => {
    const clock =
      value &&
      /^(\d+):(\d{2}):(\d{2})(?:(\.\d+)|:(\d+)(?:\.(\d+))?)?$/.exec(
        value.trim(),
      );
    if (clock) {
      const [, h, m, s, fraction, frame, sub] = clock;
      return (
        Number(h) * 3600 +
        Number(m) * 60 +
        Number(s) +
        Number(fraction ?? 0) +
        (Number(frame ?? 0) + Number(sub ?? 0) / subFrames) / frames
      );
    }
    const counted =
      value && /^(\d+(?:\.\d+)?)(h|ms|m|s|f|t)$/.exec(value.trim());
    return counted ? Number(counted[1]) * units[counted[2]] : undefined;
  };

  /** An element's interval within its parent's, from `from`: its parent's begin, or a `seq`'s last child's end. */
  const scopeOf = (element: Element, parent: Scope, from: number): Scope => {
    const begin = time(element.getAttribute("begin"));
    const end = time(element.getAttribute("end"));
    const length = time(element.getAttribute("dur"));
    const start = from + (begin ?? 0);
    const stop =
      end !== undefined
        ? from + end
        : length !== undefined
          ? start + length
          : parent.end;
    const space =
      element.getAttributeNS(XML, "space") || element.getAttribute("xml:space");
    return {
      begin: Math.max(start, parent.begin),
      end: Math.min(stop, parent.end),
      keep: space ? space === "preserve" : parent.keep,
    };
  };

  /** The children of an element, each with its scope, as `par` or `seq` times them. */
  const timed = (element: Element, scope: Scope) => {
    const seq = element.getAttribute("timeContainer") === "seq";
    let from = scope.begin;
    return Array.from(element.children).map((each) => {
      const own = scopeOf(each, scope, from);
      if (seq) from = own.end;
      return [each, own] as const;
    });
  };

  const cues: TextCue[] = [];
  const paragraph = (p: Element, scope: Scope) => {
    const pieces: Piece[] = [];
    const gather = (node: Node, within: Scope) => {
      node.childNodes.forEach((each) => {
        if (each.nodeType === 3) {
          const text = within.keep
            ? (each.nodeValue ?? "")
            : (each.nodeValue ?? "").replace(/[ \t\r\n]+/g, " ");
          pieces.push({ ...within, text });
        } else if (each.nodeType === 1) {
          const element = each as Element;
          if (element.localName === "br")
            pieces.push({ ...within, text: "\n", keep: true });
          else if (element.localName === "span")
            gather(element, scopeOf(element, within, within.begin));
        }
      });
    };
    gather(p, scope);
    // Where its pieces' times part, its words for each stretch.
    const edges = [
      ...new Set([
        scope.begin,
        scope.end,
        ...pieces.flatMap(({ begin, end }) => [begin, end]),
      ]),
    ]
      .filter((edge) => edge >= scope.begin && edge <= scope.end)
      .sort((a, b) => a - b);
    for (let k = 0; k + 1 < edges.length; k++) {
      const [from, to] = [edges[k], edges[k + 1]];
      // White space TTML collapses, once across pieces too.
      const words = pieces
        .filter(({ begin, end }) => begin <= from && end >= to)
        .reduce(
          (all, { text, keep }) =>
            all + (!keep && /\s$/.test(all) ? text.replace(/^ /, "") : text),
          "",
        )
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .join("\n");
      if (!words) continue;
      const raw = escaped(words);
      const last = cues[cues.length - 1];
      if (last && last.raw === raw && Math.abs(last.end - from) <= NEAR)
        last.end = to;
      else cues.push({ start: from, end: to, settings: "", raw });
    }
  };
  const walk = (element: Element, scope: Scope) => {
    if (scope.end <= scope.begin) return;
    if (element.localName === "p") paragraph(element, scope);
    else
      for (const [child, own] of timed(element, scope))
        if (child.localName !== "metadata") walk(child, own);
  };
  const body = Array.from(tt.children).find(
    (each) => each.localName === "body",
  );
  if (body)
    walk(body, scopeOf(body, { begin: 0, end: Infinity, keep: false }, 0));
  return cues;
}
