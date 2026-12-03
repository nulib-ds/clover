/*
 * Bringing an entry into view within the list that scrolls it: Annotations' picked entry
 * and Canvas groups, Transcript's playing cue. Never the page itself, which a reader may
 * have scrolled elsewhere (`scrollIntoView` moves every scrolling box around it, the page
 * too). Nor while the entry is hidden: a closed section stays mounted, its list still
 * following the recording, and an entry laid out nowhere would read as above the box,
 * scrolling the Panel around it, and the section open there, to its top (Mat, 2026-11-09:
 * "the autofollow breaks out of its own section").
 */

/** The box that scrolls an element, short of the page itself, which is never moved. */
export function scrollerOf(node: Element): HTMLElement | null {
  for (
    let at = node.parentElement;
    at && at !== document.body;
    at = at.parentElement
  ) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return null;
}

/**
 * Moves `scroller` so `target` sits at its top (`start`), or just into view (`nearest`),
 * clear of what it keeps clear of (the target's scroll margins: an accordion's stuck
 * headings), and smoothly unless the reader asks for less motion, or at once (`jump`:
 * a section just shown, which should open where its entry is). The page itself only
 * where it is what scrolls the target and the caller says so (`page`: what holds the
 * keyboard's focus, which a browser moves the page for too).
 */
export function bringIntoView(
  target: HTMLElement,
  where: "start" | "nearest",
  jump = false,
  page = false,
) {
  if (target.closest("[hidden]")) return;
  const scroller = scrollerOf(target);
  if (!scroller && !page) return;
  const style = getComputedStyle(target);
  const above = parseFloat(style.scrollMarginTop) || 0;
  const below = parseFloat(style.scrollMarginBottom) || 0;
  const box = target.getBoundingClientRect();
  const port = scroller?.getBoundingClientRect() ?? {
    top: 0,
    bottom: window.innerHeight,
  };
  const top = box.top - port.top - above;
  const bottom = box.bottom - port.bottom + below;
  const by =
    where === "start" || top < 0 ? top : bottom > 0 ? Math.min(bottom, top) : 0;
  if (Math.abs(by) < 1) return;
  const still =
    jump || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  (scroller ?? window).scrollBy({
    top: by,
    behavior: still ? "auto" : "smooth",
  });
}

/**
 * For a list with something held over it (`sticky`: Search's field, a Transcript's), on
 * its `onFocus`: the row whose radio takes the keyboard's focus comes to rest whole,
 * clear of it, by the row's own scroll margin, at once. A browser brings what takes
 * focus into the box that scrolls it and no further, each in its own way: Chromium moves
 * nothing for a row inside the box, however much of it the field covers, and Firefox
 * nothing for one in sight in part, so it leaves a row's edge under the field or past
 * the box's foot (WCAG 2.4.11). A press, whose focus does not show, moves nothing under
 * the pointer. Where the page itself scrolls the list, the field is held at the window's
 * top, and the page is what moves, as a browser's own focus moves it.
 *
 * Then again over the next two frames, while the row still holds the focus: a row
 * painted only near view (`content-visibility`) takes its own height a frame after it
 * comes there, in place of the one kept for it, which moves the rows after it.
 */
export function keepRowClear(event: { target: Element }) {
  const row = event.target.closest("label");
  let shows = true;
  try {
    shows = event.target.matches(":focus-visible");
  } catch {
    // Not known here (a document without it): taken to show.
  }
  if (!row || !shows) return;
  let frames = 3;
  const clear = () => {
    if (!row.contains(document.activeElement)) return;
    bringIntoView(row, "nearest", true, true);
    if (--frames) requestAnimationFrame(clear);
  };
  clear();
}
