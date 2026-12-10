import { EXIT_EASE, SLIDE_EASE, SLIDE_MS } from "./motion";
import {
  type HandleActions,
  type Limits,
  cssLength,
  handleGestures,
  isStill,
  keyTarget,
  limitsOf,
  loadShutting,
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

describe("a drag on past a pane's narrowest", () => {
  // Its code loads as a press begins; here it is there from the start.
  beforeAll(() => loadShutting());
  /*
   * The panel after the bar, 300px wide and 200px at its narrowest, at the end of an
   * 800px Split: the bar at 497, its press taken at 498. Its contents fill it; a close
   * button may hang over its edge onto the bar, `hangs` pixels past it.
   */
  const MIN = 200;
  function setup({ shuts = true, hangs = 0 } = {}) {
    const { split, bar, panel } = row(800, [
      { pane: "main", width: 497 },
      { handle: "bar" },
      { pane: "panel", width: 300, sized: true },
    ]);
    split.getBoundingClientRect = () =>
      ({ left: 0, right: 800, width: 800, top: 0, bottom: 0 }) as DOMRect;
    document.body.append(split);
    const box = (left: number, width: number) => () =>
      ({ left, right: left + width, width, top: 0, bottom: 0 }) as DOMRect;
    const contents = document.createElement("div");
    contents.getBoundingClientRect = box(500, 300);
    panel.append(contents);
    const close = document.createElement("button");
    close.getBoundingClientRect = box(500 - hangs, 36);
    if (hangs) panel.append(close);
    const actions = {
      limits: () => limitsOf(bar, split, { panel: { min: MIN } }),
      resize: vi.fn(),
      step: vi.fn(),
      given: vi.fn(() => 260),
      give: vi.fn(),
      shuts: vi.fn(() => shuts),
      shut: vi.fn(() => shuts),
    } satisfies HandleActions;
    const gestures = handleGestures(
      () => bar,
      () => actions,
    );
    const press = (type: string, clientX: number, timeStamp: number) => ({
      type,
      button: 0,
      clientX,
      clientY: 0,
      pointerId: 1,
      pointerType: "mouse",
      timeStamp,
      defaultPrevented: false,
      preventDefault: () => undefined,
      target: bar,
      currentTarget: bar,
    });
    return {
      split,
      panel,
      contents,
      close,
      actions,
      gestures,
      down: (x: number, at = 0) => gestures.down(press("pointerdown", x, at)),
      move: (x: number, at: number) =>
        gestures.move(press("pointermove", x, at)),
      up: (x: number, at: number) => gestures.up(press("pointerup", x, at)),
    };
  }
  const past = (pane: HTMLElement) =>
    pane.style.getPropertyValue("--clover-split-past");
  const fade = (pane: HTMLElement) =>
    pane.style.getPropertyValue("--clover-split-fade");
  /** What a glide hands the page, the animations kept: none in jsdom, unless given. */
  function animating() {
    const made: { element: Element; frames: Keyframe[]; timing: unknown }[] =
      [];
    const animate = vi.fn(function (
      this: Element,
      frames: Keyframe[],
      timing: unknown,
    ) {
      made.push({ element: this, frames, timing });
      return { finished: new Promise(() => undefined), cancel: vi.fn() };
    });
    Object.defineProperty(Element.prototype, "animate", {
      value: animate,
      configurable: true,
    });
    return made;
  }
  afterEach(() => {
    delete (Element.prototype as { animate?: unknown }).animate;
    document.body.innerHTML = "";
  });

  it("slides it out past the Split's edge with the pointer, its contents gone by half its narrowest past it", () => {
    const { split, panel, contents, actions, down, move } = setup();
    down(498);
    // 50px past its narrowest: held there, slid out the rest, half faded.
    move(648, 100);
    expect(actions.resize).toHaveBeenCalledTimes(1);
    expect(actions.resize).toHaveBeenLastCalledWith(MIN);
    expect(panel.dataset.shutting).toBe("right");
    expect(split.dataset.shutting).toBe("end");
    expect(split.style.getPropertyValue("--clover-split-room")).toBe("800px");
    expect(past(panel)).toBe("50px");
    expect(fade(panel)).toBe("0.5");
    expect(contents).not.toHaveAttribute("data-split-hangs");
    move(678, 200);
    expect(fade(panel)).toBe("0.2");
    // Back inside its narrowest, it is sized again.
    move(560, 300);
    expect(actions.resize).toHaveBeenLastCalledWith(238);
    expect(panel).not.toHaveAttribute("data-shutting");
    expect(split).not.toHaveAttribute("data-shutting");
    expect(past(panel)).toBe("");
    expect(fade(panel)).toBe("");
    expect(split.style.getPropertyValue("--clover-split-room")).toBe("");
  });

  it("springs back, let go short of half its narrowest", () => {
    const { split, panel, actions, down, move, up } = setup();
    down(498);
    move(648, 100);
    move(650, 300);
    up(650, 380);
    expect(panel).not.toHaveAttribute("data-shutting");
    expect(split).not.toHaveAttribute("data-shutting");
    expect(actions.shut).not.toHaveBeenCalled();
  });

  it("springs back as it was slid, easing in from where it was let go", () => {
    const made = animating();
    const { panel, contents, down, move, up } = setup();
    down(498);
    move(648, 100);
    up(648, 400);
    // Its rules are where it ends at once; the animations take it there.
    expect(panel).toHaveAttribute("data-shutting");
    expect(past(panel)).toBe("0px");
    expect(made.map(({ element }) => element)).toEqual([panel, contents]);
    expect(made[0].frames).toEqual([
      { marginRight: "-50px" },
      { marginRight: "0px" },
    ]);
    expect(made[1].frames).toEqual([{ opacity: 0.5 }, { opacity: 1 }]);
    expect(made[0].timing).toEqual({ duration: SLIDE_MS, easing: SLIDE_EASE });
  });

  it("goes the rest of the way past half its narrowest, and shuts as its toggle does, its width given back", async () => {
    const { split, panel, actions, gestures, down, move } = setup();
    down(498);
    // 112px past: on past half, so it goes out of sight, the bar with it.
    move(710, 100);
    expect(past(panel)).toBe(`${MIN + BAR}px`);
    expect(fade(panel)).toBe("0");
    await vi.waitFor(() => expect(actions.give).toHaveBeenCalledTimes(1));
    expect(actions.shut).toHaveBeenCalledTimes(1);
    expect(actions.give.mock.calls[0][1]).toBe(260);
    expect(panel).not.toHaveAttribute("data-shutting");
    expect(split).not.toHaveAttribute("data-shutting");
    // The click that ends the press is the drag's, not a step.
    gestures.click({
      defaultPrevented: false,
      target: null,
      currentTarget: null,
    });
    expect(actions.step).not.toHaveBeenCalled();
  });

  it("goes on out at the pointer's speed, its contents fading on the way as they would by hand", () => {
    const made = animating();
    const { panel, contents, down, move, up } = setup();
    down(498);
    move(600, 10);
    move(640, 30);
    // Flicked: 300px to 158px in 30ms.
    up(640, 40);
    expect(past(panel)).toBe(`${MIN + BAR}px`);
    expect(made[0].frames).toEqual([
      { marginRight: "-42px" },
      { marginRight: `-${MIN + BAR}px` },
    ]);
    // Gone at 100px past, (100 − 42) / (203 − 42) of the way out.
    expect(made[1].element).toBe(contents);
    expect(made[1].frames).toEqual([
      { opacity: 0.58 },
      { opacity: 0, offset: 58 / 161 },
      { opacity: 0 },
    ]);
    expect(made[1].timing).toEqual(made[0].timing);
    expect((made[0].timing as { easing: string }).easing).toBe(EXIT_EASE);
  });

  it("shuts when flicked toward its edge short of half its narrowest", async () => {
    const { actions, down, move, up } = setup();
    down(498);
    move(600, 10);
    move(640, 30);
    up(640, 40);
    await vi.waitFor(() => expect(actions.shut).toHaveBeenCalledTimes(1));
  });

  it("takes no flick from a pointer held still before it lets go", () => {
    const { panel, actions, down, move, up } = setup();
    down(498);
    move(600, 10);
    move(640, 30);
    up(640, 400);
    expect(panel).not.toHaveAttribute("data-shutting");
    expect(actions.shut).not.toHaveBeenCalled();
  });

  it("leaves at its narrowest a pane no toggle would open again (WCAG 2.5.7)", () => {
    const { panel, actions, down, move, up } = setup({ shuts: false });
    down(498);
    move(710, 100);
    up(710, 120);
    expect(panel).not.toHaveAttribute("data-shutting");
    expect(actions.shut).not.toHaveBeenCalled();
    // Asked for less, the Split holds it at its narrowest (`Split.tsx`).
    expect(actions.resize).toHaveBeenLastCalledWith(88);
  });

  it("leaves what hangs over its edge onto the bar as it is, and slides on till that is out of sight too", async () => {
    const made = animating();
    const { panel, contents, close, down, move } = setup({ hangs: 22 });
    down(498);
    move(648, 100);
    expect(close).toHaveAttribute("data-split-hangs");
    expect(contents).not.toHaveAttribute("data-split-hangs");
    move(710, 200);
    expect(past(panel)).toBe(`${MIN + 22}px`);
    // The close button slides with the pane, never faded.
    expect(made.map(({ element }) => element)).toEqual([panel, contents]);
  });
});
