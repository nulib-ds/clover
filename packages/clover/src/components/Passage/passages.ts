import { parseAnnotationTarget } from "../../core/annotations";
import type { Clover } from "../../core/clover";
import type { Target } from "../../core/content-state";
import type { Manifest } from "../../core/presentation";
import { parseTime } from "../../core/ranges";
import { getFullscreenElement } from "../../lib/fullscreen";
import { scrollerOf } from "../../ui/bringIntoView";

/*
 * A story that moves the view as it is read: each Passage is some of the page's own words
 * and the place they are about, and as it comes to where a reader's eyes are, about the
 * middle of what scrolls, the view goes there. The scroll is watched and never altered, but
 * as full screen begins and ends, when the words being read are kept in place (`turned`),
 * and as the keyboard's focus lands under what is held over the words (`keepClear`); focus
 * stays where it is (WCAG 2.4.3); nothing starts to play, and a recording that is
 * playing is left alone (2.2.2). The view glides there, or goes at once where the reader
 * asks for less motion.
 */

/** How long a passage holds its place before the view goes: past a few in one fling, to the last alone. */
export const SETTLE_MS = 150;

/** How long the words being read are kept in place, as full screen changes what scrolls. */
const KEPT_MS = 400;

/** Where a passage is, in pixels from the top of what is in sight. */
interface Stretch {
  top: number;
  bottom: number;
}

const half = ({ top, bottom }: Stretch) => (top + bottom) / 2;

/** What a story scrolls in, and where its first passage and its last are now. */
interface Sight {
  /** How far it is scrolled, and the most it can be. */
  top: number;
  most: number;
  /** How much of it is in sight. */
  height: number;
  first: Stretch;
  last: Stretch;
  /** How much of what is in sight is under something held at its top: the picture, over its words. */
  covered?: number;
}

/**
 * Where a passage is read, in pixels from the top of what is in sight: the middle of what
 * the page leaves uncovered there. One near an end may never come to it, so the line goes
 * to the first as the scroll begins and to the last as it ends, no sooner than either needs:
 * the words a passage is read in are never left for the next one's while they are in the
 * middle. With little to scroll, it goes from one to the other as the scroll does.
 */
export function readingLine({
  top,
  most,
  height,
  first,
  last,
  covered = 0,
}: Sight): number {
  const middle = (Math.min(Math.max(covered, 0), height) + height) / 2;
  const start = Math.min(half(first) + top, middle);
  if (most <= 0) return start;
  const end = Math.min(Math.max(half(last) - (most - top), middle), height);
  const at = Math.min(Math.max(top, 0), most);
  if (end - start > most) return start + ((end - start) * at) / most;
  return (
    middle -
    Math.max(middle - start - at, 0) +
    Math.max(end - middle - (most - at), 0)
  );
}

/**
 * The one of several stretches the line is in, or nearest: between two, each has its half of
 * the room between them, so the view goes with the words that are in sight, on the way down
 * and on the way back. Where one ends as the next begins, the next.
 */
export function nearest(stretches: readonly Stretch[], line: number): number {
  // A pixel's room, as a browser scrolls by fractions of one.
  const away = stretches.map(({ top, bottom }) =>
    top > line + 1 ? top - line : bottom <= line ? line - bottom : 0,
  );
  return away.lastIndexOf(Math.min(...away));
}

/**
 * How far to scroll for words now `at` a place, in pixels from the top of what is in sight,
 * to be the ones read there: on the line, which moves as the scroll does near an end.
 */
export function scrollFor(at: number, sight: Sight): number {
  const { top, most, first, last } = sight;
  let [from, to] = [0, Math.max(most, 0)];
  while (to - from > 0.5) {
    const next = (from + to) / 2;
    const by = next - top;
    const moved = (each: Stretch) => ({
      top: each.top - by,
      bottom: each.bottom - by,
    });
    const line = readingLine({
      ...sight,
      top: next,
      first: moved(first),
      last: moved(last),
    });
    if (at - by > line) from = next;
    else to = next;
  }
  return to;
}

/**
 * The page's `body`, where it scrolls in the page's place: what its own `overflow` says is
 * the window's unless `html` has one (CSS Overflow 3).
 */
function scrollingBody(page: Element): HTMLElement | null {
  const { body, documentElement } = document;
  return page !== body &&
    body.scrollHeight > body.clientHeight &&
    /auto|scroll/.test(getComputedStyle(body).overflowY) &&
    getComputedStyle(documentElement).overflowY !== "visible"
    ? body
    : null;
}

/** The passages in sight or out of it, down the page, and what they scroll in. */
function sightOf(passages: Iterable<HTMLElement>) {
  // One hidden (a tab put away, a pane shut) is not being read.
  const shown = [...passages].filter((each) => each.getClientRects().length);
  if (!shown.length) return null;
  const page = document.scrollingElement ?? document.documentElement;
  const box = scrollerOf(shown[0]) ?? scrollingBody(page);
  const { scrollTop, scrollHeight } = box ?? page;
  const height = box ? box.clientHeight : window.innerHeight;
  const edge = box ? box.getBoundingClientRect().top + box.clientTop : 0;
  const stretches = shown
    .map((each) => {
      const { top, bottom } = each.getBoundingClientRect();
      return { each, top: top - edge, bottom: bottom - edge };
    })
    .sort((one, next) => one.top - next.top);
  const sight: Sight = {
    top: scrollTop,
    most: scrollHeight - height,
    height,
    first: stretches[0],
    last: stretches[stretches.length - 1],
    // CSS's own word for it: how far from the edge what is scrolled to stops.
    covered: parseFloat(getComputedStyle(shown[0]).scrollMarginTop) || 0,
  };
  return { scroller: box ?? page, edge, stretches, sight };
}

/** Where a story is being read: a passage, and how far down it, from 0 to 1. */
interface Spot {
  passage: HTMLElement;
  down: number;
}

/** The passage being read, the one at the line or nearest it, and where in it. */
function reading(passages: Iterable<HTMLElement>): Spot | null {
  const seen = sightOf(passages);
  if (!seen) return null;
  const line = readingLine(seen.sight);
  const { each, top, bottom } = seen.stretches[nearest(seen.stretches, line)];
  const down = bottom > top ? (line - top) / (bottom - top) : 0;
  return { passage: each, down: Math.min(Math.max(down, 0), 1) };
}

/** Scrolls a story so a spot in it is the one being read, at once. */
function bringBack({ passage, down }: Spot, passages: Iterable<HTMLElement>) {
  const seen = sightOf(passages);
  const at = seen?.stretches.find(({ each }) => each === passage);
  if (!seen || !at) return;
  seen.scroller.scrollTo({
    top: scrollFor(at.top + down * (at.bottom - at.top), seen.sight),
    behavior: "instant",
  });
}

/**
 * What takes the keyboard's focus in a passage comes to rest clear of what covers the top of
 * what scrolls, the picture over its words, by its own scroll margin or, where it has none,
 * the passage's (WCAG 2.4.11). A browser takes a link under the picture for one in sight:
 * Chromium moves nothing for it whatever its margins say, and none looks at its passage's.
 */
function keepClear(passage: HTMLElement, target: Element) {
  target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  const seen = sightOf([passage]);
  if (!seen) return;
  const { scroller, edge, sight } = seen;
  const under = sight.covered! - (target.getBoundingClientRect().top - edge);
  if (under >= 1) scroller.scrollBy({ top: -under, behavior: "instant" });
}

/**
 * Where a passage's target is in the Manifest shown: its Canvas, or the first where it
 * names none (`#xywh=…` alone, or no target), and its region, or all of the Canvas, and its
 * time. Null for a Canvas the Manifest does not have.
 */
export function placeOf(
  target: string | undefined,
  manifest: Manifest,
): Target | null {
  const { id, rect, t } = parseAnnotationTarget(target?.trim() ?? "");
  const canvas = id
    ? manifest.items.find((item) => item.id === id)
    : manifest.items[0];
  if (!canvas) return null;
  const { width: w, height: h } = canvas as { width?: number; height?: number };
  const region = rect ?? (w && h ? { x: 0, y: 0, w, h } : undefined);
  const time = t === undefined ? undefined : parseTime(t)?.start;
  return {
    canvasId: canvas.id,
    ...(region && { region }),
    ...(time !== undefined && { time }),
  };
}

/** What a passage is about: a place, and the Manifest it is in where a story is of several. */
export interface About {
  target?: string;
  manifestId?: string;
}

/**
 * The Manifest a passage is about, of those named down to it, in the page's order: its own,
 * else the last before it, as a story stays on a work until it names the next. None where
 * none is named yet: the Root's own.
 */
export const manifestOf = (toHere: readonly About[]): string | undefined =>
  toHere
    .map(({ manifestId }) => manifestId?.trim())
    .filter(Boolean)
    .at(-1);

interface Story {
  add(passage: HTMLElement, about: About): void;
  /** Lets one go: true once none is left, and the story with it. */
  drop(passage: HTMLElement): boolean;
}

/** One a Root: its passages in turn move its one view. */
const stories = new WeakMap<Clover, Story>();

function begin(clover: Clover): Story {
  const passages = new Map<HTMLElement, About>();
  let current: HTMLElement | null = null;
  let frame = 0;
  let settling: ReturnType<typeof setTimeout> | undefined;
  // Where it is being read, and where it was as the window changed size, which it is kept at.
  let spot: Spot | null = null;
  let before: Spot | null = null;
  let kept: Spot | null = null;
  let resizing: ReturnType<typeof setTimeout> | undefined;
  let keeping: ReturnType<typeof setTimeout> | undefined;
  let filled = false;
  // The Manifest the view has opened in: at once on the passage read, gliding from then on.
  let opened: string | undefined;
  // The Root's own Manifest, its content's, which a passage that names none is about.
  let own: string | undefined;
  // What the story asked for last, and what each it asked for calls itself.
  let asked: string | undefined;
  const called = new Map<string, string>();

  /** The Manifest one is about, where it or one before it on the page names one. */
  const named = (passage: HTMLElement) =>
    manifestOf(
      [...passages.keys()]
        .filter(
          (each) =>
            each === passage ||
            each.compareDocumentPosition(passage) &
              Node.DOCUMENT_POSITION_FOLLOWING,
        )
        .sort((one, next) =>
          one.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING
            ? -1
            : 1,
        )
        .map((each) => passages.get(each)!),
    );

  const go = () => {
    const { manifest, status, opening } = clover.store.get();
    // The Root's own first: one asked for as it loads would take its place.
    if (!current || (status === "loading" && opening === null)) return;
    const playing = clover.media.get();
    if (playing && !playing.paused) return;
    const about = named(current) ?? own;
    const isShown =
      manifest && (manifest.id === about || called.get(about!) === manifest.id);
    if (about && !isShown) {
      asked = about;
      void clover.goToManifest(about);
      return;
    }
    if (!manifest) return;
    const place = placeOf(passages.get(current)?.target, manifest);
    if (!place) return;
    const { canvasId, ...at } = place;
    clover.goTo(canvasId, { ...at, glide: opened === manifest.id });
    opened = manifest.id;
  };
  const mark = (next: HTMLElement | null) => {
    current?.removeAttribute("data-current");
    current = next;
    current?.setAttribute("data-current", "true");
  };
  const read = () => {
    frame = 0;
    if (kept) bringBack(kept, passages.keys());
    spot = reading(passages.keys());
    if (!spot || spot.passage === current) return;
    mark(spot.passage);
    clearTimeout(settling);
    settling = setTimeout(go, opened ? SETTLE_MS : 0);
  };
  const soon = () => {
    frame ||= requestAnimationFrame(read);
  };
  const keep = () => {
    clearTimeout(keeping);
    keeping = setTimeout(() => (kept = null), KEPT_MS);
    soon();
  };
  // Read once the window has its size, as full screen gives it a new one before it says so.
  const resized = () => {
    before ??= spot;
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      before = null;
      soon();
    }, SETTLE_MS);
    if (kept) keep();
  };
  /*
   * A Root in full screen scrolls in the page's place, from its top, and the page may be
   * left elsewhere as it ends (`getCloverRoot`, `fillWindow`): the words, and so the view,
   * would be back at the start of the story. The ones being read are brought back, until
   * the browser has done.
   */
  const turned = () => {
    const was = filled;
    filled = Boolean(current && getFullscreenElement()?.contains(current));
    if (!was && !filled) return;
    kept ??= before ?? spot;
    keep();
  };
  /*
   * A Manifest that arrives, the first or the next, opens on the passage being read. One
   * chosen beside the story, in a Collection's list, stays until the next is scrolled to.
   */
  let shown = clover.store.get().manifest?.id;
  own = shown;
  // What is on its way, by the address it was asked for by: none for the Root's own content.
  let coming: string | null = null;
  const unsubscribe = clover.store.subscribe(() => {
    const { manifest, status, opening } = clover.store.get();
    if (status === "loading") coming = opening;
    if (manifest?.id === shown) return;
    shown = manifest?.id;
    if (!shown) return;
    const ours = coming !== null && coming === asked;
    if (ours) called.set(coming!, shown);
    else if (coming === null) own = shown;
    // Once the Root has told its host of the Canvas it opened on, so this one is the last.
    if (ours || coming === null) queueMicrotask(go);
  });
  // A press moves nothing under the pointer, though a field it focuses shows its focus.
  let pressed = false;
  const press = ({ type }: Event) => {
    pressed = type === "pointerdown";
  };
  const focused = ({ currentTarget, target }: Event) => {
    if (!pressed) keepClear(currentTarget as HTMLElement, target as Element);
  };
  document.addEventListener("pointerdown", press, true);
  document.addEventListener("keydown", press, true);
  // What scrolls is the page or a box in it, whose scroll never bubbles: heard on its way down.
  const heard = { capture: true, passive: true };
  document.addEventListener("scroll", soon, heard);
  window.addEventListener("resize", resized);
  // The prefixed event is Safari's before 16.4.
  document.addEventListener("fullscreenchange", turned);
  document.addEventListener("webkitfullscreenchange", turned);
  return {
    add(passage, about) {
      passages.set(passage, about);
      passage.addEventListener("focusin", focused);
      soon();
    },
    drop(passage) {
      passages.delete(passage);
      passage.removeEventListener("focusin", focused);
      if (passage === current) mark(null);
      if (passages.size) return false;
      cancelAnimationFrame(frame);
      for (const timer of [settling, resizing, keeping]) clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("keydown", press, true);
      document.removeEventListener("scroll", soon, heard);
      window.removeEventListener("resize", resized);
      document.removeEventListener("fullscreenchange", turned);
      document.removeEventListener("webkitfullscreenchange", turned);
      return true;
    },
  };
}

/** Has the Root's view follow a passage, until the function it gives back is called. */
export function follow(
  clover: Clover,
  passage: HTMLElement,
  about: About,
): () => void {
  const story = stories.get(clover) ?? begin(clover);
  stories.set(clover, story);
  story.add(passage, about);
  return () => {
    if (story.drop(passage)) stories.delete(clover);
  };
}
