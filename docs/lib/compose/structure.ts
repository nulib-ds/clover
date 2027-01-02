/**
 * A IIIF resource's structure, never its words (AGENTS.md, "Agent tools (WebMCP)"): what
 * kind of resource it is, its containers and what paints them, its formats and services,
 * its annotations by motivation, its Ranges, and which properties it has. Counts, and
 * tokens checked against what IIIF defines (a media type's shape, a motivation, a
 * behavior, a service's kind, a language there is), so nothing the resource wrote (a label, a summary, a
 * value, a URL) comes through, however it is written. Any Presentation version: 2's
 * `sequences`,
 * `images`, `@type` and `viewingHint`, 3's and 4's `items`, `type` and `behavior`.
 *
 * Annotations made apart from any Manifest are read too, as Clover opens them (`targets`):
 * an Annotation, an AnnotationPage, or an AnnotationCollection, by the page it holds or
 * is given (`first`), as its caller reads one (`structureRead`, `read-resource.ts`).
 * Presentation 2's AnnotationList and Layer are read as those. A work whose words may be
 * in pages of annotations it only names is told by a few of them, where its caller has
 * read those (`pages`, `pagesNamed`).
 *
 * Bounded: so many containers, annotations and Ranges are read, and the rest counted, or
 * said to be past the limit (`truncated`).
 */

export type ContainerType = "Canvas" | "Timeline" | "Scene";

/** Annotations made apart from any Manifest, as Clover opens them (`core/load.ts`). */
export type AnnotationsType =
  | "Annotation"
  | "AnnotationPage"
  | "AnnotationCollection";

/** An image given by itself, by its `info.json`: its service, as IIIF names one. */
export type ImageServiceType =
  | "ImageService1"
  | "ImageService2"
  | "ImageService3";

export interface Structure {
  type:
    | "Manifest"
    | "Collection"
    | ContainerType
    | AnnotationsType
    | ImageServiceType;
  version?: 2 | 3 | 4;
  /** Its containers, by type: the views it shows. */
  containers: Record<ContainerType, number>;
  /**
   * A Collection's members, by type. Of a Collection in pages (`inPages`), those of its
   * first page, where it holds that, and how many it says it has in all.
   */
  members?: {
    Manifest: number;
    Collection: number;
    inPages?: true;
    total?: number;
  };
  /** The containers painted with each kind of content. */
  painting: {
    image: number;
    video: number;
    audio: number;
    model: number;
    pdf: number;
    text: number;
    other: number;
  };
  /** The media types painted, as `type/subtype`, the first so many. */
  formats: string[];
  /** Its services, by kind: `image-3`, `image-level-2`, `search-2`, `auth-2`. */
  services: string[];
  annotations: {
    /** Annotations it holds, other than what paints its containers. */
    embedded: number;
    /** Annotation pages it names, unread. */
    referenced: number;
    /** Their motivations, as IIIF and Web Annotation name them. */
    motivations: string[];
    /** An AnnotationCollection's `total`: how many annotations it says it has in all. */
    total?: number;
  };
  /**
   * Annotations given as the resource, where Clover opens them: the Manifest each one's
   * target is `partOf` (`manifestOfAnnotation`, `core/annotation-sets.ts`). The Manifests
   * and the views (Canvases, Timelines, Scenes) their targets name, each counted once,
   * and the annotations whose targets name no Manifest, as a georeference's image does.
   */
  targets?: { Manifest: number; views: number; unnamed: number };
  /** Captions: supplementing annotations in WebVTT. */
  captions: number;
  /**
   * Supplementing annotations of text, other than captions, on a view as a whole: its
   * transcription or translation, which Annotations shows to read.
   */
  texts: number;
  /**
   * The same on a region of a view, and no other motivation: its words where they are
   * printed, by line or by word, as OCR gives them. They are on the page, to select and to
   * search, and in the Transcript, to read, where a page has no file of its own; never in
   * Annotations (`isRegionText`, `core/annotations.ts`).
   */
  ocr: number;
  /** Containers with a plain-text rendering: a transcript. */
  transcripts: number;
  /**
   * How many of the pages of annotations its views name were read for its words, a few of
   * them: what is counted of its words is in those alone (`wordsUnread`).
   */
  sampled?: number;
  /**
   * The languages those are in, its captions, texts, OCR and transcripts, where it says: so
   * a page beside its words can be said to have them in English before it is shown.
   */
  languages?: string[];
  /** Containers with a rendering of their own: a download for the page. */
  renderings: number;
  ranges: number;
  behavior: string[];
  viewingDirection?: string;
  /**
   * Canvases with nothing painted on them, where there are any: each shows empty. One
   * named by its `id` alone in a resource made for a page is such a one.
   */
  unpainted?: number;
  /** Containers with a placeholder, or an accompanying, container. */
  placeholder: number;
  accompanying: number;
  /** Where navPlace is, on it or a container. */
  navPlace: boolean;
  /** The IIIF properties it has, by their Presentation 3 names. */
  properties: string[];
  /** Past a limit: what it says is of the first so many. */
  truncated?: true;
}

/** How much is read: past these, the rest is counted or left. */
export const LIMITS = {
  containers: 2000,
  annotations: 20000,
  ranges: 5000,
  formats: 12,
  languages: 24,
  // Of all it writes, how many languages' tags are looked up.
  tags: 500,
};

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : value == null ? [] : [value];

const firstOf = (value: unknown) => (Array.isArray(value) ? value[0] : value);

/** A `type` or `@type`, its namespace dropped: `sc:Manifest` is `Manifest`. */
const typeOf = (value: unknown) => {
  if (!isObject(value)) return undefined;
  const given = value.type ?? value["@type"];
  const first = list(given).find((each) => typeof each === "string");
  return typeof first === "string" ? first.replace(/^[a-z]+:/, "") : undefined;
};

const MOTIVATIONS = new Set([
  "painting",
  "supplementing",
  "commenting",
  "tagging",
  "describing",
  "linking",
  "highlighting",
  "identifying",
  "classifying",
  "editing",
  "moderating",
  "questioning",
  "replying",
  "bookmarking",
  "assessing",
  "georeferencing",
  "contentState",
]);

const BEHAVIORS = new Set([
  "auto-advance",
  "no-auto-advance",
  "repeat",
  "no-repeat",
  "unordered",
  "individuals",
  "continuous",
  "paged",
  "facing-pages",
  "non-paged",
  "multi-part",
  "together",
  "sequence",
  "thumbnail-nav",
  "no-nav",
  "hidden",
  "top",
]);

const DIRECTIONS = new Set([
  "left-to-right",
  "right-to-left",
  "top-to-bottom",
  "bottom-to-top",
]);

/**
 * The properties it may have, by their names in any version, as Presentation 3 names
 * them: `description` is `summary`, `attribution` `requiredStatement`.
 */
const PROPERTIES: Record<string, string> = {
  label: "label",
  summary: "summary",
  description: "summary",
  metadata: "metadata",
  requiredStatement: "requiredStatement",
  attribution: "requiredStatement",
  rights: "rights",
  license: "rights",
  homepage: "homepage",
  related: "homepage",
  seeAlso: "seeAlso",
  rendering: "rendering",
  partOf: "partOf",
  within: "partOf",
  provider: "provider",
  logo: "logo",
  thumbnail: "thumbnail",
  navDate: "navDate",
  navPlace: "navPlace",
  structures: "structures",
  start: "start",
  startCanvas: "start",
};

/** A media type, as `type/subtype` only, when it has that shape; else nothing. */
export function mediaType(value: unknown) {
  if (typeof value !== "string") return undefined;
  const type = value.split(";")[0].trim().toLowerCase();
  return /^[a-z]+\/[a-z0-9][a-z0-9.+-]{0,62}$/.test(type) ? type : undefined;
}

type TagPart = "language" | "script" | "region";

/** What the platform calls each part of a tag, made once: it takes longer than reading one. */
const NAMES: Partial<Record<TagPart, Intl.DisplayNames>> = {};
const nameOf = (type: TagPart, code: string) =>
  (NAMES[type] ??= new Intl.DisplayNames(["en"], {
    type,
    fallback: "none",
  })).of(code);

/**
 * A language's tag, of a language there is, with its script and its region where it has
 * them, each one there is, as the platform knows them; else nothing: a tag's further
 * parts could spell words of the publisher's.
 */
export function languageTag(value: unknown) {
  // The longest there is, `zh-Hant-419`; a word of the publisher's is not read to its end.
  if (typeof value !== "string" || value.length > 40) return undefined;
  const [tag, language, script, region] =
    /^([a-z]{2,3})(?:-([a-z]{4}))?(?:-([a-z]{2}|\d{3}))?$/i.exec(
      value.trim(),
    ) ?? [];
  if (!tag) return undefined;
  const known = (type: TagPart, code?: string) =>
    !code || nameOf(type, code) !== undefined;
  return known("language", language) &&
    known("script", script) &&
    known("region", region?.toUpperCase())
    ? tag
    : undefined;
}

/**
 * What languages are called in English, "Arabic", from tags `languageTag` let through, each
 * once: the platform's own words for each, so none is the publisher's.
 */
export function languageNames(tags: readonly string[]) {
  const names = new Intl.DisplayNames(["en"], { type: "language" });
  return [...new Set(tags.map((tag) => names.of(tag)!))];
}

/** A value that says something: not empty, not null. */
const present = (value: unknown) =>
  value != null &&
  value !== "" &&
  !(Array.isArray(value) && !value.length) &&
  !(isObject(value) && !Object.keys(value).length);

/** A motivation as IIIF names it, its namespace dropped, if it is one. */
const motivationsOf = (annotation: Json) =>
  list(annotation.motivation)
    .map((each) =>
      typeof each === "string" ? each.replace(/^[a-z]+:/, "") : "",
    )
    .filter((each) => MOTIVATIONS.has(each));

/** A service's kinds, by its type, or 2's profile and context. */
function serviceKinds(service: unknown): string[] {
  if (!isObject(service)) return [];
  const type = typeOf(service) ?? "";
  const words = [
    type,
    ...list(service.profile).filter((each) => typeof each === "string"),
    ...list(service["@context"]).filter((each) => typeof each === "string"),
  ].join(" ");
  const kinds: string[] = [];
  const image =
    type.match(/^ImageService(\d)$/)?.[1] ??
    words.match(/iiif\.io\/api\/image\/(\d)/)?.[1];
  if (image) kinds.push(`image-${image}`);
  const level = words.match(/level\s*([0-2])\b|level([0-2])\.json/);
  if (image && level) kinds.push(`image-level-${level[1] ?? level[2]}`);
  const search =
    type.match(/^SearchService(\d)$/)?.[1] ??
    words.match(/iiif\.io\/api\/search\/(\d)\/search/)?.[1];
  if (search) kinds.push(`search-${search}`);
  const complete =
    type.match(/^AutoCompleteService(\d)$/)?.[1] ??
    words.match(/iiif\.io\/api\/search\/(\d)\/autocomplete/)?.[1];
  if (complete) kinds.push(`autocomplete-${complete}`);
  const auth =
    type.match(/^Auth\w*Service(\d)$/)?.[1] ??
    words.match(/iiif\.io\/api\/auth\/(\d)\//)?.[1];
  if (auth) kinds.push(`auth-${auth}`);
  // A service's own services: search's autocomplete, auth's token service.
  for (const inner of list(service.service)) kinds.push(...serviceKinds(inner));
  return kinds;
}

/** Whether a service draws its resource, as Clover finds one that does. */
const isImages = (service: unknown) => {
  if (!isObject(service) || !(service["@id"] ?? service.id)) return false;
  const [type, profile] = [typeOf(service) ?? "", service.profile ?? ""];
  return (
    /ImageService/i.test(type) ||
    /iiif\.io\/api\/image|^"level[012]"$/.test(JSON.stringify(profile)) ||
    (!type && !profile)
  );
};

/**
 * What a body paints: its kind, by its type, else its format's. A PDF is told by its
 * format first, as Clover tells one (`isPdf`, `core/pdf.ts`, which `structure.test.ts`
 * holds this to): IIIF has no type for one, and publishers write Text or Dataset. An image
 * that its image service draws is one, though, whatever its format says its file is.
 */
function kindOf(body: Json): keyof Structure["painting"] {
  const type = (typeOf(body) ?? "").toLowerCase();
  if (
    mediaType(body.format) === "application/pdf" &&
    !(type === "image" && list(body.service).some(isImages))
  )
    return "pdf";
  if (type === "image") return "image";
  if (type === "video" || type === "movingimage") return "video";
  if (type === "sound" || type === "audio") return "audio";
  if (type === "model") return "model";
  if (type === "text" || type === "textualbody" || type === "dataset")
    return "text";
  const format = mediaType(body.format)?.split("/")[0];
  if (format === "image") return "image";
  if (format === "video") return "video";
  if (format === "audio") return "audio";
  if (format === "model") return "model";
  if (format === "text") return "text";
  return "other";
}

/** A body's resources: a Choice's items, a SpecificResource's source. */
function resourcesOf(body: unknown, depth = 0): Json[] {
  if (depth > 4) return [];
  return list(body).flatMap((each) => {
    if (!isObject(each)) return [];
    const type = typeOf(each);
    if (type === "Choice") return resourcesOf(each.items, depth + 1);
    if (type === "SpecificResource")
      return isObject(each.source) ? resourcesOf(each.source, depth + 1) : [];
    return [each];
  });
}

/** Annotations' types, Presentation 2's read as 3's: a list is a page, a Layer a collection. */
const ANNOTATIONS: Readonly<Partial<Record<string, AnnotationsType>>> = {
  Annotation: "Annotation",
  AnnotationPage: "AnnotationPage",
  AnnotationList: "AnnotationPage",
  AnnotationCollection: "AnnotationCollection",
  Layer: "AnnotationCollection",
};

/**
 * The service an `info.json` describes, given by itself: an image. It is told from a
 * Presentation resource by Clover's own rule (`isImageService`, `core/load.ts`, which
 * `structure.test.ts` holds this to): by its type, its protocol or its context, unless
 * one of them says it is a Presentation resource, whose context may list the Image API's
 * beside its own.
 */
export function imageServiceOf(json: Json): ImageServiceType | undefined {
  const said = JSON.stringify(
    ["@context", "type", "@type", "protocol"].map((key) => json[key]),
  );
  if (
    !/ImageService[123]|iiif\.io\/api\/image/.test(said) ||
    /presentation\/\d|"(sc:)?(Manifest|Collection|Canvas|Range|Timeline|Scene)"/.test(
      said,
    )
  )
    return undefined;
  const version =
    said.match(/ImageService([123])/) ??
    said.match(/iiif\.io\/api\/image\/([123])/);
  return `ImageService${(version?.[1] ?? "2") as "1" | "2" | "3"}`;
}

/** Whether what was given is an image by itself, by its `info.json`. */
export const isImageAlone = (
  type: Structure["type"],
): type is ImageServiceType => type.startsWith("ImageService");

/** What else Clover shows, by IIIF's names for it: annotations are told apart first. */
const isPresented = (
  type?: string,
): type is "Manifest" | "Collection" | ContainerType =>
  type === "Manifest" ||
  type === "Collection" ||
  type === "Canvas" ||
  type === "Timeline" ||
  type === "Scene";

/**
 * What Clover shows of what an `info.json` says of its image, other than the image
 * (`core/image-service-content.ts`): its rights and its attribution, and no label.
 */
const KEPT_OF_IMAGE = new Set(["rights", "requiredStatement"]);

/**
 * A Collection's members, as it lists them itself: its `items`, or in Presentation 2 its
 * `members`, alone where it has them, as 2.1 asks, else its Manifests and Collections.
 */
const membersIn = (json: Json) =>
  [list(json.items), list(json.members)].find(({ length }) => length) ?? [
    ...list(json.manifests),
    ...list(json.collections),
  ];

/** An id, as 3 and 4 write it (`id`) or 2 (`@id`); else nothing. */
const idOf = (value: unknown) => {
  const id = isObject(value) ? (value.id ?? value["@id"]) : value;
  return typeof id === "string" && id ? id : undefined;
};

/**
 * Whether a target is a region of its view, at no time, as Clover tells the words printed
 * on a page from those that transcribe it whole (`isRegionText`, `core/annotations.ts`):
 * `xywh` in its address or a selector, or a selector of a shape.
 */
const onRegion = (target: unknown): boolean => {
  const named = isObject(target)
    ? [target, target.source, target.full]
    : [target];
  // Presentation 2 may give a Choice of selectors, its `default` first.
  const selectors = isObject(target)
    ? list(target.selector).flatMap((each) =>
        isObject(each) ? [each, ...list(each.default), ...list(each.item)] : [],
      )
    : [];
  const said = [
    ...named.map(idOf),
    ...selectors.map((each) => (isObject(each) ? each.value : undefined)),
  ].map((each) => (typeof each === "string" ? each.split("#").pop() : ""));
  return (
    !said.some((each) => /(^|&)t=/.test(each!)) &&
    (said.some((each) => /(^|&)xywh=/.test(each!)) ||
      selectors.some((each) => /(Svg|Point)Selector$/.test(typeOf(each) ?? "")))
  );
};

/** Whether a resource is read, and not heard: pages, and nothing that plays. */
export const isStill = ({ containers, painting }: Structure) =>
  containers.Canvas > 0 && !painting.video && !painting.audio;

/**
 * Whether a work may have words that nothing read of it says: in the pages of annotations
 * its views name, where a book's OCR most often is.
 */
export const wordsUnread = (structure: Structure) =>
  isStill(structure) &&
  !structure.captions &&
  !structure.transcripts &&
  !structure.texts &&
  !structure.ocr &&
  structure.annotations.referenced > 0;

/** A Manifest's containers, in its order: 3's and 4's `items`, and 2's canvases. */
const containersIn = (json: Json) => [
  ...list(json.items),
  ...list(json.sequences).flatMap((sequence) =>
    isObject(sequence) ? list(sequence.canvases) : [],
  ),
];

/** What a view paints, in its order: its painting annotations' bodies, or 2's images. */
const paintedIn = (view: Json): Json[] => [
  ...list(view.items).flatMap((page) =>
    isObject(page)
      ? list(page.items).flatMap((each) =>
          isObject(each) ? resourcesOf(each.body) : [],
        )
      : [],
  ),
  ...list(view.images).flatMap((each) =>
    isObject(each) ? resourcesOf(each.resource) : [],
  ),
];

/**
 * The image service an image names, as Presentation 3 writes one in either version of the
 * Image API: its address, its version and its level. Nothing else it says is kept, as it
 * is given to a model beside its resource (`resources`, the preview's answer).
 */
export function pictureServiceOf(
  image: unknown,
): Record<string, string> | undefined {
  const service = isObject(image)
    ? list(image.service).filter(isObject).find(isImages)
    : undefined;
  const id = service && (service["@id"] ?? service.id);
  if (typeof id !== "string" || !/^https?:\/\//.test(id)) return undefined;
  const kinds = serviceKinds(service).join(" ");
  const version = kinds.match(/image-(\d)/)?.[1] ?? "2";
  const level = kinds.match(/image-level-(\d)/)?.[1];
  return {
    ...(version === "3"
      ? { id, type: "ImageService3" }
      : { "@id": id, "@type": `ImageService${version}` }),
    ...(level && { profile: `level${level}` }),
  };
}

/**
 * A picture for a resource that names no `thumbnail` of its own, found as the Cookbook's
 * list finds one (`scripts/build-cookbook.mjs`): its first view's `thumbnail`, where it
 * has an image service, or a Collection's first member's; else the first image that view
 * paints, where it has one, so Clover asks for it only at a size its `info.json` lists;
 * else that view's `thumbnail` at the one size it comes in, which is often small (the
 * V&A's are 100 pixels wide, blurred in a tile of 200; 2026-12-30); else, for a recording,
 * its placeholder's or its accompanying Canvas's. An image painted with no service is never
 * one: it may be the full image, far larger than a tile needs.
 */
export function pictureIn(json: unknown): unknown {
  if (!isObject(json)) return undefined;
  const collection = typeOf(json) === "Collection";
  const view = (collection ? membersIn(json) : containersIn(json))[0];
  if (!isObject(view)) return undefined;
  if (collection) return firstOf(view.thumbnail);
  for (const each of [
    view,
    view.placeholderCanvas ?? view.placeholderContainer,
    view.accompanyingCanvas ?? view.accompanyingContainer,
  ]) {
    if (!isObject(each)) continue;
    const small = firstOf(each.thumbnail);
    const found = [
      small,
      ...paintedIn(each).filter((image) => kindOf(image) === "image"),
    ].find(pictureServiceOf);
    if (found ?? small) return found ?? small;
  }
  return undefined;
}

/**
 * How many members a Collection lists, and how many of them it gives no `thumbnail`, by
 * which alone Clover shows a member's picture: it reads a member only as it opens. None
 * for any other resource.
 */
export function picturesOf(
  json: unknown,
): { members: number; without: number } | undefined {
  if (!isObject(json) || typeOf(json) !== "Collection") return undefined;
  const members = membersIn(json).filter(isObject);
  return {
    members: members.length,
    without: members.filter(({ thumbnail }) => !present(thumbnail)).length,
  };
}

/** The annotations a page holds: 3's and 4's `items`; 2's AnnotationList, `resources`. */
const heldBy = (page: Json) =>
  Array.isArray(page.items)
    ? page.items
    : Array.isArray(page.resources)
      ? page.resources
      : undefined;

/**
 * The addresses of some of the pages of annotations a work's views name, `most` of them,
 * for a caller to read (`structureOf`'s `pages`): from its middle view on, as a book opens
 * and closes with its covers.
 */
export function pagesNamed(json: unknown, most: number): string[] {
  if (!isObject(json)) return [];
  const views = typeOf(json) === "Manifest" ? containersIn(json) : [json];
  const middle = Math.floor(views.length / 2);
  return [...views.slice(middle), ...views.slice(0, middle)]
    .flatMap((view) =>
      isObject(view)
        ? [...list(view.annotations), ...list(view.otherContent)]
        : [],
    )
    .flatMap((page) =>
      isObject(page) && heldBy(page) ? [] : (idOf(page) ?? []),
    )
    .slice(0, most);
}

/**
 * The structure of IIIF JSON; nothing for JSON that is not a resource Clover shows. An
 * AnnotationCollection that only names its first page is read by that page, and a work
 * whose words are in pages it only names by some of them, where its caller has read those
 * (`first`, `pages`): the reader fetches nothing.
 */
export function structureOf(
  json: unknown,
  { first, pages = [] }: { first?: unknown; pages?: readonly unknown[] } = {},
): Structure | undefined {
  if (!isObject(json)) return undefined;
  const given = typeOf(json);
  // Annotations are annotations, whatever context they list, as Clover reads them.
  const type =
    (given ? ANNOTATIONS[given] : undefined) ??
    imageServiceOf(json) ??
    (isPresented(given) ? given : undefined);
  if (!type) return undefined;

  const contexts = list(json["@context"]).filter(
    (each): each is string => typeof each === "string",
  );
  const version = contexts
    .map((each) => Number(each.match(/presentation\/([234])\//)?.[1]))
    .find((each) => each > 0) as Structure["version"];

  const structure: Structure = {
    type,
    ...(version && { version }),
    containers: { Canvas: 0, Timeline: 0, Scene: 0 },
    painting: {
      image: 0,
      video: 0,
      audio: 0,
      model: 0,
      pdf: 0,
      text: 0,
      other: 0,
    },
    formats: [],
    services: [],
    annotations: { embedded: 0, referenced: 0, motivations: [] },
    captions: 0,
    texts: 0,
    ocr: 0,
    transcripts: 0,
    renderings: 0,
    ranges: 0,
    behavior: [],
    placeholder: 0,
    accompanying: 0,
    navPlace: false,
    properties: [],
  };
  const formats = new Set<string>();
  const services = new Set<string>();
  const motivations = new Set<string>();
  const languages = new Set<string>();
  /** The languages of some of its text, a body's or a file's, each looked up once. */
  const tried = new Set<unknown>();
  const readLanguages = (texts: readonly Json[]) => {
    for (const { language } of texts)
      for (const each of list(language)) {
        if (languages.size >= LIMITS.languages || tried.size >= LIMITS.tags)
          return;
        if (tried.has(each)) continue;
        tried.add(each);
        const tag = languageTag(each);
        if (tag) languages.add(tag);
      }
  };
  let annotationsRead = 0;
  const past = () => {
    structure.truncated = true;
  };

  // Its properties, by name, as Presentation 3 calls them.
  const properties = new Set<string>();
  for (const [key, name] of Object.entries(PROPERTIES))
    if (present(json[key]) && (!isImageAlone(type) || KEPT_OF_IMAGE.has(name)))
      properties.add(name);
  if (
    list(json.provider).some((agent) => isObject(agent) && present(agent.logo))
  )
    properties.add("logo");
  structure.properties = [...properties];
  if (properties.has("navPlace")) structure.navPlace = true;

  for (const word of [...list(json.behavior), ...list(json.viewingHint)])
    if (typeof word === "string" && BEHAVIORS.has(word))
      structure.behavior.push(word);
  if (typeof json.viewingDirection === "string") {
    const direction = json.viewingDirection.toLowerCase();
    if (DIRECTIONS.has(direction)) structure.viewingDirection = direction;
  }
  for (const service of [...list(json.service), ...list(json.services)])
    for (const kind of serviceKinds(service)) services.add(kind);

  /** Annotations other than painting, from pages held or named. */
  const readPages = (pages: unknown) => {
    for (const page of list(pages)) {
      if (!isObject(page)) continue;
      const held = heldBy(page);
      if (!held) {
        structure.annotations.referenced++;
        continue;
      }
      for (const annotation of held) readAnnotation(annotation);
    }
  };
  const readAnnotation = (annotation: unknown) => {
    if (!isObject(annotation)) return;
    if (++annotationsRead > LIMITS.annotations) return past();
    const said = motivationsOf(annotation);
    if (said.includes("painting")) return;
    structure.annotations.embedded++;
    for (const motivation of said) motivations.add(motivation);
    if (!said.includes("supplementing")) return;
    const bodies = resourcesOf(annotation.body ?? annotation.resource);
    if (bodies.some((body) => mediaType(body.format) === "text/vtt")) {
      structure.captions++;
      readLanguages(bodies);
    } else if (bodies.some((body) => kindOf(body) === "text")) {
      if (!list(annotation.target ?? annotation.on).some(onRegion))
        structure.texts++;
      // With a motivation besides, words on a region are a note, which Annotations lists.
      else if (list(annotation.motivation).length === 1) structure.ocr++;
      else return;
      readLanguages(bodies);
    }
  };

  /** A container: what paints it, its annotations, its renderings. */
  const readContainer = (container: Json, kind: ContainerType) => {
    structure.containers[kind]++;
    const painted = new Set<keyof Structure["painting"]>();
    // 3's and 4's painting pages, and 2's `images`.
    const annotations = [
      ...list(container.items).flatMap((page) =>
        isObject(page) ? list(page.items) : [],
      ),
      ...list(container.images),
    ];
    for (const annotation of annotations) {
      if (!isObject(annotation)) continue;
      const said = motivationsOf(annotation);
      if (said.length && !said.includes("painting")) {
        readAnnotation(annotation);
        continue;
      }
      for (const body of resourcesOf(annotation.body ?? annotation.resource)) {
        painted.add(kindOf(body));
        const format = mediaType(body.format);
        if (format && formats.size < LIMITS.formats) formats.add(format);
        for (const service of [...list(body.service), ...list(body.services)])
          for (const each of serviceKinds(service)) services.add(each);
      }
    }
    for (const each of painted) structure.painting[each]++;
    if (!painted.size && kind === "Canvas")
      structure.unpainted = (structure.unpainted ?? 0) + 1;
    readPages(container.annotations);
    readPages(container.otherContent);
    const renderings = list(container.rendering).filter(isObject);
    if (renderings.length) structure.renderings++;
    const files = renderings.filter(
      (each) => mediaType(each.format) === "text/plain",
    );
    if (files.length) structure.transcripts++;
    readLanguages(files);
    if (present(container.navPlace)) structure.navPlace = true;
    if (present(container.placeholderCanvas)) structure.placeholder++;
    if (present(container.accompanyingCanvas)) structure.accompanying++;
  };

  const containerType = (value: unknown) => {
    const kind = typeOf(value);
    return kind === "Canvas" || kind === "Timeline" || kind === "Scene"
      ? kind
      : undefined;
  };

  /*
   * Annotations given as the resource, as Clover opens them: where each one's targets
   * are, and the pages it names but does not hold. Ids are held here only to count each
   * once: none leaves the reader.
   */
  const readGiven = (
    json: Json,
    type: AnnotationsType,
    given: unknown,
  ): void => {
    const targets = { Manifest: 0, views: 0, unnamed: 0 };
    structure.targets = targets;
    const manifests = new Set<string>();
    const views = new Set<string>();
    const named = new Set<string>();
    const read = new Set<string>();

    /** Where an annotation's targets are: their views, and the first Manifest each is part of. */
    const readTargets = (annotation: Json) => {
      let manifest = false;
      for (const target of list(annotation.target ?? annotation.on)) {
        const specific =
          isObject(target) &&
          (typeOf(target) ?? "").endsWith("SpecificResource");
        const source = specific ? (target.source ?? target.full) : target;
        const id = idOf(source)?.split("#")[0];
        // A target named by its address alone is a view's, as Clover reads one.
        const kind = typeof source === "string" ? "Canvas" : typeOf(source);
        if (
          id &&
          (kind === "Canvas" || kind === "Timeline" || kind === "Scene")
        )
          views.add(id);
        const part = [
          ...(isObject(source)
            ? [...list(source.partOf), ...list(source.within)]
            : []),
          ...(specific ? list(target.within) : []),
        ].find(
          (each) =>
            idOf(each) && [undefined, "Manifest"].includes(typeOf(each)),
        );
        if (part) {
          manifests.add(idOf(part)!);
          manifest = true;
        }
      }
      if (!manifest) targets.unnamed++;
    };
    const readOne = (annotation: unknown) => {
      if (!isObject(annotation)) return;
      readAnnotation(annotation);
      if (annotationsRead <= LIMITS.annotations) readTargets(annotation);
    };
    /** A page: the annotations it holds, else its address, named and unread. */
    const readPage = (page: unknown) => {
      const held = isObject(page) ? heldBy(page) : undefined;
      const id = idOf(page);
      if (!held) {
        if (id) named.add(id);
        return;
      }
      if (id) read.add(id);
      for (const annotation of held) readOne(annotation);
      const next = idOf(firstOf((page as Json).next));
      if (next) named.add(next);
    };

    if (type === "Annotation") readOne(json);
    else if (type === "AnnotationPage") readPage(json);
    else {
      // Its first page: held, or read by its caller at the address it names; else only
      // named. 2's Layer lists its pages as `otherContent`.
      const own = firstOf(json.first);
      if (isObject(own) && (own.items || own.resources)) readPage(own);
      else if (isObject(given)) {
        readPage(given);
        const at = idOf(own);
        if (at) read.add(at);
      } else readPage(own);
      const last = idOf(firstOf(json.last));
      if (last) named.add(last);
      for (const page of list(json.otherContent)) readPage(page);
      const total = json.total;
      if (typeof total === "number" && Number.isInteger(total) && total >= 0)
        structure.annotations.total = total;
    }
    for (const id of read) named.delete(id);
    structure.annotations.referenced = named.size;
    targets.Manifest = manifests.size;
    targets.views = views.size;
  };

  if (isImageAlone(type)) {
    // One Canvas, painted with the image, as Clover shows it.
    structure.containers.Canvas = 1;
    structure.painting.image = 1;
    for (const kind of serviceKinds(json)) services.add(kind);
  } else if (type === "Collection") {
    const members: NonNullable<Structure["members"]> = {
      Manifest: 0,
      Collection: 0,
    };
    // In pages, as Clover reads one: a Collection that lists none of its own.
    let listed = membersIn(json);
    if (!listed.length && present(json.first)) {
      const page = firstOf(json.first);
      listed = isObject(page) ? membersIn(page) : [];
      members.inPages = true;
      const { total } = json;
      if (typeof total === "number" && Number.isInteger(total) && total > 0)
        members.total = total;
    }
    for (const member of listed) {
      const kind = typeOf(member);
      if (kind === "Manifest" || kind === "Collection") members[kind]++;
    }
    structure.members = members;
  } else if (type === "Manifest") {
    let read = 0;
    for (const container of containersIn(json)) {
      const kind = containerType(container);
      if (!kind || !isObject(container)) continue;
      if (++read > LIMITS.containers) {
        structure.containers[kind]++;
        past();
        continue;
      }
      readContainer(container, kind);
    }
    readPages(json.annotations);
    // Ranges, and the Ranges in them.
    const ranges = [...list(json.structures)];
    while (ranges.length) {
      const range = ranges.shift();
      if (typeOf(range) !== "Range" || !isObject(range)) continue;
      if (++structure.ranges > LIMITS.ranges) {
        structure.ranges--;
        past();
        break;
      }
      ranges.push(
        ...list(range.items).filter((each) => typeOf(each) === "Range"),
      );
    }
  } else if (
    type === "Annotation" ||
    type === "AnnotationPage" ||
    type === "AnnotationCollection"
  )
    readGiven(json, type, first);
  else readContainer(json, type);

  const sample = pages.filter((page) => isObject(page) && heldBy(page));
  if (sample.length) {
    readPages(sample);
    structure.sampled = sample.length;
  }

  structure.formats = [...formats];
  if (languages.size) structure.languages = [...languages];
  structure.services = [...services].sort();
  structure.annotations.motivations = [...motivations];
  return structure;
}
