import { act, render, screen } from "@testing-library/react";
import React, { useState } from "react";

import ExitFullscreen from "../ui/ExitFullscreen";
import { initCloverI18n } from "../i18n";
import useFullscreenExit from "./useFullscreenExit";

/*
 * The way out goes with full screen, and the focus it had goes on to what its Body still
 * has, never to the page (WCAG 2.4.3; `ACCESSIBILITY.md`, N79).
 * `e2e/specs/full-screen-focus.spec.ts` holds it in browsers, in React and as elements, by
 * each way out of full screen.
 */

/** A Body's frame, as a Canvas and a Scene write it, with the controls given it. */
function Frame({
  name,
  view = true,
  children,
}: {
  name: string;
  view?: boolean;
  children?: React.ReactNode;
}) {
  const [figure, setFigure] = useState<HTMLElement | null>(null);
  const offered = useFullscreenExit(figure);
  return (
    <figure ref={setFigure} className="clover-canvas" data-testid={name}>
      <ExitFullscreen hidden={!offered} />
      {children}
      {/* Behind a still, the view takes no focus. */}
      <div
        className="clover-canvas-viewport"
        data-testid={`${name}'s view`}
        tabIndex={view ? 0 : undefined}
      />
    </figure>
  );
}

const Row = () => (
  <>
    <button type="button" id="zoomIn-x">
      Zoom in
    </button>
    <button type="button" id="fullPage-x">
      Full screen
    </button>
  </>
);

/** As the browser does: the full-screen element changes, then the event says so. */
function fullScreen(element: Element | null) {
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    get: () => element,
  });
  act(() => void document.dispatchEvent(new Event("fullscreenchange")));
}

const exit = () => screen.getByRole("button", { name: "Exit full screen" });

/** Into full screen, focus on its way out, and out again. */
function leaveFrom(element: Element) {
  fullScreen(element);
  act(() => exit().focus());
  fullScreen(null);
  expect(screen.queryByRole("button", { name: "Exit full screen" })).toBeNull();
}

/**
 * Focus as Chromium has it, which jsdom does not: what is hidden takes none, and lets go of
 * its own in the moment it is hidden, inside React's commit, before any effect could hand
 * it on. (React then gives it back to what had it, in vain.)
 */
function focusAsInChromium() {
  const { focus } = HTMLElement.prototype;
  const { setAttribute } = Element.prototype;
  vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (!this.closest("[hidden]")) focus.call(this);
  });
  vi.spyOn(Element.prototype, "setAttribute").mockImplementation(function (
    this: HTMLElement,
    name,
    value,
  ) {
    setAttribute.call(this, name, value);
    if (name === "hidden" && this === document.activeElement) this.blur();
  });
}

beforeEach(() => {
  initCloverI18n({ lng: "en" });
  focusAsInChromium();
});
afterEach(() => {
  fullScreen(null);
  vi.restoreAllMocks();
});

describe("useFullscreenExit", () => {
  it("hands focus on the way out to the Full screen control as it goes", () => {
    render(
      <Frame name="Canvas">
        <Row />
      </Frame>,
    );
    leaveFrom(screen.getByTestId("Canvas"));
    expect(screen.getByRole("button", { name: "Full screen" })).toHaveFocus();
  });

  it("hands it to a recording's, among its player's controls", () => {
    render(
      <Frame name="Canvas">
        <button type="button">Play</button>
        <button type="button" data-button="fullscreen">
          Full screen
        </button>
      </Frame>,
    );
    leaveFrom(screen.getByTestId("Canvas"));
    expect(screen.getByRole("button", { name: "Full screen" })).toHaveFocus();
  });

  it("hands it to the view where that control is not shown, or waits in a shut tray", () => {
    const { rerender } = render(<Frame name="Canvas" />);
    leaveFrom(screen.getByTestId("Canvas"));
    expect(screen.getByTestId("Canvas's view")).toHaveFocus();

    rerender(
      <Frame name="Canvas">
        <button type="button">Expand viewer controls</button>
        <div hidden>
          <Row />
        </div>
      </Frame>,
    );
    leaveFrom(screen.getByTestId("Canvas"));
    expect(screen.getByTestId("Canvas's view")).toHaveFocus();
  });

  it("hands it to what opens the view where a still hides that", () => {
    render(
      <Frame name="Canvas" view={false}>
        <button type="button">About</button>
        <button type="button" className="clover-canvas-placeholder-toggle">
          Expand viewer controls
        </button>
      </Frame>,
    );
    leaveFrom(screen.getByTestId("Canvas"));
    expect(
      screen.getByRole("button", { name: "Expand viewer controls" }),
    ).toHaveFocus();
  });

  it("leaves focus anywhere else where it is, going into full screen and out", () => {
    render(
      <Frame name="Canvas">
        <Row />
      </Frame>,
    );
    const zoom = screen.getByRole("button", { name: "Zoom in" });
    zoom.focus();
    fullScreen(screen.getByTestId("Canvas"));
    expect(zoom).toHaveFocus();
    fullScreen(null);
    expect(zoom).toHaveFocus();
  });

  it("offers one way out in a Root, its first Body's, and keeps its focus there", () => {
    render(
      <div className="clover-root" data-testid="Root">
        <Frame name="First" />
        <Frame name="Second">
          <Row />
        </Frame>
      </div>,
    );
    fullScreen(screen.getByTestId("Root"));
    expect(screen.getByTestId("First")).toContainElement(exit());
    leaveFrom(screen.getByTestId("Root"));
    expect(screen.getByTestId("First's view")).toHaveFocus();
  });
});
