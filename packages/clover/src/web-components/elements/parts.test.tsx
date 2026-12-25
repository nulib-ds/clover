/*
 * The parts that read their root's state, as elements, under
 * Preact as they ship: each draws its part from the `<clover-root>` it is in, or
 * the value it is given; a part that needs a root draws nothing without one, and says so.
 */
import { fireEvent, waitFor, within } from "@testing-library/dom";

import { defineCloverElements } from "../define";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import renderingJson from "../../fixtures/iiif-cookbook/0046-rendering.json";
import shapeJson from "../../fixtures/iiif-cookbook/0261-non-rectangular-commenting.json";
import largeJson from "../../fixtures/iiif-cookbook/0540-link-for-opening-multiple-canvases-manifest.json";
import pagedJson from "../../fixtures/mocks/paged/manifest.json";
import pdfJson from "../../fixtures/mocks/pdf/manifest.json";
import { stubViewport } from "../../components/Canvas/testing/viewport";
import { fakePdf, stubColumn } from "../../components/Pdf/testing/pdf";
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

/** A PDF, opened without PDF.js, a page's words a heading at the level its view gives. */
vi.mock("../../components/Pdf/engine", () => ({
  openPdf: vi.fn(async () => fakePdf([[595, 842]]).doc),
}));
vi.mock("../../components/Pdf/text/PageWords", async () => {
  const { createElement, useEffect } = await import("react");
  return {
    carry: () => new Map(),
    pageId: ({ id }: { id: string }, index: number) =>
      `${id}-page-${index + 1}`,
    PageWords: ({ page, headingLevel, onWords }: any) => {
      useEffect(() => onWords(true), [onWords]);
      return createElement(`h${headingLevel}`, null, `On ${page.pageNumber}`);
    },
  };
});

const ASSETS = {};

let viewport: ReturnType<typeof stubViewport>;
beforeAll(async () => {
  defineCloverElements(ASSETS);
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

type WithContent = HTMLElement & { iiifContent: unknown };

/** A `<clover-root>` holding `html`, its content set as a property, on the page. */
function root(html: string, content: unknown = pagedJson) {
  const element = document.createElement("clover-root") as WithContent;
  element.innerHTML = html;
  element.iiifContent = content;
  document.body.append(element);
  return element;
}

const paged = pagedJson as Record<string, any>;

/** A Collection of two Manifests, the book and a letter, each answered by `fetch`. */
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
const stubShelf = () =>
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

describe("The parts that read a root's state, as elements", () => {
  it("draws each property of the root's Manifest", async () => {
    const element = root(`
      <clover-summary></clover-summary>
      <clover-metadata></clover-metadata>
      <clover-required-statement></clover-required-statement>
      <clover-rights></clover-rights>
      <clover-homepage></clover-homepage>
      <clover-see-also></clover-see-also>
      <clover-part-of></clover-part-of>
      <clover-id></clover-id>
      <clover-thumbnail alt=""></clover-thumbnail>
    `);
    const part = (tag: string) => element.querySelector(tag)!;
    await waitFor(() =>
      expect(part("clover-summary")).toHaveTextContent(
        "The White Sewing Machine Company",
      ),
    );
    await waitFor(() =>
      expect(part("clover-metadata").querySelector("dl")).not.toBeNull(),
    );
    expect(part("clover-metadata")).toHaveTextContent("Alternate Title");
    expect(part("clover-required-statement")).toHaveTextContent("Attribution");
    expect(
      within(part("clover-rights") as HTMLElement).getByRole("link"),
    ).toHaveAttribute("href", paged.rights);
    expect(
      within(part("clover-id") as HTMLElement).getByRole("link"),
    ).toHaveAttribute("href", paged.id);
    expect(
      within(part("clover-homepage") as HTMLElement).getByRole("link"),
    ).toHaveAttribute("href", paged.homepage[0].id);
    expect(
      within(part("clover-see-also") as HTMLElement).getAllByRole("link")
        .length,
    ).toBeGreaterThan(0);
    expect(
      within(part("clover-part-of") as HTMLElement).getAllByRole("link").length,
    ).toBeGreaterThan(0);
    await waitFor(() =>
      expect(part("clover-thumbnail").querySelector("img")).toHaveAttribute(
        "alt",
        "",
      ),
    );
  });

  it("lists the providers, and with a clover-logo in it, each one's logo alone", async () => {
    const element = root(`
      <clover-provider data-test="whole"></clover-provider>
      <clover-provider data-test="logos"><clover-logo></clover-logo></clover-provider>
      <clover-logo data-test="alone"></clover-logo>
    `);
    const part = (name: string) =>
      element.querySelector<HTMLElement>(`[data-test="${name}"]`)!;
    const [agent] = paged.provider;
    await waitFor(() =>
      expect(
        within(part("whole")).getByRole("link", {
          name: "Northwestern University Libraries",
        }),
      ).toHaveAttribute("href", agent.homepage[0].id),
    );
    await waitFor(() =>
      expect(
        within(part("logos")).getByRole("img", {
          name: "Northwestern University Libraries",
        }),
      ).toBeInTheDocument(),
    );
    // Its clover-logo is read, not drawn: one logo, the provider's, and no name beside it.
    expect(part("logos").querySelectorAll("img")).toHaveLength(1);
    expect(
      within(part("logos")).queryByText("Northwestern University Libraries"),
    ).toBeNull();
    await waitFor(() =>
      expect(
        within(part("alone")).getByRole("img", {
          name: "Northwestern University Libraries",
        }),
      ).toHaveAttribute("src", agent.logo[0].id),
    );
  });

  it("shows nothing of a provider with no logo where it draws logos alone", async () => {
    const element = root(`
      <clover-provider data-test="whole"></clover-provider>
      <clover-provider data-test="logos"><clover-logo></clover-logo></clover-provider>
    `);
    const part = (name: string) =>
      element.querySelector<HTMLElement>(`[data-test="${name}"]`)!;
    const agent = { ...paged.provider[0], logo: undefined };
    Object.assign(part("whole"), { value: [agent] });
    Object.assign(part("logos"), { value: [agent] });
    await waitFor(() =>
      expect(
        within(part("whole")).getByRole("link", {
          name: "Northwestern University Libraries",
        }),
      ).toHaveAttribute("href", agent.homepage[0].id),
    );
    expect(part("whole").querySelector("img")).toBeNull();
    // No empty link, a tab stop with no name: a list of none, which its stylesheet hides.
    const list = () => part("logos").querySelector(".clover-provider");
    await waitFor(() => expect(list()).toHaveAttribute("data-empty"));
    expect(within(part("logos")).queryByRole("link")).toBeNull();
    // Its name, once it holds no clover-logo, and gone again with one.
    const logo = part("logos").querySelector("clover-logo")!;
    logo.remove();
    expect(
      await within(part("logos")).findByRole("link", {
        name: "Northwestern University Libraries",
      }),
    ).toHaveAttribute("href", agent.homepage[0].id);
    expect(list()).not.toHaveAttribute("data-empty");
    part("logos").append(logo);
    await waitFor(() => expect(list()).toHaveAttribute("data-empty"));
  });

  it("blends each logo into the page, but where its clover-logo says blend=false", async () => {
    const element = root(`
      <clover-provider data-test="logos"><clover-logo blend="false"></clover-logo></clover-provider>
      <clover-logo data-test="alone"></clover-logo>
      <clover-logo data-test="published" blend="false"></clover-logo>
    `);
    const part = (name: string) =>
      element.querySelector<HTMLElement>(`[data-test="${name}"]`)!;
    await waitFor(() =>
      expect(part("alone").querySelector("img")).not.toBeNull(),
    );
    await waitFor(() =>
      expect(part("logos").querySelector("img")).not.toBeNull(),
    );
    await waitFor(() =>
      expect(part("published").querySelector("img")).not.toBeNull(),
    );
    expect(part("alone").querySelector("svg.clover-logo-blend")).not.toBeNull();
    expect(part("published").querySelector("svg")).toBeNull();
    expect(part("logos").querySelector("svg")).toBeNull();
    // A provider's clover-logo is watched: blended again once its blend goes.
    part("logos").querySelector("clover-logo")!.removeAttribute("blend");
    await waitFor(() =>
      expect(
        part("logos").querySelector("svg.clover-logo-blend"),
      ).not.toBeNull(),
    );
  });

  it("draws no broken logo, and drops a provider its logo alone stood for", async () => {
    const element = root(`
      <clover-provider data-test="whole"></clover-provider>
      <clover-provider data-test="logos"><clover-logo></clover-logo></clover-provider>
    `);
    const part = (name: string) =>
      element.querySelector<HTMLElement>(`[data-test="${name}"]`)!;
    const name = "Northwestern University Libraries";
    await waitFor(() =>
      expect(part("logos").querySelector("img")).not.toBeNull(),
    );
    await waitFor(() =>
      expect(part("whole").querySelector("img")).not.toBeNull(),
    );
    fireEvent.error(part("logos").querySelector("img")!);
    fireEvent.error(part("whole").querySelector("img")!);
    // The logo alone: no picture and no empty link, a list of none its stylesheet hides.
    await waitFor(() =>
      expect(part("logos").querySelector("ul")).toHaveAttribute("data-empty"),
    );
    // The logo beside the name: the name, still linked.
    await waitFor(() => expect(part("whole").querySelector("img")).toBeNull());
    expect(
      within(part("whole")).getByRole("link", { name }),
    ).toBeInTheDocument();
  });

  it("reads the Canvas in view with of=canvas, and shows a value given it, anywhere", async () => {
    const element = root(`
      <clover-label of="canvas" as="p"></clover-label>
      <clover-next></clover-next>
    `);
    const place = element.querySelector("clover-label")!;
    await waitFor(() => expect(place).toHaveTextContent("Front Cover"));
    fireEvent.click(
      await within(element).findByRole("button", { name: "Next" }),
    );
    await waitFor(() => expect(place).toHaveTextContent("Page 1"));

    // Alone, each shows what it is given: text, a URL, or JSON.
    document.body.insertAdjacentHTML(
      "beforeend",
      `<clover-summary value='{"en":["A summary of my own"]}'></clover-summary>
       <clover-rights value="https://creativecommons.org/licenses/by/4.0/"></clover-rights>
       <clover-value value="**Bold**, from Markdown" format="text/markdown"></clover-value>`,
    );
    await waitFor(() =>
      expect(document.querySelector("clover-summary")).toHaveTextContent(
        "A summary of my own",
      ),
    );
    await waitFor(() =>
      expect(document.querySelector("clover-rights a")).toHaveAttribute(
        "href",
        "https://creativecommons.org/licenses/by/4.0/",
      ),
    );
    // Markdown's converter and the sanitizer load the first time they are needed.
    await waitFor(
      () =>
        expect(document.querySelector("clover-value b")).toHaveTextContent(
          "Bold",
        ),
      { timeout: 5000 },
    );
  });

  // Preact writes an `href` as it is given, a script's too, as React 18 does.
  it("links a value only by http, https or mailto, and shows any other's words unlinked", async () => {
    const script = "javascript:alert(document.domain)";
    document.body.insertAdjacentHTML(
      "beforeend",
      `<clover-rights value="${script}"></clover-rights>
       <clover-id value="${script}"></clover-id>
       <clover-homepage value='[{"id":"${script}","type":"Text","label":{"en":["The page"]}}]'></clover-homepage>
       <clover-rendering value='[{"id":"mailto:archives@example.org","type":"Text","label":{"en":["Write for a copy"]}}]'></clover-rendering>`,
    );
    await waitFor(() => {
      expect(
        document.querySelector("clover-rights span.clover-rights"),
      ).toHaveTextContent(script);
      expect(
        document.querySelector("clover-id span.clover-id"),
      ).toHaveTextContent(script);
      expect(document.querySelector("clover-homepage li")).toHaveTextContent(
        "The page",
      );
      expect(document.querySelector("clover-rendering a")).toHaveAttribute(
        "href",
        "mailto:archives@example.org",
      );
    });
    expect(document.querySelectorAll("a")).toHaveLength(1);
    expect(document.querySelector("[href^='javascript']")).toBeNull();
  });

  it("steps through the views with Previous, Next and Position", async () => {
    const element = root(
      `<clover-previous></clover-previous>
       <clover-position></clover-position>
       <clover-next></clover-next>`,
      bookJson,
    );
    const position = element.querySelector("clover-position")!;
    await waitFor(() => expect(position).toHaveTextContent(/1\D+3/));
    const previous = await within(element).findByRole("button", {
      name: "Previous",
    });
    expect(previous).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(within(element).getByRole("button", { name: "Next" }));
    await waitFor(() => expect(position).toHaveTextContent(/2\D+3/));
  });

  it("says what the root is doing, and lists the Manifest's sections", async () => {
    const element = root(`
      <clover-status></clover-status>
      <clover-contents></clover-contents>
      <clover-about heading-level="2"></clover-about>
    `);
    const status = element.querySelector("clover-status")!;
    await waitFor(() =>
      expect(status.querySelector('[role="status"]')).not.toBeNull(),
    );
    const contents = element.querySelector("clover-contents")!;
    await waitFor(() =>
      expect(
        within(contents as HTMLElement).getByRole("navigation"),
      ).toBeInTheDocument(),
    );
    expect(contents).toHaveTextContent("Introduction");
    const about = element.querySelector("clover-about")!;
    await waitFor(() =>
      expect(
        within(about as HTMLElement).getAllByRole("heading", { level: 2 })
          .length,
      ).toBeGreaterThan(0),
    );
  });

  it("lists the downloads, and the annotations", async () => {
    const downloads = root(
      `<clover-download heading-level="2"></clover-download>`,
      renderingJson,
    );
    await waitFor(() =>
      expect(
        within(downloads).getByRole("link", { name: /PDF/ }),
      ).toBeInTheDocument(),
    );
    const annotated = root(
      `<clover-annotations></clover-annotations>`,
      shapeJson,
    );
    await waitFor(() =>
      expect(annotated.querySelector("clover-annotations")).toHaveTextContent(
        "Gänseliesel-Brunnen",
      ),
    );
  });

  it.each(["clover-body", "clover-canvas"])(
    "gives a PDF in a %s its heading level and its controls",
    async (tag) => {
      const layout = stubColumn();
      const element = root(`<${tag} heading-level="5"></${tag}>`, pdfJson);
      const part = element.querySelector(tag) as HTMLElement & {
        controls: unknown;
      };
      expect(
        await within(part).findByRole("heading", { name: "On 1", level: 5 }),
      ).toBeInTheDocument();
      expect(within(part).getByRole("link", { name: /^Open/ })).toBeVisible();
      part.controls = { open: false };
      await waitFor(() =>
        expect(within(part).queryByRole("link", { name: /^Open/ })).toBeNull(),
      );
      expect(
        within(part).getByRole("button", { name: "Zoom in" }),
      ).toBeVisible();
      layout.restore();
    },
  );

  it("offers Print with the root's print, and tells the page before it opens its tab", async () => {
    const open = vi.fn(() => null);
    vi.stubGlobal("open", open);
    // The book has no file to download: nothing is listed until its images may be printed.
    const element = root(`<clover-download></clover-download>`, bookJson);
    await waitFor(() =>
      expect(element).toHaveAttribute("data-status", "ready"),
    );
    expect(within(element).queryByRole("group")).toBeNull();

    element.setAttribute("print", "");
    const page = await within(element).findByRole("group", {
      name: "This page",
    });
    const all = within(element).getByRole("group", { name: "All pages" });
    const press = (group: HTMLElement) =>
      fireEvent.click(within(group).getByRole("button", { name: "Print" }));

    const heard = vi.fn((event: Event) => event.preventDefault());
    element.addEventListener("clover-print", heard);
    press(page);
    press(all);
    const ids = bookJson.items.map(({ id }) => id);
    expect(
      heard.mock.calls.map(([event]) =>
        (event as CustomEvent).detail.canvases.map(
          ({ id }: { id: string }) => id,
        ),
      ),
    ).toEqual([ids.slice(0, 1), ids]);
    // Canceled by the page, which prints its own way, Clover opens nothing.
    expect(open).not.toHaveBeenCalled();

    element.removeEventListener("clover-print", heard);
    press(all);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith("");

    element.setAttribute("print", "false");
    await waitFor(() =>
      expect(within(element).queryByRole("group")).toBeNull(),
    );
  });

  it("offers no Print where there is no image it can ask for (Cookbook 0540)", async () => {
    const file = {
      id: "https://example.org/ruins.pdf",
      type: "Text",
      label: { en: ["Both views"] },
      format: "application/pdf",
    };
    const element = root(`<clover-download></clover-download>`, {
      ...largeJson,
      rendering: [file],
    });
    element.setAttribute("print", "");
    const all = await within(element).findByRole("group", {
      name: "All pages",
    });
    expect(within(all).getByRole("link")).toHaveAttribute("href", file.id);
    expect(within(all).queryByRole("button", { name: "Print" })).toBeNull();
  });

  it("offers the languages to read in, folded into the A 文 glyph with menu", async () => {
    const languages = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/manifest/element-languages",
      type: "Manifest",
      label: { de: ["Ein Brief"], en: ["A letter"] },
      items: [
        {
          id: "https://example.org/canvas/element-languages/1",
          type: "Canvas",
          width: 100,
          height: 100,
          items: [],
        },
      ],
    };
    const row = root(`<clover-language></clover-language>`, languages);
    await waitFor(() =>
      expect(within(row).getAllByRole("radio")).toHaveLength(2),
    );
    document.body.innerHTML = "";
    const menu = root(`<clover-language menu></clover-language>`, languages);
    const button = await waitFor(() =>
      within(menu).getByRole("button", { name: /Language/ }),
    );
    expect(within(menu).queryByRole("radio")).toBeNull();
    fireEvent.click(button);
    await waitFor(() =>
      expect(within(menu).getAllByRole("radio")).toHaveLength(2),
    );
  });

  it("shows the Collection and its menu, and tells the page what was chosen", async () => {
    stubShelf();
    const element = root(
      `<clover-label as="h2"></clover-label>
       <clover-collection heading-level="3"></clover-collection>
       <clover-collection-select></clover-collection-select>`,
      shelf,
    );
    const chosen = vi.fn();
    element.addEventListener("clover-change", (event) =>
      chosen((event as CustomEvent).detail),
    );
    await waitFor(() =>
      expect(element.querySelector("clover-collection")).toHaveTextContent(
        "A letter",
      ),
    );
    const select = await within(element).findByRole("combobox");
    fireEvent.change(select, { target: { value: LETTER } });
    await waitFor(() =>
      expect(chosen).toHaveBeenCalledWith({ manifestId: LETTER }),
    );
    expect(
      await within(element).findByRole("heading", {
        level: 2,
        name: "A letter",
      }),
    ).toBeInTheDocument();
  });

  it("pages through the Collection's members with Items' pager, its count listing them", async () => {
    stubShelf();
    const element = root(
      `<clover-label as="h2"></clover-label>
       <clover-items layout="pager" of="members"></clover-items>`,
      shelf,
    );
    // The pager comes with its code, its count's menu in the same chunk: a part drawn
    // straight into its element by the host's portal, it once threw as it came.
    const pager = await within(element).findByRole("navigation", {
      name: "Collection",
    });
    const count = within(pager).getByRole("button", { name: "Item 1 of 2" });
    fireEvent.click(count);
    const menu = await waitFor(() => {
      const found = document.getElementById(
        count.getAttribute("aria-controls") ?? "",
      );
      expect(found?.querySelector("[role=listbox]")).toBeTruthy();
      return found!;
    });
    expect(within(menu).getAllByRole("option")[0]).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.click(within(menu).getByRole("option", { name: /A letter/ }));
    expect(
      await within(element).findByRole("heading", {
        level: 2,
        name: "A letter",
      }),
    ).toBeInTheDocument();
    // Choosing one closes the menu, focus back on the count, which follows (WCAG 2.4.3).
    expect(document.getElementById(menu.id)).toBeNull();
    expect(
      await within(pager).findByRole("button", { name: "Item 2 of 2" }),
    ).toHaveFocus();
  });

  it("draws nothing of a root's part outside a root, and says so", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    document.body.innerHTML = `<clover-search></clover-search><clover-position></clover-position>`;
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(
          "<clover-search> shows a <clover-root>'s state",
        ),
      ),
    );
    expect(document.querySelector("clover-search")!.childElementCount).toBe(0);
    expect(document.querySelector("clover-position")!.childElementCount).toBe(
      0,
    );
    warn.mockRestore();
  });

  it("warns of ARIA put on the element, which names a box no reader is told of", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    root(`<clover-contents aria-label="Chapters"></clover-contents>`);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        "<clover-contents>: aria-label names the element",
      ),
    );
    warn.mockRestore();
  });
});
