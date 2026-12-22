import { describe, expect, it } from "vitest";

import {
  CONTROLS_NOTE,
  LAYOUT_TAKES,
  type LayoutNode,
  MOST_BESIDE,
  TITLE_EACH,
  TITLE_NOTE,
  checkLayout,
  closest,
  layoutSchema,
  titled,
  toggledIds,
  unread,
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

  const div = (children: unknown[], props?: object) => ({
    element: "div",
    ...(props && { props }),
    children,
  });

  /** What a part holds as it was read, with what was said of it: only ever put right. */
  const readIn =
    (part: string) =>
    (...children: unknown[]) => {
      const checked = checkLayout({
        parts: [{ part: "Label" }, { part, children }],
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

  /** The part a message says how to write, its "…" left out, is one that holds. */
  const writesOne = (says: string, part: string) => {
    const [example] = says.match(
      new RegExp(`\\{ "part": "${part}".*?\\}(?=\\.(?: |$))`),
    )!;
    expect(
      checkLayout({ parts: [JSON.parse(example.replaceAll("…", ""))] }),
    ).toMatchObject({ ok: true, issues: [] });
  };

  describe("a Split", () => {
    const body = [
      { part: "Body" },
      { part: "Items", props: { layout: "pager" } },
    ];
    const facts = [{ part: "Label" }, { part: "Metadata" }];
    const handle = { part: "SplitHandle" };
    const pane = (children: unknown[], props?: object) => ({
      part: "SplitPane",
      ...(props && { props }),
      children,
    });
    const read = readIn("Split");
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
      writesOne(says[0], "Split");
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

  describe("a ReadMore", () => {
    const read = readIn("ReadMore");
    const value = (words: string, props?: object) => ({
      part: "Value",
      props: { value: words, ...props },
    });
    const TAKES = "A ReadMore takes one element of the page's own";

    it("puts several in one element, each as it was, and says how to write it", () => {
      const letter = [value("Written in ink."), value("Folded in four.")];
      const { row, says } = read(...letter);
      expect(row).toEqual([div(letter)]);
      expect(says).toHaveLength(1);
      expect(says[0]).toContain(
        `${TAKES}: \`Value\`, \`Value\` are now in a \`div\`. Write it so: `,
      );
      // Cut short only until it is opened, or its button opens nothing.
      expect(says[0]).toContain('.note:not([data-read-more="open"]) {');
      writesOne(says[0], "ReadMore");

      // The page's elements too, each keeping what is its own.
      const mixed = [
        div([value("Written in ink.")], { className: "first" }),
        { part: "Metadata", props: { className: "facts" } },
      ];
      expect(read(...mixed).row).toEqual([div(mixed)]);
    });

    it("puts a part by itself in one, which takes the class the page's CSS cuts short", () => {
      for (const part of ["Label", "Metadata", "Transcript"]) {
        const { row, says } = read({ part });
        expect(row).toEqual([div([{ part }])]);
        expect(says).toEqual([
          expect.stringContaining(
            `${TAKES}: \`${part}\` is now in a \`div\`. Write it so: `,
          ),
        ]);
      }
      const own = {
        id: "letter",
        className: "note",
        style: { fontStyle: "italic" },
      };
      const { row, says } = read(value("Written in ink.", own));
      expect(row).toEqual([div([value("Written in ink.")], own)]);
      expect(says[0]).toContain(
        "`Value` is now in a `div`, with its `id` and `className` and `style`.",
      );
      expect(read({ part: "Label", props: { className: "note" } }).row).toEqual(
        [div([{ part: "Label" }], { className: "note" })],
      );
      // A view's own give it its size.
      const body = { part: "Body", props: { style: { height: "20rem" } } };
      expect(read(body).row).toEqual([div([body])]);
    });

    it("leaves one element as it is written", () => {
      for (const element of [
        div([value("Written in ink.")], { className: "note" }),
        { element: "section", children: [{ part: "Label" }, value("1849")] },
        { element: "div" },
      ])
        expect(read(element)).toEqual({ row: [element], says: [] });
    });

    it("refuses one with nothing in it, and says what was wrong with what was", () => {
      const said = (given: object) =>
        errors({
          parts: [{ part: "Label" }, { part: "ReadMore", ...given }],
        }).map(({ at, says }) => [at, says]);
      const at = "parts[1].children";
      for (const none of [{}, { children: [] }]) {
        const [[place, says], ...rest] = said(none);
        expect(rest).toEqual([]);
        expect(place).toBe(at);
        expect(says).toContain(`${TAKES}, and has none. Write it so: `);
        writesOne(says, "ReadMore");
      }
      expect(said({ children: "Written in ink." })).toEqual([
        [at, "Children are a list of nodes."],
      ]);
      expect(said({ children: [{ part: "Note" }] })).toEqual([
        [`${at}[0].part`, expect.stringMatching(/^Clover has no part `Note`/)],
      ]);
      // One that holds is cut short, and the other is said.
      expect(
        said({ children: ["Written in ink.", { part: "Label" }] }),
      ).toEqual([[`${at}[0]`, expect.stringMatching(/^A node is an object/)]]);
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

  /*
   * Each of these was dropped without a word, and the layout said to hold, until
   * 2026-12-21: what a page then showed was not what was asked for, and nothing said so.
   */
  describe("what is given that goes unread", () => {
    const A_PART =
      "A part takes `part`, `props` (`id`, `className`, `style`, and its own) and `children`, and nothing else.";
    const AN_ELEMENT =
      "An element takes `element`, `props` (`id`, `className` and `style`) and `children`, and nothing else.";
    const A_LAYOUT =
      "A layout takes `resource`, `resources`, `viewer`, `root` and `parts`, and nothing else.";
    const BODY = { part: "Body" };

    it("reads a prop beside `props` as one of them, a style most of all, and says where it goes", () => {
      const read = (node: Record<string, unknown>) => {
        const { ok, layout, issues } = checkLayout({ parts: [node] });
        expect(ok, JSON.stringify(node)).toBe(true);
        expect(
          issues.map(({ level }) => level),
          JSON.stringify(node),
        ).not.toContain("error");
        return { node: (layout as { parts: unknown[] }).parts[0], issues };
      };
      const style = { height: 320 };
      expect(read({ part: "Body", style })).toEqual({
        node: { part: "Body", props: { style } },
        issues: [
          {
            level: "note",
            at: "parts[0].style",
            says: "Read `style` as one of its props: it goes in `props`.",
          },
        ],
      });
      expect(
        read({ element: "aside", style, id: "side", children: [BODY] }).node,
      ).toEqual({
        element: "aside",
        props: { style, id: "side" },
        children: [BODY],
      });
      // By any name a prop has, with the props it is beside.
      expect(
        read({
          part: "Items",
          layout: "Grid",
          class: "all",
          "thumbnail-size": 240,
          props: { labels: false },
        }).node,
      ).toEqual({
        part: "Items",
        props: {
          layout: "grid",
          className: "all",
          thumbnailSize: 240,
          labels: false,
        },
      });
      // Said twice alike, it is the same thing.
      expect(read({ part: "Body", style, props: { style } }).node).toEqual({
        part: "Body",
        props: { style },
      });
      // As the Viewer's are, beside its template.
      expect(
        checkLayout({ viewer: { template: "gallery", summary: false, style } })
          .layout,
      ).toEqual({
        viewer: { template: "Gallery", props: { summary: false, style } },
      });
      const address = "https://example.org/manifest.json";
      expect(checkLayout({ viewer: { iiifContent: address } }).layout).toEqual({
        resource: address,
        viewer: {},
      });
    });

    it("refuses one given twice that differs, and one whose value is wrong", () => {
      expect(
        errors({
          parts: [
            {
              part: "Body",
              style: { height: 320 },
              props: { style: { height: 200 } },
            },
          ],
        }),
      ).toEqual([
        {
          level: "error",
          at: "parts[0].style",
          says: "`style` is given twice, in `props` and beside it, and the two differ: give it once, in `props`.",
        },
      ]);
      expect(errors({ parts: [{ part: "Items", layout: "gird" }] })).toEqual([
        expect.objectContaining({
          at: "parts[0].layout",
          says: "Items' `layout` is one of slider, list, grid, masonry, pager.",
        }),
      ]);
      expect(
        errors({ viewer: { template: "Document", gap: "l" } })[0],
      ).toMatchObject({
        at: "viewer.gap",
        says: expect.stringMatching(/Gallery's: Document does not read it/),
      });
    });

    it("says any other key at its place, with what is taken there and where it goes", () => {
      const said = (node: Record<string, unknown>) =>
        errors({ parts: [node] }).map(({ at, says }) => [at, says]);
      const at = (key: string) => `parts[0].${key}`;
      expect(said({ part: "Body", caption: "The wave" })).toEqual([
        [at("caption"), A_PART],
      ]);
      expect(said({ part: "Body", width: "50%" })).toEqual([
        [
          at("width"),
          `${A_PART} CSS goes in \`style\`, in its \`props\`: { "style": { "width": "50%" } }.`,
        ],
      ]);
      expect(said({ part: "Items", layot: "grid" })).toEqual([
        [at("layot"), `${A_PART} Did you mean \`layout\`, in its \`props\`?`],
      ]);
      expect(said({ part: "Body", prop: {} })).toEqual([
        [at("prop"), `${A_PART} Did you mean \`props\`?`],
      ]);
      // An empty element was all a page showed of its words.
      const VALUE =
        'Words of the page\'s own are a Value: { "part": "Value", "props": { "value": "…" } }.';
      expect(said({ element: "div", text: "My words" })).toEqual([
        [at("text"), `${AN_ELEMENT} ${VALUE}`],
      ]);
      // Another word for one that is taken is told what is, and nothing nearer.
      expect(said({ part: "Body", name: "The wave" })).toEqual([
        [at("name"), A_PART],
      ]);
      expect(said({ element: "div", parts: [BODY] })).toEqual([
        [at("parts"), AN_ELEMENT],
      ]);
      expect(errors({ viewer: { name: "Document" } })).toEqual([
        {
          level: "error",
          at: "viewer.name",
          says: "The Viewer takes `template` and `props` (`id`, `className`, `style`, and its own), and nothing else.",
        },
      ]);
      expect(
        errors({ viewer: { template: "Document", colors: "red" } }),
      ).toEqual([
        expect.objectContaining({
          at: "viewer.colors",
          says: expect.stringMatching(
            /^The Viewer takes `template` and `props` .*, and nothing else\./,
          ),
        }),
      ]);
      // Deeper in, each at its own place; and given nothing, a key is not given.
      expect(
        errors({
          parts: [
            { element: "aside", children: [{ part: "Label", caption: "a" }] },
          ],
        }).map((issue) => issue.at),
      ).toEqual(["parts[0].children[0].caption"]);
      expect(
        checkLayout({ parts: [{ part: "Body", caption: null }] }).issues,
      ).toEqual([]);
    });

    it("writes a Value of the page's own words, as it says to", () => {
      const checked = checkLayout({
        parts: [{ part: "Value", props: { value: "My words" } }],
      });
      expect(checked).toMatchObject({ ok: true, issues: [] });
    });

    it("refuses a node that is a part and an element", () => {
      expect(errors({ parts: [{ part: "Items", element: "aside" }] })).toEqual([
        expect.objectContaining({
          at: "parts[0]",
          says: expect.stringMatching(
            /^A node is a part or an element, not both/,
          ),
        }),
      ]);
    });

    it("refuses what is put in a part that shows none of it, or only some", () => {
      const said = (part: string, ...children: LayoutNode[]) =>
        errors({ parts: [{ part, children }] }).map(({ at, says }) => [
          at,
          says,
        ]);
      const label: LayoutNode = { part: "Label" };
      const at = "parts[0].children";
      expect(said("Label", BODY)).toEqual([
        [
          at,
          "A layout puts nothing in Label: put `Body` beside it, not in it.",
        ],
      ]);
      expect(said("Body", label, { element: "div" })).toEqual([
        [
          at,
          "A layout puts only a PanelToggle in Body: put `Label`, `div` beside it, not in it.",
        ],
      ]);
      expect(said("Provider", label)).toEqual([
        [
          at,
          "A layout puts only a Logo in Provider: put `Label` beside it, not in it.",
        ],
      ]);
      // What each does show, it takes.
      expect(
        said("Body", { part: "PanelToggle", props: { controls: "side" } }),
      ).toEqual([]);
      expect(said("Provider", { part: "Logo" })).toEqual([]);
      expect(said("ReadMore", { element: "div" })).toEqual([]);
      expect(said("Panel")).toEqual([]);
    });

    it("says a key at a layout's top that is none of a layout's, and where it goes", () => {
      const said = (given: Record<string, unknown>) =>
        errors({ parts: [BODY], ...given }).map(({ at, says }) => [at, says]);
      expect(said({ columns: 2 })).toEqual([["columns", A_LAYOUT]]);
      expect(said({ theme: "dark" })).toEqual([
        [
          "theme",
          `${A_LAYOUT} A look is CSS, in the \`style\` of the Root (\`root\`) or of the Viewer (its \`props\`): { "--clover-color-accent": "#4e2a84", "fontFamily": "Georgia, serif" }.`,
        ],
      ]);
      expect(said({ manifest: "https://example.org/manifest.json" })).toEqual([
        ["manifest", A_LAYOUT],
      ]);
      expect(said({ language: "fr", style: {} })).toEqual([
        ["language", `${A_LAYOUT} It is the Root's: it goes in \`root\`.`],
        ["style", `${A_LAYOUT} It is the Root's: it goes in \`root\`.`],
      ]);
      expect(errors({ viewer: {}, panelLayout: "accordion" })).toEqual([
        expect.objectContaining({
          at: "panelLayout",
          says: `${A_LAYOUT} It is the Viewer's: it goes in \`viewer\`, in its \`props\`.`,
        }),
      ]);
      // Alone, it is said beside what a layout is.
      expect(errors({ template: "Document" }).map(({ at }) => at)).toEqual([
        "template",
        "",
      ]);
      // A tool that takes more beside a layout says so in its own words.
      expect(
        checkLayout({ parts: [BODY], at: {} }, (key) =>
          key === "at" ? "It goes beside `layout`." : undefined,
        ).issues,
      ).toEqual([
        expect.objectContaining({
          at: "at",
          says: `${A_LAYOUT} It goes beside \`layout\`.`,
        }),
      ]);
    });

    it("takes the Viewer or parts, never both, each as it is given", () => {
      for (const [at, given] of [
        ["parts", { parts: [BODY] }],
        ["root", { root: { language: "fr" } }],
        ["parts", { parts: [BODY], root: { language: "fr" } }],
      ] as const)
        expect(errors({ viewer: {}, ...given })).toEqual([
          {
            level: "error",
            at,
            says: "A layout is the Viewer (`viewer`), which takes its props in `props`, or parts of your own in a Root (`parts`, `root`), never both: leave one out.",
          },
        ]);
      // Every key of the schema filled in, those with nothing in them are not given.
      expect(checkLayout({ viewer: {}, parts: [], root: {} })).toMatchObject({
        ok: true,
        layout: { viewer: {} },
      });
      expect(checkLayout({ viewer: null, parts: [BODY] })).toMatchObject({
        ok: true,
        layout: { parts: [BODY] },
      });
      // Text for the Viewer, or a template that is none, was the Default without a word.
      expect(errors({ viewer: "document" })).toEqual([
        {
          level: "error",
          at: "viewer",
          says: 'The Viewer is an object: { "template": "Document" }.',
        },
      ]);
      expect(errors({ viewer: { template: 3 } })).toEqual([
        {
          level: "error",
          at: "viewer.template",
          says: "The templates are Default, Document, Gallery.",
        },
      ]);
    });

    it("takes the title of the page an export writes, as its layout's file has it, and says nothing shows it", () => {
      expect(checkLayout({ title: "A page", parts: [BODY] })).toEqual({
        ok: true,
        layout: { parts: [BODY] },
        issues: [{ level: "note", at: "title", says: TITLE_NOTE }],
      });
    });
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

describe("unread", () => {
  const TAKES = { canvas: "1 is the first", region: "", time: "" };

  it("is an error for each key given that is not taken, at its place", () => {
    expect(unread({ regoin: 1, canvas: 2 }, "at", "A place", TAKES)).toEqual([
      {
        level: "error",
        at: "at.regoin",
        says: "A place takes `canvas` (1 is the first), `region` and `time`, and nothing else. Did you mean `region`?",
      },
    ]);
    expect(
      unread({ query: 1, page: 2 }, "", "It", { needs: "" }).map(
        ({ at, says }) => [at, says],
      ),
    ).toEqual([
      ["query", "It takes `needs`, and nothing else."],
      ["page", "It takes `needs`, and nothing else."],
    ]);
  });

  it("never offers a key that is given already, nor finds one that is given nothing", () => {
    expect(
      unread({ regoin: 1, region: 2 }, "", "A place", TAKES)[0].says,
    ).not.toMatch(/Did you mean/);
    expect(
      unread({ regoin: null, other: undefined }, "", "A place", TAKES),
    ).toEqual([]);
  });

  it("says where a key goes that is known to go somewhere else, in place of the nearest", () => {
    expect(
      unread({ regoin: 1, area: 2 }, "", "A place", TAKES, (key) =>
        key === "area" ? "It is a region." : undefined,
      ).map(({ says }) => says.replace(/^.*else\. /, "")),
    ).toEqual(["Did you mean `region`?", "It is a region."]);
  });
});

describe("layoutSchema", () => {
  it("says what a layout takes at its top, as the check does", () => {
    expect(Object.keys(layoutSchema().properties)).toEqual(
      Object.keys(LAYOUT_TAKES),
    );
  });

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
