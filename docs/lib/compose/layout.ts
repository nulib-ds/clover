import {
  TWICE,
  annotationRead,
  annotationsRead,
  givenTwice,
  isAnnotations,
} from "docs/lib/compose/annotations";
import { SIDE_SHARE, TO_WRITE, VIEW_LEAST } from "docs/lib/compose/arrange";
import {
  type PartInfo,
  type PropInfo,
  catalog,
  findPart,
  findTemplate,
} from "docs/lib/compose/catalog";
import { colorNotes } from "docs/lib/compose/contrast";
import { restyle } from "docs/lib/compose/look";
import {
  LISTS,
  VIEWS,
  holdsView,
  isPart as isNamed,
  once,
  readUnder,
} from "docs/lib/compose/nodes";
import {
  CLOVER_OPENS,
  isWebAddress,
  jsonOf,
  wholeOf,
} from "docs/lib/compose/read-resource";
import { inRoom, roomNotes } from "docs/lib/compose/room";
import type { Several } from "docs/lib/compose/runs";
import {
  type Structure,
  picturesOf,
  structureOf,
} from "docs/lib/compose/structure";
import { wordsRead } from "docs/lib/compose/words";
import { reactProperty } from "docs/lib/live-code";

/**
 * A layout, as the compose helpers take it (AGENTS.md, "Agent tools (WebMCP)"): plain
 * data an agent can write, from which `write.ts` writes the code in either flavor. Either
 * the Viewer in a template, or a layout of the reader's own: parts in a Root, in the
 * page's own elements where it needs them (an `aside`). Every name and prop is checked
 * against the catalog, which reads Clover's specs, so a part or prop Clover gains is one
 * a layout can name.
 *
 * ```json
 * { "resource": "https://…/manifest.json",
 *   "parts": [{ "part": "Body" }, { "part": "Items", "props": { "layout": "grid" } }] }
 * ```
 *
 * To compare, it takes `resources` in place of `resource`, two to four: the layout is
 * written once for each, in a Root or a Viewer of its own, side by side.
 */

export type Props = Record<string, unknown>;

/** The page's own elements a layout may arrange parts in. */
export const ELEMENTS = [
  "div",
  "section",
  "aside",
  "header",
  "footer",
  "nav",
] as const;

export type ElementName = (typeof ELEMENTS)[number];

export interface PartNode {
  /** The part, as `@nulib/clover` exports it: `Body`. */
  part: string;
  props?: Props;
  children?: LayoutNode[];
}

export interface ElementNode {
  element: ElementName;
  /** `id`, `className` and `style` only. */
  props?: Props;
  children?: LayoutNode[];
}

export type LayoutNode = PartNode | ElementNode;

/** Words a page says of what it shows: text, or a language map where its language is to be known. */
export type Said = string | Record<string, string[]>;

/** What any layout has beside what it shows and how. */
interface Kept {
  /**
   * Where its files are online, or are to be, as `clover-layout.json` has it: what an
   * export writes for (`online.ts`), and what a preview tells a person's own annotations by
   * (`isTheirs`, `published.ts`). Whatever else is given it hands it on, so a layout brought
   * back to be changed is written for the same place.
   */
  site?: string;
  /**
   * The last number an export has given an annotation, by the address of the file it is in,
   * kept the same way (`published.ts`): the next goes on from it, so one that was taken out,
   * and that someone may have cited, leaves its number to no other. It says which files are
   * the person's own besides, wherever they are (`isTheirs`).
   */
  numbered?: Record<string, Numbers>;
}

/**
 * What is kept of a file's numbers: the last given in it, 0 for a copy whose annotations
 * keep their own addresses; where any has gone from it, those it is `without`, so that one
 * left out since is said, and only once; and whether the page has gone without the file
 * since (`off`), or to another place, and left it where it was (`away`). Either way it stays
 * online as it was, and is no other set's to take.
 */
export type Numbers =
  | number
  | { last: number; without?: Several[]; off?: boolean; away?: boolean };

/** What is said of several works side by side (`several.ts`). */
interface Together extends Kept {
  /** What they are together: the heading over them. */
  title?: Said;
  /** And a line about each, in their order, under its view. */
  context?: (Said | null)[];
  /** The element of that heading, where it is not an `h2`: a page's own `h1` (`titling`). */
  heading?: string;
}

export interface ViewerLayout extends Together {
  /**
   * What to show: a Manifest, Collection or Canvas by its address, a content state, or
   * the resource itself, given whole as JSON (`wholeOf`), held as its text.
   */
  resource?: string;
  /** Or several to compare, each in a Viewer of its own, side by side. */
  resources?: string[];
  /** A look, as it was asked for (`look.ts`): it goes with the layout, as its code does. */
  styling?: Record<string, unknown>;
  viewer: { template?: string; props?: Props };
}

export interface ComposedLayout extends Together {
  resource?: string;
  /** Or several to compare, each in a Root of its own (or, alone, its own parts), side by side. */
  resources?: string[];
  /** A look, as it was asked for (`look.ts`). */
  styling?: Record<string, unknown>;
  /** The Root's props; `false` for parts drawn alone, with no Root (`Canvas`, `Map`). */
  root?: Props | false;
  parts: LayoutNode[];
}

export type Layout = ViewerLayout | ComposedLayout;

export const isViewer = (layout: Layout): layout is ViewerLayout =>
  "viewer" in layout;

/**
 * A layout with these props on its Root, or on its Viewer, which takes the Root's, those
 * it has already kept. Parts alone have neither.
 */
export function withRoot(layout: Layout, props: Props): Layout {
  if (!Object.keys(props).length) return layout;
  if (isViewer(layout))
    return {
      ...layout,
      viewer: { ...layout.viewer, props: { ...props, ...layout.viewer.props } },
    };
  return layout.root === false
    ? layout
    : { ...layout, root: { ...props, ...layout.root } };
}

/**
 * Something a check found: an error stops the code; a note says what was changed, or
 * what the layout would do well to add.
 */
export interface Issue {
  level: "error" | "note";
  /** Where: `parts[1].props.layout`. */
  at: string;
  says: string;
}

/**
 * The most resources a layout shows side by side: each loads and draws apart, and a
 * browser keeps only so many of the WebGL contexts the views draw with.
 */
export const MOST_BESIDE = 4;

/**
 * What a layout of several resources is told, where none of its parts titles each: side
 * by side, two views read alike to assistive technology (each a figure, its controls
 * named the same) until a heading tells one from the next (WCAG 1.3.1, 2.4.6).
 */
export const TITLE_EACH =
  "Side by side, title each resource so they are told apart: a Label given `as`, a heading that fits the page's outline (`h2`).";

/**
 * A layout's parts with the work's title a heading, at `level`, where no Label in them is
 * one: the first Label of the Manifest's given no element of its own, or, with no Root
 * (`rooted`), each that titles a view (`titlesAlone`). A heading is how a title looks like
 * one, and how a screen reader finds it (WCAG 1.3.1). Nothing where a heading is there,
 * where there is no such Label, or where a Label is all there is, as it titles nothing.
 */
export function entitled(
  parts: LayoutNode[],
  level: number,
  rooted = true,
): LayoutNode[] | undefined {
  if (titled(parts)) return undefined;
  const all = nodesOf(parts);
  const told = inPassages(parts);
  const first = all.findIndex(
    (node, at) =>
      isUnset(node) &&
      !told.has(at) &&
      (node.props?.of ?? "manifest") === "manifest",
  );
  const titles = rooted ? (first < 0 ? [] : [first]) : titlesAlone(all);
  if (!titles.length || all.filter((node) => "part" in node).length < 2)
    return undefined;
  return withElements(parts, new Set(titles), `h${level}`);
}

/**
 * A layout's parts with the title of each of a story's passages a heading, one level under
 * the layout's own, where the layout gives it no element: the first Label in a Passage that
 * has none. Nothing where every passage's is as the layout has it.
 */
export function passagesTitled(parts: LayoutNode[]): LayoutNode[] | undefined {
  const all = nodesOf(parts);
  const told = inPassages(parts);
  const levels = all.flatMap((node, at) =>
    isHeading(node) && !told.has(at) ? Number(String(node.props!.as)[1]) : [],
  );
  const titles = [...new Set(told.values())].flatMap((passage) => {
    const within = [...told.keys()].filter((at) => told.get(at) === passage);
    if (within.some((at) => isHeading(all[at]))) return [];
    return within.find((at) => isUnset(all[at]) && !all[at].props?.of) ?? [];
  });
  return titles.length
    ? withElements(
        parts,
        new Set(titles),
        `h${Math.min((levels.length ? Math.min(...levels) : 1) + 1, 6)}`,
      )
    : undefined;
}

/**
 * What is in a story's passages, each node by its place among all in reading order, with
 * its Passage's: a passage's title is its own, and never the work's.
 */
export function inPassages(parts: readonly LayoutNode[]): Map<number, number> {
  const told = new Map<number, number>();
  let at = -1;
  const walk = (nodes: readonly LayoutNode[], passage?: number): void =>
    nodes.forEach((node) => {
      at += 1;
      if (passage !== undefined) told.set(at, passage);
      walk(node.children ?? [], isPart(node, "Passage") ? at : passage);
    });
  walk(parts);
  return told;
}

/** A layout's nodes, some of them, each by its place among all in reading order, `as` another element. */
export function withElements(
  parts: LayoutNode[],
  places: ReadonlySet<number>,
  as: string,
): LayoutNode[] {
  let at = -1;
  const walk = (nodes: LayoutNode[]): LayoutNode[] =>
    nodes.map((node) => {
      at += 1;
      const props = places.has(at) ? { ...node.props, as } : node.props;
      return {
        ...node,
        ...(props && { props }),
        ...(node.children && { children: walk(node.children) }),
      };
    });
  return walk(parts);
}

/** Every node of a layout's, in the order they are read. */
export const nodesOf = (nodes: readonly LayoutNode[]): LayoutNode[] =>
  nodes.flatMap((node) => [node, ...nodesOf(node.children ?? [])]);

/** What a layout is given beside what it shows, whole or by an address: its annotations. */
export function annotationsGiven(layout: Layout): unknown[] {
  const own = isViewer(layout) ? layout.viewer?.props : layout.root;
  const nodes = isViewer(layout) ? [] : nodesOf(layout.parts ?? []);
  return [own, ...nodes.map(({ props }) => props)].flatMap(
    (props) => (props && props.annotations) ?? [],
  );
}

/** The first Manifest a story's passages name, by its address, in the order they are read. */
const firstWork = (parts: readonly LayoutNode[]): string | undefined =>
  nodesOf(parts)
    .filter((node) => isPart(node, "Passage"))
    .map(({ props }) => String(props?.manifestId ?? "").trim())
    .find((address) => ADDRESS.test(address));

/** Where each of them is, as an issue says it (`parts[0].children[1]`), in that order. */
export const placesOf = (
  nodes: readonly LayoutNode[],
  at = "parts",
): string[] =>
  nodes.flatMap((node, index) => [
    `${at}[${index}]`,
    ...placesOf(node.children ?? [], `${at}[${index}].children`),
  ]);

/** Whether a node is a Label given no element of its own. */
const isUnset = (node: LayoutNode) =>
  "part" in node && node.part === "Label" && node.props?.as === undefined;

/**
 * The Labels that title what is shown with no Root, where each is given its `label`: the
 * one there is, or, of several, that over each view, in the order they are read; or
 * under it, where a layout opens on a view. So two works side by side are each titled,
 * and a caption is none. Each by its place in that order.
 */
function titlesAlone(all: LayoutNode[]): number[] {
  const isView = (node?: LayoutNode) =>
    node !== undefined &&
    "part" in node &&
    (VIEWS.has(node.part) || node.part === "Items" || node.part === "Map");
  const isLabel = (node: LayoutNode) =>
    isUnset(node) && node.props?.label !== undefined;
  const order = [...all.keys()].filter(
    (at) => isView(all[at]) || isLabel(all[at]),
  );
  const labels = order.filter((at) => isLabel(all[at]));
  const beside = isView(all[order[0]]) ? -1 : 1;
  return labels.length > 1
    ? order.filter(
        (at, index) => isLabel(all[at]) && isView(all[order[index + beside]]),
      )
    : labels;
}

/** Whether a layout titles what it shows: a Label drawn as a heading, in no passage. */
export const titled = (nodes: LayoutNode[]): boolean => {
  const told = inPassages(nodes);
  return nodesOf(nodes).some((node, at) => isHeading(node) && !told.has(at));
};

/** Whether a node is a title drawn as one: a Label given a heading's element. */
const isHeading = (node: LayoutNode): boolean =>
  "part" in node &&
  node.part === "Label" &&
  /^h[1-6]$/.test(String(node.props?.as ?? ""));

/** A style by its names in React, whatever it is given as. */
const styleIn = ({ props }: { props?: Props }) =>
  (props?.style ?? {}) as Record<string, unknown>;

/** Whether a box is held to a height, so what is in it scrolls there. */
const isHeld = (node: LayoutNode) =>
  Object.keys(styleIn(node)).some((name) =>
    /^(overflow|(max-?)?(height|block-?size))/i.test(name),
  );

/** Whether a view stays in sight as the page scrolls: it, or a box around it, sticks. */
const sticks = once(
  (node): boolean =>
    holdsView(node) &&
    (/sticky|fixed/.test(String(styleIn(node).position ?? "")) ||
      (node.children ?? []).some(sticks)),
);

/** The first of Clover's lists a node is, or holds in no box held to a height. */
const listIn = once((node): string | undefined =>
  isHeld(node)
    ? undefined
    : "part" in node && LISTS.has(node.part)
      ? node.part
      : node.children?.map(listIn).find(Boolean),
);

/** Whether what a style's box holds is side by side: a flex row, or columns of a grid. */
const isRow = (style: Record<string, unknown>) => {
  const said = (name: string) => String(style[name] ?? "");
  // A function's own commas and spaces are none of the columns': `minmax(0, 1fr)` is one.
  const columns = said("gridTemplateColumns").replace(/\([^()]*\)/g, "");
  return /(^|-)grid$/.test(said("display"))
    ? /repeat|\S\s+\S/.test(columns) ||
        /column/.test(said("gridAutoFlow")) ||
        "gridTemplateAreas" in style
    : /(^|-)flex$/.test(said("display")) &&
        !/^column/.test(said("flexDirection"));
};

/** A Split as it is written, with what is in its two panes. */
const splitWritten = (first: string, second: string) =>
  `{ "part": "Split", "children": [{ "part": "SplitPane", "children": [${first}] }, { "part": "SplitHandle" }, { "part": "SplitPane", "props": { "size": "${SIDE_SHARE.size}" }, "children": [${second}] }] }.`;

/**
 * What a layout is told where one of Clover's lists is under the view, or in a row of the
 * layout's own beside it: the view goes out of sight as an entry far down the list is
 * picked, since only a pane of a Split is as tall as the view and scrolls in itself, as
 * the list does in Clover's templates. It is said, and never changed: a short list may be
 * well where it is.
 */
const listNote = (list: string, view: string, row: boolean) =>
  `${list} is ${row ? `in a row beside ${view}` : `under ${view}`}, so where the list is long the view goes out of sight as an entry is picked. A Split sets the two in panes, as Clover's templates do: the list scrolls beside the view, and opens over it where the two do not fit. ${splitWritten(`{ "part": "${view}" }`, `{ "part": "${list}" }`)}`;

function listNotes(layout: Layout): Issue[] {
  if ("viewer" in layout) return [];
  let note: Issue | undefined;
  const read = (
    props: Props | undefined,
    nodes: readonly LayoutNode[],
    where: string,
  ) => {
    const row = isRow(styleIn({ props }));
    const at = nodes.findIndex((node) => holdsView(node) && !sticks(node));
    // Over the view, a list pushes it down, and is as the page has it; beside it, either.
    const lists = nodes.filter(
      (node, index) => !holdsView(node) && (row || index > at),
    );
    const view = at < 0 ? undefined : viewIn([nodes[at]]);
    const list = lists.map(listIn).find(Boolean);
    if (view && list && !note)
      note = { level: "note", at: where, says: listNote(list, view, row) };
    nodes.forEach((node, index) => {
      // A Split's panes, and a Panel's tabs, are each by itself.
      const apart = "part" in node && ["Split", "Panel"].includes(node.part);
      if (!apart)
        read(node.props, node.children ?? [], `${where}[${index}].children`);
    });
  };
  read(layout.root || undefined, layout.parts, "parts");
  return note ? [note] : [];
}

/**
 * What a layout is told where its title is only in a pane a narrow window shuts, one its
 * `float` says floats or one with more than words in it (`readUnder`), so a phone's page
 * has none in sight, or for a screen reader to find, until the pane's toggle is pressed.
 */
export const TITLE_IN_PANE =
  "The title is in a pane beside the view, which a phone shuts until its toggle is pressed, so the page there has no title in sight. Put the Label over the Split, or over the view in the view's own pane, where every window shows it.";

/**
 * Whether a pane floats over a Split's others where they do not fit, shut until its toggle
 * opens it: one with a size, or that holds a Panel, but never the view's, unless its
 * `float` says otherwise (`SplitPane`).
 */
const floats = (pane: LayoutNode): boolean => {
  if (!("part" in pane) || pane.part !== "SplitPane") return false;
  const { float, size } = pane.props ?? {};
  if (float !== undefined) return !["never", "false"].includes(String(float));
  const holdsPanel = nodesOf([pane]).some(
    (node) => "part" in node && node.part === "Panel",
  );
  return !holdsView(pane) && (size !== undefined || holdsPanel);
};

function titleNotes(layout: Layout): Issue[] {
  if ("viewer" in layout) return [];
  const all = nodesOf(layout.parts);
  const places = placesOf(layout.parts);
  const headings = [...all.keys()].filter((at) => isHeading(all[at]));
  // With none, the first Label of the work's own is made one (`entitled`).
  const first = all.findIndex(
    (node) => isUnset(node) && (node.props?.of ?? "manifest") === "manifest",
  );
  const titles = headings.length ? headings : first < 0 ? [] : [first];
  // What goes under the view there is in sight (`readUnder`).
  const under = new Set<LayoutNode>(
    all.flatMap((node) =>
      isNamed(node, "Split")
        ? readUnder(
            (node.children ?? []).filter((child): child is PartNode =>
              isNamed(child, "SplitPane"),
            ),
          )
        : [],
    ),
  );
  const panes = [...all.keys()]
    .filter((at) => floats(all[at]) && !under.has(all[at]))
    .map((at) => `${places[at]}.`);
  const shut = titles.filter((at) =>
    panes.some((pane) => places[at].startsWith(pane)),
  );
  return shut.length && shut.length === titles.length
    ? [{ level: "note", at: places[shut[0]], says: TITLE_IN_PANE }]
    : [];
}

const PASSAGES_APART =
  "A story's picture stays in sight only where its Passages follow the Body in one list. Put them right after it, with no Split, pane or box of their own, and Clover sets the two side by side, or the picture over the words on a phone.";
const PASSAGES_ALONE =
  "A Passage moves the Body's view, and this layout has no Body: put one before the first Passage.";

/**
 * What a layout is told where its story is not set beside its picture (`told`,
 * `space.ts`): its passages are in a box of their own, a Split's pane, which a phone shuts,
 * or a column beside the view that scrolls it out of sight; or there is no view to move.
 */
function storyNotes(layout: Layout): Issue[] {
  if ("viewer" in layout) return [];
  const find = (
    nodes: readonly LayoutNode[],
    where: string,
  ): string | undefined => {
    const at = nodes.findIndex((node) => isPart(node, "Passage"));
    const view = nodes.findIndex(holdsView);
    if (at >= 0 && (view < 0 || view > at)) return `${where}[${at}]`;
    return nodes
      .map((node, index) =>
        find(node.children ?? [], `${where}[${index}].children`),
      )
      .find(Boolean);
  };
  const at = find(layout.parts, "parts");
  return at
    ? [
        {
          level: "note",
          at,
          says: layout.parts.some(holdsView) ? PASSAGES_APART : PASSAGES_ALONE,
        },
      ]
    : [];
}

/** The first view in some nodes, by its part. */
const viewIn = (nodes: readonly LayoutNode[]): string | undefined =>
  nodes
    .map((node) =>
      "part" in node && VIEWS.has(node.part)
        ? node.part
        : viewIn(node.children ?? []),
    )
    .find(Boolean);

/** The parts that go from one view of a resource to another, where it has what they list. */
const GOES_ON: ReadonlySet<string> = new Set([
  "Annotations",
  "Collection",
  "Contents",
  "Items",
  "Map",
  "Next",
  "Panel",
  "Passage",
  "Previous",
  "Search",
]);

/** What gives a view content of its own, in place of its Root's. */
const OWN_CONTENT = ["body", "iiifContent", "src"] as const;

/**
 * Where a layout shows a view of its one resource and nothing in it goes to another: the
 * view's place, else nothing. A manuscript was laid out so, its second page where no one
 * could reach it (2026-12-22). One that names its Canvas shows what was asked for.
 */
export function staysAt(layout: Layout): string | undefined {
  if (
    isViewer(layout) ||
    layout.resources ||
    layout.root === false ||
    layout.root?.canvasId
  )
    return undefined;
  const all = nodesOf(layout.parts);
  if (all.some((node) => "part" in node && GOES_ON.has(node.part)))
    return undefined;
  const at = all.findIndex(
    (node) =>
      "part" in node &&
      VIEWS.has(node.part) &&
      !OWN_CONTENT.some((key) => node.props?.[key] !== undefined),
  );
  return at < 0 ? undefined : placesOf(layout.parts, "parts")[at];
}

/**
 * What a layout's code and files are told where it does. Neither reads its resource, so it
 * is said of a work with more than one Canvas, as a preview's is of the one it has read: a
 * newspaper shown with its pages to pick was exported without them (2026-12-23).
 */
export const NO_WAY_ON =
  "Where the work has more than one Canvas, only the first can be seen here: put Items under the Body, as a pager or a strip.";

export function wayOnNotes(layout: Layout): Issue[] {
  const at = staysAt(layout);
  const whole = at && layout.resource && wholeOf(layout.resource);
  const { containers } = (whole && structureOf(whole)) || {};
  // One given whole is read here, as JSON: with one view, there is no second.
  const views = containers
    ? containers.Canvas + containers.Timeline + containers.Scene
    : undefined;
  return at && views !== 1 ? [{ level: "note", at, says: NO_WAY_ON }] : [];
}

/**
 * What a layout is told where what it shows paints a PDF. A web page reads a PDF itself,
 * which a browser lets it do only where the PDF's server says so, and many archives' do not
 * (archive.org's and NASA's, 2026-12-30). A conversation's viewer reads one by way of its
 * own server, so it shows some that a page then cannot.
 */
export const PDF_ON_PAGES =
  "A web page shows a PDF only where the PDF's server lets other sites' pages read the file (CORS), and many archives' servers do not. Where one does not, Clover says there that the PDF could not be loaded, with a link that opens it. A copy on the page's own site, where its rights allow one, shows.";

/** And its code and its files, of a PDF in a resource given whole, which is read here. */
export function pdfNotes(layout: Layout): Issue[] {
  const shows =
    isViewer(layout) ||
    nodesOf(layout.parts).some(
      (node) => "part" in node && VIEWS.has(node.part),
    );
  const at = (layout.resources ?? [layout.resource]).findIndex((each) => {
    const whole = each && wholeOf(each);
    return Boolean(whole && structureOf(whole)?.painting.pdf);
  });
  return shows && at >= 0
    ? [
        {
          level: "note",
          at: layout.resources ? `resources[${at}]` : "resource",
          says: PDF_ON_PAGES,
        },
      ]
    : [];
}

/** The parts that list a Collection's members, each by its picture. */
const LISTS_MEMBERS = new Set(["Items", "Collection", "Panel"]);

/** What is said of members a Collection given whole gives no picture. */
export const blankTiles = (without: number, members: number) =>
  `Members with no \`thumbnail\`: ${without} of ${members}. A tile with none is blank, so give each one, an image with its \`service\`.`;

/**
 * And of a Collection given whole, where a layout lists its members: a gallery of eight
 * watercolors, made for a page, was eight blank tiles, and nothing had said that Clover
 * takes a member's picture from the Collection (Mat, 2026-12-30: "note that thumbs didn't
 * come through on this one").
 */
export function tileNotes(layout: Layout): Issue[] {
  const whole = layout.resource && wholeOf(layout.resource);
  const { members = 0, without = 0 } = (whole && picturesOf(whole)) || {};
  const lists =
    isViewer(layout) ||
    nodesOf(layout.parts).some(
      (node) => "part" in node && LISTS_MEMBERS.has(node.part),
    );
  return without && lists
    ? [{ level: "note", at: "resource", says: blankTiles(without, members) }]
    : [];
}

/** Props any part or element takes as the page's own: written as HTML writes them. */
export const OWN_PROPS = ["id", "className", "style"] as const;

/**
 * The ids a layout's `PanelToggle`s name of its own parts and elements (`controls`), each
 * shown and hidden by its toggle: state React's code declares for it (`write.ts`) and a
 * preview holds (`DrawnLayout.tsx`). HTML's toggle keeps it itself, by the `hidden` of
 * what it names, so its code says nothing of it.
 */
export function toggledIds(nodes: readonly LayoutNode[]): string[] {
  const ids = new Set<string>();
  const named: string[] = [];
  const walk = (each: readonly LayoutNode[]) => {
    for (const node of each) {
      if (typeof node.props?.id === "string") ids.add(node.props.id);
      const controls =
        "part" in node && node.part === "PanelToggle"
          ? node.props?.controls
          : undefined;
      if (typeof controls === "string") named.push(controls);
      walk(node.children ?? []);
    }
  };
  walk(nodes);
  return [...new Set(named)].filter((id) => ids.has(id));
}

/**
 * What a layout is told of a `PanelToggle` that names nothing it holds: the toggle shows
 * and hides what its `controls` names, by its `id`, and React's code holds whether that
 * is open only for a part or element of the layout.
 */
export const CONTROLS_NOTE =
  "A PanelToggle shows and hides what `controls` names, by its `id`: name a SplitPane or other part of this layout, given that `id`. React's code holds whether it is open only for what the layout has; HTML's finds any element of the page.";

/** The closest of some names to one that is not among them, for "Did you mean…". */
export function closest(name: string, names: readonly string[]) {
  const lower = name.toLowerCase();
  const same = names.find((each) => each.toLowerCase() === lower);
  if (same) return same;
  let best: string | undefined;
  let least = Math.max(2, Math.floor(name.length / 3)) + 1;
  for (const each of names) {
    const other = each.toLowerCase();
    // A name of a letter or two is in many that mean something else: "at" in "format".
    const shorter = Math.min(lower.length, other.length);
    if (shorter > 2 && (other.includes(lower) || lower.includes(other)))
      return each;
    const apart = distance(lower, other);
    if (apart < least && apart < shorter) [best, least] = [each, apart];
  }
  return best;
}

/** Levenshtein's distance: the edits from one word to another. */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length];
}

const didYouMean = (name: string, names: readonly string[]) => {
  const near = closest(name, names);
  return near ? ` Did you mean \`${near}\`?` : "";
};

/** Whether a key is given: one given nothing (`null`) is not. */
const isGiven = (given: Record<string, unknown>, key: string) =>
  given[key] !== undefined && given[key] !== null;

/**
 * What is given and read by nothing: an error for each such key, at its place, naming the
 * keys that are taken there, and the one it was likely meant for. Dropped without a word,
 * a key is answered as if it had been read: a region given where no place takes one marked
 * the whole Canvas, and the answer said it held (2026-12-21). `takes` is each key with
 * what it holds, or `""` where its name says enough, and `goes` a sentence for a key known
 * to belong somewhere else ("`region` goes in `at`."), in place of the nearest name. A key
 * given nothing (`null`) is not given.
 */
export function unread(
  given: Record<string, unknown>,
  at: string,
  whose: string,
  takes: Record<string, string>,
  goes?: (key: string) => string | undefined,
): Issue[] {
  const has = (key: string) => isGiven(given, key);
  const names = Object.keys(takes);
  const said = names.map((name) =>
    takes[name] ? `\`${name}\` (${takes[name]})` : `\`${name}\``,
  );
  const listed =
    said.length > 1
      ? `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`
      : said[0];
  return Object.keys(given)
    .filter((key) => has(key) && !names.includes(key))
    .map((key) => {
      const where = goes?.(key);
      return {
        level: "error" as const,
        at: at ? `${at}.${key}` : key,
        says: `${whose} takes ${listed}, and nothing else.${
          where
            ? ` ${where}`
            : didYouMean(
                key,
                names.filter((name) => !has(name)),
              )
        }`,
      };
    });
}

/**
 * Keys that belong somewhere other than where they were given, each with where, as a
 * sentence: what `unread` says of one in place of the nearest name. Another word for a key
 * that is taken there (`bbox` for `region`) needs none, as each is listed with what it
 * holds.
 */
export type Hints = readonly (readonly [RegExp, string])[];

/** What some hints say of a key, if any does. */
export const hinted =
  (hints: Hints) =>
  (key: string): string | undefined =>
    hints.find(([name]) => name.test(key))?.[1];

/** A name's possessive: "The Root's", "Items'". */
const possessive = (name: string) =>
  name.endsWith("s") ? `${name}'` : `${name}'s`;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A prop's value, as its type takes it, or why it cannot be: a word of a list in its own
 * case, `"false"` as `false`, a number or a boolean written as text read as itself.
 */
function valueOf(
  info: PropInfo,
  value: unknown,
): { value: unknown } | { error: string } {
  const { type } = info;
  if (Array.isArray(type)) {
    const words = type as readonly string[];
    if (value === false && words.includes("false")) return { value: false };
    if (typeof value === "string") {
      const word = words.find((each) => each === value.toLowerCase());
      if (word === "false") return { value: false };
      if (word) return { value: word };
    }
    return { error: `is one of ${words.join(", ")}.` };
  }
  if (type === "boolean") {
    if (typeof value === "boolean") return { value };
    if (value === "true" || value === "false")
      return { value: value === "true" };
    return { error: "is true or false." };
  }
  if (type === "number") {
    const number =
      typeof value === "string" && value.trim() ? Number(value) : value;
    if (typeof number !== "number" || !Number.isFinite(number))
      return { error: "is a number." };
    if (info.min !== undefined && number < info.min)
      return { error: `is a number, ${info.min} or more.` };
    return { value: number };
  }
  if (type === "string") {
    if (typeof value === "string") return { value };
    return {
      error: info.default ? `is text, such as "${info.default}".` : "is text.",
    };
  }
  // Data: text (a URL), or JSON.
  if (value === undefined || typeof value === "function")
    return { error: "is text or JSON." };
  return { value };
}

/** What the page's own props may hold. */
function ownProp(name: string, value: unknown): string | undefined {
  if (name === "style")
    return isObject(value) &&
      Object.values(value).every(
        (each) => typeof each === "string" || typeof each === "number",
      )
      ? undefined
      : "is an object of CSS properties, as React writes them: { height: 320 }.";
  return typeof value === "string" ? undefined : "is text.";
}

interface PropsCheck {
  /** Where the props are: `parts[0].props`. */
  at: string;
  /** Whose: `Items`, `The Root`, `Default`. */
  whose: string;
  infos: PropInfo[];
  /** What only code gives it: left out, with a note. */
  codeProps?: string[];
  /** Props of other owners (another template's), and whose they are. */
  elsewhere?: Record<string, string>;
  /** Taken elsewhere in the layout: `iiifContent` is its `resource`. */
  skip?: Record<string, string>;
  /** What else one may be given for, and how a layout says it (`propHints`). */
  hints?: Hints;
  /** A part's place: in a Root or alone, for the props it reads in one place only. */
  inRoot?: boolean;
  issues: Issue[];
}

/**
 * Where a part reads a prop, as its spec's description opens: "Alone: …" or "Inside a
 * root: …"; anywhere, else.
 */
const readWhere = (info: PropInfo) =>
  info.description.match(/^(Alone|Inside a root):/)?.[1];

/** A prop by any name a layout may give it: React's, HTML's attribute, or its `defaultX`. */
const propNamed = (infos: readonly PropInfo[], given: string) =>
  infos.find((each) => each.prop === given) ??
  infos.find((each) => each.attribute === given) ??
  (/^default[A-Z]/.test(given)
    ? infos.find(
        (each) => each.prop === given[7].toLowerCase() + given.slice(8),
      )
    : undefined);

/** Props, checked: each by its React name, an HTML name read as it, its value read. */
function checkProps(props: unknown, check: PropsCheck): Props {
  const { at, whose, infos, issues } = check;
  if (props === undefined) return {};
  if (!isObject(props)) {
    issues.push({ level: "error", at, says: "Props are an object." });
    return {};
  }
  const checked: Props = {};
  for (const [given, value] of Object.entries(props)) {
    const where = `${at}.${given}`;
    if ((OWN_PROPS as readonly string[]).includes(given)) {
      const wrong = ownProp(given, value);
      if (wrong)
        issues.push({
          level: "error",
          at: where,
          says: `\`${given}\` ${wrong}`,
        });
      // A style's names are CSS's as often as React's, and mean the same.
      else
        checked[given] =
          given === "style"
            ? Object.fromEntries(
                Object.entries(value as object).map(([name, each]) => [
                  reactProperty(name),
                  each,
                ]),
              )
            : value;
      continue;
    }
    if (given === "class") {
      issues.push({
        level: "note",
        at: where,
        says: "Read `class` as `className`.",
      });
      checked.className = String(value);
      continue;
    }
    if (check.skip?.[given]) {
      issues.push({ level: "note", at: where, says: check.skip[given] });
      continue;
    }
    if (check.codeProps?.includes(given)) {
      issues.push({
        level: "note",
        at: where,
        says: `Left out \`${given}\`: only code gives it (a function or an object your page builds). Add it to the code by hand.`,
      });
      continue;
    }
    const info = propNamed(infos, given);
    const hint = hinted(check.hints ?? [])(given);
    if (!info) {
      const other = check.elsewhere?.[given];
      issues.push({
        level: "error",
        at: where,
        says: other
          ? `\`${given}\` is ${possessive(other)}: ${whose} does not read it.`
          : `${whose} has no prop \`${given}\`.${
              hint
                ? ` ${hint}`
                : didYouMean(
                    given,
                    infos.map((each) => each.prop),
                  )
            } Its props: ${[...infos.map((each) => each.prop), ...OWN_PROPS].join(", ")}.`,
      });
      continue;
    }
    // React's own name for it, as React's code writes it (`defaultValue`), needs no note.
    if (info.prop !== given && info.react !== given)
      issues.push({
        level: "note",
        at: where,
        says: `Read \`${given}\` as \`${info.prop}\`.`,
      });
    const read =
      info.prop === "annotations"
        ? annotationsRead(value)
        : valueOf(info, value);
    if ("error" in read) {
      issues.push({
        level: "error",
        at: where,
        says: hint ?? `${possessive(whose)} \`${info.prop}\` ${read.error}`,
      });
      continue;
    }
    checked[info.prop] = read.value;
    // A suggestion has "…" where the page's words go (`storyToTell`, and each `given`).
    if (read.value === TO_WRITE)
      issues.push({
        level: "note",
        at: where,
        says: `Its ${info.prop === "manifestId" ? "Manifest's address is" : "words are"} still to write: put ${info.prop === "manifestId" ? "it" : "them"} in place of "${TO_WRITE}".`,
      });
    const only = readWhere(info);
    if (
      check.inRoot !== undefined &&
      only &&
      (only === "Alone") === check.inRoot
    )
      issues.push({
        level: "note",
        at: where,
        says: `${whose} reads \`${info.prop}\` only ${only === "Alone" ? "alone, outside a Root" : "inside a Root"}: here it does nothing.`,
      });
  }
  return checked;
}

/** What `props` holds, as a node's and the Viewer's keys are listed (`unread`). */
const PROPS_HOLD = "`id`, `className`, `style`, and its own";

/**
 * A node's props, or the Viewer's: what its `props` give, and what is given beside them,
 * where an agent writes a `style` or a part's own prop as often as not. Beside, one is
 * read as if it were in `props`, with a note, as it can mean nothing else; given in both,
 * and differing, it is refused. Anything else beside them is read by nothing, and said
 * (`unread`): until 2026-12-21 both were dropped, and the layout said to hold.
 */
function propsGiven(
  node: Record<string, unknown>,
  whose: string,
  takes: Record<string, string>,
  check: PropsCheck,
  hints: Hints = [],
): Props {
  const { at, infos, issues } = check;
  const isProp = (key: string) =>
    (OWN_PROPS as readonly string[]).includes(key) ||
    key === "class" ||
    Boolean(propNamed(infos, key)) ||
    Boolean(check.codeProps?.includes(key)) ||
    Boolean(check.elsewhere?.[key]) ||
    Boolean(check.skip?.[key]);
  const names = Object.keys(takes);
  const isBeside = (key: string) => !names.includes(key) && isProp(key);
  const all = Object.entries(node);
  const beside = Object.fromEntries(
    all.filter(([key]) => isBeside(key) && isGiven(node, key)),
  );
  const rest = Object.fromEntries(all.filter(([key]) => !isBeside(key)));
  issues.push(
    ...unread(rest, at, whose, takes, (key) => {
      const said = hinted(hints)(key);
      if (said || closest(key, names)) return said;
      const near = closest(key, [...infos.map((each) => each.prop), "style"]);
      return near && `Did you mean \`${near}\`, in its \`props\`?`;
    }),
  );
  const props = checkProps(node.props, { ...check, at: `${at}.props` });
  const read = checkProps(beside, check);
  for (const key of Object.keys(beside)) {
    const name =
      key === "class" ? "className" : (propNamed(infos, key)?.prop ?? key);
    // Wrong, or left out: `checkProps` has said so.
    if (!(name in read)) continue;
    const twice =
      name in props &&
      JSON.stringify(props[name]) !== JSON.stringify(read[name]);
    issues.push(
      twice
        ? {
            level: "error",
            at: `${at}.${key}`,
            says: `\`${name}\` is given twice, in \`props\` and beside it, and the two differ: give it once, in \`props\`.`,
          }
        : {
            level: "note",
            at: `${at}.${key}`,
            says: `Read \`${key}\` as one of its props: it goes in \`props\`.`,
          },
    );
  }
  return { ...read, ...props };
}

/**
 * What a part's React code cannot do without, which only a layout can give, as it is in the
 * page's words: an Inset's `label`, its expand button's name and Tip; a Tab's, its name in
 * the Panel; and a Tip's, all it says (WCAG 4.1.2). What else React needs of them, the code
 * gives (`wireInsets`, `write.ts`; `toldApart`). `write.test.ts` holds it to their types.
 */
const NEEDS: Record<string, readonly string[]> = {
  Inset: ["label"],
  Tab: ["label"],
  Tip: ["label"],
};

/** Not given, or given with nothing in it. */
const isBlank = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && !value.trim());

/**
 * A place as a passage's `target` writes it, and as an annotation's does: a Canvas's `id`,
 * a region of it in its own pixels or a time in seconds, or one of the last two alone.
 */
const N = "\\d+(?:\\.\\d+)?";
const WHERE = `(?:xywh=(?:pixel:)?${N}(?:,${N}){3}|t=${N}(?:,${N})?)`;
// A region or a time with no `#` before it would be read as a Canvas's `id`.
const PLACE = new RegExp(
  `^(?!(?:xywh|t)=)[^#\\s]*(?:#${WHERE}(?:&${WHERE})?)?$`,
);
const NOT_A_PLACE =
  "A Passage's `target` is a region, `#xywh=` and its left edge, top edge, width and height in the Canvas's own pixels, as `#xywh=1200,800,900,600`, with the Canvas's `id` before it where it is not the first; or a time in a recording, as `#t=85`.";

/** The Manifest a passage is about, by its address, where a story is of several works. */
const ADDRESS = /^https?:\/\/[^\s"<>]+$/i;
const NOT_A_MANIFEST =
  "A Passage's `manifestId` is the web address of the Manifest it is about, where a story is of several works, as `https://example.org/manifest.json`. With none, it is about the one the passage before it is, and the first about the layout's `resource`.";

const isPart = (node: LayoutNode, name: string): node is PartNode =>
  "part" in node && node.part === name;

/** Some nodes by their names, each as code: "`div`, `Annotations`". */
const named = (nodes: readonly LayoutNode[]) =>
  nodes
    .map((node) => `\`${"part" in node ? node.part : node.element}\``)
    .join(", ");

/**
 * What a layout puts in a part that shows none of it, or only some (`holds`,
 * `catalog.ts`): said, with where it goes, as it was dropped in silence, or shown in one
 * flavor and not the other, until 2026-12-21.
 */
function shownBy(
  holder: PartInfo,
  nodes: LayoutNode[],
  at: string,
  issues: Issue[],
): LayoutNode[] {
  const { name, holds = [] } = holder;
  if (holds === "anything") return nodes;
  if (holds === "one element") return oneElement(nodes, at, issues);
  const loose = nodes.filter(
    (node) => !holds.some((each) => isPart(node, each)),
  );
  if (loose.length)
    issues.push({
      level: "error",
      at,
      says: `A layout puts ${holds.length ? `only a ${holds.join(" or a ")}` : "nothing"} in ${name}: put ${named(loose)} beside it, not in it.`,
    });
  return nodes;
}

/**
 * What a ReadMore takes: one element, the page's own or a part's, which it marks and
 * measures and its button names. Given several, or none, React's throws, and HTML's marks
 * its first alone, though a layout with either was said to hold (2026-12-22).
 *
 * Several go in a `div`, with a note, as a Split's sides go in panes: there is one way to,
 * and it needs no words of the page's. None leaves nothing to put right.
 */
function oneElement(
  nodes: LayoutNode[],
  at: string,
  issues: Issue[],
): LayoutNode[] {
  const say = (level: Issue["level"], found: string) =>
    issues.push({
      level,
      at,
      says: `A ReadMore takes one element${found} Write it so: { "part": "ReadMore", "children": [{ "element": "div", "props": { "style": { "maxHeight": "6em", "overflow": "hidden" } }, "children": [ … ] }] }. Its \`style\` cuts it short, and the button opens it.`,
    });
  if (nodes.length > 1) {
    say("note", `: ${named(nodes)} are now in a \`div\`.`);
    return [{ element: "div", children: nodes }];
  }
  // What was in it did not hold, and that is said already.
  if (!nodes.length && !issues.some((issue) => issue.at.startsWith(at)))
    say("error", ", and has none.");
  return nodes;
}

/**
 * What a part that reads only its own kind of child holds, each where that part reads it:
 * a Panel its Tabs, a Split its SplitPanes and SplitHandles (`inside`, `catalog.ts`). Its
 * page comes out broken where it holds anything else, and said nothing (2026-12-21): a
 * Split gives no width to what is in no pane, so a Body there was a strip as wide as its
 * pager, or nothing; and what a Panel holds in no Tab is loose over its tabs in HTML, and
 * gone in React.
 *
 * A Split is put right, with a note, as there is one way to and it needs no words of the
 * page's: so a layout saved with such a Split, brought back to change, comes out whole. A
 * Panel is not, as each Tab needs a name in the page's words, as an Inset does (`NEEDS`).
 */
function heldBy(
  part: PartInfo,
  nodes: LayoutNode[],
  at: string,
  issues: Issue[],
): LayoutNode[] {
  const holder = part.name;
  const held = catalog().parts.filter((each) => each.inside?.includes(holder));
  if (!held.length) return shownBy(part, nodes, at, issues);
  const reads = (node: LayoutNode) =>
    held.some(({ name }) => isPart(node, name));
  // The page's own elements around them, which keep them from the part that reads them.
  const around = (node: LayoutNode): boolean =>
    "element" in node &&
    (node.children ?? []).some((child) => reads(child) || around(child));
  const between: LayoutNode[] = [];
  const lift = (each: LayoutNode[]): LayoutNode[] =>
    each.flatMap((node) => {
      if (!around(node)) return [node];
      between.push(node);
      return lift(node.children ?? []);
    });
  const lifted = lift(nodes);
  if (between.length)
    issues.push({
      level: "note",
      at,
      says: `Left out ${named(between)}: a ${holder} reads its ${held.map(({ name }) => `${name}s`).join(" and ")} only directly in it, in no element.`,
    });
  const loose = lifted.filter((node) => !reads(node));
  if (holder === "Split") return panesOf(lifted, loose, at, issues);
  if (loose.length)
    issues.push({
      level: "error",
      at,
      says: `A ${holder} shows only its Tabs: put ${named(loose)} in one, { "part": "Tab", "props": { "value": "notes", "label": "Notes" }, "children": [ … ] }, its \`label\` in the page's words, or beside the ${holder}. With no children, it shows the sections the resource has.`,
    });
  return toldApart(lifted, at, issues);
}

/**
 * A Panel's Tabs, each with a `value` of its own, which says which is open. Until
 * 2026-12-30 a layout held with a Tab that had none, whose section React's Panel never
 * opened, and with two of the same, both open at once in either flavor
 * (nulib-ds/clover#540). It is none of the page's words, so one is made from the `label`,
 * with a note. A Tab with no `label` is asked for that first (`NEEDS`).
 */
function toldApart(
  nodes: LayoutNode[],
  at: string,
  issues: Issue[],
): LayoutNode[] {
  const valueOf = (node: LayoutNode) => node.props?.value;
  const taken = new Set(nodes.map(valueOf));
  const met = new Set<unknown>();
  return nodes.map((node) => {
    const label = node.props?.label;
    if (!isPart(node, "Tab") || isBlank(label)) return node;
    const own = valueOf(node);
    if (!isBlank(own) && !met.has(own)) {
      met.add(own);
      return node;
    }
    const words =
      String(label)
        .toLowerCase()
        .match(/[\p{L}\p{M}\p{N}]+/gu)
        ?.join("-") ?? "tab";
    let value = words;
    for (let next = 2; taken.has(value); next++) value = `${words}-${next}`;
    taken.add(value);
    issues.push({
      level: "note",
      at,
      says: `Gave the Tab "${label}" the \`value\` \`${value}\`: a Panel opens each by its \`value\`, so each needs one of its own.`,
    });
    return { ...node, props: { ...node.props, value } };
  });
}

/** A width a style gives that a SplitPane's \`size\` takes: px, rem or %, short of it all. */
function sizeIn({ width, flexBasis, flex }: Record<string, unknown>) {
  for (const each of [width, flexBasis, String(flex).split(" ").pop()]) {
    const [, value, unit] =
      (typeof each === "number" ? `${each}px` : String(each)).match(
        /^([\d.]+)(px|rem|%)$/,
      ) ?? [];
    if (Number(value) > 0 && !(unit === "%" && Number(value) >= 100))
      return value + unit;
  }
  return undefined;
}

/**
 * A node in a pane of its own, any width its style gives it now the pane's: on the node,
 * it would be a share of the pane. One that holds a view takes the width that is left.
 */
function paneAround(node: LayoutNode): PartNode {
  const { style = {}, ...own } = (node.props ?? {}) as {
    style?: Record<string, unknown>;
  };
  const size = sizeIn(style);
  const kept = { ...style };
  if (size) delete kept.width;
  const props = {
    ...own,
    ...(Object.keys(kept).length && { style: kept }),
  };
  return {
    part: "SplitPane",
    ...(holdsView(node)
      ? { props: { min: VIEW_LEAST } }
      : size && { props: { size } }),
    children: [
      { ...node, props: Object.keys(props).length ? props : undefined },
    ],
  };
}

/**
 * What a Split lays out, as it lays it out: each side in a pane, a handle between two,
 * and one pane left with no size, to take the width that is left. \`loose\` is what was in
 * no pane.
 */
function panesOf(
  nodes: LayoutNode[],
  loose: LayoutNode[],
  at: string,
  issues: Issue[],
): LayoutNode[] {
  const note = (says: string) => issues.push({ level: "note", at, says });
  const isPane = (node: LayoutNode) => isPart(node, "SplitPane");
  let row = nodes.map((node) =>
    loose.includes(node) ? paneAround(node) : node,
  );
  if (loose.length) {
    // Beside a view, what has no width of its own takes the share the engine gives it.
    const [view, side] = [...row]
      .filter(isPane)
      .sort((a, b) => Number(holdsView(b)) - Number(holdsView(a)));
    if (
      row.filter(isPane).length === 2 &&
      holdsView(view) &&
      !holdsView(side) &&
      view.props?.size === undefined &&
      side.props === undefined
    )
      row = row.map((node) =>
        node === side ? { ...node, props: { ...SIDE_SHARE } } : node,
      );
    if (row.every(isPane))
      row = row.flatMap((node, index) =>
        index ? [{ part: "SplitHandle" }, node] : [node],
      );
    note(
      `A Split gives a width only to its SplitPanes: ${named(loose)}, in none, ${loose.length > 1 ? "are now each" : "is now"} in one. Write a Split so, a SplitHandle between two panes, a \`size\` on one and the other left to take the rest: ${splitWritten(" … ", " … ")}`,
    );
  }
  // A handle at the row's edge divides nothing, and its Tip has the page scroll sideways.
  const divides = (node: LayoutNode, index: number) =>
    isPane(node) ||
    (row.slice(0, index).some(isPane) && row.slice(index).some(isPane));
  if (!row.every(divides)) {
    row = row.filter(divides);
    note("Left out a SplitHandle with no SplitPane on each side of it.");
  }
  // Each sized, they seldom fit: 60% and 40%, with a handle, are more than the row, and
  // the Split then puts one away, over the others, at every width.
  const panes = row.filter(
    (node) => isPane(node) && node.props?.float !== "always",
  );
  if (
    panes.length > 1 &&
    panes.every((node) => node.props?.size !== undefined)
  ) {
    const rest = panes.find(holdsView) ?? panes[0];
    const { size, ...props } = rest.props!;
    row = row.map((node) =>
      node === rest
        ? ({
            part: "SplitPane",
            ...(Object.keys(props).length && { props }),
            ...(rest.children && { children: rest.children }),
          } as PartNode)
        : node,
    );
    note(
      `Left out the \`size\` (${size}) of the SplitPane that holds ${named(rest.children ?? []) || "nothing"}: one pane of a Split has none, and takes the width that is left. With every pane sized, one is put away where they do not fit.`,
    );
  }
  return row;
}

/** A part's or an element's children, each checked in turn. */
function checkNodes(
  nodes: unknown,
  at: string,
  inRoot: boolean,
  parent: string | undefined,
  issues: Issue[],
): LayoutNode[] {
  if (nodes === undefined) return [];
  if (!Array.isArray(nodes)) {
    issues.push({
      level: "error",
      at,
      says: `Children are a list of nodes.${typeof nodes === "string" ? ` ${OWN_WORDS}` : ""}`,
    });
    return [];
  }
  return nodes.flatMap((node, index) => {
    const here = `${at}[${index}]`;
    const checked = checkNode(node, here, inRoot, parent, issues);
    return checked ? [checked] : [];
  });
}

/** A CSS property, given where a node or the Viewer has its keys. */
const CSS_HINT: Hints[number] = [
  /^((min|max)-?)?(width|height)$|^(margin|padding|background|color|colour|gap|display|flex|grid|position|align|justify|border|overflow|font)/i,
  'CSS goes in `style`, in its `props`: { "style": { "width": "50%" } }.',
];

/**
 * How a layout says words of the page's own, however they were given: as text among its
 * nodes, or in an element that is there to hold some (2026-12-22: a model that gave a
 * paragraph as a `p` was told what elements a layout has, and never where its words go).
 */
const OWN_WORDS =
  'Words of the page\'s own go in a part: a title in a Label, { "part": "Label", "props": { "label": "…", "as": "h1" } }, and a sentence in a Value, { "part": "Value", "props": { "value": "…" } }.';

/** The elements a page writes words in. */
const FOR_WORDS =
  /^(p|h[1-6]|span|figcaption|blockquote|q|cite|small|strong|em|b|i|li|dt|dd|a|time|text)$/;

/** The prop a part takes words of the page's own in, in place of the resource's. */
const ownWordsOf = (part: PartInfo) =>
  part.props.find(
    ({ prop, type }) =>
      type === "data" &&
      (prop === "value" || (part.name === "Label" && prop === "label")),
  )?.prop;

/**
 * Props a part is given for what it takes by another name, or in it (2026-12-22): its own
 * words, as a Label's are its `label` where every other part's are its `value`; and a
 * Passage's place, however a preview's annotations or a viewer's own code would say it.
 */
const propHints = (part: PartInfo): Hints => {
  const words = ownWordsOf(part);
  return [
    ...(part.name === "Passage"
      ? ([
          [
            /^(target|region|xywh|t|time|canvas|canvasId|selector|place|focus)$/,
            NOT_A_PLACE,
          ],
          [
            /^(manifest|manifestId|resource|iiifContent|iiif-content|collection|work|source)$/,
            NOT_A_MANIFEST,
          ],
          [
            /^(title|heading|label|value|text|words|content|body|html|markdown)$/,
            `Its words go in it, as its \`children\`. ${OWN_WORDS}`,
          ],
        ] as Hints)
      : []),
    ...(words
      ? ([
          [
            /^(title|heading|label|value|text|words|content|html|markdown)$/,
            `Words of the page's own are its \`${words}\`.`,
          ],
        ] as Hints)
      : []),
  ];
};

/** Keys a node is given for what a layout writes another way. */
const NODE_HINTS: Hints = [
  CSS_HINT,
  [/^(text|content|html|markdown|words)$/i, OWN_WORDS],
];

function checkNode(
  node: unknown,
  at: string,
  inRoot: boolean,
  parent: string | undefined,
  issues: Issue[],
): LayoutNode | undefined {
  if (!isObject(node)) {
    issues.push({
      level: "error",
      at,
      says: `A node is an object: { "part": "Body" } or { "element": "aside", "children": […] }.${typeof node === "string" ? ` ${OWN_WORDS}` : ""}`,
    });
    return undefined;
  }
  if (isGiven(node, "part") && isGiven(node, "element")) {
    issues.push({
      level: "error",
      at,
      says: 'A node is a part or an element, not both: put the part in the element, { "element": "aside", "children": [{ "part": "Items" }] }.',
    });
    return undefined;
  }
  if (typeof node.element === "string") {
    const element = node.element.toLowerCase() as ElementName;
    if (!ELEMENTS.includes(element)) {
      issues.push({
        level: "error",
        at: `${at}.element`,
        says: `A layout's own elements are ${ELEMENTS.join(", ")}.${FOR_WORDS.test(element) ? ` ${OWN_WORDS}` : didYouMean(node.element, ELEMENTS)}`,
      });
      return undefined;
    }
    const props = propsGiven(
      node,
      "An element",
      {
        element: "",
        props: "`id`, `className` and `style`",
        children: "",
      },
      {
        at,
        whose: `${/^[aeiou]/.test(element) ? "An" : "A"} \`${element}\``,
        infos: [],
        issues,
      },
      NODE_HINTS,
    );
    const children = checkNodes(
      node.children,
      `${at}.children`,
      inRoot,
      parent,
      issues,
    );
    return {
      element,
      ...(Object.keys(props).length && { props }),
      ...(children.length && { children }),
    };
  }
  if (typeof node.part !== "string") {
    issues.push({
      level: "error",
      at,
      says: 'A node names a part ("part": "Body") or an element ("element": "aside").',
    });
    return undefined;
  }
  const part = findPart(node.part);
  if (!part) {
    issues.push({
      level: "error",
      at: `${at}.part`,
      says: `Clover has no part \`${node.part}\`.${didYouMean(
        node.part,
        catalog().parts.map((each) => each.name),
      )}`,
    });
    return undefined;
  }
  if (part.needsRoot && !inRoot)
    issues.push({
      level: "error",
      at,
      says: `${part.name} draws nothing outside a Root: place it in one (leave out \`root: false\`).`,
    });
  if (part.inside && !(parent && part.inside.includes(parent)))
    issues.push({
      level: "error",
      at,
      says: `${part.name} sits in ${part.inside.join(" or ")}, which reads it.`,
    });
  const props = propsGiven(
    node,
    "A part",
    { part: "", props: PROPS_HOLD, children: "" },
    {
      at,
      whose: part.name,
      infos: part.props,
      codeProps: part.codeProps,
      hints: propHints(part),
      inRoot,
      issues,
    },
    NODE_HINTS,
  );
  // One that shows a property of the Manifest's reads it from a Root, or is given it.
  const value = ownWordsOf(part);
  if (value && !inRoot && props[value] === undefined)
    issues.push({
      level: "error",
      at,
      says: `${part.name} has nothing to show with no Root to read it from: give it \`${value}\`, or leave out \`root: false\`.`,
    });
  // As it was given: one of the wrong kind is not in `props`, and is said already.
  const given: Record<string, unknown> = { ...node, ...(node.props as object) };
  for (const need of NEEDS[part.name] ?? [])
    if (isBlank(given[need]))
      issues.push({
        level: "error",
        at: `${at}.props`,
        says: `${part.name} needs \`${need}\`: ${
          part.props.find((each) => each.prop === need)?.description ?? ""
        }`.trim(),
      });
  if (
    part.name === "Passage" &&
    props.target !== undefined &&
    !PLACE.test(String(props.target).trim())
  )
    issues.push({
      level: "error",
      at: `${at}.props.target`,
      says: NOT_A_PLACE,
    });
  if (
    part.name === "Passage" &&
    props.manifestId !== undefined &&
    props.manifestId !== TO_WRITE &&
    !ADDRESS.test(String(props.manifestId).trim())
  )
    issues.push({
      level: "error",
      at: `${at}.props.manifestId`,
      says: NOT_A_MANIFEST,
    });
  const children = heldBy(
    part,
    checkNodes(node.children, `${at}.children`, inRoot, part.name, issues),
    `${at}.children`,
    issues,
  );
  // What was given it did not hold, and that is said already.
  if (
    part.name === "Passage" &&
    !children.length &&
    !issues.some((each) => each.level === "error" && each.at.startsWith(at))
  )
    issues.push({
      level: "error",
      at,
      says: `A Passage is the words read as the view goes to its place, and has none. ${OWN_WORDS}`,
    });
  return {
    part: part.name,
    ...(Object.keys(props).length && { props }),
    ...(children.length && { children }),
  };
}

export interface Checked {
  /** The layout as it was read: names and values as Clover's code writes them. */
  layout?: Layout;
  issues: Issue[];
  ok: boolean;
}

const RESOURCE_NOTE =
  "Read `iiifContent` as the layout's `resource`, which the code writes there.";

/**
 * A resource as a layout holds it, as text: an address or a content state as given, or
 * the resource itself, given whole as JSON (`wholeOf`), an object or its text, held as
 * JSON's text on one line, which the code writes (`write.ts`) and Clover reads as it
 * reads a content state's.
 */
const resourceText = (value: unknown): string | undefined => {
  if (isObject(value)) return JSON.stringify(value);
  if (typeof value !== "string") return undefined;
  // Its JSON's text, as one line, however it was laid out.
  const whole = wholeOf(value);
  return whole ? JSON.stringify(whole) : value.trim() || undefined;
};

/**
 * A resource as a layout holds it (`resourceText`), or what is wrong with it. Annotations
 * given whole are read as a Root's are (`annotationsRead`): an export of a few on a work
 * has the page of them as its `resource`, and one a model added there in words Clover does
 * not read was published, and never shown (2027-01-01). One by itself is read the same way,
 * and in a layout (`paged`) is a page of one, so that it has a file to be shared from.
 */
export const resourceRead = (
  value: unknown,
  paged = false,
): { text?: string } | { error: string } => {
  const text = resourceText(value);
  const json = text ? jsonOf(text) : undefined;
  const alone = annotationRead(json);
  if (alone && !paged) return { text: JSON.stringify(alone) };
  const page = alone ? { type: "AnnotationPage", items: [alone] } : json;
  if (!isAnnotations(page)) return { text };
  const read = annotationsRead(page);
  return "error" in read ? read : { text: resourceText(read.value) };
};

/**
 * What is said of a resource given whole: that it is none Clover opens, where it is not,
 * and of one whose Canvases have nothing to show. A model that makes one of several works'
 * Canvases often names them, by `id` alone, as if Clover read each from where it was
 * published, and what came was an empty box (2026-12-23). A Canvas may be blank on purpose,
 * for a page that is lost, so that is a note, never an error.
 */
const wholeNotes = ({ resource, resources }: Layout): Issue[] =>
  (resources ?? [resource]).flatMap((each, index): Issue[] => {
    const whole = wholeOf(each);
    const structure = whole && structureOf(whole);
    const at = resources ? `resources[${index}]` : "resource";
    if (whole && !structure)
      return [
        {
          level: "error",
          at,
          says: `The JSON given is not a IIIF resource Clover opens: ${CLOVER_OPENS}.`,
        },
      ];
    const says = structure && unpainted(structure);
    return says ? [{ level: "note", at, says }] : [];
  });

const unpainted = ({
  unpainted,
  containers,
}: Structure): string | undefined => {
  if (!unpainted || !containers) return undefined;
  const all = unpainted === containers.Canvas;
  return `${
    all
      ? containers.Canvas === 1
        ? "Its Canvas has nothing painted on it, so it shows"
        : `None of its ${containers.Canvas} Canvases has anything painted on it, so each shows`
      : `${unpainted} of its ${containers.Canvas} Canvases ${unpainted === 1 ? "has nothing painted on it, so it shows" : "have nothing painted on them, so each shows"}`
  } empty. A Canvas named by its \`id\` is not read from where it was published: give it whole, with its \`items\`, the AnnotationPage whose \`painting\` Annotation holds its picture.`;
};

/** What a look is asked for by, as a layout's schema and a preview's say it. */
export const STYLING_SCHEMA = {
  theme: {
    enum: ["light", "dark"],
    description:
      "Left out, a page is light, or as its `background` is, and a conversation the host's.",
  },
  accent: {
    type: "string",
    description:
      "What is chosen or linked, and titles where no ground or text is given: a hex, worn at a step of it where contrast needs one.",
  },
  background: {
    type: "string",
    description: "The page's own ground, as a site has it: a hex.",
  },
  text: { type: "string", description: "Its text's color: a hex." },
  font: {
    type: "string",
    description:
      "Families, as CSS lists them: an open one (EB Garamond, Inter) is loaded, another shows where a computer has it.",
  },
  titleFont: {
    type: "string",
    description: "The titles' own, where they have one.",
  },
} as const;

/** What a layout takes at its top, as its schema lists it (`layoutSchema`). */
export const LAYOUT_TAKES: Record<string, string> = {
  resource: "",
  resources: "",
  title: "",
  context: "",
  viewer: "",
  root: "",
  styling: "",
  parts: "",
};

/** Keys given at a layout's top for what sits further in. */
const LAYOUT_HINTS: Hints = [
  [
    /^template$/i,
    'It goes in `viewer`: { "viewer": { "template": "Document" } }.',
  ],
  [
    /^(theme|look|palette|colou?rs?|accent|background|text|(title|heading)?[_-]?fonts?)$/i,
    'A look goes in `styling`: { "accent": "#4e2a84", "font": "Georgia, serif" }.',
  ],
  [
    /^annotations$/i,
    "As an AnnotationPage, they go in `root`, or in the Viewer's `props`. In a conversation, clover_preview_layout makes one of them, and the `layout` it answers with holds it.",
  ],
];

/**
 * Where a key given at a layout's top goes, for those known to go somewhere in it: the
 * hints', or, a prop of the Root's or of the Viewer's, whichever the layout has.
 */
export function goesInLayout(input: Record<string, unknown>) {
  const { root, viewer, templates } = catalog();
  const [infos, goes] = isGiven(input, "viewer")
    ? [
        [...viewer, ...templates.flatMap((each) => each.props)],
        "It is the Viewer's: it goes in `viewer`, in its `props`.",
      ]
    : [root, "It is the Root's: it goes in `root`."];
  return (key: string) =>
    hinted(LAYOUT_HINTS)(key) ??
    ((OWN_PROPS as readonly string[]).includes(key) || propNamed(infos, key)
      ? goes
      : undefined);
}

/**
 * What a layout is told of a `title`, which `clover-layout.json` has for the page an
 * export writes (`export.ts`), where what reads it writes no page.
 */
export const TITLE_NOTE =
  "`title` is the title of the page an export writes, and nothing here shows it: a Label shows the resource's. Over several `resources`, it is their heading.";

/** What a layout's code is told of its `site`, where its files go and its code does not. */
export const SITE_NOTE =
  "`site` is where an export's files go: this code is written the same without it.";

/** Said of `context` with one resource. */
export const CONTEXT_NOTE =
  "Left out `context`: it is a line about each of several `resources`, side by side. For one, say it in a Value, or in annotations.";

/** Text, or a language map with some in it, as it was given: else nothing. */
const saidOf = (value: unknown): Said | undefined => {
  if (typeof value === "string") return value.trim() || undefined;
  if (!isObject(value)) return undefined;
  const words = Object.entries(value).flatMap(([language, given]) => {
    const texts = (Array.isArray(given) ? given : [given]).filter(
      (each): each is string => typeof each === "string" && !!each.trim(),
    );
    return texts.length ? [[language, texts] as const] : [];
  });
  return words.length ? Object.fromEntries(words) : undefined;
};

/**
 * The numbers an export has given, by each file's address, as `clover-layout.json` keeps
 * them: read as that has them, or said, as with one left out a number that someone cited
 * would go to another.
 */
const isNumber = (value: unknown, least = 1): value is number =>
  Number.isInteger(value) && (value as number) >= least;
const isSeveral = (value: unknown): value is Several =>
  isNumber(value) ||
  (Array.isArray(value) &&
    value.length === 2 &&
    isNumber(value[0]) &&
    isNumber(value[1], value[0]));
const isFlag = (value: unknown) =>
  value === undefined || typeof value === "boolean";
const isNumbers = (value: unknown): value is Record<string, Numbers> =>
  isObject(value) &&
  Object.entries(value).every(
    ([file, kept]) =>
      isWebAddress(file) &&
      (isNumber(kept, 0) ||
        (isObject(kept) &&
          isNumber(kept.last, 0) &&
          isFlag(kept.off) &&
          isFlag(kept.away) &&
          (kept.without === undefined ||
            (Array.isArray(kept.without) && kept.without.every(isSeveral))))),
  );
const NOT_NUMBERS =
  "`numbered` is what clover-layout.json keeps for the next export: each file of annotations by its address, with the last number given in it, any it is without, and whether the page goes without it, or has gone to another place. Give it as it is there, or leave it out.";

/** Whether a layout is given something there: not `null`, nor an empty list or object. */
const holdsSome = (value: unknown) =>
  value !== undefined &&
  value !== null &&
  !(typeof value === "object" && !Object.keys(value).length);

/**
 * What the engine gave every layout's Root before it spaced its parts by how related they
 * are (4.16.6 and earlier), as a `clover-layout.json` kept since then has it. A space a
 * layout sets is its own, so this one holds, and is said, with how to have the others.
 */
const EVEN: Readonly<Record<string, unknown>> = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--clover-space-m)",
};
const evenNotes = (layout: Layout): Issue[] => {
  const style = "parts" in layout && layout.root && layout.root.style;
  if (!style || typeof style !== "object" || Array.isArray(style)) return [];
  const set = Object.entries(style);
  return set.length === Object.keys(EVEN).length &&
    set.every(([name, value]) => EVEN[name] === value)
    ? [
        {
          level: "note",
          at: "root.style",
          says: "This even `gap` is what earlier versions of Clover gave every layout, and it holds: each part is as far from the next. Leave `root.style` out, and Clover spaces them itself, closer where two belong together.",
        },
      ]
    : [];
};

/**
 * A layout, checked against Clover's parts, props and templates, and read as its code is.
 * What is given in it that nothing reads is an error at its place (`unread`), so none of
 * it is ever answered as if it had been read. `goes` says where a key given at its top
 * goes, for a tool that takes more beside a layout, and `beside` that what it shows is
 * given there.
 */
export function checkLayout(
  input: unknown,
  goes?: (key: string) => string | undefined,
  beside = false,
): Checked {
  const issues: Issue[] = [];
  const done = (given?: Layout): Checked => {
    // Its own words last, once the rest of it is read.
    const { layout, notes } = given
      ? wordsRead(given)
      : { layout: undefined, notes: [] };
    // The page a layout shows, and the same one put right beside it, are two of one.
    const twice =
      layout &&
      givenTwice([
        layout.resource,
        ...(layout.resources ?? []),
        ...annotationsGiven(layout),
      ]);
    if (twice)
      issues.push({
        level: "error",
        at: "resource",
        says: `The layout ${TWICE(twice)}`,
      });
    if (layout)
      issues.push(
        ...evenNotes(layout),
        // A list held to a row's height scrolls in it, and the view stays in sight.
        ...listNotes(inRoom(layout)),
        ...roomNotes(layout),
        ...titleNotes(layout),
        ...storyNotes(layout),
        ...wholeNotes(layout),
        ...notes,
        ...colorNotes(layout),
      );
    return {
      ...(layout && { layout }),
      issues,
      ok: !issues.some((issue) => issue.level === "error"),
    };
  };
  if (!isObject(input)) {
    issues.push({ level: "error", at: "", says: "A layout is an object." });
    return done();
  }
  // These are an export's, and no part of what is shown: taken, and never listed.
  const { site, numbered, ...read } = input;
  const { title } = read;
  const inLayout = goesInLayout(input);
  issues.push(
    ...unread(
      read,
      "",
      "A layout",
      LAYOUT_TAKES,
      (key) => goes?.(key) ?? inLayout(key),
    ),
  );
  if (holdsSome(numbered) && !isNumbers(numbered))
    issues.push({ level: "error", at: "numbered", says: NOT_NUMBERS });
  /** One resource, as the layout holds it: what is wrong with annotations given so is said. */
  const held = (value: unknown, at: string) => {
    const read = resourceRead(value, true);
    if (!("error" in read)) return read.text;
    issues.push({ level: "error", at, says: `The resource ${read.error}` });
    return resourceText(value);
  };
  let resource = held(input.resource, "resource");
  if (input.resource !== undefined && !resource)
    issues.push({
      level: "error",
      at: "resource",
      says: "The resource is an address or a content state, as text, or the resource itself, as JSON.",
    });
  // Resources to compare, side by side: two to four, in place of the one.
  let resources: string[] | undefined;
  if (input.resources !== undefined) {
    const given = Array.isArray(input.resources)
      ? input.resources.map(
          (each, index) => held(each, `resources[${index}]`) ?? "",
        )
      : undefined;
    if (!given || given.some((each) => !each))
      issues.push({
        level: "error",
        at: "resources",
        says: "Resources are a list, each an address or a content state, as text, or the resource itself, as JSON: two to four, shown side by side.",
      });
    else if (given.length > MOST_BESIDE)
      issues.push({
        level: "error",
        at: "resources",
        says: `Side by side holds ${MOST_BESIDE} resources at most: each loads and draws apart.`,
      });
    else if (given.length === 1) {
      issues.push({
        level: "note",
        at: "resources",
        says: "Read the one resource in `resources` as the layout's `resource`.",
      });
      resource ??= given[0];
    } else if (given.length) {
      if (resource)
        issues.push({
          level: "note",
          at: "resource",
          says: "Left out `resource`: `resources` takes its place.",
        });
      resources = given;
      resource = undefined;
    }
  }
  // What several are together, and a line about each.
  const words: Pick<Layout, "title" | "context"> = {};
  if (title !== undefined && title !== null) {
    const said = saidOf(title);
    if (!resources)
      issues.push({ level: "note", at: "title", says: TITLE_NOTE });
    else if (said) words.title = said;
    else
      issues.push({
        level: "error",
        at: "title",
        says: "`title` says what the resources are together, as text, or as a language map where its language is to be known.",
      });
  }
  if (isGiven(input, "context")) {
    const lines = Array.isArray(input.context)
      ? input.context.map((each) =>
          each === null || each === "" ? null : saidOf(each),
        )
      : undefined;
    if (!lines || lines.includes(undefined))
      issues.push({
        level: "error",
        at: "context",
        says: "`context` is a list, a line of text about each of `resources`, in their order: who made it, when, and why it is here.",
      });
    else if (!resources)
      issues.push({ level: "note", at: "context", says: CONTEXT_NOTE });
    else {
      if (lines.length > resources.length)
        issues.push({
          level: "note",
          at: "context",
          says: `Left out ${lines.length - resources.length} of the lines in \`context\`: there are ${resources.length} resources.`,
        });
      words.context = (lines as (Said | null)[]).slice(0, resources.length);
    }
  }
  // A look asked for, held to WCAG's contrast as a conversation's is.
  let styling: Layout["styling"];
  if (isGiven(input, "styling")) {
    const worn = restyle(input.styling, (at, says) =>
      issues.push({ level: "error", at, says }),
    );
    for (const says of worn.onPage)
      issues.push({ level: "note", at: "styling", says });
    if (worn.styling) styling = input.styling as Record<string, unknown>;
  }
  // What the layout shows, as its code reads it: the several, else the one, and its look.
  const shown = () => ({
    ...(typeof site === "string" && site.trim() && { site }),
    ...(isNumbers(numbered) && { numbered }),
    ...(resources ? { resources, ...words } : resource && { resource }),
    ...(styling && { styling }),
  });
  const {
    parts: allParts,
    root,
    rootCodeProps,
    viewer,
    viewerCodeProps,
    templates,
  } = catalog();

  if (isGiven(input, "viewer")) {
    const beside = ["parts", "root"].find((key) => holdsSome(input[key]));
    if (beside)
      issues.push({
        level: "error",
        at: beside,
        says: "A layout is the Viewer (`viewer`), which takes its props in `props`, or parts of your own in a Root (`parts`, `root`), never both: leave one out.",
      });
    const given = input.viewer;
    if (!isObject(given)) {
      issues.push({
        level: "error",
        at: "viewer",
        says: 'The Viewer is an object: { "template": "Document" }.',
      });
      return done();
    }
    const named = isGiven(given, "template") ? given.template : "Default";
    const template = typeof named === "string" && findTemplate(named);
    if (!template) {
      issues.push({
        level: "error",
        at: "viewer.template",
        says: `The templates are ${templates.map((each) => each.name).join(", ")}.${didYouMean(
          String(named),
          templates.map((each) => each.name),
        )}`,
      });
      return done();
    }
    const elsewhere: Record<string, string> = {};
    for (const other of templates)
      for (const prop of other.props)
        if (!template.props.includes(prop))
          elsewhere[prop.prop] ??= templates
            .filter((each) => each.props.includes(prop))
            .map((each) => each.name)
            .join(" and ");
    const props = propsGiven(
      given,
      "The Viewer",
      { template: "", props: PROPS_HOLD },
      {
        at: "viewer",
        whose: template.name === "Default" ? "The Viewer" : template.name,
        infos: [...viewer, ...template.props],
        codeProps: viewerCodeProps.filter((prop) => prop !== "iiifContent"),
        elsewhere,
        skip: {
          iiifContent: RESOURCE_NOTE,
          template: "The template is `viewer.template`.",
        },
        issues,
      },
      [CSS_HINT],
    );
    const iiifContent = held(
      (isObject(given.props) ? given.props.iiifContent : undefined) ??
        given.iiifContent,
      "resource",
    );
    if (!resource && !resources && iiifContent) resource = iiifContent;
    return done({
      ...shown(),
      viewer: {
        ...(template.name !== "Default" && { template: template.name }),
        ...(Object.keys(props).length && { props }),
      },
    });
  }

  if (!Array.isArray(input.parts)) {
    issues.push({
      level: "error",
      at: "",
      says: 'Give `parts`, a layout of your own ({ "parts": [{ "part": "Body" }] }), or `viewer`, the Viewer in a template ({ "viewer": { "template": "Document" } }).',
    });
    return done();
  }
  const alone = input.root === false;
  const rootProps = alone
    ? {}
    : checkProps(input.root, {
        at: "root",
        whose: "The Root",
        infos: root,
        codeProps: rootCodeProps.filter((prop) => prop !== "iiifContent"),
        skip: { iiifContent: RESOURCE_NOTE },
        issues,
      });
  const iiifContent = isObject(input.root)
    ? held(input.root.iiifContent, "resource")
    : undefined;
  if (!resource && !resources && iiifContent) resource = iiifContent;
  const parts = checkNodes(input.parts, "parts", !alone, undefined, issues);
  if (!parts.length && !issues.length)
    issues.push({
      level: "error",
      at: "parts",
      says: `Name a part or more: ${allParts.map((each) => each.name).join(", ")}.`,
    });
  // A story whose passages say what each is about needs no more to open: on the first.
  const work = !resource && !resources && !beside && !alone && firstWork(parts);
  if (work) {
    resource = work;
    issues.push({
      level: "note",
      at: "resource",
      says: `It opens on the first work its passages name, ${work}. Give a \`resource\` to open it on another.`,
    });
  }
  // In Roots side by side, each is titled: the Viewer titles itself.
  if (resources && !alone && parts.length && !titled(parts))
    issues.push({ level: "note", at: "resources", says: TITLE_EACH });
  // A toggle shows and hides a part of the layout, which React's code holds as state.
  const toggled = new Set(toggledIds(parts));
  const toggles = (nodes: readonly LayoutNode[], at: string): void =>
    nodes.forEach((node, index) => {
      const here = `${at}[${index}]`;
      if (
        "part" in node &&
        node.part === "PanelToggle" &&
        !toggled.has(String(node.props?.controls))
      )
        issues.push({
          level: "note",
          at: `${here}.props.controls`,
          says: CONTROLS_NOTE,
        });
      toggles(node.children ?? [], `${here}.children`);
    });
  toggles(parts, "parts");
  return done({
    ...shown(),
    ...(alone
      ? { root: false as const }
      : Object.keys(rootProps).length && { root: rootProps }),
    parts,
  });
}

/**
 * The layout's JSON Schema, for a tool's input: the names it may use, from the catalog;
 * the props it checks itself, saying what is wrong with the fix.
 */
export function layoutSchema() {
  const { parts, templates } = catalog();
  const props = {
    type: "object",
    description:
      "Props by React's names (headingLevel), plain or JSON; id, className and style on any. Spaces and type are set: a style is for what is not.",
  };
  return {
    type: "object",
    properties: {
      resource: {
        type: ["string", "object"],
        description:
          "What to show: a IIIF Manifest, Collection or Canvas by its address, a content state, or the resource itself, as JSON.",
      },
      resources: {
        type: "array",
        items: { type: ["string", "object"] },
        description:
          "To compare: two to four in place of resource, each as resource takes one, shown in a Root or Viewer of its own, side by side.",
      },
      title: {
        type: ["string", "object"],
        description:
          'What several resources are together, the heading over them: "Homer\'s women by the sea".',
      },
      context: {
        type: "array",
        items: { type: ["string", "object"] },
        description:
          "A line about each of `resources`, in order, shown under it: who made it, when, and why it is here.",
      },
      viewer: {
        type: "object",
        description:
          'The Viewer, ready-made in a template: { "template": "Document", "props": { … } }. Give this, or parts.',
        properties: {
          template: { enum: templates.map((each) => each.name) },
          props,
        },
      },
      root: {
        description:
          "The Root's props; false for parts drawn alone, with no Root (Canvas, Timeline, Scene, Pdf, Map, Value).",
        oneOf: [props, { const: false }],
      },
      styling: {
        type: "object",
        description:
          'Its look, only where asked for or suggested: { "accent": "#4e2a84", "font": "EB Garamond, serif" }. Each pair of colors is held to WCAG.',
        properties: STYLING_SCHEMA,
      },
      parts: {
        type: "array",
        description:
          'A layout of your own, in a Root: nodes, each { "part": "Body" } or { "element": "aside", "children": [ … ] }. Panel holds Tabs, Split SplitPanes.',
        items: { $ref: "#/$defs/node" },
      },
    },
    $defs: {
      node: {
        type: "object",
        properties: {
          part: { enum: parts.map((each) => each.name) },
          element: { enum: [...ELEMENTS] },
          props,
          children: { type: "array", items: { $ref: "#/$defs/node" } },
        },
      },
    },
  };
}
