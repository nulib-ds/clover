import { VIEW_LEAST } from "docs/lib/compose/arrange";
import { FILLS, VIEW_HEIGHT } from "docs/lib/compose/catalog";
import type {
  ComposedLayout,
  Issue,
  Layout,
  LayoutNode,
  Props,
} from "docs/lib/compose/layout";
import {
  HEIGHT,
  KINDS,
  LEAST,
  LISTS,
  READ,
  type Style,
  adding,
  classed,
  hasHeight,
  heldBy,
  isNothing,
  isPart,
  isPartly,
  isRoomy,
  isSeen,
  named,
  once,
  scrolls,
  sets,
  styleOf,
  valuesIn,
} from "docs/lib/compose/nodes";
import { isLength } from "docs/lib/live-code";

import {
  FITTED_CLASS,
  VIEW_CLASS,
} from "../../../packages/clover/mcp/src/sheet";

/**
 * How much room each part of a layout has, so none of it is left with nothing.
 *
 * What shows a work, a view, a Map or a strip of Items, fills what it is in. By itself it is
 * no width at all, and no height but the one Clover gives a view (`VIEW_HEIGHT`). So a
 * layout written as pages are every day could have no picture in it: a view bare in a row,
 * or centered in a column, or told to be all of a height that nothing gives, or to grow
 * into one. The tools answered `ok` to each (2026-12-23: 34 of 84 ways of placing one, in
 * 4.16.6 and in both flavors). Here each has its room, by itself, wherever the layout puts
 * it; and what it says is kept, but for a height that comes to none, which a note says
 * (`roomNotes`).
 *
 *   - Heights. Where a box's is settled, by a length, a shape, its place in a row or a grid
 *     that is, or what its column has over, a view, a Map or a Panel with all of it to
 *     itself fills it. One that may be left with less than a view needs keeps that much
 *     (`VIEW_LEAST`), as it does in a window zoomed far in (WCAG 1.4.10). Words or a list
 *     beside it that are longer than that height scroll in it, as a pane's do, where they
 *     ran out over what came next. Where nothing settles it, a view keeps its own, and a
 *     view given a shape (`aspectRatio`) has it.
 *   - Widths. In a row, what shows the work leads what is beside it by the golden ratio,
 *     where neither says how wide it is; and where the two do not fit, as on a phone, one
 *     goes under the other (WCAG 1.4.10), or in a row held to a height, the view keeps
 *     half: beside 320 pixels of text it was left with 14. In a column or a grid that
 *     centers what it holds, it is as wide as that is; and in a box as wide as what it
 *     holds, as wide as a view needs.
 */

/** The view's share of a row, to the one share of each thing beside it. */
const LEADS = 1.618;

/**
 * How narrow the two may be before one goes under the other, all of a phone's width: a
 * view, and, a golden step less, words, so three columns stay three in a conversation. In
 * a row that cannot fold, the view keeps half of it at the least.
 */
const NARROWEST = `min(100%, ${VIEW_LEAST})`;
const WORDS_NARROWEST = "min(100%, 10rem)";
const HALF = `min(50%, ${VIEW_LEAST})`;

/** How wide an Inset may be, which it is where what it holds has no width (`Inset.css`). */
const INSET_WIDE = "14rem";

/** A height, as far as what is in it can be a part of it. */
interface Height {
  /**
   * A size (`settled`), as much as what stands beside it needs (`level`), or nothing until
   * what is in it is laid out (`none`), when a part of it comes to nothing.
   */
  height: "settled" | "level" | "none";
  /** Whether it is what others leave, which may be less than a view needs. */
  leftover: boolean;
  /**
   * Whether a column this tall has some over for what grows in it. A least height alone
   * gives it that, as `100vh` does a page, though a part of it (`100%`) is still none.
   */
  over: boolean;
}

/** Where a node is. */
interface Place extends Height {
  /** Whether all of the height is its own: it is alone there, or beside the rest. */
  whole: boolean;
  /** Whether it is that tall with none of its own, as what is in a row is. */
  stretched: boolean;
  /** Whether it is in a column, whose height goes to what grows in it. */
  column: boolean;
  /** Whether it is beside what shows the work, both held to one height. */
  beside: boolean;
  /** What its style takes from it, where it has no width of its own. */
  wide?: Style;
  /** Whether it is only as wide as what it holds. */
  snug: boolean;
  /** The box it is in. */
  box?: LayoutNode;
}

const NONE: Height = { height: "none", leftover: false, over: false };

/** Where nothing around a node says how much room it has: as wide as its box, which is all. */
const ANYWHERE: Place = {
  ...NONE,
  whole: false,
  stretched: false,
  column: false,
  beside: false,
  snug: false,
};

/* ── What a style says ──────────────────────────────────────────────────────────── */

/** A height that is a length, and one that is a shape, by the width. */
const isTall = (name: string, value: unknown) =>
  HEIGHT.test(name) && isLength(value);
const isShape = (name: string, value: unknown) =>
  /^aspect-?ratio$/i.test(name) && /\d/.test(`${value}`);

const says = (
  style: Style,
  is: (name: string, value: unknown) => boolean,
): boolean => Object.entries(style).some(([name, value]) => is(name, value));

const heightIn = ({ height, blockSize }: Style) => height ?? blockSize;
const leastIn = ({ minHeight, minBlockSize }: Style) =>
  minHeight ?? minBlockSize;

const isOut = ({ position }: Style) => /absolute|fixed/.test(String(position));

/** Whether a node out of the flow has both its edges on an axis set, and so its size. */
function spans(style: Style, axis: "block" | "inline"): boolean {
  const [top, right = top, bottom = top, left = right] = valuesIn(
    style.inset ?? "",
  );
  const [start, end = start] = valuesIn(
    style[axis === "block" ? "insetBlock" : "insetInline"] ?? "",
  );
  const edges =
    axis === "block"
      ? [style.top ?? start ?? top, style.bottom ?? end ?? bottom]
      : [style.left ?? start ?? left, style.right ?? end ?? right];
  return edges.every((edge) => edge !== undefined && edge !== "auto");
}

/** Whether a node takes a share of what its column has over. */
function grows({ flex = "", flexGrow }: Style) {
  const [grow] = valuesIn(flex);
  return Number(flexGrow ?? grow) > 0 || grow === "auto";
}

/** What says how wide a node is in a row, and what does anywhere. */
const SHARE = /^(flex(-?(basis|grow))?|width|inline-?size)$/i;
const WIDE = /^(width|inline-?size)$/i;
const LEAST_WIDE = /^min-?(width|inline-?size)$/i;

/** The width a node has in a row before what the row has over is shared: none, or its own. */
const basisOf = (style: Style) =>
  style.flexBasis ??
  valuesIn(style.flex ?? "")[2] ??
  style.width ??
  style.inlineSize;

/** Whether a node's width in a row is what the others leave, down to nothing. */
const isElastic = (style: Style) =>
  /^(|auto|0[a-z%]*)$/.test(String(basisOf(style) ?? ""));

/** Whether a box is as wide as what it holds, and no wider. */
const isSnug = (style: Style) =>
  /^(fit|min|max)-content/.test(String(style.width ?? style.inlineSize)) ||
  (style.width === undefined &&
    style.inlineSize === undefined &&
    ((isOut(style) && !spans(style, "inline")) ||
      /left|right|inline-/.test(String(style.float ?? ""))));

/** How a box aligns what is in it, or a node itself, up and down or side to side. */
const alignment = (
  { props }: LayoutNode,
  way: "Items" | "Self",
  axis: "align" | "justify",
) => {
  const style = named(props);
  const [align, justify = align] = valuesIn(style[`place${way}`] ?? "");
  return style[`${axis}${way}`] ?? (axis === "align" ? align : justify);
};

/** Whether a node is as tall, or as wide, as its place, as where nothing says otherwise. */
const isStretched = (
  node: LayoutNode,
  box: LayoutNode,
  axis: "align" | "justify",
) =>
  /^(|auto|normal|stretch)$/.test(
    String(
      alignment(node, "Self", axis) ?? alignment(box, "Items", axis) ?? "",
    ).trim(),
  );

/* ── What needs room ────────────────────────────────────────────────────────────── */

const isView = (node: LayoutNode) =>
  "part" in node && KINDS[node.part] === "view";

/** Whether a node has as much to show as it has room for: that, Clover's lists, or words. */
const isLong = once(
  (node): boolean =>
    isRoomy(node) ||
    ("part" in node && (LISTS.has(node.part) || READ.has(KINDS[node.part]))) ||
    Boolean(node.children?.some(isLong)),
);

/** Whether a node would have no width where it is only as wide as what it holds. */
const isWanting = once(
  (node): boolean =>
    !sets(WIDE, node.props) &&
    isRoomy(node) &&
    (!node.children || node.children.some(isWanting)),
);

/** Whether a node is there to fill what it has to itself: a view, a Map, or a Panel. */
const isFilling = (node: LayoutNode, box?: LayoutNode) =>
  isView(node) ||
  isPart(node, "Map") ||
  // Which scrolls in itself, but in what scrolls already, as a pane does.
  (isPart(node, "Panel") &&
    Boolean(box && !isPart(box, "SplitPane") && !scrolls(box)));

/* ── Where each thing in a box is ───────────────────────────────────────────────── */

/** The tracks of a grid's rows or columns: none where they cannot be counted. */
const tracksIn = (list: unknown = ""): string[] => {
  const tracks = valuesIn(list).filter((track) => !track.startsWith("["));
  const each = tracks.map((track) => {
    const [, times, one] = /^repeat\((\d+),\s*(.+)\)$/.exec(track) ?? [];
    if (times) return Array<string>(Number(times)).fill(one);
    return /^(repeat|subgrid|none)/.test(track) ? undefined : [track];
  });
  return each.every(Boolean) ? each.flatMap((track) => track!) : [];
};

/** What puts one thing in a cell of its own, whichever its place among the others is. */
const IN_CELL = /^(grid-?(area|row|column)(-?(start|end))?|order)$/i;

/** The row and the column of a grid each thing in it is in, as far as can be told. */
function cellsIn(box: LayoutNode) {
  const style = named(box.props);
  const all = box.children!;
  const columns = tracksIn(style.gridTemplateColumns);
  const rows = tracksIn(style.gridTemplateRows);
  const areas = [
    ...String(style.gridTemplateAreas ?? "").matchAll(/"([^"]*)"|'([^']*)'/g),
  ].map(([, one, other]) => (one ?? other).trim().split(/\s+/));
  const told =
    !style.grid &&
    !style.gridTemplate &&
    !/column/.test(String(style.gridAutoFlow ?? "")) &&
    (columns.length > 0 || style.gridTemplateColumns === undefined);
  const across = columns.length || 1;
  const inOrder = told && !all.some(({ props }) => sets(IN_CELL, props));
  const down = rows.length || areas.length || Math.ceil(all.length / across);
  return all.map((node, at) => {
    const { gridArea, gridRow, gridRowStart } = named(node.props);
    const inArea = areas.findIndex((row) => row.includes(String(gridArea)));
    const line = Number.parseInt(String(gridRowStart ?? gridRow), 10);
    const row = !told
      ? -1
      : inArea >= 0
        ? inArea
        : line > 0
          ? line - 1
          : inOrder && !areas.length
            ? Math.floor(at / across)
            : -1;
    return {
      row: row < 0 ? undefined : (rows[row] ?? (rows.length ? "auto" : "")),
      single: down === 1,
      column: inOrder && !areas.length ? columns[at % across] : undefined,
      columns,
    };
  });
}

/** A row as tall as it says, and one that takes a share of what its grid has over. */
const SET_ROW = /^[\d.]+(?!.*fr\)?$)[a-z%]*$/i;
const FREE_ROW = /fr\)?$/i;

/** What is in a box, each where it is, and what the box needs for them to be there. */
interface Inside {
  places: Place[];
  more?: Style;
}

/** Where each thing in a box is, whose own height is `held` and width `snug`. */
function inside(box: LayoutNode, held: Height, snug: boolean): Inside {
  const all = box.children!;
  const style = named(box.props);
  // A Split lays its panes out in a row; no other part lays out what it is given.
  if ("part" in box && !["Split", "SplitPane"].includes(box.part))
    return { places: all.map(() => ANYWHERE) };
  const settled = held.height === "settled";
  if (isPart(box, "Split") || laysOut(style) === "row")
    return rowOf(box, held, snug);
  if (laysOut(style) === "grid") {
    const cells = cellsIn(box);
    // One row is as tall as its grid, whatever is taller in it.
    const single = cells.every((cell) => cell.single && cell.row === "");
    return {
      places: all.map((node, at) => {
        const { row = "auto", column = "", columns } = cells[at];
        const free = row === "" || FREE_ROW.test(row);
        const whole = settled && (free || SET_ROW.test(row));
        const tight =
          /^(auto|(min|max)-content|fit-content)/.test(column) &&
          columns.some((each) => FREE_ROW.test(each));
        return {
          box,
          height: whole ? "settled" : "level",
          // A row of its own, or one row of all of it.
          leftover: (free && !cells[at].single) || held.leftover,
          over: true,
          whole,
          stretched: isStretched(node, box, "align"),
          column: false,
          beside: whole && columns.length > 1 && all.some(isRoomy),
          snug: snug || tight,
          ...(!isStretched(node, box, "justify") && {
            wide: { width: "100%" },
          }),
        };
      }),
      ...(settled &&
        single &&
        all.some(isRoomy) && { more: { gridTemplateRows: "minmax(0, 1fr)" } }),
    };
  }
  const column = laysOut(style) === "column";
  return {
    places: all.map((node) => ({
      ...held,
      box,
      whole: all.length === 1,
      stretched: false,
      column,
      beside: false,
      snug,
      ...(column &&
        !isStretched(node, box, "align") && { wide: { width: "100%" } }),
    })),
  };
}

/** How a box lays out what is in it, by its style. */
function laysOut({ display = "", flexDirection, flexFlow }: Style) {
  if (/grid/.test(String(display))) return "grid";
  if (!/flex/.test(String(display))) return "block";
  return /column/.test(`${flexDirection} ${flexFlow}`) ? "column" : "row";
}

/**
 * What is in a row. One that holds what shows the work, and nothing but that and words,
 * folds: where they do not fit, one goes under the other. It cannot where its height is
 * settled, which its lines would share, or where a width is a part of the row's, as with
 * the space between them two halves would never fit.
 */
function rowOf(box: LayoutNode, held: Height, snug: boolean): Inside {
  const all = box.children!;
  const style = named(box.props);
  const given = [style.flexFlow, style.flexWrap].join(" ");
  const wraps = /\bwrap/.test(given);
  const settled = held.height === "settled" && !wraps;
  const shows = !isPart(box, "Split") && all.some(isRoomy);
  const lead = all.some(isSeen) ? isSeen : isRoomy;
  const isFree = ({ props }: LayoutNode) => isElastic(named(props));
  // Several, none of whose widths is a part of the row's.
  const several =
    shows &&
    all.length > 1 &&
    !all.some(({ props }) => isPartly(basisOf(named(props)) ?? ""));
  const folds =
    several &&
    !settled &&
    all.every(isLong) &&
    all.some((node) => lead(node) && isFree(node)) &&
    (wraps || !/wrap/.test(given));
  return {
    places: all.map((node) => {
      const bare = shows && isLong(node) && !sets(SHARE, node.props);
      const least = lead(node)
        ? several && (folds ? NARROWEST : HALF)
        : folds && WORDS_NARROWEST;
      return {
        box,
        height: settled ? "settled" : "level",
        leftover: held.leftover,
        over: true,
        whole: settled,
        stretched: isStretched(node, box, "align"),
        column: false,
        beside: settled && shows,
        snug,
        ...((bare || (least && isFree(node))) && {
          wide: {
            ...(bare && { flex: lead(node) ? LEADS : 1 }),
            minWidth: least || 0,
          },
        }),
      };
    }),
    ...(folds && !wraps && { more: { flexWrap: "wrap" } }),
  };
}

/** A box's own height, where it is. */
function heightOf(node: LayoutNode, place: Place): Height {
  const style = named(node.props);
  const given = heightIn(style);
  const least = leastIn(style);
  const own = (height: Height["height"], leftover = false): Height => ({
    height,
    leftover,
    over: height !== "none" || (isLength(least) && !isNothing(least)),
  });
  const { height, leftover } = place;
  if (says(style, isTall) || says(style, isShape)) return own("settled");
  if (isPartly(given)) return own(height, leftover);
  // Out of the flow, it is as tall as its box comes to be, or, held in sight, the window.
  if (isOut(style))
    return spans(style, "block") &&
      (height === "settled" || !place.whole || style.position === "fixed")
      ? own("settled", true)
      : own("none");
  if (given !== undefined && given !== "auto") return own("none");
  if (place.stretched) return own(height, leftover);
  if (place.column && grows(style))
    return { ...own(height, height !== "none"), over: place.over };
  return own("none");
}

/* ── Each its room ──────────────────────────────────────────────────────────────── */

/** What a node's style is given, what it loses to that, and what a note says of it. */
interface Change {
  more?: Style;
  less?: RegExp;
  says?: string;
}

const GROWN = /^(flex(-?(grow|shrink|basis))?|min-?(height|block-?size))$/i;

/** A view as tall as `60vh`, however its own height is written. */
const OWN = VIEW_HEIGHT.replace(/^var\(.*,\s*(.+)\)$/, "$1");

/** How tall a view is where it is, where its style leaves it with none, or says none. */
function tallView(node: LayoutNode, place: Place, name: string): Change {
  const style = named(node.props);
  const given = heightIn(style);
  if (says(style, isTall)) return {};
  // A shape, or both its edges, is a height, once the one it has by itself is out of it.
  if (says(style, isShape) && !isPartly(given)) return shapely(given);
  if (isOut(style) && given === undefined)
    return spans(style, "block") && place.height === "settled"
      ? shapely(given)
      : {};
  const least = (height: string): Change =>
    isNothing(leastIn(style))
      ? { more: { minHeight: height }, less: LEAST }
      : {};
  const kept = place.height === "settled" ? VIEW_LEAST : VIEW_HEIGHT;
  if (isPartly(given)) {
    if (place.height === "none")
      return {
        less: HEIGHT,
        says: `\`height: ${given}\` is a part of a height, and nothing around the ${name} gives it one, so it keeps its own, \`${OWN}\`. To have it fill a box, give the box, or the Root, a height.`,
      };
    return place.height === "level" || place.leftover ? least(kept) : {};
  }
  if (given !== undefined)
    return {
      less: HEIGHT,
      says: `A ${name} has no height of its own to be \`${given}\`, so it is \`${OWN}\` tall. Give it a height, or a shape (\`aspectRatio: "4 / 3"\`).`,
    };
  if (place.column && grows(style))
    return place.over
      ? least(kept)
      : {
          less: GROWN,
          says: `\`flex\` gives the ${name} what its column's height leaves, and nothing gives this column one, so it keeps its own, \`${OWN}\`. Give the column a height to have the ${name} fill it.`,
        };
  return {};
}

const shapely = (given: unknown): Change =>
  given === undefined ? { more: { height: "auto" } } : {};

/** How a node that fills what it has to itself does, with no height of its own. */
function filled(node: LayoutNode, place: Place): Change {
  const style = named(node.props);
  const fills =
    place.height === "settled" &&
    place.whole &&
    (place.stretched || !place.box || !isBeside(place.box)) &&
    isFilling(node, place.box) &&
    !hasHeight(node.props) &&
    !says(style, isShape) &&
    !isOut(style) &&
    !(place.column && grows(style));
  if (!fills) return {};
  return {
    more: {
      height: "100%",
      ...(place.leftover &&
        isNothing(leastIn(style)) && { minHeight: VIEW_LEAST }),
    },
    ...(place.leftover && isNothing(leastIn(style)) && { less: LEAST }),
  };
}

/** Whether a box sets what is in it side by side, each as tall as it is. */
const isBeside = (box: LayoutNode) =>
  isPart(box, "Split") || /row|grid/.test(laysOut(named(box.props)));

/** What a node's style is given of its place's width. */
function wide(node: LayoutNode, { wide: given, snug }: Place): Change {
  const style = named(node.props);
  const least = style.minWidth ?? style.minInlineSize;
  if (given?.minWidth !== undefined)
    return {
      more: given,
      ...(given.minWidth !== 0 && isNothing(least) && { less: LEAST_WIDE }),
    };
  if (!isWanting(node)) return {};
  if (isPart(node, "Inset")) return { more: { width: INSET_WIDE } };
  if (given && !isOut(style))
    return {
      more: {
        ...given,
        ...(sets(/^padding/i, node.props) && { boxSizing: "border-box" }),
      },
    };
  return snug && !node.children && isNothing(least)
    ? { more: { minWidth: VIEW_LEAST }, less: LEAST_WIDE }
    : {};
}

/**
 * A part held to a height, whose element in HTML is a box around what it shows: that is as
 * tall with it, a Panel scrolling in it, a Map and a picture filling it (`FITTED_CLASS`).
 * Each ran over what came next, a link under a map past reach (2026-12-22).
 */
const isFitted = (node: LayoutNode, { height }: Height) => {
  if (!("part" in node)) return false;
  const held = (name: string) => /^(max-?)?(height|block-?size)$/i.test(name);
  if (node.part === "Panel" || node.part === "Thumbnail")
    return says(styleOf(node.props), held);
  return (
    node.part === "Map" &&
    says(
      styleOf(node.props),
      (name, value) =>
        isTall(name, value) ||
        isShape(name, value) ||
        (height === "settled" && HEIGHT.test(name) && isPartly(value)),
    )
  );
};

/**
 * A view with a class of the page's, which may say how tall it is, and no height here: its
 * own is in the stylesheet, which a page's rule comes before. In React's code it is on the
 * box around the view, whose style no class comes before (`FILLS`).
 */
const isClassed = (node: LayoutNode, props?: Props) =>
  "part" in node &&
  FILLS.has(node.part) &&
  Boolean(props?.className) &&
  !hasHeight(props);

/** Whether something in a box keeps a view's least height, and whether something scrolls. */
const keepsLeast = once(
  ({ props, children }): boolean =>
    leastIn(named(props)) === VIEW_LEAST || Boolean(children?.some(keepsLeast)),
);
const isScrolled = once(
  (node): boolean =>
    scrolls(node) ||
    ("part" in node && LISTS.has(node.part)) ||
    Boolean(node.children?.some(isScrolled)),
);

/**
 * A box held to a height, as it stacks what is in it: as tall as that comes to where it is
 * more, as Default is, so a view's least height puts nothing over what follows the box.
 */
const isGrowing = (box: LayoutNode) => {
  const style = named(box.props);
  return (
    says(style, isTall) &&
    leastIn(style) === undefined &&
    !sets(/^(overflow|contain|max-?(height|block-?size))/i, box.props) &&
    /column|grid/.test(laysOut(style)) &&
    keepsLeast(box) &&
    !isScrolled(box)
  );
};

/** Whether words or a list beside the view may run on past the height the two share. */
const runsOver = (node: LayoutNode, { beside, stretched }: Place) =>
  beside &&
  stretched &&
  isLong(node) &&
  !isRoomy(node) &&
  !isPart(node, "Panel") &&
  !heldBy(node.props) &&
  !isOut(named(node.props));

/** What says where a node is in its box and how wide it is there. */
const SITS =
  /^(flex|grid|order$|align-?self|justify-?self|place-?self|margin|((min|max)-?)?(width|inline-?size)$)/i;

/** What runs over scrolls: a box itself, and a part in a box that takes its place. */
function scrolled(node: LayoutNode): LayoutNode {
  const scroll = { overflowY: "auto" };
  if ("element" in node) return { ...node, props: adding(node.props, scroll) };
  const style = Object.entries(styleOf(node.props));
  const sits = style.filter(([name]) => SITS.test(name));
  return {
    element: "div",
    props: { style: { ...Object.fromEntries(sits), ...scroll } },
    children: [{ ...node, props: changed(node.props, { less: SITS }) }],
  };
}

/** A node's props, changed. */
function changed(props: Props | undefined, { more, less }: Change) {
  if (!more && !less) return props;
  const style = Object.fromEntries(
    Object.entries(styleOf(props)).filter(([name]) => !less?.test(name)),
  );
  const next: Props = adding({ ...props, style }, more ?? {});
  if (!Object.keys(styleOf(next)).length) delete next.style;
  return Object.keys(next).length ? next : undefined;
}

/** Each node with its room, and what is said of one that had none, by its place. */
function roomed(
  node: LayoutNode,
  place: Place,
  at: string,
  say?: (at: string, says: string) => void,
): LayoutNode {
  const own = heightOf(node, place);
  const changes = [
    ...("part" in node && isView(node)
      ? [tallView(node, place, node.part)]
      : []),
    filled(node, place),
    wide(node, place),
  ];
  for (const { says } of changes) if (says) say?.(`${at}.style`, says);
  const style = named(node.props);
  const snug =
    isSnug(style) ||
    (place.snug && !sets(WIDE, node.props) && !("flex" in style));
  const held = node.children && inside(node, own, snug);
  if (held?.more) changes.push({ more: held.more });
  // A box that shrinks to what is left keeps what the view in it needs.
  if (
    held &&
    own.height === "settled" &&
    own.leftover &&
    isRoomy(node) &&
    leastIn(style) !== undefined &&
    isNothing(leastIn(style))
  )
    changes.push({ more: { minHeight: VIEW_LEAST }, less: LEAST });
  let props = changes.reduce(changed, node.props);
  if (isFitted({ ...node, ...(props && { props }) } as LayoutNode, place))
    props = classed(props, FITTED_CLASS);
  if (isClassed(node, props)) props = classed(props, VIEW_CLASS);

  const next: LayoutNode = { ...node, props };
  if (!props) delete next.props;
  if (held)
    next.children = node.children!.map((child, index) =>
      roomed(child, held.places[index], `${at}.children[${index}]`, say),
    );
  if (held && isGrowing(next))
    next.props = adding(props, { minHeight: "min-content" });
  return runsOver(node, place) ? scrolled(next) : next;
}

/** A layout's parts, and the box they are in, each with its room. */
export const withRoom = (node: LayoutNode): LayoutNode =>
  roomed(node, ANYWHERE, "");

/** A layout's parts in the box that is its Root, or stands for one. */
export const boxFor = (
  { root }: ComposedLayout,
  children: LayoutNode[],
): LayoutNode => ({ element: "div", ...(root && { props: root }), children });

/** A layout, each of its parts with its room. */
export function inRoom(layout: Layout): Layout {
  if ("viewer" in layout) return layout;
  const { props, children = [] } = withRoom(boxFor(layout, layout.parts));
  return {
    ...layout,
    ...(props && layout.root !== false && { root: props }),
    parts: children,
  };
}

/** What a layout is told of a view whose style left it no height, and so was not kept. */
export function roomNotes(layout: Layout): Issue[] {
  if ("viewer" in layout) return [];
  const notes: Issue[] = [];
  roomed(boxFor(layout, layout.parts), ANYWHERE, "", (at, says) =>
    notes.push({
      level: "note",
      at: at.replace(/^\.children/, "parts"),
      says,
    }),
  );
  return notes;
}
