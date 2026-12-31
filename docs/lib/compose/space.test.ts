import { describe, expect, it } from "vitest";

import { READ_SHARE, SIDE_SHARE, VIEW_LEAST } from "./arrange";
import { catalog } from "./catalog";
import {
  type ComposedLayout,
  type Layout,
  type LayoutNode,
  type Props,
  checkLayout,
  nodesOf,
} from "./layout";
import { SPACES, between, hasBox, inRows, spaced } from "./space";

import {
  UNDER_BOX_CLASS,
  UNDER_CLASS,
  UNDER_INSET_CLASS,
} from "../../../packages/clover/mcp/src/sheet";

/** A column of parts, a space between each, or none. */
const column = (space?: "s" | "m" | "l") => ({
  display: "flex",
  flexDirection: "column",
  ...(space && { gap: `var(--clover-space-${space})` }),
});

/** Neighbors that belong together, as they are grouped. */
const group = (
  space: "s" | "m" | "l" | undefined,
  ...children: LayoutNode[]
): LayoutNode => ({
  element: "div",
  props: { className: "clover-group", style: column(space) },
  children,
});

/** A record's links, `xs` apart, each as wide as its words, after its facts or alone. */
const links = (after: boolean, ...children: LayoutNode[]): LayoutNode => ({
  element: "div",
  props: {
    className: after ? "clover-group clover-links" : "clover-group",
    style: {
      display: "flex",
      flexDirection: "column",
      gap: "var(--clover-space-xs)",
      alignItems: "start",
    },
  },
  children,
});

const part = (name: string, props?: Record<string, unknown>): LayoutNode => ({
  part: name,
  ...(props && { props }),
});
const title = part("Label", { as: "h2" });
const summary = part("Summary");
const body = part("Body");
const pager = part("Items", { layout: "pager" });
const pane = (
  children: LayoutNode[],
  props?: Record<string, unknown>,
): LayoutNode => ({
  part: "SplitPane",
  ...(props && { props }),
  children,
});
/** What the view's pane takes, where neither pane says how wide it is. */
const LEADS = { min: VIEW_LEAST };
/** What a pane of words beside the view takes, which goes under it on a phone. */
const UNDER = { className: UNDER_INSET_CLASS, float: "never" };
/** And one that scrolls beside it, as tall as it, which has a height of its own there. */
const UNDER_BOXED = {
  ...UNDER,
  className: `${UNDER_INSET_CLASS} ${UNDER_BOX_CLASS}`,
};
const split = (...children: LayoutNode[]): LayoutNode => ({
  part: "Split",
  children,
});
const HANDLE = part("SplitHandle");

/** A layout of parts, spaced. */
const laid = (layout: Layout) => spaced(layout) as ComposedLayout;

/** The props of the node at `path`, indices through `children` from the layout's parts. */
function propsAt(layout: Layout, ...path: number[]) {
  if ("viewer" in layout) throw new Error("A layout of parts.");
  let nodes = layout.parts;
  let node: LayoutNode | undefined;
  for (const index of path) {
    node = nodes[index];
    nodes = node.children ?? [];
  }
  return node?.props;
}

describe("between", () => {
  it("sets things nearer the more they belong together", () => {
    const canvas = part("Label", { of: "canvas" });
    const cases: [LayoutNode, LayoutNode, string][] = [
      // A title and its summary, the lines of one heading, a picture and its title.
      [title, summary, "s"],
      [canvas, part("Summary", { of: "canvas" }), "s"],
      [part("Thumbnail"), title, "s"],
      // The pager moves the view and keeps room of its own; a record's facts are rows.
      [body, pager, "none"],
      [part("Metadata"), part("RequiredStatement"), "none"],
      [part("Metadata"), part("Rights"), "none"],
      // Its links are nearer one another than a row is to the next.
      [part("Rights"), part("Homepage"), "xs"],
      // A layout's own steps are by each other, and by the view they move.
      [part("Previous"), part("Next"), "s"],
      [body, part("Next"), "s"],
      [part("Position"), canvas, "m"],
      [title, part("Next"), "l"],
      // The view, its strip and its caption.
      [body, part("Items"), "m"],
      [body, canvas, "m"],
      [canvas, part("Canvas"), "m"],
      [pager, canvas, "m"],
      // One region and the next: the title of the work is not a caption.
      [summary, body, "l"],
      [title, body, "l"],
      [body, part("Metadata"), "l"],
      [part("Items", { layout: "grid" }), body, "l"],
      [part("Annotations"), part("Contents"), "l"],
      // What the work is called, and what the Canvas in view is, are two things.
      [title, canvas, "l"],
    ];
    for (const [a, b, space] of cases) {
      expect([a, b, between(a, b)]).toEqual([a, b, space]);
      expect([b, a, between(b, a)]).toEqual([b, a, space]);
    }
  });

  it("sets the page's own words with what they are beside", () => {
    const own = part("Value", { value: "Two prints from one series." });
    const heading = part("Label", { label: "Waves and calm" });
    // Under a title, a sentence more of it, and so is one more after that.
    const page = part("Label", { of: "canvas" });
    for (const over of [title, heading, page, summary, own])
      expect([over, between(over, own)]).toEqual([over, "s"]);
    expect(between(heading, title)).toBe("s");
    // Under the view, its caption; over it, a title or a welcome, a region of its own.
    for (const words of [own, heading, part("Summary", { value: "July 3" })]) {
      expect([words, between(body, words)]).toEqual([words, "m"]);
      expect([words, between(words, body)]).toEqual([words, "l"]);
    }
    expect(between(pager, own)).toBe("m");
    expect(between(own, part("Metadata"))).toBe("m");
    expect(between(part("Annotations"), own)).toBe("l");
  });

  it("knows an element by what it holds, where that is one thing", () => {
    const header: LayoutNode = { element: "header", children: [title] };
    expect(between(header, summary)).toBe("s");
    const box: LayoutNode = { element: "div", children: [body, pager] };
    expect(between(box, part("Items"))).toBe("m");
    // Of several kinds, it is a region of its own.
    const mixed: LayoutNode = {
      element: "aside",
      children: [summary, part("Metadata")],
    };
    expect(between(mixed, part("Metadata"))).toBe("l");
  });

  /*
   * A new part is one of these, a region of its own beside anything, or has its line in
   * `KINDS`, which says what it is to its neighbors.
   */
  it("knows every part, a region of its own where it belongs with no other", () => {
    const others = [title, body, part("Items"), part("Metadata")];
    const regions = catalog()
      .parts.map(({ name }) => name)
      .filter((name) =>
        others.every((other) => between(part(name), other) === "l"),
      );
    expect(regions.sort()).toEqual(
      [
        ...["About", "Annotations", "Collection", "CollectionSelect"],
        ...["Contents", "Download", "Inset", "Language", "Map", "Panel"],
        ...["PanelToggle", "Passage", "ReadMore", "Search", "Split"],
        "SplitHandle",
        ...["SplitPane", "Status", "Tab", "Tip", "Transcript"],
      ].sort(),
    );
  });
});

describe("spaced", () => {
  it("writes Clover's spaces as its own properties, never figures", () => {
    expect(SPACES).toEqual({
      xs: "var(--clover-space-xs)",
      s: "var(--clover-space-s)",
      m: "var(--clover-space-m)",
      l: "var(--clover-space-l)",
      xl: "var(--clover-space-xl)",
      inset: "var(--clover-inset)",
    });
  });

  it("groups what belongs together, its regions l apart", () => {
    const facts = [part("Metadata"), part("RequiredStatement")];
    expect(spaced({ parts: [title, summary, body, pager, ...facts] })).toEqual({
      root: { style: column("l") },
      parts: [
        group("s", title, summary),
        group(undefined, body, pager),
        group(undefined, ...facts),
      ],
    });
    // Alike all along, they are one column, with no group inside it.
    expect(spaced({ parts: [title, summary] })).toEqual({
      root: { style: column("s") },
      parts: [title, summary],
    });
    // A strip and a caption are the view's, nearer than the next region.
    const strip = part("Items");
    const caption = part("Label", { of: "canvas" });
    expect(laid({ parts: [title, caption, body, strip] }).parts).toEqual([
      title,
      group("m", caption, body, strip),
    ]);
    // A record's links after its facts are a group of their own, one or several, which
    // the sheet lines up with the facts' values; links alone line up at their start.
    const [rights, home] = [part("Rights"), part("Homepage")];
    for (const run of [[rights], [rights, home]])
      expect(laid({ parts: [body, ...facts, ...run] }).parts).toEqual([
        body,
        group(undefined, ...facts, links(true, ...run)),
      ]);
    expect(laid({ parts: [body, rights, home] }).parts).toEqual([
      body,
      links(false, rights, home),
    ]);
    expect(laid({ parts: [body, home] }).parts).toEqual([body, home]);
    // Groups nest: the view and its pager, then the caption a little under them.
    expect(laid({ parts: [title, body, pager, caption] }).parts).toEqual([
      title,
      group("m", group(undefined, body, pager), caption),
    ]);
  });

  it("sets a layout's own steps in a row, by the view they move", () => {
    const steps = [part("Previous"), part("Position"), part("Next")];
    const row: LayoutNode = {
      element: "div",
      props: {
        className: "clover-group",
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "var(--clover-space-s)",
        },
      },
      children: steps,
    };
    expect(laid({ parts: [title, body, ...steps] }).parts).toEqual([
      title,
      group("s", body, row),
    ]);
    // Among words alone, they start where the words do.
    const [, among] = laid({ parts: [part("Annotations"), ...steps] }).parts;
    expect(among.props?.style).not.toHaveProperty("justifyContent");
    // One alone is where it is.
    expect(laid({ parts: [body, part("Next")] })).toEqual({
      root: { style: column("s") },
      parts: [body, part("Next")],
    });
  });

  /*
   * Side by side, a title of two lines beside one of one would set two views at two
   * heights: what is over the view is a row of the grid they are all in (`subgrid`).
   */
  it("starts each view side by side where the next one does", () => {
    const resources = [
      "https://example.org/a.json",
      "https://example.org/b.json",
    ];
    const facts = [part("Metadata"), part("Rights")];
    const several = (parts: LayoutNode[], root?: ComposedLayout["root"]) =>
      laid({ resources, parts, ...(root && { root }) });
    const rows = {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      gridTemplateRows: "subgrid",
      gridRow: "span 2",
      gap: "var(--clover-space-l)",
    };
    const below = group(
      "l",
      body,
      group(undefined, facts[0], links(true, facts[1])),
    );
    const lined = several([title, summary, body, ...facts]);
    expect(lined).toEqual({
      resources,
      root: { style: rows },
      parts: [group("s", title, summary), below],
    });
    expect(inRows(lined)).toBe(true);
    // Whatever is over it is one row, and the Root's own style stays.
    expect(
      several([title, part("Map"), body], { style: { color: "#333" } }),
    ).toEqual({
      resources,
      root: { style: { color: "#333", ...rows } },
      parts: [group("l", title, part("Map")), body],
    });
    // With nothing over the view, or a Root that lays out its own, each is a column.
    for (const layout of [
      several([body, ...facts]),
      several([title, body], { style: { display: "flex" } }),
      several([title, body], { style: { gap: 0 } }),
      laid({ parts: [title, body] }),
    ])
      expect(inRows(layout), JSON.stringify(layout)).toBe(false);
  });

  it("leaves a part alone, one with no Root, and the Viewer", () => {
    expect(spaced({ parts: [body] })).toEqual({ parts: [body] });
    for (const name of ["Map", "Value"]) {
      const alone: Layout = { root: false, parts: [part(name)] };
      expect(spaced(alone)).toEqual(alone);
      expect(hasBox(alone)).toBe(false);
    }
    // A Root held to a height, whose column would shrink its parts to fit it, is spaced in
    // a `div` inside it, as any box is.
    const held: Layout = {
      root: { style: { height: "100vh", overflowY: "auto" } },
      parts: [title, body],
    };
    expect(spaced(held)).toEqual({ ...held, parts: [group("l", title, body)] });
    // The Viewer spaces its own, in its template.
    const viewer = { viewer: { template: "Default" } };
    expect(spaced(viewer)).toBe(viewer);
  });

  it("gives parts with no Root a box that stands for it, which the sheet and a look find", () => {
    const several: Layout = { root: false, parts: [title, part("Canvas")] };
    expect(hasBox(several)).toBe(true);
    expect(laid(several).parts).toEqual([
      {
        element: "div",
        props: { className: "clover-layout", style: column("l") },
        children: [title, part("Canvas")],
      },
    ]);
    // What has no words is a column all the same, with nothing for the sheet to set.
    const seen: Layout = {
      root: false,
      parts: [part("Canvas"), part("Map")],
    };
    expect(hasBox(seen)).toBe(false);
    expect(propsAt(spaced(seen), 0)).toEqual({ style: column("l") });
    // The one element they are in is the box, after its own class.
    const inside: Layout = {
      root: false,
      parts: [
        {
          element: "section",
          props: { className: "slide" },
          children: [title, part("Canvas")],
        },
      ],
    };
    expect(propsAt(spaced(inside), 0)).toEqual({
      className: "clover-layout slide",
      style: column("l"),
    });
    // A look has something to be worn on, but where it is worn around several.
    const worn: Layout = {
      root: false,
      styling: { background: "#4e2a84" },
      parts: [part("Canvas")],
    };
    expect(propsAt(spaced(worn), 0)).toMatchObject({
      className: "clover-layout",
    });
    const around = { ...worn, resources: ["a", "b"] };
    expect(spaced(around)).toEqual(around);
    for (const layout of [several, seen, inside, worn])
      expect(spaced(spaced(layout))).toEqual(spaced(layout));
  });

  it("starts the views of a grid's boxes level, whatever is over each", () => {
    const canvas = part("Canvas");
    const facts = part("Metadata", { value: [] });
    const work = (
      props?: Record<string, unknown>,
      ...children: LayoutNode[]
    ): LayoutNode => ({
      element: "section",
      ...(props && { props }),
      children: children.length ? children : [title, summary, canvas, facts],
    });
    const grid = (style: object, ...children: LayoutNode[]): Layout => ({
      root: false,
      parts: [{ element: "div", props: { style }, children }],
    });
    const columns = { display: "grid", gridTemplateColumns: "1fr 1fr" };
    const layout = laid(grid(columns, work(), work()));
    expect(propsAt(layout, 0)).toMatchObject({
      style: { gap: "var(--clover-space-xl)" },
    });
    const [first, second] = layout.parts[0].children!;
    expect(first).toEqual({
      element: "section",
      props: {
        style: {
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr)",
          gridTemplateRows: "subgrid",
          gridRow: "span 2",
          gap: "var(--clover-space-l)",
        },
      },
      children: [group("s", title, summary), group("l", canvas, facts)],
    });
    expect(second).toEqual(first);
    expect(spaced(layout)).toEqual(layout);
    // Not where one has nothing over its view or no view, or the layout says otherwise.
    for (const other of [
      grid(columns, work(), work({}, canvas, facts)),
      grid(columns, work(), work({}, title, summary)),
      grid(columns, work(), work({ style: { display: "block" } })),
      grid(columns, work(), work({ style: { gridRow: "1 / 3" } })),
      grid({ ...columns, alignItems: "end" }, work(), work()),
      grid({ display: "flex" }, work(), work()),
    ])
      expect(JSON.stringify(spaced(other))).not.toContain("subgrid");
    // A gap of its own is kept, and the views are level all the same.
    const own = spaced(grid({ ...columns, gap: "3rem" }, work(), work()));
    expect(propsAt(own, 0)).toMatchObject({ style: { gap: "3rem" } });
    expect(JSON.stringify(own)).toContain("subgrid");
  });

  it("starts a pager where the words around it do, and centers it under the view", () => {
    const [words] = laid({
      parts: [{ element: "header", children: [title, pager] }, body],
    }).parts;
    expect(words.children![1].props).toEqual({
      layout: "pager",
      style: { display: "flex", justifyContent: "start" },
    });
    expect(laid({ parts: [body, pager] }).parts[1].props).toEqual({
      layout: "pager",
    });
  });

  it("keeps what sits beside the Body the region's inset from it, on its side", () => {
    const words = pane([summary]);
    const after = spaced({ parts: [split(pane([body]), HANDLE, words)] });
    // The Body runs to the bar, as in Default.
    expect(propsAt(after, 0, 0)).toEqual(LEADS);
    expect(propsAt(after, 0, 2)).toEqual({
      ...SIDE_SHARE,
      ...UNDER,
      style: { paddingInlineStart: "var(--clover-inset)" },
    });
    const before = spaced({ parts: [split(words, HANDLE, pane([body]))] });
    expect(propsAt(before, 0, 0)).toEqual({
      ...SIDE_SHARE,
      style: { paddingInlineEnd: "var(--clover-inset)" },
    });
    // A pane between two keeps the inset on both sides; one holding nothing, none.
    const three = spaced({
      parts: [split(pane([body]), HANDLE, words, HANDLE, words, pane([]))],
    });
    expect(propsAt(three, 0, 2)).toEqual({
      ...UNDER,
      style: { paddingInline: "var(--clover-inset)" },
    });
    expect(propsAt(three, 0, 5)).toBeUndefined();
    // What the Body draws with runs to the bar too, however deep it is.
    const canvas = spaced({
      parts: [
        split(
          pane([{ element: "div", children: [part("Canvas")] }]),
          pane([part("Search")]),
        ),
      ],
    });
    expect(propsAt(canvas, 0, 0)).toEqual(LEADS);
  });

  it("has the view lead: what sits beside it takes the golden share, where neither says", () => {
    const given = (view?: Props, side?: Props, held = pane([body], view)) =>
      laid({ parts: [split(held, HANDLE, pane([summary], side))] }).parts[0]
        .children!;
    const [view, , side] = given();
    expect(view.props).toEqual({ min: "16rem" });
    expect(side.props).toMatchObject({
      size: "38.2%",
      min: "14rem",
      max: "24rem",
    });
    // The other way about too, and never where a pane says, or where no view leads.
    for (const [a, b] of [
      [{ size: "50%" }, undefined],
      [undefined, { size: "20rem" }],
      [undefined, { max: "30rem" }],
      [{ min: "10rem" }, undefined],
      [undefined, { float: "always" }],
    ]) {
      const [one, , other] = given(a, b);
      expect(one.props ?? {}).toEqual(a ?? {});
      const { style, ...rest } = other.props ?? {};
      expect(style).toBeDefined();
      // One that says how it floats is left to, at every width.
      expect(rest).toEqual({ ...(b && "float" in b ? {} : UNDER), ...b });
    }
    const [words] = given(undefined, undefined, pane([title]));
    expect(words.props).not.toHaveProperty("min");
    const again = spaced({ parts: [split(pane([body]), pane([summary]))] });
    expect(spaced(again)).toEqual(again);
  });

  it("groups what a pane holds inside it, as the pane is the Split's to lay out", () => {
    const [{ children }] = laid({
      parts: [
        split(
          pane([body, pager]),
          HANDLE,
          pane([title, summary, part("Metadata")]),
        ),
      ],
    }).parts;
    expect(children![0]).toEqual(pane([group(undefined, body, pager)], LEADS));
    expect(children![2].children).toEqual([
      group("m", group("s", title, summary), part("Metadata")),
    ]);
  });

  it("has a list's pane scroll, so the view stays in sight as an entry is picked", () => {
    const list = laid({
      parts: [split(pane([body]), HANDLE, pane([part("Annotations")]))],
    });
    expect(propsAt(list, 0, 2)).toEqual({
      ...SIDE_SHARE,
      ...UNDER_BOXED,
      style: {
        contain: "size",
        overflowY: "auto",
        paddingInlineStart: "var(--clover-inset)",
      },
    });
    // With no view to be as tall as, each grows as tall as a list under a Body.
    const lists = laid({
      parts: [
        body,
        split(pane([part("Transcript")]), HANDLE, pane([part("Contents")])),
      ],
    });
    for (const at of [0, 2])
      expect(propsAt(lists, 1, at)!.style).toMatchObject({
        maxHeight: "24rem",
        overflowY: "auto",
      });
    // A page's own words are read as a record's are: a story beside its picture, in one
    // paragraph or in several, and never a line or two.
    const said = part("Value", { value: "Written in 1938." });
    const story = part("Value", {
      value: "The wave stands over it. ".repeat(9),
    });
    const beside = (nodes: LayoutNode[]) =>
      propsAt(laid({ parts: [split(pane([body]), pane(nodes))] }), 0, 1)!.style;
    for (const nodes of [
      [story, story, story],
      [{ element: "div", children: [title, story, story, story] }],
      [part("Annotations"), said],
    ] as LayoutNode[][])
      expect(beside(nodes)).toMatchObject({ overflowY: "auto" });
    expect(beside([said])).not.toHaveProperty("overflowY");
    // What is not all to read through is as tall as it is: a strip.
    for (const other of [
      part("Items"),
      { element: "p", children: [] } as unknown as LayoutNode,
    ])
      expect(
        propsAt(
          laid({
            parts: [split(pane([body]), pane([part("Annotations"), other]))],
          }),
          0,
          1,
        )!.style,
      ).not.toHaveProperty("overflowY");
    // One a layout holds to a height keeps its own.
    const own = laid({
      parts: [
        split(
          pane([body]),
          HANDLE,
          pane([part("Annotations")], { style: { maxHeight: "40rem" } }),
        ),
      ],
    });
    expect(propsAt(own, 0, 2)!.style).toEqual({
      maxHeight: "40rem",
      paddingInlineStart: "var(--clover-inset)",
    });
  });

  it("has a record's pane scroll as a list's does, and take the keyboard's focus", () => {
    // Beside the view, as tall as it, a long record never leaving it alone at its top.
    const facts = part("Metadata");
    const scrolls = {
      contain: "size",
      overflowY: "auto",
      paddingInlineStart: "var(--clover-inset)",
    };
    // A description in it is given whole: the pane has the room.
    const whole = { ...scrolls, "--clover-summary-lines": "none" };
    const named = {
      ...SIDE_SHARE,
      ...UNDER_BOXED,
      role: "group",
      "aria-label": "Details",
      tabIndex: 0,
    };
    const beside = (...held: LayoutNode[]) =>
      propsAt(laid({ parts: [split(pane([body]), pane(held))] }), 0, 1);
    for (const [held, style] of [
      [[facts], scrolls],
      [[title, summary, facts, part("Rights")], whole],
      [[{ element: "section", children: [summary, facts] }], whole],
      [[{ part: "ReadMore", children: [facts] }], scrolls],
    ] as [LayoutNode[], object][])
      expect(beside(...held)).toEqual({ ...named, style });
    // A list's own entries take focus, so its pane needs none.
    expect(beside(part("Annotations"), summary)).toEqual({
      ...SIDE_SHARE,
      ...UNDER_BOXED,
      style: whole,
    });
    // A few words are as tall as they are.
    expect(beside(title, summary)).toEqual({
      ...SIDE_SHARE,
      ...UNDER,
      style: { paddingInlineStart: "var(--clover-inset)" },
    });
  });

  it("has the text of a page's pane take the keyboard's focus, as it has no line to pick", () => {
    const pane = (share: object, ...held: LayoutNode[]) => {
      const props = {
        ...propsAt(
          laid({
            parts: [
              split(
                { part: "SplitPane", children: [body] },
                { part: "SplitPane", props: { ...share }, children: held },
              ),
            ],
          }),
          0,
          1,
        ),
      } as Record<string, unknown>;
      return props;
    };
    const transcript = part("Transcript");
    const named = {
      role: "group",
      "aria-label": "Transcript",
      tabIndex: 0,
    };
    expect(pane(READ_SHARE, transcript)).toMatchObject(named);
    // A recording's captions are lines to pick, and so are a list's entries.
    for (const props of [
      pane(SIDE_SHARE, transcript),
      pane(READ_SHARE, part("Annotations")),
      pane(READ_SHARE, transcript, part("Annotations")),
    ])
      expect(props).not.toHaveProperty("tabIndex");
  });

  it("gives a box of words that scrolls the keyboard's focus, and a name", () => {
    const box = (
      element: "aside" | "div" | "section",
      style: object,
      ...children: LayoutNode[]
    ): LayoutNode => ({ element, props: { style }, children });
    const reached = (node: LayoutNode) => {
      const props = { ...laid({ parts: [body, node] }).parts[1].props };
      delete props.style;
      return props;
    };
    const facts = part("Metadata");
    for (const style of [
      { maxHeight: "20rem", overflowY: "auto" },
      { height: "20rem", overflow: "hidden auto" },
      { "max-block-size": "20rem", "overflow-block": "scroll" },
    ])
      expect(reached(box("div", style, facts))).toEqual({
        role: "group",
        "aria-label": "Details",
        tabIndex: 0,
      });
    const scrolls = { maxHeight: "20rem", overflowY: "auto" };
    // An element with a role of its own keeps it.
    for (const element of ["aside", "section"] as const)
      expect(reached(box(element, scrolls, facts))).toEqual({
        "aria-label": "Details",
        tabIndex: 0,
      });
    // Not one with something in it that takes focus, nor one that never scrolls down.
    for (const node of [
      box("div", scrolls, part("Search")),
      box("div", scrolls, box("div", {}, part("Panel"))),
      box("div", { maxHeight: "20rem", overflow: "hidden" }, facts),
      box("div", { overflowX: "auto" }, facts),
    ])
      expect(reached(node)).toEqual({});
    // A description in one is given whole, in a layout's own box that scrolls too.
    const long = box("div", scrolls, summary, facts);
    expect(
      (laid({ parts: [body, long] }).parts[1].props!.style as object)[
        "--clover-summary-lines" as never
      ],
    ).toBe("none");
    // Wherever it is in the layout, the Root's own parts alone too.
    const deep: Layout = {
      root: false,
      parts: [box("div", {}, box("div", scrolls, facts))],
    };
    expect(propsAt(spaced(deep), 0, 0)).toMatchObject({ tabIndex: 0 });
    expect(spaced(spaced(deep))).toEqual(spaced(deep));
  });

  it("leaves a Panel its own inset, and gives what sits with it the same", () => {
    const layout = laid({
      parts: [
        split(
          pane([body]),
          HANDLE,
          pane([part("Panel"), part("Map")], {
            style: { contain: "size", overflowY: "auto" },
          }),
        ),
      ],
    });
    expect(propsAt(layout, 0, 2)).toEqual({
      ...SIDE_SHARE,
      style: { contain: "size", overflowY: "auto" },
    });
    const [held] = layout.parts[0].children![2].children!;
    expect(held).toEqual(
      group(
        "l",
        part("Panel"),
        part("Map", { style: { marginInline: "var(--clover-inset)" } }),
      ),
    );
  });

  it("spaces the page's elements as the Root, a box that scrolls or one a toggle hides from inside", () => {
    const layout = laid({
      parts: [
        {
          element: "header",
          props: { className: "top" },
          children: [title, summary],
        },
        {
          element: "div",
          props: { style: { maxHeight: "24rem", overflowY: "auto" } },
          children: [part("Panel"), part("Map")],
        },
        { element: "aside", children: [part("Metadata")] },
        {
          element: "section",
          props: { id: "more" },
          children: [summary, part("Metadata")],
        },
        {
          part: "Body",
          children: [part("PanelToggle", { controls: "more" })],
        },
      ],
    });
    expect(layout.parts[0]).toEqual({
      element: "header",
      props: { className: "top", style: column("s") },
      children: [title, summary],
    });
    // One part, nothing to space.
    expect(propsAt(layout, 2)).toBeUndefined();
    // A column would shrink its parts to fit the box: the column is inside it.
    expect(layout.parts[1]).toEqual({
      element: "div",
      props: { style: { maxHeight: "24rem", overflowY: "auto" } },
      children: [group("l", part("Panel"), part("Map"))],
    });
    // A `display` of its own would keep it shown while its toggle hides it.
    expect(layout.parts[3]).toEqual({
      element: "section",
      props: { id: "more" },
      children: [group("m", summary, part("Metadata"))],
    });
  });

  it("holds where a layout says otherwise: its own spaces, its own display", () => {
    const own: Layout = {
      root: { style: { gap: 0 } },
      parts: [
        {
          element: "div",
          props: { style: { "row-gap": "2rem" } },
          children: [title, summary],
        },
        {
          element: "div",
          props: { style: { display: "block" } },
          children: [part("Rights"), part("Homepage")],
        },
        split(
          pane([body], { size: "50%" }),
          pane([summary], { style: { padding: 0 } }),
        ),
      ],
    };
    // All but where its words go on a phone, which is no space of its own.
    expect(spaced(own)).toEqual({
      ...own,
      parts: own.parts.with(-1, {
        ...split(
          pane([body], { size: "50%" }),
          pane([summary], { float: "never", style: { padding: 0 } }),
        ),
        props: { className: UNDER_CLASS },
      }),
    });
    // A pane's own padding is its inset, and what it holds is spaced in it.
    const padded = split(
      pane([body]),
      pane([title, summary], { style: { padding: "2rem" } }),
    );
    expect(laid({ parts: [padded] }).parts[0].children![1]).toEqual(
      pane([group("s", title, summary)], {
        ...SIDE_SHARE,
        float: "never",
        style: { padding: "2rem" },
      }),
    );
    // Laid out as flex or grid of its own, it takes the gap alone: regions, one of them
    // the view, l apart, and what is less m.
    const columns = { display: "grid", gridTemplateColumns: "2fr 1fr" };
    expect(
      laid({
        root: { style: columns },
        parts: [body, part("Metadata")],
      }).root,
    ).toEqual({ style: { ...columns, gap: "var(--clover-space-l)" } });
    expect(
      laid({
        parts: [
          body,
          {
            element: "footer",
            props: { style: { display: "flex" } },
            children: [part("Rights"), part("Download")],
          },
        ],
      }).parts[1].props,
    ).toEqual({ style: { display: "flex", gap: "var(--clover-space-m)" } });
    // What a row of its own holds is where it put it: links and steps side by side.
    const row = (...children: LayoutNode[]): LayoutNode => ({
      element: "footer",
      props: { style: { display: "flex" } },
      children,
    });
    for (const children of [
      [part("Rights"), part("Homepage")],
      [title, part("Previous"), part("Next")],
    ])
      expect(
        laid({ parts: [part("Map"), row(...children)] }).parts[1].children,
      ).toEqual(children);
    // Its other props stay as they are: the words to search for, a class.
    expect(
      laid({
        root: { searchQuery: "tires", className: "mine" },
        parts: [body, part("Search")],
      }).root,
    ).toEqual({
      searchQuery: "tires",
      className: "mine",
      style: column("l"),
    });
  });

  it("spaces the parts of a box with a margin or a padding, which say where it sits", () => {
    // As a model hung one photograph over a small label (2026-12-22): held to a width,
    // centered, with room around it, and its label a space of its own under the view.
    const held = { maxWidth: "48rem", margin: "0 auto", padding: "4rem 2rem" };
    const layout: Layout = {
      root: { style: held },
      parts: [
        title,
        body,
        {
          element: "footer",
          props: { style: { marginTop: "3rem", fontSize: "0.875rem" } },
          children: [title, part("Metadata")],
        },
      ],
    };
    const { root, parts } = laid(layout);
    expect(root).toEqual({ style: { ...held, ...column("l") } });
    // Its own margin is all there is between the two: none is added to it.
    expect(parts).toEqual([
      title,
      group(undefined, body, {
        element: "footer",
        props: {
          style: { marginTop: "3rem", fontSize: "0.875rem", ...column("m") },
        },
        children: [title, part("Metadata")],
      }),
    ]);
    expect(spaced(spaced(layout))).toEqual(spaced(layout));

    const apart = (a?: object, b?: object) =>
      between(part("Body", { style: a }), part("Map", { style: b }));
    for (const own of [
      { marginTop: "1rem" },
      { "margin-block-start": 8 },
      { marginBlock: "1rem 0" },
      { margin: "2rem auto 0" },
      { margin: "calc(1rem + 2px) 0 0" },
    ])
      expect(apart(undefined, own)).toBe("none");
    for (const own of [{ marginBottom: "1rem" }, { margin: "0 0 1rem" }])
      expect(apart(own)).toBe("none");
    // No margin toward the neighbor, or none at all, as a page resets a heading's.
    for (const [a, b] of [
      [{ marginTop: "1rem" }, { marginBottom: "1rem" }],
      [{ margin: 0 }, { margin: "0 auto" }],
      // Pushed to an end, it is as far as the box has room for, and never nearer.
      [{}, { marginTop: "auto" }],
      [{ margin: "0rem" }, { marginInline: "2rem" }],
      [{ padding: "2rem" }, { padding: "2rem" }],
    ])
      expect(apart(a, b)).toBe("l");

    // In a row, what has margins of its own keeps the rest off by them.
    const row = (style?: object): LayoutNode => ({
      element: "header",
      props: { style: { display: "flex", padding: "1rem" } },
      children: [title, part("Download", style && { style })],
    });
    const across = (given: LayoutNode) =>
      laid({ parts: [given, body] }).parts[0].props!.style;
    expect(across(row({ marginLeft: "2rem" }))).toEqual({
      display: "flex",
      padding: "1rem",
    });
    for (const style of [undefined, { marginLeft: "auto" }, { margin: 0 }])
      expect(across(row(style))).toEqual({
        display: "flex",
        padding: "1rem",
        gap: SPACES.m,
      });
  });

  it("keeps a part held to a width and centered as wide as that in a column", () => {
    const centered = { maxWidth: "40rem", margin: "0 auto" };
    const { parts } = laid({
      parts: [
        part("Body", { style: centered }),
        {
          element: "section",
          props: { style: { ...centered, padding: "1rem" } },
          children: [summary],
        },
        part("Map", { style: { ...centered, width: "20rem" } }),
        part("Items", { style: { marginLeft: "auto" } }),
      ],
    });
    expect(parts.map(({ props }) => props!.style)).toEqual([
      { ...centered, width: "100%" },
      {
        ...centered,
        padding: "1rem",
        width: "100%",
        boxSizing: "border-box",
      },
      { ...centered, width: "20rem" },
      { marginLeft: "auto" },
    ]);
  });

  it("spaces a record's links wherever they are, boxes of nothing else among them", () => {
    // Two boxes of links are as near as two links: a run that is all as near as can be.
    const [rights, homepage] = [part("Rights"), part("Homepage")];
    const boxOf = (...children: LayoutNode[]): LayoutNode => ({
      element: "div",
      children,
    });
    for (const parts of [
      [body, boxOf(rights), boxOf(homepage)],
      [rights, boxOf(homepage)],
      [boxOf(rights), boxOf(homepage)],
    ]) {
      const once = laid({ parts });
      expect(spaced(once)).toEqual(once);
    }
    expect(laid({ parts: [boxOf(rights), boxOf(homepage)] }).root).toEqual({
      style: { ...column(), gap: "var(--clover-space-xs)" },
    });
  });

  /*
   * What says how it sits in its box sits there still: a `div` around it and its neighbor
   * would be what it sticks in, and what it is as tall as a share of.
   */
  it("never boxes what keeps its place by the box it is in", () => {
    const styled = (node: LayoutNode, style: object): LayoutNode =>
      ({ ...node, props: { ...node.props, style } }) as LayoutNode;
    const at = (node: LayoutNode, layout: Layout) =>
      laid(layout).parts.some(
        (each) => JSON.stringify(each) === JSON.stringify(node),
      );
    const sticky = styled(
      { element: "header", children: [title] },
      {
        position: "sticky",
        top: 0,
      },
    );
    // Beside its summary, which would be all it sticks to.
    expect(at(sticky, { parts: [sticky, summary, body] })).toBe(true);
    const view = styled(body, { position: "sticky", top: 0 });
    expect(at(view, { parts: [title, view, pager] })).toBe(true);
    const tall = styled(body, { height: "80%" });
    expect(
      at(tall, {
        root: { style: { height: "90vh" } },
        parts: [title, tall, pager],
      }),
    ).toBe(true);
    const last = styled(summary, { marginTop: "auto" });
    expect(at(last, { parts: [body, title, last] })).toBe(true);
    // One with none of these is boxed with its neighbor.
    expect(at(body, { parts: [title, body, pager] })).toBe(false);
  });

  it("gives a run the share of its column that a view in it asks for", () => {
    const fills = part("Body", { style: { flex: 1, minHeight: 0 } });
    const root = {
      style: { display: "flex", flexDirection: "column", minHeight: "100vh" },
    };
    const { parts } = laid({ root, parts: [title, fills, pager] });
    expect(parts[1]).toEqual({
      element: "div",
      props: {
        className: "clover-group",
        style: { ...column(), flex: 1 },
      },
      // Its own height at the least (`room.ts`), the box's that and the pager's.
      children: [
        part("Body", {
          style: { flex: 1, minHeight: "var(--clover-body-height, 60vh)" },
        }),
        pager,
      ],
    });
    // A part that needs nothing may be left with nothing, and so may its box.
    const strip = part("Items", { style: { flex: 1, minHeight: 0 } });
    expect(
      laid({ root, parts: [title, body, strip] }).parts[1].props?.style,
    ).toEqual({ ...column("m"), flex: 1, minHeight: 0 });
    // A height of a view's own is its own.
    const own = part("Body", { style: { minHeight: "20rem" } });
    expect(laid({ parts: [title, own, pager] }).parts[1].props?.style).toEqual(
      column(),
    );
  });

  it("leaves a box held to a height to lay its parts out, where it says how, or a part is as tall as it", () => {
    const held = (
      style: Record<string, string>,
      ...children: LayoutNode[]
    ): LayoutNode => ({
      element: "div",
      props: { style: { height: "80vh", ...style } },
      children,
    });
    const inBox = (node: LayoutNode) => laid({ parts: [node] }).parts[0];
    // The view fills it, and a card lies over the view.
    const card: LayoutNode = {
      element: "aside",
      props: { style: { position: "absolute", top: "1rem" } },
      children: [summary],
    };
    const over = held(
      { position: "relative" },
      part("Body", { style: { height: "100%" } }),
      card,
    );
    expect(inBox(over)).toEqual(over);
    // A column, or a row, of its own takes a space and no box.
    const fills = part("Body", { style: { flex: 1 } });
    expect(
      inBox(held({ display: "flex", flexDirection: "column" }, title, fills)),
    ).toEqual(
      // As tall as both need where that is more (`room.ts`).
      held(
        {
          display: "flex",
          flexDirection: "column",
          gap: "var(--clover-space-l)",
          minHeight: "min-content",
        },
        title,
        part("Body", { style: { flex: 1, minHeight: "16rem" } }),
      ),
    );
    expect(
      inBox(
        held(
          { display: "grid", gridTemplateColumns: "2fr 1fr" },
          body,
          summary,
        ),
      ).children,
      // The view fills it, and words longer than it scroll beside the view (`room.ts`).
    ).toEqual([
      part("Body", { style: { height: "100%" } }),
      expect.objectContaining({
        element: "div",
        props: expect.objectContaining({
          tabIndex: 0,
          style: expect.objectContaining({ overflowY: "auto" }),
        }),
        children: [summary],
      }),
    ]);
    // A pane too, in a Split.
    const [, , side] = (
      laid({
        parts: [
          split(
            pane([part("Panel")]),
            HANDLE,
            pane([title, fills], {
              style: { display: "flex", flexDirection: "column" },
            }),
          ),
        ],
      }).parts[0] as { children: LayoutNode[] }
    ).children;
    expect(side.children).toEqual([
      title,
      part("Body", {
        style: { flex: 1, minHeight: "var(--clover-body-height, 60vh)" },
      }),
    ]);
    expect(side.props?.style).toMatchObject({ gap: "var(--clover-space-l)" });
  });

  it("centers all of what a layout centers, and only that", () => {
    const [picture, link] = [part("Thumbnail"), part("Homepage")];
    const header = (
      style: Record<string, string>,
      ...children: LayoutNode[]
    ): LayoutNode => ({ element: "header", props: { style }, children });
    const [centered] = laid({
      parts: [
        header({ textAlign: "center" }, picture, title, summary, pager, link),
        body,
      ],
    }).parts;
    // The sheet centers a description and a picture, by the box's class.
    expect(centered.props?.className).toBe("clover-centered");
    const said = JSON.stringify(centered);
    expect(said).toContain('"alignSelf":"center"');
    expect(said).toContain('"justifyContent":"center"');
    expect(said).not.toContain('"justifyContent":"start"');
    // Text set back to its start is as it is anywhere.
    const [back] = laid({
      parts: [
        header(
          { textAlign: "center" },
          header({ textAlign: "start" }, title, pager),
        ),
        body,
      ],
    }).parts;
    expect(JSON.stringify(back)).toContain('"justifyContent":"start"');
    const root = { style: { textAlign: "center" } };
    const all = laid({ root, parts: [title, summary, body] });
    expect(all.root).toMatchObject({ className: "clover-centered" });
    expect(spaced(all)).toEqual(all);
    // A picture between auto margins is its own size, where a view fills its column.
    const auto = { style: { margin: "0 auto" } };
    const [first, second] = laid({
      parts: [part("Thumbnail", auto), part("Body", auto)],
    }).parts;
    expect(first.props).toEqual(auto);
    expect(second.props).toEqual({
      style: { margin: "0 auto", width: "100%" },
    });
  });

  it("has a band's own color hold for its links and its title, where the accent does not read on it", () => {
    const words = "clover-one-color";
    const classOf = (style: object, more: object = {}) =>
      laid({
        ...more,
        parts: [
          { element: "header", props: { style }, children: [title, summary] },
          body,
        ],
      } as Layout).parts[0].props?.className;
    const accent = { styling: { accent: "#4e2a84" } };
    const band = { background: "#4e2a84", color: "#ffffff" };
    // Clover's blue does not read on it, nor does a look's own purple.
    expect(classOf(band)).toBe(words);
    expect(classOf(band, accent)).toBe(words);
    // Nor may a file's format, after its link, on one its accent reads on.
    expect(
      classOf(
        { background: "#777777", color: "#000" },
        { styling: { accent: "#000000" } },
      ),
    ).toBe(words);
    // Nor may either on what cannot be told: a picture, a gradient, a variable.
    for (const background of ["linear-gradient(red, blue)", "var(--band)"])
      expect(classOf({ background })).toBe(words);
    // On one it reads on, and where a box has no ground, both are in the accent.
    for (const style of [
      { background: "#faf6ee", color: "#333" },
      { background: "transparent", color: "#333" },
      { color: "#333" },
    ])
      expect(classOf(style, accent)).toBeUndefined();
    // A Root is a box too; a view's ground, with no words on it, is not one.
    expect(
      laid({ root: { style: band }, parts: [title, body] }).root,
    ).toMatchObject({ className: words });
    const [framed] = laid({
      parts: [{ element: "div", props: { style: band }, children: [body] }],
    }).parts;
    expect(framed.props).toEqual({ style: band });
    // A link's part given a color is that color, as its only words are the link.
    const [link] = laid({
      parts: [part("Homepage", { style: { color: "#555" } }), body],
    }).parts;
    expect(link.props?.className).toBe(words);
    // A class of its own is kept beside it, and a layout spaced once is spaced.
    const own = part("Homepage", {
      className: "own",
      style: { color: "#555" },
    });
    const once = laid({ parts: [own, body] });
    expect(once.parts[0].props?.className).toBe(`${words} own`);
    expect(spaced(once)).toEqual(once);
  });

  it("keeps words in from the edges of a ground of their box's own", () => {
    const inset = { padding: "var(--clover-inset)" };
    const ground = { background: "ivory" };
    const box = (style: object, ...children: LayoutNode[]): LayoutNode => ({
      element: "section",
      props: { style: style as Record<string, string> },
      children,
    });
    const styleOf = (node: LayoutNode) =>
      laid({ parts: [node, body] }).parts[0].props?.style;
    expect(styleOf(box(ground, summary))).toMatchObject(inset);
    // One with a width has its edges at it.
    expect(styleOf(box({ ...ground, width: "20rem" }, summary))).toMatchObject({
      ...inset,
      boxSizing: "border-box",
    });
    // A pane is one, all round, in place of the inset from the pane beside it alone.
    const [split] = laid({
      parts: [
        {
          part: "Split",
          children: [
            pane([body]),
            part("SplitHandle"),
            pane([title, summary], { size: "38%", style: ground }),
          ],
        },
      ],
    }).parts;
    const beside = split.children![2].props!.style as object;
    expect(beside).toMatchObject(inset);
    expect(beside).not.toHaveProperty("paddingInlineStart");
    // And the Root.
    expect(
      laid({ root: { style: ground }, parts: [title, body] }).root,
    ).toMatchObject({ style: inset });
    // Padding of its own holds; and with no ground, or no words, there is nothing to keep.
    for (const node of [
      box({ ...ground, paddingBlock: "1rem" }, summary),
      box({ background: "transparent" }, summary),
      box({ color: "#333" }, summary),
      box(ground, part("Canvas")),
    ])
      expect(styleOf(node)).not.toHaveProperty("padding");
  });

  it("marks a Panel, a Map and a picture held to a height, so what they show is that tall", () => {
    const markOf = (name: string, style: object) =>
      laid({
        parts: [title, part(name, { style: style as Record<string, string> })],
      }).parts.find((node) => "part" in node && node.part === name)?.props
        ?.className;
    for (const name of ["Panel", "Map", "Thumbnail"])
      for (const style of [{ height: 320 }, { height: "20rem" }])
        expect(markOf(name, style), name).toBe("clover-fitted");
    for (const name of ["Panel", "Thumbnail"])
      expect(markOf(name, { maxHeight: "20rem" }), name).toBe("clover-fitted");
    // A Map is as tall as Clover has it but where a length says: a share is of nothing.
    for (const style of [{ maxHeight: "20rem" }, { height: "100%" }])
      expect(markOf("Map", style)).toBeUndefined();
    for (const name of ["Panel", "Map", "Thumbnail"])
      expect(markOf(name, { width: "20rem" }), name).toBeUndefined();
    expect(markOf("Metadata", { height: "20rem" })).toBeUndefined();
  });

  it("has a view alone in a box with a height fill it, and leaves any other its own", () => {
    const box = (
      style: Record<string, string | number>,
      ...children: LayoutNode[]
    ): LayoutNode => ({ element: "div", props: { style }, children });
    const heightOf = (node: LayoutNode) =>
      (node.props?.style as Record<string, unknown> | undefined)?.height;
    const heightIn = (node: LayoutNode) => {
      const held = laid({ parts: [title, node] }).parts.at(-1)!;
      return heightOf(held.children![0]);
    };
    for (const name of ["Body", "Canvas", "Timeline", "Scene", "Pdf"])
      for (const height of [500, "500px", "70vh", "min(70vh, 40rem)"])
        expect(heightIn(box({ height }, part(name))), name).toBe("100%");
    const view = part("Canvas");
    // The Root is a box too.
    expect(
      heightOf(
        laid({ root: { style: { height: "100vh" } }, parts: [view] }).parts[0],
      ),
    ).toBe("100%");
    // A share of nothing is no height, and neither is the least or the most of one.
    for (const style of [
      { height: "100%" },
      { height: "auto" },
      { minHeight: "20rem" },
      { maxHeight: "20rem" },
    ] as Record<string, string>[])
      expect(heightIn(box(style, view)), JSON.stringify(style)).toBeUndefined();
    // Its own is its own, and with a neighbor it is not all that the box holds.
    expect(
      heightIn(
        box({ height: 500 }, part("Canvas", { style: { height: 300 } })),
      ),
    ).toBe(300);
    expect(
      JSON.stringify(
        laid({ parts: [title, box({ height: 500 }, view, summary)] }),
      ),
    ).not.toContain("100%");
  });

  it("leaves text around a picture, and in columns, in a box that is a block", () => {
    const section = (
      style: Record<string, string | number> | undefined,
      ...children: LayoutNode[]
    ): LayoutNode => ({
      element: "section",
      ...(style && { props: { style } }),
      children,
    });
    const floated = part("Thumbnail", { style: { float: "left" } });
    for (const box of [
      section({ padding: "1rem" }, floated, summary),
      section(undefined, floated, summary),
      section({ columnCount: 2 }, summary, part("Metadata")),
    ])
      expect(laid({ parts: [box] }).parts).toEqual([box]);
  });

  it("keeps a width a pane's own style gives it, and adds no stop to a list of links", () => {
    const wide = pane([part("Metadata")], { style: { flex: "0 0 50%" } });
    const [given] = laid({ parts: [split(pane([body]), HANDLE, wide)] }).parts;
    const [first, , second] = (given as { children: LayoutNode[] }).children;
    expect(first).toEqual(pane([body]));
    expect(second.props).not.toHaveProperty("max");
    const nav: LayoutNode = {
      element: "nav",
      props: { style: { maxHeight: "70vh", overflowY: "auto" } },
      children: [part("Items", { layout: "list" })],
    };
    expect(laid({ parts: [nav, body] }).parts[0]).toEqual(nav);
  });

  it("sets a story beside its picture: the view in one box, its passages in the next", () => {
    const words = (as: string, value: string) => part("Value", { as, value });
    const passage = (...children: LayoutNode[]): LayoutNode => ({
      part: "Passage",
      children,
    });
    const story = (picture: LayoutNode[], passages: LayoutNode[]) => ({
      element: "div",
      props: { className: "clover-story" },
      children: [
        {
          element: "div",
          props: {
            className: "clover-story-view",
            ...(picture.length > 1 && { style: column() }),
          },
          children: picture,
        },
        { element: "div", children: passages },
      ],
    });
    const [one, two] = [
      passage(words("p", "The whole.")),
      passage(title, words("p", "Its crest."), words("p", "Its boats.")),
    ];
    // Each passage is a column of its words; the boxes are the sheet's to lay out.
    const told = { ...two, props: { style: column("s") } } as LayoutNode;
    const layout: Layout = {
      parts: [title, summary, body, one, two, part("RequiredStatement")],
    };
    const { parts } = laid(layout);
    expect(parts).toEqual([
      group("s", title, summary),
      story([body], [one, told]),
      part("RequiredStatement"),
    ]);
    // What is between the view and the first passage stays in sight with it, and what is
    // between two passages is read with them. A box of the layout's own holds one as well.
    expect(
      laid({
        parts: [
          title,
          {
            element: "section",
            children: [body, pager, one, words("p", "Later."), one],
          },
        ],
      }).parts[1],
    ).toEqual({
      element: "section",
      children: [story([body, pager], [one, words("p", "Later."), one])],
    });
    // Its words there, the work's credit say, are in a box that scrolls and takes focus,
    // so a long one never takes the view's room; what takes focus itself is left out of it.
    const credited = laid({
      parts: [body, pager, part("RequiredStatement"), part("Rights"), one],
    }).parts;
    expect(credited).toMatchObject([
      {
        children: [
          {
            children: [
              // The pager is the view's, nearer it than the words are.
              { children: [body, pager] },
              {
                element: "div",
                props: {
                  className: "clover-story-words",
                  tabIndex: 0,
                  role: "group",
                  "aria-label": "Details",
                },
                children: [
                  part("RequiredStatement"),
                  { children: [part("Rights")] },
                ],
              },
            ],
          },
          { children: [one] },
        ],
      },
    ]);
    expect(laid({ parts: credited })).toEqual({ parts: credited });
    // Each run of them, before a pager too, in a box of the layout's own around the view,
    // and one that scrolls already is that box, with none in it.
    const boxed = (...children: LayoutNode[]) =>
      expect.objectContaining({
        props: expect.objectContaining({ className: "clover-story-words" }),
        children,
      });
    const credit = part("RequiredStatement");
    expect(laid({ parts: [body, credit, pager, one] }).parts).toMatchObject([
      { children: [{ children: [body, boxed(credit), pager] }, {}] },
    ]);
    // Steps stay in their row, and words beside what takes focus are boxed in their place.
    const steps = ["Previous", "Position", "Next"].map((name) => part(name));
    expect(
      JSON.stringify(laid({ parts: [body, ...steps, one] })),
    ).not.toContain("clover-story-words");
    const foot = (...children: LayoutNode[]): LayoutNode => ({
      element: "footer",
      children,
    });
    const download = part("Download");
    expect(
      laid({ parts: [body, foot(credit, download), one] }).parts,
    ).toMatchObject([
      { children: [{ children: [body, foot(boxed(credit), download)] }, {}] },
    ]);
    const section = { element: "section", props: { id: "plate" } } as const;
    expect(
      laid({ parts: [{ ...section, children: [body, credit] }, one] }).parts,
    ).toMatchObject([
      { children: [{ children: [{ children: [body, boxed(credit)] }] }, {}] },
    ]);
    const box: LayoutNode = {
      element: "div",
      props: { style: { maxHeight: "6rem", overflowY: "auto" } },
      children: [credit],
    };
    expect(laid({ parts: [body, box, one] }).parts).toMatchObject([
      { children: [{ children: [body, boxed(credit)] }, {}] },
    ]);
    // A `div` around the view that says nothing of its own is that first box, and one with
    // a look keeps it, its Body as tall as the picture.
    const framed = (props?: LayoutNode["props"]) =>
      laid({
        parts: [
          { element: "div", ...(props && { props }), children: [title, body] },
          pager,
          one,
        ] as LayoutNode[],
      }).parts;
    expect(framed()).toEqual([title, story([body, pager], [one])]);
    expect(framed({ id: "plate" })).toMatchObject([
      {
        props: { className: "clover-story" },
        children: [
          { children: [{ props: { id: "plate" } }, pager] },
          { children: [one] },
        ],
      },
    ]);
    // Before the view, or in a box apart from it, they are left where they are.
    for (const parts of [
      [one, body],
      [title, body, { element: "div", children: [one, one] } as LayoutNode],
      [split(pane([body]), HANDLE, pane([one, one]))],
    ])
      expect(JSON.stringify(laid({ parts }))).not.toContain("clover-story");
    expect(spaced(spaced(layout))).toEqual(spaced(layout));
  });

  it("names no work in a story's first passages, which are about the one the page opens with", () => {
    const [here, there] = ["https://a.org/1.json", "https://a.org/2.json"];
    const about = (manifestId?: string, target?: string): LayoutNode => ({
      part: "Passage",
      props: { ...(manifestId && { manifestId }), ...(target && { target }) },
      children: [part("Value", { as: "p", value: "…" })],
    });
    const named = (...parts: LayoutNode[]) =>
      nodesOf(laid({ resource: here, parts: [body, ...parts] }).parts)
        .filter((node) => "part" in node && node.part === "Passage")
        .map(({ props }) => props?.manifestId);
    expect(
      named(about(here), about(here, "#xywh=1,2,3,4"), about(there)),
    ).toEqual([undefined, undefined, there]);
    // Come back to, it is named, as is every one after another work's.
    expect(named(about(), about(there), about(here), about(here))).toEqual([
      undefined,
      there,
      here,
      here,
    ]);
    const { parts } = laid({
      resource: here,
      parts: [body, about(here, "#xywh=1,2,3,4")],
    });
    expect(JSON.stringify(parts)).toContain('{"target":"#xywh=1,2,3,4"}');
  });

  it("spaces a layout once: what it gives, spaced again, is as it was", () => {
    const layout: Layout = {
      resources: ["https://example.org/a.json", "https://example.org/b.json"],
      parts: [
        title,
        summary,
        split(pane([body, pager]), HANDLE, pane([part("Panel"), part("Map")])),
        {
          element: "footer",
          children: [
            part("Metadata"),
            part("RequiredStatement"),
            part("Rights"),
            part("Homepage"),
          ],
        },
        part("RequiredStatement"),
        part("Rights"),
      ],
    };
    const once = spaced(layout);
    expect(spaced(once)).toEqual(once);
    // It holds as any layout does: each space a CSS property, as React writes it.
    expect(checkLayout(once).ok).toBe(true);
  });
});
