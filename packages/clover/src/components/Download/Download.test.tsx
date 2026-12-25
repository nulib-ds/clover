import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";

import soundJson from "../../fixtures/iiif-cookbook/0002-mvm-audio.json";
import imageJson from "../../fixtures/iiif-cookbook/0004-canvas-size.json";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import renderingJson from "../../fixtures/iiif-cookbook/0046-rendering.json";
import largeJson from "../../fixtures/iiif-cookbook/0540-link-for-opening-multiple-canvases-manifest.json";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";

beforeEach(() => initCloverI18n({ lng: "en" }));

/** Cookbook 0046 with a page of its own given a rendering too. */
const withPage = {
  ...renderingJson,
  items: renderingJson.items.map((canvas, index) =>
    index === 0
      ? {
          ...canvas,
          rendering: [
            {
              id: "https://example.org/page-1.jpg",
              type: "Image",
              label: { en: ["Full-size image"] },
              format: "image/jpeg",
            },
          ],
        }
      : canvas,
  ),
};

describe("Download", () => {
  it("lists the page's and the Manifest's renderings as links, with no button", async () => {
    render(
      <Clover.Root iiifContent={withPage}>
        <Clover.Download />
      </Clover.Root>,
    );
    // Each a group named by its title, never a landmark (Mat, 2026-12-18).
    const page = await screen.findByRole("group", { name: "This page" });
    expect(screen.queryByRole("region")).toBeNull();
    expect(
      within(page).getByRole("link", { name: /Full-size image/ }),
    ).toHaveAttribute("href", "https://example.org/page-1.jpg");
    const all = screen.getByRole("group", { name: "All pages" });
    const pdf = within(all).getByRole("link", { name: /PDF version/ });
    expect(pdf).toHaveAttribute(
      "href",
      "https://fixtures.iiif.io/other/UCLA/kabuki_ezukushi_rtl.pdf",
    );
    expect(pdf).toHaveTextContent("(application/pdf)");
    expect(pdf).toHaveAttribute("target", "_blank");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("titles its groups at headingLevel, h3 by default", async () => {
    const { unmount } = render(
      <Clover.Root iiifContent={withPage}>
        <Clover.Download />
      </Clover.Root>,
    );
    expect(
      await screen.findByRole("heading", { level: 3, name: "This page" }),
    ).toBeInTheDocument();
    unmount();

    render(
      <Clover.Root iiifContent={withPage}>
        <Clover.Download headingLevel={5} />
      </Clover.Root>,
    );
    expect(
      await screen.findByRole("heading", { level: 5, name: "This page" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 5, name: "All pages" }),
    ).toBeInTheDocument();
  });

  it("takes a host's class and attributes on its own element", async () => {
    const { container } = render(
      <Clover.Root iiifContent={renderingJson}>
        <Clover.Download className="mine" data-x="1" />
      </Clover.Root>,
    );
    await screen.findByRole("link", { name: /PDF version/ });
    const part = container.querySelector(".clover-download");
    expect(part).toHaveClass("mine");
    expect(part).toHaveAttribute("data-x", "1");
  });

  it("renders nothing with nothing to download", async () => {
    const { container } = render(
      <Clover.Root iiifContent={bookJson}>
        <Clover.Label as="h1" />
        <Clover.Download />
      </Clover.Root>,
    );
    await screen.findByRole("heading");
    expect(container.querySelector(".clover-download")).toBeNull();
  });

  it("offers only a file by an address Clover follows", async () => {
    const script = "javascript:alert(document.domain)";
    const scripted = {
      ...renderingJson,
      items: renderingJson.items.map((canvas, index) =>
        index === 0
          ? {
              ...canvas,
              rendering: [
                {
                  id: script,
                  type: "Text",
                  label: { en: ["Its transcript"] },
                  format: "text/html",
                },
              ],
            }
          : canvas,
      ),
    };
    render(
      <Clover.Root iiifContent={scripted}>
        <Clover.Download />
      </Clover.Root>,
    );
    const all = await screen.findByRole("group", { name: "All pages" });
    expect(
      within(all).getByRole("link", { name: /PDF version/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "This page" })).toBeNull();
    expect(screen.queryByText(/Its transcript/)).toBeNull();
    expect(document.querySelector(`[href^="javascript"]`)).toBeNull();
  });

  it("offers nothing in About where no file is by an address Clover follows", async () => {
    const scripted = {
      ...renderingJson,
      rendering: [{ ...renderingJson.rendering[0], id: "vbscript:msgbox(1)" }],
    };
    const { container } = render(
      <Clover.Root iiifContent={scripted}>
        <Clover.Label as="h1" />
        <Clover.About />
        <Clover.Download />
      </Clover.Root>,
    );
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("heading", { name: "Download" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
    expect(container.querySelector(".clover-download")).toBeNull();
  });

  it("says whether it lists anything, for a layout of your own (useHasDownloads)", async () => {
    const Asks = () => <p>{Clover.useHasDownloads() ? "files" : "none"}</p>;
    const [file] = renderingJson.rendering;
    const says = async (json: Clover.IIIFContent, words: string) => {
      const { unmount } = render(
        <Clover.Root iiifContent={json}>
          <Clover.Label as="h1" />
          <Asks />
          <Clover.Next />
        </Clover.Root>,
      );
      await screen.findByRole("heading", { level: 1 });
      expect(screen.getByText(/files|none/)).toHaveTextContent(words);
      return unmount;
    };
    (await says(renderingJson, "files"))();
    (await says(bookJson, "none"))();
    const scripted = { ...file, id: "javascript:alert(1)" };
    (await says({ ...renderingJson, rendering: [scripted] }, "none"))();
    // A Canvas's own, while it is in view.
    await says({ ...withPage, rendering: undefined }, "files");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("none")).toBeInTheDocument();
  });

  it("lists the same downloads in About, under a Download heading", async () => {
    render(
      <Clover.Root iiifContent={withPage}>
        <Clover.About />
      </Clover.Root>,
    );
    const heading = await screen.findByRole("heading", { name: "Download" });
    const section = heading.closest("section")!;
    // Its links' own chunk, loaded as About alone first draws them.
    expect(
      await within(section).findByRole("heading", {
        name: "This page",
        level: 4,
      }),
    ).toBeInTheDocument();
    expect(
      within(section).getByRole("link", { name: /Full-size image/ }),
    ).toHaveAttribute("href", "https://example.org/page-1.jpg");
    expect(
      within(section).getByRole("link", { name: /PDF version/ }),
    ).toHaveAttribute(
      "href",
      "https://fixtures.iiif.io/other/UCLA/kabuki_ezukushi_rtl.pdf",
    );
  });

  /*
   * Pressed, a link saves its file rather than opening a tab (Mat, 2026-10-28), fetched
   * with the Root's request; a file that cannot be fetched opens in a new tab, and its
   * origin's links then open as links do.
   */
  describe("pressed", () => {
    const made = vi.fn(() => "blob:clover/file");
    const saved = vi.fn();
    beforeEach(() => {
      Object.assign(URL, { createObjectURL: made, revokeObjectURL: vi.fn() });
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
        function (this: HTMLAnchorElement) {
          saved(this.download, this.href);
        },
      );
    });
    afterEach(() => vi.restoreAllMocks());

    it("saves the file under its name", async () => {
      const fetch = vi.fn(async () => new Response(new Blob(["jpeg"])));
      const open = vi.spyOn(window, "open").mockImplementation(() => null);
      render(
        <Clover.Root iiifContent={withPage} request={{ fetch }}>
          <Clover.Download />
        </Clover.Root>,
      );
      const link = await screen.findByRole("link", { name: /Full-size image/ });
      expect(fireEvent.click(link)).toBe(false);
      await waitFor(() =>
        expect(saved).toHaveBeenCalledWith("page-1.jpg", "blob:clover/file"),
      );
      expect(fetch).toHaveBeenCalledWith(
        "https://example.org/page-1.jpg",
        expect.objectContaining({ referrerPolicy: "no-referrer" }),
      );
      expect(open).not.toHaveBeenCalled();
    });

    it("opens a file it cannot fetch in a new tab", async () => {
      const fetch = vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      });
      const open = vi.spyOn(window, "open").mockImplementation(() => null);
      render(
        <Clover.Root iiifContent={withPage} request={{ fetch }}>
          <Clover.Download />
        </Clover.Root>,
      );
      const pdf = await screen.findByRole("link", { name: /PDF version/ });
      fireEvent.click(pdf);
      const url = "https://fixtures.iiif.io/other/UCLA/kabuki_ezukushi_rtl.pdf";
      await waitFor(() =>
        expect(open).toHaveBeenCalledWith(url, "_blank", "noopener,noreferrer"),
      );
      // From then on, the link opens it itself.
      expect(fireEvent.click(pdf)).toBe(true);
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });

  /*
   * Print: the images of the Canvases, for the browser's own print, whose Save as PDF
   * writes the file. Off unless the Root's `print` is on (Mat, 2026-12-21).
   */
  describe("Print", () => {
    afterEach(() => vi.restoreAllMocks());
    /** The browser's own: a tab it opens, or none where it blocks one. */
    const opens = (view: unknown) =>
      vi.spyOn(window, "open").mockImplementation(() => view as Window);
    const prints = (scope: HTMLElement) =>
      within(scope).queryByRole("button", { name: "Print" });

    it("is offered only where the Root's `print` is on", async () => {
      const { rerender } = render(
        <Clover.Root iiifContent={renderingJson}>
          <Clover.Download />
        </Clover.Root>,
      );
      const all = await screen.findByRole("group", { name: "All pages" });
      expect(prints(all)).toBeNull();
      expect(screen.queryByRole("group", { name: "This page" })).toBeNull();
      rerender(
        <Clover.Root iiifContent={renderingJson} print>
          <Clover.Download />
        </Clover.Root>,
      );
      expect(prints(all)).toBeInTheDocument();
      // Nothing of it lands on the Root's element.
      const root = document.querySelector(".clover-root")!;
      expect(root).not.toHaveAttribute("print");
    });

    it("comes after the files, in This page and All pages", async () => {
      render(
        <Clover.Root iiifContent={withPage} print>
          <Clover.Download />
        </Clover.Root>,
      );
      for (const name of ["This page", "All pages"]) {
        const group = await screen.findByRole("group", { name });
        const rows = within(group).getAllByRole("listitem");
        expect(rows).toHaveLength(2);
        expect(within(rows[0]).getByRole("link")).toBeInTheDocument();
        const print = within(rows[1]).getByRole("button", { name: "Print" });
        expect(print).toHaveClass("clover-download-print");
        expect(print).toHaveAttribute("type", "button");
        // Said before it is pressed (WCAG 3.2.2's advice), as an access prompt says it.
        expect(print).toHaveAccessibleDescription("Opens in a new tab.");
      }
    });

    it("prints an image resource with no file, by Download's own rule", async () => {
      render(
        <Clover.Root iiifContent={bookJson} print>
          <Clover.Download />
        </Clover.Root>,
      );
      const page = await screen.findByRole("group", { name: "This page" });
      expect(prints(page)).toBeInTheDocument();
      expect(
        prints(screen.getByRole("group", { name: "All pages" })),
      ).toBeInTheDocument();
    });

    it("leaves This page out where there is one view", async () => {
      render(
        <Clover.Root iiifContent={imageJson} print>
          <Clover.Download />
        </Clover.Root>,
      );
      const all = await screen.findByRole("group", { name: "All pages" });
      expect(prints(all)).toBeInTheDocument();
      expect(screen.queryByRole("group", { name: "This page" })).toBeNull();
    });

    it.each([
      ["there is no image", soundJson],
      // Two images with no service, each too large for Print to ask for whole (D21).
      ["there is none it can ask for (Cookbook 0540)", largeJson],
    ])("is not offered where %s", async (_, json) => {
      const told: boolean[] = [];
      const Asks = () => {
        told.push(Clover.useHasDownloads());
        return null;
      };
      const { container } = render(
        <Clover.Root iiifContent={json} print>
          <Clover.Label as="h1" />
          <Asks />
          <Clover.Download />
        </Clover.Root>,
      );
      await screen.findByRole("heading", { level: 1 });
      await act(() => new Promise((done) => setTimeout(done, 50)));
      // Nor for a moment: a button that goes takes focus with it (WCAG 2.4.3).
      expect(told).not.toContain(true);
      expect(container.querySelector(".clover-download")).toBeNull();
    });

    it("counts for useHasDownloads, only while it is on", async () => {
      const Asks = () => <p>{Clover.useHasDownloads() ? "files" : "none"}</p>;
      const layout = (print: boolean) => (
        <Clover.Root iiifContent={bookJson} print={print}>
          <Clover.Label as="h1" />
          <Asks />
        </Clover.Root>
      );
      const { rerender } = render(layout(false));
      await screen.findByRole("heading", { level: 1 });
      expect(screen.getByText(/files|none/)).toHaveTextContent("none");
      // At once, so nothing comes in late beside what is there.
      rerender(layout(true));
      expect(screen.getByText(/files|none/)).toHaveTextContent("files");
      rerender(layout(false));
      expect(screen.getByText(/files|none/)).toHaveTextContent("none");
    });

    it("is offered in This page only while a page in view has an image", async () => {
      const [first, ...rest] = bookJson.items;
      const mixed = {
        ...bookJson,
        behavior: ["individuals"],
        items: [
          first,
          { ...rest[0], items: soundJson.items[0].items },
          ...rest.slice(1),
        ],
      };
      render(
        <Clover.Root iiifContent={mixed} print>
          <Clover.Download />
          <Clover.Next />
        </Clover.Root>,
      );
      expect(
        await screen.findByRole("group", { name: "This page" }),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      await waitFor(() =>
        expect(screen.queryByRole("group", { name: "This page" })).toBeNull(),
      );
      expect(
        prints(screen.getByRole("group", { name: "All pages" })),
      ).toBeInTheDocument();
    });

    it("tells the page first, which may print its own way", async () => {
      const open = opens(null);
      const told: Array<[string[], string]> = [];
      render(
        <Clover.Root
          iiifContent={bookJson}
          print
          onPrint={(canvases, event) => {
            told.push([canvases.map(({ id }) => id), event.type]);
            event.preventDefault();
          }}
        >
          <Clover.Download />
        </Clover.Root>,
      );
      const page = await screen.findByRole("group", { name: "This page" });
      const all = screen.getByRole("group", { name: "All pages" });
      fireEvent.click(prints(page)!);
      fireEvent.click(prints(all)!);
      const ids = bookJson.items.map(({ id }) => id);
      expect(told).toEqual([
        [ids.slice(0, 1), "click"],
        [ids, "click"],
      ]);
      // Canceled, Clover opens nothing, and says nothing.
      expect(open).not.toHaveBeenCalled();
      expect(screen.queryByText(/blocked/)).toBeNull();
    });

    it("says where the browser blocks its tab, in a status there before the words", async () => {
      const open = opens(null);
      const onPrint = vi.fn();
      render(
        <Clover.Root iiifContent={bookJson} print onPrint={onPrint}>
          <Clover.Download />
        </Clover.Root>,
      );
      const all = await screen.findByRole("group", { name: "All pages" });
      const status = within(all).getByRole("status");
      expect(status).toBeEmptyDOMElement();
      const print = prints(all)!;
      fireEvent.click(print);
      // The press itself opens it, with nothing to load over what Clover builds in it.
      expect(open).toHaveBeenCalledTimes(1);
      expect(open).toHaveBeenCalledWith("");
      expect(onPrint).toHaveBeenCalledTimes(1);
      const words = "Your browser blocked the new tab.";
      expect(status).toHaveTextContent(words);
      expect(within(all).getByRole("status")).toBe(status);
      // Beside the button pressed alone.
      const page = screen.getByRole("group", { name: "This page" });
      expect(within(page).getByRole("status")).toBeEmptyDOMElement();
      // Pressed again, it is said again: new words, not the same ones left there.
      const said = status.firstElementChild;
      fireEvent.click(print);
      expect(status).toHaveTextContent(words);
      expect(status.firstElementChild).not.toBe(said);
    });

    /** What is said beside Print, pressed once in All pages, and the tab it closed. */
    const pressed = async (view: object) => {
      const open = opens(view);
      render(
        <Clover.Root iiifContent={bookJson} print>
          <Clover.Download />
        </Clover.Root>,
      );
      const all = await screen.findByRole("group", { name: "All pages" });
      fireEvent.click(prints(all)!);
      expect(open).toHaveBeenCalledTimes(1);
      return within(all).getByRole("status");
    };

    it("leaves no tab open that the page may not build in, and says so", async () => {
      // A sandboxed frame's, with no `allow-same-origin`: a document of another origin.
      const close = vi.fn();
      const status = await pressed({
        closed: false,
        close,
        get document() {
          throw new DOMException("Blocked a frame", "SecurityError");
        },
      });
      expect(close).toHaveBeenCalledTimes(1);
      expect(status).toHaveTextContent("Your browser blocked the new tab.");
    });

    it("says so where opening a tab is itself refused, as Firefox does in a sandbox", async () => {
      vi.spyOn(window, "open").mockImplementation(() => {
        throw new DOMException("Not supported", "InvalidAccessError");
      });
      render(
        <Clover.Root iiifContent={bookJson} print>
          <Clover.Download />
        </Clover.Root>,
      );
      const all = await screen.findByRole("group", { name: "All pages" });
      fireEvent.click(prints(all)!);
      expect(within(all).getByRole("status")).toHaveTextContent(
        "Your browser blocked the new tab.",
      );
    });

    it("leaves no tab half built, where its view cannot be, and says so", async () => {
      const close = vi.fn();
      const status = await pressed({ closed: false, close, document: {} });
      expect(status).toBeEmptyDOMElement();
      await waitFor(() =>
        expect(status).toHaveTextContent("Error loading resource."),
      );
      expect(close).toHaveBeenCalledTimes(1);
    });

    it("says nothing of a tab closed before its view was built", async () => {
      const close = vi.fn();
      const gone = vi.fn();
      const view = {
        closed: false,
        close,
        document,
        addEventListener: () => {
          view.closed = true;
          gone();
          throw new Error("Gone");
        },
      };
      const status = await pressed(view);
      await waitFor(() => expect(gone).toHaveBeenCalled());
      await act(async () => {});
      expect(status).toBeEmptyDOMElement();
      expect(close).not.toHaveBeenCalled();
    });

    it("marks its words where they are in another language than the page", async () => {
      await initCloverI18n().chooseInterfaceLanguage("fr");
      opens(null);
      document.documentElement.lang = "en";
      render(
        <Clover.Root iiifContent={imageJson} print>
          <Clover.Download />
        </Clover.Root>,
      );
      const print = await screen.findByRole("button", { name: "Imprimer" });
      expect(print).toHaveAttribute("lang", "fr");
      fireEvent.click(print);
      expect(screen.getByText(/Votre navigateur/)).toHaveAttribute(
        "lang",
        "fr",
      );
      document.documentElement.removeAttribute("lang");
    });

    it("is the same button in About", async () => {
      render(
        <Clover.Root iiifContent={imageJson} print>
          <Clover.About />
        </Clover.Root>,
      );
      const heading = await screen.findByRole("heading", { name: "Download" });
      expect(
        await within(heading.closest("section")!).findByRole("button", {
          name: "Print",
        }),
      ).toHaveClass("clover-download-print");
    });
  });
});
