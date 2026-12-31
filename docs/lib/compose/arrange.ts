import type { LayoutNode, PartNode } from "docs/lib/compose/layout";

/**
 * How a layout fitted to a question is arranged (`fit.ts`), and so how a suggestion
 * arranges what it places (`suggest.ts`): the Body beside what was asked for, in a Split,
 * or, for a resource beside others, over it. Plain data, shared, so the two never lay out
 * a part apart.
 *
 * What sits beside the Body scrolls in a box of its own, and the keyboard reaches all it
 * holds (WCAG 2.1.1): Clover's lists, whose entries are radios, the Panel, whose tab panel
 * is a tab stop, or a work's record, text alone, whose box is one itself (`reachable`,
 * `space.ts`).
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

/**
 * What a work's record says of it, each part in the order the Panel's About has it: the
 * summary, the facts, the credit and the links. Asked for by any of their names, or as its
 * details, they sit beside the Body as text, a row each (`sheet.ts`), where the Panel would
 * give the title and the picture again beside themselves (2026-12-22, Mat: "there should be
 * obvious hierarchy and relationships between components").
 */
export const RECORD = [
  "Summary",
  "Metadata",
  "RequiredStatement",
  "Provider",
  "Rights",
  "Homepage",
  "SeeAlso",
  "Rendering",
  "PartOf",
] as const;

const RECORDED = new Set<string>(RECORD);

/** Whether a part says one thing of a work's record. */
export const inRecord = (name: string) => RECORDED.has(name);

/**
 * The parts of a record, where that is all these are: the Body among them is the view
 * they sit beside.
 */
export const recordIn = (parts: readonly string[] = []) => {
  const said = parts.filter((name) => name !== "Body");
  return said.length && said.every(inRecord) ? said : undefined;
};

/**
 * The parts of a record asked for, in its order, and always its credit, which IIIF has
 * whoever shows a work show with it (`requiredStatement`).
 */
export const recordOf = (asked: Iterable<string>): LayoutNode[] => {
  const parts = new Set<string>([...asked, "RequiredStatement"]);
  return RECORD.filter((name) => parts.has(name)).map((part) => ({ part }));
};

/** Items under the Body, where there are views to move among: a pager, one row tall. */
const PAGER: LayoutNode = { part: "Items", props: { layout: "pager" } };

/** The same as thumbnails, a strip of them, where that is what was asked for. */
const STRIP: LayoutNode = { part: "Items" };

/** Whether there is anything to move among under the Body, and as thumbnails or not. */
export type ItemsUnder = boolean | "strip";

const itemsUnder = (items: ItemsUnder): LayoutNode[] =>
  items ? [items === "strip" ? STRIP : PAGER] : [];

/** Whether a resource has what a part of a record says: a primitive is its property's name. */
export const saidBy = (part: string, properties: readonly string[]) =>
  properties.includes(`${part[0].toLowerCase()}${part.slice(1)}`);

/** The share of a Split's width what sits beside the Body takes, and the most and least. */
export const SIDE_SHARE = {
  size: "38.2%",
  min: "14rem",
  max: "24rem",
} as const;

/**
 * The share of a Split a page's words take beside it, its transcript or its translation:
 * half, as the two are read together, line by line, and no wider than a line reads well
 * (2026-12-22, Mat: "we need one for a book/document with transcript side by side").
 */
export const READ_SHARE = {
  size: "50%",
  min: "16rem",
  max: "40rem",
} as const;

/**
 * Whether a pane holds a page's text file and nothing else: a Transcript with half the
 * width (READ_SHARE), as the fitter and the composing skill give one. It has no line to
 * pick, as a recording's captions have, so its box is what the keyboard reaches
 * (`reachable`, `space.ts`).
 */
export const holdsPageText = (node: LayoutNode) =>
  "part" in node &&
  node.part === "SplitPane" &&
  node.props?.size === READ_SHARE.size &&
  Boolean(
    node.children?.length &&
      node.children.every(
        (child) => "part" in child && child.part === "Transcript",
      ),
  );

/** What a place in a work is titled by, beside others in it: the page it is on. */
export const PLACE_TITLE: LayoutNode = {
  part: "Label",
  props: { of: "canvas", as: "h2" },
};

/** The narrowest the Body's pane is before what sits beside it goes under it. */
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
 * It shows and hides the pane beside the Body, or under it where the two do not fit, so
 * the Split draws none of its own; and, a pane with a toggle, the pane's handle dragged on
 * past half its narrowest shuts it as a press does, focus going to the toggle, which opens
 * it again (WCAG 2.5.7: a press does what the drag does).
 */
export const toggleFor = (id: string): LayoutNode => ({
  part: "PanelToggle",
  props: { controls: id },
});

/**
 * The parts beside the Body, as a layout holds them: a title over a Split, the Body and,
 * where there are views to move among, Items as a pager in its first pane, and beside
 * it, in its second, what was asked for: the golden share of the Split's width (38.2%),
 * between 14rem and 24rem, so the Body leads at every width (SIDE_SHARE); or half, for
 * the words of the page in view (`reading`, READ_SHARE). The second
 * scrolls in itself (`contain: size`), so a long list never stretches the Body's pane;
 * its toggle is among the Body's controls (`toggleFor`), and its handle dragged past
 * half its narrowest shuts it. Where the two do not fit side by side, what is there to
 * read goes under the Body, in sight (`readUnder`, `space.ts`), and anything else floats
 * over it, opened by that toggle: the Split goes by its own width, never the window's, so
 * one layout holds in any frame a host gives.
 */
export function besideBody(
  side: LayoutNode[],
  {
    items,
    title,
    reading = false,
  }: { items: ItemsUnder; title?: LayoutNode; reading?: boolean },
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
            ...itemsUnder(items),
          ],
        },
        { part: "SplitHandle" },
        {
          part: "SplitPane",
          props: {
            id,
            ...(reading ? READ_SHARE : SIDE_SHARE),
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
 * by side stay level with one another, and the credit of each. A view beside others is a
 * small one, so its controls are behind one button (`collapseControls`): the five of them
 * covered the top of each picture, what was asked about with it (2026-12-30).
 */
export function underBody(
  side: LayoutNode[],
  { items, title }: { items: ItemsUnder; title?: LayoutNode },
): LayoutNode[] {
  const isCredit = (node: LayoutNode) =>
    "part" in node && node.part === "RequiredStatement";
  return [
    ...(title ? [title] : []),
    { part: "Body", props: { collapseControls: "always" } },
    ...itemsUnder(items),
    ...(side.length
      ? [
          {
            element: "div",
            props: { style: { maxHeight: BOX_MOST, overflowY: "auto" } },
            children: side,
          } as LayoutNode,
        ]
      : []),
    ...(side.some(isCredit) ? [] : [{ part: "RequiredStatement" }]),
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

/** Words for a page to write in their place: what a story to start from has for each. */
export const TO_WRITE = "…";

/**
 * A story to start from (`Passage`), as its skill says to tell one: its title, the Body, and
 * passages to write, the whole of the work first and last and a place in it between, then
 * what else was asked for, and the credit. The place is one most works have, to put the
 * story's own in, as it is the page's to choose. Of `several` works, its title is its own,
 * each passage names the work it is about, and the credit is held under the picture, where
 * it is always the one in view's.
 */
export function storyToTell(
  others: readonly LayoutNode[] = [],
  several = false,
): LayoutNode[] {
  const words: LayoutNode = {
    part: "Value",
    props: { as: "p", value: TO_WRITE },
  };
  const whole: LayoutNode = { part: "Passage", children: [words] };
  const place: LayoutNode = {
    part: "Passage",
    props: {
      ...(several && { manifestId: TO_WRITE }),
      target: "#xywh=0,0,600,400",
    },
    children: [{ part: "Label", props: { label: TO_WRITE } }, words],
  };
  const credit: LayoutNode = { part: "RequiredStatement" };
  return several
    ? [
        { part: "Label", props: { label: TO_WRITE } },
        { part: "Body" },
        credit,
        whole,
        place,
        place,
        ...others,
      ]
    : [
        { part: "Label" },
        { part: "Body" },
        whole,
        place,
        whole,
        ...others,
        credit,
      ];
}
