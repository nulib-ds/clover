import { afterEach, describe, expect, it, vi } from "vitest";

import { sizeBox, sizeBoxes } from "./sizeBox";

/** A browser that has units for a container's size, or has none. */
const browser = (units: boolean) => {
  const observed: { run: () => void; stop: ReturnType<typeof vi.fn> }[] = [];
  vi.stubGlobal("CSS", { supports: () => units });
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(run: () => void) {
        observed.push({ run, stop: this.disconnect });
      }
    },
  );
  return observed;
};

const box = (width: number, height: number) =>
  Object.defineProperties(document.createElement("div"), {
    clientWidth: { value: width, configurable: true },
    clientHeight: { value: height, configurable: true },
  });

describe("sizeBox", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("leaves a box to its units where the browser has them", () => {
    const observed = browser(true);
    expect(sizeBox(box(600, 400))).toBeUndefined();
    expect(observed).toEqual([]);
  });

  it("writes a box's size on it where the browser has no units for it", () => {
    const [body, observed] = [box(600, 400), browser(false)];
    const stop = sizeBox(body);
    expect(body.style.getPropertyValue("--clover-box-width")).toBe("600px");
    expect(body.style.getPropertyValue("--clover-box-height")).toBe("400px");

    Object.defineProperty(body, "clientWidth", { value: 320 });
    observed[0].run();
    expect(body.style.getPropertyValue("--clover-box-width")).toBe("320px");

    stop?.();
    expect(observed[0].stop).toHaveBeenCalled();
  });

  it("writes it on the element around the box whose rule reads it", () => {
    browser(false);
    const [frame, items] = [box(600, 400), box(640, 480)];
    sizeBox(frame, items);
    expect(items.style.getPropertyValue("--clover-box-width")).toBe("600px");
    expect(frame.getAttribute("style")).toBeNull();
  });

  it("does nothing with no box, or no way to ask", () => {
    expect(sizeBox(null)).toBeUndefined();
    vi.stubGlobal("CSS", undefined);
    expect(sizeBox(box(600, 400))).toBeUndefined();
  });
});

describe("sizeBoxes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  /** One of the page's, as wide as it says. */
  const put = (className: string, width: number, into: Element) => {
    const element = box(width, 400);
    element.className = className;
    into.append(element);
    return element;
  };
  const width = (element: HTMLElement) =>
    element.style.getPropertyValue("--clover-box-width");

  it("sizes what is on the page and what comes to it, until it goes", async () => {
    const observed = browser(false);
    const observe = vi.spyOn(MutationObserver.prototype, "observe");
    const canvas = put("clover-canvas", 600, document.body);
    sizeBoxes();
    expect(width(canvas)).toBe("600px");

    const next = put("clover-canvas", 500, document.body);
    // The slider's rule is on what is around its frame.
    const items = put("clover-items", 480, document.body);
    const frame = put("clover-items-frame", 450, items);
    const map = put("clover-geomap", 320, document.body);
    const mapBox = put("", 300, map);
    canvas.remove();
    await vi.waitFor(() => expect(width(next)).toBe("500px"));
    expect([width(items), width(frame)]).toEqual(["450px", ""]);
    expect([width(map), width(mapBox)]).toEqual(["", "300px"]);
    expect(observed.map(({ stop }) => stop.mock.calls.length)).toEqual([
      1, 0, 0, 0,
    ]);

    // Asked for by every root of the page, and there once.
    observe.mockClear();
    sizeBoxes();
    expect(observe).not.toHaveBeenCalled();
    observe.mockRestore();
  });
});
