import type { Container, Manifest } from "./presentation";
import { isPresentation4, toPresentation4 } from "./presentation";
import { type CloverRequest, fetchJson } from "./request";
import { asArray } from "../lib/asArray";

/**
 * Annotation pages a Manifest only references, fetched when their Canvas is shown and
 * embedded where the reference was.
 *
 * The Manifest is never mutated. Embedding copies the path to the page (Manifest → its
 * `items` → the Canvas → its page list) and shares everything else, so selectors memoized
 * on object identity recompute for that Canvas and nothing more.
 */

type Page = { id?: string; type?: string; items?: unknown[] };
type PageList = "items" | "annotations";

const isReference = (page: Page) =>
  Boolean(page?.id) && page.type === "AnnotationPage" && !page.items;

/** The referenced pages of some Canvases, as `[canvasId, list, pageId]`. */
export function referencedPages(
  canvases: Container[],
): Array<[string, PageList, string]> {
  const found: Array<[string, PageList, string]> = [];
  for (const canvas of canvases) {
    for (const list of ["items", "annotations"] as PageList[]) {
      for (const page of asArray<Page>((canvas as Record<string, any>)[list])) {
        if (isReference(page)) found.push([canvas.id, list, page.id!]);
      }
    }
  }
  return found;
}

/**
 * A fetched page in Clover's shape. The upgrader works on containers, so the page is
 * upgraded inside a Canvas of its own and taken back out.
 */
export async function fetchPage(
  id: string,
  canvasId: string,
  request: CloverRequest | undefined,
  signal?: AbortSignal,
): Promise<Page> {
  return upgradePage(await fetchJson(request, id, signal), canvasId);
}

/**
 * A page as Clover holds it: upgraded to Presentation 4, inside a Canvas of its own. A
 * Presentation 2 AnnotationList, under 2's context, is read there as 2's
 * (`readPresentation2`), so the first view carries nothing of 2.
 */
export async function upgradePage(
  json: unknown,
  canvasId = "urn:clover:annotation-page",
): Promise<Page> {
  const page = json as Page & { "@context"?: unknown };
  if (isPresentation4(page)) return page;
  const canvas = await toPresentation4<Record<string, any>>({
    "@context":
      page["@context"] ?? "http://iiif.io/api/presentation/3/context.json",
    id: canvasId,
    type: "Canvas",
    items: [{ ...page, "@context": undefined }],
  });
  return canvas.items?.[0] ?? page;
}

type Part = { id?: string; [key: string]: unknown };

/**
 * The fetched page, with what the Manifest's reference to it says that the page does not:
 * its `label`, and its `partOf` (Cookbook 0309: its AnnotationCollection's `label`, given
 * in the Manifest so a viewer can name the group before fetching anything), each part
 * the page names filled in from the reference's.
 */
function withReference(page: Page, reference: Page): Page {
  const own = page as Page & { label?: unknown; partOf?: unknown };
  const given = reference as Page & { label?: unknown; partOf?: unknown };
  const listed = (value: unknown): Part[] =>
    Array.isArray(value) ? value : value ? [value as Part] : [];
  const parts = listed(own.partOf);
  const told = listed(given.partOf);
  const partOf = [
    ...parts.map((part) => ({
      ...told.find((each) => each.id && each.id === part.id),
      ...part,
    })),
    ...told.filter((each) => !parts.some((part) => part.id === each.id)),
  ];
  return {
    ...page,
    ...(own.label === undefined &&
      given.label !== undefined && { label: given.label }),
    ...(partOf.length && { partOf }),
  } as Page;
}

/** The Manifest with one page embedded in place of its reference. */
export function embedPage(
  manifest: Manifest,
  canvasId: string,
  list: PageList,
  page: Page,
): Manifest {
  let changed = false;
  const items = ((manifest.items ?? []) as Array<Record<string, any>>).map(
    (canvas) => {
      if (canvas.id !== canvasId) return canvas;
      const pages = asArray<Page>(canvas[list]).map((existing) => {
        if (existing?.id !== page.id || !isReference(existing)) return existing;
        changed = true;
        return withReference(page, existing);
      });
      return changed ? { ...canvas, [list]: pages } : canvas;
    },
  );
  return changed ? ({ ...manifest, items } as Manifest) : manifest;
}
