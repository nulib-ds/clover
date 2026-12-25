import React from "react";

import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import { type ViewHost, giveFocus, hasFocus } from "../../hooks/useKeptFocus";
import { Loading } from "../../ui/Loading";

/**
 * A Body's box with nothing yet to draw, a Canvas's or a Scene's: its own background,
 * the loading mark along its top, and `aria-busy`, as a Canvas loading its images shows.
 * Never an empty box. Focus that waits on it goes to what takes its place (`host`), never
 * to the page (WCAG 2.4.3).
 */
export function CanvasPending({ host }: { host?: ViewHost }) {
  // As it goes itself: Preact takes a fallback away before it renders what it stood for.
  useIsomorphicLayoutEffect(
    () => () => {
      if (hasFocus(host?.current))
        queueMicrotask(() => giveFocus(host?.current, true));
    },
    [host],
  );
  return (
    <div
      ref={host}
      className="clover-canvas"
      data-status="loading"
      aria-busy="true"
    >
      <Loading overlay />
    </div>
  );
}
