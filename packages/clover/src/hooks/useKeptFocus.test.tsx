import { act, render, screen } from "@testing-library/react";
import React, { createRef, useRef } from "react";

import { giveFocus, hasFocus, useKeptFocus, viewIn } from "./useKeptFocus";
import { BodyAlert, NoView } from "../components/Body/BodyAlert";
import { ErrorBoundary } from "../ui/ErrorBoundary";

/** A box that shows one thing, a button, and whatever follows it takes its focus. */
function Box({ shown, gone }: { shown: string; gone?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useKeptFocus([shown], hasFocus(box.current), () =>
    box.current?.querySelector("button"),
  );
  return (
    <>
      <div ref={box}>{!gone && <button key={shown}>{shown}</button>}</div>
      <button>Outside</button>
    </>
  );
}
const button = (name: string) => screen.getByRole("button", { name });

/** Each time something changed on the page and left focus on the page itself. */
const lost = vi.fn();
const watch = new MutationObserver(() => {
  if (document.activeElement === document.body) lost();
});
beforeEach(() => {
  lost.mockClear();
  watch.observe(document.body, { childList: true, subtree: true });
});
afterEach(() => watch.disconnect());

describe("useKeptFocus", () => {
  it("gives focus on what goes to what follows it, never leaving it on the page", async () => {
    const { rerender } = render(<Box shown="First" />);
    act(() => button("First").focus());
    rerender(<Box shown="Second" />);
    expect(button("Second")).toHaveFocus();
    await Promise.resolve();
    expect(lost).not.toHaveBeenCalled();
  });

  it("leaves focus that is anywhere else, or on the page", () => {
    const { rerender } = render(<Box shown="First" />);
    act(() => button("Outside").focus());
    rerender(<Box shown="Second" />);
    expect(button("Outside")).toHaveFocus();
    act(() => button("Outside").blur());
    rerender(<Box shown="Third" />);
    expect(document.body).toHaveFocus();
  });

  it("gives none as anything but what it shows changes", () => {
    const { rerender } = render(<Box shown="First" />);
    act(() => button("First").focus());
    rerender(<Box shown="First" gone />);
    rerender(<Box shown="First" />);
    expect(document.body).toHaveFocus();
  });
});

describe("giveFocus", () => {
  it("takes focus that waits on the Body, never from anything else around", () => {
    render(
      <main tabIndex={-1}>
        <div className="clover-body" data-testid="body" tabIndex={-1}>
          <button>View</button>
        </div>
      </main>,
    );
    act(() => screen.getByRole("main").focus());
    giveFocus(button("View"));
    expect(screen.getByRole("main")).toHaveFocus();
    act(() => screen.getByTestId("body").focus());
    act(() => giveFocus(button("View")));
    expect(button("View")).toHaveFocus();
    // Nothing to give it to.
    act(() => giveFocus(null));
    expect(button("View")).toHaveFocus();
  });
});

describe("giveFocus, to what is no stop", () => {
  it("lets it take focus only while it has it, through the window's own", () => {
    render(
      <div className="clover-root" data-testid="root">
        <button>View</button>
      </div>,
    );
    const root = screen.getByTestId("root");
    act(() => giveFocus(root));
    expect(root).toHaveFocus();
    // The window's focus goes, and the page's stays.
    act(() => void root.dispatchEvent(new FocusEvent("blur")));
    expect(root).toHaveAttribute("tabindex", "-1");
    act(() => giveFocus(button("View")));
    expect(button("View")).toHaveFocus();
    expect(root).not.toHaveAttribute("tabindex");
  });
});

describe("viewIn, what takes focus in a Body", () => {
  const inBody = (shows: React.ReactNode) => {
    render(<div data-testid="body">{shows}</div>);
    return viewIn(screen.getByTestId("body"));
  };
  const error = new Error("It was not loaded.");

  it("is its view, not an alert said over that, which takes none", () => {
    const found = inBody(
      <>
        <BodyAlert error={error} center={false} />
        <div className="clover-canvas-viewport" data-testid="view" />
      </>,
    );
    expect(found).toBe(screen.getByTestId("view"));
  });

  it("is the alert that says why it has none", () => {
    expect(inBody(<NoView error={error} />)).toBe(screen.getByRole("alert"));
  });

  it("is the alert that says why its view broke", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const Broken = (): never => {
      throw error;
    };
    const found = inBody(
      <ErrorBoundary shown="A view" host={createRef()}>
        <Broken />
      </ErrorBoundary>,
    );
    expect(found).toBe(screen.getByRole("alert"));
    quiet.mockRestore();
  });

  it("is the Body itself while nothing shows in it", () => {
    expect(inBody(null)).toBe(screen.getByTestId("body"));
  });
});
