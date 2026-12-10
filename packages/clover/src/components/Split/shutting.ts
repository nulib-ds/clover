/*
 * A pane dragged on past its narrowest, apart from React: it slides out past the Split's
 * edge with the pointer, its contents fading, and past half its narrowest goes on by
 * itself and shuts as its toggle shuts it; let go short of that, it springs back (Mat,
 * 2026-12-09). Loaded once for the page, as the pointer comes to a handle whose pane can
 * shut, or presses it (`loadShutting`, `splitting.ts`), so no page loads it before a
 * drag could use it. `SplitHandle` and `<clover-split-handle>` both run it.
 */

import {
  EXIT_EASE,
  FLICK,
  SLIDE_EASE,
  SLIDE_MS,
  exitMs,
  speedAt,
  still,
} from "./motion";
import {
  type HandleActions,
  type Limits,
  SHUT_SHARE,
  shutsAt,
} from "./splitting";

/** How far past its narrowest a pane is dragged to shut (`shutsAt`). */
const shutPast = (found: Limits) => found.min * (1 - SHUT_SHARE);

/** How many frames a pane's toggle is given to take it out of the layout. */
const SHUT_FRAMES = 30;

/**
 * How much of a pane's contents shows as it is slid `past` pixels out, as their opacity:
 * gone by `over`, how far it is dragged to shut, so they are gone as it goes on by itself
 * (Mat, 2026-12-09: "accelerate the fade out").
 */
const fadeOf = (past: number, over: number) =>
  over > 0
    ? Math.round(Math.min(1, Math.max(0, 1 - past / over)) * 1000) / 1000
    : Number(past <= 0);

/**
 * The contents' opacity as the pane slides from `from` pixels out to `to`, as keyframes:
 * with the point they are gone at, where the slide passes it, so they fade as by hand.
 */
function fadeFrames(from: number, to: number, over: number): Keyframe[] {
  const frames: Keyframe[] = [{ opacity: fadeOf(from, over) }];
  if ((from - over) * (to - over) < 0) {
    frames.push({ opacity: 0, offset: (over - from) / (to - from) });
  }
  frames.push({ opacity: fadeOf(to, over) });
  return frames;
}

/** What of a pane hangs over its edge onto the bar, which stays as it is as it fades. */
const HANGS = "data-split-hangs";

/**
 * What of a pane reaches past its edge onto the bar, and how far: its own children, a
 * close button hung across the edge as Document hangs the aside's (Mat, 2026-12-09: "the
 * x button should not fade"). It slides out with the pane, unfaded.
 */
function hanging(found: Limits) {
  const edge = found.sized.getBoundingClientRect();
  return Array.from(found.sized.children).flatMap((child) => {
    const box = child.getBoundingClientRect();
    const reach = found.after ? edge.left - box.left : box.right - edge.right;
    return reach > 1 ? [{ child, reach }] : [];
  });
}

/**
 * How far a pane slides on past its narrowest to be out of sight: past the bar, and past
 * what hangs over its edge onto the bar, so nothing of it shows as it shuts.
 */
const beyond = (found: Limits, handle: HTMLElement) =>
  Math.ceil(
    Math.max(
      handle.getBoundingClientRect().width,
      ...hanging(found).map(({ reach }) => reach),
    ),
  );

/** Animations run as one: settled once all have. */
const settled = (motions: Animation[]) =>
  Promise.all(motions.map((motion) => motion.finished));

/**
 * The inline size the pane across the bar has once the sliding pane is shut: from its
 * edge that stays put to the Split's, which it then reaches. What sits in it beside the
 * pane's toggle holds by it where it will be once the pane is shut (`--clover-split-room`,
 * `Split.css`).
 */
function roomOf(found: Limits, split: HTMLElement) {
  const beside = found.other;
  if (!beside) return undefined;
  const box = split.getBoundingClientRect();
  const style = getComputedStyle(split);
  const inset = (side: "Left" | "Right") =>
    (parseFloat(style[`border${side}Width`]) || 0) +
    (parseFloat(style[`padding${side}`]) || 0);
  const rect = beside.getBoundingClientRect();
  return found.after
    ? box.right - inset("Right") - rect.left
    : rect.right - box.left - inset("Left");
}

/**
 * A pane dragged on past its narrowest slides out past the Split's edge with the bar,
 * `past` pixels (`--clover-split-past`, `Split.css`), its contents as they were, so
 * nothing in it reflows, and fading as it goes (`--clover-split-fade`), but for what
 * hangs over its edge onto the bar (`data-split-hangs`); the Split clips it there, so the
 * page never scrolls sideways. By its side on the screen (`after`), in a right-to-left
 * page too. As it begins, the Split says which of its sides the pane is leaving by
 * (`data-shutting`, `start` or `end`) and the room the pane beside will have.
 */
function slide(found: Limits, past: number) {
  const pane = found.sized;
  const split = pane.parentElement;
  const side = found.after ? "right" : "left";
  if (pane.dataset.shutting !== side) {
    pane.dataset.shutting = side;
    for (const { child } of hanging(found)) child.setAttribute(HANGS, "");
  }
  if (split && !split.hasAttribute("data-shutting")) {
    const rtl = getComputedStyle(split).direction === "rtl";
    split.dataset.shutting = found.after !== rtl ? "end" : "start";
    const room = roomOf(found, split);
    if (room !== undefined) {
      split.style.setProperty("--clover-split-room", `${room}px`);
    }
  }
  pane.style.setProperty("--clover-split-past", `${past}px`);
  pane.style.setProperty(
    "--clover-split-fade",
    `${fadeOf(past, shutPast(found))}`,
  );
}

/** The slide let go: the pane back in its place, the Split no longer clipping. */
function unslide(pane: HTMLElement, split: HTMLElement | null) {
  delete pane.dataset.shutting;
  for (const child of Array.from(pane.children)) child.removeAttribute(HANGS);
  pane.style.removeProperty("--clover-split-past");
  pane.style.removeProperty("--clover-split-fade");
  split?.removeAttribute("data-shutting");
  split?.style.removeProperty("--clover-split-room");
}

/**
 * The pane slid from `from` pixels out to `to` over `ms`, its contents fading with it:
 * the animations, none where it is there at once (where the page asks for less motion,
 * or cannot animate). Its rules are left where it ends, so nothing moves as they go.
 */
function glide(
  found: Limits,
  from: number,
  to: number,
  ms: number,
  easing: string,
): Animation[] {
  slide(found, to);
  const pane = found.sized;
  if (!ms || still(pane) || typeof pane.animate !== "function") return [];
  const timing = { duration: ms, easing };
  const side = found.after ? "marginRight" : "marginLeft";
  const fades = fadeFrames(from, to, shutPast(found));
  return [
    pane.animate([{ [side]: `${-from}px` }, { [side]: `${-to}px` }], timing),
    ...Array.from(pane.children)
      .filter((child) => !child.hasAttribute(HANGS))
      .map((child) => child.animate(fades, timing)),
  ];
}

/**
 * Whether a pane its toggle has shut is out of the layout, hidden or gone, within half a
 * second: a page may keep it open after all.
 */
function outOfLayout(pane: HTMLElement) {
  return new Promise<boolean>((resolve) => {
    let frames = 0;
    const look = () => {
      if (!pane.isConnected || !pane.getClientRects().length) resolve(true);
      else if (++frames >= SHUT_FRAMES) resolve(false);
      else requestAnimationFrame(look);
    };
    look();
  });
}

/** A press dragging its pane on past its narrowest (`splitting.ts`'s `Press`). */
export interface Held {
  found: Limits;
  /** The width the pane's handle had given it as the press began. */
  given: number | undefined;
  /** How far past its narrowest it is dragged, slid out past the Split's edge (`slide`). */
  past: number;
  /** How far it slides to be out of sight (`beyond`), found as it first slides. */
  travel: number;
  /** The last widths it asked for, and when, for how fast it narrows the pane. */
  asked: [number, number][];
}

/** What a handle does with its pane dragged on past its narrowest (`shutter`). */
export interface Shutter {
  /** Whether its pane is on its way out, shut by a drag: no press or key moves it. */
  leaving(): boolean;
  /** Its pane springing back is put back at once. */
  settle(): void;
  /**
   * The pane dragged to `want`, under its narrowest, `at`: slid out with the pointer, or,
   * past half its narrowest, on its way out (`true`), the press then over.
   */
  drag(held: Held, want: number, at: number): boolean;
  /** Dragged back within its narrowest: in its place again. */
  back(held: Held): void;
  /** Let go past its narrowest, `at`: on its way out where flicked, else back. */
  release(held: Held, at: number): void;
}

/** How fast a drag was narrowing its pane at `at`, in pixels a millisecond. */
const speedOf = ({ asked }: Held, at: number) => -speedAt(asked, at);

/**
 * What one handle does past its pane's narrowest, its state closed over as
 * `handleGestures`' is. As a floating pane swiped off does (`dragToClose.ts`), the pane
 * follows the pointer out; past half its narrowest, or let go with a flick, it goes the
 * rest of the way at the pointer's speed and shuts; let go short of that, it springs back.
 */
export function shutter(
  bar: () => HTMLElement | null,
  actions: () => HandleActions,
): Shutter {
  /** A pane on its way out, shut by a drag. */
  let leaving = false;
  /** A pane springing back from past its narrowest, and what puts it back at once. */
  let springing: (() => void) | null = null;

  /** The pane, let go short of shutting, springs back to its narrowest. */
  const springBack = (found: Limits, past: number) => {
    const pane = found.sized;
    const split = pane.parentElement;
    const motions = glide(found, past, 0, SLIDE_MS, SLIDE_EASE);
    const end = () => {
      motions.forEach((motion) => motion.cancel());
      unslide(pane, split);
      if (springing === end) springing = null;
    };
    springing = end;
    if (!motions.length) return end();
    settled(motions).then(
      () => springing === end && end(),
      () => undefined,
    );
  };

  /*
   * The pane goes the rest of the way out, at the pointer's own speed, then shuts as its
   * toggle shuts it; once it is out of the layout, it has back the width it had as the
   * press began, which its toggle opens it at. A page that keeps it open after all has it
   * spring back. The bar goes with the pane.
   */
  const finish = (held: Held, speed: number) => {
    leaving = true;
    const handle = bar();
    if (handle) delete handle.dataset.dragging;
    const { found } = held;
    const pane = found.sized;
    const split = pane.parentElement;
    const out = held.travel;
    const motions = glide(
      found,
      held.past,
      out,
      exitMs(out - held.past, speed),
      EXIT_EASE,
    );
    const shut = async () => {
      if (actions().shut(found) && (await outOfLayout(pane))) {
        actions().give(found, held.given);
        unslide(pane, split);
      } else springBack(found, out);
      leaving = false;
    };
    settled(motions).then(shut, shut);
  };

  return {
    leaving: () => leaving,
    settle: () => springing?.(),
    drag(held, want, at) {
      const { found } = held;
      if (!held.past) {
        actions().resize(found.min);
        const handle = bar();
        held.travel = found.min + (handle ? beyond(found, handle) : 0);
      }
      held.past = found.min - want;
      if (!shutsAt(found, want)) {
        slide(found, held.past);
        return false;
      }
      finish(held, speedOf(held, at));
      return true;
    },
    back(held) {
      held.past = 0;
      unslide(held.found.sized, held.found.sized.parentElement);
    },
    release(held, at) {
      const speed = speedOf(held, at);
      if (speed > FLICK) finish(held, speed);
      else springBack(held.found, held.past);
    },
  };
}
