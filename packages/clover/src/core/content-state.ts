/**
 * IIIF Content State: a link that opens a resource at a place — a Canvas, a region of it,
 * a moment in it, a page of the PDF it paints. Clover reads the forms the spec gives (an
 * annotation with the `contentState` motivation, or its bare target) as JSON or
 * base64url-encoded, and turns them into what to load and where to go once it has
 * (`content-state-reader.ts`, loaded only for one), and writes where the reader is as one
 * (here).
 *
 * @see https://iiif.io/api/content-state/
 */

/** Where to go once a resource has loaded. Consumed once it has been applied. */
export interface Target {
  canvasId: string;
  /** In the Canvas's own coordinates. */
  region?: { x: number; y: number; w: number; h: number };
  /** Seconds into a time-based Canvas. */
  time?: number;
  /** A page of the PDF the Canvas paints, from 1: gone to once the PDF is open. */
  page?: number;
  /** Start playback on arrival (auto-advance from the previous Canvas). */
  autoplay?: boolean;
  /** Glide to the region, where the reader does not ask for less motion, not cut to it. */
  glide?: boolean;
}

export interface ResolvedContentState {
  /** The resource to load: a Manifest or Collection id, or a Canvas id with no `partOf`. */
  id: string;
  type?: string;
  /** With a Collection to load, the member to open in it rather than its first. */
  manifestId?: string;
  target?: Target;
  /**
   * The content state annotation itself, where it carries a body (words its sharer
   * wrote, as Digital Collections' shared links do) and targets a Canvas: shown on the
   * Canvas as an annotation, and picked.
   */
  annotation?: Json;
  /**
   * An annotation the content state targets, by its `id`: a Content Search result, say,
   * its own target where to go. Picked on arrival, or, not yet loaded, once it is: a
   * search's result as its search answers (`Search`).
   */
  pick?: string;
  /**
   * That annotation itself: listed with the content's own annotations, as one of them,
   * where no search answers with it (Mat, 2026-11-12: "it should just relegate to an
   * annotation in the annotation pane").
   */
  sought?: Json;
  /**
   * Every target, where a content state names two or more (Cookbook 0540: two Canvases
   * from two Manifests, to compare): opened on the first, each to be gone to in turn.
   */
  targets?: ContentTargets;
}

/** One of a content state's several targets: a Manifest, and a place in it. */
export interface ContentTarget {
  /** Its own id: the content state's, with its place among the targets. */
  id: string;
  /** Where its Manifest is: the address it is loaded from. */
  manifestId: string;
  /**
   * The id its Manifest gives itself, once loaded, where it is not that address (Cookbook
   * 0540's are `…/manifest.json/manifest.json`, served at `…/manifest.json`).
   */
  manifestAs?: string;
  canvasId?: string;
  /** In the Canvas's own coordinates. */
  region?: { x: number; y: number; w: number; h: number };
  /** Seconds into a time-based Canvas. */
  time?: number;
  /** A page of the PDF the Canvas paints, from 1. */
  page?: number;
}

/** A content state's targets, in its order, and its own `label` where it gives one. */
export interface ContentTargets {
  id: string;
  label?: Record<string, string[]>;
  items: ContentTarget[];
}

type Json = Record<string, any>;

/** A content state as a link carries it: base64url of the URI-encoded JSON, unpadded. */
export function encodeContentState(json: unknown): string {
  return btoa(encodeURIComponent(JSON.stringify(json)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export interface ContentStateOutput {
  /** The content state annotation. */
  json: Record<string, unknown>;
  /** The same, encoded for a URL. */
  encoded: string;
}

/**
 * Where the reader is, as a content state: the Canvas (or Presentation 4's Timeline or
 * Scene, by its `type`) within its Manifest, and the visible region (`xywh=`) or the
 * media time (`t=`) when there is one. Regions are rounded to whole pixels. A Canvas
 * shown on its own, outside a Manifest (one made around it carries its id, `loneCanvas`),
 * is named without a `partOf`.
 */
export function buildContentState({
  manifestId,
  canvasId,
  type = "Canvas",
  region,
  time,
}: {
  manifestId?: string | null;
  canvasId: string;
  type?: string;
  region?: { x: number; y: number; w: number; h: number } | null;
  time?: number | null;
}): ContentStateOutput {
  const source = {
    id: canvasId,
    type,
    ...(manifestId && manifestId !== canvasId
      ? { partOf: [{ id: manifestId, type: "Manifest" }] }
      : {}),
  };
  const fragment =
    time != null && time > 0
      ? `t=${Math.round(time * 100) / 100}`
      : region
        ? `xywh=${[region.x, region.y, region.w, region.h].map(Math.round).join(",")}`
        : null;
  const json = {
    // A Timeline and a Scene are Presentation 4's: Presentation 3 knows only the Canvas.
    "@context": `http://iiif.io/api/presentation/${type === "Canvas" ? 3 : 4}/context.json`,
    id: `${canvasId}#content-state`,
    type: "Annotation",
    motivation: ["contentState"],
    target: fragment
      ? {
          type: "SpecificResource",
          source,
          selector: { type: "FragmentSelector", value: fragment },
        }
      : source,
  };
  return { json, encoded: encodeContentState(json) };
}
