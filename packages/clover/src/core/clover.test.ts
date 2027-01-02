import bookJson from "../fixtures/iiif-cookbook/0009-book-1.json";
import compareJson from "../fixtures/iiif-cookbook/0540-link-for-opening-multiple-canvases-annotation.json";
import monumentsJson from "../fixtures/iiif-cookbook/0540-link-for-opening-multiple-canvases-manifest.json";
import colosseumJson from "../fixtures/iiif-cookbook/0540-link-for-opening-multiple-canvases-manifest-2.json";
import { selectManifestSets } from "./annotation-sets";
import { createClover } from "./clover";
import {
  selectSequence,
  selectShownId,
  selectTargetIndex,
  selectVisibleCanvases,
} from "./selectors";

const BOOK = bookJson.id;
const canvasIds = bookJson.items.map((canvas) => canvas.id);

/** A fetch answering from a table of URLs, recording every request. */
function mockFetch(table: Record<string, unknown>) {
  return vi.fn(async (url: string) => {
    const body = table[url];
    return body === undefined
      ? new Response("missing", { status: 404 })
      : new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
  });
}

const encode = (json: unknown) =>
  btoa(encodeURIComponent(JSON.stringify(json)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

describe("createClover: loading", () => {
  it("loads a Manifest URL once, with the request settings, as Presentation 4", async () => {
    const fetch = mockFetch({ [BOOK]: bookJson });
    const clover = createClover({
      request: {
        fetch,
        credentials: "include",
        headers: { Authorization: "Bearer t" },
      },
    });
    await clover.load(BOOK);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.credentials).toBe("include");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer t",
    );
    const { status, manifest, canvasId } = clover.store.get();
    expect(status).toBe("ready");
    expect(manifest?.["@context"]).toContain("presentation/4");
    expect(canvasId).toBe(canvasIds[0]);
  });

  it("takes a resource object without fetching it", async () => {
    const fetch = mockFetch({});
    const clover = createClover({ request: { fetch } });
    await clover.load(bookJson);
    expect(fetch).not.toHaveBeenCalled();
    expect(clover.store.get().manifest?.id).toBe(BOOK);
  });

  it("upgrades Presentation 2", async () => {
    const clover = createClover();
    await clover.load({
      "@context": "http://iiif.io/api/presentation/2/context.json",
      "@id": "https://example.org/p2",
      "@type": "sc:Manifest",
      label: "Two",
      sequences: [
        {
          "@type": "sc:Sequence",
          canvases: [
            {
              "@id": "https://example.org/p2/c1",
              "@type": "sc:Canvas",
              label: "One",
              width: 10,
              height: 10,
              images: [],
            },
          ],
        },
      ],
    });
    const { manifest, canvasId } = clover.store.get();
    expect(manifest?.type).toBe("Manifest");
    expect(canvasId).toBe("https://example.org/p2/c1");
  });

  /*
   * A content state may carry words its sharer wrote, as Digital Collections' shared
   * links do: shown on its Canvas as an annotation of its own, and picked on arrival.
   */
  it("shows a content state's own annotation on its Canvas, picked, beside the host's annotations", async () => {
    const fetch = mockFetch({ [BOOK]: bookJson });
    const clover = createClover({ request: { fetch } });
    const state = "https://example.org/state/1";
    await clover.load(
      encode({
        id: state,
        type: "Annotation",
        motivation: ["contentState"],
        target: {
          type: "SpecificResource",
          source: {
            id: canvasIds[1],
            type: "Canvas",
            partOf: [{ id: BOOK, type: "Manifest" }],
          },
          selector: { type: "FragmentSelector", value: "xywh=10,20,30,40" },
        },
        body: [
          { type: "TextualBody", value: "hospital", format: "text/plain" },
        ],
      }),
    );
    const { canvasId, annotationId, addedSets, target } = clover.store.get();
    expect(canvasId).toBe(canvasIds[1]);
    expect(annotationId).toBe(state);
    // Its Canvas opens; the pick frames its annotation, in one move, once the spread is drawn.
    expect(target?.canvasId).toBe(canvasIds[1]);
    expect(target?.region).toBeUndefined();
    expect(addedSets).toHaveLength(1);
    expect(addedSets[0].entries).toMatchObject([
      {
        id: state,
        canvasId: canvasIds[1],
        target: { rect: { x: 10, y: 20, w: 30, h: 40 } },
        bodies: [expect.objectContaining({ value: "hospital" })],
      },
    ]);
    // The host's own annotations join it, rather than take its place.
    await clover.loadAnnotations({
      id: "https://example.org/host/page",
      type: "AnnotationPage",
      items: [
        {
          id: "https://example.org/host/1",
          type: "Annotation",
          motivation: "commenting",
          body: { type: "TextualBody", value: "Host" },
          target: canvasIds[0],
        },
      ],
    });
    expect(clover.store.get().addedSets.map((set) => set.id)).toEqual([
      "https://example.org/host/page",
      `${state}#content-state`,
    ]);
    await clover.loadAnnotations(null);
    expect(clover.store.get().addedSets.map((set) => set.id)).toEqual([
      `${state}#content-state`,
    ]);
  });

  it("follows an encoded content state to its Manifest, Canvas and region", async () => {
    const fetch = mockFetch({ [BOOK]: bookJson });
    const clover = createClover({ request: { fetch } });
    await clover.load(
      encode({
        type: "Annotation",
        motivation: ["contentState"],
        target: {
          type: "SpecificResource",
          source: {
            id: canvasIds[2],
            type: "Canvas",
            partOf: [{ id: BOOK, type: "Manifest" }],
          },
          selector: { type: "FragmentSelector", value: "xywh=1,2,3,4" },
        },
      }),
    );
    const { canvasId, target } = clover.store.get();
    expect(canvasId).toBe(canvasIds[2]);
    expect(target).toEqual({
      canvasId: canvasIds[2],
      region: { x: 1, y: 2, w: 3, h: 4 },
    });
  });

  it("shows a Collection's first Manifest, fetching it when only referenced", async () => {
    const collection = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/collection",
      type: "Collection",
      label: { none: ["Shelf"] },
      items: [{ id: BOOK, type: "Manifest", label: { none: ["Book"] } }],
    };
    const fetch = mockFetch({ [BOOK]: bookJson });
    const clover = createClover({ request: { fetch } });
    await clover.load(collection);
    const { manifest, collection: held } = clover.store.get();
    expect(held?.id).toBe(collection.id);
    expect(manifest?.items).toHaveLength(bookJson.items.length);
  });

  it("shows a lone Canvas as a Manifest of one", async () => {
    const clover = createClover();
    await clover.load({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      ...bookJson.items[1],
    });
    const { manifest, canvasId } = clover.store.get();
    expect(manifest?.items).toHaveLength(1);
    expect(canvasId).toBe(canvasIds[1]);
  });

  /*
   * A Canvas given itself is what is shown, not its Manifest: what it says of itself is
   * kept, with its `partOf`, from which the full Manifest opens in its place.
   */
  it("shows a Canvas given itself on its own, and opens its Manifest at it", async () => {
    const fetch = mockFetch({ [BOOK]: bookJson });
    const clover = createClover({ request: { fetch } });
    await clover.load({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      ...bookJson.items[1],
      summary: { en: ["The second page."] },
      metadata: [{ label: { en: ["Side"] }, value: { en: ["Verso"] } }],
      partOf: [{ id: BOOK, type: "Manifest" }],
    });
    const lone = clover.store.get().manifest as Record<string, any>;
    expect(lone.id).toBe(canvasIds[1]);
    expect(lone.summary).toEqual({ en: ["The second page."] });
    expect(lone.metadata).toHaveLength(1);
    expect(lone.partOf).toEqual([{ id: BOOK, type: "Manifest" }]);
    // Nothing of the Manifest until it is asked for.
    expect(fetch).not.toHaveBeenCalled();
    await clover.goToManifest(BOOK, canvasIds[1]);
    const { manifest, canvasId } = clover.store.get();
    expect(manifest?.id).toBe(BOOK);
    expect(canvasId).toBe(canvasIds[1]);
  });

  it("reports an error, and a later load replaces an earlier one", async () => {
    const fetch = mockFetch({ [BOOK]: bookJson });
    const clover = createClover({ request: { fetch } });
    await clover.load("https://example.org/missing");
    expect(clover.store.get().status).toBe("error");

    const first = clover.load("https://example.org/missing");
    const second = clover.load(BOOK);
    await Promise.all([first, second]);
    expect(clover.store.get().status).toBe("ready");
  });
});

describe("createClover: navigation", () => {
  it("steps by view: spreads of a paged book, no wrap", async () => {
    const clover = createClover();
    await clover.load(bookJson);
    const { views } = selectSequence(clover.store.get().manifest);
    expect(views.length).toBeLessThan(canvasIds.length);

    clover.previous();
    expect(clover.store.get().canvasId).toBe(canvasIds[0]);
    clover.next();
    expect(clover.store.get().canvasId).toBe(canvasIds[1]);
    const shown = selectVisibleCanvases(
      clover.store.get().manifest,
      clover.store.get().canvasId,
    );
    expect(shown.map((canvas) => canvas.id)).toEqual(canvasIds.slice(1, 3));

    clover.last();
    clover.next();
    expect(clover.store.get().canvasId).toBe(
      canvasIds[views[views.length - 1][0]],
    );
    clover.next({ wrap: true });
    expect(clover.store.get().canvasId).toBe(canvasIds[0]);
  });

  it("returns the same visible array while nothing changes", async () => {
    const clover = createClover();
    await clover.load(bookJson);
    const { manifest, canvasId } = clover.store.get();
    expect(selectVisibleCanvases(manifest, canvasId)).toBe(
      selectVisibleCanvases(manifest, canvasId),
    );
  });

  it("asks a controlled host instead of moving", async () => {
    const onCanvasChange = vi.fn();
    const clover = createClover({ onCanvasChange, isControlled: () => true });
    await clover.load(bookJson, { canvasId: canvasIds[0] });
    onCanvasChange.mockClear();
    clover.next();
    expect(onCanvasChange).toHaveBeenCalledWith(canvasIds[1]);
    expect(clover.store.get().canvasId).toBe(canvasIds[0]);
    clover.syncCanvas(canvasIds[1]);
    expect(clover.store.get().canvasId).toBe(canvasIds[1]);
  });

  it("asks a controlled host for no Canvas it shows already", async () => {
    const onCanvasChange = vi.fn();
    const clover = createClover({ onCanvasChange, isControlled: () => true });
    await clover.load(bookJson, { canvasId: canvasIds[0] });
    onCanvasChange.mockClear();
    // A place on it: as a chapter, or a Range's region, is gone to.
    const region = { x: 10, y: 20, w: 30, h: 40 };
    clover.goTo(canvasIds[0], { region });
    expect(clover.store.get().target).toEqual({
      canvasId: canvasIds[0],
      region,
    });
    expect(onCanvasChange).not.toHaveBeenCalled();
    clover.goTo(canvasIds[1], { region });
    expect(onCanvasChange.mock.calls).toEqual([[canvasIds[1]]]);
  });

  it("lets the host's canvasId win over a default", async () => {
    const clover = createClover();
    await clover.load(bookJson, {
      canvasId: canvasIds[3],
      defaultCanvasId: canvasIds[1],
    });
    expect(clover.store.get().canvasId).toBe(canvasIds[3]);
  });
});

/*
 * A pick is gone to while the view is on its Canvas, and only marked once the view has
 * left it. Before December 22, 2026 a Canvas remembered for itself what it had gone to,
 * and forgot on a page with no annotations or a page of another kind, so a page come back
 * to was zoomed to its old pick, which opened Document's full viewer by itself.
 */
describe("createClover: an annotation picked, while it is still to be gone to", () => {
  const NOTE = "https://example.org/note";
  // On the second Canvas: with the third, the paged book's first spread.
  const notes = {
    id: "https://example.org/notes",
    type: "AnnotationPage",
    items: [
      {
        id: NOTE,
        type: "Annotation",
        motivation: "commenting",
        body: { type: "TextualBody", value: "A note" },
        target: `${canvasIds[1]}#xywh=10,20,30,40`,
      },
    ],
  };
  const picked = (clover: ReturnType<typeof createClover>) => {
    const { annotationId, asked } = clover.store.get();
    return { annotationId, asked: asked?.id ?? null };
  };
  const opened = async (
    settings: Parameters<typeof createClover>[0] = {},
    initial: { canvasId?: string } = {},
  ) => {
    const clover = createClover(settings);
    await clover.load(bookJson, initial);
    await clover.loadAnnotations(notes);
    return clover;
  };

  it("holds in the view that shows its Canvas, and ends as the view leaves it, the annotation still picked", async () => {
    const clover = await opened();
    expect(picked(clover)).toEqual({ annotationId: null, asked: null });
    // Picked on another page: gone to there.
    clover.selectAnnotation(NOTE);
    expect(clover.store.get().canvasId).toBe(canvasIds[1]);
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: NOTE });
    // The other page of its spread is the same view.
    clover.goTo(canvasIds[2]);
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: NOTE });

    clover.next();
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: null });
    clover.previous();
    expect(clover.store.get().canvasId).toBe(canvasIds[1]);
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: null });
    // Picked again, it is gone to again.
    clover.selectAnnotation(NOTE);
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: NOTE });
    clover.selectAnnotation(null);
    expect(picked(clover)).toEqual({ annotationId: null, asked: null });
  });

  it("ends, with a target not applied yet, as the view is told to stay", async () => {
    const clover = await opened();
    clover.goTo(canvasIds[3], { region: { x: 1, y: 2, w: 3, h: 4 } });
    expect(clover.store.get().target).not.toBeNull();
    clover.stay();
    expect(clover.store.get().target).toBeNull();
    expect(clover.store.get().canvasId).toBe(canvasIds[3]);

    clover.selectAnnotation(NOTE);
    clover.stay();
    expect(clover.store.get().canvasId).toBe(canvasIds[1]);
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: null });
  });

  it("waits for a controlled host to go to its Canvas, and ends as the host leaves it", async () => {
    const onCanvasChange = vi.fn();
    const clover = await opened(
      { onCanvasChange, isControlled: () => true },
      { canvasId: canvasIds[0] },
    );
    clover.selectAnnotation(NOTE);
    expect(onCanvasChange).toHaveBeenLastCalledWith(canvasIds[1]);
    expect(clover.store.get().canvasId).toBe(canvasIds[0]);
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: NOTE });
    clover.syncCanvas(canvasIds[1]);
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: NOTE });
    clover.syncCanvas(canvasIds[3]);
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: null });
    clover.syncCanvas(canvasIds[1]);
    expect(picked(clover)).toEqual({ annotationId: NOTE, asked: null });
  });

  it("is a content state's own annotation as it opens, and none of the last content's", async () => {
    const clover = await opened({
      request: { fetch: mockFetch({ [BOOK]: bookJson }) },
    });
    clover.selectAnnotation(NOTE);
    const state = "https://example.org/state/1";
    const loading = clover.load({
      id: state,
      type: "Annotation",
      motivation: ["contentState"],
      body: { type: "TextualBody", value: "hospital" },
      target: {
        type: "SpecificResource",
        source: {
          id: canvasIds[3],
          type: "Canvas",
          partOf: [{ id: BOOK, type: "Manifest" }],
        },
        selector: { type: "FragmentSelector", value: "xywh=10,20,30,40" },
      },
    });
    expect(picked(clover)).toEqual({ annotationId: null, asked: null });
    await loading;
    expect(clover.store.get().canvasId).toBe(canvasIds[3]);
    expect(picked(clover)).toEqual({ annotationId: state, asked: state });
  });

  it("is only marked, on its Canvas, where the view was told to stay while its content loads", async () => {
    const clover = createClover({
      request: { fetch: mockFetch({ [BOOK]: bookJson }) },
    });
    const at = (value: string, body?: string) => ({
      id: "https://example.org/state/1",
      type: "Annotation",
      motivation: ["contentState"],
      ...(body && { body: { type: "TextualBody", value: body } }),
      target: {
        type: "SpecificResource",
        source: {
          id: canvasIds[3],
          type: "Canvas",
          partOf: [{ id: BOOK, type: "Manifest" }],
        },
        selector: { type: "FragmentSelector", value },
      },
    });
    const place = "xywh=10,20,30,40";
    let loading = clover.load(at(place, "hospital"));
    clover.stay();
    await loading;
    expect(clover.store.get().canvasId).toBe(canvasIds[3]);
    expect(clover.store.get().target).toBeNull();
    expect(picked(clover)).toEqual({
      annotationId: "https://example.org/state/1",
      asked: null,
    });
    // A region alone too, its Canvas opened whole; and the next content goes to its own.
    loading = clover.load(at(place));
    clover.stay();
    await loading;
    expect(clover.store.get()).toMatchObject({
      canvasId: canvasIds[3],
      target: null,
    });
    await clover.load(at(place));
    expect(clover.store.get().target?.region).toEqual({
      x: 10,
      y: 20,
      w: 30,
      h: 40,
    });
  });
});

/*
 * An annotation on a page of the PDF its Canvas paints (`page=131`) is gone to as a link to
 * that page is: by the target, which the PDF's own view takes once it is open.
 */
describe("createClover: an annotation on a page of a PDF", () => {
  const FILE = "https://example.org/report.pdf";
  const REPORT = "https://example.org/report";
  const pdfCanvas = (number: number) => ({
    id: `${REPORT}/canvas/${number}`,
    type: "Canvas",
    height: 792,
    width: 612,
    items: [
      {
        id: `${REPORT}/canvas/${number}/page`,
        type: "AnnotationPage",
        items: [
          {
            id: `${REPORT}/canvas/${number}/painting`,
            type: "Annotation",
            motivation: "painting",
            body: { id: FILE, type: "Text", format: "application/pdf" },
            target: `${REPORT}/canvas/${number}`,
          },
        ],
      },
    ],
  });
  const report = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: REPORT,
    type: "Manifest",
    label: { none: ["Report"] },
    items: [pdfCanvas(1), pdfCanvas(2)],
  };
  const note = (number: number, target: string) => ({
    id: `https://example.org/note/${number}`,
    type: "Annotation",
    motivation: "commenting",
    body: { type: "TextualBody", value: `Note ${number}` },
    target,
  });
  const [first, second] = report.items.map(({ id }) => id);
  const notes = {
    id: "https://example.org/notes",
    type: "AnnotationPage",
    items: [
      note(1, `${first}#page=131`),
      note(2, `${first}#page=7`),
      note(3, first),
      note(4, `${second}#page=3`),
    ],
  };
  const NOTES = notes.items.map(({ id }) => id);

  it("goes to its page, on the Canvas in view too, and there again as it is picked again", async () => {
    const clover = createClover();
    await clover.load(report);
    await clover.loadAnnotations(notes);
    const target = () => clover.store.get().target;
    clover.selectAnnotation(NOTES[0]);
    expect(target()).toEqual({ canvasId: first, page: 131 });
    const before = target();
    clover.consumeTarget();
    expect(target()).toBeNull();
    clover.selectAnnotation(NOTES[0]);
    // A new one, by which a view knows that it is asked again.
    expect(target()).toEqual(before);
    expect(target()).not.toBe(before);
    clover.selectAnnotation(NOTES[1]);
    expect(target()).toEqual({ canvasId: first, page: 7 });
    clover.consumeTarget();
    // A note on the whole of it leads nowhere in it.
    clover.selectAnnotation(NOTES[2]);
    expect(target()).toBeNull();
    // One on another Canvas opens that one there.
    clover.selectAnnotation(NOTES[3]);
    expect(clover.store.get().canvasId).toBe(second);
    expect(target()).toEqual({ canvasId: second, page: 3 });
  });

  it("goes to its page where a host holds the Canvas, which it asks for only another", async () => {
    const onCanvasChange = vi.fn();
    const clover = createClover({ onCanvasChange, isControlled: () => true });
    await clover.load(report, { canvasId: first });
    await clover.loadAnnotations(notes);
    onCanvasChange.mockClear();
    for (const [at, page] of [
      [0, 131],
      [1, 7],
    ]) {
      clover.selectAnnotation(NOTES[at]);
      expect(clover.store.get().target).toEqual({ canvasId: first, page });
    }
    expect(onCanvasChange).not.toHaveBeenCalled();
    clover.selectAnnotation(NOTES[3]);
    expect(onCanvasChange.mock.calls).toEqual([[second]]);
    expect(clover.store.get().target).toEqual({ canvasId: second, page: 3 });
  });

  it.each([
    ["an address", (id: string) => id],
    ["a Canvas", (id: string) => ({ id, type: "Canvas" })],
    [
      "a selector",
      (id: string) => ({
        type: "SpecificResource",
        source: { id: first, type: "Canvas" },
        selector: {
          type: "FragmentSelector",
          conformsTo: "http://tools.ietf.org/rfc/rfc3778",
          value: id.split("#")[1],
        },
      }),
    ],
  ])("goes to its page where its Manifest gives it as %s", async (_, as) => {
    const page = { ...notes, items: [{ ...notes.items[0], target: {} }] };
    for (const version of [3, 4]) {
      const clover = createClover();
      page.items[0].target = as(`${first}#page=131`);
      await clover.load({
        ...report,
        "@context": `http://iiif.io/api/presentation/${version}/context.json`,
        items: [{ ...report.items[0], annotations: [page] }],
      });
      clover.selectAnnotation(NOTES[0]);
      expect(clover.store.get().target).toEqual({ canvasId: first, page: 131 });
    }
  });

  it("opens at the first one's page, where annotations are the content", async () => {
    const page = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      ...notes,
      items: notes.items.slice(0, 2).map((item) => ({
        ...item,
        target: {
          type: "SpecificResource",
          source: {
            id: first,
            type: "Canvas",
            partOf: [{ id: REPORT, type: "Manifest" }],
          },
          selector: {
            type: "FragmentSelector",
            value: item.target.split("#")[1],
          },
        },
      })),
    };
    const clover = createClover({
      request: { fetch: mockFetch({ [REPORT]: report }) },
    });
    await clover.load(page);
    expect(clover.store.get()).toMatchObject({
      canvasId: first,
      annotationId: NOTES[0],
      target: { canvasId: first, page: 131 },
    });
  });

  it("goes to each of a content state's pages in turn", async () => {
    const clover = createClover({
      request: { fetch: mockFetch({ [REPORT]: report }) },
    });
    const at = (page: number) => ({
      id: `${first}#page=${page}`,
      type: "Canvas",
      partOf: [{ id: REPORT, type: "Manifest" }],
    });
    await clover.load({
      type: "Annotation",
      motivation: ["contentState"],
      target: [at(131), at(7)],
    });
    expect(clover.store.get().target).toEqual({ canvasId: first, page: 131 });
    clover.goToTarget(1);
    expect(clover.store.get().target).toEqual({ canvasId: first, page: 7 });
    clover.goToTarget(0);
    expect(clover.store.get().target).toEqual({ canvasId: first, page: 131 });
  });
});

describe("createClover: referenced annotation pages", () => {
  it("embeds a shown Canvas's referenced page, replacing only its path", async () => {
    const pageId = "https://example.org/pages/1";
    const manifest = {
      ...bookJson,
      items: bookJson.items.map((canvas, index) =>
        index === 0
          ? { ...canvas, annotations: [{ id: pageId, type: "AnnotationPage" }] }
          : canvas,
      ),
    };
    const fetch = mockFetch({
      [pageId]: {
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: pageId,
        type: "AnnotationPage",
        items: [
          {
            id: `${pageId}/a`,
            type: "Annotation",
            motivation: "commenting",
            body: { type: "TextualBody", value: "Hello" },
            target: `${canvasIds[0]}#xywh=1,2,3,4`,
          },
        ],
      },
    });
    const clover = createClover({ request: { fetch } });
    await clover.load(manifest);
    const before = clover.store.get().manifest!;
    await vi.waitFor(() =>
      expect(clover.store.get().manifest).not.toBe(before),
    );
    const after = clover.store.get().manifest! as any;
    const page = after.items[0].annotations[0];
    expect(page.items[0].motivation).toEqual(["commenting"]);
    expect(after.items[1]).toBe((before as any).items[1]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reads a Presentation 2 Canvas's AnnotationList, its text as words", async () => {
    const P2 = "http://iiif.io/api/presentation/2/context.json";
    const CANVAS = "https://example.org/iiif/letter/canvas/1";
    const LIST = "https://example.org/iiif/letter/list/1";
    const fetch = mockFetch({
      [LIST]: {
        "@context": P2,
        "@id": LIST,
        "@type": "sc:AnnotationList",
        resources: [
          {
            "@id": `${LIST}/a`,
            "@type": "oa:Annotation",
            motivation: "oa:commenting",
            resource: {
              "@type": "cnt:ContentAsText",
              chars: "Hello",
              format: "text/plain",
            },
            on: `${CANVAS}#xywh=1,2,3,4`,
          },
        ],
      },
    });
    const clover = createClover({ request: { fetch } });
    await clover.load({
      "@context": P2,
      "@id": "https://example.org/iiif/letter/manifest",
      "@type": "sc:Manifest",
      label: "Letter",
      sequences: [
        {
          "@type": "sc:Sequence",
          canvases: [
            {
              "@id": CANVAS,
              "@type": "sc:Canvas",
              label: "p. 1",
              width: 1000,
              height: 1400,
              otherContent: [{ "@id": LIST, "@type": "sc:AnnotationList" }],
            },
          ],
        },
      ],
    });
    const before = clover.store.get().manifest!;
    await vi.waitFor(() =>
      expect(clover.store.get().manifest).not.toBe(before),
    );
    const [set] = selectManifestSets(clover.store.get().manifest);
    expect(set.id).toBe(LIST);
    expect(set.entries).toMatchObject([
      {
        id: `${LIST}/a`,
        canvasId: CANVAS,
        motivation: ["commenting"],
        target: { rect: { x: 1, y: 2, w: 3, h: 4 } },
        bodies: [{ value: "Hello", format: "text/plain" }],
      },
    ]);
  });
});

describe("createClover: Collections", () => {
  const LETTER = "https://example.org/letter";
  const letter = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: LETTER,
    type: "Manifest",
    label: { none: ["Letter"] },
    items: [
      {
        id: `${LETTER}/canvas/1`,
        type: "Canvas",
        width: 100,
        height: 100,
        items: [],
      },
    ],
  };
  const member = (id: string, type = "Manifest") => ({
    id,
    type,
    label: { none: [id] },
  });
  const shelf = (items: unknown[]) => ({
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: "https://example.org/shelf",
    type: "Collection",
    label: { none: ["Shelf"] },
    items,
  });

  it("gathers a paged Collection's members from first through next", async () => {
    const fetch = mockFetch({
      "https://example.org/shelf/page/2": {
        id: "https://example.org/shelf/page/2",
        type: "CollectionPage",
        items: [member(LETTER)],
      },
      [BOOK]: bookJson,
    });
    const clover = createClover({ request: { fetch } });
    await clover.load({
      ...shelf([]),
      items: undefined,
      first: {
        id: "https://example.org/shelf/page/1",
        type: "CollectionPage",
        items: [member(BOOK)],
        next: "https://example.org/shelf/page/2",
      },
    });
    const { collection, manifest } = clover.store.get();
    expect(collection?.items?.map((item: any) => item.id)).toEqual([
      BOOK,
      LETTER,
    ]);
    expect(manifest?.id).toBe(BOOK);
  });

  it("follows a paged Collection's pages once, though a next leads back", async () => {
    const fetch = mockFetch({
      "https://example.org/shelf/page/2": {
        id: "https://example.org/shelf/page/2",
        type: "CollectionPage",
        items: [member(LETTER)],
        next: "https://example.org/shelf/page/1",
      },
      "https://example.org/shelf/page/1": {
        id: "https://example.org/shelf/page/1",
        type: "CollectionPage",
        items: [member(BOOK)],
        next: "https://example.org/shelf/page/2",
      },
      [BOOK]: bookJson,
    });
    const clover = createClover({ request: { fetch } });
    await clover.load({
      ...shelf([]),
      items: undefined,
      first: "https://example.org/shelf/page/1",
    });
    expect(
      clover.store.get().collection?.items?.map((item: any) => item.id),
    ).toEqual([BOOK, LETTER]);
  });

  it("opens the member a host names, without fetching the first", async () => {
    const fetch = mockFetch({ [BOOK]: bookJson, [LETTER]: letter });
    const clover = createClover({ request: { fetch } });
    await clover.load(shelf([member(BOOK), member(LETTER)]), {
      manifestId: LETTER,
    });
    expect(clover.store.get().manifest?.id).toBe(LETTER);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("opens the member a content state names, among its Collection's members", async () => {
    const SHELF = "https://example.org/shelf";
    const fetch = mockFetch({
      [SHELF]: shelf([member(BOOK), member(LETTER)]),
      [BOOK]: bookJson,
      [LETTER]: letter,
    });
    const clover = createClover({ request: { fetch } });
    await clover.load(
      encode({
        type: "Annotation",
        motivation: ["contentState"],
        target: {
          id: LETTER,
          type: "Manifest",
          partOf: [{ id: SHELF, type: "Collection" }],
        },
      }),
    );
    const { manifest, collection } = clover.store.get();
    expect(collection?.id).toBe(SHELF);
    expect(manifest?.id).toBe(LETTER);
    // The Collection, then the member it names: never its first.
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([SHELF, LETTER]);
  });

  it("goes to a Canvas of a Collection's member, the Collection kept", async () => {
    const SHELF = "https://example.org/shelf";
    const fetch = mockFetch({
      [SHELF]: shelf([member(LETTER), member(BOOK)]),
      [BOOK]: bookJson,
    });
    const clover = createClover({ request: { fetch } });
    await clover.load(
      encode({
        type: "Annotation",
        motivation: ["contentState"],
        target: {
          id: canvasIds[1],
          type: "Canvas",
          partOf: [
            {
              id: BOOK,
              type: "Manifest",
              partOf: [{ id: SHELF, type: "Collection" }],
            },
          ],
        },
      }),
    );
    const { manifest, collection, canvasId } = clover.store.get();
    expect(collection?.id).toBe(SHELF);
    expect(manifest?.id).toBe(BOOK);
    expect(canvasId).toBe(canvasIds[1]);
  });

  it("opens a Collection the Manifest is part of, keeping the Manifest and its place", async () => {
    const SHELF = "https://example.org/shelf";
    const fetch = mockFetch({
      [SHELF]: shelf([member(LETTER), member(BOOK)]),
      [BOOK]: bookJson,
    });
    const clover = createClover({ request: { fetch } });
    await clover.load(BOOK);
    clover.goTo(canvasIds[2]);
    const manifest = clover.store.get().manifest;
    await clover.openCollection(SHELF);
    const state = clover.store.get();
    expect(state.collection?.id).toBe(SHELF);
    expect(state.manifest).toBe(manifest);
    expect(state.canvasId).toBe(canvasIds[2]);
    // The Collection alone was fetched: the Manifest was not loaded again.
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([BOOK, SHELF]);

    // One that will not load changes nothing.
    await clover.openCollection("https://example.org/missing");
    expect(clover.store.get().collection?.id).toBe(SHELF);
  });

  it("goes to another member, keeping the Collection and reporting it", async () => {
    const fetch = mockFetch({ [BOOK]: bookJson, [LETTER]: letter });
    const onManifestChange = vi.fn();
    const onCanvasChange = vi.fn();
    const clover = createClover({
      request: { fetch },
      onManifestChange,
      onCanvasChange,
    });
    await clover.load(shelf([member(BOOK), member(LETTER)]));
    await clover.goToManifest(LETTER);
    const { manifest, collection, canvasId, status } = clover.store.get();
    expect(status).toBe("ready");
    expect(manifest?.id).toBe(LETTER);
    expect(collection?.id).toBe("https://example.org/shelf");
    expect(canvasId).toBe(`${LETTER}/canvas/1`);
    expect(onManifestChange).toHaveBeenCalledWith(LETTER);
    expect(onCanvasChange).toHaveBeenLastCalledWith(`${LETTER}/canvas/1`);

    await clover.goToManifest(LETTER);
    expect(onManifestChange).toHaveBeenCalledTimes(1);
  });

  it("goes back to the Manifest it was given in hand, whose id answers nothing", async () => {
    const MADE = "https://example.org/made-in-the-page";
    const fetch = mockFetch({ [LETTER]: letter });
    const clover = createClover({ request: { fetch } });
    await clover.load({ ...bookJson, id: MADE });
    await clover.goToManifest(LETTER);
    await clover.goToManifest(MADE);
    const { status, manifest, canvasId } = clover.store.get();
    expect(status).toBe("ready");
    expect(manifest?.id).toBe(MADE);
    expect(canvasId).toBe(canvasIds[0]);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([LETTER]);

    // Its own no longer, once the content is another.
    await clover.load(LETTER);
    await clover.goToManifest(MADE);
    expect(clover.store.get().status).toBe("error");
  });

  // Mat, 2026-11-06: "flush the old … the first thing. even before the load of the new resource".
  it("puts the last member away the moment another is asked for, keeping the Collection", async () => {
    let answer!: () => void;
    const fetch = vi.fn(async (url: string) => {
      if (url === LETTER)
        await new Promise<void>((resolve) => (answer = resolve));
      return new Response(JSON.stringify(url === BOOK ? bookJson : letter), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    const clover = createClover({ request: { fetch } });
    await clover.load(shelf([member(BOOK), member(LETTER)]));
    clover.goTo(canvasIds[1]);
    const going = clover.goToManifest(LETTER);
    // Before its fetch is answered: nothing of the book, the choice held.
    let state = clover.store.get();
    expect(state.status).toBe("loading");
    expect(state.manifest).toBeNull();
    expect(state.canvasId).toBeNull();
    expect(state.opening).toBe(LETTER);
    expect(selectShownId(state)).toBe(LETTER);
    expect(state.collection?.id).toBe("https://example.org/shelf");
    expect(state.throughCollection).toBe(true);
    // Asked again while it loads, it is not asked for twice.
    await clover.goToManifest(LETTER);
    expect(fetch.mock.calls.filter(([url]) => url === LETTER)).toHaveLength(1);
    answer();
    await going;
    state = clover.store.get();
    expect(state.manifest?.id).toBe(LETTER);
    expect(state.opening).toBeNull();
  });

  it("puts everything of the last content away for new content, its Collection too", async () => {
    let answer!: () => void;
    const fetch = vi.fn(async (url: string) => {
      if (url === LETTER)
        await new Promise<void>((resolve) => (answer = resolve));
      return new Response(JSON.stringify(url === BOOK ? bookJson : letter), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    const clover = createClover({ request: { fetch } });
    await clover.load(shelf([member(BOOK), member(LETTER)]));
    const loading = clover.load(LETTER);
    const state = clover.store.get();
    expect(state.status).toBe("loading");
    expect(state.manifest).toBeNull();
    expect(state.collection).toBeNull();
    expect(state.throughCollection).toBe(false);
    expect(state.opening).toBeNull();
    answer();
    await loading;
    expect(clover.store.get().manifest?.id).toBe(LETTER);
  });

  it("asks again for a member that would not load", async () => {
    const MISSING = "https://example.org/missing";
    const fetch = mockFetch({ [BOOK]: bookJson });
    const clover = createClover({ request: { fetch } });
    await clover.load(shelf([member(BOOK), member(MISSING)]));
    await clover.goToManifest(MISSING);
    expect(clover.store.get().status).toBe("error");
    // Still the choice, the error its own.
    expect(selectShownId(clover.store.get())).toBe(MISSING);
    await clover.goToManifest(MISSING);
    expect(fetch.mock.calls.filter(([url]) => url === MISSING)).toHaveLength(2);
  });

  it("enters a nested Collection, showing its first Manifest", async () => {
    const NESTED = "https://example.org/drawer";
    const fetch = mockFetch({
      [BOOK]: bookJson,
      [LETTER]: letter,
      [NESTED]: { ...shelf([member(LETTER)]), id: NESTED },
    });
    const onManifestChange = vi.fn();
    const clover = createClover({ request: { fetch }, onManifestChange });
    await clover.load(shelf([member(BOOK), member(NESTED, "Collection")]));
    await clover.goToManifest(NESTED);
    const { manifest, collection } = clover.store.get();
    expect(collection?.id).toBe(NESTED);
    expect(manifest?.id).toBe(LETTER);
    expect(onManifestChange).toHaveBeenCalledWith(LETTER);
  });

  it("asks a controlled host, and moves only when it hands the id back", async () => {
    const fetch = mockFetch({ [BOOK]: bookJson, [LETTER]: letter });
    const onManifestChange = vi.fn();
    const clover = createClover({
      request: { fetch },
      onManifestChange,
      isManifestControlled: () => true,
    });
    await clover.load(shelf([member(BOOK), member(LETTER)]));
    await clover.goToManifest(LETTER);
    expect(onManifestChange).toHaveBeenCalledWith(LETTER);
    expect(clover.store.get().manifest?.id).toBe(BOOK);

    await clover.syncManifest(LETTER);
    expect(clover.store.get().manifest?.id).toBe(LETTER);
    expect(onManifestChange).toHaveBeenCalledTimes(1);
  });
});

/*
 * Annotations as the content (an AnnotationPage, or an AnnotationCollection of pages),
 * made apart from any Manifest, as 3.x took them: each names its Canvas's Manifest
 * (`partOf`), and Clover opens the first's, there, that annotation picked.
 */
describe("createClover: annotations as the content", () => {
  const OTHER = "https://example.org/other";
  const other = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: OTHER,
    type: "Manifest",
    label: { none: ["Other"] },
    items: [
      {
        id: `${OTHER}/canvas/1`,
        type: "Canvas",
        width: 100,
        height: 100,
        items: [],
      },
    ],
  };
  const tag = (id: string, canvas: string, manifest: string) => ({
    id,
    type: "Annotation",
    motivation: "tagging",
    body: { type: "TextualBody", value: id, format: "text/plain" },
    target: {
      type: "SpecificResource",
      source: {
        id: canvas,
        type: "Canvas",
        partOf: [{ id: manifest, type: "Manifest" }],
      },
      selector: { type: "FragmentSelector", value: "xywh=1,2,3,4" },
    },
  });
  const PAGE = "https://example.org/annotations/page";
  const page = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: PAGE,
    type: "AnnotationPage",
    label: { en: ["Tags"] },
    items: [
      tag("https://example.org/tag/1", canvasIds[1], BOOK),
      tag("https://example.org/tag/2", `${OTHER}/canvas/1`, OTHER),
    ],
  };

  it("opens the Manifest the first annotation names, at its Canvas, picked", async () => {
    const fetch = mockFetch({ [PAGE]: page, [BOOK]: bookJson, [OTHER]: other });
    const clover = createClover({ request: { fetch } });
    await clover.load(PAGE);
    const { manifest, canvasId, annotationId, addedSets } = clover.store.get();
    expect(manifest?.id).toBe(BOOK);
    expect(canvasId).toBe(canvasIds[1]);
    expect(annotationId).toBe("https://example.org/tag/1");
    expect(addedSets.flatMap((set) => set.entries).map((e) => e.id)).toEqual([
      "https://example.org/tag/1",
      "https://example.org/tag/2",
    ]);
    // Only what it needs: the page and the one Manifest, not the other.
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([PAGE, BOOK]);
  });

  it("reads an AnnotationCollection's pages, from first through next", async () => {
    const COLLECTION = "https://example.org/annotations/collection";
    const second = `${PAGE}/2`;
    const fetch = mockFetch({
      [COLLECTION]: {
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: COLLECTION,
        type: "AnnotationCollection",
        first: PAGE,
      },
      [PAGE]: { ...page, items: [page.items[0]], next: second },
      [second]: { ...page, id: second, items: [page.items[1]] },
      [BOOK]: bookJson,
    });
    const clover = createClover({ request: { fetch } });
    await clover.load(COLLECTION);
    const { manifest, addedSets } = clover.store.get();
    expect(manifest?.id).toBe(BOOK);
    expect(addedSets.map((set) => set.id)).toEqual([PAGE, second]);
  });

  it("opens another Manifest they name, there, when one on it is picked, keeping them", async () => {
    const fetch = mockFetch({ [PAGE]: page, [BOOK]: bookJson, [OTHER]: other });
    const onManifestChange = vi.fn();
    const clover = createClover({ request: { fetch }, onManifestChange });
    // As an object, not only by URL.
    await clover.load(page);
    clover.selectAnnotation("https://example.org/tag/2");
    await vi.waitFor(() => expect(clover.store.get().manifest?.id).toBe(OTHER));
    const { canvasId, annotationId, asked, addedSets } = clover.store.get();
    expect(canvasId).toBe(`${OTHER}/canvas/1`);
    expect(annotationId).toBe("https://example.org/tag/2");
    expect(asked?.id).toBe("https://example.org/tag/2");
    expect(addedSets.flatMap((set) => set.entries)).toHaveLength(2);
    expect(onManifestChange).toHaveBeenLastCalledWith(OTHER);
  });

  it("says so when they name no Manifest", async () => {
    const lone = {
      ...page,
      items: [{ ...page.items[0], target: canvasIds[0] }],
    };
    const clover = createClover({ request: { fetch: mockFetch({}) } });
    await clover.load(lone);
    expect(clover.store.get().status).toBe("error");
  });

  // An annotation on two places is a group of them once upgraded: it named no Manifest.
  it("opens the Manifest of one on several places, there at the first", async () => {
    const [first, second] = canvasIds;
    const placed = (id: string, region: string) => ({
      type: "SpecificResource",
      source: { id, type: "Canvas", partOf: [{ id: BOOK, type: "Manifest" }] },
      selector: { type: "FragmentSelector", value: region },
    });
    for (const target of [
      [placed(second, "xywh=1,2,3,4"), placed(first, "xywh=5,6,7,8")],
      // As shortly as a link says it: the Manifest once, by the second.
      [
        `${second}#xywh=1,2,3,4`,
        {
          id: `${first}#xywh=5,6,7,8`,
          type: "Canvas",
          partOf: [{ id: BOOK, type: "Manifest" }],
        },
      ],
    ]) {
      const clover = createClover({
        request: { fetch: mockFetch({ [BOOK]: bookJson }) },
      });
      await clover.load({ ...page, items: [{ ...page.items[0], target }] });
      const { status, manifest, canvasId, annotationId } = clover.store.get();
      expect(status).toBe("ready");
      expect(manifest?.id).toBe(BOOK);
      expect(canvasId).toBe(second);
      expect(annotationId).toBe(page.items[0].id);
    }
  });
});

/*
 * Presentation 2's annotations given as the content, as Mirador 2 kept them: an
 * AnnotationList, or a Layer of lists, each annotation's Canvas named with the Manifest it
 * is `within`. Read as Presentation 4's are: that Manifest opened at the first one's
 * Canvas, that annotation picked, and each listed with its words.
 */
describe("createClover: Presentation 2 annotations as the content", () => {
  const P2 = "http://iiif.io/api/presentation/2/context.json";
  const LETTER = "https://example.org/iiif/letter/manifest";
  const pages = [1, 2].map(
    (n) => `https://example.org/iiif/letter/canvas/${n}`,
  );
  const letter = {
    "@context": P2,
    "@id": LETTER,
    "@type": "sc:Manifest",
    label: "Letter",
    sequences: [
      {
        "@type": "sc:Sequence",
        canvases: pages.map((id, index) => ({
          "@id": id,
          "@type": "sc:Canvas",
          label: `p. ${index + 1}`,
          width: 1000,
          height: 1400,
        })),
      },
    ],
  };
  /** A comment as Mirador 2 writes one: on a region of its Canvas, `within` the Manifest. */
  const comment = (id: string, words: string, canvas: string) => ({
    "@id": id,
    "@type": "oa:Annotation",
    motivation: ["oa:commenting"],
    resource: [
      {
        "@type": "dctypes:Text",
        format: "text/html",
        chars: `<p>${words}</p>`,
      },
    ],
    on: [
      {
        "@type": "oa:SpecificResource",
        full: canvas,
        selector: { "@type": "oa:FragmentSelector", value: "xywh=10,20,30,40" },
        within: { "@id": LETTER, "@type": "sc:Manifest" },
      },
    ],
  });
  const LIST = "https://example.org/annotations/list";
  const list = {
    "@context": P2,
    "@id": LIST,
    "@type": "sc:AnnotationList",
    label: "Notes",
    resources: [
      comment(`${LIST}/1`, "Dear friend", pages[1]),
      // A tag, its target one object and its Manifest named by its address.
      {
        "@id": `${LIST}/2`,
        "@type": "oa:Annotation",
        motivation: "oa:tagging",
        resource: {
          "@type": ["oa:Tag", "cnt:ContentAsText"],
          chars: "Signature",
        },
        on: {
          "@type": "oa:SpecificResource",
          full: pages[0],
          selector: { "@type": "oa:FragmentSelector", value: "xywh=1,2,3,4" },
          within: LETTER,
        },
      },
    ],
  };
  const entries = (clover: ReturnType<typeof createClover>) =>
    clover.store.get().addedSets.flatMap((set) => set.entries);

  it("opens the Manifest an AnnotationList's annotations are within, at the first one's Canvas, picked", async () => {
    const fetch = mockFetch({ [LIST]: list, [LETTER]: letter });
    const clover = createClover({ request: { fetch } });
    await clover.load(LIST);
    const { status, manifest, canvasId, annotationId, addedSets } =
      clover.store.get();
    expect(status).toBe("ready");
    expect(manifest?.id).toBe(LETTER);
    expect(canvasId).toBe(pages[1]);
    expect(annotationId).toBe(`${LIST}/1`);
    expect(addedSets.map((set) => [set.id, set.label])).toEqual([
      [LIST, { none: ["Notes"] }],
    ]);
    expect(entries(clover)).toMatchObject([
      {
        id: `${LIST}/1`,
        canvasId: pages[1],
        motivation: ["commenting"],
        target: { rect: { x: 10, y: 20, w: 30, h: 40 } },
        bodies: [{ value: "<p>Dear friend</p>", format: "text/html" }],
      },
      {
        id: `${LIST}/2`,
        canvasId: pages[0],
        motivation: ["tagging"],
        target: { rect: { x: 1, y: 2, w: 3, h: 4 } },
        bodies: [{ value: "Signature" }],
      },
    ]);
  });

  it("reads one given as an object, as a Presentation 4 page is", async () => {
    const clover = createClover({
      request: { fetch: mockFetch({ [LETTER]: letter }) },
    });
    await clover.load(list);
    expect(clover.store.get().manifest?.id).toBe(LETTER);
    expect(entries(clover).map((entry) => entry.id)).toEqual([
      `${LIST}/1`,
      `${LIST}/2`,
    ]);
  });

  it("reads a Layer's lists, as it lists them or as it pages them, by address or embedded", async () => {
    const LAYER = "https://example.org/annotations/layer";
    const SECOND = "https://example.org/annotations/list-2";
    const second = {
      ...list,
      "@id": SECOND,
      resources: [comment(`${SECOND}/1`, "Postscript", pages[1])],
    };
    // A list inside the Layer, with no context of its own.
    const embedded = { ...list, "@context": undefined };
    const layer = {
      "@context": P2,
      "@id": LAYER,
      "@type": "sc:Layer",
      label: "Transcription",
    };
    for (const [given, table] of [
      [
        {
          ...layer,
          otherContent: [LIST, { "@id": SECOND, "@type": "sc:AnnotationList" }],
        },
        { [LIST]: list, [SECOND]: second },
      ],
      [{ ...layer, otherContent: [embedded, SECOND] }, { [SECOND]: second }],
      [
        { ...layer, first: LIST },
        { [LIST]: { ...list, next: { "@id": SECOND } }, [SECOND]: second },
      ],
      [
        { ...layer, first: { ...embedded, next: SECOND } },
        { [SECOND]: second },
      ],
    ] as const) {
      const fetch = mockFetch({ ...table, [LAYER]: given, [LETTER]: letter });
      const clover = createClover({ request: { fetch } });
      await clover.load(LAYER);
      const { status, manifest, addedSets } = clover.store.get();
      expect(status).toBe("ready");
      expect(manifest?.id).toBe(LETTER);
      expect(addedSets.map((set) => set.id)).toEqual([LIST, SECOND]);
      expect(entries(clover).map((entry) => entry.id)).toEqual([
        `${LIST}/1`,
        `${LIST}/2`,
        `${SECOND}/1`,
      ]);
    }
  });

  it("says so when its annotations name no Manifest", async () => {
    const lone = {
      ...list,
      resources: [
        { ...comment(`${LIST}/1`, "Dear friend", pages[0]), on: pages[0] },
      ],
    };
    const clover = createClover({ request: { fetch: mockFetch({}) } });
    await clover.load(lone);
    const { status, error } = clover.store.get();
    expect(status).toBe("error");
    expect(error?.message).toBe("The annotations name no Manifest");
  });
});

// Cookbook 0540: one content state naming two Canvases, each from its own Manifest.
describe("createClover: a content state's several targets", () => {
  const [colosseum, monuments] = compareJson.target;
  const table = {
    [colosseum.partOf[0].id]: colosseumJson,
    [monuments.partOf[0].id]: monumentsJson,
  };
  const current = (clover: ReturnType<typeof createClover>) => {
    const { targets, targetIndex, manifest, canvasId } = clover.store.get();
    return selectTargetIndex(targets, targetIndex, manifest, canvasId);
  };

  it("opens on the first, holding them all, each to be gone to in turn", async () => {
    const onManifestChange = vi.fn();
    const clover = createClover({
      request: { fetch: mockFetch(table) },
      onManifestChange,
    });
    await clover.load(encode(compareJson));
    const { targets, manifest, canvasId } = clover.store.get();
    expect(targets?.items.map((target) => target.canvasId)).toEqual([
      colosseum.id,
      monuments.id,
    ]);
    expect(manifest?.id).toBe(colosseumJson.id);
    expect(canvasId).toBe(colosseum.id);
    // Current, though the Manifest's own id is not the address it was named by.
    expect(current(clover)).toBe(0);

    clover.goToTarget(1);
    await vi.waitFor(() =>
      expect(clover.store.get().manifest?.id).toBe(monumentsJson.id),
    );
    // At its Canvas, the second of its two, not its first.
    expect(clover.store.get().canvasId).toBe(monuments.id);
    expect(current(clover)).toBe(1);
    expect(onManifestChange).toHaveBeenLastCalledWith(monuments.partOf[0].id);
    // The set holds through the move.
    expect(clover.store.get().targets?.items).toHaveLength(2);

    clover.goToTarget(0);
    // The one gone to is current at once, while its Manifest loads.
    expect(clover.store.get().manifest).toBeNull();
    expect(current(clover)).toBe(0);
    await vi.waitFor(() =>
      expect(clover.store.get().manifest?.id).toBe(colosseumJson.id),
    );
    expect(clover.store.get().canvasId).toBe(colosseum.id);
    expect(current(clover)).toBe(0);
  });

  it("holds no set for one target, nor for other content", async () => {
    const clover = createClover({ request: { fetch: mockFetch(table) } });
    await clover.load(encode({ ...compareJson, target: [colosseum] }));
    expect(clover.store.get().targets).toBeNull();
    await clover.load(colosseum.partOf[0].id);
    expect(clover.store.get().targets).toBeNull();
  });

  it("names none current where the reader moves to a view none names", async () => {
    const clover = createClover({ request: { fetch: mockFetch(table) } });
    await clover.load(encode(compareJson));
    clover.goToTarget(1);
    await vi.waitFor(() =>
      expect(clover.store.get().manifest?.id).toBe(monumentsJson.id),
    );
    expect(current(clover)).toBe(1);
    // The Manifest's other Canvas, the Temple of Vesta, is not a target.
    clover.goTo(selectSequence(clover.store.get().manifest).canvases[0].id);
    expect(current(clover)).toBe(-1);
  });
});

describe("createClover: page layout", () => {
  it("lays the pages out one or two at a time, or as the Manifest says, on the same Canvas", async () => {
    const clover = createClover();
    await clover.load(bookJson);
    const views = () => selectSequence(clover.store.get().manifest).views;
    const declared = views();
    expect(clover.store.get().declaredLayout).toBe("paged");
    expect(declared.some((view) => view.length === 2)).toBe(true);
    clover.goTo(canvasIds[2]);

    clover.setPageLayout("individuals");
    expect(views()).toHaveLength(canvasIds.length);
    expect(clover.store.get().canvasId).toBe(canvasIds[2]);

    clover.setPageLayout("paged");
    expect(views()).toEqual(declared);

    clover.setPageLayout("auto");
    expect(views()).toEqual(declared);
    expect(clover.store.get().pageLayout).toBe("auto");
  });
});
