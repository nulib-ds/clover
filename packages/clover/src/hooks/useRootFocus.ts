import {
  type RefObject,
  useCallback,
  useRef,
  useSyncExternalStore,
} from "react";

import type { Clover } from "../core/clover";
import { hasFocus, useKeptFocus, viewIn } from "./useKeptFocus";

/**
 * What takes focus in a Root with no Body: of what shows its own resource, never another's,
 * a Root's inside it or that of a part that loads one for itself (`.clover-loaded`).
 */
const PART =
  ":is([role=alert][tabindex], .clover-canvas-viewport, [role=option][tabindex='0']):not(:scope .clover-root *, .clover-loaded *)";

/**
 * Keeps focus in a Root as its resource changes, and its view (WCAG 2.4.3, N85). Focus on what
 * goes with the last (a view, a thumbnail, a link in the Panel) goes to what comes, the view or
 * the alert, and never to the page. The Body does it for the resource (`own`), and it waits
 * there meanwhile. The Root does it as the view changes too, after every part in it: for the
 * Body's view, where it has one, and with none in sight (a Gallery's grid, a Canvas or a
 * Timeline by itself), for a view or a list, waiting itself until one comes. `within` is the
 * Body's box, or any element of the Root's.
 */
export function useRootFocus(
  { store, body }: Clover,
  within: RefObject<HTMLElement | null>,
  own?: boolean,
) {
  const root = () => within.current?.closest<HTMLElement>(".clover-root");
  // What shows: a Manifest, or a view of it, else why there is none.
  const now = () => {
    const { manifest, canvasId, status } = store.get();
    return (own ? manifest : canvasId) ?? status;
  };
  // What came as focus was in the Root: read before any part of it renders, as Preact may
  // render some of them before this one. As this renders too, where it came too late to hear.
  const held = useRef<unknown>(undefined);
  const shown = useSyncExternalStore(
    useCallback(
      (listener) => {
        let last = now();
        return store.subscribe(() => {
          if (last !== (last = now())) held.current = hasFocus(root()) && last;
          listener();
        });
      },
      [store], // eslint-disable-line react-hooks/exhaustive-deps
    ),
    now,
    now,
  );
  useKeptFocus(
    [shown],
    held.current === shown || hasFocus(root()),
    () => {
      // A Body just gone is still the Root's for a moment.
      const box = own ? within.current : body.get();
      return box?.isConnected ? viewIn(box) : viewIn(root(), PART);
    },
    true,
  );
}
