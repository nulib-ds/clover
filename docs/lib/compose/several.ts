/*
 * Several works, or places in one, side by side (`resources`): what they are together, a
 * line about each, and the columns they are in. Until 2026-12-30 a comparison had no room
 * for a word of the answer: a title given with one was left out, and nothing said who made
 * each, when, or why it was there (Mat: "I'd like more narrative context for these in the
 * future. why are these four slides here?").
 */
import {
  type ComposedLayout,
  type Layout,
  type LayoutNode,
  type Said,
  isViewer,
  nodesOf,
} from "docs/lib/compose/layout";
import { holdsView } from "docs/lib/compose/nodes";
import { BESIDE_GAP, SPACES } from "docs/lib/compose/space";

import { LAYOUT_CLASS } from "../../../packages/clover/mcp/src/sheet";

/**
 * The narrowest each column is, by how many works there are. Two are side by side where
 * each has 19rem, which a conversation gives them. Three are all on one row or all one
 * under another, and four on one row or two, so none is ever left alone on a row, half of
 * it empty (three at 760 pixels, 2026-12-30).
 */
const LEAST: Readonly<Record<number, string>> = {
  2: "19rem",
  3: "12rem, (43rem - 100%) * 999",
  4: `13rem, min(50% - ${BESIDE_GAP} / 2, (84rem - 100%) * 999)`,
};

/**
 * Its share of the width, less a pixel for how a share is rounded: a column no narrower is
 * one of as many as there are works. The grid folds a spare column away only where nothing
 * is in it, and the title is across them all, so on a wide page the works were in the
 * first of them and a third of it was empty (2026-12-30).
 */
const shareOf = (count: number) =>
  `(100% - ${BESIDE_GAP}${count > 2 ? ` * ${count - 1}` : ""}) / ${count} - 1px`;

/**
 * How resources side by side are laid out, in the code and in a preview: columns as wide
 * as they fit, and one under another where there is no room for two, so nothing scrolls
 * sideways on a narrow page (WCAG 1.4.10): `xl` apart either way, each a work of its own
 * (`space.ts`).
 */
export const besideOf = (count: number) =>
  ({
    display: "grid",
    gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, max(${LEAST[count] ?? LEAST[2]}, ${shareOf(count)})), 1fr))`,
    gap: BESIDE_GAP,
  }) as const;

const COLUMNS = new Set<unknown>(
  Object.keys(LEAST).map(
    (count) => besideOf(Number(count)).gridTemplateColumns,
  ),
);

/** Whether a style is that of the grid several are in. */
export const isBeside = (
  style: readonly { name: string; value: unknown }[],
): boolean =>
  style.some(
    ({ name, value }) => name === "gridTemplateColumns" && COLUMNS.has(value),
  );

/** The level of the heading over several: the page's own `h1` where it is one (`titling`). */
const levelOf = ({ heading }: Layout) => Number(heading?.slice(1) ?? 2);

/**
 * What is over several, across their columns: their title, as a heading, in line with a
 * Viewer's own title where each is in one, which keeps an inset of its own.
 */
export const titleOver = (layout: Layout): LayoutNode | undefined =>
  layout.resources && layout.title !== undefined
    ? {
        element: "div",
        props: {
          className: LAYOUT_CLASS,
          style: {
            gridColumn: "1 / -1",
            ...(isViewer(layout) && {
              paddingBlockStart: SPACES.inset,
              paddingInline: SPACES.inset,
            }),
          },
        },
        children: [
          {
            part: "Label",
            props: { as: `h${levelOf(layout)}`, label: layout.title },
          },
        ],
      }
    : undefined;

/** A line about one of several, in the page's own words. */
const lineOf = (line: Said): LayoutNode => ({
  part: "Value",
  props: { as: "p", value: line },
});

/** What is said of one of several where it is in a Viewer, which holds none of it. */
export const lineUnder = (
  layout: Layout,
  index: number,
): LayoutNode | undefined => {
  const line = layout.context?.[index];
  return isViewer(layout) && line
    ? {
        element: "div",
        props: {
          className: LAYOUT_CLASS,
          style: { padding: `${SPACES.m} ${SPACES.inset}` },
        },
        children: [lineOf(line)],
      }
    : undefined;
};

/** Every heading among these, and in them, so many levels lower. */
const lowered = (nodes: LayoutNode[], by: number): LayoutNode[] =>
  nodes.map((node) => {
    const { as, headingLevel } = node.props ?? {};
    const level = /^h([1-6])$/.exec(String(as))?.[1];
    return {
      ...node,
      ...(node.props && {
        props: {
          ...node.props,
          ...(level && { as: `h${Math.min(Number(level) + by, 6)}` }),
          ...(typeof headingLevel === "number" && {
            headingLevel: Math.min(headingLevel + by, 6),
          }),
        },
      }),
      ...(node.children && { children: lowered(node.children, by) }),
    };
  });

/** The line under the view it is about, and what moves among its Canvases. */
function withLine(parts: LayoutNode[], line: Said): LayoutNode[] {
  let at = parts.map(holdsView).lastIndexOf(true);
  if (at < 0) at = parts.length - 1;
  for (
    let next = parts[at + 1];
    next && "part" in next && next.part === "Items";
    next = parts[at + 1]
  )
    at += 1;
  return [...parts.slice(0, at + 1), lineOf(line), ...parts.slice(at + 1)];
}

/**
 * The layout as one of several has it: its own title under the title over them all, and
 * the line about it under its view.
 */
export function eachOf(layout: Layout, index: number): Layout {
  if (!layout.resources) return layout;
  const top = layout.title === undefined ? 0 : levelOf(layout);
  if (isViewer(layout)) {
    const { props } = layout.viewer;
    return Number(props?.headingLevel ?? 2) > top
      ? layout
      : {
          ...layout,
          viewer: {
            ...layout.viewer,
            props: { ...props, headingLevel: top + 1 },
          },
        };
  }
  const levels = nodesOf(layout.parts).flatMap(({ props }) =>
    /^h[1-6]$/.test(String(props?.as)) ? [Number(String(props!.as)[1])] : [],
  );
  const by = levels.length ? Math.max(0, top + 1 - Math.min(...levels)) : 0;
  const parts = by ? lowered(layout.parts, by) : layout.parts;
  const line = layout.context?.[index];
  const one: ComposedLayout = {
    ...layout,
    parts: line ? withLine(parts, line) : parts,
  };
  return one;
}
