import { act, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";

import Annotations, {
  type CanvasAnnotation,
  type PlacedAnnotation,
  placeAnnotations,
} from "../Annotations";
import { Numbers } from "./Numbers";
import {
  type NumberPlace,
  type WorldOf,
  clipUnder,
  joinNumbers,
  numberAnnotations,
  numberPlaced,
  placeNumbers,
  stackNumbers,
} from "./marks";
import { readSvgShape } from "../../../core/svg-shape";
import type { Rect } from "../../../lib/renderer";

const A = "https://example.org/canvas/a";
const B = "https://example.org/canvas/b";
const still = [{ id: A }, { id: B }];

/** An annotation on `canvas` (its index in the view), `fragment` after its id. */
const on = (
  id: string,
  canvas: 0 | 1,
  options: { page?: string; motivation?: string; fragment?: string } = {},
): CanvasAnnotation => ({
  annotation: {
    id,
    type: "Annotation",
    motivation: options.motivation ?? "commenting",
    target: `${[A, B][canvas]}${options.fragment ?? "#xywh=0,0,10,10"}`,
  } as CanvasAnnotation["annotation"],
  targetIndex: canvas,
  ...(options.page ? { pageId: options.page } : {}),
});

const numbers = (
  annotations: CanvasAnnotation[],
  unlisted: string[] = [],
  canvases: { id: string; duration?: number }[] = still,
) =>
  Object.fromEntries(
    numberAnnotations(annotations, canvases, unlisted),
  ) as Record<string, number>;

describe("numberAnnotations", () => {
  it("counts the Canvases it shows on together, by Canvas, from 1, as the list does", () => {
    const given = [
      on("a1", 0),
      on("b1", 1),
      on("a2", 0, { fragment: "" }), // on the whole Canvas: no hotspot, but listed
      on("b2", 1, { fragment: "#xywh=5,5,1,1" }),
    ];
    expect(numbers(given)).toEqual({ a1: 1, a2: 2, b1: 3, b2: 4 });
  });

  it("finds the Canvas its target names before its place in the view", () => {
    const named = { ...on("a0", 0), targetIndex: 1 };
    expect(numbers([on("b1", 1), named])).toEqual({ a0: 1, b1: 2 });
  });

  it("numbers nothing the list leaves out: a search's results, the Ranges' regions", () => {
    const given = [
      on("hit", 0, { page: "search", motivation: "highlighting" }),
      on("region", 0, { page: "contents" }),
      on("note", 0, { page: "notes" }),
    ];
    expect(numbers(given, ["search", "contents"])).toEqual({ note: 1 });
  });

  it("numbers no still Canvas's OCR, shown or not, but a page with more than OCR whole", () => {
    const text = { motivation: "supplementing" };
    const given = [
      on("word-1", 0, { ...text, page: "ocr" }),
      on("word-2", 0, { ...text, page: "ocr" }),
      on("note", 0, { page: "notes" }),
      on("line", 0, { ...text, page: "mixed" }),
      on("tag", 0, { page: "mixed", motivation: "tagging" }),
    ];
    expect(numbers(given)).toEqual({ note: 1, line: 2, tag: 3 });
  });

  it("numbers a recording's text on its regions, which the list keeps", () => {
    const playing = [{ id: A, duration: 30 }, { id: B }];
    const given = [
      on("said", 0, { page: "said", motivation: "supplementing" }),
    ];
    expect(numbers(given, [], playing)).toEqual({ said: 1 });
  });
});

describe("numberPlaced", () => {
  const entry = (id: string, pageId?: string) =>
    ({ id, ...(pageId ? { pageId } : {}) }) as PlacedAnnotation;
  const numbers = new Map([
    ["note/1", 1],
    ["note/2", 2],
  ]);

  it("is by annotation, as each is placed, none for one the list gives none", () => {
    const [one, two, other] = [
      entry("note/1", "page"),
      entry("note/2"),
      entry("read/1", "page"),
    ];
    expect(numberPlaced([two, other, one], numbers)).toEqual(
      new Map([
        [two, 2],
        [one, 1],
      ]),
    );
  });

  it("gives a search's results none, though their ids are of annotations listed", () => {
    const [result, listed] = [
      entry("note/1", "search"),
      entry("note/1", "page"),
    ];
    const found = numberPlaced([result, listed], numbers, ["search"]);
    expect([...found.keys()]).toEqual([listed]);
    expect(found.get(listed)).toBe(1);
  });

  it("gives one there twice a number once, as by a page two Canvases name", () => {
    const [first, again] = [entry("note/1", "page"), entry("note/1", "page")];
    const found = numberPlaced([first, again], numbers);
    expect(found.size).toBe(1);
    expect(found.has(first)).toBe(true);
    expect(found.has(again)).toBe(false);
  });
});

type Box = [x: number, y: number, width: number, height: number];
const rect = ([x, y, width, height]: Box) => ({ x, y, width, height });

/** An annotation in the view, on `box`, in world units: here the Body's pixels at home. */
const placed = (
  id: string,
  box: Box,
  more: Partial<PlacedAnnotation> = {},
): PlacedAnnotation =>
  ({ id, world: rect(box), label: null, ...more }) as PlacedAnnotation;

const svg = (markup: string) => {
  const shape = readSvgShape(`<svg>${markup}</svg>`)!;
  const { x, y, width, height } = shape.box;
  return {
    box: [x, y, width, height] as Box,
    shape: { kind: "svg" as const, svg: shape },
  };
};

/** Each of them numbered, in the order given. */
const inOrder = (given: readonly PlacedAnnotation[]) =>
  new Map(given.map((entry, index) => [entry, index + 1]));

/** The view as it opens, in which a number is 26px and a figure of it 7px wide. */
const home = {
  body: rect([0, 0, 1000, 800]),
  size: 26,
  gap: 4,
  figure: 7,
};

/** Lines of text, `every` px apart. */
const lines = (count: number, [x, y, width]: number[], every = 14) =>
  Array.from({ length: count }, (_, line) =>
    placed(`line ${line + 1}`, [x, y + every * line, width, 12]),
  );

describe("placeNumbers", () => {
  /** Which side of its box each number stands on, all of them numbered. */
  const places = (given: PlacedAnnotation[]) =>
    Object.fromEntries(
      [...placeNumbers(given, inOrder(given), home)].map(([id, { at }]) => [
        id,
        at,
      ]),
    );

  it("has each over its box, as a comment is pinned, where nothing is in its way", () => {
    expect(
      places([
        placed("large", [100, 100, 400, 300]),
        placed("thin", [600, 500, 300, 6]),
        placed("tiny", [100, 600, 4, 4]),
      ]),
    ).toEqual({ large: "over", thin: "over", tiny: "over" });
    // The catalog's plates: Then in the corner of Now, and a little above it.
    expect(
      places([
        placed("then", [280, 110, 200, 130]),
        placed("now", [60, 120, 420, 400]),
      ]),
    ).toEqual({ then: "over", now: "over" });
  });

  it("has a column's at their left, lines of text say, as a margin's numbers are", () => {
    expect(places(lines(3, [100, 100, 300]))).toEqual({
      "line 1": "left",
      "line 2": "left",
      "line 3": "left",
    });
    // Side by side they are no column.
    expect(
      places([
        placed("one", [100, 100, 100, 20]),
        placed("next", [240, 100, 100, 20]),
      ]),
    ).toEqual({ one: "over", next: "over" });
  });

  it("goes round the box at the Body's edge, to the first side that shows it whole", () => {
    expect(places([placed("edge", [10, 100, 200, 100])])).toEqual({
      edge: "over",
    });
    expect(places([placed("corner", [10, 5, 200, 100])])).toEqual({
      corner: "right",
    });
    expect(places([placed("across the top", [10, 5, 980, 100])])).toEqual({
      "across the top": "under",
    });
    expect(places([placed("all of it", [0, 0, 1000, 800])])).toEqual({
      "all of it": "over",
    });
  });

  it("has a page's lines at their right where the edge is at their left, over the first alone", () => {
    expect(places(lines(3, [10, 100, 300]))).toEqual({
      "line 1": "over",
      "line 2": "right",
      "line 3": "right",
    });
  });

  it("would rather lie inside another's box than across its outline", () => {
    const around = placed("around", [100, 100, 600, 500]);
    expect(places([around, placed("by its top", [300, 110, 100, 50])])).toEqual(
      {
        around: "over",
        "by its top": "left",
      },
    );
    expect(places([around, placed("within", [300, 300, 100, 50])])).toEqual({
      around: "over",
      within: "over",
    });
  });

  it("says which boxes one lies on, or comes to as it nears its own, zoomed into", () => {
    const [around, within, near, clear] = [
      placed("around", [100, 100, 600, 500]),
      placed("within", [300, 300, 100, 50]),
      // 3px from where the number of the one after stands: nearer than a gap.
      placed("near", [187, 675, 10, 10]),
      placed("clear", [200, 700, 100, 50]),
    ];
    const given = [around, within, near, clear];
    const found = placeNumbers(given, inOrder(given), home);
    expect(found.get("within")!.on).toEqual([around]);
    expect(found.get("clear")).toMatchObject({ at: "over", on: [near] });
    expect(found.get("around")).not.toHaveProperty("on");
  });

  it("judges one that follows a recording by the edge alone, all the way along", () => {
    const along = (...boxes: Box[]) => ({
      track: boxes.map((box, time) => ({ time, world: rect(box) })) as never,
    });
    const [near, far]: Box[] = [
      [400, 5, 100, 100],
      [400, 300, 100, 100],
    ];
    const still = placed("still", [390, 260, 50, 30]);
    expect(
      places([
        still,
        placed("passing", far, along(far, [500, 300, 100, 100])),
        placed("to the edge", far, along(far, near)),
      ]),
    ).toEqual({ still: "over", passing: "over", "to the edge": "left" });
    // Nor is one that stays judged by what passes it.
    expect(
      places([
        placed("still", [430, 340, 300, 200]),
        placed("passing", far, along(far, near)),
      ]).still,
    ).toBe("over");
  });

  it("gives a point none, which is its marker, and has the others' keep clear of that", () => {
    // Pinned to the point by its corner, it is in the way over the box and at its left.
    expect(
      places([
        placed("point", [80, 105, 10, 10], { shape: { kind: "point" } }),
        placed("box", [100, 100, 200, 100]),
      ]),
    ).toEqual({ box: "right" });
  });

  it("turns a point's about it, where the Body's edge would cut it off, and no other's", () => {
    const point = (id: string, x: number, y: number) =>
      placed(id, [x - 5, y - 5, 10, 10], { shape: { kind: "point" } });
    const given = [
      point("clear", 500, 400),
      point("top", 500, 10),
      point("end", 990, 400),
      point("top end", 990, 10),
      // 26px and no more is all it takes.
      point("near", 974, 26),
    ];
    const pins = (body = home.body) =>
      [...placeNumbers(given, inOrder(given), { ...home, body })].map(
        ([id, { pin }]) => [id, pin],
      );
    expect(pins()).toEqual([
      ["top", "top left"],
      ["end", "bottom right"],
      ["top end", "top right"],
    ]);
    // Nor where no corner would show it whole: in a Body smaller than it, or out of sight.
    expect(pins(rect([0, 0, 20, 20]))).toEqual([]);
    // Wider, past two figures.
    expect(
      placeNumbers([given[4]], new Map([[given[4], 1234]]), home).get("near"),
    ).toMatchObject({ pin: "bottom right" });
  });

  it("has a shape's by the part of its box it reaches, never by an empty corner", () => {
    const place = (markup: string, body = home.body) => {
      const { box, shape } = svg(markup);
      const entry = placed("shape", box, { shape });
      return placeNumbers([entry], new Map([[entry, 1]]), {
        ...home,
        body,
      }).get("shape");
    };
    const steeple =
      '<polygon points="200,100 300,300 300,400 100,400 100,300"/>';
    // Over its tip; else at its left wall, which starts two thirds of the way down.
    expect(place(steeple)).toEqual({ at: "over", from: 0.5, side: 0 });
    const wall = place(steeple, rect([0, 90, 1000, 700]))!;
    expect(wall.at).toBe("left");
    expect(wall.from).toBeCloseTo(2 / 3);
    expect(wall.side).toBeCloseTo(1 / 3);
    // A circle, by its topmost point.
    expect(place('<circle cx="300" cy="300" r="80"/>')).toEqual({
      at: "over",
      from: 0.5,
      side: 0,
    });
  });

  it("numbers only those given one, and has them over their boxes until the view is known", () => {
    const given = [
      placed("numbered", [10, 100, 200, 100]),
      placed("a search's", [300, 100, 200, 100]),
    ];
    expect(placeNumbers(given, new Map([[given[0], 1]]), null)).toEqual(
      new Map([["numbered", { at: "over", from: 0, side: 1 }]]),
    );
  });
});

describe("stackNumbers", () => {
  /** The order they stack in, the lowest first, each number on the boxes `on` says. */
  const stack = (
    bySize: PlacedAnnotation[],
    on: Record<string, PlacedAnnotation[]>,
    joined: PlacedAnnotation[] = [],
  ) =>
    stackNumbers(
      bySize,
      new Map(
        bySize.map(({ id }) => [
          id,
          { at: "left", from: 0, side: 1, ...(on[id] ? { on: on[id] } : {}) },
        ]),
      ),
      new Set(joined),
    ).map(({ id }) => id);

  const large = placed("large", [100, 100, 400, 300]);
  const inside = placed("inside", [200, 200, 50, 50]);
  // Where the number of the large one stands, at its left.
  const beneath = placed("beneath", [60, 90, 36, 60]);

  it("is by size, the smaller over the larger, where no number lies on another's box", () => {
    expect(stack([large, inside, beneath], {})).toEqual([
      "large",
      "inside",
      "beneath",
    ]);
  });

  it("has a box over a smaller one its number lies on, and what is inside it over both", () => {
    expect(
      stack([large, inside, beneath], { large: [beneath], inside: [large] }),
    ).toEqual(["beneath", "large", "inside"]);
  });

  it("never has it over one whose middle it would cover, out of reach", () => {
    expect(stack([large, inside], { large: [inside] })).toEqual([
      "large",
      "inside",
    ]);
  });

  it("goes by no number joined to others, which its own box does not show", () => {
    expect(stack([large, beneath], { large: [beneath] }, [large])).toEqual([
      "large",
      "beneath",
    ]);
  });

  it("keeps each once, where the numbers of two lie on each other's boxes", () => {
    expect(
      stack([large, beneath], { large: [beneath], beneath: [large] }).sort(),
    ).toEqual(["beneath", "large"]);
  });
});

describe("joinNumbers", () => {
  /** Those joined at a zoom, by which the numbers are that much smaller on the picture. */
  const join = (
    given: PlacedAnnotation[],
    {
      zoom = 1,
      body = home.body,
      worldOf = undefined as WorldOf | undefined,
    } = {},
  ) => {
    const numbers = inOrder(given);
    return joinNumbers(
      given,
      numbers,
      placeNumbers(given, numbers, { ...home, body }),
      { size: 26 / zoom, gap: 4 / zoom, figure: 7 / zoom },
      zoom === 1 ? body : null,
      worldOf,
    );
  };
  const labels = (
    given: PlacedAnnotation[],
    options?: Parameters<typeof join>[1],
  ) => join(given, options).map(({ label }) => label);

  it("joins none that stand clear of each other, by as much as of their own boxes", () => {
    const [above, below] = [
      placed("above", [100, 100, 300, 40]),
      placed("below", [100, 130, 300, 40]),
    ];
    // 26px and a gap of 4 from one to the next.
    expect(join([above, below])).toEqual([]);
    expect(labels([above, placed("nearer", [100, 129, 300, 40])])).toEqual([
      "1–2",
    ]);
  });

  it("joins those that would overlap, and parts them as the view zooms in", () => {
    const page = lines(3, [100, 100, 300]);
    const [joined, ...more] = join(page);
    expect(more).toEqual([]);
    // As wide as a number and its three figures, at the left of the first of them.
    expect(joined).toMatchObject({
      members: page,
      by: page[0],
      place: { at: "left" },
      label: "1–3",
      figures: "1–3",
      width: 26 + 3 * 7,
    });
    expect(joined.on.size).toBe(0);
    expect(labels(page, { zoom: 1.5 })).toEqual(["1–2"]);
    expect(labels(page, { zoom: 2.2 })).toEqual([]);
  });

  it("joins two whose squared corners would meet, clear of each other as circles", () => {
    /** Two numbers 30.4px apart, middle to middle: the first over its box, the next `down`. */
    const pair = (down: 1 | -1) => {
      const given = [
        placed("over", [100, 100, 300, 40]),
        placed("left", [108.5, 70 + 21.5 * down, 300, 40]),
      ];
      const whole = { from: 0, side: 1 };
      return joinNumbers(
        given,
        inOrder(given),
        new Map<string, NumberPlace>([
          ["over", { at: "over", ...whole }],
          ["left", { at: "left", ...whole }],
        ]),
        { size: 26, gap: 4, figure: 7 },
      );
    };
    // Down from the first, its top right corner is by that one's bottom left; up, neither is.
    expect(pair(1)).toHaveLength(1);
    expect(pair(-1)).toEqual([]);
  });

  it("shows each run of them by its ends, and of more than two the first", () => {
    // Every other line of the page is on its other side, so the numbers alternate.
    const sides = (order: string) =>
      [...order].map((side, index) =>
        placed(`${index + 1}`, [
          side === "a" ? 100 : 600,
          100 + 2 * index,
          300,
          12,
        ]),
      );
    const shown = (order: string) =>
      join(sides(order)).map(({ label, figures }) => [label, figures]);
    expect(shown("aabba")).toEqual([
      ["1–2, 5", "1–2, 5"],
      ["3–4", "3–4"],
    ]);
    expect(shown("aababa")).toEqual([
      ["1–2, …", "1–2, 4, 6"],
      ["3, 5", "3, 5"],
    ]);
  });

  it("stands them clear of all of their boxes, within the Body", () => {
    // Lines from edge to edge, down from the top: under the last is all the room there is.
    const page = lines(3, [10, 10, 980]);
    const [joined, ...more] = join(page);
    expect(more).toEqual([]);
    expect(joined).toMatchObject({
      by: page[2],
      place: { at: "under" },
      label: "1–3",
    });
  });

  it("takes in a number they would still overlap, and leaves one they would not", () => {
    // Too wide for either side of two lines, with a number in the way over them and under.
    const given = [
      placed("1", [40, 40, 120, 10]),
      placed("2", [40, 54, 120, 10]),
      placed("3", [100, 20, 60, 8]),
      placed("4", [100, 84, 60, 8]),
    ];
    const joined = join(given, { body: rect([0, 0, 200, 120]) });
    expect(
      joined.map(({ label, by, place }) => [label, by.id, place.at]),
    ).toEqual([["1–3", "1", "over"]]);
  });

  it("says whose boxes they lie on", () => {
    const given = [
      placed("around", [60, 60, 600, 500]),
      ...lines(2, [300, 300, 200]),
    ];
    const [joined] = join(given);
    expect(joined).toMatchObject({ label: "2–3", place: { at: "left" } });
    expect([...joined.on]).toEqual(["around"]);
  });

  it("counts one that follows a recording only where it is now", () => {
    const passing = placed("passing", [100, 500, 300, 40], {
      track: [{ time: 0, world: rect([100, 500, 300, 40]) }] as never,
    });
    const still = placed("still", [100, 100, 300, 40]);
    const at = (world: Rect | null) =>
      labels([still, passing], {
        worldOf: (entry) => (entry === passing ? world : entry.world),
      });
    expect(at(passing.world)).toEqual([]);
    expect(at(rect([100, 110, 300, 40]))).toEqual(["1–2"]);
    expect(at(null)).toEqual([]);
  });

  /*
   * What the rest is for (Mat, 2026-12-21: "numbers should not overlap eachother"), on a
   * page as close as a catalog's is: 62 lines in two columns, some of them short beside a
   * picture. Each mark is placed here as `Numbers.css` has it, not by the code's own
   * sums, so the two are held to each other as well.
   */
  describe("on a crowded page, at any zoom", () => {
    const page = Array.from({ length: 62 }, (_, line) => {
      const column = Number(line >= 30);
      const row = line - 30 * column;
      return placed(`${line + 1}`, [
        column ? 520 : 60,
        60 + 10 * row,
        row % 12 > 6 ? 120 : 380,
        8,
      ]);
    });
    const numbers = inOrder(page);
    const places = placeNumbers(page, numbers, home);

    const standing = (
      { x, y, width: w, height: h }: Rect,
      { at, from, side }: NumberPlace,
      width: number,
      size: number,
      gap: number,
    ): Rect => {
      const beside = at === "left" || at === "right";
      return {
        x: beside
          ? at === "left"
            ? x - gap - width
            : x + w + gap
          : x + w * from,
        y: beside
          ? y + h * from + Math.min((h * side) / 2, size / 2) - size / 2
          : at === "over"
            ? y - gap - size
            : y + h + gap,
        width,
        height: size,
      };
    };

    /** All round a mark: its round ends, its straight sides, and its squared corner. */
    const outline = (
      { x, y, width, height }: Rect,
      at: NumberPlace["at"],
    ): number[][] => {
      const radius = height / 2;
      const all = Array.from({ length: 24 }, (_, index) => {
        const angle = (index / 12) * Math.PI;
        return [
          (Math.cos(angle) > 0 ? x + width - radius : x + radius) +
            radius * Math.cos(angle),
          y + radius + radius * Math.sin(angle),
        ];
      });
      for (let on = x + radius; on < x + width - radius; on += radius / 2)
        all.push([on, y], [on, y + height]);
      all.push([at === "left" ? x + width : x, at === "over" ? y + height : y]);
      return all;
    };
    const apart = (one: number[][], other: number[][]) => {
      let least = Infinity;
      for (const [x, y] of one)
        for (const [otherX, otherY] of other)
          least = Math.min(least, Math.hypot(x - otherX, y - otherY));
      return least;
    };

    it.each([1, 1.25, 1.6, 2, 3, 4])("×%s", (zoom) => {
      const [size, gap, figure] = [26 / zoom, 4 / zoom, 7 / zoom];
      const joined = join(page, { zoom });
      const held = joined.flatMap(({ members }) => members);
      // Each number is somewhere, once.
      expect(new Set(held).size).toBe(held.length);
      const marks = [
        ...joined.map(({ by, place, width, members }) => ({
          members,
          at: place.at,
          rect: standing(by.world, place, width, size, gap),
        })),
        ...page
          .filter((entry) => !held.includes(entry))
          .map((entry) => ({
            members: [entry],
            at: places.get(entry.id)!.at,
            rect: standing(entry.world, places.get(entry.id)!, size, size, gap),
          })),
      ];
      for (const [index, { rect, at, members }] of marks.entries()) {
        // Clear of the box of each it numbers.
        for (const { world } of members)
          expect(
            rect.x + rect.width <= world.x ||
              rect.x >= world.x + world.width ||
              rect.y + rect.height <= world.y ||
              rect.y >= world.y + world.height,
          ).toBe(true);
        // And of every other mark, all round it.
        for (const { rect: other, at: side } of marks.slice(index + 1))
          expect(
            apart(outline(rect, at), outline(other, side)),
          ).toBeGreaterThan(gap - 1e-6);
      }
      for (const { label, width } of joined)
        expect(width).toBeCloseTo(size + label.length * figure);
      if (zoom === 1) expect(joined.length).toBeGreaterThan(5);
      if (zoom === 4) expect(joined).toEqual([]);
    });
  });
});

describe("clipUnder", () => {
  /** Whether it leaves a point (px from the entry's corner) in sight, at a size. */
  const leaves = (clip: string, [width, height]: [number, number]) => {
    const px = (value: string, length: number) => {
      const [, share, add] = value.match(
        /^(?:calc\()?(?:(-?[\d.]+)%)?(?: \+ )?(?:(-?[\d.]+)px)?\)?$/,
      )!;
      return (Number(share ?? 0) / 100) * length + Number(add ?? 0);
    };
    const corners = clip
      .slice("polygon(evenodd, ".length, -1)
      .split(", ")
      .map((corner) => corner.match(/calc\([^)]*\)|\S+/g)!)
      .map(([x, y]) => [px(x, width), px(y, height)]);
    return (x: number, y: number) =>
      corners.reduce((inside, [bx, by], index) => {
        const [ax, ay] = corners[(index || corners.length) - 1];
        return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax
          ? !inside
          : inside;
      }, false);
  };

  it("takes what lies on the active box, its number's too, at any zoom", () => {
    // A line of text under a longer one: its number, at its left, reaches up on to that.
    const line = placed("line", [200, 120, 200, 20]);
    const over = placed("active", [100, 95, 400, 30]);
    const clip = clipUnder(line, over)!;
    for (const zoom of [1, 7]) {
      const at = leaves(clip, [200 * zoom, 20 * zoom]);
      // Its number: the part on the line above it, then the rest.
      expect(at(-17, 5 * zoom - 1)).toBe(false);
      expect(at(-17, 5 * zoom + 1)).toBe(true);
      // Its own lines, as its mask has them.
      expect(at(100, 5 * zoom - 1)).toBe(false);
      expect(at(100, 5 * zoom + 1)).toBe(true);
    }
  });

  it("takes nothing under a point, or by a shape's empty corners", () => {
    const { box, shape } = svg('<circle cx="100" cy="100" r="80"/>');
    const line = placed("line", [10, 10, 100, 10]);
    expect(clipUnder(line, placed("shape", box, { shape }))).toBeNull();
    expect(
      clipUnder(line, placed("point", box, { shape: { kind: "point" } })),
    ).toBeNull();
  });
});

describe("a hotspot's number", () => {
  it("is heard first in its hotspot's name, as it is seen (WCAG 2.5.3), and marks a point", async () => {
    const container = document.createElement("div");
    const target = (selector: object) => ({
      type: "SpecificResource",
      source: A,
      selector,
    });
    const given = (id: string, body: string | null, target: unknown) => ({
      annotation: {
        id,
        type: "Annotation",
        motivation: ["commenting"],
        ...(body ? { body: { type: "TextualBody", value: body } } : {}),
        target,
      } as never,
      targetIndex: 0,
    });
    const placed = placeAnnotations(
      [
        given("then", "Then", `${A}#xywh=10,20,30,40`),
        given("quiet", null, `${A}#xywh=50,20,30,40`),
        given("spot", "Spot", target({ type: "PointSelector", x: 5, y: 6 })),
        given("extra", "Extra", `${A}#xywh=90,20,30,40`),
      ],
      (rect) => rect,
      readSvgShape,
    );
    const numbers = new Map([
      ["then", 7],
      ["quiet", 8],
      ["spot", 9],
    ]);
    await act(async () => {
      render(
        <Annotations
          renderer={
            {
              overlays: { container, add: () => () => undefined },
              invalidate: () => undefined,
            } as never
          }
          placed={placed}
          sceneVersion={1}
          active={null}
          selected={null}
          toGoTo={null}
          onActivate={() => undefined}
          onSelect={() => undefined}
          numbers={(hotspots) => <Numbers {...hotspots} numbers={numbers} />}
        />,
      );
    });
    const hotspots = [
      ...container.querySelectorAll(".clover-canvas-annotation"),
    ];
    // One the numbers leave out (a search's result) is as it is without them.
    expect(hotspots.map((one) => one.getAttribute("data-number"))).toEqual([
      "7",
      "8",
      "9",
      null,
    ]);
    const names = ["7 Then", "8", "9 Spot", "Extra"];
    hotspots.forEach((one, index) =>
      expect(one.querySelector("input")).toHaveAccessibleName(names[index]),
    );
    expect(
      container.querySelector(".clover-canvas-annotation-point"),
    ).toBeNull();
    // Heard in the name, not twice.
    const shown = [
      ...container.querySelectorAll(".clover-canvas-annotation-number"),
    ];
    expect(shown.map((number) => number.textContent)).toEqual(["7", "8", "9"]);
    for (const number of shown)
      expect(number).toHaveAttribute("aria-hidden", "true");
  });
});

/*
 * A number is filled as a control is and marks a point in place of its dot, so it takes its
 * colors from the controls alone, as a point does (`styles/points.test.ts`; N62): never
 * the page's text or ground, which its dark mode swaps, losing the disc in its rim.
 */
it("takes a number's colors from the controls, never the page's own", () => {
  const css = readFileSync(resolve(__dirname, "Numbers.css"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");
  const own = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(
    ([, selector]) => selector.includes(".clover-canvas-annotation-number"),
  );
  expect(own.length).toBeGreaterThan(3);
  expect(
    own
      .filter(([, , body]) => /--clover-color-(?:primary|secondary)/.test(body))
      .map(([, selector]) => selector.trim()),
  ).toEqual([]);
  const [, , rest] = own.find(
    ([, selector]) => selector.trim() === ".clover-canvas-annotation-number",
  )!;
  expect(rest).toContain(
    "border: 1px solid var(--clover-color-control-glyph, #fff)",
  );
  expect(rest).toContain(
    "background-color: var(--clover-color-control, #1a1d1e)",
  );
});
