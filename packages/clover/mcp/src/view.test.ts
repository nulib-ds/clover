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
          attrs: { "iiif-content": ADDRESS, language: "fr" },
          style: [
            ["display", "flex"],
            ["flex-direction", "column"],
            ["gap", "var(--clover-space-m)"],
          ],
          children: [
            {
              tag: "header",
              attrs: { class: "top", id: "title" },
              children: [{ tag: "clover-label", attrs: { as: "h2" } }],
            },
            {
              tag: "clover-body",
              attrs: { controls: "false", placeholder: "" },
            },
            { tag: "clover-items", attrs: { layout: "pager", size: "small" } },
            {
              tag: "aside",
              style: [
                ["height", "300px"],
                ["overflow", "auto"],
                ["line-height", "1.5"],
                ["margin", "0"],
              ],
              children: [
                { tag: "clover-metadata" },
                { tag: "clover-required-statement" },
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
