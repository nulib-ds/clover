import { waitFor } from "@testing-library/react";

import {
  arrange,
  attach,
  awaitsHost,
  coveredBy,
  handOver,
  into,
  keepClearOfBar,
  onOwnClose,
} from "./floating";
import { Floats, type SplitFloat } from "./floats";
import { floatOf } from "./splitting";

/*
 * The Split's floating, apart from React and the elements (`floating.ts`): which panes
 * float over the others at a width, from which edge, and what the panes left in the row
 * share. jsdom lays nothing out, so a Split is as wide as each test says.
 */

interface PaneInit {
  float?: SplitFloat;
  size?: number | string;
  min?: number | string;
  max?: number | string;
  /** What it says it holds, as a Panel or a Body does once drawn. */
  holds?: "panel" | "body";
  hidden?: boolean;
}

const across = (split: HTMLElement, width: number) =>
  Object.defineProperty(split, "clientWidth", {
    value: width,
    configurable: true,
  });

/** A Split as wide as `width`, its panes `p0`, `p1`…, each having asked as it would. */
function build(width: number, inits: PaneInit[]) {
  const split = document.createElement("div");
  split.className = "clover-split";
  across(split, width);
  const floats = new Floats();
  const panes = inits.map(({ float, holds, hidden, ...spec }, index) => {
    const pane = document.createElement("div");
    pane.className = "clover-split-pane";
    pane.id = `p${index}`;
    pane.hidden = Boolean(hidden);
    split.append(pane);
    floats.ask(pane, float, spec);
    if (holds) floats.hold(pane, holds);
    return pane;
  });
  document.body.append(split);
  return { split, floats, panes };
}

/** How a Split's panes lie at a width, by pane. */
function lies(width: number, inits: PaneInit[]) {
  const { split, floats } = build(width, inits);
  const { over, shares } = arrange(split, floats);
  return {
    over: Object.fromEntries([...over].map(([pane, side]) => [pane.id, side])),
    shares: Object.fromEntries(
      [...shares].map(([pane, share]) => [pane.id, share]),
    ),
  };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("floatOf", () => {
  it.each([
    [undefined, undefined],
    [null, undefined],
    [true, true],
    ["", true],
    ["true", true],
    ["auto", true],
    [" Auto ", true],
    [false, false],
    ["false", false],
    ["never", false],
    ["always", "always"],
    ["ALWAYS", "always"],
    [768, 768],
    ["768", 768],
    ["47.5", 47.5],
    ["48rem", "48rem"],
    [" 48REM ", "48rem"],
    ["50%", "50%"],
  ])("reads %j as %j", (given, read) => {
    expect(floatOf(given)).toBe(read);
  });
});

describe("arrange", () => {
  it("floats a sized pane where it and the pane beside it do not fit, from its own edge", () => {
    // A page's 16rem, the pane's 24rem and the bar between them: 643px.
    expect(lies(643, [{}, { size: "24rem" }]).over).toEqual({});
    expect(lies(642, [{}, { size: "24rem" }]).over).toEqual({ p1: "end" });
    // Before the pane that stays, it comes from the start.
    expect(lies(642, [{ size: "24rem" }, {}]).over).toEqual({ p0: "start" });
  });

  it("counts a pane's minimum before its size, and a page's or a panel's room where it gives neither", () => {
    const panes = [{ min: "16rem" }, { size: "24rem", min: "14rem" }];
    // 16rem, 14rem and the bar: 483px.
    expect(lies(483, panes).over).toEqual({});
    expect(lies(482, panes).over).toEqual({ p1: "end" });
    // Told to float with neither: a panel's 14rem beside a page's 16rem.
    expect(lies(483, [{}, { float: true }]).over).toEqual({});
    expect(lies(482, [{}, { float: true }]).over).toEqual({ p1: "end" });
    // A percent is of the Split's own width: half of 600, and a page's 256, do not fit.
    expect(lies(600, [{}, { size: "50%" }]).over).toEqual({});
    expect(lies(500, [{}, { size: "50%" }]).over).toEqual({ p1: "end" });
  });

  it("keeps the pane that holds a Body, and floats the pane that holds a Panel, whatever their sizes", () => {
    expect(
      lies(300, [{ size: "20rem", holds: "body" }, { holds: "panel" }]).over,
    ).toEqual({ p1: "end" });
    // A Panel with no size beside a pane with none: the Panel's floats, never the other.
    expect(lies(300, [{ holds: "panel" }, {}]).over).toEqual({ p0: "start" });
  });

  it("knows a pane by the element it holds, before that element's code has drawn it", () => {
    const { split, floats, panes } = build(300, [{ size: "20rem" }, {}]);
    panes[0].append(document.createElement("clover-body"));
    panes[1].append(document.createElement("clover-panel"));
    expect([...arrange(split, floats).over]).toEqual([[panes[1], "end"]]);
  });

  it("floats its panes one at a time, the one that needs the most room first", () => {
    // 10rem, a page's 16rem, 20rem and two bars: 742px.
    const panes = [{ size: "10rem" }, {}, { size: "20rem" }];
    expect(lies(742, panes).over).toEqual({});
    // The widest gives way, and the rest fit: 10rem, 16rem and a bar are 419px.
    expect(lies(741, panes).over).toEqual({ p2: "end" });
    expect(lies(419, panes).over).toEqual({ p2: "end" });
    expect(lies(418, panes).over).toEqual({ p0: "start", p2: "end" });
  });

  it("floats the later of two panes that need the same room", () => {
    const panes = [{ size: "12rem" }, {}, { size: "12rem" }];
    expect(lies(600, panes).over).toEqual({ p2: "end" });
  });

  it("floats a pane told `always` at every width, one given a width below it, and one told `false` never", () => {
    expect(lies(2000, [{}, { size: "10rem", float: "always" }]).over).toEqual({
      p1: "end",
    });
    const rem = [{}, { size: "10rem", float: "48rem" }];
    expect(lies(767, rem).over).toEqual({ p1: "end" });
    expect(lies(768, rem).over).toEqual({});
    const px = [{}, { size: "10rem", float: 600 }];
    expect(lies(599, px).over).toEqual({ p1: "end" });
    expect(lies(600, px).over).toEqual({});
    // Never: it stays in the row, which the two then share.
    expect(lies(300, [{}, { size: "24rem", float: false }])).toEqual({
      over: {},
      shares: { p0: 256, p1: 384 },
    });
  });

  it("gives way at its own width before the panes that float where they do not fit", () => {
    // The pane with a width of its own floats below it though the three would fit.
    const panes = [{ size: "10rem", float: "60rem" }, {}, { size: "10rem" }];
    expect(lies(900, panes).over).toEqual({ p0: "start" });
    expect(lies(960, panes).over).toEqual({});
  });

  it("always keeps one pane: of panes that would each float, the widest not told to, else the first", () => {
    // Neither holds a Body, both have a size: the wider stays, and the other floats.
    expect(lies(300, [{ size: "10rem" }, { size: "20rem" }])).toEqual({
      over: { p0: "start" },
      shares: { p1: 320 },
    });
    // Told to float, a pane gives way to one that was not, however narrow.
    expect(
      lies(1000, [{ size: "30rem", float: "always" }, { size: "10rem" }]).over,
    ).toEqual({ p0: "start" });
    // Each told to: the first stays.
    expect(lies(1000, [{ float: "always" }, { float: "always" }]).over).toEqual(
      { p1: "end" },
    );
  });

  it("shares the row among the panes left in it where they still do not fit, in proportion to their room", () => {
    expect(
      lies(320, [{ min: "10rem" }, { min: "20rem", float: false }]).shares,
    ).toEqual({ p0: 160, p1: 320 });
    // Where they fit, no pane takes a share.
    expect(
      lies(483, [{ min: "10rem" }, { min: "20rem", float: false }]).shares,
    ).toEqual({});
  });

  it("gives up a lone pane's minimum where it is wider than the Split", () => {
    expect(lies(320, [{ min: "30rem" }]).shares).toEqual({ p0: 480 });
    expect(lies(320, [{ min: "16rem" }, { size: "24rem" }])).toEqual({
      over: { p1: "end" },
      shares: {},
    });
    expect(lies(200, [{ min: "16rem" }, { size: "24rem" }])).toEqual({
      over: { p1: "end" },
      shares: { p0: 256 },
    });
  });

  it("leaves a main pane the page hides out of the row, but counts a side pane shut or not", () => {
    // Two pages and the sized pane would need 902px: with one page hidden, 643px.
    const panes = [{}, { hidden: true }, { size: "24rem" }];
    expect(lies(650, panes).over).toEqual({});
    // Where a pane lies never changes as the page hides it.
    expect(lies(600, [{}, { size: "24rem", hidden: true }]).over).toEqual({
      p1: "end",
    });
  });

  it("counts a pane that has asked before it is marked as one, and no other child", () => {
    // As a `<clover-split-pane>` asks while it is still being drawn, its class to come.
    const { split, floats, panes } = build(320, [{}, { size: "24rem" }]);
    panes[1].className = "";
    expect([...arrange(split, floats).over]).toEqual([[panes[1], "end"]]);
    // What is neither marked nor has asked is none of its panes: an edge, a wash.
    const edge = document.createElement("div");
    edge.className = "clover-split-edge";
    split.prepend(edge);
    const wash = document.createElement("div");
    wash.className = "clover-split-scrim";
    split.append(wash);
    const lying = arrange(split, floats);
    expect([...lying.over]).toEqual([[panes[1], "end"]]);
    expect(lying.shares.size).toBe(0);
    // Once it has gone (its asking taken back), it is no pane of the row's.
    floats.asks.delete(panes[1]);
    floats.specs.delete(panes[1]);
    expect(arrange(split, floats).over.size).toBe(0);
  });

  it("never floats every pane, so a Split always has one in its row", () => {
    const sets: PaneInit[][] = [
      [{ size: "24rem" }],
      [{ float: "always" }],
      [{ size: "24rem" }, { size: "24rem" }, { size: "24rem" }],
      [{ float: "always" }, { float: "always" }, { float: 5000 }],
      [{ holds: "panel" }, { holds: "panel" }],
    ];
    for (const panes of sets)
      for (const width of [1, 120, 320, 600, 1024, 4000])
        expect(Object.keys(lies(width, panes).over).length).toBeLessThan(
          panes.length,
        );
  });
});

describe("attach", () => {
  it("measures as it attaches, and tells of a change only where the panes lie anew", () => {
    const { split, floats, panes } = build(300, [{}, { size: "24rem" }]);
    const changed = vi.spyOn(floats, "changed");
    const stop = attach(split, floats);
    expect([...floats.over!]).toEqual([[panes[1], "end"]]);
    expect(changed).toHaveBeenCalledTimes(1);

    floats.arrange!();
    expect(changed).toHaveBeenCalledTimes(1);

    across(split, 1000);
    floats.arrange!();
    expect(floats.over!.size).toBe(0);
    expect(changed).toHaveBeenCalledTimes(2);

    stop();
    expect(floats.arrange).toBeNull();
  });

  it("measures again as a pane asks anew", () => {
    const { split, floats, panes } = build(600, [{}, { size: "10rem" }]);
    attach(split, floats);
    expect(floats.over!.size).toBe(0);
    floats.ask(panes[1], "always", { size: "10rem" });
    expect(floats.over!.get(panes[1])).toBe("end");
  });

  it("has each pane where it lies as the last of them asks, whichever came first: the Split or its panes", () => {
    // The Split first, as `<clover-split>` may be: its panes ask after it attaches.
    const split = document.createElement("div");
    across(split, 320);
    document.body.append(split);
    const floats = new Floats();
    attach(split, floats);
    expect(floats.over!.size).toBe(0);
    const pane = (spec: { size?: string; min?: string }) => {
      const made = document.createElement("div");
      split.append(made);
      floats.ask(made, undefined, spec);
      return made;
    };
    pane({ min: "16rem" });
    const sized = pane({ size: "24rem" });
    // Neither is marked yet: the measure its own asking set off counts it all the same.
    expect([...floats.over!]).toEqual([[sized, "end"]]);
  });

  it("measures again as the page hides a pane, or shows it", async () => {
    const { split, floats, panes } = build(650, [{}, {}, { size: "24rem" }]);
    attach(split, floats);
    expect(floats.over!.get(panes[2])).toBe("end");
    panes[1].hidden = true;
    await waitFor(() => expect(floats.over!.size).toBe(0));
    panes[1].hidden = false;
    await waitFor(() => expect(floats.over!.get(panes[2])).toBe("end"));
  });

  it("waits for a width before it says where any pane lies", () => {
    const { split, floats } = build(0, [{}, { size: "24rem" }]);
    attach(split, floats);
    expect(floats.over).toBeNull();
    expect(floats.modeOf(split.firstElementChild as HTMLElement)).toBe(
      undefined,
    );
  });
});

describe("what a floating pane covers, and where focus goes in it", () => {
  it("covers the Split's other panes, its bars and its edges, never its own wash", () => {
    const split = document.createElement("div");
    split.innerHTML = `
      <div class="clover-split-edge"></div>
      <div class="clover-split-pane" id="a"></div>
      <div class="clover-split-handle"></div>
      <div class="clover-split-pane" id="b"></div>
      <div class="clover-split-scrim"></div>`;
    const pane = split.querySelector<HTMLElement>("#b")!;
    expect(coveredBy(pane).map((each) => each.className)).toEqual([
      "clover-split-edge",
      "clover-split-pane",
      "clover-split-handle",
    ]);
  });

  it("waits for a clover-body in the row that has still to draw its Body", () => {
    const { split, floats, panes } = build(300, [{}, { size: "24rem" }]);
    attach(split, floats);
    expect(awaitsHost(split, floats)).toBe(false);
    const body = document.createElement("clover-body");
    panes[0].append(body);
    expect(awaitsHost(split, floats)).toBe(true);
    // Drawn, there is nothing to wait for.
    const drawn = document.createElement("div");
    drawn.className = "clover-body";
    body.append(drawn);
    expect(awaitsHost(split, floats)).toBe(false);
    // Nor for one in a pane that floats, or one the page hides.
    panes[1].append(document.createElement("clover-body"));
    expect(awaitsHost(split, floats)).toBe(false);
    drawn.remove();
    panes[0].hidden = true;
    expect(awaitsHost(split, floats)).toBe(false);
  });

  const pane = (html: string, over = true) => {
    const element = document.createElement("div");
    element.className = "clover-split-pane";
    if (over) element.dataset.float = "over";
    element.innerHTML = html;
    document.body.append(element);
    return element;
  };

  it("goes to its Panel's selected tab, or its open section's heading", () => {
    const tabs = pane(`
      <button class="clover-panel-close">Close</button>
      <button role="tab" aria-selected="false">About</button>
      <button role="tab" aria-selected="true">Contents</button>`);
    expect(into(tabs)).toHaveTextContent("Contents");
    const sections = pane(`
      <button class="clover-sections-button" aria-expanded="false">About</button>
      <button class="clover-sections-button" aria-expanded="true">Search</button>`);
    expect(into(sections)).toHaveTextContent("Search");
  });

  it("goes to its close button where it holds no Panel, its own or one inside it", () => {
    const own = pane(`
      <div class="clover-split-close"><button>Close</button></div>
      <a href="#">A link</a>`);
    expect(into(own)).toHaveTextContent("Close");
    const inside = pane(`<a href="#">A link</a>
      <div><button class="clover-panel-close">Close panel</button></div>`);
    expect(into(inside)).toHaveTextContent("Close panel");
  });

  it("waits for its close button over the others, never passing it by", () => {
    expect(into(pane(`<a href="#">A link</a>`))).toBeNull();
  });

  it("knows focus on a pane's own close button, and on no other", () => {
    const own = pane(`
      <div class="clover-split-close"><button>Close</button></div>
      <a href="#">A link</a>
      <div class="clover-split">
        <div class="clover-split-pane" id="inner">
          <div class="clover-split-close"><button>Close the inner pane</button></div>
        </div>
      </div>`);
    expect(onOwnClose(own)).toBe(false);
    own
      .querySelector<HTMLElement>(":scope > .clover-split-close button")!
      .focus();
    expect(onOwnClose(own)).toBe(true);
    own.querySelector("a")!.focus();
    expect(onOwnClose(own)).toBe(false);
    // A pane inside it has its own: focus there is the inner pane's, not this one's.
    const inner = own.querySelector<HTMLElement>("#inner")!;
    inner.querySelector("button")!.focus();
    expect(onOwnClose(own)).toBe(false);
    expect(onOwnClose(inner)).toBe(true);
    expect(onOwnClose(null)).toBe(false);
  });

  it("hands focus on to the Panel's close button, else to where it would have gone as the pane opened", () => {
    const closing = pane(`
      <button role="tab" aria-selected="true">About</button>
      <button class="clover-panel-close">Close information panel</button>`);
    handOver(closing);
    expect(document.activeElement).toHaveTextContent("Close information panel");

    // No close button of the Panel's yet: its own place, its selected tab.
    const tabs = pane(`<button role="tab" aria-selected="true">About</button>`);
    handOver(tabs);
    expect(document.activeElement).toHaveTextContent("About");

    // Nothing to take it: focus is left where it was, never thrown.
    const empty = pane(`<p>Words</p>`);
    expect(() => handOver(empty)).not.toThrow();
    expect(document.activeElement).toHaveTextContent("About");
  });

  it("goes to its first control beside the others, else to the pane itself, for as long as focus is on it", () => {
    const linked = pane(`<p>Words</p><a href="#">A link</a>`, false);
    expect(into(linked)).toHaveTextContent("A link");
    // A control that takes no focus is passed by.
    const disabled = pane(
      `<button disabled>Off</button><span tabindex="-1">Skipped</span><input />`,
      false,
    );
    expect(into(disabled)?.localName).toBe("input");

    const words = pane(`<p>Words</p>`, false);
    expect(into(words)).toBe(words);
    expect(words).toHaveAttribute("tabindex", "-1");
    words.focus();
    expect(words).toHaveFocus();
    words.blur();
    expect(words).not.toHaveAttribute("tabindex");

    // A pane the page made focusable keeps what the page gave it.
    const own = pane(`<p>Words</p>`, false);
    own.tabIndex = 0;
    expect(into(own)).toBe(own);
    own.focus();
    own.blur();
    expect(own).toHaveAttribute("tabindex", "0");
  });
});

describe("keepClearOfBar", () => {
  /*
   * A floating pane's close button holds its bar along the pane's top, 48px tall here,
   * over a list that scrolls under it. jsdom lays nothing out, so the bar's and the
   * item's places are as each test says, and the pane's scroll moves the item.
   */
  function scene({ shows = true, top = 30 } = {}) {
    const pane = document.createElement("div");
    pane.innerHTML = `<div class="clover-split-close"><button>Close</button></div><button>Page 2</button>`;
    document.body.append(pane);
    const bar = pane.querySelector<HTMLElement>(".clover-split-close")!;
    const [close, item] = pane.querySelectorAll("button");
    const at = { top };
    const rect = (y: number, height: number) =>
      ({ top: y, bottom: y + height, height }) as DOMRect;
    bar.getBoundingClientRect = () => rect(0, 48);
    item.getBoundingClientRect = () => rect(at.top, 40);
    const scrollBy = vi.fn(({ top: by = 0 }: ScrollToOptions) => {
      at.top -= by;
      pane.dispatchEvent(new Event("scroll"));
    });
    pane.scrollBy = scrollBy as unknown as HTMLElement["scrollBy"];
    vi.spyOn(item, "matches").mockImplementation(
      (selector) => selector === ":focus-visible" && shows,
    );
    item.focus();
    return { pane, close, item, at, scrollBy };
  }

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("scrolls what focus moves to out from under the bar at once", () => {
    const { pane, item, at, scrollBy } = scene();
    keepClearOfBar(pane, item);
    expect(scrollBy).toHaveBeenCalledWith({ top: -18 });
    expect(at.top).toBe(48);
  });

  it("clears it again once the pane comes to rest, after a smooth scroll still under way carries it back under", () => {
    const { pane, item, at, scrollBy } = scene();
    keepClearOfBar(pane, item);
    vi.advanceTimersToNextFrame();
    expect(scrollBy).toHaveBeenCalledTimes(1);

    // A scroll the list began earlier ends with the item under the bar again.
    at.top = 40;
    pane.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(50);
    pane.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(50);
    expect(scrollBy).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(50);
    expect(scrollBy).toHaveBeenLastCalledWith({ top: -8 });
    expect(at.top).toBe(48);

    // Long after, the pane's scrolling is the page's alone.
    vi.advanceTimersByTime(2000);
    at.top = 10;
    pane.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(500);
    expect(scrollBy).toHaveBeenCalledTimes(2);
  });

  it("moves nothing for focus that doesn't show, for what is clear of the bar, for the bar's own button, or once focus has gone", () => {
    const hidden = scene({ shows: false });
    keepClearOfBar(hidden.pane, hidden.item);
    vi.advanceTimersByTime(500);
    expect(hidden.scrollBy).not.toHaveBeenCalled();

    const clear = scene({ top: 60 });
    keepClearOfBar(clear.pane, clear.item);
    vi.advanceTimersByTime(500);
    expect(clear.scrollBy).not.toHaveBeenCalled();

    const own = scene();
    vi.spyOn(own.close, "matches").mockReturnValue(true);
    own.close.focus();
    keepClearOfBar(own.pane, own.close);
    vi.advanceTimersByTime(500);
    expect(own.scrollBy).not.toHaveBeenCalled();

    const gone = scene({ top: 60 });
    keepClearOfBar(gone.pane, gone.item);
    gone.item.blur();
    gone.at.top = 30;
    gone.pane.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(500);
    expect(gone.scrollBy).not.toHaveBeenCalled();

    // Focus outside the pane is not its own.
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    keepClearOfBar(gone.pane, outside);
    expect(gone.scrollBy).not.toHaveBeenCalled();
  });
});
