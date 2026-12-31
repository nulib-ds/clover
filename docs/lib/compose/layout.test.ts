import { describe, expect, it } from "vitest";

import {
  CONTROLS_NOTE,
  type ComposedLayout,
  LAYOUT_TAKES,
  type Layout,
  type LayoutNode,
  MOST_BESIDE,
  TITLE_EACH,
  TITLE_IN_PANE,
  TITLE_NOTE,
  checkLayout,
  closest,
  layoutSchema,
  nodesOf,
  entitled,
  passagesTitled,
  titled,
  toggledIds,
  unread,
} from "./layout";
import { catalog } from "./catalog";

const URL = "https://example.org/manifest.json";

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

  it("reads a style's names as CSS writes them, and React's, as the same", () => {
    const styled = (style: object) =>
      checkLayout({
        resource: URL,
        parts: [{ part: "Body", props: { style } }],
      });
    const { layout, ...more } = styled({
      "margin-top": "1rem",
      "-webkit-line-clamp": 3,
      "--clover-body-height": "60vh",
    }) as { layout: Layout; ok: boolean; issues: unknown[] };
    expect(more).toEqual({ ok: true, issues: [] });
    expect((layout as ComposedLayout).parts[0].props).toEqual({
      style: {
        marginTop: "1rem",
        WebkitLineClamp: 3,
        "--clover-body-height": "60vh",
      },
    });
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
          { part: "Panel", children: [{ part: "Tab", props: { label: "A" } }] },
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

  it("says which of a made resource's Canvases have nothing painted on them", () => {
    const named = (n: number) => ({
      id: `https://example.org/canvas/${n}`,
      type: "Canvas",
    });
    const painted = (n: number) => ({
      ...named(n),
      height: 10,
      width: 10,
      items: [
        {
          type: "AnnotationPage",
          items: [
            {
              type: "Annotation",
              motivation: "painting",
              body: { id: "https://example.org/a.jpg", type: "Image" },
              target: named(n).id,
            },
          ],
        },
      ],
    });
    const made = (...items: object[]) => ({
      id: "https://example.org/made",
      type: "Manifest",
      items,
    });
    const said = (layout: object) =>
      checkLayout({ viewer: {}, ...layout }).issues.map(({ at, says }) => [
        at,
        says.split(". ")[0],
      ]);
    expect(said({ resource: made(painted(1), painted(2)) })).toEqual([]);
    expect(said({ resource: made(painted(1), named(2), named(3)) })).toEqual([
      [
        "resource",
        "2 of its 3 Canvases have nothing painted on them, so each shows empty",
      ],
    ]);
    expect(said({ resource: made(named(1)) })).toEqual([
      ["resource", "Its Canvas has nothing painted on it, so it shows empty"],
    ]);
    expect(
      said({ resources: [made(painted(1)), made(named(1), named(2))] }),
    ).toEqual([
      [
        "resources[1]",
        "None of its 2 Canvases has anything painted on it, so each shows empty",
      ],
    ]);
    // It holds all the same: a page may be blank on purpose. And one given by its
    // address is its publisher's, which nothing is read of here.
    expect(checkLayout({ viewer: {}, resource: made(named(1)) }).ok).toBe(true);
    expect(said({ resource: "https://example.org/m.json" })).toEqual([]);
  });

  /*
   * An export of a few annotations on a work has their page as its `resource`, and that is
   * the layout brought back: one added there in a preview's words, or with its words in
   * `text`, was numbered and published, and Clover never showed it (2027-01-01).
   */
  it("reads annotations given as the resource as it reads a Root's", () => {
    const on = "https://example.org/canvas/1#xywh=1,2,3,4";
    const words = { type: "TextualBody", value: "A sail" };
    const page = (...items: object[]) => ({
      id: "https://nulib.github.io/boats/annotations.json",
      type: "AnnotationPage",
      items,
    });
    const whole = { id: "a", type: "Annotation", body: words, target: on };
    const given = (layout: object) => checkLayout({ viewer: {}, ...layout });
    // As it was given where there is nothing to put right, and read where there is.
    for (const resource of [page(whole), JSON.stringify(page(whole))])
      expect(given({ resource }).layout?.resource).toBe(
        JSON.stringify(page(whole)),
      );
    const { layout } = given({
      resource: page(whole, { text: "An oar", target: on }),
    });
    expect(JSON.parse(layout!.resource!).items).toEqual([
      whole,
      {
        id: "urn:clover-mcp:annotation:1",
        type: "Annotation",
        body: { ...words, value: "An oar", format: "text/plain" },
        target: on,
      },
    ]);
    const few = page(whole, { text: "An oar", canvas: 1 });
    const says = expect.stringMatching(
      /^The resource has a page where not every item says what it is on\./,
    );
    for (const [more, at] of [
      [{ resource: few }, "resource"],
      [{ viewer: { props: { iiifContent: few } } }, "resource"],
      [{ resources: ["https://example.org/m", few] }, "resources[1]"],
    ] as const)
      expect(given(more).issues).toContainEqual({ level: "error", at, says });
  });

  it("refuses the page it shows with the same one put right beside it", () => {
    const page = (value: string) => ({
      id: "https://nulib.github.io/boats/annotations.json",
      type: "AnnotationPage",
      items: [
        {
          id: "https://nulib.github.io/boats/annotations.json#1",
          type: "Annotation",
          body: { type: "TextualBody", value },
          target: "https://example.org/canvas/1",
        },
      ],
    });
    const issues = (annotations: unknown) =>
      checkLayout({
        resource: page("A sail"),
        viewer: { props: { annotations } },
      }).issues;
    expect(issues(page("A sail, furled"))).toEqual([
      {
        level: "error",
        at: "resource",
        says: "The layout has the page at https://nulib.github.io/boats/annotations.json twice, and the two are not the same. Give that page once, as it is to be.",
      },
    ]);
    expect(issues(page("A sail"))).toEqual([]);
    // Two Manifests with one address, side by side, are two states of a work, say.
    const work = (label: string) => ({
      id: "https://example.org/manifest",
      type: "Manifest",
      label: { en: [label] },
      items: [],
    });
    expect(
      checkLayout({
        viewer: {},
        resources: [work("Before"), work("After")],
      }).ok,
    ).toBe(true);
  });

  it("takes the numbers each file of annotations had, and what it is without", () => {
    const file = "https://nulib.github.io/boats/annotations.json";
    const given = (kept: unknown) =>
      checkLayout({ viewer: {}, numbered: { [file]: kept } });
    for (const kept of [
      // A copy's file has given none, and is the person's own.
      0,
      3,
      { last: 3 },
      { last: 3, without: [] },
      { last: 3, without: [1, 2] },
      // Of many in a row, the first and the last.
      { last: 9, without: [1, [3, 7]] },
      // And one the page has gone without, or left where it was, which is online still.
      { last: 3, off: true },
      { last: 0, off: true },
      { last: 3, without: [1], off: true },
      { last: 3, away: true },
    ])
      expect(given(kept).layout?.numbered).toEqual({ [file]: kept });
    for (const kept of [
      -1,
      "3",
      [3],
      {},
      { without: [1] },
      { last: -1 },
      { last: 3, without: "1" },
      { last: 3, without: ["1"] },
      { last: 3, without: [[2]] },
      { last: 3, without: [[3, 2]] },
      { last: 3, without: [[0, 2]] },
      { last: 3, without: [[1, 2, 3]] },
      { last: 3, off: "yes" },
      { last: 3, away: 1 },
      { off: true },
    ])
      expect(given(kept).issues).toEqual([
        {
          level: "error",
          at: "numbered",
          says: expect.stringMatching(
            /^`numbered` is what clover-layout\.json/,
          ),
        },
      ]);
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

  /*
   * A title is a heading, which is how it looks like one and how a screen reader finds it
   * (WCAG 1.3.1): the engine makes it one where a layout leaves its element unsaid.
   */
  it("makes the first Label of the work's a heading, where nothing titles the layout", () => {
    const [label, body] = [{ part: "Label" }, { part: "Body" }];
    const titled = { part: "Label", props: { as: "h2" } };
    expect(entitled([label, body], 2)).toEqual([titled, body]);
    // Wherever it is, at the level asked for, and one alone.
    expect(
      entitled(
        [body, { element: "header", children: [label, label] }, label],
        3,
      ),
    ).toEqual([
      body,
      {
        element: "header",
        children: [{ part: "Label", props: { as: "h3" } }, label],
      },
      label,
    ]);
    const alone: LayoutNode[][] = [
      // One with a heading, or whose Label has an element chosen for it, is as it is.
      [titled, body],
      [{ part: "Label", props: { as: "p" } }, body],
      // A Canvas's Label is a caption, no title of the work's.
      [{ part: "Label", props: { of: "canvas" } }, body],
      // And a Label that is all there is titles nothing.
      [label],
      [{ element: "div", children: [label] }],
      [body],
    ];
    for (const parts of alone)
      expect(entitled(parts, 2), JSON.stringify(parts)).toBeUndefined();
  });

  it("titles each passage of a story under the work's own, and takes none of theirs for it", () => {
    const words = { part: "Value", props: { as: "p", value: "Its crest." } };
    const label = (label?: string, as?: string): LayoutNode => ({
      part: "Label",
      ...((label || as) && {
        props: { ...(label && { label }), ...(as && { as }) },
      }),
    });
    const story = (title: LayoutNode, ...passages: LayoutNode[]) => [
      title,
      { part: "Body" },
      ...passages.map((each) => ({
        part: "Passage",
        children: [each, words],
      })),
    ];
    const parts = story(label(), label("The crest"), label("The boats", "h2"));
    // A passage's heading titles no work: the work's own Label is made one all the same.
    expect(titled(parts)).toBe(false);
    const headed = entitled(parts, 1)!;
    expect(headed).toEqual(
      story(
        label(undefined, "h1"),
        label("The crest"),
        label("The boats", "h2"),
      ),
    );
    expect(passagesTitled(headed)).toEqual(
      story(
        label(undefined, "h1"),
        label("The crest", "h2"),
        label("The boats", "h2"),
      ),
    );
    // One level under it, wherever it is; and nothing where each is as it is given.
    expect(passagesTitled(story(label("Waves", "h3"), label("A")))).toEqual(
      story(label("Waves", "h3"), label("A", "h4")),
    );
    expect(
      passagesTitled(story(label("Waves", "h1"), label("A", "p"))),
    ).toBeUndefined();
    // A Canvas's name in a passage is a caption, and no title.
    expect(
      passagesTitled(
        story(label("Waves", "h1"), {
          part: "Label",
          props: { of: "canvas" },
        }),
      ),
    ).toBeUndefined();
  });

  it("reads a passage's target as Clover does, and says how one is written", () => {
    const checked = (target: unknown) =>
      checkLayout({
        parts: [
          { part: "Body" },
          { part: "Passage", props: { target }, children: [{ part: "Label" }] },
        ],
      }).issues;
    for (const target of [
      "",
      "#xywh=1200,800,900,600",
      "#xywh=pixel:10,20.5,30,40",
      "#t=85",
      "#t=85,90.5",
      "#xywh=1,2,3,4&t=10,20",
      "#t=10&xywh=1,2,3,4",
      "https://example.org/canvas/2",
      "https://example.org/canvas/2#xywh=100,200,900,600",
      "urn:uuid:3f1c",
    ])
      expect(checked(target), String(target)).toEqual([]);
    for (const target of [
      "xywh=1200,800,900,600",
      "#1200,800,900,600",
      "#xywh=1200,800,900",
      "#xywh=percent:10,10,20,20",
      "#xywh=1200,800,900,600,",
      "#t=1:25",
      "the crest of the wave",
      { canvas: 2, region: [100, 200, 900, 600] },
      85,
    ])
      expect(checked(target), JSON.stringify(target)).toEqual([
        {
          level: "error",
          at: "parts[1].props.target",
          says: expect.stringMatching(/^A Passage's `target` is a region/),
        },
      ]);
  });

  it("says where a passage's place and words go, given by another name", () => {
    const said = (node: object) =>
      checkLayout({ parts: [{ part: "Body" }, node] }).issues.map(
        ({ level, at, says }) => [level, at, says],
      );
    const words = { part: "Value", props: { as: "p", value: "Its crest." } };
    // Its place, as a preview's annotations are given theirs.
    for (const name of ["region", "xywh", "canvas", "t"])
      expect(
        said({ part: "Passage", props: { [name]: "1" }, children: [words] }),
      ).toEqual([
        [
          "error",
          `parts[1].props.${name}`,
          expect.stringMatching(/A Passage's `target` is a region/),
        ],
      ]);
    // Its words, in `props` or beside `part`, and none at all: each once.
    for (const node of [
      { part: "Passage", props: { value: "Its crest." } },
      { part: "Passage", props: { title: "The crest" }, children: [words] },
      { part: "Passage", text: "Its crest." },
      { part: "Passage", children: ["Its crest."] },
      { part: "Passage", props: { target: "#xywh=1,2,3,4" } },
      { part: "Passage", children: [] },
    ])
      expect(said(node), JSON.stringify(node)).toEqual([
        [
          "error",
          expect.stringMatching(/^parts\[1\]/),
          expect.stringMatching(/a sentence in a Value/),
        ],
      ]);
    // A Label's own words are its `label`, where every other part's are its `value`.
    expect(said({ part: "Label", props: { value: "The crest" } })).toEqual([
      [
        "error",
        "parts[1].props.value",
        expect.stringContaining("Words of the page's own are its `label`."),
      ],
    ]);
    for (const part of ["Value", "Summary"])
      expect(said({ part, props: { text: "Its crest." } })).toEqual([
        [
          "error",
          "parts[1].props.text",
          expect.stringContaining("Words of the page's own are its `value`."),
        ],
      ]);
    // What a suggestion left to write is said, and holds.
    expect(said({ part: "Value", props: { value: "…" } })).toEqual([
      ["note", "parts[1].props.value", expect.stringMatching(/still to write/)],
    ]);
  });

  it("takes the Manifest a passage is about by its web address", () => {
    const about = (props: Record<string, unknown>) =>
      checkLayout({
        resource: URL,
        parts: [
          { part: "Body" },
          {
            part: "Passage",
            props,
            children: [{ part: "Value", props: { value: "Its crest." } }],
          },
        ],
      });
    const manifestId = "https://example.org/great-wave/manifest.json";
    const named = about({ manifestId, target: "#xywh=1,2,3,4" });
    expect(named).toMatchObject({ ok: true, issues: [] });
    expect(named.layout).toMatchObject({
      parts: [{}, { props: { manifestId, target: "#xywh=1,2,3,4" } }],
    });
    for (const [prop, value] of [
      ["manifestId", "the great wave"],
      ["manifestId", '{"type":"Manifest"}'],
      ["manifest", manifestId],
      ["resource", manifestId],
      ["iiifContent", manifestId],
    ])
      expect(about({ [prop]: value }).issues, prop).toEqual([
        {
          level: "error",
          at: `parts[1].props.${prop}`,
          says: expect.stringContaining(
            "is the web address of the Manifest it is about",
          ),
        },
      ]);
  });

  it("opens a story on the first work its passages name, where it is given none", () => {
    const at = (work: string) => `https://example.org/${work}/manifest.json`;
    const story = (...works: (string | undefined)[]) => ({
      parts: [
        { part: "Body" },
        ...works.map((work) => ({
          part: "Passage",
          ...(work && { props: { manifestId: work } }),
          children: [{ part: "Value", props: { value: "Its crest." } }],
        })),
      ],
    });
    // The sample's words were on every page of it, over pictures of another's.
    const told = checkLayout(story(undefined, at("one"), at("two")));
    expect(told.layout?.resource).toBe(at("one"));
    expect(told.issues).toEqual([
      {
        level: "note",
        at: "resource",
        says: `It opens on the first work its passages name, ${at("one")}. Give a \`resource\` to open it on another.`,
      },
    ]);
    // Given one, in the layout or beside it, that is where it opens, and nothing is said.
    expect(
      checkLayout({ ...story(at("one")), resource: at("own") }),
    ).toMatchObject({ layout: { resource: at("own") }, issues: [] });
    const beside = checkLayout(story(at("one")), undefined, true);
    expect(beside.issues).toEqual([]);
    expect(beside.layout?.resource).toBeUndefined();
    // And a story that names none has none.
    expect(checkLayout(story(undefined)).layout?.resource).toBeUndefined();
  });

  it("says where a story's passages are away from the picture they move", () => {
    const passage = { part: "Passage", children: [{ part: "Label" }] };
    const body = { part: "Body" };
    const notes = (parts: unknown[]) =>
      checkLayout({ parts })
        .issues.filter(({ says }) => /Passage/.test(says))
        .map(({ at, says }) => [at, says.slice(0, 24)]);
    for (const parts of [
      [{ part: "Label" }, body, passage, passage, { part: "Rights" }],
      [{ element: "section", children: [body, passage] }],
      [{ part: "Label" }, body],
    ])
      expect(notes(parts)).toEqual([]);
    const apart = "A story's picture stays ";
    expect(
      notes([
        {
          part: "Split",
          children: [
            { part: "SplitPane", children: [body] },
            { part: "SplitHandle" },
            { part: "SplitPane", children: [passage, passage] },
          ],
        },
      ]),
    ).toEqual([["parts[0].children[2].children[0]", apart]]);
    expect(notes([passage, body])).toEqual([["parts[0]", apart]]);
    expect(notes([passage, passage])).toEqual([
      ["parts[0]", "A Passage moves the Body"],
    ]);
  });

  it("refuses a part with nothing to show with no Root, and takes one given its value", () => {
    const said = (node: object) =>
      checkLayout({ root: false, parts: [node, { part: "Canvas" }] })
        .issues.filter(({ level }) => level === "error")
        .map(({ says }) => says);
    for (const [part, value] of [
      ["Label", "label"],
      ["Metadata", "value"],
      ["Thumbnail", "value"],
      ["Provider", "value"],
    ]) {
      expect(said({ part })).toEqual([
        `${part} has nothing to show with no Root to read it from: give it \`${value}\`, or leave out \`root: false\`.`,
      ]);
      const given = [{ label: { en: ["Date"] }, value: { en: ["1896"] } }];
      expect(said({ part, props: { [value]: given } })).toEqual([]);
      // Beside `part`, it is read as one of its props.
      expect(said({ part, [value]: given })).toEqual([]);
    }
    // In a Root each reads the Manifest's.
    expect(checkLayout({ parts: [{ part: "Metadata" }] }).ok).toBe(true);
  });

  it("titles each work with no Root by the Label over it, or under it, and leaves a caption", () => {
    const named = (label: string, as?: string): LayoutNode => ({
      part: "Label",
      props: { label, ...(as && { as }) },
    });
    const view: LayoutNode = { part: "Canvas" };
    const work = (...children: LayoutNode[]): LayoutNode => ({
      element: "section",
      children,
    });
    const asH2 = (nodes: LayoutNode[]) =>
      nodesOf(entitled(nodes, 2, false) ?? [])
        .filter(({ props }) => props?.as === "h2")
        .map(({ props }) => props?.label);
    // One is the title, wherever it is.
    expect(asH2([view, named("One")])).toEqual(["One"]);
    // Several: each over its view, in a box of its own or not.
    expect(asH2([named("One"), view, named("Two"), view])).toEqual([
      "One",
      "Two",
    ]);
    expect(
      asH2([
        work(work(named("One"), { part: "Summary" }), view, named("Caption")),
        work(work(named("Two"), { part: "Summary" }), view),
      ]),
    ).toEqual(["One", "Two"]);
    // Or under it, where the layout opens on a view.
    expect(asH2([view, named("One"), view, named("Two")])).toEqual([
      "One",
      "Two",
    ]);
    // A Label with none of its own says nothing there, and one with a heading is enough.
    expect(entitled([{ part: "Label" }, view], 2, false)).toBeUndefined();
    expect(
      entitled([named("One", "h3"), view, named("Two"), view], 2, false),
    ).toBeUndefined();
  });

  /*
   * A list beside the view keeps it in sight as an entry far down is picked, and only a
   * Split's pane scrolls in itself, so a list elsewhere is said, never moved.
   */
  it("says where a list of Clover's would push the view out of sight, with the Split that keeps it", () => {
    const [body, list] = [{ part: "Body" }, { part: "Annotations" }];
    const notes = (parts: unknown[], root?: object) =>
      checkLayout({ resource: URL, parts, ...(root && { root }) })
        .issues.filter(({ says }) => says.includes("A Split sets the two"))
        .map(({ at, says }) => [at, says]);
    const [[at, says], ...more] = notes([body, list]);
    expect(more).toEqual([]);
    expect(at).toBe("parts");
    expect(says).toMatch(/^Annotations is under Body, so where the list is/);
    // What it says to write is a layout that holds, and says nothing more.
    const written = JSON.parse(/(\{ "part": "Split".*\})\.$/.exec(says)![1]);
    expect(checkLayout({ resource: URL, parts: [written] })).toMatchObject({
      ok: true,
      issues: [],
    });
    // In a row of the layout's own, which grows as tall as the list.
    const row = { display: "flex" };
    expect(notes([body, list], { style: row })[0][1]).toMatch(
      /^Annotations is in a row beside Body/,
    );
    expect(
      notes([
        { element: "div", props: { style: row }, children: [body, list] },
      ]).map(([where]) => where),
    ).toEqual(["parts[0].children"]);
    for (const parts of [
      [written],
      // One held to a height scrolls where it is, and text alone is no list.
      [
        body,
        {
          element: "div",
          props: { style: { maxHeight: 320, overflowY: "auto" } },
          children: [list],
        },
      ],
      [body, { part: "Metadata" }],
      [list],
      // Over the view, a list is as the page has it; a view that sticks stays in sight.
      [list, body],
      [
        {
          element: "div",
          props: {
            style: { display: "grid", gridTemplateColumns: "2fr 1fr" },
          },
          children: [
            {
              element: "div",
              props: { style: { position: "sticky", top: 0 } },
              children: [body],
            },
            list,
          ],
        },
      ],
      // Held to a height a box further in, and in two tabs of one Panel, never together.
      [
        body,
        {
          element: "aside",
          children: [
            {
              element: "div",
              props: { style: { maxHeight: "60vh", overflowY: "auto" } },
              children: [list],
            },
          ],
        },
      ],
      [
        {
          part: "Panel",
          children: [
            {
              part: "Tab",
              props: { value: "a", label: "A" },
              children: [body],
            },
            {
              part: "Tab",
              props: { value: "b", label: "B" },
              children: [list],
            },
          ],
        },
      ],
    ])
      expect(notes(parts), JSON.stringify(parts)).toEqual([]);
    // A grid is a row where it has columns, and a height of the view's own is no help.
    const grid = (columns?: string) =>
      notes([{ part: "Body", props: { style: { height: "60vh" } } }, list], {
        style: {
          display: "grid",
          ...(columns && { gridTemplateColumns: columns }),
        },
      })[0][1];
    expect(grid()).toMatch(/^Annotations is under Body/);
    expect(grid("minmax(0, 1fr)")).toMatch(/^Annotations is under Body/);
    expect(grid("minmax(0, 2fr) 1fr")).toMatch(/^Annotations is in a row/);
    expect(grid("repeat(2, 1fr)")).toMatch(/^Annotations is in a row/);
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
    const TAKES = "A ReadMore takes one element";

    it("puts several in one element, each as it was, and says how to write it", () => {
      const letter = [value("Written in ink."), value("Folded in four.")];
      const { row, says } = read(...letter);
      expect(row).toEqual([div(letter)]);
      expect(says).toHaveLength(1);
      expect(says[0]).toContain(
        `${TAKES}: \`Value\`, \`Value\` are now in a \`div\`. Write it so: `,
      );
      // Cut short by the layout itself, which has no CSS of the page's.
      expect(says[0]).toContain('"style": { "maxHeight": "6em"');
      writesOne(says[0], "ReadMore");

      // The page's elements too, each keeping what is its own.
      const mixed = [
        div([value("Written in ink.")], { className: "first" }),
        { part: "Metadata", props: { className: "facts" } },
      ];
      expect(read(...mixed).row).toEqual([div(mixed)]);
    });

    it("leaves one element or part as it is written", () => {
      for (const one of [
        div([value("Written in ink.")], { className: "note" }),
        { element: "section", children: [{ part: "Label" }, value("1849")] },
        { element: "div" },
        // One that waits for the resource, and one with a cut of its own.
        { part: "Label" },
        value("Written in ink.", {
          style: { maxHeight: "6em", overflow: "hidden" },
        }),
      ])
        expect(read(one)).toEqual({ row: [one], says: [] });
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
        [at, expect.stringMatching(/^Children are a list of nodes\. Words of/)],
      ]);
      expect(said({ children: [{ part: "Note" }] })).toEqual([
        [`${at}[0].part`, expect.stringMatching(/^Clover has no part `Note`/)],
      ]);
      // One that holds is kept, and the other is said.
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
      parts: [{ part: "Panel", children }],
    });
    for (const children of [
      [{ part: "Metadata" }],
      [tab, { element: "div", children: [{ part: "Metadata" }] }],
    ]) {
      const [issue, ...more] = checkLayout(panel(...children)).issues;
      expect(more).toEqual([]);
      expect(issue).toMatchObject({ level: "error", at: "parts[0].children" });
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
        at: "parts[0].children",
        says: "Left out `div`: a Panel reads its Tabs only directly in it, in no element.",
      },
    ]);
    expect(checkLayout(panel()).issues).toEqual([]);
  });

  /*
   * A layout with a Tab that had no name, or none to open it by, was said to hold until
   * 2026-12-30 (nulib-ds/clover#540).
   */
  describe("a Panel's Tabs", () => {
    const tab = (props?: object) => ({
      part: "Tab",
      ...(props && { props }),
      children: [{ part: "Metadata" }],
    });
    const panel = (...children: unknown[]) =>
      checkLayout({ parts: [{ part: "Panel", children }] });

    it("are each asked for a label, and once", () => {
      const named = tab({ value: "b", label: "Record" });
      for (const props of [undefined, { value: "a" }, { label: " " }]) {
        const checked = panel(tab(props), named);
        expect(checked.ok, JSON.stringify(props)).toBe(false);
        expect(checked.issues).toEqual([
          {
            level: "error",
            at: "parts[0].children[0].props",
            says: "Tab needs `label`: What the tab says.",
          },
        ]);
      }
      // Given as IIIF gives words, by language, it is told that alone.
      expect(panel(tab({ label: { en: ["Facts"] } }), named).issues).toEqual([
        {
          level: "error",
          at: "parts[0].children[0].props.label",
          says: "Tab's `label` is text.",
        },
      ]);
    });

    it("are each given a value of their own, from their label, where they have none", () => {
      const checked = panel(
        tab({ label: "Facts of the work" }),
        tab({ value: "record", label: "Facts" }),
        tab({ value: " ", label: "Record" }),
        tab({ value: "record", label: "\u00c9ditions, 1850" }),
        tab({ label: "\u8a18\u9332" }),
        tab({ label: "?" }),
      );
      const [{ children = [] }] = (checked.layout as ComposedLayout).parts;
      expect(children.map((node) => node.props?.value)).toEqual([
        "facts-of-the-work",
        // As the page gave it, the first of the two that have it.
        "record",
        "record-2",
        "\u00e9ditions-1850",
        "\u8a18\u9332",
        "tab",
      ]);
      expect(checked.ok).toBe(true);
      expect(checked.issues).toHaveLength(5);
      expect(checked.issues[1]).toEqual({
        level: "note",
        at: "parts[0].children",
        says: 'Gave the Tab "Record" the `value` `record-2`: a Panel opens each by its `value`, so each needs one of its own.',
      });
      // Brought back as it was answered, it holds, with nothing more to say.
      expect(checkLayout(checked.layout).issues).toEqual([]);
    });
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
      "A layout takes `resource`, `resources`, `title`, `context`, `viewer`, `root`, `styling` and `parts`, and nothing else.";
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
        'Words of the page\'s own go in a part: a title in a Label, { "part": "Label", "props": { "label": "…", "as": "h1" } }, and a sentence in a Value, { "part": "Value", "props": { "value": "…" } }.';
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
          `${A_LAYOUT} A look goes in \`styling\`: { "accent": "#4e2a84", "font": "Georgia, serif" }.`,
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

  it("says where the page's own words go, however they are given", () => {
    const saying = (parts: unknown) =>
      errors({ parts }).map(({ says }) => says);
    const own = /a title in a Label, .* and a sentence in a Value, /;
    for (const parts of [
      ["Two prints from one series.", { part: "Body" }],
      [{ element: "p", children: ["Two prints."] }, { part: "Body" }],
      [{ element: "h1", text: "Waves and calm" }, { part: "Body" }],
      [{ element: "header", children: "Waves and calm" }, { part: "Body" }],
      [{ element: "div", children: ["Waves and calm"] }, { part: "Body" }],
      [{ element: "div", text: "Waves and calm" }, { part: "Body" }],
    ])
      expect([parts, saying(parts)]).toEqual([
        parts,
        [expect.stringMatching(own)],
      ]);
    // What a page does not write words in is told of the elements there are.
    expect(saying([{ element: "main" }])[0]).not.toMatch(own);
    // And written so, they hold.
    expect(
      errors({
        parts: [
          { part: "Label", props: { label: "Waves and calm", as: "h1" } },
          { part: "Value", props: { value: "Two prints from one series." } },
          { part: "Body" },
        ],
      }),
    ).toEqual([]);
  });

  /*
   * A preview takes annotations in a few words of its own, beside the layout. Given so to
   * a Root, the layout held, its code had them, and the page showed none (2026-12-31).
   */
  it("takes annotations as IIIF alone, and says where a preview makes a page of them", () => {
    const page = { type: "AnnotationPage", items: [] };
    const parts = [{ part: "Body" }, { part: "Annotations" }];
    const errorsOf = (layout: object) => errors({ resource: URL, ...layout });
    for (const annotations of [
      page,
      [page, "https://example.org/annotations.json"],
      "https://example.org/annotations.json",
      { type: "AnnotationCollection", first: "https://example.org/1.json" },
      { "@type": "sc:AnnotationList", resources: [] },
    ]) {
      expect(errorsOf({ root: { annotations }, parts })).toEqual([]);
      expect(errorsOf({ viewer: { props: { annotations } } })).toEqual([]);
    }
    const said = expect.stringMatching(
      / `annotations` is the address of an AnnotationPage .* clover_preview_layout makes one/,
    );
    for (const annotations of [
      [{ text: "The sign", xywh: "1,2,3,4" }],
      { text: "The sign" },
      [page, { text: "The sign" }],
      { type: "Annotation", body: "The sign" },
    ]) {
      expect(errorsOf({ root: { annotations }, parts })).toEqual([
        { level: "error", at: "root.annotations", says: said },
      ]);
      expect(errorsOf({ viewer: { props: { annotations } } })).toEqual([
        { level: "error", at: "viewer.props.annotations", says: said },
      ]);
    }
    // Beside the layout, they are a preview's to take, and it says where they go.
    expect(errorsOf({ annotations: [{ text: "The sign" }], parts })).toEqual([
      {
        level: "error",
        at: "annotations",
        says: expect.stringMatching(/go in `root`, or in the Viewer's `props`/),
      },
    ]);
  });

  it("keeps where a layout's files go, as its own file has it, and lists it nowhere", () => {
    const layout = {
      resource: URL,
      site: "nulib/corozal",
      parts: [{ part: "Body" }],
    };
    const checked = checkLayout(layout);
    expect(checked.layout).toMatchObject({ site: "nulib/corozal" });
    expect(checked.issues.filter(({ at }) => at === "site")).toEqual([]);
    expect(checkLayout({ ...layout, site: " " }).layout).not.toHaveProperty(
      "site",
    );
    expect(checkLayout({ viewer: {}, site: "nulib/corozal" }).layout).toEqual(
      expect.objectContaining({ site: "nulib/corozal" }),
    );
    // Its schema is the tools', where only an export's takes one.
    expect(Object.keys(layoutSchema().properties)).not.toContain("site");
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

  it("says a title is only where a phone shuts it away, and where to put it", () => {
    // Asked for the title and the details beside the pages, a model put both in the pane
    // (2026-12-22), and the page it exported had no title in sight on a phone.
    const said = (parts: unknown[]) =>
      checkLayout({ resource: URL, parts })
        .issues.filter(({ says }) => says === TITLE_IN_PANE)
        .map(({ at }) => at);
    const split = (
      pane: object,
      inPane: unknown[],
      inView: unknown[] = [],
    ) => ({
      part: "Split",
      children: [
        { part: "SplitPane", children: [...inView, { part: "Body" }] },
        { part: "SplitHandle" },
        { part: "SplitPane", props: pane, children: inPane },
      ],
    });
    const TITLE = { part: "Label", props: { as: "h2" } };
    const SIDE = { size: "38.2%" };
    const at = "parts[0].children[2].children[0]";
    // A strip of pictures waits behind its toggle there, and so does what is with it.
    const STRIP = { part: "Items" };
    expect(said([split(SIDE, [TITLE, STRIP])])).toEqual([at]);
    // The Label that would be made the heading, and one in a box of the page's own.
    expect(said([split(SIDE, [{ part: "Label" }, STRIP])])).toEqual([at]);
    expect(
      said([split(SIDE, [{ element: "header", children: [TITLE] }, STRIP])]),
    ).toEqual([`${at}.children[0]`]);
    // A pane told to float at every width, or where it says.
    expect(said([split({ float: "always" }, [TITLE])])).toEqual([at]);
    expect(said([split({ float: "30rem" }, [TITLE])])).toEqual([at]);
    // A pane of words goes under the view, its title in sight (2026-12-30).
    for (const words of [
      [TITLE, { part: "Metadata" }],
      [TITLE, { part: "Panel", props: { layout: "tabs" } }],
      [{ element: "header", children: [TITLE] }],
    ])
      expect(said([split(SIDE, words)])).toEqual([]);

    // Over the Split, or over the view in its own pane, it is always in sight.
    expect(said([TITLE, split(SIDE, [STRIP])])).toEqual([]);
    expect(said([split(SIDE, [STRIP], [TITLE])])).toEqual([]);
    // Another beside it is a title of what the pane holds.
    expect(said([TITLE, split(SIDE, [TITLE, STRIP])])).toEqual([]);
    // A pane that stays in the row shuts nothing.
    expect(said([split({ ...SIDE, float: "never" }, [TITLE, STRIP])])).toEqual(
      [],
    );
    expect(said([split({}, [TITLE, STRIP])])).toEqual([]);
    // A caption is no title.
    expect(
      said([split(SIDE, [{ part: "Label", props: { of: "canvas" } }, STRIP])]),
    ).toEqual([]);
  });

  it("says the even space earlier versions gave every layout, and how to have Clover's", () => {
    const EVEN = {
      display: "flex",
      flexDirection: "column",
      gap: "var(--clover-space-m)",
    };
    const said = (style: object) =>
      checkLayout({
        resource: URL,
        root: { style },
        parts: [{ part: "Label" }, { part: "Body" }],
      });
    // As a `clover-layout.json` kept since then has it: it holds, as any space given does.
    const kept = said(EVEN);
    expect(kept.layout).toMatchObject({ root: { style: EVEN } });
    expect(kept.issues).toEqual([
      {
        level: "note",
        at: "root.style",
        says: expect.stringContaining("Leave `root.style` out"),
      },
    ]);
    // One of the page's own is no one's leftover.
    for (const style of [
      { ...EVEN, gap: "2rem" },
      { ...EVEN, padding: "1rem" },
      { display: "flex", gap: EVEN.gap },
    ])
      expect(said(style).issues, JSON.stringify(style)).toEqual([]);
  });
});
