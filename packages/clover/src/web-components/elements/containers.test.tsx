/*
 * The containers as elements (AGENTS.md, "The containers"), under Preact as they ship:
 * the panel and its tabs, the toggle that shows and hides it, the Split's three, and what
 * the page hands a part as markup (slots) or as functions that return a node.
 */
import { fireEvent, waitFor, within } from "@testing-library/dom";

import { defineCloverElements } from "../define";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import articlesJson from "../../fixtures/iiif-cookbook/0025-newspaper-article-index.json";
import pagedJson from "../../fixtures/mocks/paged/manifest.json";
import { SEARCH_V2, manifest, v2Pages } from "../../fixtures/search";
import { stubViewport } from "../../components/Canvas/testing/viewport";
import { loadShutting, toPixels } from "../../components/Split/splitting";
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

const ASSETS = {};

let viewport: ReturnType<typeof stubViewport>;
beforeAll(async () => {
  defineCloverElements(ASSETS);
  await loadCode();
}, LOADING);
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
  localStorage.clear();
});
afterEach(async () => {
  viewport.restore();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  await Promise.resolve();
});

type WithContent = HTMLElement & { iiifContent: unknown };

/** A `<clover-root>` holding `html`, its content set as a property, on the page. */
function root(html: string, content: unknown = pagedJson) {
  const element = document.createElement("clover-root") as WithContent;
  element.innerHTML = html;
  element.iiifContent = content;
  document.body.append(element);
  return element;
}

describe("The panel and its tabs, as elements", () => {
  it("draws the sections Clover has data for, with no tabs of the page's", async () => {
    const element = root(`<clover-panel></clover-panel>`);
    const tablist = await within(element).findByRole("tablist");
    // About first; the others once the panel has read what the Manifest holds.
    await within(tablist).findByRole("tab", { name: "Contents" });
    expect(within(tablist).getAllByRole("tab")[0]).toHaveTextContent("About");
  });

  it("keeps to the sections its sections attribute names, and says them as labels asks", async () => {
    const element = root(
      `<clover-panel sections='["contents","annotations"]' labels='{"contents":"Chapters"}'></clover-panel>`,
    );
    const tablist = await within(element).findByRole("tablist");
    // Those two, in Clover's order, with no About: this Manifest has Ranges and
    // annotations.
    await waitFor(() =>
      expect(
        within(tablist)
          .getAllByRole("tab")
          .map((tab) => tab.textContent),
      ).toEqual(["Chapters", "Annotations"]),
    );
  });

  it("says a section in the language its labels give, marked with it", async () => {
    document.documentElement.lang = "en";
    const element = root(
      `<clover-panel sections='["contents"]' labels='{"contents":{"de":"Kapitel"}}'></clover-panel>`,
    );
    const tablist = await within(element).findByRole("tablist");
    const tab = within(tablist).getByRole("tab", { name: "Kapitel" });
    // German on an English page, so the tab says which language it is in (WCAG 3.1.2).
    await waitFor(() =>
      expect(within(tab).getByText("Kapitel")).toHaveAttribute("lang", "de"),
    );
  });

  it("draws a tab for each clover-tab, moving its content into its section as it first opens", async () => {
    const element = root(`
      <clover-panel>
        <clover-tab value="about" label="About"><clover-about heading-level="3"></clover-about></clover-tab>
        <clover-tab value="notes"><span slot="label">Notes <em>2</em></span><p id="notes">My notes</p></clover-tab>
      </clover-panel>
    `);
    const tablist = await within(element).findByRole("tablist");
    const tabs = within(tablist).getAllByRole("tab");
    // The label's markup, as a copy: the page's own stays in the tab, hidden.
    expect(tabs.map((tab) => tab.textContent)).toEqual(["About", "Notes 2"]);
    expect(tabs[1].querySelector("em")).not.toBeNull();
    const notes = document.getElementById("notes")!;
    expect(notes.closest("clover-tab")).not.toBeNull();

    const chosen = vi.fn();
    element.addEventListener("clover-value-change", (event) =>
      chosen((event as CustomEvent).detail),
    );
    fireEvent.click(tabs[1]);
    expect(chosen).toHaveBeenCalledWith({ value: "notes" });
    // The page's own node, not a copy, now in its section.
    await waitFor(() => expect(notes.closest("clover-tab")).toBeNull());
    expect(notes.closest('[role="tabpanel"]')).not.toBeNull();
    expect(document.querySelectorAll("#notes")).toHaveLength(1);
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");

    // Its value changed by the page shows that tab.
    element.querySelector("clover-panel")!.setAttribute("value", "about");
    await waitFor(() =>
      expect(tabs[0]).toHaveAttribute("aria-selected", "true"),
    );
  });

  it("names a clover-tab with no words of its own by its value, or its place", async () => {
    const element = root(`
      <clover-panel>
        <clover-tab><p>First</p></clover-tab>
        <clover-tab value="facts" label=" "><p>Second</p></clover-tab>
        <clover-tab label="Credit"><p>Third</p></clover-tab>
      </clover-panel>
    `);
    const tablist = await within(element).findByRole("tablist");
    const [first, , third] = ["0", "facts", "Credit"].map((name) =>
      within(tablist).getByRole("tab", { name }),
    );
    expect(first).toHaveAttribute("aria-selected", "true");
    fireEvent.click(third);
    await waitFor(() => expect(third).toHaveAttribute("aria-selected", "true"));
    expect(first).toHaveAttribute("aria-selected", "false");
  });

  it("closes as the page lets it, hiding what its toggle shows, or itself", async () => {
    const element = root(`<clover-panel closable></clover-panel>`);
    const panel = element.querySelector("clover-panel") as HTMLElement;
    const close = await within(element).findByRole("button", {
      name: "Close information panel",
    });
    panel.addEventListener("clover-close", (event) => event.preventDefault(), {
      once: true,
    });
    fireEvent.click(close);
    expect(panel.hidden).toBe(false);
    fireEvent.click(close);
    expect(panel.hidden).toBe(true);
  });
});

/*
 * The Panel holds its own section as an element too, as React's does given
 * `defaultValue` (Mat, 2026-12-19: "Match React"): what opens Search and Contents in
 * React (`Search.test.tsx`, "Search in the Panel"; `Panel.test.tsx`, "A Range's region
 * picked") opens them here, ahead of `value` and after a tab was chosen.
 */
describe("The panel's open section, as an element", () => {
  type Searched = WithContent & {
    request: { fetch: ReturnType<typeof answers> };
  };

  /** Content Search's answers for the book: three hits for "bird", and no other query. */
  const answers = () =>
    vi.fn(async (url: string) => {
      const body = (v2Pages as Record<string, unknown>)[url];
      return body === undefined
        ? new Response("missing", { status: 404 })
        : new Response(JSON.stringify(body), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
    });

  /** A root over a book with a search service, searching for `query` where one is given. */
  function searchable(html: string, query?: string) {
    const element = document.createElement("clover-root") as Searched;
    if (query) element.setAttribute("search-query", query);
    element.request = { fetch: answers() };
    element.innerHTML = html;
    element.iiifContent = manifest([{ id: SEARCH_V2, type: "SearchService2" }]);
    document.body.append(element);
    return element;
  }

  const tab = (element: HTMLElement, name: string) =>
    within(element).findByRole("tab", { name });
  const selected = async (element: HTMLElement, name: string) =>
    waitFor(async () =>
      expect(await tab(element, name)).toHaveAttribute("aria-selected", "true"),
    );
  /** The search for `query` asked of the service. */
  const asked = (element: Searched, query: string) =>
    waitFor(() =>
      expect(element.request.fetch).toHaveBeenCalledWith(
        `${SEARCH_V2}?q=${query}`,
        expect.anything(),
      ),
    );

  it("opens on Search for a search it did not start, ahead of its value, focus left where it was", async () => {
    const element = searchable(
      `<clover-panel sections='["about","search"]' value="about"></clover-panel>`,
      "bird",
    );
    await selected(element, "Search");
    expect(await within(element).findByText("3 results")).toBeInTheDocument();
    expect(document.activeElement).toBe(document.body);
  });

  it("opens on its value where no search runs, and on Search as one starts, whatever tab was chosen before", async () => {
    const element = searchable(
      `<clover-panel sections='["about","search"]' value="search"></clover-panel>`,
    );
    await selected(element, "Search");
    const chosen = vi.fn();
    element.addEventListener("clover-value-change", (event) =>
      chosen((event as CustomEvent).detail),
    );
    fireEvent.click(await tab(element, "About"));
    await selected(element, "About");
    expect(chosen).toHaveBeenCalledWith({ value: "about" });

    // A search from outside its Search section: the root's own, started by the page.
    element.setAttribute("search-query", "bird");
    await asked(element, "bird");
    await selected(element, "Search");
    // The reader chose no tab then, so the page is told of none.
    expect(chosen).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(document.body);

    // And where the reader goes next is theirs, until another search.
    fireEvent.click(await tab(element, "About"));
    await selected(element, "About");
    element.setAttribute("search-query", "wren");
    await asked(element, "wren");
    await selected(element, "Search");
  });

  it("moves to the tab its value names as the page changes it, and still opens Search for a search after", async () => {
    const element = searchable(
      `<clover-panel sections='["about","search"]'></clover-panel>`,
    );
    const panel = element.querySelector("clover-panel")!;
    await selected(element, "About");
    const chosen = vi.fn();
    element.addEventListener("clover-value-change", chosen);

    panel.setAttribute("value", "search");
    await selected(element, "Search");
    // The page's own move: no choice of the reader's to tell it of, and no focus moved.
    expect(chosen).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.body);

    // Moved by the page, it is the Panel's own section still: the reader's choice
    // stands over it, and a search opens Search.
    fireEvent.click(await tab(element, "About"));
    await selected(element, "About");
    expect(chosen).toHaveBeenCalledTimes(1);
    element.setAttribute("search-query", "bird");
    await asked(element, "bird");
    await selected(element, "Search");

    // And the page moves it again, from where the search left it.
    panel.setAttribute("value", "about");
    await selected(element, "About");
    expect(chosen).toHaveBeenCalledTimes(1);
  });

  it("opens Contents as a Range's region is picked, ahead of its value, and moves no focus", async () => {
    // Cookbook 0025: an article's column, picked on the Canvas.
    const element = root(
      `<clover-panel layout="accordion" value="about"></clover-panel>`,
      articlesJson,
    ) as WithContent & { clover: any };
    const about = await within(element).findByRole("button", {
      name: "About",
    });
    expect(about).toHaveAttribute("aria-expanded", "true");
    await waitFor(() =>
      expect(element.clover?.store.get().regions).toBeTruthy(),
    );
    const region = element.clover.store
      .get()
      .regions.entries.find((entry: any) => entry.place?.index === 2);
    const before = document.activeElement;
    element.clover.selectAnnotation(region.id);
    await waitFor(async () =>
      expect(
        await within(element).findByRole("button", { name: "Contents" }),
      ).toHaveAttribute("aria-expanded", "true"),
    );
    const nav = await within(element).findByRole("navigation", {
      name: "Contents",
    });
    expect(
      within(nav).getByRole("radio", { name: "Tagesneuigkeiten" }),
    ).toBeChecked();
    expect(document.activeElement).toBe(before);
  });
});

describe("The panel's toggle, as an element", () => {
  it("is one of the Body's controls in a clover-body, showing and hiding its target", async () => {
    const element = root(
      `<clover-body><clover-panel-toggle controls="info"></clover-panel-toggle></clover-body>
       <clover-panel id="info"></clover-panel>`,
      bookJson,
    );
    const info = document.getElementById("info")!;
    // The Body's code loads first, the Canvas with it.
    const toggle = await within(element).findByRole(
      "button",
      { name: "More information" },
      { timeout: 4000 },
    );
    // Drawn by the Body, in its cluster, not where the page wrote the element.
    expect(toggle.closest(".clover-canvas")).not.toBeNull();
    expect(toggle.closest("clover-panel-toggle")).toBeNull();
    expect(toggle).toHaveAttribute("aria-controls", "info");
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const changes = vi.fn();
    element.addEventListener("clover-open-change", (event) =>
      changes((event as CustomEvent).detail),
    );
    fireEvent.click(toggle);
    expect(changes).toHaveBeenCalledWith({ open: false });
    expect(info.hidden).toBe(true);
    await waitFor(() =>
      expect(toggle).toHaveAttribute("aria-expanded", "false"),
    );

    // The page showing the panel itself is followed.
    info.hidden = false;
    await waitFor(() =>
      expect(toggle).toHaveAttribute("aria-expanded", "true"),
    );
    // Canceled, nothing changes.
    element.addEventListener(
      "clover-open-change",
      (event) => event.preventDefault(),
      { once: true },
    );
    fireEvent.click(toggle);
    expect(info.hidden).toBe(false);
  });

  it("is a button of its own anywhere else", async () => {
    document.body.innerHTML = `<clover-panel-toggle controls="more"></clover-panel-toggle><div id="more" hidden>More</div>`;
    const toggle = await within(document.body).findByRole("button", {
      name: "More information",
    });
    expect(toggle.closest("clover-panel-toggle")).not.toBeNull();
    // Shut, as the page wrote its target.
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(document.getElementById("more")!.hidden).toBe(false);
  });
});

describe("The Split, as elements", () => {
  /*
   * jsdom lays nothing out: a 1000px split, its bars 3px, each sized pane as wide as its
   * size says, the others sharing the rest, left to right (as `Split.test.tsx` has it).
   */
  const ACROSS = 1000;
  const unsized = (node: Element) =>
    node.classList.contains("clover-split-pane") &&
    !node.hasAttribute("data-sized");
  const widthOf = (element: HTMLElement): number => {
    if (element.classList.contains("clover-split-handle")) return 3;
    if (!element.classList.contains("clover-split-pane")) return 0;
    if (!unsized(element)) {
      const size = element.style.getPropertyValue("--clover-split-size");
      return toPixels(size, ACROSS) ?? 0;
    }
    const siblings = Array.from(
      element.parentElement!.children,
    ) as HTMLElement[];
    const rest = siblings
      .filter((node) => !unsized(node))
      .reduce((left, node) => left - widthOf(node), ACROSS);
    return rest / siblings.filter(unsized).length;
  };
  // Restored one by one: restoring every mock would undo the renderer's too.
  let spies: { mockRestore(): void }[] = [];
  beforeEach(() => {
    spies = [];
    spies.push(
      vi
        .spyOn(HTMLElement.prototype, "clientWidth", "get")
        .mockReturnValue(ACROSS),
    );
    spies.push(
      vi
        .spyOn(HTMLElement.prototype, "getBoundingClientRect")
        .mockImplementation(function (this: HTMLElement) {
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
        }),
    );
  });
  afterEach(() => spies.forEach((spy) => spy.mockRestore()));

  const layout = (handle = "<clover-split-handle></clover-split-handle>") => {
    document.body.innerHTML = `
      <clover-split storage-key="layout">
        <clover-split-pane min="16rem">Body</clover-split-pane>
        ${handle}
        <clover-split-pane name="panel" size="24rem" min="14rem">Panel</clover-split-pane>
      </clover-split>`;
    return document.querySelectorAll<HTMLElement>("clover-split-pane")[1];
  };
  const sizeOf = (pane: HTMLElement) =>
    pane.style.getPropertyValue("--clover-split-size");

  it("says where its bar is as soon as it is drawn, whichever element draws first", async () => {
    // The pane it sizes comes after the handle has drawn and measured, as in a browser.
    document.body.innerHTML = `
      <clover-split>
        <clover-split-pane min="16rem">Body</clover-split-pane>
        <clover-split-handle></clover-split-handle>
      </clover-split>`;
    const handle = await within(document.body).findByRole("separator", {
      name: "Resize panels",
    });
    const pane = document.createElement("clover-split-pane");
    pane.setAttribute("name", "panel");
    pane.setAttribute("size", "24rem");
    pane.textContent = "Panel";
    document.querySelector("clover-split")!.append(pane);
    // Before any key: a separator that takes focus has a value (WCAG 4.1.2).
    await waitFor(() => expect(handle).toHaveAttribute("aria-valuenow"));
    expect(handle).toHaveAttribute("aria-valuemin");
    expect(handle).toHaveAttribute("aria-valuemax");
  });

  it("lays its panes side by side, and moves the bar by keys, clicks and drags, remembering it", async () => {
    const panel = layout();
    const handle = await within(document.body).findByRole("separator", {
      name: "Resize panels",
    });
    expect(handle.localName).toBe("clover-split-handle");
    expect(handle).toHaveAttribute("tabindex", "0");
    expect(document.querySelector("clover-split")).toHaveClass("clover-split");
    await waitFor(() => expect(sizeOf(panel)).toBe("24rem"));
    expect(panel).toHaveAttribute("data-sized");
    expect(panel.style.minWidth).toBe("14rem");

    // The panel is after the bar: Left widens it, by 1rem; Shift moves 4rem.
    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    await waitFor(() => expect(sizeOf(panel)).toBe("400px"));
    fireEvent.keyDown(handle, { key: "ArrowRight", shiftKey: true });
    await waitFor(() => expect(sizeOf(panel)).toBe("336px"));
    fireEvent.keyDown(handle, { key: "Home" });
    await waitFor(() => expect(sizeOf(panel)).toBe("224px"));
    // End leaves the Body its minimum (1000 − the bar − 16rem).
    fireEvent.keyDown(handle, { key: "End" });
    await waitFor(() => expect(sizeOf(panel)).toBe("741px"));
    expect(handle).toHaveAttribute("aria-valuenow", "74");
    expect(handle).toHaveAttribute("aria-valuemin", "22");
    expect(JSON.parse(localStorage.getItem("layout")!)).toEqual({
      panel: 741,
    });

    // A click steps around: from its widest to its narrowest, then its own size again.
    fireEvent.click(handle);
    await waitFor(() => expect(sizeOf(panel)).toBe("224px"));
    fireEvent.click(handle);
    await waitFor(() => expect(sizeOf(panel)).toBe("24rem"));
    expect(JSON.parse(localStorage.getItem("layout")!)).toEqual({});
  });

  it("shuts a pane dragged on past half its narrowest as its clover-panel-toggle does, focus going to the toggle (WCAG 2.5.7)", async () => {
    document.body.innerHTML = `
      <clover-panel-toggle controls="notes" label="Notes"></clover-panel-toggle>
      <clover-split>
        <clover-split-pane min="16rem">Body</clover-split-pane>
        <clover-split-handle></clover-split-handle>
        <clover-split-pane id="notes" name="panel" size="24rem" min="14rem">Notes</clover-split-pane>
      </clover-split>`;
    const panel = document.getElementById("notes")!;
    const handle = await within(document.body).findByRole("separator");
    const toggle = await within(document.body).findByRole("button", {
      name: "Notes",
    });
    await waitFor(() => expect(sizeOf(panel)).toBe("24rem"));
    // jsdom has no PointerEvent: one made by hand, with what a handle reads.
    const pointer = (type: string, clientX: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, {
        clientX,
        clientY: 0,
        button: 0,
        pointerId: 1,
        pointerType: "mouse",
      });
      handle.dispatchEvent(event);
    };
    handle.focus();
    await loadShutting();
    // The panel is 384px after the bar: its narrowest, 224px, 160px on; half that, 112px more.
    pointer("pointerdown", 614);
    pointer("pointermove", 830);
    await waitFor(() => expect(sizeOf(panel)).toBe("224px"));
    expect(panel).toHaveAttribute("data-shutting", "right");
    pointer("pointermove", 900);
    await waitFor(() => expect(panel.hidden).toBe(true));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(toggle).toHaveFocus());
    await waitFor(() => expect(sizeOf(panel)).toBe("24rem"));
    expect(panel).not.toHaveAttribute("data-shutting");
  });

  it("goes with the pane it sizes, when the page hides that pane, and comes back with it", async () => {
    const panel = layout();
    const handle = await within(document.body).findByRole("separator");
    panel.hidden = true;
    await waitFor(() => expect(handle.hidden).toBe(true));
    panel.hidden = false;
    await waitFor(() => expect(handle.hidden).toBe(false));
  });

  it("is not shown where it has nothing to move, and comes back as its pane is given room", async () => {
    document.body.innerHTML = `
      <clover-split>
        <clover-split-pane>One</clover-split-pane>
        <clover-split-handle aria-label="Between two panes with no size"></clover-split-handle>
        <clover-split-pane>Two</clover-split-pane>
        <clover-split-handle aria-label="Beside a pane held to one width"></clover-split-handle>
        <clover-split-pane id="held" size="12rem" min="12rem" max="12rem">Held</clover-split-pane>
        <clover-split-handle aria-label="Beside a pane with room"></clover-split-handle>
        <clover-split-pane size="12rem" min="8rem" max="16rem">Free</clover-split-pane>
      </clover-split>`;
    const named = (name: string) =>
      document.querySelector(`[aria-label="${name}"]`) as HTMLElement;
    // Neither pane beside it has a size: there is nothing for it to resize.
    await waitFor(() =>
      expect(named("Between two panes with no size")).toHaveAttribute(
        "data-still",
      ),
    );
    // Its pane's narrowest is its widest: no room to give or take.
    const held = named("Beside a pane held to one width");
    await waitFor(() => expect(held).toHaveAttribute("data-still"));
    // Still in the row, never `hidden`: the panes do not shift as it goes.
    expect(held.hidden).toBe(false);
    // A pane with room either way keeps its bar, and its value.
    const free = named("Beside a pane with room");
    await waitFor(() => expect(free).toHaveAttribute("aria-valuemax", "19"));
    expect(free).not.toHaveAttribute("data-still");
    expect(free).toHaveAttribute("aria-valuemin", "13");

    // The page gives the held pane room: its handle shows, and says how much.
    document.getElementById("held")!.setAttribute("max", "20rem");
    await waitFor(() => expect(held).not.toHaveAttribute("data-still"));
    expect(held).toHaveAttribute("aria-valuemax", "32");
    document.getElementById("held")!.setAttribute("max", "12rem");
    await waitFor(() => expect(held).toHaveAttribute("data-still"));
  });

  it("keeps a hidden of the page's own on its handle, whatever its panes do", async () => {
    const panel = layout(`<clover-split-handle hidden></clover-split-handle>`);
    const handle = document.querySelector("clover-split-handle") as HTMLElement;
    await waitFor(() => expect(handle).toHaveClass("clover-split-handle"));
    panel.hidden = true;
    await new Promise((done) => setTimeout(done, 0));
    panel.hidden = false;
    await new Promise((done) => setTimeout(done, 0));
    // Never brought back by the split: the page hid it.
    expect(handle.hidden).toBe(true);
  });

  it("keeps the page's own name for its handle, unwarned", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    layout(
      `<clover-split-handle aria-label="Resize the panel"></clover-split-handle>`,
    );
    const handle = await within(document.body).findByRole("separator", {
      name: "Resize the panel",
    });
    expect(handle.querySelector(".clover-tip")).toHaveTextContent(
      "Resize the panel",
    );
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("What the page hands a part", () => {
  it("shows a status's slots, as copies, while loading and when loading fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => undefined)),
    );
    const element = document.createElement("clover-root");
    element.setAttribute("iiif-content", "https://example.org/waiting.json");
    element.innerHTML = `<clover-status><span slot="loading">Fetching the catalog</span><span slot="error">It would not load.</span></clover-status>`;
    document.body.append(element);
    await waitFor(() =>
      expect(element.querySelector('[role="status"]')).toHaveTextContent(
        "Fetching the catalog",
      ),
    );
    // The slot itself stays where the page wrote it, so there is one of it to read.
    expect(element.querySelectorAll('[slot="loading"]')).toHaveLength(1);

    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("offline"))),
    );
    element.setAttribute("iiif-content", "https://example.org/failing.json");
    await waitFor(() =>
      expect(element.querySelector('[role="alert"]')).toHaveTextContent(
        "It would not load.",
      ),
    );
  });

  it("draws what the page's own functions return: a value, an item", async () => {
    const element = root(
      `<clover-metadata></clover-metadata><clover-items></clover-items>`,
    );
    const metadata = element.querySelector("clover-metadata") as HTMLElement & {
      renderValue: unknown;
    };
    const items = element.querySelector("clover-items") as HTMLElement & {
      renderItem: unknown;
    };
    metadata.renderValue = () => {
      const bold = document.createElement("b");
      bold.textContent = "Ours";
      return bold;
    };
    items.renderItem = (item: { id: string }, state: { selected: boolean }) =>
      `${state.selected ? "Now " : ""}${item.id.split("/").pop()}`;
    await waitFor(
      () => expect(metadata.querySelector("dd b")).toHaveTextContent("Ours"),
      { timeout: 4000 },
    );
    const options = await within(items).findAllByRole(
      "option",
      {},
      { timeout: 4000 },
    );
    await waitFor(() => expect(options[0]).toHaveTextContent(/^Now /));
  });
});

/*
 * Views side by side, each named by the page (Mat, 2026-12-18: "Number each view"): the
 * element a group so named, and each landmark inside named by its own words, then by it.
 */
describe("A clover-root the page names", () => {
  it("is a group so named, whose landmarks each add its name to their own, unwarned", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const element = document.createElement("clover-root") as WithContent;
    element.setAttribute("aria-label", "1 / 2");
    element.innerHTML = `<clover-contents></clover-contents><clover-panel></clover-panel>`;
    element.iiifContent = pagedJson;
    document.body.append(element);
    await waitFor(() => expect(element).toHaveAttribute("role", "group"));
    expect(
      await within(element).findByRole("navigation", {
        name: "Contents 1 / 2",
      }),
    ).toBeInTheDocument();
    expect(
      await within(element).findByRole("complementary", {
        name: "Information panel 1 / 2",
      }),
    ).toBeInTheDocument();
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("names the element"),
    );
    // Its name taken away, its role goes with it, and its landmarks' names are theirs.
    element.removeAttribute("aria-label");
    await waitFor(() => expect(element).not.toHaveAttribute("role"));
    expect(
      await within(element).findByRole("navigation", { name: "Contents" }),
    ).toBeInTheDocument();
    warn.mockRestore();
  });
});
