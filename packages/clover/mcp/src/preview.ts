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
 * palette, an accent, a font), resolved and held to WCAG's contrast (`restyle.ts`), and
 * nothing here chooses one that was not asked for.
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
  type Hints,
  type Issue,
  type Layout,
  type ToolDefinition,
  type Fitted,
  type ReadJson,
  CLOVER,
  MOST_BESIDE,
  MOST_GATHERED,
  PRESENTING,
  TITLE_EACH,
  addressOf,
  agentTools,
  argumentsOf,
  checkLayout,
  collectionOf,
  decodeContentState,
  encodeContentState,
  fit,
  gatheredOf,
  hinted,
  indefinite,
  isViewer,
  jsonOf,
  pageAddress,
  planPreview,
  readJson,
  resolveContentState,
  resourceText,
  structureRead,
  treeOf,
  wholeOf,
  writeLayout,
} from "./engine";
import {
  asList,
  asRecord,
  describeWork,
  flattenLabel,
  isAddress,
  projectWork,
  resourceType,
  type IIIFLabel,
  type IIIFResource,
} from "./iiif";
import {
  type Annotated,
  type Beginning,
  type Placed,
  type Places,
  CONVERSATION_LABEL,
  MOST_ANNOTATIONS,
  annotationOf,
  beginningAt,
  isVersion2,
  noPlaces,
  noStart,
  pageOf,
  placeOf,
  placesOf,
  sizedOf,
  sizesOf,
  startOf,
  startingAt,
  stateOf,
} from "./places";
import { cssOf, pageLook, restyle, type Restyled } from "./restyle";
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

/**
 * What Clover opens, by IIIF's names for them (`resourceType`): what the Viewer may be
 * given, in any version (`iiif.ts`). An address that answers with anything else has
 * nothing for it to show.
 */
const OPENS = new Set([
  "Manifest",
  "Collection",
  "Canvas",
  "Timeline",
  "Scene",
  "AnnotationPage",
  "AnnotationCollection",
  "Annotation",
  "ImageService1",
  "ImageService2",
  "ImageService3",
]);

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
            "Where to open the resource, to answer about it: a Canvas, a region of it, a time in it.",
          properties: PLACE,
        },
        annotations: {
          type: "array",
          items: { type: "object" },
          description:
            'Yours: { "text": "…", "canvas": 2, "region": [x, y, width, height], "time": [from, to] } each. With no `at`, it opens at the first. None are saved.',
        },
        compare: {
          type: "array",
          items: { type: "object" },
          description: `Two to ${MOST_BESIDE} places to set side by side, each as \`at\` gives one, in a view of its own.`,
        },
        styling: {
          type: "object",
          description:
            'Only where the user asks or suggests a look: { "theme": "dark", "accent": "#4e2a84", "font": "Georgia, serif" }. Left out: the host\'s theme and font.',
          properties: {
            theme: {
              description:
                '"dark" or "light". Left out, the host\'s: an `accent` is then worn as each palette needs it.',
            },
            accent: {
              type: "string",
              description:
                "A color as a hex. Held to WCAG's contrast: worn with a step of it where it needs one, or refused with one that holds.",
            },
            font: {
              type: "string",
              description:
                "Font families, as CSS lists them. One shows where the person's computer has it; a generic family always does.",
            },
          },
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
    /^(canvas|page|region|xywh|bbox|time|start|end)$/i,
    'It goes in `at`, an argument of its own: { "canvas": 2, "region": [x, y, width, height], "time": [from, to] }.',
  ],
  [
    /^(theme|accent|fonts?|colou?rs?|palette|look)$/i,
    'It goes in `styling`, an argument of its own: { "theme": "dark", "accent": "#4e2a84", "font": "Georgia, serif" }.',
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
    /^(title|label|heading|caption)$/i,
    "What is shown is titled by its resource's own label.",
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

/** A place as the answer says it back: figures alone, none of the resource's words. */
const placeSaid = ({ container, region, time }: Placed, places: Places) => ({
  canvas: places.containers.indexOf(container) + 1,
  ...(region && { region }),
  ...(time && { time }),
});

/**
 * Whether a place has to be written for the view to open at it: any but the resource's
 * first Canvas, whole, and that too where the resource begins elsewhere by itself
 * (`begins`), at another Canvas or at a part of that one.
 */
const isPlace = (
  { container, region, time }: Placed,
  { containers: [first] }: Places,
  begins?: Beginning,
) =>
  Boolean(region || time || begins?.part) ||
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
  const { canvasId, region, time } = asked?.target ?? {};
  return (
    beginningAt(places, canvasId, region || time || asked?.pick) ??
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

/** The annotations a layout's Root or Viewer is given already, as a list. */
const annotationsOf = (layout: Layout) => asList(propsOf(layout).annotations);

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

/** What a look that was asked for is said as, so the model knows what the page wears. */
const lookSaid = (asked: Asked): string => {
  if (isLooks(asked)) {
    const { light, dark } = asked;
    const inDark = dark.accentFill
      ? `${dark.accent}, filling a control with ${dark.accentFill}, in a dark one`
      : `${dark.accent}${dark.highContrast ? " in the higher-contrast mode" : ""} in a dark one`;
    const accents = light.accent
      ? `${accentSaid(light)} in a light view, and ${inDark}`
      : `Clover's own accent in a light view, and ${inDark}`;
    return `Styled as asked, in the host's theme: ${accents}${dark.font ? `; the font ${dark.font}` : ""}.`;
  }
  const { theme, accent, font } = asked;
  const wears = [
    ...(theme ? [`the ${theme} palette`] : []),
    ...(accent ? [accentSaid(asked)] : []),
    ...(font ? [`the font ${font}`] : []),
  ];
  return `Styled as asked: ${wears.join("; ")}.`;
};

/**
 * And as a page of someone's own would write it, for the code given in the view's
 * place: its CSS, a dark page's after a light one's where it is worn in either.
 */
const pageSaid = (asked: Asked): string => {
  if (isLooks(asked)) {
    const light = cssOf(asked.light);
    const modes = [asked.light, asked.dark].map(
      (look) => pageLook(look).highContrast === true,
    );
    const where = modes.every(Boolean)
      ? "either"
      : modes[0]
        ? "a light one"
        : "a dark one";
    return `In a light page it is the page's CSS${light ? `: ${light}` : ", none, as it is Clover's own accent"}; in a dark one, ${cssOf(asked.dark)}${
      modes.some(Boolean)
        ? ` And, in ${where}, \`highContrast\` on the Viewer or the Root.`
        : ""
    }`;
  }
  const css = cssOf(asked);
  return `${
    css
      ? `In a page it is the page's CSS: ${css}`
      : "In a page it is Clover's own colors, which need no CSS."
  }${pageLook(asked).highContrast ? " And `highContrast` on the Viewer or the Root." : ""}`;
};

/**
 * And for an export, since a look is the page's and never in the layout given back: where
 * a layout of the model's says one, and the CSS. Nothing for Clover's own light palette,
 * which an export has already.
 */
const exportSaid = (asked: Asked): string[] =>
  (isLooks(asked) ? [asked.light, asked.dark] : [asked]).some(cssOf)
    ? [
        `An export wears this look where its layout says it, in the \`style\` of its Root or its Viewer. ${pageSaid(asked)}`,
      ]
    : [];

/** And what keeps it: each call says its own look, and one that says none is the host's. */
export const STYLED_EACH_CALL =
  "Give `styling` again with each call to keep this look: a call without it follows the host's theme and font.";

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
function numbered(view: View): number {
  const [grid] = view.elements;
  const cells = grid?.children ?? [];
  if (grid)
    grid.children = cells.map((cell, index) => {
      const name = `${index + 1} / ${cells.length}`;
      const [root, ...more] = cell.children ?? [];
      if (root && !more.length && NAMED_ROOTS.has(root.tag)) {
        // Its number is its name: a name the layout gave it, alike in every copy, goes.
        const attrs = { ...root.attrs };
        delete attrs["aria-labelledby"];
        return {
          ...cell,
          children: [{ ...root, attrs: { ...attrs, "aria-label": name } }],
        };
      }
      return {
        ...cell,
        attrs: { ...cell.attrs, role: "group", "aria-label": name },
      };
    });
  return cells.length;
}

/**
 * What `clover_preview_layout` answers: a view for the app with what the model is told of
 * it, or what does not hold and how to put it right.
 */
export async function preview(
  input: unknown,
  { fetch, signal, apps }: PreviewContext,
): Promise<Previewed> {
  // What the tool takes of what it was given, and what goes unread, said with the rest.
  const { given: asked, issues } = argumentsOf(
    PREVIEW_TOOL,
    input,
    previewTakes(),
    hinted(HINTS),
  );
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
  // A look the person asked for, held to WCAG's contrast: none is chosen here.
  const restyled: Restyled = given(asked.styling)
    ? restyle(asked.styling, wrong)
    : { notes: [] };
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

  /*
   * The layout: the one given, checked by the engine; else the Viewer, which presents
   * the resource in Document (`PRESENTING`; Mat, 2026-12-18: "the document viewer is
   * better as it gives a wider view for presented images, media, etc..."), and opens at
   * an answer in Default, which starts a recording at its time and shows an
   * annotation's words on the Body.
   */
  let layout: Layout = {
    viewer: answering ? {} : { template: PRESENTING },
  };
  // What the engine put right in the layout given, each said at its place. The plan's own
  // check reads the layout as it was put right, and finds none of it.
  let righted: string[] = [];
  // An exported page's title, which its layout's file has: nothing shows it here.
  const { title } = asRecord(asked.layout) ?? {};
  if (given(asked.layout)) {
    const checked = checkLayout(asked.layout, (key) =>
      Object.keys(previewTakes()).includes(key)
        ? "It goes beside `layout`, not in it."
        : hinted(INSIDE_HINTS)(key),
    );
    if (!checked.ok || !checked.layout) {
      issues.push(...checked.issues);
      return fail("The layout does not hold.");
    }
    layout = checked.layout;
    const still = checkLayout(layout).issues.map(({ says }) => says);
    righted = checked.issues
      .filter(({ says }) => !still.includes(says))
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
    (given(asked.needs) || search !== undefined || several || alone)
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
          `${each.address ? "The address answers with JSON that is" : "The JSON given is"} not a IIIF resource Clover opens: a Manifest, a Collection, a Canvas, annotations or an image service.`,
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
    // Each one's structure: an AnnotationCollection's by its first page, read here too.
    const structures = await Promise.all(
      read.map(({ json }) => structureRead(json, { fetch, signal })),
    );
    const loose = structures.findIndex((structure) => !structure);
    // Alone, what no layout is fitted to (an image service) is presented as it is.
    if (loose >= 0 && !alone)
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
      layout = {
        ...result.layout,
        resource: JSON.stringify(
          collectionOf(members as NonNullable<(typeof members)[number]>[], {
            id: CONVERSATION_COLLECTION,
            label: CONVERSATION_LABEL,
          }),
        ),
      };
    } else if (result)
      layout = several
        ? { ...result.layout, resources: several }
        : result.layout;
  }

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
        `${answered.address ? "The address answers with JSON that is" : "The JSON given is"} not a IIIF resource Clover opens: a Manifest, a Collection, a Canvas, annotations or an image service.`,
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
   * The layout to draw: the one checked, over the resource as given, or opened where the
   * answer is. A place is a content state, encoded as a link carries one, so the code
   * says it as it says an address. Places to compare are the layout once for each, side
   * by side, as the engine lays out several resources; with no layout given, a Body in
   * a Root for each.
   */
  const notes: string[] = [];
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
        ? { parts: [{ part: "Body" }] }
        : layout;
  if (compared.length) {
    // Each place is a resource of its own: the one they are in is no longer the layout's.
    const rest: Partial<Layout> = { ...drawn };
    delete rest.resource;
    drawn = { ...rest, resources: compared.map(state) } as Layout;
  } else if (content) {
    const page = pageOf(annotated, places);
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
  if (annotated.length && !content)
    drawn = withProps(drawn, {
      annotations: [...annotationsOf(drawn), pageOf(annotated)],
    });
  // Words to search for, in a layout given: its Root or its Viewer runs them.
  if (search && !fitted) drawn = withProps(drawn, { searchQuery: search });
  if ((opens || content || compared.length) && propsOf(drawn).searchQuery)
    notes.push(SEARCH_GOES);
  if (fitted) notes.push(...fitted.notes);

  // The engine's plan for it, in a frame of its own: the same tree its code is from.
  const planned = planPreview({ layout: drawn }, "", 2, "own");
  if (!planned.ok) {
    issues.push(...(planned.issues ?? []));
    return fail(planned.says);
  }
  const { plan } = planned;
  const view = viewOf(plan.tree);
  if (plan.sample)
    notes.push(
      "No resource was given: shown over a sample from Clover's docs.",
    );
  if (compared.length) {
    // Places in one resource have one title between them: each is numbered by its place.
    const of = numbered(view);
    if (apps) notes.push(numberedSaid(of, "`compare`'s"));
  }
  notes.push(
    ...righted,
    ...plan.notes.filter(
      (note) => !(compared.length && note.endsWith(TITLE_EACH)),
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
    view.elements[0].children?.length === resources.length;
  const alike = beside ? sameLabels(resources) : [];
  const views = beside && apps ? numbered(view) : undefined;
  if (alike.length) notes.push(alikeSaid(alike, views));
  else if (views) notes.push(numberedSaid(views, "`resources`'"));
  const { styling } = restyled;
  if (styling && apps)
    notes.push(lookSaid(styling), ...restyled.notes, STYLED_EACH_CALL);

  // A resource given whole is the model's own: nothing of it is said back.
  const shownOf = gathered.length ? gathered : resources;
  const described = shownOf.flatMap(({ address, json }) => {
    const work = address && projectWork(json as IIIFResource);
    return work ? [describeWork(work)] : [];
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
    return {
      ...(address && { address }),
      type,
      untrusted: true,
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
    openings.some(({ region, time }) => region || time)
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
    ...(content && { opensAt: placeSaid(annotated[0], places!) }),
    ...(opens && { opensAt: placeSaid(opens, places!) }),
    ...(compared.length > 0 && {
      compares: compared.map((each) => placeSaid(each, places!)),
    }),
    ...(annotated.length > 0 && {
      annotations: { added: annotated.length, listedUnder: CONVERSATION_LABEL },
    }),
  };

  /*
   * The layout shown, for the model to hand on or to change: the one fitted or chosen
   * here, or the call's own with what was written in it. Shown as the call gave it (its
   * code is the same), the model has it already.
   */
  const back = (): { layout?: Record<string, unknown>; says?: string } => {
    const own = layout.resources
      ? layout
      : { ...layout, resource: one || plan.address };
    if (
      given(asked.layout) &&
      !righted.length &&
      JSON.stringify(treeOf(own)) === JSON.stringify(plan.tree)
    )
      return {};
    const named = whole ? [] : [...openings, ...annotated];
    if (named.some(({ container }) => !isAddress(container.id)))
      return { says: LAYOUT_UNNAMED };
    const told = {
      ...(typeof title === "string" && { title }),
      ...givenBack(plan.layout, ours),
    };
    if (JSON.stringify(told).length > LAYOUT_MOST) return { says: LAYOUT_LONG };
    if (gathered.length)
      return {
        layout: told,
        says: layoutWithout(
          `the Collection made of these ${gathered.length} for this conversation`,
          "give it one of your own, as JSON, as its `resource`,",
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
          ...(styling ? exportSaid(styling) : []),
          ...(asksControls(view.elements) ? [NO_FULL_SCREEN] : []),
          ...(says ? [says] : []),
          SHOWN,
        ],
      },
      described,
      view,
      ...(styling && { styling }),
    };
  }

  // A client that draws nothing: the layout's code, and where the Viewer opens it.
  const complete: Layout = plan.addresses
    ? plan.layout
    : { ...plan.layout, resource: plan.address };
  const written = writeLayout(complete);
  // The playground opens a resource by its address: one given whole is in the code.
  const link =
    isViewer(complete) && complete.resource && !wholeOf(complete.resource)
      ? playgroundLink(complete.resource, complete.viewer.template)
      : undefined;
  if (link && annotated.length)
    notes.push(
      "The link opens the resource alone: the annotations made here are in the code.",
    );
  // A look is a page's own CSS, which Clover reads its colors and its font from.
  if (styling)
    notes.push(`${lookSaid(styling)} ${pageSaid(styling)}`, ...restyled.notes);
  return {
    ok: true,
    answer: {
      ...answer,
      shown: false,
      says: link ? NOT_SHOWN_LINK : NOT_SHOWN,
      ...(link && { link }),
      flavor: written.flavor,
      code: written.code,
      install: written.install,
      ...(notes.length > 0 && { notes }),
    },
    described,
  };
}
