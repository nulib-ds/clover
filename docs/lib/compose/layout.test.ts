import { describe, expect, it } from "vitest";

import {
  CONTROLS_NOTE,
  type LayoutNode,
  MOST_BESIDE,
  TITLE_EACH,
  checkLayout,
  closest,
  layoutSchema,
  titled,
  toggledIds,
} from "./layout";
import { catalog } from "./catalog";

const errors = (input: unknown) =>
  checkLayout(input).issues.filter((issue) => issue.level === "error");
const notes = (input: unknown) =>
  checkLayout(input).issues.filter((issue) => issue.level === "note");

describe("checkLayout", () => {
  it("takes parts in a Root, reading each prop as its code writes it", () => {
    const checked = checkLayout({
      resource: "https://example.org/manifest.json",
      parts: [
        { part: "Clover.Body", props: { controls: "false" } },
        {
          element: "aside",
          props: { className: "side" },
          children: [{ part: "Items", props: { layout: "Grid" } }],
        },
      ],
    });
    expect(checked.ok).toBe(true);
    expect(checked.layout).toEqual({
      resource: "https://example.org/manifest.json",
      parts: [
        { part: "Body", props: { controls: false } },
        {
          element: "aside",
          props: { className: "side" },
          children: [{ part: "Items", props: { layout: "grid" } }],
        },
      ],
    });
  });

  it("reads an attribute's name as its prop's, and says so", () => {
    const checked = checkLayout({
      parts: [{ part: "Annotations", props: { "heading-level": "4" } }],
    });
    expect(checked.layout).toMatchObject({
      parts: [{ props: { headingLevel: 4 } }],
    });
    expect(checked.issues).toEqual([
      expect.objectContaining({
        level: "note",
        at: "parts[0].props.heading-level",
      }),
    ]);
  });

  it("reads React's name for where a part opens with no note, and another defaultX with one", () => {
    const opened = checkLayout({
      root: { defaultCanvasId: "https://example.org/canvas/2" },
      parts: [{ part: "Panel", props: { defaultValue: "contents" } }],
    });
    expect(opened.layout).toMatchObject({
      root: { canvasId: "https://example.org/canvas/2" },
      parts: [{ props: { value: "contents" } }],
    });
    expect(opened.issues).toEqual([]);
    // Items' `layout` is never written `defaultLayout`: read as it, and said.
    expect(
      notes({ parts: [{ part: "Items", props: { defaultLayout: "grid" } }] }),
    ).toEqual([
      expect.objectContaining({ says: "Read `defaultLayout` as `layout`." }),
    ]);
  });

  it("says what a part or prop it does not know might be, and what there is", () => {
    expect(errors({ parts: [{ part: "Lable" }] })[0].says).toMatch(
      /Did you mean `Label`/,
    );
    const [unknown] = errors({
      parts: [{ part: "Items", props: { layot: 1 } }],
    });
    expect(unknown.says).toMatch(/Did you mean `layout`/);
    expect(unknown.says).toMatch(/Its props: .*thumbnailSize/);
  });

  it("checks each value against its type", () => {
    const found = errors({
      parts: [
        {
          part: "Items",
          props: { layout: "unknown", thumbnailSize: 0, header: "yes" },
        },
      ],
    }).map((issue) => issue.says);
    expect(found).toEqual([
      "Items' `layout` is one of slider, list, grid, masonry, pager.",
      "Items' `thumbnailSize` is a number, 1 or more.",
      "Items' `header` is true or false.",
    ]);
  });

  it("keeps a part that needs a Root in one, and a Tab in a Panel", () => {
    expect(errors({ root: false, parts: [{ part: "Body" }] })[0].says).toMatch(
      /outside a Root/,
    );
    expect(errors({ parts: [{ part: "Tab" }] })[0].says).toMatch(
      /Tab sits in Panel/,
    );
    expect(
      errors({
        parts: [
          { part: "Panel", children: [{ part: "Tab", props: { value: "a" } }] },
        ],
      }),
    ).toEqual([]);
  });

  it("notes a prop a part reads only alone, or only in a Root, where it is not", () => {
    expect(
      notes({ parts: [{ part: "Items", props: { headingLevel: 3 } }] }),
    ).toEqual([
      expect.objectContaining({
        says: "Items reads `headingLevel` only alone, outside a Root: here it does nothing.",
      }),
    ]);
    expect(
      notes({
        root: false,
        parts: [{ part: "Items", props: { of: "members" } }],
      }),
    ).toEqual([
      expect.objectContaining({
        says: "Items reads `of` only inside a Root: here it does nothing.",
      }),
    ]);
  });

  it("leaves out what only code gives, saying so", () => {
    const checked = checkLayout({
      parts: [{ part: "Items", props: { renderItem: "x" } }],
    });
    expect(checked.ok).toBe(true);
    expect(checked.layout).toEqual({ parts: [{ part: "Items" }] });
    expect(checked.issues[0].says).toMatch(/Left out `renderItem`/);
  });

  it("takes the Root's iiifContent as the layout's resource", () => {
    const checked = checkLayout({
      root: { iiifContent: "https://example.org/m.json", language: "fr" },
      parts: [{ part: "Label" }],
    });
    expect(checked.layout).toEqual({
      resource: "https://example.org/m.json",
      root: { language: "fr" },
      parts: [{ part: "Label" }],
    });
  });

  it("takes a resource given whole, as JSON, and holds it as its text", () => {
    const manifest = {
      id: "https://example.org/made",
      type: "Manifest",
      items: [],
    };
    const text = JSON.stringify(manifest);
    expect(checkLayout({ resource: manifest, viewer: {} }).layout).toEqual({
      resource: text,
      viewer: {},
    });
    expect(
      checkLayout({ resource: `  ${text}\n`, parts: [{ part: "Body" }] })
        .layout,
    ).toEqual({ resource: text, parts: [{ part: "Body" }] });
    // Beside an address, to compare; and as the Root's or the Viewer's own.
    expect(
      checkLayout({
        resources: ["https://example.org/a.json", manifest],
        parts: [{ part: "Body" }],
      }).layout,
    ).toMatchObject({ resources: ["https://example.org/a.json", text] });
    expect(
      checkLayout({
        root: { iiifContent: manifest },
        parts: [{ part: "Body" }],
      }).layout,
    ).toEqual({ resource: text, parts: [{ part: "Body" }] });
    expect(
      checkLayout({ viewer: { props: { iiifContent: manifest } } }).layout,
    ).toEqual({ resource: text, viewer: {} });
    // Neither text nor an object is no resource.
    for (const resource of [[manifest], 7, ""])
      expect(errors({ resource, viewer: {} })[0]).toMatchObject({
        at: "resource",
        says: "The resource is an address or a content state, as text, or the resource itself, as JSON.",
      });
  });

  it("takes the Viewer in a template, its props the template's and the Viewer's", () => {
    expect(
      checkLayout({
        viewer: { template: "document", props: { defaultSidebarOpen: false } },
      }).layout,
    ).toEqual({
      viewer: { template: "Document", props: { defaultSidebarOpen: false } },
    });
    expect(checkLayout({ viewer: { template: "Default" } }).layout).toEqual({
      viewer: {},
    });
    expect(
      errors({ viewer: { template: "Document", props: { size: "12rem" } } })[0]
        .says,
    ).toBe("`size` is Gallery's: Document does not read it.");
    expect(errors({ viewer: { template: "Unknown" } })[0].says).toMatch(
      /The templates are Default, Document, Gallery/,
    );
  });

  it("takes resources to compare, two to four, in place of the one", () => {
    const [a, b] = ["https://example.org/a.json", "https://example.org/b.json"];
    const parts = [{ part: "Label", props: { as: "h2" } }, { part: "Body" }];
    const checked = checkLayout({ resources: [a, b], parts });
    expect(checked.issues).toEqual([]);
    expect(checked.layout).toEqual({ resources: [a, b], parts });
    // The Viewer too, each in a Viewer of its own.
    expect(
      checkLayout({ resources: [a, b], viewer: { template: "Document" } })
        .layout,
    ).toEqual({ resources: [a, b], viewer: { template: "Document" } });
    // One address is the layout's resource; with the one too, the several stand.
    const one = checkLayout({ resources: [a], parts: [{ part: "Body" }] });
    expect(one.layout).toEqual({ resource: a, parts: [{ part: "Body" }] });
    expect(one.issues).toEqual([
      expect.objectContaining({
        level: "note",
        at: "resources",
        says: "Read the one resource in `resources` as the layout's `resource`.",
      }),
    ]);
    const both = checkLayout({ resource: a, resources: [a, b], parts });
    expect(both.layout).toEqual({ resources: [a, b], parts });
    expect(both.issues).toEqual([
      expect.objectContaining({
        level: "note",
        says: "Left out `resource`: `resources` takes its place.",
      }),
    ]);
    // The Root's own address gives way to them as well.
    expect(
      checkLayout({
        resources: [a, b],
        root: { iiifContent: a, language: "fr" },
        parts: [{ part: "Body" }],
      }).layout,
    ).toMatchObject({ resources: [a, b], root: { language: "fr" } });
  });

  it("asks that each of several resources be titled, by a Label as a heading", () => {
    const resources = [
      "https://example.org/a.json",
      "https://example.org/b.json",
    ];
    const note = { level: "note", at: "resources", says: TITLE_EACH };
    // A Label that is no heading, or none: the code is written, with what to add.
    const plain = checkLayout({
      resources,
      parts: [{ part: "Label" }, { part: "Body" }],
    });
    expect(plain).toMatchObject({ ok: true, issues: [note] });
    expect(
      checkLayout({ resources, parts: [{ part: "Body" }] }).issues,
    ).toEqual([note]);
    // Titled, at any depth, there is nothing to add.
    expect(
      checkLayout({
        resources,
        parts: [
          {
            element: "header",
            children: [{ part: "Label", props: { as: "h3" } }],
          },
          { part: "Body" },
        ],
      }).issues,
    ).toEqual([]);
    // The Viewer titles itself, and one resource has no other to be told from.
    expect(checkLayout({ resources, viewer: {} }).issues).toEqual([]);
    expect(
      checkLayout({ resource: resources[0], parts: [{ part: "Body" }] }).issues,
    ).toEqual([]);
    // Parts alone have no Root for a Label to read.
    expect(
      checkLayout({ resources, root: false, parts: [{ part: "Canvas" }] })
        .issues,
    ).toEqual([]);
    expect(titled([{ part: "Label", props: { as: "span" } }])).toBe(false);
    expect(titled([{ part: "Label", props: { as: "h6" } }])).toBe(true);
  });

  it("says what resources are when they are not, and how many it holds", () => {
    expect(
      errors({ resources: "https://example.org/a.json", parts: [] })[0],
    ).toMatchObject({
      at: "resources",
      says: "Resources are a list, each an address or a content state, as text, or the resource itself, as JSON: two to four, shown side by side.",
    });
    expect(errors({ resources: [1, 2], parts: [{ part: "Body" }] })[0].at).toBe(
      "resources",
    );
    expect(
      errors({
        resources: Array.from(
          { length: MOST_BESIDE + 1 },
          (_, at) => `https://example.org/${at}.json`,
        ),
        parts: [{ part: "Body" }],
      })[0].says,
    ).toBe(
      `Side by side holds ${MOST_BESIDE} resources at most: each loads and draws apart.`,
    );
  });

  it("finds what each toggle shows and hides, and says of one that names nothing here", () => {
    const pane = (id: string) => ({
      part: "SplitPane",
      props: { id },
      children: [{ part: "Annotations" }],
    });
    const toggle = (controls: string) => ({
      part: "PanelToggle",
      props: { controls },
    });
    const parts = [
      {
        part: "Split",
        children: [
          {
            part: "SplitPane",
            children: [
              { part: "Body", children: [toggle("side"), toggle("side")] },
            ],
          },
          { part: "SplitHandle" },
          pane("side"),
        ],
      },
    ];
    // Each id once, however many toggles name it.
    expect(toggledIds(parts)).toEqual(["side"]);
    expect(notes({ parts })).toEqual([]);
    // A toggle naming what the layout does not hold: the page's, which HTML finds alone.
    const elsewhere = {
      parts: [{ part: "Body", children: [toggle("page-panel")] }],
    };
    expect(toggledIds(elsewhere.parts)).toEqual([]);
    expect(notes(elsewhere)).toEqual([
      {
        level: "note",
        at: "parts[0].children[0].props.controls",
        says: CONTROLS_NOTE,
      },
    ]);
    expect(checkLayout(elsewhere).ok).toBe(true);
    // A toggle naming nothing at all.
    expect(notes({ parts: [{ part: "PanelToggle" }] })).toHaveLength(1);
  });

  describe("a Split", () => {
    const body = [
      { part: "Body" },
      { part: "Items", props: { layout: "pager" } },
    ];
    const facts = [{ part: "Label" }, { part: "Metadata" }];
    const handle = { part: "SplitHandle" };
    const div = (children: unknown[], props?: object) => ({
      element: "div",
      ...(props && { props }),
      children,
    });
    const pane = (children: unknown[], props?: object) => ({
      part: "SplitPane",
      ...(props && { props }),
      children,
    });
    /** A Split's children as they were read, with what was said of them. */
    const read = (...children: unknown[]) => {
      const checked = checkLayout({
        parts: [{ part: "Label" }, { part: "Split", children }],
      });
      expect(checked.ok).toBe(true);
      const { parts } = checked.layout as { parts: LayoutNode[] };
      for (const { level, at } of checked.issues)
        expect({ level, at }).toEqual({
          level: "note",
          at: "parts[1].children",
        });
      // What was put right is a layout that holds: checked again, it says nothing.
      expect(checkLayout({ parts })).toEqual({
        ok: true,
        issues: [],
        layout: { parts },
      });
      return {
        row: parts[1].children,
        says: checked.issues.map((issue) => issue.says),
      };
    };
    const VIEW = { min: "16rem" };
    const SIDE = { size: "38.2%", min: "14rem", max: "24rem" };

    it("puts what is in no pane in one, with a handle between and a size on one, and says how", () => {
      const { row, says } = read(div(body), div(facts));
      expect(row).toEqual([
        pane([div(body)], VIEW),
        handle,
        pane([div(facts)], SIDE),
      ]);
      expect(says).toHaveLength(1);
      expect(says[0]).toMatch(
        /^A Split gives a width only to its SplitPanes: /,
      );
      expect(says[0]).toContain("`div`, `div`, in none, are now each in one.");
      // The Split it says to write is one that holds.
      const [example] = says[0].match(/\{ "part": "Split".*\}/)!;
      expect(
        checkLayout({ parts: [JSON.parse(example.replaceAll("…", ""))] }),
      ).toMatchObject({ ok: true, issues: [] });
    });

    it("does so for a part, whichever side the view is on, and beside a pane", () => {
      const annotations = { part: "Annotations", props: { scope: "all" } };
      expect(read(div([{ part: "Body" }]), annotations).row).toEqual([
        pane([div([{ part: "Body" }])], VIEW),
        handle,
        pane([annotations], SIDE),
      ]);
      expect(read({ part: "Metadata" }, { part: "Body" }).row).toEqual([
        pane([{ part: "Metadata" }], SIDE),
        handle,
        pane([{ part: "Body" }], VIEW),
      ]);
      const beside = read(pane(body), handle, annotations);
      expect(beside.row).toEqual([
        pane(body),
        handle,
        pane([annotations], SIDE),
      ]);
      expect(beside.says[0]).toContain(
        "`Annotations`, in none, is now in one.",
      );
      // A pane that has a size leaves it the rest.
      expect(read(pane(body, { size: "60%" }), div(facts)).row).toEqual([
        pane(body, { size: "60%" }),
        handle,
        pane([div(facts)]),
      ]);
    });

    it("gives the pane the width an element asked for, but the view's, which takes the rest", () => {
      const sized = (style: object, size: string, kept?: object) =>
        expect(
          read(
            div(body, { style: { width: "70%" } }),
            div(facts, { id: "facts", style }),
          ).row,
        ).toEqual([
          pane([div(body)], VIEW),
          handle,
          pane([div(facts, { id: "facts", ...(kept && { style: kept }) })], {
            size,
          }),
        ]);
      sized({ width: "30%" }, "30%");
      sized({ width: 320, padding: 8 }, "320px", { padding: 8 });
      sized({ flex: "1 1 20rem" }, "20rem", { flex: "1 1 20rem" });
      // All of it, or a word of CSS's, is no size: the share the engine gives a side.
      for (const style of [{ width: "100%" }, { flex: "1 1 0%" }, { flex: 1 }])
        expect(read(div(body), div(facts, { style })).row?.[2]).toEqual(
          pane([div(facts, { style })], SIDE),
        );
    });

    it("takes its panes and handles out of the page's elements, where it cannot read them", () => {
      const right = [pane(body), handle, pane(facts, { size: "38.2%" })];
      for (const children of [
        [div(right)],
        [div([right[0]]), right[1], div([div([right[2]])])],
        [right[0], div([handle]), right[2]],
      ]) {
        const { row, says } = read(...children);
        expect(row).toEqual(right);
        expect(says).toEqual([
          expect.stringMatching(
            /^Left out `div`.*: a Split reads its SplitPanes and SplitHandles only directly in it/,
          ),
        ]);
      }
    });

    it("leaves out a handle that divides nothing, and one size where every pane has one", () => {
      const side = pane(facts, { size: "40%" });
      expect(read(pane(body), handle)).toEqual({
        row: [pane(body)],
        says: ["Left out a SplitHandle with no SplitPane on each side of it."],
      });
      expect(read(pane(body), handle, side, handle).row).toEqual([
        pane(body),
        handle,
        side,
      ]);
      const every = read(side, handle, pane(body, { size: "60%", id: "view" }));
      expect(every.row).toEqual([side, handle, pane(body, { id: "view" })]);
      expect(every.says).toEqual([
        expect.stringMatching(
          /^Left out the `size` \(60%\) of the SplitPane that holds `Body`, `Items`/,
        ),
      ]);
      // With no view among them, the first takes the rest.
      expect(read(side, handle, side).row).toEqual([pane(facts), handle, side]);
    });

    it("leaves one that lays out as it is written", () => {
      const side = pane(facts, { size: "38.2%" });
      for (const children of [
        [pane(body), handle, side],
        [pane(body), side],
        [pane(body), handle, pane(facts)],
        [side, handle, pane(body), handle, side],
        [pane(body)],
        [pane(body, { size: "40%" })],
        // Over the others at every width, it takes nothing of the row.
        [
          pane(body, { size: "60%" }),
          pane(facts, { size: "40%", float: "always" }),
        ],
        // A Split of its own in a pane, and in an element there.
        [pane([{ part: "Split", children: [pane(body), handle, side] }])],
        [pane([div([{ part: "Split", children: [side, pane(body)] }])])],
      ])
        expect(read(...children)).toEqual({ row: children, says: [] });
    });
  });

  it("keeps a Panel to its Tabs, each named by the page, and says what to write", () => {
    const tab = {
      part: "Tab",
      props: { value: "facts", label: "Facts" },
      children: [{ part: "Metadata" }],
    };
    const panel = (...children: unknown[]) => ({
      parts: [{ part: "Body" }, { part: "Panel", children }],
    });
    for (const children of [
      [{ part: "Metadata" }],
      [tab, { element: "div", children: [{ part: "Metadata" }] }],
    ]) {
      const [issue, ...more] = checkLayout(panel(...children)).issues;
      expect(more).toEqual([]);
      expect(issue).toMatchObject({ level: "error", at: "parts[1].children" });
      expect(issue.says).toMatch(
        /^A Panel shows only its Tabs: put `(Metadata|div)` in one/,
      );
      const [example] = issue.says.match(/\{ "part": "Tab".*\] \}/)!;
      expect(
        checkLayout(panel(JSON.parse(example.replace("…", "")))).issues,
      ).toEqual([]);
    }
    // In an element, a Tab is read by nothing: it is taken out of it.
    const lifted = checkLayout(panel({ element: "div", children: [tab] }));
    expect(lifted.layout).toEqual(panel(tab));
    expect(lifted.issues).toEqual([
      {
        level: "note",
        at: "parts[1].children",
        says: "Left out `div`: a Panel reads its Tabs only directly in it, in no element.",
      },
    ]);
    expect(checkLayout(panel()).issues).toEqual([]);
  });

  it("says what a layout is when it is not one", () => {
    expect(errors(null)[0].says).toBe("A layout is an object.");
    expect(errors({})[0].says).toMatch(/Give `parts`/);
    expect(errors({ parts: [{ element: "main" }] })[0].says).toMatch(
      /A layout's own elements are div, section/,
    );
    expect(
      errors({
        parts: [{ element: "div", props: { style: "height: 2px" } }],
      })[0].says,
    ).toMatch(/CSS properties, as React writes them/);
  });
});

describe("closest", () => {
  it("finds a name by its case, a part of it, or a few edits", () => {
    expect(closest("label", ["Label", "Items"])).toBe("Label");
    expect(closest("Collection", ["CollectionSelect"])).toBe(
      "CollectionSelect",
    );
    expect(closest("Sumary", ["Summary", "Metadata"])).toBe("Summary");
    expect(closest("Zebra", ["Summary", "Metadata"])).toBeUndefined();
  });
});

describe("layoutSchema", () => {
  it("lists the catalog's parts and templates for a tool's input", () => {
    const schema = layoutSchema();
    expect(schema.$defs.node.properties.part.enum).toEqual(
      catalog().parts.map((part) => part.name),
    );
    expect(schema.properties.viewer.properties.template.enum).toEqual([
      "Default",
      "Document",
      "Gallery",
    ]);
    // Loose in the schema, strict in the check, which says what is wrong.
    expect(schema.properties.resource).toEqual({
      type: ["string", "object"],
      description: expect.stringMatching(/the resource itself, as JSON/),
    });
    expect(schema.properties.resources).toEqual({
      type: "array",
      items: { type: ["string", "object"] },
      description: expect.stringMatching(/two to four/),
    });
  });
});
