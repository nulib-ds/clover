import { itemsOfManifest } from "./items";
import { paintedBodies } from "./painted-bodies";
import { bodiesOf, imageApiSelector, isPainting } from "./painting";
import { stillSource } from "./thumbnail";

const image = (id: string) => ({
  id,
  type: "Image",
  format: "image/jpeg",
  width: 100,
  height: 80,
});

/** A Canvas painting `body` through one annotation, with these motivations. */
const canvas = (body: unknown, motivation: unknown = "painting") => ({
  id: "https://example.org/canvas",
  type: "Canvas",
  width: 100,
  height: 80,
  items: [
    {
      id: "https://example.org/page",
      type: "AnnotationPage",
      items: [
        {
          id: "https://example.org/annotation",
          type: "Annotation",
          motivation,
          body,
          target: "https://example.org/canvas",
        },
      ],
    },
  ],
});

describe("isPainting", () => {
  it("is `painting` among the motivations, or none said", () => {
    expect(isPainting({ motivation: "painting" })).toBe(true);
    expect(isPainting({ motivation: ["commenting", "painting"] })).toBe(true);
    expect(isPainting({})).toBe(true);
    expect(isPainting({ motivation: "supplementing" })).toBe(false);
  });

  it("reads `painting` in any case, as a resource may write it (#423)", () => {
    expect(isPainting({ motivation: "Painting" })).toBe(true);
    expect(isPainting({ motivation: ["Commenting", "PAINTING"] })).toBe(true);
    expect(isPainting({ motivation: "Paintings" })).toBe(false);
    expect(
      paintedBodies(canvas(image("https://example.org/a.jpg"), "Painting")),
    ).toHaveLength(1);
  });
});

describe("bodiesOf", () => {
  it("unwraps Presentation 4's groups", () => {
    const a = image("https://example.org/a.jpg");
    const b = image("https://example.org/b.jpg");
    expect(bodiesOf({ body: { type: "Composite", items: [a, b] } })).toEqual([
      a,
      b,
    ]);
    expect(bodiesOf({ body: a })).toEqual([a]);
    expect(bodiesOf({})).toEqual([]);
  });
});

describe("paintedBodies", () => {
  it("reads a Choice's first item, a SpecificResource's source and a group's items", () => {
    const a = image("https://example.org/a.jpg");
    const b = image("https://example.org/b.jpg");
    const bodies = (body: unknown) =>
      paintedBodies(canvas(body)).map(({ body }) => body);
    expect(bodies({ type: "Choice", items: [a, b] })).toEqual([a]);
    expect(bodies({ type: "SpecificResource", source: a })).toEqual([a]);
    expect(
      bodies({ type: "SpecificResource", source: "https://example.org/c" }),
    ).toEqual([{ id: "https://example.org/c" }]);
    expect(bodies({ type: "List", items: [a, b] })).toEqual([a, b]);
  });

  it("keeps the region of an image a painting shows, as the Canvas reads it", () => {
    const a = image("https://example.org/a.jpg");
    const regions = (body: unknown) =>
      paintedBodies(canvas(body)).map(({ region }) => region);
    const cut = {
      type: "SpecificResource",
      source: a,
      selector: { type: "ImageApiSelector", region: "10,20,30,40" },
    };
    // A SpecificResource's Image API selector (Cookbook 0299), in a Choice too.
    expect(regions(cut)).toEqual(["10,20,30,40"]);
    expect(regions({ type: "Choice", items: [cut, a] })).toEqual([
      "10,20,30,40",
    ]);
    // An image's own `region`; none where nothing cuts it, or the selector only turns it.
    expect(regions({ ...a, region: "pct:0,0,50,50" })).toEqual([
      "pct:0,0,50,50",
    ]);
    expect(regions(a)).toEqual([undefined]);
    expect(
      regions({
        type: "SpecificResource",
        source: a,
        selector: { type: "ImageApiSelector", rotation: "90" },
      }),
    ).toEqual([undefined]);
    expect(imageApiSelector(cut)).toEqual(cut.selector);
    expect(imageApiSelector(a)).toBeUndefined();
  });

  it("leaves out what is not painted", () => {
    expect(
      paintedBodies(
        canvas(image("https://example.org/a.jpg"), "supplementing"),
      ),
    ).toEqual([]);
  });
});

/*
 * What reads the painting reads it one way (2026-10-27): a Canvas painting its image
 * inside a group has that image as its still, and Items knows it for an image.
 */
describe("a Canvas painting its image inside a Presentation 4 group", () => {
  const grouped = canvas({
    type: "Composite",
    items: [image("https://example.org/a.jpg")],
  });

  it("has that image as its still", () => {
    expect(stillSource(grouped)).toMatchObject({
      src: "https://example.org/a.jpg",
    });
  });

  it("is an image to Items", () => {
    const [item] = itemsOfManifest({
      id: "https://example.org/manifest",
      type: "Manifest",
      items: [grouped],
    } as never);
    expect(item.parts[0].media).toBe("Image");
  });
});
