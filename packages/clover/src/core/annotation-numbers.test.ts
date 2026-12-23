import { p4 } from "../fixtures/presentation4";
import {
  numberEntries,
  selectAnnotationNumbers,
  viewKeys,
} from "./annotation-numbers";
import { selectAnnotationSets } from "./annotation-sets";

const BASE = "https://example.org/numbers";

/** One of a paged Manifest's Canvases, its annotations in pages of their own. */
function canvas(
  n: number,
  pages: Record<string, Array<[string, string, string?]>>,
) {
  const id = `${BASE}/canvas/${n}`;
  return {
    id,
    type: "Canvas",
    label: { en: [`Page ${n}`] },
    width: 1000,
    height: 1000,
    items: [
      {
        id: `${id}/paint`,
        type: "AnnotationPage",
        items: [
          {
            id: `${id}/paint/image`,
            type: "Annotation",
            motivation: "painting",
            body: {
              id: `${BASE}/${n}.jpg`,
              type: "Image",
              format: "image/jpeg",
              width: 1000,
              height: 1000,
            },
            target: id,
          },
        ],
      },
    ],
    annotations: Object.entries(pages).map(([page, notes]) => ({
      id: `${BASE}/page/${page}/${n}`,
      type: "AnnotationPage",
      items: notes.map(([note, text, motivation]) => ({
        id: `${BASE}/note/${note}`,
        type: "Annotation",
        motivation: motivation ?? "commenting",
        body: { type: "TextualBody", value: text, format: "text/plain" },
        target: `${id}#xywh=10,10,100,100`,
      })),
    })),
  };
}

/** A cover alone, then Pages 2 and 3 as a spread, Page 2 with a page of OCR too. */
const paged = () =>
  p4({
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${BASE}/manifest`,
    type: "Manifest",
    label: { en: ["Numbers"] },
    behavior: ["paged"],
    items: [
      canvas(1, {
        notes: [
          ["a1", "Cover"],
          ["a2", "Cover again"],
        ],
      }),
      canvas(2, {
        notes: [["b1", "Left"]],
        ocr: [
          ["w1", "word", "supplementing"],
          ["w2", "word", "supplementing"],
        ],
        tags: [["b2", "Left tag", "tagging"]],
      }),
      canvas(3, { notes: [["c1", "Right"]] }),
    ],
  });

const byNote = (numbers: Map<string, number>) =>
  Object.fromEntries(
    [...numbers].map(([id, number]) => [
      id.replace(`${BASE}/note/`, ""),
      number,
    ]),
  );

describe("numberEntries", () => {
  const sequence = {
    canvases: ["a", "b", "c", "d", "e"].map((id) => ({ id })),
    views: [[0], [1, 2], [3, 4]],
  };

  it("counts a spread's Canvases on together, from 1 again in each view", () => {
    const entries = [
      { id: "a1", canvasId: "a" },
      { id: "b1", canvasId: "b" },
      { id: "b2", canvasId: "b" },
      { id: "c1", canvasId: "c" },
      { id: "d1", canvasId: "d" },
      { id: "e1", canvasId: "e" },
    ];
    expect(Object.fromEntries(numberEntries(entries, sequence))).toEqual({
      a1: 1,
      b1: 1,
      b2: 2,
      c1: 3,
      d1: 1,
      e1: 2,
    });
  });

  it("goes by the Canvases' order, then the entries' own, as the list groups them", () => {
    // A first set's on c and b, then a second's on b.
    const entries = [
      { id: "c1", canvasId: "c" },
      { id: "b1", canvasId: "b" },
      { id: "b2", canvasId: "b" },
    ];
    expect(Object.fromEntries(numberEntries(entries, sequence))).toEqual({
      b1: 1,
      b2: 2,
      c1: 3,
    });
  });

  it("counts a Canvas outside the sequence alone, the groups as the annotations come", () => {
    const entries = [
      { id: "x1", canvasId: "elsewhere" },
      { id: "c1", canvasId: "c" },
      { id: "b1", canvasId: "b" },
      { id: "x2", canvasId: "elsewhere" },
    ];
    expect(Object.fromEntries(numberEntries(entries, sequence))).toEqual({
      x1: 1,
      x2: 2,
      c1: 1,
      b1: 2,
    });
  });

  it("keeps an annotation given twice at its first number", () => {
    const entries = [
      { id: "a1", canvasId: "a" },
      { id: "a1", canvasId: "a" },
      { id: "a2", canvasId: "a" },
    ];
    expect(Object.fromEntries(numberEntries(entries, sequence))).toEqual({
      a1: 1,
      a2: 2,
    });
  });
});

describe("viewKeys", () => {
  it("gives a spread's Canvases one view, and a Canvas outside the sequence its own", () => {
    const viewIn = viewKeys({
      canvases: ["a", "b", "c"].map((id) => ({ id })),
      views: [[0], [1, 2]],
    });
    expect(["a", "b", "c", "elsewhere"].map(viewIn)).toEqual([
      0,
      1,
      1,
      "elsewhere",
    ]);
  });
});

describe("selectAnnotationNumbers", () => {
  it("numbers what the Annotations list shows by view, never the OCR it leaves out", () => {
    const manifest = paged();
    const numbers = selectAnnotationNumbers(manifest, []);
    expect(byNote(numbers)).toEqual({ a1: 1, a2: 2, b1: 1, b2: 2, c1: 3 });
    // The OCR is a set of its own, listed nowhere.
    expect(
      selectAnnotationSets(manifest, []).some((set) =>
        set.entries.some((entry) => entry.id === `${BASE}/note/w1`),
      ),
    ).toBe(true);
  });

  it("gives the same numbers back while nothing changes", () => {
    const manifest = paged();
    expect(selectAnnotationNumbers(manifest, [])).toBe(
      selectAnnotationNumbers(manifest, []),
    );
  });
});
