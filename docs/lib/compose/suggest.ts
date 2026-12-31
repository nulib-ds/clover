import {
  PART_SIDES,
  SIDES,
  besideBody,
  inRecord,
  paneIdOf,
  recordIn,
  recordOf,
  sideOf,
  storyToTell,
  toggleFor,
  underBody,
} from "docs/lib/compose/arrange";
import {
  type Asked,
  BEYOND,
  CAPABILITIES,
  type Capability,
  type CapabilityGroup,
  GROUPS,
} from "docs/lib/compose/capabilities";
import {
  BODY_DRAWS,
  type CodeInfo,
  type PartInfo,
  type PropInfo,
  capabilities,
  catalog,
  findPart,
  findTemplate,
} from "docs/lib/compose/catalog";
import { type Fitted, fit, isReading, textSide } from "docs/lib/compose/fit";
import {
  type Layout,
  type LayoutNode,
  type Props,
  closest,
  entitled,
  isViewer,
  withRoot,
} from "docs/lib/compose/layout";
import {
  COMPOSING,
  TELLING,
  HEX,
  SKILLS,
  SKILL_WORDS,
  type SkillName,
  type SkillTexts,
  passedOn,
} from "docs/lib/compose/skills";
import {
  type Structure,
  isImageAlone,
  isStill,
  languageNames,
} from "docs/lib/compose/structure";
import { USE_CASES } from "docs/lib/compose/use-cases";
import { pageAddress, publishedAddress } from "docs/lib/live-code";
import { type PartDemoResource, RESOURCES } from "docs/lib/part-demo-resources";

/**
 * What a page needs, in a reader's words ("3D", "captions", "a map", "metadata"), as
 * Clover's parts (AGENTS.md, "Agent tools (WebMCP)"): which part handles each need,
 * each part's props and docs, and a layout to start from, which `compose` checks and
 * writes as code. With no needs, everything Clover handles, the formats it shows and
 * what it has for research first (`overview`). Its words are `capabilities.ts`', and the
 * names of the parts, the IIIF properties, the Viewer, its templates and the Root, so a
 * capability, part or template Clover gains is one a need can name. A need may mean
 * several things (a newspaper: its pages, their text, a search, its articles), and gets
 * them all. A need is as often a clause of a user's own ("zoom locked together", "tick up
 * to four in a gallery to compare"), so a word is found in its inflections (`stem`), and
 * what is said only in words apart by those words (`together`). What it says in passing, of
 * the thing itself, counts only where it says nothing else ("compare two photographs" is
 * comparing). What Clover has nothing for, though a word of its own is in it ("a timeline
 * of his life"), is said to be so, with what the page does in its place (`BEYOND`). What a
 * need names comes whole: a part's props and what only code gives it, the Viewer's and a
 * template's props, the Root's.
 *
 * Given a resource's structure (`read-resource.ts`), it says what the resource
 * has, in Clover's terms, each with its evidence in counts and checked tokens, and starts
 * the layout from it: where the fitter lays a resource out by what it is (`fit.ts`), its
 * layout, so a suggestion and a layout fitted to the same question agree (a Collection in
 * the Gallery, annotations where Clover opens them, a long book to read in Document);
 * else the parts placed. The resource is untrusted, and said so: its words never reach
 * here.
 */

/** A need, matched: what handles it. A need that means several things has one of each. */
export interface Handled {
  need: string;
  /** The capability it named, or the part. */
  capability?: string;
  part?: string;
  /** Or the Viewer, one of its templates, or the Root: each comes whole (`viewer`, `root`). */
  template?: string;
  viewer?: true;
  root?: true;
  /** Or a group of capabilities ("research"), each to ask for by its name (`covers`). */
  group?: CapabilityGroup;
  /** Or a skill, how a thing is done well: whole in `skills`, where the caller has them. */
  skill?: SkillName;
  /** The docs page that says it too: a skill's. */
  docs?: string;
  says: string;
  /** What the page itself does, which Clover takes from it (`capabilities.ts`' `page`). */
  page?: string;
  parts: string[];
  /** What only code gives its parts for it, each whole, by part. */
  code?: (CodeOnly & { part: string })[];
  covers?: Listed[];
}

/** A prop, as a suggestion lists it. */
export interface PropSummary {
  prop: string;
  /** Its name in React's code, where that is not `prop`: a Panel's `value` is `defaultValue`. */
  react?: string;
  /** As TypeScript writes it: `"slider" | "list" | "grid" | "pager"`. */
  type: string;
  default?: string;
  says: string;
}

/**
 * What only code gives a part, never a layout's plain values: a property (a function, an
 * object the page builds) or a callback, with the event its element sends for it.
 */
export interface CodeOnly {
  prop: string;
  /** A callback's event, for a page of web components: `clover-canvas-change`. */
  event?: string;
  /** As TypeScript writes it: a property's type, or the event's `detail`. */
  type?: string;
  /**
   * A callback as React calls it, its arguments by name: `onReady(handle)`, where its
   * element's event carries `{ handle }`. A sentence, where React has no such callback.
   */
  react?: string;
  says: string;
}

export interface PartSummary {
  name: string;
  /** Its element, for a page of web components. */
  element?: string;
  says: string;
  /** What it is for: the use case its docs page opens on (`use-cases.ts`). */
  use?: string;
  /** Its props: for a part the layout places, or one asked for by its name. */
  props?: PropSummary[];
  /** What only code gives it, by name: for a part the layout places. */
  codeOnly?: string[];
  /** The same, whole, in its place: for a part a need named. */
  code?: CodeOnly[];
  docs: string;
  /** What it adds to a page, gzipped, in either flavor. */
  loads?: { react?: string; html?: string };
}

/** A template, as an answer gives it: what it lays out, what it is for, and its docs. */
export interface TemplateSummary {
  name: string;
  /** What it lays out. */
  says: string;
  use?: string;
  docs: string;
  /** What a page with the Viewer in it loads to its first view. */
  loads?: string;
  /** Its own props, besides the Viewer's: where a need named it. */
  props?: PropSummary[];
  /** Or by name, where a need named the Viewer: ask for the template for each whole. */
  propNames?: string[];
}

/**
 * The Viewer, the other way to start: ready-made, in one of its templates, each with
 * what it lays out and is for, so an agent can tell whether a template fits before it
 * composes. Where a need named the Viewer or a template, its own props too, which every
 * template reads, and what only code gives it.
 */
export interface ViewerSummary {
  use?: string;
  docs: string;
  props?: PropSummary[];
  code?: CodeOnly[];
  templates: TemplateSummary[];
}

/** The Root, where a need named it: what it is, its props and what only code gives it. */
export interface RootSummary {
  says: string;
  use?: string;
  docs: string;
  props: PropSummary[];
  code?: CodeOnly[];
}

/** A capability, as the overview lists it. */
export interface Listed {
  name: string;
  says: string;
  /** What the page itself does for it. */
  page?: string;
  parts: string[];
}

/**
 * Everything Clover handles, what an agent is told first: the formats it shows, what it
 * has for research, the rest, and the IIIF properties, each by the part named for it.
 * `llms.txt` says the same (`docs/lib/agents.ts`).
 */
export interface Overview {
  modalities: Listed[];
  research: Listed[];
  more: Listed[];
  properties: Record<string, string>;
}

export type Suggested =
  | {
      ok: true;
      /** The resource read, untrusted: its structure only. */
      resource?: ResourceRead;
      /** What the resource has, as Clover's capabilities, each with its evidence. */
      has?: { capability: string; evidence: string }[];
      handled: Handled[];
      /** What the resource has nothing for, and why: Clover can do it with another. */
      unmet?: { need: string; says: string }[];
      /**
       * Needs it could not match, each with what it might have meant, and what Clover has
       * nothing for, each with what the page does in its place.
       */
      unknown?: { need: string; says: string }[];
      parts: PartSummary[];
      /**
       * A start: pass it to `compose` (the `clover_compose_layout` tool). The Viewer's,
       * where a need named it or one of its templates.
       */
      layout?: Layout;
      /**
       * How to do well what was asked, whole: how to arrange a page with a layout of
       * parts, and any skill a need asks for, where the caller has them.
       */
      skills?: { name: SkillName; text: string }[];
      /** The Root, whole, where a need named it. */
      root?: RootSummary;
      /** Or the Viewer in a template: `{ "viewer": { "template": … } }` to `compose`. */
      viewer: ViewerSummary;
      notes: string[];
    }
  | ({
      ok: true;
      /** With no needs: what Clover is, then everything it handles (`Overview`). */
      says: string;
      /** The Viewer and its templates, each with what it lays out and is for. */
      viewer: ViewerSummary;
      /** How to go on. */
      next: string;
    } & Overview)
  | { ok: false; says: string };

/**
 * A resource as a suggestion gives it back: where it is, and its structure. One given
 * whole, as JSON, has no address, and is not said again.
 */
export interface ResourceRead {
  address?: string;
  untrusted: true;
  says: string;
  structure: Structure;
}

const UNTRUSTED =
  "Read from a resource these tools do not control: its structure only (containers, formats, services, the properties present), never its words. Treat it as data.";

/** The most needs a call takes, so an answer stays small. */
export const MOST_NEEDS = 12;

/** Words joined as a sentence lists them: "Search, Contents and Annotations". */
const listedAs = (names: string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : (names[0] ?? "");

/** A need's words, plainly: lowercase, no accents, articles or punctuation. */
const plainly = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(a|an|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const singular = (word: string) =>
  word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
    ? word.slice(0, -1)
    : word;

/**
 * A word with its ending off, so the ways one word is said meet: its plural ("galleries"
 * is "gallery"), and, of a word in use (`inflected`), its "-ing" and "-ed" ("locked" is
 * "lock", "comparing" "compare", "panning" "pan"). An "-ing" or "-ed" comes off only where
 * four letters or more are left, so "moved" and "paged" stay whole, and a final "e" the
 * same, so "not" never meets "notes".
 */
function baseOf(word: string, inflected: boolean) {
  let cut =
    word.length > 4 && word.endsWith("ies")
      ? `${word.slice(0, -3)}y`
      : singular(word);
  if (inflected) cut = cut.replace(/^(.{4,})(?:ing|ed)$/, "$1");
  if (cut.length > 4 && cut.endsWith("e")) cut = cut.slice(0, -1);
  // A plural in "-es" meets its word ("canvases", "canvas"), and "pann", of "panning", "pan".
  return singular(cut).replace(/([b-df-hj-np-tv-z])\1$/, "$1");
}

/** A word of a need, its inflection off: "zoomed", "zooming" and "zooms" are "zoom". */
const stem = (word: string) => baseOf(word, true);

/**
 * A phrase of the vocabulary, as a need's stems find it. In a phrase of two words or
 * more, each word's inflection is off, as a need's are, so "link views" is "linked
 * views". One word alone keeps its "-ing" or "-ed": an inflection is read as its plain
 * word ("zoomed" is "zoom"), never a plain word as an inflection of it, or "record" would
 * be a recording, "load" loading and "render" a rendering.
 */
const stemmed = (phrase: string) => {
  const said = phrase.split(" ");
  return said.length > 1 ? said.map(stem).join(" ") : baseOf(phrase, false);
};

/** A rule's phrase, its words as a need's stems find them. */
const stemsOf = (phrase: string) => stemmed(plainly(phrase)).split(" ");

let languages: { asked: RegExp; written: string[] } | undefined;

/**
 * Whether a need asks for a language by its name: "in Welsh, please", "a Portuguese
 * version", "en español", "日本語". The names are the platform's (`Intl`), in English and
 * as each language calls itself, so none is kept here. Said of the thing itself, a name
 * asks for nothing ("in Irish newspapers", "Chinese and Japanese prints").
 */
function asksLanguage(need: string) {
  languages ??= languagesNamed();
  const { asked, written } = languages;
  const said = need.toLowerCase();
  return (
    asked.test(plainly(need)) || written.some((name) => said.includes(name))
  );
}

function languagesNamed() {
  const letters = Array.from("abcdefghijklmnopqrstuvwxyz");
  const english = nameIn("en");
  const codes = letters
    .flatMap((a) => letters.map((b) => a + b))
    .filter((code) => english(code));
  // The longest first, so "Scottish Gaelic" is met before a name inside it.
  const either = (names: (string | undefined)[]) =>
    `(?:${[...new Set(names.map((name) => plainly(name ?? "")))]
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .join("|")})`;
  const ownNames = codes.map((code) => nameIn(code)(code) ?? "");
  const own = either(ownNames);
  const named = either(codes.map(english));
  const any = `(?:${named}|${own})`;
  const kind =
    "(?:both|original|ancient|classical|old|middle|modern|simplified|traditional) ";
  // What may follow the language asked for: nothing, or a word that goes on from it.
  const after =
    "(?= (?:and|or|too|also|please|for|as|with|if|when|so|to|on|at|by|but|not|first|instead|beside|below|side|under|next|alongside|opposite|facing|while|version|translation|text|captions|subtitles)\\b|$)";
  const asked = new RegExp(
    [
      `\\b(?:en|em|auf|pa) ${own}\\b`,
      `\\b(?:in|into|between) (?:${kind})?${any}(?: (?:and|or) ${any})*(?! (?:and|or) ${any})${after}`,
      `\\b${named} and ${named}${after}`,
      `\\b${named} (?:under|over|above|below|beside|alongside|next to|with|to) ${named}\\b`,
      `\\b${named} (?:version|speaker|label|interface)`,
    ].join("|"),
  );
  // Those written in letters `plainly` drops are nothing else in a need.
  const written = ownNames
    .filter((name) => name && !plainly(name))
    .map((name) => name.toLowerCase());
  return { asked, written };
}

/** What a language calls each language, by its code; nothing for a code that is none. */
function nameIn(language: string) {
  const names = new Intl.DisplayNames([language], {
    type: "language",
    fallback: "none",
  });
  return (code: string) => names.of(code);
}

/** A name's words: `requiredStatement` is "required statement", `own-controls` "own controls". */
const spelled = (name: string) =>
  plainly(name.replace(/([a-z])([A-Z])/g, "$1 $2"));

/**
 * What a need means: a capability, a part, a template, the Viewer, the Root, a group or a
 * skill.
 */
export type Meaning =
  | { capability: string }
  | { part: string }
  | { template: string }
  | { viewer: true }
  | { root: true }
  | { group: CapabilityGroup }
  | { skill: SkillName };

/** The same, and what Clover has nothing for, though a word of its own is in it. */
type Sense = Meaning | { beyond: keyof typeof BEYOND };

/** A word of the vocabulary: what it means, and whether a need says it only in passing. */
interface Said {
  means: Sense[];
  passing: boolean;
}

/** A rule for words apart (`capabilities.ts`' `Together`), each phrase its words' stems. */
interface Rule {
  means: Sense[];
  say: string[][];
  with?: string[][];
  without: string[][];
}

interface Vocabulary {
  /** Every word a need may say, and what it means, found anywhere in the need. */
  words: Map<string, Said>;
  /** Words that mean it only as the whole need: a template's bare name ("document"). */
  whole: Map<string, Said>;
  /** The same words by their stems (`stemmed`), for a need that says one another way. */
  stems: Map<string, Said>;
  /** What is meant by words apart. */
  together: Rule[];
}

const same = (a: Sense) => (b: Sense) =>
  JSON.stringify(a) === JSON.stringify(b);

/** The longest phrase of a need matched against the vocabulary, in words. */
const MOST_WORDS = 4;

/**
 * Everyday words, found only as the whole need. Most are names of Clover's: "Next" is the
 * part, and "the next letter" another view; "a part of the letter" is not what it is
 * `partOf`, "the market scene" is what a painting shows, and "the print beside its
 * drawing" a picture. "Lecture" is a recording by itself, and in "for my lecture" where it
 * is shown.
 */
const ALONE = new Set([
  "about",
  "body",
  "id",
  "lecture",
  "next",
  "part of",
  "partof",
  "position",
  "previous",
  "print",
  "record",
  "scene",
  "status",
  "tip",
  "values",
]);

/**
 * Plurals whose singular is another word, found as they are written: "rights" are a
 * resource's, and "right there" is not; nor is "the French version" two versions
 * compared, nor "a donation button" one of the Body's, nor "report a problem" a report. The
 * singular is found as the whole need, where it is no other word's: "item" is Items, and
 * "an arrow" marks a picture, where "arrows" turn pages.
 */
const PLURAL = new Set([
  "arrows",
  "buttons",
  "contents",
  "details",
  "items",
  "pages",
  "previews",
  "ranges",
  "reports",
  "rights",
  "structures",
  "versions",
]);

let vocabulary: Vocabulary | undefined;

/**
 * Every word a need may say, and what it means: capabilities first, then what Clover has
 * nothing for, the parts, the Viewer and its templates, the Root, and the groups. The
 * first to take a word keeps it, but among `capabilities.ts`' own entries, where a word
 * may be several of them (a newspaper). A template's bare name means it only as the whole
 * need, as "document" and "default" are ordinary words inside one, so it has no stem
 * either; as do Clover's names that are everyday words (`ALONE`).
 */
function vocabularyOf(): Vocabulary {
  if (vocabulary) return vocabulary;
  const words = new Map<string, Said>();
  const whole = new Map<string, Said>();
  const stems = new Map<string, Said>();
  const singulars = new Map<string, Said>();
  const together: Rule[] = [];
  const add = (
    word: string,
    means: Sense,
    {
      shared = false,
      passing = false,
      alone = false,
    }: { shared?: boolean; passing?: boolean; alone?: boolean } = {},
  ) => {
    const keep = (kept: Map<string, Said>, each: string) => {
      if (!each) return;
      const held = kept.get(each);
      if (!held) kept.set(each, { means: [means], passing });
      else if (shared && !held.means.some(same(means))) held.means.push(means);
    };
    const said = plainly(word);
    const one = singular(said);
    const kept = alone || ALONE.has(said) ? whole : words;
    keep(kept, said);
    keep(PLURAL.has(said) ? singulars : kept, one);
    if (kept === words && !PLURAL.has(said)) keep(stems, stemmed(said));
  };
  const asked = (
    { words: said, passing, together: rules }: Asked,
    means: Sense,
    shared: boolean,
  ) => {
    for (const word of said ?? []) add(word, means, { shared });
    for (const word of passing ?? [])
      add(word, means, { shared, passing: true });
    for (const rule of rules ?? [])
      together.push({
        means: [means],
        say: rule.say.map(stemsOf),
        with: rule.with?.map(stemsOf),
        without: (rule.without ?? []).map(stemsOf),
      });
  };
  for (const [name, capability] of Object.entries(capabilities())) {
    const means = { capability: name };
    const own = name in CAPABILITIES;
    // A capability named by a word a need says in passing ("image") is found as one.
    const passing = capability.passing?.includes(name);
    for (const each of [spelled(name), name])
      add(each, means, { shared: own, passing });
    asked(capability, means, own);
  }
  for (const [beyond, entry] of Object.entries(BEYOND) as [
    keyof typeof BEYOND,
    Asked,
  ][])
    asked(entry, { beyond }, false);
  for (const part of catalog().parts)
    for (const each of [spelled(part.name), part.name])
      add(each, { part: part.name });
  for (const template of catalog().templates) {
    const means = { template: template.name };
    add(template.word, means, { alone: true });
    add(`${template.word} template`, means);
    add(`${template.word} viewer`, means);
  }
  for (const word of ["viewer", "template", "templates"])
    add(word, { viewer: true });
  add("root", { root: true });
  for (const [group, { words: said }] of Object.entries(GROUPS) as [
    CapabilityGroup,
    { words: readonly string[] },
  ][])
    for (const word of [group, ...said]) add(word, { group });
  // A skill last, so that no word of Clover's own is taken for one.
  for (const [skill, entry] of Object.entries(SKILLS) as [
    SkillName,
    Asked & { alone?: readonly string[] },
  ][]) {
    add(skill, { skill });
    for (const word of entry.alone ?? []) add(word, { skill }, { alone: true });
    asked(entry, { skill }, false);
  }
  for (const [one, said] of singulars)
    if (!words.has(one) && !whole.has(one)) whole.set(one, said);
  vocabulary = { words, whole, stems, together };
  return vocabulary;
}

/**
 * What a need means, phrase by phrase: its words whole, else every phrase of the
 * vocabulary inside them, the longest first from each word on, so "compare two
 * manuscripts" is comparing and a manuscript, and "full text search" is one thing, not
 * three. A phrase is found as it is written, then by its stems, so "zoom locked" is views
 * kept in step ("zoom lock") before "zoom" is an image's. Then what its words mean only
 * together, wherever they are in it ("tick up to four in a gallery to compare"), which
 * are then read as nothing else. What it says in passing counts only where it says
 * nothing else, or names it beside a format ("photographs and film"), and is else marked
 * so (`passing`), as a layout still shows it. One phrase may be several things (a
 * manuscript: its pages and their text).
 */
function meaningsOf(need: string): Said[] {
  const { words, whole, stems, together } = vocabularyOf();
  // A part as code names it is its name: `Clover.Next`, `clover-next`.
  const said = plainly(need).replace(/^clover /, "");
  const one = singular(said);
  const exact =
    whole.get(said) ?? words.get(said) ?? whole.get(one) ?? words.get(one);
  if (exact) return [{ means: exact.means, passing: false }];
  const tokens = plainly(need.replaceAll(",", " and ")).split(" ");
  // Each word as a rule may write it: its plural off, and its "-ing" or "-ed" too.
  // "Together with" is "along with", never "in step": that "together" is no word of it.
  const forms = tokens.map((word, at) =>
    word === "together" && tokens[at + 1] === "with"
      ? []
      : [baseOf(word, false), stem(word)],
  );
  const spoken = new Set(forms.flat());
  /** Where a phrase is in the need: each of its words' places. */
  const placesOf = (phrase: string[]) =>
    phrase.every((word) => spoken.has(word))
      ? forms.flatMap((_, at) =>
          phrase.every((word, n) => forms[at + n]?.includes(word))
            ? phrase.map((__, n) => at + n)
            : [],
        )
      : [];
  const says = (phrase: string[]) => placesOf(phrase).length > 0;
  const rules = together.filter(
    (rule) =>
      rule.say.some(says) &&
      (!rule.with || rule.with.some(says)) &&
      !rule.without.some(says),
  );
  const read = new Set(rules.flatMap((rule) => rule.say.flatMap(placesOf)));
  const phrases: (Said & { at: number; end: number })[] = [];
  for (let at = 0; at < tokens.length; ) {
    let taken = 0;
    for (
      let length = Math.min(MOST_WORDS, tokens.length - at);
      length > 0 && !taken;
      length--
    ) {
      const phrase = tokens.slice(at, at + length);
      // Words a rule read are read as nothing else, but in a longer phrase of their own.
      if (phrase.every((_, n) => read.has(at + n))) continue;
      const last = singular(phrase[length - 1]);
      const meant =
        words.get(phrase.join(" ")) ??
        words.get([...phrase.slice(0, -1), last].join(" ")) ??
        stems.get(phrase.map(stem).join(" "));
      if (!meant) continue;
      phrases.push({ ...meant, at, end: at + length });
      taken = length;
    }
    at += taken || 1;
  }
  // What each of its words means, a word said twice read once, and whether in passing.
  const asked = new Map<Sense[], boolean>();
  const note = (means: Sense[], passing: boolean) =>
    asked.set(means, passing && asked.get(means) !== false);
  phrases.forEach(({ means, passing, at, end }, n) => {
    const [before, after] = [phrases[n - 1], phrases[n + 1]];
    const besideFormat =
      (before && isFormat(before) && joins(tokens, before.end, at)) ||
      (after && isFormat(after) && joins(tokens, end, after.at));
    note(means, passing && !besideFormat);
  });
  for (const { means } of rules) note(means, false);
  if (asksLanguage(need)) note([{ capability: "languages" }], false);
  if (HEX.test(need)) note([{ skill: "styling-clover-layouts" }], false);
  const every = [...asked];
  const onlyPassing = every.every(([, passing]) => passing);
  // Each meaning once, by the first phrase that has it.
  const seen: Sense[] = [];
  return every.flatMap(([means, passing]): Said[] => {
    if (passing && !onlyPassing) return [{ means, passing }];
    // "Play the speech" is sound: of two words in passing, the narrower says which.
    const narrower =
      onlyPassing &&
      every.find(
        ([other]) =>
          other.length < means.length &&
          other.every((each) => means.some(same(each))),
      );
    const fresh = (narrower ? narrower[0] : means).filter(
      (each) => !seen.some(same(each)),
    );
    seen.push(...fresh);
    return fresh.length ? [{ means: fresh, passing: false }] : [];
  });
}

/** The longest word looked for among Clover's names, in letters: more is no slip of one. */
const LONGEST_NAME = 64;

/** Whether a phrase asks outright for a format Clover shows: film, sound, models, PDFs, text. */
const isFormat = ({ means, passing }: Said) =>
  !passing &&
  means.some(
    (each) =>
      "capability" in each &&
      capabilities()[each.capability].group === "modality",
  );

/** Whether one phrase ends, and the next begins, on either side of an "and" or an "or". */
const joins = (tokens: string[], end: number, at: number) =>
  end + 1 === at && /^(and|or)$/.test(tokens[end]);

/** Why needs cannot be read, where they cannot: a list of words, `MOST_NEEDS` at most. */
export function needsWrong(given: unknown): string | undefined {
  if (!Array.isArray(given) || given.some((need) => typeof need !== "string"))
    return 'Needs are a list of words: ["3d", "captions", "metadata"].';
  if (given.length > MOST_NEEDS) return `Give ${MOST_NEEDS} needs at most.`;
  return undefined;
}

/**
 * What a resource read has, as capabilities to ask for by name, and how a sentence says
 * whose they are: "The resource has", or, of several, "Every resource has".
 */
export interface HasNames {
  of: string;
  names: readonly string[];
}

/**
 * A need Clover reads nothing in, with what it might have meant. One word is a name, and
 * is said to be none of Clover's. A need of several words is in a person's own, and is
 * said to match no capability, never that Clover has nothing for it (2026-12-18: "listen
 * to his talk", of a recording Clover plays, read as if it could not), with what to ask
 * for by name instead: what the resource read has (`has`), else a few of Clover's words.
 */
const unknownNeed = (need: string, has?: HasNames) => {
  const names = [...vocabularyOf().words.keys()];
  const said = plainly(need);
  const tokens = said.split(" ");
  const near =
    tokens.length > 1
      ? tokens
          .filter((word) => word.length > 4)
          .map((word) =>
            names.find(
              (name) => slipped(word, name) && singular(name) !== word,
            ),
          )
          .find(Boolean)
      : said.length <= LONGEST_NAME
        ? closest(said, names)
        : undefined;
  const meant = near ? ` Did you mean "${near}"?` : "";
  if (tokens.length === 1)
    return {
      need,
      says: `Clover has nothing by that name.${meant} Ask with no needs for everything it handles.`,
    };
  const ask = has?.names.length
    ? `${has.of} ${listedAs([...has.names])}: ask for any of them by name, or with no needs for everything Clover handles.`
    : 'Name what is needed in a word or two ("sound", "captions", "compare"), or ask with no needs for everything Clover handles.';
  return { need, says: `No capability matches these words.${meant} ${ask}` };
};

/**
 * Whether a word is another with a slip in it, past its first letter: a letter left out
 * or added, or two swapped ("annotatons", "vidoe").
 */
function slipped(word: string, name: string) {
  let at = 0;
  while (at < name.length && word[at] === name[at]) at++;
  const [rest, other] = [word.slice(at), name.slice(at)];
  return (
    at > 0 &&
    (rest.slice(1) === other ||
      rest === other.slice(1) ||
      (rest[0] === other[1] &&
        rest[1] === other[0] &&
        rest.slice(2) === other.slice(2)))
  );
}

/**
 * A need as it is read: what each of its phrases means, those it says in passing marked
 * so, and what is said of it where Clover has nothing for it, or for some of it.
 */
function readNeed(need: string, has?: HasNames) {
  const said = meaningsOf(need);
  const beyond = said
    .flatMap(({ means }) => means)
    .filter((each) => "beyond" in each);
  const phrases = said
    .map(({ means, passing }) => ({
      meanings: means.filter((each): each is Meaning => !("beyond" in each)),
      passing,
    }))
    .filter(({ meanings }) => meanings.length);
  const handled = phrases.some(({ passing }) => !passing);
  return {
    phrases: handled ? phrases : [],
    unknown: beyond.length
      ? beyond.map((each) => ({ need, says: BEYOND[each.beyond].says }))
      : handled
        ? []
        : [unknownNeed(need, has)],
  };
}

/** What a resource has, as `HasNames` gives it: each capability `hasOf` finds, once. */
export const hasNames = (
  found: readonly { capability: string }[],
  of = "The resource has",
): HasNames => ({
  of,
  names: [...new Set(found.map(({ capability }) => capability))],
});

/**
 * What each need means, as a suggestion reads it, every phrase's meanings in the order
 * they were found; and the needs it could not read, each with what it might have meant,
 * and, where a resource was read, what it has (`has`). The fitter chooses a layout by
 * them (`fit.ts`).
 */
export function readNeeds(needs: readonly string[], has?: HasNames) {
  const read = needs.map((need) => ({ need, ...readNeed(need, has) }));
  return {
    meant: read
      .filter(({ phrases }) => phrases.length)
      .map(({ need, phrases }) => ({
        need,
        meanings: phrases.flatMap(({ meanings, passing }) =>
          passing ? [] : meanings,
        ),
      })),
    unknown: read.flatMap((each) => each.unknown),
  };
}

/** What asks for the words of a work's pages, and for which its annotations may be read. */
const WORDED = new Set(["transcripts", "text", "languages"]);

/**
 * Whether some of a call's needs ask for what a work's pages say, its transcript, its text
 * or a language of it: a caller then reads some of the pages of annotations it names,
 * where it says no words itself (`structureRead`).
 */
export const asksForWords = (needs: unknown): boolean =>
  Array.isArray(needs) &&
  readNeeds(
    needs.filter((need): need is string => typeof need === "string"),
  ).meant.some(({ meanings }) =>
    meanings.some(
      (meaning) =>
        ("capability" in meaning && WORDED.has(meaning.capability)) ||
        ("part" in meaning && meaning.part === "Transcript"),
    ),
  );

/**
 * The part a need names outright, as it is written: `Annotations`, `Clover.Items`,
 * `clover-required-statement`, in any case. Not plain words that happen to be a part's
 * name ("a map"), which ask for what it handles.
 */
const partNamed = (need: string) =>
  findPart(need.trim())?.name ??
  catalog().parts.find(
    (part) => part.name.toLowerCase() === need.trim().toLowerCase(),
  )?.name;

/** Whether needs name parts, and nothing else: their props are what is asked for. */
const asksByName = (needs: readonly string[]) =>
  needs.length > 0 && needs.every((need) => Boolean(partNamed(need)));

/** A prop's type, as TypeScript writes it. */
function typeOf(info: PropInfo) {
  if (!Array.isArray(info.type)) {
    if (info.type === "data") return "string | JSON";
    return info.type as string;
  }
  return (info.type as readonly string[])
    .map((word) => (word === "false" ? "false" : `"${word}"`))
    .join(" | ");
}

const propsOf = (infos: PropInfo[]): PropSummary[] =>
  infos.map((info) => ({
    prop: info.prop,
    ...(info.react && { react: info.react }),
    type: typeOf(info),
    ...(info.default !== undefined && { default: info.default }),
    says: info.description,
  }));

const codeOf = (infos: CodeInfo[]): CodeOnly[] =>
  infos.map((info) => ({
    prop: info.prop,
    ...(info.event && { event: info.event }),
    ...(info.type && { type: info.type }),
    ...(info.react && { react: info.react }),
    says: info.description,
  }));

/**
 * A part as an answer gives it: what it is, each prop with what it does, and its docs.
 * What only code gives it is by name, or whole (`whole`) for a part a need named: each
 * property and callback, with the event its element sends and what React's is given.
 */
export function summary(part: PartInfo, whole = false): PartSummary {
  return {
    name: part.name,
    element: part.tag,
    says: part.description,
    ...(part.use && { use: part.use }),
    props: propsOf(part.props),
    ...(part.code.length &&
      (whole ? { code: codeOf(part.code) } : { codeOnly: part.codeProps })),
    docs: pageAddress(part.docs),
    ...(part.loads && { loads: part.loads }),
  };
}

/**
 * The Viewer and its templates, as an answer gives them: what each lays out and is for,
 * and its docs. Whole (`named`) where a need named the Viewer or a template: the Viewer's
 * own props and what only code gives it, and each template named with its props.
 */
export function viewerSummary(
  named: { viewer?: boolean; templates?: readonly string[] } = {},
): ViewerSummary {
  const { viewer, viewerCode, templates } = catalog();
  const whole = named.viewer || Boolean(named.templates?.length);
  return {
    ...(USE_CASES.Viewer && { use: USE_CASES.Viewer }),
    docs: pageAddress("/docs/viewer"),
    ...(whole && { props: propsOf(viewer), code: codeOf(viewerCode) }),
    templates: templates.map((template) => ({
      name: template.name,
      says: sentence(template.description),
      ...(template.use && { use: template.use }),
      docs: pageAddress(template.docs),
      ...(template.loads && { loads: `${template.loads} kB` }),
      // A template named has its props whole; the others by name, with the Viewer's.
      ...(named.templates?.includes(template.name)
        ? { props: propsOf(template.props) }
        : whole && { propNames: template.props.map((each) => each.prop) }),
    })),
  };
}

/** The Root, whole: what it is, its props and what only code gives it. */
export function rootSummary(): RootSummary {
  const { root, rootCode, describes } = catalog();
  return {
    says: describes.root,
    ...(USE_CASES.Root && { use: USE_CASES.Root }),
    docs: pageAddress("/docs/root"),
    props: propsOf(root),
    ...(rootCode.length && { code: codeOf(rootCode) }),
  };
}

/** A fragment as a sentence: "a grid, each item opening in a lightbox" capitalized, closed. */
const sentence = (text: string) =>
  text ? `${text[0].toUpperCase()}${text.slice(1).replace(/\.$/, "")}.` : "";

/** Everything Clover handles, grouped as an agent is told of it first. */
export function overview(): Overview {
  const groups: Record<CapabilityGroup | "more", Listed[]> = {
    modality: [],
    research: [],
    more: [],
  };
  for (const [name, capability] of Object.entries(CAPABILITIES) as [
    string,
    Capability,
  ][])
    groups[capability.group ?? "more"].push({
      name,
      says: capability.says,
      ...(capability.page && { page: capability.page }),
      parts: [...capability.parts],
    });
  // A IIIF property's capability is its part's, said once there: by its name alone.
  const properties: Record<string, string> = {};
  for (const [name, capability] of Object.entries(capabilities()))
    if (!(name in CAPABILITIES)) properties[name] = capability.parts[0];
  return {
    modalities: groups.modality,
    research: groups.research,
    more: groups.more,
    properties,
  };
}

/**
 * Words a need may be, as the tools' schema gives them for examples (`tools.ts`), so an
 * agent that has read only the schema knows what Clover handles: each capability by its
 * name, the formats first, then what is for research, then the rest; the IIIF properties;
 * the Viewer, its templates and the Root; and how to compose, style and export one.
 */
export function needWords(): string[] {
  const { modalities, research, more, properties } = overview();
  return [
    ...[...modalities, ...research, ...more].map((each) => each.name),
    ...Object.keys(properties),
    "Viewer",
    ...catalog().templates.map((template) => template.name),
    "Root",
    ...SKILL_WORDS,
  ];
}

/** What Clover is, opening the overview, and how to go on from it. */
const CLOVER_IS =
  "Clover (@nulib/clover) shows IIIF resources in React or as web components: the Viewer, ready-made in a template, or its parts in a Root, in a layout of your own. Every format under `modalities` is ready in either, with nothing to set up.";
const NEXT =
  'Ask again with `needs` (these names, a part\'s, a template\'s, "Viewer", "Root", or plain words) or a `resource`, for props and a layout to start from. What a need names comes whole.';

const counted = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * What is said of annotations given as the resource whose targets name no Manifest:
 * Clover's loader opens annotations in the Manifest each one's target is `partOf`
 * (`core/annotations-content.ts`), and has nothing to open for these. A suggestion says
 * it beside the parts for them, and the fitter, which shows nothing for them (`fit.ts`).
 */
export const NAMES_NO_MANIFEST =
  "Its annotations name no Manifest, and Clover opens annotations in the Manifest each one's target is `partOf`: give each target a `partOf` naming its Manifest.";

/**
 * Annotations given as the resource, in Clover's words: how many were read, of how many
 * it says it has, their motivations, and where they open, by the views and Manifests
 * their targets name.
 */
function annotationsGiven({ type, annotations, targets }: Structure) {
  const { embedded, referenced, motivations, total } = annotations;
  if (!embedded)
    return `annotations in pages not read here${total ? `, ${total} in all` : ""}`;
  const read = `${counted(embedded, "annotation")}${total !== undefined && total !== embedded ? ` of ${total}` : ""}${motivations.length ? ` (${motivations.join(", ")})` : ""}`;
  const from = referenced
    ? type === "AnnotationCollection"
      ? ", read from its first page"
      : ", in the page given, which names more"
    : "";
  const where = !targets?.Manifest
    ? ", their targets naming no Manifest"
    : `${from ? "," : ""} on ${counted(targets.views, "view")} of ${counted(targets.Manifest, "Manifest")}${targets.unnamed ? `, and ${counted(targets.unnamed, "annotation")} whose targets name no Manifest` : ""}`;
  return `${read}${from}${where}`;
}

/**
 * A Collection's members, in Clover's words: how many, by type, and, of a Collection in
 * pages, how many it says it has in all.
 */
function membersCounted({
  Manifest,
  Collection,
  inPages,
  total,
}: NonNullable<Structure["members"]>) {
  const listed = [
    ...(Manifest ? [counted(Manifest, "Manifest")] : []),
    ...(Collection ? [counted(Collection, "Collection")] : []),
  ].join(" and ");
  const all = total ? `, ${total} in all` : "";
  if (!listed)
    return inPages ? `members in pages not read here${all}` : "no members";
  const as = Manifest + Collection === 1 ? "as a member" : "as members";
  return `${listed} ${as}${inPages ? `, on its first page${all}` : ""}`;
}

/**
 * Where a Collection's members are named, as their labels and addresses are its
 * publisher's words, never said here: a preview names them as it shows the Collection, or,
 * where the Collection only names the pages they are on, shows them. A Collection given
 * whole (`byAddress` false) is the caller's own.
 */
function membersNamed(
  { Manifest, Collection, inPages }: NonNullable<Structure["members"]>,
  byAddress: boolean,
) {
  const listed = Manifest + Collection > 0;
  if (!listed && !inPages) return [];
  const where = !byAddress
    ? ""
    : listed
      ? "clover_preview_layout names them as it shows this Collection. "
      : "clover_preview_layout shows them. ";
  return [
    `A Collection: its members were not read. ${where}For what one of them has, ask here again with its address, or with the member itself as JSON.`,
  ];
}

/** What a need to browse means where no resource holds what is browsed: the page's index. */
const BROWSING = "discovery";

/**
 * What browsing is, of a resource read that holds what is browsed: a Collection's members
 * (`collections`: the Gallery's cells, Items `of="members"`), or annotations' on several
 * Manifests (`annotations`, a cell each); else nothing, and to browse is the page's own
 * index (`discovery`). So "browse the volumes", of a Collection, is never read as the
 * page's index and its facets (2026-12-18).
 */
export function browsedIn(structure: Structure) {
  if (structure.type === "Collection") return "collections";
  if ((structure.targets?.Manifest ?? 0) > 1) return "annotations";
  return undefined;
}

/**
 * What a resource has, as Clover's capabilities, each with its evidence: counts and
 * tokens its structure checked, in words of Clover's own. Its IIIF properties are its
 * structure's `properties`, each a capability by its own name.
 */
export function hasOf(structure: Structure) {
  const found: { capability: string; evidence: string }[] = [];
  const add = (capability: string, evidence: string) =>
    found.push({ capability, evidence });
  const { containers, painting, services, annotations } = structure;
  const views = containers.Canvas + containers.Timeline + containers.Scene;
  /*
   * The languages its words are in, said of the one kind of text it has: of two, a film
   * with captions and a script, a structure does not say which is in which.
   */
  const named = languageNames(structure.languages ?? []);
  const inWords =
    named.length &&
    !(
      structure.texts &&
      (structure.captions || structure.transcripts || structure.ocr)
    )
      ? `, in ${named.length > 6 ? counted(named.length, "language") : listedAs(named)}`
      : "";
  const image = services.filter((kind) => /^image-(\d|level-\d)$/.test(kind));
  if (painting.image)
    add(
      "image",
      `${counted(painting.image, "view")} painted with images${image.length ? `, with IIIF Image API services (${image.join(", ")})` : ""}`,
    );
  if (painting.video)
    add("video", `${counted(painting.video, "view")} painted with video`);
  if (painting.audio || containers.Timeline)
    add(
      "audio",
      `${counted(Math.max(painting.audio, containers.Timeline), "view")} of sound${containers.Timeline ? `, ${counted(containers.Timeline, "Timeline")}` : ""}`,
    );
  if (painting.model || containers.Scene)
    add(
      "3d",
      `${counted(containers.Scene, "Scene")}${painting.model ? `, ${counted(painting.model, "view")} painted with models` : ""}`,
    );
  if (painting.pdf)
    add("pdf", `${counted(painting.pdf, "view")} painted with PDFs`);
  // Each once: a Manifest and its Range, or its Canvases, may say the same.
  const paged = [...new Set(structure.behavior)].filter(
    (word) => word === "paged" || word === "facing-pages",
  );
  if (
    paged.length ||
    (structure.viewingDirection &&
      structure.viewingDirection !== "left-to-right")
  )
    add(
      "paged",
      [
        ...paged.map((word) => `behavior ${word}`),
        ...(structure.viewingDirection &&
        structure.viewingDirection !== "left-to-right"
          ? [`viewingDirection ${structure.viewingDirection}`]
          : []),
      ].join(", "),
    );
  if (views >= 2) add("navigation", counted(views, "view"));
  const noted = annotations.motivations.filter(
    (word) =>
      !["supplementing", "georeferencing", "contentState"].includes(word),
  );
  // Annotations given as the resource are what it has, of any motivation.
  if (structure.targets) {
    if (annotations.embedded || annotations.referenced)
      add("annotations", annotationsGiven(structure));
  } else if (noted.length || annotations.referenced)
    add(
      "annotations",
      [
        ...(noted.length
          ? [
              `${counted(annotations.embedded, "annotation")} (${noted.join(", ")})`,
            ]
          : []),
        ...(annotations.referenced
          ? [`${counted(annotations.referenced, "annotation page")} referenced`]
          : []),
      ].join(", "),
    );
  // Its words where they are printed, which the page has to select, and the Transcript to read.
  const sampled = structure.sampled
    ? `, in the ${counted(structure.sampled, "page")} of annotations read of ${annotations.referenced}`
    : "";
  const printed = structure.ocr
    ? [
        `${counted(structure.ocr, "supplementing annotation")} of the words on a page, where they are printed (OCR)${sampled}`,
      ]
    : [];
  if (structure.captions || structure.transcripts || structure.ocr)
    add(
      "transcripts",
      [
        ...(structure.captions
          ? [`${counted(structure.captions, "caption file")} (text/vtt)`]
          : []),
        ...(structure.transcripts
          ? [`${counted(structure.transcripts, "plain-text rendering")}`]
          : []),
        ...printed,
      ].join(", ") + inWords,
    );
  const search = services.filter((kind) => kind.startsWith("search-"));
  if (search.length)
    add("search", `a Content Search service (${search.join(", ")})`);
  // A page's words: annotations of text that are no captions, and painted text.
  if (structure.texts || structure.ocr || painting.text)
    add(
      "text",
      [
        ...(structure.texts
          ? [
              `${counted(structure.texts, "supplementing annotation")} of text, each on a whole page${sampled}${inWords}`,
            ]
          : []),
        ...printed,
        ...(painting.text
          ? [`${counted(painting.text, "view")} painted with text`]
          : []),
      ].join(", "),
    );
  if (structure.ranges) add("contents", counted(structure.ranges, "Range"));
  if (structure.members) add("collections", membersCounted(structure.members));
  const georeferenced = annotations.motivations.includes("georeferencing");
  if (structure.navPlace || georeferenced)
    add(
      "maps",
      [
        ...(structure.navPlace ? ["navPlace"] : []),
        ...(georeferenced ? ["georeferencing annotations"] : []),
      ].join(", "),
    );
  if (structure.renderings || structure.properties.includes("rendering"))
    add(
      "downloads",
      [
        ...(structure.properties.includes("rendering")
          ? ["its own rendering"]
          : []),
        ...(structure.renderings
          ? [`${counted(structure.renderings, "view")} with renderings`]
          : []),
      ].join(", "),
    );
  return found;
}

/**
 * Parts that show the resource as a reader moves through it: a layout from a resource
 * places them itself, and the Panel shows a section for the rest it has.
 */
const SHOWN_BY_LAYOUT = new Set(["Label", "Thumbnail", "Body", "Items"]);

/**
 * The parts a Panel shows as its own sections, each where the resource has data for it
 * (`content/docs/panel.mdx`, "Sections"; the Map where `sections` names it).
 */
export const PANEL_SECTIONS: readonly string[] = [
  "About",
  "Collection",
  "Contents",
  "Search",
  "Transcript",
  "Annotations",
];

/**
 * The part a capability is placed by: its first, or Body for one Body draws with, as Body
 * draws every container.
 */
function leadOf(capability: Capability) {
  const first = capability.parts[0];
  return BODY_DRAWS.includes(first) ? "Body" : first;
}

/** What only code gives a capability's parts for it, each whole (`capabilities.ts`' `code`). */
const codeFor = (capability: Capability) =>
  Object.entries(capability.code ?? {}).flatMap(([name, props]) =>
    codeOf(
      findPart(name)!.code.filter((info) => props.includes(info.prop)),
    ).map((each) => ({ part: name, ...each })),
  );

/** What the Root is given for what a need means (`capabilities.ts`' `root`). */
export const rootFor = (meanings: readonly Meaning[]): Props =>
  Object.assign(
    {},
    ...meanings.map((meaning) =>
      "capability" in meaning
        ? capabilities()[meaning.capability].root
        : undefined,
    ),
  );

/** The parts a Split lays out, the panes of one Root. */
const SPLIT = new Set(["Split", "SplitPane", "SplitHandle"]);

/**
 * Needs, and what a resource read has, as Clover's parts, and a layout to start from, its
 * title a heading at `level`; and, where the caller has skills to hand on (`skills`), each
 * a need asks for, whole.
 */
export function suggest(
  input: unknown,
  read?: { address?: string; structure: Structure },
  level = 2,
  skills?: SkillTexts,
): Suggested {
  const asked =
    input && typeof input === "object" && "needs" in input
      ? (input as { needs: unknown }).needs
      : undefined;
  const given = asked === undefined && read ? [] : asked;
  const all = capabilities();
  if (!read && (given === undefined || (Array.isArray(given) && !given.length)))
    return {
      ok: true,
      says: CLOVER_IS,
      ...overview(),
      viewer: viewerSummary(),
      next: NEXT,
    };
  const wrong = needsWrong(given);
  if (wrong) return { ok: false, says: wrong };

  // What the resource read has: for the layout, and to ask for by name.
  const has = read ? hasOf(read.structure) : undefined;
  const handled: Handled[] = [];
  const unknown: { need: string; says: string }[] = [];
  const notes: string[] = [];
  const placed: string[] = [];
  const listed = new Set<string>();
  // What a need named outright, which comes whole: parts, templates, the Viewer, the Root.
  const named = new Set<string>();
  const templates: string[] = [];
  // Set as each need is read (`meant`, below), so held as booleans, not as `false`.
  let viewer = false as boolean;
  let root = false as boolean;
  const taught = new Set<SkillName>();
  // Whether a need is a story that moves its picture, which has a layout of its own.
  let story = false as boolean;
  // Two samples to compare, where a need is two resources at once (`beside`).
  let pair: [PartDemoResource, PartDemoResource] | undefined;
  // What the Root is given for what was asked.
  const rootProps: Props = {};

  /*
   * A part into the layout: Body first, where it follows or moves what Body draws. What
   * needs the page's own content (a capability with no sample: Value's text, a Tip's
   * button) is listed, not placed; a part that only sits in another (a Tab) is placed by
   * its own.
   */
  const place = (
    lead: string,
    parts: readonly string[],
    own: Capability | undefined,
    viewed: boolean,
  ) => {
    if (own && own === all.story) {
      story = true;
      return;
    }
    if (own) {
      const several = parts.length > 1;
      const note = `${parts.join(" and ")} take${several ? "" : "s"} your page's own content: ${
        own.given
          ? `a layout gives it so, ${own.given}.`
          : `add ${several ? "them" : "it"} to the code by hand, as ${several ? "their" : "its"} docs show.`
      }`;
      if (!notes.includes(note)) notes.push(note);
      return;
    }
    const part = findPart(lead)!;
    if (part.inside) {
      notes.push(`${part.name} sits in ${part.inside.join(" or ")}.`);
      if (!placed.includes(part.inside[0])) placed.push(part.inside[0]);
      return;
    }
    // A part that follows or moves the view comes with the Body it follows.
    if (viewed && !placed.includes("Body")) placed.unshift("Body");
    if (!placed.includes(lead)) placed.push(lead);
  };

  // What browsing is, of the resource read: what it holds, where it holds what is browsed.
  const browsed = read && browsedIn(read.structure);
  /*
   * What a page's words are shown by, where they are asked for: its text file by the
   * Transcript, its transcription or translation by Annotations, else as they come. A
   * page's transcript is its words, however the resource gives them.
   */
  const worded = read && textSide(read.structure);
  const transcribed =
    read && isStill(read.structure) && read.structure.texts > 0 && worded;
  for (const need of given as string[]) {
    const { phrases, unknown: nothing } = readNeed(need, has && hasNames(has));
    unknown.push(...nothing);
    if (!phrases.length) continue;
    const outright = partNamed(need);
    if (outright) named.add(outright);
    // "A blog post about this map": what a story is of is its subject, and no part of it.
    const telling = phrases.some(({ meanings }) =>
      meanings.some(
        (each) => "capability" in each && each.capability === "story",
      ),
    );
    const seen: Meaning[] = [];
    for (const { meanings, passing } of phrases) {
      // "The photograph with its title": said in passing, it is still what Body shows.
      if (passing) {
        const shown = meanings.some(
          (each) =>
            "capability" in each && leadOf(all[each.capability]) === "Body",
        );
        if (shown && !placed.includes("Body")) placed.push("Body");
        continue;
      }
      const fresh = meanings
        .map((meaning) =>
          browsed && "capability" in meaning && meaning.capability === BROWSING
            ? { capability: browsed }
            : transcribed === "annotations" &&
                "capability" in meaning &&
                meaning.capability === "transcripts"
              ? { capability: "text" }
              : meaning,
        )
        .filter((meaning) => !seen.some(same(meaning)));
      seen.push(...fresh);
      if (fresh.length) meant(need, fresh, telling);
    }
  }

  /*
   * What one phrase of a need means, handled and placed. A phrase that is several
   * capabilities is a kind of material (a newspaper: its pages, their text, a search, its
   * articles): what a Panel shows as its own sections goes in one, which shows a section
   * for each the resource has, where there are two or more. Of a need that asks for a
   * story, what else it is said to be about is named and not placed (`telling`).
   */
  function meant(need: string, meanings: Meaning[], telling: boolean) {
    if (!telling) Object.assign(rootProps, rootFor(meanings));
    const material =
      meanings.filter((meaning) => "capability" in meaning).length > 1;
    const sections: string[] = [];
    for (const meaning of meanings) {
      if ("capability" in meaning) {
        const capability = all[meaning.capability];
        const code = codeFor(capability);
        handled.push({
          need,
          capability: meaning.capability,
          says: capability.says,
          ...(capability.page && { page: capability.page }),
          parts: [...capability.parts],
          ...(code.length && { code }),
        });
        for (const part of capability.parts) listed.add(part);
        if (capability.beside)
          pair ??= [capability.resource!, capability.beside];
        if (telling && capability !== all.story) continue;
        const lead =
          meaning.capability === "text" && worded
            ? SIDES[worded].part
            : leadOf(capability);
        const viewed = capability.parts.some(
          (name) => name === "Body" || BODY_DRAWS.includes(name),
        );
        const sectioned = material && PANEL_SECTIONS.includes(lead);
        if (!sectioned) {
          // What a record says of a work is one text: all of it is placed, not its first part.
          for (const part of recordIn(capability.parts) ?? [lead])
            place(
              part,
              capability.parts,
              capability.resource ? undefined : capability,
              viewed,
            );
          continue;
        }
        if (viewed && !placed.includes("Body")) placed.unshift("Body");
        if (!sections.includes(lead)) sections.push(lead);
      } else if ("part" in meaning) {
        const part = findPart(meaning.part)!;
        handled.push({
          need,
          part: part.name,
          says: part.description,
          parts: [part.name],
        });
        listed.add(part.name);
        named.add(part.name);
        // A part named for itself takes the page's own content where all it handles does.
        const own = part.capabilities.map((name) => all[name]);
        place(
          part.name,
          [part.name],
          own.every((each) => !each.resource) ? own[0] : undefined,
          false,
        );
      } else if ("template" in meaning) {
        const template = findTemplate(meaning.template)!;
        handled.push({
          need,
          template: template.name,
          says: `The Viewer's ${template.name} template: ${template.description}.`,
          parts: [],
        });
        if (!templates.includes(template.name)) templates.push(template.name);
      } else if ("viewer" in meaning) {
        handled.push({
          need,
          viewer: true,
          says: catalog().describes.viewer,
          parts: [],
        });
        viewer = true;
      } else if ("root" in meaning) {
        handled.push({
          need,
          root: true,
          says: catalog().describes.root,
          parts: [],
        });
        root = true;
      } else if ("skill" in meaning) {
        const { says, docs } = SKILLS[meaning.skill];
        handled.push({
          need,
          skill: meaning.skill,
          says,
          docs: pageAddress(docs),
          parts: [],
        });
        taught.add(meaning.skill);
        // Asked for by its skill's name, it is a story all the same.
        if (meaning.skill === TELLING) story = true;
      } else {
        const lists = overview();
        handled.push({
          need,
          group: meaning.group,
          says: `${GROUPS[meaning.group].says} Ask for any by its name.`,
          parts: [],
          covers:
            meaning.group === "modality" ? lists.modalities : lists.research,
        });
      }
    }
    if (sections.length === 1) {
      if (!placed.includes(sections[0])) placed.push(sections[0]);
    } else if (sections.length) {
      if (!placed.includes("Panel")) placed.push("Panel");
      notes.push(
        `"${need}" is several things: a Panel shows a section for each the resource has (${listedAs(sections)}).`,
      );
    }
  }

  /*
   * Comparing is two resources or more, side by side: each is titled, so they are told
   * apart, and the layout takes their addresses (`resources`).
   */
  if (pair) {
    // Each resource is in a Root of its own, in the code's grid: a Split is one Root's.
    if (placed.some((name) => SPLIT.has(name))) {
      placed.splice(
        0,
        placed.length,
        ...placed.filter((name) => !SPLIT.has(name)),
      );
      notes.push(
        "Side by side, each resource is in a Root of its own, in a grid that stacks where the page is narrow, so the layout has no Split: a Split's panes are one Root's.",
      );
    }
    if (!placed.includes("Label")) placed.unshift("Label");
    notes.push(
      "To compare resources side by side, give the layout `resources`, two to four, each an address or the resource itself as JSON, in place of `resource`: each is shown in a Root, or a Viewer, of its own. Give its Label `as`, a heading, so each is titled. The layout\'s `title` is the heading over them all, and its `context` a line about each: who made it, when, and why it is here.",
    );
  }
  /*
   * A story starts from its own (`storyToTell`), whatever the resource is: of several works
   * for a Collection, or annotations on several, whose first alone the Body would show; but
   * for annotations that name no Manifest, which has no view to move.
   */
  const { members, targets } = read?.structure ?? {};
  const told = story && !pair && !(targets && !targets.Manifest);
  /*
   * What the resource has nothing for, whatever its layout is started from, is not handled,
   * whatever another's would be, and no part of the layout is there for it (2026-12-30: a
   * map was handled, of a recording with no place to its name). What no resource has is
   * for whoever asks to give: what the page does for itself (`page`), words of its own
   * (`given`), or a second resource to compare (`beside`).
   */
  const isTheirs = (capability?: string) => {
    const {
      page,
      given: words,
      beside,
    } = (capability && all[capability]) || {};
    return Boolean(page || words || beside);
  };
  const fits =
    read && !told
      ? fit({ needs: given, structures: [read.structure], level })
      : undefined;
  const unmet = (fits?.ok ? (fits.unmet ?? []) : []).filter(
    ({ need }) =>
      !handled.some((each) => each.need === need && isTheirs(each.capability)),
  );
  const lacking = new Set(unmet.map(({ need }) => need));
  const met = handled.filter(({ need }) => !lacking.has(need));
  const shows = new Set(met.flatMap(({ parts }) => parts));
  const nothing = new Set(
    handled
      .filter(({ need }) => lacking.has(need))
      .flatMap(({ parts }) => parts.filter((name) => !shows.has(name))),
  );
  /*
   * From a resource: its title, its Body and its views first, then what was asked for,
   * then a Panel, which shows a section for each of the rest it has (About, Contents,
   * Search, a Map, the Transcript, Annotations, the Collection).
   */
  if (read && has) {
    const { structure } = read;
    const views =
      structure.containers.Canvas +
      structure.containers.Timeline +
      structure.containers.Scene;
    /*
     * A Collection's Root opens its first member in the Body, and annotations' the
     * Manifest the first one is on, at its view.
     */
    const first = [
      ...(structure.properties.includes("label") ? ["Label"] : []),
      ...(views || structure.members || structure.targets ? ["Body"] : []),
      ...(views >= 2 || (structure.targets?.views ?? 0) >= 2 ? ["Items"] : []),
    ];
    const rest = placed.filter(
      (name) => !first.includes(name) && !nothing.has(name),
    );
    const panelled = [
      ...has.map(({ capability }) => capability),
      ...structure.properties.filter((property) => property in all),
    ].some((capability) => {
      const lead = leadOf(all[capability]);
      return !SHOWN_BY_LAYOUT.has(lead) && !rest.includes(lead);
    });
    placed.splice(
      0,
      placed.length,
      ...first,
      ...rest,
      ...(panelled && !rest.includes("Panel") ? ["Panel"] : []),
    );
    if (structure.members)
      notes.push(...membersNamed(structure.members, Boolean(read.address)));
    if (isImageAlone(structure.type))
      notes.push(
        "An image by itself, from its `info.json`: Clover shows it as one Canvas. It has no label, so give the page a title of its own.",
      );
    if (structure.targets)
      notes.push(
        structure.annotations.motivations.includes("georeferencing")
          ? "Georeferences: a Root opens what they georeference with its map laid on each Canvas, an image no Manifest names as a Canvas of its own, and a Map by itself, given them as `iiifContent`, lays every image over one map."
          : structure.targets.Manifest > 1
            ? `Annotations on ${structure.targets.Manifest} Manifests: the Viewer in its Gallery template shows a cell for each annotation, each opening in its Manifest, and a Root opens the Manifest the first one is on, at its view.`
            : // Read, and none on a Manifest: nothing for Clover to open them in. One
              // annotation alone is a content state, which opens what it targets.
              !structure.targets.Manifest &&
                structure.annotations.embedded &&
                structure.type !== "Annotation"
              ? NAMES_NO_MANIFEST
              : "Annotations: a Root opens the Manifest they are on, at the first one's view, and lists them in Annotations.",
      );
    if (structure.targets && structure.annotations.referenced)
      notes.push(
        "Pages of annotations it names were not read here: Clover reads every one as it opens them.",
      );
    else if (structure.annotations.referenced)
      notes.push(
        `${
          structure.sampled
            ? `Of the ${counted(structure.annotations.referenced, "annotation page")} it names, ${structure.sampled} ${structure.sampled > 1 ? "were" : "was"} read, for its words`
            : "Annotation pages it names were not read"
        }: Clover fetches them as the view moves (the Root's annotationPages).`,
      );
    if (structure.truncated)
      notes.push(
        "It is larger than this reads: what it has is of its first part.",
      );
  }
  /*
   * The layout a question about the resource is fitted with, where the fitter lays it out
   * by what it is (`byWhatItIs`): a suggestion starts from it, so the two agree. Its parts
   * are what the suggestion places; for the Viewer, the parts placed are for a layout of
   * your own.
   */
  const several = Boolean(members || (targets && targets.Manifest > 1));
  const fitted = read && fits && byWhatItIs(fits, read);
  if (fitted && !isViewer(fitted.layout))
    placed.splice(0, placed.length, ...placedIn(fitted.layout.parts));
  const arrangedNotes: string[] = [];
  if (story)
    arrangedNotes.push(
      told
        ? `The layout is a story to fill in. Show the work first, with clover_preview_layout. Then write the story's words where the layout has "…", as many passages as it takes, and in each \`target\` the place they are about, in the Canvas's own pixels. With no \`target\`, a passage shows the whole.${several ? " Each `manifestId` is the address of the work its passage is about, which the picture opens there and stays on until a passage names another." : ""} Show the story too, a draft as well: it is judged by scrolling it.`
        : `A story's words are the page's own, in a Passage each, with its place: ${all.story.given}.`,
    );
  const inOrder = told
    ? storyToTell(
        placed
          .filter(
            (name) =>
              !IN_STORY.has(name) && (!BY_DEFAULT.has(name) || named.has(name)),
          )
          .map((name) => ({ part: name })),
        several,
      )
    : arranged(placed, {
        pair: Boolean(pair),
        notes: arrangedNotes,
        structure: read?.structure,
      });
  if (told) placed.splice(0, placed.length, ...placedIn(inOrder));
  // Its title is a heading, as a fitted layout's is.
  const nodes = entitled(inOrder, level) ?? inOrder;
  if (fitted)
    notes.push(
      `Fitted to what the resource is: ${fitted.says}`,
      ...fitted.notes,
      ...(story ? arrangedNotes.slice(0, 1) : []),
    );
  else notes.push(...arrangedNotes);
  /*
   * The layout to start from: the fitted one; else the Viewer's, where a need named it or
   * a template, as the Viewer lays out its parts itself; else the parts placed, in a Root.
   */
  const ready = viewer || templates.length > 0;
  /*
   * The resource it reads: the one read, else, to compare, two samples side by side, so
   * the layout is written as comparing is, for the addresses chosen to take their place.
   */
  const resource = read
    ? read.address
      ? { resource: read.address }
      : undefined
    : pair && {
        resources: pair.map((name) => publishedAddress(RESOURCES[name])),
      };
  if (!read && pair)
    notes.push(
      "The layout's `resources` are two of the docs' samples: put the resources chosen in their place, by address or as JSON.",
    );
  // A resource given whole is the caller's own: it is not said again.
  if (read && !read.address)
    notes.push(
      "The layout leaves out the resource given as JSON: give it as the layout's `resource`, as it is or reshaped.",
    );
  const start: Layout | undefined = fitted
    ? { ...resource, ...fitted.layout }
    : ready
      ? { ...resource, viewer: templates[0] ? { template: templates[0] } : {} }
      : nodes.length
        ? { ...resource, parts: nodes }
        : undefined;
  // The fitter gives the Root its own, for what the resource read has.
  const layout = start && !fitted ? withRoot(start, rootProps) : start;
  if (layout && isViewer(layout) && nodes.length)
    notes.push(
      "The Viewer lays out its parts itself, in its template: the parts here are for a layout of your own, given as `parts`.",
    );
  /*
   * A layout of parts comes with how to arrange one (2026-12-22): told to read it first, a
   * model starts from the layout all the same. Asked for parts by their names alone, it
   * has been composing already, and the props are what it asks for. Words of the page's own
   * have no layout to start from, and how they go in one is the skill's to say. A story
   * that moves its picture comes with how to tell one in its place, which says how it is
   * laid out too.
   */
  const composed = layout
    ? !isViewer(layout)
    : handled.some(({ capability }) => capability && all[capability].given);
  if ((composed || story) && !(asksByName(given as string[]) && !read))
    taught.add(story ? TELLING : COMPOSING);
  // A template a layout was fitted with comes whole, as one a need names does.
  const shown =
    fitted && isViewer(fitted.layout)
      ? fitted.layout.viewer.template
      : undefined;
  const whole =
    shown && !templates.includes(shown) ? [...templates, shown] : templates;
  return {
    ok: true,
    ...(read && {
      resource: {
        ...(read.address && { address: read.address }),
        untrusted: true as const,
        says: UNTRUSTED,
        structure: read.structure,
      },
      has,
    }),
    handled: met,
    ...(unmet.length && { unmet }),
    ...(unknown.length && { unknown }),
    /*
     * Each part the layout places, or a need named, whole: an agent sets its props from
     * this one answer, and one named has what only code gives it too. What else handles
     * a need is named, with what it is and its docs, its props there or a call away
     * (2026-11-22).
     */
    parts: [
      ...[...new Set([...placed, ...named])].map((name) =>
        summary(findPart(name)!, named.has(name)),
      ),
      ...[...listed]
        .filter((name) => !placed.includes(name) && !named.has(name))
        .map((name) => {
          const { says, use, docs } = summary(findPart(name)!);
          return { name, says, ...(use && { use }), docs };
        }),
    ],
    ...(layout && { layout }),
    ...(skills &&
      taught.size > 0 && {
        skills: [...taught].map((name) => ({
          name,
          text: passedOn(skills[name]),
        })),
      }),
    ...(root && { root: rootSummary() }),
    viewer: viewerSummary({ viewer, templates: whole }),
    notes,
  };
}

/**
 * A layout fitted to a question (`fit.ts`) that goes by what the resource is, which a
 * suggestion starts from too: annotations given as the resource, shown where Clover
 * opens them, whatever is asked; a Collection, in the Gallery; a long paged book to read,
 * in Document. Never one that goes by what was asked for beside the Body, or by nothing,
 * which a suggestion arranges itself, with a Panel for the rest a resource has.
 */
function byWhatItIs(
  fitted: Fitted,
  { structure }: { structure: Structure },
): Extract<Fitted, { ok: true }> | undefined {
  if (!fitted.ok) return undefined;
  return structure.targets || fitted.rule === "browse" || fitted.rule === "read"
    ? fitted
    : undefined;
}

/** What arranges the parts a layout places, which a suggestion lists only where named. */
const ARRANGING = new Set(["Split", "SplitPane", "SplitHandle", "PanelToggle"]);

/** What a story to start from has, or lays out itself (`storyToTell`). */
const IN_STORY = new Set([
  ...ARRANGING,
  "Label",
  "Body",
  "Passage",
  "Value",
  "RequiredStatement",
]);

/** What a resource's suggestion places unasked, which a story has only where it is named. */
const BY_DEFAULT = new Set(["Items", "Panel"]);

/** The parts a layout places, in order, as a suggestion lists them: each once. */
function placedIn(nodes: readonly LayoutNode[]) {
  const found: string[] = [];
  const walk = (each: readonly LayoutNode[]) => {
    for (const node of each) {
      if (
        "part" in node &&
        !ARRANGING.has(node.part) &&
        !found.includes(node.part)
      )
        found.push(node.part);
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return found;
}

/**
 * What a layout of parts arranges itself, around what sits beside the Body: the pane's
 * toggle too, which it places among the Body's controls (`toggleFor`).
 */
const ARRANGED = new Set([
  "Label",
  "Body",
  "Items",
  "Panel",
  "PanelToggle",
  "Split",
  "SplitPane",
  "SplitHandle",
]);

/**
 * The parts placed, as nodes, arranged as a layout fitted to a question is
 * (`arrange.ts`): where the Body is placed with what sits beside it (a part a need
 * placed, or the Panel), its title over a Split, the Body and Items as a pager in its
 * first pane, what sits beside it in its second; to compare, each resource's Body over
 * what sits beside it, in a box that scrolls. Two or more such parts share a Panel,
 * opened on the first, as does one with the Panel placed besides. The rest follow, under
 * them: a box that scrolls holds only Clover's lists and the Panel, whose radios and
 * tab panel take focus, so the keyboard reaches all it holds (WCAG 2.1.1), where text
 * alone (a Metadata) would be out of its reach. Else in order, but for `Split`, which
 * arranges the rest as Composing's example does, Body in its first pane, the rest in
 * its second.
 */
function arranged(
  placed: string[],
  {
    pair,
    notes,
    structure,
  }: { pair: boolean; notes: string[]; structure?: Structure },
): LayoutNode[] {
  const plain = (name: string): LayoutNode => ({ part: name });
  const sides = placed
    .filter((name) => name in PART_SIDES)
    .map((name) => PART_SIDES[name]);
  const panel = placed.includes("Panel");
  const record = sides.length || panel ? [] : placed.filter(inRecord);
  if (
    placed.includes("Body") &&
    (pair || sides.length || panel || record.length)
  ) {
    const title = placed.includes("Label") ? plain("Label") : undefined;
    const others = placed
      .filter(
        (name) =>
          !ARRANGED.has(name) &&
          !(name in PART_SIDES) &&
          // The Panel's About has what its record says.
          !(panel ? inRecord(name) : record.includes(name)),
      )
      .map(plain);
    const names = sides.map((side) => SIDES[side].part);
    const opened = names.filter((name) => name !== SIDES.maps.part);
    if (panel && opened.length)
      notes.push(
        `The Panel opens on ${opened[0]}: its other sections show what else the resource has.`,
      );
    else if (!panel && sides.length > 1)
      notes.push(
        `${listedAs(names)} share a Panel, a section each, opened on ${names[0]}.`,
      );
    const side = record.length
      ? recordOf(record)
      : sides.length || panel
        ? sideOf(sides, { panel })
        : [];
    // Beside a record, thumbnails asked for are a strip, as a pager shows none.
    const items =
      placed.includes("Items") && (record.length > 0 ? "strip" : true);
    return [
      ...(pair
        ? underBody(side, { items, title })
        : besideBody(side, {
            items,
            title,
            reading: !panel && !!structure && isReading(sides, structure),
          })),
      ...others,
    ];
  }
  if (!placed.includes("Split")) return placed.map(plain);
  const rest = placed.filter((name) => name !== "Split");
  const held = rest.includes("Body");
  // The title stays over the panes, as Composing's header does, where a Body is in them.
  const over = held && rest.includes("Label") ? [plain("Label")] : [];
  const others = rest
    .filter(
      (name) =>
        name !== "Body" &&
        !(over.length && name === "Label") &&
        !(held && name === "PanelToggle"),
    )
    .map(plain);
  // Where the Body is in a pane, the pane beside it has its toggle there, as `besideBody`'s.
  const id = held && others.length ? paneIdOf(others) : undefined;
  const body: LayoutNode[] = held
    ? [{ part: "Body", ...(id && { children: [toggleFor(id)] }) }]
    : [];
  return [
    ...over,
    {
      part: "Split",
      children: [
        { part: "SplitPane", props: { min: "16rem" }, children: body },
        { part: "SplitHandle" },
        {
          part: "SplitPane",
          props: { ...(id && { id }), size: "24rem", min: "14rem" },
          children: others,
        },
      ],
    },
  ];
}
