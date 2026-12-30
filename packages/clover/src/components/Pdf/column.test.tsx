import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";

import { PdfPages } from "./PdfPages";
import { pdfColumn } from "./column";
import { fakePdf, stubColumn } from "./testing/pdf";

/*
 * The column with the pages it runs, over a PDF and a layout that stand in for a browser's.
 * A page's words are a link here, there at once unless a test has the page's `words` wait, and
 * said to be one element unless it has the page's `elements` be more: what `text/` makes of a page
 * has its own tests.
 */
vi.mock("./text/PageWords", async () => {
  const { useEffect } = await import("react");
  return {
    carry: () => new Map(),
    pageId: ({ id }: { id: string }, index: number) =>
      `${id}-page-${index + 1}`,
    PageWords: ({ page, inView, isNear, onWords, onPage }: any) => {
      useEffect(() => {
        const { words, elements = 1 } = page;
        if (words) words.then(() => onWords(true, elements));
        else onWords(page.pageNumber !== 9, elements);
      }, [onWords, page]);
      return (
        <a
          href="#to"
          data-near={isNear}
          tabIndex={inView ? 0 : -1}
          onClick={() => onPage(2)}
        >
          Link on {page.pageNumber}
        </a>
      );
    },
  };
});

let layout: ReturnType<typeof stubColumn>;
beforeEach(() => {
  layout = stubColumn();
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame"],
  });
});
afterEach(() => {
  layout.restore();
  vi.useRealTimers();
});

/** Lets time go by, a frame at a time, its sizes told of in each as a browser tells them. */
async function pass(time = 0) {
  for (let left = time; left >= 0; left -= 16) {
    await act(() => vi.advanceTimersByTimeAsync(Math.min(16, left)));
    act(() => layout.settle());
  }
}
/** Longer than anything here waits, but for reading a long PDF through. */
const REST = 400;

const LETTER = [600, 800] as const;
const letters = (count: number) => Array.from({ length: count }, () => LETTER);

async function open(
  sizes: Parameters<typeof fakePdf>[0],
  options?: Parameters<typeof fakePdf>[1],
  elementsMost?: number,
  before?: (pdf: ReturnType<typeof fakePdf>) => void,
) {
  const pdf = fakePdf(sizes, options);
  before?.(pdf);
  const column = pdfColumn(pdf.doc, pdf.pages[0] as never, elementsMost);
  const pages = (held: boolean) => (
    <div data-testid="column">
      <PdfPages doc={pdf.doc} column={column} headingLevel={3} held={held} />
    </div>
  );
  const view = render(pages(false));
  const box = screen.getByTestId("column");
  await pass();
  return {
    ...pdf,
    column,
    box,
    view,
    hold: (held: boolean) => view.rerender(pages(held)),
    page: (index: number) => document.getElementById(`pdf-page-${index + 1}`)!,
    canvases: (index: number) =>
      document.querySelectorAll<HTMLCanvasElement>(
        `#pdf-page-${index + 1} canvas`,
      ),
    /** Where a page's top is, down from the column's first page's place. */
    under: (index: number) => {
      const page = document.getElementById(`pdf-page-${index + 1}`)!;
      return page.offsetTop - 50 - box.scrollTop;
    },
    async scroll(to: number, by: "key" | "wheel" | "none" = "none") {
      if (by === "key") fireEvent.keyDown(box, { key: "PageDown" });
      if (by === "wheel") fireEvent.wheel(box);
      await act(async () => {
        box.scrollTop = to;
      });
    },
    indexes: () => pdf.paints.map(({ index }) => index),
    /** Ends each paint in its turn, until no more are asked for. */
    async finishAll() {
      await pass(REST);
      for (let next = 0; next < pdf.paints.length; next++) {
        await act(async () => pdf.paints[next].finish());
        await pass(REST);
      }
    },
  };
}

describe("a PDF's pages", () => {
  it("have the first one's size until each is read, then their own", async () => {
    const sizes = [LETTER, [800, 600], [300, 900]] as const;
    const { page, finishAll } = await open(sizes, { byHand: true });
    const shapes = () =>
      [0, 1, 2].map(
        (index) =>
          (page(index).firstElementChild as HTMLElement).style.aspectRatio,
      );
    expect(shapes()).toEqual(Array(3).fill("600 / 800"));
    await finishAll();
    expect(shapes()).toEqual(["600 / 800", "800 / 600", "300 / 900"]);
  });

  it("have their words over their glyphs while they are within a window of view", async () => {
    const { box, scroll, hold } = await open(letters(8));
    await pass(8 * REST);
    const links = screen.getAllByText(/^Link on/);
    expect(links).toHaveLength(8);
    const near = () =>
      links.flatMap(({ dataset }, index) =>
        dataset.near === "true" ? [index] : [],
      );
    expect(box.clientHeight).toBeLessThan(810);
    expect(near()).toEqual([0, 1]);
    await scroll(4 * 810 + 100);
    expect(near()).toEqual([3, 4, 5]);
    await scroll(0);
    expect(near()).toEqual([0, 1]);
    hold(true);
    expect(near()).toEqual([0]);
  });

  it("are read from the one in view on, and then from the start", async () => {
    const { asked, scroll, finishAll } = await open(letters(12), {
      byHand: true,
    });
    await scroll(5 * 810 + 100);
    await finishAll();
    // The first came with the PDF, and each is asked for once: those painted, then the rest.
    expect(asked).toEqual([5, 6, 4, 7, 8, 9, 10, 11, 1, 2, 3]);
  });
});

describe("painting", () => {
  it("starts with the page in view, then those near it, one at a time, below first", async () => {
    const { indexes, paints, scroll, box, canvases, column } = await open(
      letters(20),
      { byHand: true },
    );
    expect(indexes()).toEqual([0]);
    // The first shows as it is painted.
    expect(canvases(0)).toHaveLength(1);
    expect(column.now().ready).toBe(false);
    await act(async () => paints[0].finish());
    expect(column.now().ready).toBe(true);
    await pass(REST);
    expect(indexes()).toEqual([0, 1]);
    // Not until it is done.
    expect(canvases(1)).toHaveLength(1);
    await act(async () => paints[1].finish());
    await pass(REST);
    expect(indexes()).toEqual([0, 1]);

    // The foot of the sixth shows over the seventh, under the controls: the seventh is first.
    await scroll(6 * 810);
    await pass(REST);
    expect(box.scrollTop).toBe(6 * 810);
    for (const [at, index] of [6, 5, 7].entries()) {
      expect(indexes()[at + 2]).toBe(index);
      await act(async () => paints[at + 2].finish());
      await pass(REST);
    }
    expect(paints).toHaveLength(5);
  });

  it("waits while pages fly by, and paints those it comes to", async () => {
    const { indexes, scroll } = await open(letters(30));
    await pass(REST);
    const before = indexes().length;
    for (let page = 5; page <= 20; page++) {
      await scroll(page * 810);
      await pass(32);
    }
    expect(indexes()).toHaveLength(before);
    await pass(REST);
    expect(indexes()[before]).toBe(20);
  });

  it("gives up a page that is only near for one that comes into view", async () => {
    const { paints, scroll, indexes, canvases } = await open(letters(20), {
      byHand: true,
    });
    await act(async () => paints[0].finish());
    await pass(REST);
    expect(indexes()).toEqual([0, 1]);
    // Two pages on: the second is near still, and not in view.
    await scroll(2 * 810 + 60);
    await pass(REST);
    expect(paints[1].isCancelled).toBe(true);
    expect(canvases(1)).toHaveLength(0);
    expect(indexes()[2]).toBe(2);
  });

  it("gives a page far from view back, its canvas emptied and PDF.js's own let go", async () => {
    const { canvases, cleaned, paints, scroll } = await open(letters(20));
    await pass(REST);
    const [canvas] = canvases(0);
    expect(canvas.width).toBeGreaterThan(0);
    await scroll(4 * 810);
    await pass(REST);
    expect(canvases(0)).toHaveLength(0);
    expect(canvas.width).toBe(0);
    expect(cleaned).toContain(0);
    // And paints it again where it comes back.
    const before = paints.length;
    await scroll(0);
    await pass(REST);
    expect(paints[before].index).toBe(0);
    expect(canvases(0)).toHaveLength(1);
  });

  it("keeps the last picture as the pages change width, until the next is done", async () => {
    const { canvases, paints } = await open(letters(3), { byHand: true });
    await act(async () => paints[0].finish());
    await pass(REST);
    await act(async () => paints[1].finish());
    await pass(REST);
    const [before] = canvases(0);
    expect(before.width).toBe(600);
    layout.size.width = 900;
    await pass(100);
    // Nothing yet: it is still changing.
    expect(paints).toHaveLength(2);
    await pass(REST);
    expect(paints[2]).toMatchObject({ index: 0, scale: 1.5 });
    expect([...canvases(0)]).toEqual([before]);
    await act(async () => paints[2].finish());
    expect([...canvases(0)]).toEqual([paints[2].canvas]);
    expect(paints[2].canvas.width).toBe(900);
    expect(before.width).toBe(0);
  });

  it("paints the part in view apart, sharp, where a page is too large for one canvas", async () => {
    const { column, canvases, paints } = await open(letters(2));
    await pass(REST);
    for (let step = 0; step < 5; step++) await act(async () => column.zoom(1));
    await pass(REST);
    await pass(REST);
    const wide = 600 * 1.5 ** 5;
    const [whole, part] = canvases(0);
    // The page stops at three boxes of pixels; its part has one for each of the screen's.
    expect(whole.width * whole.height).toBeLessThanOrEqual(3 * 600 * 500);
    expect(paints.at(-1)!.scale).toBeCloseTo(wide / 600);
    expect((100 * part.width) / parseFloat(part.style.width)).toBeCloseTo(
      wide,
      0,
    );
    await act(async () => column.zoom(0));
    await pass(REST);
    expect(canvases(0)).toHaveLength(1);
  });

  it("lets go of a part once its page is out of view, and paints no page again as it scrolls", async () => {
    const { column, box, canvases, paints, scroll } = await open(letters(4));
    await pass(REST);
    await act(async () => column.zoom(1));
    await act(async () => column.zoom(1));
    await pass(REST);
    await pass(REST);
    const [whole, part] = canvases(0);
    expect(part.width).toBeGreaterThan(0);
    const { scale } = paints.at(-1)!;
    const wholes = () => paints.filter((one) => one.scale < scale).length;
    // To the next page, the first still near.
    await scroll(document.getElementById("pdf-page-2")!.offsetTop);
    await pass(REST);
    expect(part.width).toBe(0);
    expect([...canvases(0)]).toEqual([whole]);
    const painted = wholes();
    await scroll(0);
    await pass(REST);
    expect(box.scrollTop).toBe(0);
    expect(canvases(0)[0]).toBe(whole);
    expect(canvases(0)).toHaveLength(2);
    expect(wholes()).toBe(painted);
  });

  it("says a page that can't be painted, once, and doesn't try it again at that size", async () => {
    const { column, paints, page, indexes, cleaned } = await open(letters(3), {
      byHand: true,
    });
    await act(async () => paints[0].fail());
    // PDF.js would give the same end to its next paint, at another size.
    expect(cleaned).toEqual([0]);
    expect(column.now()).toMatchObject({ ready: true, said: "unread" });
    expect(page(0)).toHaveTextContent("Error loading resource.");
    await pass(REST);
    expect(indexes()).toEqual([0, 1]);
    layout.size.width = 900;
    await pass(REST);
    await pass(REST);
    expect(indexes().filter((index) => index === 0)).toHaveLength(2);
  });

  it("starts again as the screen's pixel ratio changes alone", async () => {
    const queries: Record<string, EventTarget> = {};
    const { matchMedia } = window;
    vi.stubGlobal("matchMedia", (query: string) =>
      query.startsWith("(resolution")
        ? (queries[query] = new EventTarget())
        : matchMedia(query),
    );
    onTestFinished(() => void vi.unstubAllGlobals());
    const { canvases } = await open(letters(1));
    await pass(REST);
    // To a sharper screen, and back.
    for (const [from, to] of [
      [1, 2],
      [2, 1],
    ]) {
      expect(canvases(0)[0].width).toBe(from * 600);
      vi.stubGlobal("devicePixelRatio", to);
      const change = new Event("change");
      act(
        () => void queries[`(resolution: ${from}dppx)`]?.dispatchEvent(change),
      );
      await pass(REST);
    }
    expect(canvases(0)[0].width).toBe(600);
  });

  it("says a page that can't be painted only until it is", async () => {
    const { column, paints, page, finishAll } = await open(letters(2), {
      byHand: true,
    });
    await act(async () => paints[0].fail());
    await pass(REST);
    await act(async () => paints[1].fail());
    expect(page(1)).toHaveTextContent("Error loading resource.");
    layout.size.width = 700;
    await pass(REST);
    await act(async () => paints[2].finish());
    expect(paints[2].index).toBe(0);
    expect(page(0)).not.toHaveTextContent("Error loading resource.");
    // The second still can't be.
    expect(column.now().said).toBe("unread");
    await finishAll();
    expect(page(1)).not.toHaveTextContent("Error loading resource.");
    expect(column.now().said).toBeUndefined();
    // And the next that can't is said again.
    act(() => column.unread({ pageIndex: 0, width: 100, height: 100 }));
    expect(column.now().said).toBe("unread");
  });

  it("goes on saying a picture that PDF.js gave up on, as its page is painted again", async () => {
    const { column, paints, page } = await open(letters(1), { byHand: true });
    await act(async () => paints[0].fail());
    layout.size.width = 900;
    await pass(REST);
    act(() => column.unread({ pageIndex: 0, width: 100, height: 100 }));
    await act(async () => paints[1].finish());
    expect(page(0)).toHaveTextContent("Error loading resource.");
    expect(column.now().said).toBe("unread");
  });

  it("paints no page that came while the column was hidden until it shows", async () => {
    const { doc, pages, page, canvases, scroll, finishAll } = await open(
      letters(6),
      { byHand: true },
    );
    let come = () => {};
    const { getPage } = doc.pdf;
    doc.pdf.getPage = (number) =>
      number === 4
        ? new Promise((resolve) => {
            come = () => resolve(getPage(number));
          })
        : getPage(number);
    // PDF.js gives a page that blends no canvas without a size.
    const { render } = pages[3];
    pages[3].render = (options) =>
      options.canvas.width
        ? render(options)
        : { promise: Promise.reject(new Error("size")), cancel() {} };
    await scroll(3 * 810, "wheel");
    await pass(REST);
    const { width, height } = layout.size;
    Object.assign(layout.size, { width: 0, height: 0 });
    await pass(32);
    await act(async () => come());
    await pass(32);
    Object.assign(layout.size, { width, height });
    await finishAll();
    expect(canvases(3)).toHaveLength(1);
    expect(page(3)).not.toHaveTextContent("Error loading resource.");
  });

  it("tries a part that can't be painted once, and says nothing of it, as the page still shows", async () => {
    const { column, page, paints, canvases } = await open(letters(2), {
      byHand: true,
    });
    // Each paint in its turn, up to the first of a part, 7.6 times as large as the page.
    const isPart = ({ scale }: { scale: number }) => scale > 7;
    let done = 0;
    const finish = async () => {
      await pass(REST);
      for (; paints[done] && !isPart(paints[done]); done++) {
        await act(async () => paints[done].finish());
        await pass(REST);
      }
    };
    await finish();
    for (let step = 0; step < 5; step++) await act(async () => column.zoom(1));
    await finish();
    expect(paints).toHaveLength(done + 1);
    await act(async () => paints[done].fail());
    await pass(REST);
    expect(paints.slice(done + 1).filter(isPart)).toHaveLength(0);
    expect(canvases(0)).toHaveLength(1);
    expect(page(0)).not.toHaveTextContent("Error loading resource.");
  });

  it("says nothing of a page that still shows, as its next paint fails", async () => {
    const { paints, page, canvases, column } = await open(letters(1), {
      byHand: true,
    });
    await act(async () => paints[0].finish());
    layout.size.width = 900;
    await pass(REST);
    await act(async () => paints[1].fail());
    await pass(REST);
    expect(canvases(0)).toHaveLength(1);
    expect(page(0)).not.toHaveTextContent("Error loading resource.");
    expect(column.now().said).toBeUndefined();
  });

  it("takes the system's colors in forced colors, but for a page that is a picture", async () => {
    const matchMedia = vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        Object.assign(new EventTarget(), {
          matches: query === "(forced-colors: active)",
        }) as unknown as MediaQueryList,
    );
    onTestFinished(() => matchMedia.mockRestore());
    const { paints, scroll } = await open(letters(12));
    await pass(REST);
    expect(paints[0].pageColors).toEqual({
      background: "Canvas",
      foreground: "CanvasText",
    });
    // The ninth has no words here: once that is known, it is painted as it is.
    await scroll(8 * 810);
    await pass(REST);
    await pass(REST);
    const ninth = paints.filter(({ index }) => index === 8);
    expect(ninth.at(-1)!.pageColors).toBeUndefined();
  });

  it("starts again where the pages come back, as Strict Mode has them do", async () => {
    const pdf = fakePdf(letters(3));
    const column = pdfColumn(pdf.doc, pdf.pages[0] as never);
    render(
      <React.StrictMode>
        <div>
          <PdfPages
            doc={pdf.doc}
            column={column}
            headingLevel={3}
            held={false}
          />
        </div>
      </React.StrictMode>,
    );
    await pass(REST);
    expect(column.now().ready).toBe(true);
    expect(document.querySelectorAll("canvas")).toHaveLength(2);
    expect(document.body).toHaveTextContent("Link on 3");
  });

  it("stops as the pages go, and gives back every one", async () => {
    const { view, paints, cleaned } = await open(letters(5), { byHand: true });
    await act(async () => paints[0].finish());
    await pass(REST);
    const { canvas } = paints[0];
    view.unmount();
    await pass(REST);
    expect(paints).toHaveLength(2);
    expect(paints[1].isCancelled).toBe(true);
    expect(canvas.width).toBe(0);
    expect(cleaned).toEqual(expect.arrayContaining([0, 1]));
  });
});

describe("a page that doesn't come", () => {
  /** Longer than one page is waited for before the next has its turn. */
  const TURN = 5_100;
  /** Has a page come only once it is told to, its part of the file being late. */
  const late = (number: number) => {
    let come = () => {};
    const wait = new Promise<void>((done) => (come = done));
    return {
      come: () => act(async () => come()),
      on: ({ doc }: ReturnType<typeof fakePdf>) => {
        const { getPage } = doc.pdf;
        doc.pdf.getPage = async (asked) => {
          if (asked === number) await wait;
          return getPage(asked);
        };
      },
    };
  };
  const link = (page: number) => screen.queryByText(`Link on ${page}`);

  it("is waited for no longer once it has gone from view", async () => {
    const { scroll, canvases } = await open(letters(12), {}, 200, late(6).on);
    await scroll(5 * 810, "wheel");
    await pass(REST);
    expect(canvases(5)).toHaveLength(0);
    await scroll(9 * 810, "wheel");
    await pass(REST);
    expect(canvases(9)).toHaveLength(1);
  });

  it("keeps the words of no page in view waiting, as one read ahead", async () => {
    const { scroll } = await open(letters(12), {}, 200, late(6).on);
    await pass(REST);
    await scroll(9 * 810, "wheel");
    await pass(REST);
    expect(link(10)).toBeInTheDocument();
  });

  it("lets the others have their turn, painted and read, and is shown once it comes", async () => {
    const page = late(2);
    const sizes = [[600, 200], [600, 200], [600, 200], ...letters(5)] as const;
    const { canvases, asked, column } = await open(sizes, {}, 200, page.on);
    await pass(REST);
    // The third is in view too, under the second.
    expect([0, 1, 2].map((index) => canvases(index).length)).toEqual([1, 0, 0]);
    await pass(TURN);
    expect([0, 1, 2].map((index) => canvases(index).length)).toEqual([1, 0, 1]);
    await pass(TURN);
    for (const index of [3, 4, 5, 6, 7]) expect(link(index)).toBeVisible();
    // It is late, and not lost.
    expect(column.now().said).toBeUndefined();
    await page.come();
    await pass(REST);
    expect(canvases(1)).toHaveLength(1);
    expect(link(2)).toBeVisible();
    expect(asked.filter((index) => index === 1)).toHaveLength(1);
  });

  it("is said to be lost, once, until it comes", async () => {
    const second = late(6);
    const { column, scroll, page, canvases, isLost } = await open(
      letters(12),
      {},
      200,
      second.on,
    );
    await pass(REST);
    await scroll(5 * 810, "wheel");
    await pass(TURN);
    expect(page(5)).not.toHaveTextContent("Error loading resource.");
    isLost.mockReturnValue(true);
    act(() => column.lost());
    expect(page(5)).toHaveTextContent("Error loading resource.");
    expect(column.now().said).toBe("unread");
    // The others show, so nothing is said of them.
    expect(page(4)).not.toHaveTextContent("Error loading resource.");
    await second.come();
    await pass(REST);
    expect(canvases(5)).toHaveLength(1);
    expect(page(5)).not.toHaveTextContent("Error loading resource.");
    expect(column.now().said).toBeUndefined();
  });

  it("is said to be lost once it is late, where its part was lost already", async () => {
    const { column, page, isLost, scroll } = await open(
      letters(12),
      {},
      200,
      late(6).on,
    );
    isLost.mockReturnValue(true);
    await pass(REST);
    await scroll(5 * 810, "wheel");
    await pass(REST);
    expect(column.now().said).toBeUndefined();
    await pass(TURN);
    expect(page(5)).toHaveTextContent("Error loading resource.");
  });

  it("is said to be lost, and shows still, where only its words are", async () => {
    let come = () => {};
    const words = new Promise<void>((done) => (come = done));
    const { column, page, isLost, scroll } = await open(
      letters(12),
      {},
      200,
      ({ pages }) => Object.assign(pages[5], { words }),
    );
    await pass(REST);
    await scroll(5 * 810, "wheel");
    await pass(TURN);
    expect(column.now().said).toBeUndefined();
    isLost.mockReturnValue(true);
    act(() => column.lost());
    expect(column.now().said).toBe("unread");
    expect(page(5)).not.toHaveTextContent("Error loading resource.");
    await act(async () => come());
    expect(column.now().said).toBeUndefined();
  });

  it("has what is lost asked for again as other pages come into view", async () => {
    const { again, scroll } = await open(letters(12));
    await pass(REST);
    again.mockClear();
    await scroll(100, "wheel");
    await pass(REST);
    expect(again).not.toHaveBeenCalled();
    await scroll(5 * 810, "wheel");
    await pass(REST);
    expect(again).toHaveBeenCalledTimes(1);
  });

  it("has no page read ahead while part of the file is lost", async () => {
    const { asked, isLost, scroll } = await open(letters(12), {}, 200, (pdf) =>
      pdf.isLost.mockReturnValue(true),
    );
    await pass(REST);
    // The next is near.
    expect(Math.max(...asked)).toBe(1);
    isLost.mockReturnValue(false);
    await scroll(10, "wheel");
    await pass(REST);
    expect(Math.max(...asked)).toBe(11);
  });

  it("shows the view, though the first page is the one that is lost", async () => {
    const { column, isLost, paints } = await open(letters(1), { byHand: true });
    isLost.mockReturnValue(true);
    expect(paints).toHaveLength(1);
    await pass(TURN);
    expect(column.now()).toMatchObject({ ready: true, said: "unread" });
  });
});

describe("the place", () => {
  it("holds as the pages zoom, in and out and back to fit", async () => {
    const { column, box, scroll } = await open(letters(10));
    await pass(REST);
    await scroll(3 * 810 + 400);
    // Halfway down the fourth.
    const down = () => {
      const page = document.getElementById("pdf-page-4")!;
      return (box.scrollTop + 50 - page.offsetTop) / page.offsetHeight;
    };
    expect(down()).toBeCloseTo(0.5, 2);
    for (const by of [1, 1, -1, 0] as const) {
      await act(async () => column.zoom(by));
      await pass();
      expect(column.now().top).toBe(3);
      expect(down()).toBeCloseTo(0.5, 2);
    }
    expect(column.now().zoom).toBe(1);
  });

  it("holds as the column changes size, though a scroll is heard before the size is", async () => {
    const { column, box, scroll, under } = await open(letters(10));
    await pass(REST);
    await scroll(3 * 810 + 400);
    expect(under(3)).toBe(-400);
    // Safari moves the column to what is left of it, and says so before anything else.
    await act(async () => {
      layout.size.width = 300;
      fireEvent.scroll(box);
    });
    await pass();
    expect(column.now().top).toBe(3);
    expect(under(3)).toBe(-200);
    layout.size.width = 600;
    await pass();
    expect(under(3)).toBe(-400);
  });

  it("holds where it has been scrolled back to", async () => {
    const { box, scroll } = await open(letters(10));
    await pass(REST);
    await scroll(3 * 810 + 400);
    await scroll(0);
    layout.size.width = 300;
    await pass();
    expect(box.scrollTop).toBe(0);
  });

  it("holds as a page above it turns out to have another size", async () => {
    const sizes = [LETTER, [600, 300], LETTER, LETTER, LETTER] as const;
    const { box, column, scroll, under, asked, finishAll } = await open(sizes, {
      byHand: true,
    });
    await scroll(3 * 810 + 100);
    await pass(REST);
    expect(asked).not.toContain(1);
    expect(under(3)).toBe(-100);
    await finishAll();
    // The second is half a page shorter, so there is less above.
    expect(asked).toContain(1);
    expect(column.page(1).height).toBe(300);
    expect(box.scrollTop).toBe(3 * 810 + 100 - 500);
    expect(under(3)).toBe(-100);
  });

  it.each(["before", "after"])(
    "holds where someone scrolls to, though a page is read in the same frame, just %s",
    async (when) => {
      const sizes = [LETTER, [600, 300], ...letters(6)] as const;
      const { doc, pages, paints, box, under } = await open(sizes, {
        byHand: true,
      });
      let read = () => {};
      doc.pdf.getPage = (number) =>
        new Promise((resolve) => {
          read = () => resolve(pages[number - 1] as never);
        });
      // The second page is near, so it is read next, to be painted.
      await act(async () => paints[0].finish());
      await pass(REST);

      // A browser says it has scrolled in its next frame, before it tells of any size.
      const unheard = (event: Event) => event.stopPropagation();
      window.addEventListener("scroll", unheard, true);
      onTestFinished(() => window.removeEventListener("scroll", unheard, true));
      const scrolled = async () => {
        box.scrollTop += under(3) + 100;
      };
      if (when === "after") await act(scrolled);
      await act(async () => read());
      if (when === "before") await act(scrolled);
      expect(under(3)).toBe(-100);
      window.removeEventListener("scroll", unheard, true);
      fireEvent.scroll(box);
      await pass();
      expect(under(3)).toBe(-100);
    },
  );

  it.each(["before", "after"])(
    "holds where someone scrolls to in the same frame as a zoom, just %s",
    async (when) => {
      const { box, column, scroll, under } = await open(letters(10));
      await pass(REST);
      await scroll(3 * 810 + 400);
      const scrolled = async () => {
        box.scrollTop += under(6) + 100;
      };
      const unheard = (event: Event) => event.stopPropagation();
      window.addEventListener("scroll", unheard, true);
      onTestFinished(() => window.removeEventListener("scroll", unheard, true));
      if (when === "before") await act(scrolled);
      await act(async () => column.zoom(1));
      if (when === "after") await act(scrolled);
      const wide = when === "before" ? 1.5 : 1;
      expect(under(6)).toBeCloseTo(-100 * wide, -1);
      window.removeEventListener("scroll", unheard, true);
      fireEvent.scroll(box);
      await pass(REST);
      expect(under(6)).toBeCloseTo(-100 * wide, -1);
      expect(column.now().top).toBe(6);
    },
  );

  it("holds at the end, as the pages there turn out to be longer", async () => {
    const sizes = [...letters(6), [600, 1200], [600, 1000]] as const;
    const { box, column, scroll, finishAll } = await open(sizes, {
      byHand: true,
    });
    const was = box.scrollHeight;
    await scroll(was);
    await finishAll();
    expect(box.scrollHeight).toBe(was + 400 + 200);
    expect(box.scrollTop + box.clientHeight).toBe(box.scrollHeight);
    expect(column.now().top).toBe(7);
  });

  it.each(["zoomed", "let go"])(
    "holds as it is %s, though the pages were last read at the end",
    async (what) => {
      const sizes = [...letters(6), [600, 1200], [600, 1000]] as const;
      const { box, column, scroll, under, finishAll, hold } = await open(
        sizes,
        { byHand: true },
      );
      await scroll(box.scrollHeight);
      await finishAll();
      await scroll(3 * 810 + 400);
      if (what === "zoomed") await act(async () => column.zoom(1));
      else for (const held of [true, false]) hold(held);
      await pass();
      expect(under(3)).toBeCloseTo(what === "zoomed" ? -600 : -400, -1);
    },
  );

  it("is the end after the End key, though the pages have grown since it was pressed", async () => {
    const { box, column, scroll } = await open(letters(12));
    await pass(REST);
    const end = box.scrollHeight - box.clientHeight;
    fireEvent.keyDown(box, { key: "End" });
    await scroll(end - 1500);
    await pass(REST);
    expect(box.scrollTop).toBe(end);
    expect(column.now()).toMatchObject({ top: 11, said: 11 });
    // The key alone does that: not a wheel after it.
    await scroll(end - 3000, "wheel");
    fireEvent.keyDown(box, { key: "End" });
    await scroll(end - 1500, "wheel");
    await pass(REST);
    expect(box.scrollTop).toBe(end - 1500);
  });

  it.each([
    ["to where the end was", 39],
    ["to where it was", 1500],
  ])(
    "is the end after the End key, though the browser takes it back %s",
    async (_, short) => {
      const { box, scroll } = await open(letters(12));
      await pass(REST);
      const end = box.scrollHeight - box.clientHeight;
      fireEvent.keyDown(box, { key: "End" });
      await scroll(end - 1500);
      await pass(200);
      expect(box.scrollTop).toBe(end);
      await scroll(end - short);
      await pass(REST);
      expect(box.scrollTop).toBe(end);
      // No longer than the key's own scroll takes.
      await scroll(end - short);
      await pass(REST);
      expect(box.scrollTop).toBe(end - short);
    },
  );

  it("is the start after the Home key, though the browser stops short of it", async () => {
    const { box, scroll } = await open(letters(12));
    await scroll(4000);
    await pass(REST);
    fireEvent.keyDown(box, { key: "Home" });
    await scroll(49);
    await pass(REST);
    expect(box.scrollTop).toBe(0);
    // Pressed there, it holds nothing.
    fireEvent.keyDown(box, { key: "Home" });
    await scroll(300);
    await pass(REST);
    expect(box.scrollTop).toBe(300);
  });

  it.each([
    ["End", 11],
    ["Home", 0],
  ])(
    "is where the %s key goes, though the browser drops its scroll before it moves",
    async (key, page) => {
      const { box, column, scroll } = await open(letters(12));
      await scroll(4000);
      await pass(REST);
      fireEvent.keyDown(box, { key });
      fireEvent(box, new Event("scrollend"));
      await pass(REST);
      const end = box.scrollHeight - box.clientHeight;
      expect(box.scrollTop).toBe(key === "End" ? end : 0);
      expect(column.now()).toMatchObject({ top: page, said: page });
    },
  );

  it.each(["End", "Home"])(
    "stays where it is after the %s key where that moves a caret, or the end of a selection",
    async (key) => {
      const { box, scroll } = await open(letters(12));
      await scroll(4000);
      await pass(REST);
      // As with a caret in the page (F7): the browser scrolls nothing, and says nothing.
      fireEvent.keyDown(box, { key });
      await pass(REST);
      expect(box.scrollTop).toBe(4000);
      // With Shift, it can scroll to show where the selection now ends.
      fireEvent.keyDown(box, { key, shiftKey: true });
      await scroll(4040);
      fireEvent(box, new Event("scrollend"));
      await pass(REST);
      expect(box.scrollTop).toBe(4040);
    },
  );

  it("says where a key goes, though it is pressed as the scroll before it comes to rest", async () => {
    const { box, column, scroll } = await open(letters(12));
    await pass(REST);
    await scroll(4 * 810, "key");
    await pass(140);
    fireEvent.keyDown(box, { key: "PageDown" });
    await pass(20);
    expect(column.now().said).toBe(4);
    await scroll(5 * 810);
    await pass(REST);
    expect(column.now().said).toBe(5);
    // Nor for a wheel after a key that scrolls nothing.
    await scroll(6 * 810, "wheel");
    await pass(140);
    fireEvent.keyDown(box, { key: "PageDown" });
    fireEvent.wheel(box);
    await pass(20);
    await scroll(7 * 810);
    await pass(REST);
    expect(column.now().said).toBeUndefined();
  });

  /** The End key, twice: the second scrolls nothing. */
  const toEnd = async (box: HTMLElement) => {
    await pass(REST);
    const end = box.scrollHeight - box.clientHeight;
    for (let press = 0; press < 2; press++) {
      fireEvent.keyDown(box, { key: "End" });
      await act(async () => {
        box.scrollTop = end;
      });
      await pass(REST);
    }
    expect(box.scrollTop).toBe(end);
    return end;
  };

  it("is where a link leads, though End was pressed at the end", async () => {
    const { box } = await open(letters(8));
    await toEnd(box);
    const link = screen.getByText("Link on 8");
    fireEvent.keyDown(link, { key: "Enter" });
    fireEvent.click(link);
    await pass(REST);
    expect(box.scrollTop).toBe(2 * 810);
  });

  it("is where Tab takes it, though End was pressed at the end", async () => {
    const { box } = await open(letters(8));
    const end = await toEnd(box);
    fireEvent.keyDown(box, { key: "Tab", shiftKey: true });
    await act(async () => {
      box.scrollTop = end - 250;
    });
    await pass(REST);
    expect(box.scrollTop).toBe(end - 250);
  });

  it("is where a link leads as the End key's scroll goes on", async () => {
    const { box } = await open(letters(8));
    await pass(REST);
    fireEvent.keyDown(box, { key: "End" });
    await act(async () => {
      box.scrollTop = 810;
    });
    fireEvent.click(screen.getByText("Link on 2"));
    await pass(REST);
    expect(box.scrollTop).toBe(2 * 810);
  });

  it.each([
    ["its seek bar", "turnTo"],
    ["a link", "goTo"],
  ] as const)(
    "is the page %s sends it to, though a scroll begun before goes on from there",
    async (_, go) => {
      const { column, box, scroll } = await open(letters(10));
      await pass(REST);
      const there = 6 * 810;
      await scroll(4000, "key");
      await act(async () => column[go](6));
      // What is left of it, a frame at a time, and some the browser has yet to tell of.
      for (const left of [188, 115, 41]) {
        await scroll(there - left);
        expect(box.scrollTop).toBe(there);
        expect(column.now().top).toBe(6);
        await pass(16);
      }
      const untold = (event: Event) => event.stopPropagation();
      document.addEventListener("scroll", untold, true);
      await scroll(there - 300);
      document.removeEventListener("scroll", untold, true);
      // A page read meanwhile doesn't take that for where someone has scrolled it.
      await act(async () => column.sized());
      await pass(REST);
      expect(box.scrollTop).toBe(there);

      // Whoever scrolls it then has it, by any means once it rests.
      for (const by of ["wheel", "key"] as const) {
        await act(async () => column[go](6));
        await scroll(3 * 810, by);
        expect(column.now().top).toBe(3);
        await pass(REST);
        expect(box.scrollTop).toBe(3 * 810);
      }
      // Sent where it is, too, which scrolls nothing.
      for (let times = 0; times < 2; times++) {
        await act(async () => column[go](6));
        await pass(REST);
      }
      await scroll(2 * 810);
      await pass(REST);
      expect(box.scrollTop).toBe(2 * 810);
      expect(column.now().top).toBe(2);
    },
  );

  it("is not the end once it is zoomed, though End was pressed as it showed whole", async () => {
    layout.size.height = 1000;
    const { box, column } = await open(letters(1));
    await pass(REST);
    fireEvent.keyDown(box, { key: "End" });
    await act(async () => column.zoom(1));
    await pass(REST);
    expect(box.scrollTop).toBe(0);
  });

  it("goes to a page, and takes focus there", async () => {
    const { column, under } = await open(letters(10));
    await pass(REST);
    await act(async () => column.goTo(6));
    await pass();
    expect(under(6)).toBe(0);
    expect(document.activeElement).toBe(
      screen.getByRole("group", { name: "7 / 10" }),
    );
    await act(async () => column.goTo(99));
    expect(column.now().top).toBe(6);
  });

  it("is the last page at the end, though it never reaches the top", async () => {
    const short = [LETTER, LETTER, [600, 100], [600, 100]] as const;
    const { column, box, scroll } = await open(short);
    await pass(REST);
    await scroll(box.scrollHeight);
    expect(column.now().top).toBe(3);
    await scroll(box.scrollHeight - box.clientHeight - 200);
    expect(column.now().top).toBeLessThan(3);
  });
});

describe("sent to a page by its seek bar", () => {
  it("has it at its top, and leaves focus where it was", async () => {
    const { column, under } = await open(letters(10));
    await pass(REST);
    await act(async () => column.turnTo(6));
    await pass(REST);
    expect(under(6)).toBe(0);
    expect(column.now().top).toBe(6);
    expect(column.now().said).toBeUndefined();
    expect(document.body).toHaveFocus();
    await act(async () => column.turnTo(99));
    expect(column.now().top).toBe(6);
  });

  it("is on each of the last, though they share its end, until it is scrolled", async () => {
    const short = [LETTER, LETTER, [600, 100], [600, 100]] as const;
    const { column, box, scroll } = await open(short);
    await pass(REST);
    const end = box.scrollHeight - box.clientHeight;
    for (const index of [2, 3, 2]) {
      await act(async () => column.turnTo(index));
      await pass(REST);
      expect(box.scrollTop).toBe(end);
      expect(column.now().top).toBe(index);
    }
    // Of another size, it is on that one still.
    layout.size.width = 700;
    await pass(REST);
    expect(column.now().top).toBe(2);
    await scroll(end - 300, "wheel");
    expect(column.now().top).toBe(1);
    await scroll(box.scrollHeight, "wheel");
    expect(column.now().top).toBe(3);
  });

  it("says the page only where that is asked, once it rests there", async () => {
    const { column } = await open(letters(10));
    await pass(REST);
    for (const index of [1, 2]) {
      await act(async () => column.turnTo(index, true));
      await pass(60);
      expect(column.now().said).toBeUndefined();
    }
    await pass(REST);
    expect(column.now().said).toBe(2);
    await act(async () => column.turnTo(5));
    await pass(REST);
    expect(column.now()).toMatchObject({ top: 5, said: undefined });
  });

  it("scrolls by a wheel over the bar, and leaves the web page's scroll and zoom to the browser", async () => {
    const { column, box } = await open(letters(3));
    await pass(REST);
    const wheel = async (deltaY: number, held = {}) => {
      const event = new WheelEvent("wheel", {
        deltaY,
        cancelable: true,
        ...held,
      });
      await act(async () => column.wheel(event));
      return [box.scrollTop, event.defaultPrevented];
    };
    expect(await wheel(-100)).toEqual([0, false]);
    expect(await wheel(300)).toEqual([300, true]);
    expect(await wheel(300, { ctrlKey: true })).toEqual([300, false]);
    expect(await wheel(9000)).toEqual([box.scrollHeight - 500, true]);
    expect(await wheel(100)).toEqual([box.scrollHeight - 500, false]);
  });
});

describe("a page's small picture", () => {
  const drawImage = vi.fn();
  beforeEach(() => {
    drawImage.mockReset();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({ drawImage } as never);
    onTestFinished(() => getContext.mockRestore());
  });
  /** Asked for as the bar does, `wide` pixels across, and given up by `stop`. */
  const ask = (
    column: ReturnType<typeof pdfColumn>,
    index: number,
    wide = 100,
  ) => {
    const given = new AbortController();
    const got: { canvas?: HTMLCanvasElement; failed?: boolean } = {};
    column.picture(index, wide, given.signal).then(
      (canvas) => (got.canvas = canvas),
      () => (got.failed = true),
    );
    return { got, stop: () => given.abort() };
  };

  it("is the one its page has, made small, and that again", async () => {
    const { column, canvases, paints } = await open(letters(10));
    await pass(REST);
    const painted = paints.length;
    const { got } = ask(column, 0);
    await pass();
    expect(got.canvas).toMatchObject({ width: 100, height: 133 });
    expect(drawImage.mock.calls).toEqual([[canvases(0)[0], 0, 0, 100, 133]]);
    const again = ask(column, 0, 90);
    await pass();
    expect(again.got.canvas).toBe(got.canvas);
    // Larger, it is made again.
    const larger = ask(column, 0, 200);
    await pass();
    expect(larger.got.canvas).toMatchObject({ width: 200, height: 267 });
    expect(got.canvas!.width).toBe(0);
    expect(paints).toHaveLength(painted);
  });

  it("is painted for a page that has none, once it is looked at for a moment, and let go of", async () => {
    const { column, paints, cleaned } = await open([...letters(9), [800, 400]]);
    await pass(REST);
    const painted = paints.length;
    const passed = ask(column, 5);
    await pass(40);
    passed.stop();
    const { got } = ask(column, 9);
    await pass(REST);
    expect(passed.got.failed).toBe(true);
    expect(paints.slice(painted)).toMatchObject([{ index: 9, scale: 0.125 }]);
    expect(got.canvas).toBe(paints[painted].canvas);
    expect(got.canvas).toMatchObject({ width: 100, height: 50 });
    expect(cleaned).toContain(9);
  });

  it("waits for the pages in view, and while others fly by", async () => {
    const { column, paints, scroll, indexes } = await open(letters(20), {
      byHand: true,
    });
    const first = ask(column, 15);
    await pass(REST);
    expect(indexes()).toEqual([0]);
    await act(async () => paints[0].finish());
    expect(indexes()).toContain(15);
    await act(async () => paints[indexes().indexOf(15)].finish());
    expect(first.got.canvas!.width).toBe(100);

    const { got } = ask(column, 18);
    for (let page = 1; page < 6; page++) {
      await scroll(page * 810);
      await pass(32);
    }
    expect(indexes()).not.toContain(18);
    // The sixth is at the top, the foot of the fifth over it: each is before it.
    for (const index of [5, 4]) {
      await pass(REST);
      expect(indexes()).not.toContain(18);
      expect(indexes().at(-1)).toBe(index);
      await act(async () => paints.at(-1)!.finish());
    }
    await act(async () => paints[indexes().indexOf(18)].finish());
    expect(got.canvas!.width).toBe(100);
  });

  it("is kept for the pages looked at last, and none once the column goes", async () => {
    const { column, view } = await open(letters(40));
    await pass(REST);
    const all: ReturnType<typeof ask>["got"][] = [];
    for (let index = 10; index < 36; index++) {
      all.push(ask(column, index).got);
      await pass(100);
    }
    const widths = () => all.map(({ canvas }) => canvas!.width);
    expect(widths()).toEqual([0, 0, ...Array(24).fill(100)]);
    view.unmount();
    expect(widths()).toEqual(Array(26).fill(0));
  });

  it("is none where the page can't be painted", async () => {
    const { column, paints } = await open(letters(20), { byHand: true });
    await act(async () => paints[0].finish());
    const { got } = ask(column, 15);
    await pass(REST);
    await act(async () => paints.find(({ index }) => index === 15)!.fail());
    await pass();
    expect(got).toEqual({ failed: true });
    // Nor is it said, as it is not what is read.
    expect(column.now().said).toBeUndefined();
  });
});

describe("what it says", () => {
  it("is the page a key has gone to, once it rests there", async () => {
    const { column, scroll } = await open(letters(10));
    await pass(REST);
    // Down the page it is on: it is on no other.
    await scroll(200, "key");
    await pass(REST);
    expect(column.now().said).toBeUndefined();
    await scroll(810, "key");
    await pass(60);
    await scroll(1620, "key");
    await pass(60);
    expect(column.now().said).toBeUndefined();
    await pass(REST);
    expect(column.now().said).toBe(2);
    // Within the page, a key says nothing more.
    const heard = vi.fn();
    onTestFinished(column.subscribe(heard));
    await scroll(1700, "key");
    await pass(REST);
    expect(heard).not.toHaveBeenCalled();
  });

  it("is where a key has gone, though the browser has yet to tell of the last of its scroll", async () => {
    const { box, column, scroll } = await open(letters(12));
    await pass(REST);
    const end = box.scrollHeight - box.clientHeight;
    const heard: unknown[] = [];
    onTestFinished(column.subscribe(() => heard.push(column.now().said)));
    await scroll(end - 1500, "key");
    // Safari, short of time: it is there, and tells of it only once the column is at rest.
    const untold = (event: Event) => event.stopPropagation();
    document.addEventListener("scroll", untold, true);
    await scroll(end);
    await pass(REST);
    document.removeEventListener("scroll", untold, true);
    expect(column.now()).toMatchObject({ top: 11, said: 11 });
    fireEvent.scroll(box);
    await pass(REST);
    expect(column.now().said).toBe(11);
    expect(heard).not.toContain(9);
  });

  it("is where a key's scroll ends, though it waits on its way", async () => {
    const { column, scroll } = await open(letters(10));
    await pass(REST);
    await scroll(300, "key");
    await pass(400);
    await scroll(810);
    await pass(REST);
    expect(column.now().said).toBe(1);
    // What comes a second later is no part of it.
    await pass(1000);
    await scroll(1620);
    await pass(REST);
    expect(column.now().said).toBeUndefined();
  });

  it("is nothing for what Tab goes to, right after a key", async () => {
    const { box, column, scroll } = await open(letters(10));
    await pass(REST);
    await scroll(810, "key");
    await pass(REST);
    fireEvent.keyDown(box, { key: "Tab" });
    await scroll(1620);
    await pass(REST);
    expect(column.now().said).toBeUndefined();
  });

  it("is a picture that can't be read, once, however many there are", async () => {
    const { column, scroll, page } = await open(letters(10));
    await pass(REST);
    act(() => column.unread({ pageIndex: 0, width: 100, height: 100 }));
    expect(column.now().said).toBe("unread");
    await scroll(810, "key");
    await pass(REST);
    act(() => column.unread({ pageIndex: 1, width: 100, height: 100 }));
    expect(column.now().said).toBe(1);
    expect(page(1)).toHaveTextContent("Error loading resource.");
  });

  it("is nothing for a wheel or a finger, even after a key", async () => {
    const { column, scroll } = await open(letters(10));
    await pass(REST);
    await scroll(810, "wheel");
    await pass(REST);
    expect(column.now().said).toBeUndefined();
    await scroll(1620, "key");
    await scroll(4000, "wheel");
    await pass(REST);
    expect(column.now().said).toBeUndefined();
  });
});

describe("links", () => {
  const link = (page: number) => screen.getByText(`Link on ${page}`);

  it("are Tab stops on the pages in view alone", async () => {
    const { scroll } = await open(letters(8));
    await pass(REST);
    expect([1, 2, 3].map((page) => link(page).tabIndex)).toEqual([0, -1, -1]);
    await scroll(810 + 400);
    await pass(REST);
    // The end of the second page and the start of the third.
    expect([1, 2, 3, 4].map((page) => link(page).tabIndex)).toEqual([
      -1, 0, 0, -1,
    ]);
  });

  it("stay so while focus is on one, and follow the view once it leaves", async () => {
    const { scroll } = await open(letters(8));
    await pass(REST);
    act(() => link(1).focus());
    await pass(32);
    await scroll(3 * 810);
    await pass(REST);
    expect([1, 4].map((page) => link(page).tabIndex)).toEqual([0, -1]);
    act(() => link(1).blur());
    await pass(32);
    expect([1, 4].map((page) => link(page).tabIndex)).toEqual([-1, 0]);
  });

  it("stay under the pointer as a press focuses them", async () => {
    const { box, scroll } = await open(letters(8));
    await pass(REST);
    await scroll(810);
    await pass(REST);
    // Its top lies 20 down, where the controls reach 50, and no ring shows.
    vi.spyOn(link(2), "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 20, 80, 16),
    );
    vi.spyOn(link(2), "matches").mockImplementation((what) => what === "a");
    fireEvent.pointerDown(link(2));
    act(() => link(2).focus());
    await pass(32);
    expect(box.scrollTop).toBe(810);
  });

  it("come clear of the controls as they take focus (WCAG 2.4.11)", async () => {
    const { box, scroll } = await open(letters(8));
    await pass(REST);
    await scroll(810);
    await pass(REST);
    const at = (top: number, bottom: number) =>
      vi
        .spyOn(link(2), "getBoundingClientRect")
        .mockReturnValue(new DOMRect(0, top, 80, bottom - top));
    // Its top lies 20 down, where the controls reach 50.
    at(20, 36);
    act(() => link(2).focus());
    await pass(32);
    expect(box.scrollTop).toBe(810 - 30);
    // And one cut off by the foot.
    act(() => link(2).blur());
    await pass(32);
    at(490, 506);
    act(() => link(2).focus());
    await pass(32);
    expect(box.scrollTop).toBe(810 - 30 + 6);
  });
});

describe("words", () => {
  it("come once their page shows, then for the rest, the nearest first", async () => {
    const { paints, box } = await open(letters(4), { byHand: true });
    expect(box).not.toHaveTextContent("Link on");
    await act(async () => paints[0].finish());
    await pass(16);
    expect(box).toHaveTextContent("Link on 1");
    expect(box).not.toHaveTextContent("Link on 2");
    await act(async () => paints[1].finish());
    await pass(REST);
    await pass(REST);
    expect(box).toHaveTextContent(/Link on 1.*Link on 2.*Link on 3.*Link on 4/);
  });

  it("are so many elements at once, those far from view let go but for one in use", async () => {
    const { scroll, box } = await open(letters(20), {}, 12);
    const words = () => screen.getAllByText(/^Link on/).length;
    await pass(20 * 100);
    expect(words()).toBe(12);
    act(() => screen.getByText("Link on 1").focus());
    await pass(16);
    await scroll(box.scrollHeight);
    await pass(REST * 4);
    expect(words()).toBe(12);
    expect(box).toHaveTextContent("Link on 20");
    expect(screen.getByText("Link on 1")).toHaveFocus();
    expect(screen.queryByText("Link on 2")).toBeNull();
  });

  it("are of the pages nearest view, as it moves, whether they have come before or not", async () => {
    const { scroll } = await open(letters(20), {}, 7);
    const words = () =>
      screen
        .getAllByText(/^Link on/)
        .map((link) => Number(link.textContent!.slice(8)));
    await pass(20 * REST);
    expect(words()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    // The tenth in view, and one near it each way: two more on each side.
    await scroll(9 * 810 + 100);
    await pass(20 * REST);
    expect(words()).toEqual([7, 8, 9, 10, 11, 12, 13]);
    await scroll(0);
    await pass(20 * REST);
    expect(words()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("are of fewer pages where one has many, and of each near view however many it has", async () => {
    const { scroll } = await open(letters(8), {}, 12, ({ pages }) =>
      [1, 9, 1, 3, 9].forEach((elements, at) =>
        Object.assign(pages[at], { elements }),
      ),
    );
    const words = () =>
      screen.getAllByText(/^Link on/).map((link) => link.textContent!.slice(8));
    await pass(8 * REST);
    // 1, 9 and 1, and 3 more, as they were not yet 12.
    expect(words()).toEqual(["1", "2", "3", "4"]);
    await scroll(4 * 810);
    await pass(8 * REST);
    // The fifth is in view, and the fourth and the sixth near it: 13 by themselves.
    expect(words()).toEqual(["4", "5", "6"]);
  });

  // A table of thousands of cells, say, which holds a browser as it is made.
  it("of a page with as many as there may be are made once, as the pages after it are turned", async () => {
    let made = 0;
    const { scroll } = await open(letters(30), {}, 12, ({ pages }) =>
      Object.defineProperty(pages[4], "elements", {
        get: () => (made++, 12),
      }),
    );
    await pass(20 * REST);
    for (let page = 6; page < 16; page++) {
      await scroll(page * 810);
      await pass(4 * REST);
    }
    expect(made).toBe(1);
    // Let go by now, as there are 12 nearer.
    expect(screen.queryByText("Link on 5")).toBeNull();
    expect(screen.getAllByText(/^Link on/)).toHaveLength(12);
  });
});

describe("held", () => {
  it("is the first page whole, and where it was once it is let go", async () => {
    const { column, scroll, hold, under, box } = await open(letters(6));
    await pass(REST);
    await act(async () => column.zoom(1));
    await pass(REST);
    await scroll(2 * 1210 + 300);
    await pass(REST);
    hold(true);
    await pass(REST);
    expect(box.scrollTop).toBe(0);
    // 500 down, less the room over it and under it: 440 of the 800 its width makes it.
    expect(column.now()).toMatchObject({ top: 0, zoom: 0.55 });
    hold(false);
    await pass(REST);
    expect(column.now().zoom).toBe(1.5);
    expect(under(2)).toBe(-300);
  });

  it("is where it was once it is let go, though Cmd and Down were pressed as it was held", async () => {
    const { box, scroll, hold, under } = await open(letters(6));
    await pass(REST);
    await scroll(2 * 810 + 300);
    await pass(REST);
    hold(true);
    await pass(REST);
    fireEvent.keyDown(box, { key: "ArrowDown", metaKey: true });
    hold(false);
    fireEvent.scroll(box);
    await pass(REST);
    expect(under(2)).toBe(-300);
  });

  it("is its first page, though it is held as the End key's scroll goes on", async () => {
    const { box, scroll, hold } = await open(letters(6));
    await pass(REST);
    fireEvent.keyDown(box, { key: "End" });
    await scroll(810);
    hold(true);
    await pass(REST);
    expect(box.scrollTop).toBe(0);
  });

  it("is as large as the room inside its box's own, at once as that changes", async () => {
    layout.restore();
    layout = stubColumn({ side: 100 });
    const { column, hold, box } = await open(letters(2));
    // Held, it lies in the middle of that room (`PdfView`).
    box.style.display = "grid";
    hold(true);
    await pass(REST);
    // 400 across, so 533 down: 440 of them.
    expect(column.now().zoom).toBe(0.825);
    layout.size.height = 510;
    act(() => layout.settle());
    expect(column.now().zoom).toBe(0.843);
  });
});
