import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type Clover, createClover } from "../../core/clover";
import { follow } from "./passages";

const AT = "https://example.org";
const canvasOf = (work: string, page: number) => `${AT}/${work}/canvas/${page}`;
const manifest = (work: string) => ({
  "@context": "http://iiif.io/api/presentation/4/context.json",
  id: `${AT}/${work}`,
  type: "Manifest",
  label: { en: [work] },
  items: [1, 2].map((page) => ({
    id: canvasOf(work, page),
    type: "Canvas",
    width: 1000,
    height: 1000,
    items: [],
  })),
});

/** The window, and each passage in it: 600 tall, and 400 each. */
const WINDOW = 600;
const PASSAGE = 400;

/** What scrolls the passages in a test, and how far. */
let scroller: HTMLElement;
let words: HTMLElement;
let letGo: (() => void)[] = [];

/** Gives an element a size no layout gives it in jsdom. */
const sized = (element: Element, sizes: Record<string, number>) => {
  for (const [name, value] of Object.entries(sizes))
    Object.defineProperty(element, name, { configurable: true, value });
};

/** Passages down a page, one under another, each moving as what it is in is scrolled. */
function told(clover: Clover, abouts: Parameters<typeof follow>[2][]) {
  const passages = abouts.map((about, index) => {
    const passage = document.createElement("div");
    passage.className = "clover-passage";
    passage.getClientRects = () => [{}] as unknown as DOMRectList;
    passage.getBoundingClientRect = () => {
      const top = index * PASSAGE - scroller.scrollTop;
      return { top, bottom: top + PASSAGE } as DOMRect;
    };
    words.append(passage);
    return { passage, about };
  });
  scrolls(document.documentElement);
  letGo = passages.map(({ passage, about }) => follow(clover, passage, about));
  return passages.map(({ passage }) => passage);
}

/** Has an element scroll the words, from its top, and nothing else. */
function scrolls(element: HTMLElement) {
  const all = words.children.length * PASSAGE;
  for (const each of [document.documentElement, document.body, words])
    sized(each, { scrollHeight: 0, clientHeight: 0 });
  sized(element, { scrollHeight: all, clientHeight: WINDOW });
  if (element !== document.documentElement) element.style.overflowY = "auto";
  // As a page has its body scroll: by itself, that is the window's own scroll.
  document.documentElement.style.overflowY =
    element === document.body ? "hidden" : "visible";
  scroller = element;
  scroller.scrollTop = 0;
}

/** Scrolls a passage to the middle of what is in sight, and waits for the view to go. */
async function readTo(index: number) {
  scroller.scrollTop = index * PASSAGE + PASSAGE / 2 - WINDOW / 2;
  scroller.dispatchEvent(new Event("scroll"));
  await vi.advanceTimersByTimeAsync(500);
}

const current = () =>
  [...words.children].findIndex((each) => each.hasAttribute("data-current"));

/** Serves each work's Manifest: `missing` is not found, and `slow` never answers. */
const fetch = vi.fn(async (input: RequestInfo | URL) => {
  const work = String(input).split("/").at(-1)!;
  if (work === "slow") return new Promise<Response>(() => undefined);
  return work === "missing"
    ? new Response("", { status: 404 })
    : new Response(JSON.stringify(manifest(work)), {
        headers: { "Content-Type": "application/json" },
      });
});

beforeEach(() => {
  fetch.mockClear();
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ],
  });
  vi.stubGlobal("innerHeight", WINDOW);
  words = document.createElement("div");
  document.body.append(words);
  Element.prototype.scrollTo = function ({ top }: { top: number }) {
    this.scrollTop = top;
  } as Element["scrollTo"];
});

afterEach(() => {
  for (const drop of letGo) drop();
  letGo = [];
  words.remove();
  document.body.style.overflowY = "";
  document.documentElement.style.overflowY = "";
  delete (Element.prototype as Partial<Element>).scrollTo;
  delete (document as { fullscreenElement?: unknown }).fullscreenElement;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const shownIn = (clover: Clover) => {
  const { manifest, canvasId, target } = clover.store.get();
  return { of: manifest?.id.split("/").at(-1), canvasId, target };
};

describe("a story's works", () => {
  it("goes on past one that will not open, or has not yet, and back", async () => {
    for (const work of ["missing", "slow"]) {
      const clover = createClover({ request: { fetch } });
      await clover.load(`${AT}/first`);
      told(clover, [
        {},
        { manifestId: `${AT}/${work}` },
        { manifestId: `${AT}/next`, target: `${canvasOf("next", 2)}` },
        { manifestId: `${AT}/${work}` },
        { manifestId: `${AT}/first` },
      ]);
      await vi.advanceTimersByTimeAsync(50);
      await readTo(1);
      expect(clover.store.get()).toMatchObject({
        manifest: null,
        opening: `${AT}/${work}`,
        status: work === "missing" ? "error" : "loading",
      });
      await readTo(2);
      expect(shownIn(clover)).toMatchObject({
        of: "next",
        canvasId: canvasOf("next", 2),
      });
      await readTo(3);
      expect(shownIn(clover).of).toBeUndefined();
      await readTo(4);
      expect(shownIn(clover).of).toBe("first");
      for (const drop of letGo) drop();
      letGo = [];
      words.replaceChildren();
    }
  });

  it("waits for the Root's own, and tells a host that holds the Canvas of its place last", async () => {
    const onCanvasChange = vi.fn();
    const clover = createClover({
      request: { fetch },
      isControlled: () => true,
      onCanvasChange,
    });
    told(clover, [
      { target: canvasOf("first", 2) },
      { manifestId: `${AT}/next`, target: canvasOf("next", 2) },
      {},
    ]);
    await vi.advanceTimersByTimeAsync(50);
    expect(fetch).not.toHaveBeenCalled();
    // The place a passage is about is the last a host is told of, not its work's first.
    await clover.load(`${AT}/first`);
    await vi.advanceTimersByTimeAsync(50);
    expect(onCanvasChange).toHaveBeenLastCalledWith(canvasOf("first", 2));
    await readTo(1);
    expect(onCanvasChange).toHaveBeenLastCalledWith(canvasOf("next", 2));
  });

  it("leaves one chosen beside it until the next passage, which is of the Root's own", async () => {
    const clover = createClover({ request: { fetch } });
    await clover.load(`${AT}/first`);
    told(clover, [{}, { target: canvasOf("first", 2) }, {}]);
    await vi.advanceTimersByTimeAsync(50);
    // As a Collection's list opens a member.
    await clover.goToManifest(`${AT}/other`);
    await vi.advanceTimersByTimeAsync(50);
    expect(shownIn(clover)).toMatchObject({ of: "other", target: null });
    await readTo(1);
    expect(shownIn(clover)).toMatchObject({
      of: "first",
      canvasId: canvasOf("first", 2),
    });
  });
});

describe("what takes focus in a story", () => {
  it("comes to rest under what covers its words by the keyboard, and stays for a press", async () => {
    const clover = createClover({ request: { fetch } });
    await clover.load(`${AT}/first`);
    const passages = told(clover, [{}, {}, {}, {}]);
    scroller.scrollBy = (({ top }: { top: number }) => {
      scroller.scrollTop += top;
    }) as Element["scrollBy"];
    // The picture over the words, as a page says it on each passage, and a field in one.
    const COVERED = 300;
    const field = document.createElement("input");
    passages[2].style.scrollMarginTop = `${COVERED}px`;
    passages[2].append(field);
    field.getBoundingClientRect = () =>
      ({ top: 2 * PASSAGE + 20 - scroller.scrollTop }) as DOMRect;
    const top = () => field.getBoundingClientRect().top;

    // Under it, and pressed where some of it shows.
    scroller.scrollTop = 2 * PASSAGE - COVERED + 40;
    const was = scroller.scrollTop;
    field.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    field.focus();
    expect(scroller.scrollTop).toBe(was);

    field.blur();
    document.dispatchEvent(new Event("keydown"));
    field.focus();
    expect(top()).toBe(COVERED);
    expect(document.activeElement).toBe(field);

    // In sight already, nothing moves.
    field.blur();
    scroller.scrollTop -= 100;
    field.focus();
    expect(top()).toBe(COVERED + 100);
    delete (scroller as Partial<Element>).scrollBy;
  });
});

describe("what a story scrolls in", () => {
  const story = async () => {
    const clover = createClover({ request: { fetch } });
    await clover.load(`${AT}/first`);
    told(clover, [
      {},
      { target: canvasOf("first", 2) },
      { target: canvasOf("first", 1) },
      { target: canvasOf("first", 2) },
      {},
    ]);
    await vi.advanceTimersByTimeAsync(50);
    return clover;
  };

  it("is the page's body, where a page has that scroll in its place", async () => {
    const clover = await story();
    scrolls(document.body);
    await readTo(3);
    expect(current()).toBe(3);
    expect(shownIn(clover).canvasId).toBe(canvasOf("first", 2));
  });

  it("changes in full screen, which begins and ends on the words being read", async () => {
    await story();
    await readTo(3);
    // A third of the way down it, not only on the same one.
    scroller.scrollTop -= PASSAGE / 6;
    scroller.dispatchEvent(new Event("scroll"));
    await vi.advanceTimersByTimeAsync(500);
    const was = scroller.scrollTop;
    expect(current()).toBe(3);

    // The window has its size a while before full screen is said to have begun.
    const turn = async (element: Element | null, within: HTMLElement) => {
      Object.defineProperty(document, "fullscreenElement", {
        configurable: true,
        value: element,
      });
      scrolls(within);
      window.dispatchEvent(new Event("resize"));
      await vi.advanceTimersByTimeAsync(100);
      document.dispatchEvent(new Event("fullscreenchange"));
      await vi.advanceTimersByTimeAsync(50);
      expect(current()).toBe(3);
      expect(Math.abs(within.scrollTop - was)).toBeLessThan(2);
      await vi.advanceTimersByTimeAsync(500);
      expect(current()).toBe(3);
    };
    await turn(words, words);
    await turn(null, document.documentElement);

    // Then the scroll is the reader's again, and never moved for another's full screen.
    await readTo(1);
    expect(current()).toBe(1);
    const top = scroller.scrollTop;
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      value: document.createElement("video"),
    });
    scroller.scrollTop = top + 30;
    document.dispatchEvent(new Event("fullscreenchange"));
    await vi.advanceTimersByTimeAsync(500);
    expect(scroller.scrollTop).toBe(top + 30);
  });
});
