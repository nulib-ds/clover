import {
  type Floater,
  Floats,
  floaterAround,
  floatsAround,
  floatsChain,
  floatsOf,
} from "./floats";

/*
 * What a Split and the parts in it tell one another (`floats.ts`), kept by the Split's
 * element: a store of its own, apart from React, which `Split`, `<clover-split>`, a Body,
 * a Panel and a toggle of the page's each find from where they are in the page.
 */

const pane = (parent?: Element) => {
  const element = document.createElement("div");
  element.className = "clover-split-pane";
  parent?.append(element);
  return element;
};

const split = (tag = "div") => {
  const element = document.createElement(tag);
  if (tag === "div") element.className = "clover-split";
  document.body.append(element);
  return element;
};

const floater = (id: string, extra: Partial<Floater> = {}): Floater => ({
  id,
  side: "end",
  open: false,
  shown: false,
  opened: false,
  panel: false,
  setOpen: () => undefined,
  close: () => undefined,
  leave: () => undefined,
  scrim: { current: null },
  ...extra,
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("a Split's floating, as its element keeps it", () => {
  it("is one for a Split, whoever asks first, and another for the next", () => {
    const one = split();
    const other = split();
    expect(floatsOf(one)).toBe(floatsOf(one));
    expect(floatsOf(other)).not.toBe(floatsOf(one));
  });

  it("is found from a pane, or anything in one, of a Split or a clover-split", () => {
    const row = split();
    const side = pane(row);
    const inside = document.createElement("button");
    side.append(inside);
    expect(floatsAround(side)).toEqual({ floats: floatsOf(row), pane: side });
    expect(floatsAround(inside)).toEqual({ floats: floatsOf(row), pane: side });

    const element = split("clover-split");
    const own = document.createElement("clover-split-pane");
    element.append(own);
    expect(floatsAround(own)?.floats).toBe(floatsOf(element));

    // Outside a Split there is none, nor for a pane with no Split around it.
    expect(floatsAround(document.body)).toBeNull();
    expect(floatsAround(null)).toBeNull();
    const stray = pane(document.body);
    expect(floatsAround(stray)).toBeNull();
  });

  it("finds every Split an element is in, the nearest first", () => {
    const outer = split();
    const outerPane = pane(outer);
    const inner = document.createElement("div");
    inner.className = "clover-split";
    outerPane.append(inner);
    const innerPane = pane(inner);
    const part = document.createElement("div");
    innerPane.append(part);
    expect(floatsChain(part)).toEqual([
      { floats: floatsOf(inner), pane: innerPane },
      { floats: floatsOf(outer), pane: outerPane },
    ]);
    expect(floatsChain(document.body)).toEqual([]);
  });

  it("gives the drawer of the pane an element is in, while its Split floats it", () => {
    const row = split();
    const side = pane(row);
    const inside = document.createElement("button");
    side.append(inside);
    expect(floaterAround(inside)).toBeUndefined();
    const drawer = floater("side");
    floatsOf(row).report(side, drawer);
    expect(floaterAround(inside)).toBe(drawer);
  });
});

describe("Floats", () => {
  it("keeps what each pane asks until it goes, measuring again each time", () => {
    const floats = new Floats();
    floats.arrange = vi.fn();
    const side = pane();
    const stop = floats.ask(side, "always", { size: "10rem", min: "8rem" });
    expect(floats.asks.get(side)).toBe("always");
    expect(floats.specs.get(side)).toEqual({ size: "10rem", min: "8rem" });
    expect(floats.arrange).toHaveBeenCalledTimes(1);
    stop();
    expect(floats.asks.has(side)).toBe(false);
    expect(floats.specs.has(side)).toBe(false);
    expect(floats.arrange).toHaveBeenCalledTimes(2);
  });

  it("counts the Panels and Bodies a pane holds, and the Panels that close it", () => {
    const floats = new Floats();
    floats.arrange = vi.fn();
    const side = pane();
    const stops = [
      floats.hold(side, "panel"),
      floats.hold(side, "panel"),
      floats.hold(side, "closer"),
      floats.hold(side, "body"),
    ];
    expect(floats.holds.get(side)).toEqual({ panel: 2, body: 1, closer: 1 });
    stops[0]();
    stops[2]();
    expect(floats.holds.get(side)).toEqual({ panel: 1, body: 1, closer: 0 });
    // Each change may move where the pane lies.
    expect(floats.arrange).toHaveBeenCalledTimes(6);
  });

  it("tells of a pane's first Panel that closes it, and of its last gone, once each", () => {
    const floats = new Floats();
    const side = pane();
    const told = vi.fn();
    floats.subscribe(told);
    // What a pane holds says where it lies: measured, and told only as that changes.
    const panel = floats.hold(side, "panel");
    const body = floats.hold(side, "body");
    expect(told).not.toHaveBeenCalled();

    // A pane draws a close button of its own without a Panel's: told as one comes.
    const first = floats.hold(side, "closer");
    expect(told).toHaveBeenCalledTimes(1);
    const second = floats.hold(side, "closer");
    expect(told).toHaveBeenCalledTimes(1);
    second();
    expect(told).toHaveBeenCalledTimes(1);
    first();
    expect(told).toHaveBeenCalledTimes(2);
    panel();
    body();
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("tells once where the Panel that closes a pane changes where the panes lie too", () => {
    const floats = new Floats();
    const side = pane();
    const told = vi.fn();
    floats.subscribe(told);
    // The Split measures again as the pane holds it, and tells of what it found.
    floats.arrange = () => floats.changed();
    floats.hold(side, "closer");
    expect(told).toHaveBeenCalledTimes(1);
  });
  it("lists the Bodies that can draw its toggles, the first to offer first", () => {
    const floats = new Floats();
    const listener = vi.fn();
    floats.subscribe(listener);
    const first = {};
    const second = {};
    const stopFirst = floats.claim(first);
    floats.claim(second);
    expect(floats.hosts).toEqual([first, second]);
    stopFirst();
    expect(floats.hosts).toEqual([second]);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("counts the page's toggles for a pane, and those that name the pane itself", () => {
    const floats = new Floats();
    const side = pane();
    const itself = floats.toggle(side);
    const inner = floats.toggle(side, false);
    expect(floats.toggled.get(side)).toBe(2);
    expect(floats.named.get(side)).toBe(1);
    // The toggle that names what the pane holds goes: the pane is still named.
    inner();
    expect(floats.toggled.get(side)).toBe(1);
    expect(floats.named.get(side)).toBe(1);
    itself();
    expect(floats.toggled.has(side)).toBe(false);
    expect(floats.named.has(side)).toBe(false);

    // One that names what the pane holds alone never names the pane.
    const only = floats.toggle(side, false);
    expect(floats.toggled.has(side)).toBe(true);
    expect(floats.named.has(side)).toBe(false);
    only();
    expect(floats.toggled.has(side)).toBe(false);
  });

  it("says where a pane lies only once it has measured", () => {
    const floats = new Floats();
    const side = pane();
    const main = pane();
    expect(floats.modeOf(side)).toBeUndefined();
    floats.over = new Map([[side, "end"]]);
    expect(floats.modeOf(side)).toBe("over");
    expect(floats.modeOf(main)).toBe("beside");
    expect(floats.modeOf(null)).toBeUndefined();
  });

  it("tells of a drawer as it comes, as what is read of it changes, and as it goes", () => {
    const floats = new Floats();
    const listener = vi.fn();
    floats.subscribe(listener);
    const side = pane();
    floats.report(side, floater("side"));
    expect(listener).toHaveBeenCalledTimes(1);
    // The same again, in new functions: nothing read of it has changed.
    floats.report(side, floater("side", { setOpen: () => undefined }));
    expect(listener).toHaveBeenCalledTimes(1);
    floats.report(side, floater("side", { open: true }));
    expect(listener).toHaveBeenCalledTimes(2);
    floats.report(side, floater("side", { open: true, label: "Pages" }));
    expect(listener).toHaveBeenCalledTimes(3);
    floats.report(side, null);
    expect(listener).toHaveBeenCalledTimes(4);
    expect(floats.floaters.has(side)).toBe(false);
    // Gone already: nothing to tell.
    floats.report(side, null);
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it("gives its drawers in the panes' order, and those the Split draws a toggle for", () => {
    const row = split();
    const first = pane(row);
    const second = pane(row);
    const third = pane(row);
    const floats = floatsOf(row);
    floats.report(third, floater("third"));
    floats.report(first, floater("first", { side: "start" }));
    floats.report(second, floater("second"));
    expect(floats.drawers().map(([, each]) => each.id)).toEqual([
      "first",
      "second",
      "third",
    ]);
    // A pane with a toggle of the page's own has none of the Split's.
    const stop = floats.toggle(second);
    expect(floats.untoggled().map((each) => each.id)).toEqual([
      "first",
      "third",
    ]);
    stop();
    expect(floats.untoggled().map((each) => each.id)).toEqual([
      "first",
      "second",
      "third",
    ]);
  });

  it("stops telling a listener that has left", () => {
    const floats = new Floats();
    const listener = vi.fn();
    const stop = floats.subscribe(listener);
    floats.changed();
    stop();
    floats.changed();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(floats.getVersion()).toBe(2);
  });
});
