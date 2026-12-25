import { readFileSync } from "node:fs";
import { JsxEmit, transpileModule } from "typescript";
import { describe, expect, it } from "vitest";

import {
  type CodeAttr,
  type CodeTree,
  type Knob,
  codeLines,
  cssProperty,
  htmlValue,
  initialValues,
  isLength,
  knobId,
  knobProps,
  remountKey,
  textOf,
} from "./live-code";

const URL =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";

const code = (
  tree: CodeTree,
  knobs: Knob[],
  values = initialValues(knobs),
) => ({
  react: textOf(codeLines(tree, knobs, values, "react")),
  html: textOf(codeLines(tree, knobs, values, "html")),
});

/** A part in a Root, as the Components pages write it. */
const inRoot = (part: Partial<CodeTree["nodes"][number]>, body = false) => ({
  url: URL,
  nodes: [
    {
      jsx: "Clover.Root",
      html: "clover-root",
      attrs: [{ prop: "iiifContent", attribute: "iiif-content", url: true }],
      children: [
        ...(body
          ? [{ jsx: "Clover.Body", html: "clover-body", attrs: [] }]
          : []),
        { jsx: "", html: "", attrs: [], mark: true, ...part },
      ],
    },
  ],
});

describe("codeLines", () => {
  const knobs: Knob[] = [
    { prop: "controls", value: true },
    { prop: "navigator", value: false },
    { prop: "style.height", value: 320, min: 160, max: 560 },
  ];
  const body = inRoot({
    jsx: "Clover.Body",
    html: "clover-body",
    attrs: [
      { prop: "controls", attribute: "controls", knob: "part:controls" },
      { prop: "navigator", attribute: "navigator", knob: "part:navigator" },
      {
        prop: "style",
        attribute: "style",
        style: [{ name: "height", knob: "part:style.height" }],
      },
    ],
  });

  it("writes a part's knobs a prop a line, in React and in HTML", () => {
    expect(code(body, knobs)).toEqual({
      react: [
        "<Clover.Root iiifContent={url}>",
        "  <Clover.Body",
        "    controls={true}",
        "    navigator={false}",
        "    style={{ height: 320 }}",
        "  />",
        "</Clover.Root>",
      ].join("\n"),
      html: [
        "<clover-root",
        `  iiif-content="${URL}">`,
        "  <clover-body",
        '    controls="true"',
        '    navigator="false"',
        '    style="height: 320px">',
        "  </clover-body>",
        "</clover-root>",
      ].join("\n"),
    });
  });

  it("marks the part's lines, and gives each knob's value its own run", () => {
    const lines = codeLines(body, knobs, initialValues(knobs), "html");
    expect(lines.map((line) => Boolean(line.mark))).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
      true,
      false,
    ]);
    const live = lines.flatMap((line) => line.tokens).filter((t) => t.knob);
    expect(live.map((token) => [token.knob, token.text])).toEqual([
      ["part:controls", "true"],
      ["part:navigator", "false"],
      ["part:style.height", "320"],
    ]);
  });

  it("keeps a line's breaks as the values change", () => {
    const values = { ...initialValues(knobs), "part:style.height": 160 };
    expect(code(body, knobs, values).react.split("\n")).toHaveLength(7);
  });

  it("shows a knob only while the knob its `when` names allows it", () => {
    const items: Knob[] = [
      { prop: "layout", value: "slider", options: ["slider", "grid"] },
      {
        prop: "style.--clover-items-height",
        value: 8,
        format: "{}rem",
        min: 4,
        max: 16,
        when: { layout: ["slider"] },
      },
      {
        prop: "style.--clover-items-size",
        value: 10,
        format: "{}rem",
        min: 4,
        max: 20,
        when: { layout: ["grid"] },
      },
    ];
    const tree = inRoot(
      {
        jsx: "Clover.Items",
        html: "clover-items",
        attrs: [
          { prop: "layout", attribute: "layout", knob: "part:layout" },
          {
            prop: "style",
            attribute: "style",
            style: [
              {
                name: "--clover-items-height",
                knob: "part:style.--clover-items-height",
              },
              {
                name: "--clover-items-size",
                knob: "part:style.--clover-items-size",
              },
            ],
          },
        ],
      },
      true,
    );
    const grid = { ...initialValues(items), "part:layout": "grid" };
    expect(code(tree, items, grid)).toEqual({
      // Measured with the slider's height too, its props keep their lines.
      react: [
        "<Clover.Root iiifContent={url}>",
        "  <Clover.Body />",
        "  <Clover.Items",
        '    layout="grid"',
        '    style={{ "--clover-items-size": "10rem" }}',
        "  />",
        "</Clover.Root>",
      ].join("\n"),
      html: [
        "<clover-root",
        `  iiif-content="${URL}">`,
        "  <clover-body></clover-body>",
        // At its widest, `"slider"`, the line runs past 80 columns.
        "  <clover-items",
        '    layout="grid"',
        '    style="--clover-items-size: 10rem">',
        "  </clover-items>",
        "</clover-root>",
      ].join("\n"),
    });
    expect(knobProps(items, grid)).toEqual({
      layout: "grid",
      style: { "--clover-items-size": "10rem" },
    });
    // A style with nothing to say is not written.
    const pager = { ...initialValues(items), "part:layout": "pager" };
    expect(code(tree, items, pager).react).toContain(
      '<Clover.Items\n    layout="pager"\n  />',
    );
  });

  it("writes a style or an element only while the knobs its `when` names allow it", () => {
    const knobs: Knob[] = [
      {
        prop: "orientation",
        value: "horizontal",
        options: ["horizontal", "vertical"],
      },
    ];
    const when = { orientation: ["vertical"] };
    const bodyNode = { jsx: "Clover.Body", html: "clover-body", attrs: [] };
    const tree: CodeTree = {
      url: URL,
      nodes: [
        {
          jsx: "Clover.Root",
          html: "clover-root",
          attrs: [
            {
              prop: "style",
              attribute: "style",
              style: [{ name: "display", value: "grid", when }],
            },
          ],
          children: [
            { ...bodyNode, unless: when },
            {
              jsx: "Clover.Items",
              html: "clover-items",
              attrs: [
                {
                  prop: "orientation",
                  attribute: "orientation",
                  knob: "part:orientation",
                },
              ],
            },
            { ...bodyNode, when },
          ],
        },
      ],
    };
    const across = code(tree, knobs).react;
    expect(across).not.toContain("display");
    expect(across.indexOf("Clover.Body")).toBeLessThan(
      across.indexOf("Clover.Items"),
    );
    const down = code(tree, knobs, { "part:orientation": "vertical" });
    expect(down.react).toContain('style={{ display: "grid" }}');
    expect(down.react.indexOf("Clover.Items")).toBeLessThan(
      down.react.indexOf("Clover.Body"),
    );
    expect(down.html).toContain('style="display: grid"');
    expect(down.react.match(/Clover\.Body/g)).toHaveLength(1);
  });

  it("writes a whole module with its imports, its address and its template", () => {
    const knobs: Knob[] = [
      { prop: "defaultSidebarOpen", value: true, remount: true },
      {
        prop: "panelLayout",
        value: "accordion",
        options: ["accordion", "tabs"],
      },
      { prop: "items", value: "slider", options: ["slider", false] },
    ];
    const tree: CodeTree = {
      url: URL,
      imports: [
        'import Viewer from "@nulib/clover";',
        'import { Document } from "@nulib/clover/templates";',
        'import "@nulib/clover/styles.css";',
      ],
      nodes: [
        {
          jsx: "Viewer",
          html: "clover-viewer",
          attrs: [
            { prop: "iiifContent", attribute: "iiif-content", url: true },
            { prop: "template", attribute: "template", template: "Document" },
            {
              prop: "defaultSidebarOpen",
              attribute: "sidebar-open",
              knob: "part:defaultSidebarOpen",
            },
            {
              prop: "panelLayout",
              attribute: "panel-layout",
              knob: "part:panelLayout",
            },
            { prop: "items", attribute: "items", knob: "part:items" },
          ],
        },
      ],
    };
    const values = { ...initialValues(knobs), "part:items": false };
    expect(code(tree, knobs, values)).toEqual({
      react: [
        'import Viewer from "@nulib/clover";',
        'import { Document } from "@nulib/clover/templates";',
        'import "@nulib/clover/styles.css";',
        "",
        "<Viewer",
        `  iiifContent="${URL}"`,
        "  template={Document}",
        "  defaultSidebarOpen={true}",
        '  panelLayout="accordion"',
        "  items={false}",
        "/>;",
      ].join("\n"),
      html: [
        '<script type="module">',
        '  import "@nulib/clover/web-components";',
        "</script>",
        "",
        "<clover-viewer",
        `  iiif-content="${URL}"`,
        '  template="document"',
        '  sidebar-open="true"',
        '  panel-layout="accordion"',
        '  items="false">',
        "</clover-viewer>",
      ].join("\n"),
    });
    const items = codeLines(tree, knobs, values, "react")
      .flatMap((line) => line.tokens)
      .find((token) => token.knob === "part:items");
    expect(items?.choices).toEqual(['"slider"', "{false}"]);
    expect(remountKey(knobs, values)).toBe("true");
  });

  it("loads a stylesheet from beside it, after React's other imports and before HTML's script", () => {
    const tree = {
      url: URL,
      nodes: [{ jsx: "Clover.Label", html: "clover-label", attrs: [] }],
      sheet: "clover-layout.css",
    };
    const imports = ['import * as Clover from "@nulib/clover";'];
    expect(
      textOf(codeLines({ ...tree, imports }, [], {}, "react")).split("\n"),
    ).toEqual([
      ...imports,
      'import "./clover-layout.css";',
      "",
      "<Clover.Label />;",
    ]);
    const link = '<link rel="stylesheet" href="clover-layout.css" />';
    const html = textOf(codeLines({ ...tree, imports }, [], {}, "html"));
    expect(html.startsWith(`${link}\n\n<script type="module">\n`)).toBe(true);
    // On a page that has the elements already, the markup follows it.
    expect(
      textOf(codeLines({ ...tree, imports, loaded: true }, [], {}, "html")),
    ).toBe(`${link}\n\n<clover-label></clover-label>`);
  });

  it("writes a template picked in the code as each flavor names it", () => {
    const knobs: Knob[] = [
      {
        prop: "template",
        value: "Document",
        options: ["Default", "Document", "Gallery"],
      },
    ];
    const tree: CodeTree = {
      url: URL,
      nodes: [
        {
          jsx: "Viewer",
          html: "clover-viewer",
          attrs: [
            {
              prop: "template",
              attribute: "template",
              template: "Document",
              knob: "part:template",
            },
          ],
        },
      ],
    };
    expect(code(tree, knobs)).toEqual({
      react: "<Viewer template={Document} />",
      html: '<clover-viewer template="document"></clover-viewer>',
    });
    const [line] = codeLines(tree, knobs, initialValues(knobs), "react");
    expect(line.tokens.find((token) => token.knob)?.choices).toEqual([
      "Default",
      "Document",
      "Gallery",
    ]);
    expect(code(tree, knobs, { "part:template": "Gallery" }).html).toBe(
      '<clover-viewer template="gallery"></clover-viewer>',
    );
  });

  it("carries a movable part's key on every line it writes, in both flavors", () => {
    const tree: CodeTree = {
      url: URL,
      nodes: [
        {
          jsx: "aside",
          html: "aside",
          attrs: [],
          children: [
            {
              jsx: "Clover.Label",
              html: "clover-label",
              attrs: [{ prop: "as", attribute: "as", value: "h3" }],
              key: "title",
            },
            { jsx: "Clover.Next", html: "clover-next", attrs: [], key: "next" },
          ],
        },
      ],
    };
    for (const flavor of ["react", "html"] as const) {
      const lines = codeLines(tree, [], {}, flavor);
      expect(lines.map((line) => line.part)).toEqual([
        undefined,
        "title",
        "next",
        undefined,
      ]);
    }
  });

  it("breaks a lone style too long for its line, a property a line", () => {
    const knobs: Knob[] = [
      {
        prop: "style.gridTemplateColumns",
        value: 3,
        format: "repeat({}, minmax(0, 1fr))",
        min: 1,
        max: 4,
      },
    ];
    const tree = inRoot({
      jsx: "Clover.Metadata",
      html: "clover-metadata",
      attrs: [
        {
          prop: "style",
          attribute: "style",
          style: [
            { name: "display", value: "grid" },
            {
              name: "gridTemplateColumns",
              knob: "part:style.gridTemplateColumns",
            },
          ],
        },
      ],
    });
    expect(code(tree, knobs).react).toBe(
      [
        "<Clover.Root iiifContent={url}>",
        "  <Clover.Metadata",
        "    style={{",
        '      display: "grid",',
        '      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",',
        "    }}",
        "  />",
        "</Clover.Root>",
      ].join("\n"),
    );
  });

  describe("a box that gives a part its height", () => {
    const knobs: Knob[] = [
      { prop: "style.height", on: "box", value: 420, min: 240, max: 640 },
      { prop: "placeholder", value: true },
    ];
    const boxed = (
      html: string,
      style: NonNullable<CodeAttr["style"]> = [
        { name: "height", knob: "box:style.height" },
      ],
    ): CodeTree => ({
      url: URL,
      nodes: [
        {
          jsx: "div",
          html: "div",
          attrs: [{ prop: "style", attribute: "style", style }],
          children: [
            {
              jsx: "Clover.Part",
              html,
              attrs: [
                { prop: "iiifContent", attribute: "iiif-content", url: true },
                {
                  prop: "placeholder",
                  attribute: "placeholder",
                  knob: "part:placeholder",
                },
              ],
            },
          ],
        },
      ],
    });

    it.each(["clover-canvas", "clover-timeline", "clover-scene", "clover-pdf"])(
      "is <%s>'s own in HTML, as the element has a height already",
      (html) => {
        expect(code(boxed(html), knobs)).toEqual({
          react: [
            "<div style={{ height: 420 }}>",
            "  <Clover.Part iiifContent={url} placeholder={true} />",
            "</div>",
          ].join("\n"),
          html: [
            `<${html}`,
            `  iiif-content="${URL}"`,
            '  placeholder="true"',
            '  style="height: 420px">',
            `</${html}>`,
          ].join("\n"),
        });
      },
    );

    it("follows its knob there", () => {
      const values = { ...initialValues(knobs), "box:style.height": 300 };
      expect(code(boxed("clover-canvas"), knobs, values).html).toContain(
        '  style="height: 300px">',
      );
    });

    it("stays a box round any other element, or where it does more", () => {
      const start = (tree: CodeTree) => code(tree, knobs).html.split("\n")[0];
      expect(start(boxed("clover-panel"))).toBe('<div style="height: 420px">');
      expect(
        start(
          boxed("clover-canvas", [
            { name: "height", value: 420 },
            { name: "overflowY", value: "auto" },
          ]),
        ),
      ).toBe('<div style="height: 420px; overflow-y: auto">');
    });

    it("stays where its height is a part of another, which would be all the element had", () => {
      const start = (value: string | number) =>
        code(
          boxed("clover-canvas", [{ name: "height", value }]),
          knobs,
        ).html.split("\n")[0];
      for (const value of ["100%", "calc(100% - 2rem)", "auto", "fit-content"])
        expect(start(value)).toBe(`<div style="height: ${value}">`);
      for (const value of [
        420,
        "24rem",
        "60vh",
        "var(--clover-body-height, 60vh)",
      ])
        expect(start(value)).toBe("<clover-canvas");
    });
  });

  it("knows a length from a part of one, and from a word", () => {
    for (const value of [
      0,
      480,
      "0",
      "24rem",
      ".5em",
      "80dvh",
      "calc(100vh - 4rem)",
      "min(60vh, 40rem)",
      "var(--clover-body-height, 60vh)",
    ])
      expect(isLength(value)).toBe(true);
    for (const value of [
      undefined,
      "",
      "auto",
      "50%",
      "calc(100% - 4rem)",
      "min(100%, 40rem)",
      "fit-content",
      "inherit",
    ])
      expect(isLength(value)).toBe(false);
  });

  it("writes data and text as each flavor says them", () => {
    const knobs: Knob[] = [
      { prop: "searchQuery", on: "root", value: "Moskau" },
      {
        prop: "format",
        value: "text/html",
        options: ["text/html", "text/plain"],
      },
    ];
    const tree: CodeTree = {
      url: URL,
      nodes: [
        {
          jsx: "Clover.Value",
          html: "clover-value",
          attrs: [
            {
              prop: "value",
              attribute: "value",
              value: { en: ["<i>Then</i>"] },
            },
            { prop: "format", attribute: "format", knob: "part:format" },
            { prop: "q", attribute: "q", knob: knobId(knobs[0]) },
          ],
        },
      ],
    };
    expect(code(tree, knobs)).toEqual({
      react: [
        "<Clover.Value",
        '  value={{ en: ["<i>Then</i>"] }}',
        '  format="text/html"',
        '  q="Moskau"',
        "/>",
      ].join("\n"),
      html: [
        "<clover-value",
        `  value='{"en":["<i>Then</i>"]}'`,
        '  format="text/html"',
        '  q="Moskau">',
        "</clover-value>",
      ].join("\n"),
    });
  });

  it("writes an object's keys a line each, and HTML sets it by script", () => {
    const knobs: Knob[] = [
      { prop: "options.gestures.scrollToZoom", value: false },
      { prop: "options.animationTime", value: 0.09, step: 0.01 },
      {
        prop: "options.springStiffness",
        value: 6.5,
        when: { "options.gestures.scrollToZoom": [true] },
      },
    ];
    const tree: CodeTree = {
      url: URL,
      nodes: [
        {
          jsx: "Clover.Canvas",
          html: "clover-canvas",
          attrs: [
            { prop: "navigator", attribute: "navigator", value: true },
            {
              prop: "options",
              attribute: "options",
              entries: [
                {
                  name: "gestures",
                  entries: [
                    {
                      name: "scrollToZoom",
                      knob: "part:options.gestures.scrollToZoom",
                    },
                  ],
                },
                { name: "animationTime", knob: "part:options.animationTime" },
                {
                  name: "springStiffness",
                  knob: "part:options.springStiffness",
                },
              ],
            },
          ],
        },
      ],
    };
    expect(code(tree, knobs)).toEqual({
      react: [
        "<Clover.Canvas",
        "  navigator",
        "  options={{",
        "    gestures: {",
        "      scrollToZoom: false,",
        "    },",
        "    animationTime: 0.09,",
        "  }}",
        "/>",
      ].join("\n"),
      html: [
        "<clover-canvas navigator></clover-canvas>",
        "",
        '<script type="module">',
        '  const canvas = document.querySelector("clover-canvas");',
        "  canvas.options = {",
        "    gestures: {",
        "      scrollToZoom: false,",
        "    },",
        "    animationTime: 0.09,",
        "  };",
        "</script>",
      ].join("\n"),
    });
    // Each value its knob's to change, in both flavors.
    const lines = codeLines(tree, knobs, initialValues(knobs), "html");
    expect(
      lines.flatMap((line) => line.tokens).filter((token) => token.knob),
    ).toEqual([
      {
        kind: "number",
        text: "false",
        knob: "part:options.gestures.scrollToZoom",
      },
      { kind: "number", text: "0.09", knob: "part:options.animationTime" },
    ]);
  });
});

describe("knobProps", () => {
  it("keeps apart two elements' knobs of one prop by their keys", () => {
    const title: Knob[] = [{ prop: "as", key: "title:as", value: "h3" }];
    const summary: Knob[] = [{ prop: "as", key: "summary:as", value: "p" }];
    const values = initialValues([...title, ...summary]);
    expect(values).toEqual({ "title:as": "h3", "summary:as": "p" });
    expect(knobId(summary[0])).toBe("summary:as");
    expect(knobProps(title, { ...values, "title:as": "h4" })).toEqual({
      as: "h4",
    });
    expect(knobProps(summary, values)).toEqual({ as: "p" });
  });

  it("gives an object's keys to the demo inside the objects their path names", () => {
    const knobs: Knob[] = [
      { prop: "controls", value: true },
      { prop: "options.gestures.scrollToZoom", value: true },
      { prop: "options.gestures.flickMinSpeed", value: 200 },
      { prop: "options.animationTime", value: 0.09 },
    ];
    expect(knobProps(knobs, initialValues(knobs))).toEqual({
      controls: true,
      options: {
        gestures: { scrollToZoom: true, flickMinSpeed: 200 },
        animationTime: 0.09,
      },
    });
  });
});

describe("a prop's text", () => {
  /** What JSX gives a component for its prop, compiled as a bundler compiles it. */
  const readAsJsx = (code: string): unknown => {
    const { outputText, diagnostics } = transpileModule(`give(${code});`, {
      fileName: "example.jsx",
      reportDiagnostics: true,
      compilerOptions: {
        allowJs: true,
        jsx: JsxEmit.React,
        jsxFactory: "element",
      },
    });
    expect(diagnostics?.map(({ messageText }) => messageText)).toEqual([]);
    let given: unknown;
    new Function("give", "element", "Clover", outputText)(
      (props: { text: unknown }) => (given = props.text),
      (_: unknown, props: unknown) => props,
      {},
    );
    return given;
  };
  const readAsHtml = (code: string) =>
    new DOMParser()
      .parseFromString(code, "text/html")
      .querySelector("clover-value")!
      .getAttribute("text");
  const written = (text: string) =>
    code(
      {
        url: URL,
        nodes: [
          {
            jsx: "Clover.Value",
            html: "clover-value",
            attrs: [{ prop: "text", attribute: "text", value: text }],
          },
        ],
      },
      [],
    );

  /*
   * JSX reads a prop's quotes as HTML does: no escape, a backslash a backslash, and an
   * entity read. Written as JSON, `"\"great wave\""` ended at its second quote, so a
   * phrase searched for in quotation marks broke the component (2026-12-21).
   */
  it("reads back as it was given, in both flavors", () => {
    for (const text of [
      "Moskau",
      '"great wave"',
      "Hokusai's",
      `"Hokusai's" wave`,
      "C:\\prints\\new",
      "Smith & Sons",
      "&copy; 2026 &amp; after &#169; &nbsp",
      "Two\nlines",
      '"Two"\n\tlines\\',
      "{braces} and <b>tags</b>",
      "",
      "富嶽三十六景",
      '{"@context":"http://iiif.io/api/presentation/3/context.json"}',
      `${URL}?a=1&b=2;c=3`,
    ]) {
      const { react, html } = written(text);
      expect(readAsJsx(react), react).toBe(text);
      expect(readAsHtml(html), html).toBe(text);
    }
    // A carriage return is script's to keep: HTML's parser reads one as a line's end.
    expect(readAsJsx(written("Two\r\nlines").react)).toBe("Two\r\nlines");
  });

  it("is in the quotes that need the fewest escapes, an address as it is", () => {
    for (const [text, react] of [
      ["Moskau", '"Moskau"'],
      ['"great wave"', `'"great wave"'`],
      [`"Hokusai's" wave`, `'"Hokusai&#39;s" wave'`],
      [`Hokusai's "wave', '`, `"Hokusai's &quot;wave', '"`],
      [`${URL}?a=1&b=2`, `"${URL}?a=1&b=2"`],
      ["&copy; 2026", '"&amp;copy; 2026"'],
      ["Two\nlines", '{"Two\\nlines"}'],
    ])
      expect(written(text).react.replace(/\s+/g, " ")).toBe(
        `<Clover.Value text=${react} />`,
      );
  });
});

describe("a style's text", () => {
  /*
   * A font's name may need quotes of its own, which ended HTML's `style="…"` at the first
   * (2026-12-21). CSS reads either kind.
   */
  it("reads back as it was given, a font in quotes among it", () => {
    for (const fontFamily of [
      "Georgia, serif",
      '"Times New Roman", serif',
      "'Times New Roman', serif",
      `"Hokusai's Hand", 'Times New Roman', serif`,
      '"Smith & Sons &copy;", serif',
    ]) {
      const { react, html } = code(
        {
          url: URL,
          nodes: [
            {
              jsx: "div",
              html: "div",
              attrs: [
                {
                  prop: "style",
                  attribute: "style",
                  style: [
                    { name: "fontFamily", value: fontFamily },
                    { name: "maxHeight", value: 480 },
                  ],
                },
                { prop: "className", attribute: "class", value: "side" },
              ],
            },
          ],
        },
        [],
      );
      const read = new DOMParser().parseFromString(html, "text/html");
      const [element] = read.body.children;
      expect(element.getAttribute("style"), html).toBe(
        `font-family: ${fontFamily}; max-height: 480px`,
      );
      // Nothing of the style spilled into attributes of its own.
      expect([...element.attributes].map(({ name }) => name)).toEqual([
        "style",
        "class",
      ]);
      const [, object] = /style=\{(\{[\s\S]*\})\}\s/.exec(react)!;
      expect(new Function(`return (${object});`)(), react).toEqual({
        fontFamily,
        maxHeight: 480,
      });
    }
  });
});

describe("htmlValue and cssProperty", () => {
  it("says a fixed prop as HTML's code writes it, before its quotes", () => {
    const said = (attribute: Record<string, unknown>) =>
      htmlValue({ prop: "p", attribute: "p", ...attribute }, URL);
    expect(said({ url: true })).toBe(URL);
    expect(said({ template: "Document" })).toBe("document");
    expect(said({ value: true })).toBe(true);
    expect(said({ value: false })).toBe("false");
    expect(said({ value: 400 })).toBe("400");
    expect(said({ value: 'a "b" & c' })).toBe('a "b" & c');
    expect(said({ value: { en: ["A label"] } })).toBe('{"en":["A label"]}');
    expect(said({ value: ["a", "b"] })).toBe('["a","b"]');
    // What HTML has no fixed attribute for.
    expect(said({ knob: "p" })).toBeUndefined();
    expect(said({ template: "Document", knob: "p" })).toBeUndefined();
    expect(said({ style: [{ name: "height", value: 400 }] })).toBeUndefined();
    expect(said({ entries: [{ name: "a", value: 1 }] })).toBeUndefined();
    expect(said({ expression: "manifest.label" })).toBeUndefined();
  });

  it("is what HTML's code writes, for every kind of fixed value", () => {
    const attrs = [
      { prop: "iiifContent", attribute: "iiif-content", url: true },
      { prop: "template", attribute: "template", template: "Gallery" },
      { prop: "controls", attribute: "controls", value: false },
      { prop: "panelOpen", attribute: "panel-open", value: true },
      { prop: "height", attribute: "height", value: 400 },
      { prop: "label", attribute: "label", value: { en: ["A label"] } },
    ];
    const { html } = code(
      { url: URL, nodes: [{ jsx: "Viewer", html: "clover-viewer", attrs }] },
      [],
    );
    for (const attribute of attrs) {
      const value = htmlValue(attribute, URL);
      expect(html).toContain(
        value === true
          ? ` ${attribute.attribute}`
          : `${attribute.attribute}=${value!.includes('"') ? `'${value}'` : `"${value}"`}`,
      );
    }
  });

  it("writes a number bare wherever React does, so both flavors lay out alike", () => {
    const [, list] = /unitlessNumbers = new Set\(\s*"([^"]+)"/.exec(
      readFileSync(
        "node_modules/react-dom/cjs/react-dom-client.development.js",
        "utf8",
      ),
    )!;
    // What no browser Clover is built for reads: prefixes, and flexbox before its standard.
    const old =
      /^(Moz|ms|Web[kK]it(?!LineClamp))|^box|^flex(Positive|Negative|Order)$|^grid(Row|Column)Span$/;
    const bare = list.split(" ").filter((name) => !old.test(name));
    expect(bare.length).toBeGreaterThan(30);
    expect(
      bare.filter((name) => cssProperty(name, 2)[1] !== "2"),
      "Add to `UNITLESS`, in `docs/lib/live-code.ts`.",
    ).toEqual([]);
    for (const name of ["height", "gap", "marginTop"])
      expect(cssProperty(name, 2)[1]).toBe("2px");
  });

  it("writes a style's property as CSS does", () => {
    expect(cssProperty("gridTemplateColumns", "1fr 2fr")).toEqual([
      "grid-template-columns",
      "1fr 2fr",
    ]);
    expect(cssProperty("height", 400)).toEqual(["height", "400px"]);
    expect(cssProperty("margin", 0)).toEqual(["margin", "0"]);
    expect(cssProperty("lineHeight", 1.5)).toEqual(["line-height", "1.5"]);
    expect(cssProperty("--clover-items-height", 96)).toEqual([
      "--clover-items-height",
      "96",
    ]);
    // And as HTML's code says it.
    const { html } = code(
      {
        url: URL,
        nodes: [
          {
            jsx: "div",
            html: "div",
            attrs: [
              {
                prop: "style",
                attribute: "style",
                style: [
                  { name: "height", value: 400 },
                  { name: "gridTemplateColumns", value: "1fr 2fr" },
                ],
              },
            ],
          },
        ],
      },
      [],
    );
    expect(html).toContain(
      'style="height: 400px; grid-template-columns: 1fr 2fr"',
    );
  });
});
