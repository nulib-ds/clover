/*
 * A box that scrolls is no Tab stop where it holds stops of its own: a strip of
 * thumbnails, a menu, Document's column of pages. Firefox makes a stop of any box that
 * scrolls and says nothing of it (no `tabindex`), whatever the box holds, and in many of
 * Clover's nothing showed where the focus was, what is around the box cutting the
 * browser's ring off (WCAG 2.4.7; seen 2026-12-22). Out of the Tab order it scrolls as it
 * did, by the keys pressed in it too.
 *
 * Never for a box that may hold words alone, which the keyboard has to reach to scroll
 * (WCAG 2.1.1): that one is a stop on purpose while it scrolls, named and with Clover's
 * ring, as an accordion's open section is (`markScrolls`, `Sections.tsx`).
 */

/**
 * A press passes by the box, as it does one with no `tabindex`. With its -1 there, a press
 * on the box's ground would focus it, and the next Tab go to its first stop and scroll it
 * back there, in Chromium and Firefox, rather than on from the place pressed. So it is
 * gone while the browser moves the focus, which it does by the `mousedown` that comes
 * right after a mouse's `pointerdown`.
 *
 * Never by a listener for `mousedown` itself: browsers tell a screen reader that a box
 * with one of its own can be clicked, and NVDA says "clickable" of it. As an element,
 * where each listener is on its box (Preact), every one of these would be.
 */
function letPressPass({
  currentTarget,
}: {
  currentTarget: EventTarget | null;
}) {
  const box = currentTarget as HTMLElement;
  // A page's own `tabindex` is the page's.
  if (box.getAttribute("tabindex") !== "-1") return;
  box.removeAttribute("tabindex");
  setTimeout(() => (box.tabIndex = -1));
}

/** Its props: `<div {...noTabStop}>`. */
export const noTabStop = { tabIndex: -1, onPointerDownCapture: letPressPass };

/**
 * The same for an element drawn elsewhere (the page's own, MapLibre's), until what it
 * returns is called. One with a `tabindex` already is left as it is.
 */
export function takeTabStop(box: HTMLElement) {
  if (box.hasAttribute("tabindex")) return;
  box.tabIndex = -1;
  box.addEventListener("pointerdown", letPressPass, true);
  return () => {
    box.removeAttribute("tabindex");
    box.removeEventListener("pointerdown", letPressPass, true);
  };
}
