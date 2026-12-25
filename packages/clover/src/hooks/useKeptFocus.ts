import { type DependencyList, type RefObject, useRef } from "react";

import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";

/**
 * Keeps focus as what shows changes: focus that was on the last of it (`had`) goes to `next`
 * as it goes, never to the page (WCAG 2.4.3). `had` is read while the last is still there, as
 * the render that changes it begins (`hasFocus`). `shown` tells one from the next, as an
 * effect's dependencies do: focus lost at any other time is left to the part it was in.
 */
export function useKeptFocus(
  shown: DependencyList,
  had: boolean | undefined,
  next: () => HTMLElement | null | undefined,
  preventScroll?: boolean,
) {
  /*
   * At once, and again once every part has rendered: Preact renders them one at a time, and
   * what had focus may go with one after this. In the same turn, so focus is never seen on the
   * page, and focus the person takes off it next is not brought back. `shown`, given whole,
   * alone says when.
   */
  useIsomorphicLayoutEffect(() => {
    if (!had) return;
    const give = () => giveFocus(next(), preventScroll);
    give();
    queueMicrotask(give);
  }, shown); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Whether focus is in an element, or on it. */
export const hasFocus = (within: Element | null | undefined) =>
  within?.contains(within.ownerDocument.activeElement);

/**
 * Focus given to `next` where it is free: on the page, or where it waits for what comes, on
 * the Body or the Root around `next` (`useRootFocus`). Focus put somewhere else meanwhile
 * stays. Under a drawer, which keeps `next` out of reach, the drawer has it: its first
 * control, its close button.
 */
export function giveFocus(
  next: HTMLElement | null | undefined,
  preventScroll?: boolean,
) {
  const under = next?.closest("[inert]")?.parentElement;
  if (under) {
    next = under.querySelector<HTMLElement>(
      ':scope > [data-float="over"][data-open="true"]',
    );
    next = next?.querySelector<HTMLElement>("button") ?? next;
  }
  if (!next) return;
  const { activeElement: on } = next.ownerDocument;
  if (!on?.matches("body, .clover-body, .clover-root") || !on.contains(next))
    return;
  /*
   * A Root is no stop, and takes focus only with a `tabindex`, for as long as it has focus:
   * left with one, it would take each press of a button in Safari, which focuses none.
   */
  if (next.tabIndex < 0 && !next.hasAttribute("tabindex")) {
    next.tabIndex = -1;
    next.addEventListener("blur", release);
  }
  // A view held back behind its still is in sight only while it has focus (`Canvas.css`).
  next.style.visibility = "visible";
  next.focus({ preventScroll });
  next.style.visibility = "";
}

/** Not as the window's focus goes, and the page's stays. */
function release(this: HTMLElement) {
  if (!hasFocus(this)) this.removeAttribute("tabindex");
}

/** The element of a view that takes focus: its viewport, or the alert in its place. */
export type ViewHost = RefObject<HTMLDivElement | null>;

/**
 * The same for a place that shows one view at a time (`CanvasView`): focus in the view, or on
 * the alert in its place, goes to `host`, which whatever follows it there is given.
 */
export const useKeptView = (shown: DependencyList, host?: ViewHost) =>
  useKeptFocus(
    shown,
    hasFocus(host?.current?.closest(".clover-canvas, [role=alert]")),
    () => host?.current,
    true,
  );

/**
 * The same for a part that shows its Root's view, what it is handed, or what it loads for
 * itself, each by a view of its own (`by`): the `host` to give whichever shows, and the box
 * that holds its place until it comes (`CanvasPending`).
 */
export function useKeptPart(by: DependencyList) {
  const host: ViewHost = useRef(null);
  useKeptView(by, host);
  return host;
}

/**
 * What takes focus in a Body: the alert that says why it has no view (one said over a view
 * takes none), else its view, else the Body itself; and the Body while it loads the next,
 * whose view, kept up and empty, is said by its name as it comes. So too in a Root with no
 * Body, which has a list's stop besides (`which`).
 */
export const viewIn = (
  within: HTMLElement | null | undefined,
  which = "[role=alert][tabindex], .clover-canvas-viewport",
) =>
  (within?.getAttribute("aria-busy") !== "true" &&
    within?.querySelector<HTMLElement>(which)) ||
  within;
