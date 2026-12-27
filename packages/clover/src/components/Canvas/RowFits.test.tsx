import { render } from "@testing-library/react";
import React from "react";

import { Fits, fitsRow } from "./RowFits";

describe("fitsRow", () => {
  it("fits controls, and the gaps between them, in the room", () => {
    // Three 36s and two gaps of 10: 128.
    expect(fitsRow([36, 36, 36], 128, 10)).toBe(true);
    expect(fitsRow([36, 36, 36], 127, 10)).toBe(false);
  });

  it("fits none in any room", () => {
    expect(fitsRow([], 0, 10)).toBe(true);
  });

  it("reads each control's own width", () => {
    expect(fitsRow([80, 36], 126, 10)).toBe(true);
    expect(fitsRow([80, 36], 125, 10)).toBe(false);
  });
});

describe("Fits", () => {
  /** Each element as wide as its `data-width` says, which jsdom lays out none of. */
  beforeEach(() => {
    const width = function (this: Element) {
      return Number((this as HTMLElement).dataset.width ?? 0);
    };
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
      width,
    );
    vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(width);
  });
  afterEach(() => vi.restoreAllMocks());

  /** What it says of a row `room` wide: a control in a wrapper, one not, and a page's own. */
  const says = (room: number) => {
    const cluster = document.createElement("div");
    cluster.dataset.width = String(room);
    cluster.innerHTML = `
      <span data-width="50"><span id="place" data-width="50"></span></span>
      <button id="zoom" data-width="30"></button>
      <button data-width="20"></button>`;
    document.body.append(cluster);
    const onFits = vi.fn();
    render(
      <Fits
        cluster={cluster}
        ids={["place", "zoom"]}
        more="more"
        fits
        settled
        onFits={onFits}
      />,
    );
    cluster.remove();
    return onFits.mock.calls.flat();
  };

  it("counts a control of its own once, in a wrapper or not, and a page's beside them", () => {
    expect(says(100)).toEqual([]);
    expect(says(99)).toEqual([false]);
  });
});

/*
 * jsdom lays nothing out: two controls of 80px each in a row 200px wide, narrowed to 100,
 * where they stop fitting. The tray's code comes when the test says (`settled`).
 */
describe("Fits, as its row narrows", () => {
  const wide = (element: HTMLElement, name: string, px: number) =>
    Object.defineProperty(element, name, { configurable: true, value: px });
  /** What the row does as it is resized. */
  let resized = () => undefined as void;

  const setup = () => {
    const cluster = document.createElement("div");
    wide(cluster, "clientWidth", 200);
    const button = (id: string, parent: HTMLElement) => {
      const element = document.createElement("button");
      element.id = id;
      wide(element, "offsetWidth", 80);
      parent.append(element);
      return element;
    };
    const zoom = button("zoom", cluster);
    button("reset", cluster);
    const elsewhere = button("elsewhere", document.body);
    document.body.append(cluster);
    const drawn = (fits: boolean, settled: boolean) => (
      <Fits
        cluster={cluster}
        ids={["zoom", "reset"]}
        more="more"
        fits={fits}
        settled={settled}
        onFits={onFits}
      />
    );
    const onFits = vi.fn();
    zoom.focus();
    const { rerender } = render(drawn(true, true));
    expect(onFits).not.toHaveBeenCalled();
    wide(cluster, "clientWidth", 100);
    resized();
    expect(onFits).toHaveBeenCalledWith(false);
    rerender(drawn(false, false));
    return {
      zoom,
      elsewhere,
      /** The tray arrives, its button in the row and the controls behind it. */
      arrive() {
        zoom.hidden = true;
        const more = button("more", cluster);
        rerender(drawn(false, true));
        return more;
      },
    };
  };

  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(report: () => void) {
          resized = report;
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("hands focus on from a control the tray takes out of sight", () => {
    const { arrive } = setup();
    const more = arrive();
    expect(document.activeElement).toBe(more);
  });

  it("hands on focus lost to the page as its control went", () => {
    const { zoom, arrive } = setup();
    zoom.blur();
    const more = arrive();
    expect(document.activeElement).toBe(more);
  });

  // A panel opened over the view while the tray's code was on its way: focus went back
  // to the panel's toggle, which the panel covers, and so to the page (WCAG 2.4.3).
  it("leaves focus put elsewhere while the tray's code was on its way", () => {
    const { elsewhere, arrive } = setup();
    elsewhere.focus();
    arrive();
    expect(document.activeElement).toBe(elsewhere);
  });
});
