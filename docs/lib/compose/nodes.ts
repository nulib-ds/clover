import type { LayoutNode, PartNode, Props } from "docs/lib/compose/layout";
import { reactProperty } from "docs/lib/live-code";

import { VIEW_CLASS } from "../../../packages/clover/mcp/src/sheet";

/**
 * What a layout's nodes are, for what lays them out: how far apart they are (`space.ts`)
 * and how much room each has (`room.ts`). A node's `style` is read by the names React
 * gives its properties, or CSS, as a layout may be written in either.
 */

/* ── A node's style ─────────────────────────────────────────────────────────────── */

export type Style = Record<string, string | number>;

export const styleOf = (props?: Props | false): Style =>
  (props && (props.style as Style | undefined)) || {};

const classesIn = (props?: Props | false) =>
  String((props && props.className) ?? "").split(/\s+/);

/** A node's style by React's names, whichever each is given by. */
export const named = (props?: Props | false): Style =>
  Object.fromEntries(
    Object.entries(styleOf(props)).map(([name, value]) => [
      reactProperty(name),
      value,
    ]),
  );

/** Whether a node's style sets a property of a kind. */
export const sets = (kind: RegExp, props?: Props | false) =>
  Object.keys(styleOf(props)).some((name) => kind.test(name));

/** What says how wide a box is. */
export const WIDTH = /^(flex(-?basis)?|((max|min)-?)?(width|inline-?size))$/i;

/** What a height is given by, and what holds a box to one, or has it scroll. */
export const HEIGHT = /^(height|block-?size)$/i;
const HELD = /^(overflow|(max-?)?(height|block-?size))/i;

/** What says how what is taller than a box is reached. */
const OVERFLOW = /^overflow(-?(y|block))?$/i;

/** Whether a node's style says how tall it is, which a view by itself else is told. */
export const hasHeight = (props?: Props | false) => sets(HEIGHT, props);

/** Whether a view by itself is told its height where it is written: no style or class says. */
export const needsHeight = (props?: Props | false) =>
  !hasHeight(props) && !classesIn(props).includes(VIEW_CLASS);

/** Whether a node's style holds it to a height, or has it scroll. */
export const heldBy = (props?: Props | false) => sets(HELD, props);

/** Whether a node scrolls down in itself. */
export const scrolls = ({ props }: LayoutNode): boolean =>
  Object.entries(styleOf(props)).some(
    ([name, value]) => OVERFLOW.test(name) && /auto|scroll/.test(String(value)),
  );

/** A height that is a part of its box's. */
export const isPartly = (value: unknown) => /%/.test(String(value));

/** What says how tall a node is at the least. */
export const LEAST = /^min-?(height|block-?size)$/i;

/** Whether a least size keeps nothing: `0`, `auto`, or a part of one that may be none. */
export const isNothing = (least: unknown) =>
  least === undefined || /^(auto|0[a-z]*)$|%/i.test(String(least).trim());

/** A style's values, one or several: `0 auto`, `calc(1rem + 2px) 0`. */
export const valuesIn = (value: unknown): string[] =>
  String(value).match(/[^\s(]+(?:\((?:[^()]|\([^()]*\))*\))?/g) ?? [];

/** A node's margins as its style gives them: over it, under it and at its two sides. */
export function marginsOf(props?: Props | false) {
  const style = named(props);
  const pair = (value: unknown = "") => {
    const [one, other = one] = valuesIn(value);
    return [one, other];
  };
  const [top, right = top, bottom = top, left = right] = valuesIn(
    style.margin ?? "",
  );
  const [over = top, under = bottom] = pair(style.marginBlock);
  const [start = left, end = right] = pair(style.marginInline);
  return {
    over: style.marginTop ?? style.marginBlockStart ?? over,
    under: style.marginBottom ?? style.marginBlockEnd ?? under,
    sides: [
      style.marginLeft ?? style.marginInlineStart ?? start,
      style.marginRight ?? style.marginInlineEnd ?? end,
    ],
  };
}

/** Props with what `more` sets and their style lacks, after their own. */
export function adding(props: Props | undefined, more: Style): Props {
  const own = styleOf(props);
  return {
    ...props,
    style: {
      ...own,
      ...Object.fromEntries(
        Object.entries(more).filter(([name]) => !(name in own)),
      ),
    },
  };
}

/** The class of a node, as a list. */
export const classes = (node: LayoutNode) => classesIn(node.props);

/** Props with a class of the sheet's, before their own. */
export const classed = (props: Props | undefined, name: string): Props => {
  const own = String(props?.className ?? "")
    .split(/\s+/)
    .filter((each) => each && each !== name);
  return { ...props, className: [name, ...own].join(" ") };
};

/* ── What a node is ─────────────────────────────────────────────────────────────── */

/**
 * What a node is found to be, found once: a walk asks it at every level of a layout, and to
 * ask all that is under each again would take as long as the square of how deep it goes. A
 * node is never changed once it is made.
 */
export const once = <Told>(
  ask: (node: LayoutNode) => Told,
): ((node: LayoutNode) => Told) => {
  const told = new WeakMap<LayoutNode, Told>();
  return (node) => {
    if (!told.has(node)) told.set(node, ask(node));
    return told.get(node)!;
  };
};

export const isPart = (node: LayoutNode, name: string): node is PartNode =>
  "part" in node && node.part === name;

/** The parts that show a view: the Body, and what it draws with. */
export const VIEWS = new Set(["Body", "Canvas", "Timeline", "Scene", "Pdf"]);

/** Whether a node is, or holds, a view. */
export const holdsView = once(
  (node): boolean =>
    ("part" in node && VIEWS.has(node.part)) ||
    (node.children ?? []).some(holdsView),
);

/**
 * The parts whose entries take focus, so the keyboard reaches all that a box of them
 * scrolls to (WCAG 2.1.1). A box of words alone, a work's record, takes it itself
 * (`reachable`, `space.ts`).
 */
export const LISTS = new Set([
  "Annotations",
  "Collection",
  "Contents",
  "Panel",
  "Search",
  "Transcript",
]);

/** What a node is to its neighbors. */
export type Kind =
  | "words"
  | "picture"
  | "view"
  | "steps"
  | "moves"
  | "strip"
  | "facts"
  | "links"
  | "box";

export const KINDS: Readonly<Record<string, Kind>> = {
  Label: "words",
  Summary: "words",
  Value: "words",
  Thumbnail: "picture",
  Logo: "picture",
  Body: "view",
  Canvas: "view",
  Timeline: "view",
  Scene: "view",
  Pdf: "view",
  Previous: "moves",
  Position: "moves",
  Next: "moves",
  Metadata: "facts",
  RequiredStatement: "facts",
  Provider: "facts",
  Rights: "links",
  Homepage: "links",
  SeeAlso: "links",
  Rendering: "links",
  PartOf: "links",
  Id: "links",
};

/** Whether a node is what shows the work, or holds it: a view, or a Map. */
export const isSeen = once(
  (node): boolean =>
    ("part" in node && (KINDS[node.part] === "view" || node.part === "Map")) ||
    Boolean(node.children?.some(isSeen)),
);

/** Whether a node is as wide as it is given room for: what shows the work, or its Items. */
export const isRoomy = once(
  (node): boolean =>
    ("part" in node && node.part === "Items"
      ? relatedOf(node).kind !== "steps"
      : !node.children && isSeen(node)) ||
    Boolean(node.children?.some(isRoomy)),
);

/** The kinds that are words. */
export const READ: ReadonlySet<Kind> = new Set<Kind>([
  "words",
  "facts",
  "links",
]);

/** Whether a node is there to read through: Clover's lists, or a record's words. */
export const read = once((node): boolean =>
  "part" in node && node.part !== "ReadMore"
    ? LISTS.has(node.part) || READ.has(KINDS[node.part])
    : Boolean(node.children?.length && node.children.every(read)),
);

/**
 * The panes of a Split that go under its view where they do not fit beside it: those after
 * it that are there to read, and do not say how they float (`splitApart`, `space.ts`).
 * Pictures to pick from, before the view or after it, and a Map, are as the Split has them.
 */
export const readUnder = (panes: readonly PartNode[]): readonly PartNode[] => {
  const view = panes.findIndex(holdsView);
  return view < 0
    ? []
    : panes
        .slice(view + 1)
        .filter(
          ({ props, children = [] }) =>
            props?.float === undefined &&
            children.length > 0 &&
            children.every(read),
        );
};

interface Related {
  kind: Kind;
  /**
   * For words, what they are of: the Manifest, or the Canvas in view. The page's own, given
   * by the layout, are of none: they go with what they are beside.
   */
  of?: string;
}

/** What a node is: a part by its name, and a box by what it holds, where that is one. */
export const relatedOf = once((node): Related => {
  if ("part" in node && node.part !== "ReadMore") {
    if (node.part === "Items") {
      const { layout = "slider" } = node.props ?? {};
      if (layout === "pager") return { kind: "steps" };
      return { kind: layout === "slider" ? "strip" : "box" };
    }
    const kind = KINDS[node.part] ?? "box";
    const { of = "manifest", label, value } = node.props ?? {};
    return kind === "words" && label === undefined && value === undefined
      ? { kind, of: String(of) }
      : { kind };
  }
  if (holdsView(node)) return { kind: "view" };
  const [first, ...rest] = (node.children ?? []).map(relatedOf);
  return first && rest.every(({ kind }) => kind === first.kind)
    ? first
    : { kind: "box" };
});
