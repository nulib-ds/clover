import {
  type Limits,
  cssLength,
  isStill,
  keyTarget,
  limitsOf,
  neighbors,
  nextStop,
  ownLength,
  paneElements,
  readSizes,
  shutBeside,
  writeSizes,
} from "./splitting";

/*
 * A row as a Split lays it out, jsdom laying nothing out itself: each item a pane (its
 * width, and whether it is sized) or a handle (3px), one after another from the left.
 */
type Item =
  | { pane: string; width: number; sized?: boolean }
  | { handle: string };

const BAR = 3;

function row(
  across: number,
  items: Item[],
): Record<string, HTMLElement> & { split: HTMLElement } {
  const split = document.createElement("div");
  split.className = "clover-split";
  Object.defineProperty(split, "clientWidth", { value: across });
  let left = 0;
  const made: Record<string, HTMLElement> = {};
  for (const item of items) {
    const element = document.createElement("div");
    const width = "pane" in item ? item.width : BAR;
    if ("pane" in item) {
      element.className = "clover-split-pane";
      element.dataset.splitKey = item.pane;
      if (item.sized) element.setAttribute("data-sized", "");
      made[item.pane] = element;
    } else {
      element.className = "clover-split-handle";
      made[item.handle] = element;
    }
    const at = left;
    element.getBoundingClientRect = () =>
      ({ left: at, right: at + width, width, top: 0, bottom: 0 }) as DOMRect;
    left += width;
    split.append(element);
  }
  return Object.assign(made, { split });
}

afterEach(() => localStorage.clear());

describe("a Split's lengths", () => {
  it("writes a number as pixels, and a CSS length as it is", () => {
    expect(cssLength(320)).toBe("320px");
    expect(cssLength("24rem")).toBe("24rem");
    expect(cssLength("40%")).toBe("40%");
    expect(cssLength(undefined)).toBeUndefined();
  });

  it("takes a size for a width of its own over the others, but a share of the Split", () => {
    expect(ownLength(320)).toBe("320px");
    expect(ownLength("24rem")).toBe("24rem");
    // A share of a Split is no width for a pane that has left its row.
    expect(ownLength("40%")).toBeUndefined();
    expect(ownLength(" 40% ")).toBeUndefined();
    expect(ownLength(undefined)).toBeUndefined();
  });
});

describe("the sizes a Split remembers", () => {
  it("reads what it wrote under its key, and nothing without one", () => {
    writeSizes("layout", { panel: 224 });
    expect(readSizes("layout")).toEqual({ panel: 224 });
    expect(readSizes("another")).toEqual({});
    expect(readSizes()).toEqual({});
    writeSizes(undefined, { panel: 300 });
    expect(localStorage.length).toBe(1);
  });

  it("reads nothing from what is not its own to read", () => {
    localStorage.setItem("layout", "not json");
    expect(readSizes("layout")).toEqual({});
    localStorage.setItem("layout", "null");
    expect(readSizes("layout")).toEqual({});
    localStorage.setItem("layout", "12");
    expect(readSizes("layout")).toEqual({});
  });

  it("holds for the visit where storage refuses", () => {
    const refuse = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("refused");
      });
    expect(() => writeSizes("layout", { panel: 224 })).not.toThrow();
    refuse.mockRestore();
  });
});

describe("the panes beside a handle", () => {
  it("lists a Split's own panes, in order, and none of what is not one", () => {
    const { split, a, b } = row(1000, [
      { pane: "a", width: 600 },
      { handle: "bar" },
      { pane: "b", width: 397, sized: true },
    ]);
    const inner = document.createElement("div");
    inner.className = "clover-split-pane";
    a.append(inner);
    expect(paneElements(split)).toEqual([a, b]);
    expect(paneElements(null)).toEqual([]);
    expect(paneElements(undefined)).toEqual([]);
  });

  it("sizes the pane after it where that has a size, else the one before", () => {
    const after = row(1000, [
      { pane: "a", width: 600 },
      { handle: "bar" },
      { pane: "b", width: 397, sized: true },
    ]);
    expect(neighbors(after.bar)).toEqual({ sized: after.b, other: after.a });

    const before = row(1000, [
      { pane: "a", width: 300, sized: true },
      { handle: "bar" },
      { pane: "b", width: 697 },
    ]);
    expect(neighbors(before.bar)).toEqual({
      sized: before.a,
      other: before.b,
    });

    // Both sized: the one after it.
    const both = row(1000, [
      { pane: "a", width: 300, sized: true },
      { handle: "bar" },
      { pane: "b", width: 697, sized: true },
    ]);
    expect(neighbors(both.bar).sized).toBe(both.b);

    const neither = row(1000, [
      { pane: "a", width: 500 },
      { handle: "bar" },
      { pane: "b", width: 497 },
    ]);
    expect(neighbors(neither.bar)).toEqual({ sized: null, other: neither.b });
  });

  it("looks past what is not a pane: a box of Clover's own between them", () => {
    const { split, bar, a, b } = row(1000, [
      { pane: "a", width: 600 },
      { handle: "bar" },
      { pane: "b", width: 397, sized: true },
    ]);
    const wash = document.createElement("div");
    wash.className = "clover-split-scrim";
    split.insertBefore(wash, b);
    const edge = document.createElement("div");
    edge.className = "clover-split-edge";
    split.insertBefore(edge, bar);
    expect(neighbors(bar)).toEqual({ sized: b, other: a });
  });

  it("has nothing to size beside a pane that is hidden, or lies over the others", () => {
    const { bar, a, b } = row(1000, [
      { pane: "a", width: 600 },
      { handle: "bar" },
      { pane: "b", width: 397, sized: true },
    ]);
    expect(shutBeside(bar)).toBe(false);
    b.hidden = true;
    expect(shutBeside(bar)).toBe(true);
    b.hidden = false;
    a.hidden = true;
    expect(shutBeside(bar)).toBe(true);
    a.hidden = false;
    b.dataset.float = "over";
    expect(shutBeside(bar)).toBe(true);
    b.dataset.float = "beside";
    expect(shutBeside(bar)).toBe(false);
  });

  it("has nothing to size at the end of a row, beside one pane with no size", () => {
    const { split, bar, a } = row(1000, [
      { pane: "a", width: 997 },
      { handle: "bar" },
    ]);
    expect(neighbors(bar)).toEqual({ sized: null, other: a });
    expect(shutBeside(bar)).toBe(false);
    expect(isStill(limitsOf(bar, split, { a: {} }))).toBe(true);
  });
});

describe("a sized pane's limits", () => {
  it("runs from its minimum to what the two panes share, less the other's minimum", () => {
    const { split, bar, b } = row(1000, [
      { pane: "a", width: 613 },
      { handle: "bar" },
      { pane: "b", width: 384, sized: true },
    ]);
    const found = limitsOf(bar, split, {
      a: { min: "16rem" },
      b: { size: "24rem", min: "14rem" },
    });
    expect(found).toMatchObject({
      sized: b,
      key: "b",
      min: 224,
      max: 741,
      after: true,
    });
  });

  it("stops at its own maximum, in a share of the Split too", () => {
    const { split, bar } = row(1000, [
      { pane: "a", width: 300, sized: true },
      { handle: "bar" },
      { pane: "b", width: 697 },
    ]);
    expect(
      limitsOf(bar, split, { a: { size: 300, min: 200, max: "40%" }, b: {} }),
    ).toMatchObject({ min: 200, max: 400, after: false });
  });

  it("leaves the Split's other panes and bars their room", () => {
    const { split, far } = row(1000, [
      { pane: "sidebar", width: 208, sized: true },
      { handle: "near" },
      { pane: "page", width: 402 },
      { handle: "far" },
      { pane: "panel", width: 384, sized: true },
    ]);
    // The panel shares the page's 402px, not the Split's 1000: 384 + 402 − 16rem.
    expect(
      limitsOf(far, split, {
        sidebar: { size: "13rem", min: "8rem" },
        page: { min: "16rem" },
        panel: { size: "24rem", min: "14rem" },
      }),
    ).toMatchObject({ key: "panel", min: 224, max: 530 });
  });

  it("is never narrower at its widest than at its narrowest", () => {
    const { split, bar } = row(400, [
      { pane: "a", width: 173 },
      { handle: "bar" },
      { pane: "b", width: 224, sized: true },
    ]);
    // The other's minimum leaves it less than its own: its own holds.
    expect(
      limitsOf(bar, split, { a: { min: "16rem" }, b: { min: "14rem" } }),
    ).toMatchObject({ min: 224, max: 224 });
  });

  it("has none beside two panes with no size", () => {
    const { split, bar } = row(1000, [
      { pane: "a", width: 500 },
      { handle: "bar" },
      { pane: "b", width: 497 },
    ]);
    expect(limitsOf(bar, split, {})).toBeNull();
  });
});

describe("a handle with nothing to move", () => {
  const limits = (min: number, max: number) => ({ min, max }) as Limits;

  it("is still with no sized pane beside it", () => {
    expect(isStill(null)).toBe(true);
  });

  it("is still where its pane's narrowest is its widest, within a pixel", () => {
    expect(isStill(limits(224, 224))).toBe(true);
    expect(isStill(limits(224, 224.5))).toBe(true);
    expect(isStill(limits(224, 225))).toBe(false);
    expect(isStill(limits(224, 741))).toBe(false);
  });
});

describe("a click's step", () => {
  const { b } = row(1000, [
    { pane: "a", width: 613 },
    { handle: "bar" },
    { pane: "b", width: 384, sized: true },
  ]);
  const found = { sized: b, key: "b", min: 224, max: 741, after: true };

  it("goes on from the width it was given: wider, then around to its narrowest", () => {
    // From its own size, with none of the reader's: its widest.
    expect(nextStop(found, 384, undefined)).toEqual({ to: 741, own: false });
    expect(nextStop(found, 384, 741)).toEqual({ to: 224, own: false });
    // To its own size: said so, as the reader's is then forgotten.
    expect(nextStop(found, 384, 224)).toEqual({ to: 384, own: true });
    // From a width between two, the next above it.
    expect(nextStop(found, 384, 300)).toEqual({ to: 384, own: true });
    expect(nextStop(found, 384, 500)).toEqual({ to: 741, own: false });
  });

  it("has two stops where its own size is one of its limits, or it has none", () => {
    expect(nextStop(found, 224, 224)).toEqual({ to: 741, own: false });
    expect(nextStop(found, 224, 741)).toEqual({ to: 224, own: true });
    expect(nextStop(found, 741, 224)).toEqual({ to: 741, own: true });
    // With no size of its own, from the width it has.
    expect(nextStop(found, undefined, undefined)).toEqual({
      to: 741,
      own: false,
    });
    expect(nextStop(found, undefined, 741)).toEqual({ to: 224, own: false });
  });
});

describe("a key on a handle", () => {
  const { a, b } = row(1000, [
    { pane: "a", width: 300, sized: true },
    { handle: "bar" },
    { pane: "b", width: 384, sized: true },
  ]);
  const after = { sized: b, key: "b", min: 224, max: 741, after: true };
  const before = { sized: a, key: "a", min: 128, max: 400, after: false };
  const key = (name: string, shiftKey = false) => ({ key: name, shiftKey });

  it("moves the bar by 1rem, toward the sized pane to narrow it", () => {
    expect(keyTarget(key("ArrowLeft"), after)).toBe(400);
    expect(keyTarget(key("ArrowRight"), after)).toBe(368);
    // The pane before the bar: the other way about.
    expect(keyTarget(key("ArrowRight"), before)).toBe(316);
    expect(keyTarget(key("ArrowLeft"), before)).toBe(284);
  });

  it("moves it by 4rem with Shift, and to its limits by Home and End", () => {
    expect(keyTarget(key("ArrowLeft", true), after)).toBe(448);
    expect(keyTarget(key("ArrowRight", true), after)).toBe(320);
    expect(keyTarget(key("Home"), after)).toBe(224);
    expect(keyTarget(key("End"), after)).toBe(741);
  });

  it("leaves every other key alone", () => {
    for (const name of ["ArrowUp", "ArrowDown", "Enter", " ", "Tab", "a"])
      expect(keyTarget(key(name), after)).toBeUndefined();
  });
});
