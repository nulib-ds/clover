import { describe, expect, it } from "vitest";

import { colorNotes, readsInLight } from "./contrast";
import type { Layout, LayoutNode, Props } from "./layout";

const URL = "https://example.org/iiif/manifest.json";
const label: LayoutNode = { part: "Label", props: { as: "h2" } };
const body: LayoutNode = { part: "Body" };

/** What is said of a layout's colors: where, and its words. */
const said = (layout: Omit<Partial<Layout>, "viewer" | "parts"> & object) =>
  colorNotes({ resource: URL, ...layout } as Layout).map(({ at, says }) => [
    at,
    says,
  ]);
const rooted = (style: object, more: Partial<Layout> = {}) =>
  said({ root: { style } as Props, parts: [label, body], ...more } as object);

/*
 * A layout's own `style` is never limited (Mat, 2026-12-10: "no limits"), so a color that
 * cannot be read is said with the layout's code, and the layout is as it was given.
 */
describe("what a layout's own colors do to its text", () => {
  it("says nothing of a layout with none, or of one that reads", () => {
    expect(said({ parts: [label, body] } as object)).toEqual([]);
    expect(rooted({ background: "#faf6ee" })).toEqual([]);
    expect(rooted({ background: "white", color: "#333" })).toEqual([]);
    // A dark ground takes a light color for its text, and for Clover's.
    const dark = { background: "#111113", "--clover-color-primary": "#edeef0" };
    expect(rooted({ ...dark, color: "#edeef0" })).toEqual([]);
    expect(rooted(dark)).toEqual([
      ["root.style", expect.stringMatching(/^Text here is #1a1d1e on #111113/)],
    ]);
  });

  it("says which parts' own text does not read on a ground, and what gives them theirs", () => {
    const band = { background: "#1b2a41", color: "white" };
    // A title and a view: the one is white, as the band's words are, the other on its own ground.
    expect(rooted(band)).toEqual([]);
    const [[at, says], ...more] = rooted(band, {
      parts: [label, body, { part: "Items" }],
    } as object);
    expect(more).toEqual([]);
    expect(at).toBe("root.style");
    expect(says).toMatch(/^Items keeps Clover's own colors on this background/);
    // Both are said of a band with no color for its own words either.
    expect(
      rooted({ background: "#1b2a41" }, {
        parts: [label, { part: "Items" }, { part: "Panel" }],
      } as object).map(([, each]) => String(each).slice(0, 34)),
    ).toEqual([
      "Items, Panel keep Clover's own col",
      "Text here is #1a1d1e on #1b2a41, 1",
    ]);
    // A ratio is said as it is, never rounded up, and what to give instead.
    expect(says).toMatch(/#1a1d1e, is \d\.\d+:1 on #1b2a41, where text needs/);
    expect(says).toContain('`styling`, { "background": "#1b2a41" }');
  });

  it("says where text of the layout's own does not read, on the ground around it", () => {
    const quiet: LayoutNode = {
      element: "footer",
      props: { style: { color: "#999" } },
      children: [{ part: "Summary" }],
    };
    expect(said({ parts: [body, quiet] } as object)).toEqual([
      [
        "parts[1].props.style",
        expect.stringMatching(
          /^Text here is #999999 on #ffffff, 2\.\d+:1, where it needs 4\.5:1 \(WCAG 1\.4\.3\): #1a1d1e reads\.$/,
        ),
      ],
    ]);
    // What it says reads does: on a gray in the middle, black alone.
    expect(rooted({ background: "#777777", color: "#555" })).toEqual([
      ["root.style", expect.stringMatching(/: #000000 reads\.$/)],
    ]);
    // On the ground of a box around it, or of a look, it is held to that.
    const boxed: LayoutNode = {
      element: "section",
      props: {
        style: {
          background: "#111113",
          color: "#edeef0",
          "--clover-color-primary": "#edeef0",
        },
      },
      children: [quiet],
    };
    expect(said({ parts: [body, boxed] } as object)).toEqual([]);
    expect(
      said({ parts: [body, quiet], styling: { theme: "dark" } } as object),
    ).toEqual([]);
    // In a conversation whose theme is dark, what reads on a light page may not.
    const plain = { resource: URL, parts: [body, quiet] } as Layout;
    expect(colorNotes(plain, "dark")).toEqual([]);
    const ink = {
      ...plain,
      parts: [{ part: "Label", props: { style: { color: "#333" } } }],
    } as Layout;
    expect(colorNotes(ink)).toEqual([]);
    expect(colorNotes(ink, "dark")).toHaveLength(1);
  });

  it("says an accent that would not ring, or carry a glyph, and what wears it so it does", () => {
    const [[at, says]] = rooted({ "--clover-color-accent": "#ffdd00" });
    expect(at).toBe("root.style");
    expect(says).toMatch(
      /^The accent #ffdd00 is 1\.\d+:1 on #ffffff and 1\.\d+:1 under/,
    );
    // One that cannot ring is refused by `styling` too: a darker one is named.
    const [, darker] =
      /give a darker one as `styling`, \{ "accent": "(#\w+)" \}/.exec(
        String(says),
      )!;
    expect(rooted({ "--clover-color-accent": darker })).toEqual([]);
    const [[, orange]] = rooted({ "--clover-color-accent": "#d2691e" });
    expect(orange).toContain('give it as `styling`, { "accent": "#d2691e" }');
    expect(rooted({ "--clover-color-accent": "#4e2a84" })).toEqual([]);
  });

  it("knows a layout whose colors read on a light page alone", () => {
    const layout = (style: object): Layout => ({
      resource: URL,

      parts: [
        { element: "header", props: { style } as Props, children: [label] },
        body,
      ],
    });
    for (const style of [
      { background: "#faf6ee" },
      { color: "#555" },
      { background: "cornsilk", color: "var(--clover-color-primary)" },
      // However it is written: one was missed by its name (2026-12-22), a title of 1.1:1.
      { background: "lemonchiffon" },
      { background: "oklch(0.97 0.03 90)" },
      { "background-color": "lab(97 0 8)" },
      { background: "var(--cream, #faf6ee)" },
      { background: "linear-gradient(to right, ivory, #faf6ee 60%)" },
    ])
      expect(readsInLight(layout(style)), JSON.stringify(style)).toBe(true);
    for (const style of [
      { background: "#1b2a41", color: "#fff" },
      { background: "var(--clover-color-secondary-muted)" },
      { padding: "1rem" },
      // One that reads in neither is no better in light.
      { background: "#777", color: "#777" },
    ])
      expect(readsInLight(layout(style)), JSON.stringify(style)).toBe(false);
    expect(readsInLight({ resource: URL, viewer: {} })).toBe(false);
  });

  it("reads a Viewer's own style as a Root's", () => {
    expect(
      said({
        viewer: { props: { style: { background: "black" } } },
      } as object),
    ).toEqual([
      ["viewer.props.style", expect.stringMatching(/^The Viewer keeps/)],
    ]);
  });

  /*
   * A variable no one set, or a picture, has no color to tell here. It once stopped the
   * check, then was passed over with no word (2026-12-22).
   */
  it("says where a color cannot be told, and so was not checked", () => {
    const untold = (style: object, more?: object) =>
      rooted(style, more as Partial<Layout>).map(([, says]) => says);
    for (const value of [
      "var(--ground)",
      "url(ground.png)",
      "url(Paper.png) center / cover, #fff",
      "linear-gradient(var(--from), #fff)",
      "hsl(from red h s l)",
      "color-mix(in lch, red, blue)",
      "Canvas",
    ]) {
      expect(untold({ background: value, color: "#999" }), value).toEqual([
        `The background \`${value}\` cannot be told here, so the text was not checked: it needs 4.5:1 (WCAG 1.4.3). A color written out is checked.`,
      ]);
      expect(untold({ color: value }), value).toEqual([
        expect.stringContaining(`The color \`${value}\` cannot be told here`),
      ]);
      // What it is of no matter to says nothing: a view alone has no words on it.
      expect(untold({ background: value }, { parts: [body] }), value).toEqual(
        [],
      );
      expect(untold({ "--clover-color-accent": value }), value).toEqual([]);
    }
    expect(
      untold({ background: "url(ground.png)", color: "var(--ink)" }),
    ).toEqual([
      expect.stringMatching(
        /^The background `url\(ground\.png\)` and the color `var\(--ink\)` cannot/,
      ),
    ]);
    // It is said once, and not again of what is on it.
    const inner: LayoutNode = {
      element: "section",
      props: { style: { color: "#999" } },
      children: [label],
    };
    expect(
      untold({ background: "url(ground.png)" }, { parts: [inner] }),
    ).toHaveLength(1);
  });

  it("holds text to every color a gradient goes through", () => {
    const band = "linear-gradient(to right, #111113 0%, rgb(33 34 37) 80%)";
    expect(rooted({ background: band, color: "white" })).toEqual([]);
    expect(rooted({ background: band })).toEqual([
      [
        "root.style",
        expect.stringMatching(/^Text here is #1a1d1e on #(212225|111113)/),
      ],
    ]);
    // From light to dark, no one color reads on all of it.
    for (const style of [
      { background: "linear-gradient(white, black)" },
      { backgroundImage: "radial-gradient(circle at 50%, white, black)" },
      { background: "linear-gradient(transparent, black), white" },
    ])
      expect(rooted(style), JSON.stringify(style)).toEqual([
        [
          "root.style",
          expect.stringMatching(/: no one color reads on all of it\.$/),
        ],
      ]);
    // And text that lets some of it through is held to what shows.
    expect(rooted({ color: "rgb(0 0 0 / 0.4)" })).toEqual([
      ["root.style", expect.stringMatching(/^Text here is #999999 on #ffffff/)],
    ]);
  });

  it("reads a variable by what it is set to, there or around it, or falls back on", () => {
    const inked: LayoutNode = {
      element: "section",
      props: { style: { color: "var(--ink, #111)" } },
      children: [label],
    };
    const parts = [inked];
    expect(rooted({}, { parts } as object)).toEqual([]);
    expect(rooted({ "--ink": "#999" }, { parts } as object)).toEqual([
      [
        "parts[0].props.style",
        expect.stringMatching(/^Text here is #999999 on #ffffff/),
      ],
    ]);
    // Clover's own are what the layout's look makes them.
    const muted = { background: "var(--clover-color-primary)" };
    expect(rooted(muted)).toHaveLength(1);
    expect(
      rooted(muted, { styling: { theme: "dark" } } as object)[0][1],
    ).toContain("on #edeef0");
    expect(
      rooted({ background: "var(--clover-color-secondary-muted, black)" }),
    ).toEqual([]);
  });

  it("reads a color however it is written, over what it lets through", () => {
    const ground = (background: string, color?: string) =>
      String(rooted({ background, ...(color && { color }) })[0]?.[1] ?? "");
    for (const [written, hex] of [
      ["navy", "#000080"],
      ["Navy", "#000080"],
      ["hsl(240 100% 25%)", "#000080"],
      ["hsl(240, 100%, 25%)", "#000080"],
      ["hsla(240deg 100% 25% / 1)", "#000080"],
      ["rgba(0, 0, 128, 1)", "#000080"],
      ["rgb(0% 0% 50%)", "#000080"],
      ["#000080ff", "#000080"],
      // Half a black over white is a gray, on which only black reads.
      ["rgba(0, 0, 0, 0.5)", "#808080"],
      ["#00000080", "#7f7f7f"],
      ["darkslateblue", "#483d8b"],
      ["oklch(0.45 0.3132 264.05)", "#0000fe"],
      ["color-mix(in srgb, black, navy)", "#000040"],
      ["#000080 no-repeat center", "#000080"],
    ])
      expect(ground(written), written).toContain(` on ${hex}, `);
    // One that is clear, or none, is the ground around it.
    for (const clear of ["transparent", "none", "rgba(0, 0, 0, 0)"])
      expect(ground(clear, "#999"), clear).toContain(" on #ffffff, ");
    expect(ground("white", "ivory")).toMatch(
      /^Text here is #fffff0 on #ffffff/,
    );
  });
});
