/*
 * How a pane moves as it is dragged out of the way, a floating pane swiped off its edge
 * (`dragToClose.ts`) and a pane beside the others dragged on past its narrowest
 * (`shutting.ts`) alike, so the two feel one, each loaded as a drag could use it.
 */

import { SLIDE_MS } from "./useSlide";

/** Long enough for a panel's slide (`useSlide.ts`); it is `hidden` once out of sight. */
export { SLIDE_MS };

/** The slide's own easing (`Split.css`), which a pane let go short of closing springs back by. */
export const SLIDE_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/** A flick this fast toward its edge closes a pane however short, in pixels a millisecond. */
export const FLICK = 0.5;

/** How long before it is let go a move still counts toward a press's speed. */
const RECENT_MS = 100;

/**
 * How fast a press was going as it was let go, `at`, in pixels a millisecond: from its
 * moves (`[time, position]`) in the last `RECENT_MS`, so a pointer held still before it
 * lets go is no flick. Of one move alone in that time, from the move before it.
 */
export function speedAt(moves: Array<[number, number]>, at: number) {
  const first = moves.findIndex(([time]) => at - time <= RECENT_MS);
  if (first < 0) return 0;
  const recent = moves.slice(
    first === moves.length - 1 ? Math.max(0, first - 1) : first,
  );
  if (recent.length < 2) return 0;
  const [t0, x0] = recent[0];
  const [t1, x1] = recent[recent.length - 1];
  return t1 > t0 ? (x1 - x0) / (t1 - t0) : 0;
}

/**
 * Let go to close, it goes the rest of the way at the pointer's own speed, slowing evenly
 * to rest at the edge, as a thrown drawer does (Mat, 2026-10-31: "that smooth app feel"):
 * an ease out that starts at twice its average speed, so it takes twice the rest of the
 * way over the pointer's speed, from 120ms to its slide's, after which it is hidden.
 */
export const EXIT_EASE = "cubic-bezier(0.33, 0.67, 0.67, 1)";

/** How long a pane takes over the `rest` of its way out at `speed` (`EXIT_EASE`). */
export const exitMs = (rest: number, speed: number) =>
  Math.min(SLIDE_MS, Math.max(120, (2 * rest) / Math.max(speed, 0.001)));

/** Where the page asks for less motion, a pane finishes at once. */
export const still = (of: Element) =>
  Boolean(
    of.ownerDocument.defaultView?.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches,
  );
