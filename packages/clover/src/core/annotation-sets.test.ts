import htmlJson from "../fixtures/iiif-cookbook/0019-html-in-annotations.json";
import imageJson from "../fixtures/iiif-cookbook/0377-image-in-annotation.json";
import captionsJson from "../fixtures/iiif-cookbook/0219-using-caption-file.json";
import simpleJson from "../fixtures/iiif-cookbook/simple-annotation.json";
import articlesJson from "../fixtures/iiif-cookbook/0025-newspaper-article-index.json";
import layersJson from "../fixtures/iiif-cookbook/0326-annotating-image-layer.json";
import placeJson from "../fixtures/iiif-cookbook/0139-geolocate-canvas-fragment.json";
import cssJson from "../fixtures/iiif-cookbook/0045-css.json";
import { p4 } from "../fixtures/presentation4";
import { loadAnnotationSets } from "./annotation-collection";
import {
  CONTENTS_SET_ID,
  paintsLayers,
  readPage,
  selectAnnotationCollection,
  selectAnnotationSets,
  selectDrawnSets,
  selectHiddenSets,
  selectListedSets,
  selectManifestSets,
  selectRegionText,
  selectUnlistedSets,
} from "./annotation-sets";
import { createClover } from "./clover";
import { imageLayers } from "./image-layers";
import type { Manifest } from "./presentation";
import { contentsSet } from "./range-regions";
import { SEARCH_SET_ID } from "./search-service";
import { buildContentState } from "./content-state";
import {
  decodeContentState,
  resolveContentState,
} from "./content-state-reader";

describe("annotation sets", () => {
  it("reads a Canvas's commenting annotations, with their language", () => {
    const [set] = selectManifestSets(p4(simpleJson));
    expect(set.entries).toHaveLength(1);
    expect(set.entries[0]).toMatchObject({
      canvasId: simpleJson.items[0].id,
      motivation: ["commenting"],
      bodies: [{ language: "de", format: "text/plain" }],
    });
  });

  it("keeps HTML bodies as published, and image bodies as images", () => {
    expect(
      selectManifestSets(p4(htmlJson))[0].entries[0].bodies[0],
    ).toMatchObject({
      format: "text/html",
      value: expect.stringContaining("<a href="),
    });
    const [entry] = selectManifestSets(p4(imageJson))[0].entries;
    expect(entry.bodies[0].image).toMatch(/fountain/);
    expect(entry.target.rect).toEqual({ x: 138, y: 550, w: 1477, h: 1710 });
  });

  // Cookbook 0045: each comment's words held by a SpecificResource, given a styleClass.
  it("reads the words a SpecificResource body holds, and where they point", () => {
    const [set] = selectManifestSets(p4(cssJson));
    expect(set.entries).toHaveLength(2);
    expect(set.entries[0].bodies).toEqual([
      expect.objectContaining({
        format: "text/html",
        language: "en",
        value: expect.stringContaining("Three of the four pursuits"),
      }),
    ]);
    expect(set.entries[0].target.rect).toEqual({
      x: 700,
      y: 1250,
      w: 1850,
      h: 1150,
    });
  });

  it("keeps an image body's label, else its annotation's, for its text alternative", () => {
    const page = (annotation: Record<string, unknown>) => ({
      items: [
        {
          id: "https://example.org/anno",
          type: "Annotation",
          motivation: ["commenting"],
          target: "https://example.org/canvas",
          ...annotation,
        },
      ],
    });
    const image = { id: "https://example.org/a.jpg", type: "Image" };
    const [own] = readPage(
      page({
        label: { en: ["The annotation"] },
        body: { ...image, label: { en: ["The image"] } },
      }),
      "set",
    );
    expect(own.bodies[0].label).toEqual({ en: ["The image"] });
    const [annotation] = readPage(
      page({ label: { en: ["The annotation"] }, body: image }),
      "set",
    );
    expect(annotation.bodies[0].label).toEqual({ en: ["The annotation"] });
    const [none] = readPage(page({ body: image }), "set");
    expect(none.bodies[0]).not.toHaveProperty("label");
  });

  it("leaves caption files to the media transcript", () => {
    expect(selectManifestSets(p4(captionsJson))).toEqual([]);
  });

  describe("a still Canvas's OCR", () => {
    // A page of each: OCR on an image (Cookbook 0068), and text supplementing a recording.
    const ocr = (canvas: string, motivation = "supplementing") => ({
      id: `${canvas}/ocr`,
      type: "AnnotationPage",
      items: [
        {
          id: `${canvas}/ocr#line-0`,
          type: "Annotation",
          motivation,
          body: {
            type: "TextualBody",
            value: "I. 54. Jahrgang",
            language: "de",
          },
          target: `${canvas}#xywh=0,376,399,53`,
        },
      ],
    });
    const manifest = p4({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/manifest",
      type: "Manifest",
      label: { none: ["OCR"] },
      items: [
        {
          id: "https://example.org/page",
          type: "Canvas",
          width: 1000,
          height: 1400,
          items: [],
          annotations: [ocr("https://example.org/page")],
        },
        {
          id: "https://example.org/note",
          type: "Canvas",
          width: 1000,
          height: 1400,
          items: [],
          annotations: [ocr("https://example.org/note", "commenting")],
        },
        {
          id: "https://example.org/recording",
          type: "Canvas",
          duration: 60,
          items: [],
          annotations: [ocr("https://example.org/recording")],
        },
      ],
    } as never);

    it("starts hidden, ready for a search, where a recording's and comments do not", () => {
      expect(selectHiddenSets(manifest, [], [], [])).toEqual([
        "https://example.org/page/ocr",
      ]);
    });

    it("is left out of the sets listed to read, where a recording's and comments stay", () => {
      expect(selectListedSets(manifest, []).map((set) => set.id)).toEqual([
        "https://example.org/note/ocr",
        "https://example.org/recording/ocr",
      ]);
    });

    it("is the Transcript's to show, by Canvas, where the list has a recording's and comments", () => {
      const text = selectRegionText(manifest, []);
      expect([...text.keys()]).toEqual(["https://example.org/page"]);
      expect(
        text.get("https://example.org/page")!.map((entry) => entry.id),
      ).toEqual(["https://example.org/page/ocr#line-0"]);
      // The same map while nothing changes.
      expect(selectRegionText(manifest, [])).toBe(text);
      expect(selectRegionText(null, []).size).toBe(0);
    });

    it("is never the Transcript's where its set is listed", () => {
      const page = (annotations: object[]) =>
        p4({
          "@context": "http://iiif.io/api/presentation/3/context.json",
          id: "https://example.org/one",
          type: "Manifest",
          label: { none: ["One"] },
          items: [
            {
              id: "https://example.org/page",
              type: "Canvas",
              width: 1000,
              height: 1400,
              items: [],
              annotations,
            },
          ],
        } as never);
      const [line] = ocr("https://example.org/page").items;
      const set = (id: string, ...items: object[]) => ({
        id: `https://example.org/${id}`,
        type: "AnnotationPage",
        items,
      });
      const sizeOf = (...annotations: object[]) =>
        selectRegionText(page(annotations), []).size;
      expect(sizeOf(set("words", line))).toBe(1);
      // A transcription of the whole page (Maktaba's), and OCR published with comments.
      expect(
        sizeOf(set("whole", { ...line, target: "https://example.org/page" })),
      ).toBe(0);
      expect(
        sizeOf(
          set("mixed", line, {
            ...line,
            id: "comment",
            motivation: "commenting",
          }),
        ),
      ).toBe(0);
    });

    it("is never offered by the Canvas's menu where a search reaches it, nor are a search's hits or the Ranges' regions, unless shown", () => {
      const page = "https://example.org/page/ocr";
      expect(selectUnlistedSets(manifest, [], [], [], true)).toEqual([
        SEARCH_SET_ID,
        CONTENTS_SET_ID,
        page,
      ]);
      // Shown by the host, the menu offers it, to hide again; hidden again, too.
      expect(selectUnlistedSets(manifest, [], [], [page], true)).toEqual([
        SEARCH_SET_ID,
        CONTENTS_SET_ID,
      ]);
      expect(selectUnlistedSets(manifest, [], [page], [], true)).toEqual([
        SEARCH_SET_ID,
        CONTENTS_SET_ID,
      ]);
    });

    it("is offered by the Canvas's menu, hidden still, where no search would reach it (Cookbook 0068)", () => {
      const page = "https://example.org/page/ocr";
      expect(selectUnlistedSets(manifest, [], [], [], false)).toEqual([
        SEARCH_SET_ID,
        CONTENTS_SET_ID,
      ]);
      expect(selectHiddenSets(manifest, [], [], [])).toEqual([page]);
      // Still left out of the Annotations list.
      expect(selectListedSets(manifest, []).map((set) => set.id)).not.toContain(
        page,
      );
    });

    it("shows when switched on, and hides again when switched off", () => {
      const clover = createClover();
      clover.store.set({ manifest });
      const hidden = () => {
        const state = clover.store.get();
        return selectHiddenSets(
          state.manifest,
          state.addedSets,
          state.hiddenSets,
          state.shownSets,
        );
      };
      clover.setSetVisible("https://example.org/page/ocr", true);
      expect(hidden()).toEqual([]);
      clover.setSetVisible("https://example.org/page/ocr", false);
      expect(hidden()).toEqual(["https://example.org/page/ocr"]);
    });

    it("shows a hidden set again when one of its annotations is chosen", () => {
      const clover = createClover();
      clover.store.set({ manifest });
      const hidden = () => {
        const state = clover.store.get();
        return selectHiddenSets(
          state.manifest,
          state.addedSets,
          state.hiddenSets,
          state.shownSets,
        );
      };
      const note = "https://example.org/note/ocr";
      clover.setSetVisible(note, false);
      expect(hidden()).toContain(note);
      const [entry] = selectAnnotationSets(manifest, []).find(
        (set) => set.id === note,
      )!.entries;
      clover.selectAnnotation(entry.id);
      expect(clover.store.get().annotationId).toBe(entry.id);
      expect(hidden()).not.toContain(note);
      // A set that starts hidden, too.
      const [line] = selectAnnotationSets(manifest, []).find(
        (set) => set.id === "https://example.org/page/ocr",
      )!.entries;
      clover.selectAnnotation(line.id);
      expect(hidden()).toEqual([]);
    });

    it("leaves caption files alone: they are never a set", () => {
      expect(selectHiddenSets(p4(captionsJson), [], [], [])).toEqual([]);
    });

    describe("with annotations shown by default off (`defaultAnnotationsShown`)", () => {
      const every = [
        "https://example.org/page/ocr",
        "https://example.org/note/ocr",
        "https://example.org/recording/ocr",
      ];

      it("starts every set hidden, each shown again by its toggle", () => {
        // The Ranges' regions too, read apart from the sets.
        expect(
          [...selectHiddenSets(manifest, [], [], [], true)].sort(),
        ).toEqual([...every, CONTENTS_SET_ID].sort());
        expect(
          selectHiddenSets(manifest, [], [], [CONTENTS_SET_ID], true),
        ).not.toContain(CONTENTS_SET_ID);
        const note = "https://example.org/note/ocr";
        expect(selectHiddenSets(manifest, [], [], [note], true)).not.toContain(
          note,
        );
      });

      it("keeps the same array for each way of asking, asked in turn", () => {
        // The store's arrays, the same until a set is switched.
        const added: never[] = [];
        const none: string[] = [];
        const all = selectHiddenSets(manifest, added, none, none, true);
        const ocr = selectHiddenSets(manifest, added, none, none);
        expect(selectHiddenSets(manifest, added, none, none, true)).toBe(all);
        expect(selectHiddenSets(manifest, added, none, none)).toBe(ocr);
      });

      it("still shows a search's results and a content state's own annotation", () => {
        const added = [
          { id: SEARCH_SET_ID, source: "search", entries: [] },
          {
            id: "https://example.org/note#content-state",
            source: "added",
            entries: [],
          },
        ] as never;
        const hidden = selectHiddenSets(manifest, added, [], [], true);
        expect(hidden).not.toContain(SEARCH_SET_ID);
        expect(hidden).not.toContain("https://example.org/note#content-state");
      });

      it("follows the Root through its Clover, and a set chosen shows again", () => {
        const clover = createClover();
        clover.store.set({ manifest });
        clover.setAnnotationsShown(false);
        const hidden = () => {
          const state = clover.store.get();
          return selectHiddenSets(
            state.manifest,
            state.addedSets,
            state.hiddenSets,
            state.shownSets,
            !state.annotationsShown,
          );
        };
        const note = "https://example.org/note/ocr";
        expect(hidden()).toContain(note);
        const [entry] = selectAnnotationSets(manifest, []).find(
          (set) => set.id === note,
        )!.entries;
        clover.selectAnnotation(entry.id);
        expect(hidden()).not.toContain(note);
        clover.setAnnotationsShown(true);
        expect(hidden()).toEqual(["https://example.org/page/ocr"]);
      });
    });
  });

  // Cookbook 0139: a map on the page, tagged with where it shows, a GeoJSON Feature.
  it("lists a place by its feature's label, on the region it tags", () => {
    const [set] = selectManifestSets(p4(placeJson));
    const [entry] = set.entries;
    expect(entry.bodies).toEqual([
      {
        label: {
          en: ["Targeted Map from Chesapeake and Ohio Canal Pamphlet"],
        },
        place: true,
      },
    ]);
    expect(entry.target.rect).toEqual({ x: 920, y: 3600, w: 1510, h: 3000 });
  });

  // Cookbook 0326: an image of a Choice carries its own annotations.
  it("reads an image's own annotations, placed on its Canvas and marked with its layer", () => {
    const manifest = p4(layersJson);
    // Not the Canvas's pages: the Root reads them apart, once it has loaded their code.
    expect(selectManifestSets(manifest)).toEqual([]);
    expect(paintsLayers(manifest)).toBe(true);
    expect(paintsLayers(p4(simpleJson))).toBe(false);
    const [set] = imageLayers(manifest);
    expect(set.label).toEqual({ en: ["X-ray"] });
    const [entry] = set.entries;
    expect(entry.target.rect).toEqual({ x: 810, y: 900, w: 260, h: 370 });
    expect(entry.canvasId).toBe(layersJson.items[0].id);
    expect(entry.layer).toMatchObject({ item: 1 });
    expect(entry.layer?.image).toMatch(/dee-xray/);
  });

  it("reads an image's own beside a null among what its Canvas paints", () => {
    const manifest = p4(layersJson);
    const [canvas] = manifest.items;
    const [page] = canvas.items;
    const items = [null, { ...page, items: [null, ...page.items] }];
    const [set] = imageLayers({ ...manifest, items: [{ ...canvas, items }] });
    expect(set.entries).toHaveLength(1);
  });

  it("are read by the Root, beside its own, once a Manifest whose images carry some is shown", async () => {
    const clover = createClover();
    await clover.load(layersJson as never);
    await vi.waitFor(() => {
      const { manifest, addedSets } = clover.store.get();
      expect(
        selectAnnotationSets(manifest, addedSets).map((set) => set.label),
      ).toEqual([{ en: ["X-ray"] }]);
    });
    // Given by the host as well, the page is still the image's: on its Canvas, by its layer.
    const { addedSets } = clover.store.get();
    await clover.loadAnnotations({
      ...layersJson.items[0].items[0].items[0].body.items[1].annotations![0],
      "@context": layersJson["@context"],
    } as never);
    expect(clover.store.get().addedSets).toHaveLength(2);
    expect(
      selectAnnotationSets(
        clover.store.get().manifest,
        clover.store.get().addedSets,
      ),
    ).toEqual(addedSets);
    await clover.loadAnnotations(null);
    // The next Manifest's are its own.
    await clover.load(simpleJson);
    expect(clover.store.get().addedSets).toEqual([]);
  });

  // Cookbook 0306, opened by its Annotation Page: the page added is one the Manifest holds.
  it("lists a page once, the Manifest's, when it is added again", () => {
    const manifest = p4(simpleJson);
    const own = selectAnnotationSets(manifest, []);
    const again = { ...own[0], source: "added" as const };
    const sets = selectAnnotationSets(manifest, [again]);
    expect(sets.filter((set) => set.id === own[0].id)).toHaveLength(1);
    expect(sets.find((set) => set.id === own[0].id)?.source).toBe("manifest");
  });

  // A person's own annotations, opened by their address or on their page (2026-12-31).
  it("lists what a link or a page adds first, then the Manifest's, its images' last", () => {
    const manifest = p4(simpleJson);
    const own = selectAnnotationSets(manifest, []);
    expect(own.length).toBeGreaterThan(0);
    const set = (id: string) => ({
      id,
      source: "added" as const,
      entries: [],
    });
    const opened = {
      ...set("https://nulib.github.io/van-gogh/annotations.json"),
      content: {
        id: "https://nulib.github.io/van-gogh/annotations.json",
        type: "AnnotationPage" as const,
      },
    };
    const image = { ...set("an-image-s"), source: "manifest" as const };
    const sets = selectAnnotationSets(manifest, [
      opened,
      set("a-host-s"),
      image,
    ]);
    expect(sets.map(({ id }) => id)).toEqual([
      opened.id,
      "a-host-s",
      ...own.map(({ id }) => id),
      image.id,
    ]);
    // One the Manifest holds already keeps the Manifest's place, however it was opened.
    expect(
      selectAnnotationSets(manifest, [
        { ...own[0], source: "added", content: opened.content },
      ]),
    ).toEqual(own);
  });

  it("leaves the Manifest's own their numbers where a link opens one of them", () => {
    const manifest = p4(simpleJson);
    const own = selectAnnotationSets(manifest, []);
    const [entry] = own[0].entries;
    const link = (...entries: (typeof own)[0]["entries"]) => ({
      id: "a-link#content-state",
      source: "added" as const,
      entries,
    });
    // After them, and there all the same: it shows where the others start hidden.
    const again = link(entry);
    const sets = selectAnnotationSets(manifest, [again]);
    expect(sets).toEqual([...own, again]);
    expect(
      selectHiddenSets(manifest, [again], [], [], true).includes(again.id),
    ).toBe(false);
    // One that has something of its own as well comes first, as any does.
    const more = link(entry, { ...entry, id: "https://example.org/mine#1" });
    expect(selectAnnotationSets(manifest, [more])).toEqual([more, ...own]);
  });

  describe("a page more than one Canvas names", () => {
    const at = (n: number) => `https://example.org/canvas/${n}`;
    const note = (id: string, target?: unknown) => ({
      id: `https://example.org/${id}`,
      type: "Annotation",
      motivation: ["commenting"],
      body: { type: "TextualBody", value: id, format: "text/plain" },
      ...(target ? { target } : {}),
    });
    const page = (items: unknown[], more = {}) => ({
      id: "https://example.org/page",
      type: "AnnotationPage",
      items,
      ...more,
    });
    /** A Manifest whose Canvases, in order, each carry the pages given. */
    const holding = (...canvases: unknown[][]) =>
      ({
        id: "https://example.org/manifest",
        type: "Manifest",
        items: canvases.map((annotations, index) => ({
          id: at(index + 1),
          type: "Canvas",
          width: 100,
          height: 100,
          annotations,
        })),
      }) as unknown as Manifest;
    const listed = (manifest: Manifest) =>
      selectManifestSets(manifest).map((set) =>
        set.entries.map((entry) => [
          entry.id.split("/").pop(),
          entry.canvasId.split("/").pop(),
        ]),
      );
    const shared = page([
      note("one", at(1)),
      note("two", `${at(2)}#xywh=1,1,5,5`),
    ]);

    it("is one set, with each annotation once, on the Canvas its target names", () => {
      expect(listed(holding([shared], [shared]))).toEqual([
        [
          ["one", "1"],
          ["two", "2"],
        ],
      ]);
    });

    it("is read once where one Canvas names it twice", () => {
      expect(listed(holding([shared, shared], []))).toEqual([
        [
          ["one", "1"],
          ["two", "2"],
        ],
      ]);
    });

    it("gives an annotation that names no Canvas to the first that names the page", () => {
      const loose = page([note("one")]);
      expect(listed(holding([loose], [loose]))).toEqual([[["one", "1"]]]);
    });

    it("keeps what each Canvas's own copy of the page adds, though ids repeat", () => {
      expect(
        listed(
          holding(
            [page([note("one", at(1))])],
            [page([note("one", at(2)), note("two", at(2))])],
          ),
        ),
      ).toEqual([
        [
          ["one", "1"],
          ["one", "2"],
          ["two", "2"],
        ],
      ]);
    });

    it("is walked once in the AnnotationCollection it is part of", () => {
      const partOf = {
        id: "https://example.org/collection",
        type: "AnnotationCollection",
      };
      const part = page(shared.items, { partOf });
      expect(
        selectAnnotationCollection(holding([part], [part]))?.entries,
      ).toHaveLength(2);
    });

    it("is one set where it is given twice", async () => {
      expect(await loadAnnotationSets([shared, shared])).toHaveLength(1);
    });

    it("is read once where an image names it twice", () => {
      const manifest = structuredClone(layersJson) as any;
      const image = manifest.items[0].items[0].items[0].body.items[1];
      image.annotations = [image.annotations[0], image.annotations[0]];
      const [set] = imageLayers(p4(manifest));
      expect(set.entries).toHaveLength(1);
    });
  });

  it("returns the same arrays while nothing changes", () => {
    const manifest = p4(simpleJson);
    expect(selectAnnotationSets(manifest, [])).toBe(
      selectAnnotationSets(manifest, []),
    );
  });
});

describe("added annotations", () => {
  const canvas = "https://example.org/canvas/1";
  const page = (n: number, next?: string) => ({
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `https://example.org/pages/${n}`,
    type: "AnnotationPage",
    ...(next ? { next } : {}),
    items: [
      {
        id: `https://example.org/pages/${n}/a`,
        type: "Annotation",
        motivation: "tagging",
        body: { type: "TextualBody", value: `Tag ${n}` },
        target: `${canvas}#xywh=${n},0,10,10`,
      },
    ],
  });

  it("follows a collection from first through next, with the request settings", async () => {
    const table: Record<string, unknown> = {
      "https://example.org/collection": {
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: "https://example.org/collection",
        type: "AnnotationCollection",
        label: { en: ["Tags"] },
        first: "https://example.org/pages/1",
      },
      "https://example.org/pages/1": page(1, "https://example.org/pages/2"),
      "https://example.org/pages/2": page(2),
    };
    const fetch = vi.fn(
      async (url: string) => new Response(JSON.stringify(table[url])),
    );
    const sets = await loadAnnotationSets("https://example.org/collection", {
      request: { fetch, credentials: "include" },
    });
    expect(sets.map((set) => set.entries[0].target.rect?.x)).toEqual([1, 2]);
    expect(sets[0]).toMatchObject({ source: "added", label: { en: ["Tags"] } });
    expect(sets[0].entries[0].motivation).toEqual(["tagging"]);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect((fetch.mock.calls[0] as unknown[])[1]).toMatchObject({
      credentials: "include",
    });
  });

  it("reads a collection's pages once, though a next leads back", async () => {
    const table: Record<string, unknown> = {
      "https://example.org/collection": {
        id: "https://example.org/collection",
        type: "AnnotationCollection",
        first: "https://example.org/pages/1",
      },
      "https://example.org/pages/1": page(1, "https://example.org/pages/2"),
      "https://example.org/pages/2": page(2, "https://example.org/pages/1"),
    };
    const fetch = vi.fn(
      async (url: string) => new Response(JSON.stringify(table[url])),
    );
    const sets = await loadAnnotationSets("https://example.org/collection", {
      request: { fetch },
    });
    expect(sets.map((set) => set.entries[0].target.rect?.x)).toEqual([1, 2]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("follows every page of a long collection, with none left out", async () => {
    const count = 188;
    const at = (n: number) => `https://example.org/pages/${n}`;
    const table: Record<string, unknown> = {
      "https://example.org/collection": {
        id: "https://example.org/collection",
        type: "AnnotationCollection",
        first: { id: at(1), type: "AnnotationPage" },
      },
    };
    for (let n = 1; n <= count; n++) {
      table[at(n)] = {
        ...page(n),
        ...(n < count && { next: { id: at(n + 1), type: "AnnotationPage" } }),
      };
    }
    const fetch = vi.fn(
      async (url: string) => new Response(JSON.stringify(table[url])),
    );
    const sets = await loadAnnotationSets("https://example.org/collection", {
      request: { fetch },
    });
    expect(sets).toHaveLength(count);
    expect(sets.at(-1)?.entries[0].target.rect?.x).toBe(count);
    expect(fetch).toHaveBeenCalledTimes(count + 1);
  });

  it("selects an added annotation on another Canvas by going there", async () => {
    const clover = createClover();
    await clover.load(simpleJson);
    await clover.loadAnnotations(page(7));
    clover.selectAnnotation("https://example.org/pages/7/a");
    // The added page targets a Canvas this Manifest does not have: the pick stands,
    // and Clover does not move to a Canvas it cannot show.
    expect(clover.store.get().annotationId).toBe(
      "https://example.org/pages/7/a",
    );
    expect(clover.store.get().canvasId).toBe(simpleJson.items[0].id);
  });
});

describe("content state output", () => {
  it("round-trips a Canvas and its region", () => {
    const { json, encoded } = buildContentState({
      manifestId: "https://example.org/m",
      canvasId: "https://example.org/c",
      region: { x: 1.4, y: 2.6, w: 30, h: 40 },
    });
    expect(decodeContentState(encoded)).toEqual(json);
    expect(resolveContentState(json)).toEqual({
      id: "https://example.org/m",
      type: "Manifest",
      target: {
        canvasId: "https://example.org/c",
        region: { x: 1, y: 3, w: 30, h: 40 },
      },
    });
  });

  it("carries a media time instead of a region", () => {
    const { json } = buildContentState({
      manifestId: "https://example.org/m",
      canvasId: "https://example.org/c",
      region: { x: 0, y: 0, w: 1, h: 1 },
      time: 12.345,
    });
    expect(resolveContentState(json)?.target).toEqual({
      canvasId: "https://example.org/c",
      time: 12.35,
    });
  });

  it("is built from the Root's place: the view's Canvas and region", async () => {
    const clover = createClover();
    await clover.load(simpleJson);
    clover.viewport.emit({
      canvasId: simpleJson.items[0].id,
      region: { x: 10, y: 20, w: 30, h: 40 },
    });
    const state = clover.getContentState()!;
    expect(resolveContentState(state.json)?.target?.region).toEqual({
      x: 10,
      y: 20,
      w: 30,
      h: 40,
    });
  });
});

// Cookbook 0025: the articles' columns, drawn as annotations, though nothing lists them.
describe("the Ranges' regions", () => {
  it("are drawn with the Manifest's own sets, and listed by none", () => {
    const manifest = p4(articlesJson);
    const regions = contentsSet(manifest);
    const drawn = selectDrawnSets(manifest, [], null, regions);
    expect(drawn.map((set) => set.id)).toContain(CONTENTS_SET_ID);
    expect(selectListedSets(manifest, []).map((set) => set.id)).not.toContain(
      CONTENTS_SET_ID,
    );
    // The same array while nothing changes.
    expect(selectDrawnSets(manifest, [], null, regions)).toBe(drawn);
  });

  it("are read by the Root once a Manifest with Ranges is shown", async () => {
    const clover = createClover();
    await clover.load(articlesJson as never);
    await vi.waitFor(() =>
      expect(clover.store.get().regions?.id).toBe(CONTENTS_SET_ID),
    );
  });
});
