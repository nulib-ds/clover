import { isFor } from "docs/lib/compose/published";
import { addressOf, jsonOf } from "docs/lib/compose/read-resource";
import { pageAddress } from "docs/lib/live-code";

/**
 * Links that open annotations, or another resource, in Clover on its own site: by the
 * address the resource is published at, however long it is, or carrying a few annotations
 * in the link itself, which works with nothing put online. Browsers and what links are
 * pasted into hold an address to about 2,000 characters (Mat, 2026-12-31: "keep in mind
 * that browsers have a 2000 character limit. large annotation pages and manifests would
 * easily go beyond things."), so past that there is no such link, and a file with an
 * address of its own is the way.
 */

/** The longest link that carries its annotations, whole, in characters. */
export const LINK_MOST = 2000;

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Clover's site, opened on what is at an address: a plain address, as IIIF has one. */
export const openIn = (address: string) =>
  `${pageAddress("/")}?iiif-content=${encodeURIComponent(address)}`;

/**
 * JSON as a link carries it: base64url, with what is past ASCII, and any "%", escaped as
 * JSON has it, so a reader that undoes `encodeURIComponent` first, as the Content State
 * API has one do, finds nothing to undo. Encoding every quote and brace that way too, as
 * the specification's own example does, takes half as many characters again.
 */
const encoded = (json: unknown) =>
  btoa(
    JSON.stringify(json).replace(
      /[%\u007f-\uffff]/g,
      (each) => `\\u${each.charCodeAt(0).toString(16).padStart(4, "0")}`,
    ),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/**
 * A link that opens a work in Clover from where it is published: by its address, or by the
 * content state that says where in it to open. Nothing for one given whole, as JSON, which
 * is nowhere a link could open it. Asked how to send a sister the print it had just shown,
 * with nothing to sign up for, an assistant had none to give (2026-12-31).
 */
export function linkTo(work: string | undefined): string | undefined {
  if (!work || !addressOf(work)) return undefined;
  const state = jsonOf(work);
  const link = openIn(state ? encoded(state) : work.trim());
  return link.length <= LINK_MOST ? link : undefined;
}

/** The Manifests a target says its Canvas is part of, or each of several targets does. */
const partsOf = (target: unknown): unknown[] =>
  Array.isArray(target)
    ? target.flatMap(partsOf)
    : isRecord(target)
      ? [(isRecord(target.source) ? target.source : target).partOf]
      : [undefined];

/**
 * A target in as few characters as Clover reads the same place from: a Canvas with the
 * fragment in its `id`, as IIIF writes one, which says the Manifest it is in, or, where
 * another has (`named`), that `id` alone. Of several, `once` says that the first is enough
 * to name it for the rest.
 */
const brief = (target: unknown, named: boolean, once: boolean): unknown => {
  if (Array.isArray(target))
    return target.map((each, at) =>
      brief(each, named || (once && at > 0), once),
    );
  if (!isRecord(target)) return target;
  const { type, source, selector, ...more } = target;
  if (type !== "SpecificResource")
    return named && target.partOf ? target.id : target;
  const canvas = isRecord(source) ? source : { id: source };
  if (
    typeof canvas.id !== "string" ||
    canvas.id.includes("#") ||
    !isRecord(selector) ||
    selector.type !== "FragmentSelector" ||
    Object.keys(more).length > 0
  )
    return named ? { ...target, source: canvas.id } : target;
  const id = `${canvas.id}#${String(selector.value)}`;
  return named || !isRecord(source) ? id : { ...source, id };
};

/** A body without saying it is plain text, where nothing in its words reads as more. */
const plainly = (body: unknown): unknown => {
  if (Array.isArray(body)) return body.map(plainly);
  if (!isRecord(body) || body.format !== "text/plain") return body;
  if (/[<&]/.test(String(body.value))) return body;
  const rest = { ...body };
  delete rest.format;
  return rest;
};

/**
 * A link that opens a page of annotations and carries it whole, or nothing where that is
 * longer than a link holds. One Manifest is named once, by the first annotation on it,
 * which is all Clover needs to open the page; annotations across several each name theirs.
 * A reply to one of them says the number it has here.
 */
export function linkCarrying(page: Json): string | undefined {
  const items = (Array.isArray(page.items) ? page.items : []).filter(isRecord);
  if (page.type !== "AnnotationPage" || !items.length) return undefined;
  const numbers = new Map(
    items.map(({ id }, index) => [id, `#${index + 1}`] as const),
  );
  const named = new Set(
    items
      .filter(({ target }) => !numbers.has(target))
      .flatMap(({ target }) =>
        partsOf(target).map((each) => JSON.stringify(each ?? null)),
      ),
  );
  // None names a Manifest, so nothing would open: but a georeference, which has its image.
  if (
    named.has("null") &&
    named.size === 1 &&
    !items.some((each) => isFor(each, /georeferencing/))
  )
    return undefined;
  const naming =
    named.size === 1
      ? items.findIndex(({ target }) => partsOf(target).some(Boolean))
      : -1;
  const link = `${pageAddress("/")}?iiif-content=${encoded({
    id: "urn:clover",
    type: "AnnotationPage",
    ...(page.label !== undefined && { label: page.label }),
    items: items.map((annotation, index) => ({
      ...annotation,
      id: `#${index + 1}`,
      ...(annotation.body !== undefined && { body: plainly(annotation.body) }),
      ...(annotation.target !== undefined && {
        target:
          numbers.get(annotation.target) ??
          brief(
            annotation.target,
            naming >= 0 && index !== naming,
            index === naming,
          ),
      }),
    })),
  })}`;
  return link.length <= LINK_MOST ? link : undefined;
}
