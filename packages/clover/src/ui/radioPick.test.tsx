import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";

import { pointedAt, radioPick } from "./radioPick";
import { arrowTo } from "./testing/radios";

function group({ disabled = "", direction = "ltr" } = {}) {
  const onMove = vi.fn();
  const onPick = vi.fn();
  const onClick = vi.fn();
  render(
    // What listens around a list, as a template does for a choice made in it.
    <fieldset onClick={onClick}>
      <legend>Chapters</legend>
      {["Arrival", "Landing", "Fire"].map((name, index) => (
        <label key={name}>
          <input
            type="radio"
            name="chapters"
            disabled={name === disabled}
            style={{ direction: direction as "ltr" | "rtl" }}
            {...radioPick({
              checked: index === 0,
              onMove: () => onMove(name),
              onPick: () => onPick(name),
            })}
          />
          {name}
        </label>
      ))}
    </fieldset>,
  );
  const radio = (name: string) => screen.getByRole("radio", { name });
  return { onMove, onPick, onClick, radio };
}

describe("radioPick", () => {
  it("moves on an arrow key: focus to the next, its move made once, nothing picked", () => {
    const { onMove, onPick, onClick, radio } = group();
    // Taken: the browser's own move would check the radio reached, with a click.
    expect(fireEvent.keyDown(radio("Arrival"), { key: "ArrowDown" })).toBe(
      false,
    );
    expect(radio("Landing")).toHaveFocus();
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledWith("Landing");
    expect(fireEvent.keyDown(radio("Landing"), { key: "ArrowUp" })).toBe(false);
    expect(radio("Arrival")).toHaveFocus();
    expect(onMove).toHaveBeenLastCalledWith("Arrival");
    // Left and Right too, as a radio group's are.
    fireEvent.keyDown(radio("Arrival"), { key: "ArrowRight" });
    expect(radio("Landing")).toHaveFocus();
    fireEvent.keyDown(radio("Landing"), { key: "ArrowLeft" });
    expect(radio("Arrival")).toHaveFocus();
    // No click, so nothing around the list takes a move for a choice.
    expect(onPick).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
    // The check stays the host's: the one it holds, not the one reached.
    expect(radio("Arrival")).toBeChecked();
  });

  it("stops at either end, in every browser alike", () => {
    const { onMove, radio } = group();
    fireEvent.keyDown(radio("Fire"), { key: "ArrowDown" });
    fireEvent.keyDown(radio("Arrival"), { key: "ArrowUp" });
    expect(onMove).not.toHaveBeenCalled();
  });

  // Alt and Left goes back a page, Control or Command and an arrow are the system's.
  it("leaves a key pressed with Alt, Control or Command to the browser", () => {
    const { onMove, onPick, radio } = group();
    radio("Arrival").focus();
    // Not taken: the browser's own, or the page's.
    for (const modifier of ["altKey", "ctrlKey", "metaKey"])
      for (const key of ["ArrowDown", "ArrowRight", "Enter", " "])
        expect(
          fireEvent.keyDown(radio("Arrival"), { key, [modifier]: true }),
        ).toBe(true);
    expect(radio("Arrival")).toHaveFocus();
    expect(onMove).not.toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
  });

  /*
   * One tab stop, whichever of the group has the focus: a browser's own Tab goes on to
   * another of them once the group has been drawn again under the focus. Where it goes is
   * the browser's own, so `e2e/specs/radios.spec.ts` presses it.
   */
  it("leaves the group on Tab: for that one key the others are no stops", () => {
    const { onMove, radio } = group();
    const names = ["Arrival", "Landing", "Fire"];
    const stops = () => names.filter((name) => radio(name).tabIndex >= 0);
    for (const modifier of [{}, { shiftKey: true }, { altKey: true }]) {
      radio("Landing").focus();
      // Never taken: the browser moves the focus.
      expect(
        fireEvent.keyDown(radio("Landing"), { key: "Tab", ...modifier }),
      ).toBe(true);
      expect(stops()).toEqual(["Landing"]);
      // Gone, each is what the browser has it be again.
      radio("Landing").blur();
      expect(stops()).toEqual(names);
    }
    // Nowhere to go, so the focus stays: as the key is let go.
    radio("Fire").focus();
    fireEvent.keyDown(radio("Fire"), { key: "Tab" });
    expect(stops()).toEqual(["Fire"]);
    fireEvent.keyUp(radio("Fire"), { key: "Tab" });
    expect(stops()).toEqual(names);
    for (const name of names)
      expect(radio(name)).not.toHaveAttribute("tabindex");
    expect(onMove).not.toHaveBeenCalled();
  });

  // A page's focus trap hears the key first, on its way down, and moves the focus itself.
  it("leaves every stop as it is where the page has taken Tab already", () => {
    const { radio } = group();
    const close = document.body.appendChild(document.createElement("button"));
    const trap = (event: KeyboardEvent) => {
      event.preventDefault();
      close.focus();
    };
    document.addEventListener("keydown", trap, true);
    radio("Fire").focus();
    fireEvent.keyDown(radio("Fire"), { key: "Tab" });
    document.removeEventListener("keydown", trap, true);
    expect(close).toHaveFocus();
    for (const name of ["Arrival", "Landing", "Fire"])
      expect(radio(name)).not.toHaveAttribute("tabindex");
    close.remove();
  });

  it("passes over a radio a key may not land on", () => {
    const { onMove, radio } = group({ disabled: "Landing" });
    fireEvent.keyDown(radio("Arrival"), { key: "ArrowDown" });
    expect(radio("Fire")).toHaveFocus();
    expect(onMove).toHaveBeenCalledWith("Fire");
  });

  it("goes on with Left where the line runs right to left", () => {
    const { radio } = group({ direction: "rtl" });
    fireEvent.keyDown(radio("Arrival"), { key: "ArrowLeft" });
    expect(radio("Landing")).toHaveFocus();
    fireEvent.keyDown(radio("Landing"), { key: "ArrowRight" });
    expect(radio("Arrival")).toHaveFocus();
    // Up and Down are the list's own, whichever way a line runs.
    fireEvent.keyDown(radio("Arrival"), { key: "ArrowDown" });
    expect(radio("Landing")).toHaveFocus();
  });

  it("picks on a press, the one checked too", () => {
    const { onMove, onPick, radio } = group();
    fireEvent.click(radio("Fire"));
    expect(onPick).toHaveBeenLastCalledWith("Fire");
    // The one checked sends a click and no change: picked again all the same.
    fireEvent.click(radio("Arrival"));
    expect(onPick).toHaveBeenLastCalledWith("Arrival");
    expect(onPick).toHaveBeenCalledTimes(2);
    expect(onMove).not.toHaveBeenCalled();
  });

  /*
   * By the key itself, sent as the click a press sends, so what listens around the list
   * hears it: a browser sends none for Space on the one checked already (where an arrow
   * key's move has just left it), and none at all for Enter.
   */
  it("picks on Space and on Enter, each a click, once, the one checked too", () => {
    const { onMove, onPick, onClick, radio } = group();
    expect(fireEvent.keyDown(radio("Landing"), { key: " " })).toBe(false);
    // Its own click, as the key is let go, is taken: the pick is made.
    expect(fireEvent.keyUp(radio("Landing"), { key: " " })).toBe(false);
    expect(onPick).toHaveBeenLastCalledWith("Landing");
    expect(fireEvent.keyDown(radio("Fire"), { key: "Enter" })).toBe(false);
    expect(onPick).toHaveBeenLastCalledWith("Fire");
    // The one checked, which a browser would send no click for.
    fireEvent.keyDown(radio("Arrival"), { key: " " });
    expect(onPick).toHaveBeenLastCalledWith("Arrival");
    expect(onPick).toHaveBeenCalledTimes(3);
    expect(onClick).toHaveBeenCalledTimes(3);
    // A key held picks once.
    fireEvent.keyDown(radio("Arrival"), { key: " ", repeat: true });
    expect(onPick).toHaveBeenCalledTimes(3);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("picks the one an arrow key just reached, on Space", () => {
    const { onMove, onPick, radio } = group();
    arrowTo(radio("Landing"));
    fireEvent.keyDown(radio("Landing"), { key: " " });
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith("Landing");
  });

  /*
   * A pick that changes nothing the host holds (one that opens a map, an entry picked
   * twice): the browser checks the radio pressed, and the check goes back where the host
   * has it, under Preact too, which puts no radio back by itself.
   */
  it("puts the check back where the host has it once a press has moved it", () => {
    const onPick = vi.fn();
    render(
      <fieldset>
        <legend>Annotations</legend>
        <label>
          <input
            type="radio"
            name="annotations"
            {...radioPick({ checked: true, onPick })}
          />
          Lake Michigan
        </label>
        <label>
          <input
            type="radio"
            name="annotations"
            {...radioPick({ checked: false, onPick })}
          />
          Sheet 17
        </label>
      </fieldset>,
    );
    const lake = screen.getByRole("radio", { name: "Lake Michigan" });
    const sheet = screen.getByRole("radio", { name: "Sheet 17" });
    fireEvent.click(sheet);
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(lake).toBeChecked();
    expect(sheet).not.toBeChecked();
  });
});

/*
 * What a row leads to is pointed at while the row is: under the pointer, or holding the
 * keyboard's focus (Mat, 2026-12-02: "keyboard focusing on annotation should be treated
 * like a hover"). One at a time, held here as a host holds it.
 */
describe("pointedAt", () => {
  function Rows() {
    const [held, setHeld] = React.useState<string | null>(null);
    return (
      <fieldset>
        <legend>Annotations</legend>
        {["Then", "Now"].map((name) => (
          <label
            key={name}
            {...pointedAt(held === name, (on) => setHeld(on ? name : null))}
          >
            <input
              type="radio"
              name="annotations"
              {...radioPick({ checked: false, onPick: () => {} })}
            />
            {name}
          </label>
        ))}
        <output>{held ?? "none"}</output>
      </fieldset>
    );
  }
  const rows = () => {
    render(<Rows />);
    const radio = (name: string) => screen.getByRole("radio", { name });
    return {
      radio,
      row: (name: string) => radio(name).closest("label")!,
      held: () => screen.getByRole("status").textContent,
    };
  };
  /** The pointer moves, off the rows, and comes to rest: no key is in use after it. */
  const pointerRestsAt = (clientX: number, clientY: number) => {
    fireEvent.mouseMove(document.body, { clientX: clientX - 9, clientY });
    fireEvent.mouseMove(document.body, { clientX, clientY });
  };

  it("is the row under the pointer, then the one in focus, each letting go of its own alone", () => {
    const { radio, row, held } = rows();
    pointerRestsAt(1, 1);
    fireEvent.mouseOver(row("Then"), { clientX: 10, clientY: 10 });
    expect(held()).toBe("Then");
    // Focus comes to another: the keyboard's takes over.
    fireEvent.focus(radio("Now"));
    expect(held()).toBe("Now");
    // The pointer goes from the first, which holds nothing now: the one in focus stays.
    fireEvent.mouseOut(row("Then"));
    expect(held()).toBe("Now");
    fireEvent.blur(radio("Now"));
    expect(held()).toBe("none");
  });

  /*
   * A list an arrow key scrolls brings one row after another under a pointer at rest,
   * and each says the pointer has entered it, where the pointer last was. Taken at their
   * word, they took the highlight from the row in focus.
   */
  it("takes only a pointer that moves, once a list's keys are in use", () => {
    const { radio, row, held } = rows();
    pointerRestsAt(40, 80);
    // An arrow key goes to the second row: the keys are in use.
    act(() => radio("Then").focus());
    fireEvent.keyDown(radio("Then"), { key: "ArrowDown" });
    expect(radio("Now")).toHaveFocus();
    expect(held()).toBe("Now");
    // The list moves under the pointer where it rests: the first row says it has been
    // entered, and WebKit says the pointer has moved, there. Nothing is pointed at anew.
    fireEvent.mouseOver(row("Then"), { clientX: 40, clientY: 80 });
    fireEvent.mouseMove(row("Then"), { clientX: 40, clientY: 80 });
    expect(held()).toBe("Now");
    // The pointer moves, within the row it had come to lie on: pointed at.
    fireEvent.mouseMove(row("Then"), { clientX: 44, clientY: 82 });
    expect(held()).toBe("Then");
    // No key since: it points wherever it goes, and wherever something comes under it.
    fireEvent.mouseOut(row("Then"));
    fireEvent.mouseOver(row("Now"), { clientX: 44, clientY: 82 });
    expect(held()).toBe("Now");
  });

  it("takes Tab's focus, which shows, for the keys in use; a press's, which does not, for none", () => {
    const { radio, row, held } = rows();
    pointerRestsAt(40, 80);
    // jsdom draws no focus: the radio that holds it shows it, as from the keyboard.
    const matches = Element.prototype.matches;
    const shows = vi
      .spyOn(Element.prototype, "matches")
      .mockImplementation(function (this: Element, selector: string) {
        return selector === ":focus-visible"
          ? this === document.activeElement
          : matches.call(this, selector);
      });
    act(() => radio("Now").focus());
    expect(held()).toBe("Now");
    fireEvent.mouseOver(row("Then"), { clientX: 40, clientY: 80 });
    expect(held()).toBe("Now");
    // A press's focus shows nothing: what comes under the pointer is pointed at, as ever.
    pointerRestsAt(41, 80);
    shows.mockImplementation(function (this: Element, selector: string) {
      return selector === ":focus-visible"
        ? false
        : matches.call(this, selector);
    });
    act(() => radio("Then").focus());
    expect(held()).toBe("Then");
    fireEvent.mouseOver(row("Now"), { clientX: 41, clientY: 80 });
    expect(held()).toBe("Now");
    vi.restoreAllMocks();
  });

  it("takes what the pointer enters for something come under it, while it is not known where the pointer is", async () => {
    vi.resetModules();
    const fresh = await import("./radioPick");
    // A key, and no move of the pointer since: the first thing to enter it only lies there.
    const say = vi.fn();
    render(
      <label {...fresh.pointedAt(false, say)}>
        <input
          type="radio"
          name="fresh"
          {...fresh.radioPick({ checked: false, onPick: () => {} })}
        />
        Fresh
      </label>,
    );
    fireEvent.keyDown(screen.getByRole("radio", { name: "Fresh" }), {
      key: "ArrowDown",
    });
    const row = screen.getByRole("radio", { name: "Fresh" }).closest("label")!;
    fireEvent.mouseOver(row, { clientX: 7, clientY: 7 });
    expect(say).not.toHaveBeenCalled();
    // It moves: pointed at.
    fireEvent.mouseMove(row, { clientX: 9, clientY: 7 });
    expect(say).toHaveBeenLastCalledWith(true);
  });
});
