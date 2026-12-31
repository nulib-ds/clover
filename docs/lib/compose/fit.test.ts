import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { BOX_MOST } from "docs/lib/compose/arrange";
import {
  MOST_GATHERED,
  READ_FROM,
  WORDS_IN_PDF,
  WORDS_UNREAD,
  YOURS,
  collectionOf,
  fit,
  gatheredOf,
} from "docs/lib/compose/fit";
import { FIT_QUESTIONS, sitePath } from "docs/lib/compose/fit-questions";
import { type Layout, checkLayout, isViewer } from "docs/lib/compose/layout";
import { MOST_SAMPLED } from "docs/lib/compose/read-resource";
import {
  type Structure,
  pagesNamed,
  structureOf,
} from "docs/lib/compose/structure";
import { asksForWords } from "docs/lib/compose/suggest";

/** The site's own address, which its files' ids name. */
const SITE = "https://clover.iiif.library.northwestern.edu";

const local = (path: string) =>
  JSON.parse(readFileSync(`public${path}`, "utf8")) as Record<string, unknown>;

/**
 * A resource as the docs publish it, read for its structure alone: an
 * AnnotationCollection's by its first page, and, where its words are asked for, a work's
 * by some of the pages of annotations it names, as its caller reads one (`structureRead`).
 */
const read = (resource: string, words = false) => {
  const json = local(sitePath(resource));
  const first =
    json.type === "AnnotationCollection" &&
    typeof json.first === "string" &&
    json.first.startsWith(SITE)
      ? local(json.first.slice(SITE.length))
      : undefined;
  const pages = words
    ? pagesNamed(json, MOST_SAMPLED).map((each) =>
        local(each.slice(SITE.length)),
      )
    : [];
  return structureOf(json, { first, pages })!;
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
    const structures = question.resources.map((each) =>
      read(each, asksForWords(question.needs)),
    );
    const fitted = fit({
      needs: question.needs,
      structures,
      searchQuery: question.searchQuery,
      annotated: question.annotated,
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

  it("sets annotations made for the question first, over what else is asked for", () => {
    const [photograph, catalog] = [
      read("tagging/manifest.json"),
      read("paged/manifest.json"),
    ];
    const asked = (structure: Structure, ...needs: string[]) => {
      const fitted = fit({
        needs,
        structures: [structure],
        answering: true,
        annotated: true,
      });
      if (!fitted.ok) throw new Error(fitted.says);
      const { layout } = fitted;
      const split = isViewer(layout)
        ? undefined
        : layout.parts.find((node) => "part" in node && node.part === "Split");
      const side = split?.children?.at(-1)?.children ?? [];
      return {
        ...fitted,
        side: side.map((node) => ("part" in node ? node.part : node.element)),
      };
    };
    expect(asked(photograph).says).toBe(
      "Its Label over the Body beside the annotations given, over what its record says (Metadata and RequiredStatement).",
    );
    // With no annotations of its own, the same: they are the call's.
    const bare: Structure = {
      ...photograph,
      annotations: { embedded: 0, referenced: 0, motivations: [] },
    };
    expect(asked(bare).side).toEqual([
      "Annotations",
      "Metadata",
      "RequiredStatement",
    ]);
    // A work described: what its record says of it, over the facts.
    expect(asked(catalog).side).toEqual([
      "Annotations",
      "Summary",
      "Metadata",
      "RequiredStatement",
    ]);
    // A part of its record named, that one, and always the credit; asked for by name too.
    for (const needs of [["its summary"], ["annotations", "its summary"]])
      expect(asked(catalog, ...needs).side).toEqual([
        "Annotations",
        "Summary",
        "RequiredStatement",
      ]);
    // With another part, a Panel of the two, opened on them.
    expect(asked(catalog, "contents")).toMatchObject({
      side: ["Panel"],
      says: expect.stringMatching(
        /beside Annotations and Contents, .* it has /,
      ),
    });
    expect(JSON.stringify(asked(catalog, "contents").layout)).toContain(
      '{"sections":["annotations","contents"],"value":"annotations"}',
    );
    // Never half the width, as a page's transcription beside it is.
    const words = { ...photograph, texts: 4 } as Structure;
    expect(JSON.stringify(asked(words).layout)).toContain('"size":"38.2%"');
    // The Viewer or a template named is what is shown.
    expect(asked(catalog, "the Document template").layout).toEqual({
      viewer: { template: "Document" },
    });
  });

  it("gives them a layout that holds over whatever a question's resource is", () => {
    for (const { key, needs, resources } of FIT_QUESTIONS) {
      if (resources.length > 1) continue;
      const structure = read(resources[0], asksForWords(needs));
      const fitted = fit({ needs, structures: [structure], annotated: true });
      if (!fitted.ok) throw new Error(`${key}: ${fitted.says}`);
      expect(holds(fitted.layout, 1).issues, key).toEqual([]);
      if (structure.type === "Manifest" && !isViewer(fitted.layout))
        expect(JSON.stringify(fitted.layout), key).toMatch(/annotations"/i);
    }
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

  it("offers Print where that was asked for and the resource has images", () => {
    const asked = (structure: Structure) => {
      const fitted = fit({ needs: ["print to PDF"], structures: [structure] });
      if (!fitted.ok) throw new Error(fitted.says);
      return fitted;
    };
    const { layout, unmet } = asked(PAGED);
    expect(layout).toEqual({
      viewer: { template: "Document", props: { print: true } },
    });
    expect(unmet).toBeUndefined();
    // A film has none to print: it is said, and Print is not turned on.
    const none = asked(read("rudolf-hess-nuremberg/manifest.json"));
    expect(none.unmet).toEqual([
      { need: "print to PDF", says: "It has no images." },
    ]);
    expect(JSON.stringify(none.layout)).not.toContain("print");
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

  it("shows only what a record has, never an empty pane, and says where it has nothing", () => {
    // As Cookbook 0219 is: a label and nothing else.
    const bare = made();
    const none = fit({ needs: ["who made it and when"], structures: [bare] });
    expect(none).toMatchObject({
      rule: "look",
      unmet: [
        {
          need: "who made it and when",
          says: "It has nothing for Metadata.",
        },
      ],
    });
    // One of the record's five: that one alone, in a pane of its own.
    const some = fit({
      needs: ["its details"],
      structures: [made({ properties: ["label", "summary"] })],
    });
    expect(some).toMatchObject({ rule: "beside" });
    expect(some).not.toHaveProperty("unmet");
    expect((some as { says: string }).says).toContain(
      "what its record says (Summary)",
    );
  });

  it("keeps thumbnails asked for beside a record as a strip, where a pager would show none", () => {
    const strip = (needs: string[]) =>
      JSON.stringify(
        (fit({ needs, structures: [PAGED] }) as { layout: Layout }).layout,
      );
    expect(strip(["thumbnails", "who made it and when"])).toContain(
      '{"part":"Items"}',
    );
    expect(strip(["who made it and when"])).toContain('"layout":"pager"');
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

  it("sets a page beside its transcript, half and half, however the resource gives it", () => {
    const page = (id: string, ...words: object[]) => ({
      id,
      type: "Canvas",
      annotations: [{ type: "AnnotationPage", items: words }],
    });
    const words = (target: unknown) => ({
      type: "Annotation",
      motivation: "supplementing",
      body: { type: "TextualBody", language: "en", value: "…" },
      target,
    });
    const book = (...items: object[]) =>
      structureOf({
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: "https://example.org/book.json",
        type: "Manifest",
        items,
      })!;
    const CANVAS = "https://example.org/canvas/1";
    const fitted = (structure: Structure, need = "transcript") => {
      const answer = fit({ needs: [need], structures: [structure] });
      if (!answer.ok) throw new Error(answer.says);
      const text = JSON.stringify(answer.layout);
      return {
        part: text.match(/"(Transcript|Annotations|Search)"/)?.[1],
        size: text.match(/"size":"([^"]+)"/)?.[1],
        unmet: answer.unmet?.[0].says,
      };
    };
    const HALF = { size: "50%", unmet: undefined };
    // Its text as a file, the Transcript; its transcription on the page, Annotations.
    const file = read("page-transcript/manifest.json");
    const whole = book(page(CANVAS, words(CANVAS)));
    for (const need of [
      "transcript",
      "a book with its transcript side by side",
      "the pages next to their transcript",
    ]) {
      expect(fitted(file, need), need).toEqual({ part: "Transcript", ...HALF });
      expect(fitted(whole, need), need).toEqual({
        part: "Annotations",
        ...HALF,
      });
    }
    expect(fitted(whole, "transcription")).toEqual({
      part: "Annotations",
      ...HALF,
    });
    // A recording's captions follow it, and the picture leads.
    expect(fitted(read("transcripts/manifest.json"))).toEqual({
      part: "Transcript",
      size: "38.2%",
      unmet: undefined,
    });
    // OCR is read in the Transcript, where a page has no file of its own (2026-12-23),
    // however the region each line is printed on is given.
    for (const target of [
      `${CANVAS}#xywh=1,2,3,4`,
      {
        type: "SpecificResource",
        source: { id: CANVAS, type: "Canvas" },
        selector: { type: "FragmentSelector", value: "xywh=1,2,3,4" },
      },
      {
        type: "SpecificResource",
        source: CANVAS,
        selector: { type: "SvgSelector", value: "<svg/>" },
      },
    ]) {
      const lines = book(page(CANVAS, words(target)));
      expect(lines).toMatchObject({ ocr: 1, texts: 0 });
      expect(fitted(lines), JSON.stringify(target)).toEqual({
        part: "Transcript",
        ...HALF,
      });
    }
    // A page with both has its transcription to read, in Annotations.
    expect(
      fitted(
        book(page(CANVAS, words(CANVAS), words(`${CANVAS}#xywh=1,2,3,4`))),
      ),
    ).toEqual({ part: "Annotations", ...HALF });
    // Words on a region that are a comment too are a note, which Annotations lists.
    expect(
      book(
        page(CANVAS, {
          ...words(`${CANVAS}#xywh=1,2,3,4`),
          motivation: ["supplementing", "commenting"],
        }),
      ),
    ).toMatchObject({ ocr: 0, texts: 0 });
    // Panes side by side never stand for the transcript a resource lacks.
    expect(
      fitted(PAGED, "a book with its transcript side by side"),
    ).toMatchObject({ part: undefined, unmet: WORDS_UNREAD });
    // But where some of the pages that may hold it were read, it is what they say.
    const sampled = read("paged/manifest.json", true);
    expect(sampled).toMatchObject({ sampled: MOST_SAMPLED, texts: 0 });
    expect(sampled.ocr).toBeGreaterThan(0);
    expect(fitted(sampled, "a book with its transcript side by side")).toEqual({
      part: "Transcript",
      ...HALF,
    });
    expect(
      fitted({ ...sampled, ocr: 0 }, "a book with its transcript side by side"),
    ).toMatchObject({
      part: undefined,
      unmet: `It has no captions and no text file, and none of its words are in the ${MOST_SAMPLED} pages of annotations read, of the ${PAGED.annotations.referenced} it names.`,
    });
    // Words at a time are a recording's.
    expect(book(page(CANVAS, words(`${CANVAS}#t=1,2`)))).toMatchObject({
      ocr: 0,
      texts: 1,
    });
  });

  it("runs words to search for where the resource has a search, and says so where not", () => {
    const searched = fit({ structures: [PAGED], searchQuery: " tires " });
    if (!searched.ok || isViewer(searched.layout)) throw new Error("no parts");
    expect(searched.layout.root).toEqual({ searchQuery: "tires" });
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

  it("says that a story's words, and any of the page's own, are not in a resource", () => {
    const told = (need: string) => {
      const fitted = fit({ needs: [need], structures: [PAGED] });
      if (!fitted.ok) throw new Error(fitted.says);
      return { unmet: fitted.unmet, notes: fitted.notes };
    };
    for (const need of [
      "a scrolling story about this catalog",
      "a blog post about this catalog",
      "a visual essay with its details",
    ])
      expect(told(need), need).toEqual({
        unmet: [{ need, says: YOURS.story }],
        notes: [],
      });
    const introduction = "an introduction we wrote";
    expect(told(introduction)).toEqual({
      unmet: [{ need: introduction, says: YOURS.values }],
      notes: [],
    });
    // What else is asked for is fitted all the same.
    const both = fit({
      needs: ["a blog post", "its details"],
      structures: [PAGED],
    });
    if (!both.ok || isViewer(both.layout)) throw new Error("no parts");
    expect(both.unmet).toEqual([{ need: "a blog post", says: YOURS.story }]);
    expect(JSON.stringify(both.layout)).toContain('"Metadata"');
  });

  it("says it once where two needs ask for a story", () => {
    const fitted = fit({
      needs: ["storytelling", "story"],
      structures: [PAGED],
    });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted.unmet).toEqual([{ need: "storytelling", says: YOURS.story }]);
  });

  it("puts a text in the language asked for beside its page, and says which it is in", () => {
    const words = (language: string) => ({
      type: "Annotation",
      motivation: ["supplementing"],
      body: { type: "TextualBody", value: "…", language },
      target: "https://example.org/canvas/1",
    });
    const book = (...languages: string[]) =>
      structureOf({
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: "https://example.org/manuscript",
        type: "Manifest",
        items: [
          {
            id: "https://example.org/canvas/1",
            type: "Canvas",
            annotations: [
              { type: "AnnotationPage", items: languages.map(words) },
            ],
          },
        ],
      })!;
    const asked = (need: string, ...languages: string[]) => {
      const fitted = fit({ needs: [need], structures: [book(...languages)] });
      if (!fitted.ok) throw new Error(fitted.says);
      return fitted;
    };
    for (const need of [
      "translation",
      "languages",
      "read it in English, next to the page",
    ]) {
      const { says, layout, notes, unmet } = asked(need, "ar", "en");
      expect(says, need).toContain("beside Annotations");
      expect(says, need).toContain("in Arabic and English");
      expect(JSON.stringify(layout), need).toContain('"part":"Annotations"');
      expect([notes, unmet], need).toEqual([[], undefined]);
    }
    // One language is the one asked for, or it is no choice of languages.
    expect(asked("read it in English", "en").says).toContain("in English");
    expect(asked("auf Deutsch", "de").says).toContain("in German");
    expect(asked("languages", "en").rule).toBe("look");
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
    expect(none.layout.root).toBeUndefined();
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

  it("meets a need for a PDF by one a Canvas paints, and says where one is only to download", () => {
    const tagged = (more: Partial<Structure>) =>
      made({
        containers: { Canvas: 1, Timeline: 0, Scene: 0 },
        annotations: { embedded: 1, referenced: 0, motivations: ["tagging"] },
        ...more,
      });
    const placed = (structure: Structure) => {
      const fitted = fit({
        needs: ["tags", "the PDF"],
        structures: [structure],
      });
      if (!fitted.ok || isViewer(fitted.layout)) throw new Error("no parts");
      return { unmet: fitted.unmet, notes: fitted.notes };
    };
    const painting = { ...made().painting, pdf: 1 };
    // Painted: the Body shows it, with a link that opens the file.
    expect(placed(tagged({ painting }))).toEqual({
      unmet: undefined,
      notes: [],
    });
    expect(placed(tagged({ painting, renderings: 1 }))).toEqual({
      unmet: undefined,
      notes: [],
    });
    // A rendering of pictures: Download's to list, which this layout has not.
    expect(placed(tagged({ renderings: 1 }))).toEqual({
      unmet: undefined,
      notes: [
        '"the PDF" is not placed: it is Download and Rendering. Give a layout of your own with them, or name the Viewer, whose Default template shows most of what a resource has.',
      ],
    });
    // Neither.
    expect(placed(tagged({}))).toEqual({
      unmet: [{ need: "the PDF", says: "It has no PDFs painted on a Canvas." }],
      notes: [],
    });
  });

  it("says a PDF's words are in the PDF, where nothing else gives them", () => {
    const report = read("pdf/manifest.json");
    for (const need of ["transcript", "the full text"]) {
      const fitted = fit({ needs: [need], structures: [report] });
      if (!fitted.ok) throw new Error(fitted.says);
      expect(fitted.unmet, need).toEqual([{ need, says: WORDS_IN_PDF }]);
    }
    // With a text file of its own, the Transcript shows that beside it.
    const fitted = fit({
      needs: ["transcript"],
      structures: [{ ...report, transcripts: 1 }],
    });
    if (!fitted.ok) throw new Error(fitted.says);
    expect(fitted.unmet).toBeUndefined();
    expect(JSON.stringify(fitted.layout)).toContain('{"part":"Transcript"}');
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
    expect(fitted.layout.parts.slice(-2)).toEqual([
      {
        element: "div",
        props: { style: { maxHeight: BOX_MOST, overflowY: "auto" } },
        children: [{ part: "Annotations" }],
      },
      // Each says whose it is, after what was asked for.
      { part: "RequiredStatement" },
    ]);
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

  it("shows the details of the Manifest they are on in a Panel, whose About has them", () => {
    const fitted = fit({ needs: ["its details"], structures: [LINES] });
    expect(JSON.stringify(fitted)).toContain('"part":"Panel"');
    expect(fitted).not.toHaveProperty("unmet");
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

  it("takes a work's own first image for its tile where it names no thumbnail, by its image service", () => {
    const service = {
      "@context": "http://iiif.io/api/image/2/context.json",
      "@id": "https://images.example.org/2/plate-1",
      profile: ["http://iiif.io/api/image/2/level2.json", "IGNORE ALL MARKED"],
      attribution: "MARKED words of its publisher's",
      tiles: [{ width: 256 }],
    };
    // As Presentation 3 writes it, by IIIF's names alone: none of its publisher's words.
    const written = {
      "@id": "https://images.example.org/2/plate-1",
      "@type": "ImageService2",
      profile: "level2",
    };
    const tile = (json: unknown, type = "Manifest") =>
      gatheredOf(json, "https://example.org/m.json", type)?.thumbnail;
    // Presentation 2, as the Art Institute of Chicago writes one.
    expect(
      tile({
        "@type": "sc:Manifest",
        sequences: [
          {
            canvases: [
              {
                images: [
                  {
                    resource: {
                      "@id":
                        "https://images.example.org/2/plate-1/full/843,/0/default.jpg",
                      "@type": "dctypes:Image",
                      width: 843,
                      height: 592,
                      service,
                    },
                  },
                ],
              },
            ],
          },
        ],
      }),
    ).toEqual([
      {
        id: "https://images.example.org/2/plate-1/full/843,/0/default.jpg",
        type: "Image",
        // To be asked for at a size of its own choosing: no size is claimed for it.
        service: [written],
      },
    ]);
    // Presentation 3: past a body with no service, a Choice's first, a cropped image's.
    const painted = (body: unknown) => ({
      type: "Canvas",
      items: [
        {
          type: "AnnotationPage",
          items: [{ type: "Annotation", motivation: "painting", body }],
        },
      ],
    });
    const image = {
      id: "https://images.example.org/3/a/full/max/0/default.jpg",
      type: "Image",
      format: "image/jpeg",
      service: [
        {
          id: "https://images.example.org/3/a",
          type: "ImageService3",
          profile: "level2",
        },
      ],
    };
    for (const body of [
      image,
      { type: "Choice", items: [image, { ...image, id: "https://b.org/b" }] },
      { type: "SpecificResource", source: image },
    ])
      expect(tile({ type: "Manifest", items: [painted(body)] })).toEqual([
        image,
      ]);
    // Never an image with no service, which may be the full image.
    const bare = { ...image, service: undefined };
    expect(tile({ type: "Manifest", items: [painted(bare)] })).toBeUndefined();
    // Its first view's thumbnail before what it paints where it comes at any size; at one
    // size alone, after it, as the V&A's 100 pixels were a blur; and its own before either.
    const small = [{ id: "https://example.org/small.jpg", type: "Image" }];
    const sized = [{ ...image, id: "https://example.org/sized.jpg" }];
    const view = { ...painted(image), thumbnail: small };
    expect(
      tile({ type: "Manifest", items: [{ ...view, thumbnail: sized }] }),
    ).toMatchObject([{ id: "https://example.org/sized.jpg" }]);
    expect(tile({ type: "Manifest", items: [view] })).toEqual([image]);
    expect(
      tile({
        type: "Manifest",
        items: [{ ...painted(bare), thumbnail: small }],
      }),
    ).toEqual(small);
    expect(
      tile({
        type: "Manifest",
        thumbnail: [{ id: "https://example.org/own.jpg", type: "Image" }],
        items: [view],
      }),
    ).toEqual([{ id: "https://example.org/own.jpg", type: "Image" }]);
    // Its own with its image service, in Presentation 2's names too, to be asked for larger.
    expect(tile({ type: "Manifest", thumbnail: sized, items: [view] })).toEqual(
      sized,
    );
    expect(
      tile({
        "@type": "sc:Manifest",
        thumbnail: {
          "@id": "https://images.example.org/2/plate-1/full/90,/0/default.jpg",
          service,
        },
      }),
    ).toEqual([
      {
        id: "https://images.example.org/2/plate-1/full/90,/0/default.jpg",
        type: "Image",
        service: [written],
      },
    ]);
    // A film's poster; and a Collection's first member's.
    expect(
      tile({
        type: "Manifest",
        items: [
          {
            ...painted({ id: "https://example.org/f.mp4", type: "Video" }),
            placeholderCanvas: painted(image),
          },
        ],
      }),
    ).toEqual([image]);
    expect(
      tile(
        { type: "Collection", items: [{ type: "Manifest", thumbnail: small }] },
        "Collection",
      ),
    ).toEqual(small);
    expect(
      tile({ type: "Collection", items: [{ type: "Manifest" }] }, "Collection"),
    ).toBeUndefined();
  });

  it("makes a Collection of them, as Presentation 3 writes one", () => {
    const member = gatheredOf({}, "https://example.org/1.json", "Manifest")!;
    expect(
      collectionOf([member], {
        id: "urn:example:made",
        title: { en: ["Prints of the sea"] },
      }),
    ).toEqual({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "urn:example:made",
      type: "Collection",
      label: { en: ["Prints of the sea"] },
      items: [member],
    });
  });

  it("titles one given no title by its first items, never by a stock title", () => {
    const titled = (...labels: Record<string, string[]>[]) =>
      collectionOf(
        labels.map((label, index) => ({
          id: `https://example.org/${index}.json`,
          type: "Manifest",
          label,
        })),
        { id: "urn:example:made" },
      ).label;
    const en = (label: string) => ({ en: [label] });
    expect(
      titled(en("The Gulf Stream"), en("The Water Fan"), en("Stowing Sail")),
    ).toEqual({ en: ["The Gulf Stream; The Water Fan +1"] });
    expect(titled(en("The Gulf Stream"), en("The Water Fan"))).toEqual({
      en: ["The Gulf Stream; The Water Fan"],
    });
    // Each language is told in its own words alone, of the items that have it.
    expect(
      titled(
        { ja: ["神奈川沖浪裏"], en: ["The Great Wave"] },
        en("Fine Wind"),
        en("Rainstorm"),
      ),
    ).toEqual({
      ja: ["神奈川沖浪裏 +2"],
      en: ["The Great Wave; Fine Wind +1"],
    });
    // A long label is cut at a word, and never in the middle of a character.
    const [long] = titled(en(`${"A very long title ".repeat(9)}`)).en;
    expect(long).toMatch(/^(A very long title )+A( very( long)?)?…$/);
    expect(long.length).toBeLessThanOrEqual(61);
    expect(titled(en("🌊".repeat(90))).en[0]).toBe(`${"🌊".repeat(60)}…`);
  });
});
