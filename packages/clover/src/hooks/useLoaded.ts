import { useEffect, useState, useSyncExternalStore } from "react";

const loaded = new WeakMap<() => Promise<unknown>, unknown>();
const never = () => () => undefined;
const none = () => null;

/**
 * A module loaded on demand: null until `needed` first holds and the module arrives, then
 * the module, at once, for every component that asks for it after. Ask as soon as it may
 * be needed (a Canvas with a Choice, not the press that opens its menu), so it is there
 * before it is used, and what it draws is drawn without a wait. A menu only its control
 * opens may ask as the control is pointed at, focused or pressed (`Button`'s
 * `onPrepare`), where asking sooner would load it on every page that never opens it: the
 * annotations menu (Mat, 2026-11-20). A part a server drew has none as it is taken up, as
 * no server loads one, though it is here already: React compares what it draws with the page.
 *
 * `load` must be one function for the module (a constant, `() => import("./Menu")`): it is
 * what the loaded module is kept under.
 */
export function useLoaded<T>(
  load: () => Promise<T>,
  needed: boolean,
): T | null {
  const [, setCame] = useState(false);
  const came = useSyncExternalStore(
    never,
    () => (loaded.get(load) as T | undefined) ?? null,
    none,
  );
  useEffect(() => {
    if (!needed || came) return;
    let live = true;
    load().then(
      (arrived) => {
        loaded.set(load, arrived);
        if (live) setCame(true);
      },
      // Unreachable (offline, a blocked chunk): what it would draw stays undrawn.
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [load, needed, came]);
  return came;
}
