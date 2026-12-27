import bookJson from "../fixtures/iiif-cookbook/0009-book-1.json";
import placeholderJson from "../fixtures/iiif-cookbook/0013-placeholderCanvas.json";
import { p4 } from "../fixtures/presentation4";
import { clearInfoCache } from "../lib/renderer/sources/imageService";
import { resetAccess, setAccess } from "./auth/access";
import { regionSource } from "./region";
import {
  pictureShape,
  resolveThumbnail,
  type ThumbnailSource,
  stillSource,
  thumbnailFallback,
  thumbnailSource,
} from "./thumbnail";

const book = p4(bookJson);
const placeholder = p4(placeholderJson);

/** A server whose `info.json` is this, as `request.fetch`. */
const serving = (info: Record<string, unknown>) =>
  vi.fn(async () => new Response(JSON.stringify(info)));

/** An Image API 3 service at level 2, this size. */
const level2 = (id: string, width: number, height: number) => ({
  "@context": "http://iiif.io/api/image/3/context.json",
  id,
  type: "ImageService3",
  protocol: "http://iiif.io/api/image",
  profile: "level2",
  width,
  height,
});

afterEach(() => clearInfoCache());

describe("thumbnailSource", () => {
  it("asks a service nothing until its info.json is read, whatever level the manifest says", () => {
    const source = thumbnailSource(book.items[0]);
    expect(source?.src).toBeUndefined();
    expect(source?.service).toMatch(/^https:\/\//);
    expect(source?.fallback).toMatch(/\.jpg$/);
  });

  it("prefers a resource's own thumbnail", () => {
    expect(
      thumbnailSource({
        thumbnail: [{ id: "https://example.org/t.jpg", type: "Image" }],
        items: book.items[0].items,
      }),
    ).toEqual({ src: "https://example.org/t.jpg" });
  });

  it("falls back to a video's placeholder image", () => {
    expect(thumbnailSource(placeholder.items[0])?.src).toMatch(
      /act1-thumbnail\.png$/,
    );
  });

  // A body with no type that says it is no image: asked for as one, it is a broken picture.
  it("takes a body with no type for a picture only where its format does not say otherwise", () => {
    const painting = (body: Record<string, unknown>) =>
      thumbnailSource({
        type: "Canvas",
        items: [
          {
            type: "AnnotationPage",
            items: [{ type: "Annotation", motivation: "painting", body }],
          },
        ],
      });
    // As this record paints its PDF (the docs' `custom-displays/pdf.json`).
    expect(
      painting({
        id: "https://example.org/report.pdf",
        format: "application/pdf",
        width: 1192,
        height: 1686,
      }),
    ).toBeNull();
    expect(
      painting({ id: "https://example.org/film.mp4", format: "video/mp4" }),
    ).toBeNull();
    for (const image of [
      { id: "https://example.org/page.jpg", format: "image/jpeg" },
      { id: "https://example.org/page.jpg", format: "Image/JPEG" },
      { id: "https://example.org/page.jpg" },
    ])
      expect(painting(image)).toEqual({ src: "https://example.org/page.jpg" });
    expect(
      painting({ id: "https://example.org/page.jpg", type: "Text" }),
    ).toBeNull();
  });

  it("keeps the image as a fallback for a service", () => {
    expect(
      thumbnailSource({
        thumbnail: [
          {
            id: "https://example.org/static/full.jpg",
            type: "Image",
            service: [
              {
                id: "https://example.org/static",
                type: "ImageService3",
                profile: "level0",
              },
            ],
          },
        ],
      }),
    ).toEqual({
      service: "https://example.org/static",
      fallback: "https://example.org/static/full.jpg",
    });
  });
});

// The room a picture keeps before its image is in (2026-11-20): nothing moves as it comes.
describe("pictureShape", () => {
  it("is a Canvas's own shape, and a Manifest's first Canvas's", () => {
    const canvas = book.items[0] as { width: number; height: number };
    expect(pictureShape(canvas)).toBe(canvas.width / canvas.height);
    expect(pictureShape(book)).toBe(canvas.width / canvas.height);
  });

  it("is the artwork's for sound, and the thumbnail's size only after the Canvas's", () => {
    const sound = {
      id: "https://example.org/sound",
      type: "Timeline",
      duration: 60,
      accompanyingContainer: { type: "Canvas", width: 2980, height: 3020 },
      thumbnail: [{ id: "https://example.org/t.jpg", width: 300, height: 300 }],
    };
    expect(pictureShape(sound)).toBe(2980 / 3020);
    // A member with nothing but a thumbnail: its own size, the one thing that says.
    expect(
      pictureShape({
        id: "https://example.org/member",
        type: "Manifest",
        thumbnail: sound.thumbnail,
      }),
    ).toBe(1);
  });

  it("says nothing where nothing has a size", () => {
    expect(
      pictureShape({
        id: "https://example.org/member",
        type: "Manifest",
        thumbnail: [{ id: "https://example.org/t.jpg" }],
      }),
    ).toBeUndefined();
    expect(pictureShape(undefined)).toBeUndefined();
  });
});

describe("resolveThumbnail", () => {
  it("picks the smallest listed size that fills the request, with the request settings", async () => {
    const fetch = serving({
      ...level2("https://example.org/static", 4000, 3000),
      profile: "level0",
      sizes: [
        { width: 125, height: 94 },
        { width: 250, height: 188 },
        { width: 500, height: 375 },
      ],
    });
    const url = await resolveThumbnail(
      { service: "https://example.org/static", fallback: "x.jpg" },
      200,
      { fetch, credentials: "include" },
    );
    expect(url).toBe("https://example.org/static/full/250,188/0/default.jpg");
    expect((fetch.mock.calls[0] as unknown[])[1]).toMatchObject({
      credentials: "include",
    });
  });

  it("gives the whole image where a level 0 server cannot cut the region, if asked to", async () => {
    const info = {
      ...level2("https://example.org/sheet", 1400, 2000),
      profile: "level0",
      sizes: [
        { width: 175, height: 250 },
        { width: 350, height: 500 },
      ],
    };
    const region = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };
    // Asked only for the region, nothing: the server cannot cut it.
    expect(
      await resolveThumbnail(
        { service: "https://example.org/sheet", region },
        52,
        { fetch: serving(info) },
      ),
    ).toBeUndefined();
    expect(
      await resolveThumbnail(
        { service: "https://example.org/sheet", region, orWhole: true },
        52,
        { fetch: serving(info) },
      ),
    ).toBe("https://example.org/sheet/full/175,250/0/default.jpg");
  });

  it("asks for the whole image at its size, never more, as info.json gives it", async () => {
    // The University of Washington's pages: 500 by 741, and a server that refuses to
    // scale past 200%. The manifest calls it level 1; info.json, level 2.
    const fetch = serving({
      "@context": "http://iiif.io/api/image/2/context.json",
      "@id": "https://example.org/iiif/2/iww:60",
      protocol: "http://iiif.io/api/image",
      profile: ["http://iiif.io/api/image/2/level2.json"],
      width: 500,
      height: 741,
    });
    const source = { service: "https://example.org/iiif/2/iww:60" };
    expect(await resolveThumbnail(source, 1600, { fetch })).toBe(
      "https://example.org/iiif/2/iww:60/full/full/0/default.jpg",
    );
    // 200 on its longer side, down the page: 134 across, in the w, form.
    expect(await resolveThumbnail(source, 200, { fetch })).toBe(
      "https://example.org/iiif/2/iww:60/full/134,/0/default.jpg",
    );
  });

  it("reads a painting's region in the service's own pixels", async () => {
    const fetch = serving(level2("https://example.org/page", 4000, 3000));
    expect(
      await resolveThumbnail(
        { service: "https://example.org/page", region: "1000,750,1000,750" },
        100,
        { fetch },
      ),
    ).toBe("https://example.org/page/1000,750,1000,750/100,75/0/default.jpg");
  });

  it("uses a thumbnail's own id, with no info.json read, when it is about the size asked", async () => {
    const fetch = serving(level2("https://example.org/iiif/a", 4000, 3000));
    const source = thumbnailSource({
      thumbnail: [
        {
          id: "https://example.org/iiif/a/full/300,225/0/default.jpg",
          type: "Image",
          width: 300,
          height: 225,
          service: [
            { id: "https://example.org/iiif/a", type: "ImageService3" },
          ],
        },
      ],
    }) as ThumbnailSource;
    expect(await resolveThumbnail(source, 200, { fetch })).toBe(
      "https://example.org/iiif/a/full/300,225/0/default.jpg",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads info.json when a thumbnail is too small or far too large for the size", async () => {
    const fetch = serving(level2("https://example.org/iiif/a", 4000, 3000));
    const thumbnail = (width: number, height: number) =>
      thumbnailSource({
        thumbnail: [
          {
            id: `https://example.org/iiif/a/full/${width},${height}/0/default.jpg`,
            type: "Image",
            width,
            height,
            service: [
              { id: "https://example.org/iiif/a", type: "ImageService3" },
            ],
          },
        ],
      }) as ThumbnailSource;
    expect(await resolveThumbnail(thumbnail(100, 75), 200, { fetch })).toBe(
      "https://example.org/iiif/a/full/200,150/0/default.jpg",
    );
    expect(await resolveThumbnail(thumbnail(1000, 750), 200, { fetch })).toBe(
      "https://example.org/iiif/a/full/200,150/0/default.jpg",
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reads info.json for a bare service or a thumbnail without dimensions", async () => {
    const fetch = serving(level2("https://example.org/iiif/a", 4000, 3000));
    const bare = thumbnailSource({
      thumbnail: [
        {
          id: "https://example.org/iiif/a/full/300,/0/default.jpg",
          type: "Image",
          service: [
            { id: "https://example.org/iiif/a", type: "ImageService3" },
          ],
        },
      ],
    }) as ThumbnailSource;
    expect(await resolveThumbnail(bare, 200, { fetch })).toBe(
      "https://example.org/iiif/a/full/200,150/0/default.jpg",
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("uses the fallback when info.json fails", async () => {
    const fetch = vi.fn(async () => new Response("no", { status: 500 }));
    expect(
      await resolveThumbnail(
        { service: "https://example.org/broken", fallback: "x.jpg" },
        200,
        { fetch },
      ),
    ).toBe("x.jpg");
  });

  it("uses the fallback for an image under a probe until access is granted", async () => {
    const id = "https://example.org/iiif/restricted";
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            ...level2(id, 4000, 3000),
            service: [{ id: `${id}/probe`, type: "AuthProbeService2" }],
          }),
          { status: 401 },
        ),
    );
    const source = { service: id, fallback: "https://example.org/small.jpg" };
    try {
      expect(await resolveThumbnail(source, 200, { fetch })).toBe(
        "https://example.org/small.jpg",
      );
      setAccess(id, { granted: true, credentials: true });
      expect(await resolveThumbnail(source, 200, { fetch })).toBe(
        `${id}/full/200,150/0/default.jpg`,
      );
      // Its info.json, read once past the refusal.
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      resetAccess();
    }
  });
});

describe("thumbnailFallback", () => {
  it("is the resource's own picture in place of one made from its service", () => {
    const source = {
      service: "https://example.org/iiif/a",
      fallback: "https://example.org/a.jpg",
    };
    expect(
      thumbnailFallback(
        source,
        "https://example.org/iiif/a/full/max/0/default.jpg",
      ),
    ).toBe("https://example.org/a.jpg");
  });

  it("is nothing once its fallback has failed too, or where it has none", () => {
    expect(
      thumbnailFallback({ service: "s", fallback: "a.jpg" }, "a.jpg"),
    ).toBeUndefined();
    expect(thumbnailFallback({ src: "a.jpg" }, "a.jpg")).toBeUndefined();
    expect(thumbnailFallback(null, "a.jpg")).toBeUndefined();
  });
});

/*
 * A region of a Canvas, cut small by the image server: read as shares of the image, from
 * where it is painted, then asked as the server's info.json allows, and never of a server
 * that cannot cut it.
 */
// A Canvas that paints only part of an image (Cookbook 0299): its pictures are that part.
describe("a painting that shows a region of its image", () => {
  const SERVICE = "https://example.org/iiif/newspaper";
  /** Cookbook 0299's shape: a SpecificResource cut by an `ImageApiSelector`. */
  const canvas = (
    region: string | null = "1768,2423,1768,2080",
    extra: Record<string, unknown> = {},
  ) => ({
    id: "https://example.org/canvas/1",
    type: "Canvas",
    width: 1768,
    height: 2080,
    items: [
      {
        type: "AnnotationPage",
        items: [
          {
            type: "Annotation",
            motivation: "painting",
            target: "https://example.org/canvas/1",
            body: {
              type: "SpecificResource",
              source: {
                id: `${SERVICE}/full/max/0/default.jpg`,
                type: "Image",
                width: 3536,
                height: 4999,
                service: [
                  { id: SERVICE, type: "ImageService3", profile: "level1" },
                ],
              },
              ...(region
                ? { selector: { type: "ImageApiSelector", region } }
                : {}),
            },
          },
        ],
      },
    ],
    ...extra,
  });
  const cut = { service: SERVICE, region: "1768,2423,1768,2080" };

  it("pictures the region, as a thumbnail and as a still, never the whole image", async () => {
    for (const sourceOf of [thumbnailSource, stillSource]) {
      const source = sourceOf(canvas());
      expect(source).toMatchObject(cut);
      expect(
        await resolveThumbnail(source!, 200, {
          fetch: serving(level2(SERVICE, 3536, 4999)),
        }),
      ).toBe(`${SERVICE}/1768,2423,1768,2080/170,200/0/default.jpg`);
    }
  });

  it("reads the region of a Choice's first item, and an image's own", () => {
    const [page] = canvas().items;
    const [annotation] = page.items;
    const choice = {
      ...canvas(),
      items: [
        {
          ...page,
          items: [
            {
              ...annotation,
              body: { type: "Choice", items: [annotation.body] },
            },
          ],
        },
      ],
    };
    expect(thumbnailSource(choice)).toMatchObject(cut);
    const own = {
      ...canvas(),
      items: [
        {
          ...page,
          items: [
            {
              ...annotation,
              body: { ...annotation.body.source, region: "pct:50,50,50,50" },
            },
          ],
        },
      ],
    };
    expect(thumbnailSource(own)).toMatchObject({
      service: SERVICE,
      region: "pct:50,50,50,50",
    });
  });

  it("pictures all of the image where the selector cuts nothing", () => {
    for (const region of [null, "full"])
      expect(thumbnailSource(canvas(region))).toEqual({
        service: SERVICE,
        fallback: `${SERVICE}/full/max/0/default.jpg`,
      });
  });

  it("keeps a Canvas's own thumbnail first, but a still's painted region", () => {
    const own = canvas("1768,2423,1768,2080", {
      thumbnail: [{ id: "https://example.org/t.jpg", type: "Image" }],
    });
    expect(thumbnailSource(own)).toEqual({ src: "https://example.org/t.jpg" });
    expect(stillSource(own)).toMatchObject(cut);
  });

  it("gives the whole image, at a size it lists, from a server that cannot cut", async () => {
    const info = {
      ...level2(SERVICE, 3536, 4999),
      profile: "level0",
      sizes: [
        { width: 221, height: 312 },
        { width: 442, height: 625 },
      ],
    };
    expect(
      await resolveThumbnail(thumbnailSource(canvas())!, 200, {
        fetch: serving(info),
      }),
    ).toBe(`${SERVICE}/full/221,312/0/default.jpg`);
  });

  it("gives the whole image, sized, for a region it cannot read, as the Canvas does", async () => {
    // `square` is the Image API's own, but names no part of the image by itself. What is
    // no text, or no numbers, once made an address of `NaN`s.
    for (const region of ["square", "1.2.3,0,9,9", 5, [0, 0, 9, 9], { x: 0 }])
      expect(
        await resolveThumbnail(
          thumbnailSource(canvas(region as string))!,
          200,
          {
            fetch: serving(level2(SERVICE, 3536, 4999)),
          },
        ),
        JSON.stringify(region),
      ).toBe(`${SERVICE}/full/141,200/0/default.jpg`);
  });
});

describe("regionSource", () => {
  const SERVICE = "https://example.org/iiif/page";
  const canvas = (
    target = "https://example.org/canvas/1",
    image = { width: 2000, height: 1000 },
  ) => ({
    id: "https://example.org/canvas/1",
    type: "Canvas",
    width: 1000,
    height: 500,
    items: [
      {
        type: "AnnotationPage",
        items: [
          {
            type: "Annotation",
            motivation: ["painting"],
            target,
            body: [
              {
                id: `${SERVICE}/full/max/0/default.jpg`,
                type: "Image",
                ...image,
                service: [
                  { id: SERVICE, type: "ImageService3", profile: "level2" },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
  const cut = (
    source: ReturnType<typeof regionSource>,
    info: Record<string, unknown>,
  ) => resolveThumbnail(source!, 52, { fetch: serving(info) });

  it("asks for the region in the image's pixels, at no more than the size", async () => {
    // The image is twice the Canvas's size: the region is doubled.
    const source = regionSource(canvas(), { x: 10, y: 20, w: 100, h: 50 });
    expect(await cut(source, level2(SERVICE, 2000, 1000))).toBe(
      `${SERVICE}/20,40,200,100/52,26/0/default.jpg`,
    );
  });

  it("reads the region from where the image is painted on the Canvas", async () => {
    // Painted at x 500, half the Canvas wide, at its own size.
    const placed = canvas("https://example.org/canvas/1#xywh=500,0,500,500", {
      width: 500,
      height: 500,
    });
    const source = regionSource(placed, { x: 600, y: 100, w: 50, h: 50 });
    expect(await cut(source, level2(SERVICE, 500, 500))).toBe(
      `${SERVICE}/100,100,50,50/50,50/0/default.jpg`,
    );
    // Off that image, nothing.
    expect(regionSource(placed, { x: 0, y: 0, w: 50, h: 50 })).toBeNull();
  });

  it("never asks for more pixels than the region has, which Image API 3 refuses", async () => {
    // A line of text 300 by 20 pixels: 52 across, never scaled up.
    const source = regionSource(canvas(), { x: 0, y: 0, w: 150, h: 10 });
    expect(await cut(source, level2(SERVICE, 2000, 1000))).toBe(
      `${SERVICE}/0,0,300,20/52,3/0/default.jpg`,
    );
  });

  it("asks nothing of a level 0 service, which cannot cut, and shows nothing", async () => {
    const source = regionSource(canvas(), { x: 0, y: 0, w: 10, h: 10 });
    const fetch = serving({
      ...level2(SERVICE, 2000, 1000),
      profile: "level0",
    });
    expect(await resolveThumbnail(source!, 52, { fetch })).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1); // info.json alone
  });
});
