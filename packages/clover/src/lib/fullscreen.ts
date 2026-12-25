/**
 * The Fullscreen API, with Safari's prefixes and a way to find Clover's own root.
 *
 * Full screen is always asked of Clover's root rather than the drawing surface, so the
 * controls, the transport and any panel beside the Canvas stay on screen with it.
 */

import { needStandIns } from "./needStandIns";

type PrefixedElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type PrefixedDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};

/** The root filling the window where the Fullscreen API is missing (`fillWindow`). */
let filled: HTMLElement | null = null;
let restoreOverflow = "";
let madeInert: Element[] = [];
let removal: MutationObserver | null = null;

/** The element currently full screen, or filling the window in its place. */
export const getFullscreenElement = (): Element | null => {
  if (typeof document === "undefined") return null;
  const doc = document as PrefixedDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? filled;
};

/**
 * Whether an element (Clover's root) can go full screen. False on iPhone Safari, which
 * offers full screen to a `<video>` alone, and in a frame not allowed it.
 */
export const isFullscreenSupported = (): boolean => {
  if (typeof document === "undefined") return false;
  const doc = document as PrefixedDocument;
  return Boolean(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled);
};

/**
 * What goes full screen, found from an element inside it: the Root a Canvas is in, a
 * template's Viewer or a page's own layout, so a reader goes on through the resource
 * there, its Items and Panel too (Mat, 2026-10-29); else the Canvas, on its own. Not
 * across a `<dialog>` in the Root (a page's own modal one): full screen over it would
 * hide the dialog, so its Canvas goes alone. The Gallery's lightbox is a layer in its
 * Root, not a `<dialog>`: the Root goes, the lightbox filling it.
 */
export const getCloverRoot = (from: Element | null): HTMLElement | null => {
  const root = from?.closest(".clover-root");
  const dialog = from?.closest("dialog");
  if (root && !(dialog && root.contains(dialog))) return root as HTMLElement;
  return (from?.closest(".clover-canvas") as HTMLElement | null) ?? null;
};

const onKeyDown = (event: KeyboardEvent) => {
  if (event.key === "Escape" && !event.defaultPrevented) leaveWindow();
};

/**
 * Full screen's stand-in where an element cannot have it (iPhone Safari, a frame not
 * allowed it), as OpenSeadragon's full page is: the root fixed over the window
 * (`data-fill-screen`, styled with `:fullscreen`) and the page under it kept from
 * scrolling. Under an ancestor with a `transform`, `filter` or `contain`, `fixed` fills
 * that ancestor instead of the window. It announces itself with `fullscreenchange`, so everything that follows
 * full screen follows this too.
 */
const fillWindow = (root: HTMLElement) => {
  filled = root;
  root.setAttribute("data-fill-screen", "");
  restoreOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";
  // What it covers is out of reach, so focus and a screen reader stay in it (2.4.3).
  needStandIns();
  for (let at: Element = root; at.parentElement; at = at.parentElement)
    for (const sibling of at.parentElement.children)
      if (sibling !== at && !sibling.hasAttribute("inert")) {
        sibling.setAttribute("inert", "");
        madeInert.push(sibling);
      }
  // A root taken off the page while it fills the window gives the page back.
  removal = new MutationObserver(() => {
    if (!root.isConnected) leaveWindow();
  });
  removal.observe(document, { childList: true, subtree: true });
  document.addEventListener("keydown", onKeyDown);
  document.dispatchEvent(new Event("fullscreenchange"));
};

const leaveWindow = () => {
  if (!filled) return;
  filled.removeAttribute("data-fill-screen");
  filled = null;
  document.documentElement.style.overflow = restoreOverflow;
  for (const element of madeInert) element.removeAttribute("inert");
  madeInert = [];
  removal?.disconnect();
  removal = null;
  document.removeEventListener("keydown", onKeyDown);
  document.dispatchEvent(new Event("fullscreenchange"));
};

/**
 * Enter or leave full screen for the Clover root containing `from`.
 *
 * Must be called from within a user gesture — browsers reject a request that is not, and they
 * reject it silently enough that routing it through state and an effect can lose it.
 *
 * A refusal is swallowed rather than left to surface as an unhandled promise rejection. A
 * browser may decline for reasons that have nothing to do with the click: a permissions
 * policy, an embedded frame that was never allowed full screen.
 */
export const toggleFullscreen = async (
  from: Element | null,
  /**
   * What may go full screen instead where the root cannot (iPhone Safari), called within
   * the same press: a transport hands its video to the system player
   * (`enterNativeFullscreen`, `lib/videoFullscreen.ts`). Without it, the root fills the
   * window (`fillWindow`).
   */
  alone?: (from: Element) => void,
) => {
  const root = getCloverRoot(from);
  if (!root) return;

  try {
    if (filled) {
      leaveWindow();
      return;
    }
    if (getFullscreenElement()) {
      const doc = document as PrefixedDocument;
      await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.());
      return;
    }

    if (!isFullscreenSupported()) {
      // iPhone: a video alone, in the system player, which it leaves by its own Done
      // button; anything else fills the window.
      if (alone && from) alone(from);
      else fillWindow(root);
      return;
    }
    const element = root as PrefixedElement;
    await (element.requestFullscreen?.() ??
      element.webkitRequestFullscreen?.());
  } catch {
    // Declined. Nothing to undo — the reader stays where they were.
  }
};
