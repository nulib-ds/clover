import { describe, expect, it } from "vitest";

import type { Manifest } from "../../core/presentation";
import { manifestOf, nearest, placeOf, readingLine } from "./passages";

describe("a story, as it scrolls", () => {
  /**
   * Which of a run of passages, each so tall and so far from the next, is read as it
   * scrolls, and how often the line, or the passage it is at, was out of sight.
   */
  const read = (
    heights: number[],
    height: number,
    { before = 0, after = 0, gap = 0, covered = 0 } = {},
  ) => {
    const starts = heights.map((_, index) =>
      heights.slice(0, index).reduce((sum, each) => sum + each + gap, before),
    );
    const end = starts.at(-1)! + heights.at(-1)!;
    const most = Math.max(end + after - height, 0);
    const seen: number[] = [];
    let unseen = 0;
    for (let top = 0; top <= most; top += 1) {
      const passages = starts.map((start, index) => ({
        top: start - top,
        bottom: start - top + heights[index],
      }));
      const line = readingLine({
        top,
        most,
        height,
        first: passages[0],
        last: passages.at(-1)!,
        covered,
      });
      if (line < 0 || line > height) unseen++;
      const at = nearest(passages, line);
      if (at !== seen.at(-1)) seen.push(at);
      const [from, to] = [starts[at] - top, starts[at] - top + heights[at]];
      if (to <= 0 || from >= height) unseen++;
    }
    return { seen, unseen };
  };
  const all = (count: number) => Array.from({ length: count }, (_, i) => i);

  /** The first passage and the last of a long story, 200 tall each, at so much scrolled. */
  const long = (top: number, { first = 0, most = 3000 } = {}) => ({
    top,
    most,
    height: 600,
    first: { top: first - top, bottom: first + 200 - top },
    last: { top: most + 400 - top, bottom: most + 600 - top },
  });

  it("is the middle of what is in sight, once there is enough above and below", () => {
    expect(readingLine(long(500))).toBe(300);
  });

  it("is the middle of what is left, where the picture is held over the words", () => {
    expect(readingLine({ ...long(900), covered: 240 })).toBe(420);
    // And still from the first passage to the last, whatever is said to be covered.
    expect(readingLine({ ...long(0, { first: 260 }), covered: 240 })).toBe(360);
    expect(readingLine({ ...long(3000), covered: 240 })).toBe(500);
    expect(readingLine({ ...long(900), covered: 2000 })).toBe(600);
  });

  it("is on the first passage as the scroll begins and on the last as it ends, no sooner than each needs", () => {
    expect(readingLine(long(0))).toBe(100);
    expect(readingLine(long(150))).toBe(250);
    expect(readingLine(long(200))).toBe(300);
    // One that starts below the middle is come to there.
    expect(readingLine(long(0, { first: 400 }))).toBe(300);
    expect(readingLine(long(2800))).toBe(300);
    expect(readingLine(long(2900))).toBe(400);
    expect(readingLine(long(3000))).toBe(500);
  });

  it("stays with the words under the picture, where the last ones are in sight below them", () => {
    // A phone's page, 844 tall, its picture 405 of it (2026-12-22): the fourth of five was
    // under the picture, 138 from the end, and the picture had gone on to the fifth.
    const passages = [406, 673].map((top) => ({ top, bottom: top + 199 }));
    const line = readingLine({
      top: 1238,
      most: 1376,
      height: 844,
      first: { top: -662, bottom: -463 },
      last: passages[1],
      covered: 405,
    });
    expect(nearest(passages, line)).toBe(0);
    // At the end, it is the fifth's turn.
    const ended = passages.map(({ top, bottom }) => ({
      top: top - 138,
      bottom: bottom - 138,
    }));
    expect(
      nearest(
        ended,
        readingLine({
          top: 1376,
          most: 1376,
          height: 844,
          first: { top: -800, bottom: -601 },
          last: ended[1],
          covered: 405,
        }),
      ),
    ).toBe(1);
  });

  it("gives every passage its turn, in order, however short or long", () => {
    for (const heights of [
      [400, 400, 400, 400],
      [100, 100, 100, 100, 100, 100, 100, 100],
      [60, 1200, 60, 60, 900, 40],
      // Hardly more than is in sight: it is read from end to end as it scrolls.
      [130, 130, 130, 130, 130],
    ])
      expect(read(heights, 600), String(heights)).toEqual({
        seen: all(heights.length),
        unseen: 0,
      });
  });

  it("gives every passage its turn under a picture, on a phone as in a conversation", () => {
    const held = { gap: 68, after: 90 };
    expect(
      read([199, 199, 199, 199, 199], 844, {
        ...held,
        before: 541,
        covered: 405,
      }),
    ).toEqual({ seen: all(5), unseen: 0 });
    expect(
      read([166, 166, 166, 166], 704, { ...held, before: 562, covered: 448 }),
    ).toEqual({ seen: all(4), unseen: 0 });
  });

  it("goes with the one in sight, where they are far apart", () => {
    // As far apart as they are tall, in a box little taller than one: each while it shows.
    expect(read([180, 180, 180, 180, 180], 324, { gap: 180 })).toEqual({
      seen: all(5),
      unseen: 0,
    });
  });

  it("is at the first before it is reached, and at the last once it is read", () => {
    const { seen } = read([400, 400, 400], 600, { before: 900, after: 900 });
    expect(seen).toEqual(all(3));
  });

  it("holds still where nothing scrolls, and past the ends, as Safari's page does", () => {
    const only = { top: 20, bottom: 120 };
    expect(
      readingLine({ top: 0, most: 0, height: 600, first: only, last: only }),
    ).toBe(70);
    expect(readingLine(long(-80))).toBe(100);
    expect(readingLine(long(3080))).toBe(500);
  });
});

describe("nearest", () => {
  const stretches = [
    { top: 0, bottom: 100 },
    { top: 100, bottom: 200 },
    { top: 260, bottom: 300 },
  ];

  it("is the one the line is in, and the next where one ends as it begins", () => {
    expect(nearest(stretches, 50)).toBe(0);
    expect(nearest(stretches, 100)).toBe(1);
    expect(nearest(stretches, 99.4)).toBe(1);
  });

  it("is the nearer of two the line is between, and the end one past an end", () => {
    expect(nearest(stretches, 225)).toBe(1);
    expect(nearest(stretches, 235)).toBe(2);
    expect(nearest(stretches, -500)).toBe(0);
    expect(nearest(stretches, 900)).toBe(2);
  });
});

describe("manifestOf", () => {
  const next = "https://example.org/next.json";

  it("is the one a passage names, else the last named before it", () => {
    expect(manifestOf([{}, { manifestId: next }])).toBe(next);
    expect(manifestOf([{ manifestId: next }, { target: "#t=5" }, {}])).toBe(
      next,
    );
    expect(
      manifestOf([{ manifestId: next }, { manifestId: " urn:third " }]),
    ).toBe("urn:third");
  });

  it("is none while none is named, which is the Root's own", () => {
    expect(manifestOf([])).toBeUndefined();
    expect(manifestOf([{ target: "#t=5" }, { manifestId: " " }])).toBe(
      undefined,
    );
  });
});

describe("placeOf", () => {
  const manifest = {
    id: "https://example.org/book.json",
    type: "Manifest",
    items: [
      { id: "https://example.org/1", type: "Canvas", width: 1000, height: 800 },
      { id: "https://example.org/2", type: "Canvas", width: 600, height: 900 },
      { id: "https://example.org/3", type: "Timeline", duration: 90 },
    ],
  } as unknown as Manifest;

  it("reads a target as an annotation's: a Canvas, and a region or a time", () => {
    expect(placeOf("https://example.org/2#xywh=10,20,30,40", manifest)).toEqual(
      {
        canvasId: "https://example.org/2",
        region: { x: 10, y: 20, w: 30, h: 40 },
      },
    );
    expect(placeOf(" https://example.org/3#t=12.5,20 ", manifest)).toEqual({
      canvasId: "https://example.org/3",
      time: 12.5,
    });
  });

  it("takes the first Canvas where none is named, and all of one with no region", () => {
    const whole = { x: 0, y: 0, w: 1000, h: 800 };
    const canvasId = "https://example.org/1";
    expect(placeOf("#xywh=1,2,3,4", manifest)).toEqual({
      canvasId,
      region: { x: 1, y: 2, w: 3, h: 4 },
    });
    for (const target of [undefined, "", "  ", canvasId])
      expect(placeOf(target, manifest)).toEqual({ canvasId, region: whole });
  });

  it("gives nowhere for a Canvas the Manifest does not have", () => {
    expect(placeOf("https://example.org/9#xywh=1,2,3,4", manifest)).toBeNull();
    expect(
      placeOf(undefined, { ...manifest, items: [] } as unknown as Manifest),
    ).toBeNull();
  });
});
