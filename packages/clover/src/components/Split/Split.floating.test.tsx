import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React, { useState } from "react";

import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import tocJson from "../../fixtures/iiif-cookbook/0024-book-4-toc.json";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";
import { stubViewport } from "../Canvas/testing/viewport";
import { PanelToggle } from "../Panel/PanelToggle";
import { type SplitFloat, floatsOf } from "./floats";
import { Split, SplitHandle, SplitPane } from "./Split";
import { loadOwnFloating } from "./loadFloating";
import { heedInert } from "./testing/inert";

/*
 * A Split floating its own panes (`floating.ts` has the rules, tested apart): what
 * `Split` and `SplitPane` draw as a pane floats, opens and is put away, with a toggle of
 * the Split's, of a Body's or of the page's own (Mat, 2026-12-04: "stacking shold not be
 * a thing. neither should a split that disappears completely").
 */

vi.mock("../../lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/renderer")>()),
  CanvasRenderer: vi.fn().mockImplementation(() => ({
    host: document.createElement("div"),
    setImages: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn(),
    setGestures: vi.fn(),
    setDismiss: vi.fn(),
    dispose: vi.fn(),
    isOpen: false,
    backendKind: "webgl2",
    getBounds: () => ({ x: 0, y: 0, width: 100, height: 100 }),
    viewLimits: () => ({ atMax: false, atMin: false, atHome: false }),
    invalidate: vi.fn(),
    attachNavigator: vi.fn(() => vi.fn()),
    overlays: { container: document.createElement("div"), add: vi.fn() },
    on: () => () => undefined,
  })),
}));

/*
 * jsdom lays nothing out: every element is as wide as `width` says, which is all a Split
 * measures of itself, and it measures again when told to, as its ResizeObserver would.
 */
let width = 320;
let viewport: ReturnType<typeof stubViewport>;
/*
 * The rules come once for the page, the first time a Split floats panes of its own: here
 * before any, so each Split floats as it mounts (`Split.arriving.test.tsx` has the wait).
 */
beforeAll(() => loadOwnFloating());
// Restored by itself: restoring every mock would undo the renderer's too.
let measured: { mockRestore(): void };
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  width = 320;
  viewport = stubViewport();
  measured = vi
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockImplementation(() => width);
});
afterEach(() => {
  viewport.restore();
  measured.mockRestore();
});

const split = () => screen.getByTestId("split");
const side = () => screen.getByTestId("side");
const main = () => screen.getByTestId("main");
const bar = () => document.querySelector<HTMLElement>(".clover-split-handle")!;
const washes = () => document.querySelectorAll(".clover-split-scrim");
const toggleOf = (pane: HTMLElement) =>
  document.querySelector<HTMLElement>(`button[aria-controls~="${pane.id}"]`)!;

/** The Split as wide as `to`, measured again. */
const resize = (to: number) =>
  act(() => {
    width = to;
    floatsOf(split()).arrange?.();
  });

/** A floating pane opened from its toggle, slid in. */
const open = async (pane: HTMLElement) => {
  fireEvent.click(toggleOf(pane));
  await waitFor(() => expect(pane).toHaveAttribute("data-open", "true"));
};

/** A floating pane put away, slid out and out of the layout. */
const shut = (pane: HTMLElement) =>
  waitFor(() => {
    expect(pane.hidden).toBe(true);
    expect(washes()).toHaveLength(0);
  });

function Sides({
  float,
  label,
  hidden,
  first,
}: {
  float?: SplitFloat;
  label?: string;
  hidden?: boolean;
  /** The sized pane before the other. */
  first?: boolean;
}) {
  const sized = (
    <SplitPane
      key="side"
      size="24rem"
      min="14rem"
      float={float}
      label={label}
      hidden={hidden}
      data-testid="side"
    >
      <a href="#top">In the side pane</a>
    </SplitPane>
  );
  const other = (
    <SplitPane key="main" min="16rem" data-testid="main">
      <button type="button">In the main pane</button>
    </SplitPane>
  );
  return (
    <Split data-testid="split">
      {first ? sized : other}
      <SplitHandle />
      {first ? other : sized}
    </Split>
  );
}

describe("a Split's pane that floats", () => {
  it("sits beside the others where they fit: no toggle, nothing over anything", () => {
    width = 1000;
    render(<Sides />);
    expect(split()).not.toHaveAttribute("data-float");
    expect(split()).not.toHaveAttribute("data-tight");
    expect(side()).not.toHaveAttribute("data-float");
    // In the row it scrolls nothing: how it does there is the page's to say.
    expect(side()).not.toHaveAttribute("tabindex");
    expect(side().hidden).toBe(false);
    expect(side().style.minWidth).toBe("14rem");
    expect(document.querySelector("button[aria-controls]")).toBeNull();
    expect(screen.getByRole("separator")).toBeInTheDocument();
  });

  it("floats where they do not fit: shut, its bar gone with it, its toggle on the Split's edge", async () => {
    render(<Sides label="Notes" />);
    expect(split()).toHaveAttribute("data-float", "shut");
    expect(side()).toHaveAttribute("data-float", "over");
    expect(side()).toHaveAttribute("data-side", "end");
    expect(side().hidden).toBe(true);
    // As wide as its size once open, and with no minimum to hold over the others.
    expect(side().style.getPropertyValue("--clover-split-over")).toBe("24rem");
    expect(parseFloat(side().style.minWidth)).toBe(0);
    // The pane that stays is never hidden, and keeps its minimum.
    expect(main().hidden).toBe(false);
    expect(main().style.minWidth).toBe("16rem");

    const toggle = screen.getByRole("button", { name: "Notes" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", side().id);
    const edge = toggle.closest(".clover-split-edge");
    expect(edge).toHaveAttribute("data-side", "end");
    // After the panes, as it is after them on the screen.
    expect(main().compareDocumentPosition(edge!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(split()).toHaveAttribute("data-edges");
    // A bar that sizes nothing is no stop for the keyboard.
    await waitFor(() => expect(bar().hidden).toBe(true));
    expect(screen.queryByRole("separator")).toBeNull();
  });

  it("is named More information where it has no label of its own", () => {
    render(<Sides />);
    expect(
      screen.getByRole("button", { name: "More information" }),
    ).toHaveAttribute("aria-controls", side().id);
  });

  it("comes from the start where it is before the pane that stays, its toggle before the panes", () => {
    render(<Sides first label="Pages" />);
    expect(side()).toHaveAttribute("data-side", "start");
    const edge = screen
      .getByRole("button", { name: "Pages" })
      .closest(".clover-split-edge");
    expect(edge).toHaveAttribute("data-side", "start");
    expect(split().firstElementChild).toBe(edge);
  });

  it("opens over the others from its toggle: in the layout, focus in it, the rest out of reach under its wash", async () => {
    render(<Sides />);
    await open(side());
    expect(side().hidden).toBe(false);
    expect(split()).toHaveAttribute("data-float", "over");
    // Over them it scrolls, and is no stop for it: its close button is one (WCAG 2.4.7).
    expect(side()).toHaveAttribute("tabindex", "-1");
    expect(toggleOf(side())).toHaveAttribute("aria-expanded", "true");
    expect(washes()).toHaveLength(1);
    expect(washes()[0]).toHaveAttribute("aria-hidden", "true");
    // What it covers: the other pane, the bar, and the edge its own toggle is on.
    expect(main()).toHaveAttribute("inert");
    expect(bar()).toHaveAttribute("inert");
    expect(toggleOf(side()).closest(".clover-split-edge")).toHaveAttribute(
      "inert",
    );
    expect(side()).not.toHaveAttribute("inert");
    // With no Panel in it, it has a close button of its own, first in it, which takes focus.
    const close = within(side()).getByRole("button", { name: "Close" });
    expect(side().firstElementChild).toBe(close.closest(".clover-split-close"));
    await waitFor(() => expect(close).toHaveFocus());
  });

  it("is put away by Escape, one thing at a time: its close button's popover, then the pane, focus back on its toggle", async () => {
    render(<Sides />);
    await open(side());
    const close = within(side()).getByRole("button", { name: "Close" });
    await waitFor(() => expect(close).toHaveFocus());
    // The button's name is in sight in its popover: this Escape puts that away.
    fireEvent.keyDown(close, { key: "Escape" });
    expect(toggleOf(side())).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(close, { key: "Escape" });
    expect(toggleOf(side())).toHaveAttribute("aria-expanded", "false");
    expect(toggleOf(side())).toHaveFocus();
    expect(main()).not.toHaveAttribute("inert");
    await shut(side());
    expect(split()).toHaveAttribute("data-float", "shut");
  });

  it("is put away at once by Escape from a control with no popover of its own", async () => {
    render(<Sides />);
    await open(side());
    const link = within(side()).getByRole("link");
    link.focus();
    fireEvent.keyDown(link, { key: "Escape" });
    expect(toggleOf(side())).toHaveAttribute("aria-expanded", "false");
    expect(toggleOf(side())).toHaveFocus();
    await shut(side());
  });

  it("is put away by its close button, by a press on the wash beside it, and by its toggle", async () => {
    render(<Sides />);
    await open(side());
    fireEvent.click(within(side()).getByRole("button", { name: "Close" }));
    expect(toggleOf(side())).toHaveAttribute("aria-expanded", "false");
    await shut(side());

    await open(side());
    await waitFor(() => expect(side()).toContainElement(activeElement()));
    // A press on the wash takes no focus, so focus is still in the pane to hand back.
    const press = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    washes()[0].dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    fireEvent.click(washes()[0]);
    expect(toggleOf(side())).toHaveAttribute("aria-expanded", "false");
    expect(toggleOf(side())).toHaveFocus();
    await shut(side());

    await open(side());
    fireEvent.click(toggleOf(side()));
    expect(toggleOf(side())).toHaveAttribute("aria-expanded", "false");
    await shut(side());
  });

  it("goes back beside the others as the Split widens, and floats shut again as it narrows", async () => {
    render(<Sides />);
    await open(side());
    const close = within(side()).getByRole("button", { name: "Close" });
    await waitFor(() => expect(close).toHaveFocus());

    resize(1000);
    expect(side()).not.toHaveAttribute("data-float");
    expect(side().hidden).toBe(false);
    expect(split()).not.toHaveAttribute("data-float");
    expect(washes()).toHaveLength(0);
    expect(main()).not.toHaveAttribute("inert");
    expect(document.querySelector("button[aria-controls]")).toBeNull();
    expect(within(side()).queryByRole("button", { name: "Close" })).toBeNull();
    await waitFor(() => expect(bar().hidden).toBe(false));
    // Its close button went with the floating: focus stays in the pane (WCAG 2.4.3).
    await waitFor(() => expect(within(side()).getByRole("link")).toHaveFocus());

    // Narrowed under focus in it: shut, and focus goes to its toggle.
    resize(320);
    expect(side()).toHaveAttribute("data-float", "over");
    expect(toggleOf(side())).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(toggleOf(side())).toHaveFocus());
    await shut(side());
  });

  it("floats at every width when told always, and below the width it names", () => {
    width = 2000;
    const { unmount } = render(<Sides float="always" />);
    expect(side()).toHaveAttribute("data-float", "over");
    expect(toggleOf(side())).toBeInTheDocument();
    unmount();

    width = 767;
    render(<Sides float="48rem" />);
    expect(side()).toHaveAttribute("data-float", "over");
    resize(768);
    expect(side()).not.toHaveAttribute("data-float");
    expect(side().hidden).toBe(false);
  });

  it("never floats when told not to: the two share the row, with no minimum to hold and no toggle", () => {
    render(<Sides float={false} />);
    expect(side()).not.toHaveAttribute("data-float");
    expect(side().hidden).toBe(false);
    expect(split()).not.toHaveAttribute("data-float");
    expect(split()).toHaveAttribute("data-tight");
    // In proportion to the room each needs: 16rem and 14rem.
    expect(main().style.getPropertyValue("--clover-split-share")).toBe("256");
    expect(side().style.getPropertyValue("--clover-split-share")).toBe("224");
    expect(parseFloat(main().style.minWidth)).toBe(0);
    expect(parseFloat(side().style.minWidth)).toBe(0);
    expect(document.querySelector("button[aria-controls]")).toBeNull();

    resize(483);
    expect(split()).not.toHaveAttribute("data-tight");
    expect(main().style.minWidth).toBe("16rem");
    expect(main().style.getPropertyValue("--clover-split-share")).toBe("");
  });

  it("gives up a lone pane's minimum where the Split is narrower than it", () => {
    render(
      <Split data-testid="split">
        <SplitPane min="30rem" data-testid="main">
          Alone
        </SplitPane>
      </Split>,
    );
    expect(split()).toHaveAttribute("data-tight");
    expect(parseFloat(main().style.minWidth)).toBe(0);
    resize(480);
    expect(split()).not.toHaveAttribute("data-tight");
    expect(main().style.minWidth).toBe("30rem");
  });

  it("stays hidden where the page hides it, with no toggle, until the page shows it", () => {
    const { rerender } = render(<Sides hidden />);
    expect(side().hidden).toBe(true);
    expect(document.querySelector("button[aria-controls]")).toBeNull();
    expect(split()).not.toHaveAttribute("data-float");
    expect(split()).not.toHaveAttribute("data-edges");
    rerender(<Sides />);
    expect(split()).toHaveAttribute("data-float", "shut");
    expect(toggleOf(side())).toHaveAttribute("aria-expanded", "false");
  });

  it("floats two panes from their own sides, each with its toggle, one open at a time under one wash", async () => {
    render(
      <Split data-testid="split">
        <SplitPane size="12rem" label="Pages" id="pages">
          Pages
        </SplitPane>
        <SplitHandle />
        <SplitPane min="16rem" data-testid="main">
          Main
        </SplitPane>
        <SplitHandle />
        <SplitPane size="24rem" label="Notes" id="notes">
          Notes
        </SplitPane>
      </Split>,
    );
    const pages = document.getElementById("pages")!;
    const notes = document.getElementById("notes")!;
    expect(pages).toHaveAttribute("data-side", "start");
    expect(notes).toHaveAttribute("data-side", "end");
    const edges = [...document.querySelectorAll(".clover-split-edge")];
    expect(edges.map((edge) => edge.getAttribute("data-side"))).toEqual([
      "start",
      "end",
    ]);
    expect(
      within(edges[0] as HTMLElement).getByRole("button"),
    ).toHaveAccessibleName("Pages");
    expect(
      within(edges[1] as HTMLElement).getByRole("button"),
    ).toHaveAccessibleName("Notes");

    await open(pages);
    expect(washes()).toHaveLength(1);
    // The other toggle is under the wash with the rest, out of reach.
    expect(toggleOf(notes).closest("[inert]")).not.toBeNull();
    fireEvent.click(within(pages).getByRole("button", { name: "Close" }));
    await shut(pages);
    await open(notes);
    expect(washes()).toHaveLength(1);
    expect(pages.hidden).toBe(true);
  });

  it("takes focus from a bar beside it to its toggle as it comes to float, whichever pane the bar sizes (WCAG 2.4.3)", async () => {
    width = 1000;
    render(
      <Split data-testid="split">
        <SplitPane min="16rem">Main</SplitPane>
        <SplitHandle />
        {/* It needs the most room, so it floats first, from between the others. */}
        <SplitPane size="22rem" label="Notes" id="notes">
          Notes
        </SplitPane>
        <SplitHandle />
        <SplitPane size="14rem" label="Pages" id="pages">
          Pages
        </SplitPane>
      </Split>,
    );
    const notes = document.getElementById("notes")!;
    const bars = document.querySelectorAll<HTMLElement>(".clover-split-handle");
    for (const [n, one] of bars.entries()) {
      resize(1000);
      expect(notes).not.toHaveAttribute("data-float");
      act(() => one.focus());
      expect(one, `bar ${n}`).toHaveFocus();
      resize(600);
      expect(notes).toHaveAttribute("data-float", "over");
      await waitFor(() => expect(toggleOf(notes)).toHaveFocus());
      act(() => toggleOf(notes).blur());
    }
    expect(document.getElementById("pages")).not.toHaveAttribute("data-float");
  });
});

const activeElement = () => document.activeElement as HTMLElement;

describe("a floating pane with a toggle of the page's own", () => {
  function Paged({
    told,
    names = "notes",
  }: {
    told: (open: boolean) => void;
    /** What the toggle names: the pane, or what it holds. */
    names?: string;
  }) {
    const [shown, setShown] = useState(true);
    return (
      <>
        <PanelToggle
          open={shown}
          onOpenChange={(next) => {
            told(next);
            setShown(next);
          }}
          controls={names}
          label="Notes"
        />
        <Split data-testid="split">
          <SplitPane min="16rem" data-testid="main">
            Main
          </SplitPane>
          <SplitHandle />
          <SplitPane
            id="notes"
            size="24rem"
            hidden={names === "notes" ? !shown : undefined}
            data-testid="side"
          >
            <div id="inner" hidden={names === "inner" ? !shown : undefined}>
              <a href="#top">In the side pane</a>
            </div>
          </SplitPane>
        </Split>
      </>
    );
  }
  const toggle = () => screen.getByRole("button", { name: "Notes" });

  it("is opened and put away by that toggle, and the Split draws none of its own", async () => {
    const told = vi.fn();
    render(<Paged told={told} />);
    expect(side()).toHaveAttribute("data-float", "over");
    expect(side().hidden).toBe(true);
    expect(document.querySelector(".clover-split-edge")).toBeNull();
    expect(split()).not.toHaveAttribute("data-edges");
    expect(screen.getAllByRole("button", { name: "Notes" })).toHaveLength(1);
    // Over the others it is shut, whatever the page's own state says.
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(toggle()).toHaveAttribute("aria-controls", "notes");

    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(told).toHaveBeenCalledTimes(1);
    expect(told).toHaveBeenLastCalledWith(true);

    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(told).toHaveBeenCalledTimes(2);
    expect(told).toHaveBeenLastCalledWith(false);
    await shut(side());
  });

  it("tells its page as the pane is put away by anything else, so the pane is hidden beside the others too", async () => {
    const told = vi.fn();
    render(<Paged told={told} />);
    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    told.mockClear();

    const link = within(side()).getByRole("link");
    link.focus();
    fireEvent.keyDown(link, { key: "Escape" });
    await waitFor(() => expect(told).toHaveBeenCalledWith(false));
    expect(told).toHaveBeenCalledTimes(1);
    expect(toggle()).toHaveFocus();
    await shut(side());

    // Beside the others it is as the page left it: hidden, until its toggle shows it.
    resize(1000);
    expect(side()).not.toHaveAttribute("data-float");
    expect(side().hidden).toBe(true);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(bar().hidden).toBe(true));
    fireEvent.click(toggle());
    expect(side().hidden).toBe(false);
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(bar().hidden).toBe(false));
    expect(told).toHaveBeenLastCalledWith(true);
  });

  it("never tells its page as the pane comes to float, or goes back beside the others", () => {
    const told = vi.fn();
    width = 1000;
    render(<Paged told={told} />);
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    resize(320);
    expect(side().hidden).toBe(true);
    resize(1000);
    expect(side().hidden).toBe(false);
    expect(told).not.toHaveBeenCalled();
  });

  it("opens the pane too where it names what the pane holds, both in its aria-controls", async () => {
    const told = vi.fn();
    render(<Paged told={told} names="inner" />);
    expect(document.querySelector(".clover-split-edge")).toBeNull();
    expect(toggle()).toHaveAttribute("aria-controls", "inner notes");
    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    // Named for what it holds, the pane itself is not the toggle's to hide.
    expect(floatsOf(split()).toggled.has(side())).toBe(true);
    expect(floatsOf(split()).named.has(side())).toBe(false);
  });

  it("opens a pane the page hides, which no toggle of the Split's would", async () => {
    function Hidden() {
      const [shown, setShown] = useState(false);
      return (
        <>
          <PanelToggle
            open={shown}
            onOpenChange={setShown}
            controls="notes"
            label="Notes"
          />
          <Split data-testid="split">
            <SplitPane min="16rem">Main</SplitPane>
            <SplitPane
              id="notes"
              size="24rem"
              hidden={!shown}
              data-testid="side"
            >
              Notes
            </SplitPane>
          </Split>
        </>
      );
    }
    render(<Hidden />);
    expect(side().hidden).toBe(true);
    expect(split()).toHaveAttribute("data-float", "shut");
    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    expect(side().hidden).toBe(false);
  });
});

describe("a Split with Clover's parts in its panes", () => {
  const canvasToggle = (name: string) =>
    screen.findByRole("button", { name }, { timeout: 4000 });

  it("has the Body draw the toggle of the Panel's pane among its controls, and the Panel close it", async () => {
    render(
      <Clover.Root iiifContent={bookJson}>
        <Clover.Split data-testid="split">
          <Clover.SplitPane min="16rem" data-testid="main">
            <Clover.Body />
          </Clover.SplitPane>
          <Clover.SplitHandle />
          {/* No size and no `float`: it floats for the Panel it holds. */}
          <Clover.SplitPane data-testid="side">
            <Clover.Panel />
          </Clover.SplitPane>
        </Clover.Split>
      </Clover.Root>,
    );
    const toggle = await canvasToggle("More information");
    expect(toggle.closest(".clover-body")).not.toBeNull();
    expect(document.querySelector(".clover-split-edge")).toBeNull();
    expect(split()).not.toHaveAttribute("data-edges");
    expect(side()).toHaveAttribute("data-float", "over");
    expect(toggle).toHaveAttribute("aria-controls", side().id);
    // The pane that holds the Body stays, whatever else is in the row.
    expect(main()).not.toHaveAttribute("data-float");

    fireEvent.click(toggle);
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    // The Panel's close button is the pane's: it draws none of its own.
    expect(side().querySelector(".clover-split-close")).toBeNull();
    const close = within(side()).getByRole("button", {
      name: "Close information panel",
    });
    await waitFor(() => expect(side()).toContainElement(activeElement()));
    fireEvent.click(close);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "More information" }),
      ).toHaveAttribute("aria-expanded", "false"),
    );
    await shut(side());
  });

  it("hands focus from its own close button to the Panel's, as a Panel is drawn in the open pane", async () => {
    function Late() {
      const [drawn, setDrawn] = useState(false);
      return (
        <Clover.Root iiifContent={bookJson}>
          <button type="button" onClick={() => setDrawn(true)}>
            Draw the Panel
          </button>
          <Clover.Split data-testid="split">
            <Clover.SplitPane min="16rem" data-testid="main">
              Main
            </Clover.SplitPane>
            <Clover.SplitPane size="24rem" data-testid="side">
              {drawn && <Clover.Panel />}
            </Clover.SplitPane>
          </Clover.Split>
        </Clover.Root>
      );
    }
    render(<Late />);
    await open(side());
    // With no Panel in it yet, the pane's own close button, which takes focus.
    const own = within(side()).getByRole("button", { name: "Close" });
    await waitFor(() => expect(own).toHaveFocus());

    fireEvent.click(screen.getByRole("button", { name: "Draw the Panel" }));
    // The Panel's close button is the pane's now: one control that puts it away, and
    // focus on it, never left on the page as the pane's own goes (WCAG 2.4.3).
    const close = await within(side()).findByRole("button", {
      name: "Close information panel",
    });
    await waitFor(() =>
      expect(side().querySelector(".clover-split-close")).toBeNull(),
    );
    expect(own).not.toBeInTheDocument();
    await waitFor(() => expect(close).toHaveFocus());
    expect(side()).toHaveAttribute("data-open", "true");
    fireEvent.click(close);
    await shut(side());
  });

  it("leaves focus where it is as a Panel is drawn in the open pane, where it was not on the pane's close button", async () => {
    function Late() {
      const [drawn, setDrawn] = useState(false);
      return (
        <Clover.Root iiifContent={bookJson}>
          <Clover.Split data-testid="split">
            <Clover.SplitPane min="16rem" data-testid="main">
              Main
            </Clover.SplitPane>
            <Clover.SplitPane size="24rem" data-testid="side">
              <button type="button" onClick={() => setDrawn(true)}>
                Draw the Panel
              </button>
              {drawn && <Clover.Panel />}
            </Clover.SplitPane>
          </Clover.Split>
        </Clover.Root>
      );
    }
    render(<Late />);
    await open(side());
    const draw = within(side()).getByRole("button", { name: "Draw the Panel" });
    draw.focus();
    fireEvent.click(draw);
    await within(side()).findByRole("button", {
      name: "Close information panel",
    });
    await waitFor(() =>
      expect(side().querySelector(".clover-split-close")).toBeNull(),
    );
    expect(draw).toHaveFocus();
  });

  it("has the Body draw the toggles of a Split around its own, each on its side", async () => {
    render(
      <Clover.Root iiifContent={bookJson}>
        <Clover.Split data-testid="split">
          <Clover.SplitPane size="12rem" label="Pages" id="pages">
            Pages
          </Clover.SplitPane>
          <Clover.SplitHandle />
          <Clover.SplitPane>
            <Clover.Split data-testid="inner">
              <Clover.SplitPane min="16rem">
                <Clover.Body />
              </Clover.SplitPane>
              <Clover.SplitHandle />
              <Clover.SplitPane size="24rem" id="panel">
                <Clover.Panel />
              </Clover.SplitPane>
            </Clover.Split>
          </Clover.SplitPane>
        </Clover.Split>
      </Clover.Root>,
    );
    const pages = await canvasToggle("Pages");
    const panel = await canvasToggle("More information");
    expect(pages.closest(".clover-body")).not.toBeNull();
    expect(panel.closest(".clover-body")).not.toBeNull();
    expect(pages).toHaveAttribute("aria-controls", "pages");
    expect(panel).toHaveAttribute("aria-controls", "panel");
    expect(document.querySelector(".clover-split-edge")).toBeNull();
    // From the start, then from the end, as they lie.
    expect(pages.compareDocumentPosition(panel)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    // The pane that holds the Split with the Body in it stays, as the Body's own does.
    expect(
      screen.getByTestId("inner").closest(".clover-split-pane"),
    ).not.toHaveAttribute("data-float");

    // The outer pane open covers the inner Split whole, its toggles with it.
    fireEvent.click(pages);
    const pane = document.getElementById("pages")!;
    await waitFor(() => expect(pane).toHaveAttribute("data-open", "true"));
    expect(screen.getByTestId("inner").closest("[inert]")).not.toBeNull();
    fireEvent.click(within(pane).getByRole("button", { name: "Close" }));
    await shut(pane);
  });

  it("keeps the Body's own controls as they are while the Split's toggles come and go", async () => {
    width = 1000;
    render(
      <Clover.Root iiifContent={bookJson}>
        <Clover.Split data-testid="split">
          <Clover.SplitPane min="16rem">
            <Clover.Body>
              <button type="button">The page’s own</button>
            </Clover.Body>
          </Clover.SplitPane>
          <Clover.SplitHandle />
          <Clover.SplitPane size="24rem" data-testid="side">
            <Clover.Panel />
          </Clover.SplitPane>
        </Clover.Split>
      </Clover.Root>,
    );
    const own = await canvasToggle("The page’s own");
    expect(
      screen.queryByRole("button", { name: "More information" }),
    ).toBeNull();
    resize(320);
    expect(await canvasToggle("More information")).toBeInTheDocument();
    // The same button, never drawn anew.
    expect(screen.getByRole("button", { name: "The page’s own" })).toBe(own);
    resize(1000);
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "More information" }),
      ).toBeNull(),
    );
    expect(screen.getByRole("button", { name: "The page’s own" })).toBe(own);
  });

  it("draws the toggle on its own edge where the Body draws no controls of the page's", async () => {
    render(
      <Clover.Root iiifContent={bookJson}>
        <Clover.Split data-testid="split">
          <Clover.SplitPane min="16rem">
            <Clover.Body controls={false} />
          </Clover.SplitPane>
          <Clover.SplitHandle />
          <Clover.SplitPane size="24rem" data-testid="side">
            <Clover.Panel />
          </Clover.SplitPane>
        </Clover.Split>
      </Clover.Root>,
    );
    const toggle = await canvasToggle("More information");
    expect(toggle.closest(".clover-split-edge")).toHaveAttribute(
      "data-side",
      "end",
    );
    expect(toggle.closest(".clover-body")).toBeNull();
  });
});

/*
 * With no section left, the Panel went and its pane stayed open over the Body, which was out
 * of reach with nothing over it, its alert unheard (WCAG 2.1.1, 2.4.3, 4.1.3).
 */
describe("a floating pane whose Panel has nothing left to show", () => {
  let jsdoms: () => void;
  beforeEach(() => {
    jsdoms = heedInert();
  });
  afterEach(() => jsdoms());

  /** A Body and a sized pane that holds a Panel, over the next resource as `fetch` gives it. */
  const layout = (
    iiifContent: Clover.IIIFContent,
    fetch: () => Promise<Response>,
    {
      sections,
      beside,
    }: { sections?: Clover.PanelSection[]; beside?: React.ReactNode } = {},
  ) => (
    <Clover.Root iiifContent={iiifContent} request={{ fetch }}>
      <Clover.Split data-testid="split">
        <Clover.SplitPane min="16rem" data-testid="main">
          <Clover.Body />
        </Clover.SplitPane>
        <Clover.SplitHandle />
        <Clover.SplitPane size="24rem" data-testid="side">
          {beside}
          <div>
            <Clover.Panel sections={sections} />
          </div>
        </Clover.SplitPane>
      </Clover.Split>
    </Clover.Root>
  );
  const body = () => document.querySelector<HTMLElement>(".clover-body")!;
  const close = () =>
    within(side()).getByRole("button", { name: "Close information panel" });
  /** The pane open over the Body, focus in the Panel. */
  const opened = async () => {
    await waitFor(() => expect(toggleOf(side())).not.toBeNull());
    await open(side());
    await waitFor(() =>
      expect(side().querySelector(".clover-panel")).toContainElement(
        activeElement(),
      ),
    );
    expect(body().closest("[inert]")).not.toBeNull();
  };
  const missing = "https://example.org/missing.json";

  it("closes where the next resource fails, focus on the Body's alert", async () => {
    const fetch = async () => new Response("", { status: 404 });
    const { rerender } = render(layout(bookJson, fetch));
    await opened();
    rerender(layout(missing, fetch));
    const alert = await screen.findByRole("alert");
    expect(alert.closest("[inert]")).toBeNull();
    expect(alert).toHaveFocus();
    await shut(side());
  });

  it("stays while the next one loads, focus in it, and closes where that has none of its sections", async () => {
    let come: (response: Response) => void = () => {};
    const fetch = () => new Promise<Response>((go) => (come = go));
    const answer = (json: object, id: string) =>
      act(async () => come(new Response(JSON.stringify({ ...json, id }))));
    const sections: Clover.PanelSection[] = ["contents"];
    const { rerender } = render(layout(tocJson, fetch, { sections }));
    await opened();
    rerender(
      layout("https://example.org/toc.json", fetch, {
        sections,
      }),
    );
    await waitFor(() => expect(body()).toHaveAttribute("aria-busy", "true"));
    expect(side()).toHaveAttribute("data-open", "true");
    expect(close()).toHaveFocus();
    // One close button, the Panel's, all the while, and no list of tabs with none in it.
    expect(side().querySelector(".clover-split-close")).toBeNull();
    expect(within(side()).queryByRole("tablist")).toBeNull();
    await answer(tocJson, "https://example.org/toc.json");
    expect(
      await within(side()).findByRole("tab", { name: "Contents" }),
    ).toBeVisible();
    expect(close()).toHaveFocus();

    rerender(layout("https://example.org/book.json", fetch, { sections }));
    await answer(bookJson, "https://example.org/book.json");
    await waitFor(() => expect(body()).toHaveAttribute("aria-busy", "false"));
    expect(body().closest("[inert]")).toBeNull();
    await waitFor(() => expect(body()).toContainElement(activeElement()));
    await shut(side());
  });

  it("stays, with a close button of its own, where it holds something else of the page's", async () => {
    const fetch = async () => new Response("", { status: 404 });
    const beside = <p>Hours: 9 to 5</p>;
    const { rerender } = render(layout(bookJson, fetch, { beside }));
    await opened();
    rerender(layout(missing, fetch, { beside }));
    const own = await within(side()).findByRole("button", { name: "Close" });
    expect(side()).toHaveAttribute("data-open", "true");
    expect(side()).toContainElement(activeElement());
    fireEvent.click(own);
    await shut(side());
    expect(await screen.findByRole("alert")).toBeVisible();
  });
});

describe("a layout that floats its own drawers", () => {
  it("has the Split float none of its own, and keep its panes as the layout sets them", () => {
    render(
      <Split data-testid="split" float={false}>
        <SplitPane min="16rem" data-testid="main">
          Main
        </SplitPane>
        <SplitHandle />
        <SplitPane size="24rem" min="14rem" data-testid="side">
          Side
        </SplitPane>
      </Split>,
    );
    expect(side()).not.toHaveAttribute("data-float");
    expect(side().hidden).toBe(false);
    expect(split()).not.toHaveAttribute("data-float");
    expect(split()).not.toHaveAttribute("data-tight");
    expect(side().style.minWidth).toBe("14rem");
    expect(document.querySelector("button[aria-controls]")).toBeNull();
  });
});
