import bookJson from "../fixtures/iiif-cookbook/0009-book-1.json";
import compositionJson from "../fixtures/iiif-cookbook/0036-composition-from-multiple-images.json";
import multimediaJson from "../fixtures/iiif-cookbook/0489-multimedia-canvas.json";
import { p4 } from "../fixtures/presentation4";
import { clearInfoCache } from "../lib/renderer/sources/imageService";
import { paintedSources } from "./painted-sources";
import { resolveThumbnail } from "./thumbnail";

const CANVAS = "https://example.org/canvas/1";
const PHOTO = "https://example.org/iiif/photo";

/** A painting of `body` on the Canvas, or on the part of it `fragment` names. */
const painting = (body: unknown, fragment = "") => ({
  type: "Annotation",
  motivation: "painting",
  target: `${CANVAS}${fragment}`,
  body,
});

/** An image with a service; cut to `region` where one is given (Cookbook 0299's shape). */
const image = (id: string, region?: string) => {
  const source = {
    id: `${id}/full/max/0/default.jpg`,
    type: "Image",
    width: 3563,
    height: 1877,
    service: [{ id, type: "ImageService3", profile: "level2" }],
  };
  return region
    ? {
        type: "SpecificResource",
        source,
        selector: { type: "ImageApiSelector", region },
      }
    : source;
};

const canvas = (
  paintings: unknown[],
  size: Record<string, unknown> = { width: 5168, height: 7540 },
) => ({
  id: CANVAS,
  type: "Canvas",
  ...size,
  items: [{ type: "AnnotationPage", items: paintings }],
});

afterEach(() => clearInfoCache());

describe("paintedSources", () => {
  it("gives a manuscript's fragments, each cut from its photograph and placed on the page", async () => {
    // Two cuts of one photograph, set on a page far larger than either.
    const sources = paintedSources(
      canvas([
        painting(image(PHOTO, "1927,139,1236,1711"), "#xywh=34,5706,1236,1711"),
        painting(image(PHOTO, "612,160,1348,1669"), "#xywh=1928,887,1380,1709"),
      ]),
    );
    expect(sources).toEqual([
      {
        service: PHOTO,
        region: "1927,139,1236,1711",
        orWhole: true,
        fallback: `${PHOTO}/full/max/0/default.jpg`,
        place: {
          x: 34 / 5168,
          y: 5706 / 7540,
          width: 1236 / 5168,
          height: 1711 / 7540,
        },
      },
      {
        service: PHOTO,
        region: "612,160,1348,1669",
        orWhole: true,
        fallback: `${PHOTO}/full/max/0/default.jpg`,
        place: {
          x: 1928 / 5168,
          y: 887 / 7540,
          width: 1380 / 5168,
          height: 1709 / 7540,
        },
      },
    ]);
    // Each is sized as any picture is: its own region, from what its server says.
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            "@context": "http://iiif.io/api/image/3/context.json",
            id: PHOTO,
            type: "ImageService3",
            protocol: "http://iiif.io/api/image",
            profile: "level2",
            width: 3563,
            height: 1877,
          }),
        ),
    );
    expect(await resolveThumbnail(sources[0], 364, { fetch })).toBe(
      `${PHOTO}/1927,139,1236,1711/262,364/0/default.jpg`,
    );
  });

  it("gives one photograph inset in another, the first on all of the Canvas (Cookbook 0036)", () => {
    const sources = paintedSources(p4(compositionJson).items[0]);
    expect(sources).toHaveLength(2);
    expect(sources[0].service).toMatch(/bnf_chateauroux$/);
    expect(sources[0].place).toBeUndefined();
    expect(sources[1].service).toMatch(/bnf_chateauroux_miniature$/);
    expect(sources[1].place).toEqual({
      x: 3949 / 7216,
      y: 994 / 5412,
      width: 1091 / 7216,
      height: 1232 / 5412,
    });
  });

  it("gives one image on all of its Canvas no place, said in full or not at all", () => {
    const [source, ...rest] = paintedSources(p4(bookJson).items[0]);
    expect(rest).toHaveLength(0);
    expect(source.service).toMatch(/^https:\/\//);
    expect(source.place).toBeUndefined();
    expect(
      paintedSources(canvas([painting(image(PHOTO), "#xywh=0,0,5168,7540")]))[0]
        .place,
    ).toBeUndefined();
  });

  it("gives no place on a container with no size of its own", () => {
    expect(
      paintedSources(
        canvas([painting(image(PHOTO), "#xywh=10,10,100,100")], {}),
      ),
    ).toEqual([
      { service: PHOTO, fallback: `${PHOTO}/full/max/0/default.jpg` },
    ]);
  });

  it("gives images alone: a Choice's first, an image with no service by its address", () => {
    const plain = "https://example.org/plain.jpg";
    expect(
      paintedSources(
        canvas([
          painting({ id: "https://example.org/film.mp4", type: "Video" }),
          painting({ type: "TextualBody", value: "A title" }),
          painting({
            type: "Choice",
            items: [
              { id: plain, type: "Image" },
              { id: "https://example.org/x-ray.jpg", type: "Image" },
            ],
          }),
          // A bare address, in a SpecificResource: an image, as the Canvas takes it.
          painting(
            {
              type: "SpecificResource",
              source: "https://example.org/bare.jpg",
            },
            "#xywh=0,0,2584,3770",
          ),
        ]),
      ),
    ).toEqual([
      { src: plain },
      {
        src: "https://example.org/bare.jpg",
        place: { x: 0, y: 0, width: 0.5, height: 0.5 },
      },
    ]);
  });

  it("gives the first of the images painted on a time, as the Canvas shows at rest", () => {
    const frame = (n: number, fragment: string) =>
      painting(
        { id: `https://example.org/frame-${n}.jpg`, type: "Image" },
        fragment,
      );
    expect(
      paintedSources(
        canvas([
          frame(1, "#t=0,0.5"),
          frame(2, "#t=0.5,1"),
          frame(3, "#xywh=0,0,2584,3770&t=1,1.5"),
          // Not on a time: always shown.
          frame(4, "#xywh=2584,3770,2584,3770"),
        ]),
      ),
    ).toEqual([
      { src: "https://example.org/frame-1.jpg" },
      {
        src: "https://example.org/frame-4.jpg",
        place: { x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
      },
    ]);
    // Cookbook 0489: an image from 11 s to 42 s, with a video and words over it.
    const multimedia = paintedSources(p4(multimediaJson).items[0]);
    expect(multimedia).toHaveLength(1);
    expect(multimedia[0].place).toBeUndefined();
  });

  it("gives none where nothing is painted, or no image is", () => {
    expect(paintedSources(undefined)).toEqual([]);
    expect(paintedSources(canvas([]))).toEqual([]);
    expect(
      paintedSources(
        canvas([painting({ id: "https://example.org/a.mp3", type: "Sound" })]),
      ),
    ).toEqual([]);
  });
});
