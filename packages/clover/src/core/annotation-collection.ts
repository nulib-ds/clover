import { type AnnotationSet, pageLabel, readPage } from "./annotation-sets";
import { isGeoreferencing } from "./geo-detect";
import type { LanguageMapLike } from "./value";
import { upgradePage } from "./pages";
import { type CloverRequest, fetchJson } from "./request";
import { asArray } from "../lib/asArray";

/**
 * Annotations a host adds to what the Manifest carries: an AnnotationPage, an
 * AnnotationCollection (its pages followed from `first` through `next`), or a list of
 * either, as URLs or objects. Each page becomes one set.
 */

export type AnnotationsInput = string | Record<string, unknown> | unknown[];

type Json = Record<string, any>;

/** A reference's address: a string, or an object's `id` (Presentation 2's `@id`). */
const idOf = (value: unknown): string | undefined =>
  typeof value === "string"
    ? value
    : ((value as Json)?.id ?? (value as Json)?.["@id"]);

/**
 * An item as JSON: an address, or a reference to a page, fetched. Where it can only be a
 * page (`page`, a `first` or a `next`), any reference with no `items` is one, Presentation
 * 2's `{ "@id" }` among them.
 */
async function resolve(
  item: unknown,
  request: CloverRequest | undefined,
  signal?: AbortSignal,
  page?: boolean,
): Promise<Json> {
  const json = item as Json;
  const id = idOf(json);
  if (
    typeof item === "string" ||
    (id && !json.items && (page || json.type === "AnnotationPage"))
  ) {
    return (await fetchJson(request, id!, signal)) as Json;
  }
  return json;
}

/**
 * The pages: a collection's from `first`, or a page and those its `next` leads to, every
 * one of them (Mat, 2026-12-03: "we should not cap this", as 100 left out the pages of a
 * book's transcription past its hundredth), each once: a `next` that leads back ends the
 * walk, and the caller's `signal` stops it.
 */
async function pagesOf(
  json: Json,
  request: CloverRequest | undefined,
  signal?: AbortSignal,
): Promise<Json[]> {
  const type = String(json?.type ?? json?.["@type"] ?? "");
  const collection = /AnnotationCollection/.test(type);
  const pages: Json[] = collection ? [] : [json];
  const seen = new Set<unknown>(collection ? [] : [idOf(json)]);
  let next: unknown = collection ? json.first : json.next;
  while (next) {
    const id = idOf(next);
    if (seen.has(id ?? next)) break;
    seen.add(id ?? next);
    const page = await resolve(next, request, signal, true);
    pages.push(page);
    next = page.next;
  }
  return pages;
}

/** A page loaded: as published (`raw`), as Clover holds it (`page`), and its name. */
export interface LoadedPage {
  raw: Json;
  page: Json;
  label?: LanguageMapLike;
}

/** Every page of the input, each followed, fetched and upgraded once. */
export async function loadAnnotationPages(
  input: AnnotationsInput,
  { request, signal }: { request?: CloverRequest; signal?: AbortSignal } = {},
): Promise<LoadedPage[]> {
  const pages: LoadedPage[] = [];
  for (const item of asArray(input)) {
    const json = await resolve(item, request, signal);
    for (const raw of await pagesOf(json, request, signal)) {
      const page = (await upgradePage(raw)) as Json;
      // Its own name, its Collection's (from the reference too), or the content's.
      const label =
        pageLabel(page, raw === json ? (item as Json) : undefined) ??
        json.label;
      pages.push({ raw, page, label });
    }
  }
  return pages;
}

/** The pages as sets, one a page with something to list, and one for a page given twice. */
export function setsOf(pages: LoadedPage[]): AnnotationSet[] {
  const sets: AnnotationSet[] = [];
  const seen = new Set<string>();
  for (const { page, label } of pages) {
    const id = page.id ?? `added-${sets.length}`;
    if (page.id && seen.has(id)) continue;
    seen.add(id);
    const entries = readPage(page, id);
    if (entries.length) sets.push({ id, label, source: "added", entries });
  }
  return sets;
}

/**
 * The Georeference Extension annotations among the pages, as published: maps to lay on
 * what they target (`georeference-content.ts`), never sets to list.
 */
export const georeferencesIn = (pages: LoadedPage[]): Json[] =>
  pages
    .flatMap(({ raw }) => asArray(raw.items) as Json[])
    .filter(isGeoreferencing);

export async function loadAnnotationSets(
  input: AnnotationsInput,
  options: { request?: CloverRequest; signal?: AbortSignal } = {},
): Promise<AnnotationSet[]> {
  return setsOf(await loadAnnotationPages(input, options));
}
