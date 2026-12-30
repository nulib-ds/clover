import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React from "react";

import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import modelJson from "../../fixtures/iiif-cookbook/0608-mvm-3d-v4.json";
import pdfJson from "../../fixtures/mocks/pdf/manifest.json";
import { stubViewport } from "../Canvas/testing/viewport";
import { fakePdf, stubColumn } from "../Pdf/testing/pdf";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";

/*
 * Canvas (and so Timeline), Scene and a PDF's view each write the Body's frame themselves:
 * on a page, only one of them loads, so a shared frame component would add its props to
 * every page and take no copy away (measured 2026-10-27). This holds the frames to
 * one another instead: the figure, the viewport's name, role, keys and focus, the way
 * out of full screen, whose focus goes on to the Full screen control as it goes
 * (`useFullscreenExit`), and the caption, last, closed by Escape where focus is. Not their
 * controls' coming and going: a Canvas's stay in sight for now (Mat, 2026-11-01).
 *
 * Their controls are held the same way (the audit of 2026-12-02): each view makes its own
 * specs, as merging them cost every first view bytes (a Canvas's 68 B gzip, measured that
 * day, as on 2026-10-27), so what both draw is compared here: the same button, id, name,
 * key and popover for zoom, a turn and the `i`.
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
const engine = vi.hoisted(() => ({
  load: vi.fn(),
  draw: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
}));
vi.mock("../Scene/cloverEngine", () => ({ createEngine: () => engine }));
vi.mock("../Pdf/engine", () => ({
  openPdf: vi.fn(async () => fakePdf([[595, 842]]).doc),
}));
/** Its pages' words are no part of its frame. */
vi.mock("../Pdf/text/PageWords", () => ({
  carry: () => new Map(),
  pageId: ({ id }: { id: string }, index: number) => `${id}-page-${index + 1}`,
  PageWords: () => null,
}));

const summary = { en: ["What it shows."] };
const VIEWS = {
  Canvas: () => (
    <Clover.Canvas
      canvases={[{ ...(bookJson.items[0] as object), summary } as never]}
    />
  ),
  Scene: () => (
    <Clover.Scene
      scene={{ ...(modelJson.items[0] as object), summary } as never}
    />
  ),
  PDF: () => (
    <Clover.Canvas
      canvases={[{ ...(pdfJson.items[0] as object), summary } as never]}
    />
  ),
};

let viewport: ReturnType<typeof stubViewport>;
let column: ReturnType<typeof stubColumn>;
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
  column = stubColumn();
  engine.load.mockResolvedValue({ center: [0, 1, 0], radius: 1 });
});
afterEach(() => {
  column.restore();
  viewport.restore();
});

/** As the browser does: the full-screen element changes, then the event says so. */
function fullScreen(element: Element | null) {
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    get: () => element,
  });
  act(() => void document.dispatchEvent(new Event("fullscreenchange")));
}

/** A view, once it says what it is: a PDF's does as its pages come. */
async function shown(View: () => React.ReactElement) {
  const { unmount } = render(<View />);
  const [figure, view] = await waitFor(() => {
    const figure = screen.getByRole("figure");
    const view = figure.querySelector<HTMLElement>(
      ":scope > .clover-canvas-viewport",
    )!;
    expect(view).toHaveAttribute("aria-roledescription");
    return [figure, view];
  });
  return { figure, view, unmount };
}

/** What the frame of the view drawn holds, for comparing one view's with the other's. */
async function frameOf(View: () => React.ReactElement) {
  const { figure, view, unmount } = await shown(View);
  const described = document.getElementById(
    view.getAttribute("aria-describedby") ?? "",
  );
  const exit = figure.querySelector<HTMLButtonElement>(
    ":scope > .clover-canvas-exit-full-screen",
  );
  const shape = {
    figure: {
      classes: figure.classList.contains("clover-canvas"),
      status: figure.hasAttribute("data-status"),
      fullscreen: figure.getAttribute("data-fullscreen"),
      navigable: figure.getAttribute("data-navigable"),
      style: figure.getAttribute("style"),
    },
    viewport: {
      tabIndex: view.tabIndex,
      named: Boolean(view.getAttribute("aria-label")),
      roleDescription: Boolean(view.getAttribute("aria-roledescription")),
      keys: Boolean(view.getAttribute("aria-keyshortcuts")),
      describedInWords: Boolean(described?.textContent),
      describedLang: described?.querySelector("[lang]")
        ? "en"
        : described?.getAttribute("lang"),
      style: [
        view.style.position,
        view.style.inset,
        view.style.overflow,
        view.style.zIndex,
      ],
    },
    exit: { shown: Boolean(exit), hidden: exit?.hidden, focusTo: "" },
  };
  // Full screen left while the way out has focus: what has it then, by its control.
  fullScreen(figure);
  act(() => exit?.focus());
  fullScreen(null);
  shape.exit.focusTo =
    (document.activeElement as HTMLElement).dataset.button ?? "";
  // The caption: opened from the `i`, last in the figure, closed by Escape anywhere in it.
  const about = screen.getByRole("button", { name: "About" });
  fireEvent.click(about);
  const caption = screen.getByTestId("clover-canvas-caption");
  await waitFor(() => expect(caption).toHaveAttribute("data-open", "true"));
  const last = figure.lastElementChild === caption;
  const labelledBy = Boolean(figure.getAttribute("aria-labelledby"));
  view.focus();
  fireEvent.keyDown(view, { key: "Escape" });
  const closed = caption.getAttribute("data-open") === "false";
  const focusKept = document.activeElement === view;
  unmount();
  return {
    ...shape,
    caption: {
      last,
      labelledBy,
      closed,
      focusKept,
      expanded: about.getAttribute("aria-expanded"),
    },
  };
}

/** The controls a view draws, by what each is (`data-button`): what a reader meets. */
async function controlsOf(View: () => React.ReactElement) {
  const { figure, unmount } = await shown(View);
  const found: Record<string, unknown> = {};
  for (const button of figure.querySelectorAll<HTMLButtonElement>(
    "button.clover-canvas-button",
  )) {
    const kind = button.dataset.button!;
    found[kind] = {
      // `<key>-<instance>`: its key, which `data-button` is spelled from.
      id: button.id.replace(/-.*$/, ""),
      type: button.type,
      name: button.getAttribute("aria-label"),
      lang: button.getAttribute("lang"),
      keys: button.getAttribute("aria-keyshortcuts"),
      // Its popover says its name, and its key where it has one (DESIGN.md §7).
      tip: button.querySelector(".clover-tip")?.textContent,
      tipHidden: button
        .querySelector(".clover-tip")
        ?.getAttribute("aria-hidden"),
      glyphHidden: button.querySelector("svg")?.getAttribute("aria-hidden"),
      disabled: button.disabled,
      expanded: button.getAttribute("aria-expanded"),
    };
  }
  unmount();
  return found;
}

describe("the controls a Canvas and a Scene both draw", () => {
  it("are the same button, name, key and popover in each", async () => {
    const canvas = await controlsOf(VIEWS.Canvas);
    const scene = await controlsOf(VIEWS.Scene);
    const both = Object.keys(canvas).filter((kind) => kind in scene);
    // Zoom, the turns each has, and the `i`: full screen where a browser offers it.
    expect(both).toEqual(
      expect.arrayContaining([
        "zoom-in",
        "zoom-out",
        "rotate-left",
        "rotate-right",
        "information",
      ]),
    );
    // The way home is named for what each view goes back to: all of it but its words.
    const unnamed = (control: unknown) => ({
      ...(control as Record<string, unknown>),
      name: null,
      tip: null,
    });
    for (const kind of both) {
      if (kind === "reset")
        expect(unnamed(scene[kind]), kind).toEqual(unnamed(canvas[kind]));
      else expect(scene[kind], kind).toEqual(canvas[kind]);
    }
    expect(canvas["zoom-in"]).toMatchObject({
      id: "zoomIn",
      type: "button",
      name: "Zoom in",
      keys: "Plus",
      tip: "Zoom in (+)",
      tipHidden: "true",
      glyphHidden: "true",
      disabled: false,
    });
    expect(canvas.information).toMatchObject({
      id: "information",
      name: "About",
      expanded: "false",
    });
  });

  it("are the same in a PDF's view, but for its turns, which it has none of", async () => {
    const canvas = await controlsOf(VIEWS.Canvas);
    const pdf = await controlsOf(VIEWS.PDF);
    expect(Object.keys(pdf).sort()).toEqual(
      Object.keys(canvas)
        .filter((kind) => !kind.startsWith("rotate"))
        .sort(),
    );
    for (const kind of Object.keys(pdf))
      expect(pdf[kind], kind).toEqual(canvas[kind]);
  });
});

/** None with any of Clover's stylesheets: with none, room for the browser's own focus ring. */
const RING_ROOM = "var(--clover-ring-room, 6px)";

describe("the Body's frame, written by Canvas, by Scene and by a PDF's view", () => {
  it("is the same frame in each", async () => {
    const canvas = await frameOf(VIEWS.Canvas);
    const scene = await frameOf(VIEWS.Scene);
    expect(scene).toEqual(canvas);
    // And what it is in each.
    expect(canvas.viewport).toMatchObject({
      tabIndex: 0,
      named: true,
      roleDescription: true,
      keys: true,
      describedInWords: true,
      style: ["absolute", RING_ROOM, "hidden", "-1"],
    });
    expect(canvas.exit).toEqual({
      shown: true,
      hidden: true,
      focusTo: "full-page",
    });
    expect(canvas.caption).toMatchObject({
      last: true,
      labelledBy: true,
      closed: true,
      focusKept: true,
    });
  });

  // It scrolls its pages, where the others move what they draw: a finger and the arrow
  // keys are the browser's own there. And it says how much of its foot is taken, for its
  // last page to end clear of.
  it("is the same for a PDF, but that its view scrolls and is not moved", async () => {
    const canvas = await frameOf(VIEWS.Canvas);
    expect(await frameOf(VIEWS.PDF)).toEqual({
      ...canvas,
      figure: {
        ...canvas.figure,
        navigable: "false",
        style: `${canvas.figure.style} --clover-pdf-foot: var(--clover-canvas-foot-height, 0px);`,
      },
      viewport: {
        ...canvas.viewport,
        style: ["absolute", RING_ROOM, "auto", "-1"],
      },
    });
  });
});
