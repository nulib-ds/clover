import { SLIDE_EASE, SLIDE_MS } from "./motion";
import { loadShutting, watchToggles } from "./splitting";

/*
 * A pane its toggle opens and shuts, beside the others, slides in and out as a drag on
 * past its narrowest slides it (`slideToggled`, `shutting.ts`), the Split's watch calling
 * it as the pane's `hidden` changes just after a press for it (`watchToggles`).
 *
 * jsdom lays nothing out: an 800px Split, the Body 497px, a 3px bar, and the panel 300px
 * at its end, its contents filling it; a close button may hang over its edge onto the
 * bar, `hangs` pixels past it. The page's toggle names the panel.
 */
const BAR = 3;

function setup({ hangs = 0, float }: { hangs?: number; float?: string } = {}) {
  const split = document.createElement("div");
  split.className = "clover-split";
  const box = (left: number, width: number) => () =>
    ({ left, right: left + width, width, top: 0, bottom: 0 }) as DOMRect;
  split.getBoundingClientRect = box(0, 800);
  const pane = (left: number, width: number) => {
    const element = document.createElement("div");
    element.className = "clover-split-pane";
    element.getBoundingClientRect = box(left, width);
    // A pane in the layout has a box: one to measure from.
    element.getClientRects = () =>
      [box(left, width)()] as unknown as DOMRectList;
    split.append(element);
    return element;
  };
  pane(0, 497);
  const bar = document.createElement("div");
  bar.className = "clover-split-handle";
  bar.getBoundingClientRect = box(497, BAR);
  split.append(bar);
  const panel = pane(500, 300);
  panel.id = "notes";
  if (float) panel.dataset.float = float;
  const contents = document.createElement("div");
  contents.getBoundingClientRect = box(500, 300);
  panel.append(contents);
  if (hangs) {
    const close = document.createElement("button");
    close.getBoundingClientRect = box(500 - hangs, 36);
    panel.append(close);
  }
  const toggle = document.createElement("button");
  toggle.setAttribute("aria-controls", "notes");
  document.body.append(toggle, split);
  return { split, panel, contents, toggle };
}

/** A control pressed, and the page answering it as a template does: the pane's `hidden`. */
function press(control: Element, panel: HTMLElement, hidden: boolean) {
  control.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  panel.hidden = hidden;
}

/** The animations a slide hands the page, each finished when the test says. */
function animating() {
  const made: {
    element: Element;
    frames: Keyframe[];
    timing: KeyframeAnimationOptions;
    cancel: ReturnType<typeof vi.fn>;
    finish: () => void;
  }[] = [];
  Object.defineProperty(Element.prototype, "animate", {
    configurable: true,
    value: function (
      this: Element,
      frames: Keyframe[],
      timing: KeyframeAnimationOptions,
    ) {
      let finish = () => undefined as void;
      const finished = new Promise<void>((done) => (finish = done));
      const cancel = vi.fn();
      made.push({ element: this, frames, timing, cancel, finish });
      return { finished, cancel };
    },
  });
  return made;
}

/** The Split's watch has seen the change: its records come as a microtask. */
const seen = () => new Promise((done) => setTimeout(done, 0));

let unwatch = () => undefined as void;
const watch = (split: HTMLElement, animates = true) => {
  unwatch = watchToggles(split, () => animates);
};

beforeAll(() => loadShutting());
afterEach(() => {
  unwatch();
  delete (Element.prototype as { animate?: unknown }).animate;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("a pane its toggle shuts", () => {
  it("slides out past the Split's edge, kept in the layout and out of reach until it is gone", async () => {
    const made = animating();
    const { split, panel, contents, toggle } = setup();
    watch(split);
    press(toggle, panel, true);
    await seen();

    // Shut at once for the page and assistive technology, but still in the layout.
    expect(panel.hidden).toBe(true);
    expect(panel).toHaveAttribute("data-split-leaving");
    expect(panel.style.getPropertyValue("display")).toBe("block");
    expect(panel.style.getPropertyPriority("display")).toBe("important");
    expect(panel.inert).toBe(true);
    expect(panel).toHaveAttribute("data-shutting", "right");
    expect(split).toHaveAttribute("data-shutting", "end");

    // Its width and the bar, as a drag takes it, its contents fading.
    const [slid, faded] = made;
    expect(slid.element).toBe(panel);
    expect(slid.frames).toEqual([
      { marginRight: "0px" },
      { marginRight: `-${300 + BAR}px` },
    ]);
    expect(slid.timing).toEqual({ duration: SLIDE_MS, easing: SLIDE_EASE });
    expect(faded.element).toBe(contents);

    made.forEach(({ finish }) => finish());
    await seen();
    // Out of sight, it is as the page left it.
    expect(panel).not.toHaveAttribute("data-split-leaving");
    expect(panel).not.toHaveAttribute("data-shutting");
    expect(split).not.toHaveAttribute("data-shutting");
    expect(panel.style.getPropertyValue("display")).toBe("");
    expect(panel.inert).toBe(false);
    expect(panel.hidden).toBe(true);
  });

  it("takes what hangs over its edge out of sight too, by its own transform, the pane's margin never past its width and the bar", async () => {
    const made = animating();
    const { split, panel } = setup({ hangs: 22 });
    const close = panel.querySelector("button")!;
    watch(split);
    // Shut by its own close button, inside it.
    press(close, panel, true);
    await seen();
    // The Body never grows past the room it will have: the rest is moved, not taken.
    const flush = 300 + BAR;
    const travel = 300 + 22;
    const knot = flush / travel;
    const [slid, , moved] = made;
    expect(slid.element).toBe(panel);
    expect(slid.frames).toEqual([
      { marginRight: "0px" },
      { marginRight: `-${flush}px`, offset: knot },
      { marginRight: `-${flush}px` },
    ]);
    // What hangs moves, never faded, and the pane never does: a pane moved would be a
    // stacking context of its own, and the bar would paint over the close button.
    expect(moved.element).toBe(close);
    expect(moved.frames).toEqual([
      { transform: "translateX(0px) var(--clover-split-own,)" },
      { transform: "translateX(0px) var(--clover-split-own,)", offset: knot },
      {
        transform: `translateX(${travel - flush}px) var(--clover-split-own,)`,
      },
    ]);
    expect(made).toHaveLength(3);
    expect(close).toHaveAttribute("data-split-hangs");
  });

  it("keeps the place a page's own transform gives what hangs, as it slides", async () => {
    const made = animating();
    const { split, panel, toggle } = setup({ hangs: 22 });
    const close = panel.querySelector("button")!;
    close.style.transform = "matrix(1, 0, 0, 1, 18, -18)";
    const own = () => close.style.getPropertyValue("--clover-split-own");
    watch(split);
    press(toggle, panel, true);
    await seen();
    // Under the slide's own, in its rule and its motion alike.
    expect(own()).toBe("matrix(1, 0, 0, 1, 18, -18)");
    // Turned back 6px past its flush: how far it is moved is less its own 18.
    panel.style.marginRight = "-303px";
    close.style.transform = "matrix(1, 0, 0, 1, 24, -18)";
    press(toggle, panel, false);
    await seen();
    const back = made.filter(({ element }) => element === close).pop()!;
    expect(back.frames[0]).toEqual({
      transform: "translateX(6px) var(--clover-split-own,)",
    });
    made.forEach(({ finish }) => finish());
    await seen();
    expect(own()).toBe("");
  });

  it("leaves a pane over the others to its own slide", async () => {
    const made = animating();
    const { split, panel, toggle } = setup({ float: "over" });
    watch(split);
    press(toggle, panel, true);
    await seen();
    expect(made).toEqual([]);
    expect(panel).not.toHaveAttribute("data-split-leaving");
  });

  // Kept in the layout and out of reach, it lay over the page, and opened there it could
  // not take focus (WCAG 2.4.3).
  it("is out of sight at once, and in reach, as its layout floats it over the others", async () => {
    const made = animating();
    const { split, panel, toggle } = setup();
    watch(split);
    press(toggle, panel, true);
    await seen();
    expect(panel.inert).toBe(true);
    // However long the press was before.
    const later = performance.now() + 5000;
    const now = vi.spyOn(performance, "now").mockReturnValue(later);
    panel.dataset.float = "over";
    await seen();
    now.mockRestore();
    expect(made[0].cancel).toHaveBeenCalled();
    expect(panel).not.toHaveAttribute("data-split-leaving");
    expect(panel).not.toHaveAttribute("data-shutting");
    expect(split).not.toHaveAttribute("data-shutting");
    expect(panel.style.getPropertyValue("display")).toBe("");
    expect(panel.inert).toBe(false);
    expect(panel.hidden).toBe(true);
  });

  it("stays as it is where its layout only says it is beside the others again", async () => {
    const made = animating();
    const { split, panel, toggle } = setup({ float: "over" });
    panel.hidden = true;
    watch(split);
    toggle.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    panel.dataset.float = "beside";
    await seen();
    expect(made).toEqual([]);
    expect(panel).not.toHaveAttribute("data-split-leaving");
  });
});

describe("a pane its toggle opens", () => {
  it("slides in from past the Split's edge", async () => {
    const made = animating();
    const { split, panel, toggle } = setup();
    panel.hidden = true;
    watch(split);
    press(toggle, panel, false);
    await seen();
    expect(panel).not.toHaveAttribute("data-split-leaving");
    expect(made[0].frames).toEqual([
      { marginRight: `-${300 + BAR}px` },
      { marginRight: "0px" },
    ]);
    made.forEach(({ finish }) => finish());
    await seen();
    expect(panel).not.toHaveAttribute("data-shutting");
  });

  it("goes back in from where it had got to, turned back as it slid out", async () => {
    const made = animating();
    const { split, panel, toggle } = setup();
    watch(split);
    press(toggle, panel, true);
    await seen();
    // Partway out, as its motion has it.
    panel.style.marginRight = "-120px";
    press(toggle, panel, false);
    await seen();
    expect(made[0].cancel).toHaveBeenCalled();
    // Put back as the page has it, open.
    expect(panel).not.toHaveAttribute("data-split-leaving");
    expect(panel.inert).toBe(false);
    expect(made[2].frames).toEqual([
      { marginRight: "-120px" },
      { marginRight: "0px" },
    ]);
  });
});

describe("a pane its layout shows or hides by itself", () => {
  // As Document's thumbnails show once its Manifest has pages, with nothing pressed.
  it("shows and hides at once, with no press for it", async () => {
    const made = animating();
    const { split, panel } = setup();
    watch(split);
    panel.hidden = true;
    await seen();
    panel.hidden = false;
    await seen();
    expect(made).toEqual([]);
    expect(panel).not.toHaveAttribute("data-split-leaving");
  });

  it("shows and hides at once, a press long before", async () => {
    const made = animating();
    const { split, panel, toggle } = setup();
    watch(split);
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    toggle.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    now.mockReturnValue(3000);
    panel.hidden = true;
    await seen();
    now.mockRestore();
    expect(made).toEqual([]);
  });
});

describe("a Split that shows and hides its panes at once", () => {
  it("leaves them be where its animatePanes is false", async () => {
    const made = animating();
    const { split, panel, toggle } = setup();
    watch(split, false);
    press(toggle, panel, true);
    await seen();
    expect(made).toEqual([]);
    expect(panel).not.toHaveAttribute("data-split-leaving");
  });

  it("leaves them be where the page asks for less motion", async () => {
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({ matches: query.includes("reduce") }) as MediaQueryList,
    );
    const made = animating();
    const { split, panel, toggle } = setup();
    watch(split);
    press(toggle, panel, true);
    await seen();
    expect(made).toEqual([]);
    expect(panel).not.toHaveAttribute("data-split-leaving");
    expect(panel.style.getPropertyValue("display")).toBe("");
  });
});
