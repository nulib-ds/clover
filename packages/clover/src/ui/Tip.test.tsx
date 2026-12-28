import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

import { initCloverI18n } from "../i18n";
import Button from "./Button";
import { scrollTip } from "../components/Canvas/Annotations";
import { SHORTCUTS, Tip, forwardShortcut } from "./Tip";

// Unmounted first, so English coming back changes no Tip outside `act`.
afterEach(() => {
  cleanup();
  return initCloverI18n({ lng: "en" });
});

describe("Tip", () => {
  it("says what the control's accessible name says, and its key", () => {
    initCloverI18n({ lng: "en" });
    render(
      <Button id="zoomIn-1" label="Zoom in" shortcut={SHORTCUTS.zoomIn}>
        <path d="" />
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Zoom in" });
    expect(button).toHaveAttribute("aria-keyshortcuts", "Plus");
    const tip = button.querySelector(".clover-tip")!;
    expect(tip).toHaveTextContent("Zoom in (+)");
    // Placed by its button, in a browser that reads no `:has()` too (`Tip.css`).
    expect(button).toHaveAttribute("data-clover-tip");
    // The button carries the name; the popover is not read a second time.
    expect(tip).toHaveAttribute("aria-hidden", "true");
    // No SVG <title>, which browsers would show as a tooltip of their own.
    expect(button.querySelector("title")).toBeNull();
  });

  it("takes its format from the language's strings", () => {
    void initCloverI18n({
      resources: {
        xx: { clover: { controlShortcut: "{{shortcut}} : {{label}}" } },
      },
    }).chooseInterfaceLanguage("xx");
    render(<Tip label="Muet" shortcut={SHORTCUTS.mute} />);
    expect(screen.getByText("M : Muet")).toBeInTheDocument();
  });

  it("shows the name alone for a control with no key", () => {
    render(<Tip label="Close" />);
    expect(screen.getByText("Close")).toHaveClass("clover-tip");
  });

  it("hides on Escape until focus leaves (WCAG 1.4.13)", () => {
    render(
      <Button id="reset-1" label="Reset" shortcut={SHORTCUTS.reset}>
        <path d="" />
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Reset" });
    button.focus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(button).toHaveAttribute("data-tip-hidden");
    fireEvent.focusOut(button);
    expect(button).not.toHaveAttribute("data-tip-hidden");
  });

  it("takes the Escape that puts it away, and lets the next one pass to what holds it", () => {
    render(
      <Button id="reset-1" label="Reset" shortcut={SHORTCUTS.reset}>
        <path d="" />
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Reset" });
    // Shown, as keyboard focus shows it.
    const shown = vi
      .spyOn(Element.prototype, "matches")
      .mockImplementation(function (this: Element, selector: string) {
        return this === button && selector.includes(":focus-visible");
      });
    button.focus();
    const first = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(first);
    expect(first.defaultPrevented).toBe(true);
    // Put away now: a popup around the control closes on the next.
    const second = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(second);
    expect(second.defaultPrevented).toBe(false);
    shown.mockRestore();
  });

  it("lets Escape close what its control opened first", () => {
    render(
      <button type="button" aria-expanded="true" aria-label="Captions">
        <Tip label="Captions" />
      </button>,
    );
    const button = screen.getByRole("button", { name: "Captions" });
    const shown = vi
      .spyOn(Element.prototype, "matches")
      .mockImplementation(function (this: Element, selector: string) {
        return this === button && selector.includes(":focus-visible");
      });
    button.focus();
    const escape = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);
    shown.mockRestore();
  });

  it("lets Escape pass when its popover is not in sight", () => {
    render(
      <Button id="reset-1" label="Reset" shortcut={SHORTCUTS.reset}>
        <path d="" />
      </Button>,
    );
    // Focused by a press, not the keyboard, and not hovered: the popover does not show.
    const button = screen.getByRole("button", { name: "Reset" });
    // As the stylesheet leaves it.
    button.querySelector<HTMLElement>(".clover-tip")!.style.visibility =
      "hidden";
    const unseen = vi
      .spyOn(Element.prototype, "matches")
      .mockImplementation(function (this: Element, selector: string) {
        return this !== button && selector === "input";
      });
    button.focus();
    const escape = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);
    unseen.mockRestore();
  });

  it("is held by a radio's label, and Escape hides it while the radio has focus", () => {
    render(
      <label>
        <input type="radio" name="language" />
        <span>IT</span>
        <Tip label="Sottotitoli in formato WebVTT" lang="it" />
      </label>,
    );
    const radio = screen.getByRole("radio");
    const label = radio.parentElement!;
    expect(label.querySelector(".clover-tip")).toHaveAttribute("lang", "it");
    radio.focus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(label).toHaveAttribute("data-tip-hidden");
    // Back once focus leaves the radio, and so the label.
    fireEvent.focusOut(radio);
    expect(label).not.toHaveAttribute("data-tip-hidden");
  });

  it("stays hidden as the pointer leaves, and shows when it comes back", () => {
    render(
      <Button id="reset-1" label="Reset" shortcut={SHORTCUTS.reset}>
        <path d="" />
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Reset" });
    button.focus();
    fireEvent.keyDown(document, { key: "Escape" });
    // Hidden from under a pointer resting on it, it is the pointer leaving.
    fireEvent.pointerLeave(button);
    expect(button).toHaveAttribute("data-tip-hidden");
    fireEvent.pointerEnter(button);
    expect(button).not.toHaveAttribute("data-tip-hidden");
  });
});

/*
 * WCAG 1.4.10 and 1.4.12: a popover widened by text spacing, zoom or a longer language
 * stays inside what clips it. JSDOM lays nothing out, so each box is given as a browser
 * would measure it; `e2e/specs/tips.spec.ts` measures the real thing.
 */
describe("Tip, longer than its room (WCAG 1.4.10)", () => {
  /** A hotspot's Tip: 400px of text in 100px, scrolled `top` down. */
  function longTip(top = 0) {
    render(
      <button
        type="button"
        aria-label="A long annotation"
        onKeyDown={scrollTip}
      >
        <Tip label="A long annotation" scrolls />
      </button>,
    );
    const button = screen.getByRole("button", { name: "A long annotation" });
    const tip = button.querySelector<HTMLElement>(".clover-tip")!;
    Object.defineProperty(tip, "scrollHeight", { value: 400 });
    Object.defineProperty(tip, "clientHeight", { value: 100 });
    tip.scrollTop = top;
    tip.scrollBy = vi.fn();
    return { button, tip };
  }

  it("never takes focus: a press on it focuses its control", () => {
    const { button, tip } = longTip();
    expect(tip).toHaveAttribute("tabindex", "-1");
    expect(tip).toHaveAttribute("aria-hidden", "true");
    const pressed = fireEvent.mouseDown(tip);
    expect(pressed).toBe(false);
    expect(button).toHaveFocus();
  });

  it("scrolls by the keys that scroll a box, from its control", () => {
    const { button, tip } = longTip();
    expect(fireEvent.keyDown(button, { key: "ArrowDown" })).toBe(false);
    expect(tip.scrollBy).toHaveBeenLastCalledWith({ top: 32 });
    fireEvent.keyDown(button, { key: "PageDown" });
    expect(tip.scrollBy).toHaveBeenLastCalledWith({ top: 68 });
    fireEvent.keyDown(button, { key: "End" });
    expect(tip.scrollBy).toHaveBeenLastCalledWith({ top: 400 });
  });

  it("leaves a key alone where there is no more to scroll that way", () => {
    const { button, tip } = longTip(0);
    // At the top: up and Home go on to whatever else hears them.
    expect(fireEvent.keyDown(button, { key: "ArrowUp" })).toBe(true);
    expect(fireEvent.keyDown(button, { key: "Home" })).toBe(true);
    expect(fireEvent.keyDown(button, { key: "Enter" })).toBe(true);
    expect(tip.scrollBy).not.toHaveBeenCalled();
  });

  it("is an ordinary popover where it is not asked to scroll", () => {
    render(<Tip label="Zoom in" />);
    const tip = document.querySelector(".clover-tip")!;
    expect(tip).not.toHaveAttribute("tabindex");
  });
});

describe("Tip, kept inside what clips it", () => {
  function box(element: Element, left: () => number, width: () => number) {
    vi.spyOn(element, "getBoundingClientRect").mockImplementation(() => {
      const x = left();
      const w = width();
      return {
        x,
        y: 0,
        left: x,
        right: x + w,
        width: w,
        top: 0,
        bottom: 20,
        height: 20,
        toJSON: () => ({}),
      } as DOMRect;
    });
  }

  /** A 300px Body that hides its overflow, a control in it at `at`, and its Tip. */
  function inBody(at: number, label = "Reset zoom") {
    const view = render(
      <div data-testid="body-box" style={{ overflow: "hidden" }}>
        <button type="button" aria-label={label}>
          <Tip label={label} />
        </button>
      </div>,
    );
    const element = screen.getByTestId("body-box");
    Object.defineProperty(element, "clientWidth", { value: 300 });
    box(
      element,
      () => 0,
      () => 300,
    );
    const button = screen.getByRole("button");
    box(
      button,
      () => at,
      () => 36,
    );
    const tip = button.querySelector<HTMLElement>(".clover-tip")!;
    // Its inline padding, `xs`, is the room it keeps from the edge.
    tip.style.paddingLeft = "6px";
    return { ...view, button, tip };
  }

  const room = (tip: HTMLElement) =>
    tip.style.getPropertyValue("--clover-tip-room");
  const shift = (tip: HTMLElement) =>
    tip.style.getPropertyValue("--clover-tip-shift");

  it("moves in from the Body's edge when the pointer comes to its control", () => {
    const { button, tip } = inBody(270);
    // Centered on the control, 133px wide: 20px past the Body's end.
    box(
      tip,
      () => 288 - 133 / 2 + (parseFloat(shift(tip)) || 0),
      () => 133,
    );
    fireEvent.mouseEnter(button);
    expect(shift(tip)).toBe(`${294 - (288 + 133 / 2)}px`);
    expect(room(tip)).toBe("");
  });

  it("moves in from the start when focus comes to its control", () => {
    const { button, tip } = inBody(4);
    box(
      tip,
      () => 22 - 40 + (parseFloat(shift(tip)) || 0),
      () => 80,
    );
    fireEvent.focus(button);
    expect(shift(tip)).toBe("24px");
  });

  it("stays where its family puts it when it fits", () => {
    const { button, tip } = inBody(120);
    box(
      tip,
      () => 98,
      () => 80,
    );
    fireEvent.mouseEnter(button);
    expect(shift(tip)).toBe("");
    expect(room(tip)).toBe("");
  });

  it("wraps to the room beside its control, where it sits beside it", () => {
    const { button, tip } = inBody(250);
    // Beside the control, as at a split's handle: ending 6px before it.
    box(
      tip,
      () => 244 - (parseFloat(room(tip)) || 260),
      () => parseFloat(room(tip)) || 260,
    );
    fireEvent.mouseEnter(button);
    expect(room(tip)).toBe("238px");
    expect(shift(tip)).toBe("");
  });

  it("wraps to the Body's width, less its clearance, when wider than the Body", () => {
    const { button, tip } = inBody(132);
    box(
      tip,
      () => 150 - (parseFloat(room(tip)) || 400) / 2,
      () => parseFloat(room(tip)) || 400,
    );
    fireEvent.mouseEnter(button);
    expect(room(tip)).toBe("288px");
    expect(shift(tip)).toBe("");
  });

  it("moves in where what holds it is active, under a finger, which hovers nothing", () => {
    const { tip, rerender } = inBody(270);
    box(
      tip,
      () => 288 - 133 / 2 + (parseFloat(shift(tip)) || 0),
      () => 133,
    );
    const say = (label: string, isActive: boolean) =>
      rerender(
        <div data-testid="body-box" style={{ overflow: "hidden" }}>
          <button type="button" aria-label="Reset zoom" data-active={isActive}>
            <Tip label={label} />
          </button>
        </div>,
      );
    say("1 / 5", false);
    expect(shift(tip)).toBe("");
    say("2 / 5", true);
    expect(shift(tip)).toBe(`${294 - (288 + 133 / 2)}px`);
  });

  it("measures afresh each time it shows", () => {
    const { button, tip } = inBody(270);
    let width = 133;
    box(
      tip,
      () => 288 - width / 2 + (parseFloat(shift(tip)) || 0),
      () => width,
    );
    fireEvent.mouseEnter(button);
    expect(shift(tip)).not.toBe("");
    width = 10;
    fireEvent.mouseEnter(button);
    expect(shift(tip)).toBe("");
  });
});

describe("forwardShortcut", () => {
  function Figure() {
    const viewport = React.useRef<HTMLDivElement>(null);
    return (
      <figure onKeyDown={(event) => forwardShortcut(event, viewport.current)}>
        <button type="button">Zoom in</button>
        <input aria-label="Volume" />
        <div ref={viewport} data-testid="viewport" tabIndex={0} />
      </figure>
    );
  }

  it("sends a Canvas key pressed on one of its controls to the viewport", () => {
    render(<Figure />);
    const keys: string[] = [];
    screen
      .getByTestId("viewport")
      .addEventListener("keydown", (event) => keys.push(event.key));
    const button = screen.getByRole("button", { name: "Zoom in" });
    fireEvent.keyDown(button, { key: "+" });
    fireEvent.keyDown(button, { key: "R", shiftKey: true });
    // A key the control uses itself, and one typed into a field, are left alone.
    fireEvent.keyDown(button, { key: " " });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Volume" }), {
      key: "m",
    });
    expect(keys).toEqual(["+", "R"]);
  });

  /*
   * A hotspot on the picture is a radio, an `input` that takes no letters: the Canvas's
   * keys work from it, as they did from the button it was (WCAG 2.1.1). Another `input`
   * in the viewport, or a radio in a menu over the Canvas, is left alone.
   */
  it("sends a Canvas key pressed on a hotspot's radio, and on no other input", () => {
    function Picture() {
      const viewport = React.useRef<HTMLDivElement>(null);
      return (
        <figure onKeyDown={(event) => forwardShortcut(event, viewport.current)}>
          <label>
            <input type="radio" name="menu" aria-label="In the menu" />
          </label>
          <div ref={viewport} data-testid="viewport" tabIndex={0}>
            <div className="clover-canvas-overlays">
              <label>
                <input type="radio" name="hotspots" aria-label="Moskau" />
              </label>
            </div>
          </div>
        </figure>
      );
    }
    render(<Picture />);
    // Its own, as the viewport takes them: one from inside it is not (a hotspot's).
    const keys: string[] = [];
    screen.getByTestId("viewport").addEventListener("keydown", (event) => {
      if (event.target === event.currentTarget) keys.push(event.key);
    });
    const hotspot = screen.getByRole("radio", { name: "Moskau" });
    fireEvent.keyDown(hotspot, { key: "+" });
    fireEvent.keyDown(hotspot, { key: "m" });
    // Its own keys stay its own: the arrows move through its group, Space picks.
    fireEvent.keyDown(hotspot, { key: "ArrowDown" });
    fireEvent.keyDown(hotspot, { key: " " });
    fireEvent.keyDown(screen.getByRole("radio", { name: "In the menu" }), {
      key: "+",
    });
    // Each once: the one sent on, which the viewport hears as its own.
    expect(keys).toEqual(["+", "m"]);
  });
});
