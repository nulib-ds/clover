/*
 * The standalone elements and the viewer's templates (AGENTS.md, "Standalone, and the
 * templates"), under Preact as they ship: a Canvas or a PDF alone or in a root, Items and a
 * Map alone, and a `<clover-viewer>` in the template it names, its stylesheet loading
 * beside it.
 */
import { fireEvent, waitFor, within } from "@testing-library/dom";

import { defineCloverElements } from "../define";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import audioJson from "../../fixtures/iiif-cookbook/0002-mvm-audio-v4.json";
import modelJson from "../../fixtures/iiif-cookbook/0608-mvm-3d-v4.json";
import placesJson from "../../fixtures/iiif-cookbook/0240-navPlace-on-canvases.json";
import { stubViewport } from "../../components/Canvas/testing/viewport";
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

/** The Scene's 3D drawing, without WebGL, as the Scene's own tests stand it in. */
vi.mock("../../components/Scene/cloverEngine", () => ({
  createEngine: () => ({
    load: vi.fn().mockResolvedValue({ center: [0, 0, 0], radius: 1 }),
    draw: vi.fn(),
    resize: vi.fn(),
    dispose: vi.fn(),
  }),
}));

/** A PDF of one page, painted at once, as the view's own tests stand it in, no words on it. */
vi.mock("../../components/Pdf/engine", async () => {
  const { fakePdf } = await import("../../components/Pdf/testing/pdf");
  return { openPdf: async () => fakePdf([[600, 800]]).doc };
});
vi.mock("../../components/Pdf/text/PageWords", () => ({
  carry: () => new Map(),
  pageId: () => "page",
  PageWords: () => null,
}));

/** MapLibre, as the Map's own tests stand it in: a map that loads at once. */
class FakeMap {
  canvas = document.createElement("canvas");
  private handlers: { event: string; fn: (event: unknown) => void }[] = [];
  private sources: Record<string, unknown> = {};
  private layers: { id: string }[] = [];
  constructor(options: { container?: HTMLElement }) {
    options.container?.append(this.canvas);
    queueMicrotask(() =>
      this.handlers
        .filter((handler) => handler.event === "load")
        .forEach((handler) => handler.fn({})),
    );
  }
  on(event: string, layer: unknown, fn?: (event: unknown) => void) {
    if (typeof layer === "function")
      this.handlers.push({ event, fn: layer as (event: unknown) => void });
    else if (fn) this.handlers.push({ event, fn });
  }
  getStyle = () => ({ layers: [] });
  addSource = (id: string, spec: object) =>
    (this.sources[id] = { ...spec, setData: vi.fn() });
  getSource = (id: string) => this.sources[id];
  removeSource = (id: string) => delete this.sources[id];
  addLayer = (layer: { id: string }) => this.layers.push(layer);
  getLayer = (id: string) => this.layers.find((layer) => layer.id === id);
  removeLayer = vi.fn();
  addControl = vi.fn();
  getCanvas = () => this.canvas;
  getZoom = () => 1;
  fitBounds = vi.fn();
  jumpTo = vi.fn();
  setPaintProperty = vi.fn();
  resize = vi.fn();
  remove = vi.fn();
}
vi.mock("maplibre-gl", () => ({
  Map: FakeMap,
  Popup: class {
    setLngLat = () => this;
    setDOMContent = () => this;
    addTo = () => this;
    remove = () => this;
  },
  NavigationControl: class {},
  setWorkerUrl: vi.fn(),
}));

let viewport: ReturnType<typeof stubViewport>;
beforeAll(async () => {
  defineCloverElements({});
  await loadCode();
}, LOADING);
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
});
afterEach(async () => {
  viewport.restore();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  await Promise.resolve();
});

/** Every request answered with `body`, as JSON. */
const serve = (body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ),
  );

const labelOf = (index: number) => bookJson.items[index].label.en[0];

describe("A Canvas, as an element", () => {
  it("draws what it is given, alone: a Manifest's first Canvas, by URL", async () => {
    serve(bookJson);
    document.body.innerHTML = `<clover-canvas iiif-content="https://example.org/book.json"></clover-canvas>`;
    const element = document.querySelector("clover-canvas") as HTMLElement;
    const view = await within(element).findByRole(
      "img",
      { name: labelOf(0) },
      { timeout: 4000 },
    );
    expect(view.closest("figure")).toHaveClass("clover-canvas");
  });

  it("hands focus on its way out of full screen on as that goes, never to the page", async () => {
    serve(bookJson);
    document.body.innerHTML = `<clover-canvas iiif-content="https://example.org/book.json"></clover-canvas>`;
    const element = document.querySelector("clover-canvas") as HTMLElement;
    const control = await within(element).findByRole(
      "button",
      { name: "Full screen" },
      { timeout: 4000 },
    );
    const fullScreen = (shown: Element | null) => {
      Object.defineProperty(document, "fullscreenElement", {
        configurable: true,
        get: () => shown,
      });
      document.dispatchEvent(new Event("fullscreenchange"));
    };
    try {
      fullScreen(control.closest("figure"));
      const exit = element.querySelector<HTMLElement>(
        ".clover-canvas-exit-full-screen",
      )!;
      await waitFor(() => expect(exit).toBeVisible());
      exit.focus();
      expect(exit).toHaveFocus();
    } finally {
      fullScreen(null);
    }
    // Before it is hidden, which a browser may take the focus of at once (Chromium).
    expect(control).toHaveFocus();
    await waitFor(() => expect(control).toHaveAccessibleName("Full screen"));
    expect(control).toHaveFocus();
  });

  it("shows its root's view inside a clover-root, as Body does", async () => {
    const root = document.createElement("clover-root") as HTMLElement & {
      iiifContent: unknown;
    };
    root.innerHTML = `<clover-canvas></clover-canvas><clover-next></clover-next>`;
    root.iiifContent = bookJson;
    document.body.append(root);
    await within(root).findByRole(
      "img",
      { name: labelOf(0) },
      { timeout: 4000 },
    );
    fireEvent.click(await within(root).findByRole("button", { name: "Next" }));
    expect(
      await within(root).findByRole("img", { name: labelOf(1) }),
    ).toBeInTheDocument();
  });
});

describe("A Timeline and a Scene, as elements", () => {
  it("plays a Manifest's first Timeline, by URL, in the Canvas's figure", async () => {
    serve(audioJson);
    document.body.innerHTML = `<clover-timeline iiif-content="https://example.org/audio.json"></clover-timeline>`;
    const element = document.querySelector("clover-timeline") as HTMLElement;
    const play = await within(element).findByRole(
      "button",
      { name: "Play" },
      { timeout: 4000 },
    );
    expect(play.closest("figure")).toHaveClass(
      "clover-canvas",
      "clover-timeline",
    );
  });

  it("draws a Scene it is given, and its root's Scene inside a clover-root", async () => {
    const scene = document.createElement("clover-scene") as HTMLElement & {
      scene: unknown;
    };
    scene.scene = modelJson.items[0];
    document.body.append(scene);
    const view = await within(scene).findByRole(
      "img",
      { name: "A Scene" },
      { timeout: 4000 },
    );
    expect(view.closest("figure")).toHaveClass("clover-scene");
    document.body.innerHTML = "";

    const root = document.createElement("clover-root") as HTMLElement & {
      iiifContent: unknown;
    };
    root.innerHTML = `<clover-scene></clover-scene>`;
    root.iiifContent = modelJson;
    document.body.append(root);
    expect(
      await within(root).findByRole(
        "img",
        { name: "A Scene" },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
  });
});

describe("A PDF, as an element", () => {
  type Given = HTMLElement & Record<string, unknown>;
  const paints = (name: string, body: object) => ({
    id: `https://example.org/${name}`,
    type: "Canvas",
    label: { en: [name] },
    items: [
      {
        type: "AnnotationPage",
        items: [
          {
            type: "Annotation",
            motivation: "painting",
            target: `https://example.org/${name}`,
            body: { id: `https://example.org/${name}/file`, ...body },
          },
        ],
      },
    ],
  });
  const PDF = { type: "Text", format: "application/pdf" };
  const records = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: "https://example.org/records",
    type: "Manifest",
    label: { en: ["Records"] },
    items: [
      paints("A picture", { type: "Image", format: "image/jpeg" }),
      paints("A report", PDF),
      paints("A letter", PDF),
    ],
  };
  const view = (element: Element, name: string) =>
    within(element as HTMLElement).findByRole(
      "group",
      { name },
      { timeout: 4000 },
    );

  it("shows what it is given, alone: a Manifest's first Canvas to paint one, by URL", async () => {
    serve(records);
    document.body.innerHTML = `<clover-pdf iiif-content="https://example.org/records"></clover-pdf>`;
    const element = document.querySelector("clover-pdf") as Given;
    const heard = vi.fn();
    element.addEventListener("clover-content-state-change", heard);
    const shown = await view(element, "A report");
    expect(shown.closest("figure")).toHaveClass("clover-canvas", "clover-pdf");
    await waitFor(() => expect(heard).toHaveBeenCalled());
    expect(heard.mock.lastCall![0].detail.json.target).toMatchObject({
      id: "https://example.org/A report",
    });
  });

  it("shows a Canvas handed to it, with the page's own buttons among its controls", async () => {
    const element = document.createElement("clover-pdf") as unknown as Given;
    element.canvas = records.items[2];
    element.controlButtons = {
      zoomIn: () => {
        const button = document.createElement("button");
        button.textContent = "Mine";
        return button;
      },
    };
    document.body.append(element);
    await view(element, "A letter");
    expect(
      await within(element).findByRole("button", { name: "Zoom in" }),
    ).toHaveTextContent("Mine");
  });

  it("shows its root's PDF inside a clover-root, and nothing for any other view", async () => {
    const root = document.createElement("clover-root") as unknown as Given;
    root.innerHTML = `<clover-pdf></clover-pdf><clover-next></clover-next><clover-previous></clover-previous>`;
    root.iiifContent = records;
    document.body.append(root);
    const element = root.querySelector("clover-pdf")!;
    // Each button is another element, drawn a moment before or after the view.
    const press = async (name: string) => {
      const button = await within(root).findByRole("button", { name });
      await waitFor(() => expect(button).not.toHaveAttribute("aria-disabled"));
      fireEvent.click(button);
    };
    await within(root).findByRole("button", { name: "Next" });
    // Its bar shows until it has its root's resource, which the button may have first.
    await waitFor(() => expect(element).toBeEmptyDOMElement());
    await press("Next");
    await view(element, "A report");
    await press("Previous");
    await waitFor(() => expect(element).toBeEmptyDOMElement());
  });

  // It waits for its code twice there: once for its root's view, then for its own.
  it("shows what it is given in place of its root's view", async () => {
    const root = document.createElement("clover-root") as unknown as Given;
    root.innerHTML = `<clover-pdf></clover-pdf>`;
    root.iiifContent = { ...records, items: [records.items[1]] };
    document.body.append(root);
    const element = root.querySelector("clover-pdf") as Given;
    await view(element, "A report");
    element.iiifContent = { ...records, items: [records.items[2]] };
    await view(element, "A letter");
  });
});

describe("Items and a Map, alone", () => {
  it("lists a Collection's members as links", async () => {
    const MEMBER = "https://example.org/letter.json";
    serve({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/shelf.json",
      type: "Collection",
      label: { en: ["Shelf"] },
      items: [{ id: MEMBER, type: "Manifest", label: { en: ["A letter"] } }],
    });
    document.body.innerHTML = `<clover-items iiif-content="https://example.org/shelf.json"></clover-items>`;
    const link = await within(document.body).findByRole(
      "link",
      { name: /A letter/ },
      { timeout: 4000 },
    );
    expect(link).toHaveAttribute("href", MEMBER);
  });

  it("maps the places of what it is given, each an item under it", async () => {
    const map = document.createElement("clover-map") as HTMLElement & {
      iiifContent: unknown;
    };
    map.iiifContent = placesJson;
    document.body.append(map);
    await waitFor(
      () =>
        expect(
          map.querySelectorAll('.clover-geomap-items [role="option"]').length,
        ).toBeGreaterThan(0),
      { timeout: 4000 },
    );
  });

  it('lists none with items="false"', async () => {
    const map = document.createElement("clover-map") as HTMLElement & {
      iiifContent: unknown;
    };
    map.setAttribute("items", "false");
    map.iiifContent = placesJson;
    document.body.append(map);
    await waitFor(
      () => expect(map.querySelector(".clover-geomap")).not.toBeNull(),
      {
        timeout: 4000,
      },
    );
    expect(map.querySelector(".clover-geomap-items")).toBeNull();
  });
});

describe("<clover-viewer template>", () => {
  type Viewer = HTMLElement & { iiifContent: unknown };
  const viewer = (attributes: Record<string, string>) => {
    const element = document.createElement("clover-viewer") as Viewer;
    for (const [name, value] of Object.entries(attributes))
      element.setAttribute(name, value);
    element.iiifContent = bookJson;
    document.body.append(element);
    return element;
  };

  it("draws the template it names, its stylesheet with it, after Clover's own", async () => {
    const sheet = () =>
      document.head.querySelector<HTMLElement>(
        'style[data-clover="templates/document/Document"]',
      );
    expect(sheet()).toBeNull();
    const element = viewer({ template: "document" });
    await waitFor(
      () =>
        expect(
          element.querySelector(".clover-template-document"),
        ).not.toBeNull(),
      { timeout: 4000 },
    );
    // Brought by the template's code, after Clover's own sheets, as `templates.css` is.
    const sheets = [
      ...document.head.querySelectorAll<HTMLElement>(
        "style[data-clover-index]",
      ),
    ];
    expect(sheets.at(-1)).toBe(sheet());
    const indexes = sheets.map((style) => Number(style.dataset.cloverIndex));
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
  });

  it("hands a template its own attributes, and none of another's", async () => {
    const gallery = viewer({
      template: "gallery",
      size: "12rem",
      items: "grid",
      // Default's alone.
      "panel-toggle": "",
    });
    await waitFor(
      () =>
        expect(
          gallery.querySelector(".clover-template-gallery"),
        ).not.toBeNull(),
      { timeout: 4000 },
    );
    const box = gallery.querySelector(
      ".clover-template-gallery",
    ) as HTMLElement;
    expect(box.style.getPropertyValue("--clover-items-size")).toBe("12rem");
    expect(box).not.toHaveAttribute("items");
    expect(gallery.querySelector("[paneltoggle]")).toBeNull();

    const plain = viewer({ size: "12rem" });
    await within(plain).findByRole("heading", {
      level: 2,
      name: "Simple Manifest - Book",
    });
    expect(plain.querySelector(".clover-template-default")).not.toBeNull();
    expect(plain.querySelector("[size]")).toBeNull();
  });

  it("gives the Gallery's lightbox the background its attribute names, the Gallery in sight around it", async () => {
    const element = viewer({
      template: "gallery",
      "lightbox-background-color": "#fafafa",
    });
    const cells = await within(element).findAllByRole(
      "option",
      {},
      { timeout: 4000 },
    );
    fireEvent.click(cells[1]);
    const panel = await within(element).findByRole("dialog");
    expect(panel.style.backgroundColor).toBe("rgb(250, 250, 250)");
    expect(element.querySelector(".clover-template-gallery")).toHaveAttribute(
      "data-lightbox",
      "over",
    );
  });
});
