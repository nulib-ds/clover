import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { BOX_MOST } from "docs/lib/compose/arrange";
import {
  MOST_GATHERED,
  READ_FROM,
  collectionOf,
  fit,
  gatheredOf,
} from "docs/lib/compose/fit";
import { FIT_QUESTIONS, sitePath } from "docs/lib/compose/fit-questions";
import { type Layout, checkLayout, isViewer } from "docs/lib/compose/layout";
import { type Structure, structureOf } from "docs/lib/compose/structure";

/** The site's own address, which its files' ids name. */
const SITE = "https://clover.iiif.library.northwestern.edu";

const local = (path: string) =>
  JSON.parse(readFileSync(`public${path}`, "utf8")) as Record<string, unknown>;

/**
 * A resource as the docs publish it, read for its structure alone: an
 * AnnotationCollection's by its first page, as its caller reads one (`structureRead`).
 */
const read = (resource: string) => {
  const json = local(sitePath(resource));
  const first =
    json.type === "AnnotationCollection" &&
    typeof json.first === "string" &&
    json.first.startsWith(SITE)
      ? local(json.first.slice(SITE.length))
      : undefined;
  return structureOf(json, { first })!;
};

const PAGED = read("paged/manifest.json");

/** A resource of a kind, with no more than it is given: the fitter's rules one at a time. */
const made = (more: Partial<Structure> = {}): Structure => ({
  ...structureOf({
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: "https://example.org/manifest.json",
    type: "Manifest",
    items: [],
  })!,
  ...more,
});

/** A layout as a server or a page gives it its resources, checked as any layout is. */
const holds = (layout: Layout, several: number) =>
  checkLayout(
    several > 1 && !isViewer(layout)
      ? {
          ...layout,
          resources: Array.from(
            { length: several },
            (_, at) => `https://example.org/${at}/manifest.json`,
          ),
        }
      : { ...layout, resource: "https://example.org/manifest.json" },
  );

describe("fit", () => {
  describe.each(FIT_QUESTIONS)("$key: $asked", (question) => {
    const structures = question.resources.map(read);
    const fitted = fit({
      needs: question.needs,
      structures,
      searchQuery: question.searchQuery,
    });

    it("gives the layout its worked question expects", () => {
      if (!fitted.ok) throw new Error(fitted.says);
      expect(fitted.rule).toBe(question.rule);
      expect(fitted.layout).toEqual(question.layout);
      expect(fitted.gather).toBe(question.gather);
      expect(
        Object.fromEntries(
          (fitted.unmet ?? []).map(({ need, says }) => [need, says]),
        ),
      ).toEqual(question.unmet ?? {});
      expect(fitted.unknown).toBeUndefined();
      // What the resource opens and the fitter does not read is said, never unmet.
      const unread = fitted.notes.find((note) =>
        note.includes("not known to be met"),
      );
      if (question.unread)
        for (const need of question.unread)
          expect(unread).toContain(`"${need}"`);
      else expect(unread).toBeUndefined();
    });

    it("gives a layout that holds", () => {
      if (!fitted.ok) throw new Error(fitted.says);
      // More than four are one Collection, given whole: one resource.
      const shown = question.gather ? 1 : structures.length;
      const checked = holds(fitted.layout, shown);
      expect(checked.issues).toEqual([]);
      expect(checked.ok).toBe(true);
    });
  });

  it("numbers the annotations where that was asked for and the resource has some", () => {
    const asked = (structure: Structure, ...needs: string[]) => {
      const fitted = fit({ needs, structures: [structure] });
      if (!fitted.ok) throw new Error(fitted.says);
      return fitted;
    };
    const numbered = asked(PAGED, "numbered annotations");
    const plain = asked(PAGED, "annotations");
    if (isViewer(numbered.layout) || isViewer(plain.layout))
      throw new Error("Annotations are asked for beside the Body.");
    expect(numbered.layout).toEqual({
      ...plain.layout,
      root: { ...plain.layout.root, annotationNumbers: true },
    });
    expect(holds(numbered.layout, 1).issues).toEqual([]);
    expect(
      asked(PAGED, "Default viewer", "numbered annotations").layout,
    ).toEqual({
      viewer: { template: "Default", props: { annotationNumbers: true } },
    });
    // With none, it is said not to be met, and nothing is set for it.
    const none = asked(made(), "numbered annotations");
    expect(none.unmet).toEqual([
      { need: "numbered annotations", says: "It has no annotations." },
    ]);
    expect(JSON.stringify(none.layout)).not.toContain("annotationNumbers");
  });

  it("says what it shows in its own words, never the resource's", () => {
    const fitted = fit({ needs: ["annotations"], structures: [PAGED] });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted.says).toBe(
      "Its Label over the Body beside Annotations, with Items as a pager under the Body: it has 16 annotations (tagging), 29 annotation pages referenced.",
    );
  });

  it("titles at the level it is given, and each part's headings under it", () => {
    const beside = fit({ needs: ["tags"], structures: [PAGED], level: 3 });
    if (!beside.ok || isViewer(beside.layout)) throw new Error("no parts");
    expect(beside.layout.parts[0]).toEqual({
      part: "Label",
      props: { as: "h3" },
    });
    expect(JSON.stringify(beside.layout)).toContain(
      '{"part":"Annotations","props":{"headingLevel":4}}',
    );
    const looked = fit({ structures: [PAGED], level: 3 });
    if (!looked.ok) throw new Error(looked.says);
    expect(looked.layout).toEqual({
      viewer: { template: "Document", props: { headingLevel: 3 } },
    });
  });

  it("says a need the resource cannot meet, and draws nothing for it", () => {
    const fitted = fit({
      needs: ["annotations", "map", "captions"],
      structures: [read("tagging/manifest.json")],
    });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted.unmet).toEqual([
      { need: "map", says: "It has no navPlace or georeferencing." },
      { need: "captions", says: "It has no captions or a transcript." },
    ]);
    expect(JSON.stringify(fitted.layout)).not.toMatch(/Map|Transcript/);
    expect(JSON.stringify(fitted.layout)).toContain("Annotations");
  });

  it("meets a need of several meanings by any it has, and lists each it has", () => {
    // A newspaper is pages, their text, a search and its articles: this one has a search.
    const fitted = fit({
      needs: ["newspaper"],
      structures: [read("content-search/manifest.json")],
    });
    if (!fitted.ok || isViewer(fitted.layout)) throw new Error("no parts");
    expect(fitted.unmet).toBeUndefined();
    expect(JSON.stringify(fitted.layout)).toContain('{"part":"Search"}');
  });

  it("finds a resource's text where it has it", () => {
    const side = (structure: Structure) => {
      const fitted = fit({ needs: ["text"], structures: [structure] });
      if (!fitted.ok || isViewer(fitted.layout)) return fitted;
      return JSON.stringify(fitted.layout).match(
        /"(Transcript|Annotations|Search)"/,
      )?.[1];
    };
    expect(side(read("transcripts/manifest.json"))).toBe("Transcript");
    // A page's words and their translation, as a manuscript's are: Annotations lists them.
    const words = (language: string) => ({
      type: "Annotation",
      motivation: "supplementing",
      body: { type: "TextualBody", language, value: "…" },
      target: "https://example.org/canvas/1",
    });
    const manuscript = structureOf({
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
    })!;
    expect(side(manuscript)).toBe("Annotations");
    expect(side(read("content-search/manifest.json"))).toBe("Search");
    const none = fit({ needs: ["text"], structures: [made()] });
    if (!none.ok) throw new Error(none.says);
    expect(none.unmet).toEqual([
      {
        need: "text",
        says: "It has no text: no captions or transcript, no annotations of its words and no Content Search service.",
      },
    ]);
    // Side by side, each must have its text the same way.
    const mixed = fit({
      needs: ["text"],
      structures: [
        read("transcripts/manifest.json"),
        read("content-search/manifest.json"),
      ],
    });
    if (!mixed.ok) throw new Error(mixed.says);
    expect(mixed.unmet?.[0].says).toMatch(/another way/);
  });

  it("runs words to search for where the resource has a search, and says so where not", () => {
    const searched = fit({ structures: [PAGED], searchQuery: " tires " });
    if (!searched.ok || isViewer(searched.layout)) throw new Error("no parts");
    expect(searched.layout.root).toEqual({
      searchQuery: "tires",
      style: {
        display: "flex",
        flexDirection: "column",
        gap: "var(--clover-space-m)",
      },
    });
    const none = fit({
      structures: [read("tagging/manifest.json")],
      searchQuery: "plate",
    });
    if (!none.ok) throw new Error(none.says);
    expect(none.unmet).toEqual([
      { need: "searchQuery", says: "It has no Content Search service." },
    ]);
    expect(none.layout).toEqual({ viewer: { template: "Document" } });
  });

  it("opens the Panel on what was asked for, where the Panel is named", () => {
    const fitted = fit({ needs: ["Panel", "tags"], structures: [PAGED] });
    if (!fitted.ok || isViewer(fitted.layout)) throw new Error("no parts");
    expect(JSON.stringify(fitted.layout)).toContain(
      '{"part":"Panel","props":{"value":"annotations"}}',
    );
    const alone = fit({ needs: ["Panel"], structures: [PAGED] });
    if (!alone.ok) throw new Error(alone.says);
    expect(JSON.stringify(alone.layout)).toContain('{"part":"Panel"}');
  });

  it("says a Panel opens on Search where its layout runs a search, whatever section it names", () => {
    const PANEL =
      '{"part":"Panel","props":{"sections":["annotations","search"],"value":"annotations"}}';
    // Tags asked for, and words to search for: the Panel names the first asked for, and
    // the search opens it on Search, in React and as an element alike.
    const fitted = fit({
      needs: ["tags"],
      structures: [PAGED],
      searchQuery: "tires",
    });
    if (!fitted.ok || isViewer(fitted.layout)) throw new Error("no parts");
    expect(fitted.layout.root).toMatchObject({ searchQuery: "tires" });
    expect(JSON.stringify(fitted.layout)).toContain(PANEL);
    expect(fitted.notes).toContainEqual(
      "A Panel holds Annotations and Search, a section each, opened on Search by the layout's search: without one, on Annotations.",
    );
    // The Panel named: said where the layout is.
    const named = fit({
      needs: ["Panel", "tags"],
      structures: [PAGED],
      searchQuery: "tires",
    });
    expect(named.says).toContain(
      "beside the Panel, opened on Search by the layout's search,",
    );
    // A search asked for first is where the Panel opens, with words to search for or none.
    const first = fit({
      needs: ["search", "tags"],
      structures: [PAGED],
      searchQuery: "tires",
    });
    if (!first.ok) throw new Error(first.says);
    expect(first.notes).toContainEqual(
      "A Panel holds Search and Annotations, a section each, opened on Search.",
    );
    // No words to search for: nothing runs, so it opens on the first asked for.
    const none = fit({ needs: ["tags", "search"], structures: [PAGED] });
    if (!none.ok || isViewer(none.layout)) throw new Error("no parts");
    expect(none.layout.root).not.toHaveProperty("searchQuery");
    expect(JSON.stringify(none.layout)).toContain(PANEL);
    expect(none.notes).toContainEqual(
      "A Panel holds Annotations and Search, a section each, opened on Annotations.",
    );
    // Annotations given as the resource: the Manifest they are on is not read, so its
    // search opens the Panel only where it has one.
    const loose = fit({
      needs: ["annotations"],
      structures: [read("annotation-collection/collection.json")],
      searchQuery: "tires",
    });
    if (!loose.ok || isViewer(loose.layout)) throw new Error("no parts");
    expect(loose.layout.root).toMatchObject({ searchQuery: "tires" });
    expect(loose.notes).toContainEqual(
      "A Panel holds Annotations and Search, a section each, opened on Annotations, or on Search by the layout's search where the Manifest has a search service.",
    );
    expect(loose.says).toContain(
      "beside the Panel, opened on Annotations, or on Search by the layout's search where the Manifest has a search service,",
    );
  });

  it("says what it does not place, rather than leave it out quietly", () => {
    const fitted = fit({ needs: ["tags", "metadata"], structures: [PAGED] });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted.notes).toContainEqual(
      '"metadata" is not placed: it is Metadata. Give a layout of your own with it, or name the Viewer, whose Default template shows most of what a resource has.',
    );
    // Resources side by side are what "side by side" asks for.
    const compared = fit({
      needs: ["side by side"],
      structures: [PAGED, PAGED],
    });
    if (!compared.ok) throw new Error(compared.says);
    expect(compared.notes).toEqual([]);
  });

  it("reads a long paged resource as a book, and presents a short one in Document too", () => {
    const pages = (views: number) =>
      made({
        behavior: ["paged"],
        containers: { Canvas: views, Timeline: 0, Scene: 0 },
      });
    const long = fit({ needs: ["book"], structures: [pages(READ_FROM)] });
    const short = fit({ needs: ["book"], structures: [pages(READ_FROM - 1)] });
    if (!long.ok || !short.ok) throw new Error("not fitted");
    expect(long).toMatchObject({
      rule: "read",
      layout: { viewer: { template: "Document" } },
    });
    expect(short).toMatchObject({
      rule: "look",
      says: expect.stringMatching(/^The Viewer in its Document template/),
      layout: { viewer: { template: "Document" } },
    });
  });

  it("presents a resource in Document where the Viewer is named alone, and opens a search it runs in Default", () => {
    const named = fit({ needs: ["Viewer"], structures: [PAGED] });
    expect(named).toMatchObject({
      ok: true,
      rule: "template",
      layout: { viewer: { template: "Document" } },
    });
    const searched = fit({
      needs: ["Viewer", "search"],
      structures: [PAGED],
      searchQuery: "tires",
    });
    expect(searched).toMatchObject({
      ok: true,
      rule: "template",
      says: expect.stringMatching(/^The Viewer in its Default template/),
      layout: { viewer: { props: { searchQuery: "tires" } } },
    });
    if (!searched.ok || !isViewer(searched.layout))
      throw new Error("no Viewer");
    expect(searched.layout.viewer.template).toBeUndefined();
    // A template named is that template, a search or none.
    expect(fit({ needs: ["Default"], structures: [PAGED] })).toMatchObject({
      ok: true,
      layout: { viewer: { template: "Default" } },
    });
  });

  it("compares two to four, or places in one, and says so otherwise", () => {
    const one = fit({ needs: ["compare"], structures: [PAGED] });
    if (!one.ok) throw new Error(one.says);
    expect(one.unmet?.[0].says).toMatch(/^Comparing is two to four resources/);
    const places = fit({ needs: ["compare"], structures: [PAGED], places: 2 });
    if (!places.ok) throw new Error(places.says);
    expect(places.unmet).toBeUndefined();
    const named = fit({
      needs: ["Document"],
      structures: [PAGED, PAGED, PAGED],
    });
    if (!named.ok) throw new Error(named.says);
    expect(named).toMatchObject({
      rule: "compare",
      layout: { viewer: { template: "Document" } },
    });
  });

  it("makes more than four one Collection, with a select where a part is asked for", () => {
    const five = Array.from({ length: 5 }, () => PAGED);
    const tags = fit({ needs: ["tags"], structures: five });
    if (!tags.ok || isViewer(tags.layout)) throw new Error("no parts");
    expect(tags).toMatchObject({ rule: "beside", gather: true });
    expect(tags.layout.parts.slice(0, 2)).toEqual([
      { part: "CollectionSelect" },
      { part: "Label", props: { as: "h2" } },
    ]);
    expect(holds(tags.layout, 1).ok).toBe(true);
    const named = fit({ needs: ["Viewer"], structures: five });
    if (!named.ok) throw new Error(named.says);
    expect(named).toMatchObject({
      rule: "template",
      gather: true,
      layout: { viewer: { template: "Document" } },
    });
    // Its members are Manifests and Collections, and so many at the most.
    const loose = fit({
      structures: [...five.slice(0, 4), read("standalone-canvas/canvas.json")],
    });
    expect(loose).toEqual({
      ok: false,
      says: "More than 4 are shown as one Collection, whose members are Manifests and Collections: resource 5 is a Canvas.",
    });
    const many = fit({
      structures: Array.from({ length: MOST_GATHERED + 1 }, () => PAGED),
    });
    expect(many.ok).toBe(false);
  });

  it("meets a need to listen with a recording, or a video's sound, and says what a resource has for a need it reads nothing in", () => {
    const sound = read("hindenburg/manifest.json");
    const footage = read("rudolf-hess-nuremberg/manifest.json");
    for (const [structure, need] of [
      [sound, "listen to the broadcast"],
      [sound, "hear his talk"],
      [footage, "listen to the speeches"],
    ] as const) {
      const fitted = fit({ needs: [need], structures: [structure] });
      if (!fitted.ok) throw new Error(fitted.says);
      expect(fitted.unmet, need).toBeUndefined();
    }
    // A picture has no sound to listen to, and says so.
    const still = fit({ needs: ["listen to the talk"], structures: [PAGED] });
    if (!still.ok) throw new Error(still.says);
    expect(still.unmet).toEqual([
      { need: "listen to the talk", says: "It has no sound." },
    ]);
    // A need of several words nothing is read in: what the resource has, by name.
    const unread = fit({
      needs: ["a quiet corner for the curious"],
      structures: [sound],
    });
    if (!unread.ok) throw new Error(unread.says);
    expect(unread.unknown?.[0].says).toMatch(
      /^No capability matches these words\. The resource has .*\baudio\b.*: ask for any of them by name, or with no needs for everything Clover handles\.$/,
    );
    const both = fit({
      needs: ["a quiet corner for the curious"],
      structures: [sound, footage],
    });
    if (!both.ok) throw new Error(both.says);
    expect(both.unknown?.[0].says).toMatch(/ Every resource has /);
  });

  it("refuses needs it cannot read, and says what it might have meant", () => {
    expect(fit({ needs: "tags", structures: [PAGED] })).toEqual({
      ok: false,
      says: 'Needs are a list of words: ["3d", "captions", "metadata"].',
    });
    expect(fit({ structures: [] }).ok).toBe(false);
    const fitted = fit({ needs: ["annotatoins"], structures: [PAGED] });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted.unknown).toEqual([
      {
        need: "annotatoins",
        says: 'Clover has nothing by that name. Did you mean "annotations"? Ask with no needs for everything it handles.',
      },
    ]);
  });

  it("boxes what is under each Body side by side, so the resources stay level", () => {
    const fitted = fit({ needs: ["tags"], structures: [PAGED, PAGED] });
    if (!fitted.ok || isViewer(fitted.layout)) throw new Error("no parts");
    expect(fitted.layout.parts.at(-1)).toEqual({
      element: "div",
      props: { style: { maxHeight: BOX_MOST, overflowY: "auto" } },
      children: [{ part: "Annotations" }],
    });
  });
});

describe("fit, of annotations given as the resource", () => {
  const TURNER = read("/annotations/james-turner.json");
  const LINES = read("annotation-collection/collection.json");
  const SANBORN = read("sanborn/annotation-page.json");

  /** Annotations made for a test, each a target as given. */
  const annotated = (type: string, targets: unknown[]) =>
    structureOf({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      type,
      ...(type === "Annotation"
        ? { motivation: "commenting", target: targets[0] }
        : {
            items: targets.map((target) => ({
              type: "Annotation",
              motivation: "commenting",
              target,
            })),
          }),
    })!;

  it("says where they open, in its own words", () => {
    const across = fit({ needs: ["annotations"], structures: [TURNER] });
    if (!across.ok) throw new Error(across.says);
    expect(across.says).toMatch(
      /^The Viewer in its Gallery template \(.+\), a cell for each annotation, each opening in its Manifest: it has 15 annotations \(tagging\) on 12 views of 12 Manifests\.$/,
    );
    const one = fit({ needs: ["annotations"], structures: [LINES] });
    if (!one.ok) throw new Error(one.says);
    expect(one.says).toBe(
      "Its Label over the Body beside Annotations, with Items as a pager under the Body: the Root opens the Manifest they are on, at the first one's view, and it has 6 annotations of 569 (tagging), read from its first page, on 1 view of 1 Manifest.",
    );
  });

  it("lays georeferences over one map, whatever else is asked of them", () => {
    for (const structure of [SANBORN, read("sanborn/annotation.json")]) {
      const fitted = fit({ needs: ["annotations"], structures: [structure] });
      if (!fitted.ok) throw new Error(fitted.says);
      expect(fitted).toMatchObject({
        rule: "map",
        layout: { root: false, parts: [{ part: "Map" }] },
      });
      // The Map shows the georeferences: nothing asked is left out.
      expect(fitted.notes).toEqual([]);
      expect(fitted.unmet).toBeUndefined();
    }
  });

  it("puts what else is asked of the Manifest they are on in a Panel, said not to be known", () => {
    const fitted = fit({
      needs: ["annotations", "search"],
      structures: [LINES],
    });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted.rule).toBe("beside");
    expect(JSON.stringify(fitted.layout)).toContain(
      '{"part":"Panel","props":{"sections":["annotations","search"],"value":"annotations"}}',
    );
    expect(fitted.unmet).toBeUndefined();
    expect(fitted.notes).toContain(
      'The Manifest its annotations are on is read only as it opens, so "search" is not known to be met here: Clover shows what it has as it opens.',
    );
  });

  it("browses annotations on several Manifests, as a Collection is browsed", () => {
    const fitted = fit({ needs: ["browse"], structures: [TURNER] });
    expect(fitted).toMatchObject({
      ok: true,
      rule: "browse",
      layout: { viewer: { template: "Gallery" } },
    });
    if (fitted.ok) expect(fitted.unmet).toBeUndefined();
  });

  it("opens one annotation at what it targets, and refuses a page that names no Manifest", () => {
    const canvas = "https://example.org/iiif/canvas/1";
    expect(
      fit({ structures: [annotated("Annotation", [canvas])] }),
    ).toMatchObject({ ok: true, rule: "look", layout: { viewer: {} } });
    expect(
      fit({ structures: [annotated("AnnotationPage", [canvas])] }),
    ).toEqual({
      ok: false,
      says: "Its annotations name no Manifest, and Clover opens annotations in the Manifest each one's target is `partOf`: give each target a `partOf` naming its Manifest.",
    });
  });

  it("opens a collection whose first page was not read in the Viewer", () => {
    const fitted = fit({
      needs: ["annotations"],
      structures: [
        structureOf(
          JSON.parse(
            readFileSync(
              "public/mocks/sanborn/annotation-collection.json",
              "utf8",
            ),
          ),
        )!,
      ],
    });
    expect(fitted).toMatchObject({
      ok: true,
      rule: "look",
      layout: { viewer: {} },
    });
  });

  it("gathers only Manifests and Collections, and says what else one is", () => {
    expect(fit({ structures: [TURNER, PAGED, PAGED, PAGED, PAGED] })).toEqual({
      ok: false,
      says: "More than 4 are shown as one Collection, whose members are Manifests and Collections: resource 1 is an AnnotationPage.",
    });
  });
});

describe("fit, of an image given by its info.json", () => {
  const image = structureOf({
    "@context": "http://iiif.io/api/image/3/context.json",
    id: "https://example.org/iiif/wave",
    type: "ImageService3",
    profile: "level2",
    width: 4000,
    height: 3000,
  })!;

  it("presents it, and says what is asked of it that no image has", () => {
    expect(fit({ needs: ["zoom"], structures: [image] })).toMatchObject({
      ok: true,
      rule: "look",
      layout: { viewer: { template: "Document" } },
    });
    expect(fit({ needs: ["annotations"], structures: [image] })).toMatchObject({
      ok: true,
      layout: { viewer: { template: "Document" } },
      unmet: [{ need: "annotations", says: "It has no annotations." }],
    });
  });

  it("compares it with others, saying that nothing titles it", () => {
    const fitted = fit({ needs: ["compare"], structures: [image, PAGED] });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted.rule).toBe("compare");
    expect(fitted.notes).toContainEqual(
      "An image's `info.json` has no label, so nothing titles it: to title one, give it in a Manifest of its own, with a label, as JSON.",
    );
    // More than four are members of a Collection, which an image is not.
    expect(fit({ structures: Array.from({ length: 5 }, () => image) })).toEqual(
      {
        ok: false,
        says: "More than 4 are shown as one Collection, whose members are Manifests and Collections: resource 1 is an ImageService3.",
      },
    );
  });
});

describe("fit, of a Collection", () => {
  const COOKBOOK = read("cookbook/collection.json");

  it("browses it in the Gallery, saying a member's needs are not known here", () => {
    const fitted = fit({
      needs: ["search", "video", "table of contents"],
      structures: [COOKBOOK],
    });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted).toMatchObject({
      rule: "browse",
      layout: { viewer: { template: "Gallery" } },
    });
    expect(fitted.says).toMatch(/64 Manifests and 4 Collections as members\.$/);
    expect(fitted.unmet).toBeUndefined();
    expect(fitted.notes).toEqual([
      'Its members are read only as each is opened, so "search", "video" and "table of contents" are not known to be met here: Clover shows what each has as it opens.',
    ]);
  });

  it("is fitted by what it has beside others, never by its members", () => {
    const fitted = fit({
      needs: ["annotations"],
      structures: [COOKBOOK, PAGED],
    });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted.rule).toBe("compare");
    expect(fitted.unmet).toEqual([
      { need: "annotations", says: "Not every resource has annotations." },
    ]);
  });
});

describe("gatheredOf and collectionOf", () => {
  it("makes a member of a resource's address, its label and its thumbnail", () => {
    expect(
      gatheredOf(
        {
          label: { en: ["A catalog"], fr: ["Un catalogue"] },
          thumbnail: [
            {
              id: "https://example.org/thumb.jpg",
              type: "Image",
              format: "image/jpeg",
            },
          ],
        },
        "https://example.org/manifest.json",
        "Manifest",
      ),
    ).toEqual({
      id: "https://example.org/manifest.json",
      type: "Manifest",
      label: { en: ["A catalog"], fr: ["Un catalogue"] },
      thumbnail: [
        {
          id: "https://example.org/thumb.jpg",
          type: "Image",
          format: "image/jpeg",
        },
      ],
    });
  });

  it("reads Presentation 2's labels and thumbnails, and bounds what it keeps", () => {
    expect(
      gatheredOf(
        {
          label: [{ "@value": "Ein Katalog", "@language": "de" }, "A catalog"],
          thumbnail: "https://example.org/thumb.jpg",
        },
        "https://example.org/2.json",
        "Collection",
      ),
    ).toEqual({
      id: "https://example.org/2.json",
      type: "Collection",
      label: { de: ["Ein Katalog"], none: ["A catalog"] },
      thumbnail: [{ id: "https://example.org/thumb.jpg", type: "Image" }],
    });
    const long = gatheredOf(
      { label: { en: ["x".repeat(900)] }, thumbnail: "javascript:alert(1)" },
      "https://example.org/3.json",
      "Manifest",
    );
    expect(long?.label.en[0]).toHaveLength(500);
    expect(long?.thumbnail).toBeUndefined();
    // No label: its address, so the select names it.
    expect(
      gatheredOf({}, "https://example.org/4.json", "Manifest")?.label,
    ).toEqual({ none: ["https://example.org/4.json"] });
    expect(gatheredOf({}, "https://example.org/c.json", "Canvas")).toBe(
      undefined,
    );
  });

  it("makes a Collection of them, as Presentation 3 writes one", () => {
    const member = gatheredOf({}, "https://example.org/1.json", "Manifest")!;
    expect(
      collectionOf([member], { id: "urn:example:made", label: "Made" }),
    ).toEqual({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "urn:example:made",
      type: "Collection",
      label: { en: ["Made"] },
      items: [member],
    });
  });
});
