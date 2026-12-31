import { isWebAddress, jsonOf } from "docs/lib/compose/read-resource";
import { languageTag } from "docs/lib/compose/structure";

/**
 * Annotations a Root or the Viewer is given, or that are the work itself, as Clover reads
 * them (`packages/clover/src/core/annotation-collection.ts`), or what is wrong with them.
 * Where all that is missing is a word that IIIF has every one say, it is put in: JSON given
 * as text in a list, a page or an annotation in it with no `type`, an annotation with no
 * `id`, and a Presentation 2 list with no context. So are an annotation's words where a
 * body is to have them. Until 2027-01-01 each of these was answered as if it held, and
 * Clover showed none of it. What says nothing of where it goes is refused, with how IIIF
 * writes one.
 */

type Json = Record<string, unknown>;
export type Read = { value: unknown } | { error: string };

const PREVIEWED =
  "In a conversation, clover_preview_layout makes one: give it these as `annotations`, beside the work or its layout, and the `layout` it answers with holds the page.";

/**
 * Said of annotations in the few words a preview takes them in
 * (`packages/clover/mcp/src/preview.ts`), or in no form Clover reads: until 2026-12-31 the
 * layout held, its code had them, and the page showed none.
 */
const NO_PAGE = `is the address of an AnnotationPage or an AnnotationCollection, or the page itself, as IIIF: { "type": "AnnotationPage", "items": […] }. ${PREVIEWED}`;

/** Said of a page that has one in those few words: it was published with nothing in it. */
const NO_TARGET = `has a page where not every item says what it is on. In a page, each is as IIIF writes it: { "type": "Annotation", "motivation": "commenting", "body": { "type": "TextualBody", "value": "…" }, "target": "https://…/canvas/1#xywh=10,20,300,400" }. ${PREVIEWED}`;

/**
 * Said of two pages with one address that are not the same: a page put right was given
 * beside the one it was to replace, and both went online, each of its annotations twice,
 * the one put right at an address that nobody had asked for (2027-01-01).
 */
export const TWICE = (id: string) =>
  `has the page at ${id} twice, and the two are not the same. Give that page once, as it is to be.`;

/**
 * Said of one address that two annotations of a page have. An assistant that gave back two
 * of a person's three, with one more, which took the next number it knew of, was told to
 * give the third as well: that had the same number, online, and lost it (2027-01-01).
 */
const ID_TWICE = (id: string) =>
  `has two annotations with the \`id\` ${id}. The one that is online keeps it: leave it out of the other, and that one gets a number of its own.`;

const CONTEXT_2 = "http://iiif.io/api/presentation/2/context.json";
const PAGE = "AnnotationPage";
const TYPES = [PAGE, "AnnotationCollection"];
/** What stands for an id an annotation was given none of, until an export numbers it. */
const MADE = "urn:clover-mcp:annotation:";

const isRecord = (value: unknown): value is Json =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** An annotation's words as a body has them: as they are, in plain text. */
const wordsAs = (value: string, language?: unknown) => ({
  type: "TextualBody",
  value,
  format: "text/plain",
  ...(typeof language === "string" && language && { language }),
});

/** What is given, one or several, but for what says nothing. */
const listOf = (given: unknown) =>
  (Array.isArray(given) ? given : [given]).filter(
    (each) => each && (typeof each !== "object" || Object.keys(each).length),
  );

/**
 * Whether a text is an address: one word, after `//`, or a scheme that names a thing. A
 * person's own word before a colon is no scheme: a tag, `artist:Hokusai`, was taken for an
 * address, and Clover listed nothing (2027-01-01).
 */
const isAddress = (text: string) =>
  /^(?:[a-z][a-z\d+.-]*:\/\/|(?:ark|data|doi|hdl|info|mailto|urn):)\S+$/i.test(
    text.trim(),
  );

/** Whether a body is a person's own words and no more: text that is no address. */
const isWords = (body: unknown): body is string =>
  typeof body === "string" && body.trim() !== "" && !isAddress(body);

/** A text, or a list of them, as one. */
const textOf = (given: unknown) =>
  typeof given === "string"
    ? given
    : Array.isArray(given) &&
        given.length > 0 &&
        given.every((one) => typeof one === "string")
      ? given.join("\n")
      : undefined;

/**
 * Whether what is under a key is words in a language: as IIIF has a label, in a list, or, as
 * a model writes one as often, a text, where the key is a language there is.
 */
const isSaidIn = (language: string, said: unknown) =>
  /^@?none$/.test(language) ||
  (Array.isArray(said)
    ? /^[a-z]{2,3}(?:-[a-z\d]{1,8})*$/i.test(language)
    : languageTag(language) !== undefined);

/**
 * Words by the languages they are in: each language with its text, but for one that has
 * none. An `id` is Indonesian, unless it is an address, or one word that is all a body has
 * (`isBody`), which names what it is.
 */
function byLanguage(
  given: unknown,
  isBody: boolean,
): [string, string][] | undefined {
  const all = isRecord(given)
    ? Object.entries(given).filter(([, each]) => [each].flat().some(Boolean))
    : [];
  const isId = (text: string) =>
    isAddress(text) || (isBody && all.length === 1 && !/\s/.test(text.trim()));
  const said = all.flatMap(([language, each]): [string, string][] => {
    const text = textOf(each);
    return text !== undefined &&
      isSaidIn(language, each) &&
      !(language === "id" && typeof each === "string" && isId(each))
      ? [[language, text]]
      : [];
  });
  return all.length && said.length === all.length ? said : undefined;
}

/** Words in each of their languages, as IIIF has them: a Choice, or a body where it is one. */
function inEach(
  said: [string, string][],
  rest: Json = { format: "text/plain" },
) {
  const items = said.map(([language, value]) => ({
    type: "TextualBody",
    value,
    ...rest,
    ...(!/^@?none$/.test(language) && { language }),
  }));
  return items.length > 1 ? { type: "Choice", items } : items[0];
}

/** A body, where it is words in some other form than IIIF's: as IIIF has them. */
function bodyRead(body: unknown, language?: unknown): unknown {
  if (isWords(body)) return wordsAs(body, language);
  if (!isRecord(body) || !Object.keys(body).length) return body;
  // Each of a Choice is a body of its own, but for another Choice.
  const { type, items } = body;
  if (type === "Choice" && Array.isArray(items)) {
    const read = items.map((each) =>
      isRecord(each) && each.type === type ? each : bodyRead(each, language),
    );
    return read.every((each, at) => each === items[at])
      ? body
      : { ...body, items: read };
  }
  const said = byLanguage(body, true);
  if (said) return inEach(said);
  const { text, chars = text, value = chars, ...rest } = body;
  if (typeof body.value === "string") return body;
  const words = textOf(value);
  if (words !== undefined)
    return { type: "TextualBody", ...rest, value: words };
  const each = byLanguage(value, false);
  return each ? inEach(each, rest) : body;
}

/** What a body says, by which two that say the same are one. */
const saying = (body: unknown) =>
  JSON.stringify(isRecord(body) ? (body.value ?? body.items ?? body) : body);

/**
 * An annotation with its words where Clover reads them. A model that has just given a
 * preview its few words (`text`) writes them so in a page too, or as a `body` that is only
 * text, or as IIIF has a label: each was published with its number and its address, and
 * Clover listed nothing. One that gives both a `value` and a `text` says both.
 */
function worded(one: Json): Json {
  const { text, value, language, body, ...rest } = one;
  const given = listOf(body);
  const bodies = given.map((each) => bodyRead(each, language));
  const own = [...listOf(value), ...listOf(text)];
  // A label is its words where it has no others, and stays what it is called.
  const words = own.length || given.length ? own : listOf(rest.label);
  const said = new Set(bodies.map(saying));
  const more =
    one.bodyValue === undefined
      ? words.flatMap((each) => {
          const inLanguages = byLanguage(each, false);
          // An address is words too, where it is what an annotation says.
          const read =
            typeof each === "string"
              ? each.trim() && wordsAs(each, language)
              : inLanguages
                ? inEach(inLanguages)
                : bodyRead(each);
          if (!isRecord(read) || said.has(saying(read))) return [];
          said.add(saying(read));
          return [read];
        })
      : [];
  if (!more.length && bodies.every((each, at) => each === given[at]))
    return one;
  const all = [...more, ...bodies];
  return { ...rest, body: all.length > 1 ? all : all[0] };
}

/** What each of a page's annotations has whether it was written or not. */
function itemsRead(items: unknown, second: boolean, named: () => string) {
  const each: unknown[] = Array.isArray(items) ? items : [items];
  if (
    !each.every(
      (one): one is Json =>
        isRecord(one) && (one.target ?? one.on) !== undefined,
    )
  )
    return undefined;
  if (second) return each;
  return each.map((given) => {
    const one = worded(given);
    const type = /^annotation$/i.test(String(one.type ?? "Annotation"))
      ? "Annotation"
      : one.type;
    return one.id && one.type === type
      ? one
      : { ...one, id: one.id || named(), type };
  });
}

/** An `id` that two of these have, of the kind an export writes: a file's address and a number. */
function idTwice(items: readonly Json[]): string | undefined {
  const seen = new Set<string>();
  for (const one of items) {
    const id = String(one.id ?? one["@id"]);
    if (!/\.json#\d+$/i.test(id)) continue;
    if (seen.has(id)) return id;
    seen.add(id);
  }
  return undefined;
}

function pageRead(page: Json, named: () => string): Read {
  const { type, "@type": second, items, resources, first } = page;
  const said = TYPES.find(
    (each) =>
      each.toLowerCase() === String(type ?? (items && PAGE)).toLowerCase(),
  );
  const isSecond = type === undefined && second !== undefined;
  if (
    isSecond
      ? !/\bAnnotation(?:List|Page|Collection)$/.test(String(second))
      : !said
  )
    return { error: NO_PAGE };
  // IIIF has a Collection's pages begin at its `first`: what is in `items`, it never has.
  if (said !== PAGE && !isSecond && items !== undefined)
    return { error: NO_PAGE };
  const held = isSecond ? resources : said === PAGE ? items : undefined;
  if (held === undefined && first === undefined) {
    const id = page.id ?? page["@id"];
    if (typeof id !== "string" || !id.trim()) return { error: NO_PAGE };
    // Only named, a page is read from its address, and anything else by its address alone.
    return { value: said === PAGE ? page : id };
  }
  const read =
    held === undefined ? undefined : itemsRead(held, isSecond, named);
  if (held !== undefined && !read) return { error: NO_TARGET };
  const twice = read && idTwice(read);
  if (twice) return { error: ID_TWICE(twice) };
  // A Collection that holds its first page, as one made in a conversation may.
  const opens = isRecord(first) ? pageRead(first, named) : undefined;
  if (opens && "error" in opens) return opens;
  return {
    value: {
      ...(isSecond && { "@context": CONTEXT_2 }),
      ...page,
      ...(!isSecond && { type: said }),
      ...(read && { [isSecond ? "resources" : "items"]: read }),
      ...(opens && { first: opens.value }),
    },
  };
}

/** As given, or as Clover reads them: an address, a page or a Collection, or a list of them. */
export function annotationsRead(given: unknown): Read {
  let count = 0;
  let taken: Set<string> | undefined;
  /** The next to stand for an id, which none of them has. */
  const named = () => {
    taken ??= new Set(
      JSON.stringify(given).match(/urn:clover-mcp:annotation:\d{1,9}/g),
    );
    do count += 1;
    while (taken.has(MADE + count));
    return MADE + count;
  };
  const one = (each: unknown): Read => {
    const page = jsonOf(each);
    return page
      ? pageRead(page, named)
      : typeof each === "string" && /^\s*[^\s[{]/.test(each)
        ? { value: each }
        : { error: NO_PAGE };
  };
  let list = given;
  if (typeof given === "string" && /^\s*\[/.test(given))
    try {
      list = JSON.parse(given);
    } catch {
      return { error: NO_PAGE };
    }
  if (!Array.isArray(list)) return one(list);
  const read: unknown[] = [];
  for (const each of list) {
    const next = one(each);
    if ("error" in next) return next;
    read.push(next.value);
  }
  const twice = givenTwice(read);
  return twice ? { error: TWICE(twice) } : { value: read };
}

/**
 * Whether a resource is annotations, a page, a list or a Collection of them: by its type,
 * however that is written, or, where it says none, by what is in it.
 */
export const isAnnotations = (resource: Json | undefined) => {
  const { type, "@type": second = type, items } = resource ?? {};
  return second === undefined
    ? Array.isArray(items) &&
        items.length > 0 &&
        items.every(
          (one) =>
            isRecord(one) &&
            one.target !== undefined &&
            /^annotation$/i.test(String(one.type ?? "Annotation")),
        )
    : /^(?:(?:sc|oa):)?Annotation(?:Page|List|Collection)$/i.test(
        String(second),
      );
};

/**
 * One annotation by itself, with its words as Clover reads them: a person's own, and no
 * content state, which says only where to look.
 */
export function annotationRead(json: Json | undefined): Json | undefined {
  if (
    !/^annotation$/i.test(String(json?.type)) ||
    /contentState/i.test(JSON.stringify(json!.motivation ?? ""))
  )
    return undefined;
  const one: Json = { ...worded(json!), type: "Annotation" };
  return one.body !== undefined || one.bodyValue !== undefined
    ? one
    : undefined;
}

/** The address that two of these pages have, each given whole, where they differ. */
export function givenTwice(pages: readonly unknown[]): string | undefined {
  const held = new Map<string, string>();
  for (const each of pages) {
    const page = jsonOf(each);
    if (!page || !isAnnotations(page)) continue;
    const id = page.id ?? page["@id"];
    // Each conversation calls what it makes the same: those are two pages, and stay so.
    if (typeof id !== "string" || !isWebAddress(id)) continue;
    if ((page.items ?? page.resources ?? page.first) === undefined) continue;
    const json = JSON.stringify(page);
    if ((held.get(id) ?? json) !== json) return id;
    held.set(id, json);
  }
  return undefined;
}
