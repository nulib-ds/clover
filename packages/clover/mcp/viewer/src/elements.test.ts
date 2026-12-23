// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { SPECS } from "../../../src/web-components/specs";
import {
  ELEMENTS,
  type Layout,
  planPreview,
  writeLayout,
} from "../../src/engine";
import { viewOf } from "../../src/view";
import { VIEW_KEY, type ViewElement } from "../../src/wire";
import {
  MOST_DEPTH,
  MOST_ELEMENTS,
  PLAIN_ELEMENTS,
  buildView,
  viewIn,
} from "./elements";

const ADDRESS = "https://iiif.example.org/works/abc/manifest.json";
const OTHER = "https://iiif.example.org/works/xyz/manifest.json";

/** A view of these elements, built, or the test fails. */
const built = (...elements: ViewElement[]) => {
  const view = buildView({ elements }, document);
  if (!view) throw new Error("The view was not built.");
  return view;
};
const refused = (...elements: unknown[]) => buildView({ elements }, document);

/** An element as plain data, whether built from a view or parsed from the code's HTML. */
interface Said {
  tag: string;
  attrs: Record<string, string>;
  style: string[];
  children: Said[];
}

const said = (element: Element): Said => ({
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
  children: [...element.children].map(said),
});

/** What `clover_compose_layout` writes for a layout as HTML: its markup, parsed. */
const htmlOf = (layout: Layout): Said[] => {
  const { code } = writeLayout(layout, "html");
  const parsed = new DOMParser().parseFromString(code, "text/html");
  return [...parsed.body.children]
    .filter((element) => element.localName !== "script")
    .map(said);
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
          // (No bare 0: jsdom's style writes it back as 0px, where a browser keeps it.)
          props: { style: { height: 300, overflow: "auto" } },
          children: [{ part: "Metadata" }, { part: "RequiredStatement" }],
        },
      ],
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
    "parts with no Root",
    { resource: ADDRESS, root: false, parts: [{ part: "Canvas" }] },
  ],
];

describe("a view, built as elements", () => {
  it.each(LAYOUTS)("is the layout's own HTML on the page: %s", (_, given) => {
    const planned = planPreview({ layout: given }, "", 2, "own");
    if (!planned.ok) throw new Error(planned.says);
    const view = buildView(viewOf(planned.plan.tree), document);
    expect(view?.elements.map(said)).toEqual(htmlOf(planned.plan.layout));
  });

  it("takes the page's own elements a layout may hold, as the engine names them", () => {
    expect([...PLAIN_ELEMENTS]).toEqual([...ELEMENTS]);
    for (const tag of PLAIN_ELEMENTS)
      expect(built({ tag }).elements[0].localName).toBe(tag);
  });

  it("builds every element Clover has, with every attribute its spec reads", () => {
    expect(SPECS.length).toBeGreaterThan(30);
    for (const spec of SPECS) {
      const names = Object.keys(spec.attributes ?? {});
      const [element] = built({
        tag: spec.tag,
        attrs: Object.fromEntries(names.map((name) => [name, "x"])),
      }).elements;
      expect(element.localName).toBe(spec.tag);
      // All but where a size is remembered, which a frame has no place for.
      expect(element.getAttributeNames().sort(), spec.tag).toEqual(
        names.filter((name) => name !== "storage-key").sort(),
      );
    }
  });

  it("finds each Root and Viewer, in the page's order, wherever it is", () => {
    const { elements, roots, plain } = built(
      {
        tag: "div",
        children: [
          {
            tag: "div",
            children: [{ tag: "clover-root", attrs: { id: "a" } }],
          },
          {
            tag: "div",
            children: [{ tag: "clover-viewer", attrs: { id: "b" } }],
          },
        ],
      },
      {
        tag: "clover-root",
        attrs: { id: "c" },
        children: [{ tag: "clover-body" }],
      },
      { tag: "clover-canvas" },
    );
    expect(elements).toHaveLength(3);
    expect(roots.map((root) => root.id)).toEqual(["a", "b", "c"]);
    // And each of the page's own elements, which the page lays out.
    expect(plain.map((element) => element.localName)).toEqual([
      "div",
      "div",
      "div",
    ]);
    expect(plain[2]).toBe(elements[0]);
    // Built, and not yet on the page: the app places them.
    expect(elements.every((element) => !element.isConnected)).toBe(true);
  });

  it("makes no element that is neither Clover's nor one of the page's, and then no view", () => {
    for (const tag of [
      "script",
      "iframe",
      "img",
      "a",
      "style",
      "link",
      "object",
      "form",
      "input",
      "h1",
      "p",
      "main",
      "svg",
      "clover-",
      "clover",
      "Clover-Root",
      "clover-root onload=x",
      "clover-x<y",
      "x-clover-root",
      "",
    ])
      expect(refused({ tag }), tag).toBeNull();
    // Anywhere in it: a view is drawn whole, or not at all.
    expect(
      refused({
        tag: "clover-root",
        children: [{ tag: "clover-body" }, { tag: "script" }],
      }),
    ).toBeNull();
    for (const element of [null, "clover-root", 5, [], {}, { tag: 5 }])
      expect(refused(element), JSON.stringify(element)).toBeNull();
    for (const view of [
      null,
      undefined,
      "",
      [],
      {},
      { elements: [] },
      { elements: "x" },
    ])
      expect(buildView(view, document), JSON.stringify(view)).toBeNull();
  });

  it("holds a view to the size of a layout", () => {
    const row = (count: number): ViewElement[] =>
      Array.from({ length: count }, () => ({ tag: "clover-label" }));
    expect(built(...row(MOST_ELEMENTS)).elements).toHaveLength(MOST_ELEMENTS);
    expect(refused(...row(MOST_ELEMENTS + 1))).toBeNull();

    const nested = (depth: number): ViewElement =>
      depth === 1
        ? { tag: "div" }
        : { tag: "div", children: [nested(depth - 1)] };
    expect(built(nested(MOST_DEPTH)).elements).toHaveLength(1);
    expect(refused(nested(MOST_DEPTH + 1))).toBeNull();
  });

  it("sets an attribute by its name, and none that could run script or take the page's own", () => {
    const [element] = built({
      tag: "clover-root",
      attrs: {
        "iiif-content": ADDRESS,
        "heading-level": "3",
        lang: "fr",
        placeholder: "",
        onclick: "alert(1)",
        "on-load": "alert(1)",
        onready: "alert(1)",
        style: "background: url(https://example.org/x)",
        is: "x-other",
        slot: "x",
        "storage-key": "sizes",
        id: "status",
        "Not-A-Name": "x",
        "a b": "x",
        "x=y": "x",
        // Only text is an attribute's value.
        count: 5 as unknown as string,
        data: { a: 1 } as unknown as string,
      },
    }).elements;
    expect(said(element).attrs).toEqual({
      "iiif-content": ADDRESS,
      "heading-level": "3",
      lang: "fr",
      placeholder: "",
    });
    expect(element.getAttribute("style")).toBeNull();
  });

  it("gives one of the page's own elements only what a layout gives one", () => {
    const [element] = built({
      tag: "div",
      attrs: {
        id: "side",
        class: "wide",
        role: "group",
        "aria-label": "1 / 2",
        "data-number": "1 / 2",
        lang: "fr",
        tabindex: "0",
        contenteditable: "true",
        href: "https://example.org",
        hidden: "",
        title: "x",
        "data-x": "x",
        "aria-hidden": "true",
      },
    }).elements;
    expect(said(element).attrs).toEqual({
      id: "side",
      class: "wide",
      role: "group",
      tabindex: "0",
      "aria-label": "1 / 2",
      "data-number": "1 / 2",
    });
    // A role is the one a view gives: any other could hide what the element holds. And
    // focus stops at it in the order it is read, or it is not given any.
    for (const [name, values] of Object.entries({
      role: ["presentation", "none", "button", "application", ""],
      tabindex: ["1", "-1", "5", ""],
    }))
      for (const value of values)
        expect(
          built({
            tag: "div",
            attrs: { [name]: value },
          }).elements[0].hasAttribute(name),
          `${name}=${value}`,
        ).toBe(false);
  });

  it("keeps an attribute's text as text, whatever it says", () => {
    const text = '"><script>alert(1)</script><img src=x onerror=alert(1)>';
    const [element] = built({
      tag: "clover-root",
      attrs: { "iiif-content": text, annotations: `[{"value":"${text}"}]` },
    }).elements;
    expect(element.getAttribute("iiif-content")).toBe(text);
    expect(element.children).toHaveLength(0);
    expect(element.childNodes).toHaveLength(0);
  });

  it("sets a style a property at a time, and no value that could load an address", () => {
    const set: [string, string][] = [];
    const [element] = built({ tag: "div" }).elements;
    // What is asked of the element's style, whatever jsdom makes of a value.
    element.style.setProperty = (name: string, value: string | null) => {
      set.push([name, String(value)]);
    };
    const style: [string, string][] = [
      ["display", "grid"],
      [
        "grid-template-columns",
        "repeat(auto-fit, minmax(min(100%, 20rem), 1fr))",
      ],
      ["gap", "1rem"],
      ["height", "calc(100% - var(--clover-space-m))"],
      ["--clover-color-accent", "oklch(50% 0.2 250)"],
      ["color", "rgb(0 0 0 / 50%)"],
      ["-webkit-line-clamp", "3"],
      ["width", "clamp(10rem, 50%, 30rem)"],
      // None of these is set.
      ["background", "url(https://example.org/x.png)"],
      ["background-image", "URL( 'https://example.org/x.png' )"],
      ["background", "u\\72l(https://example.org/x.png)"],
      ["background-image", "image-set('https://example.org/x.png' 1x)"],
      ["--clover-color-accent", "url(https://example.org/x)"],
      ["content", "attr(data-x)"],
      ["width", "expression(alert(1))"],
      ["color", "red; background: url(https://example.org/x)"],
      ["Color", "red"],
      ["color:red;background", "blue"],
      ["width", "x".repeat(301)],
      ["", "red"],
    ];
    const view = buildView(
      {
        elements: [
          {
            tag: "div",
            style: [
              ...style,
              ["color"],
              "color: red",
              ["color", 5],
              [5, "red"],
              null,
            ],
          },
        ],
      },
      {
        createElement: () => element,
      } as unknown as Document,
    );
    expect(view?.elements).toEqual([element]);
    expect(set).toEqual(style.slice(0, 8));
  });

  it("puts a style on the element, as CSS reads it", () => {
    const [element] = built({
      tag: "aside",
      style: [
        ["height", "300px"],
        ["overflow", "auto"],
      ],
    }).elements;
    expect(element.style.height).toBe("300px");
    expect(element.style.overflow).toBe("auto");
  });
});

describe("the view a tool's result holds", () => {
  it("is in its structured content, by the key the server gives it under", () => {
    const view = { elements: [{ tag: "clover-viewer" }] };
    expect(VIEW_KEY).toBe("cloverView");
    expect(viewIn({ structuredContent: { cloverView: view } })).toBe(view);
    for (const structuredContent of [
      undefined,
      null,
      {},
      { cloverView: null },
      { cloverView: "clover-viewer" },
      { cloverView: {} },
      { cloverView: { elements: "clover-viewer" } },
      { iiifContentUrl: ADDRESS },
      [view],
    ])
      expect(
        viewIn({ structuredContent }),
        JSON.stringify(structuredContent),
      ).toBeNull();
  });
});
