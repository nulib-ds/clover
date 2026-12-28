import type { OpenPdf, PDFPageProxy, UnreadPicture } from "./engine";
import {
  type Area,
  discard,
  holds,
  paintPage,
  partInView,
  smaller,
  wholePage,
  widened,
} from "./paint";
import { pageAt, zoomed } from "./place";

/*
 * A PDF's pages in the column they scroll in, apart from React, which gives each its box
 * and its words (`PdfPages.tsx`): how wide they are, which are in view and which is at the
 * top, when each is read, painted and given its words, and the place kept as their boxes
 * change size. A page's box hears only of what changes on it, so a scroll renders no more
 * than the pages that come into view and go out of it.
 *
 * PDF.js has one worker, so there is one paint at a time and one reading beside it, each
 * chosen as the last one ends: what is in view first, then what is near, then the rest. One
 * that is long in coming, as its part of the file can be, lets the next have its turn, and
 * is done once it comes.
 */

/** What a page's box shows. */
export interface PageState {
  /** Its size in its own units, turned as the PDF turns it: the first page's until it is read. */
  width: number;
  height: number;
  /** The PDF turns it onto its side. */
  isTurned?: boolean;
  /** In view, or within a window of it. */
  isNear?: boolean;
  /** Tab stops at its links. */
  inView: boolean;
  /** PDF.js's page, where its words are to be in the tree. */
  words?: PDFPageProxy;
  /** Its words are in the tree (`true`), or it has none (`false`). */
  hasWords?: boolean;
  /** A picture on it that couldn't be read: of no size, where that isn't known. */
  unread?: { width: number; height: number };
}

/** What the view shows of the column: its controls, its status, how wide its pages are. */
export interface ColumnState {
  /** The page at the column's top. */
  top: number;
  /** How wide the pages are, 1 being as wide as the column. */
  zoom: number;
  /** As far out as they go: the first page whole. */
  least: number;
  /** The first page shows, or can't be painted. */
  ready: boolean;
  /** What to say: the page a key has moved the column to, or a picture that can't be read. */
  said?: number | "unread";
}

export interface PdfColumn {
  readonly count: number;
  now(): ColumnState;
  page(index: number): PageState;
  /** Told as the column's state changes or, given a page, as that page's does. */
  subscribe(listener: () => void, index?: number): () => void;
  /** Runs the pages in this box, whose first child wraps them, until what it returns is called. */
  attach(box: HTMLElement): () => void;
  /** Holds the first page alone, still, as a template does; let go, the place is as it was. */
  hold(held: boolean): void;
  /** Goes a step in (1) or out (-1), or back to as wide as the column (0). */
  zoom(by: 1 | 0 | -1): void;
  /** Brings a page to the column's top, and focus to it. */
  goTo(index: number): void;
  /**
   * Brings a page to the column's top, and leaves focus on what sent it there. The status then
   * says which it is, where that control doesn't (`says`; WCAG 4.1.3).
   */
  turnTo(index: number, says?: boolean): void;
  /** A wheel turned over what lies on the column scrolls it, as over its pages. */
  wheel(event: WheelEvent): void;
  /** A small picture of a page, `wide` pixels across. */
  picture(
    index: number,
    wide: number,
    signal: AbortSignal,
  ): Promise<HTMLCanvasElement>;
  /** A page's box has another size or, given none, every page's. */
  sized(index?: number): void;
  /** A page's words are in the tree, or it has none, and take so many elements. */
  worded(index: number, has: boolean, elements: number): void;
  /** A picture PDF.js gave up on. */
  unread(picture: UnreadPicture): void;
  /** Part of the file doesn't come, and what waits for it can't be shown until it does. */
  lost(): void;
}

/** How long the pages in view stay the same before one is painted, as a fling passes many. */
const PASSING = 80;
/** How long after the last of a scroll the column is at rest. */
const RESTING = 150;
/** How long after the last of a key's scroll there is no more of it to come. */
const KEYED = 1_000;
/** How often the column is put at its start or end, at the most, for one press of a key. */
const MOST_PUTS = 5;
/** How long the pages keep a width before they are painted again at it. */
const RESIZING = 200;
/** How long one page is waited for before the next has its turn. */
const PATIENCE = 5_000;
/** How many small pictures are kept, those looked at last. */
const SMALL_MOST = 24;
/**
 * How many elements the words in the tree take at most, the nearest pages' (D23). A page has one
 * for each line, mostly, but one for each word where a machine read a scan, five hundred or so in
 * a book, and its tags have their own: a table's page takes three times as many. Each takes a
 * browser 6 to 10 kB, and from 1 GB in all Safari stops for a second or more, twice a minute, to
 * look for memory. A phone of 2.5 GB keeps a tab with this many, in Android's Chrome.
 */
const ELEMENTS_MOST = 60_000;

/** The keys a browser scrolls by. */
const SCROLLS = /^(Arrow|Page|Home$|End$| $)/;

/** The first of some pages and the last. */
type Span = readonly [from: number, to: number];
const isIn = ([from, to]: Span, index: number) => index >= from && index <= to;
const pagesOf = ([from, to]: Span) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, by) => from + by);

/** `from` with what changed in it, or itself where nothing did. */
const changed = <T extends object>(from: T, to: Partial<T>): T =>
  (Object.keys(to) as (keyof T)[]).some((key) => from[key] !== to[key])
    ? { ...from, ...to }
    : from;

/** A length a computed style gives in pixels, or none where it gives a keyword. */
const px = (length: string) => parseFloat(length) || 0;

/** Whether something has held still for `wait`, and what to do once it has. */
function stillness(wait: number, then: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const stir = () => {
    stop();
    timer = setTimeout(() => {
      timer = undefined;
      then();
    }, wait);
  };
  return { is: () => timer === undefined, stir, stop };
}

/** The browser's idle time, or soon, where it doesn't say when that is (Safari). */
const idle = () =>
  new Promise<unknown>((resolve) =>
    typeof requestIdleCallback === "function"
      ? requestIdleCallback(resolve)
      : setTimeout(resolve, 50),
  );

/** What a page that couldn't be painted has in place of a picture's size, until it is. */
const UNPAINTED = { width: 0, height: 0 };

/** A page's picture, as it was painted: with no canvas, where it couldn't be. */
interface Picture {
  whole: Area;
  systemColors: boolean;
  /** The whole page, then the part of it in view, where that is painted apart. */
  canvases: HTMLCanvasElement[];
  part?: Area;
}

export function pdfColumn(
  { pdf, again, isLost }: Pick<OpenPdf, "pdf" | "again" | "isLost">,
  first: PDFPageProxy,
  elementsMost = ELEMENTS_MOST,
): PdfColumn {
  const count = pdf.numPages;
  const sizeOf = (page: PDFPageProxy) => {
    const { width, height } = page.getViewport({ scale: 1 });
    return { width, height, isTurned: page.rotate % 180 === 90 };
  };
  let now: ColumnState = { top: 0, zoom: 1, least: 1, ready: false };
  const pages = Array.from(
    { length: count },
    (): PageState => ({ ...sizeOf(first), inView: false }),
  );
  /** PDF.js's pages, those it has been asked for, and which of them are still to come. */
  const asked = new Map([[0, Promise.resolve(first)]]);
  const coming = new Set<number>();
  const pictures = new Map<number, Picture>();
  const listeners = new Map<number | undefined, Set<() => void>>();
  const forcedColors = matchMedia("(forced-colors: active)");

  let column: HTMLElement | undefined;
  /** What wraps the pages, the column's one child, and each page's box, in order. */
  let wrapper: HTMLElement;
  let boxes: ArrayLike<HTMLElement> = [];
  /** How wide they are, in CSS pixels. */
  let width = 0;
  let held = false;
  /** The zoom while it isn't held. */
  let zoom = 1;
  let inView: Span = [0, 0];
  let near: Span = [0, 0];
  /** The pages whose links Tab stops at. */
  let linked: Span = [0, -1];
  /** Where the column is: how far down which page, and how far across them. */
  let place = { index: 0, down: 0, across: 0.5 };
  /** Where it was as that was last noted or put there, and over how much, to tell a scroll by. */
  let put = { top: 0, left: 0, wide: 0, tall: 0 };
  /** That is the page it was sent to, though it may be too near the end to reach the top. */
  let isSent = false;
  /** It was sent there just now, and is yet to rest: nobody has scrolled it since. */
  let isSending = false;
  /** It was at its end as a page's size was last read. */
  let wasAtEnd = false;
  /** A key is what scrolls it. */
  let keyed = false;
  /** That key has yet to scroll it. */
  let pressed = false;
  /** Where a key takes it: to its end (1), to its start (-1), or to neither. */
  let bound: 1 | 0 | -1 = 0;
  /** How often it may still be put there. */
  let puts = 0;
  /** The page at its top when it last came to rest. */
  let rested = 0;
  let painting:
    | { index: number; stop: AbortController; part?: Area }
    | undefined;
  /** Paints that are long in coming, beside the one whose turn it is. */
  const late = new Map<number, AbortController>();
  let reading: { index: number } | undefined;
  /** Pages whose words are long in coming. */
  const unworded = new Set<number>();
  /** How many elements each page's words take. */
  const elements = new Map<number, number>();
  /** Pages' small pictures, the one looked at last at the end. */
  const small = new Map<number, HTMLCanvasElement>();
  /** Those of them that wait for the pages in view to be painted. */
  let waiting: (() => void)[] = [];
  /** Whether there are as many as there may be, those of the page `but` left out. */
  const isFull = (but?: number) =>
    [...elements].reduce(
      (sum, [index, some]) => (index === but ? sum : sum + some),
      0,
    ) >= elementsMost;

  const tell = (index?: number) =>
    listeners.get(index)?.forEach((listener) => listener());
  const show = (to: Partial<ColumnState>) => {
    const was = now;
    now = changed(was, to);
    if (now !== was) tell();
  };
  const change = (index: number, to: Partial<PageState>) => {
    const was = pages[index];
    pages[index] = changed(was, to);
    if (pages[index] !== was) tell(index);
  };

  const passing = stillness(PASSING, () => {
    // What was lost is asked for again as other pages come into view.
    again();
    work();
  });
  const resizing = stillness(RESIZING, () => work());
  const keying = stillness(KEYED, () => {
    if (!pressed) keyed = false;
  });
  const scrolling = stillness(RESTING, () => {
    // A browser short of time can have it further on than the last scroll it has told of.
    follow();
    isSending = false;
    // Safari and Firefox go to where the end was as the key was pressed. Safari, short of
    // time, also stops short of the start or the end, and takes the column back once it has
    // been put there: so it is looked at again.
    if (bound && puts && !(bound > 0 ? isAtEnd() : column!.scrollTop < 1)) {
      puts--;
      column!.scrollTop = bound > 0 ? column!.scrollHeight : 0;
      return scrolling.stir();
    }
    // Once for each page a key goes to, and never for a wheel or a finger (WCAG 4.1.3).
    if (now.top !== rested) show({ said: keyed ? now.top : undefined });
    rested = now.top;
    bound = 0;
    work();
  });

  /* Where the pages are. */

  /** The column is on the page, as it isn't in a tab that is closed. */
  const isLaidOut = () => Boolean(width && column?.clientHeight);
  const footOf = (index: number) =>
    boxes[index].offsetTop + boxes[index].offsetHeight;
  /** The page at the line under the controls, where the first page begins. */
  const pageAtTop = () =>
    pageAt(column!.scrollTop + boxes[0].offsetTop, count, footOf);
  const isAtEnd = () => {
    if (!isLaidOut()) return false;
    const { scrollTop, clientHeight, scrollHeight } = column!;
    return scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1;
  };
  const between = (from: number, to: number): Span => {
    const start = pageAt(from, count, footOf);
    let end = start;
    while (end + 1 < count && boxes[end + 1].offsetTop < to) end++;
    return [start, end];
  };

  const look = () => {
    if (!isLaidOut()) return;
    const { scrollTop, clientHeight } = column!;
    const reach = (by: number): Span =>
      held ? [0, 0] : between(scrollTop - by, scrollTop + clientHeight + by);
    const [from, to] = inView;
    inView = reach(0);
    const wereNear = pagesOf(near);
    near = reach(clientHeight);
    for (const index of [...wereNear, ...pagesOf(near)])
      change(index, { isNear: isIn(near, index) });
    if (from !== inView[0] || to !== inView[1]) passing.stir();

    // Tab goes from one link in view to the next and then out, so the links it stops at stay
    // the same while focus is on one, wherever that scrolls (WCAG 2.1.2, 2.4.3).
    if (!focusedLink()) {
      const were = pagesOf(linked);
      linked = inView;
      for (const index of [...were, ...pagesOf(linked)])
        change(index, { inView: isIn(linked, index) });
    }

    const kept = reach(2 * clientHeight);
    for (const index of pictures.keys())
      if (!isIn(kept, index)) giveBack(index);
      else if (!isIn(inView, index)) giveBackPart(index);

    // The last page, once there is no further to go, though it may never reach the top.
    if (held) show({ top: 0 });
    else if (isSent) show({ top: place.index });
    else show({ top: isAtEnd() ? count - 1 : pageAtTop() });
  };

  /** Its pages are the size they were when it was last put at its place. */
  const isAsPut = () =>
    wrapper.offsetWidth === put.wide && wrapper.offsetHeight === put.tall;

  /**
   * Notes the place anyone has scrolled it to. While its pages have other sizes, it is where
   * it was over the last ones, until it is put back over these: Safari moves it to what is
   * left of it, and says so first.
   */
  const note = () => {
    if (isSending || !isLaidOut() || held || !isAsPut()) return;
    const box = column!;
    const { scrollTop, scrollLeft, clientWidth, scrollWidth } = box;
    // Nor has anyone moved it where it is only as far as it now goes, being taller.
    const isMoved = (at: number, was: number, most: number) =>
      Math.abs(at - Math.min(was, most)) >= 1;
    if (
      !isMoved(scrollTop, put.top, box.scrollHeight - box.clientHeight) &&
      !isMoved(scrollLeft, put.left, scrollWidth - clientWidth)
    )
      return;
    const index = pageAtTop();
    const { offsetTop, offsetHeight } = boxes[index];
    place = {
      index,
      down: (scrollTop + boxes[0].offsetTop - offsetTop) / offsetHeight,
      across: (scrollLeft + clientWidth / 2) / scrollWidth,
    };
    put = { ...put, top: scrollTop, left: scrollLeft };
    isSent = false;
  };

  /**
   * Its place is where it has been scrolled to, if it has been. Sent to a page, it is that
   * page's until it rests: Chromium and Safari go on with a key's scroll from where it is put.
   */
  const follow = () => {
    if (!isLaidOut() || !isAsPut()) return;
    if (isSending) restore();
    else note();
    look();
  };
  const onScroll = () => {
    pressed = false;
    if (keyed) keying.stir();
    scrolling.stir();
    follow();
    work();
  };

  /** Puts the column back at its place, whatever its pages' sizes are now. */
  const restore = () => {
    if (!isLaidOut()) return;
    const to = { top: 0, left: 0 };
    if (!held) {
      const { offsetTop, offsetHeight } = boxes[place.index];
      to.top = offsetTop - boxes[0].offsetTop + place.down * offsetHeight;
      to.left = place.across * column!.scrollWidth - column!.clientWidth / 2;
    }
    // Written only where it moves, as iOS ends a scroll's momentum at any write.
    if (Math.abs(column!.scrollTop - to.top) >= 1) column!.scrollTop = to.top;
    if (Math.abs(column!.scrollLeft - to.left) >= 1)
      column!.scrollLeft = to.left;
    put = {
      top: column!.scrollTop,
      left: column!.scrollLeft,
      wide: wrapper.offsetWidth,
      tall: wrapper.offsetHeight,
    };
  };

  /** How far out the pages go, the first of them whole, in the room the column's padding leaves. */
  const measure = () => {
    if (!isLaidOut()) return;
    const { clientWidth, clientHeight } = column!;
    const { paddingTop, paddingBottom, paddingLeft, paddingRight } =
      getComputedStyle(column!);
    const wide = clientWidth - px(paddingLeft) - px(paddingRight);
    const tall = clientHeight - px(paddingTop) - px(paddingBottom);
    const whole = (tall * pages[0].width) / (wide * pages[0].height);
    const least = Math.min(1, Math.max(0.05, Math.floor(whole * 1000) / 1000));
    show({ least, zoom: held ? least : zoom });
  };

  /** The column has another size, or its pages do: with a zoom, or as one was read. */
  const onResize = () => {
    if (!column!.clientHeight) return;
    note();
    const is = parseFloat(getComputedStyle(wrapper).width);
    if (is !== width) {
      if (width) resizing.stir();
      width = is;
      // What a page's words are scaled by (`PdfPages.tsx`).
      wrapper.style.setProperty("--clover-pdf-width", String(width));
    }
    measure();
    restore();
    look();
    work();
  };

  /* What moves it: focus and keys. */

  const focusedLink = () => {
    const { activeElement } = document;
    return column?.contains(activeElement) && activeElement!.matches("a")
      ? activeElement!
      : undefined;
  };
  /**
   * Once focus has moved, and the browser has scrolled to it: the links Tab stops at are
   * those in view again, where it is on none, and a link is brought clear of the controls,
   * where the browser leaves it under them (WCAG 2.4.11).
   */
  const onFocus = () =>
    requestAnimationFrame(() => {
      look();
      const link = focusedLink();
      // Only for focus that shows: a press moves nothing under the pointer.
      if (!link?.matches(":focus-visible")) return;
      const { top, bottom } = link.getBoundingClientRect();
      const box = column!.getBoundingClientRect();
      const style = getComputedStyle(column!);
      const over = box.top + px(style.scrollPaddingTop) - Math.floor(top);
      const under =
        Math.ceil(bottom) - (box.bottom - px(style.scrollPaddingBottom));
      if (over > 0) column!.scrollTop -= over;
      else if (under > 0) column!.scrollTop += Math.min(under, -over);
    });
  const onKey = ({ key, metaKey, shiftKey, altKey }: KeyboardEvent) => {
    // Held, it scrolls by none, nor once it is let go for one pressed before.
    if (held) return;
    const { scrollTop, clientHeight, scrollHeight } = column!;
    if (SCROLLS.test(key)) {
      keyed = pressed = true;
      isSending = false;
      keying.stir();
    } else if (key === "Tab") dropKey();
    const isEnd = key === "End" || (metaKey && key === "ArrowDown");
    const isHome = key === "Home" || (metaKey && key === "ArrowUp");
    // Not there already: no scroll would come to rest, and be the last of it.
    if (isEnd && scrollTop + clientHeight < scrollHeight - 1) bound = 1;
    else bound = isHome && scrollTop >= 1 ? -1 : 0;
    // With Shift, it is the words selected that it takes further.
    if (shiftKey || altKey) bound = 0;
    puts = MOST_PUTS;
  };
  /** What moves it now is no key: a pointer, a link, or what shows it. */
  const dropKey = () => {
    keyed = isSending = false;
    bound = 0;
  };

  /* What is done for the pages. */

  /**
   * Changes what a page's box takes its size from. Where the column is now is noted first,
   * and `sized()` puts it back as the box takes that size, all before anyone can scroll it
   * again: a scroll made over one size and heard over another would be lost.
   */
  const changeSize = (index: number, to: Partial<PageState>) => {
    note();
    wasAtEnd = isAtEnd() && !isSent;
    change(index, to);
  };

  /** Reads a page, and gives its box its own size. */
  const read = async (index: number) => {
    let page = asked.get(index);
    if (!page) {
      page = pdf.getPage(index + 1);
      asked.set(index, page);
      coming.add(index);
      const came = () => void coming.delete(index);
      page.then(came, came);
    }
    changeSize(index, sizeOf(await page));
    return page;
  };

  const wholeOf = (index: number) => {
    const { clientWidth, clientHeight } = column!;
    const ratio = devicePixelRatio;
    return wholePage(pages[index], {
      wide: width * ratio,
      fit: clientWidth * ratio,
      view: clientWidth * clientHeight * ratio * ratio,
      count,
    });
  };
  /** In forced colors, all but a page known to be a picture alone (WCAG 1.4.3). */
  const inSystemColors = (index: number) =>
    forcedColors.matches && pages[index].hasWords !== false;
  const isUnpainted = (index: number) => {
    const picture = pictures.get(index);
    return (
      !late.has(index) &&
      (!picture ||
        picture.systemColors !== inSystemColors(index) ||
        (resizing.is() && picture.whole.wide !== wholeOf(index).wide))
    );
  };
  /** The part of a page in view, where its picture has fewer pixels than the screen shows. */
  const partOf = (index: number) => {
    const wide = width * devicePixelRatio;
    const picture = pictures.get(index);
    if (
      late.has(index) ||
      !picture?.canvases.length ||
      picture.whole.wide > 0.95 * wide
    )
      return undefined;
    const part = partInView(
      boxes[index].firstElementChild!.getBoundingClientRect(),
      column!.getBoundingClientRect(),
      wide,
    );
    return part && !holds(picture.part, part) ? widened(part) : undefined;
  };

  /**
   * The pages in view, from the one at the top: of the page above it, no more shows than a
   * strip under the controls, so what someone has gone to never waits for that.
   */
  const pagesInView = () =>
    pagesOf(inView).sort(
      (one, other) => Number(one < now.top) - Number(other < now.top),
    );

  const nextPaint = (): { index: number; part?: Area } | undefined => {
    if (now.ready && !passing.is()) return undefined;
    const here = pagesInView();
    const index = here.find(isUnpainted);
    if (index !== undefined) return { index };
    if (scrolling.is() && resizing.is())
      for (const index of here) {
        const part = partOf(index);
        if (part) return { index, part };
      }
    // What is below first, as a PDF is mostly read down.
    const next = [
      ...pagesOf([inView[1] + 1, near[1]]),
      ...pagesOf([near[0], inView[0] - 1]).reverse(),
    ].find(isUnpainted);
    return next === undefined ? undefined : { index: next };
  };

  const paint = async (index: number, part?: Area) => {
    const stop = new AbortController();
    const { signal } = stop;
    // Given up, it waits for its page no longer.
    const gone = new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason)),
    );
    gone.catch(() => {});
    const mine = (painting = { index, stop, part });
    const turn = setTimeout(() => {
      late.set(index, stop);
      painting = undefined;
      sayLost();
      work();
    }, PATIENCE);
    const systemColors = inSystemColors(index);
    const box = boxes[index].firstElementChild!.firstElementChild!;
    const had = pictures.get(index);
    let whole = wholeOf(index);
    let failed = false;
    try {
      const page = await Promise.race([read(index), gone]);
      // Nor is a page painted while the column is hidden, where it has no size.
      if (!isLaidOut()) stop.abort();
      if (signal.aborted) throw signal.reason;
      whole = wholeOf(index);
      const canvas = await paintPage(page, part ?? whole, {
        systemColors,
        // As it is painted, where nothing shows yet, but for colors PDF.js gives it at the end.
        shown: !had && !systemColors,
        place: (canvas) => (part ? box.append(canvas) : box.prepend(canvas)),
        signal,
      });
      if (part) {
        had!.canvases.splice(1).forEach(discard);
        had!.canvases.push(canvas);
        had!.part = part;
      } else {
        had?.canvases.forEach(discard);
        pictures.set(index, { whole, systemColors, canvases: [canvas] });
        if (pages[index].unread === UNPAINTED) {
          changeSize(index, { unread: undefined });
          unsay();
        }
      }
    } catch {
      failed = !signal.aborted;
    }
    clearTimeout(turn);
    if (painting === mine) painting = undefined;
    else late.delete(index);
    if (failed) {
      // Not tried again at this size, nor a part while it is the one in view.
      pictures.set(index, {
        canvases: [],
        ...had,
        whole,
        systemColors,
        part: part ?? had?.part,
      });
      // Nor said where an earlier picture of it still shows.
      if (!had?.canvases.length) say(index, pages[index].unread ?? UNPAINTED);
      // PDF.js would give the same end to the next.
      cleanUp(index);
    } else if (signal.aborted && !had) giveBack(index);
    if (!column) return;
    if (!signal.aborted) show({ ready: true });
    work();
  };

  /** A page in view waits for its picture, or a scroll is passing the pages by. */
  const isBusy = () => !passing.is() || pagesInView().some(isUnpainted);
  const picture: PdfColumn["picture"] = async (index, wide, signal) => {
    const own = () => pictures.get(index)?.canvases[0];
    const kept = small.get(index);
    // One kept from where there was less room for it isn't stretched.
    let canvas = kept && kept.width >= wide ? kept : undefined;
    if (!canvas && !own()) {
      // Not each of those a pointer passes, nor before the pages in view have theirs.
      await new Promise((resolve) => setTimeout(resolve, PASSING));
      while (!signal.aborted && isBusy())
        await new Promise<void>((resolve) => waiting.push(resolve));
      if (signal.aborted) throw signal.reason;
    }
    const whole = own();
    if (!canvas && whole) canvas = smaller(whole, wide);
    if (!canvas) {
      const page = await read(index);
      const { width, height } = pages[index];
      const tall = (wide * height) / width;
      try {
        canvas = await paintPage(
          page,
          { wide, tall, left: 0, top: 0, width: wide, height: tall },
          {
            systemColors: inSystemColors(index),
            shown: false,
            place: () => {},
            signal,
          },
        );
      } finally {
        if (!isIn(near, index)) cleanUp(index);
      }
    }
    if (canvas !== kept) discard(kept);
    small.delete(index);
    small.set(index, canvas);
    const [oldest] = small.keys();
    if (small.size > SMALL_MOST) {
      discard(small.get(oldest));
      small.delete(oldest);
    }
    return canvas;
  };
  const letGoOfSmall = () => {
    small.forEach((canvas) => discard(canvas));
    small.clear();
  };

  /** Lets go of what PDF.js keeps of a page. */
  const cleanUp = (index: number) =>
    asked.get(index)?.then(
      (page) => page.cleanup(),
      () => {},
    );
  /** Lets go of the part of a page that was in view, painted again where one is. */
  const giveBackPart = (index: number) => {
    const picture = pictures.get(index)!;
    picture.canvases.splice(1).forEach(discard);
    picture.part = undefined;
  };
  const giveBack = (index: number) => {
    pictures.get(index)?.canvases.forEach(discard);
    pictures.delete(index);
    cleanUp(index);
  };

  /** The first page that wants something, from the one at the top on, then from the start. */
  const find = (wants: (index: number) => boolean) => {
    for (let by = 0; by < count; by++) {
      const index = (now.top + by) % count;
      if (wants(index)) return index;
    }
    return undefined;
  };
  /** The page nearest the one at the top that wants something, one after it first. */
  const nearest = (wants: (index: number) => boolean) => {
    for (let by = 0; by < count; by++)
      for (const index of [now.top + by, now.top - by])
        if (pages[index] && wants(index)) return index;
    return undefined;
  };
  const isWordless = (index: number) =>
    !pages[index].words && pages[index].hasWords === undefined;
  /** The first page in view that shows, and has no words yet. */
  const wordlessInView = () =>
    pagesInView().find((index) => pictures.has(index) && isWordless(index));

  /**
   * Makes the words of a page in view, once it shows. Then, at leisure, reads each page for
   * its size, and makes the words of each, for find and for a screen reader to go through.
   */
  const readNext = async (atLeisure: boolean) => {
    const here = wordlessInView();
    if (here === undefined && !atLeisure) return;
    const unsized =
      here === undefined ? find((index) => !asked.has(index)) : undefined;
    // With no room for more, only those nearer than the farthest there are, or near view.
    const within = isFull() ? Math.max(1, away(farthest())) : Infinity;
    const index =
      here ??
      unsized ??
      nearest(
        (index) =>
          isWordless(index) && !coming.has(index) && away(index) < within,
      );
    if (index === undefined) return;
    const mine = (reading = { index });
    /** Its turn is over: once it is done, or has taken too long. */
    const over = () => {
      clearTimeout(turn);
      if (reading === mine) reading = undefined;
      work();
    };
    const turn = setTimeout(() => {
      const { words, hasWords } = pages[index];
      if (words && hasWords === undefined) unworded.add(index);
      over();
      sayLost();
    }, PATIENCE);
    try {
      const page = await read(index);
      if (unsized === undefined && reading === mine) {
        if (here === undefined) await idle();
        // `worded()` says once they are there.
        return change(index, { words: page });
      }
    } catch {
      change(index, { hasWords: false });
    }
    over();
  };

  /** How many pages it is from those near view. */
  const away = (index: number) => Math.max(0, near[0] - index, index - near[1]);
  /** The page farthest from view whose words are there, and in no use: or one near it. */
  const farthest = () => {
    const inUse = [document.activeElement, getSelection()?.anchorNode ?? null];
    const far = (index: number) =>
      elements.get(index) && !inUse.some((node) => boxes[index].contains(node))
        ? away(index)
        : 0;
    return pages.reduce(
      (most, _, index) => (far(index) > far(most) ? index : most),
      near[0],
    );
  };
  const letGoOfWords = (index: number) => {
    elements.delete(index);
    change(index, { words: undefined, hasWords: undefined });
  };

  const work = () => {
    if (!isLaidOut()) return;
    const next = nextPaint();
    if (!painting) {
      if (next) void paint(next.index, next.part);
    } else if (
      // Out of reach, as a part is once out of view, or near where one in view waits.
      !isIn(painting.part ? inView : near, painting.index) ||
      (next && isIn(inView, next.index) && !isIn(inView, painting.index))
    )
      painting.stop.abort();
    for (const [index, stop] of late) if (!isIn(near, index)) stop.abort();
    // A page read ahead that hasn't come keeps none in view waiting for its words.
    if (reading && coming.has(reading.index) && wordlessInView() !== undefined)
      reading = undefined;
    if (!reading && !held && now.ready && scrolling.is())
      void readNext(!painting && passing.is() && !isLost());
    if (waiting.length && !isBusy()) {
      const all = waiting;
      waiting = [];
      for (const go of all) go();
    }
  };

  let isTold = false;
  /** Said once, however many there are. */
  const sayOnce = () => {
    if (!isTold) show({ said: "unread" });
    isTold = true;
  };
  const say = (index: number, unread: PageState["unread"]) => {
    changeSize(index, { unread });
    sayOnce();
  };
  /** Says which pages can't be shown, as their part of the file is lost. */
  const sayLost = () => {
    if (!isLost()) return;
    for (const index of late.keys())
      if (!pictures.get(index)?.canvases.length)
        say(index, pages[index].unread ?? UNPAINTED);
    // One that shows has its words lost all the same, to whoever listens.
    if ([...unworded].some((index) => isIn(inView, index))) sayOnce();
    if (late.size) show({ ready: true });
  };
  /** Puts a page at the column's top: whatever scrolled it last does so no more. */
  const send = (index: number) => {
    dropKey();
    pressed = false;
    place = { ...place, index, down: 0 };
    isSent = isSending = true;
    restore();
    look();
    scrolling.stir();
  };

  /** With the last of what couldn't be shown, no more is said. */
  const unsay = () => {
    if (unworded.size || pages.some(({ unread }) => unread)) return;
    if (now.said === "unread") show({ said: undefined });
    isTold = false;
  };

  return {
    count,
    now: () => now,
    page: (index) => pages[index],
    subscribe(listener, index) {
      const all = listeners.get(index) ?? new Set();
      listeners.set(index, all.add(listener));
      return () => void all.delete(listener);
    },
    attach(box) {
      column = box;
      wrapper = box.firstElementChild as HTMLElement;
      boxes = wrapper.children as unknown as ArrayLike<HTMLElement>;
      width = 0;
      const gone = new AbortController();
      const { signal } = gone;
      const listen = { passive: true, signal };
      box.addEventListener("scroll", onScroll, listen);
      // Chromium, short of time, can drop a key's scroll before it moves, and says only that it
      // ended. One that moves a caret among the words instead has no scroll to end.
      box.addEventListener(
        "scrollend",
        () => bound && scrolling.stir(),
        listen,
      );
      box.addEventListener("keydown", onKey, listen);
      for (const type of ["wheel", "pointerdown", "touchstart"])
        box.addEventListener(type, dropKey, listen);
      for (const type of ["focusin", "focusout"])
        box.addEventListener(type, onFocus, listen);
      forcedColors.addEventListener(
        "change",
        () => {
          letGoOfSmall();
          work();
        },
        listen,
      );
      // The same size in other pixels, as on another screen.
      const watchRatio = () =>
        matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(
          "change",
          () => {
            watchRatio();
            work();
          },
          { once: true, signal },
        );
      watchRatio();
      const sizes = new ResizeObserver(onResize);
      // Not its padding, which follows the controls' height as they are measured: heard in
      // the same frame, that is a resize loop, an error on the page.
      sizes.observe(box, { box: "border-box" });
      sizes.observe(wrapper);
      onResize();
      return () => {
        sizes.disconnect();
        gone.abort();
        for (const { stop } of [passing, resizing, keying, scrolling]) stop();
        column = undefined;
        painting?.stop.abort();
        for (const stop of late.values()) stop.abort();
        for (const index of pictures.keys()) giveBack(index);
        letGoOfSmall();
      };
    },
    hold(is) {
      dropKey();
      held = is;
      measure();
      restore();
      look();
      work();
    },
    zoom(by) {
      // As for one page (`changeSize`).
      note();
      measure();
      zoom = by ? zoomed(zoom, by, now.least) : 1;
      if (!held) show({ zoom });
    },
    goTo(index) {
      if (!boxes[index]) return;
      send(index);
      boxes[index].focus({ preventScroll: true });
    },
    turnTo(index, says) {
      if (!boxes[index]) return;
      send(index);
      if (says) {
        // As a key's is, once the column is at rest.
        keyed = true;
        keying.stir();
      }
      work();
    },
    wheel(event) {
      // With Ctrl, or a pinch of a trackpad, the browser zooms.
      if (!column || event.ctrlKey) return;
      dropKey();
      const { scrollTop, scrollLeft } = column;
      // In pixels, where `deltaMode` isn't read: asked for that, Firefox gives lines.
      column.scrollTop += event.deltaY;
      column.scrollLeft += event.deltaX;
      // Past its end, the web page scrolls on.
      if (column.scrollTop !== scrollTop || column.scrollLeft !== scrollLeft)
        event.preventDefault();
    },
    picture,
    sized(index) {
      if (!column || isAsPut()) return;
      onResize();
      // At its end it stays there, whatever size a page there turns out to have.
      if (index !== undefined && wasAtEnd)
        column.scrollTop = column.scrollHeight;
    },
    worded(index, has, some) {
      elements.set(index, some);
      change(index, { hasWords: has });
      if (unworded.delete(index)) unsay();
      if (reading?.index === index) reading = undefined;
      // The farthest page's go once the others' are enough, and no sooner: with room left by
      // one of a great many, it would be the nearest with none, and be made again at each turn.
      for (let far = farthest(); away(far) && isFull(far); far = farthest())
        letGoOfWords(far);
      work();
    },
    lost: sayLost,
    unread: ({ pageIndex, width, height }) => say(pageIndex, { width, height }),
  };
}
