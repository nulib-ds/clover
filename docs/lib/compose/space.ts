import {
  BOX_MOST,
  SIDE_SHARE,
  VIEW_LEAST,
  holdsPageText,
} from "docs/lib/compose/arrange";
import { cloverReads, hasGround } from "docs/lib/compose/contrast";
import {
  type ComposedLayout,
  type Layout,
  type LayoutNode,
  type PartNode,
  type Props,
  isViewer,
  toggledIds,
} from "docs/lib/compose/layout";

import {
  KINDS,
  type Kind,
  LEAST,
  LISTS,
  READ,
  type Style,
  WIDTH,
  adding,
  classed,
  classes,
  hasHeight,
  heldBy,
  holdsView,
  isNothing,
  isPart,
  isPartly,
  isRoomy,
  marginsOf,
  named,
  once,
  read,
  relatedOf,
  scrolls,
  sets,
  styleOf,
  readUnder,
} from "docs/lib/compose/nodes";
import { boxFor, withRoom } from "docs/lib/compose/room";

import {
  CENTERED_CLASS,
  HELD_CLASS,
  HELD_WORDS_CLASS,
  GROUP_CLASS,
  LAYOUT_CLASS,
  LINKS_CLASS,
  STORY_CLASS,
  MARKED_RULES,
  ONE_COLOR_CLASS,
  UNDER_CLASS,
  UNDER_BOX_CLASS,
  UNDER_INSET_CLASS,
} from "../../../packages/clover/mcp/src/sheet";

/**
 * How a layout of parts is spaced (Mat, 2026-12-18: "we need to respect the golden ratio
 * spacing using in document and default templates unless explictly told not to. this
 * should just be a skill that clover mcp utlizes by default when composing."): as
 * Clover's templates space theirs, on Clover's scale (`src/styles/scale.css`, and
 * Styling's "Which space goes where": a region keeps `--clover-inset` between its edge
 * and its components, which are `m` apart), by itself, in every layout the engine
 * arranges (`fit.ts`, `suggest.ts`), writes (`write.ts`) and previews (`preview.ts`).
 * Each space is written into the layout as Clover's own property, never a figure, so the
 * code saved is spaced as the conversation shows it, and follows a page that sets them:
 *
 *   - Neighbors are as far apart as they are related (`between`): the closer two things
 *     belong together, the smaller the space (DESIGN.md §3). A title and its summary are
 *     `s` apart, the view and what moves it nearer still, a caption `m` from what it
 *     names, as a title is from its facts, and the layout's regions `l`. Neighbors nearer
 *     than their region is from
 *     the next go in a `div` of their own (`grouped`), so what belongs together is seen
 *     to, and the code says it too (Mat, 2026-12-22: "there should be obvious hierarchy
 *     and relationships between components. use spacing to suggest this as golden ratio
 *     spacing in clover does."; until then everything was `m` from everything). The
 *     group is a box, never a margin: `<clover-label>` draws none of its own.
 *   - The view leads: what sits in a pane beside it takes the golden share of the width
 *     (`golden`), where no pane says its size.
 *   - What sits in a pane beside another keeps the region's inset from it, on that side,
 *     as Default's Panel does from its Body: clear of the area to grab that the bar
 *     between them reaches into (`Split.css`), so no control there lies under it (WCAG
 *     2.5.8). The Body, and what it draws with, runs to the bar, as it does in Default.
 *     A Panel keeps its own inset, and what sits with it in its pane takes the same at
 *     its sides, so their edges meet.
 *   - The page's own elements space their parts as the Root does. A box that scrolls or
 *     is held to a height, whose parts a column would shrink to fit it, one a
 *     `PanelToggle` shows and hides, which a `display` of its own would keep shown, and a
 *     pane space theirs in a `div` inside them.
 *   - A box of words that scrolls takes the keyboard's focus, so all of it is reached
 *     without a pointer (`reachable`; WCAG 2.1.1), and gives a description in it whole
 *     (`whole`).
 *   - A box of words with a ground of its own keeps the region's inset inside its edges
 *     (`grounded`), where it is given no padding.
 *   - Columns are regions, `l` apart, and Items as a pager keeps its own room under the
 *     Body (`s`, `Pager.css`). Works side by side (`besideOf`, `several.ts`), in a grid of the
 *     layout's own too, are `xl` apart, beside or under one another: farther than anything
 *     of one is from the rest of it. Each one's view starts where the next one's does
 *     (`inTwoRows`).
 *   - Parts with no Root have a box that stands for it (`boxed`): their column, and what
 *     the layout's stylesheet finds their words and their look by.
 *
 * Told otherwise, it holds. A box whose own `style` sets a gap is left as it is, and so
 * is one whose `display` is neither flex nor grid. A margin or a padding is kept, and says
 * where a box sits, never how far apart its parts are: its parts are spaced all the same,
 * and what has a margin toward its neighbor is that far from it, and no farther. What
 * keeps its place by the box it is in, held in sight as the page scrolls or as tall as a
 * share of the box, is never put in another (`keepsPlace`), and what it centers is all
 * centered (`centering`). A ground of its own that a look's accent does not read on has
 * its titles and links in its own color (`coloring`). It adds only what a node's style
 * lacks, so a layout spaced once is spaced. The Viewer spaces its own, in its template.
 */

/**
 * Clover's spaces, as a layout writes them, from the nearest to the farthest: what `xs`
 * to `l` hold apart is `between`'s to say. `xl` is a whole layout's from the next, one
 * under another (`besideOf`, `several.ts`), and `inset` a region's (what sits in a pane, from
 * the pane beside it).
 */
export const SPACES = {
  xs: "var(--clover-space-xs)",
  s: "var(--clover-space-s)",
  m: "var(--clover-space-m)",
  l: "var(--clover-space-l)",
  xl: "var(--clover-space-xl)",
  inset: "var(--clover-inset)",
} as const;

/** How far apart two neighbors are: `none` where one keeps room of its own. */
export type Space = "xs" | "none" | "s" | "m" | "l";

const FARTHER: readonly Space[] = ["xs", "none", "s", "m", "l"];

/** A style's property that sets the space between a box's parts, as React or CSS writes it. */
const GAP = /^(grid-?)?((row|column)-?)?gap$/i;

/** One that sets the room inside a box's edges, and one that sets it inside or out. */
const PADDING = /^padding/i;
const EDGES = /^(margin|padding)/i;

/** One that has text run around a box, and one that has a box's run in columns. */
const FLOAT = /^float$/i;
const COLUMNS = /^column(s|-?(count|width))$/i;

/**
 * Whether a margin is a space of its own: none given is none, and so is `0`. `auto` is
 * none either: over or under a node, it is as far as the box has room for.
 */
const spaces = (margin: unknown) =>
  margin !== undefined &&
  !/^(auto|-?0(\.0+)?[a-z%]*)$/i.test(String(margin).trim());

/** What sizes a node by the column it is in: its share of what the column has over. */
const SHARE = /^(flex(-?(grow|shrink|basis))?|min-?(height|block-?size))$/i;

/** Whether a node's height is a part of the box's it is in, which a box between undoes. */
const byHeight = ({ props }: LayoutNode) =>
  Object.entries(styleOf(props)).some(
    ([name, value]) =>
      /^((max|min)-?)?(height|block-?size)$/i.test(name) && isPartly(value),
  );

/** Whether it is so by its share of a column (`flex: 0 0 65%`): of none of it, by `0%`. */
const byShare = ({ props }: LayoutNode) => {
  const { flex = "", flexBasis = flex } = named(props);
  return /[1-9][\d.]*%/.test(String(flexBasis));
};

/**
 * Whether a node keeps its place by the box it is in, so a `div` around it and its
 * neighbor would move it: held in sight as the page scrolls (`sticky`), pushed to an end
 * (`margin-top: auto`), put before or after the rest (`order`), or as tall as a part of
 * the box, which it would then take twice.
 */
const keepsPlace = (node: LayoutNode) => {
  const { position, order } = styleOf(node.props);
  const { over, under } = marginsOf(node.props);
  return (
    /sticky|fixed|absolute/.test(String(position ?? "")) ||
    order !== undefined ||
    [over, under].some((margin) => String(margin).trim() === "auto") ||
    byHeight(node) ||
    byShare(node)
  );
};

/** A column of parts, a space between each, or none: each is still a line of its own. */
const column = (space: Space): Style => ({
  display: "flex",
  flexDirection: "column",
  ...(space !== "none" && { gap: SPACES[space] }),
});

/* ── What belongs together ──────────────────────────────────────────────────────── */

/**
 * How far apart two neighbors are: as far as a margin of either's own says (`none`, as it
 * keeps that room itself), else by what they are to one another:
 *
 *   - `xs`, one of a record's links and the next;
 *   - `none`, a pager under the view it moves (it keeps `s` of its own), and one of a
 *     record's facts and the next, or its links, which are parted as rows are
 *     (`sheet.ts`);
 *   - `s`, a title and its summary, the lines of one heading, the page's own words and
 *     those beside them, a picture and what it is titled, and a layout's own Previous and
 *     Next, from each other and from the view;
 *   - `m`, the view and what is of it, its strip, and its caption: the words of the Canvas
 *     in view, or the page's own under it; and a title or a summary and the facts under it,
 *     whose first row keeps `s` of its own;
 *   - `l`, one region and the next.
 */
export function between(a: LayoutNode, b: LayoutNode): Space {
  if (spaces(marginsOf(a.props).under) || spaces(marginsOf(b.props).over))
    return "none";
  const [first, next] = [relatedOf(a), relatedOf(b)];
  const kinds = [first.kind, next.kind];
  const both = (one: Kind, other: Kind) =>
    (kinds[0] === one && kinds[1] === other) ||
    (kinds[0] === other && kinds[1] === one);
  if (both("words", "words"))
    return first.of === next.of || !first.of || !next.of ? "s" : "l";
  if (both("picture", "words") || both("moves", "moves")) return "s";
  if (both("moves", "view") || both("moves", "steps")) return "s";
  if (both("links", "links")) return "xs";
  if (both("facts", "facts") || both("facts", "links") || both("view", "steps"))
    return "none";
  if (both("view", "strip") || both("words", "facts")) return "m";
  const caption =
    [first, next].some(({ kind, of }) => kind === "words" && of === "canvas") ||
    (next.kind === "words" && !next.of);
  return caption &&
    kinds.some((kind) => ["view", "steps", "moves", "strip"].includes(kind))
    ? "m"
    : "l";
}

/**
 * Neighbors as their distances group them, from the outside in: the farthest any two are
 * is the space between groups, and a run of nearer ones is a `div`, spaced within the
 * same way (DESIGN.md §3: "decide the outer level first, then step down for each level
 * inside it").
 */
function grouped(nodes: LayoutNode[]): { space: Space; nodes: LayoutNode[] } {
  const spaces = nodes.slice(1).map((node, at) => between(nodes[at], node));
  const space = spaces.reduce<Space>(
    (far, each) => (FARTHER.indexOf(each) > FARTHER.indexOf(far) ? each : far),
    spaces[0] ?? "none",
  );
  if (spaces.every((each) => each === space)) return { space, nodes };
  const apart = (at: number) =>
    spaces[at - 1] === space ||
    keepsPlace(nodes[at - 1]) ||
    keepsPlace(nodes[at]);
  const runs = nodes.reduce<LayoutNode[][]>((made, node, at) => {
    if (!at || apart(at)) made.push([node]);
    else made.at(-1)!.push(node);
    return made;
  }, []);
  return {
    space,
    nodes: runs.map((run) => (run.length > 1 ? sharing(run) : run[0])),
  };
}

/**
 * A run of neighbors in a box of their own, which takes the share of the column one of
 * them asks for (`flex: 1`), as the view that fills a window does: in the box it then
 * fills what the rest of the run leaves. The box is as tall as all of them need at the
 * least, but where that one says it needs nothing (`minHeight: 0`).
 */
function sharing(run: LayoutNode[]): LayoutNode {
  const box = boxOf(run);
  const share = run
    .map(({ props }) =>
      Object.fromEntries(
        Object.entries(styleOf(props)).filter(
          ([name, value]) =>
            SHARE.test(name) && (!LEAST.test(name) || isNothing(value)),
        ),
      ),
    )
    .find((each) => Object.keys(each).some((name) => /^flex/i.test(name)));
  return share ? { ...box, props: adding(box.props, share) } : box;
}

/** Each run of parts of one kind in a column's, as `box` boxes it, from what is before it. */
const boxing = (
  nodes: LayoutNode[],
  kind: Kind,
  box: (run: LayoutNode[], before?: LayoutNode) => LayoutNode,
): LayoutNode[] => {
  const is = (node?: LayoutNode) =>
    node !== undefined && "part" in node && relatedOf(node).kind === kind;
  return nodes.flatMap((node, at) => {
    if (!is(node)) return node;
    if (is(nodes[at - 1])) return [];
    const from = nodes.slice(at);
    const to = from.findIndex((each) => !is(each));
    return box(to < 0 ? from : from.slice(0, to), nodes[at - 1]);
  });
};

/**
 * A record's links, each run of them after its facts in a box of its own, by whose class
 * the sheet lines it up with the facts' values (`LINKS_CLASS`): each as wide as its words
 * are, never the whole row, and `xs` from the next.
 */
const linked = (nodes: LayoutNode[]): LayoutNode[] =>
  boxing(nodes, "links", (run, before) => {
    const facts = before !== undefined && relatedOf(before).kind === "facts";
    return facts || run.length > 1
      ? {
          element: "div",
          props: {
            className: facts ? `${GROUP_CLASS} ${LINKS_CLASS}` : GROUP_CLASS,
            style: { ...column("xs"), alignItems: "start" },
          },
          children: run,
        }
      : run[0];
  });

/**
 * A layout's own Previous, Position and Next, where two or more follow: one row of them,
 * centered under the view they move, as a pager is.
 */
const stepping = (nodes: LayoutNode[]): LayoutNode[] => {
  const viewed = nodes.some((node) => relatedOf(node).kind === "view");
  return boxing(nodes, "moves", (run) =>
    run.length > 1
      ? {
          element: "div",
          props: {
            className: GROUP_CLASS,
            style: {
              display: "flex",
              alignItems: "center",
              ...(viewed && { justifyContent: "center" }),
              gap: SPACES.s,
            },
          },
          children: run,
        }
      : run[0],
  );
};

/**
 * What a column holds, its links in line (`linked`) and its steps in a row (`stepping`):
 * a row or a grid of the layout's own has each where it put it.
 */
const lined = (nodes: LayoutNode[]) => stepping(linked(nodes));

/**
 * A pager among words at their start, as they are, where one with the view is centered
 * under it (`Pager.css`). One style says it in both flavors: on React's Items, its row,
 * and on `<clover-items>`, the box around it.
 */
const aligned = (nodes: LayoutNode[]): LayoutNode[] =>
  nodes.some((node) => relatedOf(node).kind === "view")
    ? nodes
    : nodes.map((node) =>
        "part" in node && relatedOf(node).kind === "steps"
          ? {
              ...node,
              props: adding(node.props, {
                display: "flex",
                justifyContent: "start",
              }),
            }
          : node,
      );

/**
 * What a column holds, each as wide as the column. One held to a width and centered
 * (`margin: 0 auto`) is as wide as that, as it is on a page: with such margins a column's
 * own is only as wide as its words are, and a view with none has no width at all. Words or
 * steps with nothing said of their width are as wide as they are, in the middle.
 */
const filling = (props?: Props): Props | undefined =>
  marginsOf(props).sides.every((side) => side === "auto") &&
  !sets(/^(width|inline-?size)$/i, props)
    ? adding(props, {
        width: "100%",
        ...(sets(PADDING, props) && { boxSizing: "border-box" }),
      })
    : props;
const isBroad = once(
  (node): boolean =>
    isRoomy(node) ||
    ("part" in node && (LISTS.has(node.part) || node.part === "Split")) ||
    Boolean(node.children?.some(isBroad)),
);

/** Neighbors as a column has them: each in its place, as wide as it, and grouped. */
const stacked = (nodes: LayoutNode[]) =>
  grouped(
    lined(
      aligned(
        nodes.map((node) => {
          // A picture is its own size, whatever it is held to.
          if (
            relatedOf(node).kind === "picture" ||
            !(sets(/^max-?(width|inline-?size)$/i, node.props) || isBroad(node))
          )
            return node;
          const props = filling(node.props);
          return props === node.props ? node : { ...node, props };
        }),
      ),
    ),
  );

/** Neighbors in a `div` of their own, which the sheet knows by its class, spaced. */
function boxOf(run: LayoutNode[]): LayoutNode {
  const { space, nodes } = stacked(run);
  return {
    element: "div",
    props: { className: GROUP_CLASS, style: column(space) },
    children: nodes,
  };
}

/**
 * Neighbors in a box of their own, as the column they were in has them, where that does not
 * make each as wide as itself (`alignItems: "center"`): placed so in the box, which is as
 * wide as the column where one of them is told to be all of that, as a view is (`room.ts`).
 */
const placedAs =
  (props: Props | undefined) =>
  (node: LayoutNode): LayoutNode => {
    const { placeItems, alignItems = placeItems } = named(props);
    const style = styleOf(node.props);
    if (
      alignItems === undefined ||
      /^(normal|stretch)/.test(String(alignItems)) ||
      !classes(node).includes(GROUP_CLASS) ||
      style.flexDirection !== "column"
    )
      return node;
    const children = node.children?.map(placedAs(props));
    const isWide = children?.some(
      (each) => styleOf(each.props).width === "100%",
    );
    return {
      ...node,
      props: {
        ...node.props,
        style: { ...style, alignItems, ...(isWide && { width: "100%" }) },
      },
      ...(children && { children }),
    };
  };

/**
 * A container with its parts spaced: in a column, grouped, where its style says nothing
 * of how it lays them out or says a column, else by a gap, where it lays them out as flex
 * or grid: `l` where they are regions, one of them the view, else `m`.
 */
function apart(
  props: Props | undefined,
  children: LayoutNode[],
): { props?: Props; children: LayoutNode[] } {
  if (sets(GAP, props)) return { props, children };
  const { display, flexDirection } = styleOf(props);
  // Text around a picture, or in columns, is so only in a box that is a block.
  if (
    display === undefined &&
    (sets(COLUMNS, props) || children.some((child) => sets(FLOAT, child.props)))
  )
    return { props, children };
  if (display === undefined || /^column$/.test(String(flexDirection))) {
    const { space, nodes } = stacked(children);
    return {
      props: adding(props, column(space)),
      children: nodes.map(placedAs(props)),
    };
  }
  if (!/(^|-)(flex|grid)$/.test(String(display))) return { props, children };
  // In a row or a grid, what has margins of its own keeps the rest off by them.
  if (
    children.some(({ props: own }) => {
      const { over, under, sides } = marginsOf(own);
      return [over, under, ...sides].some(
        (margin) => spaces(margin) && margin !== "auto",
      );
    })
  )
    return { props, children };
  return {
    props: adding(props, {
      gap: children.every(isRowed)
        ? BESIDE_GAP
        : SPACES[children.some(holdsView) ? "l" : "m"],
    }),
    children: aligned(children),
  };
}

/**
 * A box that cannot be a column itself, its parts spaced in a `div` inside it. One that
 * lays them out itself takes a space between them, and no `div`; and one that sets a gap
 * of its own, or that a part is as tall as a share of, is left as it is.
 */
function within<Box extends { props?: Props; children?: LayoutNode[] }>(
  box: Box,
): Box {
  const held = box.children ?? [];
  if (held.length < 2 || sets(GAP, box.props)) return box;
  if (/(^|-)(flex|grid)$/.test(String(styleOf(box.props).display)))
    return { ...box, ...apart(box.props, held) };
  if (held.some(byHeight)) return box;
  return { ...box, children: [boxOf(held)] };
}

/** Whether a node is a part, or holds one, wherever in it. */
const holds = (node: LayoutNode, name: string): boolean =>
  isPart(node, name) ||
  Boolean(node.children?.some((child) => holds(child, name)));

/** Whether a node runs on as long as a resource has it: a list, or a record's facts. */
const runsOn = once((node): boolean =>
  "part" in node && node.part !== "ReadMore"
    ? LISTS.has(node.part) || node.part === "Metadata"
    : Boolean(node.children?.some(runsOn)),
);

/** The page's own words in some nodes, in characters. */
const ownWords = (nodes: readonly LayoutNode[] = []): number =>
  nodes.reduce(
    (sum, node) =>
      sum +
      (isPart(node, "Value")
        ? JSON.stringify(node.props?.value ?? "").length
        : ownWords(node.children)),
    0,
  );

/** How many of them run on: past some ten lines of a pane, a story and no caption. */
const STORY = 500;

/**
 * A pane of lists, of a work's record, or of a story the page tells, scrolls in itself, as
 * Default's Panel does and a fitted layout has it (`besideBody`, `arrange.ts`): beside the
 * view, as tall as the view's, which so stays in sight as an entry far down the list is
 * picked, and is never left alone at the top of a long record; in a Split with no view to
 * be as tall as, once it is as tall as a list under a Body grows (`BOX_MOST`), so the bar
 * between two stays in reach.
 */
const scrolling = (pane: PartNode, viewed: boolean): PartNode =>
  heldBy(pane.props) ||
  !pane.children?.every(read) ||
  !(pane.children.some(runsOn) || ownWords(pane.children) > STORY)
    ? pane
    : {
        ...pane,
        props: adding(pane.props, {
          ...(viewed ? { contain: "size" } : { maxHeight: BOX_MOST }),
          overflowY: "auto",
        }),
      };

/** The parts besides whose entries or buttons take focus, whatever a resource has. */
const REACHED = new Set([
  "Download",
  "Items",
  "Map",
  "Next",
  "PanelToggle",
  "Previous",
]);

/** Whether something in a node takes focus: a list's entries, or a view's controls. */
const focusable = once(
  (node): boolean =>
    holdsView(node) ||
    ("part" in node && (LISTS.has(node.part) || REACHED.has(node.part))) ||
    Boolean(node.children?.some(focusable)),
);

/** What a box of a record's words is called, where it takes focus, and a page's text. */
const DETAILS = "Details";
const TRANSCRIPT = "Transcript";

/** The elements with a role of their own once they have a name. */
const ROLES = new Set(["aside", "nav", "section"]);

/**
 * A box that scrolls with nothing in it to take focus, a record's words or the text of a
 * page (`holdsPageText`), takes focus itself, so the keyboard reaches all it holds (WCAG 2.1.1): Safari never gives a box
 * that scrolls focus, nor did Chrome before 130 (tried 2026-12-22). It is a group with a
 * name, as what takes focus has a role and a name (4.1.2); the name is in English, the
 * language of the page the code is written for, to translate with the page's own words.
 */
const reachable = (node: LayoutNode): LayoutNode => {
  const children = node.children?.map(reachable);
  const box = children ? { ...node, children } : node;
  const text = holdsPageText(node);
  return scrolls(node) &&
    children?.length &&
    (text || !children.some(focusable))
    ? {
        ...box,
        props: {
          tabIndex: 0,
          ...(!("element" in node && ROLES.has(node.element)) && {
            role: "group",
          }),
          "aria-label": text ? TRANSCRIPT : DETAILS,
          ...node.props,
        },
      }
    : box;
};

/**
 * A description in a box that scrolls is given whole, as there is room for all of it,
 * where Clover's Summary shows five lines and a button for the rest.
 */
const whole = (node: LayoutNode): LayoutNode => {
  const children = node.children?.map(whole);
  const box = children ? { ...node, children } : node;
  return (scrolls(node) || isHeldWords(node)) && holds(node, "Summary")
    ? {
        ...box,
        props: adding(node.props, { "--clover-summary-lines": "none" }),
      }
    : box;
};

/**
 * The two panes of a view and what sits beside it, where neither says how wide it is: the
 * view leads, and the other takes the golden share (`SIDE_SHARE`), as a fitted layout has
 * it, where the Split would give each a half.
 */
function golden(panes: PartNode[]): PartNode[] {
  const beside = panes.filter((pane) => !holdsView(pane));
  const says = ["size", "min", "max", "float"];
  if (
    panes.length !== 2 ||
    beside.length !== 1 ||
    panes.some(
      ({ props }) =>
        says.some((name) => props?.[name] !== undefined) || sets(WIDTH, props),
    )
  )
    return panes;
  return panes.map((pane) => ({
    ...pane,
    props: {
      ...pane.props,
      ...(pane === beside[0] ? SIDE_SHARE : { min: VIEW_LEAST }),
    },
  }));
}

/**
 * A Split, each pane that holds parts, but the Body's, keeping the region's inset from
 * the panes beside it, on the side each is (`paddingInlineStart` after one,
 * `paddingInlineEnd` before one), which a page that reads the other way turns with it.
 *
 * What is read beside the view, an answer's words among it, goes under it where the two do
 * not fit, as on a phone (`readUnder`, `UNDER_CLASS`), where the Split by itself shuts it
 * behind a toggle, and nothing on the page says it is there (2026-12-30). The Split is as
 * it was: the pane is told to stay in its row (`float`), and the layout's stylesheet makes
 * a column of a row that is too narrow. What the pane has only for being beside the view,
 * its inset and its height, goes there.
 */
function splitApart(split: PartNode): PartNode {
  const given = split.children ?? [];
  const isPane = (child: LayoutNode): child is PartNode =>
    isPart(child, "SplitPane");
  const panes = golden(given.filter(isPane));
  if (panes.length < 2) return split;
  let next = 0;
  const children = given.map((child) =>
    isPane(child) ? panes[next++] : child,
  );
  const viewed = panes.some(holdsView);
  const under = new Set<LayoutNode>(readUnder(panes));
  return {
    ...split,
    ...(under.size > 0 && { props: classed(split.props, UNDER_CLASS) }),
    children: children.map((given) => {
      const held = given.children ?? [];
      if (!isPart(given, "SplitPane") || !held.length || holdsView(given))
        return within(given);
      const goes = under.has(given);
      const beside = scrolling(given, viewed);
      const child: PartNode = !goes
        ? beside
        : {
            ...beside,
            props: {
              ...(styleOf(beside.props).contain === "size"
                ? classed(beside.props, UNDER_BOX_CLASS)
                : beside.props),
              float: "never",
            },
          };
      // A Panel keeps its own inset: what sits beside it in the pane takes the same.
      if (holds(child, "Panel"))
        return within({
          ...child,
          children: held.map((node) =>
            holds(node, "Panel") || sets(EDGES, node.props)
              ? node
              : {
                  ...node,
                  props: adding(node.props, { marginInline: SPACES.inset }),
                },
          ),
        });
      if (sets(PADDING, child.props)) return within(child);
      const at = panes.indexOf(given);
      const after = at > 0;
      const before = at < panes.length - 1;
      const side =
        after && before
          ? "paddingInline"
          : after
            ? "paddingInlineStart"
            : "paddingInlineEnd";
      const box = within(child);
      const props = adding(box.props, { [side]: SPACES.inset });
      return {
        ...box,
        props: goes ? classed(props, UNDER_INSET_CLASS) : props,
      };
    }),
  };
}

function spacedNode(
  node: LayoutNode,
  toggled: ReadonlySet<string>,
): LayoutNode {
  // Its two boxes are the sheet's to lay out, and each passage in the second its own.
  if (isStory(node)) {
    const [picture, words] = node.children!;
    const each = (one: LayoutNode) => spacedNode(one, toggled);
    return {
      ...node,
      children: [
        each(picture),
        { ...words, children: words.children!.map(each) },
      ],
    };
  }
  const children =
    node.children &&
    level(
      node,
      node.children.map((child) => spacedNode(child, toggled)),
      toggled,
    );
  const walked = children ? { ...node, children } : node;
  if (isPart(walked, "Split")) return splitApart(walked);
  if ("part" in walked && !isPassage(walked)) return walked;
  if ((walked.children?.length ?? 0) < 2) return walked;
  const id = walked.props?.id;
  if (heldBy(walked.props) || (typeof id === "string" && toggled.has(id)))
    return within(walked);
  return { ...walked, ...apart(walked.props, walked.children!) };
}

/**
 * What a box takes of the grid it is in: two of its rows, as its own. Where a browser has
 * no subgrid, it is a column of its own.
 */
export const ROWS = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gridTemplateRows: "subgrid",
  gridRow: "span 2",
} as const;

/** Whether a box takes its rows from the grid it is in (`inTwoRows`). */
const isRowed = ({ props }: { props?: Props | false }) =>
  styleOf(props).gridTemplateRows === ROWS.gridTemplateRows;

/** Whether a layout's Root takes its rows from the grid around several. */
export const inRows = (layout: Layout) =>
  !isViewer(layout) && isRowed({ props: layout.root });

/**
 * How far apart works side by side are, beside one another or, where there is no room for
 * two, under: farther than a work's own title and facts are from its view (`l`).
 */
export const BESIDE_GAP = SPACES.xl;

/**
 * A box's column as one of several side by side has it: what is over the view is one row
 * of the grid they are all in, and the rest the next, so each view starts where the one
 * beside it does, however many lines a title takes. Nothing where no view has something
 * over it, or where the box's own style says how it lays its parts out.
 */
function inTwoRows(props: Props | undefined, nodes: LayoutNode[]) {
  const at = nodes.findIndex(holdsView);
  if (at < 1 || sets(GAP, props) || "display" in styleOf(props))
    return undefined;
  const row = (run: LayoutNode[]): LayoutNode =>
    run.length > 1
      ? {
          element: "div",
          props: { className: GROUP_CLASS, style: column("l") },
          children: run,
        }
      : run[0];
  return {
    props: {
      ...props,
      style: { ...styleOf(props), ...ROWS, gap: SPACES.l },
    },
    children: [row(nodes.slice(0, at)), row(nodes.slice(at))],
  };
}

/** What says a grid's rows, or where one of its boxes goes in them. */
const PLACED =
  /^(grid(-?template(-?(rows|areas))?|-?auto-?(rows|flow)|-?row(-?(start|end))?|-?area)?|(align|place)-?(items|self|content))$/i;

/** What gives a grid more height than what is in it needs, which its rows then share. */
const TALL = /^((min-?)?(height|block-?size)|flex(-?grow)?|aspect-?ratio)$/i;

/**
 * What a node holds, already spaced: where it is a grid of the layout's own, each of its
 * boxes with something over its view, as two works side by side have, their views start
 * level, as resources side by side have theirs.
 */
function level(
  { props, children: given = [] }: LayoutNode,
  spacedChildren: LayoutNode[],
  toggled: ReadonlySet<string>,
): LayoutNode[] {
  if (
    given.length < 2 ||
    styleOf(props).display !== "grid" ||
    sets(PLACED, props) ||
    sets(TALL, props)
  )
    return spacedChildren;
  const boxes = given.map((box, at) =>
    "part" in box ||
    heldBy(box.props) ||
    sets(PLACED, box.props) ||
    toggled.has(String(box.props?.id))
      ? undefined
      : inTwoRows(box.props, spacedChildren[at].children ?? []),
  );
  return boxes.every(Boolean)
    ? spacedChildren.map((child, at) => ({ ...child, ...boxes[at] }))
    : spacedChildren;
}

/* ── With no Root ───────────────────────────────────────────────────────────────── */

/** Whether a node holds words, which the layout's stylesheet sets (`sheet.ts`). */
const worded = once(
  (node): boolean =>
    ("part" in node && READ.has(KINDS[node.part])) ||
    Boolean(node.children?.some(worded)),
);

/**
 * Whether a layout's code has an element its stylesheet finds it by (`LAYOUT_CLASS`): its
 * Root, or, where it has none, the box around its parts (`boxed`), which holds words or
 * wears a look. A part by itself, in no look, is Clover's own to show, and has neither.
 */
export function hasBox(layout: Layout): boolean {
  if (isViewer(layout)) return false;
  if (layout.root !== false) return true;
  const { parts, styling, resources } = layout;
  return (
    Boolean(styling && !resources) ||
    parts.some(
      (node) =>
        ("element" in node || parts.length > 1) &&
        (worded(node) || classes(node).includes(LAYOUT_CLASS)),
    )
  );
}

/** What the engine marks in a layout for its stylesheet, by the classes it gives. */
export function marksIn(layout: Layout): string[] {
  if (isViewer(layout)) return [];
  const { root, parts } = spaced(layout) as ComposedLayout;
  const found = new Set<string>();
  const walk = (node: LayoutNode) => {
    for (const name of classes(node)) found.add(name);
    node.children?.forEach(walk);
  };
  walk({ element: "div", ...(root && { props: root }), children: parts });
  return Object.keys(MARKED_RULES).filter((name) => found.has(name));
}

/**
 * Parts with no Root around them, in a box that stands for it: the one element they are
 * in, or a `div`, the column of several.
 */
function boxed(layout: ComposedLayout, nodes: LayoutNode[]): LayoutNode[] {
  const found = hasBox(layout);
  const [only, ...others] = nodes;
  if (!others.length && (!found || classes(only).includes(LAYOUT_CLASS)))
    return nodes;
  if (!others.length && "element" in only)
    return [
      {
        ...only,
        props: {
          ...only.props,
          className: [LAYOUT_CLASS, only.props?.className]
            .filter(Boolean)
            .join(" "),
        },
      },
    ];
  const { space, nodes: children } = stacked(nodes);
  return [
    {
      element: "div",
      props: {
        ...(found && { className: LAYOUT_CLASS }),
        style: column(space),
      },
      children,
    },
  ];
}

/* ── Centered, and colored ──────────────────────────────────────────────────────── */

/** Whether a box's words are centered: as its own style says, else as those around it. */
const isCentered = (props: Props | false | undefined, around: boolean) => {
  const { textAlign } = styleOf(props);
  return textAlign === undefined ? around : textAlign === "center";
};

/**
 * What a layout centers (`textAlign: "center"`), all of it: `text-align` centers lines,
 * and leaves what is narrower than its box at the start. A description, held to its
 * measure, and a picture are centered by the sheet, which finds the box by its class
 * (`CENTERED_CLASS`); a link and a pager here, each as wide as its words.
 */
function centering(node: LayoutNode, around: boolean): LayoutNode {
  const centered = isCentered(node.props, around);
  const { kind } = relatedOf(node);
  const own =
    centered && "part" in node && (kind === "links" || kind === "steps")
      ? adding(
          node.props,
          kind === "links"
            ? { alignSelf: "center" }
            : { display: "flex", justifyContent: "center" },
        )
      : node.props;
  const props = centered && !around ? classed(own, CENTERED_CLASS) : own;
  return {
    ...node,
    ...(props && { props }),
    ...(node.children && {
      children: node.children.map((child) => centering(child, centered)),
    }),
  };
}

/**
 * On a ground of a layout's own where Clover's colors do not read, or cannot be told to
 * (`cloverReads`), a link, the format after it, and a title in a look's accent take the
 * color of the words around them: white on a band of a library's green, where the green,
 * chosen for the page's ground, could not be seen (2026-12-22). A color given a link's own
 * part is the link's. The sheet finds what is in the box by its class, and only what is
 * words, as a view in it has a ground of its own.
 */
function coloring(node: LayoutNode, layout: Layout): LayoutNode {
  const children = node.children?.map((child) => coloring(child, layout));
  const style = styleOf(node.props);
  const colored =
    worded(node) &&
    (!cloverReads(layout, style) ||
      ("color" in style && "part" in node && relatedOf(node).kind === "links"));
  return {
    ...node,
    ...(colored && { props: classed(node.props, ONE_COLOR_CLASS) }),
    ...(children && { children }),
  };
}

/** Whether a word in a node reaches the node's edge, with nothing around it to keep it off. */
const touches = once(
  (node): boolean =>
    !sets(PADDING, node.props) &&
    (node.children
      ? !hasGround(styleOf(node.props)) && node.children.some(touches)
      : "part" in node && READ.has(KINDS[node.part])),
);

/**
 * A box of words with a ground of its own, the Root and a pane too, that is given no
 * padding: the region's inset, all round, so no word touches the ground's edge. At its
 * sides alone where it is held to a height, as a band across a page is, whose words would
 * run out under it; and none where what holds the words keeps them off by itself, as in a
 * card whose picture reaches its edges.
 */
function grounded(node: LayoutNode): LayoutNode {
  const children = node.children?.map(grounded);
  const { props } = node;
  const inset =
    ("element" in node || isPart(node, "SplitPane")) &&
    !sets(PADDING, props) &&
    hasGround(styleOf(props)) &&
    Boolean(node.children?.some(touches));
  const held = hasHeight(props) && !scrolls(node);
  return {
    ...node,
    ...(inset && {
      props: adding(props, {
        [held ? "paddingInline" : "padding"]: SPACES.inset,
        // Its own width and height are its edges', whatever a page says of others.
        ...((sets(WIDTH, props) || heldBy(props)) && {
          boxSizing: "border-box",
        }),
      }),
    }),
    ...(children && { children }),
  };
}

const isPassage = (node: LayoutNode) => isPart(node, "Passage");

const isStory = (node: LayoutNode) =>
  "element" in node && classes(node).includes(STORY_CLASS);

/**
 * A story as its page has it (`STORY_CLASS`): the view, with what is between it and the
 * first passage, a pager say, in one box, which the sheet holds in sight, and its passages
 * and what is between them in another. So a layout gives a story as a list, the view and
 * then its passages, and it is read beside its picture, or under it on a phone, wherever it
 * is shown (2026-12-22, Mat: "I'd like one that also does a scrolltelly"). A box around the
 * view with nothing of its own is no more than that first box, and goes. Passages before the
 * view, or in a box apart from it, as a Split's pane is, are left as they are given.
 */
function told(nodes: LayoutNode[]): LayoutNode[] {
  let inside = nodes.map((node) =>
    node.children ? { ...node, children: told(node.children) } : node,
  );
  let view = inside.findIndex(holdsView);
  const from = inside.findIndex(isPassage);
  if (view < 0 || from < view) return inside;
  while (isPlainBox(inside[view])) {
    inside = inside.flatMap((node, at) =>
      at === view ? node.children! : node,
    );
    view = inside.findIndex(holdsView);
  }
  const passages = inside.findIndex(isPassage);
  const to = inside.length - [...inside].reverse().findIndex(isPassage);
  const box = (children: LayoutNode[], className?: string): LayoutNode => ({
    element: "div",
    ...(className && { props: { className } }),
    children,
  });
  return [
    ...inside.slice(0, view),
    {
      element: "div",
      props: { className: STORY_CLASS },
      children: [
        box(
          [
            inOwnBox(inside[view]),
            ...underView(inside.slice(view + 1, passages)),
          ],
          "part" in inside[view] ? HELD_CLASS : undefined,
        ),
        box(inside.slice(passages, to)),
      ],
    },
    ...inside.slice(to),
  ];
}

/**
 * What is held in sight with a story's view, each run of words under it, the work's credit
 * say, in a box of their own, which scrolls where they are longer than the room they have
 * there (`HELD_WORDS_CLASS`, `sheet.ts`) and takes the keyboard's focus as such a box does
 * (`reachable`; WCAG 2.1.1). A credit some lines long took the view's height on a phone,
 * all of it, and ran on over the passages (2026-12-24; WCAG 1.4.10). What takes focus
 * itself, a pager, stays out of it, whole, as does what is read with it, the Position
 * between Previous and Next. A box that scrolls already is that box, and one of the
 * layout's own that holds more than words has its words so there.
 */
function underView(nodes: LayoutNode[]): LayoutNode[] {
  const held: LayoutNode[] = [];
  let words: LayoutNode[] | undefined;
  for (const node of nodes) {
    if (!isMore(node) && !scrolls(node) && words) {
      words.push(node);
      continue;
    }
    words = undefined;
    if (isMore(node))
      held.push(
        "element" in node && node.children && !scrolls(node)
          ? { ...node, children: underView(node.children) }
          : node,
      );
    else if (scrolls(node))
      held.push({ ...node, props: classed(node.props, HELD_WORDS_CLASS) });
    else {
      words = [node];
      held.push({
        element: "div",
        props: {
          className: HELD_WORDS_CLASS,
          tabIndex: 0,
          role: "group",
          "aria-label": DETAILS,
        },
        children: words,
      });
    }
  }
  return held;
}

/** Whether a node held with a view is more than words: it takes focus, or says where it is. */
const isMore = (node: LayoutNode) => focusable(node) || holds(node, "Position");

/** A box of the layout's own around the view: what is over the view there is left as it is. */
const inOwnBox = (node: LayoutNode): LayoutNode => {
  if (!("element" in node) || !node.children) return node;
  const at = node.children.findIndex(holdsView);
  return at < 0
    ? node
    : {
        ...node,
        children: [
          ...node.children.slice(0, at),
          inOwnBox(node.children[at]),
          ...underView(node.children.slice(at + 1)),
        ],
      };
};

const isHeldWords = (node: LayoutNode) =>
  classes(node).includes(HELD_WORDS_CLASS);

/**
 * A story as it is written: its first passages, where they name the work the page opens
 * with, name none. It is open already, and by an address other than its own `id` it would
 * be opened again as the story starts. One that comes back to it from another names it.
 */
function onItsOwn({ parts, resource }: ComposedLayout): LayoutNode[] {
  let away = false;
  const read = (nodes: LayoutNode[]): LayoutNode[] =>
    nodes.map((node) => {
      const { manifestId, ...props } = node.props ?? {};
      const named =
        isPassage(node) && typeof manifestId === "string"
          ? manifestId.trim()
          : "";
      away ||= Boolean(named) && named !== resource;
      return {
        ...node,
        ...(named && !away && { props }),
        ...(node.children && { children: read(node.children) }),
      };
    });
  return read(parts);
}

/** Whether a node is a `div` that says nothing of its own. */
const isPlainBox = (node: LayoutNode) =>
  "element" in node &&
  node.element === "div" &&
  !Object.keys(node.props ?? {}).length;

/** A layout spaced as Clover's templates are, but where it says otherwise. */
export function spaced(given: Layout): Layout {
  if (isViewer(given)) return given;
  // Its Root, marked as a box of its own is.
  const marked = coloring(
    centering(grounded(withRoom(boxFor(given, told(onItsOwn(given))))), false),
    given,
  );
  const layout: ComposedLayout = {
    ...given,
    ...(marked.props && given.root !== false && { root: marked.props }),
    parts: marked.children!,
  };
  const toggled = new Set(toggledIds(layout.parts));
  const parts = layout.parts.map((node) =>
    whole(reachable(spacedNode(node, toggled))),
  );
  if (layout.root === false) return { ...layout, parts: boxed(layout, parts) };
  if (layout.parts.length < 2) return { ...layout, parts };
  if (heldBy(layout.root)) {
    const { props, children } = within({
      props: layout.root || undefined,
      children: parts,
    });
    return { ...layout, ...(props && { root: props }), parts: children! };
  }
  // Each of several is a box of the grid they are in, which it fills as it would a column.
  const root = layout.resources ? filling(layout.root) : layout.root;
  const { props, children } =
    (layout.resources && inTwoRows(root, apart(root, parts).children)) ||
    apart(root, parts);
  return { ...layout, ...(props && { root: props }), parts: children };
}
