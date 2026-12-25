import { printable } from "./printable";

type Json = Record<string, any>;

/** A Canvas that paints these bodies, each in an annotation of its own. */
const canvasOf = (...bodies: unknown[]): Json => ({
  id: "https://example.org/canvas/1",
  type: "Canvas",
  width: 100,
  height: 100,
  items: [
    {
      id: "https://example.org/page/1",
      type: "AnnotationPage",
      items: bodies.map((body, at) => ({
        id: `https://example.org/annotation/${at}`,
        type: "Annotation",
        motivation: ["painting"],
        body,
        target: "https://example.org/canvas/1",
      })),
    },
  ],
});

const image = {
  id: "https://example.org/1.jpg",
  type: "Image",
  width: 3000,
  height: 4000,
  service: [{ id: "https://example.org/1", type: "ImageService3" }],
};
const plain = { ...image, service: [], width: 1200, height: 1600 };
const film = { id: "https://example.org/1.mp4", type: "Video" };
const pdf = {
  id: "https://example.org/1.pdf",
  type: "Text",
  format: "application/pdf",
};

/*
 * Print is offered by a look of its own at each Canvas, as Print's reading of one loads
 * with a press. `print.test.ts` holds the two alike, over the Cookbook and these.
 */
describe("printable", () => {
  it.each<[string, unknown, boolean]>([
    ["an image with a service", image, true],
    [
      "one whose service is no list",
      { ...image, service: image.service[0] },
      true,
    ],
    ["one with none, no larger than a page's picture", plain, true],
    ["one with none, taller", { ...plain, height: 1601 }, false],
    ["one with none, wider", { ...plain, width: 1601 }, false],
    ["one with none, of no size", { ...plain, width: undefined }, false],
    ["one with none, of a side of nothing", { ...plain, height: 0 }, false],
    ["a part of an image", { type: "SpecificResource", source: image }, true],
    [
      "a part of one whose type is not said",
      {
        type: "SpecificResource",
        source: { id: image.id, service: image.service },
      },
      true,
    ],
    [
      "an image by its address alone",
      { type: "SpecificResource", source: image.id },
      false,
    ],
    ["a Choice of images", { type: "Choice", items: [image, image] }, true],
    ["a List of an image", { type: "List", items: [image] }, true],
    ["a film", film, false],
    ["a part of a film", { type: "SpecificResource", source: film }, false],
    ["a PDF", pdf, false],
    ["a body with no type", { id: image.id, service: image.service }, false],
    ["nothing", undefined, false],
  ])("reads %s", (_, body, can) => {
    expect(printable(canvasOf(body))).toBe(can);
  });

  it("finds an image among other things, and the first of a Choice's", () => {
    const large = { ...plain, height: 4000 };
    expect(printable(canvasOf(film, image))).toBe(true);
    // A page of several has them all, or is none.
    expect(printable(canvasOf(image, large))).toBe(false);
    // A Choice of a PDF and images starts on the first image, wherever it is.
    const choice = (...items: unknown[]) => canvasOf({ type: "Choice", items });
    expect(printable(choice(pdf, image, large))).toBe(true);
    expect(printable(choice(pdf, large, image))).toBe(false);
  });

  // Presentation 4 is read as it comes, whatever its lists hold.
  it("passes over what is no page or no annotation, as a Canvas does", () => {
    const canvas = canvasOf(image);
    const [page] = canvas.items;
    for (const items of [
      [null, { ...page, items: [null, ...page.items] }],
      [{ ...page, items: page.items[0] }],
      page,
    ]) {
      expect(printable({ ...canvas, items })).toBe(true);
    }
    expect(printable({ ...canvas, items: [null] })).toBe(false);
  });

  it("is about Canvases: a Scene, a Timeline and what is not painted are none", () => {
    expect(printable({ ...canvasOf(image), type: "Scene" })).toBe(false);
    expect(printable({ ...canvasOf(image), type: "Timeline" })).toBe(false);
    const commented = canvasOf(image);
    commented.items[0].items[0].motivation = ["commenting"];
    expect(printable(commented)).toBe(false);
    // A page only named, not yet fetched.
    expect(
      printable({
        type: "Canvas",
        items: [{ id: "https://example.org/page", type: "AnnotationPage" }],
      }),
    ).toBe(false);
  });
});
