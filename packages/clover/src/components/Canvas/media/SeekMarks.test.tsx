import React from "react";
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SeekMarks, groupMarks } from "./SeekMarks";

const marks = [
  { id: "a", start: 7, label: "The studio introduces the recording" },
  { id: "b", start: 123, label: "Morrison's recording begins" },
  { id: "c", start: 181, label: "The airship bursts into flames", lang: "en" },
];

describe("SeekMarks", () => {
  it("names each point by its time and words, in time's place along the bar", () => {
    render(<SeekMarks marks={marks} duration={856} onSelect={vi.fn()} />);
    const toolbar = screen.getByRole("toolbar", { name: "Annotations" });
    const points = within(toolbar).getAllByRole("button");
    expect(points.map((point) => point.getAttribute("aria-label"))).toEqual([
      "0:07 The studio introduces the recording",
      "2:03 Morrison's recording begins",
      "3:01 The airship bursts into flames",
    ]);
    expect(points[2]).toHaveAttribute("lang", "en");
    expect(points[1].parentElement!.style.left).toContain(`${123 / 856}`);
  });

  it("is one stop for the keyboard, its arrows going from one to the next", () => {
    const onSelect = vi.fn();
    const onActivate = vi.fn();
    render(
      <SeekMarks
        marks={marks}
        duration={856}
        onSelect={onSelect}
        onActivate={onActivate}
      />,
    );
    const points = screen.getAllByRole("button");
    expect(points.map((point) => point.tabIndex)).toEqual([0, -1, -1]);
    act(() => points[0].focus());
    fireEvent.keyDown(points[0], { key: "ArrowRight" });
    expect(points[1]).toHaveFocus();
    expect(onActivate).toHaveBeenLastCalledWith("b");
    fireEvent.keyDown(points[1], { key: "End" });
    expect(points[2]).toHaveFocus();
    // No further than the last.
    fireEvent.keyDown(points[2], { key: "ArrowRight" });
    expect(points[2]).toHaveFocus();
    fireEvent.keyDown(points[2], { key: "Home" });
    expect(points[0]).toHaveFocus();
    fireEvent.keyDown(points[0], { key: "ArrowLeft" });
    expect(points[0]).toHaveFocus();
    // The stop is the last focused, so Tab comes back to it.
    fireEvent.keyDown(points[0], { key: "ArrowRight" });
    expect(points.map((point) => point.tabIndex)).toEqual([-1, 0, -1]);
    fireEvent.click(points[1]);
    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("starts the keyboard on the one picked, marked so", () => {
    render(
      <SeekMarks
        marks={marks}
        duration={856}
        selected="c"
        onSelect={vi.fn()}
      />,
    );
    const points = screen.getAllByRole("button");
    expect(points.map((point) => point.tabIndex)).toEqual([-1, -1, 0]);
    expect(points[2]).toHaveAttribute("data-active", "true");
    // Said as a picked hotspot says it.
    expect(points[2]).toHaveAttribute("aria-current", "true");
    expect(points[0]).not.toHaveAttribute("aria-current");
  });

  it("puts its popover away on Escape, and only it", () => {
    render(<SeekMarks marks={marks} duration={856} onSelect={vi.fn()} />);
    const [point] = screen.getAllByRole("button");
    const group = point.parentElement!;
    act(() => point.focus());
    // Taken: nothing around it closes too (a floating Panel, a dialog).
    expect(fireEvent.keyDown(point, { key: "Escape" })).toBe(false);
    expect(group).toHaveAttribute("data-tip-hidden");
    // Away now, the next Escape is for what is around it.
    expect(fireEvent.keyDown(point, { key: "Escape" })).toBe(true);
    // One already handled is left alone.
    fireEvent.focusIn(point);
    const handled = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    handled.preventDefault();
    point.dispatchEvent(handled);
    expect(group).not.toHaveAttribute("data-tip-hidden");
  });

  it("takes those whose points would overlap as one", () => {
    const near = [
      { id: "a", start: 12.62, label: "Hermann Göring" },
      { id: "b", start: 12.62, label: "Wilhelm Keitel" },
      { id: "c", start: 14, label: "Erich Raeder" },
      { id: "d", start: 85, label: "Hess is led out of the dock" },
    ];
    const ids = (groups: { id: string }[][]) =>
      groups.map((group) => group.map((mark) => mark.id).join(""));
    // 671 seconds along 800px: 1.4s is under 26px, 72s is not.
    expect(ids(groupMarks(near, 671, 800, 26))).toEqual(["abc", "d"]);
    // Unmeasured, only those that start together.
    expect(ids(groupMarks(near, 671, 0, 0))).toEqual(["ab", "c", "d"]);
  });

  it("pages through a group in its popover, each step picking the next", () => {
    const onSelect = vi.fn();
    const together = [
      { id: "a", start: 12, label: "Hermann Göring" },
      { id: "b", start: 12, label: "Wilhelm Keitel" },
      { id: "c", start: 12, label: "Erich Raeder" },
    ];
    const { rerender } = render(
      <SeekMarks marks={together} duration={671} onSelect={onSelect} />,
    );
    const toolbar = screen.getByRole("toolbar", { name: "Annotations" });
    const point = within(toolbar).getByRole("button", {
      name: "0:12 Hermann Göring 1 / 3",
    });
    // The point, then its popover's steps, Previous unavailable at the first.
    expect(
      within(toolbar).getByRole("button", { name: "Previous" }),
    ).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(within(toolbar).getByRole("button", { name: "Next" }));
    expect(onSelect).toHaveBeenLastCalledWith("b");
    rerender(
      <SeekMarks
        marks={together}
        duration={671}
        selected="b"
        onSelect={onSelect}
      />,
    );
    expect(point).toHaveAccessibleName("0:12 Wilhelm Keitel 2 / 3");
    expect(point.nextElementSibling).toHaveTextContent("0:12Wilhelm Keitel");
    fireEvent.click(point);
    expect(onSelect).toHaveBeenLastCalledWith("b");
  });

  // A length its file alone gives comes after the bar: the captions lay over the points.
  it("measures its bar, and keeps its room, as a length not known at first comes", () => {
    const width = vi.spyOn(Element.prototype, "clientWidth", "get");
    const target = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get");
    width.mockReturnValue(800);
    target.mockReturnValue(26);
    const near = [
      { id: "a", start: 12, label: "Hermann Göring" },
      { id: "b", start: 14, label: "Wilhelm Keitel" },
    ];
    const at = (duration: number) => (
      <div className="clover-canvas" data-testid="canvas">
        <SeekMarks marks={near} duration={duration} onSelect={vi.fn()} />
      </div>
    );
    const { rerender } = render(at(0));
    const canvas = screen.getByTestId("canvas");
    expect(canvas).not.toHaveAttribute("data-marks");
    rerender(at(671));
    expect(canvas).toHaveAttribute("data-marks");
    // Two seconds are under a target's width there: one point (WCAG 2.5.8).
    expect(
      screen.getByRole("button", { name: "0:12 Hermann Göring 1 / 2" }),
    ).toBeInTheDocument();
    rerender(at(0));
    expect(canvas).not.toHaveAttribute("data-marks");
    width.mockRestore();
    target.mockRestore();
  });

  // nulib-ds/clover#573: its words lay over the caption that says them.
  it("gives its time alone while its words are up as a caption, in one row with its steps", () => {
    const at = (captioned: string[]) => (
      <SeekMarks
        marks={[...marks, { id: "d", start: 181, label: "The crowd runs" }]}
        duration={856}
        captioned={captioned}
        onSelect={vi.fn()}
      />
    );
    const { rerender } = render(at([]));
    const [first, , several] = within(
      screen.getByRole("toolbar", { name: "Annotations" }),
    ).getAllByRole("button");
    const tip = (point: HTMLElement) => point.nextElementSibling!;
    expect(tip(first)).toHaveTextContent("0:07The studio introduces");
    expect(tip(several)).toHaveTextContent("3:01The airship bursts");
    expect(tip(several)).not.toHaveAttribute("data-row");

    rerender(at(["a", "c"]));
    expect(tip(first)).toHaveTextContent(/^0:07$/);
    // The steps where they were: the row as wide as the words made it, unseen.
    expect(tip(several)).toHaveAttribute("data-row");
    const words = within(tip(several) as HTMLElement);
    expect(words.getByText("The airship bursts into flames")).toHaveAttribute(
      "hidden",
    );
    expect(words.getByRole("button", { name: "Next" })).toBeInTheDocument();
    // Named by its words all the same.
    expect(first).toHaveAccessibleName(
      "0:07 The studio introduces the recording",
    );
    // The other of the two is no caption: its own words.
    fireEvent.click(words.getByRole("button", { name: "Next" }));
    expect(tip(several)).toHaveTextContent("3:01The crowd runs");
  });

  it("keeps the captions over its popover while the pointer or focus is on it", () => {
    render(
      <div className="clover-canvas" data-testid="canvas">
        <SeekMarks marks={marks} duration={856} onSelect={vi.fn()} />
      </div>,
    );
    const canvas = screen.getByTestId("canvas");
    const lifted = () =>
      canvas.style.getPropertyValue("--clover-transport-mark-top") !== "" &&
      canvas.hasAttribute("data-mark-shown");
    const settled = () =>
      canvas.style.getPropertyValue("--clover-transport-mark-top") === "" &&
      !canvas.hasAttribute("data-mark-shown");
    const [point] = screen.getAllByRole("button");
    const group = point.parentElement!;
    expect(settled()).toBe(true);
    fireEvent.pointerEnter(group);
    expect(lifted()).toBe(true);
    // Focus holds it as the pointer goes.
    act(() => point.focus());
    fireEvent.pointerLeave(group);
    expect(lifted()).toBe(true);
    fireEvent.keyDown(point, { key: "Escape" });
    expect(settled()).toBe(true);
    // Back with the pointer; and a finger, which shows no popover, moves nothing.
    fireEvent.pointerEnter(group);
    expect(lifted()).toBe(true);
    fireEvent.pointerLeave(group);
    expect(settled()).toBe(true);
    // jsdom has no `PointerEvent` to say which it is.
    const finger = createEvent.pointerEnter(group);
    Object.defineProperty(finger, "pointerType", { value: "touch" });
    fireEvent(group, finger);
    expect(settled()).toBe(true);
  });

  it("puts away a popover a press holds as the pointer comes to the bar, never the keyboard's", () => {
    const at = (onBar: boolean) => (
      <SeekMarks
        marks={marks}
        duration={856}
        onBar={onBar}
        onSelect={vi.fn()}
      />
    );
    const { rerender } = render(at(false));
    const [point, next] = screen.getAllByRole("button");
    const keyboard = vi.spyOn(point, "matches").mockReturnValue(false);
    act(() => point.focus());
    rerender(at(true));
    expect(point.parentElement).toHaveAttribute("data-tip-hidden");
    expect(point).toHaveFocus();
    // Away, so an Escape is for what is around it.
    expect(fireEvent.keyDown(point, { key: "Escape" })).toBe(true);
    keyboard.mockRestore();

    rerender(at(false));
    vi.spyOn(next, "matches").mockReturnValue(true);
    act(() => next.focus());
    rerender(at(true));
    expect(next.parentElement).not.toHaveAttribute("data-tip-hidden");
  });

  it("marks nothing without a duration or annotations", () => {
    const { container, rerender } = render(
      <SeekMarks marks={marks} duration={0} onSelect={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(<SeekMarks marks={[]} duration={856} onSelect={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
