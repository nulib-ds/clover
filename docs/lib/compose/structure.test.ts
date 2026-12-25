import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { isImageService } from "../../../packages/clover/src/core/load";
import { isPdf } from "../../../packages/clover/src/core/pdf";
import {
  LIMITS,
  isImageAlone,
  languageTag,
  mediaType,
  structureOf,
} from "./structure";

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

  it("reads a painted PDF by its format, whatever its type, as Clover tells one", () => {
    // Its type is Text, as Wellcome writes it: a PDF, and no text of the page's.
    expect(structureOf(mock("pdf"))).toMatchObject({
      containers: { Canvas: 1 },
      painting: { pdf: 1, text: 0 },
      formats: ["application/pdf"],
      renderings: 1,
      transcripts: 0,
    });
    const painted = (body: object) =>
      structureOf({
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: "https://example.org/report.json",
        type: "Manifest",
        items: [
          {
            id: "https://example.org/canvas/1",
            type: "Canvas",
            items: [
              {
                type: "AnnotationPage",
                items: [{ type: "Annotation", motivation: "painting", body }],
              },
            ],
          },
        ],
      })!.painting;
    for (const type of ["Text", "Dataset", "Image", "PDF", undefined])
      for (const format of [
        "application/pdf",
        "Application/PDF",
        " application/pdf; version=1.7",
        "application/pdfx",
        "application/x-pdf",
        "text/plain",
        "image/jpeg",
        undefined,
      ]) {
        const body = { id: "https://example.org/report.pdf", type, format };
        expect(painted(body).pdf, `${type}, ${format}`).toBe(
          isPdf(body) ? 1 : 0,
        );
      }
    // An image its server draws is one, whatever format it is given (Cantaloupe, of a PDF).
    for (const type of ["Text", "Image"])
      for (const service of [
        [{ id: "https://example.org/iiif/1", type: "ImageService3" }],
        {
          "@id": "https://example.org/iiif/1",
          profile: "http://iiif.io/api/image/2/level2.json",
        },
        [{ id: "https://example.org/iiif/1", profile: "level1" }],
        { "@id": "https://example.org/iiif/1" },
        [{ id: "https://example.org/search", type: "SearchService2" }],
        [],
      ]) {
        const body = {
          id: "https://example.org/iiif/1/full/max/0/default.jpg",
          type,
          format: "application/pdf",
          service,
        };
        expect(painted(body).pdf, JSON.stringify(body)).toBe(
          isPdf(body) ? 1 : 0,
        );
      }
    // One given as a transcript is a file to open, and no text the Transcript shows.
    expect(
      structureOf({
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: "https://example.org/talk.json",
        type: "Manifest",
        items: [
          {
            id: "https://example.org/canvas/1",
            type: "Canvas",
            annotations: [
              {
                type: "AnnotationPage",
                items: [
                  {
                    type: "Annotation",
                    motivation: "supplementing",
                    body: {
                      id: "https://example.org/talk.pdf",
                      type: "Text",
                      format: "application/pdf",
                    },
                    target: "https://example.org/canvas/1",
                  },
                ],
              },
            ],
          },
        ],
      }),
    ).toMatchObject({ annotations: { embedded: 1 }, texts: 0, ocr: 0 });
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
      // In which languages: each once, and a file that names none is no language.
      languages: ["ar", "en", "fr"],
      annotations: {
        embedded: 6,
        motivations: ["supplementing", "commenting"],
      },
    });
    expect(structureOf(mock("transcripts"))).toMatchObject({
      texts: 0,
      languages: ["en"],
    });
    // A page's own OCR as a file, in German; and a book with no words of its own.
    expect(structureOf(mock("page-transcript"))).toMatchObject({
      languages: ["de"],
    });
    expect(structureOf(mock("georeference"))).not.toHaveProperty("languages");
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

  it("counts Presentation 2's members alone where a Collection has them, as 2.1 asks", () => {
    const stub = (type: string, n: number) => ({
      "@id": `https://example.org/${type}/${n}`,
      "@type": `sc:${type}`,
    });
    const shelf = {
      "@context": "http://iiif.io/api/presentation/2/context.json",
      "@id": "https://example.org/shelf",
      "@type": "sc:Collection",
      manifests: [stub("Manifest", 1), stub("Manifest", 2)],
      collections: [stub("Collection", 1)],
    };
    expect(structureOf(shelf)?.members).toEqual({ Manifest: 2, Collection: 1 });
    expect(
      structureOf({
        ...shelf,
        members: [...shelf.manifests, ...shelf.collections],
      })?.members,
    ).toEqual({ Manifest: 2, Collection: 1 });
  });

  it("says a Collection's members are in pages, and counts those of a first page it holds", () => {
    const paged = {
      "@context": "http://iiif.io/api/presentation/4/context.json",
      id: "https://example.org/letters",
      type: "Collection",
      total: 1234,
      first: { id: "https://example.org/letters/1", type: "CollectionPage" },
    };
    expect(structureOf(paged)?.members).toEqual({
      Manifest: 0,
      Collection: 0,
      inPages: true,
      total: 1234,
    });
    const held = {
      ...paged,
      first: {
        ...paged.first,
        items: [1, 2].map((n) => ({
          id: `https://example.org/letter/${n}`,
          type: "Manifest",
        })),
      },
    };
    expect(structureOf(held)?.members).toMatchObject({
      Manifest: 2,
      inPages: true,
    });
    // One that lists its own is in no pages, whatever else it names.
    expect(structureOf({ ...paged, items: held.first.items })?.members).toEqual(
      { Manifest: 2, Collection: 0 },
    );
    // A total that is no count is not said.
    expect(
      structureOf({ ...paged, total: "many" })?.members,
    ).not.toHaveProperty("total");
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
                {
                  type: "Annotation",
                  motivation: "supplementing",
                  body: {
                    type: "TextualBody",
                    value: "SECRET",
                    language: ["en-SECRET", "SECRET", "la"],
                  },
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
      languages: ["la"],
      annotations: { motivations: ["commenting", "supplementing"] },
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

describe("structureOf, of an image given by its info.json", () => {
  /** Image API services as each version writes one, and what lists one and is none. */
  const image3 = {
    "@context": "http://iiif.io/api/image/3/context.json",
    id: "https://example.org/iiif/wave",
    type: "ImageService3",
    protocol: "http://iiif.io/api/image",
    profile: "level2",
    width: 4000,
    height: 3000,
    rights: "http://creativecommons.org/publicdomain/zero/1.0/",
    partOf: [{ id: "https://example.org/print", type: "Manifest" }],
  };
  const image2 = {
    "@context": "http://iiif.io/api/image/2/context.json",
    "@id": "https://example.org/iiif/wave",
    protocol: "http://iiif.io/api/image",
    profile: ["http://iiif.io/api/image/2/level1.json", { formats: ["png"] }],
    width: 4000,
    height: 3000,
    attribution: "SECRET library",
    logo: "https://example.org/SECRET.png",
  };

  it("reads it as one Canvas painted with the image, as Clover shows it", () => {
    expect(structureOf(image3)).toMatchObject({
      type: "ImageService3",
      containers: { Canvas: 1, Timeline: 0, Scene: 0 },
      painting: { image: 1 },
      services: ["image-3", "image-level-2"],
      // What Clover keeps of it: no label, and nothing of what it is part of.
      properties: ["rights"],
    });
    const structure = structureOf(image2)!;
    expect(structure).toMatchObject({
      type: "ImageService2",
      containers: { Canvas: 1 },
      services: ["image-2", "image-level-1"],
      properties: ["requiredStatement"],
    });
    expect(isImageAlone(structure.type)).toBe(true);
    expect(JSON.stringify(structure)).not.toMatch(/SECRET/);
  });

  it("tells one from a Presentation resource as Clover does", () => {
    const presentation = "http://iiif.io/api/presentation/3/context.json";
    for (const json of [
      image3,
      image2,
      { ...image3, type: "ImageService1" },
      { type: "ImageService3" },
      { protocol: "http://iiif.io/api/image" },
      // Presentation resources whose context lists the Image API's beside their own.
      {
        "@context": [image2["@context"], presentation],
        type: "Manifest",
        items: [],
      },
      { "@context": image2["@context"], "@type": "sc:Collection" },
      { "@context": image2["@context"], type: "Canvas" },
      // And what is neither.
      { "@context": presentation, type: "Range" },
      { type: "Image" },
      {},
    ]) {
      const type = structureOf(json)?.type;
      expect(type ? isImageAlone(type) : false, JSON.stringify(json)).toBe(
        isImageService(json),
      );
    }
    // Annotations are annotations, whatever context they list.
    expect(
      structureOf({
        "@context": image2["@context"],
        type: "AnnotationPage",
        items: [],
      })?.type,
    ).toBe("AnnotationPage");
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

describe("languageTag", () => {
  it("keeps a tag of a language there is, its script and region too, and nothing else", () => {
    for (const tag of ["en", "ar", "de-CH", "zh-Hant", "zh-Hant-TW", "es-419"])
      expect(languageTag(tag)).toBe(tag);
    for (const words of [
      "qqx",
      "en-read-me",
      "en-Kill-US",
      "en-ZZQ",
      "en-US-ignore",
      "English",
      "",
      7,
      null,
    ])
      expect([words, languageTag(words)]).toEqual([words, undefined]);
  });
});

describe("a resource's languages", () => {
  /** A page of annotations of text, each in the language given for it. */
  const inLanguages = (count: number, language: (index: number) => string) =>
    structureOf({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/book",
      type: "Manifest",
      label: { en: ["A book"] },
      items: [
        {
          id: "https://example.org/book/1",
          type: "Canvas",
          width: 10,
          height: 10,
          items: [],
          annotations: [
            {
              id: "https://example.org/book/1/words",
              type: "AnnotationPage",
              items: Array.from({ length: count }, (_, index) => ({
                id: `https://example.org/book/1/words/${index}`,
                type: "Annotation",
                motivation: "supplementing",
                body: {
                  type: "TextualBody",
                  value: "A line.",
                  language: language(index),
                },
                target: "https://example.org/book/1",
              })),
            },
          ],
        },
      ],
    })!;

  it("are each looked up once, and only so many of them", () => {
    // A page of 20,000 lines, each language asked of the platform, took it seconds.
    const from = performance.now();
    expect(inLanguages(20_000, () => "ar").languages).toEqual(["ar"]);
    expect(
      inLanguages(20_000, (index) => `x-${index}`).languages ?? [],
    ).toEqual([]);
    expect(performance.now() - from).toBeLessThan(2000);
    // Past those looked up, one more that is a language is not among them.
    const late = (index: number) => (index === 5000 ? "ar" : `x-${index}`);
    expect(inLanguages(6000, late).languages ?? []).toEqual([]);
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
