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

/** A `transform` a page gave what hangs, which the slide's goes before (`Split.css`). */
const OWN = "--clover-split-own";

/** How far across a computed `transform` moves what has it, in pixels. */
const acrossOf = (transform = "") => parseFloat(transform.split(",")[4]) || 0;

/**
 * What of a pane reaches past its edge onto the bar, and how far: its own children, a
 * close button hung across the edge as Document hangs the aside's (Mat, 2026-12-09: "the
 * x button should not fade"). It slides out with the pane, unfaded.
 */
function hanging(found: Limits) {
  const edge = found.sized.getBoundingClientRect();
  return Array.from(found.sized.children).flatMap((child) => {
    const box = child.getBoundingClientRect();
    // One not shown reaches nowhere, though its box reads as the page's corner.
    if (!box.width && !box.height) return [];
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
 * How far a pane slides by its margin (`--clover-split-flush`): its width and the bars
 * between it and the pane across, which then has all the room it will have once the pane
 * is shut. What hangs over its edge onto the bar goes the rest of the way by a
 * `transform`, so the pane across never grows past that room and back as it shuts.
 */
function flushOf(found: Limits) {
  // Measured as it began to slide, before it moved: read back from then on.
  const held = parseFloat(
    found.sized.style.getPropertyValue("--clover-split-flush"),
  );
  if (found.sized.dataset.shutting && !Number.isNaN(held)) return held;
  const box = found.sized.getBoundingClientRect();
  const across = found.other?.getClientRects().length
    ? found.other.getBoundingClientRect()
    : null;
  const bars = across
    ? found.after
      ? box.left - across.right
      : across.left - box.right
    : 0;
  return Math.max(0, Math.round(box.width + bars));
}

/**
 * A slide from `from` pixels out to `to`, as keyframes of `at` each, with one where it
 * passes the pane's flush (`flushOf`), where its margin stops and what hangs over its
 * edge goes on by its `transform`, so each moves as `Split.css` places it.
 */
function slideFrames(
  from: number,
  to: number,
  flush: number,
  at: (past: number) => Keyframe,
): Keyframe[] {
  const frames = [at(from)];
  if ((from - flush) * (to - flush) < 0) {
    frames.push({ ...at(flush), offset: (flush - from) / (to - from) });
  }
  frames.push(at(to));
  return frames;
}

/**
 * A pane dragged on past its narrowest slides out past the Split's edge with the bar,
 * `past` pixels (`--clover-split-past` to its flush, `--clover-split-beyond` past it,
 * `Split.css`), its contents as they were, so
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
    pane.style.setProperty("--clover-split-flush", `${flushOf(found)}px`);
    pane.dataset.shutting = side;
    for (const { child } of hanging(found)) {
      const { transform } = getComputedStyle(child);
      if (transform && transform !== "none")
        (child as HTMLElement).style.setProperty(OWN, transform);
      child.setAttribute(HANGS, "");
    }
  }
  if (split && !split.hasAttribute("data-shutting")) {
    const rtl = getComputedStyle(split).direction === "rtl";
    split.dataset.shutting = found.after !== rtl ? "end" : "start";
    const room = roomOf(found, split);
    if (room !== undefined) {
      split.style.setProperty("--clover-split-room", `${room}px`);
    }
  }
  // By its margin up to its flush, then by `transform` (`Split.css`).
  const flush = flushOf(found);
  pane.style.setProperty("--clover-split-past", `${Math.min(past, flush)}px`);
  pane.style.setProperty(
    "--clover-split-beyond",
    `${Math.max(0, past - flush)}px`,
  );
  pane.style.setProperty(
    "--clover-split-fade",
    `${fadeOf(past, shutPast(found))}`,
  );
}

/** The slide let go: the pane back in its place, the Split no longer clipping. */
function unslide(pane: HTMLElement, split: HTMLElement | null) {
  delete pane.dataset.shutting;
  for (const child of Array.from(pane.children)) {
    child.removeAttribute(HANGS);
    (child as HTMLElement).style.removeProperty(OWN);
  }
  pane.style.removeProperty("--clover-split-past");
  pane.style.removeProperty("--clover-split-beyond");
  pane.style.removeProperty("--clover-split-fade");
  pane.style.removeProperty("--clover-split-flush");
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
  const flush = flushOf(found);
  slide(found, to);
  const pane = found.sized;
  if (!ms || still(pane) || typeof pane.animate !== "function") return [];
  const timing = { duration: ms, easing };
  const fades = fadeFrames(from, to, shutPast(found));
  const side = found.after ? "marginRight" : "marginLeft";
  const toward = found.after ? 1 : -1;
  const margin = (past: number) => ({
    [side]: `${-Math.min(past, flush)}px`,
  });
  const moved = (past: number) => ({
    transform: `translateX(${toward * Math.max(0, past - flush)}px) var(${OWN},)`,
  });
  return [
    pane.animate(slideFrames(from, to, flush, margin), timing),
    ...Array.from(pane.children).flatMap((child) =>
      !child.hasAttribute(HANGS)
        ? [child.animate(fades, timing)]
        : Math.max(from, to) > flush
          ? [child.animate(slideFrames(from, to, flush, moved), timing)]
          : [],
    ),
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

/*
 * Toggled open or shut beside the others, a pane slides as a drag on past its narrowest
 * slides it (Mat, 2026-12-12: "let's make it so toggles closing/opening panes are
 * animated like split drags under the min width"): shut, it stays in the layout a moment,
 * out of reach, and slides out past the Split's edge, its contents fading; opened, it
 * slides in from there. What rides the bar holds as it does for a drag
 * (`--clover-split-room`). The Split's watch (`watchToggles`, `splitting.ts`) calls it as
 * a pane's `hidden` changes, unless the Split's `animatePanes` is `false`.
 */

/** A toggled pane's slide under way: its motions, and what ends it where it is. */
const toggling = new WeakMap<
  HTMLElement,
  { motions: Animation[]; end: () => void }
>();

/** What a pane kept in the layout as it slides out had of its own, put back after. */
const LEAVING = "data-split-leaving";

/**
 * A pane at one end of its Split, beside the others, as `Limits` give a handle's: its
 * side by where it lies on the screen, the pane across from it, and its width as its
 * narrowest, so its contents fade by half its width out, as a drag's do by half its
 * narrowest. `null` for a pane with others on both sides, which has no edge to leave by.
 */
function toggledLimits(pane: HTMLElement, split: HTMLElement): Limits | null {
  const box = pane.getBoundingClientRect();
  if (!box.width) return null;
  const others = Array.from(split.children).filter(
    (child): child is HTMLElement =>
      child !== pane &&
      child.classList.contains("clover-split-pane") &&
      !(child as HTMLElement).hidden &&
      (child as HTMLElement).dataset.float !== "over",
  );
  const before = others.filter((other) => {
    const rect = other.getBoundingClientRect();
    return (
      rect.width > 0 && rect.left + rect.width / 2 < box.left + box.width / 2
    );
  });
  const after = others.filter(
    (other) =>
      other.getBoundingClientRect().width > 0 && !before.includes(other),
  );
  if (before.length && after.length) return null;
  const leavesRight = !after.length;
  const near = (leavesRight ? before : after).sort(
    (a, b) =>
      (a.getBoundingClientRect().left - b.getBoundingClientRect().left) *
      (leavesRight ? -1 : 1),
  )[0];
  return {
    sized: pane,
    key: pane.dataset.splitKey ?? "",
    min: box.width,
    max: box.width,
    after: leavesRight,
    other: near ?? null,
  };
}

/**
 * How far a toggled pane slides to be out of sight: its width, and the bars between it
 * and the pane across, or what hangs over its edge onto them, whichever reaches further.
 */
function toggledTravel(found: Limits) {
  const box = found.sized.getBoundingClientRect();
  const across = found.other?.getBoundingClientRect();
  const bars = across
    ? found.after
      ? box.left - across.right
      : across.left - box.right
    : 0;
  return Math.ceil(
    box.width + Math.max(0, bars, ...hanging(found).map(({ reach }) => reach)),
  );
}

/**
 * How far a pane sliding now is out past its place, read from its motion: its margin,
 * and the `transform` of what hangs over its edge.
 */
function pastNow(pane: HTMLElement) {
  const style = getComputedStyle(pane);
  const margin =
    pane.dataset.shutting === "right" ? style.marginRight : style.marginLeft;
  const hangs = pane.querySelector<HTMLElement>(`:scope > [${HANGS}]`);
  const moved = hangs
    ? Math.abs(
        acrossOf(getComputedStyle(hangs).transform) -
          acrossOf(hangs.style.getPropertyValue(OWN)),
      )
    : 0;
  return Math.max(0, -(parseFloat(margin) || 0)) + moved;
}

/**
 * A pane beside the others its toggle has opened or shut (`hidden` just taken off or
 * put on, before the page paints), slid in or out as a drag slides it. A pane a drag is
 * shutting (`data-shutting`, not this slide's), one over the others and one with others
 * on both sides are left as they are, as is every pane where the page asks for less
 * motion, or cannot animate.
 */
export function slideToggled(pane: HTMLElement): void {
  const split = pane.parentElement;
  const under = toggling.get(pane);
  if (!split || pane.dataset.float === "over") return under?.end();
  if (pane.dataset.shutting && !under) return;
  const opening = !pane.hidden;
  // Turned back midway: on from where it has got to.
  const from = under ? pastNow(pane) : 0;
  under?.end();

  if (still(pane) || typeof pane.animate !== "function") return;
  /*
   * Shut, it is kept in the layout as it was, `display` and all, out of reach (`inert`),
   * until it is out of sight (`data-split-leaving`). Its `hidden` is left as the page set
   * it: the page's. Its `display` is inline and important, as a page's stylesheet may
   * hide `[hidden]` with an `!important` of its own (Tailwind's preflight does).
   */
  const own = {
    display: pane.style.getPropertyValue("display"),
    priority: pane.style.getPropertyPriority("display"),
  };
  let inert = false;
  if (!opening) {
    pane.hidden = false;
    const display = getComputedStyle(pane).display;
    pane.hidden = true;
    if (display === "none") return;
    inert = !pane.hasAttribute("inert");
    pane.setAttribute(LEAVING, "");
    pane.style.setProperty("display", display, "important");
    if (inert) pane.setAttribute("inert", "");
  }
  const found = toggledLimits(pane, split);
  const restore = () => {
    if (opening || !pane.hasAttribute(LEAVING)) return;
    pane.style.setProperty("display", own.display, own.priority);
    pane.removeAttribute(LEAVING);
    if (inert) pane.removeAttribute("inert");
  };
  if (!found) return restore();

  const travel = toggledTravel(found);
  const start = opening ? (under ? from : travel) : from;
  const motions = glide(
    found,
    start,
    opening ? 0 : travel,
    SLIDE_MS,
    SLIDE_EASE,
  );
  const end = () => {
    if (toggling.get(pane)?.end !== end) return;
    toggling.delete(pane);
    motions.forEach((motion) => motion.cancel());
    restore();
    unslide(pane, split);
  };
  toggling.set(pane, { motions, end });
  if (!motions.length) return end();
  settled(motions).then(end, () => undefined);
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
