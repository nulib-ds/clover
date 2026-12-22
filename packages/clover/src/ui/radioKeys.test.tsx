import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import React, { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { chooseByArrow } from "./radioKeys";

const NAMES = ["Natural light", "X-ray", "Infrared"];

/** A choice as a host holds one: each radio checked by its state. */
function Choice({
  disabled = "",
  direction = "ltr",
  onChoose,
}: {
  disabled?: string;
  direction?: "ltr" | "rtl";
  onChoose: (name: string) => void;
}) {
  const [chosen, setChosen] = useState(NAMES[0]);
  return (
    <fieldset>
      <legend>Views</legend>
      {NAMES.map((name) => (
        <label key={name}>
          <input
            type="radio"
            name="views"
            checked={name === chosen}
            disabled={name === disabled}
            style={{ direction }}
            onChange={() => {
              setChosen(name);
              onChoose(name);
            }}
            onKeyDown={chooseByArrow}
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}

function group(props: { disabled?: string; direction?: "ltr" | "rtl" } = {}) {
  const onChoose = vi.fn();
  render(<Choice {...props} onChoose={onChoose} />);
  const radio = (name: string) => screen.getByRole("radio", { name });
  /** An arrow key pressed on one, and the one it reaches: in focus, and chosen. */
  const goes = (from: string, key: string, to: string) => {
    radio(from).focus();
    // Taken: the browser's own move would show no focus in WebKit.
    expect(fireEvent.keyDown(radio(from), { key })).toBe(false);
    expect(radio(to)).toHaveFocus();
    expect(radio(to)).toBeChecked();
    expect(onChoose).toHaveBeenLastCalledWith(to);
  };
  return { onChoose, radio, goes };
}

describe("chooseByArrow", () => {
  it("checks what an arrow key reaches, once each, and takes the focus there", () => {
    const { onChoose, goes } = group();
    goes("Natural light", "ArrowDown", "X-ray");
    goes("X-ray", "ArrowRight", "Infrared");
    goes("Infrared", "ArrowUp", "X-ray");
    goes("X-ray", "ArrowLeft", "Natural light");
    expect(onChoose).toHaveBeenCalledTimes(4);
  });

  it("goes around from either end to the other", () => {
    const { goes } = group();
    goes("Natural light", "ArrowUp", "Infrared");
    goes("Infrared", "ArrowDown", "Natural light");
  });

  it("asks for the focus it moves to show (WCAG 2.4.7)", () => {
    const { radio } = group();
    const focus = vi.spyOn(radio("X-ray"), "focus");
    fireEvent.keyDown(radio("Natural light"), { key: "ArrowDown" });
    expect(focus).toHaveBeenCalledWith({ focusVisible: true });
  });

  it("passes over one that cannot be chosen", () => {
    const { goes } = group({ disabled: "X-ray" });
    goes("Natural light", "ArrowDown", "Infrared");
  });

  it("goes on with Left where the line runs right to left", () => {
    const { goes } = group({ direction: "rtl" });
    goes("Natural light", "ArrowLeft", "X-ray");
    goes("X-ray", "ArrowRight", "Natural light");
    goes("Natural light", "ArrowDown", "X-ray");
  });

  it("leaves every other key, and one pressed with Alt, Control or Command, alone", () => {
    const { onChoose, radio } = group();
    radio("Natural light").focus();
    for (const init of [
      { key: "Tab" },
      { key: " " },
      { key: "Enter" },
      { key: "Escape" },
      { key: "ArrowDown", altKey: true },
      { key: "ArrowDown", ctrlKey: true },
      { key: "ArrowLeft", metaKey: true },
    ])
      expect(fireEvent.keyDown(radio("Natural light"), init)).toBe(true);
    expect(radio("Natural light")).toHaveFocus();
    expect(onChoose).not.toHaveBeenCalled();
  });

  // As the browser groups them: by name, among the radios of one form, or of none.
  it("keeps to its own group where another form, or another field, has its name", () => {
    const onChoose = vi.fn();
    render(
      <>
        <input type="hidden" name="views" />
        <form aria-label="Recto">
          <input type="hidden" name="views" />
          <Choice onChoose={onChoose} />
        </form>
        <form aria-label="Verso">
          <Choice onChoose={onChoose} />
        </form>
      </>,
    );
    const radio = (form: string, name: string) =>
      within(screen.getByRole("form", { name: form })).getByRole("radio", {
        name,
      });
    fireEvent.keyDown(radio("Recto", "Natural light"), { key: "ArrowUp" });
    expect(radio("Recto", "Infrared")).toHaveFocus();
    expect(radio("Recto", "Infrared")).toBeChecked();
    fireEvent.keyDown(radio("Recto", "Infrared"), { key: "ArrowDown" });
    expect(radio("Recto", "Natural light")).toHaveFocus();
    expect(radio("Verso", "Natural light")).toBeChecked();
    expect(onChoose.mock.calls).toEqual([["Infrared"], ["Natural light"]]);
  });

  // As a page of web components may keep one: a query of the document finds none there.
  it("finds its group in a shadow root", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = host.attachShadow({ mode: "open" });
    const inside = root.appendChild(document.createElement("div"));
    const onChoose = vi.fn();
    render(<Choice onChoose={onChoose} />, { container: inside });
    const [first] = root.querySelectorAll("input");
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(onChoose).toHaveBeenCalledWith("X-ray");
    host.remove();
  });
});

/*
 * Every radio Clover makes takes its arrow keys from `radioKeys`: through `radioPick`, for
 * one that leads somewhere, or as `chooseByArrow`, for one that chooses. One left to the
 * browser's own loses its focus ring in Safari.
 */
it("no radio's arrow keys are left to the browser", () => {
  const source = resolve(__dirname, "..");
  const left = (readdirSync(source, { recursive: true }) as string[])
    .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .filter((file) => {
      const text = readFileSync(resolve(source, file), "utf8");
      // An `input` of its own, not a selector for one.
      const radios = text.match(/(?<!\[)type="radio"/g)?.length ?? 0;
      const keys = text.match(
        /radioPick\(|=\{(Clover\.)?chooseByArrow\}|chooseByArrow\(/g,
      );
      return radios > (keys?.length ?? 0);
    });
  expect(left, "give each radioPick, or chooseByArrow").toEqual([]);
});
