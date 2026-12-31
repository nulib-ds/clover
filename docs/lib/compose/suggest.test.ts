import { describe, expect, it } from "vitest";

import { type Asked, BEYOND, CAPABILITIES, GROUPS } from "./capabilities";
import { capabilities, catalog } from "./catalog";
import { checkLayout, isViewer } from "./layout";
import { SKILL_WORDS } from "./skills";
import { pagesNamed, structureOf } from "./structure";
import {
  MOST_NEEDS,
  NAMES_NO_MANIFEST,
  type Suggested,
  asksForWords,
  needWords,
  overview,
  suggest,
} from "./suggest";
import { publishedAddress } from "docs/lib/live-code";
import { RESOURCES } from "docs/lib/part-demo-resources";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (name: string, file = "manifest.json") => ({
  address: `https://example.org/${name}/${file}`,
  structure: structureOf(
    JSON.parse(
      readFileSync(
        path.resolve(__dirname, "../../../public/mocks", name, file),
        "utf8",
      ),
    ),
  )!,
});

/** The two samples a comparison is started from, by their addresses. */
type Read = ReturnType<typeof read>;

/** What a need, of a resource or of none, is answered with. */
const answer = (needs: string[], given?: Read) => {
  const result = suggest({ needs }, given);
  if (!result.ok || !("handled" in result)) throw new Error("no answer");
  return result;
};

const PAIR = [RESOURCES.wave, RESOURCES.fuji].map(publishedAddress);

/**
 * A Split with the Body, and Items as a pager, in its first pane, as a fitted layout has
 * it: the pane beside it named for what it holds first, its toggle among the Body's
 * controls. Its spaces are given where it is written or shown (`space.ts`).
 */
const split = (
  side: { part: string; props?: Record<string, unknown> }[],
  items = false,
) => {
  const id = `${side[0].part.toLowerCase()}-pane`;
  return {
    part: "Split",
    children: [
      {
        part: "SplitPane",
        props: { min: "16rem" },
        children: [
          {
            part: "Body",
            children: [{ part: "PanelToggle", props: { controls: id } }],
          },
          ...(items ? [{ part: "Items", props: { layout: "pager" } }] : []),
        ],
      },
      { part: "SplitHandle" },
      {
        part: "SplitPane",
        props: {
          id,
          size: "38.2%",
          min: "14rem",
          max: "24rem",
          style: { contain: "size", overflowY: "auto" },
        },
        children: side,
      },
    ],
  };
};

/** The work's title, a heading, over what else a layout shows. */
const TITLE = { part: "Label", props: { as: "h2" } };
/** What each of several is: its Body, its controls under one button, and its credit. */
const EACH = [
  { part: "Body", props: { collapseControls: "always" } },
  { part: "RequiredStatement" },
];

/** A suggestion that matched, which must hold. */
function suggested(needs: string[]) {
  const result = suggest({ needs });
  if (!result.ok || !("handled" in result))
    throw new Error(JSON.stringify(result));
  return result;
}

/** What handles a need, by name, and what is said of it where nothing does. */
const named = (need: string) =>
  suggestedOf(need).handled.map((each) => each.capability ?? each.part);
const said = (need: string) =>
  (suggestedOf(need).unknown ?? []).map((each) => each.says);
function suggestedOf(need: string) {
  const result = suggest({ needs: [need] });
  if (!result.ok || !("handled" in result)) throw new Error(need);
  return result;
}

describe("suggest", () => {
  it("knows languages, content states and a vertical slider by a reader's words", () => {
    const { handled, layout } = suggested([
      "multilingual",
      "deep link",
      "vertical slider",
    ]);
    expect(handled.map((each) => each.capability)).toEqual([
      "languages",
      "content-state",
      "navigation",
    ]);
    expect(layout && checkLayout(layout).ok).toBe(true);
  });

  it("reads a need in a reader's words, by a capability, a property or a part", () => {
    const { handled } = suggested([
      "3D",
      "captions",
      "a map",
      "Required Statement",
      "Items",
    ]);
    expect(
      handled.map((each) => each.capability ?? `part ${each.part}`),
    ).toEqual(["3d", "transcripts", "maps", "requiredStatement", "part Items"]);
  });

  it("finds a capability's words inside a longer need", () => {
    expect(suggested(["deep zoom images"]).handled[0].capability).toBe("image");
    expect(suggested(["a table of contents"]).handled[0].capability).toBe(
      "contents",
    );
  });

  /*
   * As a researcher asks for a layout, and as AI + MCP's Export does ("with its title over
   * the print and its description beside it"): what they name is known, never answered as
   * a thing Clover has nothing for.
   */
  it("knows a work's title and its description by those words", () => {
    const { handled, layout, unknown } = suggested([
      "its title over the print",
      "its description beside it",
      "attribution",
      "copyright",
    ]);
    expect(unknown).toBeUndefined();
    expect(handled.map((each) => each.capability)).toEqual([
      "label",
      "record",
      "requiredStatement",
      "rights",
    ]);
    // The title over the view, and all its record says of it beside it, in its own order.
    expect(layout).toEqual({
      parts: [
        { part: "Label", props: { as: "h2" } },
        split([
          { part: "Summary" },
          { part: "Metadata" },
          { part: "RequiredStatement" },
          { part: "Rights" },
          { part: "Homepage" },
        ]),
      ],
    });
  });

  it("knows what a library says of a work from what the work says", () => {
    const meant = (need: string) =>
      suggested([need]).handled.map((each) => each.capability);
    for (const need of [
      "what the library says about it",
      "what the museum says about this print",
      "the archive's description",
      "its details",
      "more about it",
      "the catalog record",
      "the record beside it",
    ])
      expect(meant(need)).toContain(
        need === "the catalog record" ? "metadata" : "record",
      );
    for (const need of ["what the letter says", "what the diary says"])
      expect(meant(need)).toEqual(["text"]);
    // The record's own description is what it has of a work's story.
    expect(meant("its story beside it")).toEqual(["summary"]);
    expect(meant("what is said in the interview")).not.toContain("record");
  });

  it("starts a layout that holds: the Body beside what follows the view", () => {
    const { layout, parts, notes } = suggested(["captions", "metadata", "map"]);
    // Two parts beside the Body share a Panel; the rest is under them, in no box that
    // scrolls, as text alone there would be out of the keyboard's reach.
    expect(layout).toEqual({
      parts: [
        split([
          {
            part: "Panel",
            props: { sections: ["transcript", "map"], value: "transcript" },
          },
        ]),
        { part: "Metadata" },
      ],
    });
    expect(notes).toContain(
      "Transcript and Map share a Panel, a section each, opened on Transcript.",
    );
    expect(checkLayout(layout).ok).toBe(true);
    expect(parts.find((part) => part.name === "Map")).toMatchObject({
      element: "clover-map",
      docs: expect.stringMatching(/\/docs\/map$/),
    });
  });

  it("arranges the rest in a Split's panes, as Composing does", () => {
    const { layout } = suggested(["side by side", "annotations"]);
    expect(layout).toEqual({ parts: [split([{ part: "Annotations" }])] });
    expect(checkLayout(layout).ok).toBe(true);
    // Asked for with no Body, the Split holds what was placed as it was.
    expect(suggested(["side by side", "metadata"]).layout).toEqual({
      parts: [
        {
          part: "Split",
          children: [
            { part: "SplitPane", props: { min: "16rem" }, children: [] },
            { part: "SplitHandle" },
            {
              part: "SplitPane",
              props: { size: "24rem", min: "14rem" },
              children: [{ part: "Metadata" }],
            },
          ],
        },
      ],
    });
  });

  it("places a part that sits in another by the other, and lists what needs the page's own content", () => {
    expect(suggested(["Tab"]).layout).toEqual({ parts: [{ part: "Panel" }] });
    const tooltip = suggested(["tooltip"]);
    expect(tooltip.layout).toBeUndefined();
    expect(tooltip.parts.map((part) => part.name)).toEqual(["Tip", "ReadMore"]);
    expect(tooltip.notes[0]).toMatch(/your page's own content/);
  });

  it("takes a request for the page's own words as one, and says how a layout gives them", () => {
    // A finding (2026-12-22): asked for "a story in three paragraphs beside the print", it
    // knew of nothing, and of a Value it said to add it to the code by hand.
    for (const need of [
      "a story in three paragraphs beside the print",
      "my own text beside the image",
      "an introduction we wrote for visitors",
      "a welcome message",
      "wall text",
    ]) {
      const { handled, notes, unknown } = suggested([need]);
      expect(unknown, need).toBeUndefined();
      expect(
        handled.map(({ capability }) => capability),
        need,
      ).toContain("values");
      expect(notes, need).toContain(
        `Value takes your page's own content: a layout gives it so, ${CAPABILITIES.values.given}.`,
      );
    }
    // A story of another kind is what it is.
    for (const [need, capability] of [
      ["newspaper stories", "search"],
      ["story map", "maps"],
      ["oral history story", "transcripts"],
      ["the text of the page", "text"],
      ["the introduction to the book, from its table of contents", "contents"],
    ])
      expect(
        suggested([need]).handled.map((each) => each.capability),
        need,
      ).toContain(capability);
  });

  it("takes a request for a story as one that moves its picture, and says how a layout tells it", () => {
    // 2026-12-22, Mat: "I'd like one that also does a scrolltelly (information load / blog
    // like post)".
    for (const need of [
      "scrollytelling",
      "a scrolling story about the strike",
      "a blog post about this map",
      "a story about this map",
      "the story behind the strike",
      "a visual essay",
      "tell the story of this print",
      "a long read on the Great Wave",
      "the picture moves as I scroll through the article",
      "an article that zooms in on each detail as people scroll",
      "a guided tour of the painting that scrolls",
    ]) {
      const { handled, notes, unknown } = suggested([need]);
      expect(unknown, need).toBeUndefined();
      expect(
        handled.map(({ capability }) => capability),
        need,
      ).toContain("story");
      expect(notes.join("\n"), need).toContain("a story to fill in");
    }
    // A scroll that is no story's, and a story that is a newspaper's.
    for (const need of [
      "pages that scroll in one column",
      "scroll through the thumbnails",
      "newspaper stories",
      "zoom with the scroll wheel",
      "search the articles",
      "a postcard",
    ])
      expect(
        suggested([need]).handled.map((each) => each.capability),
        need,
      ).not.toContain("story");
  });

  it("starts a story from one, its words and its places to write, and never from panes", () => {
    const words = { part: "Value", props: { as: "p", value: "…" } };
    const passages = [
      { part: "Passage", children: [words] },
      {
        part: "Passage",
        props: { target: "#xywh=0,0,600,400" },
        children: [{ part: "Label", props: { label: "…" } }, words],
      },
      { part: "Passage", children: [words] },
    ];
    const story = (needs: string[], given?: Read, after: string[] = []) => {
      const { layout, parts } = answer(needs, given);
      if (!layout || isViewer(layout)) throw new Error("no parts");
      expect(layout.parts).toEqual([
        { part: "Label", props: { as: "h2" } },
        { part: "Body" },
        ...passages,
        ...after.map((part) => ({ part })),
        { part: "RequiredStatement" },
      ]);
      // It holds as it is, and each part it has comes whole, with its props.
      expect(checkLayout(layout)).toMatchObject({ ok: true });
      expect(
        parts.filter((part) => "props" in part).map(({ name }) => name),
      ).toEqual(
        expect.arrayContaining(["Label", "Body", "Passage", "Value", ...after]),
      );
    };
    story(["a blog post about this map"]);
    story(["scrollytelling"], read("paged"));
    // What else is asked for comes after it, and what a resource brings unasked does not.
    story(["a visual essay", "who made it and when"], read("paged"), [
      "Metadata",
    ]);
    story(["a visual essay", "Items"], read("paged"), ["Items"]);
    // By the name of its skill, as an assistant asks for that.
    story(["storytelling"]);
    story(["storytelling"], read("paged"));
  });

  it("starts a story of several works from passages that each name theirs", () => {
    const { layout, notes } = answer(
      ["a blog post"],
      read("cookbook", "collection.json"),
    );
    if (!layout || isViewer(layout)) throw new Error("no parts");
    const work = {
      part: "Passage",
      props: { manifestId: "…", target: "#xywh=0,0,600,400" },
    };
    expect(layout?.parts).toMatchObject([
      { part: "Label", props: { label: "…" } },
      { part: "Body" },
      // Held under the picture, so it is always the credit of the work in view.
      { part: "RequiredStatement" },
      { part: "Passage" },
      work,
      work,
    ]);
    expect(notes.join("\n")).toContain(
      "Each `manifestId` is the address of the work its passage is about",
    );
    // It holds as it is, with what is still to write said at its place.
    const { ok, issues } = checkLayout(layout);
    expect(ok).toBe(true);
    expect(issues).toContainEqual({
      level: "note",
      at: "parts[4].props.manifestId",
      says: expect.stringContaining("Manifest's address is still to write"),
    });
  });

  it("says how a layout gives a part the page's own content, where one can", () => {
    for (const [name, { given }] of Object.entries(capabilities())) {
      if (!given) continue;
      const { issues } = checkLayout({
        resource: publishedAddress(RESOURCES.tagging),
        parts: [
          { part: "Body" },
          JSON.parse(given.replaceAll("…", "The Great Wave")),
        ],
      });
      expect(issues, name).toEqual([]);
    }
  });

  it("lists each part's props as TypeScript writes their types", () => {
    const items = suggested(["thumbnails"]).parts.find(
      (part) => part.name === "Items",
    );
    expect(items?.props?.find((prop) => prop.prop === "layout")).toEqual({
      prop: "layout",
      type: '"slider" | "list" | "grid" | "masonry" | "pager"',
      default: "slider",
      says: expect.any(String),
    });
    expect(items?.codeOnly).toContain("renderItem");
  });

  it("names a prop as React's code writes it, where that is not the layout's name", () => {
    const panel = suggested(["Panel"]).parts.find(
      (part) => part.name === "Panel",
    );
    expect(panel?.props?.find((prop) => prop.prop === "value")).toMatchObject({
      prop: "value",
      react: "defaultValue",
    });
    expect(
      panel?.props?.find((prop) => prop.prop === "headingLevel"),
    ).not.toHaveProperty("react");
    const root = suggested(["Root"]).root;
    expect(root?.props.find((prop) => prop.prop === "canvasId")?.react).toBe(
      "defaultCanvasId",
    );
  });

  it("names what else handles a need, with its docs, beside the parts it places", () => {
    // Canvas handles a book too, but the layout places Body: Canvas is named, with its docs.
    const canvas = suggested(["book"]).parts.find(
      (part) => part.name === "Canvas",
    );
    expect(canvas).toEqual({
      name: "Canvas",
      says: expect.any(String),
      use: expect.stringMatching(/by itself or within a wider interface/),
      docs: expect.stringMatching(/\/docs\/canvas$/),
    });
  });

  it("says what each part it places is for, as its docs page does", () => {
    const { parts } = suggested(["search"]);
    expect(parts.find((part) => part.name === "Search")?.use).toBe(
      "Use it for newspapers, books, and other Manifests with searchable text.",
    );
    // A part with no page of its own has no use case of its own.
    expect(
      suggested(["Tab"]).parts.find((part) => part.name === "Tab"),
    ).not.toHaveProperty("use");
  });

  it("offers the Viewer beside a layout, each template with what it is for", () => {
    const { viewer } = suggested(["book"]);
    expect(viewer.use).toMatch(/complete viewer/);
    expect(viewer.docs).toMatch(/\/docs\/viewer$/);
    expect(viewer.templates).toEqual([
      {
        name: "Default",
        says: expect.stringMatching(/^The title over the Body/),
        use: expect.stringMatching(/item pages in a digital collection/),
        docs: expect.stringMatching(/\/docs\/viewer\/default$/),
        loads: expect.stringMatching(/ kB$/),
      },
      {
        name: "Document",
        // By its layout: never as the template for PDFs, which any of them shows.
        says: expect.stringMatching(/^A work's pages in one column/),
        use: expect.stringMatching(/books/),
        docs: expect.stringMatching(/\/docs\/viewer\/document$/),
        loads: expect.stringMatching(/ kB$/),
      },
      {
        name: "Gallery",
        says: expect.stringMatching(/^A grid/),
        use: expect.stringMatching(/exhibits and Collection landing pages/),
        docs: expect.stringMatching(/\/docs\/viewer\/gallery$/),
        loads: expect.stringMatching(/ kB$/),
      },
    ]);
    // Beside a layout of parts, the Viewer is offered, not given whole.
    expect(viewer).not.toHaveProperty("props");
    const all = suggest({});
    if (!("modalities" in all)) throw new Error("no overview");
    expect(all.viewer).toEqual(viewer);
  });

  it("gives the Viewer whole where a need names it, and its layout", () => {
    const { handled, layout, viewer, parts } = suggested(["Viewer"]);
    expect(handled).toEqual([
      {
        need: "Viewer",
        viewer: true,
        says: expect.stringMatching(/^Clover's Viewer/),
        parts: [],
      },
    ]);
    expect(layout).toEqual({ viewer: {} });
    expect(checkLayout(layout).ok).toBe(true);
    expect(parts).toEqual([]);
    expect(viewer.props?.map((prop) => prop.prop)).toEqual(
      catalog().viewer.map((prop) => prop.prop),
    );
    // What only code gives it: a property, and a callback with its element's event and
    // what React's is given, where the event carries the same by name (`{ canvasId }`).
    expect(viewer.code).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ prop: "request" }),
        expect.objectContaining({
          prop: "onCanvasChange",
          event: "clover-canvas-change",
          type: "{ canvasId: string }",
          react: "onCanvasChange(canvasId)",
        }),
      ]),
    );
    expect(
      viewer.code?.find((each) => each.prop === "request"),
    ).not.toHaveProperty("react");
    // Each template's props by name: a template named gives them whole.
    for (const template of viewer.templates) {
      expect(template).not.toHaveProperty("props");
      expect(template.propNames?.length).toBeGreaterThan(0);
    }
  });

  it("gives a template whole by its name, alone or with the word, and its layout", () => {
    for (const need of [
      "Document",
      "document template",
      "the Document viewer",
    ]) {
      const { handled, layout, viewer } = suggested([need]);
      expect(handled[0], need).toMatchObject({
        template: "Document",
        says: expect.stringMatching(/^The Viewer's Document template: /),
      });
      expect(layout, need).toEqual({ viewer: { template: "Document" } });
      expect(checkLayout(layout).ok).toBe(true);
      const [first, document, gallery] = viewer.templates;
      expect(document.props?.length, need).toBeGreaterThan(0);
      expect(document.props?.[0]).toEqual({
        prop: expect.any(String),
        type: expect.any(String),
        says: expect.stringMatching(/Document/),
        ...(document.props?.[0].default !== undefined && {
          default: expect.any(String),
        }),
      });
      expect(first.propNames?.length).toBeGreaterThan(0);
      expect(gallery).not.toHaveProperty("props");
    }
    // The word inside a need is an ordinary one: documents are books, not the template.
    expect(
      suggested(["documents"]).handled.map((each) => each.capability),
    ).toEqual(["paged"]);
    expect(suggested(["default"]).handled[0].template).toBe("Default");
  });

  it("keeps the parts for a layout of your own where a need names the Viewer too", () => {
    const { layout, parts, notes } = suggested(["Gallery", "captions"]);
    expect(layout).toEqual({ viewer: { template: "Gallery" } });
    expect(parts.map((part) => part.name)).toEqual(["Body", "Transcript"]);
    expect(notes).toContainEqual(
      expect.stringMatching(/^The Viewer lays out its parts itself/),
    );
  });

  it("gives the Root whole where a need names it", () => {
    const { handled, root, layout } = suggested(["Root"]);
    expect(handled[0]).toMatchObject({ root: true, parts: [] });
    expect(layout).toBeUndefined();
    expect(root).toMatchObject({
      says: expect.any(String),
      use: "Use it to start any layout you compose.",
      docs: expect.stringMatching(/\/docs\/root$/),
    });
    expect(root?.props.map((prop) => prop.prop)).toEqual(
      catalog().root.map((prop) => prop.prop),
    );
    expect(root?.code).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ prop: "renderers" }),
        // Its event's detail is what React's callback is given, whole.
        expect.objectContaining({
          prop: "onContentStateChange",
          event: "clover-content-state-change",
          react: "onContentStateChange(detail)",
        }),
        expect.objectContaining({
          prop: "onStatusChange",
          react: "onStatusChange(status, error)",
        }),
        // Its element's alone: React reads a Root's Clover with a hook.
        expect.objectContaining({
          event: "clover-ready",
          react: expect.stringMatching(
            /^React's Root has no such prop.*useClover/,
          ),
        }),
      ]),
    );
    // Not asked for, not given.
    expect(suggested(["captions"])).not.toHaveProperty("root");
  });

  it("gives a part named outright what only code gives it, whole", () => {
    const [items] = suggested(["Items"]).parts;
    expect(items.name).toBe("Items");
    expect(items).not.toHaveProperty("codeOnly");
    expect(items.code).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          prop: "renderItem",
          says: expect.any(String),
        }),
      ]),
    );
    // A callback comes with the event its element sends for it.
    const body = suggested(["Body"]).parts.find((part) => part.name === "Body");
    expect(
      body?.code?.filter((each) => each.event).map((each) => each.event),
    ).toEqual(expect.arrayContaining(["clover-content-state-change"]));
    for (const each of body?.code ?? [])
      if (each.event) expect(each.event).toMatch(/^clover-[a-z-]+$/);
    // Plain words for what it handles place it, by name alone.
    const placed = suggested(["thumbnails"]).parts.find(
      (part) => part.name === "Items",
    );
    expect(placed).not.toHaveProperty("code");
    expect(placed?.codeOnly).toContain("renderItem");
  });

  it("starts a comparison from titled resources, side by side", () => {
    for (const need of ["compare", "comparison", "collation", "x-ray"]) {
      const { handled, layout, notes } = suggested([need]);
      expect(
        handled.map((each) => each.capability),
        need,
      ).toEqual(["compare"]);
      // In the shape comparing takes: two samples, for the addresses chosen to replace.
      expect(layout, need).toEqual({
        resources: PAIR,
        parts: [TITLE, ...EACH],
      });
      expect(checkLayout(layout).ok, need).toBe(true);
      expect(notes, need).toContainEqual(
        expect.stringMatching(/give the layout `resources`, two to four/),
      );
      expect(notes, need).toContainEqual(
        expect.stringMatching(/two of the docs' samples/),
      );
    }
    // A resource read is the one compared from: its own address, never the samples'.
    const own = suggest({ needs: ["compare"] }, read("paged"));
    expect(own.ok && "layout" in own && own.layout).toMatchObject({
      resource: "https://example.org/paged/manifest.json",
    });
    expect(own.ok && "layout" in own && own.layout).not.toHaveProperty(
      "resources",
    );
  });

  it("answers a research tool's needs with what Clover takes from the page, and what is the page's", () => {
    const { handled, unknown, layout, parts, notes } = suggested([
      "compare multiple manifests side by side",
      "gallery to select items to compare",
      "faceted filtering by metadata across collections",
      "sync zoom",
    ]);
    expect(unknown).toBeUndefined();
    const by = (need: RegExp) =>
      handled
        .filter((each) => need.test(each.need))
        .map((each) => each.capability);
    expect(by(/^compare/)).toEqual(["compare", "panes"]);
    expect(by(/^gallery/)).toContain("selection");
    // Facets are the page's index, its results Items': never the Metadata part alone.
    expect(by(/^faceted/)[0]).toBe("discovery");
    expect(by(/^sync/)).toEqual(["sync"]);
    const discovery = handled.find((each) => each.capability === "discovery")!;
    expect(discovery.page).toMatch(/the page's own index/);
    expect(discovery.parts).toEqual(["Items"]);
    expect(discovery.code?.map((each) => `${each.part}.${each.prop}`)).toEqual([
      "Items.items",
      "Items.renderItem",
      "Items.onSelect",
    ]);
    // React's is handed the event too, the one a page cancels.
    expect(
      discovery.code?.find((each) => each.prop === "onSelect"),
    ).toMatchObject({ event: "clover-select", react: "onSelect(item, event)" });
    const selection = handled.find((each) => each.capability === "selection")!;
    expect(selection.page).toMatch(/a checkbox on each card/);
    const sync = handled.find((each) => each.capability === "sync")!;
    // React's `onReady` is given the handle itself, where the event carries `{ handle }`.
    expect(sync.code).toEqual([
      {
        part: "Body",
        prop: "onReady",
        event: "clover-ready",
        type: "{ handle: CloverCanvasHandle }",
        react: "onReady(handle)",
        says: expect.any(String),
      },
    ]);
    // The layout is the comparison, each resource in a Root of its own: no Split.
    expect(layout).toMatchObject({ resources: PAIR });
    expect(JSON.stringify(layout)).not.toContain("Split");
    expect(checkLayout(layout).ok).toBe(true);
    expect(notes).toContainEqual(expect.stringMatching(/has no Split/));
    // What takes the page's own content is listed, with why, never placed.
    expect(notes).toContainEqual(
      expect.stringMatching(/^Items takes your page's own content/),
    );
    expect(parts.map((part) => part.name)).toEqual(
      expect.arrayContaining(["Items", "Thumbnail", "Label", "Body"]),
    );
  });

  it("knows browsing, choosing and views in step by a reader's words", () => {
    const first = (need: string) => suggested([need]).handled[0]?.capability;
    for (const need of [
      "facets",
      "faceted search",
      "search across collections",
      "browse across institutions",
      "filters",
    ])
      expect(first(need), need).toBe("discovery");
    for (const need of [
      "multi-select",
      "select items to compare",
      "checkboxes",
    ])
      expect(first(need), need).toBe("selection");
    for (const need of ["lock zoom", "synchronized", "linked views"])
      expect(first(need), need).toBe("sync");
    // A search inside one resource is still Content Search.
    expect(first("full text search")).toBe("search");
    expect(first("content search")).toBe("search");
  });

  it("reads a user's own clauses, their words inflected or apart", () => {
    // As an agent passed a research tool's needs on (a mock session, 2026-12-07).
    const { handled, unknown, layout } = suggested([
      "filter works by collection and subject",
      "tick up to four in a gallery to compare",
      "compare side by side",
      "zoom locked together",
    ]);
    expect(unknown).toBeUndefined();
    const by = (need: RegExp) =>
      handled
        .filter((each) => need.test(each.need))
        .map((each) => each.capability);
    // A collection there is a field of the page's index, never a IIIF Collection.
    expect(by(/^filter/)).toEqual(["discovery"]);
    // Choosing to compare, by words apart, and no template for "a gallery".
    expect(by(/^tick/)).toEqual(["compare", "selection"]);
    expect(by(/^compare/)).toEqual(["compare", "panes"]);
    // Views kept in step ("zoom lock"), before "zoom" is an image's.
    expect(by(/^zoom/)).toEqual(["sync"]);
    expect(handled.every((each) => each.capability)).toBe(true);
    expect(layout).toEqual({
      resources: PAIR,
      parts: [TITLE, ...EACH],
    });
    expect(checkLayout(layout).ok).toBe(true);
  });

  it("finds a word in its inflections, and a phrase by its words'", () => {
    const all = (need: string) =>
      suggested([need]).handled.map((each) => each.capability);
    for (const need of [
      "filtered by collection",
      "faceted by collection and subject",
      "browsed by collection",
      "collection filters",
      "refined results",
      "facets from controlled vocabularies",
    ])
      expect(all(need), need).toEqual(["discovery"]);
    for (const need of [
      "ticking items to compare",
      "pick the ones I want compared",
      "choosing which works to compare",
      "selected works go into a comparison",
      "users tick boxes on the cards",
      "add to a comparison list",
      "select several manifests",
    ])
      expect(all(need), need).toContain("selection");
    for (const need of [
      "zooming locked across views",
      "pan and zoom together",
      "the two views move together",
      "moving one view moves the other in unison",
      "scrolling in tandem",
      "keep both images at the same zoom",
      "views mirrored as I pan",
      "link views",
      "synchronise the views",
    ])
      expect(all(need), need).toContain("sync");
    // What a person says of a recording: to listen, to hear, a talk, a speech.
    for (const need of [
      "listen to a recorded speech",
      "listening to his talk",
      "hear the interview",
      "hearing the speeches",
      "talks given at the conference",
      "spoken word",
    ])
      expect(all(need), need).toContain("audio");
    for (const [need, capability] of [
      ["tagged regions", "annotations"],
      ["captioned video", "transcripts"],
      ["oral histories", "audio"],
      ["scanned books", "image"],
      ["collated witnesses", "compare"],
      ["bookmarked views", "content-state"],
      ["searching inside a book", "search"],
    ] as const)
      expect(all(need), need).toContain(capability);
  });

  it("finds each thing by what else a need says, each word of its rules with each beside it", () => {
    const needs = ({ together }: Asked) =>
      (together ?? []).flatMap((rule) =>
        rule.say.flatMap((say) =>
          // With nothing it must be beside, a word that means nothing.
          (rule.with ?? ["here"]).map((beside) => `${say} ${beside}`),
        ),
      );
    // A word no need's stem meets (an inflection, "linked") is written plain.
    for (const [name, capability] of Object.entries(capabilities()))
      for (const need of needs(capability))
        expect(named(need), `${name}: "${need}"`).toContain(name);
    for (const [name, beyond] of Object.entries(BEYOND))
      for (const need of needs(beyond))
        expect(said(need), `${name}: "${need}"`).toContain(beyond.says);
  });

  it("knows what a person at a library, a museum or an archive would say", () => {
    for (const [need, ...found] of [
      ["let students get right up close to the brushwork", "image"],
      ["look really close at the stitching", "image"],
      ["arrows to go to the next glass negative", "navigation"],
      ["a contact sheet of the whole roll", "navigation"],
      ["leaf through the ledger, folio by folio", "paged"],
      ["the sketch and the poster side by side", "compare"],
      ["put the draft next to the finished painting", "compare"],
      ["what is different about the second state", "compare"],
      ["circle the captain and label him", "annotations"],
      ["an arrow on the maker's mark", "annotations"],
      ["name the people in the class photograph", "annotations"],
      ["drop a pin on the village", "maps"],
      ["lay the 1850 survey over the city today", "maps"],
      ["where was this vase found", "maps"],
      ["who carved it, and when", "metadata"],
      ["the shelfmark and the accession number", "metadata"],
      ["a credit line for the lender", "requiredStatement"],
      ["which museum has the original", "provider"],
      ["can I reprint it in my book", "rights"],
      ["watch the ferry launch", "video"],
      ["hear the bell ring", "audio"],
      ["turn the jug around to see its handle", "3d"],
      ["find every mention of the flood", "search"],
      ["look up a surname", "search"],
      ["jump to the second act", "contents"],
      ["what does the inscription say", "text"],
      ["type up my great-grandfather's letter", "text"],
      ["follow along as she reads", "transcripts"],
      ["a link to this exact minute", "content-state"],
      ["save a copy for my slides", "downloads"],
      ["a strip of little pictures along the bottom", "navigation"],
      ["one day of the ship's log at a time", "navigation"],
      ["the two diary entries on one screen", "compare"],
      ["name the men on the platform", "annotations"],
      ["walk round the statue", "3d"],
      ["who gave us this painting", "metadata"],
      ["what size is the tapestry", "metadata"],
      ["a tape of the hearing", "audio"],
      ["every item in the box", "navigation"],
      // What is said is a transcript's, and what a letter says is its text.
      ["what does he say in the interview", "transcripts"],
      ["transcribe the interview", "transcripts"],
      ["transcribe the letter", "text"],
      // An arrow marks a picture, and arrows turn pages.
      ["an arrow", "annotations"],
      ["arrows", "navigation"],
      ["how many times does he say her name", "search"],
      ["send this page to a colleague", "content-state"],
      ["a link to the library's own page", "homepage"],
      ["how the street changed", "compare"],
      ["who is in the photograph", "annotations"],
      ["can I use this photo in my book", "rights"],
    ])
      expect(named(need), need).toEqual(found);
  });

  it("gives the Root what a need asks of it: annotations numbered, by any of its words", () => {
    for (const need of [
      "numbered annotations",
      "annotationNumbers",
      "number the people in the class photograph",
      "a numbered key to the parts of the loom",
      "numbering the figures in the fresco",
      "number the notes on each page",
    ]) {
      const { handled, layout } = suggestedOf(need);
      expect(
        handled.map((each) => each.capability),
        need,
      ).toEqual(["annotationNumbers"]);
      expect(handled[0].says).toContain("`annotationNumbers`");
      expect(layout, need).toMatchObject({ root: { annotationNumbers: true } });
      expect(checkLayout(layout).issues, need).toEqual([]);
    }
    // Never how many there are, nor a number a thing has.
    for (const need of [
      "the number of people in the photograph",
      "the accession number and its parts",
      "the object number and a note",
      "numbered pages",
      "annotations",
    ])
      expect(JSON.stringify(suggestedOf(need).layout), need).not.toContain(
        "annotationNumbers",
      );
    // The Viewer takes it as the Root does, and a layout keeps the rest of its own.
    expect(suggested(["Document viewer", "numbered notes"]).layout).toEqual({
      viewer: { template: "Document", props: { annotationNumbers: true } },
    });
    expect(suggested(["title", "numbered notes"]).layout).toMatchObject({
      root: { annotationNumbers: true },
    });
    // A story's subject is not the page's own: "about" what is numbered sets nothing.
    expect(
      suggested(["a story about the numbered annotations on this map"]).layout,
    ).not.toHaveProperty("root");
    // Over a resource, where it has annotations to number.
    const plate = suggest({ needs: ["numbered annotations"] }, read("tagging"));
    expect(plate).toMatchObject({
      ok: true,
      layout: { root: { annotationNumbers: true } },
    });
  });

  it("gives the Root Print where a PDF is to be made, and never for a print", () => {
    for (const need of [
      "print",
      "print to PDF",
      "a button to save it as a PDF",
      "a printable copy",
      "print the pages",
    ]) {
      const { handled, layout } = suggestedOf(need);
      expect(
        handled.map((each) => each.capability),
        need,
      ).toEqual(["print"]);
      expect(handled[0].says).toContain("`print`");
      expect(layout, need).toMatchObject({
        root: { print: true },
        parts: [{ part: "Download" }],
      });
      expect(checkLayout(layout).issues, need).toEqual([]);
    }
    // A picture, a trade, or a file the resource has.
    for (const need of [
      "a Japanese print",
      "prints by Hokusai",
      "its title over the print",
      "a history of printing",
      "download the PDF",
    ])
      expect(JSON.stringify(suggestedOf(need)), need).not.toContain(
        '"print":true',
      );
    // The Viewer takes it as the Root does.
    expect(suggested(["Document viewer", "print to PDF"]).layout).toEqual({
      viewer: { template: "Document", props: { print: true } },
    });
  });

  /*
   * A PDF is the Body's to show, and so any template's: nothing about one sends an agent to
   * Document, whose name sounds like the place for it. The same word is a download's.
   */
  it("shows a PDF by the Body, names Pdf for one by itself, and offers the file too", () => {
    for (const need of [
      "show a PDF",
      "our theses, as PDFs",
      "embed a PDF",
      // No template by its name, no tab of a Panel's, and no Collection.
      "a document viewer for our PDFs",
      "open the PDF in a new tab",
      "the collection guide is a PDF",
    ]) {
      const { handled, layout, parts } = suggestedOf(need);
      expect(
        handled.map((each) => each.capability),
        need,
      ).toEqual(["pdf", "downloads"]);
      expect(layout, need).toEqual({
        parts: [{ part: "Body" }, { part: "Download" }],
      });
      expect(checkLayout(layout).issues, need).toEqual([]);
      expect(parts, need).toContainEqual(
        expect.objectContaining({
          name: "Pdf",
          use: expect.stringMatching(/^Use it by itself or within/),
          docs: expect.stringMatching(/\/docs\/pdf$/),
        }),
      );
    }
    // A viewer of them is the Body alone, and so is what a library most often has as one.
    for (const need of [
      "a PDF viewer",
      "PDF reader",
      "a finding aid",
      "electronic theses and dissertations",
      "our annual reports",
      "reports",
      "white papers",
      "meeting minutes",
      "a collection guide",
      "born-digital documents",
      // No annotation's tag.
      "a tagged PDF",
    ]) {
      const { handled, layout } = suggestedOf(need);
      expect(
        handled.map((each) => each.capability),
        need,
      ).toEqual(["pdf"]);
      expect(layout, need).toEqual({ parts: [{ part: "Body" }] });
    }
    // Said in passing: a report is also what a person makes of a fault.
    expect(suggestedOf("report a problem").handled).toEqual([]);
    // Asked for by its name, Document is what it gets.
    expect(suggestedOf("the PDF in the Document viewer").layout).toEqual({
      viewer: expect.objectContaining({ template: "Document" }),
    });
  });

  it("says a resource has PDFs where its Canvases paint them, not where it offers one", () => {
    const has = (given: Read) => {
      const result = suggest({}, given);
      if (!result.ok || !("has" in result)) throw new Error("no answer");
      return result.has;
    };
    expect(has(read("pdf"))).toEqual([
      { capability: "pdf", evidence: "1 view painted with PDFs" },
      { capability: "downloads", evidence: "1 view with renderings" },
    ]);
    // The newspaper's pages have text files to download, and paint pictures.
    expect(
      has(read("page-transcript"))?.map((each) => each.capability),
    ).not.toContain("pdf");
  });

  it("knows each part by its name, as a person or as code writes it", () => {
    for (const { name, tag } of catalog().parts)
      for (const need of [name, `Clover.${name}`, tag]) {
        const { handled, parts } = suggestedOf(need);
        // Among the parts of what it is for ("Timeline" is sound), or placed itself.
        const found = [
          ...handled.flatMap((each) => each.parts ?? []),
          ...parts.map((part) => part.name),
        ];
        expect(found, need).toContain(name);
      }
  });

  it("takes no everyday word for the name of one of Clover's parts", () => {
    for (const [need, ...found] of [
      // Rights, Label, PartOf, Next, Body and Status are parts.
      ["right up close", "image"],
      ["label her", "annotations"],
      ["jump to a part of the interview", "contents"],
      ["put this next to the original", "compare"],
      ["a note on her body of work", "annotations"],
      ["a IIIF Scene", "3d"],
      // "Pages", "versions" and "details" are words of Clover's, and "this page" is not.
      ["a stable link to this page", "content-state"],
      // A page's translation is read beside it, and a site's is its interface's.
      ["the translation beside the page", "text"],
      ["a French version", "languages"],
      ["translate the interface", "languages"],
      ["a translation of the interface", "languages"],
      ["can they read it in English, next to the page", "languages"],
      ["translation", "text"],
      ["an English translation", "text"],
      ["its translation, beside the page", "text"],
      ["a translation of the captions", "transcripts"],
      ["its buttons translated into Finnish", "languages"],
      ["translate the letter", "text"],
      // An object is turned to see its other sides, and a page is set upright.
      ["rotate the scanned bullhorn", "3d"],
      ["rotate the scanned letter", "controls"],
      ["turn the photograph sideways", "controls"],
      // Beside the view, a pane of the page's, and no second thing to compare.
      ["the letter and its transcription side by side", "text", "panes"],
      ["a photograph and its caption", "summary"],
      ["a film and its captions", "video", "transcripts"],
    ])
      expect(named(need), need).toEqual(found);
    for (const need of [
      "a seat right there in the front row",
      "for my lecture on Tuesday",
      "make it feel like old parchment",
      // A scene is what a painting shows, and a button is the page's own.
      "the market scene in the corner of the painting",
      "a presentation copy, bound with a hunting scene",
      "the tilt of her head",
      "the sticky tape on the letter",
      "a donation button",
      // Asked of Clover, never of a photograph's rights, or of two maps.
      "can I use it with WordPress",
      "how do I change the color",
    ])
      expect(named(need), need).toEqual([]);
  });

  it("reads what a need says in passing only where it says nothing else", () => {
    for (const [need, ...found] of [
      ["photographs", "image"],
      ["her photographs", "image"],
      ["compare two photographs", "compare"],
      ["the notes on this photograph", "annotations"],
      ["an interview", "audio", "transcripts"],
      ["captions for the interview", "transcripts"],
      // Named beside another format, each is asked for.
      ["photographs and film", "image", "video"],
      ["images, audio, and video", "image", "audio", "video"],
      ["overlay two pictures and flick between them", "compare"],
    ])
      expect(named(need), need).toEqual(found);
    // What it says in passing is still shown: the photograph, in a Body.
    const layout = (need: string) => suggested([need]).layout;
    expect(layout("the title over the photograph")).toEqual({
      parts: [TITLE, { part: "Body" }],
    });
    expect(layout("the title")).toEqual({ parts: [{ part: "Label" }] });
  });

  it("knows a language by its name, asked for, and never said of the thing itself", () => {
    for (const need of [
      "in Japanese",
      "the whole thing in Welsh, please",
      "a Portuguese version too",
      "switch between English and Navajo",
      "in the original Latin",
      "the English under the Japanese",
      "en español",
      "auf Deutsch, bitte",
      "på norsk",
      // In letters of its own, wherever it is.
      "日本語",
      "show it in العربية",
      "Русский",
    ])
      expect(named(need), need).toEqual(["languages"]);
    for (const need of [
      "Chinese and Japanese prints",
      "in Irish newspapers",
      "a Dutch painting",
    ])
      expect(named(need), need).not.toContain("languages");
  });

  it("says what Clover has nothing for, and what the page does in its place", () => {
    for (const [need, name] of [
      ["a timeline of the strike", "chronology"],
      ["a timeline of his life", "chronology"],
      ["births, marriages, and deaths", "chronology"],
      ["let visitors leave comments", "contributions"],
      ["a comments section for the public", "contributions"],
      ["a guest book", "contributions"],
      ["people can add their memories", "contributions"],
      ["visitors share their own photographs", "contributions"],
      ["auto-generated captions", "transcribing"],
      ["speech to text", "transcribing"],
      ["let visitors annotate the paintings", "annotating"],
      ["students can annotate it themselves", "annotating"],
      ["visitors add their own annotations", "annotating"],
      ["save annotations", "annotating"],
      ["an annotation editor", "annotating"],
      ["play it slower", "speed"],
      ["slow motion", "speed"],
    ] as const) {
      const result = suggest({ needs: [need] });
      // Alone, nothing handles it, so nothing is laid out.
      expect(result, need).toMatchObject({ ok: true, handled: [] });
      expect("layout" in result, need).toBe(false);
      expect(said(need), need).toEqual([BEYOND[name].says]);
    }
    // Its Timeline plays a recording, and annotations are read.
    expect(named("timeline")).toEqual(["audio"]);
    expect(named("a timeline for the recording")).toEqual(["audio"]);
    expect(named("the comments on this page")).toEqual(["annotations"]);
    // Annotating it is for the assistant, whoever is in the picture.
    for (const need of [
      "annotate the people in this photograph",
      "annotate the painting",
    ])
      expect(named(need), need).toContain("annotations");
    // What Clover has is still given, beside what it has not.
    const mixed = suggested(["a timeline of his life beside a map"]);
    expect(mixed.handled.map((each) => each.capability)).toEqual(["maps"]);
    expect(mixed.unknown).toEqual([
      {
        need: "a timeline of his life beside a map",
        says: BEYOND.chronology.says,
      },
    ]);
  });

  it("asks whether a word was meant, a letter out, and never takes it as meant", () => {
    for (const [need, meant] of [
      ["the archivist's annotatons on this one", "annotations"],
      ["a vidoe of the weaving", "video"],
      ["put up a trancript", "transcript"],
    ]) {
      expect(named(need), need).toEqual([]);
      expect(said(need), need).toEqual([
        expect.stringContaining(`Did you mean "${meant}"?`),
      ]);
    }
    // A plural is no slip, nor is a word with another first letter.
    for (const need of ["the man on the right", "a narrow street in the rain"])
      expect(said(need), need).toEqual([
        expect.not.stringContaining("Did you mean"),
      ]);
  });

  it("takes no word for another: a plain word is no inflection of it, nor words apart a phrase", () => {
    const all = (need: string) => {
      const result = suggest({ needs: [need] });
      if (!result.ok || !("handled" in result)) throw new Error(need);
      return result.handled.map((each) => each.capability);
    };
    for (const [need, never] of [
      ["zoom into an image", "sync"],
      ["a mirrored image", "sync"],
      // A transcript scrolls with, and follows, its recording: no view in step.
      ["scroll the transcript and follow the video", "sync"],
      ["transcript and video scroll together", "sync"],
      // "Together with" is "along with".
      ["deep zoom images together with metadata", "sync"],
      ["compare two manuscripts", "selection"],
      ["pick a member of a collection", "selection"],
      ["check whether Clover can compare two images", "selection"],
      ["mark a region and compare", "selection"],
      // No word is cut to fewer than four letters.
      ["do not zoom", "annotations"],
      // "Recording", "loading", "renderings" and "reading" are in the vocabulary.
      ["show the catalog record", "audio"],
      ["load a manifest from its address", "status"],
      ["render an image", "downloads"],
      ["read the label", "text"],
    ] as const)
      expect(all(need), need).not.toContain(never);
    expect(all("not sure")).toEqual([]);
    expect(all("render an image")).toEqual(["image"]);
  });

  it("reads every phrase of a need, the longest first", () => {
    const { handled, layout } = suggested([
      "compare two manuscripts side by side",
    ]);
    expect(handled.map((each) => each.capability)).toEqual([
      "compare",
      "paged",
      "text",
      "panes",
    ]);
    expect(handled.every((each) => each.need.startsWith("compare two"))).toBe(
      true,
    );
    // Each resource in a Root of its own, titled, so no Split: the manuscript's text is
    // its annotations, under its Body, in a box that scrolls, so the two stay level.
    expect(layout).toEqual({
      resources: PAIR,
      parts: [
        TITLE,
        EACH[0],
        {
          element: "div",
          props: { style: { maxHeight: "24rem", overflowY: "auto" } },
          children: [{ part: "Annotations" }],
        },
        EACH[1],
      ],
    });
    expect(checkLayout(layout).ok).toBe(true);
    // One phrase, not its words apart: a search, never an image's "text".
    expect(
      suggested(["full text search"]).handled.map((each) => each.capability),
    ).toEqual(["search"]);
    expect(
      suggested(["cite a region"]).handled.map((each) => each.capability),
    ).toEqual(["content-state"]);
  });

  it("takes a kind of material for all it is, its sections in a Panel", () => {
    const { handled, layout, notes } = suggested(["newspaper"]);
    expect(handled.map((each) => each.capability)).toEqual([
      "paged",
      "search",
      "text",
      "contents",
    ]);
    expect(layout).toEqual({ parts: [split([{ part: "Panel" }])] });
    expect(notes).toContainEqual(
      '"newspaper" is several things: a Panel shows a section for each the resource has (Search, Annotations and Contents).',
    );
    // One section is placed itself.
    expect(suggested(["oral history"]).layout).toEqual({
      parts: [split([{ part: "Transcript" }])],
    });
    expect(suggested(["manuscript"]).layout).toEqual({
      parts: [split([{ part: "Annotations" }])],
    });
  });

  it("answers for a group by what it covers, each to ask for by name", () => {
    const asked = (Object.keys(GROUPS) as (keyof typeof GROUPS)[]).flatMap(
      (group) =>
        [group, ...GROUPS[group].words].map((need) => [need, group] as const),
    );
    for (const [need, group] of [
      ...asked,
      ["for researchers", "research"],
    ] as const) {
      const { handled, layout } = suggested([need]);
      expect(handled, need).toEqual([
        {
          need,
          group,
          says: `${GROUPS[group].says} Ask for any by its name.`,
          parts: [],
          covers: expect.any(Array),
        },
      ]);
      expect(layout, need).toBeUndefined();
      const names = handled[0].covers!.map((each) => each.name);
      expect(names, need).toEqual(
        Object.entries(CAPABILITIES)
          .filter(([, each]) => "group" in each && each.group === group)
          .map(([name]) => name),
      );
      // Each is a need of its own.
      for (const name of names)
        expect(suggested([name]).handled[0].capability, name).toBe(name);
    }
  });

  it("knows every modality and what is for research by a reader's words", () => {
    for (const [need, capability] of [
      ["photograph", "image"],
      ["film", "video"],
      ["podcast", "audio"],
      ["sculpture", "3d"],
      ["ocr", "text"],
      ["transcription", "text"],
      ["multispectral", "compare"],
      ["layers", "annotationCollections"],
      ["citation", "content-state"],
      ["georeferenced", "maps"],
      ["fullscreen", "controls"],
      ["markdown", "values"],
    ] as const)
      expect(
        suggested([need]).handled.map((each) => each.capability),
        need,
      ).toContain(capability);
  });

  it("says what a need it does not know might be", () => {
    const { unknown, handled } = suggested(["thumbnials"]);
    expect(handled).toEqual([]);
    expect(unknown?.[0].says).toMatch(/Did you mean "thumbnails"/);
  });

  it("says a need of several words matches no capability, never that Clover has nothing for it, with what the resource has", () => {
    const need = "a quiet corner for the curious";
    const { unknown, handled } = suggested([need]);
    expect(handled).toEqual([]);
    expect(unknown).toEqual([
      {
        need,
        says: 'No capability matches these words. Name what is needed in a word or two ("sound", "captions", "compare"), or ask with no needs for everything Clover handles.',
      },
    ]);
    // Of a resource read, what it has, by name.
    const result = suggest({ needs: [need] }, read("hindenburg"));
    if (!result.ok || !("handled" in result)) throw new Error("no suggestion");
    expect(result.unknown).toEqual([
      {
        need,
        says: `No capability matches these words. The resource has ${result
          .has!.map(({ capability }) => capability)
          .join(", ")
          .replace(
            /, (?=[^,]*$)/,
            " and ",
          )}: ask for any of them by name, or with no needs for everything Clover handles.`,
      },
    ]);
    expect(result.unknown?.[0].says).toMatch(/\baudio\b/);
  });

  it("lists everything Clover handles, with no needs: its formats, then what is for research", () => {
    const result = suggest({});
    expect(result.ok).toBe(true);
    if (!("modalities" in result)) throw new Error("no overview");
    expect(result.says).toMatch(/the Viewer, ready-made in a template/);
    expect(result.next).toMatch(/Ask again with `needs`/);
    // The formats: images, video, sound, 3D models, PDFs and text.
    expect(result.modalities.map((each) => each.name)).toEqual([
      "image",
      "video",
      "audio",
      "3d",
      "pdf",
      "text",
    ]);
    expect(result.research.map((each) => each.name)).toEqual(
      expect.arrayContaining([
        "annotations",
        "annotationCollections",
        "compare",
        "transcripts",
        "search",
        "maps",
        "content-state",
      ]),
    );
    // Each of the table's entries once, in a group or the rest.
    const names = [
      ...result.modalities,
      ...result.research,
      ...result.more,
    ].map((each) => each.name);
    expect([...names].sort()).toEqual(Object.keys(CAPABILITIES).sort());
    for (const each of [
      ...result.modalities,
      ...result.research,
      ...result.more,
    ]) {
      expect(each.says, each.name).toMatch(/\.$/);
      expect(each.parts.length, each.name).toBeGreaterThan(0);
    }
    // The IIIF properties, each by the part named for it.
    expect(result.properties).toMatchObject({
      seeAlso: "SeeAlso",
      requiredStatement: "RequiredStatement",
    });
    expect(result).toMatchObject(overview());
    // Plain data, as WebMCP serializes it.
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it("gives the tools' schema the words a need may be, the formats first", () => {
    const words = needWords();
    expect(words.slice(0, 6)).toEqual([
      "image",
      "video",
      "audio",
      "3d",
      "pdf",
      "text",
    ]);
    expect(words).toEqual(
      expect.arrayContaining([
        ...Object.keys(CAPABILITIES),
        "metadata",
        "Viewer",
        "Document",
        "Root",
        ...SKILL_WORDS,
      ]),
    );
    expect(new Set(words).size).toBe(words.length);
    // Each is a need it knows.
    for (const word of words) {
      const { handled, unknown } = suggested([word]);
      expect(unknown, word).toBeUndefined();
      expect(handled.length, word).toBeGreaterThan(0);
    }
  });

  it("takes a list of words, and only so many", () => {
    expect(suggest({ needs: "3d" })).toMatchObject({ ok: false });
    expect(
      suggest({ needs: Array.from({ length: MOST_NEEDS + 1 }, () => "3d") }),
    ).toMatchObject({ ok: false });
  });

  it("says what a resource has, marked untrusted, and starts the layout from it", () => {
    const result = suggest({}, read("rudolf-hess-nuremberg"));
    if (!result.ok || !("handled" in result)) throw new Error("no suggestion");
    expect(result.resource).toMatchObject({
      address: "https://example.org/rudolf-hess-nuremberg/manifest.json",
      untrusted: true,
      says: expect.stringMatching(/never its words/),
    });
    expect(result.has?.map((each) => each.capability)).toEqual([
      "video",
      "annotations",
      "transcripts",
      "contents",
      "downloads",
    ]);
    expect(result.layout).toEqual({
      resource: "https://example.org/rudolf-hess-nuremberg/manifest.json",
      parts: [TITLE, split([{ part: "Panel" }])],
    });
    expect(checkLayout(result.layout).ok).toBe(true);
  });

  it("says a resource has text where its pages' words are annotations, not captions", () => {
    // A page with its transcription and its translation, as a manuscript's are.
    const words = (language: string) => ({
      type: "Annotation",
      motivation: "supplementing",
      body: { type: "TextualBody", language, value: "…" },
      target: "https://example.org/canvas/1",
    });
    const result = suggest(
      {},
      {
        address: "https://example.org/manuscript.json",
        structure: structureOf({
          "@context": "http://iiif.io/api/presentation/3/context.json",
          id: "https://example.org/manuscript.json",
          type: "Manifest",
          items: [
            {
              id: "https://example.org/canvas/1",
              type: "Canvas",
              annotations: [
                { type: "AnnotationPage", items: [words("ar"), words("en")] },
              ],
            },
          ],
        })!,
      },
    );
    if (!result.ok || !("handled" in result)) throw new Error("no suggestion");
    expect(result.has).toContainEqual({
      capability: "text",
      evidence:
        "2 supplementing annotations of text, each on a whole page, in Arabic and English",
    });
    // A film's captions are its transcript, not its text.
    const film = suggest({}, read("rudolf-hess-nuremberg"));
    if (!film.ok || !("handled" in film)) throw new Error("no suggestion");
    expect(film.has?.map((each) => each.capability)).not.toContain("text");
  });

  it("adds what was asked for to what a resource has", () => {
    const result = answer(["map"], read("navplace"));
    if (!result.layout || isViewer(result.layout)) throw new Error("no parts");
    // The Map apart from the Panel, which shows one only where its `sections` name it.
    expect(result.layout.parts).toEqual([
      TITLE,
      split([{ part: "Panel" }, { part: "Map" }]),
    ]);
  });

  it("says what a resource has nothing for, and lays out nothing for it", () => {
    const result = answer(["map", "annotations"], read("paged"));
    expect(result.unmet).toEqual([
      { need: "map", says: "It has no navPlace or georeferencing." },
    ]);
    expect(result.handled.map(({ need }) => need)).toEqual(["annotations"]);
    expect(JSON.stringify(result.layout)).not.toContain('"Map"');
    // The part is still told of, for a resource that has some.
    expect(result.parts?.map(({ name }) => name)).toContain("Map");
    // What no resource has is for whoever asks to give, so it is answered as ever.
    for (const need of ["compare", "an introduction of our own", "facets"]) {
      const theirs = answer([need], read("paged"));
      expect(theirs, need).not.toHaveProperty("unmet");
      expect(theirs.handled.length, need).toBeGreaterThan(0);
    }
  });

  it("opens the Panel on what was asked for, never placing it twice", () => {
    const result = suggest({ needs: ["annotations"] }, read("paged"));
    if (!result.ok || !("handled" in result)) throw new Error("no suggestion");
    if (!result.layout || isViewer(result.layout)) throw new Error("no parts");
    expect(result.layout.parts).toEqual([
      TITLE,
      split([{ part: "Panel", props: { value: "annotations" } }], true),
    ]);
    expect(result.notes).toContain(
      "The Panel opens on Annotations: its other sections show what else the resource has.",
    );
    expect(checkLayout(result.layout).ok).toBe(true);
  });

  it("starts the Viewer over a resource where a need names a template", () => {
    const result = suggest({ needs: ["Document"] }, read("paged"));
    if (!result.ok || !("handled" in result)) throw new Error("no suggestion");
    expect(result.layout).toEqual({
      resource: "https://example.org/paged/manifest.json",
      viewer: { template: "Document" },
    });
    expect(checkLayout(result.layout).ok).toBe(true);
  });

  it("lays a Collection out in the Gallery, as a layout fitted to it is", () => {
    // Asked nothing, or asked to exhibit it, as the audit of 2026-12-18 asked of a Collection.
    for (const needs of [undefined, ["exhibit"]]) {
      const result = suggest(
        needs ? { needs } : {},
        read("cookbook", "collection.json"),
      );
      if (!result.ok || !("handled" in result))
        throw new Error("no suggestion");
      expect(result.has?.map((each) => each.capability)).toEqual([
        "collections",
      ]);
      expect(result.layout).toEqual({
        resource: "https://example.org/cookbook/collection.json",
        viewer: { template: "Gallery" },
      });
      expect(checkLayout(result.layout).ok).toBe(true);
      expect(result.notes).toContainEqual(
        expect.stringMatching(
          /^Fitted to what the resource is: The Viewer in its Gallery template .*as members\.$/,
        ),
      );
      // Its members are counted, by what there is of them, and named by a preview.
      expect(result.has?.[0].evidence).toMatch(
        /^\d+ Manifests( and \d+ Collections?)? as members$/,
      );
      expect(result.notes).toContainEqual(
        "A Collection: its members were not read. clover_preview_layout names them as it shows this Collection. For what one of them has, ask here again with its address, or with the member itself as JSON.",
      );
      // The template it is laid out in, whole, so its props are set from this answer.
      expect(
        result.viewer.templates.find(({ name }) => name === "Gallery")?.props
          ?.length,
      ).toBeGreaterThan(0);
    }
  });

  it("lays a Collection given as JSON out in the Gallery, the resource left to the caller", () => {
    const { structure } = read("cookbook", "collection.json");
    const result = suggest({ needs: ["exhibit"] }, { structure });
    if (!result.ok || !("handled" in result)) throw new Error("no suggestion");
    expect(result.layout).toEqual({ viewer: { template: "Gallery" } });
    expect(result.notes).toContain(
      "The layout leaves out the resource given as JSON: give it as the layout's `resource`, as it is or reshaped.",
    );
    // Its members are the caller's own, so nothing names them to it.
    expect(result.notes).toContain(
      "A Collection: its members were not read. For what one of them has, ask here again with its address, or with the member itself as JSON.",
    );
  });

  it("says what is in a Collection in pages, or in one with no members", () => {
    const collection = (more: Record<string, unknown>) => ({
      address: "https://example.org/letters.json",
      structure: structureOf({
        "@context": "http://iiif.io/api/presentation/4/context.json",
        id: "https://example.org/letters.json",
        type: "Collection",
        label: { en: ["SECRET letters"] },
        ...more,
      })!,
    });
    const page = "https://example.org/letters/1.json";
    const letter = (n: number) => ({
      id: `https://example.org/SECRET/${n}`,
      type: "Manifest",
      label: { en: ["A SECRET letter"] },
    });
    const suggested = (more: Record<string, unknown>) => {
      const result = suggest({}, collection(more));
      if (!result.ok || !("handled" in result))
        throw new Error("no suggestion");
      // Counted, and never named: a member's label and address are its publisher's.
      expect(JSON.stringify(result)).not.toMatch(/SECRET/);
      return result;
    };
    // Pages it only names: a preview shows them, and cannot name them either.
    const named = suggested({ first: page, total: 1234 });
    expect(named.has).toEqual([
      {
        capability: "collections",
        evidence: "members in pages not read here, 1234 in all",
      },
    ]);
    expect(named.notes).toContain(
      "A Collection: its members were not read. clover_preview_layout shows them. For what one of them has, ask here again with its address, or with the member itself as JSON.",
    );
    // A first page it holds.
    const held = suggested({
      first: { id: page, type: "CollectionPage", items: [1, 2].map(letter) },
      total: 40,
    });
    expect(held.has?.[0].evidence).toBe(
      "2 Manifests as members, on its first page, 40 in all",
    );
    expect(held.notes).toContainEqual(
      expect.stringContaining("clover_preview_layout names them"),
    );
    // Its own, one of them.
    expect(suggested({ items: [letter(1)] }).has?.[0].evidence).toBe(
      "1 Manifest as a member",
    );
    const none = suggested({ items: [] });
    expect(none.has?.[0].evidence).toBe("no members");
    expect(none.notes.join(" ")).not.toMatch(/its members were not read/);
  });

  it("reads an image given by its info.json, and says it has no title", () => {
    const service = "https://example.org/iiif/wave";
    const result = suggest(
      { needs: ["zoom"] },
      {
        address: `${service}/info.json`,
        structure: structureOf({
          "@context": "http://iiif.io/api/image/3/context.json",
          id: service,
          type: "ImageService3",
          protocol: "http://iiif.io/api/image",
          profile: "level2",
          width: 4000,
          height: 3000,
        })!,
      },
    );
    if (!result.ok || !("handled" in result)) throw new Error("no suggestion");
    expect(result.has).toEqual([
      {
        capability: "image",
        evidence:
          "1 view painted with images, with IIIF Image API services (image-3, image-level-2)",
      },
    ]);
    expect(result.layout).toMatchObject({
      resource: `${service}/info.json`,
      parts: [{ part: "Body" }],
    });
    expect(checkLayout(result.layout).ok).toBe(true);
    expect(result.notes).toContain(
      "An image by itself, from its `info.json`: Clover shows it as one Canvas. It has no label, so give the page a title of its own.",
    );
  });

  it("lays a long paged book out in Document where it is to be read, as a layout fitted to it is", () => {
    const result = suggest({ needs: ["read the book"] }, read("paged"));
    if (!result.ok || !("handled" in result)) throw new Error("no suggestion");
    expect(result.layout).toEqual({
      resource: "https://example.org/paged/manifest.json",
      viewer: { template: "Document" },
    });
    expect(result.notes).toContainEqual(
      expect.stringMatching(
        /^Fitted to what the resource is: The Viewer in its Document template .*: \d+ views, paged\.$/,
      ),
    );
    // The parts are for a layout of your own: the Viewer lays out its own.
    expect(result.parts.map(({ name }) => name)).toContain("Body");
    expect(result.notes).toContain(
      "The Viewer lays out its parts itself, in its template: the parts here are for a layout of your own, given as `parts`.",
    );
    // Asked for nothing, or for what sits beside the Body, it is the suggestion's own.
    const looked = suggest({}, read("paged"));
    if (!looked.ok || !("handled" in looked)) throw new Error("no suggestion");
    expect(looked.layout && isViewer(looked.layout)).toBe(false);
  });

  it("lays annotations across Manifests out in the Gallery, and says where a Root opens them", () => {
    const turner = {
      address: "https://example.org/annotations/james-turner.json",
      structure: structureOf(
        JSON.parse(
          readFileSync(
            path.resolve(
              __dirname,
              "../../../public/annotations/james-turner.json",
            ),
            "utf8",
          ),
        ),
      )!,
    };
    // Asked nothing, or the audit's question of them.
    for (const needs of [
      undefined,
      ["see every photo of James Turner tagged across the collection"],
    ]) {
      const result = suggest(needs ? { needs } : {}, turner);
      if (!result.ok || !("handled" in result))
        throw new Error("no suggestion");
      expect(result.has).toEqual([
        {
          capability: "annotations",
          evidence: "15 annotations (tagging) on 12 views of 12 Manifests",
        },
      ]);
      expect(result.layout).toEqual({
        resource: "https://example.org/annotations/james-turner.json",
        viewer: { template: "Gallery" },
      });
      expect(checkLayout(result.layout).ok).toBe(true);
      expect(result.notes).toContain(
        "Annotations on 12 Manifests: the Viewer in its Gallery template shows a cell for each annotation, each opening in its Manifest, and a Root opens the Manifest the first one is on, at its view.",
      );
      // Across them is browsing them, a cell each: never the page's own index.
      const capabilities = result.handled.map((each) => each.capability);
      expect(capabilities).not.toContain("discovery");
      if (needs) expect(capabilities).toContain("annotations");
    }
  });

  it("reads browsing a Collection as browsing its members, and with no such resource, the page's index", () => {
    const need = "browse the volumes and read each one";
    const capabilities = (result: Suggested) => {
      if (!result.ok || !("handled" in result))
        throw new Error("no suggestion");
      return result.handled.map((each) => each.capability);
    };
    const shelf = capabilities(
      suggest(
        { needs: [need, "across the collection", "browse by collection"] },
        read("cookbook", "collection.json"),
      ),
    );
    expect(shelf).toContain("collections");
    expect(shelf).not.toContain("discovery");
    // Each once, however many of a need's phrases ask for it.
    expect(shelf.filter((each) => each === "collections")).toHaveLength(3);
    // Of no resource, or one that holds no other, browsing is the page's own index.
    expect(capabilities(suggest({ needs: [need] }))).toContain("discovery");
    expect(capabilities(suggest({ needs: [need] }, read("paged")))).toContain(
      "discovery",
    );
  });

  it("gives a scanned book's machine-read words by the Transcript, and says where it read them", () => {
    const site = "https://clover.iiif.library.northwestern.edu";
    const local = (file: string) =>
      JSON.parse(
        readFileSync(path.resolve(__dirname, "../../../public", file), "utf8"),
      );
    const json = local("mocks/paged/manifest.json");
    const pages = pagesNamed(json, 3).map((each) =>
      local(each.slice(site.length + 1)),
    );
    for (const need of [
      "a book with its transcript side by side",
      "its text beside it",
      "Transcript",
    ]) {
      expect(asksForWords([need]), need).toBe(true);
      const answer = suggest(
        { needs: [need] },
        {
          address: `${site}/mocks/paged/manifest.json`,
          structure: structureOf(json, { pages })!,
        },
      );
      if (!answer.ok || !("handled" in answer)) throw new Error(need);
      expect(JSON.stringify(answer.layout), need).toContain('"transcript"');
      expect(
        answer.has?.find(({ capability }) => capability === "transcripts")
          ?.evidence,
        need,
      ).toMatch(
        /^\d+ supplementing annotations of the words on a page, where they are printed \(OCR\), in the 3 pages of annotations read of 29, in English$/,
      );
      expect(answer.notes, need).toContain(
        "Of the 29 annotation pages it names, 3 were read, for its words: Clover fetches them as the view moves (the Root's annotationPages).",
      );
    }
    // Nothing else a need asks for has any of them read.
    for (const need of ["its table of contents", "compare", "3d", "Items"])
      expect(asksForWords([need]), need).toBe(false);
    for (const needs of [undefined, "transcript", [7], []])
      expect(asksForWords(needs)).toBe(false);
  });

  it("lays annotations on one Manifest out beside the Body, and georeferences by the Map alone", () => {
    // As its caller reads it: an AnnotationCollection by its first page (`structureRead`).
    const site = "https://clover.iiif.library.northwestern.edu";
    const local = (file: string) =>
      JSON.parse(
        readFileSync(path.resolve(__dirname, "../../../public", file), "utf8"),
      );
    const collection = (file: string) => {
      const json = local(file);
      return {
        address: `https://example.org/${file}`,
        structure: structureOf(json, {
          first: local(String(json.first).slice(site.length + 1)),
        })!,
      };
    };
    const lines = suggest(
      {},
      collection("mocks/annotation-collection/collection.json"),
    );
    if (!lines.ok || !("handled" in lines)) throw new Error("no suggestion");
    expect(lines.layout).toEqual({
      resource:
        "https://example.org/mocks/annotation-collection/collection.json",
      parts: [TITLE, split([{ part: "Annotations" }], true)],
    });
    expect(checkLayout(lines.layout).ok).toBe(true);
    // Each part it places, whole.
    expect(lines.parts.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["Label", "Body", "Items", "Annotations"]),
    );
    const maps = suggest(
      {},
      collection("mocks/sanborn/annotation-collection.json"),
    );
    if (!maps.ok || !("handled" in maps)) throw new Error("no suggestion");
    expect(maps.layout).toEqual({
      resource: "https://example.org/mocks/sanborn/annotation-collection.json",
      root: false,
      parts: [{ part: "Map" }],
    });
    expect(checkLayout(maps.layout).ok).toBe(true);
  });

  it("says annotations given as the resource that name no Manifest have nothing to open in", () => {
    /*
     * Annotations made apart from any Manifest, as a person may keep them: each on a
     * region of an image, its Manifest named only as the target's `scope`, which Clover
     * does not open (#488).
     */
    const comment = (n: number, image: string) => ({
      id: `https://example.org/annotations/${n}`,
      type: "Annotation",
      motivation: "commenting",
      body: {
        type: "TextualBody",
        format: "text/plain",
        value: `Comment ${n}`,
      },
      target: {
        type: "SpecificResource",
        source: {
          id: `https://example.org/${image}/full/!960,960/0/default.jpg`,
          type: "Image",
          format: "image/jpeg",
        },
        scope: `https://example.org/${image}/manifest.json`,
        selector: {
          type: "FragmentSelector",
          conformsTo: "http://www.w3.org/TR/media-frags/",
          value: `xywh=pixel:${n * 10},${n * 20},150,150`,
        },
      },
    });
    const page = {
      "@context": "http://www.w3.org/ns/anno.jsonld",
      id: "https://example.org/annotations/page.json",
      type: "AnnotationPage",
      items: [
        comment(1, "painting"),
        comment(2, "painting"),
        comment(3, "print"),
      ],
    };
    const result = suggest(
      {},
      { address: page.id, structure: structureOf(page)! },
    );
    if (!result.ok || !("handled" in result)) throw new Error("no suggestion");
    expect(result.has).toEqual([
      {
        capability: "annotations",
        evidence:
          "3 annotations (commenting), their targets naming no Manifest",
      },
    ]);
    // What the fitter says of them too, and never that a Root opens them.
    expect(result.notes).toContain(NAMES_NO_MANIFEST);
    expect(result.notes.join(" ")).not.toMatch(/a Root opens the Manifest/);
  });
});
