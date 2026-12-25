import {
  convertLanguageMapping,
  convertPresentation2,
} from "@iiif/parser/presentation-2";

import { asArray } from "../lib/asArray";

/*
 * Presentation 2, read as 3 by `@iiif/parser`'s reader of 2, in a chunk loaded only for
 * it, so a page reading Presentation 3 or 4 carries none of this. It imports nothing of
 * `upgrade.ts`, which would put that in a chunk of its own on every page that upgrades.
 * What that reader leaves out, or makes up, is put right here (`keepPresentation2`), as
 * IIIF's changes from 2 to 3 say: `within` is `partOf`, `related` is `homepage`, a `logo`
 * is a provider's, and Mirador 2's annotations name their Canvas's Manifest.
 */

const PRESENTATION_2 = "http://iiif.io/api/presentation/2/context.json";
const PRESENTATION_3 = "http://iiif.io/api/presentation/3/context.json";

type Json = Record<string, any>;

/**
 * A Presentation 2 resource as the reader of 2 is given it: with 2's context alone where it
 * lists others. The reader names a resource by its `profile` and `@context` before its
 * `@type`, so a Manifest whose context lists the Image API's beside 2's (valid JSON-LD,
 * where its images' services are Image 2) would be read as an image service (#423). 2's
 * context is all the reader reads it for.
 */
export const forReader = (resource: unknown) =>
  resource && Array.isArray((resource as Record<string, unknown>)["@context"])
    ? { ...(resource as object), "@context": PRESENTATION_2 }
    : resource;

/**
 * A copy, as the reader of 2 changes what it is given. An image that a service draws goes
 * without a format that is no image's, its file's (a PDF's), which the reader would type
 * it by, as text.
 */
const copy = (value: unknown) =>
  JSON.parse(JSON.stringify(value), (_, each) => {
    if (
      each?.["@type"] === "dctypes:Image" &&
      each.service &&
      !/^image\//.test(each.format)
    )
      delete each.format;
    return each;
  });

/**
 * `resource`, Presentation 2, read as 3, on a copy, so the caller's object is never
 * changed. A page of 2 that `upgradePage` holds in a Canvas of its own, under the page's
 * context (no resource of 2 writes `type`), is that Canvas as 3 writes it, each page in it
 * read alone.
 */
export function readPresentation2(resource: unknown): unknown {
  const given = forReader(resource) as Json;
  if (given?.type !== "Canvas") return convertPresentation2(copy(given));
  return {
    ...given,
    "@context": PRESENTATION_3,
    items: asArray<Json>(given.items).map((page) => ({
      ...(convertPresentation2(
        copy({ ...page, "@context": PRESENTATION_2 }),
      ) as Json),
      "@context": undefined,
    })),
  };
}

/** A reference's address: a string, or an object's `@id` (or `id`). */
const idOf = (value: unknown): string | undefined =>
  typeof value === "string"
    ? value
    : ((value as Json)?.["@id"] ?? (value as Json)?.id);

/**
 * A label of 2 (a string, a value in a language, or several), as a language map. Typed as
 * Clover's JSON, so no declaration of this module names the parser's own types.
 */
const labelOf = (value: unknown): { label?: Json } => {
  const label = (value as Json)?.label;
  return label === undefined ? {} : { label: convertLanguageMapping(label) };
};

/** The kinds `within` names by their own `@type`. */
const TYPES: Record<string, string> = {
  "sc:Collection": "Collection",
  "sc:Manifest": "Manifest",
  "sc:Layer": "AnnotationCollection",
};

/** What holds a resource, where its `within` names it by its address alone. */
const HOLDERS: Record<string, string> = {
  "sc:Collection": "Collection",
  "sc:Manifest": "Collection",
  "sc:Canvas": "Manifest",
  "sc:AnnotationList": "AnnotationCollection",
};

/**
 * What a resource is `within`, as `partOf`: each, in its order, by its address, or as an
 * object with its label. The reader keeps only a Manifest's Collection named by its address.
 */
const partOf = (given: Json): Json[] =>
  asArray(given.within).flatMap((within) => {
    const id = idOf(within);
    const type = TYPES[(within as Json)?.["@type"]] ?? HOLDERS[given["@type"]];
    return id && type ? [{ id, type, ...labelOf(within) }] : [];
  });

/**
 * What a resource links to as `related`, as its `homepage` (IIIF's change 1.2.7): each a
 * web page, with its label, format and language where it gives them. The reader puts the
 * first in a provider it makes up, and a string's address is lost there.
 */
const homepageOf = (given: Json): Json[] =>
  asArray(given.related).flatMap((related) => {
    const id = idOf(related);
    const { format, language } = (
      typeof related === "object" ? related : {}
    ) as Json;
    return id
      ? [
          {
            id,
            type: "Text",
            ...labelOf(related),
            ...(format && { format }),
            ...(language && { language: asArray(language) }),
          },
        ]
      : [];
  });

/** The provider the reader of 2 makes up to hold `related` and `logo`. */
const MADE_UP = "http://example.org/provider";

/**
 * The resource's providers, but the one the reader made up: kept only for a `logo`, which
 * 3 and 4 give a provider alone (IIIF's change 1.2.12), and then without the `related`
 * page it was given as its homepage, which is the resource's own.
 */
const providersOf = (read: Json): Json[] =>
  asArray<Json>(read.provider).flatMap((agent) => {
    if (agent?.id !== MADE_UP) return [agent];
    if (!agent.logo) return [];
    const kept = { ...agent };
    delete kept.homepage;
    return [kept];
  });

/** Each part as read, put right from the part of 2 it was read from, at its place. */
const each = (
  given: unknown,
  read: unknown,
  keep: (given: Json, read: Json) => Json,
) =>
  Array.isArray(read)
    ? read.map((part, index) => {
        const was = asArray(given)[index] as Json;
        // One the reader left out or moved is let be, never put right from another.
        return was && (!was["@id"] || was["@id"] === part?.id)
          ? keep(was, part)
          : part;
      })
    : read;

/** One resource of 2, as read, put right, with its own parts. */
function keep(given: Json, read: Json): Json {
  if (!given || typeof given !== "object" || !read || typeof read !== "object")
    return read;
  const kept: Json = { ...read };
  const parts = partOf(given);
  if (parts.length) kept.partOf = parts;
  const pages = homepageOf(given);
  if (pages.length) kept.homepage = pages;
  if (read.provider) {
    const providers = providersOf(read);
    if (providers.length) kept.provider = providers;
    else delete kept.provider;
  }
  switch (given["@type"] ?? given.type) {
    // The Canvas `upgradePage` holds a page of 2 in (`readPresentation2`).
    case "Canvas":
      if (read.items) kept.items = each(given.items, read.items, keep);
      break;
    case "sc:Manifest":
      if (read.items)
        kept.items = each(
          asArray<Json>(given.sequences).flatMap((sequence) =>
            asArray(sequence?.canvases),
          ),
          read.items,
          keep,
        );
      break;
    case "sc:Canvas":
      if (read.annotations)
        kept.annotations = each(given.otherContent, read.annotations, keep);
      break;
    case "sc:AnnotationList":
      if (read.items)
        kept.items = each(given.resources, read.items, keepAnnotation);
  }
  return kept;
}

/**
 * `upgraded`, the Presentation 4 the reader of 2 and the upgrader made of `given`, with
 * what the reader of 2 leaves out or makes up put right: `within` as `partOf`, `related` as
 * `homepage`, no provider but for a `logo`, on the resource and on its Canvases; and on
 * each AnnotationList, given alone or on a Canvas, what its annotations say
 * (`keepAnnotation`).
 */
export const keepPresentation2 = <T>(given: unknown, upgraded: T): T =>
  keep(given as Json, upgraded as Json) as T;

/**
 * `resource`, Presentation 2, as Clover holds it: read as 3 (`readPresentation2`),
 * upgraded from 3 by `from3`, the upgrader `upgrade.ts` holds (so this chunk carries none
 * of its own), and given what the reader of 2 leaves out or makes up (`keepPresentation2`).
 */
export const upgradePresentation2 = (
  resource: unknown,
  from3: (resource: never) => unknown,
) => keepPresentation2(resource, from3(readPresentation2(resource) as never));

/** Several (a list, or a List or Independents of them), each changed; or the one. */
const eachOf = (
  value: unknown,
  change: (part: Json, index: number) => unknown,
) =>
  Array.isArray(value)
    ? value.map(change)
    : /^(List|Independents)$/.test((value as Json)?.type)
      ? {
          ...(value as Json),
          items: asArray((value as Json).items).map(change),
        }
      : change(value as Json, 0);

/** A target with the Manifest its Canvas is `within`, as the Canvas's `partOf`. */
function inManifest(target: Json, manifest: string | undefined) {
  const specific = target?.type === "SpecificResource";
  const canvas = idOf(specific ? target.source : target);
  if (!manifest || !canvas) return target;
  const source = {
    id: canvas,
    type: "Canvas",
    partOf: [{ id: manifest, type: "Manifest" }],
  };
  return specific ? { ...target, source } : source;
}

/** A text body: its `chars` as a TextualBody's `value`. */
const asText = (body: Json) =>
  typeof body?.chars === "string"
    ? {
        type: "TextualBody",
        value: body.chars,
        ...(body.format && { format: body.format }),
        ...(body.language && { language: body.language }),
      }
    : body;

/**
 * An annotation of 2, as read, with what the reader leaves out: the Manifest each target's
 * Canvas is `within` (as Mirador 2 writes one, `on` a SpecificResource), as the Canvas's
 * `partOf`, and a text body's `chars`, as a TextualBody's `value`.
 */
function keepAnnotation(given: Json, read: Json): Json {
  const within = asArray(given.on).map((on) =>
    idOf(asArray((on as Json)?.within)[0]),
  );
  return {
    ...read,
    ...(read.target !== undefined && {
      target: eachOf(read.target, (target, index) =>
        inManifest(target, within[index]),
      ),
    }),
    ...(read.body !== undefined && { body: eachOf(read.body, asText) }),
  };
}

/** A list of one as that one, else as it is. */
const single = (value: unknown) =>
  Array.isArray(value) && value.length === 1 ? value[0] : value;

/**
 * An annotation of 2 given alone, read as 3 writes one (`follow-content.ts`), its one
 * target and its one body each as itself, never a list.
 */
export function readAnnotation2(given: Json): Json {
  const kept = keepAnnotation(
    given,
    readPresentation2({ "@context": PRESENTATION_2, ...given }) as Json,
  );
  return {
    ...kept,
    "@context": undefined,
    type: "Annotation",
    target: single(kept.target),
    ...(asArray(kept.body).length ? { body: single(kept.body) } : {}),
  };
}

/**
 * A list as `loadAnnotationPages` is given one of 2: one with its annotations under 2's
 * context, which `upgradePage` reads it by, else its address, to fetch.
 */
const listOf = (list: unknown): Json | string =>
  (list as Json)?.resources
    ? { ...(list as Json), "@context": PRESENTATION_2 }
    : (idOf(list) ?? (list as Json));

/**
 * Presentation 2's annotations given as the content, an AnnotationList or a Layer of
 * lists: named as 4 names it, and what to read its pages from (`loadAnnotationPages`),
 * each list read as a page (`upgradePage`). A Layer's lists are those it lists
 * (`otherContent`), else those it pages, from `first` through each list's `next`.
 */
export function annotationsOf2(given: Json) {
  const layer = given["@type"] === "sc:Layer";
  const content = {
    id: idOf(given),
    type: layer ? "AnnotationCollection" : "AnnotationPage",
    ...labelOf(given),
  };
  return {
    content,
    pages: !layer
      ? listOf(given)
      : given.otherContent
        ? asArray(given.otherContent).map(listOf)
        : given.first?.resources
          ? listOf(given.first)
          : { ...content, first: given.first },
  };
}
