import { describe, expect, it, vi } from "vitest";
import { trackDisplayed, type DisplayedWork } from "./displayed";

const COLLECTION = "https://api.example.org/search?as=iiif";
const NEXT_PAGE = "https://api.example.org/search?as=iiif&page=2";
const FIRST = "https://api.example.org/works/first?as=iiif";
const SECOND = "https://api.example.org/works/second?as=iiif";
const THIRD = "https://api.example.org/works/third?as=iiif";

const manifest = (id: string, label: string) => ({
  id,
  type: "Manifest",
  label: { none: [label] },
  metadata: [{ label: { none: ["Creator"] }, value: { none: ["Someone"] } }],
  items: [{ id: `${id}/canvas/1`, type: "Canvas" }],
});

const member = (id: string, label: string) => ({
  id,
  type: "Manifest",
  label: { none: [label] },
});

const collection = {
  id: COLLECTION,
  type: "Collection",
  label: { none: ["Search results"] },
  items: [
    member(FIRST, "First"),
    member(SECOND, "Second"),
    { id: NEXT_PAGE, type: "Collection", label: { none: ["Next page"] } },
  ],
};

const nextPage = {
  id: NEXT_PAGE,
  type: "Collection",
  label: { none: ["Search results"] },
  items: [member(THIRD, "Third")],
};

const json = (body: unknown, type = "application/json") =>
  new Response(JSON.stringify(body), { headers: { "content-type": type } });

/** A tracker over a `fetch` that answers each address with what `answers` has for it. */
const tracker = (answers: Record<string, () => Response>) => {
  const said: Array<DisplayedWork | null> = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const answer = answers[String(input)];
    if (!answer) throw new TypeError("Failed to fetch");
    return answer();
  });
  const displayed = trackDisplayed((next) => said.push(next), fetcher);
  return { displayed, said, last: () => said[said.length - 1], fetcher };
};

describe("trackDisplayed", () => {
  it("says a Manifest is displayed as the Viewer loads it", async () => {
    const { displayed, said, last } = tracker({
      [FIRST]: () => json(manifest(FIRST, "First")),
    });

    await displayed.fetch(FIRST);

    expect(said).toHaveLength(1);
    expect(last()).toMatchObject({
      source: "content",
      work: { id: FIRST, type: "Manifest", label: "First", itemCount: 1 },
    });

    // The content state names the same Manifest, however often its view moves.
    displayed.shows(FIRST);
    displayed.shows(FIRST);
    expect(said).toHaveLength(1);
  });

  it("gives Clover each answer as it came", async () => {
    const answer = json(manifest(FIRST, "First"));
    const { displayed } = tracker({ [FIRST]: () => answer });

    const response = await displayed.fetch(FIRST);

    expect(response).toBe(answer);
    expect(response.bodyUsed).toBe(false);
    await expect(response.json()).resolves.toMatchObject({ id: FIRST });
  });

  it("passes on what Clover asks with", async () => {
    const { displayed, fetcher } = tracker({
      [FIRST]: () => json(manifest(FIRST, "First")),
    });
    const init = { headers: { Accept: "application/ld+json" } };

    await displayed.fetch(FIRST, init);

    expect(fetcher).toHaveBeenCalledWith(FIRST, init);
  });

  it("reads only answers that are JSON", async () => {
    const tile = new Response("not read", {
      headers: { "content-type": "image/jpeg" },
    });
    const clone = vi.spyOn(tile, "clone");
    const { displayed, said } = tracker({
      "https://iiif.example.org/tile.jpg": () => tile,
    });

    await displayed.fetch("https://iiif.example.org/tile.jpg");

    expect(clone).not.toHaveBeenCalled();
    expect(said).toHaveLength(0);
  });

  it("reads a Manifest served as plain text, asked for as Clover asks", async () => {
    const { displayed, last } = tracker({
      [FIRST]: () => json(manifest(FIRST, "First"), "text/plain"),
    });

    await displayed.fetch(FIRST, {
      headers: { Accept: "application/ld+json, application/json" },
    });

    expect(last()?.work.id).toBe(FIRST);
  });

  it("leaves a 3D model's JSON unread", async () => {
    const model = json({ asset: { version: "2.0" } }, "model/gltf+json");
    const clone = vi.spyOn(model, "clone");
    const { displayed } = tracker({
      "https://example.org/model.gltf": () => model,
    });

    await displayed.fetch("https://example.org/model.gltf");

    expect(clone).not.toHaveBeenCalled();
  });

  it("says nothing of an answer that failed, or is not JSON after all", async () => {
    const { displayed, said } = tracker({
      [FIRST]: () => new Response("Not found", { status: 404 }),
      [SECOND]: () =>
        new Response("<html>", {
          headers: { "content-type": "application/json" },
        }),
    });

    await displayed.fetch(FIRST);
    const response = await displayed.fetch(SECOND);

    expect(said).toHaveLength(0);
    // Clover reads it, and says what is wrong.
    await expect(response.text()).resolves.toBe("<html>");
  });

  it("says nothing of JSON that is no resource the Viewer shows", async () => {
    const answers = [
      { id: "https://iiif.example.org/range/1", type: "Range", items: [] },
      { "@id": "https://iiif.example.org/sequence/1", "@type": "sc:Sequence" },
      { id: "https://iiif.example.org/thing", type: "constructor" },
      { hello: "world" },
      [1, 2, 3],
      "text",
      null,
    ];
    const { displayed, said } = tracker(
      Object.fromEntries(
        answers.map((answer, index) => [
          `https://example.org/${index}`,
          () => json(answer),
        ]),
      ),
    );

    for (const index of answers.keys()) {
      await displayed.fetch(`https://example.org/${index}`);
    }
    displayed.status("error");

    expect(said).toHaveLength(0);
  });

  it("says a Collection's first Manifest was opened by default", async () => {
    const { displayed, said, last } = tracker({
      [COLLECTION]: () => json(collection),
      [FIRST]: () => json(manifest(FIRST, "First")),
    });

    await displayed.fetch(COLLECTION);
    // Before a Manifest is open, the Collection is what the Viewer displays.
    expect(last()).toMatchObject({
      source: "content",
      work: { id: COLLECTION, type: "Collection", itemCount: 3 },
    });

    // Named by the content state before it has loaded: the Collection's own entry.
    displayed.shows(FIRST);
    expect(last()).toMatchObject({
      source: "collection-default",
      work: { id: FIRST, label: "First", metadata: [] },
    });

    await displayed.fetch(FIRST);
    expect(last()).toMatchObject({
      source: "collection-default",
      work: { id: FIRST, metadata: [{ label: "Creator", value: "Someone" }] },
    });
    expect(said).toHaveLength(3);
  });

  it("says a Manifest someone moved to was their choice", async () => {
    const { displayed, last } = tracker({
      [COLLECTION]: () => json(collection),
      [FIRST]: () => json(manifest(FIRST, "First")),
      [SECOND]: () => json(manifest(SECOND, "Second")),
    });

    await displayed.fetch(COLLECTION);
    displayed.shows(FIRST);
    await displayed.fetch(FIRST);

    displayed.shows(SECOND);
    await displayed.fetch(SECOND);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: SECOND, label: "Second" },
    });

    // Back to the one the Viewer opened first: now it is chosen.
    displayed.shows(FIRST);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: FIRST },
    });
  });

  it("says the first Manifest of a Collection entered from another was opened by default", async () => {
    const { displayed, last } = tracker({
      [COLLECTION]: () => json(collection),
      [NEXT_PAGE]: () => json(nextPage),
    });

    await displayed.fetch(COLLECTION);
    displayed.shows(FIRST);
    displayed.shows(SECOND);

    await displayed.fetch(NEXT_PAGE);
    displayed.shows(THIRD);

    expect(last()).toMatchObject({
      source: "collection-default",
      work: { id: THIRD, label: "Third" },
    });
  });

  it("says a Manifest the Viewer moved to after a Collection opened on the same one was chosen", async () => {
    const { displayed, last } = tracker({
      [COLLECTION]: () => json(collection),
      [NEXT_PAGE]: () =>
        json({
          ...nextPage,
          items: [member(FIRST, "First"), member(THIRD, "Third")],
        }),
    });

    await displayed.fetch(COLLECTION);
    displayed.shows(FIRST);
    // A Collection entered, whose first member is the Manifest already shown.
    await displayed.fetch(NEXT_PAGE);
    displayed.shows(FIRST);
    // So the next move is someone's, not the Collection's default.
    displayed.shows(THIRD);

    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: THIRD },
    });
  });

  it("says the Gallery's grid shows the Collection, until a cell opens a Manifest over it", async () => {
    const { displayed, said, last } = tracker({
      [COLLECTION]: () => json(collection),
      [FIRST]: () => json(manifest(FIRST, "First")),
      [SECOND]: () => json(manifest(SECOND, "Second")),
    });
    displayed.grid(true);

    await displayed.fetch(COLLECTION);
    // The Root opens the first member behind the grid, which is still all that shows.
    await displayed.fetch(FIRST);
    displayed.shows(FIRST);
    expect(last()).toMatchObject({
      source: "content",
      work: { id: COLLECTION, type: "Collection" },
    });
    expect(said).toHaveLength(1);

    // The first cell, opened: the Manifest the Root opened, now someone's choice.
    displayed.grid(false);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: FIRST, label: "First" },
    });

    // Closed, the grid again. Another cell, opened: its own Manifest.
    displayed.grid(true);
    expect(last()).toMatchObject({
      source: "content",
      work: { id: COLLECTION },
    });
    displayed.grid(false);
    displayed.shows(SECOND);
    await displayed.fetch(SECOND);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: SECOND, label: "Second" },
    });
  });

  it("says a Gallery's cell was chosen, though pressed before the one behind it was said", async () => {
    const { displayed, last } = tracker({
      [COLLECTION]: () => json(collection),
      [SECOND]: () => json(manifest(SECOND, "Second")),
    });
    displayed.grid(true);
    await displayed.fetch(COLLECTION);

    displayed.grid(false);
    await displayed.fetch(SECOND);
    displayed.shows(SECOND);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: SECOND, label: "Second" },
    });
  });

  it("says the same of a cell whose Manifest is on its way", async () => {
    let answer: (response: Response) => void = () => {};
    const said: Array<DisplayedWork | null> = [];
    const displayed = trackDisplayed((next) => said.push(next), (async (
      input: RequestInfo | URL,
    ) =>
      String(input) === COLLECTION
        ? json(collection)
        : new Promise<Response>((resolve) => {
            answer = resolve;
          })) as typeof fetch);
    displayed.grid(true);
    await displayed.fetch(COLLECTION);
    const first = displayed.fetch(FIRST);

    // Its own cell: nothing more is asked for, and what was on its way is what opens.
    displayed.grid(false);
    answer(json(manifest(FIRST, "First")));
    await first;
    displayed.shows(FIRST);
    expect(said[said.length - 1]).toMatchObject({
      source: "collection-selection",
      work: { id: FIRST, label: "First" },
    });
  });

  it("knows a Collection entered by a cell pressed before a Manifest was said", async () => {
    const TOP = "https://api.example.org/collections?as=iiif";
    const { displayed, last } = tracker({
      [TOP]: () =>
        json({
          id: TOP,
          type: "Collection",
          label: { none: ["Every collection"] },
          items: [
            { id: COLLECTION, type: "Collection", label: collection.label },
          ],
        }),
      [COLLECTION]: () => json(collection),
      [FIRST]: () => json(manifest(FIRST, "First")),
    });
    displayed.grid(true);
    await displayed.fetch(TOP);

    displayed.grid(false);
    await displayed.fetch(COLLECTION);
    await displayed.fetch(FIRST);
    displayed.shows(FIRST);
    // The Collection was chosen. Its first Manifest opened by itself.
    expect(last()).toMatchObject({
      source: "collection-default",
      work: { id: FIRST },
    });

    displayed.grid(true);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: COLLECTION },
    });
  });

  it("says the Gallery's grid shows a Collection entered from its lightbox, once it closes", async () => {
    const TOP = "https://api.example.org/collections?as=iiif";
    const { displayed, last } = tracker({
      [TOP]: () =>
        json({
          id: TOP,
          type: "Collection",
          label: { none: ["Every collection"] },
          items: [
            { id: COLLECTION, type: "Collection", label: collection.label },
          ],
        }),
      [COLLECTION]: () => json(collection),
      [FIRST]: () => json(manifest(FIRST, "First")),
    });
    displayed.grid(true);

    // Clover finds a first Manifest in the Collection inside: the grid is still the top's.
    await displayed.fetch(TOP);
    await displayed.fetch(COLLECTION);
    await displayed.fetch(FIRST);
    displayed.shows(FIRST);
    expect(last()).toMatchObject({ source: "content", work: { id: TOP } });

    // Its cell, opened: Clover enters it, and opens its first Manifest again.
    displayed.grid(false);
    await displayed.fetch(COLLECTION);
    await displayed.fetch(FIRST);
    displayed.shows(FIRST);
    expect(last()).toMatchObject({ work: { id: FIRST } });

    // Closed, the grid behind it is the Collection entered.
    displayed.grid(true);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: COLLECTION, type: "Collection", label: "Search results" },
    });

    // Opened again, on its second member: chosen, not the Collection's default.
    displayed.grid(false);
    displayed.shows(SECOND);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: SECOND },
    });

    // Given something else, it forgets the Collection entered: the grid is what is given.
    displayed.reset(manifest(THIRD, "Third"));
    displayed.grid(true);
    expect(last()).toMatchObject({ source: "content", work: { id: THIRD } });
  });

  it("finds a Manifest by the address it was asked for at", async () => {
    const asked = "https://example.org/redirected";
    const { displayed, last } = tracker({
      [asked]: () => json(manifest(FIRST, "First")),
    });

    await displayed.fetch(asked);
    displayed.shows(asked);

    expect(last()?.work.id).toBe(FIRST);
  });

  it("forgets what it kept when the Viewer is given something else", async () => {
    const { displayed, said, last } = tracker({
      [COLLECTION]: () => json(collection),
      [SECOND]: () => json(manifest(SECOND, "Second")),
    });

    await displayed.fetch(COLLECTION);
    displayed.shows(FIRST);
    displayed.reset();
    expect(last()).toBeNull();

    await displayed.fetch(SECOND);
    displayed.shows(SECOND);
    expect(last()).toMatchObject({ source: "content", work: { id: SECOND } });
    expect(said).toHaveLength(4);
  });

  it("keeps a resource the Viewer was given itself, with nothing to ask for", () => {
    const { displayed, last, fetcher } = tracker({});

    displayed.reset(manifest(FIRST, "First"));

    expect(fetcher).not.toHaveBeenCalled();
    expect(last()).toMatchObject({
      source: "content",
      work: { id: FIRST, label: "First" },
    });
  });

  it("keeps a resource given itself as JSON's text, as a layout's code writes one", () => {
    const { displayed, last, fetcher } = tracker({});

    displayed.reset(`  ${JSON.stringify(manifest(FIRST, "First"), null, 2)}\n`);

    expect(fetcher).not.toHaveBeenCalled();
    expect(last()).toMatchObject({
      source: "content",
      work: { id: FIRST, label: "First" },
    });
  });

  it("keeps nothing of an address, a content state in base64url, or text that is not JSON", () => {
    for (const content of [FIRST, "eyJpZCI6ImEifQ", "{ not json", "[1, 2]"]) {
      const { displayed, said, fetcher } = tracker({});
      displayed.reset(content);
      expect(fetcher).not.toHaveBeenCalled();
      expect(said, content).toEqual([]);
    }
  });

  it("follows what JSON's text only names, as Clover asks for it", async () => {
    const { displayed, last } = tracker({
      [FIRST]: () => json(manifest(FIRST, "First")),
    });

    displayed.reset(JSON.stringify({ id: FIRST, type: "Manifest" }));
    expect(last()).toBeUndefined();
    await displayed.fetch(FIRST);

    expect(last()).toMatchObject({
      source: "content",
      work: { id: FIRST, label: "First" },
    });
  });

  it("says nothing is displayed where Clover shows an error in its place", async () => {
    const { displayed, said, last } = tracker({
      [FIRST]: () => json(manifest(FIRST, "First")),
      [SECOND]: () => json(manifest(SECOND, "Second")),
    });

    // It answered, and is on its way to the screen.
    await displayed.fetch(FIRST);
    expect(last()?.work.id).toBe(FIRST);

    // Clover could not show it after all.
    displayed.status("error");
    expect(last()).toBeNull();
    expect(said).toHaveLength(2);

    // Given something else, it starts again.
    displayed.reset();
    await displayed.fetch(SECOND);
    expect(last()).toMatchObject({ source: "content", work: { id: SECOND } });
  });

  it("says a Manifest chosen after one that would not load was a choice", async () => {
    const { displayed, last } = tracker({
      [COLLECTION]: () => json(collection),
      [FIRST]: () => json(manifest(FIRST, "First")),
    });

    await displayed.fetch(COLLECTION);
    await displayed.fetch(FIRST);
    displayed.status("ready");
    displayed.shows(FIRST);
    expect(last()).toMatchObject({ source: "collection-default" });

    // Someone moves to a member that will not load: an error is in the first's place.
    displayed.status("loading");
    displayed.status("error");
    expect(last()).toBeNull();

    // And back to the first, which Clover loads again.
    displayed.status("loading");
    expect(last()).toBeNull();
    displayed.status("ready");
    displayed.shows(FIRST);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: FIRST, label: "First" },
    });
  });
});

const P2 = "http://iiif.io/api/presentation/2/context.json";
const CANVAS = "https://iiif.example.org/maps/1/canvas";
const NOTES = "https://iiif.example.org/annotations/notes";
const NOTES_PAGE = "https://iiif.example.org/annotations/notes/1";
const SERVICE = "https://images.example.org/iiif/3/sheet-1";
const PAGE_1 = "https://api.example.org/search?as=iiif&members=1";
const PAGE_2 = "https://api.example.org/search?as=iiif&members=2";

/** A page of annotations made apart from any Manifest, on a Canvas of `FIRST`. */
const notes = (motivation = "commenting") => ({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: NOTES_PAGE,
  type: "AnnotationPage",
  label: { en: ["Notes"] },
  items: [
    {
      id: `${NOTES_PAGE}/1`,
      type: "Annotation",
      motivation,
      body: { type: "TextualBody", value: "A note" },
      target: {
        id: `${FIRST}/canvas/1`,
        type: "Canvas",
        partOf: [{ id: FIRST, type: "Manifest" }],
      },
    },
  ],
});

const service = {
  "@context": "http://iiif.io/api/image/3/context.json",
  id: SERVICE,
  type: "ImageService3",
  protocol: "http://iiif.io/api/image",
  profile: "level1",
  width: 6000,
  height: 4000,
};

describe("trackDisplayed, of every resource the Viewer opens", () => {
  it("says a Presentation 2 Manifest is displayed, by the id it has there", async () => {
    const { displayed, said, last } = tracker({
      [FIRST]: () =>
        json({
          "@context": P2,
          "@id": FIRST,
          "@type": "sc:Manifest",
          label: "First",
          description: "As many publishers still give one.",
          metadata: [{ label: "Creator", value: "Someone" }],
          sequences: [
            {
              canvases: [
                { "@id": `${FIRST}/canvas/1`, "@type": "sc:Canvas" },
                { "@id": `${FIRST}/canvas/2`, "@type": "sc:Canvas" },
              ],
            },
          ],
        }),
    });

    await displayed.fetch(FIRST);

    expect(last()).toEqual({
      source: "content",
      work: {
        id: FIRST,
        type: "Manifest",
        label: "First",
        summary: "As many publishers still give one.",
        itemCount: 2,
        metadata: [{ label: "Creator", value: "Someone" }],
        partOf: [],
      },
    });

    // Clover's content state names it by the same id, whichever version it came in.
    displayed.status("ready");
    displayed.shows(FIRST);
    expect(said).toHaveLength(1);
  });

  it("finds a Presentation 2 Collection's members", async () => {
    const entry = (id: string, label: string) => ({
      "@id": id,
      "@type": "sc:Manifest",
      label,
    });
    const { displayed, last } = tracker({
      [COLLECTION]: () =>
        json({
          "@context": P2,
          "@id": COLLECTION,
          "@type": "sc:Collection",
          label: "Search results",
          manifests: [entry(FIRST, "First"), entry(SECOND, "Second")],
        }),
    });

    await displayed.fetch(COLLECTION);
    expect(last()).toMatchObject({
      source: "content",
      work: { id: COLLECTION, type: "Collection", itemCount: 2 },
    });

    displayed.shows(FIRST);
    expect(last()).toMatchObject({
      source: "collection-default",
      work: { id: FIRST, type: "Manifest", label: "First" },
    });

    displayed.shows(SECOND);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: SECOND, type: "Manifest", label: "Second" },
    });
  });

  it("finds a member on a page of a Collection that lists its members in pages", async () => {
    const { displayed, said, last } = tracker({
      [COLLECTION]: () =>
        json({
          id: COLLECTION,
          type: "Collection",
          label: { none: ["Search results"] },
          total: 3,
          first: { id: PAGE_1, type: "CollectionPage" },
        }),
      [PAGE_1]: () =>
        json({
          id: PAGE_1,
          type: "CollectionPage",
          partOf: [{ id: COLLECTION, type: "Collection" }],
          next: { id: PAGE_2, type: "CollectionPage" },
          items: [member(FIRST, "First"), member(SECOND, "Second")],
        }),
      [PAGE_2]: () =>
        json({
          id: PAGE_2,
          type: "CollectionPage",
          items: [member(THIRD, "Third")],
        }),
    });

    await displayed.fetch(COLLECTION);
    // It lists none of its own: the total it gives.
    expect(last()).toMatchObject({
      source: "content",
      work: { id: COLLECTION, type: "Collection", itemCount: 3 },
    });

    await displayed.fetch(PAGE_1);
    await displayed.fetch(PAGE_2);
    expect(said).toHaveLength(1);

    displayed.shows(FIRST);
    expect(last()).toMatchObject({
      source: "collection-default",
      work: { id: FIRST, label: "First" },
    });

    displayed.shows(THIRD);
    expect(last()).toMatchObject({
      source: "collection-selection",
      work: { id: THIRD, label: "Third" },
    });
  });

  it("finds a member on the first page a Collection comes with", () => {
    const { displayed, last } = tracker({});

    displayed.reset({
      id: COLLECTION,
      type: "Collection",
      total: 1,
      first: {
        id: PAGE_1,
        type: "CollectionPage",
        items: [member(FIRST, "First")],
      },
    });
    displayed.shows(FIRST);

    expect(last()).toMatchObject({
      source: "collection-default",
      work: { id: FIRST, label: "First" },
    });
  });

  it("says a Canvas given itself is displayed, once Clover has it shown", async () => {
    const { displayed, said, last } = tracker({
      [CANVAS]: () =>
        json({
          "@context": "http://iiif.io/api/presentation/3/context.json",
          id: CANVAS,
          type: "Canvas",
          label: { en: ["A map"] },
          width: 6000,
          height: 4000,
          partOf: [
            { id: FIRST, type: "Manifest", label: { en: ["An atlas"] } },
          ],
          items: [{ id: `${CANVAS}/page`, type: "AnnotationPage", items: [] }],
        }),
    });

    await displayed.fetch(CANVAS);
    displayed.status("loading");
    // It may yet be one Clover cannot show.
    expect(said).toHaveLength(0);

    displayed.status("ready");
    expect(last()).toEqual({
      source: "content",
      work: {
        id: CANVAS,
        type: "Canvas",
        label: "A map",
        itemCount: 1,
        metadata: [],
        partOf: [{ id: FIRST, label: "An atlas" }],
      },
    });
    expect(said).toHaveLength(1);
  });

  it.each([
    ["a Timeline", { id: CANVAS, type: "Timeline", duration: 60, items: [] }],
    ["a Scene", { id: CANVAS, type: "Scene", items: [] }],
    [
      "a Presentation 2 Canvas",
      { "@context": P2, "@id": CANVAS, "@type": "sc:Canvas", label: "A map" },
    ],
    // All its own address answers with, and no word of where else it is found.
    [
      "a Canvas with nothing of its own to draw",
      { id: CANVAS, type: "Canvas" },
    ],
  ])("says %s given itself is displayed", async (_name, resource) => {
    const { displayed, last } = tracker({ [CANVAS]: () => json(resource) });

    await displayed.fetch(CANVAS);
    displayed.status("ready");

    expect(last()).toMatchObject({
      source: "content",
      work: {
        id: CANVAS,
        type: expect.stringMatching(/^(Canvas|Timeline|Scene)$/),
      },
    });
  });

  it("follows a Canvas only named to its Manifest", async () => {
    const { displayed, said, last } = tracker({
      // As its address answers: a Canvas that says where it is found, and no more.
      [CANVAS]: () =>
        json({
          id: CANVAS,
          type: "Canvas",
          partOf: [{ id: FIRST, type: "Manifest" }],
        }),
      [FIRST]: () => json(manifest(FIRST, "First")),
    });

    await displayed.fetch(CANVAS);
    expect(said).toHaveLength(0);

    await displayed.fetch(FIRST);
    displayed.status("ready");
    displayed.shows(FIRST);
    expect(last()).toMatchObject({
      source: "content",
      work: { id: FIRST, type: "Manifest", label: "First" },
    });
    expect(said).toHaveLength(1);
  });

  it("follows a Canvas named by the content itself to what its address answers", async () => {
    const { displayed, said, last } = tracker({
      [CANVAS]: () => json({ id: CANVAS, type: "Canvas", items: [] }),
    });

    // A content state's target, given as the content: a Canvas only named.
    displayed.reset({ id: CANVAS, type: "Canvas" });
    displayed.status("loading");
    expect(said).toHaveLength(0);

    await displayed.fetch(CANVAS);
    displayed.status("ready");
    expect(last()).toMatchObject({
      source: "content",
      work: { id: CANVAS, type: "Canvas", itemCount: 0 },
    });
  });

  it("follows an annotation given alone to its Manifest", async () => {
    const state = "https://example.org/states/1";
    const { displayed, said, last } = tracker({
      [state]: () =>
        json({
          id: state,
          type: "Annotation",
          motivation: "contentState",
          target: {
            id: `${FIRST}/canvas/1`,
            type: "Canvas",
            partOf: [{ id: FIRST, type: "Manifest" }],
          },
        }),
      [FIRST]: () => json(manifest(FIRST, "First")),
    });

    await displayed.fetch(state);
    expect(said).toHaveLength(0);

    await displayed.fetch(FIRST);
    expect(last()).toMatchObject({ source: "content", work: { id: FIRST } });
  });

  it.each(["Manifest", "Collection"])(
    "says nothing of a %s only named until it has answered for itself",
    async (type) => {
      const whole =
        type === "Manifest"
          ? manifest(FIRST, "First")
          : { id: FIRST, type, label: { en: ["First"] }, items: [] };
      const { displayed, said, last } = tracker({ [FIRST]: () => json(whole) });

      displayed.reset({ id: FIRST, type, label: { en: ["Named"] } });
      displayed.status("loading");
      expect(said).toHaveLength(0);

      await displayed.fetch(FIRST);
      expect(last()).toMatchObject({
        source: "content",
        work: { id: FIRST, type, label: "First" },
      });
      expect(said).toHaveLength(1);
    },
  );

  it("says nothing of a Manifest only named that could not be had", async () => {
    const { displayed, said } = tracker({});

    displayed.reset({ id: FIRST, type: "Manifest" });
    displayed.status("loading");
    // As a network gives up: Clover has the failure as it came, and says so.
    await expect(displayed.fetch(FIRST)).rejects.toThrow("Failed to fetch");
    displayed.status("error");

    expect(said).toHaveLength(0);
  });

  it("says nothing of one address that only names another, until that answers", async () => {
    const { displayed, said, last } = tracker({
      [SECOND]: () => json({ id: FIRST, type: "Manifest" }),
      [FIRST]: () => json(manifest(FIRST, "First")),
    });

    await displayed.fetch(SECOND);
    expect(said).toHaveLength(0);

    await displayed.fetch(FIRST);
    expect(last()).toMatchObject({
      source: "content",
      work: { id: FIRST, label: "First" },
    });
  });

  it("keeps a Manifest with nothing in it that its own address answers with", async () => {
    const { displayed, last } = tracker({
      [FIRST]: () =>
        json({ id: FIRST, type: "Manifest", label: { en: ["Empty"] } }),
    });

    await displayed.fetch(FIRST);

    expect(last()).toMatchObject({
      source: "content",
      work: { id: FIRST, type: "Manifest", label: "Empty" },
    });
  });

  it("says the Manifest opened for annotations, and the annotations given", async () => {
    const { displayed, said, last } = tracker({
      [NOTES_PAGE]: () => json(notes()),
      [FIRST]: () => json(manifest(FIRST, "First")),
    });

    await displayed.fetch(NOTES_PAGE);
    await displayed.fetch(FIRST);
    // Until Clover has them shown: they may name no Manifest it can open.
    expect(said).toHaveLength(0);

    displayed.status("ready");
    expect(last()).toMatchObject({
      source: "content",
      work: { id: NOTES_PAGE, type: "AnnotationPage", label: "Notes" },
    });

    displayed.shows(FIRST);
    expect(last()).toEqual({
      source: "annotations",
      work: {
        id: FIRST,
        type: "Manifest",
        label: "First",
        itemCount: 1,
        metadata: [{ label: "Creator", value: "Someone" }],
        partOf: [],
      },
      annotations: {
        id: NOTES_PAGE,
        type: "AnnotationPage",
        label: "Notes",
        itemCount: 1,
        metadata: [],
        partOf: [],
      },
    });
  });

  it("says the Gallery's grid shows annotations given it, and a cell the Manifest it opens for them", async () => {
    const { displayed, last } = tracker({
      [NOTES_PAGE]: () => json(notes()),
      [FIRST]: () => json(manifest(FIRST, "First")),
    });
    displayed.grid(true);

    await displayed.fetch(NOTES_PAGE);
    await displayed.fetch(FIRST);
    displayed.status("ready");
    displayed.shows(FIRST);
    expect(last()).toMatchObject({
      source: "content",
      work: { id: NOTES_PAGE, type: "AnnotationPage" },
    });

    displayed.grid(false);
    expect(last()).toMatchObject({
      source: "annotations",
      work: { id: FIRST },
      annotations: { id: NOTES_PAGE },
    });
  });

  it("says the same of an AnnotationCollection, by what it says of itself", async () => {
    const { displayed, last } = tracker({
      [NOTES]: () =>
        json({
          id: NOTES,
          type: "AnnotationCollection",
          label: { en: ["Lines of text"] },
          total: 569,
          first: NOTES_PAGE,
        }),
      [NOTES_PAGE]: () => json(notes()),
      [FIRST]: () => json(manifest(FIRST, "First")),
      [SECOND]: () => json(manifest(SECOND, "Second")),
    });

    await displayed.fetch(NOTES);
    await displayed.fetch(NOTES_PAGE);
    await displayed.fetch(FIRST);
    displayed.status("ready");
    displayed.shows(FIRST);

    expect(last()).toMatchObject({
      source: "annotations",
      work: { id: FIRST, type: "Manifest" },
      annotations: {
        id: NOTES,
        type: "AnnotationCollection",
        label: "Lines of text",
        itemCount: 569,
      },
    });

    // Its annotations may be on more Manifests than one: each is opened for them.
    await displayed.fetch(SECOND);
    displayed.shows(SECOND);
    expect(last()).toMatchObject({
      source: "annotations",
      work: { id: SECOND },
      annotations: { id: NOTES },
    });
  });

  it("says annotations that are the content themselves are what is displayed", async () => {
    // Georeferenced maps: Clover shows them as a Manifest it makes, under their own id.
    const { displayed, said, last } = tracker({
      [NOTES_PAGE]: () => json(notes("georeferencing")),
    });

    await displayed.fetch(NOTES_PAGE);
    displayed.status("ready");
    displayed.shows(NOTES_PAGE);

    expect(last()).toMatchObject({
      source: "content",
      work: { id: NOTES_PAGE, type: "AnnotationPage", label: "Notes" },
    });
    expect(last()).not.toHaveProperty("annotations");
    expect(said).toHaveLength(1);
  });

  it("says nothing of annotations Clover could not show", async () => {
    const { displayed, said } = tracker({
      // Annotations that name no Manifest.
      [NOTES_PAGE]: () =>
        json({ id: NOTES_PAGE, type: "AnnotationPage", items: [] }),
      // Presentation 2's, which Clover does not open given alone.
      [NOTES]: () =>
        json({
          "@context": P2,
          "@id": NOTES,
          "@type": "sc:AnnotationList",
          resources: [],
        }),
    });

    await displayed.fetch(NOTES_PAGE);
    displayed.status("error");

    displayed.reset();
    await displayed.fetch(NOTES);
    displayed.status("error");

    expect(said).toHaveLength(0);
  });

  it("says an image service given itself is displayed", async () => {
    const { displayed, said, last } = tracker({
      [`${SERVICE}/info.json`]: () => json(service),
    });

    await displayed.fetch(`${SERVICE}/info.json`);
    expect(said).toHaveLength(0);

    displayed.status("ready");
    expect(last()).toEqual({
      source: "content",
      work: {
        id: SERVICE,
        type: "ImageService3",
        label: "",
        metadata: [],
        partOf: [],
      },
    });

    // Clover shows it as a Manifest it makes, under the service's own id, and asks for
    // its sizes again as it draws the image.
    displayed.shows(SERVICE);
    await displayed.fetch(`${SERVICE}/info.json`);
    expect(said).toHaveLength(1);
  });

  it("keeps a Manifest as what is displayed, as Clover asks for its images' sizes", async () => {
    const { displayed, said, last } = tracker({
      [FIRST]: () => json(manifest(FIRST, "First")),
      [`${SERVICE}/info.json`]: () => json(service),
    });

    await displayed.fetch(FIRST);
    await displayed.fetch(`${SERVICE}/info.json`);
    displayed.status("ready");

    expect(last()).toMatchObject({ source: "content", work: { id: FIRST } });
    expect(said).toHaveLength(1);
  });

  it("keeps a Presentation 2 resource the Viewer was given itself", () => {
    const { displayed, last } = tracker({});

    displayed.reset({ "@id": FIRST, "@type": "sc:Manifest", label: "First" });

    expect(last()).toMatchObject({
      source: "content",
      work: { id: FIRST, type: "Manifest", label: "First" },
    });
  });

  it("waits again for what stands in a Manifest's place, given something else", async () => {
    const other = "https://iiif.example.org/maps/2/canvas";
    const { displayed, said, last } = tracker({
      [CANVAS]: () => json({ id: CANVAS, type: "Canvas", items: [] }),
      [other]: () => json({ id: other, type: "Canvas", items: [] }),
    });

    await displayed.fetch(CANVAS);
    displayed.status("ready");
    expect(last()?.work.id).toBe(CANVAS);

    displayed.reset();
    expect(last()).toBeNull();
    await displayed.fetch(other);
    expect(last()).toBeNull();

    displayed.status("loading");
    displayed.status("ready");
    expect(last()?.work.id).toBe(other);
    expect(said).toHaveLength(3);
  });
});
