import { useSyncExternalStore } from "react";

import { type ExampleKey, FIRST } from "./focuses";

/*
 * The example AI + MCP's first three stories show (`focuses.ts`), chosen above them
 * (`ExamplePicker.tsx`) and read by each story's conversation (`FocusExample.tsx`), which
 * are apart on the page, so it is kept here and not in a component: one choice for the
 * page, lasting the visit, never stored.
 */
let chosen: ExampleKey = FIRST;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Shows another example in each story. */
export function choose(key: ExampleKey) {
  if (key === chosen) return;
  chosen = key;
  listeners.forEach((listener) => listener());
}

/** The example chosen: the first as the page is built, and until it hydrates. */
export const useChosen = () =>
  useSyncExternalStore(
    subscribe,
    () => chosen,
    () => FIRST,
  );
