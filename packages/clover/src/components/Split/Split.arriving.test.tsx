import { act, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

import { initCloverI18n } from "../../i18n";
import { Split, SplitHandle, SplitPane } from "./Split";
import { loadOwnFloating, ownFloating } from "./loadFloating";

/*
 * The rules a Split floats panes of its own by come once for the page, the first time one
 * does (`ownFloating.ts`): what it shows while they come, or if they never do, and a
 * layout's Split, which floats none of its own and never waits for them. In a file of its
 * own, as they come only once: each test here follows the one before.
 */

/** Each try at the rules, held until the test lets it come, or fail. */
const coming = vi.hoisted(() => ({
  tries: 0,
  release: () => undefined as void,
  fail: (() => undefined) as (error: Error) => void,
}));
vi.mock("./ownFloating", async (importOriginal) => {
  coming.tries += 1;
  await new Promise<void>((resolve, reject) => {
    coming.release = resolve;
    coming.fail = reject;
  });
  return importOriginal();
});

// jsdom lays nothing out: every element is as wide as a phone.
let measured: { mockRestore(): void };
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  measured = vi
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockImplementation(() => 320);
});
afterEach(() => measured.mockRestore());

function Sides({ id, layout }: { id: string; layout?: boolean }) {
  return (
    <Split data-testid={id} float={layout ? false : undefined}>
      <SplitPane min="16rem" data-testid={`${id}-main`}>
        <button type="button">In the main pane</button>
      </SplitPane>
      <SplitHandle />
      <SplitPane size="24rem" min="14rem" data-testid={`${id}-side`}>
        <a href="#top">In the side pane</a>
      </SplitPane>
    </Split>
  );
}

/*
 * A server's render, here where jsdom gives a window, as no server has: React 18 warns
 * of the layout effects a window selects (`useIsomorphicLayoutEffect`), which a server
 * never runs. That warning alone is let pass.
 */
function serverMarkup(element: React.ReactElement) {
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    return renderToString(element);
  } finally {
    for (const [message] of errors.mock.calls)
      expect(String(message)).toMatch(
        /useLayoutEffect does nothing on the server/,
      );
    errors.mockRestore();
  }
}

const toggles = () =>
  screen.queryAllByRole("button", { name: "More information" });

describe("a Split's floating, as its rules come", () => {
  it("never loads them for a layout's own drawers: its panes beside one another, as the layout sets them", async () => {
    render(<Sides id="layout" layout />);
    const split = screen.getByTestId("layout");
    await act(async () => undefined);
    expect(coming.tries).toBe(0);
    expect(ownFloating()).toBeUndefined();
    expect(split).not.toHaveAttribute("data-arranging");
    expect(split).not.toHaveAttribute("data-arrived");
    expect(screen.getByTestId("layout-side")).not.toHaveAttribute("data-float");
    expect(screen.getByTestId("layout-side")).toBeVisible();
  });

  it("shows its panes beside one another where they never come, held no longer", async () => {
    render(<Sides id="offline" />);
    const split = screen.getByTestId("offline");
    expect(split).toHaveAttribute("data-arranging");
    await waitFor(() => expect(coming.tries).toBe(1));
    // Within `act`, awaited to its end: the Split hears of it before the test goes on.
    await act(async () => {
      const pending = loadOwnFloating();
      coming.fail(new Error("offline"));
      await pending.catch(() => undefined);
    });
    await waitFor(() => expect(split).not.toHaveAttribute("data-arranging"));
    // Held, it arrives all the same.
    expect(split).toHaveAttribute("data-arrived");
    expect(screen.getByTestId("offline-side")).not.toHaveAttribute(
      "data-float",
    );
    expect(
      screen.getByRole("link", { name: "In the side pane" }),
    ).toBeVisible();
    expect(toggles()).toHaveLength(0);
  });

  it("holds a Split drawn in the page still while they come, never one hydrated from a server's markup, then floats both", async () => {
    // From a server's markup, which is in sight already: left as it is while they come.
    const host = document.createElement("div");
    host.innerHTML = serverMarkup(<Sides id="served" />);
    document.body.append(host);
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(host, <Sides id="served" />);
    });
    const served = screen.getByTestId("served");
    expect(served).not.toHaveAttribute("data-arranging");

    // Drawn in the page: held, its panes beside one another out of sight, no toggle yet.
    render(<Sides id="drawn" />);
    const drawn = screen.getByTestId("drawn");
    expect(drawn).toHaveAttribute("data-arranging");
    expect(screen.getByTestId("drawn-side")).not.toHaveAttribute("data-float");
    expect(toggles()).toHaveLength(0);
    // Their minimums given up meanwhile, so the page never scrolls sideways.
    expect(screen.getByTestId("drawn-main").style.minWidth).toBe("0");
    expect(screen.getByTestId("served-main").style.minWidth).toBe("16rem");

    // Tried again, once for both, as the last try failed.
    await waitFor(() => expect(coming.tries).toBe(2));
    await act(async () => {
      const pending = loadOwnFloating();
      coming.release();
      await pending;
    });
    await waitFor(() => expect(drawn).not.toHaveAttribute("data-arranging"));
    // It arrives, its side pane floating shut, each with its toggle on its Split's edge.
    expect(drawn).toHaveAttribute("data-arrived");
    expect(served).not.toHaveAttribute("data-arrived");
    for (const id of ["drawn", "served"]) {
      expect(screen.getByTestId(id)).toHaveAttribute("data-float", "shut");
      const side = screen.getByTestId(`${id}-side`);
      expect(side).toHaveAttribute("data-float", "over");
      expect(side.hidden).toBe(true);
    }
    expect(toggles()).toHaveLength(2);
    expect(screen.getByTestId("drawn-main").style.minWidth).toBe("16rem");
    expect(ownFloating()).toBeDefined();

    // Come, they are there for the next as it mounts: never held.
    render(<Sides id="next" />);
    expect(screen.getByTestId("next")).not.toHaveAttribute("data-arranging");
    expect(screen.getByTestId("next-side")).toHaveAttribute(
      "data-float",
      "over",
    );
    expect(coming.tries).toBe(2);

    act(() => root?.unmount());
    host.remove();
  });
});
