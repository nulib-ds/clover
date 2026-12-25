/*
 * Focus on a view as another kind or another resource shows (WCAG 2.4.3; N85), as elements,
 * under Preact, as they run on a page: it renders one part at a time, so what goes and what
 * takes its focus may come of two of them.
 */
import { waitFor, within } from "@testing-library/dom";

import { defineCloverElements } from "../define";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import audioJson from "../../fixtures/iiif-cookbook/0002-mvm-audio-v4.json";
import filmJson from "../../fixtures/iiif-cookbook/0013-placeholderCanvas.json";
import modelJson from "../../fixtures/iiif-cookbook/0608-mvm-3d-v4.json";
import pdfJson from "../../fixtures/mocks/pdf/manifest.json";
import { stubViewport } from "../../components/Canvas/testing/viewport";
import { fakePdf } from "../../components/Pdf/testing/pdf";
import { initCloverI18n } from "../../i18n";
import { effectsRun } from "../../setupPreact";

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
/** The Scene's 3D drawing, without WebGL, as the Scene's own tests stand it in. */
vi.mock("../../components/Scene/cloverEngine", () => ({
  createEngine: () => ({
    load: vi.fn().mockResolvedValue({ center: [0, 0, 0], radius: 1 }),
    draw: vi.fn(),
    resize: vi.fn(),
    dispose: vi.fn(),
  }),
}));
/** A PDF, opened without PDF.js, as its view's own tests stand it in. */
vi.mock("../../components/Pdf/engine", () => ({
  openPdf: vi.fn(async () => fakePdf([[595, 842]]).doc),
}));
/*
 * A Timeline's, a Scene's and a PDF's code, which loads as the first of each shows, held
 * back until a test lets it come.
 */
const code = vi.hoisted(() => {
  const held = () => {
    let come!: () => void;
    const here = new Promise<void>((resolve) => (come = resolve));
    return { here, come };
  };
  return { Timeline: held(), Scene: held(), Pdf: held() };
});
vi.mock("../../components/Timeline/Connected", async (importOriginal) => {
  await code.Timeline.here;
  return importOriginal();
});
vi.mock("../../components/Scene/Connected", async (importOriginal) => {
  await code.Scene.here;
  return importOriginal();
});
vi.mock("../../components/Pdf/PdfView", async (importOriginal) => {
  await code.Pdf.here;
  return importOriginal();
});

type WithContent = HTMLElement & {
  iiifContent: unknown;
  clover?: { goTo(id: string): void } | null;
};

/** The next turn, once every part has rendered what this one changed. */
const turn = () => new Promise<void>((resolve) => void setTimeout(resolve));
/** Each time something changed on the page and left focus on the page itself. */
let lost: string[] = [];
/** Whether a Body has waited for its next view, however short a time. */
let waited = false;
const watch = new MutationObserver(async (records) => {
  waited ||= records.some(({ attributeName }) => attributeName === "aria-busy");
  await turn();
  if (document.activeElement === document.body)
    lost.push(records.map(({ target }) => target.nodeName).join(", "));
});
/** The first of a kind loads its code, slowly on a busy machine. */
const COLD = { timeout: 20_000 };
vi.setConfig({ testTimeout: 30_000 });

let viewport: ReturnType<typeof stubViewport>;
beforeAll(() => defineCloverElements({}));
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
});
afterEach(async () => {
  watch.disconnect();
  viewport.restore();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  await Promise.resolve();
});

/** An element given a IIIF resource, on the page, and a button of the page's after it. */
function mount(tag: string, content: unknown, html = "") {
  document.body.innerHTML = `<${tag}>${html}</${tag}><button>Outside</button>`;
  const element = document.body.firstElementChild as WithContent;
  element.iiifContent = content;
  return element;
}
const outside = () =>
  within(document.body).getByRole("button", { name: "Outside" });
const viewOf = (element: Element) =>
  element.querySelector<HTMLElement>(".clover-canvas-viewport");
/** From here, focus on the page itself counts as lost. */
const focus = (element: HTMLElement) => {
  element.focus();
  expect(element).toHaveFocus();
  watch.takeRecords();
  lost = [];
  watch.observe(document.body, {
    attributes: true,
    childList: true,
    subtree: true,
  });
};

const mixed = {
  ...modelJson,
  id: "https://example.org/mixed",
  items: [
    bookJson.items[0],
    audioJson.items[0],
    modelJson.items[0],
    pdfJson.items[0],
  ],
};
const resources = {
  picture: [bookJson, "canvas"],
  recording: [audioJson, "timeline"],
  model: [modelJson, "scene"],
  PDF: [pdfJson, "pdf"],
} as const;
type Kind = keyof typeof resources;
const kinds = Object.keys(resources) as Kind[];

describe("Focus on a clover-body's view", () => {
  const body = () => document.querySelector<HTMLElement>("clover-body > div")!;
  const mountRoot = (content: unknown) =>
    mount("clover-root", content, "<clover-body></clover-body>");
  /** The next one of its kind: another resource, by its id. */
  const next = (kind: Kind) => ({
    ...resources[kind][0],
    id: `https://example.org/next/${kind}`,
  });
  /** That kind shows, with a view that takes focus, its Body waiting for none. */
  const shows = (kind: string) =>
    waitFor(() => {
      expect(body()).toHaveAttribute("data-renderer", kind);
      expect(body()).toHaveAttribute("aria-busy", "false");
      expect(viewOf(body())).not.toBeNull();
    }, COLD);
  /** Another resource, its Body waiting for it. */
  const give = async (root: WithContent, content: unknown) => {
    waited = false;
    root.iiifContent = content;
    await waitFor(() => expect(waited).toBe(true));
  };

  // First, while none of their code has come: once here, it stays.
  it.each([
    ["Timeline", mixed.items[1].id],
    ["Scene", mixed.items[2].id],
  ] as const)(
    "waits on the Body while a %s's code loads, and goes to its view as it comes",
    async (kind, id) => {
      const root = mountRoot(mixed);
      await shows("canvas");
      focus(viewOf(body())!);
      root.clover!.goTo(id);
      await waitFor(() => expect(body()).toHaveFocus());
      expect(body()).toHaveAttribute("data-renderer", kind.toLowerCase());
      expect(body()).toHaveAttribute("aria-busy", "true");
      code[kind].come();
      await shows(kind.toLowerCase());
      await waitFor(() => expect(viewOf(body())).toHaveFocus());
      expect(lost).toEqual([]);
    },
  );

  it("waits on a PDF's box while its code loads, and goes to its pages as they come", async () => {
    const root = mountRoot(mixed);
    await shows("canvas");
    focus(viewOf(body())!);
    root.clover!.goTo(mixed.items[3].id);
    const box = await within(body()).findByRole("group", { name: "PDF" });
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute("aria-busy", "true");
    expect(body()).toHaveAttribute("data-renderer", "pdf");
    code.Pdf.come();
    await waitFor(() => expect(box).not.toBeInTheDocument(), COLD);
    expect(viewOf(body())).toHaveFocus();
    expect(lost).toEqual([]);
  });

  describe("once their code is here", () => {
    beforeEach(() => {
      code.Timeline.come();
      code.Scene.come();
      code.Pdf.come();
    });

    it.each(kinds.flatMap((from) => kinds.map((to) => [from, to] as const)))(
      "goes from a %s to a %s, another resource, never to the page",
      async (from, to) => {
        const root = mountRoot(resources[from][0]);
        await shows(resources[from][1]);
        focus(viewOf(body())!);
        await give(root, next(to));
        await shows(resources[to][1]);
        await waitFor(() => expect(viewOf(body())).toHaveFocus());
        expect(lost).toEqual([]);
      },
    );

    it("stays off the view once it is taken off, as soon as the change is over", async () => {
      const root = mountRoot(audioJson);
      await shows("timeline");
      focus(viewOf(body())!);
      await give(root, modelJson);
      await turn();
      expect(document.body).not.toHaveFocus();
      (document.activeElement as HTMLElement).blur();
      await effectsRun();
      expect(document.body).toHaveFocus();
    });

    // Its element is one through every change, moved to the controls of each view.
    it("stays on a button of the page's own, among the controls of each view", async () => {
      const root = mount(
        "clover-root",
        bookJson,
        "<clover-body><button>Own</button></clover-body>",
      );
      const own = within(root).getByRole("button", { name: "Own" });
      const placed = () =>
        waitFor(
          () => expect(own.closest(".clover-canvas-controls")).not.toBeNull(),
          COLD,
        );
      await placed();
      focus(own);
      for (const kind of ["recording", "model", "picture"] as const) {
        await give(root, next(kind));
        expect(own).toHaveFocus();
        await shows(resources[kind][1]);
        await placed();
        expect(own).toHaveFocus();
      }
      expect(lost).toEqual([]);
    });

    it("stays where it was put meanwhile, and on the page where no view had it", async () => {
      const root = mountRoot(audioJson);
      await shows("timeline");
      focus(viewOf(body())!);
      await give(root, modelJson);
      outside().focus();
      await shows("scene");
      await effectsRun();
      expect(outside()).toHaveFocus();
      outside().blur();
      await give(root, bookJson);
      await shows("canvas");
      await effectsRun();
      expect(document.body).toHaveFocus();
    });
  });
});

describe("Focus on a clover-canvas in a clover-root", () => {
  beforeEach(() => code.Pdf.come());

  it("goes from an image to a PDF and back, and from a Manifest's PDF to the next one's", async () => {
    const root = mount("clover-root", mixed, "<clover-canvas></clover-canvas>");
    const canvas = () => root.querySelector("clover-canvas")!;
    const shows = (name: RegExp) =>
      waitFor(() => expect(viewOf(canvas())).toHaveAccessibleName(name), COLD);
    await shows(/Blank page/);
    focus(viewOf(canvas())!);
    root.clover!.goTo(mixed.items[3].id);
    await shows(/Science and the public/);
    expect(viewOf(canvas())).toHaveFocus();
    root.clover!.goTo(mixed.items[0].id);
    await shows(/Blank page/);
    expect(viewOf(canvas())).toHaveFocus();
    root.clover!.goTo(mixed.items[3].id);
    await shows(/Science and the public/);

    const next = structuredClone(pdfJson);
    next.id = "https://example.org/next";
    next.items[0].items[0].items[0].body.label = { en: ["The next one"] };
    root.iiifContent = next;
    await shows(/The next one/);
    expect(viewOf(canvas())).toHaveFocus();
    expect(canvas().querySelectorAll("figure")).toHaveLength(1);
    expect(lost).toEqual([]);
  });
});

describe("Focus on the view of an element by itself", () => {
  beforeEach(() => code.Pdf.come());

  it.each([
    ["clover-canvas", bookJson],
    ["clover-canvas", pdfJson],
    ["clover-timeline", audioJson],
    ["clover-scene", modelJson],
    ["clover-pdf", pdfJson],
  ] as const)(
    "goes on to the next %s's, or to what says why there is none",
    async (tag, content) => {
      const element = mount(tag, content);
      const shows = () =>
        waitFor(() => {
          expect(viewOf(element)).not.toBeNull();
          expect(viewOf(element)).toHaveAccessibleName(/^(?!Loading|3D)/);
        }, COLD);
      await shows();
      focus(viewOf(element)!);

      element.iiifContent = { ...content, id: "https://example.org/next" };
      await shows();
      expect(viewOf(element)).toHaveFocus();

      element.iiifContent = {
        ...content,
        id: "https://example.org/none",
        items: [],
      };
      expect(await within(element).findByRole("alert")).toHaveFocus();

      element.iiifContent = content;
      await waitFor(() => expect(viewOf(element)).not.toBeNull());
      expect(viewOf(element)).toHaveFocus();
      expect(lost).toEqual([]);
    },
  );

  // Preact moves it among the controls that open with the view, and gives it no focus back.
  it("stays on a still's toggle as it opens and closes the view", async () => {
    const [picture] = bookJson.items;
    const placeholderContainer = {
      ...picture,
      id: "https://example.org/still",
    };
    const element = mount("clover-canvas", {
      ...bookJson,
      items: [{ ...picture, placeholderContainer }],
    });
    const toggle = (name: string) =>
      within(element).findByRole("button", { name }, COLD);
    focus(await toggle("Expand viewer controls"));
    for (const name of ["Collapse viewer controls", "Expand viewer controls"]) {
      (document.activeElement as HTMLElement).click();
      expect(await toggle(name)).toHaveFocus();
    }
    expect(lost).toEqual([]);
  });

  // Its Play goes as it opens; what comes in its place, the transport's Pause, is on its way.
  it("goes from the Play over a film's still to its view, or the Pause that comes", async () => {
    const element = mount("clover-canvas", filmJson);
    const play = await within(element).findByRole(
      "button",
      { name: "Play" },
      COLD,
    );
    focus(play);
    play.click();
    await waitFor(() => expect(play).not.toBeInTheDocument());
    await waitFor(() =>
      expect(viewOf(element)!.parentElement).toContainElement(
        document.activeElement as HTMLElement,
      ),
    );
    expect(lost).toEqual([]);
  });

  // Its view is out of sight behind the still.
  it("goes to the toggle of the still the next clover-canvas opens on", async () => {
    const element = mount("clover-canvas", bookJson);
    await waitFor(() => expect(viewOf(element)).not.toBeNull());
    focus(viewOf(element)!);
    element.iiifContent = filmJson;
    const play = await within(element).findByRole("button", { name: "Play" });
    await waitFor(() => expect(play).toHaveFocus());
    expect(lost).toEqual([]);
  });

  // Another of its views shows what it is given, once its box has held the place.
  it.each([
    ["clover-canvas", 0],
    ["clover-timeline", 1],
    ["clover-scene", 2],
    ["clover-pdf", 3],
  ] as const)(
    "goes from a %s's in a clover-root to what it is given of its own, and back",
    async (tag, at) => {
      code.Timeline.come();
      code.Scene.come();
      code.Pdf.come();
      const root = mount("clover-root", mixed, `<${tag}></${tag}>`);
      const part = root.firstElementChild as WithContent;
      await waitFor(
        () => expect(root).toHaveAttribute("data-status", "ready"),
        COLD,
      );
      root.clover!.goTo(mixed.items[at].id);
      await waitFor(() => expect(viewOf(part)).not.toBeNull(), COLD);
      await effectsRun();
      focus(viewOf(part)!);
      for (const content of [
        { ...mixed, id: "https://example.org/own" },
        undefined,
        { ...mixed, id: "https://example.org/another" },
      ]) {
        const last = viewOf(part);
        part.iiifContent = content;
        await waitFor(() => expect(last).not.toBeInTheDocument());
        await waitFor(() => expect(viewOf(part)).toHaveFocus(), COLD);
      }
      expect(lost).toEqual([]);
    },
  );

  // Which shows its own kind of view alone, and nothing as its root's turns to another.
  it.each([
    ["clover-timeline", 1],
    ["clover-scene", 2],
    ["clover-pdf", 3],
  ] as const)(
    "goes from a %s's to the clover-body's beside it",
    async (tag, at) => {
      code.Timeline.come();
      code.Scene.come();
      const root = mount(
        "clover-root",
        mixed,
        `<clover-body></clover-body><${tag}></${tag}>`,
      );
      const [body, beside] = Array.from(root.children);
      await waitFor(() => expect(viewOf(body)).not.toBeNull(), COLD);
      root.clover!.goTo(mixed.items[at].id);
      await waitFor(() => expect(viewOf(beside)).not.toBeNull(), COLD);
      // Every part follows its root from its effects on.
      await effectsRun();
      focus(viewOf(beside)!);
      root.clover!.goTo(mixed.items[0].id);
      await waitFor(() => expect(viewOf(beside)).toBeNull());
      await waitFor(() => expect(viewOf(body)).toHaveFocus());
      expect(lost).toEqual([]);
    },
  );
});

describe("Focus among Document's pages, as a clover-viewer", () => {
  /** A viewer in that template: what a recording plays, out of sight among the pages. */
  const mountDocument = () => {
    const element = mount("clover-viewer", undefined);
    element.setAttribute("template", "document");
    // As `Document.css` has it.
    element.before(document.createElement("style"));
    element.previousElementSibling!.textContent = `
      .clover-template-document-live[data-media] > .clover-body {
        visibility: hidden;
      }`;
    const play = () =>
      element.querySelector<HTMLElement>(".clover-template-document-live-play");
    return { element, play };
  };

  it("goes to the next resource's page as it shows, a recording's Play or a picture's view", async () => {
    const { element, play } = mountDocument();
    element.iiifContent = audioJson;
    await waitFor(() => expect(play()).not.toBeNull(), COLD);
    const first = play()!;
    // Every part follows its root from its effects on.
    await effectsRun();
    first.focus();
    for (const [next, stop] of [
      [{ ...audioJson, id: "https://example.org/another" }, play],
      [bookJson, () => viewOf(element)],
      [audioJson, play],
    ] as const) {
      element.iiifContent = next;
      await waitFor(() => expect(document.activeElement).toBe(stop()));
    }
    expect(first).not.toBeInTheDocument();
  });

  // About names the places of the page in view, which go as another comes into view.
  it("goes from a place of the last page's own to the next page, a recording's Play", async () => {
    const { element, play } = mountDocument();
    element.setAttribute("panel-open", "");
    const [picture, recording] = mixed.items;
    const navPlace = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { label: { en: ["Evanston"] } },
          geometry: { type: "Point", coordinates: [-87.68, 42.05] },
        },
      ],
    };
    const items = [{ ...picture, navPlace }, recording];
    element.iiifContent = { ...mixed, items };
    const place = await within(element).findByRole(
      "button",
      { name: /Evanston/ },
      COLD,
    );
    await waitFor(() => expect(viewOf(element)).not.toBeNull());
    await effectsRun();
    focus(place);
    // A press that leaves focus where it is.
    within(element).getAllByRole("option")[1].click();
    await waitFor(() => expect(place).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(play()));
    expect(play()).not.toBeNull();
    expect(lost).toEqual([]);
  });
});

/**
 * A clover-root with these parts, each shown before the next comes: each renders alone, the
 * nearest their root first, then in the order they came.
 */
async function rootWith(content: unknown, tags: readonly string[]) {
  const root = mount("clover-root", content);
  for (const tag of tags) {
    const part = root.appendChild(document.createElement(tag));
    await waitFor(
      () =>
        expect(
          part.querySelector(
            '.clover-canvas-viewport, [role="tab"], [role="option"], a',
          ),
        ).not.toBeNull(),
      COLD,
    );
    // It follows its root from its effects on.
    await effectsRun();
  }
  return root;
}

describe("Focus in a clover-root, on what goes with its resource", () => {
  // What has focus goes, focus on it, before the Body renders, or after.
  it.each([
    ["a thumbnail", "before", "option", ["clover-items", "clover-body"]],
    ["a thumbnail", "after", "option", ["clover-body", "clover-items"]],
    ["a link", "before", "link", ["clover-rights", "clover-body"]],
    ["a link", "after", "link", ["clover-body", "clover-rights"]],
  ] as const)(
    "goes from %s that came %s its clover-body to the next view",
    async (_, __, role, tags) => {
      code.Timeline.come();
      const root = await rootWith(
        { ...bookJson, rights: "http://creativecommons.org/licenses/by/4.0/" },
        tags,
      );
      const [held] = within(root).getAllByRole(role);
      focus(held);
      root.iiifContent = audioJson;
      await waitFor(() => expect(held).not.toBeInTheDocument());
      await waitFor(
        () => expect(viewOf(root)).toHaveAccessibleName(/Simplest Audio/),
        COLD,
      );
      expect(viewOf(root)).toHaveFocus();
      expect(lost).toEqual([]);
    },
  );

  // So too with what goes as its view alone changes.
  it.each([
    ["before", ["clover-rendering", "clover-body"]],
    ["after", ["clover-body", "clover-rendering"]],
  ] as const)(
    "goes from a link of the view's own that came %s its clover-body to the next view",
    async (_, tags) => {
      const [first, second] = bookJson.items;
      const rendering = [
        {
          id: "https://example.org/page-1.pdf",
          type: "Text",
          format: "application/pdf",
          label: { en: ["Page 1 as a PDF"] },
        },
      ];
      const root = mount(
        "clover-root",
        { ...bookJson, items: [{ ...first, rendering }, second] },
        tags.map((tag) => `<${tag} of="canvas"></${tag}>`).join(""),
      );
      const link = await within(root).findByRole("link", { name: /Page 1/ });
      await waitFor(() => expect(viewOf(root)).not.toBeNull());
      await effectsRun();
      focus(link);
      root.clover!.goTo(second.id);
      await waitFor(() => expect(link).not.toBeInTheDocument());
      expect(viewOf(root)).toHaveAccessibleName(/Frontispiece/);
      expect(viewOf(root)).toHaveFocus();
      expect(lost).toEqual([]);
    },
  );

  // With no Body to wait on, and no view of its own.
  it.each([
    ["clover-canvas", bookJson],
    ["clover-timeline", audioJson],
    ["clover-scene", modelJson],
  ] as const)(
    "waits on the root where a %s by itself goes, for its next view",
    async (tag, content) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response("", { status: 404 })),
      );
      const root = await rootWith(content, [tag]);
      focus(viewOf(root)!);
      root.iiifContent = "https://example.org/missing.json";
      await waitFor(() => expect(viewOf(root)).toBeNull());
      expect(root).toHaveFocus();
      root.iiifContent = content;
      await waitFor(() => expect(viewOf(root)).toHaveFocus());
      expect(lost).toEqual([]);
      expect(root).not.toHaveAttribute("tabindex");
    },
  );

  // Another resource's view, first in the page, is not the root's to go to.
  it.each([
    ["clover-root", "<clover-body></clover-body>"],
    ["clover-canvas", ""],
    ["clover-timeline", ""],
  ])(
    "waits for its own list, never going into a %s of another resource inside it",
    async (tag, inside) => {
      const root = mount(
        "clover-root",
        bookJson,
        `<${tag}>${inside}</${tag}><clover-items layout="grid"></clover-items>`,
      );
      (root.querySelector(tag) as WithContent).iiifContent = mixed;
      await waitFor(() => expect(viewOf(root)).not.toBeNull(), COLD);
      const stop = () =>
        root.querySelector<HTMLElement>("[role=option][tabindex='0']")!;
      await waitFor(() => expect(stop()).not.toBeNull());
      await effectsRun();
      const last = stop();
      focus(last);
      root.iiifContent = { ...bookJson, id: "https://example.org/next" };
      await waitFor(() => expect(last).not.toBeInTheDocument());
      await waitFor(() => expect(stop()).toHaveFocus());
      expect(lost).toEqual([]);
    },
  );
});

describe("Focus on a recording's transport", () => {
  it("goes to its Play from a video to lone sound, which has another", async () => {
    const film = { ...filmJson.items[0], placeholderCanvas: undefined };
    const root = mount(
      "clover-root",
      { ...filmJson, items: [film, audioJson.items[0]] },
      "<clover-canvas></clover-canvas>",
    );
    const play = () => within(root).findByRole("button", { name: "Play" });
    const last = await play();
    await effectsRun();
    focus(last);
    root.clover!.goTo(audioJson.items[0].id);
    await waitFor(() => expect(last).not.toBeInTheDocument());
    await waitFor(async () => expect(await play()).toHaveFocus());
    expect(lost).toEqual([]);
  });
});

describe("Focus in a root whose next resource cannot be loaded", () => {
  const fails = async (element: WithContent, where: string) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    const held = await waitFor(() => {
      const found = element.querySelector<HTMLElement>(where);
      expect(found).not.toBeNull();
      return found!;
    }, COLD);
    // Every part follows its root from its effects on.
    await effectsRun();
    held.focus();
    expect(held).toHaveFocus();
    element.iiifContent = "https://example.org/missing.json";
    const alert = await within(element).findByRole("alert");
    await waitFor(() => expect(alert).toHaveFocus());
  };

  it.each([
    ["the view", ".clover-canvas-viewport"],
    ["the Panel", ".clover-panel button"],
    ["the Panel's toggle", '[data-button="panel"]'],
  ])("goes from %s to what says so, in a clover-viewer", async (_, where) => {
    await fails(mount("clover-viewer", bookJson), where);
  });

  // The Panel goes, focus in it, before the Body says so, or after.
  it.each([
    ["before", ["clover-panel", "clover-body"]],
    ["after", ["clover-body", "clover-panel"]],
  ] as const)(
    "goes from a clover-panel that came %s its clover-body to what that says",
    async (_, tags) => {
      await fails(await rootWith(bookJson, tags), '[role="tab"]');
    },
  );
});
