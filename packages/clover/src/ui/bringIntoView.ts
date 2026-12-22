import { usingKeys } from "./radioPick";

/*
 * Bringing an entry into view within the list that scrolls it: Annotations' picked entry
 * and Canvas groups, Transcript's playing cue. Never the page itself, which a reader may
 * have scrolled elsewhere (`scrollIntoView` moves every scrolling box around it, the page
 * too). Nor while the entry is hidden: a closed section stays mounted, its list still
 * following the recording, and an entry laid out nowhere would read as above the box,
 * scrolling the Panel around it, and the section open there, to its top (Mat, 2026-11-09:
 * "the autofollow breaks out of its own section").
 */

/**
 * The box that scrolls an element, short of the page itself, which is never moved: the
 * nearest around it that scrolls its content (`overflow` auto or scroll) and has more of
 * it than it shows. One that shows all of it, as a box that grows with its content does
 * (a held part's list where nothing holds the part to a height), scrolls nothing, and is
 * passed over for the box around it.
 */
export function scrollerOf(node: Element): HTMLElement | null {
  for (
    let at = node.parentElement;
    at && at !== document.body;
    at = at.parentElement
  ) {
    if (
      /auto|scroll/.test(getComputedStyle(at).overflowY) &&
      at.scrollHeight > at.clientHeight
    )
      return at;
  }
  return null;
}

/**
 * Moves the box that scrolls `target` so it sits at its top (`start`), or just into view
 * (`nearest`), as clear of the box's edges as a browser keeps what it scrolls to (the
 * target's scroll margins and the box's scroll padding: an open section's `s`), and
 * smoothly unless the reader asks for less motion, or at once (`jump`: a section just
 * shown, which should open where its entry is).
 */
export function bringIntoView(
  target: HTMLElement,
  where: "start" | "nearest",
  jump = false,
) {
  if (target.closest("[hidden]")) return;
  const scroller = scrollerOf(target);
  if (!scroller) return;
  const style = getComputedStyle(target);
  const room = getComputedStyle(scroller);
  const above =
    (parseFloat(style.scrollMarginTop) || 0) +
    (parseFloat(room.scrollPaddingTop) || 0);
  const below =
    (parseFloat(style.scrollMarginBottom) || 0) +
    (parseFloat(room.scrollPaddingBottom) || 0);
  const box = target.getBoundingClientRect();
  const port = scroller.getBoundingClientRect();
  const top = box.top - port.top - above;
  const bottom = box.bottom - port.bottom + below;
  const by =
    where === "start" || top < 0 ? top : bottom > 0 ? Math.min(bottom, top) : 0;
  if (Math.abs(by) < 1) return;
  const still =
    jump || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  scroller.scrollBy({ top: by, behavior: still ? "auto" : "smooth" });
}

/**
 * For a list of rows (Search's results, a Transcript's cues, a Canvas's menu), on its
 * `onFocus`: the row whose radio takes the keyboard's focus comes to rest whole in sight,
 * in every box that scrolls it and the window, as clear of their edges as their scroll
 * padding keeps it (`scrollIntoView`, as the browser's own focus moves the page too). A
 * browser brings what takes focus only so far, each in its own way: Firefox moves nothing
 * for a row in sight in part, so it leaves the row's edge past the box's (WCAG 2.4.11);
 * WebKit scrolls the page only as far as the radio, lying over the row (`Panel/Rows.css`),
 * needs, leaving a row its box then brings into view under the window's foot, where the
 * box runs past it. The keyboard's focus is a list's keys in use (`usingKeys`), as WebKit
 * shows no focus an arrow key moved where a press brought it first, or focus that shows
 * (Tab's); or what the list itself says (`byKey`: a menu, whose plain radios' focus WebKit
 * never shows once an arrow key moves it). A press moves nothing under the pointer.
 *
 * Then again for some frames more, while the row still holds the focus: a row painted
 * only near view (`content-visibility`) takes its own height once it is there, in place
 * of the one kept for it, which moves the rows after it, and WebKit, under load, takes
 * some frames to (a row above the one in focus grew 14px 50ms on, seen 2026-12-12).
 */
export function keepRowClear(
  event: { target: EventTarget | null },
  byKey = usingKeys() || focusShows(event.target as Element),
) {
  const row = (event.target as Element).closest("label");
  if (!row || !byKey) return;
  let frames = SETTLING;
  const clear = () => {
    if (!row.contains(document.activeElement)) return;
    row.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    if (--frames) requestAnimationFrame(clear);
  };
  clear();
}

/** The frames a row in focus is kept in sight while the rows around it settle. */
const SETTLING = 10;

/** Whether an element's focus shows: taken to, where a document cannot say. */
function focusShows(element: Element) {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}
