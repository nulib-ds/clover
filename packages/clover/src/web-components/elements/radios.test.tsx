import React, { useState } from "react";
import { createRoot } from "react-dom/client";

import { chooseByArrow } from "../../ui/radioKeys";
import { radioPick } from "../../ui/radioPick";

/*
 * Under Preact, as the elements are drawn, where two things differ from React. Its
 * handlers are on the radio itself, never delegated, so the keys and the click are heard
 * there as a browser sends them. And React puts a radio's check back where its `checked`
 * says once a click has moved it, while Preact does not until the radio is drawn again:
 * where a pick changes nothing the host holds (a georeferenced image's, which opens a map;
 * an entry picked twice), `radioPick` puts the check back itself, or the browser's check
 * would stay on the one pressed, and the one the view is on would read as not.
 */
function group() {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onMove = vi.fn();
  const onPick = vi.fn();
  // What listens around a list, as a template does for a choice made in it.
  const onClick = vi.fn();
  root.render(
    <fieldset onClick={onClick}>
      <legend>Annotations</legend>
      <label>
        <input
          type="radio"
          name="annotations"
          {...radioPick({
            checked: true,
            onMove: () => onMove("Lake Michigan"),
            onPick: () => onPick("Lake Michigan"),
          })}
        />
        Lake Michigan
      </label>
      <label>
        <input
          type="radio"
          name="annotations"
          {...radioPick({
            checked: false,
            onMove: () => onMove("Sheet 17"),
            onPick: () => onPick("Sheet 17"),
          })}
        />
        Sheet 17
      </label>
    </fieldset>,
  );
  const [lake, sheet] = host.querySelectorAll("input");
  return {
    lake,
    sheet,
    onMove,
    onPick,
    onClick,
    done() {
      root.unmount();
      host.remove();
    },
  };
}

/** A key pressed on a radio, as a browser sends it: whether it was left to the browser. */
const key = (radio: HTMLInputElement, name: string, type = "keydown") =>
  radio.dispatchEvent(
    new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true }),
  );

it("moves on an arrow key: focus to the next, its move made once, nothing picked or checked", () => {
  const { lake, sheet, onMove, onPick, onClick, done } = group();
  lake.focus();
  // Taken from the browser, whose own move would check the radio reached, with a click.
  expect(key(lake, "ArrowDown")).toBe(false);
  expect(document.activeElement).toBe(sheet);
  expect(onMove).toHaveBeenCalledTimes(1);
  expect(onMove).toHaveBeenCalledWith("Sheet 17");
  // Focus that comes by Tab or a press is no move.
  lake.focus();
  expect(onMove).toHaveBeenCalledTimes(1);
  // At the end, it stays.
  sheet.focus();
  expect(key(sheet, "ArrowDown")).toBe(false);
  expect(document.activeElement).toBe(sheet);
  expect(onMove).toHaveBeenCalledTimes(1);
  // No click, so nothing around the list takes a move for a choice; the check the host's.
  expect(onPick).not.toHaveBeenCalled();
  expect(onClick).not.toHaveBeenCalled();
  expect(lake.checked).toBe(true);
  expect(sheet.checked).toBe(false);
  done();
});

it("leaves the group on Tab: for that one key the other is no stop", () => {
  const { lake, sheet, onMove, done } = group();
  sheet.focus();
  // The browser's to make, never taken.
  expect(key(sheet, "Tab")).toBe(true);
  expect(sheet.tabIndex).toBe(0);
  expect(lake.tabIndex).toBe(-1);
  sheet.blur();
  expect(lake.hasAttribute("tabindex")).toBe(false);
  expect(onMove).not.toHaveBeenCalled();
  done();
});

it("picks on a press, and puts the check back where the host has it", () => {
  const { lake, sheet, onPick, onClick, done } = group();
  // The browser checks the radio pressed; this pick changes nothing the host holds.
  sheet.click();
  expect(onPick).toHaveBeenCalledTimes(1);
  expect(onPick).toHaveBeenCalledWith("Sheet 17");
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(lake.checked).toBe(true);
  expect(sheet.checked).toBe(false);
  // The one checked already: a click with no change, and a pick all the same.
  lake.click();
  expect(onPick).toHaveBeenLastCalledWith("Lake Michigan");
  expect(lake.checked).toBe(true);
  done();
});

it("picks on Space and on Enter, each sent as a click, once", () => {
  const { lake, sheet, onMove, onPick, onClick, done } = group();
  expect(key(sheet, " ")).toBe(false);
  // Space's own click, as the key is let go, is taken: the pick is made.
  expect(key(sheet, " ", "keyup")).toBe(false);
  expect(onPick).toHaveBeenCalledTimes(1);
  expect(onPick).toHaveBeenLastCalledWith("Sheet 17");
  // The one checked, which a browser sends no click for.
  expect(key(lake, "Enter")).toBe(false);
  expect(onPick).toHaveBeenCalledTimes(2);
  expect(onPick).toHaveBeenLastCalledWith("Lake Michigan");
  // Heard around the list as a press is, and the check still the host's.
  expect(onClick).toHaveBeenCalledTimes(2);
  expect(onMove).not.toHaveBeenCalled();
  expect(lake.checked).toBe(true);
  expect(sheet.checked).toBe(false);
  done();
});

/** A choice with nowhere to go, a Choice's images say: what is chosen, the host's. */
function Views({ onChoose }: { onChoose: (view: string) => void }) {
  const [chosen, setChosen] = useState("Natural light");
  return (
    <fieldset>
      <legend>Views</legend>
      {["Natural light", "X-ray"].map((view) => (
        <label key={view}>
          <input
            type="radio"
            name="views"
            checked={view === chosen}
            onChange={() => {
              setChosen(view);
              onChoose(view);
            }}
            onKeyDown={chooseByArrow}
          />
          {view}
        </label>
      ))}
    </fieldset>
  );
}

it("chooses what an arrow key reaches, once, and goes around", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onChoose = vi.fn();
  root.render(<Views onChoose={onChoose} />);
  const [light, xray] = host.querySelectorAll("input");
  /** Drawn again with what the host holds now, where a click alone would leave it. */
  const drawn = () => new Promise((resolve) => setTimeout(resolve));
  light.focus();
  const focus = vi.spyOn(xray, "focus");
  expect(key(light, "ArrowDown")).toBe(false);
  await drawn();
  // Asked to show, as WebKit shows no focus its own arrow keys move (WCAG 2.4.7).
  expect(focus).toHaveBeenCalledWith({ focusVisible: true });
  expect(document.activeElement).toBe(xray);
  expect(xray.checked).toBe(true);
  expect(onChoose.mock.calls).toEqual([["X-ray"]]);
  key(xray, "ArrowDown");
  await drawn();
  expect(document.activeElement).toBe(light);
  expect(light.checked).toBe(true);
  expect(onChoose.mock.calls).toEqual([["X-ray"], ["Natural light"]]);
  root.unmount();
  host.remove();
});
