import { useCallback, useRef, useState, useSyncExternalStore } from "react";

import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import {
  type Around,
  type Floater,
  type Floats,
  floatsAround,
  floatsChain,
  floatsOf,
} from "./floats";

const idle = () => () => undefined;
const zero = () => 0;

/** Kept in step with a Split's floating as it changes. */
function useStep(floats: Floats | null | undefined) {
  useSyncExternalStore(
    floats?.subscribe ?? idle,
    floats?.getVersion ?? zero,
    zero,
  );
}

const NONE: readonly Around[] = [];

/**
 * Every Split an element is in, the nearest first, each with its pane there
 * (`floatsChain`), found once the element is in the page and kept in step as the floating
 * of any of them changes: a Body's, for the toggles it draws, and a Panel's, for its
 * close button. Empty outside a Split.
 */
export function useFloatsChain(element: React.RefObject<Element | null>) {
  const [chain, setChain] = useState(NONE);
  /*
   * After each commit, as the element may only now be in the page (a Panel with its first
   * section to show); what it finds is set only as it changes, so the update ends there.
   */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useIsomorphicLayoutEffect(() => {
    const next = floatsChain(element.current);
    setChain((was) =>
      was.length === next.length &&
      was.every(
        (each, index) =>
          each.floats === next[index].floats && each.pane === next[index].pane,
      )
        ? was
        : next,
    );
  });
  const subscribe = useCallback(
    (listener: () => void) => {
      const stops = chain.map(({ floats }) => floats.subscribe(listener));
      return () => stops.forEach((stop) => stop());
    },
    [chain],
  );
  // Each counts its own changes: their sum moves as any of them does.
  useSyncExternalStore(
    subscribe,
    () => chain.reduce((sum, { floats }) => sum + floats.version, 0),
    zero,
  );
  return chain;
}

/**
 * A Split's own floating, or its pane's: the Split's element, or the pane's parent,
 * once it is in the page.
 */
export function useFloatsOf(split: () => Element | null | undefined) {
  const [floats, setFloats] = useState<Floats | null>(null);
  // After each commit, as above: set only as it changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useIsomorphicLayoutEffect(() => {
    const element = split();
    const next = element ? floatsOf(element) : null;
    setFloats((was) => (was === next ? was : next));
  });
  useStep(floats);
  return floats;
}

/**
 * The pane a toggle names (`PanelToggle`'s `controls`: the pane, or what it holds), where
 * that is a Split's: the toggle is then the pane's own, so the Split draws none for it,
 * and while the Split floats the pane over the others, this is its drawer, which the
 * toggle opens and closes. `undefined` for any other toggle, and while the pane sits
 * beside the others. `shut` is what a press that shuts the pane does: naming the pane
 * itself, the toggle shuts it so as its handle is dragged past half its narrowest.
 */
export function useFloaterFor(id: string | undefined, shut: () => void) {
  const [found, setFound] = useState<Around | null>(null);
  // After each commit, as what it names may only now be in the page.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useIsomorphicLayoutEffect(() => {
    const next = id ? floatsAround(document.getElementById(id)) : null;
    setFound((was) =>
      was?.floats === next?.floats && was?.pane === next?.pane ? was : next,
    );
  });
  useStep(found?.floats);
  const shutNow = useRef(shut);
  shutNow.current = shut;
  const [shuts] = useState(() => () => shutNow.current());
  useIsomorphicLayoutEffect(
    () =>
      found?.floats.toggle(
        found.pane,
        Boolean(id) && document.getElementById(id!) === found.pane,
        shuts,
      ),
    [found, id, shuts],
  );
  return found?.floats.floaters.get(found.pane);
}

/**
 * A toggle of the page's own tells its page as its pane is put away over the others by
 * anything but the toggle itself (Escape, the pane's close button, a press beside it, a
 * drag back off its edge), or opened there by another toggle: the page's own state then
 * follows, and a pane put away over the others is hidden beside them too, as a
 * template's panel is. Returns what the toggle calls to open the pane or put it away
 * itself, which it tells its page of in its own way.
 *
 * What each render read of the pane is set against what the toggle last asked as the
 * render commits (a layout effect), never a frame later: a press in that frame would be
 * set against the pane as it was before the press, and the page would hear the pane shut
 * and open again as it opened once.
 */
export function useFloaterTold(
  floater: Floater | undefined,
  tell: (open: boolean) => void,
) {
  const lies = floater?.open;
  const told = useRef(lies);
  const latest = useRef(tell);
  latest.current = tell;
  useIsomorphicLayoutEffect(() => {
    // Not as the pane comes to float, shut, or goes back beside the others.
    if (
      lies !== undefined &&
      told.current !== undefined &&
      lies !== told.current
    )
      latest.current(lies);
    told.current = lies;
  }, [lies]);
  return (next: boolean) => {
    told.current = next;
    floater?.setOpen(next);
  };
}
