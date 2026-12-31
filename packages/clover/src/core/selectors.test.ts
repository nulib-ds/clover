import { navigationOf } from "./clover";
import {
  partOfCollection,
  selectCanvas,
  selectNextCanvases,
  selectStart,
} from "./selectors";
import { p4 } from "../fixtures/presentation4";
import startJson from "../fixtures/iiif-cookbook/0015-start.json";

const collection = {
  id: "https://example.org/collection",
  type: "Collection",
  label: { en: ["Masks"] },
};

describe("partOfCollection", () => {
  it("finds the Collection a Manifest is part of, given one or a list", () => {
    expect(partOfCollection({ partOf: [collection] })).toBe(collection);
    expect(partOfCollection({ partOf: collection })).toBe(collection);
    expect(
      partOfCollection({
        partOf: [{ id: "https://example.org/m", type: "Manifest" }, collection],
      }),
    ).toBe(collection);
  });

  it("is nothing for a Manifest part of none", () => {
    expect(partOfCollection({})).toBeUndefined();
    expect(partOfCollection(null)).toBeUndefined();
    expect(
      partOfCollection({
        partOf: { id: "https://example.org/m", type: "Manifest" },
      }),
    ).toBeUndefined();
  });
});

describe("selectCanvas", () => {
  const canvas = (id: string, label: string) => ({
    id,
    type: "Canvas",
    label: { none: [label] },
  });
  const manifest = {
    id: "https://example.org/manifest",
    type: "Manifest",
    items: [
      canvas("https://example.org/1", "One"),
      canvas("https://example.org/2", "Two"),
      // A Manifest that repeats an id: the first is the one, as a search would find it.
      canvas("https://example.org/1", "Again"),
    ],
  } as never;

  it("finds a Canvas by its id, the first of that id, and null for none", () => {
    expect(selectCanvas(manifest, "https://example.org/2")?.label).toEqual({
      none: ["Two"],
    });
    expect(selectCanvas(manifest, "https://example.org/1")?.label).toEqual({
      none: ["One"],
    });
    expect(selectCanvas(manifest, "https://example.org/3")).toBeNull();
    expect(selectCanvas(manifest, null)).toBeNull();
    expect(selectCanvas(null, "https://example.org/1")).toBeNull();
  });
});

describe("selectNextCanvases", () => {
  const canvas = (n: number) => ({
    id: `https://example.org/${n}`,
    type: "Canvas",
  });
  // A paged Manifest: the cover alone, then spreads.
  const book = {
    id: "https://example.org/book",
    type: "Manifest",
    behavior: ["paged"],
    items: [1, 2, 3, 4, 5].map(canvas),
  } as never;
  const ids = (canvases: Array<{ id: string }>) =>
    canvases.map(({ id }) => id.split("/").pop());

  it("is the view after the one holding a Canvas, a spread whole", () => {
    expect(ids(selectNextCanvases(book, "https://example.org/1"))).toEqual([
      "2",
      "3",
    ]);
    // From either page of a spread, the spread after it.
    expect(ids(selectNextCanvases(book, "https://example.org/3"))).toEqual([
      "4",
      "5",
    ]);
  });

  it("is nothing after the last view, or without a Manifest", () => {
    expect(selectNextCanvases(book, "https://example.org/5")).toEqual([]);
    expect(selectNextCanvases(null, "https://example.org/1")).toEqual([]);
  });
});

describe("navigationOf", () => {
  it("says where the reader is, and moves through the Root", () => {
    const clover = {
      previous: vi.fn(),
      next: vi.fn(),
      first: vi.fn(),
      last: vi.fn(),
      goTo: vi.fn(),
    };
    const at = navigationOf(clover as never, 0, 3);
    expect(at).toMatchObject({
      position: 0,
      total: 3,
      hasPrevious: false,
      hasNext: true,
    });
    expect(navigationOf(clover as never, 2, 3).hasNext).toBe(false);
    at.next();
    at.goTo("https://example.org/2");
    expect(clover.next).toHaveBeenCalled();
    expect(clover.goTo).toHaveBeenCalledWith("https://example.org/2");
  });
});

describe("selectStart", () => {
  it("starts a recording at the time its Manifest's start gives (Cookbook 0015)", () => {
    // Its PointSelector's `t`, as the upgrader writes it in Presentation 4 (`instant`).
    expect(selectStart(p4(startJson as any) as any)).toEqual({
      canvasId:
        "https://iiif.io/api/cookbook/recipe/0015-start/canvas/segment1",
      time: 120.5,
    });
  });

  it("starts at the page of a PDF its Manifest's start gives", () => {
    const id = "https://example.org/report";
    const canvasId = `${id}/canvas`;
    const manifest = (version: number, start: object) => ({
      "@context": `http://iiif.io/api/presentation/${version}/context.json`,
      id,
      type: "Manifest",
      label: { none: ["Report"] },
      start,
      items: [
        { id: canvasId, type: "Canvas", height: 10, width: 8, items: [] },
      ],
    });
    const selected = {
      type: "SpecificResource",
      source: { id: canvasId, type: "Canvas" },
      selector: { type: "FragmentSelector", value: "page=131" },
    };
    const named = { id: `${canvasId}#page=131`, type: "Canvas" };
    for (const each of [
      manifest(3, selected),
      manifest(4, selected),
      manifest(4, named),
    ])
      expect(selectStart(p4(each) as any)).toEqual({ canvasId, page: 131 });
  });
});
