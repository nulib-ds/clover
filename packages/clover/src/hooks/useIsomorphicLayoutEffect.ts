import { useEffect, useLayoutEffect } from "react";

/**
 * A layout effect in the browser, an effect on the server (where there is no layout). The
 * templates take it from `@nulib/clover/templates` (`components/Split/useSlide.ts`).
 */
export const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
