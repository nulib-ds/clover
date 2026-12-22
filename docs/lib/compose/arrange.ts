import type { LayoutNode, PartNode } from "docs/lib/compose/layout";

/**
 * How a layout fitted to a question is arranged (`fit.ts`), and so how a suggestion
 * arranges what it places (`suggest.ts`): the Body beside what was asked for, in a Split,
 * or, for a resource beside others, over it. Plain data, shared, so the two never lay out
 * a part apart.
 *
 * What sits beside the Body scrolls in a box of its own: only Clover's lists (their
 * entries radios) and the Panel (its tab panel a tab stop), so the keyboard reaches all
 * a box holds (WCAG 2.1.1). A part that is text alone, a Metadata, goes in none.
 */

/**
 * What sits beside the Body, where it is asked for and the resource has it: the part,
 * and the Panel's word for its section, for two or more in one Panel. A side is named by
 * the capability its part handles (`capabilities.ts`), whose evidence `hasOf` gives.
 */
export const SIDES = {
  annotations: { part: "Annotations", section: "annotations" },
  search: { part: "Search", section: "search" },
  transcripts: { part: "Transcript", section: "transcript" },
  contents: { part: "Contents", section: "contents" },
  maps: { part: "Map", section: "map" },
} as const;

export type Side = keyof typeof SIDES;

/** The part a need names for itself, as the side it is. */
export const PART_SIDES = Object.fromEntries(
  (Object.entries(SIDES) as [Side, (typeof SIDES)[Side]][]).map(
    ([side, { part }]) => [part, side],
  ),
) as Readonly<Record<string, Side>>;

/** Items under the Body, where there are views to move among: a pager, one row tall. */
const PAGER: LayoutNode = { part: "Items", props: { layout: "pager" } };

/** The share of a Split's width what sits beside the Body takes, and the most and least. */
export const SIDE_SHARE = {
  size: "38.2%",
  min: "14rem",
  max: "24rem",
} as const;

/** The narrowest the Body's pane is before what sits beside it floats over it. */
export const VIEW_LEAST = "16rem";

/** How tall what is asked for grows under the Body before it scrolls in its box. */
export const BOX_MOST = "24rem";

/**
 * The `id` of the pane beside the Body, which its toggle names: for what it holds first
 * (`annotations-pane`, `panel-pane`), so a page with the code reads what each is.
 */
export function paneIdOf(side: readonly LayoutNode[]) {
  const first = side.find((node): node is PartNode => "part" in node);
  const name = first
    ? first.part.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
    : "side";
  return `${name}-pane`;
}

/**
 * The toggle of the pane beside the Body (Mat, 2026-12-12: "lean into building panes with
 * visible toggles and ones that can be dragged to close using the split."): a
 * `PanelToggle` among the Body's controls, which never fades, naming the pane by its
 * `id`. It is named Clover's "More information", in Clover's interface language (Mat,
 * 2026-12-12: "Keep it"), never a `label` of the layout's, which would be in the page's.
 * It shows and hides the pane beside the Body, and opens it over the Body where the two
 * do not fit, so the Split draws none of its own; and, a pane with a toggle, the pane's
 * handle dragged on past half its narrowest shuts it as a press does, focus going to the
 * toggle, which opens it again (WCAG 2.5.7: a press does what the drag does).
 */
export const toggleFor = (id: string): LayoutNode => ({
  part: "PanelToggle",
  props: { controls: id },
});

/**
 * The parts beside the Body, as a layout holds them: a title over a Split, the Body and,
 * where there are views to move among, Items as a pager in its first pane, and beside
 * it, in its second, what was asked for: the golden share of the Split's width (38.2%),
 * between 14rem and 24rem, so the Body leads at every width (SIDE_SHARE). The second
 * scrolls in itself (`contain: size`), so a long list never stretches the Body's pane;
 * its toggle is among the Body's controls (`toggleFor`), and its handle dragged past
 * half its narrowest shuts it. It floats over the first, opened by that toggle, where the
 * two do not fit side by side: the Split goes by its own width, never the window's, so
 * one layout holds in any frame a host gives.
 */
export function besideBody(
  side: LayoutNode[],
  { items, title }: { items: boolean; title?: LayoutNode },
): LayoutNode[] {
  const id = paneIdOf(side);
  return [
    ...(title ? [title] : []),
    {
      part: "Split",
      children: [
        {
          part: "SplitPane",
          props: { min: VIEW_LEAST },
          children: [
            { part: "Body", children: [toggleFor(id)] },
            ...(items ? [PAGER] : []),
          ],
        },
        { part: "SplitHandle" },
        {
          part: "SplitPane",
          props: {
            id,
            ...SIDE_SHARE,
            style: { contain: "size", overflowY: "auto" },
          },
          children: side,
        },
      ],
    },
  ];
}

/**
 * The parts under the Body, for a resource beside others, each in a Root of its own: a
 * title, the Body and, where there are views to move among, Items as a pager, then what
 * was asked for, in a box that scrolls once it is `BOX_MOST` tall, so the resources side
 * by side stay level with one another.
 */
export function underBody(
  side: LayoutNode[],
  { items, title }: { items: boolean; title?: LayoutNode },
): LayoutNode[] {
  return [
    ...(title ? [title] : []),
    { part: "Body" },
    ...(items ? [PAGER] : []),
    ...(side.length
      ? [
          {
            element: "div",
            props: { style: { maxHeight: BOX_MOST, overflowY: "auto" } },
            children: side,
          } as LayoutNode,
        ]
      : []),
  ];
}

/**
 * What sits beside the Body for the sides asked for: a part alone, or a Panel of their
 * sections, opened on the first. Where the Panel is there besides, for itself or for the
 * rest a resource has, it shows every section it has, opened on the first asked for, and
 * the Map apart, after it: a Panel shows a Map only where its `sections` name it, which
 * would leave out the rest.
 */
export function sideOf(
  sides: readonly Side[],
  { panel = false }: { panel?: boolean } = {},
): LayoutNode[] {
  if (sides.length === 1 && !panel) return [{ part: SIDES[sides[0]].part }];
  if (panel) {
    const shown = sides.filter((side) => side !== "maps");
    return [
      {
        part: "Panel",
        ...(shown.length > 0 && {
          props: { value: SIDES[shown[0]].section },
        }),
      },
      ...(sides.includes("maps") ? [{ part: SIDES.maps.part }] : []),
    ];
  }
  const sections = sides.map((side) => SIDES[side].section);
  return [{ part: "Panel", props: { sections, value: sections[0] } }];
}
