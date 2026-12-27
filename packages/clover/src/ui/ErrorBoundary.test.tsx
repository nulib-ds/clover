import { act, render, screen } from "@testing-library/react";
import React, { createRef, useRef } from "react";

import { ErrorBoundary } from "./ErrorBoundary";
import { useKeptView } from "../hooks/useKeptFocus";

function Broken({ why = "No image" }: { why?: string }): React.ReactElement {
  throw new Error(why);
}

// React says each error it catches on the console too.
let spy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  spy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => spy.mockRestore());

describe("ErrorBoundary", () => {
  it("shows what went wrong in place of the part, the detail marked as English", () => {
    render(
      <ErrorBoundary shown="A view" host={createRef()}>
        <Broken />
      </ErrorBoundary>,
    );
    const alert = screen.getByRole("alert");
    expect(alert).not.toHaveAttribute("lang");
    expect(alert).toHaveTextContent("Error loading resource.");
    expect(screen.getByText("No image")).toHaveAttribute("lang", "en");
    // Nothing had focus, so nothing takes it.
    expect(document.body).toHaveFocus();
  });

  it("renders its children when nothing breaks", () => {
    render(
      <ErrorBoundary shown="A view" host={createRef()}>
        <p>Fine</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText("Fine")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

/** A place that shows one view at a time, as a Canvas's does, each named by its words. */
function Place({ shown, breaks }: { shown: string; breaks?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useKeptView([shown], host);
  return (
    <>
      <ErrorBoundary shown={shown} host={host}>
        <figure className="clover-canvas">
          <div ref={host} tabIndex={0}>
            {breaks ? <Broken why={`${shown} broke`} /> : shown}
          </div>
        </figure>
      </ErrorBoundary>
      <button type="button">Outside</button>
    </>
  );
}

describe("ErrorBoundary, a view that breaks as it renders", () => {
  // On `main` its alert took no focus, and every view after it said the same error.
  it("gives its focus to the alert, and the alert's to the next view, which is another try", () => {
    const { rerender } = render(<Place shown="First" />);
    act(() => screen.getByText("First").focus());
    rerender(<Place shown="First" breaks />);
    expect(screen.getByRole("alert")).toHaveTextContent("First broke");
    expect(screen.getByRole("alert")).toHaveFocus();
    // Still broken, it says so once, and keeps the focus.
    rerender(<Place shown="First" breaks />);
    expect(screen.getByRole("alert")).toHaveFocus();
    rerender(<Place shown="Second" breaks />);
    expect(screen.getByRole("alert")).toHaveTextContent("Second broke");
    expect(screen.getByRole("alert")).toHaveFocus();
    rerender(<Place shown="Third" />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Third")).toHaveFocus();
  });

  it("leaves focus that is elsewhere", () => {
    const { rerender } = render(<Place shown="First" />);
    act(() => screen.getByRole("button").focus());
    rerender(<Place shown="First" breaks />);
    expect(screen.getByRole("button")).toHaveFocus();
    rerender(<Place shown="Second" />);
    expect(screen.getByRole("button")).toHaveFocus();
  });
});
