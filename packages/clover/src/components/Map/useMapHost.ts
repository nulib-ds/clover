import { useRef } from "react";

import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";

/** What a map over it covers, while it says one fills it: a Canvas, Document's pages. */
const COVERED =
  '.clover-canvas[data-place="swapped"], .clover-template-document-main[data-map]';

/**
 * Says something of a map on what lays it over other content (`data-map-host`) and on what
 * it covers there, for their styles: the one comes into sight and the other goes as the
 * map comes in (`Map.css`, `Body/Caption.css`). By the script, never by `:has()`, which
 * not every browser Clover is built for reads: the Canvas under the map stayed there, its
 * controls over the map's (N86).
 *
 * `filling` is false while the map is small, in its box, covering nothing; what holds it
 * says which in the same change.
 */
export function useMapHost(
  map: HTMLElement | null,
  name: "data-map-in" | "data-map-held",
  value: string | false,
  filling: boolean,
) {
  const told = useRef<(Element | null | undefined)[]>([]);
  /*
   * Let go only once it no longer holds: taken away and said again as the two trade
   * places, it hid what lays the map as its button took the focus (WCAG 2.4.3).
   */
  useIsomorphicLayoutEffect(() => {
    const host = value !== false && map?.closest("[data-map-host]");
    const now = host ? [host, host.parentElement?.closest(COVERED)] : [];
    for (const element of told.current)
      if (!now.includes(element)) element?.removeAttribute(name);
    for (const element of now) element?.setAttribute(name, `${value}`);
    told.current = now;
  }, [map, name, value, filling]);
  useIsomorphicLayoutEffect(
    () => () => {
      for (const element of told.current) element?.removeAttribute(name);
    },
    [name],
  );
}
