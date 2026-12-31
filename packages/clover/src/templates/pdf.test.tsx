import {
  act,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";

import bookJson from "../fixtures/iiif-cookbook/0009-book-1.json";
import pdfJson from "../fixtures/mocks/pdf/manifest.json";
import { stubViewport } from "../components/Canvas/testing/viewport";
import { fakePdf, stubColumn } from "../components/Pdf/testing/pdf";
import { initCloverI18n } from "../i18n";
import * as Templates from "./index";

/*
 * The templates over a painted PDF, which jsdom can neither open nor lay out: what the
 * PDF's own view does is its own tests' (`components/Pdf/PdfView.test.tsx`), and how a
 * template lays it out, a browser's (`e2e/specs/document.spec.ts`).
 */

const engine = vi.hoisted(() => ({ openPdf: vi.fn() }));
vi.mock("../components/Pdf/engine", () => engine);
/** A page's words are a heading here, at the level its view gives them. */
vi.mock("../components/Pdf/text/PageWords", async () => {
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

// A template's code, the PDF's view and its words each load on demand, in a row.
configure({ asyncUtilTimeout: 4_000 });

let viewport: ReturnType<typeof stubViewport>;
let layout: ReturnType<typeof stubColumn>;
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
  layout = stubColumn();
  engine.openPdf.mockReset();
  engine.openPdf.mockImplementation(async () => fakePdf([[595, 842]]).doc);
});
afterEach(() => {
  layout.restore();
  viewport.restore();
});

const [cover] = bookJson.items;
/** A work that is one PDF. */
const report = pdfJson;
const [pdf] = report.items;
/** The same PDF among pictures. */
const mixed = {
  ...report,
  id: "https://example.org/mixed",
  items: [cover, pdf, bookJson.items[3]],
};

/** Document's column, what it shows live, its view there, and the sheet that lies under it. */
const one = (selector: string) =>
  document.querySelector<HTMLElement>(`.clover-template-document-${selector}`)!;
const column = () => one("column");
const live = () => one("live");
const view = () =>
  live().querySelector<HTMLElement>(".clover-canvas-viewport")!;
const sheet = () => one("sheet[data-active]");
/** A PDF's column, once its first page shows. */
const pages = async () => {
  const found = await screen.findByTestId("clover-pdf-viewport");
  await waitFor(() =>
    expect(found.parentElement).toHaveAttribute("data-status", "ready"),
  );
  return found;
};
/** What Tab stops at in Document's page in view. */
const stops = () =>
  [...live().querySelectorAll("a[href], button, input, [tabindex='0']")].filter(
    (stop) => !stop.closest("[hidden], [inert]"),
  );

describe("A template, over a PDF", () => {
  const { Default, Document, Gallery } = Templates;
  /** Document's page of it, among others, which a press opens. */
  const among = { iiifContent: mixed, defaultCanvasId: pdf.id };
  const press = async () => {
    await pages();
    fireEvent.click(sheet());
  };
  /** Its cell in the Gallery's grid. */
  const open = async () =>
    void fireEvent.click(await screen.findByRole("option"));

  it.each<[string, React.ElementType, object, number, (() => Promise<void>)?]>([
    ["Default", Default, {}, 3],
    ["Default, its title an h4", Default, { headingLevel: 4 }, 5],
    ["Default, with no title over it", Default, { header: false }, 2],
    ["Document", Document, among, 3, press],
    [
      "Document, its title an h3",
      Document,
      { ...among, headingLevel: 3 },
      4,
      press,
    ],
    ["the Gallery's lightbox", Gallery, {}, 4, open],
    [
      "the Gallery's lightbox, its title an h4",
      Gallery,
      { headingLevel: 3 },
      5,
      open,
    ],
  ])(
    "puts its headings a level under the title: %s (WCAG 1.3.1)",
    async (_, Template, props, level, shown) => {
      render(<Template iiifContent={report} {...props} />);
      await shown?.();
      await pages();
      expect((await screen.findByText("On 1")).tagName).toBe(`H${level}`);
    },
  );

  it.each<[string, React.ElementType, object, (() => Promise<void>)?]>([
    ["Default", Default, {}],
    ["Document, among its pages", Document, among, press],
    ["Document, the whole of its work", Document, {}],
    ["the Gallery's lightbox", Gallery, {}, open],
  ])(
    "has none of its own controls with controls={false}, Open included, and keeps its keys: %s",
    async (_, Template, props, shown) => {
      render(<Template iiifContent={report} controls={false} {...props} />);
      await shown?.();
      const open = await pages();
      expect(open).toHaveAttribute("role", "group");
      expect(open).toHaveAccessibleDescription(/ to scroll the pages, /);
      const { parentElement: figure } = open;
      expect(
        [...figure!.querySelectorAll("button:not([hidden]), a")].filter(
          // The Panel's, which a template puts there.
          (control) => !control.matches("[data-button='panel']"),
        ),
      ).toEqual([]);
    },
  );

  it.each<[string, React.ElementType, object]>([
    ["Default", Default, {}],
    ["Document, held still", Document, among],
    ["Document, open", Document, {}],
  ])(
    "offers Open in place of one that can't be loaded, whatever controls says: %s (WCAG 2.1.1)",
    async (_, Template, props) => {
      engine.openPdf.mockRejectedValue(new Error("Not there."));
      render(<Template iiifContent={report} controls={false} {...props} />);
      expect(
        await screen.findByRole("link", { name: /^Open Science and / }),
      ).toHaveAttribute("href", "https://fixtures.test/pdf/tagged.pdf");
    },
  );

  it("the Gallery's lightbox comes round at the PDF where nothing is after it, and Escape there goes back to its cell (WCAG 2.1.2, 2.4.3)", async () => {
    render(<Gallery iiifContent={report} panel={false} />);
    // What keeps the About box out of sight after the pages until it is opened.
    const sheet = document.createElement("style");
    sheet.textContent = readFileSync(
      resolve(__dirname, "../components/Body/Caption.css"),
      "utf8",
    );
    document.head.append(sheet);
    onTestFinished(() => sheet.remove());
    const cell = await screen.findByRole("option");
    act(() => cell.focus());
    fireEvent.click(cell);
    const dialog = screen.getByRole("dialog");
    const pdfs = await pages();
    const [start, end] = [dialog.firstElementChild, dialog.lastElementChild];
    const first = within(dialog).getByRole("button", { name: /^Back to / });
    for (const [from, guard, to] of [
      [pdfs, end, first],
      [first, start, pdfs],
    ] as const) {
      act(() => from.focus());
      // A Tab past either end: jsdom moves no focus for a key.
      act(() => (guard as HTMLElement).focus());
      expect(to).toHaveFocus();
    }
    // Page Down there is the PDF's own, and Escape the lightbox's.
    fireEvent.keyDown(pdfs, { key: "PageDown" });
    expect(pdfs).toHaveFocus();
    fireEvent.keyDown(pdfs, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cell).toHaveFocus();
  });

  describe("Document, a PDF among its pages", () => {
    it("holds it still: one picture and one stop, with the pages' keys", async () => {
      render(<Document iiifContent={mixed} defaultCanvasId={pdf.id} />);
      const held = await pages();
      expect(held).toBe(
        within(column()).getByRole("img", { name: /^Science and the public/ }),
      );
      expect(held).toHaveAccessibleDescription(
        / and Enter to open the page\.$/,
      );
      expect(held).toHaveAttribute(
        "aria-keyshortcuts",
        "ArrowUp ArrowDown Home End PageUp PageDown Enter",
      );
      expect(stops()).toEqual([held]);
      expect(live()).not.toHaveTextContent("On 1");
    });

    it("goes to it and past it by the pages' keys, focus with them (WCAG 2.1.1, 2.4.3)", async () => {
      render(<Document iiifContent={mixed} />);
      await waitFor(() => expect(view()).toBeInTheDocument());
      act(() => view().focus());
      for (const [key, place] of [
        ["ArrowDown", 2],
        ["ArrowDown", 3],
        ["ArrowUp", 2],
        ["Home", 1],
        ["End", 3],
        ["PageUp", 2],
        ["PageUp", 1],
        ["PageDown", 2],
        ["PageDown", 3],
      ] as const) {
        fireEvent.keyDown(document.activeElement!, { key });
        await waitFor(() => {
          expect(screen.getAllByRole("option")[place - 1]).toHaveAttribute(
            "aria-selected",
            "true",
          );
          const { parentElement } = document.activeElement!;
          expect(parentElement).toHaveClass("clover-canvas");
          expect(parentElement!.classList.contains("clover-pdf")).toBe(
            place === 2,
          );
        });
      }
    });

    /** A press of a pointer that doesn't move, as a browser tells of it. */
    const tap = (element: Element) => {
      fireEvent.pointerDown(element);
      fireEvent.click(element, { detail: 1 });
    };

    it.each<[string, (view: Element) => void]>([
      ["Enter", (view) => fireEvent.keyDown(view, { key: "Enter" })],
      ["a press", tap],
      [
        "a screen reader's press, which no pointer begins",
        (view) => fireEvent.click(view, { detail: 0 }),
      ],
    ])("opens it by %s, and goes back to it (WCAG 2.4.3)", async (_, open) => {
      render(<Document iiifContent={mixed} defaultCanvasId={pdf.id} />);
      const held = await pages();
      const back = () =>
        screen.findByRole("button", {
          name: /^Back to Science and the public/,
        });
      for (const close of [
        async () => fireEvent.click(await back()),
        async () => fireEvent.keyDown(held, { key: "Escape" }),
      ]) {
        open(held);
        await waitFor(() => expect(held).toHaveFocus());
        expect(column()).toHaveAttribute("data-expanded");
        expect(held).toHaveAttribute("role", "group");
        expect(await within(held).findByText("On 1")).toBeVisible();
        expect(
          within(live()).getByRole("link", { name: /^Open/ }),
        ).toBeInTheDocument();
        await back();

        await close();
        await waitFor(() => expect(held).toHaveFocus());
        expect(column()).not.toHaveAttribute("data-expanded");
        expect(held).toHaveAttribute("role", "img");
        expect(within(held).getByText("On 1")).not.toBeVisible();
        expect(stops()).toEqual([held]);
      }
    });

    it("opens it at the page of it a link names, or an annotation picked, focus left where it was (WCAG 2.4.3)", async () => {
      engine.openPdf.mockImplementation(
        async () => fakePdf(Array(5).fill([595, 842])).doc,
      );
      const start = {
        type: "SpecificResource",
        source: { id: pdf.id, type: "Canvas" },
        selector: { type: "FragmentSelector", value: "page=4" },
      };
      render(
        <>
          <button>Elsewhere</button>
          <Document
            iiifContent={{ ...mixed, start }}
            annotations={{
              id: "https://example.org/notes",
              type: "AnnotationPage",
              items: [
                {
                  id: "https://example.org/note",
                  type: "Annotation",
                  motivation: "commenting",
                  body: { type: "TextualBody", value: "Its second page" },
                  target: `${pdf.id}#page=2`,
                },
              ],
            }}
          />
        </>,
      );
      const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
      act(() => elsewhere.focus());
      const open = await pages();
      expect(column()).toHaveAttribute("data-expanded");
      expect(open).toHaveAttribute("role", "group");
      const isAt = (place: string) =>
        waitFor(() =>
          expect(within(live()).getByRole("slider")).toHaveAttribute(
            "aria-valuetext",
            place,
          ),
        );
      await isAt("4 / 5");
      expect(elsewhere).toHaveFocus();

      // Closed, it is held on its first; a note on another page opens it there.
      fireEvent.click(await screen.findByRole("button", { name: /^Back to / }));
      expect(open).toHaveAttribute("role", "img");
      fireEvent.click(
        await screen.findByRole("button", { name: "Annotations" }),
      );
      fireEvent.click(await screen.findByText("Its second page"));
      expect(column()).toHaveAttribute("data-expanded");
      await isAt("2 / 5");
    });

    it("leaves focus on a control it is put on before the page it opens can take it (WCAG 2.4.3)", async () => {
      render(<Document iiifContent={mixed} defaultCanvasId={pdf.id} />);
      const held = await pages();
      // Out of sight for a moment, as a view is while it opens.
      held.style.visibility = "hidden";
      tap(held);
      const link = await within(live()).findByRole("link", { name: /^Open/ });
      act(() => link.focus());
      held.style.visibility = "";
      const frame = () => new Promise(requestAnimationFrame);
      for (let count = 0; count < 5; count++) await act(frame);
      expect(link).toHaveFocus();
    });

    it("opens a picture's page by a screen reader's press too, and none by one on a link", async () => {
      engine.openPdf.mockRejectedValue(new Error("It isn't there."));
      render(<Document iiifContent={mixed} defaultCanvasId={pdf.id} />);
      // Where a PDF can't be shown, what says so has its link.
      const link = await within(await waitFor(live)).findByRole("link");
      fireEvent.click(link, { detail: 0 });
      expect(column()).not.toHaveAttribute("data-expanded");
      fireEvent.keyDown(view(), { key: "ArrowUp" });
      await waitFor(() =>
        expect(view().parentElement).not.toHaveClass("clover-pdf"),
      );
      fireEvent.click(view(), { detail: 0 });
      expect(column()).toHaveAttribute("data-expanded");
    });

    it("scrolls by Page Up and Page Down once it is open, and the pager turns the pages", async () => {
      render(<Document iiifContent={mixed} defaultCanvasId={pdf.id} />);
      const held = await pages();
      tap(held);
      await waitFor(() => expect(held).toHaveFocus());
      const isHere = () =>
        screen.getAllByRole("option")[1].getAttribute("aria-selected");
      fireEvent.keyDown(held, { key: "PageDown" });
      fireEvent.keyDown(await within(held).findByText("On 1"), {
        key: "PageUp",
      });
      expect(isHere()).toBe("true");
      fireEvent.click(await screen.findByRole("button", { name: "Next" }));
      await waitFor(() => expect(isHere()).toBe("false"));
    });

    it("leaves it to a renderer of the page's own, a preview as any it shows", async () => {
      render(
        <Document
          iiifContent={mixed}
          defaultCanvasId={pdf.id}
          renderers={[
            { format: ["application/pdf"], component: () => <p>Its own</p> },
          ]}
        />,
      );
      expect(await screen.findByText("Its own")).toBeInTheDocument();
      await waitFor(() =>
        expect(stops()).toEqual([
          within(live()).getByRole("button", {
            name: /^Science and the public/,
          }),
        ]),
      );
      expect(engine.openPdf).not.toHaveBeenCalled();
    });
  });

  describe("Document, a work that is one PDF", () => {
    /** Another such work, its ids and its title its own. */
    const another: typeof report = JSON.parse(
      JSON.stringify(report)
        .replaceAll("/mocks/pdf/", "/mocks/another/")
        .replaceAll(pdf.label.en[0], "Another"),
    );
    const isOpen = () => column().hasAttribute("data-expanded");
    const back = () => screen.findByRole("button", { name: /^Back to / });

    it("opens at once, ready to scroll, with focus left where it was (WCAG 2.4.3)", async () => {
      render(
        <>
          <button>Elsewhere</button>
          <Document iiifContent={report} />
        </>,
      );
      const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
      act(() => elsewhere.focus());
      const open = await pages();
      expect(isOpen()).toBe(true);
      expect(open).toHaveAttribute("role", "group");
      expect(await within(open).findByText("On 1")).toBeVisible();
      await back();
      expect(elsewhere).toHaveFocus();
    });

    it.each<[string, () => Promise<unknown>]>([
      ["its way back", async () => fireEvent.click(await back())],
      ["Escape", async () => fireEvent.keyDown(view(), { key: "Escape" })],
    ])(
      "stays closed once closed by %s, until it is opened again",
      async (_, close) => {
        const { rerender } = render(<Document iiifContent={report} />);
        const pdfs = await pages();
        act(() => pdfs.focus());
        await close();
        await waitFor(() => expect(pdfs).toHaveFocus());
        expect(isOpen()).toBe(false);
        expect(pdfs).toHaveAttribute("role", "img");
        expect(stops()).toEqual([pdfs]);
        rerender(<Document iiifContent={report} headingLevel={3} />);
        await screen.findByRole("heading", { level: 3 });
        expect(isOpen()).toBe(false);
        fireEvent.keyDown(pdfs, { key: "Enter" });
        expect(isOpen()).toBe(true);
      },
    );

    it("opens the next one too, whether the last was left open or closed, and the first again", async () => {
      const { rerender } = render(<Document iiifContent={report} />);
      await pages();
      const goTo = async (work: typeof report, name: RegExp) => {
        rerender(<Document iiifContent={work} />);
        expect(await screen.findByRole("group", { name })).toBe(await pages());
        expect(isOpen()).toBe(true);
      };
      await goTo(another, /^Another$/);
      fireEvent.click(await back());
      expect(isOpen()).toBe(false);
      await goTo(report, /^Science and the public/);
    });

    it("opens after a book whose own viewer was open, far down its pages", async () => {
      const { rerender } = render(<Document iiifContent={bookJson} />);
      await waitFor(() => expect(view()).toBeInTheDocument());
      fireEvent.keyDown(view(), { key: "Enter" });
      expect(isOpen()).toBe(true);
      const far = column();
      Object.defineProperty(far, "scrollTop", { value: 900, writable: true });
      far.scrollTo = (to?: any) => void (far.scrollTop = to.top);
      rerender(<Document iiifContent={report} />);
      await pages();
      expect(isOpen()).toBe(true);
      // Its view shown, over the top of the column.
      expect(live()).not.toHaveAttribute("data-moved");
      expect(far).not.toHaveAttribute("data-scrolling");
      expect(live()).toHaveStyle({ top: "0px" });
    });

    it.each([true, false])(
      "opens whatever the page says of its thumbnails: defaultSidebarOpen={%s}",
      async (defaultSidebarOpen) => {
        render(
          <Document
            iiifContent={report}
            defaultSidebarOpen={defaultSidebarOpen}
          />,
        );
        await pages();
        expect(isOpen()).toBe(true);
        expect(
          screen.getByRole("button", { name: "Show items" }),
        ).toHaveAttribute("aria-expanded", String(defaultSidebarOpen));
      },
    );

    it.each<[string, any, object?]>([
      ["a PDF among others", mixed],
      ["two PDFs", { ...mixed, items: [pdf, another.items[0]] }],
      ["a picture", { ...mixed, items: [cover] }],
      [
        "a PDF that a renderer of the page's own shows",
        report,
        {
          renderers: [
            { format: ["application/pdf"], component: () => <p>Its own</p> },
          ],
        },
      ],
    ])("doesn't open by itself for %s", async (_, work, props) => {
      render(<Document iiifContent={work} {...props} />);
      await waitFor(() => expect(sheet()).toBeInTheDocument());
      expect(isOpen()).toBe(false);
    });
  });
});
