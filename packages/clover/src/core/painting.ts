import { asArray } from "../lib/asArray";

type Json = Record<string, any>;

/*
 * What paints, read one way wherever Clover reads it: the walk over a container's bodies
 * (`painted-bodies.ts`), a region's image, the Canvas's layout, the Map's overlay and the
 * Scene's models. A leaf, so a part that reads only a thumbnail loads nothing of
 * annotations.
 */

/**
 * Whether a resource is one Clover shows as a view, an item of its Manifest that others
 * paint on: a Canvas, or Presentation 4's Timeline or Scene.
 */
export const isContainer = (resource: Json | null | undefined): boolean =>
  ["Canvas", "Timeline", "Scene"].includes(resource?.type);

/** Presentation 4's groups of several targets (or bodies), each item one of its own. */
export const GROUPS = ["Independents", "Composite", "List"];

/** An annotation's bodies, with Presentation 4's groups unwrapped. */
export function bodiesOf(annotation: Json): Json[] {
  return (asArray(annotation?.body) as Json[]).flatMap((body) =>
    GROUPS.includes(body?.type) ? (asArray(body.items) as Json[]) : [body],
  );
}

/**
 * Whether an annotation paints: `painting` among its motivations, or none said. Read in
 * any case, a workaround for a resource that writes `Painting` (#423), which IIIF does not
 * define, but which can mean nothing else.
 */
export function isPainting(annotation: Json | undefined): boolean {
  const motivations = asArray(annotation?.motivation);
  return (
    !motivations.length ||
    motivations.some((motivation) => /^painting$/i.test(String(motivation)))
  );
}

/** The annotations that paint a container, page by page, in painting order. */
export const paintingsOf = (container: Json | null | undefined): Json[] =>
  (asArray(container?.items) as Json[])
    .flatMap((page) => asArray(page?.items) as Json[])
    .filter(isPainting);

/**
 * A `SpecificResource`'s `ImageApiSelector`: the part of its source it shows (`region`,
 * Cookbook 0299) and how it is turned (`rotation`, 0040), as the Image API writes them. A
 * `region` that is no text names no part, so all of the source is shown.
 */
export function imageApiSelector(
  body: Json | undefined,
): { region?: string; rotation?: string | number } | undefined {
  const selector = (asArray(body?.selector) as Json[]).find(
    (each) => each?.type === "ImageApiSelector",
  );
  return selector && typeof selector.region !== "string"
    ? { rotation: selector.rotation }
    : selector;
}
