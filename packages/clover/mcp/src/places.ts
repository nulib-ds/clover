/*
 * A place in a resource, as an answer names one, and the IIIF Clover reads it as.
 *
 * To answer about an item, a model says where to look: a Canvas, a region of it, a time
 * in it, a page of the PDF it paints. It names the Canvas by its place among the resource's
 * (1 is the first) or by its id, a region in the Canvas's own pixels, a time in seconds, and
 * a page of a PDF by its place in the file (1 is the first). Each is checked here against
 * what the resource has, in whichever version of IIIF it came (`iiif.ts`): the Canvas is one
 * of its own, the region lies within its width and height, the time within its duration, and
 * a page is asked for only of a PDF. How many a PDF has is in the file, which is not read
 * here: past its last, Clover opens it at that. What does not hold is said with how to put it
 * right, and nothing is drawn.
 *
 * What holds is written as IIIF that Clover reads today, and nothing is written to the
 * resource itself: a content state, which opens it at the place
 * (`content/docs/content-state.mdx`), and an AnnotationPage of annotations made in the
 * conversation, labeled as the conversation's, which a Root lists with the resource's
 * own (`content/docs/annotations.mdx`, "Pages of your own"). An annotation's words are
 * plain text, and are marked so, so Clover reads them as text and never as markup.
 *
 * A resource given whole, as JSON, has no address for a content state to name: it opens
 * at a place by its own `start`, as IIIF has a Manifest say where to begin, set on a copy
 * of it (`startingAt`), and the JSON given is left as it was.
 *
 * And the model is told what a place is measured against: the size of each Canvas shown,
 * by its place (`sizesOf`), so a region measured on a smaller copy of a picture is scaled
 * to the Canvas's own pixels, and a time is one it has.
 */
import { parseAnnotationTarget } from "../../src/core/annotations";
import { pdfOfView } from "../../src/core/pdf";
import { type Issue, hinted, titleFrom, unread } from "./engine";
import {
  asList,
  asRecord,
  isAddress,
  itemsOf,
  resourceId,
  resourceType,
} from "./iiif";

export type ContainerType = "Canvas" | "Timeline" | "Scene";

/** One of a resource's containers, as far as a place is checked against it. */
export interface Container {
  id: string;
  type: ContainerType;
  width?: number;
  height?: number;
  /** In seconds. */
  duration?: number;
  /** It paints a PDF, whose pages Clover shows in one column. */
  pdf?: true;
}

/** What a resource gives a place to be in. */
export interface Places {
  /** The resource's type, by IIIF's name for it. */
  type: string;
  /**
   * Where its Manifest is read from: what a content state names its Canvas `partOf`, so
   * Clover opens it from an address that answers. A Canvas, Timeline or Scene given by
   * itself has none, nor a resource given whole, as JSON.
   */
  manifest?: string;
  containers: Container[];
}

/** A place that holds: the container, and where in it. */
export interface Placed {
  container: Container;
  /** `[x, y, width, height]`, in the container's own pixels. */
  region?: [number, number, number, number];
  /** `[from]` or `[from, to]`, in seconds. */
  time?: [number] | [number, number];
  /** A page of the PDF the container paints, from 1. */
  pdfPage?: number;
}

/** An annotation made in the conversation, at a place that holds. */
export interface Annotated extends Placed {
  text: string;
  language?: string;
}

/** The most text an annotation holds, and the most annotations a view is given. */
export const MOST_TEXT = 1000;
export const MOST_ANNOTATIONS = 50;

/** A label as IIIF writes one: each language's values. */
export type LabelMap = Record<string, string[]>;

/**
 * What annotations made in the conversation are listed under where the call gives them no
 * title: the first one's words, and how many more there are, as a gallery made here is
 * titled by its first items. Never a stock title (Mat, 2026-12-30: "label things more
 * clearly what they actually are"; `AGENTS.md`, "Titles"). They are the call's own words,
 * and the answer says them: the resource's label would be a publisher's there, unmarked.
 */
export const firstWords = (annotations: Annotated[]): LabelMap =>
  titleFrom(
    annotations.map(({ text, language = "none" }) => ({
      label: { [language]: [text.trim().replace(/[\s.]+$/, "")] },
    })),
    1,
  );
/** The page's id, and each annotation's under it: no address answers for either. */
export const CONVERSATION_PAGE = "urn:clover-mcp:conversation";

const CONTAINERS = new Set<string>(["Canvas", "Timeline", "Scene"]);

const size = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;

/** What a Canvas paints, as Clover tells a PDF in it: Presentation 2's `images`, upgraded. */
const paintedBy = (record: Record<string, unknown>) =>
  record.images
    ? {
        items: [
          {
            items: asList(record.images).map((image) => {
              const resource = asRecord(asRecord(image)?.resource);
              const type = resourceType(resource).replace("dctypes:", "");
              return { body: { ...resource, id: resourceId(resource), type } };
            }),
          },
        ],
      }
    : record;

const containerOf = (value: unknown): Container | null => {
  const record = asRecord(value);
  const id = resourceId(record);
  const type = resourceType(record);
  if (!record || !id || !CONTAINERS.has(type)) return null;
  const [width, height, duration] = [
    size(record.width),
    size(record.height),
    size(record.duration),
  ];
  return {
    id,
    type: type as ContainerType,
    ...(width && height && { width, height }),
    ...(duration && { duration }),
    ...(pdfOfView([paintedBy(record)]) && { pdf: true }),
  };
};

/**
 * What a resource gives a place to be in: a Manifest's containers, read from `address`
 * (none for one given whole, as JSON), or a Canvas, Timeline or Scene given by itself.
 * Any other resource has none.
 */
export const placesOf = (json: unknown, address?: string): Places => {
  const type = resourceType(json);
  if (type === "Manifest") {
    return {
      type,
      ...(address && { manifest: address }),
      containers: (itemsOf(json) ?? []).flatMap((item) => {
        const container = containerOf(item);
        return container ? [container] : [];
      }),
    };
  }
  const alone = containerOf(json);
  return { type, containers: alone ? [alone] : [] };
};

/** Why a resource has no place to name, for the agent that named one; nothing where it has. */
export const noPlaces = ({ type, containers }: Places): string | undefined => {
  if (containers.length) return undefined;
  if (type === "Manifest")
    return "This Manifest lists no Canvases, so there is no place in it to name.";
  if (type === "Collection")
    return "A place is in a Manifest's Canvases, and this resource is a Collection: give one of its Manifests as the resource.";
  return `A place is in a Manifest's Canvases, and this resource is ${/^[AEIOU]/.test(type) ? "an" : "a"} ${type}.`;
};

/**
 * The most Canvases an answer gives the size of: of one resource, and of all it shows,
 * shared among them, which leaves one each for as many as a call may name (twenty).
 */
export const MOST_SIZED = 8;
const MOST_SIZED_ALL = 20;

/**
 * The most those sizes come to, in characters, whatever a publisher writes: twenty
 * Canvases whose ids are each as long as `isAddress` lets one be (`preview.test.ts` holds
 * it).
 */
export const SIZES_MOST = 16_000;

/** How many Canvases an answer says of each of the resources it shows. */
export const sizedOf = (resources: number) =>
  Math.min(MOST_SIZED, Math.max(1, Math.floor(MOST_SIZED_ALL / resources)));

/** A container's size, in figures: pixels, and seconds. */
const figuresOf = ({ width, height, duration }: Container) => ({
  ...(width && height && { width, height }),
  ...(duration && { duration }),
});

/** The one size several containers share, in words, or nothing where they differ. */
const sharedSize = ([first, ...rest]: Container[]): string | undefined => {
  const said = JSON.stringify(figuresOf(first));
  if (rest.some((each) => JSON.stringify(figuresOf(each)) !== said))
    return undefined;
  const { width, height, duration } = first;
  const parts = [
    ...(width && height ? [`${width} by ${height}`] : []),
    ...(duration ? [`${duration} seconds long`] : []),
  ];
  return parts.join(" and ") || "with no size";
};

/** A container's size as an answer says it, by its place, as `canvas` names one. */
export interface Sized {
  canvas: number;
  /** Where it is no Canvas: Presentation 4's Timeline or Scene. */
  type?: ContainerType;
  id?: string;
  width?: number;
  height?: number;
  duration?: number;
}

/**
 * The size of a resource's Canvases, as an answer says it: those it opens at or annotates
 * (`shown`) first, then its first few, `most` of them, and of the rest how many there are
 * and their size, where it is one. Figures alone, and beside each its id where that is a
 * web address and nothing else (`isAddress`), which an annotation made across several
 * Manifests names its Canvas by. A resource given whole (no `ids`) is the model's own, so
 * its ids are not said back. One that lists no Canvases says nothing.
 */
export function sizesOf(
  { containers }: Places,
  shown: readonly Container[],
  { most, ids }: { most: number; ids: boolean },
): { canvases?: Sized[]; moreCanvases?: string } {
  if (!containers.length) return {};
  const listed = [...new Set([...shown, ...containers.slice(0, most)])].slice(
    0,
    most,
  );
  const canvases = listed.map((container) => ({
    canvas: containers.indexOf(container) + 1,
    ...(container.type !== "Canvas" && { type: container.type }),
    ...(ids && isAddress(container.id) && { id: container.id }),
    ...figuresOf(container),
  }));
  const among = new Set(listed);
  const rest = containers.filter((container) => !among.has(container));
  if (!rest.length) return { canvases };
  const size = sharedSize(rest);
  const untold = [...(size ? [] : ["size"]), ...(ids ? ["id"] : [])];
  return {
    canvases,
    moreCanvases: `${rest.length} more${size ? `, each ${size}` : ""}.${
      untold.length
        ? ` For another's ${untold.join(" and ")}, show this resource opened at it (\`at\`).`
        : ""
    }`,
  };
}

/** Where a resource is said to begin: a container, and whether at a part of it alone. */
export interface Beginning {
  container: Container;
  /** At a region, a time or a page in it, so not where the container by itself opens. */
  part: boolean;
}

/** A beginning by its container's id, where that is one of the resource's own. */
export const beginningAt = (
  { containers }: Places,
  id: unknown,
  part?: unknown,
): Beginning | undefined => {
  const container = containers.find((each) => each.id === id);
  return container && { container, part: Boolean(part) };
};

/**
 * Where a Manifest says to begin, as Clover reads it (`selectStart`): its `start`, or in
 * Presentation 2 its first Sequence's `startCanvas` alone. A publisher may write anything
 * there, and what Clover's reader cannot take is no beginning.
 */
export const startOf = (
  json: unknown,
  places: Places,
): Beginning | undefined => {
  const record = asRecord(json);
  const start = isVersion2(json)
    ? asRecord(asList(record?.sequences)[0])?.startCanvas
    : record?.start;
  try {
    const { id, rect, t, page } = parseAnnotationTarget(start as string);
    return beginningAt(places, id, rect || t || page);
  } catch {
    return undefined;
  }
};

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Four numbers, as a list, or as a fragment writes them: `xywh=10,20,300,400`. */
const fourOf = (value: unknown): number[] | undefined => {
  const given =
    typeof value === "string" && /^(xywh=)?[\d.]+(,[\d.]+){3}$/.test(value)
      ? value.replace("xywh=", "").split(",").map(Number)
      : value;
  return Array.isArray(given) && given.length === 4 && given.every(isNumber)
    ? given
    : undefined;
};

/** A time, as a number, a list, or as a fragment writes one: `t=42,50`. */
const timeOf = (value: unknown): number[] | undefined => {
  const given =
    typeof value === "string" && /^(t=)?[\d.]+(,[\d.]+)?$/.test(value)
      ? value.replace("t=", "").split(",").map(Number)
      : isNumber(value)
        ? [value]
        : value;
  return Array.isArray(given) &&
    (given.length === 1 || given.length === 2) &&
    given.every(isNumber)
    ? given
    : undefined;
};

/** A page of a PDF, as a number, or as a fragment writes one: `page=131`. */
const pageIn = (value: unknown): number | undefined => {
  const given =
    typeof value === "string" && /^(page=)?\d+$/.test(value)
      ? Number(value.replace("page=", ""))
      : value;
  return isNumber(given) && Number.isInteger(given) && given > 0
    ? given
    : undefined;
};

/** Seconds, to the hundredth, as a fragment writes them. */
const seconds = (value: number) => String(Math.round(value * 100) / 100);

/** What a place takes, each as it is given. */
const PLACE_TAKES = {
  canvas: "1 is the first, or its id",
  region: "[x, y, width, height]",
  time: "seconds, or [from, to]",
  pdfPage: "1 is the file's first",
};
type PlaceKey = keyof typeof PLACE_TAKES;
const PLACE_KEYS = Object.keys(PLACE_TAKES) as PlaceKey[];

/** And an annotation: its words, and its place, beside them or in an `at` of its own. */
const ANNOTATION_TAKES = {
  text: "",
  language: "",
  at: "its place",
  ...PLACE_TAKES,
};

/** A plain `page` may be of a book or of a PDF: each has a name of its own. */
const whichPage = hinted([
  [
    /^page([_-]?number)?$/i,
    "A page of a book is a Canvas, which `canvas` names; a page of a PDF is `pdfPage`.",
  ],
]);

const isGiven = (value: unknown) => value !== undefined && value !== null;

/**
 * A place as an answer gives it, checked against the resource: its container, and the
 * region, the time and the page where it names them. What does not hold is added to
 * `issues`, each with where it is (`at`) and how to put it right, and so is a key no place
 * takes: a place that is not read never ends as the Canvas, whole.
 */
export function placeOf(
  given: unknown,
  at: string,
  places: Places,
  issues: Issue[],
): Placed | undefined {
  const input = asRecord(given);
  if (!input) {
    issues.push({
      level: "error",
      at,
      says: 'A place is an object: { "canvas": 2, "region": [x, y, width, height], "time": [from, to], "pdfPage": 12 }, each where it applies.',
    });
    return undefined;
  }
  const loose = unread(input, at, "A place", PLACE_TAKES, whichPage);
  issues.push(...loose);
  const placed = placedIn(input, (key) => `${at}.${key}`, places, issues);
  return loose.length ? undefined : placed;
}

/**
 * A place as a target writes it, `https://example.org/canvas/2#xywh=120,80,200,180&t=42`,
 * or its fragment alone, on the first Canvas: checked as any place is, all at `at`.
 */
export function placeAt(
  target: string,
  at: string,
  places: Places,
  issues: Issue[],
): Placed | undefined {
  const [id, fragment = ""] = target.trim().split("#");
  if (id && !places.containers.some((each) => each.id === id)) {
    issues.push({
      level: "error",
      at,
      says: `The resource has no Canvas whose \`id\` is ${id}: begin the target with one of its Canvases' own, or with # for the first. A Canvas of another work's is found by that work's address, the passage's \`manifestId\`.`,
    });
    return undefined;
  }
  const said = new URLSearchParams(fragment);
  return placedIn(
    {
      canvas: id || undefined,
      region: said.get("xywh")?.replace("pixel:", ""),
      time: said.get("t") ?? undefined,
    },
    () => at,
    places,
    issues,
  );
}

/** A place's own keys, checked: `at` says where each was given. */
function placedIn(
  input: Partial<Record<PlaceKey, unknown>>,
  at: (key: PlaceKey) => string,
  places: Places,
  issues: Issue[],
): Placed | undefined {
  const wrong = (where: string, says: string) => {
    issues.push({ level: "error", at: where, says });
    return undefined;
  };

  const count = places.containers.length;
  const among =
    count === 1
      ? "The resource has one Canvas"
      : `The resource has ${count} Canvases`;
  const asked = input.canvas;
  const nth =
    typeof asked === "string" && /^\d+$/.test(asked) ? Number(asked) : asked;
  let container: Container | undefined;
  if (asked === undefined || asked === null) container = places.containers[0];
  else if (typeof nth === "number") {
    container = Number.isInteger(nth) ? places.containers[nth - 1] : undefined;
    if (!container)
      return wrong(
        at("canvas"),
        count === 1
          ? `${among}: leave \`canvas\` out, or give 1.`
          : `${among}: \`canvas\` is one's place among them, 1 to ${count}, or its id.`,
      );
  } else {
    container = places.containers.find((each) => each.id === asked);
    if (!container)
      return wrong(
        at("canvas"),
        `${among}, and none has that id: give one's place among them, 1 to ${count}, or leave \`canvas\` out for the first.`,
      );
  }

  const name = `${container.type} ${places.containers.indexOf(container) + 1}`;
  const placed: Placed = { container };
  let holds = true;

  if (isGiven(input.pdfPage)) {
    const pdfPage = pageIn(input.pdfPage);
    const where = at("pdfPage");
    if (!container.pdf) {
      wrong(
        where,
        `${name} paints no PDF, so no page of one to open at: leave \`pdfPage\` out. A page of a book is a Canvas of its own, which \`canvas\` names.`,
      );
      holds = false;
    } else if (!pdfPage) {
      wrong(
        where,
        "`pdfPage` is a page of the PDF by its place in the file, whatever number is printed on it: 1 is the first.",
      );
      holds = false;
    } else placed.pdfPage = pdfPage;
  }

  if (input.region !== undefined && input.region !== null) {
    const region = fourOf(input.region);
    const where = at("region");
    if (container.pdf) {
      wrong(
        where,
        `${name} paints a PDF, which opens at a page of it and not at a region: give \`pdfPage\` in place of \`region\`.`,
      );
      holds = false;
    } else if (!region) {
      wrong(
        where,
        "`region` is [x, y, width, height]: four numbers, in the Canvas's own pixels.",
      );
      holds = false;
    } else {
      const [x, y, width, height] = region;
      if (!container.width || !container.height) {
        wrong(
          where,
          `${name} has no width and height, so no region of it to show: leave \`region\` out.`,
        );
        holds = false;
      } else if (x < 0 || y < 0 || width <= 0 || height <= 0) {
        wrong(
          where,
          "A region's x and y are 0 or more, and its width and height more than 0.",
        );
        holds = false;
      } else if (x + width > container.width || y + height > container.height) {
        wrong(
          where,
          `${name} is ${container.width} by ${container.height}, and this region reaches past it.`,
        );
        holds = false;
      } else placed.region = [x, y, width, height];
    }
  }

  if (input.time !== undefined && input.time !== null) {
    const time = timeOf(input.time);
    const where = at("time");
    if (!time) {
      wrong(where, "`time` is seconds: a number, or [from, to].");
      holds = false;
    } else {
      const [from, to] = time;
      if (!container.duration) {
        wrong(
          where,
          `${name} has no duration, so no time in it to open at: leave \`time\` out.`,
        );
        holds = false;
      } else if (from < 0 || (to !== undefined && to < from)) {
        wrong(
          where,
          "A time is 0 or more, and where it has an end, the end comes after its start: [from, to].",
        );
        holds = false;
      } else if (Math.max(from, to ?? 0) > container.duration) {
        wrong(
          where,
          `${name} is ${seconds(container.duration)} seconds long, and this time reaches past it.`,
        );
        holds = false;
      } else placed.time = to === undefined ? [from] : [from, to];
    }
  }

  return holds ? placed : undefined;
}

/** A language tag, as BCP 47 writes one: `fr`, `pt-BR`, `zh-Hant`. */
const LANGUAGE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;

/** A place's value as it reads, so one written two ways is told for the same. */
const readAs = (key: PlaceKey, value: unknown, { containers }: Places) =>
  JSON.stringify(
    (key === "region"
      ? fourOf(value)
      : key === "time"
        ? timeOf(value)
        : key === "pdfPage"
          ? pageIn(value)
          : containers[Number(value) - 1]?.id) ?? value,
  );

/**
 * An annotation as an answer gives it, checked: plain text, bounded, in a language it may
 * name, at a place that holds. Its place is beside its text, or in an `at` of its own, as
 * the call's own `at` gives one: dropped there, it marked the whole Canvas (2026-12-21).
 * Given both ways it is one where the two read alike, and refused where they differ.
 */
export function annotationOf(
  given: unknown,
  at: string,
  places: Places,
  issues: Issue[],
): Annotated | undefined {
  const input = asRecord(given);
  // What is no object is told a place's shape.
  if (!input) return void placeOf(given, at, places, issues);
  const before = issues.length;
  issues.push(
    ...unread(input, at, "An annotation", ANNOTATION_TAKES, whichPage),
  );
  const own = asRecord(input.at) ?? {};
  if (isGiven(input.at) && !asRecord(input.at))
    placeOf(input.at, `${at}.at`, places, issues);
  issues.push(...unread(own, `${at}.at`, "A place", PLACE_TAKES, whichPage));
  for (const key of PLACE_KEYS)
    if (
      isGiven(own[key]) &&
      isGiven(input[key]) &&
      readAs(key, own[key], places) !== readAs(key, input[key], places)
    )
      issues.push({
        level: "error",
        at: `${at}.at.${key}`,
        says: `\`${key}\` is given twice, in \`at\` and beside \`text\`, and the two differ: give it once.`,
      });
  const read = issues.length === before;
  const placed = placedIn(
    Object.fromEntries(PLACE_KEYS.map((key) => [key, own[key] ?? input[key]])),
    (key) => (isGiven(own[key]) ? `${at}.at.${key}` : `${at}.${key}`),
    places,
    issues,
  );
  const text = typeof input.text === "string" ? input.text.trim() : "";
  let holds = read && Boolean(placed);
  if (!text) {
    issues.push({
      level: "error",
      at: `${at}.text`,
      says: "An annotation has `text`: what it says, as plain text.",
    });
    holds = false;
  } else if (text.length > MOST_TEXT) {
    issues.push({
      level: "error",
      at: `${at}.text`,
      says: `An annotation's text is ${MOST_TEXT.toLocaleString("en-US")} characters at the most: this is ${text.length.toLocaleString("en-US")}.`,
    });
    holds = false;
  }
  const language = input.language;
  if (
    language !== undefined &&
    language !== null &&
    !(typeof language === "string" && LANGUAGE.test(language))
  ) {
    issues.push({
      level: "error",
      at: `${at}.language`,
      says: 'An annotation\'s `language` is a tag for the language its text is in: "fr", "pt-BR".',
    });
    holds = false;
  }
  return holds && placed
    ? {
        ...placed,
        text,
        ...(typeof language === "string" && { language }),
      }
    : undefined;
}

/** A place's fragment, as a target writes it: `xywh=120,80,200,180&t=42,50`. */
export const fragmentOf = ({
  region,
  time,
  pdfPage,
}: Placed): string | undefined => {
  const parts = [
    ...(region ? [`xywh=${region.map(Math.round).join(",")}`] : []),
    ...(time ? [`t=${time.map(seconds).join(",")}`] : []),
    ...(pdfPage ? [`page=${pdfPage}`] : []),
  ];
  return parts.length ? parts.join("&") : undefined;
};

/** What says how a PDF's own fragment is written, as Web Annotation names it. */
const PDF_FRAGMENTS = "http://tools.ietf.org/rfc/rfc3778";

/**
 * That fragment as a selector. One that names a page of a PDF says so (`conformsTo`), as
 * its words are not a Media Fragment's: a viewer that does not know them opens the Canvas.
 */
const selectorOf = (placed: Placed) => {
  const value = fragmentOf(placed);
  return (
    value && {
      type: "FragmentSelector",
      ...(placed.pdfPage && { conformsTo: PDF_FRAGMENTS }),
      value,
    }
  );
};

/** Presentation 3's context, or, for a Timeline or a Scene, 4's, which defines them. */
const contextOf = (type: ContainerType) =>
  `http://iiif.io/api/presentation/${type === "Canvas" ? 3 : 4}/context.json`;

/**
 * A place as a target that says where it is found: the container, in the Manifest it is
 * `partOf`, with where in it as its selector. What Clover follows to open a place given as
 * its content.
 */
const targetOf = (placed: Placed, manifest?: string) => {
  const { container } = placed;
  const source = {
    id: container.id,
    type: container.type,
    ...(manifest && { partOf: [{ id: manifest, type: "Manifest" }] }),
  };
  const selector = selectorOf(placed);
  return selector ? { type: "SpecificResource", source, selector } : source;
};

/**
 * A place as a content state, as Clover writes one of where a view is
 * (`buildContentState`): an annotation whose target is the container, in the Manifest it
 * is `partOf`, with where in it as its selector.
 */
export function stateOf(
  placed: Placed,
  places: Places,
): Record<string, unknown> {
  const { container } = placed;
  return {
    "@context": contextOf(container.type),
    id: `${container.id}#content-state`,
    type: "Annotation",
    motivation: ["contentState"],
    target: targetOf(placed, places.manifest),
  };
}

/**
 * What a Canvas says of itself that a Manifest of one carries, as Clover makes one of a
 * Canvas given by itself: `DESCRIPTIVE` in `packages/clover/src/core/load.ts`, which
 * `places.test.ts` holds this to.
 */
export const DESCRIPTIVE = [
  "summary",
  "metadata",
  "requiredStatement",
  "rights",
  "provider",
  "homepage",
  "seeAlso",
  "rendering",
  "thumbnail",
  "navDate",
  "partOf",
];

/** Whether a resource is in Presentation 2, which says where to begin otherwise. */
export const isVersion2 = (json: unknown) =>
  /^sc:/.test(String(asRecord(json)?.["@type"] ?? ""));

/**
 * A resource given whole, as JSON, opened at a place: a copy of it with its `start` there,
 * as Presentation 3 has a Manifest say where to begin (a Canvas, or a SpecificResource of
 * one with where in it as a selector), which Clover opens at as it opens a content state's
 * target (`selectStart`). A Canvas, Timeline or Scene given by itself is in a
 * Manifest of one, as Clover shows one (`loneCanvas`): the container's own id, label and
 * what it says of itself, so Clover tells it from a Manifest that holds it. Presentation 2
 * says where to begin by its first Sequence's `startCanvas`, a Canvas with no region or
 * time (`isVersion2`); its Canvas by itself has no such place (`noStart`). The JSON
 * given is not changed.
 */
export function startingAt(
  json: Record<string, unknown>,
  placed: Placed,
): Record<string, unknown> {
  const { container } = placed;
  if (isVersion2(json)) {
    const [first, ...rest] = asList(json.sequences);
    return {
      ...json,
      sequences: [{ ...asRecord(first), startCanvas: container.id }, ...rest],
    };
  }
  const source = { id: container.id, type: container.type };
  const selector = selectorOf(placed);
  const start = selector
    ? {
        id: `${container.id}#${selector.value}`,
        type: "SpecificResource",
        source,
        selector,
      }
    : source;
  if (resourceType(json) === "Manifest") return { ...json, start };
  const { "@context": context, ...alone } = json;
  return {
    "@context": context ?? contextOf(container.type),
    id: container.id,
    type: "Manifest",
    label: alone.label ?? { none: [""] },
    ...Object.fromEntries(
      DESCRIPTIVE.filter((key) => alone[key] !== undefined).map((key) => [
        key,
        alone[key],
      ]),
    ),
    items: [alone],
    start,
  };
}

/**
 * Why a resource given whole has no place to open at, where it has none: a Canvas by
 * itself in Presentation 2, whose way of saying where to begin is a Manifest's.
 */
export const noStart = (json: unknown, places: Places): string | undefined =>
  isVersion2(json) && places.type !== "Manifest"
    ? "A Canvas by itself in Presentation 2 has no place to open at: give it in a Manifest, as JSON."
    : undefined;

/**
 * Annotations made in the conversation, as an AnnotationPage of the conversation's own.
 * Each comments, in plain text, on its container at its region, its time or its page,
 * and its label says what they are: the call's `title`, else the first one's words
 * (`firstWords`).
 *
 * A Root lists the page apart from the resource's own annotations, each target the
 * container's id with its fragment. Given `places`, the page stands by itself, to be a
 * view's content: each target also says the Manifest its container is part of, which
 * Clover then opens at the first annotation, picked, and goes to each in turn.
 */
export function pageOf(
  annotations: Annotated[],
  label: LabelMap,
  places?: Places,
): Record<string, unknown> {
  // By itself it is read as a content state is: in 4's context where one is on a Timeline
  // or a Scene, which 4 defines.
  const beyond = annotations.find(
    ({ container }) => container.type !== "Canvas",
  );
  return {
    "@context": contextOf(places && beyond ? beyond.container.type : "Canvas"),
    id: CONVERSATION_PAGE,
    type: "AnnotationPage",
    label,
    items: annotations.map((annotation, index) => {
      const fragment = fragmentOf(annotation);
      return {
        id: `${CONVERSATION_PAGE}:${index + 1}`,
        type: "Annotation",
        motivation: "commenting",
        body: {
          type: "TextualBody",
          value: annotation.text,
          format: "text/plain",
          ...(annotation.language && { language: annotation.language }),
        },
        target: places
          ? targetOf(annotation, places.manifest)
          : fragment
            ? `${annotation.container.id}#${fragment}`
            : annotation.container.id,
      };
    }),
  };
}
