import { afterEach, describe, expect, it, vi } from "vitest";

import { bringIntoView, keepRowClear, scrollerOf } from "./bringIntoView";
import { usingKeys } from "./radioPick";

// Whether a list's keys are in use, which the radios' own keys say (`radioPick.test.tsx`).
vi.mock("./radioPick", () => ({ usingKeys: vi.fn(() => false) }));

/** A box's rectangle, for jsdom, which lays nothing out. */
const at = (top: number, height: number) =>
  ({ top, bottom: top + height, height }) as DOMRect;

/** How much a box holds, and how much of it shows, for jsdom, which measures nothing. */
const holds = (box: HTMLElement, content: number, shown: number) => {
  Object.defineProperty(box, "scrollHeight", { value: content });
  Object.defineProperty(box, "clientHeight", { value: shown });
};

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("bringIntoView", () => {
  it("scrolls the box that scrolls the element, never the page", () => {
    const box = document.createElement("div");
    box.style.overflowY = "auto";
    const item = document.createElement("p");
    box.append(item);
    document.body.append(box);
    box.scrollBy = vi.fn();
    holds(box, 300, 100);
    const page = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    vi.spyOn(box, "getBoundingClientRect").mockReturnValue(at(0, 100));
    vi.spyOn(item, "getBoundingClientRect").mockReturnValue(at(140, 20));

    expect(scrollerOf(item)).toBe(box);
    bringIntoView(item, "nearest");

    // Just into view: its bottom at the box's bottom.
    expect(box.scrollBy).toHaveBeenCalledWith(
      expect.objectContaining({ top: 60 }),
    );
    expect(page).not.toHaveBeenCalled();
  });

  /*
   * A held part's list scrolls in a box of its own only where something holds the part
   * to a height: elsewhere the box grows with the list, and the box around it scrolls.
   */
  it("passes over a box that shows all it holds, for the box around it", () => {
    const outer = document.createElement("div");
    outer.style.overflowY = "auto";
    const inner = document.createElement("div");
    inner.style.overflowY = "auto";
    const item = document.createElement("p");
    inner.append(item);
    outer.append(inner);
    document.body.append(outer);
    holds(inner, 500, 500);
    holds(outer, 500, 200);

    expect(scrollerOf(item)).toBe(outer);
  });

  // As a browser keeps what it scrolls to, an open section keeps it `s` from its edges.
  it("keeps the element as clear of the box's edges as its scroll padding says", () => {
    const box = document.createElement("div");
    box.style.overflowY = "auto";
    box.style.scrollPaddingTop = "8px";
    const item = document.createElement("p");
    box.append(item);
    document.body.append(box);
    box.scrollBy = vi.fn();
    holds(box, 300, 100);
    vi.spyOn(box, "getBoundingClientRect").mockReturnValue(at(0, 100));
    vi.spyOn(item, "getBoundingClientRect").mockReturnValue(at(40, 20));

    bringIntoView(item, "start");

    expect(box.scrollBy).toHaveBeenCalledWith(
      expect.objectContaining({ top: 32 }),
    );
  });

  it("leaves the box alone while the element is in a closed section", () => {
    const box = document.createElement("div");
    box.style.overflowY = "auto";
    const open = document.createElement("section");
    const closed = document.createElement("section");
    closed.hidden = true;
    const item = document.createElement("p");
    closed.append(item);
    box.append(open, closed);
    document.body.append(box);
    box.scrollBy = vi.fn();
    vi.spyOn(box, "getBoundingClientRect").mockReturnValue(at(500, 400));
    // Laid out nowhere, as a hidden element is.
    vi.spyOn(item, "getBoundingClientRect").mockReturnValue(at(0, 0));

    bringIntoView(item, "nearest");
    bringIntoView(item, "start");

    expect(box.scrollBy).not.toHaveBeenCalled();
  });

  it("leaves the page alone when nothing but the page scrolls the element", () => {
    const item = document.createElement("p");
    document.body.append(item);
    const page = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    const into = vi.fn();
    item.scrollIntoView = into;

    expect(scrollerOf(item)).toBeNull();
    bringIntoView(item, "nearest");

    expect(page).not.toHaveBeenCalled();
    expect(into).not.toHaveBeenCalled();
  });
});

/*
 * WCAG 2.4.11: a browser brings what takes focus only so far, each in its own way:
 * Firefox leaves a row in sight in part where it is, its edge past the box's, and WebKit
 * moves the page only as far as the radio over the row needs.
 */
describe("keepRowClear", () => {
  /** A list's row, a radio in it, the radio focused. */
  const list = () => {
    const row = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    row.append(radio);
    document.body.append(row);
    row.scrollIntoView = vi.fn();
    radio.focus();
    return { radio, row };
  };
  const nearest = { block: "nearest", inline: "nearest" };

  it("brings the row whose radio takes the keyboard's focus whole into sight, at once", () => {
    const { radio, row } = list();
    vi.spyOn(radio, "matches").mockReturnValue(true);

    keepRowClear({ target: radio });

    // Every box that scrolls it, the page too, as the browser's own focus moves them.
    expect(row.scrollIntoView).toHaveBeenCalledWith(nearest);
  });

  it("moves nothing for a press, whose focus does not show", () => {
    const { radio, row } = list();
    vi.spyOn(radio, "matches").mockReturnValue(false);

    keepRowClear({ target: radio });

    expect(row.scrollIntoView).not.toHaveBeenCalled();
  });

  // Safari before 18.4 shows no focus an arrow key moved where a press brought it first.
  it("brings it into sight for an arrow key's focus, which shows or not", () => {
    const { radio, row } = list();
    vi.spyOn(radio, "matches").mockReturnValue(false);
    vi.mocked(usingKeys).mockReturnValueOnce(true);

    keepRowClear({ target: radio });

    expect(row.scrollIntoView).toHaveBeenCalledWith(nearest);
  });

  // As a menu does: the keys of a radio that chooses are not among those in use, and
  // Safari before 18.4 may not show the focus they move.
  it("takes a list's word for what brought the focus: a key, or a press", () => {
    const { radio, row } = list();
    vi.spyOn(radio, "matches").mockReturnValue(true);
    keepRowClear({ target: radio }, false);
    expect(row.scrollIntoView).not.toHaveBeenCalled();

    vi.spyOn(radio, "matches").mockReturnValue(false);
    keepRowClear({ target: radio }, true);
    expect(row.scrollIntoView).toHaveBeenCalledWith(nearest);
  });

  /*
   * A row painted only near view takes its own height a frame after it comes there,
   * which moves the rows after it: the row in focus is looked at again, then left.
   */
  it("brings it into sight again as the rows around it settle, while it holds the focus", async () => {
    const { radio, row } = list();
    vi.spyOn(radio, "matches").mockReturnValue(true);
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

    keepRowClear({ target: radio });
    expect(row.scrollIntoView).toHaveBeenCalledTimes(1);
    await frame();
    expect(row.scrollIntoView).toHaveBeenCalledTimes(2);
    // Focus gone on: nothing more is moved for this row.
    radio.blur();
    await frame();
    await frame();
    expect(row.scrollIntoView).toHaveBeenCalledTimes(2);
  });
});
