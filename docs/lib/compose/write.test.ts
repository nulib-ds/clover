import { describe, expect, it } from "vitest";

import { DEFAULT_URL, jsxToHtml } from "docs/lib/jsx-to-html.mjs";
import { codeLines, textOf } from "docs/lib/live-code";
import { sideOf } from "./arrange";
import { checkLayout } from "./layout";
import { BESIDE, COMPONENT, DEFAULT_RESOURCE, compose, treeOf } from "./write";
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
        "",
        "export default function CloverLayout() {",
        "  return (",
        "    <Clover.Root",
        `      iiifContent="${URL}"`,
        "      style={{",
        '        display: "flex",',
        '        flexDirection: "column",',
        '        gap: "var(--clover-space-m)",',
        "      }}",
        "    >",
        "      <Clover.Body />",
        "      <aside",
        '        className="side"',
        "        style={{",
        '          display: "flex",',
        '          flexDirection: "column",',
        '          gap: "var(--clover-space-m)",',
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
    expect(written.template).toMatchObject({
      name: "Document",
      use: expect.stringMatching(/^Use it to read books/),
      docs: expect.stringMatching(/\/docs\/viewer\/document$/),
      loads: expect.stringMatching(/ kB$/),
    });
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
    // Several parts alone are one component's fragment.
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
      "    <>",
      `      <Clover.Canvas iiifContent="${URL}" />`,
      `      <Clover.Map iiifContent="${URL}" />`,
      "    </>",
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
      { resources: [URL, OTHER], root: false, parts: [{ part: "Canvas" }] },
    ];
    for (const layout of layouts) {
      // The markup React's component returns, as a docs example writes it: a statement.
      const markup = textOf(
        codeLines(treeOf(checkLayout(layout).layout!), [], {}, "react"),
      );
      const turned = jsxToHtml(markup, { specs: SPECS });
      expect(turned.reason).toBeUndefined();
      expect(flat(code(layout, "html").code)).toBe(flat(turned.html!));
      // The component returns that markup, whole, and nothing else.
      const [imports, returned] = code(layout).code.split(
        `\nexport default function ${COMPONENT}() {\n`,
      );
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

  it("writes resources to compare side by side, each in a Root of its own", () => {
    const written = code({
      resources: [URL, OTHER],
      parts: [{ part: "Label", props: { as: "h3" } }, { part: "Body" }],
    });
    expect(written.code).toBe(
      [
        'import * as Clover from "@nulib/clover";',
        'import "@nulib/clover/styles.css";',
        "",
        "export default function CloverLayout() {",
        "  return (",
        "    <div",
        "      style={{",
        '        display: "grid",',
        `        gridTemplateColumns: "${BESIDE.gridTemplateColumns}",`,
        '        gap: "var(--clover-space-m)",',
        "      }}",
        "    >",
        "      <div>",
        "        <Clover.Root",
        `          iiifContent="${URL}"`,
        "          style={{",
        '            display: "flex",',
        '            flexDirection: "column",',
        '            gap: "var(--clover-space-m)",',
        "          }}",
        "        >",
        '          <Clover.Label as="h3" />',
        "          <Clover.Body />",
        "        </Clover.Root>",
        "      </div>",
        "      <div>",
        "        <Clover.Root",
        `          iiifContent="${OTHER}"`,
        "          style={{",
        '            display: "flex",',
        '            flexDirection: "column",',
        '            gap: "var(--clover-space-m)",',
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
      `style="display: grid; grid-template-columns: ${BESIDE.gridTemplateColumns}; gap: var(--clover-space-m)">`,
    );
    expect(html.match(/<clover-viewer/g)).toHaveLength(2);
    expect(html).toContain(`iiif-content="${URL}"`);
    expect(html).toContain(`iiif-content="${OTHER}"`);
    // A column never narrower than a phone's width, nor wider than its page (1.4.10).
    expect(BESIDE.gridTemplateColumns).toBe(
      "repeat(auto-fit, minmax(min(100%, 20rem), 1fr))",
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
        "",
        "export default function CloverLayout() {",
        "  const [open, setOpen] = useState(true);",
        "",
        "  return (",
        `    <Clover.Root iiifContent="${URL}">`,
        "      <Clover.Split>",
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
        '          style={{ paddingInlineStart: "var(--clover-inset)" }}',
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
      '<clover-split-pane id="side" size="24rem" style="padding-inline-start: var(--clover-inset)">',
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
      '<Clover.Inset label="Expand map" expandId="inset-expand" expanded={expanded} onExpand={() => setExpanded(true)}>',
    );
    const html = code(
      { resource: URL, parts: [{ part: "Body" }, inset()] },
      "html",
    ).code;
    expect(html).toContain(
      '<clover-inset label="Expand map" expand-id="inset-expand">',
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
        "",
        "export default function CloverLayout() {",
        "  return (",
        "    <Clover.Root",
        `      iiifContent="${URL}"`,
        `      defaultManifestId="${OTHER}"`,
        `      defaultCanvasId="${CANVAS}"`,
        "      style={{",
        '        display: "flex",',
        '        flexDirection: "column",',
        '        gap: "var(--clover-space-m)",',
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
    expect(beside.code).toContain(`<Clover.Root iiifContent="${URL}">`);
    expect(beside.code).toContain("const resource2 = {");
    expect(beside.code).toContain("<Clover.Root iiifContent={resource2}>");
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
