import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PdfView, { type PdfViewProps } from "./PdfView";
import { fakePdf, stubColumn } from "./testing/pdf";
import { NoView } from "../Body/BodyAlert";
import type { ViewHost } from "../../hooks/useKeptFocus";
import { initCloverI18n } from "../../i18n/config";
import { holdTray } from "../Canvas/testing/lateTray";
import { stubViewport } from "../Canvas/testing/viewport";

vi.mock("../../hooks/useLoaded", () => import("../Canvas/testing/lateTray"));
const engine = vi.hoisted(() => ({ openPdf: vi.fn() }));
vi.mock("./engine", () => engine);
/** A page's words are a link to the third page here. */
vi.mock("./text/PageWords", async () => {
  const { useEffect } = await import("react");
  return {
    carry: () => new Map(),
    pageId: ({ id }: { id: string }, index: number) =>
      `${id}-page-${index + 1}`,
    PageWords: ({ page, inView, onWords, onPage }: any) => {
      useEffect(() => onWords(true), [onWords]);
      return (
        <a href="#to" tabIndex={inView ? 0 : -1} onClick={() => onPage(2)}>
          Link on {page.pageNumber}
        </a>
      );
    },
  };
});

const LETTER = [600, 800] as const;
const THREE = [LETTER, LETTER, LETTER];
type Pdf = ReturnType<typeof fakePdf>;

let layout: ReturnType<typeof stubColumn>;
let viewport: ReturnType<typeof stubViewport>;
/** Each PDF opened, in turn, and how it was asked for. */
let opened: Pdf[];
const asked = () =>
  engine.openPdf.mock.calls.map(
    ([asked]) => asked as { url: string; signal: AbortSignal; request: object },
  );
beforeEach(() => {
  layout = stubColumn();
  viewport = stubViewport();
  opened = [];
  engine.openPdf.mockReset();
  engine.openPdf.mockImplementation(async () => {
    const pdf = fakePdf(THREE);
    opened.push(pdf);
    return pdf.doc;
  });
});
afterEach(() => {
  viewport.restore();
  layout.restore();
});

/** A Canvas that paints a PDF or, given several, a Choice of them. */
const canvasOf = (name: string, over: object = {}, bodies?: object[]): any => {
  const pdf = {
    id: `https://example.org/${name}.pdf`,
    type: "Text",
    format: "application/pdf",
  };
  return {
    id: `https://example.org/${name}/canvas`,
    type: "Canvas",
    width: 600,
    height: 800,
    label: { en: [`The ${name}`] },
    items: [
      {
        id: `https://example.org/${name}/page`,
        type: "AnnotationPage",
        items: [
          {
            id: `https://example.org/${name}/annotation`,
            type: "Annotation",
            motivation: ["painting"],
            body: bodies
              ? [
                  {
                    type: "Choice",
                    items: bodies.map((body) => ({ ...pdf, ...body })),
                  },
                ]
              : [pdf],
          },
        ],
      },
    ],
    ...over,
  };
};
const STILL = {
  placeholderContainer: {
    type: "Canvas",
    width: 600,
    height: 800,
    items: [
      {
        type: "AnnotationPage",
        items: [
          {
            type: "Annotation",
            motivation: ["painting"],
            body: [{ id: "https://example.org/still.jpg", type: "Image" }],
          },
        ],
      },
    ],
  },
};

const REPORT = canvasOf("report");
function show(props: PdfViewProps = {}) {
  const view = (over: PdfViewProps = {}) => (
    <PdfView canvas={REPORT} {...props} {...over} />
  );
  const { rerender, unmount } = render(view());
  return { again: (over: PdfViewProps) => rerender(view(over)), unmount };
}
const figure = () => screen.getByTestId("clover-pdf");
const column = () => screen.getByTestId("clover-pdf-viewport");
const button = (name: string) => screen.getByRole("button", { name });
const isReady = () =>
  waitFor(() => expect(figure()).toHaveAttribute("data-status", "ready"));
/** All its pages' words are in, so nothing of it changes after. */
const isWhole = async (page = 3) => {
  await isReady();
  await screen.findByText(`Link on ${page}`);
};

describe("PdfView", () => {
  it("is one stop: a group named by the PDF, and what its keys do once its pages show", async () => {
    const pdf = fakePdf(THREE, { byHand: true });
    engine.openPdf.mockResolvedValue(pdf.doc);
    show();
    expect(figure()).toHaveAttribute("data-status", "loading");
    const view = screen.getByRole("group", { name: "The report" });
    expect(view).toBe(column());
    expect(view).toHaveAttribute("tabindex", "0");
    expect(view).toHaveAttribute("aria-busy", "true");
    expect(view).not.toHaveAttribute("aria-roledescription");
    expect(view).not.toHaveAttribute("aria-keyshortcuts");
    expect(view).not.toHaveAccessibleDescription();
    await waitFor(() => expect(pdf.paints).toHaveLength(1));
    await act(async () => pdf.paints[0].finish());
    expect(figure()).toHaveAttribute("data-status", "ready");
    expect(view).toHaveAttribute("aria-busy", "false");
    expect(view).toHaveAttribute("aria-roledescription", "PDF");
    expect(view).toHaveAttribute("aria-keyshortcuts", "Plus - 0");
    expect(view).toHaveAccessibleDescription(
      /arrow keys, Page Up and Page Down to scroll the pages, plus and minus to zoom/,
    );
    await screen.findByText("Link on 1");
  });

  it("is named PDF where nothing names it, and by the page's own label first", async () => {
    const nameless = canvasOf("");
    nameless.items[0].items[0].body[0].id = "https://example.org";
    const { again } = show({ canvas: { ...nameless, label: undefined } });
    expect(column()).toHaveAccessibleName("PDF");
    again({ canvas: REPORT, label: { fr: ["Rapport"] } });
    expect(column()).toHaveAccessibleName("Rapport");
    // In its own language, on a page in another (WCAG 3.1.2).
    const id = column().getAttribute("aria-labelledby")!;
    expect(document.getElementById(id)).toHaveAttribute("lang", "fr");
    await isWhole();
  });

  it("is named by its Manifest where its Canvas says nothing", async () => {
    show({ canvas: { ...REPORT, label: { none: ["—"] } }, partOf: "Records" });
    expect(column()).toHaveAccessibleName("Records");
    await isWhole();
  });

  it("has the type its resource gives the PDF, for a page's own styles, as a Canvas has", async () => {
    const { again } = show({
      canvas: canvasOf("report", {}, [{ type: "Text" }, { type: undefined }]),
    });
    await isWhole();
    expect(figure()).toHaveAttribute("data-media", "text");
    // The one shown of a Choice: the second is typed nothing.
    fireEvent.click(button("Views"));
    fireEvent.click((await screen.findAllByRole("radio"))[1]);
    expect(figure()).not.toHaveAttribute("data-media");
    again({ canvas: canvasOf("minutes") });
    expect(figure()).toHaveAttribute("data-media", "text");
    await isWhole();
  });

  it("waits until it is near the window", async () => {
    viewport.restore();
    viewport = stubViewport({ onScreen: false });
    show();
    await act(async () => {});
    expect(engine.openPdf).not.toHaveBeenCalled();
    expect(column()).toHaveAttribute("aria-busy", "false");
    act(() => viewport.scrollIntoView(figure()));
    await isWhole();
  });

  it("asks for the PDF as the page has it asked for", async () => {
    const request = { headers: { a: "1" } };
    show({ options: { request } });
    await isWhole();
    expect(asked()).toEqual([
      expect.objectContaining({
        url: "https://example.org/report.pdf",
        request,
      }),
    ]);
  });

  it("tells the Canvas it shows, as a IIIF content state", async () => {
    const onContentStateChange = vi.fn();
    show({ manifestId: "https://example.org/manifest", onContentStateChange });
    await isWhole();
    await waitFor(() => expect(onContentStateChange).toHaveBeenCalled());
    expect(
      JSON.stringify(onContentStateChange.mock.lastCall![0].json),
    ).toContain(REPORT.id);
  });

  describe("its keys", () => {
    it("zoom, from the view and from its controls", async () => {
      show();
      await isWhole();
      const pages = () => column().firstElementChild as HTMLElement;
      expect(pages().style.width).toBe("100%");
      fireEvent.keyDown(column(), { key: "+" });
      expect(pages().style.width).toBe("150%");
      fireEvent.keyDown(button("Zoom in"), { key: "=" });
      expect(pages().style.width).toBe("225%");
      fireEvent.keyDown(column(), { key: "-" });
      expect(pages().style.width).toBe("150%");
      fireEvent.keyDown(column(), { key: "0" });
      expect(pages().style.width).toBe("100%");
      // The browser's own zoom is left to it.
      for (const held of [{ metaKey: true }, { ctrlKey: true }]) {
        expect(fireEvent.keyDown(column(), { key: "+", ...held })).toBe(true);
        expect(pages().style.width).toBe("100%");
      }
    });

    it("that turn a page of what is around it stay in it, from a link in it too", async () => {
      const heard = vi.fn();
      render(
        <div onKeyDown={({ key }) => heard(key)}>
          <PdfView canvas={REPORT} />
        </div>,
      );
      await isWhole();
      for (const from of [column(), screen.getByText("Link on 1")])
        for (const key of ["PageDown", "PageUp", "ArrowDown"])
          fireEvent.keyDown(from, { key });
      expect(heard.mock.calls.flat()).toEqual(["ArrowDown", "ArrowDown"]);
    });

    it("say the page they go to, once it rests there, and nothing else does", async () => {
      show();
      await isWhole();
      const status = () => within(figure()).getAllByRole("status")[0];
      expect(status()).toBeEmptyDOMElement();
      fireEvent.wheel(column());
      act(() => {
        column().scrollTop = 810;
      });
      await waitFor(() => expect(figure()).toHaveTextContent("2 / 3"));
      await act(() => new Promise((done) => setTimeout(done, 200)));
      expect(status()).toBeEmptyDOMElement();
      fireEvent.keyDown(column(), { key: "End" });
      act(() => {
        column().scrollTop = 2000;
      });
      await waitFor(() => expect(status()).toHaveTextContent("3 / 3"));
    });
  });

  describe("its controls", () => {
    it("lie in a Canvas's order, Open and About after what moves the pages", async () => {
      show({
        canvas: { ...REPORT, summary: { en: ["Its summary."] } },
        children: <button type="button">Own</button>,
      });
      await isWhole();
      const names = [
        ...figure().querySelectorAll<HTMLElement>(
          ".clover-canvas-controls :is(button, a)",
        ),
      ].map((control) => control.textContent);
      expect(names).toEqual([
        expect.stringContaining("Zoom in"),
        expect.stringContaining("Zoom out"),
        expect.stringContaining("Reset zoom"),
        expect.stringContaining("Full screen"),
        expect.stringContaining("Open"),
        expect.stringContaining("About"),
        "Own",
      ]);
      // The page at the top, for the eye alone: a status says it (WCAG 4.1.3).
      const place = figure().querySelector(".clover-pdf-place")!;
      expect(place).toHaveTextContent("1 / 3");
      expect(place.closest("[aria-hidden]")).not.toBeNull();
    });

    it("open the PDF itself in a tab of its own, and say so (WCAG 2.4.4)", async () => {
      show();
      await isWhole();
      const open = screen.getByRole("link", { name: "Open The report" });
      expect(open).toHaveAttribute("href", "https://example.org/report.pdf");
      expect(open).toHaveAttribute("target", "_blank");
      expect(open).toHaveAttribute("rel", "noopener noreferrer");
      expect(open).toHaveAccessibleDescription("Opens in a new tab.");
    });

    it("say where they would do nothing, and stay reachable (WCAG 2.4.3)", async () => {
      show();
      // Before there is anything to zoom.
      expect(button("Zoom in")).toHaveAttribute("aria-disabled", "true");
      await isWhole();
      expect(button("Zoom in")).not.toHaveAttribute("aria-disabled", "true");
      expect(button("Reset zoom")).toHaveAttribute("aria-disabled", "true");
      for (let press = 0; press < 5; press++)
        fireEvent.click(button("Zoom in"));
      expect(button("Zoom in")).toHaveAttribute("aria-disabled", "true");
      expect(button("Zoom in")).not.toBeDisabled();
      fireEvent.click(button("Reset zoom"));
      expect(button("Reset zoom")).toHaveAttribute("aria-disabled", "true");
      // Out as far as the first page whole, less than the width it opens at.
      for (let press = 0; press < 5; press++)
        fireEvent.click(button("Zoom out"));
      expect(button("Zoom out")).toHaveAttribute("aria-disabled", "true");
      expect(button("Reset zoom")).not.toHaveAttribute("aria-disabled", "true");
    });

    it("go one by one, or all at once", async () => {
      const { again } = show({
        controls: { zoom: false, open: false },
        canvas: { ...REPORT, summary: { en: ["Its summary."] } },
      });
      await isWhole();
      expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
      expect(screen.queryByRole("link", { name: /^Open/ })).toBeNull();
      expect(button("Reset zoom")).toBeInTheDocument();
      expect(button("About")).toBeInTheDocument();
      again({ controls: false });
      expect(within(figure()).queryByRole("button")).toBeNull();
      expect(figure().querySelector(".clover-canvas-controls")).toBeNull();
      // And the first page has no room over it.
      expect(column().style.paddingBlockStart).toBe("0");
    });

    it("wait behind More where they are asked to", async () => {
      show({ collapseControls: "always" });
      await isWhole();
      const more = await screen.findByRole("button", {
        name: "Expand viewer controls",
      });
      expect(more).toHaveAttribute("aria-expanded", "false");
      expect(screen.getByRole("link", { name: /^Open/ })).toBeInTheDocument();
      fireEvent.click(more);
      expect(more).toHaveAttribute("aria-expanded", "true");
      expect(button("Zoom in")).toBeInTheDocument();
    });

    it("take a page's own in place of one", async () => {
      show({
        controlButtons: {
          zoomIn: ({ buttonProps }) => <button {...buttonProps}>Mine</button>,
        },
      });
      await isWhole();
      expect(button("Zoom in")).toHaveTextContent("Mine");
      fireEvent.click(button("Zoom in"));
      expect((column().firstElementChild as HTMLElement).style.width).toBe(
        "150%",
      );
    });

    it("open the Canvas's own words, and Escape closes them", async () => {
      show({ canvas: { ...REPORT, summary: { en: ["Its summary."] } } });
      await isWhole();
      expect(button("About")).toHaveAttribute("aria-expanded", "false");
      fireEvent.click(button("About"));
      expect(button("About")).toHaveAttribute("aria-expanded", "true");
      fireEvent.keyDown(column(), { key: "Escape" });
      expect(button("About")).toHaveAttribute("aria-expanded", "false");
    });
  });

  describe("its seek bar", () => {
    const slider = () =>
      screen.getByRole<HTMLInputElement>("slider", { name: "Page" });
    const rail = () => slider().parentElement!;
    /** The page its popover shows, its words, for the eye alone. */
    const popover = () => rail().querySelector(".clover-tip");
    const status = () => within(figure()).getAllByRole("status")[0];
    const atPage = (index: number) =>
      (column().querySelectorAll(".clover-pdf-page")[index] as HTMLElement)
        .offsetTop - 50;
    /** Moves the pointer over the rail, 112px of it with its thumb. */
    const point = (x: number, over: Element = rail(), buttons = 0) => {
      slider().style.setProperty("--clover-transport-thumb", "12px");
      slider().getBoundingClientRect = () => new DOMRect(0, 0, 112, 36);
      const type = buttons ? "pointerdown" : "pointermove";
      // jsdom has no PointerEvent: a mouse event of its name carries the place.
      const event = new MouseEvent(type, {
        bubbles: true,
        clientX: x,
        buttons,
      });
      act(() => void over.dispatchEvent(event));
    };
    beforeEach(() => {
      engine.openPdf.mockImplementation(async () => {
        const pdf = fakePdf([LETTER, LETTER, LETTER, LETTER, LETTER]);
        opened.push(pdf);
        return pdf.doc;
      });
    });

    it("goes through its pages by a slider, which says the page it is on (WCAG 4.1.2)", async () => {
      show();
      await isWhole(5);
      expect(slider()).toHaveAttribute("min", "1");
      expect(slider()).toHaveAttribute("max", "5");
      expect(slider()).toHaveValue("1");
      expect(slider()).toHaveAttribute("aria-valuetext", "1 / 5");
      act(() => slider().focus());
      fireEvent.change(slider(), { target: { value: "3" } });
      expect(column().scrollTop).toBe(atPage(2));
      expect(slider()).toHaveValue("3");
      expect(slider()).toHaveAttribute("aria-valuetext", "3 / 5");
      expect(figure().querySelector(".clover-pdf-place")).toHaveTextContent(
        "3 / 5",
      );
      expect(slider()).toHaveFocus();
      await act(() => new Promise((done) => setTimeout(done, 200)));
      expect(status()).toBeEmptyDOMElement();
      // And it follows the pages as they scroll.
      await act(async () => {
        column().scrollTop = atPage(1);
      });
      await waitFor(() => expect(slider()).toHaveValue("2"));
    });

    it("goes a page back and on by its buttons, and says the page (WCAG 2.5.7, 4.1.3)", async () => {
      show();
      await isWhole(5);
      const [back, on] = [button("Previous page"), button("Next page")];
      expect(back).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(back);
      expect(column().scrollTop).toBe(0);
      for (let page = 2; page <= 5; page++) {
        expect(on).not.toHaveAttribute("aria-disabled", "true");
        fireEvent.click(on);
        expect(slider()).toHaveValue(String(page));
      }
      expect(on).toHaveAttribute("aria-disabled", "true");
      expect(back).not.toHaveAttribute("aria-disabled", "true");
      await waitFor(() => expect(status()).toHaveTextContent("5 / 5"));
      fireEvent.click(back);
      expect(slider()).toHaveValue("4");
      await waitFor(() => expect(status()).toHaveTextContent("4 / 5"));
    });

    it("goes on by Down and Page Down, back by Up and Page Up, and turns no page around it", async () => {
      const heard = vi.fn();
      render(
        <div onKeyDown={({ key }) => heard(key)}>
          <PdfView canvas={REPORT} />
        </div>,
      );
      await isWhole(5);
      const press = (key: string, held = {}) => {
        const isLeft = fireEvent.keyDown(slider(), { key, ...held });
        return [slider().value, isLeft];
      };
      expect(press("ArrowUp")).toEqual(["1", false]);
      expect(press("ArrowDown")).toEqual(["2", false]);
      expect(press("PageDown")).toEqual(["3", false]);
      expect(press("ArrowUp")).toEqual(["2", false]);
      expect(press("PageUp")).toEqual(["1", false]);
      expect(heard).not.toHaveBeenCalled();
      // The rest are the browser's own.
      expect(press("ArrowRight")).toEqual(["1", true]);
      expect(press("ArrowDown", { metaKey: true })).toEqual(["1", true]);
    });

    it("shows the page pointed at, until the pointer leaves its picture too (WCAG 1.4.13)", async () => {
      show();
      await isWhole(5);
      expect(popover()).toBeNull();
      // 6px in is the middle of the thumb at the first page, and 106 at the last.
      for (const [x, place] of [
        [2, "1 / 5"],
        [56, "3 / 5"],
        [70, "4 / 5"],
        [110, "5 / 5"],
      ] as const) {
        point(x);
        expect(popover()).toHaveTextContent(place);
      }
      expect(popover()).toHaveAttribute("aria-hidden", "true");
      point(20, popover()!);
      expect(popover()).toHaveTextContent("5 / 5");
      // It is where it was, until it is pressed: then it is with the page it goes to.
      expect(slider()).toHaveValue("1");
      point(56, rail(), 1);
      fireEvent.change(slider(), { target: { value: "3" } });
      expect(popover()).toHaveTextContent("3 / 5");
      fireEvent.pointerLeave(rail());
      expect(popover()).toBeNull();
    });

    it("shows the page it is on while the keyboard is on it", async () => {
      show();
      await isWhole(5);
      const { matches } = Element.prototype;
      const focus = vi
        .spyOn(Element.prototype, "matches")
        .mockImplementation(function (this: Element, selector: string) {
          return selector === ":focus-visible"
            ? this === document.activeElement
            : matches.call(this, selector);
        });
      act(() => slider().focus());
      expect(popover()).toHaveTextContent("1 / 5");
      fireEvent.keyDown(slider(), { key: "ArrowDown" });
      expect(popover()).toHaveTextContent("2 / 5");
      act(() => slider().blur());
      expect(popover()).toBeNull();
      focus.mockRestore();
    });

    it("has a picture of the page, and its label over its place", async () => {
      const pdf = fakePdf([LETTER, LETTER, LETTER], {
        labels: ["i", "2", "Plate"],
      });
      engine.openPdf.mockResolvedValue(pdf.doc);
      const width = vi
        .spyOn(HTMLElement.prototype, "clientWidth", "get")
        .mockReturnValue(80);
      show();
      await isWhole();
      width.mockRestore();
      expect(slider()).toHaveAttribute("aria-valuetext", "i 1 / 3");
      point(110);
      const [picture, words, place] = popover()!.childNodes;
      expect(words).toHaveTextContent(/^Plate$/);
      expect(place).toHaveTextContent(/^3 \/ 3$/);
      expect((picture as HTMLElement).style.aspectRatio).toBe("600 / 800");
      point(56);
      expect(popover()).toHaveTextContent(/^2 \/ 3$/);
    });

    it("is there only for pages to go through", async () => {
      const { again } = show({ controls: false });
      await isWhole(5);
      const bar = () => screen.queryByRole("slider");
      expect(bar()).toBeNull();
      again({ controls: undefined });
      expect(bar()).not.toBeNull();
      again({ viewportKeys: { shortcuts: "ArrowUp", description: "Up." } });
      expect(bar()).toBeNull();
      engine.openPdf.mockResolvedValue(fakePdf([LETTER]).doc);
      again({ canvas: canvasOf("sheet") });
      await isWhole(1);
      expect(bar()).toBeNull();
      expect(screen.queryByRole("button", { name: "Next page" })).toBeNull();
    });
  });

  describe("a PDF that can't be read", () => {
    it.each(["cors", "request", "format", "password", "engine"])(
      "is said in its place, with Open beside it (%s)",
      async (reason) => {
        engine.openPdf.mockRejectedValue(
          Object.assign(new Error("No"), { reason }),
        );
        show({ controls: false });
        const note = await screen.findByText("This PDF could not be loaded.");
        expect(note.closest("[role=status]")).toBeInTheDocument();
        expect(figure()).toHaveAttribute("data-status", "error");
        expect(column()).toHaveAttribute("aria-busy", "false");
        const open = screen.getByRole("link", { name: "Open The report" });
        expect(open).toHaveAttribute("href", "https://example.org/report.pdf");
        // Beside the words, not among what a status says as it changes.
        expect(open.closest("[role=status]")).toBeNull();
      },
    );

    it("gives way to the next that can", async () => {
      engine.openPdf.mockRejectedValueOnce(new Error("No"));
      const { again } = show();
      await screen.findByText("This PDF could not be loaded.");
      again({ canvas: canvasOf("letter") });
      expect(screen.queryByText("This PDF could not be loaded.")).toBeNull();
      await isWhole();
    });
  });

  it("says that it is loading once that has taken a while (WCAG 4.1.3)", async () => {
    vi.useFakeTimers();
    let settle: (doc: unknown) => void = () => {};
    engine.openPdf.mockReturnValue(new Promise((done) => (settle = done)));
    const { unmount } = show();
    const status = within(figure()).getAllByRole("status")[0];
    expect(status).toBeEmptyDOMElement();
    act(() => void vi.advanceTimersByTime(499));
    expect(status).toBeEmptyDOMElement();
    act(() => void vi.advanceTimersByTime(1));
    expect(status).toHaveTextContent("Loading…");
    vi.useRealTimers();
    await act(async () => settle(fakePdf(THREE).doc));
    await isReady();
    expect(status).toBeEmptyDOMElement();
    unmount();
  });

  it("says once that a picture in it can't be read", async () => {
    show();
    await isWhole();
    const { onUnread } = engine.openPdf.mock.lastCall![0];
    act(() => onUnread({ pageIndex: 0, width: 100, height: 100 }));
    const [status] = within(figure()).getAllByRole("status");
    expect(status).toHaveTextContent("Error loading resource.");
    expect(
      within(screen.getByRole("group", { name: "1 / 3" })).getByText(
        "Error loading resource.",
      ),
    ).toBeInTheDocument();
  });

  it("takes focus on a control to More, which always takes its place, as the tray's code comes (WCAG 2.4.3)", async () => {
    const come = holdTray();
    show({ collapseControls: "always" });
    const control = button("Zoom in");
    control.focus();
    await waitFor(() => {
      come();
      expect(control).not.toBeInTheDocument();
    });
    expect(button("Expand viewer controls")).toHaveFocus();
    await isWhole();
  });

  describe("where a link leads to a page of it", () => {
    const slider = () => screen.getByRole("slider", { name: "Page" });
    const status = () => within(figure()).getAllByRole("status")[0];

    it("goes there once it is open, and says the page, focus left where it is (WCAG 2.4.3, 4.1.3)", async () => {
      const onArrive = vi.fn();
      const at = { page: 2 };
      const { again } = show({ at, onArrive });
      expect(onArrive).not.toHaveBeenCalled();
      await isReady();
      expect(slider()).toHaveValue("2");
      expect(onArrive).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(status()).toHaveTextContent("2 / 3"));
      expect(document.body).toHaveFocus();

      // Shown again, it stays where it has been scrolled to; led there again, it goes.
      await act(async () => {
        column().scrollTop = 0;
      });
      await waitFor(() => expect(slider()).toHaveValue("1"));
      again({ at, headingLevel: 4 });
      expect(slider()).toHaveValue("1");
      again({ at: { page: 2 } });
      expect(slider()).toHaveValue("2");
      expect(onArrive).toHaveBeenCalledTimes(2);
    });

    it("goes to its last, where it has no such page", async () => {
      show({ at: { page: 900 } });
      await isReady();
      expect(slider()).toHaveValue("3");
    });

    it("is there at once, where the link names no page", async () => {
      const onArrive = vi.fn();
      show({ at: {}, onArrive });
      expect(onArrive).toHaveBeenCalledTimes(1);
      await isWhole();
      expect(slider()).toHaveValue("1");
    });

    it("waits while a layout holds it on its first page", async () => {
      const onArrive = vi.fn();
      const viewportKeys = { shortcuts: "ArrowDown", description: "Down." };
      const { again } = show({ at: { page: 3 }, onArrive, viewportKeys });
      await isReady();
      expect(onArrive).not.toHaveBeenCalled();
      again({ viewportKeys: undefined });
      await waitFor(() => expect(slider()).toHaveValue("3"));
      expect(onArrive).toHaveBeenCalledTimes(1);
    });
  });

  describe("behind a placeholder", () => {
    const covered = { ...REPORT, ...STILL };

    it("loads nothing until it is opened, by its More, which keeps focus", async () => {
      show({ canvas: covered });
      const more = await screen.findByRole("button", {
        name: "Expand viewer controls",
      });
      expect(figure()).toHaveAttribute("data-placeholder", "true");
      expect(engine.openPdf).not.toHaveBeenCalled();
      expect(column()).not.toHaveAttribute("aria-keyshortcuts");
      expect(figure().querySelector(".clover-pdf-place")).toBeNull();
      expect(more).toHaveAttribute("aria-expanded", "false");
      more.focus();
      fireEvent.click(more);
      await isWhole();
      expect(figure()).toHaveAttribute("data-placeholder", "false");
      const less = button("Collapse viewer controls");
      expect(less).toHaveAttribute("aria-expanded", "true");
      await waitFor(() => expect(less).toHaveFocus());
      expect(
        await screen.findByRole("button", { name: "Zoom in" }),
      ).toBeVisible();

      // And covers it again: the PDF stays open behind it.
      fireEvent.click(less);
      expect(figure()).toHaveAttribute("data-placeholder", "true");
      fireEvent.click(button("Expand viewer controls"));
      await isReady();
      expect(asked()).toHaveLength(1);
      expect(asked()[0].signal.aborted).toBe(false);
    });

    it("keeps focus on its More as the tray's code comes (WCAG 2.4.3)", async () => {
      const come = holdTray();
      show({ canvas: covered });
      const toggle = button("Expand viewer controls");
      toggle.focus();
      await waitFor(() => {
        come();
        expect(toggle).not.toBeInTheDocument();
      });
      expect(button("Expand viewer controls")).toHaveFocus();
    });

    it("has a toggle named by the PDF where it has no controls", async () => {
      show({ canvas: covered, controls: false });
      const toggle = await screen.findByRole("button", { name: "The report" });
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      await isWhole();
    });

    it("shows the PDF at once where the page wants no placeholder", async () => {
      show({ canvas: covered, placeholder: false });
      await isWhole();
      expect(figure()).not.toHaveAttribute("data-placeholder");
    });
  });

  describe("held still by a layout", () => {
    const viewportKeys = {
      shortcuts: "ArrowUp ArrowDown",
      description: "Up and Down go from page to page.",
    };

    it("is one image, the PDF's first page, with the layout's keys", async () => {
      show({ viewportKeys });
      await isReady();
      const view = screen.getByRole("img", { name: "The report" });
      expect(view).toBe(column());
      expect(view).toHaveAttribute("aria-keyshortcuts", "ArrowUp ArrowDown");
      expect(view).toHaveAccessibleDescription(viewportKeys.description);
      expect(within(view).queryByRole("group")).toBeNull();
      expect(within(view).queryByRole("link")).toBeNull();
      expect(view.querySelector("[tabindex]")).toBeNull();
      expect(view).not.toHaveTextContent(/Link/);
      expect(view.style.overflow).toBe("hidden");
      expect(opened[0].asked).toEqual([0]);
    });

    it("keeps the room round it that a layout gives a Canvas's picture", async () => {
      const { again } = show({ viewportKeys });
      await isReady();
      // Its own padding, inline, would be in place of `--clover-canvas-inset`.
      const own = () => {
        const { paddingInline, paddingBlockStart, paddingBlockEnd } =
          column().style;
        return [paddingInline, paddingBlockStart, paddingBlockEnd].filter(
          Boolean,
        );
      };
      expect(own()).toEqual([]);
      again({ viewportKeys: undefined });
      await isWhole();
      expect(own()).toHaveLength(3);
      again({ viewportKeys });
      expect(own()).toEqual([]);
    });

    it("leaves its keys to the layout, Page Down too", async () => {
      const heard = vi.fn();
      render(
        <div onKeyDown={({ key }) => heard(key)}>
          <PdfView canvas={REPORT} viewportKeys={viewportKeys} />
        </div>,
      );
      await isReady();
      const { width } = (column().firstElementChild as HTMLElement).style;
      fireEvent.keyDown(column(), { key: "PageDown" });
      fireEvent.keyDown(column(), { key: "+" });
      expect(heard.mock.calls.flat()).toEqual(["PageDown", "+"]);
      expect((column().firstElementChild as HTMLElement).style.width).toBe(
        width,
      );
    });

    it("opens where it is let go, and hides its words where it is held again", async () => {
      const { again } = show({ viewportKeys });
      await isReady();
      again({ viewportKeys: undefined });
      await isWhole();
      expect(within(column()).getAllByRole("group")).toHaveLength(3);
      again({ viewportKeys });
      expect(within(column()).queryByRole("link")).toBeNull();
      expect(screen.getByText("Link on 1")).not.toBeVisible();
    });
  });

  describe("another Canvas", () => {
    it("puts the last PDF away before the next loads, and keeps focus (WCAG 2.4.3)", async () => {
      const { again } = show();
      await isWhole();
      const view = column();
      act(() => screen.getByText("Link on 1").focus());
      again({ canvas: canvasOf("letter") });
      expect(asked()[0].signal.aborted).toBe(true);
      expect(within(view).queryByText("Link on 1")).toBeNull();
      expect(column()).toBe(view);
      expect(view).toHaveFocus();
      expect(view).toHaveAccessibleName("The letter");
      expect(figure()).toHaveAttribute("data-status", "loading");
      await isWhole();
      expect(asked().map(({ url }) => url)).toEqual([
        "https://example.org/report.pdf",
        "https://example.org/letter.pdf",
      ]);
      expect(view).toHaveFocus();
      // Every page of the last gave back what it held.
      expect(opened[0].cleaned).toEqual(expect.arrayContaining([0, 1]));
    });

    it("may be of a Manifest still to come: the view stays, empty and busy", async () => {
      const { again } = show();
      await isWhole();
      const view = column();
      act(() => view.focus());
      again({ canvas: undefined, manifestId: "loading" });
      expect(column()).toBe(view);
      expect(view).toHaveFocus();
      expect(view).toBeEmptyDOMElement();
      expect(view).toHaveAttribute("aria-busy", "true");
      expect(view).toHaveAccessibleName("PDF");
      expect(screen.queryByRole("link", { name: /^Open/ })).toBeNull();
      again({
        canvas: canvasOf("letter"),
        manifestId: "https://example.org/b",
      });
      expect(column()).toBe(view);
      await isWhole();
    });

    it("is none: there is no view", () => {
      show({ canvas: undefined });
      expect(screen.queryByTestId("clover-pdf")).toBeNull();
    });

    // N85, as a Scene's and a Canvas's (`CanvasView`).
    it("fails to come: what says so takes the focus, and gives it to the next", async () => {
      const { again } = show();
      await isWhole();
      act(() => column().focus());
      const canvas = undefined;
      again({
        canvas,
        instead: (host) => <NoView error={new Error("Gone")} host={host} />,
      });
      expect(screen.getByRole("alert")).toHaveTextContent("Gone");
      expect(screen.getByRole("alert")).toHaveFocus();
      again({ canvas: canvasOf("letter") });
      expect(column()).toHaveFocus();
      await isWhole();
      expect(column()).toHaveFocus();
    });

    it("follows one that broke, and takes the focus from what says so", async () => {
      // React says each error it catches on the console too.
      const said = vi.spyOn(console, "error").mockImplementation(() => {});
      const Breaks = (): React.ReactElement => {
        throw new Error("It broke");
      };
      const { again } = show();
      await isWhole();
      act(() => column().focus());
      again({ children: <Breaks /> });
      expect(screen.getByRole("alert")).toHaveTextContent("It broke");
      expect(screen.getByRole("alert")).toHaveFocus();
      again({ canvas: canvasOf("letter") });
      expect(screen.queryByRole("alert")).toBeNull();
      expect(column()).toHaveFocus();
      await isWhole();
      said.mockRestore();
    });

    it("is where a view of another kind was: what holds that place gives it the focus", async () => {
      const host: ViewHost = { current: null };
      show({ host });
      expect(host.current).toBe(column());
      await isWhole();
    });
  });

  describe("a Choice of PDFs", () => {
    const both = canvasOf("report", {}, [
      {
        id: "https://example.org/en.pdf",
        language: ["en"],
        label: { en: ["In English"] },
      },
      {
        id: "https://example.org/es.pdf",
        language: ["es"],
        label: { es: ["En español"] },
      },
    ]);

    it("starts on the one in the language read, and changes by its menu", async () => {
      show({ canvas: both, language: "es" });
      await isWhole();
      expect(asked()[0].url).toBe("https://example.org/es.pdf");
      expect(column()).toHaveAccessibleName("En español");
      const choice = button("Views");
      fireEvent.click(choice);
      const english = await screen.findByRole("radio", { name: "In English" });
      expect(english).toBeEnabled();
      expect(screen.getByRole("radio", { name: "En español" })).toBeChecked();
      fireEvent.click(english);
      expect(asked()[0].signal.aborted).toBe(true);
      expect(asked()[1].url).toBe("https://example.org/en.pdf");
      expect(column()).toHaveAccessibleName("In English");
      expect(
        screen.getByRole("link", { name: "Open In English" }),
      ).toHaveAttribute("href", "https://example.org/en.pdf");
      await isWhole();
    });
  });

  // The first alone showed, and nothing said that there was another.
  it("offers each of several that one Canvas paints, side by side or beside a Choice", async () => {
    const label = (words: string) => ({ label: { en: [words] } });
    const both = canvasOf("report", {}, [label("Volume 1"), label("Volume 2")]);
    const [page] = both.items;
    page.items.push({
      id: "https://example.org/report/appendix",
      type: "Annotation",
      motivation: ["painting"],
      body: [
        {
          id: "https://example.org/appendix.pdf",
          type: "Text",
          format: "application/pdf",
          ...label("The appendix"),
        },
      ],
    });
    const { again } = show({ canvas: both });
    await isWhole();
    expect(column()).toHaveAccessibleName("Volume 1");
    fireEvent.click(button("Views"));
    const radio = (name: string) => screen.findByRole("radio", { name });
    expect(await radio("Volume 1")).toBeChecked();
    expect(await radio("Volume 2")).toBeEnabled();
    fireEvent.click(await radio("The appendix"));
    expect(asked().at(-1)!.url).toBe("https://example.org/appendix.pdf");
    expect(column()).toHaveAccessibleName("The appendix");
    await isWhole();
    // Two, with no Choice at all.
    const [, { body }] = page.items;
    const plain = canvasOf("minutes");
    plain.items[0].items[0].body.push(...body);
    again({ canvas: plain });
    await isWhole();
    expect(asked().at(-1)!.url).toBe("https://example.org/minutes.pdf");
    fireEvent.click(button("Views"));
    expect(await radio("The appendix")).not.toBeChecked();
  });

  it("speaks Clover's interface language, each word marked where the page is in another", async () => {
    initCloverI18n({
      resources: {
        xx: {
          clover: {
            pdfKeys: "Clavi.",
            annotationsOpenLink: "Aperi",
            accessNewTab: "In nova.",
            pdfPage: "Pagina",
            pdfPreviousPage: "Prior",
            pdfNextPage: "Proxima",
          },
        },
      },
    }).chooseInterfaceLanguage("xx");
    show();
    await isWhole();
    const keys = screen.getByText("Clavi.");
    expect(keys).toHaveAttribute("lang", "xx");
    expect(column()).toHaveAttribute("aria-describedby", keys.id);
    const open = screen.getByRole("link", { name: "Aperi The report" });
    expect(open).toHaveAccessibleDescription("In nova.");
    expect(screen.getByRole("slider", { name: "Pagina" })).toHaveAttribute(
      "lang",
      "xx",
    );
    for (const name of ["Prior", "Proxima"])
      expect(button(name)).toHaveAttribute("lang", "xx");
    for (const word of ["Aperi", "In nova."])
      expect(
        within(open).getAllByText(word, { ignore: ".clover-tip" })[0],
      ).toHaveAttribute("lang", "xx");
    expect(within(open).getByText("The report")).not.toHaveAttribute(
      "lang",
      "xx",
    );
  });
});
