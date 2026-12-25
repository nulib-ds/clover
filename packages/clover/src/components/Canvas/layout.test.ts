import audioJson from "../../fixtures/iiif-cookbook/0002-mvm-audio.json";
import { p4 } from "../../fixtures/presentation4";
import videoJson from "../../fixtures/iiif-cookbook/0003-mvm-video.json";
import canvasSizeJson from "../../fixtures/iiif-cookbook/0004-canvas-size.json";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import rtlJson from "../../fixtures/iiif-cookbook/0010-book-2-viewing-direction-rtl.json";
import ttbJson from "../../fixtures/iiif-cookbook/0010-book-2-viewing-direction-ttb.json";
import continuousJson from "../../fixtures/iiif-cookbook/0011-book-3-behavior-continuous.json";
import placeholderJson from "../../fixtures/iiif-cookbook/0013-placeholderCanvas.json";
import accompanyingJson from "../../fixtures/iiif-cookbook/0014-accompanyingcanvas.json";
import choiceJson from "../../fixtures/iiif-cookbook/0033-choice.json";
import operaJson from "../../fixtures/iiif-cookbook/0064-opera-one-canvas.json";
import compositionJson from "../../fixtures/iiif-cookbook/0036-composition-from-multiple-images.json";
import languagesJson from "../../fixtures/iiif-cookbook/0074-multiple-language-captions.json";
import captionsJson from "../../fixtures/iiif-cookbook/0219-using-caption-file.json";
import renderingJson from "../../fixtures/iiif-cookbook/0017-transcription-av.json";
import transcriptJson from "../../fixtures/iiif-cookbook/0253-using-transcript-file.json";
import pagesJson from "../../fixtures/mocks/page-transcript/manifest.json";
import {
  type IIIFCanvas,
  animationFrames,
  arrangeCanvases,
  canvasCaptions,
  canvasTimedText,
  canvasScene,
  canvasTextTranscripts,
  findChoices,
  paintedImages,
  startingChoices,
  playsHere,
  resolveDirection,
} from "./layout";
import choiceAvJson from "../../fixtures/iiif-cookbook/0434-choice-av.json";

// Published fixtures, upgraded to Presentation 4 as Clover holds them.
const audio = p4(audioJson);
const video = p4(videoJson);
const canvasSize = p4(canvasSizeJson);
const book = p4(bookJson);
const rtl = p4(rtlJson);
const ttb = p4(ttbJson);
const continuous = p4(continuousJson);
const placeholder = p4(placeholderJson);
const accompanying = p4(accompanyingJson);
const choiceAv = p4(choiceAvJson);
const choice = p4(choiceJson);
const composition = p4(compositionJson);
const languages = p4(languagesJson);
const captions = p4(captionsJson);

const items = (manifest: { items: unknown[] }) =>
  manifest.items as IIIFCanvas[];

describe("resolveDirection", () => {
  it("defaults to left-to-right", () => {
    expect(resolveDirection("right-to-left")).toBe("right-to-left");
    expect(resolveDirection("sideways")).toBe("left-to-right");
  });
});

describe("arrangeCanvases", () => {
  it("puts a left-to-right spread's first page on the left, heights matched", () => {
    const [left, right] = arrangeCanvases(
      items(book).slice(1, 3),
      "left-to-right",
    );
    expect(left.x).toBe(0);
    expect(right.x).toBeCloseTo(left.width);
    expect(right.height).toBe(left.height);
  });

  it("puts a right-to-left spread's first page on the right (0010)", () => {
    const [first, second] = arrangeCanvases(
      items(rtl).slice(1, 3),
      "right-to-left",
    );
    expect(second.x).toBe(0);
    expect(first.x).toBeCloseTo(second.width);
  });

  it("stacks top-to-bottom, widths matched (0010)", () => {
    const canvases = items(ttb);
    const placed = arrangeCanvases(canvases, "top-to-bottom");
    expect(placed[0].y).toBe(0);
    expect(placed[1].y).toBeCloseTo(placed[0].height);
    expect(placed[3].width).toBe(canvases[0].width);
  });

  it("stacks bottom-to-top with the first Canvas at the bottom", () => {
    const placed = arrangeCanvases(items(ttb).slice(0, 2), "bottom-to-top");
    expect(placed[1].y).toBe(0);
    expect(placed[0].y).toBeCloseTo(placed[1].height);
  });

  it("joins several Canvases edge to edge at a common height (0011)", () => {
    const canvases = items(continuous);
    const rects = arrangeCanvases(canvases, "left-to-right");
    rects.forEach((rect) =>
      expect(rect.height).toBeCloseTo(canvases[0].height!),
    );
    for (let i = 1; i < 4; i++) {
      expect(rects[i].x).toBeCloseTo(rects[i - 1].x + rects[i - 1].width);
    }
  });
});

describe("paintedImages", () => {
  it("places a second image on part of the Canvas (0036)", () => {
    const [page, inset] = paintedImages(items(composition)[0]);
    expect(page.target).toEqual({ x: 0, y: 0, width: 7216, height: 5412 });
    expect(inset.target).toEqual({
      x: 3949,
      y: 994,
      width: 1091,
      height: 1232,
    });
    expect(inset.body.width).toBe(2138);
  });

  it("lists a Choice's items, and paints the one selected (0033)", () => {
    const canvases = items(choice);
    const [group] = findChoices(canvases);
    expect(group.items.map((item) => item.label)).toEqual([
      { en: ["Natural Light"] },
      { en: ["X-Ray"] },
    ]);
    const [xray] = paintedImages(canvases[0], { [group.key]: 1 });
    expect(xray.body.label).toEqual({ en: ["X-Ray"] });
  });

  it("finds no Choice where a Canvas has none", () => {
    expect(findChoices(items(book))).toEqual([]);
  });

  it("paints the first item of a Choice by default (0033)", () => {
    const [image] = paintedImages(items(choice)[0]);
    expect(image.body.label).toEqual({ en: ["Natural Light"] });
  });

  it("stretches an image across a Canvas larger than it (0004)", () => {
    const canvas = items(canvasSize)[0];
    const { images } = canvasScene([canvas], "left-to-right");
    expect(images).toHaveLength(1);
    // A 640×360 image, placed over the whole 1920×1080 Canvas.
    expect(images[0].width).toBe(640);
    expect(images[0].placement).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
    });
  });

  it("crops a SpecificResource to its Image API region", () => {
    const regionOf = (region: unknown) =>
      paintedImages({
        id: "c",
        width: 1000,
        height: 1000,
        items: [
          {
            items: [
              {
                motivation: "painting",
                body: {
                  type: "SpecificResource",
                  source: { id: "https://example.org/i.jpg", type: "Image" },
                  selector: { type: "ImageApiSelector", region },
                },
                target: "c",
              },
            ],
          },
        ],
      })[0].region;
    expect(regionOf("0,0,500,500")).toBe("0,0,500,500");
    // What is no text names no region: all of the image, never a view that broke.
    for (const region of [5, [0, 0, 500, 500], { x: 0 }])
      expect(regionOf(region)).toBeUndefined();
  });

  it("turns an image as its Image API selector's rotation says (Cookbook 0040)", () => {
    const canvas: IIIFCanvas = {
      id: "c",
      width: 2105,
      height: 1523,
      items: [
        {
          items: [
            {
              motivation: "painting",
              body: {
                type: "SpecificResource",
                source: {
                  id: "https://example.org/i.jpg",
                  type: "Image",
                  width: 1523,
                  height: 2105,
                },
                selector: { type: "ImageApiSelector", rotation: "90" },
              },
              target: "c",
            },
          ],
        },
      ],
    };
    expect(paintedImages(canvas)[0]).toMatchObject({
      rotation: "90",
      target: { x: 0, y: 0, width: 2105, height: 1523 },
    });
    expect(canvasScene([canvas], "left-to-right").images[0]).toMatchObject({
      rotation: "90",
      width: 1523,
      height: 2105,
    });
  });

  it("skips bodies that are not images", () => {
    const canvas: IIIFCanvas = {
      id: "c",
      width: 10,
      height: 10,
      items: [
        {
          items: [
            { motivation: "painting", body: { type: "Video", id: "v" } },
            { motivation: "supplementing", body: { type: "Image", id: "i" } },
          ],
        },
      ],
    };
    expect(paintedImages(canvas)).toEqual([]);
  });
});

describe("canvasScene", () => {
  it("places every image of every Canvas in a spread, tiled from its service", () => {
    const { images } = canvasScene(items(book).slice(1, 3), "left-to-right");
    expect(images).toHaveLength(2);
    expect(images.every((image) => image.service)).toBe(true);
    expect(images[1].placement!.x).toBeCloseTo(images[0].placement!.width);
  });

  it("composes an inset inside its Canvas's placement (0036)", () => {
    const { images } = canvasScene(items(composition), "left-to-right");
    expect(images[1].placement).toEqual({
      x: 3949,
      y: 994,
      width: 1091,
      height: 1232,
    });
  });
});

describe("canvasScene media", () => {
  it("places a Canvas's video over the Canvas, with its declared duration", () => {
    const { images, media, placements } = canvasScene(
      items(video),
      "left-to-right",
    );
    expect(images).toEqual([]);
    expect(placements).toEqual([{ x: 0, y: 0, width: 480, height: 360 }]);
    expect(media).toEqual([
      expect.objectContaining({
        kind: "video",
        src: "https://fixtures.iiif.io/video/indiana/lunchroom_manners/high/lunchroom_manners_1024kb.mp4",
        format: "video/mp4",
        placement: { x: 0, y: 0, width: 480, height: 360 },
        duration: 572.034,
        captions: [],
      }),
    ]);
  });

  it("gives sound with no picture a 16:9 frame of its own", () => {
    const { images, media, placements } = canvasScene(
      items(audio),
      "left-to-right",
    );
    expect(images).toEqual([]);
    expect(placements).toEqual([{ x: 0, y: 0, width: 1600, height: 900 }]);
    expect(media[0]).toMatchObject({ kind: "audio", duration: 1985.024 });
  });

  it("shows sound's accompanying Canvas, sized as that Canvas", () => {
    const { images, media, placements } = canvasScene(
      items(accompanying),
      "left-to-right",
    );
    expect(placements).toEqual([{ x: 0, y: 0, width: 772, height: 998 }]);
    expect(images).toHaveLength(1);
    expect(images[0].placement).toEqual(placements[0]);
    expect(media[0].kind).toBe("audio");
  });

  // A lone recording plays as a player, its accompanying Canvas its artwork, not drawn.
  it("leaves sound's stand-ins out of the scene when asked", () => {
    const { images, media } = canvasScene(
      items(accompanying),
      "left-to-right",
      {},
      { standIns: false },
    );
    expect(images).toEqual([]);
    expect(media[0].kind).toBe("audio");
  });

  it("takes a video's poster from its placeholder Canvas", () => {
    const { media } = canvasScene(items(placeholder), "left-to-right");
    // The image itself, which has no service to read.
    expect(media[0].poster).toEqual({
      src: "https://fixtures.iiif.io/video/indiana/donizetti-elixir/act1-thumbnail.png",
    });
  });

  it("offers each supplementing WebVTT file as a caption track", () => {
    expect(
      canvasScene(items(captions), "left-to-right").media[0].captions,
    ).toEqual([
      {
        id: "https://fixtures.iiif.io/video/indiana/lunchroom_manners/lunchroom_manners.vtt",
        label: { en: ["Captions in WebVTT format"] },
        language: "en",
        kind: "captions",
      },
    ]);
    expect(
      canvasScene(items(languages), "left-to-right").media[0].captions.map(
        (track) => track.language,
      ),
    ).toEqual(["en", "it"]);
  });
});

describe("canvasTextTranscripts", () => {
  it("finds a time-based Canvas's plain-text transcript in its rendering (Cookbook 0017)", () => {
    const [canvas] = p4(renderingJson).items;
    expect(canvasTextTranscripts(canvas)).toEqual([
      {
        id: "https://fixtures.iiif.io/video/indiana/volleyball/volleyball.txt",
        label: { en: ["Transcript"] },
        language: undefined,
      },
    ]);
  });

  it("finds one a supplementing annotation provides, with its language (Cookbook 0253, Presentation 4)", () => {
    const [canvas] = p4(transcriptJson).items;
    expect(canvasTextTranscripts(canvas)).toEqual([
      {
        id: "https://fixtures.iiif.io/video/indiana/lunchroom_manners/lunchroom_manners.txt",
        label: { en: ["Transcript in plain text format"] },
        language: "en",
      },
    ]);
  });

  it("takes no captions, and finds an image's too: what is written on it", () => {
    const [captioned] = p4(captionsJson).items;
    expect(canvasTextTranscripts(captioned)).toEqual([]);
    // The docs' `page-transcript` mock: a newspaper page with its OCR as text.
    const [page] = p4(pagesJson).items;
    expect(canvasTextTranscripts(page)).toEqual([
      {
        id: "https://clover.iiif.library.northwestern.edu/mocks/page-transcript/text/p1.txt",
        label: { en: ["Text (OCR)"] },
        language: "de",
      },
    ]);
  });
});

describe("canvasCaptions", () => {
  it("reads a caption file whose language is null as in no language", () => {
    const canvas = {
      id: "https://example.org/canvas/1",
      type: "Canvas",
      annotations: [
        {
          id: "https://example.org/canvas/1/captions",
          type: "AnnotationPage",
          items: [
            {
              id: "https://example.org/canvas/1/captions/1",
              type: "Annotation",
              motivation: ["supplementing"],
              body: {
                id: "https://example.org/captions.vtt",
                type: "Text",
                format: "text/vtt",
                language: null,
              },
              target: "https://example.org/canvas/1",
            },
            // A body of null is no body.
            {
              id: "https://example.org/canvas/1/captions/2",
              type: "Annotation",
              motivation: ["supplementing"],
              body: null,
              target: "https://example.org/canvas/1",
            },
          ],
        },
      ],
    } as unknown as IIIFCanvas;
    expect(canvasCaptions(canvas)).toEqual([
      {
        id: "https://example.org/captions.vtt",
        label: undefined,
        language: undefined,
        kind: "captions",
      },
    ]);
  });

  // Presentation 4's `provides`, on the annotation (Cookbook 0219's v4: closedCaptions).
  it("reads what each file is for from what its annotation provides", () => {
    const file = (name: string, provides?: string[]) => ({
      id: `https://example.org/canvas/1/${name}`,
      type: "Annotation",
      motivation: ["supplementing"],
      ...(provides ? { provides } : {}),
      body: {
        id: `https://example.org/${name}.vtt`,
        type: "Text",
        format: "text/vtt",
      },
      target: "https://example.org/canvas/1",
    });
    const canvas = {
      id: "https://example.org/canvas/1",
      type: "Canvas",
      annotations: [
        {
          id: "https://example.org/canvas/1/text",
          type: "AnnotationPage",
          items: [
            file("none"),
            file("captions", ["closedCaptions"]),
            file("subtitles", ["subtitles"]),
            file("translation", ["translation"]),
            file("both", ["closedCaptions", "transcript"]),
            file("transcript", ["transcript"]),
            file("other", ["audioDescription"]),
          ],
        },
      ],
    } as unknown as IIIFCanvas;
    const kinds = (tracks: { id: string; kind: string }[]) =>
      tracks.map((each) => [each.id.split("/").pop(), each.kind]);
    expect(kinds(canvasTimedText(canvas))).toEqual([
      ["none.vtt", "captions"],
      ["captions.vtt", "captions"],
      ["subtitles.vtt", "subtitles"],
      ["translation.vtt", "subtitles"],
      ["both.vtt", "captions"],
      ["transcript.vtt", "transcript"],
      ["other.vtt", "captions"],
    ]);
    // A transcript alone is never offered as captions.
    expect(kinds(canvasCaptions(canvas)).map(([name]) => name)).not.toContain(
      "transcript.vtt",
    );
  });
});

// Cookbook 0064: an opera's two acts, each a video, painted one after the other.
describe("a Canvas's files one after another on its time", () => {
  const [canvas] = p4(operaJson).items as IIIFCanvas[];

  it("plays them as one: its segments, in order, and the Canvas's duration", () => {
    const { media } = canvasScene([canvas], "left-to-right");
    expect(media).toHaveLength(1);
    expect(media[0].src).toMatch(/act_1\.mp4$/);
    expect(media[0].duration).toBe(7278.422);
    expect(media[0].segments).toEqual([
      expect.objectContaining({ start: 0, duration: 3971.24 }),
      expect.objectContaining({ start: 3971.24, duration: 3307.22 }),
    ]);
    expect(media[0].segments?.[1].src).toMatch(/act_2\.mp4$/);
  });

  it("is no animation, whose frames are images", () => {
    expect(animationFrames(canvas)).toEqual([]);
  });

  it("has no segments with one file", () => {
    const [one] = p4(videoJson).items as IIIFCanvas[];
    expect(canvasScene([one], "left-to-right").media[0]).not.toHaveProperty(
      "segments",
    );
  });
});

describe("startingChoices", () => {
  // As Chrome answers: no ALAC, MP3 and the rest.
  const answer = (format: string) =>
    format === "audio/alac" ? "" : ("probably" as const);
  let canPlay: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    canPlay = vi
      .spyOn(HTMLMediaElement.prototype, "canPlayType")
      .mockImplementation(answer);
  });
  afterEach(() => canPlay.mockRestore());

  it("starts a Choice on its first item, or walks down past those disabled (Cookbook 0434)", () => {
    const groups = findChoices(items(choiceAv));
    expect(groups[0].items.map((item) => item.format)).toEqual([
      "audio/alac",
      "audio/mpeg",
      "audio/flac",
      "audio/ogg",
      "audio/mpeg",
      "audio/wav",
    ]);
    // ALAC first, as published, and disabled here: the next, MP3, starts.
    expect(startingChoices(groups)).toEqual({ [groups[0].key]: 1 });
  });

  // Leaning to the visitor's language, as IIIF text does (Mat, 2026-11-05).
  it("starts a Choice whose items are in several languages on the visitor's, else its first", () => {
    const group = (languages: string[]) => [
      {
        key: "k",
        canvasId: "c",
        items: languages.map((language) => ({
          type: "Sound",
          format: "audio/mpeg",
          language,
        })),
      },
    ];
    const visitor = vi.spyOn(navigator, "languages", "get");
    onTestFinished(() => visitor.mockRestore());
    visitor.mockReturnValue(["it-IT"]);
    expect(startingChoices(group(["en", "it"]))).toEqual({ k: 1 });
    // The Root's language wins over the visitor's.
    expect(startingChoices(group(["en", "it"]), "en")).toEqual({});
    visitor.mockReturnValue(["de-DE"]);
    expect(startingChoices(group(["en", "it"]))).toEqual({});
    // One it cannot play is never started on, whatever its language.
    visitor.mockReturnValue(["it-IT"]);
    const [alac] = group(["en", "it"]);
    alac.items[1].format = "audio/alac";
    expect(startingChoices([alac])).toEqual({});
  });

  it("leaves a Choice of images, and one whose first is offered, on its first", () => {
    canPlay.mockImplementation(() => "maybe");
    expect(startingChoices(findChoices(items(choiceAv)))).toEqual({});
    expect(startingChoices(findChoices(items(choice)))).toEqual({});
  });

  it("says a recording plays where its format is maybe or probably, and not where it is none", () => {
    const [mp3, alac] = [
      { type: "Sound", format: "audio/mpeg" },
      { type: "Sound", format: "audio/alac" },
    ];
    expect(playsHere(mp3)).toBe(true);
    expect(playsHere(alac)).toBe(false);
    // An image, a recording with no format, and HLS are never held back.
    expect(playsHere({ type: "Image", format: "image/jpeg" })).toBe(true);
    expect(playsHere({ type: "Sound" })).toBe(true);
    expect(
      playsHere({ type: "Sound", format: "application/vnd.apple.mpegurl" }),
    ).toBe(true);
  });

  it("offers DASH where Clover's own player can play it, whatever the browser answers", () => {
    canPlay.mockImplementation(() => "");
    const dash = {
      id: "https://example.org/vod/film.mp4/manifest.mpd",
      type: "Video",
      format: "application/dash+xml",
    };
    vi.stubGlobal("MediaSource", { isTypeSupported: () => true });
    expect(playsHere(dash)).toBe(true);
    // An iPhone before iOS 17.1: HLS in its place, where a Choice offers it.
    vi.stubGlobal("MediaSource", undefined);
    vi.stubGlobal("ManagedMediaSource", undefined);
    expect(playsHere(dash)).toBe(false);
    vi.unstubAllGlobals();
  });

  it("leaves it on its first where every item is disabled", () => {
    canPlay.mockImplementation(() => "");
    expect(startingChoices(findChoices(items(choiceAv)))).toEqual({});
  });

  // A Canvas offers no PDF, and a PDF's view each of its own (Mat, 2026-12-21).
  it("starts on what its view offers, where the view says", () => {
    const group = {
      key: "k",
      canvasId: "c",
      items: [
        { type: "Text", format: "application/pdf", language: "it" },
        { type: "Image", format: "image/jpeg", language: "en" },
        { type: "Text", format: "application/pdf", language: "en" },
      ],
    };
    const image = (item: { type?: string }) => item.type === "Image";
    expect(startingChoices([group], undefined, image)).toEqual({ k: 1 });
    // A language only what is not offered is in decides nothing.
    expect(startingChoices([group], "it", image)).toEqual({ k: 1 });
    expect(startingChoices([group], "it", () => true)).toEqual({});
    expect(startingChoices([group], "en", () => true)).toEqual({ k: 1 });
    // The one a view does not offer is never where it starts.
    const pdf = (item: { type?: string }) => item.type === "Text";
    expect(startingChoices([group], "en", pdf)).toEqual({ k: 2 });
  });
});
