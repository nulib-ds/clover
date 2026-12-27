import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PdfPages } from "./PdfPages";
import { pdfColumn } from "./column";
import { fakePdf, stubColumn } from "./testing/pdf";
import { initCloverI18n } from "../../i18n/config";
import { HostLanguageContext } from "../../i18n/hostLanguage";

/** A page's words are a link to the third page here, and the second page has none. */
vi.mock("./text/PageWords", async () => {
  const { useEffect } = await import("react");
  return {
    carry: () => new Map(),
    pageId: ({ id }: { id: string }, index: number) =>
      `${id}-page-${index + 1}`,
    PageWords: ({ page, headingLevel, inView, onWords, onPage }: any) => {
      useEffect(() => onWords(page.pageNumber !== 2), [onWords, page]);
      if (page.pageNumber === 2) return null;
      return (
        <p aria-level={headingLevel}>
          <a href="#to" tabIndex={inView ? 0 : -1} onClick={() => onPage(2)}>
            Link on {page.pageNumber}
          </a>
        </p>
      );
    },
  };
});

let layout: ReturnType<typeof stubColumn>;
beforeEach(() => {
  layout = stubColumn();
});
afterEach(() => layout.restore());

const LETTER = [600, 800] as const;
const THREE = [LETTER, LETTER, LETTER];

function show(
  sizes: Parameters<typeof fakePdf>[0] = THREE,
  props: Partial<React.ComponentProps<typeof PdfPages>> = {},
) {
  const pdf = fakePdf(sizes);
  const column = pdfColumn(pdf.doc, pdf.pages[0] as never);
  const pages = (over: typeof props = {}) => (
    <HostLanguageContext.Provider value="en">
      <div>
        <PdfPages
          doc={pdf.doc}
          column={column}
          headingLevel={3}
          held={false}
          {...props}
          {...over}
        />
      </div>
    </HostLanguageContext.Provider>
  );
  const view = render(pages());
  return {
    ...pdf,
    column,
    again: (over: typeof props) => view.rerender(pages(over)),
  };
}
const group = (name: string) => screen.getByRole("group", { name });
const words = (page: number) => screen.findByText(`Link on ${page}`);

describe("PdfPages", () => {
  it("names each page by its place, after the label it has of its own", async () => {
    const { again } = show();
    await words(3);
    const names = () =>
      screen
        .getAllByRole("group")
        .map((page) => page.getAttribute("aria-label"));
    expect(names()).toEqual(["1 / 3", "2 / 3", "3 / 3"]);
    // They come after the pages do.
    again({ labels: ["iii", "2", ""] });
    expect(names()).toEqual(["iii 1 / 3", "2 / 3", "3 / 3"]);
  });

  it("gives a page's picture its name until its words are there to read", async () => {
    show();
    expect(screen.getByRole("img", { name: "1 / 3" })).toBeInTheDocument();
    await words(1);
    await waitFor(() =>
      expect(screen.queryByRole("img", { name: "1 / 3" })).toBeNull(),
    );
    // A page of no words, a scan's, keeps it.
    await words(3);
    expect(screen.getByRole("img", { name: "2 / 3" })).toBeInTheDocument();
  });

  it("leaves no page out of what is laid out, where its words would be out of the accessibility tree too (WCAG 1.3.1)", async () => {
    show();
    await words(3);
    for (const { style } of document.querySelectorAll<HTMLElement>(
      ".clover-pdf-paper",
    )) {
      expect(style).not.toHaveProperty("contentVisibility", "auto");
      expect(style).toHaveProperty("contain", "strict");
    }
  });

  it("marks its pages with the PDF's language, where it is known (WCAG 3.1.2)", async () => {
    const { again } = show(THREE, { language: "ar" });
    await words(3);
    const pages = group("1 / 3").parentElement!;
    expect(pages).toHaveAttribute("lang", "ar");
    again({ language: undefined });
    expect(pages).not.toHaveAttribute("lang");
  });

  it("goes to the page a link is to, and takes focus there (WCAG 2.4.3)", async () => {
    show();
    fireEvent.click(await words(1));
    expect(group("3 / 3")).toHaveFocus();
    expect(group("3 / 3")).toHaveAttribute("tabindex", "-1");
  });

  describe("a picture that can't be read", () => {
    const note = () => screen.queryByText("Error loading resource.");
    const over = () => note()!.parentElement;

    it("is said on its page: over it, where it was the page", async () => {
      const { column } = show();
      await words(1);
      act(() => column.unread({ pageIndex: 0, width: 1700, height: 2260 }));
      expect(group("1 / 3")).toContainElement(note());
      expect(over()).toHaveAttribute("data-over", "true");
    });

    it("is said under its page, where it was a part of it", async () => {
      const { column } = show();
      await words(1);
      act(() => column.unread({ pageIndex: 0, width: 300, height: 100 }));
      expect(group("1 / 3")).toContainElement(note());
      expect(over()).not.toHaveAttribute("data-over");
    });

    it("is marked where the PDF is in another language, as the page around it may be", async () => {
      const { column, again } = show(THREE, { language: "ar" });
      await words(3);
      act(() => column.unread({ pageIndex: 0, width: 300, height: 100 }));
      // On a page in English, in English: but in an Arabic PDF (WCAG 3.1.2).
      expect(note()).toHaveAttribute("lang", "en");
      again({ language: "en-US" });
      expect(note()).not.toHaveAttribute("lang");
      again({ language: undefined });
      expect(note()).not.toHaveAttribute("lang");
    });

    it("is said in Clover's interface language", async () => {
      initCloverI18n({
        resources: { ar: { clover: { statusError: "تعذر تحميل المورد." } } },
      }).chooseInterfaceLanguage("ar");
      const { column } = show();
      await words(3);
      act(() => column.unread({ pageIndex: 0, width: 300, height: 100 }));
      const said = screen.getByText("تعذر تحميل المورد.");
      expect(said).toHaveAttribute("lang", "ar");
      expect(said).toHaveAttribute("dir", "rtl");
    });
  });

  describe("held", () => {
    it("is its first page's picture, with nothing in it to reach", async () => {
      const { again } = show(THREE, { held: true });
      await waitFor(() =>
        expect(document.querySelectorAll("canvas")).toHaveLength(1),
      );
      expect(document.querySelectorAll(".clover-pdf-page")).toHaveLength(1);
      expect(screen.queryByRole("group")).toBeNull();
      expect(screen.queryByRole("img")).toBeNull();
      expect(document.querySelector("[tabindex]")).toBeNull();
      again({ held: false });
      expect(screen.getAllByRole("group")).toHaveLength(3);
      await words(3);
    });

    it("keeps its pages, out of sight and out of the tree, once it has been open", async () => {
      const { again } = show();
      const link = await words(3);
      again({ held: true });
      expect(link).toBeInTheDocument();
      expect(link).not.toBeVisible();
      expect(screen.queryByRole("link")).toBeNull();
      const [first, ...rest] = document.querySelectorAll(".clover-pdf-page");
      expect(first).toBeVisible();
      for (const page of rest) expect(page).not.toBeVisible();
      again({ held: false });
      expect(link).toBeVisible();
    });
  });
});
