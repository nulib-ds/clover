/*
 * Layouts of a Split, as data, twenty and one more: its panes at the end, the start and both sides, at
 * sizes, minimums and maximums of every kind, floating where they do not fit, at a width
 * of their own, always or never, with a Body, without one, hidden by the page, with a
 * toggle of the page's, right to left, and one Split inside another (Mat, 2026-12-04:
 * "work 20 different possible layouts: right/left/both, splits of different sizes. splits
 * with different minimums/maximums … splits that always float if values are set a
 * certain way … stacking shold not be a thing. neither should a split that disappears
 * completely").
 *
 * One definition for both flavors: the harness draws each with React
 * (`app/main.tsx`, `?scene=split&layout=<key>`, by `SplitScene.tsx`) and as elements
 * (`elements/split.html?layout=<key>`, by `splitHtml` below), `specs/split-layouts.spec.ts`
 * holds each to the same rules at every width, and the docs show them all
 * (`/test/split`). Plain data and strings: nothing here imports Clover.
 */

/** What a pane holds: a part, a few words of the page's own, or a Split of its own. */
export type Holds = "body" | "panel" | "items" | "text" | { split: RowItem[] };

export interface PaneDef {
  /** Its `id`, which the specs find it by, and a toggle of the page's names. */
  id: string;
  holds: Holds;
  size?: string;
  min?: string;
  max?: string;
  /** `float`, as the attribute writes it: `"always"`, `"false"`, `"48rem"`. */
  float?: string;
  /** Its name, for its toggle. */
  label?: string;
  /** The page hides it to start. */
  hidden?: boolean;
  /** A Body's: a toggle of the page's own among its controls, for the pane it names. */
  toggles?: string;
}

export type RowItem = PaneDef | "handle";

/**
 * How a layout lies at a width: the panes over the others, and whether those left in the
 * row give up their minimums to share it (`data-tight`).
 */
export interface Lies {
  over: string[];
  tight?: boolean;
}

export interface LayoutDef {
  key: string;
  title: string;
  /** What it is there to show. */
  shows: string;
  dir?: "rtl";
  row: RowItem[];
  /** A toggle of the page's own above the Split, for the pane it names, which starts hidden. */
  toggle?: string;
  /** Its bars have nothing to move at any width, so none is ever shown. */
  still?: true;
  /** How it lies at each of `WIDTHS`. */
  lies: Record<number, Lies>;
}

/** The widths each layout is held to: a phone's, a narrow column's, a desktop's. */
export const WIDTHS = [320, 600, 1024] as const;

const BODY = (extra: Partial<PaneDef> = {}): PaneDef => ({
  id: "body",
  holds: "body",
  ...extra,
});
const PANEL = (extra: Partial<PaneDef> = {}): PaneDef => ({
  id: "panel",
  holds: "panel",
  size: "24rem",
  min: "14rem",
  ...extra,
});
const PAGES = (extra: Partial<PaneDef> = {}): PaneDef => ({
  id: "pages",
  holds: "items",
  size: "12rem",
  min: "8rem",
  label: "Pages",
  ...extra,
});
const TEXT = (id: string, extra: Partial<PaneDef> = {}): PaneDef => ({
  id,
  holds: "text",
  label: id[0].toUpperCase() + id.slice(1),
  ...extra,
});

export const SPLIT_LAYOUTS: LayoutDef[] = [
  {
    key: "end",
    title: "Panel at the end",
    shows:
      "The Body, then the Panel at its size. Where the two don’t fit, the Panel floats over the Body from the end, its toggle among the Body’s controls.",
    row: [BODY({ min: "16rem" }), "handle", PANEL()],
    lies: { 320: { over: ["panel"] }, 600: { over: [] }, 1024: { over: [] } },
  },
  {
    key: "start",
    title: "Panel at the start",
    shows:
      "The Panel first. It floats from the start, and its toggle keeps the Body’s start corner.",
    row: [PANEL(), "handle", BODY({ min: "16rem" })],
    lies: { 320: { over: ["panel"] }, 600: { over: [] }, 1024: { over: [] } },
  },
  {
    key: "both",
    title: "Both sides",
    shows:
      "Pages at the start and the Panel at the end. As it narrows, the pane that needs the most room floats first, then the other.",
    row: [
      PAGES(),
      "handle",
      BODY({ min: "16rem" }),
      "handle",
      PANEL({ size: "22rem" }),
    ],
    lies: {
      320: { over: ["pages", "panel"] },
      600: { over: ["panel"] },
      1024: { over: [] },
    },
  },
  {
    key: "both-unequal",
    title: "Both sides, unequal",
    shows:
      "A narrow pane at the start (10rem, 8rem to 16rem) and a wide one at the end (28rem, 18rem to 36rem), around a Body that keeps 20rem.",
    row: [
      PAGES({ size: "10rem", min: "8rem", max: "16rem" }),
      "handle",
      BODY({ min: "20rem" }),
      "handle",
      PANEL({ size: "28rem", min: "18rem", max: "36rem" }),
    ],
    lies: {
      320: { over: ["pages", "panel"] },
      600: { over: ["panel"] },
      1024: { over: [] },
    },
  },
  {
    key: "percent",
    title: "A share of the Split",
    shows:
      "The Panel takes half the Split, between 40% and 70% of it. Over the Body it keeps Clover’s own width, as a share has none of its own.",
    row: [
      BODY({ min: "12rem" }),
      "handle",
      PANEL({ size: "50%", min: "40%", max: "70%" }),
    ],
    lies: { 320: { over: ["panel"] }, 600: { over: [] }, 1024: { over: [] } },
  },
  {
    key: "small-minimums",
    title: "Small minimums",
    shows:
      "Minimums of 6rem and 8rem fit side by side even on a phone, so nothing floats: the panes stay in the row down to 320px.",
    row: [
      PANEL({ size: "16rem", min: "6rem" }),
      "handle",
      BODY({ min: "8rem" }),
    ],
    lies: { 320: { over: [] }, 600: { over: [] }, 1024: { over: [] } },
  },
  {
    key: "large-minimums",
    title: "Large minimums",
    shows:
      "Minimums of 30rem and 24rem need 54rem between them, so the Panel floats on anything narrower, a small laptop’s column included. On a phone the Body gives up its 30rem too: no minimum takes a pane past the Split.",
    row: [
      BODY({ min: "30rem" }),
      "handle",
      PANEL({ size: "30rem", min: "24rem" }),
    ],
    lies: {
      320: { over: ["panel"], tight: true },
      600: { over: ["panel"] },
      1024: { over: [] },
    },
  },
  {
    key: "fixed",
    title: "A fixed width",
    shows:
      "The Panel’s minimum and maximum are its size, so its bar has nothing to move and isn’t shown.",
    still: true,
    row: [
      BODY(),
      "handle",
      PANEL({ size: "20rem", min: "20rem", max: "20rem" }),
    ],
    lies: { 320: { over: ["panel"] }, 600: { over: [] }, 1024: { over: [] } },
  },
  {
    key: "two-end",
    title: "Two at the end",
    shows:
      "Two panes after the Body. The wider floats first, then both, each from the end; the outer one’s toggle keeps the Body’s corner and the other sits beside it.",
    row: [
      BODY({ min: "16rem" }),
      "handle",
      TEXT("notes", { size: "14rem", min: "10rem" }),
      "handle",
      PANEL({ size: "22rem" }),
    ],
    lies: {
      320: { over: ["notes", "panel"] },
      600: { over: ["panel"] },
      1024: { over: [] },
    },
  },
  {
    key: "always",
    title: "Always floats",
    shows:
      'float="always": the Panel floats at every width, however much room there is, and the Body has the whole row.',
    row: [BODY(), PANEL({ size: "22rem", float: "always" })],
    lies: {
      320: { over: ["panel"] },
      600: { over: ["panel"] },
      1024: { over: ["panel"] },
    },
  },
  {
    key: "always-start",
    title: "Always floats, from the start",
    shows:
      "Pages that always float from the start, named by their label, beside nothing.",
    row: [PAGES({ size: "14rem", float: "always" }), BODY()],
    lies: {
      320: { over: ["pages"] },
      600: { over: ["pages"] },
      1024: { over: ["pages"] },
    },
  },
  {
    key: "never",
    title: "Never floats",
    shows:
      'float="false": the Panel stays in the row. Where the two don’t fit, they share the width in proportion to the room each needs, side by side, and the bar goes.',
    row: [
      BODY({ min: "16rem" }),
      "handle",
      PANEL({ size: "20rem", min: "12rem", float: "false" }),
    ],
    lies: {
      320: { over: [], tight: true },
      600: { over: [] },
      1024: { over: [] },
    },
  },
  {
    key: "width",
    title: "Floats under a width",
    shows:
      'float="48rem": the Panel floats while the Split is narrower than 48rem, though the two would fit sooner.',
    row: [BODY(), "handle", PANEL({ size: "22rem", float: "48rem" })],
    lies: {
      320: { over: ["panel"] },
      600: { over: ["panel"] },
      1024: { over: [] },
    },
  },
  {
    key: "no-body",
    title: "No Body",
    shows:
      "Two panes of the page’s own. The sized one floats; with no Body to hold its toggle, the Split has it along its own top, and the pane has a close button of its own.",
    row: [
      TEXT("reading"),
      "handle",
      TEXT("notes", { size: "18rem", min: "12rem" }),
    ],
    lies: { 320: { over: ["notes"] }, 600: { over: [] }, 1024: { over: [] } },
  },
  {
    key: "no-body-both",
    title: "No Body, both sides",
    shows:
      "Three panes of the page’s own, a sized one on each side. Each has its toggle at its own end of the Split’s top.",
    row: [
      TEXT("outline", { size: "12rem", min: "10rem" }),
      "handle",
      TEXT("reading"),
      "handle",
      TEXT("notes", { size: "16rem", min: "12rem" }),
    ],
    lies: {
      320: { over: ["outline", "notes"] },
      600: { over: ["notes"] },
      1024: { over: [] },
    },
  },
  {
    key: "all-sized",
    title: "Every pane sized",
    shows:
      "Each pane has a size and none holds a Body. One always stays: the widest, here the middle one, so the Split is never empty. Narrower than its size, it takes the width there is.",
    row: [
      TEXT("index", { size: "14rem" }),
      "handle",
      TEXT("page", { size: "30rem" }),
      "handle",
      TEXT("notes", { size: "16rem" }),
    ],
    lies: {
      320: { over: ["index", "notes"], tight: true },
      600: { over: ["index", "notes"] },
      1024: { over: [] },
    },
  },
  {
    key: "all-unsized",
    title: "No pane sized",
    shows:
      "Three panes with no size share the row equally, at every width, and none floats. Their bars size nothing, so none is shown.",
    still: true,
    row: [
      TEXT("first", { label: undefined }),
      "handle",
      TEXT("second", { label: undefined }),
      "handle",
      TEXT("third", { label: undefined }),
    ],
    lies: {
      320: { over: [], tight: true },
      600: { over: [], tight: true },
      1024: { over: [] },
    },
  },
  {
    key: "page-toggle",
    title: "A toggle of the page’s",
    shows:
      "The page has its own PanelToggle among the Body’s controls, naming the Panel’s pane. Beside the Body it shows and hides the pane; over the Body it opens the pane there, and the Split draws no toggle of its own.",
    row: [
      BODY({ min: "16rem", toggles: "info" }),
      "handle",
      PANEL({ id: "info", size: "22rem" }),
    ],
    lies: { 320: { over: ["info"] }, 600: { over: [] }, 1024: { over: [] } },
  },
  {
    key: "page-hidden",
    title: "Hidden by the page",
    shows:
      "A pane the page keeps hidden until its own button, above the Split, shows it. Over the others it stays out of sight the same way, and that button opens it there.",
    toggle: "notes",
    row: [
      TEXT("reading"),
      "handle",
      TEXT("notes", { size: "18rem", hidden: true }),
    ],
    lies: { 320: { over: ["notes"] }, 600: { over: [] }, 1024: { over: [] } },
  },
  {
    key: "rtl",
    title: "Right to left",
    shows:
      "Both sides in a page that reads right to left: the start is the right, and each pane floats from its own edge.",
    dir: "rtl",
    row: [
      PAGES(),
      "handle",
      BODY({ min: "16rem" }),
      "handle",
      PANEL({ size: "22rem" }),
    ],
    lies: {
      320: { over: ["pages", "panel"] },
      600: { over: ["panel"] },
      1024: { over: [] },
    },
  },
  {
    key: "nested",
    title: "A Split in a Split",
    shows:
      "The pane beside the Panel holds a Split of its own, Pages and the Body. Each Split measures its own width, so the inner one floats its Pages while the outer still fits.",
    row: [
      {
        id: "work",
        holds: {
          split: [PAGES(), "handle", BODY({ min: "16rem" })],
        },
        min: "20rem",
      },
      "handle",
      PANEL({ size: "22rem" }),
    ],
    lies: {
      320: { over: ["pages", "panel"] },
      600: { over: ["pages"] },
      1024: { over: [] },
    },
  },
];

export const layoutOf = (key: string | null | undefined) =>
  SPLIT_LAYOUTS.find((layout) => layout.key === key) ?? SPLIT_LAYOUTS[0];

/** Every pane of a row, those of a Split inside one too. */
export const panesOf = (row: RowItem[]): PaneDef[] =>
  row.flatMap((item) =>
    item === "handle"
      ? []
      : typeof item.holds === "object"
        ? [item, ...panesOf(item.holds.split)]
        : [item],
  );

/** A text pane's words: a heading, a paragraph and a button, so focus has somewhere to be. */
export const wordsOf = (pane: PaneDef) => {
  const name = pane.label ?? pane.id[0].toUpperCase() + pane.id.slice(1);
  return {
    heading: name,
    text: `A pane of the page’s own, called ${name}, with a few lines of text in it so that it has something to wrap and something to scroll.`,
    button: `A button in ${name}`,
  };
};

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const attribute = (name: string, value: string | undefined) =>
  value === undefined ? "" : ` ${name}="${escape(value)}"`;

function holdsHtml(pane: PaneDef): string {
  if (typeof pane.holds === "object") return rowHtml(pane.holds.split);
  switch (pane.holds) {
    case "body":
      return `<clover-body style="height: 100%">${
        pane.toggles
          ? `<clover-panel-toggle controls="${escape(pane.toggles)}"></clover-panel-toggle>`
          : ""
      }</clover-body>`;
    case "panel":
      return `<clover-panel></clover-panel>`;
    case "items":
      return `<clover-items layout="list"></clover-items>`;
    default: {
      const words = wordsOf(pane);
      return `<div class="words"><h3>${escape(words.heading)}</h3><p>${escape(words.text)}</p><button type="button">${escape(words.button)}</button></div>`;
    }
  }
}

function rowHtml(row: RowItem[]): string {
  return `<clover-split style="height: 100%">${row
    .map((item) =>
      item === "handle"
        ? `<clover-split-handle></clover-split-handle>`
        : `<clover-split-pane${attribute("id", item.id)}${attribute("size", item.size)}${attribute("min", item.min)}${attribute("max", item.max)}${attribute("float", item.float)}${attribute("label", item.label)}${item.hidden ? " hidden" : ""}${
            item.holds === "body" || typeof item.holds === "object"
              ? ""
              : ` style="overflow-y: auto"`
          }>${holdsHtml(item)}</clover-split-pane>`,
    )
    .join("")}</clover-split>`;
}

/** A layout as elements: a root over `content`, its Split 28rem tall. */
export function splitHtml(layout: LayoutDef, content: string): string {
  return `<clover-root iiif-content="${escape(content)}"${attribute("dir", layout.dir)}>${
    layout.toggle
      ? `<p class="above"><clover-panel-toggle controls="${escape(layout.toggle)}" label="${escape(
          wordsOf(
            panesOf(layout.row).find((pane) => pane.id === layout.toggle)!,
          ).heading,
        )}"></clover-panel-toggle></p>`
      : ""
  }<div class="split-box">${rowHtml(layout.row)}</div></clover-root>`;
}
