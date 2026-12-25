import { act } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { onTestFinished, vi } from "vitest";

/*
 * `useLoaded`, with the controls' tray (`ImageControls`) on its way for as long as a test
 * holds it. A module comes once in a file, so holding its import would serve one test alone:
 *
 *     vi.mock("../../hooks/useLoaded", () => import("./testing/lateTray"));
 */
const { useLoaded: useModule } = await vi.importActual<
  typeof import("../../../hooks/useLoaded")
>("../../../hooks/useLoaded");

let isHeld = false;
const listeners = new Set<() => void>();
const hold = (held: boolean) => {
  isHeld = held;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Holds the tray's code back, for this test alone, until what it gives is called. */
export function holdTray() {
  hold(true);
  onTestFinished(() => hold(false));
  return () => act(() => hold(false));
}

export const useLoaded: typeof useModule = (load, needed) => {
  const late = useSyncExternalStore(subscribe, () => isHeld);
  const came = useModule(load, needed);
  return late && came && "ImageControls" in (came as object) ? null : came;
};
