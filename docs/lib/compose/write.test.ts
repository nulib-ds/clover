import type * as Clover from "@nulib/clover";
import type React from "react";
import { describe, expect, it } from "vitest";

import { DEFAULT_URL, jsxToHtml } from "docs/lib/jsx-to-html.mjs";
import { codeLines, textOf } from "docs/lib/live-code";
import { sideOf } from "./arrange";
import { findPart } from "./catalog";
import {
  type LayoutNode,
  NO_WAY_ON,
  PDF_ON_PAGES,
  blankTiles,
  checkLayout,
} from "./layout";
import {
  COMPONENT,
  DEFAULT_RESOURCE,
  SAMPLE_READ,
  codeAlone,
  compose,
  readied,
  treeOf,
} from "./write";
import { besideOf } from "docs/lib/compose/several";
import { encodeContentState } from "../../../packages/clover/src/core/content-state";
import { SPECS } from "../../../packages/clover/src/web-components/specs";

const URL = "https://example.org/iiif/manifest.json";
const OTHER = "https://example.org/iiif/other.json";
const CANVAS = "https://example.org/iiif/canvas/2";

/** A layout's code, which must hold. */
function code(input: unknown, flavor: "react" | "html" = "react") {
  const composed = compose(input, flavor);
  if (!composed.ok) throw new Error(JSON.stringify(composed.issues));
  return composed;
}

/**
 * HTML without the breaks the two writers place apart: inside a tag, and between an empty
 * element's tags.
 */
const flat = (html: string) =>
  html.replace(/\s+/g, " ").replace(/ >/g, ">").replace(/> <\//g, "></").trim();

/** What React cannot draw a part without, by its types: each prop with no `?`. */
type NeededBy<C> =
  C extends React.JSXElementConstructor<infer P>
    ? { [K in keyof P]-?: object extends Pick<P, K> ? never : K }[keyof P] &
        string
    : never;

/** Each part with such a prop. No hook's or helper's name begins with a capital. */
type Needed = {
  [K in keyof typeof Clover as K extends Capitalize<K>
    ? [NeededBy<(typeof Clover)[K]>] extends [never]
      ? never
      : K
    : never]: NeededBy<(typeof Clover)[K]>;
};

/**
 * Where a layout's code gets each: `asked` of the layout (`NEEDS`, `layout.ts`, for a
 * prop), `written` by the code, or `said` in a note, as only the page has it. A part that
 * comes to need one more fails `npm run typecheck` until it is added here, and then this
 * test until it is asked for, written or said: a Tab's `label` was none of the three
 * (nulib-ds/clover#540).
 */
const NEEDED: {
  [K in keyof Needed]: Record<Needed[K], "asked" | "written" | "said">;
} = {
  Root: { iiifContent: "written" },
  PanelToggle: { open: "said", onOpenChange: "said" },
  Tab: { label: "asked", value: "written" },
  Tip: { label: "asked" },
  Inset: { label: "asked", expandId: "written", onExpand: "written" },
  ReadMore: { children: "asked" },
};

describe("what React cannot draw a part without", () => {
  it.each(Object.entries(NEEDED))(
    "%s has from its layout or its code",
    (name, from) => {
      const needs = (how: string) =>
        Object.entries(from)
          .filter(([, each]) => each === how)
          .map(([prop]) => prop);
      const holder = findPart(name)?.inside?.[0];
      const composed = (given?: object) => {
        const node = { part: name === "Root" ? "Body" : name, ...given };
        return compose({
          resource: URL,
          parts: [holder ? { part: holder, children: [node] } : node],
        });
      };
      const asked = needs("asked");
      const bare = composed();
      expect(bare.ok).toBe(!asked.length);
      if (!bare.ok)
        expect(bare.issues.map(({ says }) => says)).toEqual([
          expect.stringMatching(new RegExp(`^(A )?${name} (needs|takes) `)),
        ]);
      const given = composed({
        ...(asked.includes("label") && { props: { label: "Words" } }),
        ...(asked.includes("children") && { children: [{ part: "Summary" }] }),
      });
      if (!given.ok) throw new Error(JSON.stringify(given.issues));
      for (const prop of needs("written"))
        expect(given.code).toContain(` ${prop}=`);
      if (needs("said").length)
        expect(JSON.stringify(given.notes)).toContain(`A ${name} `);
    },
  );
});

describe("compose", () => {
  it("writes a layout as a whole module, its resource written out", () => {
    const written = code({
      resource: URL,
      parts: [
        { part: "Body" },
        {
          element: "aside",
          props: { className: "side" },
          children: [
            { part: "Label", props: { as: "h2" } },
            { part: "Items", props: { layout: "grid" } },
          ],
        },
      ],
    });
    expect(written.code).toBe(
      [
        'import * as Clover from "@nulib/clover";',
        'import "@nulib/clover/styles.css";',
        'import "./clover-layout.css";',
        "",
        "export default function CloverLayout() {",
        "  return (",
        "    <Clover.Root",
        `      iiifContent="${URL}"`,
        '      className="clover-layout"',
        "      style={{",
        '        display: "flex",',
        '        flexDirection: "column",',
        '        gap: "var(--clover-space-l)",',
        "      }}",
        "    >",
        "      <Clover.Body />",
        "      <aside",
        '        className="side"',
        "        style={{",
        '          display: "flex",',
        '          flexDirection: "column",',
        '          gap: "var(--clover-space-l)",',
        "        }}",
        "      >",
        '        <Clover.Label as="h2" />',
        '        <Clover.Items layout="grid" />',
        "      </aside>",
        "    </Clover.Root>",
        "  );",
        "}",
      ].join("\n"),
    );
    expect(COMPONENT).toBe("CloverLayout");
    // Its stylesheet comes with it, and what to do with the two.
    expect(written.css).toMatch(/^\/\* clover-layout\.css: /);
    expect(written.notes).toEqual([
      {
        level: "note",
        at: "css",
        says: expect.stringMatching(/^Save `css` as clover-layout\.css beside/),
      },
    ]);
    expect(written.install).toBe("npm install @nulib/clover");
    expect(written.parts.map((part) => part.name)).toEqual([
      "Body",
      "Label",
      "Items",
    ]);
    expect(written.parts[2]).toMatchObject({
      docs: expect.stringMatching(/\/docs\/items$/),
      loads: expect.stringMatching(/^\d+(\.\d)? kB$/),
    });
  });

  it("writes the Viewer in a template, with its imports and its styles", () => {
    const written = code({
      resource: URL,
      viewer: { template: "Document", props: { defaultSidebarOpen: false } },
    });
    expect(written.code).toBe(
      [
        'import Viewer from "@nulib/clover";',
        'import { Document } from "@nulib/clover/templates";',
        'import "@nulib/clover/styles.css";',
        'import "@nulib/clover/templates.css";',
        "",
        "export default function CloverLayout() {",
        "  return (",
        "    <Viewer",
        `      iiifContent="${URL}"`,
        "      template={Document}",
        "      defaultSidebarOpen={false}",
        "    />",
        "  );",
        "}",
      ].join("\n"),
    );
    // A template has all it needs in the package's own styles.
    expect(written).not.toHaveProperty("css");
    expect(written.notes).toEqual([]);
    expect(written.template).toMatchObject({
      name: "Document",
      use: expect.stringMatching(/^Use it to read books/),
      docs: expect.stringMatching(/\/docs\/viewer\/document$/),
      loads: expect.stringMatching(/ kB$/),
    });
  });

  it("writes what a part with no Root shows once: its own, else the layout's", () => {
    const layout = {
      resource: URL,
      root: false as const,
      parts: [
        { part: "Canvas", props: { iiifContent: OTHER } },
        { part: "Canvas", props: { src: "https://example.org/a.jpg" } },
        { part: "Canvas" },
      ],
    };
    // Given twice, HTML reads the first, and JSX does not compile.
    const html = flat(code(layout, "html").code);
    expect(html.match(/<clover-canvas[^>]*>/g)).toEqual([
      `<clover-canvas iiif-content="${OTHER}">`,
      '<clover-canvas src="https://example.org/a.jpg">',
      `<clover-canvas iiif-content="${URL}">`,
    ]);
    const { code: react } = code(layout);
    expect(react.match(/<Clover\.Canvas[^>]*>/g)).toEqual([
      `<Clover.Canvas iiifContent="${OTHER}" />`,
      '<Clover.Canvas src="https://example.org/a.jpg" />',
      `<Clover.Canvas iiifContent="${URL}" />`,
    ]);
  });

  it("writes a part drawn alone as the parts are, Map too", () => {
    expect(
      code({ resource: URL, root: false, parts: [{ part: "Map" }] }).code,
    ).toBe(
      [
        'import * as Clover from "@nulib/clover";',
        'import "@nulib/clover/styles.css";',
        "",
        "export default function CloverLayout() {",
        `  return <Clover.Map iiifContent="${URL}" />;`,
        "}",
      ].join("\n"),
    );
    // Several parts alone are a column, as a Root's are.
    expect(
      code({
        resource: URL,
        root: false,
        parts: [{ part: "Canvas" }, { part: "Map" }],
      }).code.split("\n"),
    ).toEqual([
      'import * as Clover from "@nulib/clover";',
      'import "@nulib/clover/styles.css";',
      "",
      "export default function CloverLayout() {",
      "  return (",
      "    <div",
      "      style={{",
      '        display: "flex",',
      '        flexDirection: "column",',
      '        gap: "var(--clover-space-l)",',
      "      }}",
      "    >",
      '      <div style={{ height: "var(--clover-body-height, 60vh)" }}>',
      `        <Clover.Canvas iiifContent="${URL}" />`,
      "      </div>",
      `      <Clover.Map iiifContent="${URL}" />`,
      "    </div>",
      "  );",
      "}",
    ]);
  });

  it("writes HTML as the docs turn React into it", () => {
    const layouts = [
      {
        parts: [
          { part: "Body", props: { controls: false } },
          {
            element: "aside",
            props: { style: { width: 320, overflowY: "auto" } },
            children: [{ part: "Items", props: { layout: "list" } }],
          },
        ],
      },
      {
        root: { language: "fr" },
        parts: [
          {
            part: "Panel",
            children: [
              {
                part: "Tab",
                props: { value: "about", label: "About" },
                children: [{ part: "About" }],
              },
            ],
          },
        ],
      },
      { viewer: { template: "Gallery", props: { size: "12rem" } } },
      { viewer: { props: { items: false, headingLevel: 3 } } },
      { root: false, parts: [{ part: "Map", props: { overlayOpacity: 0.5 } }] },
      // Where a part opens: React's `defaultX`, which the docs turn into the element's `x`.
      {
        root: { canvasId: CANVAS },
        parts: [
          { part: "Body" },
          {
            part: "Panel",
            props: { sections: ["transcript", "contents"], value: "contents" },
          },
        ],
      },
      // Resources to compare: parts in a Root each, the Viewer each, a part alone each.
      { resources: [URL, OTHER], parts: [{ part: "Label" }, { part: "Body" }] },
      { resources: [URL, OTHER], viewer: { template: "Document" } },
      { resources: [URL, OTHER], root: false, parts: [{ part: "Map" }] },
    ];
    for (const layout of layouts) {
      // The markup React's component returns, as a docs example writes it: a statement.
      const markup = textOf(
        codeLines(treeOf(readied(layout).layout!), [], {}, "react"),
      );
      const turned = jsxToHtml(markup, { specs: SPECS });
      expect(turned.reason).toBeUndefined();
      // After the stylesheet's link, which React imports.
      const { code: html, css } = code(layout, "html");
      const link = '<link rel="stylesheet" href="clover-layout.css" />\n\n';
      expect(html.startsWith(link)).toBe(Boolean(css));
      expect(flat(html.replace(link, ""))).toBe(flat(turned.html!));
      // The component returns that markup, whole, and nothing else.
      const [imports, returned] = code(layout)
        .code.replace('import "./clover-layout.css";\n', "")
        .split(`\nexport default function ${COMPONENT}() {\n`);
      expect(markup.startsWith(imports)).toBe(true);
      expect(
        returned
          .replace(/^\s*return \(?/, "")
          .replace(/\)?;\n\}$/, "")
          .replace(/\s+/g, ""),
      ).toBe(
        markup.slice(imports.length).replace(/;$/, "").replace(/\s+/g, ""),
      );
    }
  });

  /*
   * A view by itself fills what it is in, in React, with no size of its own: in a page
   * that gave it none it was 0px tall, whatever height its layout gave it (2026-12-22).
   * In HTML its element is that box.
   */
  it("puts a view by itself in the box React's needs, with its style, its class and its id", () => {
    const of = (node: LayoutNode, flavor: "react" | "html" = "react") =>
      code({ resource: URL, root: false, parts: [node] }, flavor).code;
    const open =
      '    <div style={{ height: "var(--clover-body-height, 60vh)" }}>';
    for (const part of ["Canvas", "Timeline", "Scene", "Pdf"]) {
      expect(of({ part })).toContain(
        [
          open,
          `      <Clover.${part} iiifContent="${URL}" />`,
          "    </div>",
        ].join("\n"),
      );
      expect(of({ part }, "html").replace(/\s+/g, " ")).toMatch(
        new RegExp(`<clover-${part.toLowerCase()} iiif-content="[^"]+">`),
      );
    }
    // A height it is given is the box's, and so is all else that says where it sits.
    const given: LayoutNode = {
      part: "Canvas",
      props: {
        id: "print",
        className: "print",
        placeholder: false,
        style: { height: 300, maxWidth: "40rem" },
      },
    };
    const flat = (written: string) => written.replace(/\s+/g, " ");
    expect(flat(of(given))).toContain(
      `<div id="print" className="print" style={{ height: 300, maxWidth: "40rem" }} > <Clover.Canvas iiifContent="${URL}" placeholder={false} /> </div>`,
    );
    expect(flat(of(given, "html"))).toContain(
      `<clover-canvas iiif-content="${URL}" id="print" class="print" placeholder="false" style="height: 300px; max-width: 40rem">`,
    );
    // The Body has a height of its own in both.
    expect(
      code({ resource: URL, parts: [{ part: "Label" }, { part: "Body" }] })
        .code,
    ).not.toContain("60vh");
  });

  /*
   * As `llms.txt` says to: "give that box a height". React's code put the Canvas in one more,
   * as tall as the Body, which ran past it (2026-12-23).
   */
  it("leaves a view in the box a layout gives it, where that has a height", () => {
    const of = (
      style: Record<string, string | number>,
      flavor: "react" | "html" = "react",
    ) =>
      code(
        {
          resource: URL,
          root: false,
          parts: [
            {
              element: "div",
              props: { style },
              children: [{ part: "Canvas" }],
            },
          ],
        },
        flavor,
      ).code.replace(/\s+/g, " ");
    expect(of({ height: 500 })).toContain(
      `<div style={{ height: 500 }}> <Clover.Canvas iiifContent="${URL}" /> </div>`,
    );
    expect(of({ height: 500 }, "html")).toContain(
      `<clover-canvas iiif-content="${URL}" style="height: 500px"> </clover-canvas>`,
    );
    const wide = { height: 500, maxWidth: "60rem" };
    expect(of(wide)).toContain(
      `<div style={{ height: 500, maxWidth: "60rem" }}> <Clover.Canvas iiifContent="${URL}" /> </div>`,
    );
    expect(of(wide, "html")).toContain(
      `<div style="height: 500px; max-width: 60rem"> <clover-canvas iiif-content="${URL}" style="height: 100%"> </clover-canvas> </div>`,
    );
  });

  it("writes resources to compare side by side, each in a Root of its own", () => {
    const written = code({
      resources: [URL, OTHER],
      parts: [{ part: "Label", props: { as: "h3" } }, { part: "Body" }],
    });
    // Each view starts where the next does: the title is a row of the grid around them.
    const rows = [
      'display: "grid",',
      'gridTemplateColumns: "minmax(0, 1fr)",',
      'gridTemplateRows: "subgrid",',
      'gridRow: "span 2",',
    ];
    expect(written.code).toBe(
      [
        'import * as Clover from "@nulib/clover";',
        'import "@nulib/clover/styles.css";',
        'import "./clover-layout.css";',
        "",
        "export default function CloverLayout() {",
        "  return (",
        "    <div",
        "      style={{",
        '        display: "grid",',
        `        gridTemplateColumns: "${besideOf(2).gridTemplateColumns}",`,
        '        gap: "var(--clover-space-xl)",',
        "      }}",
        "    >",
        "      <div",
        "        style={{",
        ...rows.map((each) => `          ${each}`),
        "        }}",
        "      >",
        "        <Clover.Root",
        `          iiifContent="${URL}"`,
        '          className="clover-layout"',
        "          style={{",
        ...rows.map((each) => `            ${each}`),
        '            gap: "var(--clover-space-l)",',
        "          }}",
        "        >",
        '          <Clover.Label as="h3" />',
        "          <Clover.Body />",
        "        </Clover.Root>",
        "      </div>",
        "      <div",
        "        style={{",
        ...rows.map((each) => `          ${each}`),
        "        }}",
        "      >",
        "        <Clover.Root",
        `          iiifContent="${OTHER}"`,
        '          className="clover-layout"',
        "          style={{",
        ...rows.map((each) => `            ${each}`),
        '            gap: "var(--clover-space-l)",',
        "          }}",
        "        >",
        '          <Clover.Label as="h3" />',
        "          <Clover.Body />",
        "        </Clover.Root>",
        "      </div>",
        "    </div>",
        "  );",
        "}",
      ].join("\n"),
    );
    // Each part once, however many resources show it.
    expect(written.parts.map((part) => part.name)).toEqual(["Label", "Body"]);
    const html = code(
      { resources: [URL, OTHER], viewer: { template: "Gallery" } },
      "html",
    ).code;
    expect(html).toContain(
      `style="display: grid; grid-template-columns: ${besideOf(2).gridTemplateColumns}; gap: ${besideOf(2).gap}">`,
    );
    expect(html.match(/<clover-viewer/g)).toHaveLength(2);
    expect(html).toContain(`iiif-content="${URL}"`);
    expect(html).toContain(`iiif-content="${OTHER}"`);
    // A column never narrower than a phone's width, nor wider than its page (1.4.10), and
    // never more of them than there are resources, as the title is across them all.
    expect(besideOf(2).gridTemplateColumns).toBe(
      "repeat(auto-fit, minmax(min(100%, max(19rem, (100% - var(--clover-space-xl)) / 2 - 1px)), 1fr))",
    );
  });

  it("holds whether a toggle's pane is open in React's state, and leaves it to HTML's toggle", () => {
    /** A Split whose pane beside the Body is shown and hidden by the Body's toggle. */
    const toggled = (ids: string[]) => ({
      part: "Split",
      children: [
        {
          part: "SplitPane",
          children: [
            {
              part: "Body",
              children: ids.map((controls) => ({
                part: "PanelToggle",
                props: { controls },
              })),
            },
          ],
        },
        { part: "SplitHandle" },
        ...ids.map((id) => ({
          part: "SplitPane",
          props: { id, size: "24rem" },
          children: [{ part: "Annotations" }],
        })),
      ],
    });
    const react = code({ resource: URL, parts: [toggled(["side"])] }).code;
    expect(react).toBe(
      [
        'import { useState } from "react";',
        'import * as Clover from "@nulib/clover";',
        'import "@nulib/clover/styles.css";',
        'import "./clover-layout.css";',
        "",
        "export default function CloverLayout() {",
        "  const [open, setOpen] = useState(true);",
        "",
        "  return (",
        "    <Clover.Root",
        `      iiifContent="${URL}"`,
        '      className="clover-layout"',
        "    >",
        '      <Clover.Split className="clover-under">',
        "        <Clover.SplitPane>",
        "          <Clover.Body>",
        "            <Clover.PanelToggle",
        '              controls="side"',
        "              open={open}",
        "              onOpenChange={setOpen}",
        "            />",
        "          </Clover.Body>",
        "        </Clover.SplitPane>",
        "        <Clover.SplitHandle />",
        "        <Clover.SplitPane",
        '          id="side"',
        "          hidden={!open}",
        '          size="24rem"',
        '          className="clover-under-inset clover-under-box"',
        '          float="never"',
        "          style={{",
        '            contain: "size",',
        '            overflowY: "auto",',
        '            paddingInlineStart: "var(--clover-inset)",',
        "          }}",
        "        >",
        "          <Clover.Annotations />",
        "        </Clover.SplitPane>",
        "      </Clover.Split>",
        "    </Clover.Root>",
        "  );",
        "}",
      ].join("\n"),
    );
    // HTML's toggle keeps it itself, by the `hidden` of what it names.
    const html = code({ resource: URL, parts: [toggled(["side"])] }, "html");
    expect(flat(html.code)).toContain(
      '<clover-body> <clover-panel-toggle controls="side"></clover-panel-toggle></clover-body>',
    );
    expect(flat(html.code)).toContain(
      '<clover-split-pane id="side" size="24rem" class="clover-under-inset clover-under-box" float="never" style="contain: size; overflow-y: auto; padding-inline-start: var(--clover-inset)">',
    );
    expect(html.code).not.toMatch(/open|hidden|useState/);
    // A preview's code, a statement elsewhere, is the component where it holds state.
    const tree = treeOf(
      checkLayout({ resource: URL, parts: [toggled(["side"])] }).layout!,
    );
    expect(tree.component).toBe(COMPONENT);
    expect(tree.state).toEqual([
      { name: "open", setter: "setOpen", value: true },
    ]);
    expect(
      treeOf(checkLayout({ resource: URL, parts: [{ part: "Body" }] }).layout!)
        .component,
    ).toBeUndefined();
    // Two toggles: each state named for its pane.
    const two = code({
      resource: URL,
      parts: [toggled(["notes-a", "b"])],
    }).code;
    expect(two).toContain(
      "const [notesAOpen, setNotesAOpen] = useState(true);",
    );
    expect(two).toContain("const [bOpen, setBOpen] = useState(true);");
    expect(two).toContain('id="notes-a"');
    expect(two).toContain("hidden={!notesAOpen}");
    // Side by side: each copy's toggle names its own pane, and holds its own state.
    const beside = code({
      resources: [URL, OTHER],
      parts: [{ part: "Label", props: { as: "h3" } }, toggled(["side"])],
    }).code;
    expect(beside).toContain("const [open1, setOpen1] = useState(true);");
    expect(beside).toContain("const [open2, setOpen2] = useState(true);");
    for (const copy of [1, 2]) {
      expect(beside).toContain(`controls="side-${copy}"`);
      expect(beside).toContain(`hidden={!open${copy}}`);
    }
    expect(beside.match(/import \{ useState \}/g)).toHaveLength(1);
    const besideHtml = code(
      {
        resources: [URL, OTHER],
        parts: [{ part: "Label", props: { as: "h3" } }, toggled(["side"])],
      },
      "html",
    ).code;
    expect(besideHtml).toContain('id="side-1"');
    expect(besideHtml).toContain('controls="side-2"');
  });

  it("gives a closable Panel React's `onClose`, which hides what its toggle shows, or itself, and leaves HTML's `closable`", () => {
    const pane = (panel: object) => ({
      part: "Split",
      children: [
        {
          part: "SplitPane",
          children: [
            {
              part: "Body",
              children: [{ part: "PanelToggle", props: { controls: "side" } }],
            },
          ],
        },
        { part: "SplitHandle" },
        { part: "SplitPane", props: { id: "side" }, children: [panel] },
      ],
    });
    const closable = { part: "Panel", props: { closable: true } };
    const react = code({ resource: URL, parts: [pane(closable)] }).code;
    // React's Panel has no `closable`: its close button shows given `onClose`.
    expect(react).not.toContain("closable");
    expect(react).toContain("<Clover.Panel onClose={() => setOpen(false)} />");
    expect(react.match(/useState/g)).toHaveLength(2);
    const html = code({ resource: URL, parts: [pane(closable)] }, "html").code;
    expect(html).toContain("<clover-panel closable></clover-panel>");
    expect(html).not.toMatch(/onClose|useState|hidden/);
    // With no toggle, it hides itself, by state of its own, as its element does.
    const alone = code({ resource: URL, parts: [closable] }).code;
    expect(alone).toContain(
      "const [panelShown, setPanelShown] = useState(true);",
    );
    expect(flat(alone)).toContain(
      "<Clover.Panel hidden={!panelShown} onClose={() => setPanelShown(false)} />",
    );
    // Not closable: nothing to close, and nothing written in its place.
    const not = code({
      resource: URL,
      parts: [{ part: "Panel", props: { closable: false } }],
    }).code;
    expect(not).not.toMatch(/closable|onClose|useState/);
  });

  it("holds whether an Inset is expanded in React's state, and sets HTML's as it is pressed", () => {
    const inset = (props: object = {}) => ({
      part: "Inset",
      props: { label: "Expand map", ...props },
      children: [{ part: "Map", props: { navigable: false } }],
    });
    const react = code({ resource: URL, parts: [{ part: "Body" }, inset()] });
    expect(react.code).toContain(
      "const [expanded, setExpanded] = useState(false);",
    );
    expect(flat(react.code)).toContain(
      '<Clover.Inset label="Expand map" style={{ width: "14rem" }} expandId="inset-expand" expanded={expanded} onExpand={() => setExpanded(true)}>',
    );
    const html = code(
      { resource: URL, parts: [{ part: "Body" }, inset()] },
      "html",
    ).code;
    expect(flat(html)).toContain(
      '<clover-inset label="Expand map" style="width: 14rem" expand-id="inset-expand">',
    );
    expect(html).toContain(
      [
        '<script type="module">',
        '  document.querySelectorAll("clover-inset").forEach((inset) =>',
        '    inset.addEventListener("clover-expand", () =>',
        '      inset.toggleAttribute("expanded", true),',
        "    ),",
        "  );",
        "</script>",
      ].join("\n"),
    );
    // Given expanded, it starts so; its own expand button's id is kept.
    const given = code({
      resource: URL,
      parts: [inset({ expanded: true, expandId: "map-expand" })],
    }).code;
    expect(given).toContain("useState(true);");
    expect(given).toContain('expandId="map-expand"');
    expect(given.match(/expandId=/g)).toHaveLength(1);
    expect(
      code({ resource: URL, parts: [inset({ expanded: true })] }, "html").code,
    ).toMatch(/<clover-inset[^>]*\sexpanded\s/);
    // A layout gives its label, its expand button's name: React's Inset needs it.
    expect(compose({ resource: URL, parts: [{ part: "Inset" }] })).toEqual({
      ok: false,
      issues: [
        expect.objectContaining({
          level: "error",
          says: expect.stringMatching(/^Inset needs `label`/),
        }),
      ],
    });
  });

  it("writes where a part opens as React's `defaultX`, which leaves the part its state, and as its element's attribute", () => {
    // A Collection's member and its Canvas to open on, and the Panel's section.
    const opened = {
      resource: URL,
      root: { manifestId: OTHER, canvasId: CANVAS },
      parts: [
        { part: "Body" },
        {
          part: "Panel",
          props: { sections: ["transcript", "contents"], value: "contents" },
        },
      ],
    };
    const react = code(opened).code;
    expect(react).toBe(
      [
        'import * as Clover from "@nulib/clover";',
        'import "@nulib/clover/styles.css";',
        'import "./clover-layout.css";',
        "",
        "export default function CloverLayout() {",
        "  return (",
        "    <Clover.Root",
        `      iiifContent="${URL}"`,
        `      defaultManifestId="${OTHER}"`,
        `      defaultCanvasId="${CANVAS}"`,
        '      className="clover-layout"',
        "      style={{",
        '        display: "flex",',
        '        flexDirection: "column",',
        '        gap: "var(--clover-space-l)",',
        "      }}",
        "    >",
        "      <Clover.Body />",
        "      <Clover.Panel",
        '        sections={["transcript", "contents"]}',
        '        defaultValue="contents"',
        "      />",
        "    </Clover.Root>",
        "  );",
        "}",
      ].join("\n"),
    );
    /*
     * Never the prop React's part holds as given (`value`, `canvasId`, `manifestId`): a
     * layout has no callback to change it by, so a tab pressed would never be shown, nor a
     * Canvas chosen reached (`write.render.test.tsx` draws the module, and presses).
     */
    expect(react).not.toMatch(/\s(value|canvasId|manifestId)=/);
    // The element takes each as where it opens, and keeps its own state: as it was.
    const html = code(opened, "html").code;
    expect(flat(html)).toContain(
      `<clover-root iiif-content="${URL}" manifest-id="${OTHER}" canvas-id="${CANVAS}"`,
    );
    expect(flat(html)).toContain(
      `<clover-panel sections='["transcript","contents"]' value="contents"></clover-panel>`,
    );
    expect(html).not.toMatch(/default/i);

    // A layout that says React's own name is read as the same prop, and written the same.
    const named = (props: Record<string, unknown>, flavor?: "html") =>
      code({ resource: URL, parts: [{ part: "Panel", props }] }, flavor).code;
    expect(named({ defaultValue: "contents" })).toBe(
      named({ value: "contents" }),
    );
    expect(named({ defaultValue: "contents" })).toContain(
      '<Clover.Panel defaultValue="contents" />',
    );
    expect(named({ defaultValue: "contents" }, "html")).toContain(
      '<clover-panel value="contents"></clover-panel>',
    );

    // What the engine itself arranges: a Panel opened on the first section asked for.
    for (const side of [
      sideOf(["annotations", "search"]),
      sideOf(["annotations"], { panel: true }),
    ]) {
      const arranged = code({
        resource: URL,
        parts: [{ part: "Body" }, ...side],
      });
      expect(arranged.code).toContain('defaultValue="annotations"');
      expect(arranged.code).not.toMatch(/\svalue=/);
    }

    // A `value` that is what a part shows or is named by, never where it opens, stays.
    expect(
      code({
        resource: URL,
        parts: [
          {
            part: "Panel",
            children: [
              {
                part: "Tab",
                props: { value: "about", label: "About" },
                children: [{ part: "About" }],
              },
            ],
          },
          { part: "Rights", props: { value: "https://example.org/rights" } },
        ],
      }).code,
    ).toMatch(
      /<Clover\.Tab\s+value="about"[\s\S]*<Clover\.Rights value="https:\/\/example\.org\/rights" \/>/,
    );
    // The Viewer's own props are its `defaultX` already, as its element's spec names them.
    expect(
      code({ resource: URL, viewer: { props: { defaultCanvasId: CANVAS } } })
        .code,
    ).toContain(`defaultCanvasId="${CANVAS}"`);
  });

  it("says which members of a Collection given whole have no picture, where it lists them", () => {
    const item = (at: number, more: Record<string, unknown> = {}) => ({
      id: `https://iiif.example.org/works/${at}/manifest.json`,
      type: "Manifest",
      label: { en: [`Work ${at}`] },
      ...more,
    });
    const thumbnail = [
      { id: "https://iiif.example.org/works/1.jpg", type: "Image" },
    ];
    const collection = (items: unknown[]) => ({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://iiif.example.org/made/collection",
      type: "Collection",
      label: { en: ["Two works"] },
      items,
    });
    const said = (layout: Record<string, unknown>) =>
      code(layout)
        .notes.filter(({ at }) => at === "resource")
        .map(({ says }) => says);
    const gallery = { viewer: { template: "Gallery" } };
    const blank = [item(1, { thumbnail }), item(2, { thumbnail: [] })];
    for (const listed of [
      gallery,
      { parts: [{ part: "Body" }, { part: "Items" }] },
    ])
      expect(said({ resource: collection(blank), ...listed })).toEqual([
        blankTiles(1, 2),
      ]);
    // Presentation 2 names them `manifests`.
    expect(
      said({
        resource: {
          "@context": "http://iiif.io/api/presentation/2/context.json",
          "@id": "https://iiif.example.org/made/collection",
          "@type": "sc:Collection",
          label: "Two works",
          manifests: [1, 2].map((at) => ({
            "@id": `https://iiif.example.org/works/${at}/manifest.json`,
            "@type": "sc:Manifest",
            label: `Work ${at}`,
          })),
        },
        ...gallery,
      }),
    ).toEqual([blankTiles(2, 2)]);
    // Each pictured, no list of them, or a resource by its address, which this never reads.
    for (const quiet of [
      { resource: collection([item(1, { thumbnail })]), ...gallery },
      { resource: collection(blank), parts: [{ part: "Label" }] },
      { resource: URL, ...gallery },
    ])
      expect(said(quiet)).toEqual([]);
  });

  it("says where nothing in it goes on from the first Canvas, which it does not count", () => {
    const at = (parts: LayoutNode[], more: Record<string, unknown> = {}) =>
      code({ resource: URL, parts, ...more })
        .notes.filter(({ says }) => says === NO_WAY_ON)
        .map((note) => note.at);
    const [body, canvas] = [{ part: "Body" }, { part: "Canvas" }];
    const pane = (...children: LayoutNode[]) => ({
      part: "SplitPane",
      children,
    });
    expect(at([body])).toEqual(["parts[0]"]);
    // A newspaper's page beside its transcript, its second page let go of (2026-12-23).
    expect(
      at([
        {
          part: "Split",
          children: [
            pane(canvas),
            { part: "SplitHandle" },
            pane({ part: "Transcript" }),
          ],
        },
      ]),
    ).toEqual(["parts[0].children[0].children[0]"]);
    for (const part of ["Items", "Next", "Contents", "Panel"])
      expect(at([body, { part }]), part).toEqual([]);
    // One that names its Canvas, or has content of its own, shows what was asked for.
    expect(at([body], { root: { canvasId: `${URL}/canvas/2` } })).toEqual([]);
    expect(
      at([{ part: "Canvas", props: { iiifContent: URL } }], {
        resource: undefined,
        root: false,
      }),
    ).toEqual([]);
    // Given whole, a resource is counted.
    const book = (pages: number) => ({
      id: "https://example.org/book",
      type: "Manifest",
      items: Array.from({ length: pages }, (_, page) => ({
        id: `https://example.org/book/${page}`,
        type: "Canvas",
      })),
    });
    expect(at([body], { resource: book(1) })).toEqual([]);
    expect(at([body], { resource: book(2) })).toEqual(["parts[0]"]);
  });

  it("says that a page shows a PDF only where its server lets it, of a resource given whole", () => {
    const report = {
      id: "https://example.org/report",
      type: "Manifest",
      items: [
        {
          id: "https://example.org/report/canvas",
          type: "Canvas",
          items: [
            {
              type: "AnnotationPage",
              items: [
                {
                  type: "Annotation",
                  motivation: "painting",
                  body: {
                    id: "https://archive.example.org/report.pdf",
                    type: "Text",
                    format: "application/pdf",
                  },
                  target: "https://example.org/report/canvas",
                },
              ],
            },
          ],
        },
      ],
    };
    const book = {
      id: "https://example.org/book",
      type: "Manifest",
      items: [{ id: "https://example.org/book/1", type: "Canvas" }],
    };
    const at = (layout: Record<string, unknown>, flavor?: "react" | "html") =>
      code(layout, flavor)
        .notes.filter(({ says }) => says === PDF_ON_PAGES)
        .map((note) => note.at);
    const parts: LayoutNode[] = [{ part: "Label" }, { part: "Body" }];
    for (const flavor of ["react", "html"] as const) {
      expect(at({ resource: report, viewer: {} }, flavor)).toEqual([
        "resource",
      ]);
      expect(at({ resource: report, parts }, flavor)).toEqual(["resource"]);
    }
    // As its text, too, and by itself, with no Root.
    expect(at({ resource: JSON.stringify(report), parts })).toEqual([
      "resource",
    ]);
    expect(
      at({ resource: report, root: false, parts: [{ part: "Pdf" }] }),
    ).toEqual(["resource"]);
    // Once, whichever of several it is.
    expect(at({ resources: [book, report], parts })).toEqual(["resources[1]"]);
    expect(at({ resources: [report, report], viewer: {} })).toEqual([
      "resources[0]",
    ]);
    // Nothing where no PDF is shown, or where none is known of: an address is not read.
    expect(at({ resource: book, viewer: {} })).toEqual([]);
    expect(at({ resource: URL, viewer: {} })).toEqual([]);
    expect(at({ resource: report, parts: [{ part: "Metadata" }] })).toEqual([]);
    // What to do about it is said with it, and never that every page can.
    expect(PDF_ON_PAGES).toMatch(/only where the PDF's server lets/);
    expect(PDF_ON_PAGES).toMatch(/A copy on the page's own site.*shows\.$/);
  });

  it("titles a layout with a heading, and says where it titles a whole page", () => {
    const { code: react, notes } = code({
      resource: URL,
      parts: [{ part: "Label" }, { part: "Body" }],
    });
    expect(react).toContain('<Clover.Label as="h2" />');
    expect(notes[0]).toEqual({
      level: "note",
      at: "parts[0]",
      says: expect.stringMatching(/^Gave this Label `as` h2, .+ `as` h1\.$/),
    });
    // Each is named by where it is, however deep, and several works' together.
    expect(
      code({
        resource: URL,
        parts: [
          { part: "Body" },
          { element: "header", children: [{ part: "Label" }] },
        ],
      }).notes[0].at,
    ).toBe("parts[1].children[0]");
    const [first, second] = ["A", "B"].map((label, at) => [
      { part: "Label", props: { label } },
      { part: "Canvas", props: { iiifContent: `https://a.org/${at}.json` } },
    ]);
    expect(
      code({ root: false, parts: [...first, ...second] }).notes[0],
    ).toEqual({
      level: "note",
      at: "parts[0], parts[2]",
      says: "Gave these Labels `as` h2, so each work's title is a heading.",
    });
    // Nor is the one Label written for each of several works the whole page's title.
    expect(
      code({
        resources: [URL, "https://a.org/2.json"],
        parts: [{ part: "Label" }, { part: "Body" }, { part: "Items" }],
      }).notes[0],
    ).toEqual({
      level: "note",
      at: "parts[0]",
      says: "Gave this Label `as` h2, so each work's title is a heading.",
    });
    // One with a heading of its own, or an element chosen for its title, is as it was.
    for (const title of [
      { part: "Label", props: { as: "h1" } },
      { part: "Label", props: { as: "p" } },
    ]) {
      const own = code({
        resource: URL,
        parts: [title, { part: "Body" }, { part: "Items" }],
      });
      expect(own.code).toContain(`<Clover.Label as="${title.props.as}" />`);
      expect(own.notes.map(({ at }) => at)).toEqual(["css"]);
    }
  });

  it("wears a look in its stylesheet, one ground around several side by side", () => {
    const styling = { background: "#faf6ee", font: "EB Garamond, serif" };
    const one = code({ resource: URL, styling, parts: [{ part: "Body" }] });
    expect(one.css).toMatch(
      /@import url\("https:\/\/cdn\.jsdelivr\.net\/npm\/@fontsource\/eb-garamond@5\/400\.css"\);/,
    );
    expect(one.css).toMatch(/\n\.clover-layout \{\n  color-scheme: light;/);
    expect(one.code).not.toContain("clover-layouts");
    const two = code({
      resources: [URL, OTHER],
      styling,
      parts: [{ part: "Body" }],
    });
    expect(two.css).toMatch(/\n\.clover-layouts \{\n  color-scheme: light;/);
    expect(two.code).toContain('<div\n      className="clover-layouts"');
    // The Viewer has a stylesheet for its look alone, and the higher-contrast mode where
    // an accent needs it.
    const viewer = code({
      resource: URL,
      styling: { accent: "#d96a00" },
      viewer: {},
    });
    expect(viewer.css).toMatch(/\n\.clover-look \{\n  --clover-color-accent/);
    expect(viewer.css).not.toContain("clover-group");
    expect(viewer.code).toContain("highContrast");
    // Found by a class of its own, so a layout's words' rules never reach its template's.
    expect(viewer.code).toContain('className="clover-look"');
  });

  it("says the higher-contrast mode around parts with no Root, one work or several", () => {
    const parts = [
      { part: "Label", props: { label: "Wave" } },
      { part: "Canvas" },
    ];
    const styling = { accent: "#d96a00" };
    const one = code({ resource: URL, root: false, styling, parts });
    expect(one.code).toMatch(/data-high-contrast\s+className="clover-layout"/);
    const two = code({
      resources: [URL, OTHER],
      root: false,
      styling,
      parts,
    });
    expect(two.code).toMatch(/className="clover-layouts"\s+data-high-contrast/);
    expect(two.code.match(/data-high-contrast/g)).toHaveLength(1);
    // Each Root says it where there is one, and no look with no need of it does.
    const rooted = code({ resources: [URL, OTHER], styling, parts });
    expect(rooted.code).not.toContain("data-high-contrast");
    expect(rooted.code.match(/highContrast/g)).toHaveLength(2);
    expect(
      code({
        resources: [URL, OTHER],
        root: false,
        styling: { accent: "#4e2a84" },
        parts,
      }).code,
    ).not.toContain("data-high-contrast");
  });

  it("says what its stylesheet holds, and what comes before it", () => {
    const said = (layout: object) =>
      code({ resource: URL, ...layout }).notes.find(({ at }) => at === "css")
        ?.says;
    const parts = [{ part: "Label", props: { as: "h2" } }, { part: "Body" }];
    expect(said({ parts })).toMatch(
      /its titles|the layout's titles, .*which any rule of the page's own comes before\.$/,
    );
    const styling = { accent: "#4e2a84" };
    expect(said({ parts, styling })).toMatch(
      /comes before, and its look, which a class of the page's on the layout does, in a stylesheet loaded after it\.$/,
    );
    // The Viewer's words are its template's: its sheet has its look, and no more.
    expect(said({ viewer: {}, styling })).toMatch(
      /it holds the Viewer's look, its colors and its fonts\.$/,
    );
    expect(said({ viewer: {} })).toBeUndefined();
  });

  it("has a part with nothing to show take no room in the elements' code, as in React's", () => {
    const parts = [
      { part: "Label", props: { as: "h2" } },
      { part: "Body" },
      { element: "aside", children: [{ part: "Rights" }] },
    ];
    const html = compose({ resource: URL, parts }, "html");
    if (!html.ok) throw new Error("It does not hold.");
    expect(html.css).toMatch(
      /\nclover-label:empty,\nclover-rights:empty \{\n {2}display: none;\n\}$/,
    );
    expect(code({ resource: URL, parts }).css).not.toContain(":empty,");
  });

  it("writes a layout with no stylesheet for a guide, nor the classes it is found by", () => {
    const { layout } = readied({
      resource: URL,
      parts: [
        { part: "Label" },
        { part: "Summary", props: { className: "mine" } },
        { part: "Body" },
      ],
    });
    for (const flavor of ["react", "html"] as const) {
      const alone = codeAlone(layout!, flavor);
      expect(alone).not.toContain("clover-layout");
      expect(alone).not.toContain("clover-group");
      expect(alone).toContain("mine");
      expect(alone).toContain("--clover-space-s");
    }
  });

  it("says so where it reads the docs' sample, no work being named", () => {
    const says = (input: unknown) =>
      code(input).notes.filter(({ says }) => says === SAMPLE_READ).length;
    expect(says({ parts: [{ part: "Body" }] })).toBe(1);
    expect(says({ viewer: {} })).toBe(1);
    expect(says({ resource: URL, parts: [{ part: "Body" }] })).toBe(0);
    expect(says({ resources: [URL, OTHER], viewer: {} })).toBe(0);
    // Each part reads one of its own, or the sample is what was asked for.
    const canvas = (iiifContent: string) => ({
      root: false,
      parts: [{ part: "Canvas", props: { iiifContent, label: "A page" } }],
    });
    expect(says(canvas(CANVAS))).toBe(0);
    expect(says(canvas(DEFAULT_RESOURCE))).toBe(0);
    expect(says({ resource: DEFAULT_RESOURCE, viewer: {} })).toBe(0);
  });

  it("reads, with no resource, the book the docs' examples read", () => {
    expect(DEFAULT_RESOURCE).toBe(DEFAULT_URL);
    expect(code({ parts: [{ part: "Label" }] }).code).toContain(DEFAULT_URL);
  });

  it("writes a content state given as JSON as data, and one encoded as it is", () => {
    const state = {
      id: `${URL}/canvas/2#content-state`,
      type: "Annotation",
      motivation: ["contentState"],
      target: {
        id: `${URL}/canvas/2`,
        type: "Canvas",
        partOf: [{ id: URL, type: "Manifest" }],
      },
    };
    // As an object or its text: in quotes, its own would end the prop it is in.
    for (const resource of [state, JSON.stringify(state, null, 2)]) {
      const { code: react } = code({ resource, viewer: {} });
      const declared = /^const resource = (\{[\s\S]*?^\});$/m.exec(react);
      expect(declared, react).not.toBeNull();
      expect(new Function(`return ${declared![1]};`)()).toEqual(state);
      expect(react).toContain("return <Viewer iiifContent={resource} />;");
      // HTML says it where it is read.
      expect(code({ resource, viewer: {} }, "html").code).toContain(
        `iiif-content='${JSON.stringify(state)}'`,
      );
    }
    // Beside an address, by its place among them.
    const beside = code({ resources: [URL, state], parts: [{ part: "Body" }] });
    expect(beside.code).toContain(`iiifContent="${URL}"`);
    expect(beside.code).toContain("const resource2 = {");
    expect(beside.code).toContain(
      '<Clover.Root iiifContent={resource2} className="clover-layout">',
    );
    // As a link carries one, it is text, and stays so.
    const encoded = encodeContentState(state);
    const { code: linked } = code({ resource: encoded, viewer: {} });
    expect(linked).toContain(`iiifContent="${encoded}"`);
    expect(linked).not.toContain("const ");
  });

  it("gives back what is wrong, and no code, for a layout that does not hold", () => {
    const composed = compose({ parts: [{ part: "Itms" }] });
    expect(composed).toEqual({
      ok: false,
      issues: [
        {
          level: "error",
          at: "parts[0].part",
          says: "Clover has no part `Itms`. Did you mean `Items`?",
        },
      ],
    });
  });
});
