/*
 * The Split's floating, as elements, under Preact as they ship: what
 * `components/Split/Split.floating.test.tsx` holds of `Split`, held of `<clover-split>`,
 * `<clover-split-pane>` and `<clover-panel-toggle>` too, so the two flavors behave as
 * one. A pane that does not fit beside the others floats over them, shut until its
 * toggle opens it; none is ever stacked, squeezed to nothing, or left without a toggle.
 */
import { fireEvent, waitFor, within } from "@testing-library/dom";

import { defineCloverElements } from "../define";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import tocJson from "../../fixtures/iiif-cookbook/0024-book-4-toc.json";
import { stubViewport } from "../../components/Canvas/testing/viewport";
import { floatsOf } from "../../components/Split/floats";
import { heedInert } from "../../components/Split/testing/inert";
import { initCloverI18n } from "../../i18n";
import { LOADING, loadCode } from "../testing/loadCode";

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
 * jsdom lays nothing out: every element is as wide as `width` says, which is all a split
 * measures of itself, and it measures again when told to, as its ResizeObserver would.
 */
let width = 320;
let viewport: ReturnType<typeof stubViewport>;
// Restored by itself: restoring every mock would undo the renderer's too.
let measured: { mockRestore(): void };
beforeAll(async () => {
  defineCloverElements({});
  await loadCode();
}, LOADING);
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  width = 320;
  viewport = stubViewport();
  measured = vi
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockImplementation(() => width);
});
afterEach(async () => {
  viewport.restore();
  measured.mockRestore();
  document.body.innerHTML = "";
  await Promise.resolve();
});

const split = () => document.querySelector<HTMLElement>("clover-split")!;
const pane = (id: string) => document.getElementById(id)!;
const side = () => pane("side");
const main = () => pane("main");
const bar = () => document.querySelector<HTMLElement>("clover-split-handle")!;
const washes = () => document.querySelectorAll(".clover-split-scrim");
const toggleOf = (id: string) =>
  document.querySelector<HTMLElement>(`button[aria-controls~="${id}"]`)!;
const activeElement = () => document.activeElement as HTMLElement;

/** The split as wide as `to`, measured again. */
const resize = (to: number) => {
  width = to;
  floatsOf(split()).arrange?.();
};

/** A pane floating over the others, shut, its toggle drawn. */
const floated = (id = "side") =>
  waitFor(() => {
    expect(pane(id)).toHaveAttribute("data-float", "over");
    expect(toggleOf(id)).not.toBeNull();
  });

/** A pane beside the others, as the page wrote it. */
const beside = (id = "side") =>
  waitFor(() => {
    expect(pane(id)).toHaveClass("clover-split-pane");
    expect(pane(id)).not.toHaveAttribute("data-float");
  });

/** A floating pane opened from its toggle, slid in. */
const open = async (id = "side") => {
  fireEvent.click(toggleOf(id));
  await waitFor(() => expect(pane(id)).toHaveAttribute("data-open", "true"));
};

/** A floating pane put away, slid out and out of the layout. */
const shut = (id = "side") =>
  waitFor(() => {
    expect(pane(id).hidden).toBe(true);
    expect(washes()).toHaveLength(0);
  });

const attribute = (name: string, value: string | undefined) =>
  value === undefined ? "" : value === "" ? ` ${name}` : ` ${name}="${value}"`;

/** Two panes and their bar: a main pane, and a sized one that may float. */
function sides({
  float,
  label,
  hidden,
  first,
  before = "",
  holds = `<a href="#top">In the side pane</a>`,
}: {
  float?: string;
  label?: string;
  hidden?: boolean;
  /** The sized pane before the other. */
  first?: boolean;
  /** Markup of the page's before the split. */
  before?: string;
  /** What the sized pane holds. */
  holds?: string;
} = {}) {
  const sized = `<clover-split-pane id="side" size="24rem" min="14rem"${attribute(
    "float",
    float,
  )}${attribute("label", label)}${hidden ? " hidden" : ""}>${holds}</clover-split-pane>`;
  const other = `<clover-split-pane id="main" min="16rem"><button type="button">In the main pane</button></clover-split-pane>`;
  document.body.innerHTML = `${before}<clover-split>${first ? sized : other}<clover-split-handle></clover-split-handle>${first ? other : sized}</clover-split>`;
}

describe("a clover-split's pane that floats", () => {
  it("sits beside the others where they fit: no toggle, nothing over anything", async () => {
    width = 1000;
    sides();
    await within(document.body).findByRole("separator");
    await beside();
    expect(split()).not.toHaveAttribute("data-float");
    expect(split()).not.toHaveAttribute("data-tight");
    expect(side().hidden).toBe(false);
    expect(side().style.minWidth).toBe("14rem");
    expect(document.querySelector("button[aria-controls]")).toBeNull();
    expect(document.querySelector(".clover-split-edge")).toBeNull();
  });

  it("floats where they do not fit: shut, its bar gone with it, its toggle on the split's edge", async () => {
    sides({ label: "Notes" });
    await floated();
    expect(split()).toHaveAttribute("data-float", "shut");
    expect(side()).toHaveAttribute("data-side", "end");
    expect(side().hidden).toBe(true);
    // As wide as its size once open, and with no minimum to hold over the others.
    expect(side().style.getPropertyValue("--clover-split-over")).toBe("24rem");
    expect(parseFloat(side().style.minWidth)).toBe(0);
    // The pane that stays is never hidden, and keeps its minimum.
    expect(main().hidden).toBe(false);
    expect(main().style.minWidth).toBe("16rem");

    const toggle = within(document.body).getByRole("button", { name: "Notes" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "side");
    const edge = toggle.closest(".clover-split-edge");
    expect(edge).toHaveAttribute("data-side", "end");
    // After the panes, as it is after them on the screen.
    expect(main().compareDocumentPosition(edge!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    await waitFor(() => expect(split()).toHaveAttribute("data-edges"));
    // A bar that sizes nothing is no stop for the keyboard.
    await waitFor(() => expect(bar().hidden).toBe(true));
    expect(within(document.body).queryByRole("separator")).toBeNull();
  });

  it("is named More information where it has no label of its own, and by an id of Clover's where the page gave none", async () => {
    document.body.innerHTML = `<clover-split>
      <clover-split-pane id="main" min="16rem">Main</clover-split-pane>
      <clover-split-pane size="24rem">Side</clover-split-pane>
    </clover-split>`;
    const toggle = await within(document.body).findByRole("button", {
      name: "More information",
    });
    const unnamed =
      document.querySelectorAll<HTMLElement>("clover-split-pane")[1];
    expect(unnamed.id).toMatch(/^split-pane-/);
    expect(toggle).toHaveAttribute("aria-controls", unnamed.id);
    // Beside the others again it has no need of a name: the page's markup is as it was.
    resize(1000);
    await waitFor(() => expect(unnamed).not.toHaveAttribute("data-float"));
    expect(unnamed).not.toHaveAttribute("id");
  });

  it("comes from the start where it is before the pane that stays, its toggle before the panes", async () => {
    sides({ first: true, label: "Pages" });
    await floated();
    expect(side()).toHaveAttribute("data-side", "start");
    const edge = within(document.body)
      .getByRole("button", { name: "Pages" })
      .closest(".clover-split-edge");
    expect(edge).toHaveAttribute("data-side", "start");
    // Before the panes, as it is before them on the screen: focus reaches it first.
    expect(split().firstElementChild).toBe(edge);
  });

  it("opens over the others from its toggle: in the layout, focus in it, the rest out of reach under its wash", async () => {
    sides();
    await floated();
    await open();
    expect(side().hidden).toBe(false);
    await waitFor(() => expect(split()).toHaveAttribute("data-float", "over"));
    // Over them it scrolls, and is no stop for it: its close button is one (WCAG 2.4.7).
    expect(side()).toHaveAttribute("tabindex", "-1");
    expect(toggleOf("side")).toHaveAttribute("aria-expanded", "true");
    expect(washes()).toHaveLength(1);
    expect(washes()[0]).toHaveAttribute("aria-hidden", "true");
    // What it covers: the other pane, the bar, and the edge its own toggle is on.
    expect(main()).toHaveAttribute("inert");
    expect(bar()).toHaveAttribute("inert");
    expect(toggleOf("side").closest(".clover-split-edge")).toHaveAttribute(
      "inert",
    );
    expect(side()).not.toHaveAttribute("inert");
    // With no Panel in it, it has a close button of its own, before what the page wrote
    // there, which takes focus.
    const close = within(side()).getByRole("button", { name: "Close" });
    expect(side().firstElementChild).toBe(close.closest(".clover-split-close"));
    await waitFor(() => expect(close).toHaveFocus());
  });

  it("is put away by Escape, one thing at a time: its close button's popover, then the pane, focus back on its toggle", async () => {
    sides();
    await floated();
    await open();
    const close = within(side()).getByRole("button", { name: "Close" });
    await waitFor(() => expect(close).toHaveFocus());
    // The button's name is in sight in its popover: this Escape puts that away.
    fireEvent.keyDown(close, { key: "Escape" });
    await new Promise((done) => setTimeout(done, 0));
    expect(toggleOf("side")).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(close, { key: "Escape" });
    await waitFor(() =>
      expect(toggleOf("side")).toHaveAttribute("aria-expanded", "false"),
    );
    await waitFor(() => expect(toggleOf("side")).toHaveFocus());
    await shut();
    expect(main()).not.toHaveAttribute("inert");
    expect(split()).toHaveAttribute("data-float", "shut");
  });

  it("is put away at once by Escape from a control with no popover of its own", async () => {
    sides();
    await floated();
    await open();
    const link = within(side()).getByRole("link");
    link.focus();
    fireEvent.keyDown(link, { key: "Escape" });
    await waitFor(() =>
      expect(toggleOf("side")).toHaveAttribute("aria-expanded", "false"),
    );
    await waitFor(() => expect(toggleOf("side")).toHaveFocus());
    await shut();
  });

  it("is put away by its close button, by a press on the wash beside it, and by its toggle", async () => {
    sides();
    await floated();
    await open();
    fireEvent.click(within(side()).getByRole("button", { name: "Close" }));
    await shut();
    expect(toggleOf("side")).toHaveAttribute("aria-expanded", "false");

    await open();
    await waitFor(() => expect(side()).toContainElement(activeElement()));
    // A press on the wash takes no focus, so focus is still in the pane to hand back.
    const press = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    washes()[0].dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    fireEvent.click(washes()[0]);
    await shut();
    expect(toggleOf("side")).toHaveFocus();

    await open();
    fireEvent.click(toggleOf("side"));
    await shut();
    expect(toggleOf("side")).toHaveAttribute("aria-expanded", "false");
  });

  it("goes back beside the others as the split widens, and floats shut again as it narrows", async () => {
    sides();
    await floated();
    await open();
    const close = within(side()).getByRole("button", { name: "Close" });
    await waitFor(() => expect(close).toHaveFocus());

    resize(1000);
    await beside();
    expect(side().hidden).toBe(false);
    await waitFor(() => expect(split()).not.toHaveAttribute("data-float"));
    await waitFor(() => expect(washes()).toHaveLength(0));
    expect(main()).not.toHaveAttribute("inert");
    await waitFor(() =>
      expect(document.querySelector("button[aria-controls]")).toBeNull(),
    );
    expect(document.querySelector(".clover-split-edge")).toBeNull();
    expect(side().querySelector(".clover-split-close")).toBeNull();
    await waitFor(() => expect(bar().hidden).toBe(false));
    // Its close button went with the floating: focus stays in the pane (WCAG 2.4.3).
    await waitFor(() => expect(within(side()).getByRole("link")).toHaveFocus());

    // Narrowed under focus in it: shut, and focus goes to its toggle.
    resize(320);
    await floated();
    expect(toggleOf("side")).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(toggleOf("side")).toHaveFocus());
    await shut();
  });

  it("floats at every width when told always, and below the width it names", async () => {
    width = 2000;
    sides({ float: "always" });
    await floated();

    document.body.innerHTML = "";
    width = 767;
    sides({ float: "48rem" });
    await floated();
    resize(768);
    await beside();
    expect(side().hidden).toBe(false);
    // A bare number is pixels.
    side().setAttribute("float", "900");
    await floated();
    side().setAttribute("float", "700");
    await beside();
  });

  it("floats by its bare attribute where the panes do not fit, a pane that has no size too", async () => {
    document.body.innerHTML = `<clover-split>
      <clover-split-pane id="main" min="16rem">Main</clover-split-pane>
      <clover-split-pane id="side" min="14rem" float>Side</clover-split-pane>
    </clover-split>`;
    await floated();
    resize(483);
    await beside();
    // Without it, a pane with no size and no Panel stays in the row.
    resize(320);
    await floated();
    side().removeAttribute("float");
    await beside();
    await waitFor(() => expect(split()).toHaveAttribute("data-tight"));
  });

  it.each(["false", "never"])(
    'never floats when its float is "%s": the two share the row, with no minimum to hold and no toggle',
    async (float) => {
      sides({ float });
      await beside();
      await waitFor(() => expect(split()).toHaveAttribute("data-tight"));
      expect(side().hidden).toBe(false);
      expect(split()).not.toHaveAttribute("data-float");
      // In proportion to the room each needs: 16rem and 14rem.
      await waitFor(() =>
        expect(main().style.getPropertyValue("--clover-split-share")).toBe(
          "256",
        ),
      );
      expect(side().style.getPropertyValue("--clover-split-share")).toBe("224");
      expect(parseFloat(main().style.minWidth)).toBe(0);
      expect(parseFloat(side().style.minWidth)).toBe(0);
      expect(document.querySelector("button[aria-controls]")).toBeNull();

      resize(483);
      await waitFor(() => expect(split()).not.toHaveAttribute("data-tight"));
      await waitFor(() => expect(main().style.minWidth).toBe("16rem"));
      expect(main().style.getPropertyValue("--clover-split-share")).toBe("");
    },
  );

  it("gives up a lone pane's minimum where the split is narrower than it", async () => {
    document.body.innerHTML = `<clover-split><clover-split-pane id="main" min="30rem">Alone</clover-split-pane></clover-split>`;
    await waitFor(() => expect(split()).toHaveAttribute("data-tight"));
    await waitFor(() => expect(parseFloat(main().style.minWidth)).toBe(0));
    expect(main().hidden).toBe(false);
    resize(480);
    await waitFor(() => expect(split()).not.toHaveAttribute("data-tight"));
    await waitFor(() => expect(main().style.minWidth).toBe("30rem"));
  });

  it("stays hidden where the page hides it, with no toggle, until the page shows it", async () => {
    sides({ hidden: true });
    await waitFor(() => expect(side()).toHaveAttribute("data-float", "over"));
    expect(side().hidden).toBe(true);
    // Nothing floats that a toggle could open: the split says none does.
    await new Promise((done) => setTimeout(done, 50));
    expect(document.querySelector("button[aria-controls]")).toBeNull();
    expect(split()).not.toHaveAttribute("data-float");
    expect(split()).not.toHaveAttribute("data-edges");

    // A script of the page's that shows it is taken as opening it: over the others.
    side().hidden = false;
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    expect(toggleOf("side")).toHaveAttribute("aria-expanded", "true");
    expect(washes()).toHaveLength(1);
    // And one that hides it, as putting it away.
    side().hidden = true;
    await shut();
    await waitFor(() =>
      expect(document.querySelector("button[aria-controls]")).toBeNull(),
    );
  });

  it("floats two panes from their own sides, each with its toggle, one open at a time under one wash", async () => {
    document.body.innerHTML = `<clover-split>
      <clover-split-pane id="pages" size="12rem" label="Pages">Pages</clover-split-pane>
      <clover-split-handle></clover-split-handle>
      <clover-split-pane id="main" min="16rem">Main</clover-split-pane>
      <clover-split-handle></clover-split-handle>
      <clover-split-pane id="notes" size="24rem" label="Notes">Notes</clover-split-pane>
    </clover-split>`;
    await floated("pages");
    await floated("notes");
    expect(pane("pages")).toHaveAttribute("data-side", "start");
    expect(pane("notes")).toHaveAttribute("data-side", "end");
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
    // Both bars go: each is beside a pane that lies over the others.
    await waitFor(() =>
      expect(
        [...document.querySelectorAll<HTMLElement>("clover-split-handle")].map(
          (handle) => handle.hidden,
        ),
      ).toEqual([true, true]),
    );

    await open("pages");
    expect(washes()).toHaveLength(1);
    // The other toggle is under the wash with the rest, out of reach.
    expect(toggleOf("notes").closest("[inert]")).not.toBeNull();
    fireEvent.click(
      within(pane("pages")).getByRole("button", { name: "Close" }),
    );
    await shut("pages");
    await open("notes");
    expect(washes()).toHaveLength(1);
    expect(pane("pages").hidden).toBe(true);
  });
});

describe("a floating clover-split-pane with a clover-panel-toggle of the page's own", () => {
  const TOGGLE = `<p><clover-panel-toggle controls="side" label="Notes"></clover-panel-toggle></p>`;
  const toggle = () =>
    within(document.body).getByRole("button", { name: "Notes" });
  /** What the page hears of the toggle: each `clover-open-change`'s `open`. */
  const hears = () => {
    const told = vi.fn();
    document.body.addEventListener("clover-open-change", (event) =>
      told((event as CustomEvent).detail.open),
    );
    return told;
  };

  it("is opened and put away by that toggle, and the split draws none of its own", async () => {
    sides({ before: TOGGLE });
    const told = hears();
    await floated();
    expect(side().hidden).toBe(true);
    // The split draws one until the page's is there to stand in for it.
    await waitFor(() => {
      expect(document.querySelector(".clover-split-edge")).toBeNull();
      expect(split()).not.toHaveAttribute("data-edges");
    });
    expect(
      within(document.body).getAllByRole("button", { name: "Notes" }),
    ).toHaveLength(1);
    // Over the others it is shut, whatever the page wrote of it.
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(toggle()).toHaveAttribute("aria-controls", "side");
    expect(toggle().closest("clover-panel-toggle")).not.toBeNull();

    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(told).toHaveBeenCalledTimes(1);
    expect(told).toHaveBeenLastCalledWith(true);

    fireEvent.click(toggle());
    await waitFor(() =>
      expect(toggle()).toHaveAttribute("aria-expanded", "false"),
    );
    expect(told).toHaveBeenCalledTimes(2);
    expect(told).toHaveBeenLastCalledWith(false);
    await shut();
    expect(document.querySelector(".clover-split-edge")).toBeNull();
  });

  it("tells its page once of a press made the moment it stands in for the split's own toggle", async () => {
    sides({ before: TOGGLE });
    const told = hears();
    await floated();
    // Pressed as soon as the split draws no toggle of its own, before the next frame.
    await waitFor(() =>
      expect(document.querySelector(".clover-split-edge")).toBeNull(),
    );
    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    await new Promise((done) => setTimeout(done, 100));
    expect(told.mock.calls).toEqual([[true]]);
  });

  it("leaves the pane as it is where the page cancels its clover-open-change", async () => {
    sides({ before: TOGGLE });
    await floated();
    document.body.addEventListener(
      "clover-open-change",
      (event) => event.preventDefault(),
      { once: true },
    );
    fireEvent.click(toggle());
    await new Promise((done) => setTimeout(done, 50));
    expect(side().hidden).toBe(true);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
  });

  it("tells its page as the pane is put away by anything else, so the pane is hidden beside the others too", async () => {
    sides({ before: TOGGLE });
    const told = hears();
    await floated();
    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    told.mockClear();

    const link = within(side()).getByRole("link");
    link.focus();
    fireEvent.keyDown(link, { key: "Escape" });
    await waitFor(() => expect(told).toHaveBeenCalledWith(false));
    expect(told).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(toggle()).toHaveFocus());
    await shut();

    // Beside the others it is as its toggle left it: hidden, until the toggle shows it.
    resize(1000);
    await beside();
    expect(side().hidden).toBe(true);
    await waitFor(() =>
      expect(toggle()).toHaveAttribute("aria-expanded", "false"),
    );
    await waitFor(() => expect(bar().hidden).toBe(true));
    fireEvent.click(toggle());
    await waitFor(() => expect(side().hidden).toBe(false));
    await waitFor(() =>
      expect(toggle()).toHaveAttribute("aria-expanded", "true"),
    );
    await waitFor(() => expect(bar().hidden).toBe(false));
    expect(told).toHaveBeenLastCalledWith(true);
  });

  it("never tells its page as the pane comes to float, or goes back beside the others", async () => {
    width = 1000;
    sides({ before: TOGGLE });
    const told = hears();
    await beside();
    await waitFor(() =>
      expect(toggle()).toHaveAttribute("aria-expanded", "true"),
    );
    resize(320);
    await floated();
    expect(side().hidden).toBe(true);
    await waitFor(() =>
      expect(toggle()).toHaveAttribute("aria-expanded", "false"),
    );
    resize(1000);
    await beside();
    expect(side().hidden).toBe(false);
    await waitFor(() =>
      expect(toggle()).toHaveAttribute("aria-expanded", "true"),
    );
    expect(told).not.toHaveBeenCalled();
  });

  it("opens the pane too where it names what the pane holds, both in its aria-controls", async () => {
    sides({
      before: `<p><clover-panel-toggle controls="inner" label="Notes"></clover-panel-toggle></p>`,
      holds: `<div id="inner"><a href="#top">In the side pane</a></div>`,
    });
    await waitFor(() => expect(side()).toHaveAttribute("data-float", "over"));
    await waitFor(() =>
      expect(toggle()).toHaveAttribute("aria-controls", "inner side"),
    );
    await new Promise((done) => setTimeout(done, 50));
    expect(document.querySelector(".clover-split-edge")).toBeNull();
    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(pane("inner").hidden).toBe(false);
    // Named for what it holds, the pane itself is not the toggle's to hide.
    expect(floatsOf(split()).toggled.has(side())).toBe(true);
    expect(floatsOf(split()).named.has(side())).toBe(false);

    // Put away, what it names is hidden with it: beside the others, the pane shows
    // without it, as the toggle left it.
    fireEvent.click(toggle());
    await shut();
    expect(pane("inner").hidden).toBe(true);
    resize(1000);
    await beside();
    expect(side().hidden).toBe(false);
    expect(pane("inner").hidden).toBe(true);
  });

  it("opens a pane the page hides, which no toggle of the split's would", async () => {
    sides({ before: TOGGLE, hidden: true });
    await waitFor(() => expect(side()).toHaveAttribute("data-float", "over"));
    await waitFor(() => expect(split()).toHaveAttribute("data-float", "shut"));
    expect(side().hidden).toBe(true);
    fireEvent.click(toggle());
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    expect(side().hidden).toBe(false);
    // Opened over the others, it shows beside them too.
    resize(1000);
    await beside();
    expect(side().hidden).toBe(false);
  });
});

describe("a clover-split with Clover's parts in its panes", () => {
  type WithContent = HTMLElement & { iiifContent: unknown };
  /** A `<clover-root>` holding `html`, its content set as a property, on the page. */
  function root(html: string) {
    const element = document.createElement("clover-root") as WithContent;
    element.innerHTML = html;
    element.iiifContent = bookJson;
    document.body.append(element);
    return element;
  }
  const canvasToggle = (name: string) =>
    within(document.body).findByRole("button", { name }, { timeout: 4000 });

  it("has the clover-body draw the toggle of the clover-panel's pane among its controls, and the panel close it", async () => {
    // No size and no `float`: it floats for the panel it holds.
    root(`<clover-split>
      <clover-split-pane id="main" min="16rem"><clover-body></clover-body></clover-split-pane>
      <clover-split-handle></clover-split-handle>
      <clover-split-pane id="side"><clover-panel></clover-panel></clover-split-pane>
    </clover-split>`);
    // On the split's edge until the Body's controls are there to hold it.
    await waitFor(() => {
      expect(
        document.querySelector(".clover-body button[aria-controls~=side]"),
      ).not.toBeNull();
      expect(document.querySelector(".clover-split-edge")).toBeNull();
      expect(split()).not.toHaveAttribute("data-edges");
    });
    const toggle = await canvasToggle("More information");
    expect(toggle.closest(".clover-body")).not.toBeNull();
    expect(side()).toHaveAttribute("data-float", "over");
    expect(toggle).toHaveAttribute("aria-controls", "side");
    // The pane that holds the Body stays, whatever else is in the row.
    expect(main()).not.toHaveAttribute("data-float");

    fireEvent.click(toggle);
    await waitFor(() => expect(side()).toHaveAttribute("data-open", "true"));
    // The panel's close button is the pane's: it draws none of its own.
    const close = await within(side()).findByRole("button", {
      name: "Close information panel",
    });
    await waitFor(() =>
      expect(side().querySelector(".clover-split-close")).toBeNull(),
    );
    await waitFor(() => expect(side()).toContainElement(activeElement()));
    fireEvent.click(close);
    await waitFor(() =>
      expect(
        within(document.body).getByRole("button", {
          name: "More information",
        }),
      ).toHaveAttribute("aria-expanded", "false"),
    );
    await shut();
  });

  it("hands focus from its own close button to the panel's, as a clover-panel is drawn in the open pane", async () => {
    root(`<clover-split>
      <clover-split-pane id="main" min="16rem">Main</clover-split-pane>
      <clover-split-pane id="side" size="24rem"></clover-split-pane>
    </clover-split>`);
    await floated();
    await open();
    // With no panel in it yet, the pane's own close button, which takes focus.
    const own = await within(side()).findByRole("button", { name: "Close" });
    await waitFor(() => expect(own).toHaveFocus());

    side().append(document.createElement("clover-panel"));
    // The panel's close button is the pane's now: one control that puts it away, and
    // focus in the panel, never left on the page as the pane's own goes (WCAG 2.4.3).
    const close = await within(side()).findByRole(
      "button",
      { name: "Close information panel" },
      { timeout: 4000 },
    );
    await waitFor(() =>
      expect(side().querySelector(".clover-split-close")).toBeNull(),
    );
    await waitFor(() =>
      expect(side().querySelector("clover-panel")).toContainElement(
        activeElement(),
      ),
    );
    expect(side()).toHaveAttribute("data-open", "true");
    fireEvent.click(close);
    await shut();
  });

  it("has the clover-body draw the toggles of a split around its own, each on its side", async () => {
    root(`<clover-split id="outer">
      <clover-split-pane id="pages" size="12rem" label="Pages">Pages</clover-split-pane>
      <clover-split-handle></clover-split-handle>
      <clover-split-pane id="middle">
        <clover-split id="inner">
          <clover-split-pane min="16rem"><clover-body></clover-body></clover-split-pane>
          <clover-split-handle></clover-split-handle>
          <clover-split-pane id="panel" size="24rem"><clover-panel></clover-panel></clover-split-pane>
        </clover-split>
      </clover-split-pane>
    </clover-split>`);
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
    // The pane that holds the split with the Body in it stays, as the Body's own does.
    expect(pane("middle")).not.toHaveAttribute("data-float");

    // The outer pane open covers the inner split whole, its toggles with it.
    fireEvent.click(pages);
    await waitFor(() =>
      expect(pane("pages")).toHaveAttribute("data-open", "true"),
    );
    expect(pane("inner").closest("[inert]")).not.toBeNull();
    fireEvent.click(
      await within(pane("pages")).findByRole("button", { name: "Close" }),
    );
    await shut("pages");
  });

  it("draws the toggle on its own edge where the clover-body draws no controls", async () => {
    root(`<clover-split>
      <clover-split-pane id="main" min="16rem"><clover-body controls="false"></clover-body></clover-split-pane>
      <clover-split-handle></clover-split-handle>
      <clover-split-pane id="side" size="24rem"><clover-panel></clover-panel></clover-split-pane>
    </clover-split>`);
    const toggle = await canvasToggle("More information");
    expect(toggle.closest(".clover-split-edge")).toHaveAttribute(
      "data-side",
      "end",
    );
    expect(toggle.closest(".clover-body")).toBeNull();
  });
});

/*
 * With no section left, the panel went and its pane stayed open over the Body, which was out
 * of reach with nothing over it, its alert unheard (WCAG 2.1.1, 2.4.3, 4.1.3).
 */
describe("a floating clover-split-pane whose clover-panel has nothing left to show", () => {
  let jsdoms: () => void;
  beforeEach(() => {
    jsdoms = heedInert();
  });
  afterEach(() => jsdoms());

  type Rooted = HTMLElement & { iiifContent: unknown; request: unknown };
  /** A Body and a sized pane that holds a panel, over the next resource as `fetch` gives it. */
  const layout = (
    fetch: () => Promise<Response>,
    { sections, beside = "" }: { sections?: string; beside?: string } = {},
  ) => {
    const element = document.createElement("clover-root") as Rooted;
    element.innerHTML = `<clover-split>
      <clover-split-pane id="main" min="16rem"><clover-body></clover-body></clover-split-pane>
      <clover-split-handle></clover-split-handle>
      <clover-split-pane id="side" size="24rem">
        <!-- What the page says of it. -->${beside}
        <div><clover-panel${attribute("sections", sections)}></clover-panel></div>
      </clover-split-pane>
    </clover-split>`;
    element.request = { fetch };
    return element;
  };
  const body = () => document.querySelector<HTMLElement>(".clover-body")!;
  const close = () =>
    within(side()).getByRole("button", { name: "Close information panel" });
  /** The pane open over the Body, focus in the panel. */
  const opened = async () => {
    await floated();
    await waitFor(() =>
      expect(side().querySelector(".clover-panel")).not.toBeNull(),
    );
    await open();
    await waitFor(() =>
      expect(side().querySelector(".clover-panel")).toContainElement(
        activeElement(),
      ),
    );
    expect(body().closest("[inert]")).not.toBeNull();
  };
  const answer = (json: object, id: string) =>
    new Response(JSON.stringify({ ...json, id }));

  it("closes where the next resource fails, focus on the Body's alert", async () => {
    const root = layout(async () => new Response("", { status: 404 }));
    root.iiifContent = bookJson;
    document.body.append(root);
    await opened();
    root.iiifContent = "https://example.org/missing.json";
    const alert = await within(document.body).findByRole("alert");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(alert.closest("[inert]")).toBeNull();
    await shut();
  });

  it("stays while the next one loads, focus in it, and closes where that has none of its sections", async () => {
    let come: (response: Response) => void = () => {};
    const root = layout(() => new Promise<Response>((go) => (come = go)), {
      sections: "[&quot;contents&quot;]",
    });
    root.iiifContent = tocJson;
    document.body.append(root);
    await opened();
    root.iiifContent = "https://example.org/toc.json";
    await waitFor(() => expect(body()).toHaveAttribute("aria-busy", "true"));
    expect(side()).toHaveAttribute("data-open", "true");
    await waitFor(() => expect(close()).toHaveFocus());
    // One close button, the panel's, all the while, and no list of tabs with none in it.
    expect(side().querySelector(".clover-split-close")).toBeNull();
    expect(within(side()).queryByRole("tablist")).toBeNull();
    come(answer(tocJson, "https://example.org/toc.json"));
    await within(side()).findByRole("tab", { name: "Contents" });
    expect(close()).toHaveFocus();

    root.iiifContent = "https://example.org/book.json";
    await waitFor(() => expect(body()).toHaveAttribute("aria-busy", "true"));
    come(answer(bookJson, "https://example.org/book.json"));
    await waitFor(() => expect(body()).toHaveAttribute("aria-busy", "false"));
    await waitFor(() => expect(body()).toContainElement(activeElement()));
    expect(body().closest("[inert]")).toBeNull();
    await shut();
  });

  it("stays, with a close button of its own, where it holds something else of the page's", async () => {
    const root = layout(async () => new Response("", { status: 404 }), {
      beside: "<p>Hours: 9 to 5</p>",
    });
    root.iiifContent = bookJson;
    document.body.append(root);
    await opened();
    root.iiifContent = "https://example.org/missing.json";
    const own = await within(side()).findByRole("button", { name: "Close" });
    expect(side()).toHaveAttribute("data-open", "true");
    expect(side()).toContainElement(activeElement());
    fireEvent.click(own);
    await shut();
    expect(await within(document.body).findByRole("alert")).toBeVisible();
  });
});
