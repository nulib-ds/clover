// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { type Layout, checkLayout, planPreview, writeLayout } from "./engine";
import { viewOf } from "./view";
import type { ViewElement } from "./wire";

const ADDRESS = "https://iiif.example.org/works/abc/manifest.json";
const OTHER = "https://iiif.example.org/works/xyz/manifest.json";

/** A layout's view, as the tool makes one: from the engine's plan for it. */
const viewFor = (layout: unknown) => {
  const planned = planPreview({ layout }, "", 2, "own");
  if (!planned.ok) throw new Error(planned.says);
  return { view: viewOf(planned.plan.tree), layout: planned.plan.layout };
};

/** An element as plain data, whether built from a view or parsed from the code's HTML. */
interface Said {
  tag: string;
  attrs: Record<string, string>;
  style: string[];
  children: Said[];
}

const saidByView = (element: ViewElement): Said => ({
  tag: element.tag,
  attrs: element.attrs ?? {},
  style: (element.style ?? []).map(([name, value]) => `${name}: ${value}`),
  children: (element.children ?? []).map(saidByView),
});

const saidByHtml = (element: Element): Said => ({
  tag: element.localName,
  attrs: Object.fromEntries(
    [...element.attributes]
      .filter(({ name }) => name !== "style")
      .map(({ name, value }) => [name, value]),
  ),
  style: (element.getAttribute("style") ?? "")
    .split(";")
    .map((each) => each.trim())
    .filter(Boolean),
  children: [...element.children].map(saidByHtml),
});

/** What `clover_compose_layout` writes for a layout as HTML: its markup, parsed. */
const htmlOf = (layout: Layout): Said[] => {
  const { code } = writeLayout(layout, "html");
  const parsed = new DOMParser().parseFromString(code, "text/html");
  return [...parsed.body.children]
    .filter((element) => element.localName !== "script")
    .map(saidByHtml);
};

const LAYOUTS: [name: string, layout: unknown][] = [
  ["the Viewer", { resource: ADDRESS, viewer: {} }],
  [
    "the Viewer in a template, with its props",
    {
      resource: ADDRESS,
      viewer: {
        template: "Document",
        props: { headingLevel: 3, searchQuery: "wheel", highContrast: true },
      },
    },
  ],
  [
    "parts in a Root, among the page's own elements",
    {
      resource: ADDRESS,
      root: { language: "fr" },
      parts: [
        {
          element: "header",
          props: { className: "top", id: "title" },
          children: [{ part: "Label", props: { as: "h2" } }],
        },
        { part: "Body", props: { controls: false, placeholder: true } },
        { part: "Items", props: { layout: "pager", size: "small" } },
        {
          element: "aside",
          props: {
            style: {
              height: 300,
              overflow: "auto",
              lineHeight: 1.5,
              margin: 0,
            },
          },
          children: [{ part: "Metadata" }, { part: "RequiredStatement" }],
        },
      ],
    },
  ],
  [
    "annotations given to a Root as data",
    {
      resource: ADDRESS,
      root: {
        annotations: [
          { id: "urn:example:page", type: "AnnotationPage", items: [] },
        ],
      },
      parts: [{ part: "Body" }, { part: "Annotations" }],
    },
  ],
  [
    "several resources side by side",
    {
      resources: [ADDRESS, OTHER],
      parts: [{ part: "Label", props: { as: "h3" } }, { part: "Body" }],
    },
  ],
  [
    "several in the Viewer",
    { resources: [ADDRESS, OTHER], viewer: { template: "Gallery" } },
  ],
  [
    "parts with no Root",
    { resource: ADDRESS, root: false, parts: [{ part: "Canvas" }] },
  ],
  [
    "two works in a grid of the layout's own, with no Root",
    {
      root: false,
      parts: [
        {
          element: "div",
          props: { style: { display: "grid" } },
          children: [ADDRESS, OTHER].map((iiifContent) => ({
            element: "section",
            children: [
              { part: "Label", props: { as: "h2", label: "A title" } },
              { part: "Canvas", props: { iiifContent } },
            ],
          })),
        },
      ],
    },
  ],
];

describe("a checked layout as the elements the viewer app builds", () => {
  it.each(LAYOUTS)("says what the layout's HTML says: %s", (_, given) => {
    const { view, layout } = viewFor(given);
    expect(view.elements.map(saidByView)).toEqual(htmlOf(layout));
    // The layout the engine checked, and nothing a check would not let through.
    expect(checkLayout(given).ok).toBe(true);
  });

  it("names each element as HTML does, and each attribute as its element reads it", () => {
    const { view } = viewFor(LAYOUTS[2][1]);
    expect(view).toEqual({
      elements: [
        {
          tag: "clover-root",
          attrs: {
            "iiif-content": ADDRESS,
            language: "fr",
            class: "clover-layout",
          },
          style: [
            ["display", "flex"],
            ["flex-direction", "column"],
            ["gap", "var(--clover-space-l)"],
          ],
          children: [
            {
              tag: "header",
              attrs: { class: "top", id: "title" },
              children: [{ tag: "clover-label", attrs: { as: "h2" } }],
            },
            {
              // The pager and the view it moves, together (`space.ts`).
              tag: "div",
              attrs: { class: "clover-group" },
              style: [
                ["display", "flex"],
                ["flex-direction", "column"],
              ],
              children: [
                {
                  tag: "clover-body",
                  attrs: { controls: "false", placeholder: "" },
                },
                {
                  tag: "clover-items",
                  attrs: { layout: "pager", size: "small" },
                },
              ],
            },
            {
              // Words that scroll, which the keyboard's focus reaches (`space.ts`).
              tag: "aside",
              attrs: { tabindex: "0", "aria-label": "Details" },
              style: [
                ["height", "300px"],
                ["overflow", "auto"],
                ["line-height", "1.5"],
                ["margin", "0"],
              ],
              // A box held to a height spaces its parts from inside.
              children: [
                {
                  tag: "div",
                  attrs: { class: "clover-group" },
                  style: [
                    ["display", "flex"],
                    ["flex-direction", "column"],
                  ],
                  children: [
                    { tag: "clover-metadata" },
                    { tag: "clover-required-statement" },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("gives data as the JSON its attribute takes", () => {
    const { view } = viewFor(LAYOUTS[3][1]);
    expect(JSON.parse(view.elements[0].attrs!.annotations)).toEqual([
      { id: "urn:example:page", type: "AnnotationPage", items: [] },
    ]);
  });

  it("is plain data, as a tool's result carries it", () => {
    for (const [, given] of LAYOUTS) {
      const { view } = viewFor(given);
      expect(JSON.parse(JSON.stringify(view))).toEqual(view);
    }
  });
});
