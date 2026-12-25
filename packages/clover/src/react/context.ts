import type React from "react";
import { createContext, useContext, useRef, useSyncExternalStore } from "react";

import type { BodyRenderer } from "../components/Body/renderers";
import type { Clover, CloverState } from "../core/clover";
import type { Container } from "../core/presentation";
import type { GestureOptions } from "../lib/renderer/input/GestureController";

/**
 * The Clover a `Root` owns, and the language it reads IIIF text in. The context value is
 * set once per Root (and when `language` changes), so parts never re-render through it:
 * they subscribe to the store for exactly what they read.
 */
export interface CloverContextValue {
  clover: Clover;
  language?: string;
  /**
   * The reader chose a language to read IIIF text in (About's languages): every part
   * inside reads in it, until the Root is given another `language`.
   */
  chooseLanguage?: (tag: string) => void;
  /**
   * Whether a language toggle of the Root's is drawn (About's, `LanguageToggle`), so the
   * parts that would offer their own (an annotation set's languages, a Transcript's
   * caption files) follow it instead; `drawsToggle` says one is, until its cleanup runs.
   */
  toggleDrawn?: boolean;
  drawsToggle?: () => () => void;
  /** Renderers of the host's own, for `Body` to draw some views with. */
  renderers?: BodyRenderer[];
  /**
   * The Root's `gestures`: what a Canvas's, a Scene's and a Map's own leave unset, for
   * every one inside (`cooperative`, `scrollToZoom`, and the Canvas's others).
   */
  gestures?: Partial<GestureOptions>;
  /**
   * The Root's `annotationNumbers`: whether the page numbers its annotations, on every
   * Canvas inside that leaves it unset and in the Annotations list.
   */
  annotationNumbers?: boolean;
  /**
   * The Root's `print`: whether every Download inside offers Print, and what a press of
   * one tells the page first, the Canvases it prints (`onPrint`).
   */
  print?: boolean;
  onPrint?: (
    canvases: Container[],
    event: React.MouseEvent<HTMLElement>,
  ) => void;
}

export const CloverContext = createContext<CloverContextValue | null>(null);

/** The Clover of the nearest `Root`, or null outside one. */
export function useOptionalClover(): CloverContextValue | null {
  return useContext(CloverContext);
}

/** The Clover of the nearest `Root`. Throws outside one, naming the part. */
export function useClover(part = "This part"): CloverContextValue {
  const value = useContext(CloverContext);
  if (!value) {
    throw new Error(`${part} must be rendered inside <Clover.Root>.`);
  }
  return value;
}

/**
 * A value derived from the store, re-rendering only when it changes. Selectors should
 * return the same object for the same state (the core's are memoized), or pass `isEqual`.
 *
 * A part a server drew reads first what the server had, the state the store began with:
 * the part's code may come once the Root has loaded, and React compares what it draws
 * with the page.
 */
export function useCloverSelector<Value>(
  selector: (state: CloverState) => Value,
  isEqual: (a: Value, b: Value) => boolean = Object.is,
  part?: string,
): Value {
  const { clover } = useClover(part);
  const cache = useRef<{ value: Value } | null>(null);
  const read = (state = clover.store.get()) => {
    const value = selector(state);
    if (cache.current && isEqual(cache.current.value, value)) {
      return cache.current.value;
    }
    cache.current = { value };
    return value;
  };
  return useSyncExternalStore(
    clover.store.subscribe,
    () => read(),
    () => read(clover.store.initial),
  );
}

const NO_STORE = {
  subscribe: () => () => undefined,
};

/**
 * `useCloverSelector` for parts that also work outside a `Root` (the primitives): there it
 * returns `fallback` and subscribes to nothing.
 */
export function useOptionalCloverSelector<Value>(
  selector: (state: CloverState) => Value,
  fallback: Value,
): Value {
  const context = useContext(CloverContext);
  const store = context?.clover.store;
  return useSyncExternalStore(
    store ? store.subscribe : NO_STORE.subscribe,
    () => (store ? selector(store.get()) : fallback),
    () => (store ? selector(store.initial) : fallback),
  );
}
