import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React, { useState } from "react";

import { initCloverI18n } from "../../i18n";
import { withoutInert } from "../../lib/testing/withoutInert";
import { PanelToggle } from "../Panel/PanelToggle";
import { loadOwnFloating } from "./loadFloating";
import { Split, SplitHandle, SplitPane, toPixels } from "./Split";
import { loadShutting } from "./splitting";

/*
 * jsdom has no PointerEvent: a mouse event that carries the pointer's id and type stands
 * in, so a press has its `button` and `clientX`.
 */
class PointerEventStandIn extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
    this.pointerType = init.pointerType ?? "mouse";
  }
}
const nativePointerEvent = window.PointerEvent;
beforeAll(async () => {
  window.PointerEvent ??= PointerEventStandIn as typeof PointerEvent;
  // The rules a Split floats its own panes by, there before any (`Split.arriving.test.tsx`).
  await loadOwnFloating();
});
afterAll(() => {
  window.PointerEvent = nativePointerEvent;
});

/*
 * jsdom lays nothing out: a 1000px split, its bars 3px, each sized pane as wide as its
 * size says (its `--clover-split-size`, or the `size` it starts at) up to `squeeze`, and
 * the panes without one sharing the rest, laid out left to right.
 */
const ACROSS = 1000;
const BAR = 3;
let squeeze = Infinity;
const unsized = (node: Element) =>
  node.classList.contains("clover-split-pane") &&
  !node.hasAttribute("data-sized");
const widthOf = (element: HTMLElement): number => {
  if (element.classList.contains("clover-split-handle")) return BAR;
  if (!element.classList.contains("clover-split-pane")) return 0;
  if (!unsized(element)) {
    const size = element.style.getPropertyValue("--clover-split-size");
    return Math.min(toPixels(size, ACROSS) ?? 0, squeeze);
  }
  const siblings = Array.from(element.parentElement!.children) as HTMLElement[];
  const rest = siblings
    .filter((node) => !unsized(node))
    .reduce((left, node) => left - widthOf(node), ACROSS);
  return rest / siblings.filter(unsized).length;
};
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  squeeze = Infinity;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(ACROSS);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const width = widthOf(this);
      let left = 0;
      for (
        let node = this.previousElementSibling;
        node;
        node = node.previousElementSibling
      )
        left += widthOf(node as HTMLElement);
      return {
        left,
        right: left + width,
        width,
        top: 0,
        bottom: 0,
      } as DOMRect;
    },
  );
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Layout({ storageKey }: { storageKey?: string }) {
  return (
    <Split storageKey={storageKey}>
      <SplitPane min="16rem">Body</SplitPane>
      <SplitHandle />
      <SplitPane name="panel" size="24rem" min="14rem" data-testid="panel">
        Panel
      </SplitPane>
    </Split>
  );
}

const size = () =>
  screen.getByTestId("panel").style.getPropertyValue("--clover-split-size");

describe("Split", () => {
  it("holds each pane's minimum in the layout, not only under a handle", () => {
    render(
      <Split>
        <SplitPane min="16rem">Body</SplitPane>
        <SplitHandle />
        <SplitPane size="24rem" min="14rem">
          Panel
        </SplitPane>
        <SplitPane>Rest</SplitPane>
      </Split>,
    );
    // The sized pane gives way, down to its minimum, before the other does.
    expect(screen.getByText("Body").style.minWidth).toBe("16rem");
    expect(screen.getByText("Panel").style.minWidth).toBe("14rem");
    // Without one it can still shrink past its content.
    expect(parseFloat(screen.getByText("Rest").style.minWidth)).toBe(0);
  });

  it("lays panes side by side, the sized one at its size, and names its bar", () => {
    render(<Layout />);
    const split = document.querySelector(".clover-split") as HTMLElement;
    expect(split.style.display).toBe("flex");
    expect(size()).toBe("24rem");
    const handle = screen.getByRole("separator", { name: "Resize panels" });
    expect(handle).toHaveAttribute("aria-orientation", "vertical");
    expect(handle).toHaveAttribute("tabindex", "0");
  });

  it("moves by keyboard, toward the sized pane to shrink it, within its limits", async () => {
    render(<Layout />);
    const handle = screen.getByRole("separator");
    // The panel is after the bar: Left widens it, by 1rem; Shift moves 4rem.
    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(size()).toBe("400px");
    fireEvent.keyDown(handle, { key: "ArrowRight", shiftKey: true });
    expect(size()).toBe("336px");
    // Home is its own minimum; End leaves the Body its minimum (1000 − the bar − 16rem).
    fireEvent.keyDown(handle, { key: "Home" });
    expect(size()).toBe("224px");
    fireEvent.keyDown(handle, { key: "End" });
    expect(size()).toBe("741px");
    await waitFor(() => expect(handle).toHaveAttribute("aria-valuenow", "74"));
    expect(handle).toHaveAttribute("aria-valuemin", "22");
    expect(handle).toHaveAttribute("aria-valuemax", "74");
  });

  it("steps by a click or a tap through its narrowest, its own size and its widest (WCAG 2.5.7)", async () => {
    render(<Layout />);
    const handle = screen.getByRole("separator");
    // From its own size, wider: the Body keeps its minimum (1000 − the bar − 16rem).
    fireEvent.click(handle);
    expect(size()).toBe("741px");
    await waitFor(() => expect(handle).toHaveAttribute("aria-valuenow", "74"));
    // From its widest, around to its narrowest.
    fireEvent.click(handle);
    expect(size()).toBe("224px");
    // Then its own size again, as it asked: the reader's is forgotten.
    fireEvent.click(handle);
    expect(size()).toBe("24rem");
    await waitFor(() => expect(handle).toHaveAttribute("aria-valuenow", "38"));
    // From a width between two, the next above it.
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(size()).toBe("368px");
    fireEvent.click(handle);
    expect(size()).toBe("24rem");
  });

  it("follows a drag from where it was taken, and the click that ends a drag does not step", () => {
    render(<Layout />);
    const handle = screen.getByRole("separator");
    const at = (clientX: number) => ({ clientX, button: 0, pointerId: 1 });
    fireEvent.pointerDown(handle, at(616));
    expect(handle).toHaveAttribute("data-dragging");
    // The panel is after the bar: leftward widens it, by as far as the pointer goes.
    fireEvent.pointerMove(handle, at(596));
    expect(size()).toBe("404px");
    fireEvent.pointerMove(handle, at(656));
    expect(size()).toBe("344px");
    fireEvent.pointerUp(handle, at(656));
    fireEvent.click(handle, at(656));
    expect(size()).toBe("344px");
    expect(handle).not.toHaveAttribute("data-dragging");
  });

  it("takes a press that barely moves for a click, a finger's with more room than a mouse's", () => {
    render(<Layout />);
    const handle = screen.getByRole("separator");
    const at = (clientX: number, pointerType = "mouse") => ({
      clientX,
      button: 0,
      pointerId: 1,
      pointerType,
    });
    fireEvent.pointerDown(handle, at(616));
    fireEvent.pointerMove(handle, at(613));
    expect(size()).toBe("24rem");
    fireEvent.pointerUp(handle, at(613));
    fireEvent.click(handle, at(613));
    expect(size()).toBe("741px");

    // A finger may wander further: six pixels is still a tap, not a drag.
    fireEvent.pointerDown(handle, at(256, "touch"));
    fireEvent.pointerMove(handle, at(250, "touch"));
    expect(size()).toBe("741px");
    fireEvent.pointerUp(handle, at(250, "touch"));
    fireEvent.click(handle, at(250, "touch"));
    expect(size()).toBe("224px");
  });

  it("steps each pane of three within the room it shares with the pane beside it", async () => {
    render(
      <Split>
        <SplitPane
          name="sidebar"
          size="13rem"
          min="8rem"
          max="24rem"
          data-testid="sidebar"
        >
          Thumbnails
        </SplitPane>
        <SplitHandle aria-label="Resize the thumbnails" />
        <SplitPane min="16rem">Page</SplitPane>
        <SplitHandle aria-label="Resize the panel" />
        <SplitPane name="panel" size="24rem" min="14rem" data-testid="panel">
          Panel
        </SplitPane>
      </Split>,
    );
    const thumbnails = screen.getByRole("separator", {
      name: "Resize the thumbnails",
    });
    const panel = screen.getByRole("separator", { name: "Resize the panel" });
    const sidebar = () =>
      screen
        .getByTestId("sidebar")
        .style.getPropertyValue("--clover-split-size");
    // The page is 402px (1000 − 208 − 384 − two bars): the panel may take all but its
    // 16rem, not the split's whole width, which would squeeze the thumbnails.
    await waitFor(() => expect(panel).toHaveAttribute("aria-valuemax", "53"));
    fireEvent.click(panel);
    expect(size()).toBe("530px");
    fireEvent.click(panel);
    expect(size()).toBe("224px");
    fireEvent.click(panel);
    expect(size()).toBe("24rem");
    expect(sidebar()).toBe("13rem");

    // The thumbnails share the page's 402px in turn, up to their own 24rem at most.
    fireEvent.click(thumbnails);
    expect(sidebar()).toBe("354px");
    fireEvent.click(thumbnails);
    expect(sidebar()).toBe("128px");
    fireEvent.click(thumbnails);
    expect(sidebar()).toBe("13rem");
    expect(size()).toBe("24rem");
  });

  it("steps on from the width it was given, where the layout squeezes it below that", () => {
    render(<Layout />);
    const handle = screen.getByRole("separator");
    // Given no more than 300px, the panel stays under its own 24rem: still, it steps.
    squeeze = 300;
    fireEvent.click(handle);
    expect(size()).toBe("741px");
    fireEvent.click(handle);
    expect(size()).toBe("224px");
    fireEvent.click(handle);
    expect(size()).toBe("24rem");
    fireEvent.click(handle);
    expect(size()).toBe("741px");
  });

  it("lets go the second click of a double click, which lands where the bar was", () => {
    vi.useFakeTimers();
    const onBody = vi.fn();
    render(
      <Split>
        <SplitPane min="16rem">
          <button type="button" onClick={onBody} onPointerDown={onBody}>
            Body
          </button>
        </SplitPane>
        <SplitHandle />
        <SplitPane size="24rem" min="14rem" data-testid="panel">
          Panel
        </SplitPane>
      </Split>,
    );
    const handle = screen.getByRole("separator");
    const bodyButton = screen.getByRole("button", { name: "Body" });
    const at = (clientX: number) => ({
      clientX,
      clientY: 300,
      button: 0,
      pointerId: 1,
    });
    const click = (target: Element, clientX: number) => {
      fireEvent.pointerDown(target, at(clientX));
      fireEvent.pointerUp(target, at(clientX));
      fireEvent.click(target, at(clientX));
    };
    // The step moves the bar from under the pointer: the Body is there now.
    click(handle, 616);
    expect(size()).toBe("741px");
    click(bodyButton, 617);
    fireEvent.dblClick(bodyButton, at(617));
    expect(onBody).not.toHaveBeenCalled();
    expect(size()).toBe("741px");

    // Once a double click's time has passed, a click there is the Body's.
    vi.advanceTimersByTime(500);
    click(bodyButton, 617);
    expect(onBody).toHaveBeenCalled();

    // So it is as soon as the pointer moves away.
    onBody.mockClear();
    click(handle, 616);
    fireEvent.pointerMove(document.body, at(660));
    click(bodyButton, 660);
    expect(onBody).toHaveBeenCalled();

    // And a second click on the bar itself is a step of its own.
    click(handle, 616);
    click(handle, 616);
    expect(size()).toBe("741px");
  });

  it("neither steps nor drags from a press on its popover, which covers the next pane", () => {
    render(<Layout />);
    const handle = screen.getByRole("separator");
    const tip = handle.querySelector(".clover-tip")!;
    const at = (clientX: number) => ({ clientX, button: 0, pointerId: 1 });
    fireEvent.pointerDown(tip, at(700));
    expect(handle).not.toHaveAttribute("data-dragging");
    fireEvent.pointerMove(tip, at(640));
    fireEvent.pointerUp(tip, at(640));
    fireEvent.click(tip, at(640));
    expect(size()).toBe("24rem");
  });

  it("leaves a click its own handler, and steps not when that handler prevents it", () => {
    const onClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
    render(
      <Split>
        <SplitPane min="16rem">Body</SplitPane>
        <SplitHandle onClick={onClick} />
        <SplitPane size="24rem" min="14rem" data-testid="panel">
          Panel
        </SplitPane>
      </Split>,
    );
    fireEvent.click(screen.getByRole("separator"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(size()).toBe("24rem");
  });

  it("names itself in a popover with the same words as its name, hidden from assistive technology", () => {
    render(<Layout />);
    const handle = screen.getByRole("separator", { name: "Resize panels" });
    const tip = handle.querySelector(".clover-tip");
    expect(tip).toHaveTextContent("Resize panels");
    expect(tip).toHaveAttribute("aria-hidden", "true");
    expect(handle).not.toHaveAttribute("title");
  });

  it("names its popover as it is named, when given a name of its own", () => {
    render(
      <Split>
        <SplitPane>Body</SplitPane>
        <SplitHandle aria-label="Resize the thumbnails" />
        <SplitPane size="13rem">Thumbnails</SplitPane>
      </Split>,
    );
    const handle = screen.getByRole("separator", {
      name: "Resize the thumbnails",
    });
    expect(handle.querySelector(".clover-tip")).toHaveTextContent(
      "Resize the thumbnails",
    );
  });

  it("remembers the size under its storage key, for the same layout next time", async () => {
    const { unmount } = render(<Layout storageKey="test-split" />);
    fireEvent.keyDown(screen.getByRole("separator"), { key: "Home" });
    expect(JSON.parse(localStorage.getItem("test-split")!)).toEqual({
      panel: 224,
    });
    unmount();
    render(<Layout storageKey="test-split" />);
    await waitFor(() => expect(size()).toBe("224px"));
  });

  it("is not shown where it has nothing to move, and keeps its place in the row", () => {
    render(
      <Split>
        <SplitPane>One</SplitPane>
        <SplitHandle aria-label="Between two panes with no size" />
        <SplitPane>Two</SplitPane>
        <SplitHandle aria-label="Beside a pane held to one width" />
        <SplitPane size="12rem" min="12rem" max="12rem">
          Held
        </SplitPane>
        <SplitHandle aria-label="Beside a pane with room" />
        <SplitPane size="12rem" min="8rem" max="16rem">
          Free
        </SplitPane>
      </Split>,
    );
    const named = (name: string) =>
      document.querySelector(`[aria-label="${name}"]`) as HTMLElement;
    // Neither pane beside it has a size: there is nothing for it to resize.
    expect(named("Between two panes with no size")).toHaveAttribute(
      "data-still",
    );
    // Its pane's narrowest is its widest: no room to give or take.
    expect(named("Beside a pane held to one width")).toHaveAttribute(
      "data-still",
    );
    // Still a child of the row, never `hidden`: the panes do not shift as it goes.
    expect(named("Beside a pane held to one width").hidden).toBe(false);
    // A pane with room either way keeps its bar, and its value.
    const free = named("Beside a pane with room");
    expect(free).not.toHaveAttribute("data-still");
    expect(free).toHaveAttribute("aria-valuemin", "13");
    expect(free).toHaveAttribute("aria-valuemax", "19");
  });

  it("comes back once its pane has room again, and goes as it loses it", () => {
    function Scene({ max }: { max: string }) {
      return (
        <Split>
          <SplitPane min="16rem">Body</SplitPane>
          <SplitHandle />
          <SplitPane size="14rem" min="14rem" max={max} data-testid="panel">
            Panel
          </SplitPane>
        </Split>
      );
    }
    const { rerender } = render(<Scene max="14rem" />);
    const handle = document.querySelector(".clover-split-handle")!;
    expect(handle).toHaveAttribute("data-still");
    // A key moves nothing: its narrowest is its widest.
    fireEvent.keyDown(handle, { key: "End" });
    expect(size()).toBe("224px");

    // The page gives its pane room: the handle shows, and says how much.
    rerender(<Scene max="24rem" />);
    expect(handle).not.toHaveAttribute("data-still");
    expect(handle).toHaveAttribute("aria-valuemax", "38");
    fireEvent.keyDown(handle, { key: "End" });
    expect(size()).toBe("384px");

    rerender(<Scene max="14rem" />);
    expect(handle).toHaveAttribute("data-still");
  });

  it("goes with a pane the page hides, and comes back with it", async () => {
    function Scene({ hidden }: { hidden?: boolean }) {
      return (
        <Split>
          <SplitPane min="16rem">Body</SplitPane>
          <SplitHandle />
          <SplitPane size="24rem" min="14rem" hidden={hidden}>
            Panel
          </SplitPane>
        </Split>
      );
    }
    const { rerender } = render(<Scene hidden />);
    const handle = document.querySelector(
      ".clover-split-handle",
    ) as HTMLElement;
    // With its pane, before the page paints: never a bar beside nothing.
    expect(handle.hidden).toBe(true);
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();

    rerender(<Scene />);
    await waitFor(() => expect(handle.hidden).toBe(false));
    expect(screen.getByRole("separator")).toBe(handle);

    rerender(<Scene hidden />);
    await waitFor(() => expect(handle.hidden).toBe(true));
  });

  it("goes with the pane before it too, and with either of two", async () => {
    function Scene({ start, end }: { start?: boolean; end?: boolean }) {
      return (
        <Split>
          <SplitPane size="13rem" min="8rem" hidden={start}>
            Thumbnails
          </SplitPane>
          <SplitHandle aria-label="Resize the thumbnails" />
          <SplitPane min="16rem">Page</SplitPane>
          <SplitHandle aria-label="Resize the panel" />
          <SplitPane size="24rem" min="14rem" hidden={end}>
            Panel
          </SplitPane>
        </Split>
      );
    }
    const { rerender } = render(<Scene start />);
    const bar = (name: string) =>
      document.querySelector(`[aria-label="${name}"]`) as HTMLElement;
    expect(bar("Resize the thumbnails").hidden).toBe(true);
    expect(bar("Resize the panel").hidden).toBe(false);

    rerender(<Scene end />);
    await waitFor(() => expect(bar("Resize the panel").hidden).toBe(true));
    expect(bar("Resize the thumbnails").hidden).toBe(false);

    rerender(<Scene />);
    await waitFor(() => expect(bar("Resize the panel").hidden).toBe(false));
    expect(bar("Resize the thumbnails").hidden).toBe(false);
  });

  it("keeps a `hidden` of the page's own, whatever its panes do", async () => {
    function Scene({ hidden, bar }: { hidden?: boolean; bar: boolean }) {
      return (
        <Split>
          <SplitPane min="16rem">Body</SplitPane>
          <SplitHandle hidden={bar} />
          <SplitPane size="24rem" min="14rem" hidden={hidden}>
            Panel
          </SplitPane>
        </Split>
      );
    }
    const { rerender } = render(<Scene bar />);
    const handle = document.querySelector(
      ".clover-split-handle",
    ) as HTMLElement;
    expect(handle.hidden).toBe(true);
    rerender(<Scene bar hidden />);
    rerender(<Scene bar />);
    // Never brought back by the Split: the page hid it.
    await new Promise((done) => setTimeout(done, 0));
    expect(handle.hidden).toBe(true);

    // And one the page shows stays shown, as the page said.
    rerender(<Scene bar={false} hidden />);
    await new Promise((done) => setTimeout(done, 0));
    expect(handle.hidden).toBe(false);
  });

  it("reads lengths in px, rem and percent of the split", () => {
    expect(toPixels(320, 1000)).toBe(320);
    expect(toPixels("20px", 1000)).toBe(20);
    expect(toPixels("2rem", 1000)).toBe(32);
    expect(toPixels("25%", 1000)).toBe(250);
    expect(toPixels(undefined, 1000)).toBeUndefined();
  });
});

describe("a pane dragged on past its narrowest", () => {
  function Toggled() {
    const [shown, setShown] = useState(true);
    return (
      <>
        <PanelToggle
          open={shown}
          onOpenChange={setShown}
          controls="notes"
          label="Notes"
        />
        <Split>
          <SplitPane min="16rem">Body</SplitPane>
          <SplitHandle />
          <SplitPane
            id="notes"
            name="panel"
            size="24rem"
            min="14rem"
            hidden={!shown}
            data-testid="panel"
          >
            Notes
          </SplitPane>
        </Split>
      </>
    );
  }
  const at = (clientX: number) => ({ clientX, button: 0, pointerId: 1 });
  const panel = () => screen.getByTestId("panel");

  it("shuts past half its narrowest as its toggle shuts it, focus going to the toggle, which opens it at its width again (WCAG 2.5.7)", async () => {
    render(<Toggled />);
    const handle = screen.getByRole("separator");
    const toggle = screen.getByRole("button", { name: "Notes" });
    handle.focus();
    // The panel is 384px after the bar: its narrowest, 224px, 160px on; half that, 112px more.
    fireEvent.pointerDown(handle, at(614));
    fireEvent.pointerMove(handle, at(830));
    expect(size()).toBe("224px");
    // The code that slides it loads as the press begins: it holds at its narrowest until then.
    expect(panel()).not.toHaveAttribute("data-shutting");
    await loadShutting();
    fireEvent.pointerMove(handle, at(840));
    expect(panel()).toHaveAttribute("data-shutting", "right");
    fireEvent.pointerMove(handle, at(900));
    await waitFor(() => expect(panel().hidden).toBe(true));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(toggle).toHaveFocus());
    await waitFor(() => expect(panel()).not.toHaveAttribute("data-shutting"));
    fireEvent.pointerUp(handle, at(900));
    fireEvent.click(toggle);
    expect(panel().hidden).toBe(false);
    expect(size()).toBe("24rem");
  });

  it("holds a pane no toggle would open again at its narrowest", () => {
    render(<Layout />);
    const handle = screen.getByRole("separator");
    fireEvent.pointerDown(handle, at(616));
    fireEvent.pointerMove(handle, at(900));
    fireEvent.pointerUp(handle, at(900));
    expect(size()).toBe("224px");
    expect(panel().hidden).toBe(false);
    expect(panel()).not.toHaveAttribute("data-shutting");
  });
});

describe("a pane its toggle opens and shuts", () => {
  function Toggled({ animatePanes }: { animatePanes?: boolean }) {
    const [shown, setShown] = useState(true);
    return (
      <>
        <PanelToggle
          open={shown}
          onOpenChange={setShown}
          controls="notes"
          label="Notes"
        />
        <Split animatePanes={animatePanes}>
          <SplitPane min="16rem">Body</SplitPane>
          <SplitHandle />
          <SplitPane
            id="notes"
            name="panel"
            size="24rem"
            min="14rem"
            hidden={!shown}
            data-testid="panel"
          >
            Notes
          </SplitPane>
        </Split>
      </>
    );
  }
  const panel = () => screen.getByTestId("panel");
  let animate: ReturnType<typeof vi.fn>;
  beforeAll(() => loadShutting());
  beforeEach(() => {
    animate = vi.fn(() => ({
      finished: new Promise(() => undefined),
      cancel: vi.fn(),
    }));
    Object.defineProperty(Element.prototype, "animate", {
      configurable: true,
      value: animate,
    });
  });
  afterEach(() => {
    delete (Element.prototype as { animate?: unknown }).animate;
  });

  // By the attribute, which a browser with no `inert` of its own keeps too.
  it("slides it out as it shuts, by default, out of reach while it goes", async () => {
    withoutInert();
    render(<Toggled />);
    fireEvent.click(screen.getByRole("button", { name: "Notes" }));
    await waitFor(() => expect(panel()).toHaveAttribute("data-split-leaving"));
    expect(panel().hidden).toBe(true);
    expect(panel()).toHaveAttribute("inert");
    expect(animate.mock.contexts[0]).toBe(panel());
  });

  it("shows and hides it at once where the Split's animatePanes is false", async () => {
    render(<Toggled animatePanes={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Notes" }));
    await new Promise((done) => setTimeout(done, 0));
    expect(panel().hidden).toBe(true);
    expect(panel()).not.toHaveAttribute("data-split-leaving");
    expect(animate).not.toHaveBeenCalled();
  });
});
