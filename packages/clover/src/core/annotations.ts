import { GROUPS, bodiesOf } from "./painting";
import { asArray } from "../lib/asArray";

/**
 * Where an annotation points, read from any form of Presentation 4 target:
 *
 * - a URI, `canvas#xywh=x,y,w,h` or `canvas#t=start,end`;
 * - a reference, `{ id, type }`, whose id carries the same fragments (what the upgrader
 *   makes of a Presentation 3 string target);
 * - a `SpecificResource`, `{ source, selector }`, with a `FragmentSelector`,
 *   `PointSelector` or `SvgSelector` (or an array of them, of which the first that
 *   applies wins);
 * - several of these, as Presentation 4 groups them (`Independents`, `List`,
 *   `Composite`, which the upgrader makes of a Presentation 3 array), of which this reads
 *   the first; `annotationTargets` (`components/Canvas/track.ts`, with the hotspots that
 *   follow a recording) reads them all.
 *
 * A fragment may give a region and a time at once (`xywh=…&t=…`, both dimensions of a
 * Media Fragment): the region through that stretch of a recording. On a Canvas that paints
 * a PDF it names a page of it as a PDF's own does (`page=131`, RFC 3778), which Web
 * Annotation has a `FragmentSelector` take.
 */
export interface ParsedAnnotationTarget {
  /** The Canvas (or other resource) targeted, without its fragment. */
  id: string;
  point?: { x: number; y: number };
  rect?: { x: number; y: number; w: number; h: number };
  svg?: string;
  /** A media fragment's time, as written: `start` or `start,end`. */
  t?: string;
  /** A page of the PDF the Canvas paints, from 1. */
  page?: number;
}

type Target =
  | string
  | {
      id?: string;
      type?: string;
      source?: string | { id?: string };
      selector?: unknown;
    };

/** `xywh=`, `t=`, or both, or a PDF's `page=`, in a fragment or a selector's value. */
function readFragment(
  id: string,
  fragment: string,
): ParsedAnnotationTarget | null {
  const time = /(?:^|[#&])t=([^&]+)/.exec(fragment);
  const page = /(?:^|[#&])page=(\d+)/.exec(fragment);
  const at = (time || page) && {
    ...(time && { t: time[1] }),
    ...(page && { page: Number(page[1]) }),
  };
  const xywh = /(?:^|[#&])xywh=(?:pixel:)?([^&]+)/.exec(fragment);
  if (xywh) {
    const [x, y, w, h] = xywh[1].split(",").map(Number);
    if ([x, y, w, h].every(Number.isFinite)) {
      return { id, rect: { x, y, w, h }, ...at };
    }
  }
  return at && { id, ...at };
}

/** A URI with its fragment (`#…`, or the `&t=` some publishers append) read. */
function readUri(uri: string): ParsedAnnotationTarget {
  const hash = uri.indexOf("#");
  if (hash >= 0) {
    const id = uri.slice(0, hash);
    return readFragment(id, uri.slice(hash)) ?? { id };
  }
  const query = uri.indexOf("&t=");
  if (query >= 0) return { id: uri.slice(0, query), t: uri.slice(query + 3) };
  return { id: uri };
}

/** A target's first part: the first item of an array or a group, or the target itself. */
const first = (target: any): Target =>
  Array.isArray(target)
    ? first(target[0])
    : GROUPS.includes(target?.type)
      ? first(target.items?.[0])
      : target;

export function parseAnnotationTarget(target: Target): ParsedAnnotationTarget {
  return readTarget(first(target));
}

function readTarget(target: Target): ParsedAnnotationTarget {
  if (typeof target === "string") return readUri(target);
  if (!target || typeof target !== "object") return { id: "" };

  if (target.type !== "SpecificResource" || target.source === undefined) {
    return readUri(target.id ?? "");
  }

  const source =
    typeof target.source === "string"
      ? readUri(target.source)
      : readUri(target.source?.id ?? "");

  for (const raw of asArray(target.selector)) {
    const selector = raw as Record<string, any>;
    /*
     * A point in space (`x`, `y`), in time (Cookbook 0015's `start` at 120.5 seconds:
     * Presentation 4's `instant`, as the upgrader writes Presentation 3's `t`), or both:
     * each read where it is given.
     */
    if (selector?.type === "PointSelector") {
      const [x, y, t] = [
        selector.x,
        selector.y,
        selector.instant ?? selector.t,
      ].map(Number);
      const placed = Number.isFinite(x) && Number.isFinite(y);
      return {
        id: source.id,
        ...(placed ? { point: { x, y } } : {}),
        ...(Number.isFinite(t) ? { t: String(t) } : {}),
      };
    }
    if (selector?.type === "SvgSelector" && selector.value) {
      return { id: source.id, svg: String(selector.value) };
    }
    if (selector?.type === "FragmentSelector" && selector.value) {
      const parsed = readFragment(source.id, String(selector.value));
      if (parsed) return parsed;
    }
  }
  return source;
}

/**
 * Sound's body type: `Audio` in Presentation 4, `Sound` as Presentation 3 named it. Here,
 * with the core every page loads, so Canvas and Items share it without a file of its own.
 */
export const isSound = (type: unknown) => type === "Audio" || type === "Sound";

/** Supplementing alone: text that transcribes what is painted, as OCR does. */
export const supplementsOnly = (motivation: unknown): boolean => {
  const motivations = asArray(motivation);
  return (
    motivations.length > 0 &&
    motivations.every((each) => each === "supplementing")
  );
};

/**
 * OCR's shape (Cookbook 0068): `supplementing` text on a region of its Canvas, a line or
 * a word where it is printed, at no time. A transcription of the whole page (Maktaba's)
 * is not: it is there to read.
 */
export const isRegionText = (
  motivation: unknown,
  target: ParsedAnnotationTarget,
): boolean =>
  supplementsOnly(motivation) &&
  Boolean(target.rect || target.svg || target.point) &&
  !target.t;

export { GROUPS, bodiesOf };
