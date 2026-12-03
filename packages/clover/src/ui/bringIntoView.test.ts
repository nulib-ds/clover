import { afterEach, describe, expect, it, vi } from "vitest";

import { bringIntoView, keepRowClear, scrollerOf } from "./bringIntoView";

/** A box's rectangle, for jsdom, which lays nothing out. */
const at = (top: number, height: number) =>
  ({ top, bottom: top + height, height }) as DOMRect;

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
 * WCAG 2.4.11: a browser brings what takes focus into the box that scrolls it and no
 * further, so a row inside the box stays where it is, under a field held over the list.
 */
describe("keepRowClear", () => {
  /** A list in a box that scrolls, its row 30px tall, 10px down, a radio in it. */
  const list = () => {
    const box = document.createElement("div");
    box.style.overflowY = "auto";
    const row = document.createElement("label");
    // What the list keeps clear over its rows: a field 60px tall, held at its top.
    row.style.scrollMarginTop = "60px";
    const radio = document.createElement("input");
    radio.type = "radio";
    row.append(radio);
    box.append(row);
    document.body.append(box);
    box.scrollBy = vi.fn();
    vi.spyOn(box, "getBoundingClientRect").mockReturnValue(at(0, 400));
    vi.spyOn(row, "getBoundingClientRect").mockReturnValue(at(10, 30));
    radio.focus();
    return { box, radio, row };
  };

  it("brings the row whose radio takes the keyboard's focus clear of what is held over it, at once", () => {
    const { box, radio } = list();
    vi.spyOn(radio, "matches").mockReturnValue(true);

    keepRowClear({ target: radio });

    // Inside the box already, yet under the field: down by what the field covers.
    expect(box.scrollBy).toHaveBeenCalledWith({ top: -50, behavior: "auto" });
  });

  it("moves nothing for a press, whose focus does not show", () => {
    const { box, radio } = list();
    vi.spyOn(radio, "matches").mockReturnValue(false);

    keepRowClear({ target: radio });

    expect(box.scrollBy).not.toHaveBeenCalled();
  });

  /*
   * A row painted only near view takes its own height a frame after it comes there,
   * which moves the rows after it: the row in focus is looked at again, then left.
   */
  it("brings it clear again as the rows around it settle, while it holds the focus", async () => {
    const { box, radio, row } = list();
    vi.spyOn(radio, "matches").mockReturnValue(true);
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

    keepRowClear({ target: radio });
    expect(box.scrollBy).toHaveBeenCalledTimes(1);
    // The row before it grows: 14px further down, as it is seen a frame on.
    vi.spyOn(row, "getBoundingClientRect").mockReturnValue(at(24, 30));
    await frame();
    expect(box.scrollBy).toHaveBeenLastCalledWith({
      top: -36,
      behavior: "auto",
    });
    // Focus gone on: nothing more is moved for this row.
    radio.blur();
    await frame();
    await frame();
    expect(box.scrollBy).toHaveBeenCalledTimes(2);
  });

  // The field is then held at the window's top, and a browser's own focus moves the page.
  it("moves the page where the page itself scrolls the list", () => {
    const { box, radio } = list();
    box.style.overflowY = "";
    vi.spyOn(radio, "matches").mockReturnValue(true);
    const page = vi.spyOn(window, "scrollBy").mockImplementation(() => {});

    keepRowClear({ target: radio });

    expect(page).toHaveBeenCalledWith({ top: -50, behavior: "auto" });
    expect(box.scrollBy).not.toHaveBeenCalled();
  });
});
