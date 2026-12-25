/*
 * Under Preact, as the element ships (`vitest.preact.config.mjs`), so with DOM Testing
 * Library: React Testing Library would bring React.
 */
import { fireEvent, waitFor, within } from "@testing-library/dom";

import { defineCloverElements } from "../define";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import renderingJson from "../../fixtures/iiif-cookbook/0046-rendering.json";
import pdfJson from "../../fixtures/mocks/pdf/manifest.json";
import { stubViewport } from "../../components/Canvas/testing/viewport";
import { stubColumn } from "../../components/Pdf/testing/pdf";
import { initCloverI18n } from "../../i18n";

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

/** A PDF of one page, painted at once, as the view's own tests stand it in, no words on it. */
vi.mock("../../components/Pdf/engine", async () => {
  const { fakePdf } = await import("../../components/Pdf/testing/pdf");
  return { openPdf: async () => fakePdf([[595, 842]]).doc };
});
vi.mock("../../components/Pdf/text/PageWords", () => ({
  carry: () => new Map(),
  pageId: () => "page",
  PageWords: () => null,
}));

let viewport: ReturnType<typeof stubViewport>;
type CloverViewer = HTMLElement & { iiifContent: unknown };
/** Made, and given its content, before the element is defined: a script loaded late. */
let early: CloverViewer;
beforeAll(() => {
  early = document.createElement("clover-viewer") as CloverViewer;
  early.iiifContent = bookJson;
  defineCloverElements({});
});
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
});
afterEach(() => {
  viewport.restore();
  document.body.innerHTML = "";
});

function mount(
  attributes: Record<string, string> = {},
  content: unknown = bookJson,
) {
  const element = document.createElement("clover-viewer") as CloverViewer;
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  element.iiifContent = content;
  document.body.append(element);
  return element;
}

/** Wait for the Viewer to draw its title. */
const drawn = (element: HTMLElement) =>
  within(element).findByRole("heading", {
    level: 2,
    name: "Simple Manifest - Book",
  });

describe("<clover-viewer>", () => {
  it("renders the Viewer in its light DOM, from a IIIF object set as a property", async () => {
    const element = mount();
    // The file's first Viewer loads it all cold: ~0.8s alone, more beside other files.
    expect(
      await within(element).findByRole(
        "heading",
        { level: 2, name: "Simple Manifest - Book" },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(element.shadowRoot).toBeNull();
    // The stylesheet is in the document once, however many elements there are.
    mount();
    expect(
      document.querySelectorAll('style[data-clover="elements"]'),
    ).toHaveLength(1);
  });

  it("loads each of Clover's sheets with the code that draws what it styles, in their order", async () => {
    const element = mount();
    await drawn(element);
    const sheets = () => [
      ...document.head.querySelectorAll<HTMLElement>(
        "style[data-clover-index]",
      ),
    ];
    const keys = sheets().map((style) => style.dataset.clover);
    // Every element's scale, a part's own sheet, and the runs the rest ride in.
    expect(keys).toEqual(
      expect.arrayContaining(["styles/scale", "components/Label/Label"]),
    );
    expect(keys.some((key) => key!.startsWith("styles-"))).toBe(true);
    /*
     * Nothing it does not draw: no media, no other template. (Nor a map, but this runs
     * the source, where the parts bring `Map` with them, `<Clover.Map />`; the elements'
     * build loads it for a `<clover-map>` alone, and React's drops it where no map is
     * drawn, `build/bundle.test.mjs`.)
     */
    for (const absent of [
      "components/Canvas/media/Transport",
      "templates/document/Document",
    ])
      expect(keys).not.toContain(absent);
    // In the stylesheet's order, after the elements' own.
    const indexes = sheets().map((style) => Number(style.dataset.cloverIndex));
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    expect(
      document.head
        .querySelector('style[data-clover="elements"]')!
        .compareDocumentPosition(sheets()[0]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Each once, however many viewers.
    await drawn(mount());
    expect(sheets()).toHaveLength(keys.length);
  });

  it("maps attributes to the Viewer's props, `false`, in any case, turning a part off", async () => {
    const element = mount({ panel: " FALSE ", items: "False" });
    await drawn(element);
    expect(within(element).queryByRole("tab", { name: "About" })).toBeNull();
    expect(element.querySelector(".clover-items")).toBeNull();
  });

  it("controls leaves out the Body's controls: some by the property, every one by the attribute", async () => {
    // Offered by default.
    const given = mount();
    expect(
      await within(given).findByRole("button", { name: "Full screen" }),
    ).toBeInTheDocument();
    given.remove();

    // The property, which wins over the attribute: every control but Full screen.
    const some = mount({ controls: "false" }) as CloverViewer & {
      controls?: unknown;
    };
    some.controls = { fullPage: false };
    expect(
      await within(some).findByRole("button", { name: "Zoom in" }),
    ).toBeInTheDocument();
    expect(
      within(some).queryByRole("button", { name: "Full screen" }),
    ).toBeNull();
    some.remove();

    // The attribute: none of them, the Body's row kept for what the template puts in it.
    const none = mount({ controls: " False " });
    await drawn(none);
    await waitFor(() =>
      expect(none.querySelector(".clover-canvas-controls")).not.toBeNull(),
    );
    for (const name of ["Zoom in", "Full screen"])
      expect(within(none).queryByRole("button", { name }), name).toBeNull();
  });

  it("download=false leaves out About's Download button", async () => {
    const shown = mount({}, renderingJson);
    expect(
      await within(shown).findByRole("button", { name: "Download" }),
    ).toBeInTheDocument();
    shown.remove();

    const element = mount({ download: "false" }, renderingJson);
    await within(element).findByRole("heading", { name: "About" });
    expect(
      within(element).queryByRole("button", { name: "Download" }),
    ).toBeNull();
    expect(within(element).queryByRole("link", { name: /PDF/ })).toBeNull();
  });

  it("print offers Print in its Download, a press of it an event the page can cancel", async () => {
    const open = vi.fn(() => null);
    vi.stubGlobal("open", open);
    const element = mount({ print: "" });
    fireEvent.click(
      await within(element).findByRole("button", { name: "Download" }),
    );
    const print = within(
      await within(element).findByRole("group", { name: "All pages" }),
    ).getByRole("button", { name: "Print" });
    const heard = vi.fn((event: Event) => event.preventDefault());
    element.addEventListener("clover-print", heard, { once: true });
    fireEvent.click(print);
    expect(
      (heard.mock.calls[0][0] as CustomEvent).detail.canvases,
    ).toHaveLength(bookJson.items.length);
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(print);
    expect(open).toHaveBeenCalledWith("");
    vi.unstubAllGlobals();
  });

  it("takes items' layout in any case, and warns of one it doesn't know", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const listed = mount({ items: "List" });
    await drawn(listed);
    expect(listed.querySelector(".clover-items")).toHaveAttribute(
      "data-layout",
      "list",
    );
    expect(warn).not.toHaveBeenCalled();

    const element = mount({ items: "unknown" });
    await drawn(element);
    expect(element.querySelector(".clover-items")).toHaveAttribute(
      "data-layout",
      "slider",
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('items="unknown"'),
    );
    warn.mockRestore();
  });

  // As `defaultManifestId`, which lets the reader move on (`Root.test.tsx`).
  it("opens a Collection at manifest-id", async () => {
    const LETTER = "https://example.org/letter";
    const letter = {
      ...bookJson,
      id: LETTER,
      label: { en: ["A letter"] },
      items: [bookJson.items[0]],
    };
    const shelf = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/shelf",
      type: "Collection",
      label: { en: ["Shelf"] },
      items: [
        { id: bookJson.id, type: "Manifest", label: { en: ["The book"] } },
        { id: LETTER, type: "Manifest", label: { en: ["A letter"] } },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) =>
          new Response(JSON.stringify(url === LETTER ? letter : bookJson), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const element = mount({ "manifest-id": LETTER }, shelf);
    expect(
      await within(element).findByRole("heading", {
        level: 2,
        name: "A letter",
      }),
    ).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("takes a property set before the element was defined", async () => {
    document.body.append(early); // upgraded as it connects
    expect(await drawn(early)).toBeInTheDocument();
    expect(Object.prototype.hasOwnProperty.call(early, "iiifContent")).toBe(
      false,
    );
    expect(early.iiifContent).toBe(bookJson);
  });

  it("gives two viewers on one page ids of their own, each naming its own", async () => {
    const one = mount();
    const two = mount();
    await drawn(one);
    await drawn(two);
    const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const element of [one, two]) {
      const references = [
        ...element.querySelectorAll(
          "[aria-controls], [aria-labelledby], [aria-describedby], label[for]",
        ),
      ].flatMap((node) =>
        ["aria-controls", "aria-labelledby", "aria-describedby", "for"]
          .flatMap((name) => node.getAttribute(name)?.split(/\s+/) ?? [])
          .filter(Boolean),
      );
      expect(references.length).toBeGreaterThan(0);
      for (const id of references) {
        expect(element.contains(document.getElementById(id))).toBe(true);
      }
    }
  });

  it("header=false leaves out the title over the Body", async () => {
    const element = mount({ header: "false" });
    // The strip still draws, so the Manifest has loaded.
    await within(element).findByRole("button", { name: "Next" });
    expect(
      within(element).queryByRole("heading", {
        level: 2,
        name: "Simple Manifest - Book",
      }),
    ).toBeNull();
  });

  it("header reads as a boolean does, present or any word but false", async () => {
    for (const value of ["", "true", " TRUE "]) {
      const element = mount({ header: value });
      expect(
        await within(element).findByRole("heading", {
          level: 2,
          name: "Simple Manifest - Book",
        }),
      ).toBeInTheDocument();
      element.remove();
    }
  });

  it('header="collection", in any case, keeps the Collection\'s line alone', async () => {
    const LETTER = "https://example.org/letter";
    const letter = {
      ...bookJson,
      id: LETTER,
      label: { en: ["A letter"] },
      items: [bookJson.items[0]],
    };
    // Two members, so there is a pager to step between them.
    const shelf = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/shelf",
      type: "Collection",
      label: { en: ["Shelf"] },
      items: [
        { id: bookJson.id, type: "Manifest", label: { en: ["The book"] } },
        { id: LETTER, type: "Manifest", label: { en: ["A letter"] } },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) =>
          new Response(JSON.stringify(url === LETTER ? letter : bookJson), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const element = mount({ header: " Collection " }, shelf);
    expect(
      await within(element).findByRole("navigation", { name: "Collection" }),
    ).toBeInTheDocument();
    const header = element.querySelector(".clover-template-default-header")!;
    expect(header).toHaveTextContent("Shelf");
    expect(element.querySelector(".clover-template-default-title")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("heading-level sets the title's level, and the panel's a level below", async () => {
    const element = mount({ "heading-level": "4" });
    expect(
      await within(element).findByRole("heading", {
        level: 4,
        name: "Simple Manifest - Book",
      }),
    ).toBeInTheDocument();
    expect(
      within(element).getByRole("heading", { level: 5, name: "About" }),
    ).toBeInTheDocument();
  });

  it("with header=false, the panel's sections take heading-level themselves", async () => {
    const element = mount({ header: "false", "heading-level": "3" });
    expect(
      await within(element).findByRole("heading", { level: 3, name: "About" }),
    ).toBeInTheDocument();
  });

  it("tells the page where the reader moves, as events", async () => {
    const element = mount();
    const moved = vi.fn();
    element.addEventListener("clover-canvas-change", (event) =>
      moved((event as CustomEvent).detail),
    );
    fireEvent.click(
      await within(element).findByRole("button", { name: "Next" }),
    );
    await waitFor(() =>
      expect(moved).toHaveBeenCalledWith({ canvasId: bookJson.items[1].id }),
    );
  });

  it("lets a page without React set Clover's language, and marks it where the page's differs", async () => {
    document.documentElement.lang = "fr";
    const Element = customElements.get("clover-viewer") as unknown as {
      initCloverI18n: typeof initCloverI18n;
    };
    const element = mount();
    const next = await within(element).findByRole("button", { name: "Next" });
    await waitFor(() => expect(next).toHaveAttribute("lang", "en"));
    expect(element.querySelector(".clover-root")).not.toHaveAttribute("lang");

    // Chosen, as a visitor would choose it: the visitor's own is English.
    const i18n = await Element.initCloverI18n();
    void i18n.chooseInterfaceLanguage("fr");
    try {
      // Not even `lang=""`, which says the language is unknown: Preact leaves it.
      const suivant = await within(element).findByRole("button", {
        name: "Suivant",
      });
      await waitFor(() => expect(suivant).not.toHaveAttribute("lang"));
      expect(element.querySelector('[lang=""]')).toBeNull();
    } finally {
      await i18n.chooseInterfaceLanguage();
      document.documentElement.lang = "";
    }
  });

  it("tears down when removed, and not when moved", async () => {
    const element = mount();
    await drawn(element);
    const other = document.createElement("div");
    document.body.append(other);
    other.append(element); // a move: disconnected, then connected again at once
    await Promise.resolve();
    expect(
      within(element).getByRole("heading", {
        level: 2,
        name: "Simple Manifest - Book",
      }),
    ).toBeInTheDocument();
    element.remove();
    await Promise.resolve();
    await waitFor(() => expect(element.childNodes).toHaveLength(0));
  });

  // Held in React by the templates' own tests (`templates/pdf.test.tsx`).
  it("in Document, opens a work that is one PDF at once, and once closed leaves it closed", async () => {
    const layout = stubColumn();
    const elsewhere = document.body.appendChild(
      document.createElement("button"),
    );
    elsewhere.focus();
    const element = mount({ template: "document" }, pdfJson);
    const isOpen = () => element.querySelector("[data-expanded]") !== null;
    /** The view of the PDF this names, once its first page shows. */
    const shows = async (name: RegExp, role = "group") => {
      const view = await within(element).findByRole(role, { name });
      await waitFor(() =>
        expect(view.closest("figure")).toHaveAttribute("data-status", "ready"),
      );
      return view;
    };
    const first = await shows(/^Science and the public/);
    expect(isOpen()).toBe(true);
    expect(elsewhere).toHaveFocus();

    fireEvent.keyDown(first, { key: "Escape" });
    await waitFor(() => expect(first).toHaveFocus());
    expect(await shows(/^Science and the public/, "img")).toBe(first);
    element.setAttribute("heading-level", "3");
    await within(element).findByRole("heading", { level: 3 });
    expect(isOpen()).toBe(false);

    element.iiifContent = JSON.parse(
      JSON.stringify(pdfJson)
        .replaceAll("/mocks/pdf/", "/mocks/another/")
        .replaceAll(pdfJson.items[0].label.en[0], "Another"),
    );
    await shows(/^Another$/);
    expect(isOpen()).toBe(true);
    layout.restore();
  });

  // Views side by side, each named by the page (Mat, 2026-12-18: "Number each view").
  it("is a group the page names, named once, whose landmarks each add its name", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const element = mount({ "aria-label": "1 / 2" });
    await drawn(element);
    expect(element).toHaveAttribute("role", "group");
    // Its template's Root is not named again.
    expect(
      within(document.body).getAllByRole("group", { name: "1 / 2" }),
    ).toEqual([element]);
    expect(
      await within(element).findByRole("complementary", {
        name: "Information panel 1 / 2",
      }),
    ).toBeInTheDocument();
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("names the element"),
    );
    warn.mockRestore();
  });
});
