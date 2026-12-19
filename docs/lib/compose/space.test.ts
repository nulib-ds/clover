import { describe, expect, it } from "vitest";

import {
  type ComposedLayout,
  type Layout,
  type LayoutNode,
  checkLayout,
} from "./layout";
import { SPACES, spaced } from "./space";

/** The Root's parts, or an element's, `m` apart in a column. */
const COLUMN = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--clover-space-m)",
};

const body: LayoutNode = { part: "Body" };
const pane = (
  children: LayoutNode[],
  props?: Record<string, unknown>,
): LayoutNode => ({
  part: "SplitPane",
  ...(props && { props }),
  children,
});
const split = (...children: LayoutNode[]): LayoutNode => ({
  part: "Split",
  children,
});
const HANDLE: LayoutNode = { part: "SplitHandle" };

/** A layout of parts' Root, as spaced. */
const rootOf = (layout: ComposedLayout) =>
  (spaced(layout) as ComposedLayout).root;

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

describe("spaced", () => {
  it("writes Clover's spaces as its own properties, never figures", () => {
    expect(SPACES).toEqual({
      between: "var(--clover-space-m)",
      inset: "var(--clover-inset)",
    });
  });

  it("spaces the Root's parts m apart, in a column, as Default's regions are", () => {
    const layout = spaced({
      parts: [{ part: "Label", props: { as: "h2" } }, body],
    });
    expect(layout).toEqual({
      root: { style: COLUMN },
      parts: [{ part: "Label", props: { as: "h2" } }, body],
    });
    // One part, nothing to space; a part drawn alone, no Root to space it.
    expect(spaced({ parts: [body] })).toEqual({ parts: [body] });
    expect(
      spaced({ root: false, parts: [{ part: "Map" }, { part: "Canvas" }] }),
    ).toEqual({ root: false, parts: [{ part: "Map" }, { part: "Canvas" }] });
    // A Root held to a height: a column would shrink its parts to fit it.
    const held: Layout = {
      root: { style: { height: "100vh", overflowY: "auto" } },
      parts: [{ part: "Label" }, body],
    };
    expect(spaced(held)).toEqual(held);
    // The Viewer spaces its own, in its template.
    const viewer = { viewer: { template: "Default" } };
    expect(spaced(viewer)).toBe(viewer);
  });

  it("keeps what sits beside the Body the region's inset from it, on its side", () => {
    const after = spaced({
      parts: [split(pane([body]), HANDLE, pane([{ part: "Transcript" }]))],
    });
    // The Body runs to the bar, as in Default.
    expect(propsAt(after, 0, 0)).toBeUndefined();
    expect(propsAt(after, 0, 2)).toEqual({
      style: { paddingInlineStart: "var(--clover-inset)" },
    });
    const before = spaced({
      parts: [split(pane([{ part: "Contents" }]), HANDLE, pane([body]))],
    });
    expect(propsAt(before, 0, 0)).toEqual({
      style: { paddingInlineEnd: "var(--clover-inset)" },
    });
    // A pane between two keeps the inset on both sides; one holding nothing, none.
    const three = spaced({
      parts: [
        split(
          pane([body]),
          HANDLE,
          pane([{ part: "Annotations" }]),
          HANDLE,
          pane([{ part: "Metadata" }]),
          pane([]),
        ),
      ],
    });
    expect(propsAt(three, 0, 2)).toEqual({
      style: { paddingInline: "var(--clover-inset)" },
    });
    expect(propsAt(three, 0, 5)).toBeUndefined();
    // What the Body draws with runs to the bar too, however deep it is.
    const canvas = spaced({
      parts: [
        split(
          pane([{ element: "div", children: [{ part: "Canvas" }] }]),
          pane([{ part: "Search" }]),
        ),
      ],
    });
    expect(propsAt(canvas, 0, 0)).toBeUndefined();
  });

  it("leaves a Panel its own inset, and gives what sits with it the same", () => {
    const layout = spaced({
      parts: [
        split(
          pane([body]),
          HANDLE,
          pane([{ part: "Panel" }, { part: "Map" }], {
            style: { contain: "size", overflowY: "auto" },
          }),
        ),
      ],
    });
    expect(propsAt(layout, 0, 2)).toEqual({
      style: { contain: "size", overflowY: "auto" },
    });
    expect(propsAt(layout, 0, 2, 0)).toBeUndefined();
    expect(propsAt(layout, 0, 2, 1)).toEqual({
      style: { marginInline: "var(--clover-inset)" },
    });
  });

  it("spaces the page's elements as the Root, but a box that scrolls or one a toggle hides", () => {
    const layout = spaced({
      parts: [
        {
          element: "header",
          props: { className: "top" },
          children: [{ part: "Label" }, { part: "Summary" }],
        },
        { element: "aside", children: [{ part: "Metadata" }] },
        {
          element: "div",
          props: { style: { maxHeight: "24rem", overflowY: "auto" } },
          children: [{ part: "Panel" }, { part: "Map" }],
        },
        {
          element: "section",
          props: { id: "more" },
          children: [{ part: "Rights" }, { part: "Homepage" }],
        },
        {
          part: "Body",
          children: [{ part: "PanelToggle", props: { controls: "more" } }],
        },
      ],
    });
    expect(propsAt(layout, 0)).toEqual({ className: "top", style: COLUMN });
    // One part, nothing to space.
    expect(propsAt(layout, 1)).toBeUndefined();
    // A column would shrink its parts to fit the box.
    expect(propsAt(layout, 2)).toEqual({
      style: { maxHeight: "24rem", overflowY: "auto" },
    });
    // A `display` of its own would keep it shown while its toggle hides it.
    expect(propsAt(layout, 3)).toEqual({ id: "more" });
  });

  it("holds where a layout says otherwise: its own spaces, its own display", () => {
    const own: Layout = {
      root: { style: { gap: 0 } },
      parts: [
        {
          element: "div",
          props: { style: { "row-gap": "2rem" } },
          children: [{ part: "Label" }, { part: "Summary" }],
        },
        {
          element: "div",
          props: { style: { display: "block" } },
          children: [{ part: "Rights" }, { part: "Homepage" }],
        },
        split(
          pane([body]),
          pane([{ part: "Annotations" }], { style: { padding: 0 } }),
          pane([
            { part: "Panel" },
            { part: "Map", props: { style: { margin: "1rem" } } },
          ]),
        ),
      ],
    };
    expect(spaced(own)).toEqual(own);
    // Laid out as flex or grid of its own, it takes the gap alone.
    expect(
      rootOf({
        root: { style: { display: "grid", gridTemplateColumns: "2fr 1fr" } },
        parts: [body, { part: "Annotations" }],
      }),
    ).toEqual({
      style: {
        display: "grid",
        gridTemplateColumns: "2fr 1fr",
        gap: "var(--clover-space-m)",
      },
    });
    // Its other props stay as they are: the words to search for, a class.
    expect(
      rootOf({
        root: { searchQuery: "tires", className: "mine" },
        parts: [body, { part: "Search" }],
      }),
    ).toEqual({ searchQuery: "tires", className: "mine", style: COLUMN });
  });

  it("spaces a layout once: what it gives, spaced again, is as it was", () => {
    const layout: Layout = {
      resources: ["https://example.org/a.json", "https://example.org/b.json"],
      parts: [
        { part: "Label", props: { as: "h2" } },
        split(
          pane([body, { part: "Items", props: { layout: "pager" } }]),
          HANDLE,
          pane([{ part: "Panel" }, { part: "Map" }]),
        ),
        {
          element: "footer",
          children: [{ part: "Rights" }, { part: "RequiredStatement" }],
        },
      ],
    };
    const once = spaced(layout);
    expect(spaced(once)).toEqual(once);
    // It holds as any layout does: each space a CSS property, as React writes it.
    expect(checkLayout(once).ok).toBe(true);
  });
});
