import { describe, expect, it, vi } from "vitest";

import {
  type Area,
  discard,
  holds,
  paintPage,
  partInView,
  wholePage,
  widened,
} from "./paint";
import { fakePdf } from "./testing/pdf";

/** What every browser holds on one canvas, iOS the least. */
const MOST = 16_777_216;
const LETTER = { width: 612, height: 792 };
const pixels = ({ width, height }: Area) => width * height;

describe("wholePage", () => {
  it("is as sharp as the screen where a page is as wide as the box, however tall", () => {
    const wide = 1500;
    const box = { wide, fit: wide, view: wide * 800, count: 9 };
    expect(wholePage(LETTER, box)).toMatchObject({ wide, left: 0, top: 0 });
    // A strip four boxes tall has more pixels than three boxes do, and keeps them.
    const strip = wholePage({ width: 200, height: 600 }, box);
    expect(strip.wide).toBe(wide);
    expect(pixels(strip)).toBeGreaterThan(3 * box.view);
  });

  it("stops at three boxes of pixels as it is zoomed in", () => {
    const view = 1500 * 800;
    const box = { wide: 11_000, fit: 1500, view, count: 9 };
    const zoomed = wholePage(LETTER, box);
    expect(zoomed.wide).toBeLessThan(11_000);
    expect(pixels(zoomed)).toBeLessThanOrEqual(3 * view);
    expect(pixels(zoomed)).toBeGreaterThan(2.9 * view);
    expect(zoomed.tall / zoomed.wide).toBeCloseTo(792 / 612);
  });

  it("never passes what a canvas holds, whatever the screen has", () => {
    const strip = { width: 100, height: 10_000 };
    const box = { wide: 3000, fit: 3000, view: 3000 * 2000, count: 9 };
    expect(pixels(wholePage(strip, box))).toBeLessThanOrEqual(MOST);
  });

  const ZOOMS = [1, 1.5, 2.25, 3.375, 5.0625, 7.59375];
  const A4 = { width: 595, height: 842 };
  /** A box in the screen's pixels, over a long PDF. */
  const at = (across: number, down: number, zoom: number, count = 137) => ({
    wide: across * zoom,
    fit: across,
    view: across * down,
    count,
  });

  it.each([
    ["a phone", 1170, 2100, 3 * MOST],
    ["a large phone", 1320, 2580, 3 * MOST],
    ["an iPad", 2064, 2752, 3 * MOST],
    ["an iPad on its side", 2752, 2064, 3 * MOST],
    ["a large window", 3752, 3920, 8 * 3752 * 3920],
  ])(
    "keeps all that are held within a total, on %s, at every zoom",
    (_, across, down, total) => {
      for (const zoom of ZOOMS)
        for (const page of [A4, { width: 842, height: 595 }]) {
          const box = at(across, down, zoom);
          const whole = wholePage(page, box);
          // Pages painted a screen past either end of two places a screen apart.
          const tall = (box.wide * page.height) / page.width;
          const kept = Math.floor((4 * down) / tall) + 2;
          // Its part in view, and the next as it is painted, where it is short of the screen's.
          const part = widened({
            ...whole,
            wide: 1e5,
            tall: 1e5,
            left: 1e4,
            top: 1e4,
            width: across,
            height: down,
          });
          const parts = whole.wide > 0.95 * box.wide ? 0 : 2 * pixels(part);
          expect(pixels(whole) * kept + parts).toBeLessThanOrEqual(total);
          // And no page is a blur as it scrolls by: over half as sharp as at its width there.
          expect(whole.wide).toBeGreaterThan(across / 2);
        }
    },
  );

  it("is as sharp as before at the box's width, on a phone, an iPad and a computer", () => {
    for (const [across, down] of [
      [1170, 2100],
      [1320, 2580],
      [2064, 2752],
      [2752, 1900],
      [2880, 1600],
    ])
      expect(wholePage(A4, at(across, down, 1)).wide).toBe(across);
  });

  it("is no softer for pages that a short PDF hasn't", () => {
    const wide = wholePage(A4, at(2064, 2752, 1.5)).wide;
    expect(wide).toBeLessThan(2064 * 1.5);
    expect(wholePage(A4, at(2064, 2752, 1.5, 1)).wide).toBe(2064 * 1.5);
  });
});

describe("partInView", () => {
  const box = new DOMRect(0, 0, 600, 500);

  it("is what the box shows of the page, in the page's own pixels", () => {
    // 1,200 across and 1,600 down, 300 in and 400 down it, at two pixels a point.
    const page = new DOMRect(-300, -400, 1200, 1600);
    expect(partInView(page, box, 2400)).toEqual({
      wide: 2400,
      tall: 3200,
      left: 600,
      top: 800,
      width: 1200,
      height: 1000,
    });
  });

  it("stops at the page's edges, and is none out of it", () => {
    const page = new DOMRect(200, 300, 300, 400);
    expect(partInView(page, box, 300)).toMatchObject({
      left: 0,
      top: 0,
      width: 300,
      height: 200,
    });
    expect(partInView(new DOMRect(0, 500, 600, 800), box, 600)).toBeUndefined();
  });
});

describe("widened", () => {
  const part = { wide: 8000, tall: 9000, width: 1200, height: 1000 };

  it("has a quarter more each way, within the page", () => {
    expect(widened({ ...part, left: 1000, top: 100 })).toEqual({
      wide: 8000,
      tall: 9000,
      left: 700,
      top: 0,
      width: 1800,
      height: 1350,
    });
  });

  it("has no more than a canvas holds", () => {
    const large = { ...part, width: 4000, height: 4000, left: 2000, top: 2000 };
    expect(pixels(widened(large))).toBeLessThanOrEqual(MOST);
    expect(holds(widened(large), large)).toBe(true);
  });
});

describe("holds", () => {
  const area = {
    wide: 100,
    tall: 100,
    left: 10,
    top: 10,
    width: 50,
    height: 50,
  };

  it("wants all of the part, at the same sharpness", () => {
    const part = { ...area, left: 20, width: 40 };
    expect(holds(area, part)).toBe(true);
    expect(holds(area, { ...part, left: 25 })).toBe(false);
    expect(holds(area, { ...part, wide: 120 })).toBe(false);
    expect(holds(undefined, part)).toBe(false);
  });
});

describe("paintPage", () => {
  const area = {
    wide: 1200,
    tall: 1600,
    left: 300,
    top: 400,
    width: 600,
    height: 500,
  };
  const start = (over: { shown?: boolean; systemColors?: boolean } = {}) => {
    const pdf = fakePdf([[600, 800]], { byHand: true });
    const stop = new AbortController();
    const place = vi.fn();
    const painted = paintPage(pdf.pages[0] as never, area, {
      systemColors: false,
      shown: false,
      place,
      signal: stop.signal,
      ...over,
    });
    return { painted, place, stop, paint: pdf.paints[0] };
  };

  it("lays the part where it is on the page, by its share, so it follows its size", async () => {
    const { painted, place, paint } = start();
    expect(paint.scale).toBe(2);
    expect(place).not.toHaveBeenCalled();
    paint.finish();
    const canvas = await painted;
    expect(place).toHaveBeenCalledWith(canvas);
    expect([canvas.width, canvas.height]).toEqual([600, 500]);
    expect(canvas.style.width).toBe("50%");
    expect(canvas.style.height).toBe("31.25%");
    expect(canvas.style.inset).toBe("25% auto auto 25%");
  });

  it("leaves a press to the page, as a browser gives no click for one on what has gone", () => {
    const { paint } = start();
    expect(paint.canvas.style.pointerEvents).toBe("none");
  });

  it("shows as it is painted, where it is asked to", () => {
    const { place, paint } = start({ shown: true });
    expect(place).toHaveBeenCalledWith(paint.canvas);
  });

  it("takes the system's colors in forced colors, and no others", () => {
    expect(start().paint.pageColors).toBeUndefined();
    expect(start({ systemColors: true }).paint.pageColors).toEqual({
      background: "Canvas",
      foreground: "CanvasText",
    });
  });

  it("stops when it is given up, its canvas let go", async () => {
    const { painted, place, stop, paint } = start();
    stop.abort();
    await expect(painted).rejects.toThrow();
    expect(paint.isCancelled).toBe(true);
    expect(paint.canvas.width).toBe(0);
    expect(place).not.toHaveBeenCalled();
  });

  it("shows nothing where it was done in the moment it was given up", async () => {
    const { painted, place, stop, paint } = start();
    paint.finish();
    stop.abort();
    await expect(painted).rejects.toThrow();
    expect(place).not.toHaveBeenCalled();
    expect(paint.canvas.width).toBe(0);
  });
});

describe("discard", () => {
  it("takes a canvas off the page and empties it", () => {
    const canvas = document.body.appendChild(document.createElement("canvas"));
    discard(canvas);
    expect(canvas.isConnected).toBe(false);
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
    discard(undefined);
  });
});
