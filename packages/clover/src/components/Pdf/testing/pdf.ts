import { vi } from "vitest";

import type { OpenPdf } from "../engine";

/*
 * Test helpers: a PDF and a column for its pages, which jsdom can neither open nor lay out.
 */

interface Paint {
  /** Its page, from 0. */
  index: number;
  canvas: HTMLCanvasElement;
  scale: number;
  pageColors?: object;
  isCancelled: boolean;
  /** Where a test ends each paint itself (`byHand`). */
  finish: () => void;
  fail: () => void;
}

/** A PDF whose pages have these sizes, painted at once, or by hand: PDF.js's own shape. */
export function fakePdf(
  sizes: readonly (readonly [width: number, height: number])[],
  {
    byHand = false,
    labels = null,
    language,
  }: { byHand?: boolean; labels?: string[] | null; language?: string } = {},
) {
  /** Each paint asked for, each page asked for, and each that let go of what it held. */
  const paints: Paint[] = [];
  const asked: number[] = [];
  const cleaned: number[] = [];
  const close = vi.fn(async () => {});

  const pages = sizes.map(([width, height], index) => ({
    pageNumber: index + 1,
    getViewport: ({ scale }: { scale: number }) => ({
      width: width * scale,
      height: height * scale,
      scale,
    }),
    render({ canvas, viewport, pageColors }: any) {
      let finish = () => {};
      let stop: (error: Error) => void = () => {};
      const promise = new Promise<void>((resolve, reject) => {
        finish = resolve;
        stop = reject;
      });
      const paint: Paint = {
        index,
        canvas,
        scale: viewport.scale,
        pageColors,
        isCancelled: false,
        finish,
        fail: () => stop(new Error("It can't be painted.")),
      };
      paints.push(paint);
      if (!byHand) finish();
      const cancel = () => {
        paint.isCancelled = true;
        stop(new Error("Rendering cancelled."));
      };
      return { promise, cancel };
    },
    cleanup: () => cleaned.push(index) > 0,
  }));
  const pdf = {
    numPages: sizes.length,
    getPage: async (number: number) => {
      asked.push(number - 1);
      return pages[number - 1];
    },
    getPageLabels: async () => labels,
    getMetadata: async () => ({ info: { Language: language } }),
  };
  const again = vi.fn();
  const isLost = vi.fn(() => false);
  const doc = { pdf, id: "pdf", isLost, again, close } as unknown as OpenPdf;
  return { doc, pages, paints, asked, cleaned, isLost, again, close };
}

/** The room over the first page, under a page, and the column's own scroll padding. */
const OVER = 50;
const GAP = 10;

/**
 * A column `width` by `height`, its pages one under another at the sizes their styles say,
 * `side` in from its own sides. Another size is written to `size`; `settle` tells its
 * observers of any size that has changed, as a browser does before it paints.
 */
export function stubColumn({ width = 600, height = 500, side = 0 } = {}) {
  const size = { width, height };
  const at = new WeakMap<Element, { top: number; left: number }>();
  const is = (element: Element | null, name: string) =>
    Boolean(element?.classList.contains(`clover-pdf-${name}`));
  const isColumn = (element: Element) => is(element.firstElementChild, "pages");
  const across = (pages: Element) =>
    ((size.width - 2 * side) * parseFloat((pages as HTMLElement).style.width)) /
    100;
  const down = (page: Element) => {
    if ((page as HTMLElement).style.display === "none") return 0;
    const paper = page.firstElementChild as HTMLElement;
    const [wide, tall] = paper.style.aspectRatio.split("/").map(Number);
    return (across(page.parentElement!) * tall) / wide;
  };
  /** What a page that is held lies in the middle of: the column is a grid then. */
  const spare = (page: Element) => {
    const { display } = page.parentElement!.parentElement!.style;
    return display === "grid"
      ? Math.max(0, size.height - OVER - GAP - down(page)) / 2
      : 0;
  };
  const topOf = (page: Element): number => {
    const above = page.previousElementSibling;
    return above ? topOf(above) + down(above) + GAP : OVER + spare(page);
  };
  const tall = (pages: Element) =>
    pages.lastElementChild
      ? topOf(pages.lastElementChild) + down(pages.lastElementChild) - OVER
      : 0;

  /** What an element of the column's measures; jsdom's own answer, 0, for any other. */
  const measures: Record<string, (element: Element) => number | undefined> = {
    clientWidth: (element) => (isColumn(element) ? size.width : undefined),
    clientHeight: (element) => (isColumn(element) ? size.height : undefined),
    scrollWidth: (element) =>
      isColumn(element)
        ? Math.max(size.width, across(element.firstElementChild!))
        : undefined,
    scrollHeight: (element) =>
      isColumn(element)
        ? Math.max(size.height, OVER + tall(element.firstElementChild!))
        : undefined,
    offsetWidth: (element) =>
      is(element, "pages") ? across(element) : undefined,
    offsetHeight: (element) =>
      is(element, "page")
        ? down(element)
        : is(element, "pages")
          ? tall(element)
          : undefined,
    offsetTop: (element) => (is(element, "page") ? topOf(element) : undefined),
  };
  const undo: (() => void)[] = [];
  const define = (name: string, property: PropertyDescriptor) => {
    const owner =
      name in Element.prototype ? Element.prototype : HTMLElement.prototype;
    const was = Object.getOwnPropertyDescriptor(owner, name)!;
    Object.defineProperty(owner, name, { configurable: true, ...property });
    undo.push(() => Object.defineProperty(owner, name, was));
  };
  for (const [name, measure] of Object.entries(measures))
    define(name, {
      get() {
        return Math.round(measure(this) ?? 0);
      },
    });
  // A scroll stops at its ends, and is heard after it has moved.
  for (const [name, side, whole, seen] of [
    ["scrollTop", "top", "scrollHeight", "clientHeight"],
    ["scrollLeft", "left", "scrollWidth", "clientWidth"],
  ] as const)
    define(name, {
      get(this: Element) {
        return Math.min(at.get(this)?.[side] ?? 0, this[whole] - this[seen]);
      },
      set(this: Element, value: number) {
        const to = Math.max(0, Math.min(value, this[whole] - this[seen]));
        if (to === this[name]) return;
        at.set(this, { top: 0, left: 0, ...at.get(this), [side]: to });
        queueMicrotask(() => this.dispatchEvent(new Event("scroll")));
      },
    });

  const rects = vi
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      if (isColumn(this)) return new DOMRect(0, 0, size.width, size.height);
      const page = this.closest(".clover-pdf-page");
      if (!page) return new DOMRect();
      const column = page.parentElement!.parentElement!;
      return new DOMRect(
        -column.scrollLeft,
        topOf(page) - column.scrollTop,
        across(page.parentElement!),
        down(page),
      );
    });
  const { getComputedStyle } = window;
  const styles = vi
    .spyOn(window, "getComputedStyle")
    .mockImplementation((element, pseudo) => {
      const own: Record<string, unknown> = is(element, "pages")
        ? { width: `${across(element)}px` }
        : isColumn(element)
          ? {
              paddingTop: `${OVER}px`,
              paddingBottom: `${GAP}px`,
              paddingLeft: `${side}px`,
              paddingRight: `${side}px`,
              scrollPaddingTop: `${OVER}px`,
              scrollPaddingBottom: "auto",
            }
          : {};
      return new Proxy(getComputedStyle(element, pseudo), {
        get(style, name) {
          const value = own[name as string] ?? Reflect.get(style, name, style);
          return typeof value === "function" ? value.bind(style) : value;
        },
      });
    });

  const observers = new Set<{
    callback: () => void;
    seen: Map<Element, string>;
  }>();
  const box = (element: Element) =>
    isColumn(element)
      ? `${size.width} ${size.height}`
      : `${across(element)} ${tall(element)}`;
  const { ResizeObserver } = globalThis;
  globalThis.ResizeObserver = class {
    readonly own;
    constructor(callback: () => void) {
      this.own = { callback, seen: new Map<Element, string>() };
      observers.add(this.own);
    }
    observe(element: Element) {
      this.own.seen.set(element, "");
    }
    unobserve() {}
    disconnect() {
      observers.delete(this.own);
    }
  } as never;

  return {
    size,
    settle() {
      for (const { callback, seen } of observers) {
        const changed = [...seen].filter(
          ([element, was]) =>
            (is(element, "pages") || isColumn(element)) && box(element) !== was,
        );
        for (const [element] of changed) seen.set(element, box(element));
        if (changed.length) callback();
      }
    },
    restore() {
      for (const put of undo) put();
      rects.mockRestore();
      styles.mockRestore();
      globalThis.ResizeObserver = ResizeObserver;
    },
  };
}
