import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { LIMITS, mediaType, structureOf } from "./structure";

const mock = (name: string, file = "manifest.json") =>
  JSON.parse(
    readFileSync(
      path.resolve(__dirname, "../../../public/mocks", name, file),
      "utf8",
    ),
  );

/** A Presentation 2 Manifest, as 2's resources are written. */
const PRESENTATION_2 = {
  "@context": "http://iiif.io/api/presentation/2/context.json",
  "@id": "https://example.org/iiif/book/manifest",
  "@type": "sc:Manifest",
  label: "A book",
  description: "Its description.",
  attribution: "Its attribution.",
  license: "https://creativecommons.org/licenses/by/4.0/",
  within: "https://example.org/iiif/collection",
  viewingHint: "paged",
  viewingDirection: "right-to-left",
  service: {
    "@context": "http://iiif.io/api/search/1/context.json",
    "@id": "https://example.org/iiif/book/search",
    profile: "http://iiif.io/api/search/1/search",
  },
  sequences: [
    {
      "@type": "sc:Sequence",
      canvases: [1, 2, 3].map((page) => ({
        "@id": `https://example.org/iiif/book/canvas/p${page}`,
        "@type": "sc:Canvas",
        label: `p. ${page}`,
        images: [
          {
            "@type": "oa:Annotation",
            motivation: "sc:painting",
            resource: {
              "@id": `https://example.org/iiif/book/p${page}/full/full/0/default.jpg`,
              "@type": "dctypes:Image",
              format: "image/jpeg",
              service: {
                "@context": "http://iiif.io/api/image/2/context.json",
                "@id": `https://example.org/iiif/book/p${page}`,
                profile: "http://iiif.io/api/image/2/level2.json",
              },
            },
            on: `https://example.org/iiif/book/canvas/p${page}`,
          },
        ],
        otherContent: [
          {
            "@id": `https://example.org/iiif/book/list/p${page}`,
            "@type": "sc:AnnotationList",
          },
        ],
      })),
    },
  ],
  structures: [
    { "@id": "https://example.org/iiif/book/range/r1", "@type": "sc:Range" },
    { "@id": "https://example.org/iiif/book/range/r2", "@type": "sc:Range" },
  ],
};

describe("structureOf", () => {
  it("reads Presentation 3: containers, what paints them, services, annotations, Ranges", () => {
    expect(structureOf(mock("paged"))).toMatchObject({
      type: "Manifest",
      version: 3,
      containers: { Canvas: 31, Timeline: 0, Scene: 0 },
      painting: { image: 31 },
      formats: ["image/tiff"],
      services: ["image-3", "image-level-2", "search-2"],
      annotations: { motivations: ["tagging"] },
      ranges: 20,
      behavior: ["paged"],
      placeholder: 31,
      properties: expect.arrayContaining(["label", "metadata", "provider"]),
    });
  });

  it("reads Presentation 4: a Scene painted with a model through a SpecificResource", () => {
    expect(structureOf(mock("esu-shrine"))).toMatchObject({
      version: 4,
      containers: { Scene: 1 },
      painting: { model: 1 },
      formats: ["model/gltf-binary"],
    });
  });

  it("reads Presentation 2: sequences, images, viewingHint, otherContent and 2's names", () => {
    expect(structureOf(PRESENTATION_2)).toMatchObject({
      type: "Manifest",
      version: 2,
      containers: { Canvas: 3 },
      painting: { image: 3 },
      formats: ["image/jpeg"],
      services: ["image-2", "image-level-2", "search-1"],
      annotations: { embedded: 0, referenced: 3 },
      ranges: 2,
      behavior: ["paged"],
      viewingDirection: "right-to-left",
      properties: expect.arrayContaining([
        "label",
        "summary",
        "requiredStatement",
        "rights",
        "partOf",
      ]),
    });
  });

  it("finds captions, plain-text transcripts, georeferencing, a place and a search service", () => {
    expect(structureOf(mock("transcripts"))).toMatchObject({
      painting: { video: 1 },
      captions: 1,
      transcripts: 1,
      renderings: 1,
    });
    // The township map has no navPlace (Mat, 2026-11-12); the bus's slide has one.
    expect(structureOf(mock("georeference"))).toMatchObject({
      navPlace: false,
      annotations: { motivations: ["georeferencing"] },
    });
    expect(structureOf(mock("navplace"))).toMatchObject({ navPlace: true });
    expect(structureOf(mock("content-search"))).toMatchObject({
      services: expect.arrayContaining(["search-2"]),
      annotations: { referenced: 2 },
    });
  });

  it("counts a page's words, as annotations of text, apart from a recording's captions", () => {
    const supplementing = (body: unknown) => ({
      type: "Annotation",
      motivation: "supplementing",
      body,
      target: "https://example.org/canvas/1",
    });
    const structure = structureOf({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/manifest.json",
      type: "Manifest",
      items: [
        {
          id: "https://example.org/canvas/1",
          type: "Canvas",
          annotations: [
            {
              type: "AnnotationPage",
              items: [
                // A transcription and its translation, one annotation each.
                supplementing({
                  type: "TextualBody",
                  language: "ar",
                  value: "…",
                }),
                supplementing({
                  type: "TextualBody",
                  language: "en",
                  value: "…",
                }),
                // The same words in two languages at once, a Choice: one annotation.
                supplementing({
                  type: "Choice",
                  items: [
                    { type: "TextualBody", language: "en", value: "…" },
                    { type: "TextualBody", language: "fr", value: "…" },
                  ],
                }),
                // A page's text as a file of its own.
                supplementing({
                  id: "https://example.org/page.txt",
                  type: "Text",
                  format: "text/plain",
                }),
                // Captions are a recording's transcript, counted there.
                supplementing({
                  id: "https://example.org/captions.vtt",
                  type: "Text",
                  format: "text/vtt",
                }),
                // A comment is no page's text.
                {
                  type: "Annotation",
                  motivation: "commenting",
                  body: { type: "TextualBody", value: "…" },
                  target: "https://example.org/canvas/1",
                },
              ],
            },
          ],
        },
      ],
    })!;
    expect(structure).toMatchObject({
      texts: 4,
      captions: 1,
      annotations: {
        embedded: 6,
        motivations: ["supplementing", "commenting"],
      },
    });
    expect(structureOf(mock("transcripts"))).toMatchObject({ texts: 0 });
  });

  it("reads a resource by its type and Presentation's context, whatever other APIs it lists", () => {
    const api = (path: string) => `http://iiif.io/api/${path}/context.json`;
    const navPlace = api("extension/navplace");
    for (const [context, version] of [
      [[api("presentation/3"), api("image/2")], 3],
      [[api("image/2"), api("presentation/3")], 3],
      [[navPlace, api("presentation/3")], 3],
      [[api("presentation/2"), api("image/2")], 2],
      [[api("search/1"), api("presentation/2")], 2],
      [[navPlace, api("presentation/4")], 4],
    ] as const)
      expect(
        structureOf({ "@context": context, type: "Manifest", items: [] }),
      ).toMatchObject({ type: "Manifest", version });
  });

  it("counts a Collection's members by type, unread", () => {
    expect(structureOf(mock("cookbook", "collection.json"))).toMatchObject({
      type: "Collection",
      members: { Manifest: expect.any(Number), Collection: expect.any(Number) },
      containers: { Canvas: 0 },
    });
  });

  it("keeps none of the resource's words, however they are written", () => {
    const words = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/SECRET-id",
      type: "Manifest",
      label: { en: ["SECRET label"] },
      metadata: [{ label: { en: ["SECRET"] }, value: { en: ["SECRET"] } }],
      behavior: ["SECRET-behavior", "paged"],
      viewingDirection: "SECRET",
      service: [{ id: "x", type: "SECRETService", profile: "SECRET" }],
      items: [
        {
          id: "https://example.org/SECRET-canvas",
          type: "Canvas",
          items: [
            {
              type: "AnnotationPage",
              items: [
                {
                  type: "Annotation",
                  motivation: "painting",
                  body: {
                    id: "x",
                    type: "Image",
                    format: "text/<script>SECRET",
                  },
                },
              ],
            },
          ],
          annotations: [
            {
              type: "AnnotationPage",
              items: [
                {
                  type: "Annotation",
                  motivation: ["SECRET-motivation", "commenting"],
                  body: { type: "TextualBody", value: "SECRET" },
                },
              ],
            },
          ],
        },
      ],
    };
    const structure = structureOf(words)!;
    expect(JSON.stringify(structure)).not.toMatch(/SECRET|<script/i);
    expect(structure).toMatchObject({
      behavior: ["paged"],
      formats: [],
      annotations: { motivations: ["commenting"] },
    });
  });

  it("reads so much of a large resource, counting the rest", () => {
    const many = LIMITS.containers + 5;
    const structure = structureOf({
      type: "Manifest",
      items: Array.from({ length: many }, (_, at) => ({
        id: `c${at}`,
        type: "Canvas",
      })),
    })!;
    expect(structure.containers.Canvas).toBe(many);
    expect(structure.truncated).toBe(true);
  });

  it("reads nothing from JSON that is not a resource Clover shows", () => {
    expect(structureOf({ type: "Range" })).toBeUndefined();
    expect(structureOf({ type: "Image" })).toBeUndefined();
    expect(structureOf([])).toBeUndefined();
    expect(structureOf("Manifest")).toBeUndefined();
  });
});

describe("structureOf, of annotations given as the resource", () => {
  const site = (file: string) =>
    JSON.parse(
      readFileSync(path.resolve(__dirname, "../../../public", file), "utf8"),
    );

  it("counts an AnnotationPage's annotations, and the Manifests they open in", () => {
    // James Turner's tags, on the Canvases of twelve Manifests.
    expect(structureOf(site("annotations/james-turner.json"))).toMatchObject({
      type: "AnnotationPage",
      annotations: { embedded: 15, referenced: 0, motivations: ["tagging"] },
      targets: { Manifest: 12, views: 12, unnamed: 0 },
      containers: { Canvas: 0, Timeline: 0, Scene: 0 },
    });
  });

  it("reads georeferences, whose images no Manifest names", () => {
    expect(structureOf(mock("sanborn", "annotation-page.json"))).toMatchObject({
      type: "AnnotationPage",
      annotations: { embedded: 30, motivations: ["georeferencing"] },
      targets: { Manifest: 0, views: 0, unnamed: 30 },
    });
    expect(structureOf(mock("sanborn", "annotation.json"))).toMatchObject({
      type: "Annotation",
      annotations: { embedded: 1, motivations: ["georeferencing"] },
      targets: { Manifest: 0, unnamed: 1 },
    });
  });

  it("reads an AnnotationCollection by the first page it is given, and names the rest", () => {
    const collection = mock("sanborn", "annotation-collection.json");
    // Only named: its pages are unread, its total said.
    expect(structureOf(collection)).toMatchObject({
      type: "AnnotationCollection",
      annotations: { embedded: 0, referenced: 2, total: 51 },
      targets: { Manifest: 0, views: 0, unnamed: 0 },
    });
    // With its first page, 1899's, which names 1920's, its last, as its next.
    expect(
      structureOf(collection, {
        first: mock("sanborn", "evanston/1899.json"),
      }),
    ).toMatchObject({
      annotations: {
        embedded: 21,
        referenced: 1,
        motivations: ["georeferencing"],
        total: 51,
      },
      targets: { Manifest: 0, unnamed: 21 },
    });
    // Lines of text on one Manifest's first Canvas.
    expect(
      structureOf(mock("annotation-collection", "collection.json"), {
        first: mock("annotation-collection", "lines/1.json"),
      }),
    ).toMatchObject({
      annotations: { embedded: 6, motivations: ["tagging"], total: 569 },
      targets: { Manifest: 1, views: 1, unnamed: 0 },
    });
  });

  it("reads where each target is, as Clover opens it, in any version", () => {
    const canvas = (n: number) => `https://example.org/iiif/canvas/${n}`;
    const manifest = {
      id: "https://example.org/iiif/manifest",
      type: "Manifest",
    };
    const structure = structureOf({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      type: "AnnotationPage",
      next: "https://example.org/iiif/page/2",
      items: [
        // A region of a Canvas, in its Manifest; its Collection is no Manifest.
        {
          type: "Annotation",
          motivation: "commenting",
          target: {
            type: "SpecificResource",
            source: {
              id: canvas(1),
              type: "Canvas",
              partOf: [
                {
                  id: "https://example.org/iiif/collection",
                  type: "Collection",
                },
                manifest,
              ],
            },
          },
        },
        // The same Canvas and Manifest again, by a fragment.
        {
          type: "Annotation",
          motivation: "tagging",
          target: {
            id: `${canvas(1)}#xywh=0,0,10,10`,
            type: "Canvas",
            partOf: [manifest],
          },
        },
        // A Canvas by its address alone: a view, naming no Manifest.
        { type: "Annotation", motivation: "describing", target: canvas(2) },
      ],
    })!;
    expect(structure).toMatchObject({
      annotations: {
        embedded: 3,
        referenced: 1,
        motivations: ["commenting", "tagging", "describing"],
      },
      targets: { Manifest: 1, views: 2, unnamed: 1 },
    });
    // Presentation 2's list, its targets `on`, their Manifest `within`.
    expect(
      structureOf({
        "@context": "http://iiif.io/api/presentation/2/context.json",
        "@id": "https://example.org/iiif/list/1",
        "@type": "sc:AnnotationList",
        resources: [
          {
            "@type": "oa:Annotation",
            motivation: "oa:commenting",
            on: {
              "@type": "oa:SpecificResource",
              full: canvas(1),
              within: { "@id": manifest.id, "@type": "sc:Manifest" },
            },
          },
        ],
      }),
    ).toMatchObject({
      type: "AnnotationPage",
      version: 2,
      annotations: { embedded: 1, motivations: ["commenting"] },
      targets: { Manifest: 1, views: 1, unnamed: 0 },
    });
  });

  it("keeps none of the annotations' words or addresses", () => {
    const structure = structureOf({
      type: "AnnotationCollection",
      label: { en: ["SECRET label"] },
      total: "SECRET",
      first: {
        id: "https://example.org/SECRET-page",
        type: "AnnotationPage",
        next: "https://example.org/SECRET-next",
        items: [
          {
            type: "Annotation",
            motivation: ["SECRET-motivation", "tagging"],
            body: { type: "TextualBody", value: "SECRET" },
            target: {
              type: "SpecificResource",
              source: {
                id: "https://example.org/SECRET-canvas",
                type: "Canvas",
                partOf: [
                  {
                    id: "https://example.org/SECRET-manifest",
                    type: "Manifest",
                  },
                ],
              },
              selector: { type: "FragmentSelector", value: "SECRET" },
            },
          },
        ],
      },
      last: "https://example.org/SECRET-last",
    })!;
    expect(JSON.stringify(structure)).not.toMatch(/SECRET/);
    expect(structure).toMatchObject({
      annotations: { embedded: 1, referenced: 2, motivations: ["tagging"] },
      targets: { Manifest: 1, views: 1, unnamed: 0 },
    });
    expect(structure.annotations.total).toBeUndefined();
  });
});

describe("mediaType", () => {
  it("keeps a media type's shape, and nothing else", () => {
    expect(mediaType("Image/JPEG; charset=x")).toBe("image/jpeg");
    expect(mediaType("application/x-mpegurl")).toBe("application/x-mpegurl");
    expect(mediaType("text/<script>")).toBeUndefined();
    expect(mediaType(42)).toBeUndefined();
  });
});
