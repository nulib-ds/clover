import { capabilities, catalog, findPart } from "docs/lib/compose/catalog";
import {
  type Layout,
  type LayoutNode,
  MOST_BESIDE,
  type Props,
  isViewer,
  withRoot,
} from "docs/lib/compose/layout";
import {
  PART_SIDES,
  SIDES,
  type Side,
  besideBody,
  sideOf,
  underBody,
} from "docs/lib/compose/arrange";
import { spaced } from "docs/lib/compose/space";
import { type Structure, isImageAlone } from "docs/lib/compose/structure";
import {
  type Meaning,
  NAMES_NO_MANIFEST,
  hasOf,
  needsWrong,
  hasNames,
  readNeeds,
  rootFor,
} from "docs/lib/compose/suggest";

/**
 * A layout fitted to a question (AGENTS.md, "Agent tools (WebMCP)"; the plan's fourth
 * phase, "Compose for the question"): what was asked, in a need's words, and what each
 * resource has, read for its structure alone, as plain data in; a layout out, by rules.
 * Each rule is a worked question with a test (`fit-questions.ts`), judged live on
 * `/test/fit` before it is kept. Clover for MCP servers fits one where
 * `clover_preview_layout` is given `needs`, and `clover_suggest_layout` arranges what it
 * places beside the Body the same way. A model never writes markup: it names what the
 * question needs, and the layout is the engine's.
 *
 * The rules, the first that applies:
 *
 * - More than four resources: one Collection made of them. In the Viewer's Gallery; or,
 *   where a part is asked for beside the Body, a select to move among them over the
 *   layout below.
 * - A template or the Viewer, named: that, for each resource.
 * - Two to four: each in a Root of its own, side by side, titled by its Label, the Body
 *   over what was asked for, which scrolls in a box of its own. Places in one resource
 *   to compare, likewise, the Body at each.
 * - Annotations given as the resource, where Clover opens them (an AnnotationCollection
 *   told by its first page, which its caller reads first): georeferences alone, the Map
 *   by itself, which lays every image over one map; annotations on two Manifests or
 *   more, the Gallery, a cell for each, each opening in its Manifest; on one, its Label
 *   over the Body beside Annotations, as below, with what else was asked for in a Panel.
 * - A Collection: the Gallery, whose lightbox opens each member with what it has.
 * - What a part beside the Body shows, which the resource has: its Label over a Split,
 *   the Body in the first pane, Items as a pager under it where there are two views or
 *   more, and the part in the second pane, open where the panes fit side by side. Its
 *   toggle is among the Body's controls, and its handle dragged past half its narrowest
 *   shuts it (`besideBody`). Two or more such parts share a Panel, opened on the first
 *   asked for, as does any asked for with the Panel by name. A search the layout runs
 *   opens the Panel on Search, ahead of that, as a search does in any Panel (Mat,
 *   2026-10-26; as an element too, 2026-12-19), which is said (`OPENED_BY_SEARCH`).
 * - A book of many pages to read: the Document template.
 * - Anything else, only to look: the Viewer in its Document template (`PRESENTING`), as
 *   the Viewer named alone is too, but where it opens at an answer (a place it is given,
 *   a search it runs, what one annotation targets), in Default (`ANSWERING`).
 *
 * A need the resource cannot meet is said, and never drawn as an empty box. What a
 * resource opens and this does not read (a Collection's members, the Manifests
 * annotations are on) is said not to be known, never to be missing. Nothing the
 * resource wrote reaches here: its structure is counts and checked tokens, and what is
 * said of it is said in the engine's own words.
 */

/** What a fitter is given: plain data. */
export interface FitInput {
  /** What was asked, in a need's words, as `clover_suggest_layout` reads them. */
  needs?: unknown;
  /** What each resource has, in the order given: one, or several to set side by side. */
  structures: readonly Structure[];
  /** Places in the one resource set side by side (`compare`): the layout is for each. */
  places?: number;
  /** Words to search the resource for: a search beside the Body runs them. */
  searchQuery?: string;
  /**
   * The level of the layout's title: 2 where no heading is over it, as in a
   * conversation's frame; one under the heading it sits beneath on a page.
   */
  level?: number;
  /**
   * Whether the Viewer opens at an answer in the resource (a place, annotations made for
   * it, what a content state names): in Default (`ANSWERING`), where it presents a
   * resource otherwise in Document (`PRESENTING`).
   */
  answering?: boolean;
}

/** Which rule a layout was fitted by. */
export type FitRule =
  | "browse"
  | "compare"
  | "template"
  | "map"
  | "beside"
  | "read"
  | "look";

/** A need, and why it is not met or not read, in the engine's words. */
export interface NeedSaid {
  need: string;
  says: string;
}

export type Fitted =
  | {
      ok: true;
      rule: FitRule;
      /** What it shows, and why, in a sentence of the engine's own. */
      says: string;
      /** The layout, with no resource in it: its caller gives it the one or the several. */
      layout: Layout;
      /** More than four resources: shown as one Collection made of them (`collectionOf`). */
      gather?: true;
      /** Needs the resources cannot meet, each said: nothing is drawn for them. */
      unmet?: NeedSaid[];
      /** Needs Clover has nothing by, each with what it might have meant. */
      unknown?: NeedSaid[];
      notes: string[];
    }
  | { ok: false; says: string };

const isSide = (name: string): name is Side => name in SIDES;

/**
 * What a resource lacks, in words, for a need it cannot meet: each capability `hasOf`
 * finds evidence of. A need for another is no layout's to meet or refuse.
 */
export const LACKS: Readonly<Record<string, string>> = {
  image: "images",
  video: "video",
  audio: "sound",
  "3d": "3D models",
  paged: "paged views",
  navigation: "more than one view",
  annotations: "annotations",
  transcripts: "captions or a transcript",
  search: "Content Search service",
  text: "text: no captions or transcript, no annotations of its words and no Content Search service",
  contents: "Ranges for a table of contents",
  maps: "navPlace or georeferencing",
  downloads: "renderings to download",
};

/** The fewest views of a paged resource that a reading is fitted to the Document template. */
export const READ_FROM = 8;

/**
 * The template the Viewer presents a resource in, where none is named: Document, whose
 * column gives a picture, a page or a recording all the room it has (Mat, 2026-12-18:
 * "MCP should lean toward the Document viewer rather than default for MCP responses that
 * do not require composing … the document viewer is better as it gives a wider view for
 * presented images, media, etc..."). The Viewer that opens at an answer stays in Default
 * (`ANSWERING`): Document does not yet start a recording at a content state's time, show
 * the words of an annotation its content picks, or open its aside on a search the Root
 * runs.
 */
export const PRESENTING = "Document";

/** The template the Viewer opens at an answer in: a place, annotations, a search. */
export const ANSWERING = "Default";

/** The most resources one Collection is made of for a question: each is read first. */
export const MOST_GATHERED = 20;

/** A resource's views: its Canvases, Timelines and Scenes. */
const viewsOf = ({ containers }: Structure) =>
  containers.Canvas + containers.Timeline + containers.Scene;

/** The Label over what a layout shows: a heading, so each resource side by side is titled. */
const titleAt = (level: number): LayoutNode => ({
  part: "Label",
  props: { as: `h${level}` },
});

/** What asks for the Panel by name: its part, and the capability it answers. */
const PANEL = new Set(["Panel", "information-panel"]);

/** Words joined as a sentence lists them: "Search, Contents and Annotations". */
const listed = (names: readonly string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : (names[0] ?? "");

const counted = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** A word with its article, as a sentence names one: "an AnnotationPage", "a Manifest". */
export const indefinite = (word: string) =>
  `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;

/** What is said of images given by their `info.json` beside others (WCAG 2.4.6). */
const UNTITLED =
  "An image's `info.json` has no label, so nothing titles it: to title one, give it in a Manifest of its own, with a label, as JSON.";

/** A template, as a sentence says it: "the Viewer in its Gallery template (a grid, …)". */
function templateSaid(name: string) {
  const template = catalog().templates.find((each) => each.name === name);
  return `the Viewer in its ${name} template${template?.description ? ` (${template.description})` : ""}`;
}

const sentence = (text: string) =>
  `${text[0].toUpperCase()}${text.slice(1).replace(/\.$/, "")}.`;

/**
 * The side a resource's text is beside the Body by: what is said aloud, captions or a
 * transcript; else the words of its pages, annotated; else a search of them; else the
 * pages of annotations it refers to, which may hold its words.
 */
function textSide(structure: Structure): Side | undefined {
  if (structure.captions || structure.transcripts) return "transcripts";
  if (structure.texts) return "annotations";
  if (structure.services.some((kind) => kind.startsWith("search-")))
    return "search";
  if (structure.annotations.referenced) return "annotations";
  return undefined;
}

const isSearch = (meaning: Meaning) =>
  ("capability" in meaning && meaning.capability === "search") ||
  ("part" in meaning && meaning.part === "Search");

/**
 * Where a Panel opens while its layout runs a search, said after "opened on": a search
 * started outside the Panel's Search section opens it, ahead of the section the Panel
 * names (`value`), which it opens on with no search.
 */
const OPENED_BY_SEARCH = `${SIDES.search.part} by the layout's search`;

/**
 * The parts a layout of parts shows: each it places, and the Canvas, Timeline and Scene
 * its Body shows by, and the Panel's sections where it has one.
 */
function partsIn(nodes: readonly LayoutNode[]) {
  const shown = new Set<string>();
  const walk = (each: readonly LayoutNode[]) => {
    for (const node of each) {
      if ("part" in node) shown.add(node.part);
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  if (shown.has("Body")) for (const part of BODY_SHOWS) shown.add(part);
  if (shown.has("Panel")) for (const part of PANEL_SHOWS) shown.add(part);
  return shown;
}

/** What sets panes side by side. */
const PANES = ["Split", "SplitPane", "SplitHandle"];

/** What the Body shows by, as it turns to a view of each kind. */
const BODY_SHOWS = ["Canvas", "Timeline", "Scene"];

/** What a Panel shows, where the resource has it: its sections, and its tabs and toggle. */
const PANEL_SHOWS = [
  "About",
  "Tab",
  "PanelToggle",
  ...Object.values(SIDES).map(({ part }) => part),
];

/**
 * The parts a meaning is shown by: none to place for a template, the Viewer, the Root or
 * a group, which a layout is chosen by or answers in its covers.
 */
const partsOf = (meaning: Meaning): readonly string[] | undefined =>
  "part" in meaning
    ? [meaning.part]
    : "capability" in meaning
      ? capabilities()[meaning.capability]?.parts
      : undefined;

/**
 * A layout fitted to what was asked and what the resources have (see above), or why
 * none can be.
 */
export function fit({
  needs,
  structures,
  places = 0,
  searchQuery,
  level = 2,
  answering = false,
}: FitInput): Fitted {
  if (!structures.length)
    return { ok: false, says: "A layout is fitted to a resource: give one." };
  const given = needs ?? [];
  const wrong = needsWrong(given);
  if (wrong) return { ok: false, says: wrong };
  const several = structures.length;
  const gather = several > MOST_BESIDE;
  if (several > MOST_GATHERED)
    return {
      ok: false,
      says: `Give ${MOST_GATHERED} resources at the most: they are read first, then shown as one Collection.`,
    };
  const evidence = structures.map(hasOf);
  // What every resource has, by name, for a need nothing is read in.
  const common = evidence[0].filter(({ capability }) =>
    evidence.every((each) =>
      each.some((found) => found.capability === capability),
    ),
  );
  const { meant, unknown } = readNeeds(
    given as string[],
    hasNames(common, several > 1 ? "Every resource has" : "The resource has"),
  );
  const query = searchQuery?.trim();
  // Words to search for ask for a search, as a need to search does.
  if (query && !meant.some(({ meanings }) => meanings.some(isSearch)))
    meant.push({ need: "searchQuery", meanings: [{ capability: "search" }] });
  /*
   * What every resource has, by its capability in Clover's words (`hasOf`). Annotations
   * lists a page's words too, its `supplementing` text, which `hasOf` counts as text, and
   * a video's sound plays with it, so a need to listen is met by one: "listen to his
   * talk", of a filmed talk, is never told the resource has no sound (a silent film is
   * not told from its structure).
   */
  const ALSO: Readonly<Record<string, string>> = {
    annotations: "text",
    audio: "video",
  };
  const evidenceOf = (at: number, capability: string) =>
    evidence[at].find((each) => each.capability === capability)?.evidence ??
    (ALSO[capability]
      ? evidence[at].find((each) => each.capability === ALSO[capability])
          ?.evidence
      : undefined);
  const has = (capability: string) =>
    structures.every((_, at) => evidenceOf(at, capability) !== undefined);
  const lacks = (capability: string) =>
    several > 1
      ? `Not every resource has ${LACKS[capability]}.`
      : `It has no ${LACKS[capability]}.`;
  const [structure] = structures;
  /*
   * What one resource opens and this does not read: a Collection's members, read only as
   * each is opened, and the Manifests annotations given as the resource are on. Whether
   * they meet a need is not known here, so the need is said to be unknown, never unmet.
   * Side by side, each is fitted by what it has.
   */
  const opens =
    several > 1
      ? undefined
      : structure.type === "Collection"
        ? "members"
        : (structure.targets?.Manifest ?? 0) > 0
          ? "manifests"
          : undefined;
  const unread = (capability: string) =>
    opens === "members"
      ? capability !== "collections"
      : opens === "manifests" && capability !== "annotations";
  const views = Math.max(...structures.map(viewsOf));
  const items = views >= 2;
  const title = titleAt(level);

  /*
   * What each need asks for, by kind: a template or the Viewer, named; what sits beside
   * the Body; to browse, to read or to compare; a format. A need is met where any of what
   * it means is, so a kind of material (a newspaper: pages, their text, a search, its
   * articles) asks for all of it, and is said not to be met only where none of it is.
   */
  let template: string | undefined;
  let viewer = false;
  let read = false;
  let panel = false;
  const sides: Side[] = [];
  const unmet: NeedSaid[] = [];
  // Needs what the resource opens may meet, which this does not read (`unread`).
  const unknownHere: string[] = [];
  // What the Root is given for the needs that are met, or that what it opens may meet.
  const rootProps: Props = {};
  for (const { need, meanings } of meant) {
    let met = false;
    let maybe = false;
    const why: string[] = [];
    const check = (yes: boolean, said: string) => {
      if (yes) met = true;
      else why.push(said);
    };
    // A capability each resource has, or that what it opens may have, unread.
    const checkHas = (capability: string) => {
      if (!has(capability) && unread(capability)) maybe = true;
      else check(has(capability), lacks(capability));
    };
    for (const meaning of meanings) {
      if ("template" in meaning) {
        template ??= meaning.template;
        met = true;
      } else if ("viewer" in meaning) {
        viewer = true;
        met = true;
      } else if ("capability" in meaning || "part" in meaning) {
        const name =
          "capability" in meaning ? meaning.capability : meaning.part;
        const texts = name === "text" ? structures.map(textSide) : [];
        const side =
          "part" in meaning
            ? PART_SIDES[name]
            : name === "text"
              ? texts.every((each) => each === texts[0])
                ? texts[0]
                : undefined
              : name === "annotationCollections" || name === "annotationNumbers"
                ? "annotations"
                : isSide(name)
                  ? name
                  : undefined;
        if (side) {
          if (!sides.includes(side)) sides.push(side);
          checkHas(side);
        } else if (PANEL.has(name)) {
          panel = true;
          met = true;
        } else if ("part" in meaning) met = true;
        else if (name === "text")
          check(
            false,
            texts.some(Boolean)
              ? "Each resource has its text in another way: ask for captions, annotations or a search by name."
              : lacks("text"),
          );
        else if (name === "collections" || name === "discovery")
          check(
            gather ||
              (several === 1 &&
                (structure.type === "Collection" ||
                  (structure.targets?.Manifest ?? 0) > 1)),
            "To browse is a Collection, annotations on several Manifests, or more than four resources: give one, or the resources as a list.",
          );
        else if (name === "paged") {
          read = true;
          checkHas("paged");
        } else if (name === "compare" || name === "sync")
          check(
            several > 1 || places > 1,
            "Comparing is two to four resources side by side, or places in one: give the resources as a list, or the places to compare.",
          );
        else if (LACKS[name]) checkHas(name);
        else met = true;
      } else met = true;
    }
    if (met || maybe) Object.assign(rootProps, rootFor(meanings));
    if (!met && maybe) unknownHere.push(need);
    else if (!met && why.length) unmet.push({ need, says: why[0] });
  }

  // What is asked for beside the Body, which every resource has: another is said, not drawn.
  const met = sides.filter(has);
  const run =
    query && met.includes("search") ? { searchQuery: query } : undefined;
  /*
   * The Viewer or a template, named: in that template; the Viewer alone presents the
   * resource in Document, or opens at an answer in Default (`ANSWERING`): the search it
   * runs, or the place it was given.
   */
  const shownIn = template ?? (run || answering ? undefined : PRESENTING);
  const named: Layout = {
    viewer: {
      ...(shownIn && { template: shownIn }),
      ...(run && { props: run }),
    },
  };
  const notes: string[] = [];
  const names = met.map((side) => SIDES[side].part);
  const beside = met.length > 0 || panel;
  const side = sideOf(met, { panel });
  // Where a Panel of them opens: the first asked for, but Search where the layout searches.
  const searches = run !== undefined && names[0] !== SIDES.search.part;
  const opensOn = searches ? OPENED_BY_SEARCH : names[0];
  const sideSaid = panel
    ? `the Panel${met.length ? `, opened on ${opensOn}` : ""}`
    : listed(names);
  if (met.length > 1 && !panel)
    notes.push(
      `A Panel holds ${listed(names)}, a section each, opened on ${opensOn}${
        searches ? `: without one, on ${names[0]}` : ""
      }.`,
    );
  // Needs what the resource opens may meet, each said: it is read only as it opens.
  if (unknownHere.length) {
    const asked = listed(unknownHere.map((need) => `"${need}"`));
    const verb = unknownHere.length > 1 ? "are" : "is";
    const many = (structure.targets?.Manifest ?? 0) > 1;
    notes.push(
      opens === "members"
        ? `Its members are read only as each is opened, so ${asked} ${verb} not known to be met here: Clover shows what each has as it opens.`
        : many
          ? `The Manifests its annotations are on are read only as each opens, so ${asked} ${verb} not known to be met here: Clover shows what each has as it opens.`
          : `The Manifest its annotations are on is read only as it opens, so ${asked} ${verb} not known to be met here: Clover shows what it has as it opens.`,
    );
  }
  // Parts asked for that a layout of parts does not place, each said: never a box left out quietly.
  const unplaced = (rule: FitRule, layout: Layout) => {
    if (isViewer(layout)) return;
    const shown = partsIn(layout.parts);
    // Resources side by side are what panes side by side were asked for.
    if (rule === "compare") for (const part of PANES) shown.add(part);
    // Georeferences are the annotations the Map shows.
    if (rule === "map") shown.add("Annotations");
    for (const { need, meanings } of meant) {
      if (unmet.some((each) => each.need === need)) continue;
      const parts = meanings.map(partsOf);
      if (parts.some((each) => !each || each.some((part) => shown.has(part))))
        continue;
      const named = [...new Set(parts.flat())] as string[];
      notes.push(
        `"${need}" is not placed: it is ${listed(named)}. Give a layout of your own with ${named.length > 1 ? "them" : "it"}, or name the Viewer, whose Default template shows most of what a resource has.`,
      );
    }
  };
  const done = (
    rule: FitRule,
    says: string,
    layout: Layout,
    more: { gather?: true } = {},
  ): Fitted => {
    unplaced(rule, layout);
    return {
      ok: true,
      rule,
      says: sentence(says),
      layout: spaced(leveled(withRoot(layout, rootProps), level)),
      ...more,
      ...(unmet.length > 0 && { unmet }),
      ...(unknown.length > 0 && { unknown }),
      notes,
    };
  };

  // More than four: one Collection of them, in a template, the Gallery, or a select to
  // move among them over the Body and what was asked for beside it.
  if (gather) {
    const loose = structures.findIndex(
      ({ type }) => type !== "Manifest" && type !== "Collection",
    );
    if (loose >= 0)
      return {
        ok: false,
        says: `More than ${MOST_BESIDE} are shown as one Collection, whose members are Manifests and Collections: resource ${loose + 1} is ${indefinite(structures[loose].type)}.`,
      };
    const made = `one Collection made of the ${several} resources`;
    if (template || viewer)
      return done(
        "template",
        `${made}, in ${templateSaid(shownIn ?? ANSWERING)}`,
        named,
        { gather: true },
      );
    if (beside)
      return done(
        "beside",
        `${made}, a select to move among them over each one's Label, and the Body beside ${sideSaid}`,
        {
          ...(run && { root: run }),
          parts: [
            { part: "CollectionSelect" },
            ...besideBody(side, { items, title }),
          ],
        },
        { gather: true },
      );
    return done(
      "browse",
      `${made}, in ${templateSaid("Gallery")}`,
      { viewer: { template: "Gallery" } },
      { gather: true },
    );
  }

  // Side by side, each is told from the next by its title, which an `info.json` lacks.
  if (several > 1 && structures.some(({ type }) => isImageAlone(type)))
    notes.push(UNTITLED);

  // A template or the Viewer, named: for each of several, side by side.
  if (template || viewer) {
    const said = templateSaid(shownIn ?? ANSWERING);
    return several > 1
      ? done(
          "compare",
          `each of the ${several} resources in ${said}, side by side`,
          named,
        )
      : done("template", said, named);
  }

  // Two to four: each in a Root of its own, side by side, titled by its Label.
  if (several > 1)
    return done(
      "compare",
      `each of the ${several} resources in a Root of its own, side by side, titled by its Label${
        beside ? `, the Body over ${sideSaid} in each` : ""
      }`,
      {
        ...(run && { root: run }),
        parts: underBody(beside ? side : [], { items, title }),
      },
    );

  // Places in the one resource, side by side: the Body at each, over what was asked for.
  if (places > 1)
    return done(
      "compare",
      `the Body at each of ${places} places in it, side by side${
        beside ? `, over ${sideSaid}` : ""
      }`,
      {
        ...(run && { root: run }),
        parts: underBody(beside ? side : [], { items: false }),
      },
    );

  // Annotations given as the resource, where Clover opens them.
  if (structure.targets) {
    const { targets, annotations } = structure;
    const given = evidenceOf(0, "annotations");
    const georeferences = annotations.motivations.includes("georeferencing");
    // Georeferences alone: the Map by itself lays every image they place over one map.
    if (
      georeferences &&
      annotations.motivations.every((word) => word === "georeferencing")
    )
      return done(
        "map",
        `the Map by itself, which lays every image its georeferences place over one map: it has ${given}`,
        { root: false, parts: [{ part: "Map" }] },
      );
    // On several Manifests: a cell for each, each opening in its own.
    if (targets.Manifest > 1)
      return done(
        "browse",
        `${templateSaid("Gallery")}, a cell for each annotation, each opening in its Manifest: it has ${given}`,
        { viewer: { template: "Gallery" } },
      );
    /*
     * On one: the Root opens that Manifest at the first one's view, Annotations beside the
     * Body; what else was asked for, which the Manifest may have, in a Panel with them,
     * which shows a section only where there is one. A Map asked for is not placed.
     */
    if (targets.Manifest === 1 || (georeferences && annotations.embedded)) {
      const shown: Side[] = [
        "annotations",
        ...sides.filter(
          (each) =>
            each !== "annotations" &&
            each !== "maps" &&
            (has(each) || unread(each)),
        ),
      ];
      const paged =
        targets.views >= 2 ||
        annotations.referenced > 0 ||
        (targets.Manifest === 0 && annotations.embedded >= 2);
      const searched =
        query && shown.includes("search") ? { searchQuery: query } : undefined;
      const panelled = panel || shown.length > 1;
      // The Manifest is not read here: its search opens the Panel only where it has one.
      const opensOn = `Annotations${
        searched
          ? `, or on ${OPENED_BY_SEARCH} where the Manifest has a search service`
          : ""
      }`;
      if (shown.length > 1 && !panel)
        notes.push(
          `A Panel holds ${listed(shown.map((each) => SIDES[each].part))}, a section each, opened on ${opensOn}.`,
        );
      return done(
        "beside",
        `its Label over the Body beside ${panelled ? `the Panel, opened on ${opensOn}` : "Annotations"}${
          paged ? ", with Items as a pager under the Body" : ""
        }: the Root opens ${targets.Manifest ? "the Manifest they are on" : "what they georeference"}, at the first one's view, and it has ${given}`,
        {
          ...(searched && { root: searched }),
          parts: besideBody(sideOf(shown, { panel }), { items: paged, title }),
        },
      );
    }
    /*
     * Its pages not read, or one annotation: the Viewer opens what it targets, at an
     * answer, so in Default (`ANSWERING`).
     */
    if (!annotations.embedded || structure.type === "Annotation")
      return done(
        "look",
        annotations.embedded
          ? `${templateSaid(ANSWERING)}, opened at what it targets`
          : `${templateSaid(ANSWERING)}: its annotations are in pages not read here, and the Viewer opens what the first one targets`,
        { viewer: {} },
      );
    return { ok: false, says: NAMES_NO_MANIFEST };
  }

  // A Collection: the Gallery, whose lightbox opens each member with what it has.
  if (structure.type === "Collection")
    return done(
      "browse",
      `${templateSaid("Gallery")}: ${evidenceOf(0, "collections")}`,
      { viewer: { template: "Gallery" } },
    );

  // What was asked for beside the Body, which it has.
  if (beside)
    return done(
      "beside",
      `its Label over the Body beside ${sideSaid}${
        views >= 2 ? ", with Items as a pager under the Body" : ""
      }${
        met.length
          ? `: it has ${met.map((each) => evidenceOf(0, each)).join("; ")}`
          : ""
      }`,
      { ...(run && { root: run }), parts: besideBody(side, { items, title }) },
    );

  // A book of many pages, to read.
  if (read && structure.behavior.includes("paged") && views >= READ_FROM)
    return done(
      "read",
      `${templateSaid("Document")}: ${counted(views, "view")}, paged`,
      { viewer: { template: "Document" } },
    );

  // Only to look: the Viewer presents it, in Document, or opens at an answer in Default.
  return answering
    ? done("look", templateSaid(ANSWERING), { viewer: {} })
    : done("look", templateSaid(PRESENTING), {
        viewer: { template: PRESENTING },
      });
}

/**
 * A layout's headings at `level`, its title's, where it is not 2: the Viewer titles
 * itself at it, and each part with headings of its own takes the level under it, as a
 * page's outline needs (WCAG 1.3.1). At 2, each keeps its own, which is so already.
 */
function leveled(layout: Layout, level: number): Layout {
  if (level === 2) return layout;
  if (isViewer(layout))
    return {
      ...layout,
      viewer: {
        ...layout.viewer,
        props: { ...layout.viewer.props, headingLevel: level },
      },
    };
  const walk = (nodes: LayoutNode[]): LayoutNode[] =>
    nodes.map((node) => {
      const children = node.children && walk(node.children);
      if ("element" in node) return { ...node, ...(children && { children }) };
      const info = findPart(node.part)?.props.find(
        (prop) => prop.prop === "headingLevel",
      );
      const reads = info && !info.description.startsWith("Alone:");
      return {
        ...node,
        ...(reads && {
          props: { ...node.props, headingLevel: level + 1 },
        }),
        ...(children && { children }),
      };
    });
  return { ...layout, parts: walk(layout.parts) };
}

/** A member of a Collection made for a question, as IIIF writes one. */
export interface Gathered {
  id: string;
  type: "Manifest" | "Collection";
  label: Record<string, string[]>;
  thumbnail?: { id: string; type: string; format?: string }[];
}

/** The most a label made for a member keeps: languages, values of each, characters of a value. */
const LABEL_MOST = { languages: 8, values: 4, characters: 500 };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const firstOf = (value: unknown) => (Array.isArray(value) ? value[0] : value);

/**
 * A label, as Presentation 3 writes one, from a resource's own in any version: a
 * language map, or Presentation 2's text, or its values with their languages. Bounded
 * (`LABEL_MOST`); none, where it has none.
 */
function labelOf(given: unknown): Record<string, string[]> | undefined {
  const map: Record<string, string[]> = {};
  const add = (language: string, value: unknown) => {
    if (typeof value !== "string" || !value.trim()) return;
    if (!map[language] && Object.keys(map).length >= LABEL_MOST.languages)
      return;
    const values = (map[language] ??= []);
    if (values.length < LABEL_MOST.values)
      values.push(value.slice(0, LABEL_MOST.characters));
  };
  if (isRecord(given) && !("@value" in given))
    for (const [language, values] of Object.entries(given))
      for (const value of Array.isArray(values) ? values : [values])
        add(language, value);
  else
    for (const value of Array.isArray(given) ? given : [given])
      if (typeof value === "string") add("none", value);
      else if (isRecord(value))
        add(
          typeof value["@language"] === "string" ? value["@language"] : "none",
          value["@value"],
        );
  return Object.keys(map).length ? map : undefined;
}

/** A thumbnail, as Presentation 3 writes one, from a resource's first in any version. */
function thumbnailOf(given: unknown): Gathered["thumbnail"] {
  const first = firstOf(given);
  const id =
    typeof first === "string"
      ? first
      : isRecord(first)
        ? (first.id ?? first["@id"])
        : undefined;
  if (typeof id !== "string" || !/^https?:\/\//.test(id)) return undefined;
  const format = isRecord(first) ? first.format : undefined;
  return [
    {
      id,
      type: "Image",
      ...(typeof format === "string" && /^image\/[\w.+-]+$/.test(format)
        ? { format }
        : {}),
    },
  ];
}

/**
 * A resource read for a question, as a member of the Collection made of them: by its
 * address, with its label and its thumbnail as it gives them, for Clover to show, as it
 * would show the resource itself. Nothing here is told to a model or decides a layout.
 * None for a resource that is no Manifest or Collection.
 */
export function gatheredOf(
  json: unknown,
  address: string,
  type: string,
): Gathered | undefined {
  if (type !== "Manifest" && type !== "Collection") return undefined;
  const resource = isRecord(json) ? json : {};
  const thumbnail = thumbnailOf(resource.thumbnail);
  return {
    id: address,
    type,
    label: labelOf(resource.label) ?? { none: [address] },
    ...(thumbnail && { thumbnail }),
  };
}

/**
 * More than four resources, as one Collection made of them for a question, which the
 * Gallery shows: its id and label the caller's, its members as `gatheredOf` gives them.
 */
export function collectionOf(
  members: readonly Gathered[],
  { id, label }: { id: string; label: string },
) {
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id,
    type: "Collection",
    label: { en: [label] },
    items: members,
  };
}
