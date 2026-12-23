import React, { useCallback, useMemo, useState } from "react";

import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";

type Id = string | number;

/** Text has no key, nor has a part under Preact whose host gave it none. */
const idOf = (control: React.ReactNode, index: number): Id =>
  (control as { key?: string | null }).key ?? index;

/** A control as a renderer is given it, which tells the Body while the renderer shows it. */
function Given({
  id,
  tell,
  children,
}: {
  id: Id;
  tell: (id: Id) => () => void;
  children: React.ReactNode;
}) {
  useIsomorphicLayoutEffect(() => tell(id), [id, tell]);
  return <>{children}</>;
}

/**
 * The controls a Body's host gives it (its children: the information panel's toggle, say),
 * over a view that a renderer of the page's shows (N78, 2026-12-22). The renderer is given
 * them to place where it likes (`given`) and need not: those it does not show are the
 * Body's to show, over the view (`unplaced`). So each is there, and once, whatever the
 * renderer does with them. A panel closed beside a view whose renderer left its toggle out
 * could never be opened again, and focus went to the page (WCAG 2.1.1, 2.4.3).
 *
 * Each says so itself as it comes and goes in what the renderer shows, before the page is
 * painted, as a renderer may show one late (its own code still loading) or for a time.
 * `moving` is told first, while what is about to go still has the focus.
 */
export function useHostControls(children: React.ReactNode, moving: () => void) {
  // Those the renderer shows, by id: twice, where it shows one twice. Not known as it comes.
  const [placed, setPlaced] = useState<Id[]>();
  const tell = useCallback(
    (id: Id) => {
      const change = (next: (ids?: Id[]) => Id[]) => {
        moving();
        setPlaced(next);
      };
      change((ids = []) => [...ids, id]);
      return () =>
        change((ids = []) => ids.filter((_, at) => at !== ids.indexOf(id)));
    },
    [moving],
  );
  // As the host gave them: one alone, several, or none.
  const given = useMemo(() => {
    const each = React.Children.toArray(children).map((control, index) => {
      const id = idOf(control, index);
      return (
        <Given key={id} id={id} tell={tell}>
          {control}
        </Given>
      );
    });
    return each.length > 1 ? each : each[0];
  }, [children, tell]);
  // Known once what the renderer shows has said so: an effect runs after those within it.
  useIsomorphicLayoutEffect(
    () => setPlaced((ids = []) => given && ids),
    [given],
  );

  return {
    given,
    placed,
    unplaced: React.Children.toArray(children).filter(
      (control, index) => placed && !placed.includes(idOf(control, index)),
    ),
  };
}
