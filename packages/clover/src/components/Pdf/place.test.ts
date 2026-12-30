import { describe, expect, it } from "vitest";

import { MOST, pageAt, pageLabel, pageName, wasThePage, zoomed } from "./place";

describe("zoomed", () => {
  it("goes in to more than five times the width a page opens at", () => {
    let zoom = 1;
    for (let press = 0; press < 20; press++) zoom = zoomed(zoom, 1, 0.5);
    expect(zoom).toBe(MOST);
    expect(MOST).toBeGreaterThan(5);
  });

  it("goes out as far as a whole page, and no further", () => {
    expect(zoomed(1, -1, 0.5)).toBeCloseTo(2 / 3);
    expect(zoomed(2 / 3, -1, 0.5)).toBe(0.5);
    expect(zoomed(0.5, -1, 0.5)).toBe(0.5);
    // A page that shows whole at the box's width goes no further out.
    expect(zoomed(1, -1, 1)).toBe(1);
  });

  it("stops at the width a page opens at on its way past", () => {
    expect(zoomed(0.9, 1, 0.5)).toBe(1);
    expect(zoomed(1.2, -1, 0.5)).toBe(1);
    expect(zoomed(1, 1, 0.5)).toBe(1.5);
    expect(zoomed(zoomed(1, 1, 0.5), -1, 0.5)).toBe(1);
    expect(zoomed(zoomed(1, -1, 0.5), 1, 0.5)).toBe(1);
  });

  it("never comes in where the box has grown past where it was", () => {
    expect(zoomed(0.4, -1, 0.7)).toBe(0.4);
  });
});

describe("pageLabel", () => {
  it("is a page's own number, where that is not its place", () => {
    expect(pageLabel(2, "iii")).toBe("iii");
    expect(pageLabel(20, " 3 ")).toBe("3");
    for (const none of ["3", " 3 ", "", "  ", null, undefined])
      expect(pageLabel(2, none)).toBeUndefined();
  });
});

describe("pageName", () => {
  it("is the page's place", () => {
    expect(pageName(2, 137)).toBe("3 / 137");
    expect(pageName(2, 137, null)).toBe("3 / 137");
    expect(pageName(2, 137, "  ")).toBe("3 / 137");
  });

  it("is its label first, where that says more than its number", () => {
    expect(pageName(2, 137, "iii")).toBe("iii 3 / 137");
    expect(pageName(2, 137, "3")).toBe("3 / 137");
    expect(pageName(20, 137, "3")).toBe("3 21 / 137");
  });
});

describe("pageAt", () => {
  // Pages 100 tall with 10 between them.
  const at = (y: number) => pageAt(y, 5, (index) => index * 110 + 100);

  it("is the first page that ends below", () => {
    expect(at(0)).toBe(0);
    expect(at(99)).toBe(0);
    expect(at(100)).toBe(1);
    expect(at(105)).toBe(1);
    expect(at(330)).toBe(3);
  });

  it("is the first or the last past either end", () => {
    expect(at(-50)).toBe(0);
    expect(at(9000)).toBe(4);
  });
});

describe("wasThePage", () => {
  const page = { width: 612, height: 792 };

  it("goes by the picture's shape", () => {
    expect(wasThePage({ width: 1275, height: 1650 }, page, true)).toBe(true);
    expect(wasThePage({ width: 1300, height: 1650 }, page, false)).toBe(true);
    expect(wasThePage({ width: 1650, height: 1275 }, page, false)).toBe(false);
    expect(wasThePage({ width: 400, height: 400 }, page, false)).toBe(false);
  });

  it("goes by the page's shape before the PDF turns it", () => {
    const scan = { width: 2480, height: 3508 };
    const turned = { width: 842, height: 595, isTurned: true };
    expect(wasThePage(scan, turned, false)).toBe(true);
    // A photograph on its side, on an upright page, is still not the page.
    const photograph = { width: 1600, height: 1200 };
    const upright = { width: 595, height: 842 };
    expect(wasThePage(photograph, upright, false)).toBe(false);
  });

  it("goes by the page's words where the picture has no size", () => {
    const unknown = { width: 0, height: 0 };
    expect(wasThePage(unknown, page, false)).toBe(true);
    expect(wasThePage(unknown, page, true)).toBe(false);
  });
});
