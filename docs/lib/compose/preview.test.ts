import { describe, expect, it } from "vitest";

import { textOf, codeLines, publishedAddress } from "docs/lib/live-code";
import { RESOURCES } from "docs/lib/part-demo-resources";
import { TITLE_EACH } from "./layout";
import { pageSubject, planPreview } from "./preview";
import { compose } from "./write";

/** A preview that holds, on the page at `route`. */
function planned(input: unknown, route = "/docs/composing") {
  const result = planPreview(input, route);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.plan;
}

const code = (plan: ReturnType<typeof planned>) =>
  textOf(codeLines(plan.tree, [], {}, "react"));

/** Code without its spaces and breaks, and without the semicolon ending a statement. */
const packed = (text: string) => text.replace(/\s+/g, "").replace(/;$/, "");

/**
 * Whether compose's code is a preview's: the same imports, then a component returning
 * the markup the preview writes as a statement under its frame, as a docs example does.
 */
function sameCode(composed: ReturnType<typeof compose>, plan: string) {
  if (!composed.ok) return false;
  const [imports, markup] = plan.split("\n\n");
  const [head, returned] = composed.code.split(
    "\nexport default function CloverLayout() {\n",
  );
  return (
    head.trim() === imports &&
    packed(returned.replace(/^\s*return \(?/, "").replace(/\)?;\n\}$/, "")) ===
      packed(markup)
  );
}

describe("pageSubject", () => {
  it("knows a part's own page, and the Viewer's", () => {
    expect(pageSubject("/docs/primitives/rights")).toBe("Rights");
    expect(pageSubject("/docs/panel")).toBe("Panel");
    expect(pageSubject("/docs/items")).toBe("Items");
    expect(pageSubject("/docs/viewer")).toBe("Viewer");
    expect(pageSubject("/docs/viewer/gallery")).toBe("Viewer");
    expect(pageSubject("/docs/viewer/progress")).toBeUndefined();
    expect(pageSubject("/docs/root")).toBe("Root");
    expect(pageSubject("/docs/composing")).toBeUndefined();
  });
});

describe("planPreview", () => {
  it("shows a part's page's own part, given nothing, over its sample", () => {
    const plan = planned({}, "/docs/primitives/rights");
    expect(plan).toMatchObject({
      page: "Rights",
      sample: "paged",
      shows: "Rights",
      layout: { parts: [{ part: "Rights" }] },
    });
  });

  it("titles what it shows a level under the page's title, and says so", () => {
    const plan = planned({}, "/docs/annotations");
    expect(plan.layout).toEqual({
      parts: [
        {
          part: "Split",
          children: [
            {
              part: "SplitPane",
              props: { min: "16rem" },
              children: [
                {
                  part: "Body",
                  props: { headingLevel: 2 },
                  children: [
                    {
                      part: "PanelToggle",
                      props: { controls: "annotations-pane" },
                    },
                  ],
                },
              ],
            },
            { part: "SplitHandle" },
            {
              part: "SplitPane",
              props: {
                id: "annotations-pane",
                size: "38.2%",
                min: "14rem",
                max: "24rem",
                style: { contain: "size", overflowY: "auto" },
              },
              children: [{ part: "Annotations", props: { headingLevel: 2 } }],
            },
          ],
        },
      ],
    });
    expect(plan.sample).toBe("tagging");
    expect(plan.notes).toContain(
      "Gave Body and Annotations headingLevel 2: the preview sits under the page's title.",
    );
  });

  it("titles what it shows a level under the heading its frame sits under", () => {
    const result = planPreview({}, "/docs/annotations", 3);
    if (!result.ok) throw new Error(result.says);
    expect(result.plan.layout).toEqual({
      parts: [
        {
          part: "Split",
          children: [
            {
              part: "SplitPane",
              props: { min: "16rem" },
              children: [
                {
                  part: "Body",
                  props: { headingLevel: 3 },
                  children: [
                    {
                      part: "PanelToggle",
                      props: { controls: "annotations-pane" },
                    },
                  ],
                },
              ],
            },
            { part: "SplitHandle" },
            {
              part: "SplitPane",
              props: {
                id: "annotations-pane",
                size: "38.2%",
                min: "14rem",
                max: "24rem",
                style: { contain: "size", overflowY: "auto" },
              },
              children: [{ part: "Annotations", props: { headingLevel: 3 } }],
            },
          ],
        },
      ],
    });
    expect(result.plan.notes).toContain(
      "Gave Body and Annotations headingLevel 3: the preview sits under the level 2 heading before its frame.",
    );
    // The Viewer too, where its own 2 would not fit.
    const viewer = planPreview({}, "/docs/viewer", 4);
    if (!viewer.ok) throw new Error(viewer.says);
    expect(viewer.plan.layout).toMatchObject({
      viewer: { props: { headingLevel: 4 } },
    });
    const own = planPreview({}, "/docs/viewer");
    if (!own.ok) throw new Error(own.says);
    expect(own.plan.layout).toEqual({ viewer: {} });
  });

  it("shows the Viewer on the Viewer's page", () => {
    expect(planned({}, "/docs/viewer")).toMatchObject({
      page: "Viewer",
      layout: { viewer: {} },
      shows: "the Viewer",
    });
  });

  it("shows a template on its own page, and a Root on Root's", () => {
    expect(planned({}, "/docs/viewer/document")).toMatchObject({
      page: "Viewer",
      layout: { viewer: { template: "Document" } },
      shows: "the Viewer (Document)",
    });
    expect(planned({}, "/docs/root")).toMatchObject({
      page: "Root",
      shows: "Label, Body and Items",
    });
  });

  it("shows a capability over a sample that has it", () => {
    expect(planned({ capability: "3d" })).toMatchObject({
      sample: "model",
      shows: "Body",
    });
    expect(planned({ capability: "captions" })).toMatchObject({
      sample: "transcripts",
    });
  });

  it("shows a capability that is the Root's to set with it set, in both flavors' code", () => {
    const plan = planned({ capability: "numbered annotations" });
    expect(plan).toMatchObject({
      sample: "tagging",
      layout: { root: { annotationNumbers: true } },
    });
    expect(code(plan)).toMatch(/<Clover\.Root[^>]* annotationNumbers\b/);
    expect(textOf(codeLines(plan.tree, [], {}, "html"))).toMatch(
      /<clover-root[^>]* annotation-numbers\b/,
    );
  });

  it("shows comparing over two samples, side by side, each titled", () => {
    const pair = [RESOURCES.wave, RESOURCES.fuji].map(publishedAddress);
    const plan = planned({ capability: "compare" });
    expect(plan).toMatchObject({
      layout: {
        resources: pair,
        // Each titled by a heading, a level under the page's title.
        parts: [
          { part: "Label", props: { as: "h2" } },
          { part: "Body", props: { collapseControls: "always" } },
          { part: "RequiredStatement" },
        ],
      },
      address: pair[0],
      addresses: pair,
      shows: "Label, Body and RequiredStatement, for 2 resources side by side",
    });
    // Under a heading of the page's, a level below it.
    const under = planPreview({ capability: "compare" }, "/docs/composing", 4);
    expect(under).toMatchObject({
      plan: {
        layout: {
          parts: [
            { part: "Label", props: { as: "h4" } },
            { part: "Body" },
            { part: "RequiredStatement" },
          ],
        },
      },
    });
    // No one sample: it is the pair's.
    expect(plan).not.toHaveProperty("sample");
    expect(plan.layout).not.toHaveProperty("resource");
    // Its code is compose's, each address written where it is read.
    expect(sameCode(compose(plan.layout), code(plan))).toBe(true);
    for (const address of pair)
      expect(code(plan)).toContain(`iiifContent="${address}"`);
    // In a layout of the agent's own, too: the Viewer, each in a Viewer of its own.
    expect(
      planned({
        capability: "compare",
        layout: { viewer: { template: "Document" } },
      }),
    ).toMatchObject({
      layout: { resources: pair, viewer: { template: "Document" } },
      shows: "the Viewer (Document), for 2 resources side by side",
    });
  });

  it("draws a layout over the resources it gives, never a sample's", () => {
    const own = ["https://example.org/a.json", "https://example.org/b.json"];
    const plan = planned({
      capability: "compare",
      layout: { resources: own, parts: [{ part: "Body" }] },
    });
    expect(plan).toMatchObject({
      layout: { resources: own },
      addresses: own,
      shows: "Body, for 2 resources side by side",
    });
    expect(plan).not.toHaveProperty("sample");
    // With no Label to title each, it says what to add.
    expect(plan.notes).toContain(`resources: ${TITLE_EACH}`);
    // One of its own stays the one.
    const one = planned({
      capability: "compare",
      layout: {
        resource: "https://example.org/a.json",
        parts: [{ part: "Body" }],
      },
    });
    expect(one).not.toHaveProperty("addresses");
    expect(one.address).toBe("https://example.org/a.json");
  });

  it("leaves a layout's titles as given in a frame of its own", () => {
    const layout = {
      resource: "https://example.org/a.json",
      parts: [{ part: "Panel" }],
    };
    const page = planPreview({ layout }, "/docs/composing", 3);
    const own = planPreview({ layout }, "", 3, "own");
    if (!page.ok || !own.ok) throw new Error("The layout holds.");
    // On a page, under a heading, its titles take the level below.
    expect(page.plan.layout).toMatchObject({
      parts: [{ part: "Panel", props: { headingLevel: 3 } }],
    });
    // In a frame of its own there is no heading over it to keep to.
    expect(own.plan.layout).toEqual(layout);
    expect(own.plan.notes).toEqual([]);
    const viewer = planPreview(
      { layout: { resource: layout.resource, viewer: {} } },
      "",
      3,
      "own",
    );
    if (!viewer.ok) throw new Error(viewer.says);
    expect(viewer.plan.layout).toEqual({
      resource: layout.resource,
      viewer: {},
    });
  });

  it("titles each resource side by side with a heading, at its frame's level", () => {
    const resources = [
      "https://example.org/a.json",
      "https://example.org/b.json",
    ];
    const result = planPreview(
      {
        layout: {
          resources,
          parts: [
            { element: "header", children: [{ part: "Label" }] },
            { part: "Label", props: { of: "canvas" } },
            { part: "Body" },
          ],
        },
      },
      "/docs/composing",
      3,
    );
    if (!result.ok) throw new Error(result.says);
    // The Manifest's Label, once: the Canvas's stays as it was.
    expect(result.plan.layout).toMatchObject({
      parts: [
        {
          element: "header",
          children: [{ part: "Label", props: { as: "h3" } }],
        },
        { part: "Label", props: { of: "canvas" } },
        { part: "Body" },
      ],
    });
    // The check's own note gives way to what was done.
    expect(result.plan.notes).toEqual([
      "Gave Label `as` h3: a heading titles each resource, side by side, under the level 2 heading before its frame.",
      // A PDF's own headings, if a Body shows one.
      "Gave Body headingLevel 4: under the layout's title.",
    ]);
    expect(code(result.plan)).toContain('<Clover.Label as="h3" />');
    // In a frame of its own, a conversation's, the same, with no heading to sit under.
    const own = planPreview(
      { layout: { resources, parts: [{ part: "Label" }, { part: "Body" }] } },
      "",
      2,
      "own",
    );
    if (!own.ok) throw new Error(own.says);
    expect(own.plan.layout).toMatchObject({
      parts: [{ part: "Label", props: { as: "h2" } }, { part: "Body" }],
    });
    expect(own.plan.notes).toEqual([
      "Gave Label `as` h2: a heading titles each resource, side by side.",
    ]);
    // An element the layout chose stands.
    const chosen = planned({
      layout: {
        resources,
        parts: [{ part: "Label", props: { as: "p" } }, { part: "Body" }],
      },
    });
    expect(chosen.layout).toMatchObject({
      parts: [{ part: "Label", props: { as: "p" } }, { part: "Body" }],
    });
    expect(chosen.notes).toEqual([
      `resources: ${TITLE_EACH}`,
      "Gave Body headingLevel 2: the preview sits under the page's title.",
    ]);
    // One resource is titled too, so a layout says what it shows.
    const one = planned({
      layout: {
        resource: resources[0],
        parts: [{ part: "Label" }, { part: "Body" }],
      },
    });
    expect(one.layout).toEqual({
      resource: resources[0],
      parts: [
        { part: "Label", props: { as: "h2" } },
        { part: "Body", props: { headingLevel: 3 } },
      ],
    });
    expect(one.notes).toEqual([
      "Gave Label `as` h2: a heading titles what is shown, under the page's title.",
      "Gave Body headingLevel 3: under the layout's title.",
    ]);
  });

  it("shows the Viewer, a template or the Root's parts by name, over the book", () => {
    expect(planned({ capability: "Viewer" })).toMatchObject({
      layout: { viewer: {} },
      sample: "paged",
      shows: "the Viewer",
    });
    expect(planned({ capability: "gallery" })).toMatchObject({
      layout: { viewer: { template: "Gallery" } },
      sample: "paged",
      shows: "the Viewer (Gallery)",
    });
  });

  it("draws a layout over its own resource, else a sample that has its parts", () => {
    const own = planned({
      layout: {
        resource: "https://example.org/manifest.json",
        parts: [{ part: "Body" }],
      },
    });
    expect(own.sample).toBeUndefined();
    expect(code(own)).toContain("https://example.org/manifest.json");
    const map = planned({ layout: { parts: [{ part: "Map" }] } });
    expect(map.sample).toBe("navplace");
    expect(code(map)).toContain(publishedAddress(RESOURCES.navplace));
  });

  it("draws parts with no Root over what each names, and no sample", () => {
    const [ONE, OTHER] = [1, 2].map((n) => `https://example.org/${n}.json`);
    const canvas = (iiifContent: string) => ({
      part: "Canvas",
      props: { iiifContent },
    });
    const both = planned({
      layout: {
        root: false,
        parts: [
          {
            element: "div",
            children: [{ part: "Label", props: { label: "One" } }, canvas(ONE)],
          },
          canvas(OTHER),
        ],
      },
    });
    expect(both.sample).toBeUndefined();
    expect(both.address).toBe(ONE);
    // One that names none is shown over a sample, as a part by itself is.
    const some = planned({
      layout: { root: false, parts: [canvas(ONE), { part: "Map" }] },
    });
    expect(some.sample).toBe("navplace");
    expect(code(some)).toContain(publishedAddress(RESOURCES.navplace));
  });

  it("shows views in step as the comparison, and says what only code adds", () => {
    const plan = planned({ capability: "sync" });
    expect(plan.addresses).toEqual(
      [RESOURCES.wave, RESOURCES.fuji].map(publishedAddress),
    );
    expect(plan.notes).toContain(
      "A preview shows the layout alone: Body's `onReady`, which only code gives, is the page's to add.",
    );
    // What is the page's own content has nothing to draw, and says why.
    expect(planPreview({ capability: "facets" }, "/docs/composing")).toEqual({
      ok: false,
      says: expect.stringMatching(/^Items takes your page's own content/),
    });
  });

  it("writes the code compose writes for what it draws", () => {
    const plan = planned({
      layout: { parts: [{ part: "Label" }, { part: "Body" }] },
      capability: "video",
    });
    expect(plan.sample).toBe("footage");
    const composed = compose({
      ...plan.layout,
      resource: publishedAddress(RESOURCES.footage),
    });
    expect(sameCode(composed, code(plan))).toBe(true);
  });

  it("says why it cannot show what it was given", () => {
    expect(planPreview({}, "/docs/composing")).toMatchObject({
      ok: false,
      says: expect.stringMatching(/Give a layout or a capability/),
    });
    expect(
      planPreview({ layout: { parts: [{ part: "Itms" }] } }, "/docs"),
    ).toMatchObject({
      ok: false,
      issues: [
        expect.objectContaining({ says: expect.stringMatching(/Items/) }),
      ],
    });
    expect(planPreview({ capability: "zebra" }, "/docs")).toMatchObject({
      ok: false,
    });
    // A group is several things: one of them is asked for.
    expect(planPreview({ capability: "research" }, "/docs")).toEqual({
      ok: false,
      says: expect.stringMatching(
        /^"research" is several things\. Give one: annotations, .*compare/,
      ),
    });
    // The Root is shown by the parts in it.
    expect(planPreview({ capability: "Root" }, "/docs")).toMatchObject({
      ok: false,
    });
    expect(planPreview({}, "/docs/primitives/value")).toMatchObject({
      ok: false,
      says: expect.stringMatching(/own content/),
    });
  });
});
