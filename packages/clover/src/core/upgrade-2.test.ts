import { toPresentation4 } from "./presentation";

/*
 * What a Presentation 2 resource says of where it belongs and of its page elsewhere, as
 * Presentation 4 says it: `within`, in any form it is given, is `partOf`, and `related` is
 * the `homepage`, with no provider the resource did not give.
 */

const P2 = "http://iiif.io/api/presentation/2/context.json";
const MANIFEST = "https://example.org/iiif/book/manifest";
const CANVAS = "https://example.org/iiif/book/canvas/1";
const BOOKS = "https://example.org/iiif/collections/books";
const SHELF = "https://example.org/iiif/collections/shelf";
const PAGE = "https://example.org/books/1";
const LOGO = "https://example.org/logos/library.png";

const canvas = (extra: Record<string, unknown> = {}) => ({
  "@id": CANVAS,
  "@type": "sc:Canvas",
  label: "p. 1",
  width: 750,
  height: 1000,
  ...extra,
});

const manifest = (extra: Record<string, unknown> = {}) => ({
  "@context": P2,
  "@id": MANIFEST,
  "@type": "sc:Manifest",
  label: "Book",
  sequences: [{ "@type": "sc:Sequence", canvases: [canvas()] }],
  ...extra,
});

const collection = (extra: Record<string, unknown>) => ({
  "@context": P2,
  "@id": SHELF,
  "@type": "sc:Collection",
  label: "Shelf",
  manifests: [{ "@id": MANIFEST, "@type": "sc:Manifest", label: "Book" }],
  ...extra,
});

const read = (resource: unknown) =>
  toPresentation4<Record<string, any>>(resource);

describe("Presentation 2's images", () => {
  // The reader types a body by its format first: a PDF's page, given its file's, was text.
  it("are images, though their server gives a PDF's format", async () => {
    const image = {
      "@id": "https://example.org/iiif/report.pdf/full/full/0/default.jpg",
      "@type": "dctypes:Image",
      format: "application/pdf",
      service: {
        "@context": "http://iiif.io/api/image/2/context.json",
        "@id": "https://example.org/iiif/report.pdf",
        profile: "http://iiif.io/api/image/2/level2.json",
      },
    };
    const painted = async (resource: object) => {
      const images = [
        {
          "@type": "oa:Annotation",
          motivation: "sc:painting",
          on: CANVAS,
          resource,
        },
      ];
      const canvases = [canvas({ images })];
      const sequences = [{ "@type": "sc:Sequence", canvases }];
      const { items } = await read(manifest({ sequences }));
      return [items[0].items[0].items[0].body].flat()[0];
    };
    expect(await painted(image)).toMatchObject({
      id: image["@id"],
      type: "Image",
    });
    const choice = { "@type": "oa:Choice", default: image, item: [image] };
    expect((await painted(choice)).items).toMatchObject([
      { type: "Image" },
      { type: "Image" },
    ]);
    // The file itself is no image.
    const file = { ...image, service: undefined };
    expect(await painted(file)).toMatchObject({ format: "application/pdf" });
  });
});

describe("Presentation 2's within, as partOf", () => {
  it("keeps a Manifest's Collection named by its address", async () => {
    expect((await read(manifest({ within: BOOKS }))).partOf).toEqual([
      { id: BOOKS, type: "Collection" },
    ]);
  });

  it("reads a Manifest's Collection given as an object, with its label", async () => {
    const within = { "@id": BOOKS, "@type": "sc:Collection", label: "Books" };
    expect((await read(manifest({ within }))).partOf).toEqual([
      { id: BOOKS, type: "Collection", label: { none: ["Books"] } },
    ]);
  });

  it("reads several, in their order, each label in its languages", async () => {
    const within = [
      BOOKS,
      {
        "@id": SHELF,
        "@type": "sc:Collection",
        label: [
          { "@value": "Shelf", "@language": "en" },
          { "@value": "Étagère", "@language": "fr" },
        ],
      },
    ];
    expect((await read(manifest({ within }))).partOf).toEqual([
      { id: BOOKS, type: "Collection" },
      {
        id: SHELF,
        type: "Collection",
        label: { en: ["Shelf"], fr: ["Étagère"] },
      },
    ]);
  });

  it("reads the Collection a Collection is within, in either form", async () => {
    expect((await read(collection({ within: BOOKS }))).partOf).toEqual([
      { id: BOOKS, type: "Collection" },
    ]);
    const within = { "@id": BOOKS, "@type": "sc:Collection", label: "Books" };
    expect((await read(collection({ within }))).partOf).toEqual([
      { id: BOOKS, type: "Collection", label: { none: ["Books"] } },
    ]);
  });

  it("reads the Manifest a Canvas given alone is within, in either form", async () => {
    const alone = (within: unknown) => ({
      "@context": P2,
      ...canvas({ within }),
    });
    expect((await read(alone(MANIFEST))).partOf).toEqual([
      { id: MANIFEST, type: "Manifest" },
    ]);
    const within = { "@id": MANIFEST, "@type": "sc:Manifest", label: "Book" };
    expect((await read(alone(within))).partOf).toEqual([
      { id: MANIFEST, type: "Manifest", label: { none: ["Book"] } },
    ]);
  });
});

describe("Presentation 2's related, as homepage", () => {
  it("reads one named by its address, and makes up no provider for it", async () => {
    const upgraded = await read(manifest({ related: PAGE }));
    expect(upgraded.homepage).toEqual([{ id: PAGE, type: "Text" }]);
    expect(upgraded.provider).toBeUndefined();
  });

  it("reads one given as an object, its label and format with it", async () => {
    const related = {
      "@id": PAGE,
      format: "text/html",
      label: "At the library",
    };
    const upgraded = await read(manifest({ related }));
    expect(upgraded.homepage).toEqual([
      {
        id: PAGE,
        type: "Text",
        label: { none: ["At the library"] },
        format: "text/html",
      },
    ]);
    expect(upgraded.provider).toBeUndefined();
  });

  it("reads a Canvas's, in its Manifest, as that Canvas's", async () => {
    const upgraded = await read(
      manifest({
        sequences: [
          { "@type": "sc:Sequence", canvases: [canvas({ related: PAGE })] },
        ],
      }),
    );
    expect(upgraded.items[0].homepage).toEqual([{ id: PAGE, type: "Text" }]);
    expect(upgraded.items[0].provider).toBeUndefined();
  });

  it("reads several, each a homepage, in their order", async () => {
    const related = [
      PAGE,
      { "@id": `${PAGE}/record`, label: "Catalog record" },
    ];
    expect((await read(manifest({ related }))).homepage).toEqual([
      { id: PAGE, type: "Text" },
      {
        id: `${PAGE}/record`,
        type: "Text",
        label: { none: ["Catalog record"] },
      },
    ]);
  });

  it("keeps a logo given alone, as its provider's, and links it nowhere", async () => {
    const upgraded = await read(manifest({ logo: LOGO }));
    expect(upgraded.provider).toHaveLength(1);
    expect(upgraded.provider[0].logo).toEqual([
      expect.objectContaining({ id: LOGO, type: "Image" }),
    ]);
    expect(upgraded.provider[0].homepage).toBeUndefined();
    expect(upgraded.homepage).toBeUndefined();
  });

  it("keeps a logo given with related, its page the resource's alone", async () => {
    const upgraded = await read(manifest({ logo: LOGO, related: PAGE }));
    expect(upgraded.homepage).toEqual([{ id: PAGE, type: "Text" }]);
    expect(upgraded.provider).toHaveLength(1);
    expect(upgraded.provider[0].logo).toEqual([
      expect.objectContaining({ id: LOGO, type: "Image" }),
    ]);
    expect(upgraded.provider[0].homepage).toBeUndefined();
  });
});
