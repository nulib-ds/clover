import { useEffect, useState } from "react";

import { getCloverRoot, getFullscreenElement } from "../lib/fullscreen";

/**
 * What takes focus from the way out as it goes, the first of these in its Body that can:
 * the Full screen control, in the row or a recording's transport; the view, where that
 * control is not shown or waits behind More; and what opens the view, where a
 * placeholder's still hides it.
 */
const NEXT = [
  '[id^="fullPage-"], [data-button="fullscreen"]',
  ".clover-canvas-viewport",
  ".clover-canvas-placeholder-toggle",
];

/**
 * Whether `element`, a Canvas's or a Scene's figure, offers the way out of full screen
 * (`ExitFullscreen`): it is full screen itself, or it is the first in the Root that is
 * (`getCloverRoot`; Mat, 2026-10-29), so one way out shows, at its Body's top left,
 * wherever full screen was asked from.
 *
 * It goes as full screen does, however that is left: by it, by Escape, by the browser's own
 * way out. Focus on it would go with it, to the page, so it is handed on first (WCAG
 * 2.4.3): here, not once it is hidden, as Chromium lets go of an element's focus in the
 * moment it is hidden, before any effect runs.
 */
export default function useFullscreenExit(
  element: HTMLElement | null,
): boolean {
  const [offered, setOffered] = useState(false);

  useEffect(() => {
    if (!element) return;

    const sync = () => {
      const shown = getFullscreenElement();
      const offers =
        shown === element ||
        (Boolean(shown) &&
          getCloverRoot(element) === shown &&
          shown?.querySelector(".clover-canvas") === element);
      if (
        !offers &&
        document.activeElement ===
          element.querySelector(".clover-canvas-exit-full-screen")
      )
        NEXT.some((selector) => {
          const next = element.querySelector<HTMLElement>(selector);
          // Into sight too: Chromium itself may leave the page further down than it was.
          next?.focus();
          return document.activeElement === next;
        });
      setOffered(offers);
    };
    sync();

    // The prefixed event is Safari's; both are harmless to listen for.
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);

    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, [element]);

  return offered;
}
