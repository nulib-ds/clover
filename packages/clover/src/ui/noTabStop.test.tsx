import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

import { noTabStop, takeTabStop } from "./noTabStop";

/** Boxes with words in them: one of Clover's own, and one that is drawn elsewhere. */
const DRAWN: [string, () => () => void][] = [
  [
    "a box of Clover's",
    () => {
      const { unmount } = render(
        <div data-testid="box" {...noTabStop}>
          <p>Words</p>
        </div>,
      );
      return unmount;
    },
  ],
  [
    "an element drawn elsewhere",
    () => {
      render(
        <div data-testid="box">
          <p>Words</p>
        </div>,
      );
      return takeTabStop(screen.getByTestId("box"))!;
    },
  ],
];

describe.each(DRAWN)("a box that is no Tab stop: %s", (_, draw) => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  // WCAG 2.4.7: Firefox makes a stop of a box that scrolls and has no `tabindex`.
  it("is out of the Tab order", () => {
    draw();
    expect(screen.getByTestId("box")).toHaveAttribute("tabindex", "-1");
  });

  // A box with a `tabindex` takes focus from a press, and the next Tab starts over in it.
  it("lets a press pass by, and is out of the Tab order again after", () => {
    draw();
    const box = screen.getByTestId("box");
    fireEvent.pointerDown(screen.getByText("Words"));
    expect(box).not.toHaveAttribute("tabindex");
    act(() => void vi.runAllTimers());
    expect(box).toHaveAttribute("tabindex", "-1");
  });

  it("leaves a stop that is one on purpose to a press", () => {
    draw();
    const box = screen.getByTestId("box");
    box.tabIndex = 0;
    fireEvent.pointerDown(screen.getByText("Words"));
    act(() => void vi.runAllTimers());
    expect(box).toHaveAttribute("tabindex", "0");
  });
});

/*
 * Browsers tell a screen reader that a box with a listener of these can be clicked, as
 * every one of Clover's would be where each listener is on its box, an element's (Preact).
 */
it("hears no click of its own, nor a mouse's button", () => {
  const box = document.createElement("div");
  const heard = vi.spyOn(box, "addEventListener");
  takeTabStop(box);
  expect(
    [
      ...Object.keys(noTabStop),
      ...heard.mock.calls.map(([type]) => `on${type}`),
    ]
      .join(" ")
      .toLowerCase(),
  ).not.toMatch(/onclick|onmouse(down|up)/);
});

describe("takeTabStop", () => {
  it("leaves an element with a tabindex of its own as it is", () => {
    render(<div data-testid="box" tabIndex={0} />);
    const box = screen.getByTestId("box");
    expect(takeTabStop(box)).toBeUndefined();
    expect(box).toHaveAttribute("tabindex", "0");
  });

  it("gives it back as it was", () => {
    render(<div data-testid="box" />);
    const box = screen.getByTestId("box");
    takeTabStop(box)!();
    expect(box).not.toHaveAttribute("tabindex");
    fireEvent.pointerDown(box);
    expect(box).not.toHaveAttribute("tabindex");
  });
});
