/*
 * `clover_preview_layout` on a server: IIIF content, or a layout of Clover's parts, shown
 * in the conversation it was asked for in, where the docs' tool of that name draws one on
 * a docs page. Its name and title are the docs'; its description and inputs are this
 * package's, since what it shows, and where, are its own.
 *
 * One call carries one of three jobs, or several:
 *
 * - Present: a `resource`, which opens in the Viewer, with a short summary of it for the
 *   model (`describeWork`: bounded, and labeled as retrieved data). Or the resource
 *   itself, given whole as JSON, made or reshaped in the conversation (Mat, 2026-12-12:
 *   "any iiif resource clover handles should be able to be handed direct as on the fly
 *   created json"), which Clover shows as it is given, and which needs no summary.
 * - Answer: where to open it (`at`), annotations made in the conversation
 *   (`annotations`), or places to set side by side (`compare`), each checked against the
 *   resource and written as IIIF that Clover reads today (`places.ts`). Nothing is
 *   written to the resource, and the view opens at a place asked for wherever the
 *   resource itself says to begin. Annotations given with no place to open at are the
 *   view's content themselves, in a page of the conversation's own, as Clover opens
 *   annotations given as its content: at the first, picked, its words on the Body, and on
 *   to each.
 *   A resource given whole has no address for those to name: it opens at a place by its
 *   own `start`, on a copy, and its annotations are listed with it, at the first.
 * - Compose: a `layout`, as `clover_compose_layout` takes one, checked by the engine.
 * - Fit: the question's `needs`, in a need's words, and words to `search` for: the engine
 *   fits a layout to them and to what each resource has (`docs/lib/compose/fit.ts`, the
 *   plan's fourth phase), so a model names what the question needs and never writes
 *   markup. Several `resources` are fitted too: two to four side by side, more as one
 *   Collection made of them for the conversation. A need a resource cannot meet is said
 *   in the answer, never shown as an empty box.
 *
 * Whatever it shows follows the host, as the viewer app hears it: the host's light or
 * dark theme, its ground where Clover's colors hold on it, and its font (Mat,
 * 2026-12-11: "Follow Claude's theme", "can you follow claude font as well"). A look of
 * another kind is the person's to ask for, in their prompt: `styling` carries it (a
 * theme, an accent, a ground, a font), resolved and held to WCAG's contrast (the engine's
 * `look.ts`), and nothing here chooses one that was not asked for. It goes with the layout
 * the model is given back, so its code and its export wear what was shown.
 *
 * The answer says how large each Canvas shown is, and how long (`sizesOf`, `places.ts`;
 * 2026-12-21): a region measured on a smaller copy of a picture holds, and lands on the
 * wrong thing, unless the model knows the size to scale it to.
 *
 * What the viewer app is handed is the engine's own tree for the checked layout, as
 * plain data (`view.ts`), so a conversation shows what the layout's code would. And the
 * model is handed that layout, where the call did not give it as it is shown
 * (`givenBack`; Mat, 2026-12-21: "Yes, add it"), so what a person sees is what they get
 * as files or as code, and what is changed when they ask for a change. What does not hold
 * is answered with what to fix, and with nothing to show. A client that has not said it
 * shows MCP Apps is answered with the layout's code and, for the Viewer, a link to the
 * homepage's playground.
 */
import {
  PLACE_TITLE,
  type Hints,
  type Issue,
  type Layout,
  type ToolDefinition,
  type Fitted,
  type ReadJson,
  type Restyled,
  CLOVER,
  CLOVER_OPENS,
  MOST_BESIDE,
  MOST_GATHERED,
  PDF_ON_PAGES,
  ANSWERING,
  PRESENTING,
  STYLING_SCHEMA,
  TITLE_EACH,
  addressOf,
  agentTools,
  argumentsOf,
  asksForWords,
  checkLayout,
  collectionOf,
  decodeContentState,
  encodeContentState,
  fit,
  gatheredOf,
  hinted,
  indefinite,
  labelOf,
  isViewer,
  nodePlaces,
  nodesOf,
  staysAt,
  tileNotes,
  jsonOf,
  marksIn,
  pageAddress,
  planPreview,
  readJson,
  resolveContentState,
  resourceText,
  readsInLight,
  restyle,
  structureOf,
  structureRead,
  treeOf,
  wholeOf,
  saveSheet,
  writeLayout,
  underBody,
} from "./engine";
import {
  asList,
  asRecord,
  describeWork,
  flattenLabel,
  isAddress,
  OPENS,
  projectWork,
  withWholeCredit,
  resourceId,
  resourceType,
  type IIIFLabel,
  type IIIFResource,
} from "./iiif";
import {
  type Annotated,
  type Beginning,
  type LabelMap,
  MOST_ANNOTATIONS,
  type Placed,
  type Places,
  annotationOf,
  beginningAt,
  firstWords,
  fragmentOf,
  isVersion2,
  noPlaces,
  noStart,
  pageOf,
  placeAt,
  placeOf,
  placesOf,
  sizedOf,
  sizesOf,
  startOf,
  startingAt,
  stateOf,
} from "./places";
import { viewOf } from "./view";
import { isLooks } from "./styling";
import {
  FULL_SCREEN_PARTS,
  noControls,
  type Asked,
  type Styling,
  type View,
  type ViewElement,
} from "./wire";

export const PREVIEW_TOOL = "clover_preview_layout";

/** A place, as the tool's schema says one: each of its inputs that names a place takes it. */
const PLACE = {
  canvas: {
    description:
      "A Canvas's place among the resource's (1 is the first), or its id. Left out: the first.",
  },
  region: {
    type: "array",
    items: { type: "number" },
    description:
      "[x, y, width, height], in the Canvas's own pixels, which the answer's `canvases` give: scale one measured on a copy.",
  },
  time: {
    description: "Seconds into the Canvas: a number, or [from, to].",
  },
  pdfPage: {
    type: "integer",
    description:
      "Where the Canvas paints a PDF, a page of it by its place in the file, whatever number is printed on it: 1 is the first.",
  },
};

/**
 * The tool, as a server lists it: the docs' name and title, the layout's schema as the
 * docs give it, and this package's description, held to the docs' limits
 * (`preview.test.ts`).
 */
export const previewTool = (): ToolDefinition => {
  const docs = agentTools().find((tool) => tool.name === PREVIEW_TOOL)!;
  const { layout } = docs.inputSchema.properties as Record<string, unknown>;
  return {
    name: docs.name,
    title: docs.title,
    description: `Shows IIIF content in the conversation: a resource, by address or as JSON, in Clover's Viewer, or in a layout, fitted to the question's \`needs\` or as clover_compose_layout takes one. To answer about an item, opens it at a place, with your annotations, or sets places side by side. Gives its Canvases' sizes, or what to fix. With no MCP Apps, gives code and a link. ${CLOVER}`,
    inputSchema: {
      type: "object",
      properties: {
        resource: {
          type: ["string", "object"],
          description:
            "What to show: a IIIF resource's address, a content state, or the resource itself as JSON, made or reshaped. Alone, it is fitted to what it is.",
        },
        resources: {
          type: "array",
          items: { type: ["string", "object"] },
          description: `Several, each as \`resource\` takes one, fitted to \`needs\`: 2 to ${MOST_BESIDE} side by side, up to ${MOST_GATHERED} as one Collection.`,
        },
        title: {
          type: ["string", "object"],
          description:
            'What you show together is, the heading over it: "Winslow Homer\'s watercolors". For `resources`, `compare`, or your `annotations`.',
        },
        context: {
          type: "array",
          items: { type: ["string", "object"] },
          description:
            "A line about each of `resources` or `compare`, in order, shown with it: who made it, when, and why it is here.",
        },
        needs: {
          type: "array",
          items: { type: "string" },
          description:
            "What the question needs, as clover_suggest_layout reads needs: the layout is fitted to them and to what each resource has. Not with `layout`.",
        },
        search: {
          type: "string",
          description:
            "Words to search the resource for, by its Content Search service: Search lists the results beside the Body.",
        },
        layout,
        at: {
          type: "object",
          description:
            "Where to open the resource, to answer about it: a Canvas, a region of it, a time in it, or a page of the PDF it paints.",
          properties: PLACE,
        },
        annotations: {
          type: "array",
          items: { type: "object" },
          description:
            'Yours: what to see, and why each image is here. { "text": "…", "canvas": 2, "region": [x, y, width, height] } each, placed as `at` is. Not saved.',
        },
        compare: {
          type: "array",
          items: { type: "object" },
          description: `Two to ${MOST_BESIDE} places to set side by side, each as \`at\` gives one, in a view of its own.`,
        },
        styling: {
          type: "object",
          description:
            'Only where the user asks or suggests a look: { "accent": "#4e2a84", "font": "EB Garamond, serif" }. Left out: the host\'s theme and font.',
          properties: STYLING_SCHEMA,
        },
      },
    },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
  };
};

/** What the tool takes, by its schema's own names. */
let takes: Record<string, string> | undefined;
const previewTakes = () =>
  (takes ??= Object.fromEntries(
    Object.keys(previewTool().inputSchema.properties as object).map((name) => [
      name,
      "",
    ]),
  ));

/** What sits in one of those, given beside them or in a `layout`. */
const INSIDE_HINTS: Hints = [
  [
    /^(canvas|region|xywh|bbox|time|start|end)$/i,
    'It goes in `at`, an argument of its own: { "canvas": 2, "region": [x, y, width, height], "time": [from, to] }.',
  ],
  [
    /^(pdf[_-]?)?page$/i,
    'It goes in `at`, an argument of its own: { "canvas": 12 } for a page of a book, or { "pdfPage": 12 } for one of a PDF.',
  ],
  [
    /^(theme|accent|background|text|(title|heading)?[_-]?fonts?|colou?rs?|palette|look)$/i,
    'It goes in `styling`: { "theme": "dark", "accent": "#4e2a84", "font": "Georgia, serif" }.',
  ],
];

/** And what sits in a `layout`, given beside it. */
const HINTS: Hints = [
  ...INSIDE_HINTS,
  [
    /^(viewer|template|root|parts)$/,
    'It goes in `layout`: { "viewer": { "template": "Document" } }, or { "parts": [{ "part": "Body" }] }.',
  ],
  [
    /^(label|heading)$/i,
    "What you show together is titled by `title`, and a resource by itself by its own label.",
  ],
  [
    /^(captions?|descriptions?|lines?|reasons?|why)$/i,
    "A line about each of several goes in `context`, a list in their order.",
  ],
];

export interface PreviewContext {
  /** What reads a resource: the server's own, which keeps to what it may read. */
  fetch: typeof globalThis.fetch;
  signal?: AbortSignal;
  /** The client said it shows MCP Apps: the view is drawn in the conversation. */
  apps: boolean;
}

/** What the tool answers, before it is a tool's result (`server.ts`). */
export type Previewed =
  | { ok: false; says: string; issues?: Issue[] }
  | {
      ok: true;
      /** What the model is told, as plain data. */
      answer: Record<string, unknown>;
      /**
       * Each resource read from an address, as text for the model: bounded, and labeled
       * as retrieved. One given whole, as JSON, is the model's own, and is not said back.
       */
      described: string[];
      /** What the viewer app draws, for a client that shows it. */
      view?: View;
      /** And the look its page wears for it, where the conversation asked for one. */
      styling?: Asked;
    };

const given = (value: unknown) => value !== undefined && value !== null;

/**
 * The Collection made of more than four resources for a question: no address answers for
 * it, as none does for the conversation's annotations (`places.ts`).
 */
export const CONVERSATION_COLLECTION = "urn:clover-mcp:collection";

/** A label's words, in the first language it is in. */
const saidIn = (label: LabelMap): string => Object.values(label)[0]?.[0] ?? "";

/** What is said of a gallery the call gave no title, and of a title with nothing to title. */
export const TITLED_BY_ITEMS =
  "Titled by its first items, as no `title` was given: one that says what they are together reads better.";
/** Said of places in one work with no title of their own: the view has the work's. */
export const TITLED_BY_WORK =
  "Under the work's own label, which `layout` leaves out, as no `title` was given: one that says what they show together reads better.";
export const TITLE_LEFT =
  "`title` is left out: what is shown has its own label. It titles several `resources` together, places to `compare`, or your `annotations`.";

/** Said of `context` where one resource is shown, which has a line of its own nowhere. */
export const CONTEXT_LEFT =
  "`context` is left out: it is a line about each of several `resources`, or of the places to `compare`. Of one resource, say it in `annotations`.";

/**
 * Said of works shown together with nothing on the view that says why each is there (Mat,
 * 2026-12-30: "I'd like more narrative context for these in the future. why are these four
 * slides here?").
 */
export const NO_CONTEXT =
  "Nothing on the view says why each is here. Where they answer a question, give `context`: a line about each, who made it, when, and why, shown with it.";

/** A place as the answer says it back: figures alone, none of the resource's words. */
const placeSaid = (
  { container, region, time, pdfPage }: Placed,
  places: Places,
) => ({
  canvas: places.containers.indexOf(container) + 1,
  ...(region && { region }),
  ...(time && { time }),
  ...(pdfPage && { pdfPage }),
});

/**
 * Whether a place has to be written for the view to open at it: any but the resource's
 * first Canvas, whole, and that too where the resource begins elsewhere by itself
 * (`begins`), at another Canvas or at a part of that one.
 */
const isPlace = (
  { container, region, time, pdfPage }: Placed,
  { containers: [first] }: Places,
  begins?: Beginning,
) =>
  Boolean(region || time || pdfPage || begins?.part) ||
  container !== first ||
  (begins?.container ?? first) !== first;

/** The props a layout gives its Root or its Viewer. */
const propsOf = (layout: Layout): Record<string, unknown> =>
  (isViewer(layout) ? layout.viewer.props : layout.root || undefined) ?? {};

/**
 * Where a resource opens if the call names no place in it, in the order Clover goes by
 * (`arrive`, `packages/clover/src/core/clover.ts`): what a content state given for it
 * (`named`) names, else where the Manifest says to begin, else the Canvas its layout
 * gives the Root or, by its own name for it, the Viewer. Nothing where none is one of its
 * own: it opens at its first.
 */
const openingOf = (
  named: string,
  json: unknown,
  places: Places,
  layout: Layout,
): Beginning | undefined => {
  const state =
    wholeOf(named) || addressOf(named) === named
      ? null
      : decodeContentState(named);
  const asked = state && resolveContentState(state);
  const { canvasId, region, time, page } = asked?.target ?? {};
  return (
    beginningAt(places, canvasId, region || time || page || asked?.pick) ??
    startOf(json, places) ??
    beginningAt(
      places,
      propsOf(layout)[isViewer(layout) ? "defaultCanvasId" : "canvasId"],
    )
  );
};

/** A layout's props for its Root or its Viewer, with these among them. */
const withProps = (layout: Layout, more: Record<string, unknown>): Layout => {
  const props = { ...propsOf(layout), ...more };
  return isViewer(layout)
    ? { ...layout, viewer: { ...layout.viewer, props } }
    : { ...layout, root: props };
};

/**
 * A layout as an answer gives it back, as the docs' tools take one: each resource an
 * address or a content state as it was given, or what this module wrote, a place or the
 * conversation's annotations, as the JSON it is (`ours`, by the text the layout holds it
 * as), which a model reads, and changes, more surely than it copies a content state
 * encoded. A resource given whole is left out, and any beside it: it is the model's own,
 * or a Collection made of its publishers' words.
 */
const givenBack = (
  { resource, resources, ...layout }: Layout,
  ours: ReadonlyMap<string, Record<string, unknown>>,
) => {
  const said = (resources ?? (resource ? [resource] : [])).map(
    (each) =>
      ours.get(each) ?? (wholeOf(each) ? undefined : (jsonOf(each) ?? each)),
  );
  return {
    ...(!said.includes(undefined) &&
      (resources ? { resources: said } : said.length && { resource: said[0] })),
    ...layout,
  };
};

/** A layout without its look, which the page a view is on wears (`dress`, `app.ts`). */
const unstyled = (layout: Layout): Layout => {
  const rest = { ...layout };
  delete rest.styling;
  return rest;
};

/** The annotations a layout's Root or Viewer is given already, as a list. */
const annotationsOf = (layout: Layout) => asList(propsOf(layout).annotations);

/** The most works the passages of a story name beside its own: each is read, and loads. */
export const MOST_WORKS = 12;

/**
 * Where each passage of a layout's story goes, and where the layout says so (`at`): in the
 * work it names, else in the last one named before it, as Clover reads it, else in the
 * layout's own.
 */
const passagesTold = (layout: Layout) => {
  if (isViewer(layout)) return [];
  const where = nodePlaces(layout.parts, "layout.parts");
  const said = (value: unknown) =>
    (typeof value === "string" && value.trim()) || undefined;
  let work: string | undefined;
  return nodesOf(layout.parts).flatMap((node, index) => {
    if (!("part" in node) || node.part !== "Passage") return [];
    work = said(node.props?.manifestId) ?? work;
    return [
      { work, target: said(node.props?.target), at: `${where[index]}.props` },
    ];
  });
};

/** What a client that has not said it shows MCP Apps is told, with the layout's code. */
export const NOT_SHOWN =
  "This client has not said it shows MCP Apps, so nothing is shown in the conversation. Here is the layout's code, in React.";
export const NOT_SHOWN_LINK = `${NOT_SHOWN} The link opens it in the playground on Clover's site.`;

/** And one that has, of what the model cannot see for itself. */
export const SHOWN =
  "Shown in the conversation by the viewer app, which says what loaded, or what could not, once it is on screen.";

/**
 * And where the call gives a region, what it is measured in: one measured on a smaller
 * copy of the picture is within the Canvas, so it holds, and only its author can tell.
 */
export const REGION_SAID =
  "Each region is in its Canvas's own pixels, by the size `canvases` gives: scale one measured on a copy of another size to that, and call again.";

/** And where an annotation's words are written in Markdown, which shows as typed there. */
const marksSaid = (marks: string[]) =>
  `An annotation's \`text\` is plain text, so Markdown's marks show as written: ${marks.join(", ")}. Take them out, and call again.`;

/**
 * And where the call names a place, and its layout runs a search too: results that arrive
 * take the view to one, as Clover's Search has it (`Search.tsx`), so the place is where
 * it opens and perhaps not where it stays.
 */
export const SEARCH_GOES =
  "Search then goes to its first result: on the Canvas opened at, or where that has none, the first of all.";

/** And of the layout the answer gives it back, what it is and what to do with it. */
export const LAYOUT_SAID =
  "`layout` is what is shown: as it is, clover_export_layout writes its files and clover_compose_layout its code, and changed, it can be shown again.";

/** Where a Collection's members can be given their pictures, said with `tileNotes`. */
export const TILES_FOUND = `Given as \`resources\`, more than ${MOST_BESIDE}, each member's is found, and is in the answer.`;

/** The same, where a resource is left out of it: which, and how to put it back. */
const layoutWithout = (what: string, back: string) =>
  `\`layout\` is what is shown, without ${what}: ${back} before it is exported, composed or shown again.`;

/** And where it is not given back at all, why. */
export const LAYOUT_UNNAMED =
  "The layout shown is not given back: a Canvas in it has an id that is not a web address.";
export const LAYOUT_LONG =
  "The layout shown is not given back: with this many annotations it is longer than an answer should be. With fewer, it is.";

/**
 * The most a layout given back holds, in characters: about 6,000 tokens. Only many
 * annotations come near it, and an answer past what a host hands its model is no answer
 * at all (Claude Code takes 25,000 tokens of one by default, the view beside the layout).
 */
export const LAYOUT_MOST = 24_000;

/**
 * An accent as a look wears it: with what fills a control under the pointer where that
 * is not the accent, or in the higher-contrast mode where it is.
 */
const accentSaid = ({ accent, accentFill, highContrast }: Styling): string =>
  `the accent ${accent}${accentFill ? `, filling a control with ${accentFill}` : ""}${highContrast ? " in the higher-contrast mode" : ""}`;

/** The fonts of a look, as it is said. */
const fontsSaid = ({ font, titleFont }: Styling): string[] => [
  ...(font ? [`the font ${font}`] : []),
  ...(titleFont ? [`titles in ${titleFont}`] : []),
];

/** What a look that was asked for is said as, so the model knows what the page wears. */
const lookSaid = (asked: Asked): string => {
  if (isLooks(asked)) {
    const { light, dark } = asked;
    const inDark = dark.accentFill
      ? `${dark.accent} in a dark one, where a control is filled with ${dark.accentFill}`
      : `${dark.accent}${dark.highContrast ? " in the higher-contrast mode" : ""} in a dark one`;
    const accents = light.accent
      ? `${accentSaid(light)} in a light view, and ${inDark}`
      : `Clover's own accent in a light view, and ${inDark}`;
    return `Styled as asked: ${[accents, ...fontsSaid(dark)].join("; ")}.`;
  }
  const { theme, accent, palette } = asked;
  const wears = [
    ...(palette
      ? [`${palette.primary} on ${palette.secondary}`]
      : theme
        ? [`the ${theme} palette`]
        : []),
    ...(accent ? [accentSaid(asked)] : []),
    ...fontsSaid(asked),
  ];
  return `Styled as asked: ${wears.join("; ")}.`;
};

/**
 * The most Canvases a view has for each to want its reason (`unsaidCanvases`): past them
 * it is a work to go through, as a paged one is at any length.
 */
const SEEN_TOGETHER = 8;

/**
 * What is said where a call's annotations pass over some of the few Canvases it shows. An
 * album's page, front and back, each photographed twice, was shown as four images to
 * answer a question about one (Mat, 2026-12-30: "I'd like more narrative context for these
 * in the future. why are these four slides here?"). Figures alone, as a Canvas's label is
 * its publisher's words.
 */
export const unsaidCanvases = (without: readonly number[], of: number) =>
  without.length > 1
    ? `Canvases ${new Intl.ListFormat("en").format(without.map(String))} of ${of} have no annotation of yours. They are shown too: say on each why it is here.`
    : `Canvas ${without[0]} of ${of} has no annotation of yours. It is shown too: say on it why it is here.`;

/** Whether a layout takes a person to each of its Canvases, annotated or not. */
const goesToEach = (layout: Layout) =>
  isViewer(layout) ||
  nodesOf(layout.parts).some(
    (node) => "part" in node && ["Items", "Next"].includes(node.part),
  );

/** The Canvases of a view that want a reason and have none, by their places in it. */
const unsaidIn = (
  { containers }: Places,
  annotated: readonly Annotated[],
  json: unknown,
) => {
  const behavior = structureOf(json)?.behavior ?? [];
  if (
    containers.length > SEEN_TOGETHER ||
    ["paged", "continuous"].some((each) => behavior.includes(each))
  )
    return [];
  const said = new Set(annotated.map(({ container }) => container));
  return containers.flatMap((each, at) => (said.has(each) ? [] : [at + 1]));
};

/**
 * A resource's picture as the answer says it, for a Collection of the model's own to show
 * again or export: where each of its addresses is one and nothing else (`isAddress`), and
 * without its format, its publisher's word.
 */
const pictureSaid = (
  picture: NonNullable<ReturnType<typeof gatheredOf>>["thumbnail"],
) =>
  picture
    ?.filter(({ id, service = [] }) =>
      [id, ...service.map((each) => each["@id"] ?? each.id)].every(isAddress),
    )
    .map(({ id, type, service }) => ({
      id,
      type,
      ...(service && { service }),
    }));

/** Where a layout shows the first of several views, and nothing in it goes on (`staysAt`). */
export const FIRST_VIEW_ALONE =
  "The resource has more Canvases than this shows, and nothing in this layout goes to them: Items under the Body does, as a pager or a strip.";

/**
 * Whether it does. A resource Clover puts in a single view by its `behavior` has no more to
 * go to.
 */
const stopsAtFirst = (
  layout: Layout,
  json: unknown,
  { containers }: Places = placesOf(json),
) =>
  containers.length > 1 &&
  ![(json as { behavior?: unknown }).behavior].flat().includes("continuous") &&
  staysAt(layout) !== undefined;

/** Where a layout sets colors of its own that a dark theme's words could not be read on. */
export const SHOWN_IN_LIGHT =
  "Shown in Clover's light palette, whatever the host's theme: colors this layout sets do not read in a dark one. For a dark view, give `styling` a `theme` or a `background`, and Clover's variables in place of those colors.";

/** And what keeps it: each call says its own look, and one that says none is the host's. */
export const STYLED_EACH_CALL =
  "To keep this look, give `styling` with each call, or a `layout` that has it: a call with neither follows the host's theme and font.";

/**
 * And where a layout asked for a view's controls: all of them are shown but Full screen,
 * which the app leaves out of every view in the conversation (Mat, 2026-12-17: "make sure
 * clover mcp always disables full screen in all instances").
 */
export const NO_FULL_SCREEN =
  "Its controls are shown without Full screen, which the viewer app never offers in the conversation.";

/** Whether a view asks for the controls of a part that would offer Full screen. */
const asksControls = (elements: ViewElement[]): boolean =>
  elements.some(
    ({ tag, attrs, children }) =>
      ((FULL_SCREEN_PARTS as readonly string[]).includes(tag) &&
        attrs?.controls !== undefined &&
        !noControls(attrs.controls)) ||
      asksControls(children ?? []),
  );

/**
 * And where a resource shown paints a PDF. The app reads one by way of this server, so a
 * model that sees it shown would say that a web page shows it too, which a browser lets no
 * page do with many an archive's file.
 */
export const PDF_SHOWN_HERE = `The viewer app reads a PDF through its own server. ${PDF_ON_PAGES}`;

/** Whether a view has somewhere to show a Canvas: each part that would is a full screen's. */
const showsViews = (elements: ViewElement[]): boolean =>
  elements.some(
    ({ tag, children }) =>
      (FULL_SCREEN_PARTS as readonly string[]).includes(tag) ||
      showsViews(children ?? []),
  );

/**
 * The homepage's playground, opened on a Viewer layout's resource in its template: what
 * a client that draws nothing can be given to follow.
 */
const playgroundLink = (resource: string, template = "Default") =>
  `${pageAddress("/")}?iiif-content=${encodeURIComponent(resource)}&t=${template.toLowerCase()}`;

/**
 * Resources side by side whose labels read alike, each group by their places in
 * `resources`, from 1: their titles say the same, to a screen reader too (2026-12-18: two
 * records labeled "Painting", two headings alike). Only labels a resource has: one with
 * none is titled by nothing, which `TITLE_EACH` says.
 */
export function sameLabels(resources: readonly { json: unknown }[]) {
  const at = new Map<string, number[]>();
  resources.forEach(({ json }, index) => {
    const label = flattenLabel(asRecord(json)?.label as IIIFLabel | undefined)
      .trim()
      .toLowerCase();
    if (label) at.set(label, [...(at.get(label) ?? []), index + 1]);
  });
  return [...at.values()].filter((places) => places.length > 1);
}

/** Places joined as a sentence lists them: "1, 2 and 4". */
const placesSaid = (places: readonly number[]) =>
  places.length > 1
    ? `${places.slice(0, -1).join(", ")} and ${places.at(-1)}`
    : `${places[0]}`;

/**
 * What the model is told of resources labeled alike: their places, never the label,
 * which is the resource's words, and how to tell them apart. Shown, each view is
 * numbered by its place among `of` (`numbered`); as code, their titles read alike.
 */
export function alikeSaid(groups: readonly (readonly number[])[], of?: number) {
  const [first, ...more] = groups.map(placesSaid);
  const also = more.map((places) => `, as do ${places}`).join("");
  const own =
    "give each as JSON with a label of its own (from its summary, say)";
  return of
    ? `Resources ${first} have the same label${also}, so each view is numbered by its place, 1 / ${of} to ${of} / ${of}, over it and to a screen reader: say which is which by its number, or ${own}.`
    : `Resources ${first} have the same label${also}, so their titles read alike side by side, to a screen reader too: say which is which, or ${own}.`;
}

/** What the model is told of views numbered by their places among `of`, in `order`. */
const numberedSaid = (of: number, order: string) =>
  `Numbered each view by its place, 1 / ${of} to ${of} / ${of}, over it and to a screen reader, in ${order} order.`;

/** What draws a view a page may name: a Root, or the Viewer. */
const NAMED_ROOTS = new Set(["clover-root", "clover-viewer"]);

/** The class of a numbered cell with the Viewer in it, whose number its inset holds in (`viewer.css`). */
const OVER_VIEWER = "numbers-viewer";

/**
 * Views side by side numbered by their places among them, "1 / 2", every view a cell of
 * the engine's grid: places in one resource, which share a title, and resources, whose
 * titles may read alike (Mat, 2026-12-18: "Yes, number them", then "Number each view").
 * Each Root or Viewer is named so, a group, and Clover adds its name to every landmark in
 * it ("Items 1 / 2"), so a list of landmarks tells one view's from the next; parts with no
 * Root are in a group of the cell's so named. Assistive technology says the number as it
 * enters each, where a heading would say the same of each (WCAG 1.3.1, 4.1.2), and the
 * app shows it over each, as it is read (`viewer.css`). How many there are.
 */
function numbered(view: View, of: number): number {
  const [grid] = view.elements;
  // What is over them all, their title, is none of them.
  const cells = grid?.children?.slice(-of) ?? [];
  if (grid) {
    const over = grid.children?.slice(0, -of) ?? [];
    const each = cells.map((given, index) => {
      const name = `${index + 1} / ${cells.length}`;
      const cell = {
        ...given,
        attrs: { ...given.attrs, "data-number": name },
      };
      const [root, ...more] = cell.children ?? [];
      // A line about it may follow a Viewer.
      const said = more.every(({ tag }) => tag === "div");
      if (root && said && NAMED_ROOTS.has(root.tag)) {
        // Its number is its name: a name the layout gave it, alike in every copy, goes.
        const attrs = { ...root.attrs };
        delete attrs["aria-labelledby"];
        const over = root.tag === "clover-viewer" && {
          attrs: {
            ...cell.attrs,
            class: [given.attrs?.class, OVER_VIEWER].filter(Boolean).join(" "),
          },
        };
        return {
          ...cell,
          ...over,
          children: [
            { ...root, attrs: { ...attrs, "aria-label": name } },
            ...more,
          ],
        };
      }
      return {
        ...cell,
        attrs: { ...cell.attrs, role: "group", "aria-label": name },
      };
    });
    grid.children = [...over, ...each];
  }
  return cells.length;
}

/**
 * Several resources given beside a layout that names none are that layout's, as one
 * `resource` is: a model gave them so (2026-12-22), and was told to call again. More than
 * a layout takes, or beside one that has its own, they are for a layout to be fitted to.
 */
const withResources = (called: Record<string, unknown>) => {
  const { resources, ...rest } = called;
  const layout = asRecord(called.layout);
  return layout &&
    Array.isArray(resources) &&
    resources.length <= MOST_BESIDE &&
    !given(layout.resources) &&
    !given(layout.resource)
    ? { ...rest, layout: { ...layout, resources } }
    : called;
};

/**
 * What `clover_preview_layout` answers: a view for the app with what the model is told of
 * it, or what does not hold and how to put it right.
 */
export async function preview(
  input: unknown,
  { fetch, signal, apps }: PreviewContext,
): Promise<Previewed> {
  // What the tool takes of what it was given, and what goes unread, said with the rest.
  const { given: called, issues } = argumentsOf(
    PREVIEW_TOOL,
    input,
    previewTakes(),
    hinted(HINTS),
  );
  const asked = withResources(called);
  const wrong = (at: string, says: string) => {
    issues.push({ level: "error", at, says });
  };
  const fail = (says: string): Previewed => ({
    ok: false,
    says,
    ...(issues.length > 0 && { issues }),
  });

  // An address or a content state, as text, or the resource itself, given whole as JSON.
  const resource = resourceText(asked.resource) ?? "";
  if (given(asked.resource) && !resource)
    return fail(
      "`resource` is a IIIF resource's address or a content state, as text, or the resource itself, as JSON.",
    );
  // Several, each as `resource` takes one, to fit a layout to.
  let several: string[] | undefined;
  if (given(asked.resources)) {
    const list = asked.resources;
    if (!Array.isArray(list) || list.length < 2 || list.length > MOST_GATHERED)
      wrong(
        "resources",
        `\`resources\` is a list of 2 to ${MOST_GATHERED}, each as \`resource\` takes one.`,
      );
    else {
      several = list.map((each) => resourceText(each) ?? "");
      several.forEach((each, index) => {
        if (!each)
          wrong(
            `resources[${index}]`,
            "Each is a IIIF resource's address or a content state, as text, or the resource itself, as JSON.",
          );
      });
    }
    if (resource)
      wrong("resources", "Give `resource` or `resources`, not both.");
    if (given(asked.layout))
      wrong(
        "resources",
        "A layout given names its own `resources`: leave `layout` out to fit one to these.",
      );
  }
  if (given(asked.needs) && given(asked.layout))
    wrong(
      "needs",
      "A layout is fitted to `needs`, or given as `layout`: give one or the other.",
    );
  const search =
    typeof asked.search === "string" ? asked.search.trim() : undefined;
  if (given(asked.search) && !search)
    wrong("search", "`search` is words to search the resource for, as text.");
  // What a gallery made here holds, or the annotations made with a resource say.
  const together = given(asked.title) ? labelOf(asked.title) : undefined;
  if (given(asked.title) && !together)
    wrong(
      "title",
      "`title` says what you show together, as text, or as a language map where its language is to be known.",
    );
  /*
   * A look the person asked for, held to WCAG's contrast: none is chosen here. The call's
   * own comes before a layout's, which an earlier call may have been given.
   */
  const own = asRecord(asked.layout);
  const look = given(asked.styling) ? asked.styling : own?.styling;
  const restyled: Restyled = given(look)
    ? restyle(look, (at, says) =>
        wrong(given(asked.styling) ? at : `layout.${at}`, says),
      )
    : { notes: [], onPage: [] };
  // As it was asked for, for the layout given back: its code and its export wear it.
  const styled = restyled.styling
    ? { styling: look as Layout["styling"] }
    : undefined;
  // What several are together, and a line about each: the call's, before a layout's own.
  const aboutThem = {
    title: given(asked.title)
      ? typeof asked.title === "string"
        ? asked.title.trim()
        : together
      : own?.title,
    context: given(asked.context) ? asked.context : own?.context,
  };
  const worded = Object.fromEntries(
    Object.entries(aboutThem).filter(([, said]) => given(said)),
  ) as Pick<Layout, "title" | "context">;
  // Nothing to show is said before what goes unread, which may be what was meant to be.
  if (!given(asked.layout) && !resource && !given(asked.resources))
    return fail(
      "Give a `resource` to show, a `layout` to show it in, or both.",
    );
  if (issues.length) return fail("What to show does not hold.");
  // What to draw as an answer is in one resource, which a Root or the Viewer opens.
  const answers = (["at", "annotations", "compare"] as const).filter((key) =>
    given(asked[key]),
  );
  // A content state opens at what it names, as an answer does.
  const stated =
    Boolean(resource) && !wholeOf(resource) && addressOf(resource) !== resource;
  const answering = answers.length > 0 || stated;
  // Annotations made for it are the answer itself: a layout is fitted to them.
  const noted = given(asked.annotations) && !given(asked.compare);

  /*
   * The layout: the one given, checked by the engine; else the Viewer, which presents
   * the resource in Document (`PRESENTING`; Mat, 2026-12-18: "the document viewer is
   * better as it gives a wider view for presented images, media, etc..."), and opens at
   * an answer in Default, which starts a recording at its time and shows an
   * annotation's words on the Body. Annotations the call makes are beside the Body, over
   * what the work's record says, whatever else is asked (`annotated`, `fit.ts`): folded
   * under the record, as Default has them, they answered nothing (Mat, 2026-12-30: "why
   * are these four slides here?").
   */
  let layout: Layout = {
    viewer: answering ? {} : { template: PRESENTING },
    ...styled,
  };
  // What the engine put right in the layout given, each said at its place. The plan's own
  // check reads the layout as it was put right, and finds none of it.
  let righted: string[] = [];
  // An exported page's title, which its layout's file has: nothing shows it here.
  const { title } = own ?? {};
  if (given(asked.layout)) {
    // Checked in the look it is shown in, which the page wears, and the tree does not say.
    const checked = checkLayout(
      own ? { ...own, ...styled } : asked.layout,
      (key) =>
        Object.keys(previewTakes()).includes(key)
          ? "It goes beside `layout`, not in it."
          : hinted(INSIDE_HINTS)(key),
      Boolean(resource),
    );
    if (!checked.ok || !checked.layout) {
      issues.push(...checked.issues);
      return fail("The layout does not hold.");
    }
    layout = checked.layout;
    const still = checkLayout(layout).issues.map(({ says }) => says);
    righted = checked.issues
      .filter(({ at, says }) => at !== "styling" && !still.includes(says))
      .map(({ at, says }) => `${at}: ${says}`);
  }

  /*
   * A layout fitted to the question, where none is given and the call says what the
   * question needs, words to search for, or several resources: each is read first, for
   * its structure alone, and kept, so it is read once. A resource asked for alone is
   * fitted too, to what it is, as the engine lays out what it is given whatever is
   * asked: annotations where Clover opens them, a Collection in the Gallery, and
   * anything else presented in the Viewer, in Document.
   */
  const alone =
    Boolean(resource) &&
    !given(asked.layout) &&
    !given(asked.needs) &&
    search === undefined &&
    !answering;
  const early = new Map<string, ReadJson>();
  let fitted: Extract<Fitted, { ok: true }> | undefined;
  // More than four, read as members of the Collection made of them.
  let gathered: { address: string; type: string; json: unknown }[] = [];
  if (
    !given(asked.layout) &&
    (given(asked.needs) || search !== undefined || several || alone || noted)
  ) {
    const list = several ?? [resource];
    const answered = await Promise.all(
      list.map((each) => readJson(each, { fetch, signal })),
    );
    const read: { address?: string; type: string; json: unknown }[] = [];
    for (const [index, each] of answered.entries()) {
      const at = several ? `resources[${index}]` : "resource";
      if (!each.ok) {
        wrong(at, each.says);
        continue;
      }
      const type = resourceType(each.json);
      if (!OPENS.has(type)) {
        wrong(
          at,
          `${each.address ? "The address answers with JSON that is" : "The JSON given is"} not a IIIF resource Clover opens: ${CLOVER_OPENS}.`,
        );
        continue;
      }
      early.set(list[index], each);
      read.push({
        ...(each.address && { address: each.address }),
        type,
        json: each.json,
      });
    }
    if (issues.length)
      return fail(
        several
          ? "A resource could not be read."
          : "The resource could not be read.",
      );
    // Each one's structure: an AnnotationCollection's by its first page, read here too, and
    // a book's words, where they are asked for, by a few of the pages that hold them.
    const words = asksForWords(asked.needs);
    const structures = await Promise.all(
      read.map(({ json }) => structureRead(json, { fetch, signal, words })),
    );
    // Every type in `OPENS` has a structure (`preview.test.ts`). A guard for one the engine
    // and `resourceType` read apart: alone, it is presented as it is.
    const loose = structures.findIndex((structure) => !structure);
    if (loose >= 0 && !alone && !noted)
      return fail(
        `${several ? `Resource ${loose + 1}` : "The resource"} is ${indefinite(read[loose].type)}, which no layout is fitted to: show it alone, or give a layout.`,
      );
    const result =
      loose < 0
        ? fit({
            needs: asked.needs,
            structures: structures as NonNullable<
              (typeof structures)[number]
            >[],
            places: Array.isArray(asked.compare) ? asked.compare.length : 0,
            searchQuery: search,
            answering,
            annotated: noted,
          })
        : undefined;
    if (result && !result.ok) return fail(result.says);
    // Alone and only to look at, it is presented as any resource is: no fit to tell of.
    if (result && !(alone && result.rule === "look" && !structures[0]?.targets))
      fitted = result;
    // Not fitted, it is presented in the Viewer, as the layout is already.
    if (result?.gather) {
      const members = read.map(({ address, type, json }) =>
        address ? gatheredOf(json, address, type) : undefined,
      );
      const loose = members.findIndex((member) => !member);
      if (loose >= 0)
        return fail(
          `More than ${MOST_BESIDE} are one Collection made of their addresses: resource ${loose + 1} is given as JSON. Give each by its address, or make the Collection yourself, as JSON.`,
        );
      gathered = read as typeof gathered;
      // A line about each is its summary, in the Collection made here: the Gallery shows it.
      const lines = Array.isArray(aboutThem.context) ? aboutThem.context : [];
      members.forEach((member, index) => {
        const line = labelOf(lines[index]);
        if (member && line) member.summary = line;
      });
      layout = {
        ...result.layout,
        resource: JSON.stringify(
          collectionOf(members as NonNullable<(typeof members)[number]>[], {
            id: CONVERSATION_COLLECTION,
            title: together,
          }),
        ),
      };
    } else if (result)
      layout = several
        ? { ...result.layout, resources: several }
        : result.layout;
    layout = { ...layout, ...styled };
  }

  if (layout.resources) layout = { ...layout, ...worded };

  // The resource, said once: the tool's, or the layout's own.
  if (resource && layout.resources)
    wrong(
      "resource",
      "The layout shows several `resources` side by side: give those, or `resource`, not both.",
    );
  else if (resource && layout.resource && layout.resource !== resource)
    wrong(
      "resource",
      "The layout names another `resource` of its own: give the resource once.",
    );
  const one = resource || layout.resource || "";

  if (answers.length) {
    if (several)
      wrong(
        answers[0],
        `\`${answers[0]}\` is in one resource: give \`resource\` in place of \`resources\`.`,
      );
    else if (layout.resources)
      wrong(
        answers[0],
        `\`${answers[0]}\` is in one resource: give the layout one \`resource\` in place of \`resources\`.`,
      );
    else if (!one)
      wrong(
        answers[0],
        `\`${answers[0]}\` is in a resource: give \`resource\`, its address or itself as JSON.`,
      );
    if (!isViewer(layout) && layout.root === false)
      wrong(
        "layout.root",
        `A Root or the Viewer opens a place and lists annotations: leave \`root: false\` out to give \`${answers[0]}\`.`,
      );
    if (given(asked.at) && given(asked.compare))
      wrong(
        "at",
        "`compare` gives each view its own place: leave `at` out, or give one place in `at` alone.",
      );
  }
  if (search && !isViewer(layout) && layout.root === false)
    wrong(
      "search",
      "A Root or the Viewer runs a search: leave `root: false` out to give `search`.",
    );
  if (issues.length) return fail("What to show does not hold.");

  // Each resource, read by the server itself: what it may not read, nothing is shown of.
  const addresses = layout.resources ?? (one ? [one] : []);
  const read = await Promise.all(
    addresses.map(
      (address) => early.get(address) ?? readJson(address, { fetch, signal }),
    ),
  );
  // Where each was read from: none for one given whole, as JSON.
  const resources: { address?: string; type: string; json: unknown }[] = [];
  for (const [index, answered] of read.entries()) {
    const at = layout.resources ? `layout.resources[${index}]` : "resource";
    if (!answered.ok) {
      wrong(at, answered.says);
      continue;
    }
    const type = resourceType(answered.json);
    if (!OPENS.has(type)) {
      wrong(
        at,
        `${answered.address ? "The address answers with JSON that is" : "The JSON given is"} not a IIIF resource Clover opens: ${CLOVER_OPENS}.`,
      );
      continue;
    }
    resources.push({
      ...(answered.address && { address: answered.address }),
      type,
      json: answered.json,
    });
  }
  if (issues.length)
    return fail(
      addresses.length > 1
        ? "A resource could not be read."
        : "The resource could not be read.",
    );

  // Where to open it, annotations for it and places to compare, each checked against it.
  let places: Places | undefined;
  let at: Placed | undefined;
  let annotated: Annotated[] = [];
  let compared: Placed[] = [];
  // The one resource, given whole: it opens at a place by its own `start`, on a copy.
  const whole =
    answers.length && !resources[0].address
      ? (resources[0].json as Record<string, unknown>)
      : undefined;
  if (answers.length) {
    places = placesOf(resources[0].json, resources[0].address);
    const none = noPlaces(places) ?? (whole && noStart(whole, places));
    if (none) return fail(none);
    if (given(asked.at)) at = placeOf(asked.at, "at", places, issues);
    if (given(asked.annotations)) {
      const list = asked.annotations;
      if (!Array.isArray(list) || !list.length)
        wrong(
          "annotations",
          'Annotations are a list, each its text at a place: [{ "text": "…", "region": [x, y, width, height] }].',
        );
      else if (list.length > MOST_ANNOTATIONS)
        wrong(
          "annotations",
          `A view takes ${MOST_ANNOTATIONS} annotations at the most: this is ${list.length}.`,
        );
      else
        annotated = list.flatMap(
          (each, index) =>
            annotationOf(each, `annotations[${index}]`, places!, issues) ?? [],
        );
    }
    if (given(asked.compare)) {
      const list = asked.compare;
      if (!Array.isArray(list) || list.length < 2 || list.length > MOST_BESIDE)
        wrong(
          "compare",
          `\`compare\` is two to ${MOST_BESIDE} places, each as \`at\` gives one: [{ "canvas": 1 }, { "canvas": 2 }].`,
        );
      else
        compared = list.flatMap(
          (each, index) =>
            placeOf(each, `compare[${index}]`, places!, issues) ?? [],
        );
    }
    if (issues.length) return fail("What to show does not hold.");
  }
  /*
   * And where each passage of a story goes, which the view would else pass over in
   * silence: in the layout's own work, or one a passage names, read here as that is.
   */
  const told = resources.length === 1 ? passagesTold(layout) : [];
  const works = new Map<string, Places>();
  /** The same, as each address answered. */
  const otherWorks: unknown[] = [];
  if (told.length) {
    const { json, address, type } = resources[0];
    const own = placesOf(json, address);
    const isOwn = (work?: string) =>
      !work || work === address || work === resourceId(json);
    const others = told.filter(
      ({ work }, index) =>
        !isOwn(work) && told.findIndex((each) => each.work === work) === index,
    );
    if (others.length > MOST_WORKS)
      wrong(
        `${others[MOST_WORKS].at}.manifestId`,
        `A story moves among ${MOST_WORKS} works beside its own at the most, as each loads: this names ${others.length}.`,
      );
    else {
      const answered = await Promise.all(
        others.map(({ work }) => readJson(work, { fetch, signal })),
      );
      for (const [index, each] of answered.entries()) {
        const { work, at } = others[index];
        const type = each.ok ? resourceType(each.json) : "Manifest";
        if (!each.ok) wrong(`${at}.manifestId`, each.says);
        else if (type !== "Manifest")
          wrong(
            `${at}.manifestId`,
            `A passage is about one Manifest, and this address answers with ${OPENS.has(type) ? indefinite(type) : "no IIIF resource"}.`,
          );
        else {
          works.set(work!, placesOf(each.json, work));
          otherWorks.push(each.json);
        }
      }
    }
    if (issues.length) return fail("A work the story names does not hold.");
    for (const { work, target, at } of told) {
      if (!target) continue;
      const within = isOwn(work) ? own : works.get(work!)!;
      const none = noPlaces(within);
      if (!none) placeAt(target, `${at}.target`, within, issues);
      else
        wrong(
          `${at}.target`,
          isOwn(work) && type !== "Manifest"
            ? `This passage names no work, and the \`resource\` is ${indefinite(type)}: give it the address of the Manifest it is about, its \`manifestId\`.`
            : none,
        );
    }
    if (issues.length) return fail("A passage's place does not hold.");
  }

  /*
   * The layout to draw: the one checked, over the resource as given, or opened where the
   * answer is. A place is a content state, encoded as a link carries one, so the code
   * says it as it says an address. Places to compare are the layout once for each, side
   * by side, as the engine lays out several resources; with no layout given, a Body in
   * a Root for each.
   */
  const notes: string[] = [];
  // What the conversation's annotations are titled: never a stock title.
  const under = together ?? firstWords(annotated);
  // What is written here, by the text the layout holds it as, which the answer says as JSON.
  const ours = new Map<string, Record<string, unknown>>();
  const state = (placed: Placed) => {
    if (whole) return JSON.stringify(startingAt(whole, placed));
    const json = stateOf(placed, places!);
    const text = encodeContentState(json);
    ours.set(text, json);
    return text;
  };
  // Annotations say where to look, unless the call says where, or how, itself.
  const lead =
    annotated.length > 0 &&
    !at &&
    !compared.length &&
    Boolean(places) &&
    (Boolean(whole) || addressOf(one) === one);
  /*
   * Where the app shows it, annotations that lead are the view's content themselves, in
   * their page: Clover opens annotations given as its content at the first, picked, its
   * words on the Body, and goes to each in turn, through the Manifest each target says
   * it is part of. As text, which the app sets as it is: encoded as a link carries a
   * content state, a page of annotations in a script that takes several bytes a
   * character would run to hundreds of thousands of characters.
   */
  const content = lead && apps && Boolean(places?.manifest);
  // Where it would open by itself, which a place the call names is held against.
  const begins = places && openingOf(one, resources[0].json, places, layout);
  const isMove = (placed: Placed) => isPlace(placed, places!, begins);
  // In code they are a page the Root is given, opened at the first with a place.
  const opens = at ?? (lead && !content ? annotated.find(isMove) : undefined);
  const moves = Boolean(opens && isMove(opens));
  let drawn: Layout =
    given(asked.layout) || fitted
      ? layout
      : compared.length
        ? {
            parts: underBody([], {
              items: false,
              title: places!.containers.length > 1 ? PLACE_TITLE : undefined,
            }),
            ...styled,
          }
        : layout;
  if (compared.length) {
    // Each place is a resource of its own: the one they are in is no longer the layout's.
    const rest: Partial<Layout> = { ...drawn };
    delete rest.resource;
    drawn = {
      ...rest,
      ...worded,
      resources: compared.map(state),
    } as Layout;
  } else if (content) {
    const page = pageOf(annotated, under, places);
    const text = JSON.stringify(page);
    ours.set(text, page);
    drawn = { ...drawn, resource: text };
    notes.push(
      annotated.length > 1
        ? "Opens at the first annotation, picked, and goes to each in turn."
        : "Opens at the annotation, picked.",
    );
  } else if (opens && moves) {
    drawn = { ...drawn, resource: state(opens) };
    if (!at)
      notes.push("Opens at the first annotation with a place of its own.");
  } else if (one) {
    drawn = { ...drawn, resource: one };
  }
  const marks = [...new Set(annotated.flatMap(({ text }) => marksIn(text)))];
  if (marks.length) notes.push(marksSaid(marks));
  if (annotated.length && !content)
    drawn = withProps(drawn, {
      annotations: [...annotationsOf(drawn), pageOf(annotated, under)],
    });
  // Words to search for, in a layout given: its Root or its Viewer runs them.
  if (search && !fitted) drawn = withProps(drawn, { searchQuery: search });
  if ((opens || content || compared.length) && propsOf(drawn).searchQuery)
    notes.push(SEARCH_GOES);
  if (fitted) notes.push(...fitted.notes);
  if (gathered.length && !together) notes.push(TITLED_BY_ITEMS);
  const isSeveral = gathered.length > 0 || Boolean(drawn.resources);
  if (together && !isSeveral && !annotated.length) notes.push(TITLE_LEFT);
  if (given(asked.context) && !isSeveral) notes.push(CONTEXT_LEFT);
  // A Collection the model made, of members with no picture: what gives it theirs.
  if (!gathered.length)
    notes.push(...tileNotes(drawn).map(({ says }) => `${says} ${TILES_FOUND}`));

  // The engine's plan for it, in a frame of its own: the same tree its code is from.
  const planned = planPreview({ layout: drawn }, "", 2, "own");
  if (!planned.ok) {
    issues.push(...(planned.issues ?? []));
    return fail(planned.says);
  }
  const { plan } = planned;
  /*
   * Places in one work, or its own `layout` shown again, with no title given: they are
   * under the work's own label, on the view alone. A label is a publisher's words, which
   * no answer says back, in a layout or in its code (2026-12-30: one was).
   */
  // The same work by its address, or by its own `id` where it was given as JSON.
  const [named, ...others] = resources.map(
    ({ address, json }) => address ?? asRecord(json)?.id,
  );
  const inOneWork =
    compared.length > 0 ||
    (Boolean(named) &&
      others.length > 0 &&
      others.every((other) => other === named));
  const work =
    inOneWork &&
    Boolean(plan.layout.resources) &&
    plan.layout.title === undefined &&
    !isViewer(plan.layout) &&
    !nodesOf(plan.layout.parts).some(
      (node) =>
        "part" in node &&
        node.part === "Label" &&
        (node.props?.of ?? "manifest") === "manifest",
    )
      ? labelOf(asRecord(resources[0].json)?.label)
      : undefined;
  if (work && apps) notes.push(TITLED_BY_WORK);
  // The page the view is on wears the look (`dress`, `app.ts`): its elements do not.
  const view = viewOf(
    treeOf({
      ...unstyled(plan.layout),
      ...(!plan.addresses && { resource: plan.address }),
      ...(work && { title: work }),
    }),
  );
  if (plan.sample)
    notes.push(
      "No resource was given: shown over a sample from Clover's docs.",
    );
  if (compared.length) {
    // Places in one resource have one title between them: each is numbered by its place.
    const of = numbered(view, compared.length);
    if (apps) notes.push(numberedSaid(of, "`compare`'s"));
  }
  notes.push(
    ...righted,
    ...plan.notes.filter(
      (note) =>
        !(compared.length && note.endsWith(TITLE_EACH)) &&
        // The look's own are said with it.
        !note.startsWith("styling: "),
    ),
  );
  /*
   * Resources side by side, a view each in the engine's grid: each view numbered by its
   * place, as places are (Mat, 2026-12-18: "Number each view"), and the model told so,
   * and which have titles alike, by their places, never their words.
   */
  const beside =
    !gathered.length &&
    !compared.length &&
    resources.length > 1 &&
    view.elements.length === 1 &&
    (view.elements[0].children?.length ?? 0) >= resources.length;
  const alike = beside ? sameLabels(resources) : [];
  const views = beside && apps ? numbered(view, resources.length) : undefined;
  if (alike.length) notes.push(alikeSaid(alike, views));
  else if (views) notes.push(numberedSaid(views, "`resources`'"));
  if (isSeveral && !given(aboutThem.context)) notes.push(NO_CONTEXT);
  const { styling } = restyled;
  if (styling && apps)
    notes.push(lookSaid(styling), ...restyled.notes, STYLED_EACH_CALL);
  /*
   * What the page wears where the look says neither light nor dark: the host's theme, but
   * for a layout whose own colors read in light alone, which is shown so.
   */
  const lit =
    !(styling && !isLooks(styling) && styling.theme) &&
    readsInLight(plan.layout);
  const shownIn: Asked | undefined = lit
    ? {
        ...(styling && isLooks(styling) ? styling.light : styling),
        theme: "light",
      }
    : styling;
  if (lit && apps) notes.push(SHOWN_IN_LIGHT);
  if (
    resources.length === 1 &&
    !opens &&
    !content &&
    !compared.length &&
    stopsAtFirst(plan.layout, resources[0].json, places)
  )
    notes.push(FIRST_VIEW_ALONE);
  // Canvases a person goes to with nothing said of why they are there.
  if (annotated.length && !compared.length && goesToEach(plan.layout)) {
    const unsaid = unsaidIn(places!, annotated, resources[0].json);
    if (unsaid.length)
      notes.push(unsaidCanvases(unsaid, places!.containers.length));
  }

  // A resource given whole is the model's own: nothing of it is said back.
  const shownOf = gathered.length ? gathered : resources;
  const described = shownOf.flatMap(({ address, json }) => {
    const resource = json as IIIFResource;
    const work = address && projectWork(resource);
    return work ? [describeWork(withWholeCredit(work, resource))] : [];
  });
  const openings = [...(opens ? [opens] : []), ...compared];
  // Each with the size of its Canvases, first those shown: a place is in the one resource.
  const placed = [...openings, ...annotated];
  const namedBy = gathered.length && several ? several : addresses;
  const about = shownOf.map(({ address, type, json }, index) => {
    const own = places ?? placesOf(json, address);
    const opening = placed.length
      ? undefined
      : openingOf(namedBy[index], json, own, layout);
    // Its picture in the Collection made here, for one the model makes to export.
    const thumbnail = gathered.length
      ? pictureSaid(gatheredOf(json, address!, type)?.thumbnail)
      : undefined;
    return {
      ...(address && { address }),
      type,
      untrusted: true,
      ...(thumbnail?.length ? { thumbnail } : {}),
      ...sizesOf(
        own,
        (opening ? [opening] : placed).map(({ container }) => container),
        { most: sizedOf(shownOf.length), ids: Boolean(address) },
      ),
    };
  });
  if (placed.some(({ region }) => region)) notes.push(REGION_SAID);
  // Presentation 2 says where to begin by a Canvas alone.
  if (
    whole &&
    isVersion2(whole) &&
    openings.some((opening) => fragmentOf(opening))
  )
    notes.push(
      "Presentation 2 says where to begin by a Canvas alone: given as JSON, it opens at the Canvas, whole.",
    );
  const answer: Record<string, unknown> = {
    ok: true,
    // Places to compare are in one resource: the engine's words are for several.
    shows: compared.length
      ? plan.shows.replace(/ resources side by side$/, " places side by side")
      : plan.shows,
    ...(fitted && {
      fitted: {
        rule: fitted.rule,
        says: fitted.says,
        ...(gathered.length > 0 && {
          collection: `Made of the ${gathered.length} resources, for this conversation: no address answers for it.`,
        }),
        ...(fitted.unmet && { unmet: fitted.unmet }),
        ...(fitted.unknown && { unknown: fitted.unknown }),
      },
    }),
    ...(about.length === 1 && { resource: about[0] }),
    ...(about.length > 1 && { resources: about }),
    // The others a story moves among, each with its own Canvases' size.
    ...(works.size > 0 && {
      works: [...works].map(([address, own]) => ({
        address,
        untrusted: true,
        ...sizesOf(own, [], { most: sizedOf(works.size), ids: true }),
      })),
    }),
    ...(content && { opensAt: placeSaid(annotated[0], places!) }),
    ...(opens && { opensAt: placeSaid(opens, places!) }),
    ...(compared.length > 0 && {
      compares: compared.map((each) => placeSaid(each, places!)),
    }),
    ...(annotated.length > 0 && {
      annotations: {
        added: annotated.length,
        // The Viewer shows their title over the walk through them; no part of a layout does.
        [isViewer(layout) ? "listedUnder" : "titled"]: saidIn(under),
      },
    }),
  };

  /*
   * The layout shown, for the model to hand on or to change: the one fitted or chosen
   * here, or the call's own with what was written in it. Shown as the call gave it (its
   * code is the same), the model has it already.
   */
  const back = (): { layout?: Record<string, unknown>; says?: string } => {
    const shownAs = layout.resources
      ? layout
      : { ...layout, resource: one || plan.address };
    if (
      given(asked.layout) &&
      asked === called &&
      !righted.length &&
      // Its look among it, as the call gave it.
      JSON.stringify(own?.styling) === JSON.stringify(styled?.styling) &&
      JSON.stringify(treeOf(shownAs)) ===
        JSON.stringify({ ...plan.tree, sheet: undefined })
    )
      return {};
    const named = whole ? [] : [...openings, ...annotated];
    if (named.some(({ container }) => !isAddress(container.id)))
      return { says: LAYOUT_UNNAMED };
    const told = {
      // An export titles its page by it: the call's own, before a layout's.
      ...(together
        ? { title: saidIn(together) }
        : typeof title === "string" && { title }),
      ...givenBack(plan.layout, ours),
    };
    if (JSON.stringify(told).length > LAYOUT_MOST) return { says: LAYOUT_LONG };
    if (gathered.length)
      return {
        layout: told,
        says: layoutWithout(
          `the Collection made of these ${gathered.length} for this conversation`,
          "give it one of your own, as JSON, as its `resource`, each member with its `thumbnail` here,",
        ),
      };
    if (resources.every(({ address }) => address))
      return { layout: told, says: LAYOUT_SAID };
    const start =
      whole && isVersion2(whole)
        ? "its first Sequence's `startCanvas`"
        : "its Manifest's `start`";
    const again = layout.resources
      ? "give it `resources` again, as you gave them,"
      : compared.length
        ? `give it a copy for each place in \`resources\`, ${start} there,`
        : moves
          ? `put it back as its \`resource\`, ${start} at the place,`
          : "put it back as its `resource`";
    return { layout: told, says: layoutWithout("the JSON you gave", again) };
  };

  const showsPdf =
    [...shownOf.map(({ json }) => json), ...otherWorks].some(
      (json) => structureOf(json)?.painting.pdf,
    ) && showsViews(view.elements);
  if (apps) {
    const { says, ...told } = back();
    return {
      ok: true,
      answer: {
        ...answer,
        ...told,
        shown: true,
        notes: [
          ...notes,
          ...(showsPdf ? [PDF_SHOWN_HERE] : []),
          ...(asksControls(view.elements) ? [NO_FULL_SCREEN] : []),
          ...(says ? [says] : []),
          SHOWN,
        ],
      },
      described,
      view,
      ...(shownIn && { styling: shownIn }),
    };
  }

  // A client that draws nothing: the layout's code, and where the Viewer opens it.
  const complete: Layout = plan.addresses
    ? plan.layout
    : { ...plan.layout, resource: plan.address };
  const written = writeLayout(complete);
  // The playground opens a resource by its address: one given whole is in the code. It
  // opens one with annotations made for it too, but for those, which is said.
  const viewed = isViewer(complete);
  const link =
    (viewed || (noted && !given(asked.layout))) &&
    complete.resource &&
    !wholeOf(complete.resource)
      ? playgroundLink(
          complete.resource,
          viewed ? complete.viewer.template : ANSWERING,
        )
      : undefined;
  if (link && annotated.length)
    notes.push(
      "The link opens the resource alone: the annotations made here are in the code.",
    );
  // A look is in the stylesheet the code comes with, which is a file of its own.
  if (styling) notes.push(lookSaid(styling), ...restyled.onPage);
  if (written.css) notes.push(saveSheet(complete));
  if (showsPdf) notes.push(PDF_ON_PAGES);
  return {
    ok: true,
    answer: {
      ...answer,
      shown: false,
      says: link ? NOT_SHOWN_LINK : NOT_SHOWN,
      ...(link && { link }),
      flavor: written.flavor,
      code: written.code,
      ...(written.css && { css: written.css }),
      install: written.install,
      ...(notes.length > 0 && { notes }),
    },
    described,
  };
}
