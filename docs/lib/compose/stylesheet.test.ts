import { describe, expect, it } from "vitest";

import {
  MARKED_RULES,
  PAGE_RULES,
  TITLE_RULES,
  layered,
  layoutRules,
} from "../../../packages/clover/mcp/src/sheet";
import type { Layout, LayoutNode } from "./layout";
import { fontsOf, lookOf, stylesheetOf, stylesheetRules } from "./stylesheet";

const URL = "https://example.org/iiif/manifest.json";
const parts: LayoutNode[] = [{ part: "Label" }, { part: "Body" }];
const composed = (more: object = {}): Layout => ({
  resource: URL,
  parts,
  ...more,
});
const viewed = (more: object = {}): Layout => ({
  resource: URL,
  viewer: {},
  ...more,
});

describe("a layout's stylesheet", () => {
  it("says how a composed layout's titles and words look, in Clover's layer, held to it by its class", () => {
    expect(stylesheetRules(composed())).toEqual([
      layered(`${TITLE_RULES}\n\n${layoutRules([])}`),
    ]);
    const css = stylesheetOf(composed())!;
    expect(css).toMatch(/^\/\* clover-layout\.css: how the layout's words/);
    // Nothing in it reaches the rest of the page it is on.
    for (const [, selector] of css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^@layer clover \{/m, "")
      .matchAll(/^\s*([^{}]+?) \{$/gm))
      expect(selector, selector).toMatch(
        /^(\.clover-(layout|group|links)\b|:where\(\.clover-layout\) )/,
      );
  });

  it("has what a part held to a height, a ground or a centered box needs, only where a layout has one", () => {
    const rulesFor = (node: LayoutNode, more: object = {}) =>
      stylesheetRules(
        composed({
          parts: [{ part: "Label" }, node, { part: "Body" }],
          ...more,
        }),
      ).join("\n");
    const cases: Record<string, LayoutNode> = {
      "clover-fitted": {
        part: "Panel",
        props: { style: { height: "20rem" } },
      },
      "clover-one-color": {
        element: "footer",
        props: { style: { background: "#4e2a84", color: "#fff" } },
        children: [{ part: "Rights" }, { part: "Homepage" }],
      },
      "clover-centered": {
        element: "header",
        props: { style: { textAlign: "center" } },
        children: [{ part: "Summary" }],
      },
      "clover-story": {
        element: "section",
        children: [{ part: "Body" }, { part: "Passage" }],
      },
      "clover-view": { part: "Canvas", props: { className: "print" } },
      "clover-under": {
        part: "Split",
        children: [
          { part: "SplitPane", children: [{ part: "Body" }] },
          { part: "SplitHandle" },
          { part: "SplitPane", children: [{ part: "Annotations" }] },
        ],
      },
    };
    expect(Object.keys(cases).sort()).toEqual(Object.keys(MARKED_RULES).sort());
    const plain = rulesFor({ part: "Summary" });
    for (const [mark, node] of Object.entries(cases)) {
      expect(plain).not.toContain(mark);
      const css = rulesFor(node);
      for (const other of Object.keys(MARKED_RULES))
        expect(css.includes(`.${other}`), `${mark}: ${other}`).toBe(
          other === mark,
        );
      // Each selector of it is held to the mark, wherever the layout is.
      for (const [, selector] of MARKED_RULES[mark]
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .matchAll(/^\s*([^{}@]+?) \{$/gm))
        expect(selector).toContain(`.${mark}`);
    }
    // A part by itself has no more than that.
    const alone = stylesheetRules({
      resource: URL,
      root: false,
      parts: [{ part: "Map", props: { style: { height: "20rem" } } }],
    });
    expect(alone).toEqual([layered(MARKED_RULES["clover-fitted"])]);
  });

  it("is none for the Viewer, whose template has all it needs, nor for a part by itself", () => {
    expect(stylesheetOf(viewed())).toBeUndefined();
    expect(
      stylesheetOf({
        resource: URL,
        root: false,
        parts: [{ part: "Canvas" }],
      }),
    ).toBeUndefined();
    // Parts with no Root have a box their words and their look are found by.
    const alone = {
      root: false as const,
      parts: [{ part: "Label" }, { part: "Canvas" }],
    };
    expect(stylesheetOf(alone)).toContain(
      ':where(.clover-layout) :where(h2, [as="h2"])',
    );
    expect(
      stylesheetOf({
        root: false,
        styling: { background: "#4e2a84" },
        parts: [{ part: "Canvas" }],
      }),
    ).toContain(".clover-layout {\n  color-scheme: dark;");
    // A look of its own is one the Viewer wears.
    expect(stylesheetOf(viewed({ styling: { accent: "#4e2a84" } }))).toContain(
      ".clover-look {\n  --clover-color-accent: #4e2a84;",
    );
    // Clover's own light palette says nothing.
    expect(
      stylesheetOf(viewed({ styling: { theme: "light" } })),
    ).toBeUndefined();
  });

  it("shows a color asked for by itself on the work's title, and leaves a site's own text", () => {
    const title =
      /:where\(\.clover-layout\) :where\(\.clover-template-title, \.clover-label, \.clover-value\):is\(h1, h2, h3, h4, h5, h6\),\n:where\(\.clover-layout\) :where\(clover-label\[as\^="h"\], clover-value\[as\^="h"\]\) \{\n {2}color: var\(--clover-color-accent-text/;
    expect(stylesheetOf(composed({ styling: { accent: "#1b5e3f" } }))).toMatch(
      title,
    );
    expect(
      stylesheetOf(composed({ styling: { accent: "#1b5e3f", theme: "dark" } })),
    ).toMatch(title);
    expect(stylesheetOf(viewed({ styling: { accent: "#1b5e3f" } }))).toContain(
      ":where(.clover-look) :where(.clover-template-title",
    );
    // A ground or a text of its own is where a site's color shows, and its titles are text.
    for (const styling of [
      { accent: "#8b1e1e", background: "#faf6ee" },
      { accent: "#8b1e1e", text: "#3b2f26" },
      { font: "Inter, sans-serif" },
      { theme: "dark" },
      // One too light to ring on a light page is not worn there, so shows on no title.
      { accent: "#ffe680" },
    ])
      expect(stylesheetOf(composed({ styling })), JSON.stringify(styling))
        .not //
        .toMatch(title);
    // Its titles are that text, wherever the layout goes, with the font it asks for.
    const css = stylesheetOf(
      composed({ styling: { background: "#1b2a41", font: "Inter" } }),
    )!;
    expect(css).toMatch(
      /:where\(clover-label\[as\^="h"\], clover-value\[as\^="h"\]\) \{\n {2}color: inherit;\n\}/,
    );
    expect(css).toMatch(
      /:where\(\.clover-title, \[as\^="h"\]\) \{\n {2}font-family: inherit;\n\}/,
    );
  });

  /*
   * Each of a look's rules weighs no more than what it names, so a rule of a page's, and a
   * class an export writes a layout's `style` as, comes first (2026-12-22: a title given
   * a color of its own was in the accent in an exported file).
   */
  it("gives way to any class of a page's, or of the layout's own", () => {
    const css = stylesheetOf(
      composed({
        styling: { accent: "#1b5e3f", font: "Inter", titleFont: "Lora" },
      }),
    )!;
    const look = css.slice(css.indexOf("/* Its look"));
    for (const [, selectors] of look.matchAll(/^([^\s@}][^{]*?) \{$/gm))
      for (const selector of selectors.split(/,\n/)) {
        if (selector.replace(/^\/\*.*\*\/\n/, "") === ".clover-layout")
          continue;
        const weighed = selector.replace(
          /:where\((?:[^()]|\([^()]*\))*\)/g,
          "",
        );
        // A link that has no class is one no class of a page's finds.
        if (!weighed.includes("a:not([class])"))
          expect(weighed.match(/[.[]/g), selector).toBeNull();
      }
  });

  it("wears a look on the layout: its ground, Clover's colors, and its fonts, which load first", () => {
    const styling = {
      background: "#1b2a41",
      accent: "#f2b134",
      font: "Inter, sans-serif",
      titleFont: "EB Garamond, serif",
    };
    const css = stylesheetOf(composed({ styling }))!;
    const look = lookOf(composed({ styling }))!;
    for (const address of fontsOf(look))
      expect(css.indexOf(`@import url("${address}");`)).toBeGreaterThan(0);
    // An import counts only before every other rule.
    expect(css.lastIndexOf("@import")).toBeLessThan(css.indexOf("@layer"));
    expect(css).toMatch(
      /\n\.clover-layout \{\n {2}color-scheme: dark;\n {2}background: #1b2a41;\n {2}color: #[0-9a-f]{6};\n/,
    );
    expect(css).toContain("  font-family: Inter, sans-serif;\n");
    // On a ground of its own, a layout of parts keeps its words in from the edges.
    expect(css).toContain("  padding: var(--clover-inset, 1.618rem);\n");
    expect(css).toMatch(
      /:where\(\.clover-layout\) :is\(h1, h2, h3, h4, h5, h6\),\n:where\(\.clover-layout\) :where\(\.clover-title, \[as\^="h"\]\) \{\n {2}font-family: EB Garamond, serif;/,
    );
    // The Viewer has room of its own.
    expect(stylesheetOf(viewed({ styling }))).not.toContain("padding");
  });

  it("is one ground around several side by side", () => {
    const styling = { theme: "dark" };
    for (const layout of [composed({ styling }), viewed({ styling })]) {
      const several = {
        ...layout,
        resource: undefined,
        resources: [URL, `${URL}?2`],
      };
      const css = stylesheetOf(several)!;
      expect(css).toMatch(/\n\.clover-layouts \{\n {2}color-scheme: dark;/);
      expect(css).toContain("padding: var(--clover-inset, 1.618rem);");
      expect(css).not.toMatch(/\n\.clover-layout \{/);
    }
  });

  it("gives a page Clover writes itself the same titles, by no class", () => {
    expect(PAGE_RULES).toBe(
      TITLE_RULES.replaceAll(":where(.clover-layout) ", ""),
    );
    // With no weight of their own, so any rule of a page's comes first.
    for (const line of PAGE_RULES.split("\n").filter((each) =>
      each.endsWith("{"),
    ))
      expect(line).toMatch(/^:where\(.+\) \{$/);
  });
});
