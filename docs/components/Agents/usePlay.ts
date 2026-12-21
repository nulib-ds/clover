import { type RefObject, useEffect } from "react";

/** How much of a conversation is in view before it plays: half of it, or a third of the window. */
const SEEN = 0.5;
const SEEN_OF_WINDOW = 1 / 3;

/**
 * A conversation that plays once as it comes into view (`Talk.tsx`): its pieces come in,
 * each at its moment, the first time enough of it is in view, and at once where focus
 * comes into it first. Only one wholly below the window as the page opens is held back for
 * it (`data-armed`), so nothing on screen goes and comes again, and nothing is held where
 * scripts do not run or less motion is asked for (`Agents.module.css` holds back nothing
 * then either). Once played (`data-play`, `now` where focus came first), it stays until
 * the page loads again, never by the scroll's own position, as the homepage's strokes do
 * (`Swoosh.tsx`). One the page is not showing (`live` false, an example not chosen) waits
 * until it is, and is held back then only if it has not played and is below the window.
 */
export function usePlay(ref: RefObject<HTMLElement | null>, live = true) {
  useEffect(() => {
    const element = ref.current;
    if (!element || !live) return;
    if (element.hasAttribute("data-play")) return;
    if (typeof IntersectionObserver === "undefined") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (element.getBoundingClientRect().top < innerHeight) return;
    element.setAttribute("data-armed", "");
    const play = (now: boolean) => {
      element.setAttribute("data-play", now ? "now" : "");
      stop();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const seen = entries.some(
          ({ isIntersecting, intersectionRatio, intersectionRect }) =>
            isIntersecting &&
            (intersectionRatio >= SEEN ||
              intersectionRect.height >= innerHeight * SEEN_OF_WINDOW),
        );
        if (seen) play(false);
      },
      { threshold: [0, 0.1, 0.2, 0.3, 0.4, SEEN, 0.75, 1] },
    );
    const focused = () => play(true);
    const stop = () => {
      observer.disconnect();
      element.removeEventListener("focusin", focused);
    };
    observer.observe(element);
    element.addEventListener("focusin", focused);
    return () => {
      stop();
      // Put away before it played: nothing is held back when it comes on again in view.
      if (!element.hasAttribute("data-play"))
        element.removeAttribute("data-armed");
    };
  }, [ref, live]);
}
