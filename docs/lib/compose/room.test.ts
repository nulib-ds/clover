import type { Layout, LayoutNode, Props } from "docs/lib/compose/layout";
import { inRoom, roomNotes } from "docs/lib/compose/room";
import { describe, expect, it } from "vitest";

/*
 * Every part of a layout has room, wherever the layout puts it (`room.ts`). Each case here
 * left a view with no width or no height in a browser, in 4.16.6, in this engine as it was
 * first written, or in both; what each comes to there was measured in Chromium, WebKit and
 * Firefox, at a desktop's width and a phone's (2026-12-23).
 */

type Style = Record<string, string | number>;

const part = (
  name: string,
  props?: Props,
  children?: LayoutNode[],
): LayoutNode => ({
  part: name,
  ...(props && { props }),
  ...(children && { children }),
});
const box = (style: Style, ...children: LayoutNode[]): LayoutNode => ({
  element: "div",
  props: { style },
  children,
});

const body = part("Body");
const canvas = part("Canvas");
const title = part("Label", { as: "h2" });
const summary = part("Summary");
const facts = part("Metadata");

const layoutOf = (parts: LayoutNode[], root?: Style): Layout =>
  ({
    resource: "https://example.org/iiif/manifest.json",
    ...(root && { root: { style: root } }),
    parts,
  }) as Layout;
const roomOf = (parts: LayoutNode[], root?: Style) => {
  const layout = layoutOf(parts, root);
  const given = inRoom(layout) as Extract<Layout, { parts: LayoutNode[] }>;
  // Said again, it is the same: a layout given back is read as it was.
  expect(inRoom(given)).toEqual(given);
  return given;
};
const partsOf = (...parts: LayoutNode[]) => roomOf(parts).parts;
const styleOf = (node?: LayoutNode) => node?.props?.style as Style | undefined;
const saidOf = (parts: LayoutNode[], root?: Style) =>
  roomNotes(layoutOf(parts, root)).map(({ at, says }) => `${at}: ${says}`);

const COLUMN = { display: "flex", flexDirection: "column" };
const FILLED = { height: "100%" };
/** A view's share of a row, and how narrow it may be before what is beside it goes under. */
const LEADING = { flex: 1.618, minWidth: "min(100%, 16rem)" };
const HALVED = { flex: 1.618, minWidth: "min(50%, 16rem)" };

describe("inRoom", () => {
  it("leaves a page that stacks its parts as it is", () => {
    const parts = [title, body, part("Items", { layout: "pager" }), facts];
    expect(partsOf(...parts)).toEqual(parts);
    const viewer = { resource: "https://example.org/m", viewer: {} } as Layout;
    expect(inRoom(viewer)).toBe(viewer);
    expect(roomNotes(viewer)).toEqual([]);
  });

  describe("heights", () => {
    it("has a view fill one that is settled: a length, a shape, a row, a cell or a pane", () => {
      const settled: LayoutNode[] = [
        box({ height: 400 }, canvas),
        box({ height: "calc(100vh - 4rem)" }, canvas),
        box({ aspectRatio: "16 / 9" }, canvas),
        box({ display: "grid", height: 400 }, canvas),
      ];
      for (const [at, node] of partsOf(...settled).entries())
        expect([at, styleOf(node.children![0])]).toEqual([at, FILLED]);
      const [split] = partsOf(
        part("Split", { style: { height: 500 } }, [
          part("SplitPane", { size: "60%" }, [body]),
          part("SplitHandle"),
          part("SplitPane", { size: "40%" }, [facts]),
        ]),
      );
      expect(styleOf(split.children![0].children![0])).toEqual(FILLED);
      expect(split.children![2].children).toEqual([facts]);
    });

    it("has it fill a Root that fills the window", () => {
      expect(
        styleOf(roomOf([canvas], { position: "fixed", inset: 0 }).parts[0]),
      ).toEqual({ height: "100%", minHeight: "16rem" });
    });

    it("keeps what a view needs of one that others leave, as tall a box as that takes", () => {
      const window = { ...COLUMN, height: "100vh" };
      const grown = roomOf(
        [title, part("Body", { style: { flex: 1 } })],
        window,
      );
      expect(styleOf(grown.parts[1])).toEqual({ flex: 1, minHeight: "16rem" });
      expect(grown.root).toMatchObject({
        style: { ...window, minHeight: "min-content" },
      });
      // In a box that takes what is left, too, whatever that says it shrinks to.
      const [, around] = roomOf(
        [title, box({ flex: 1, minHeight: 0 }, canvas)],
        window,
      ).parts;
      expect(styleOf(around)).toEqual({ flex: 1, minHeight: "16rem" });
      expect(styleOf(around.children![0])).toEqual({
        height: "100%",
        minHeight: "16rem",
      });
      // A least height of its own is its own.
      expect(
        styleOf(
          roomOf(
            [title, part("Body", { style: { flex: 1, minHeight: "20rem" } })],
            window,
          ).parts[1],
        ),
      ).toEqual({ flex: 1, minHeight: "20rem" });
    });

    it("lets a view grow in a page as tall as its window at the least, never less than its own", () => {
      const page = { ...COLUMN, minHeight: "100vh" };
      const grows = part("Body", { style: { flex: 1, minHeight: 0 } });
      const tall = { flex: 1, minHeight: "var(--clover-body-height, 60vh)" };
      expect(styleOf(roomOf([title, grows, facts], page).parts[1])).toEqual(
        tall,
      );
      expect(saidOf([title, grows, facts], page)).toEqual([]);
      // In a column that grows in it, too, as that is as tall as the page leaves it.
      const [, around] = roomOf(
        [title, box({ ...COLUMN, flex: 1 }, grows)],
        page,
      ).parts;
      expect(styleOf(around.children![0])).toEqual(tall);
      // A part of a least height is still none.
      const filled = part("Body", { style: { height: "100%" } });
      expect(
        roomOf([title, box({ flex: 1 }, filled)], page).parts[1].children,
      ).toEqual([body]);
    });

    it("keeps a view its own where its style leaves it none, and says so", () => {
      const nothing = [
        title,
        box({ height: "100%" }, part("Canvas", { style: { height: "100%" } })),
      ];
      expect(partsOf(...nothing)[1].children).toEqual([canvas]);
      expect(saidOf(nothing)).toEqual([
        "parts[1].children[0].style: `height: 100%` is a part of a height, and nothing around the Canvas gives it one, so it keeps its own, `60vh`. To have it fill a box, give the box, or the Root, a height.",
      ]);

      const grows = part("Body", { style: { flex: 1, minHeight: 0 } });
      for (const none of [COLUMN, { ...COLUMN, minHeight: "100%" }]) {
        expect(roomOf([title, grows, facts], none).parts[1]).toEqual(body);
        expect(saidOf([title, grows, facts], none)).toEqual([
          "parts[1].style: `flex` gives the Body what its column's height leaves, and nothing gives this column one, so it keeps its own, `60vh`. Give the column a height to have the Body fill it.",
        ]);
      }

      for (const height of ["auto", "fit-content", "max-content"]) {
        const worded = part("Body", { className: "print", style: { height } });
        expect(partsOf(worded)).toEqual([part("Body", { className: "print" })]);
        expect(saidOf([worded])).toHaveLength(1);
      }
      // Nothing is said of a height that holds.
      expect(
        saidOf([box({ height: 400 }, part("Body", { style: FILLED })), facts]),
      ).toEqual([]);
    });

    it("lets a view's own shape say how tall it is", () => {
      expect(
        partsOf(title, part("Canvas", { style: { aspectRatio: 1.5 } })),
      ).toEqual([
        title,
        part("Canvas", { style: { aspectRatio: 1.5, height: "auto" } }),
      ]);
    });

    it("scrolls the words or the list beside a view held to one, and lets a Panel fill it", () => {
      const row = { display: "flex", height: "80vh" };
      const [listed] = partsOf(box(row, body, part("Annotations")));
      expect(listed.children).toEqual([
        part("Body", { style: { ...FILLED, ...HALVED } }),
        box({ flex: 1, minWidth: 0, overflowY: "auto" }, part("Annotations")),
      ]);
      const [grid] = partsOf(
        box(
          { display: "grid", gridTemplateColumns: "2fr 1fr", height: 400 },
          canvas,
          box({ padding: "1rem" }, facts),
        ),
      );
      expect(styleOf(grid)).toMatchObject({
        gridTemplateRows: "minmax(0, 1fr)",
      });
      expect(grid.children!.map(styleOf)).toEqual([
        FILLED,
        { padding: "1rem", overflowY: "auto" },
      ]);
      const [panel] = partsOf(box(row, body, part("Panel")));
      expect(panel.children![1]).toEqual(
        part("Panel", {
          className: "clover-fitted",
          style: { ...FILLED, flex: 1, minWidth: 0 },
        }),
      );
      // What says how it scrolls is as it says.
      const own = box({ width: "20rem", overflow: "hidden" }, facts);
      expect(partsOf(box(row, body, own))[0].children![1]).toEqual(own);
    });
  });

  describe("widths", () => {
    it("has a view lead a row, and what is beside it go under where they do not fit", () => {
      const row = { display: "flex", gap: "1rem" };
      const [bare] = partsOf(box(row, body, facts));
      expect(bare).toEqual(
        box(
          { ...row, flexWrap: "wrap" },
          part("Body", { style: LEADING }),
          part("Metadata", {
            style: { flex: 1, minWidth: "min(100%, 10rem)" },
          }),
        ),
      );
      // A width given beside it is kept.
      const side = box({ width: "20rem" }, facts);
      expect(partsOf(box(row, body, side))[0].children).toEqual([
        part("Body", { style: LEADING }),
        side,
      ]);
      // Told not to wrap, or held to a height, the view keeps half of it.
      expect(
        styleOf(
          partsOf(box({ ...row, flexWrap: "nowrap" }, body, side))[0]
            .children![0],
        ),
      ).toEqual(HALVED);
      // Two halves, which the space between them would never let fit, stay as they are.
      const halves = box(
        row,
        part("Canvas", { style: { width: "50%" } }),
        box({ width: "50%" }, facts),
      );
      expect(partsOf(halves)).toEqual([halves]);
    });

    it("gives one the width of a column or a grid that does not stretch what it holds", () => {
      const wide = { width: "100%" };
      const centered = { ...COLUMN, alignItems: "center" };
      expect(roomOf([title, body], centered).parts).toEqual([
        title,
        part("Body", { style: wide }),
      ]);
      const grid = { display: "grid", justifyItems: "center" };
      expect(partsOf(box(grid, body, summary))[0].children).toEqual([
        part("Body", { style: wide }),
        summary,
      ]);
      // Its own width is its own.
      const own = part("Body", { style: { width: "30rem" } });
      expect(roomOf([own], centered).parts).toEqual([own]);
    });

    it("gives one as much as a view needs in a box as wide as what it holds", () => {
      for (const style of [
        { width: "fit-content" },
        { float: "left" },
      ] as Style[])
        expect(styleOf(partsOf(box(style, body))[0].children![0])).toEqual({
          minWidth: "16rem",
        });
      const [, inset] = partsOf(
        body,
        part("Inset", { label: "Expand map" }, [part("Map")]),
      );
      expect(inset).toEqual(
        part("Inset", { label: "Expand map", style: { width: "14rem" } }, [
          part("Map"),
        ]),
      );
    });
  });

  it("marks what is held to a height, and a view whose class is the page's, for the stylesheet", () => {
    const of = (node: LayoutNode) => partsOf(node)[0].props?.className;
    expect(of(part("Map", { style: { height: 300 } }))).toBe("clover-fitted");
    expect(of(part("Panel", { style: { maxHeight: "20rem" } }))).toBe(
      "clover-fitted",
    );
    expect(of(part("Map"))).toBeUndefined();
    // The page's own rule for `hero` may give it a height, which its own never comes before.
    expect(of(part("Canvas", { className: "hero" }))).toBe("clover-view hero");
    const tall = part("Canvas", { className: "hero", style: { height: 300 } });
    expect(partsOf(tall)).toEqual([tall]);
  });
});
