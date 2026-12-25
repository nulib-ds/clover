import React, { useEffect, useRef, useState } from "react";

import { giveFocus, viewIn } from "../../hooks/useKeptFocus";
import { neighbors } from "./splitting";
import { useDragToClose } from "./useDragToClose";
import type { useFollowFocus } from "./useFollowFocus";
import { panelFocus, useIsomorphicLayoutEffect, useSlide } from "./useSlide";

// For a panel's pane that goes, its drawer and all (`PanelPane`).
export { useKeptFocus, viewIn } from "../../hooks/useKeptFocus";

export interface DrawerOptions {
  /** The pane's `id`, which its toggle's `aria-controls` names. */
  id: string;
  /**
   * Whether there is room for it beside the page (`useWideEnough`): `undefined` until
   * measured, and beside until then, as on the server.
   */
  beside: boolean | undefined;
  /** Whether it starts open beside the page. Over the page it always starts closed. */
  defaultOpen: boolean;
  /** The edge it floats from over the page, and is dragged back to. */
  side: "start" | "end";
  /** Where focus goes as the reader opens it over the page. Default: the panel's. */
  focus?: (pane: HTMLElement) => HTMLElement | null | undefined;
  /**
   * Its toggle, where several buttons open it (Document's aside, a button a section):
   * the one for what it shows, which focus goes back to. Default: the first button whose
   * `aria-controls` names it.
   */
  toggle?: () => HTMLElement | null | undefined;
  /** Over the page it slides in and out; `false`, it simply shows and hides. */
  slides?: boolean;
  /** What sits on its edge and moves with it as it is dragged (its toggle, on its spine). */
  alongside?: React.RefObject<HTMLElement | null>;
  /**
   * The layout's `useFollowFocus`, one for all its drawers, so that a later follow takes
   * over from any before it.
   */
  followFocus: ReturnType<typeof useFollowFocus>;
  /**
   * What it covers over the page, kept out of reach while it is open there. Default: the
   * layout's `main` pane. A Split floating a pane itself gives its other panes and bars.
   */
  cover?: () => readonly Element[];
  /**
   * Whether it can be shut beside the page. `false`, it always shows there, and is opened
   * and put away only over the page: a pane a Split floats itself. Default `true`.
   */
  collapses?: boolean;
}

/**
 * A pane beside the page where there is room, and a drawer over it where there is not:
 * the pane a Split floats (`Split.tsx`), every template's information panel
 * (`usePanelPane`) and Document's thumbnails, which a template hands its Split (`float`).
 * One rule (Mat, 2026-10-27):
 *
 * - Beside the page it opens as the host asks, then as the reader chooses.
 * - Over the page it starts closed, whatever the host asks, and closes as the layout
 *   narrows under it: open, it would cover what the reader came for, focus behind it
 *   (WCAG 2.4.11). Focus in it goes to its toggle. Widening brings it back beside.
 * - Opened over the page, it takes focus (`focus`). Escape anywhere, a press on the wash
 *   beside it, a drag back off the way it came or its toggle puts it away, and focus in
 *   it goes to its toggle; focus elsewhere is left where it is.
 *
 * Its toggle is the button whose `aria-controls` names it (`toggle`, where there are
 * several). A toggle the template draws
 * in another place as the pane opens or closes is followed there (`useFollowFocus`).
 */
export function useDrawer({
  id,
  beside: measured,
  defaultOpen,
  side,
  focus = panelFocus,
  toggle: findToggle,
  slides = true,
  alongside,
  followFocus,
  cover,
  collapses = true,
}: DrawerOptions) {
  const pane = useRef<HTMLElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  /*
   * The page's own pane, which the drawer covers over the page: the layout gives it
   * (`ref`). It is inert while the drawer is open over it, as the Lightbox makes the page
   * around it, so Tab never reaches a control hidden under the drawer (WCAG 2.4.11), and
   * whole again as the drawer goes, before focus is handed back.
   */
  const main = useRef<HTMLElement>(null);
  const covered = () => cover?.() ?? (main.current ? [main.current] : []);
  const over = measured === false;
  /*
   * Two choices: open beside the page (the host's to start with), and open over it. The
   * reader's toggle over the page sets both, so widening keeps a pane they opened.
   */
  const [openBeside, setOpenBeside] = useState(defaultOpen);
  const [openOver, setOpenOver] = useState(false);
  const open = over ? openOver : openBeside || !collapses;

  const toggle = () =>
    findToggle?.() ??
    document.querySelector<HTMLElement>(`button[aria-controls~="${id}"]`);
  /*
   * Focus follows the toggle to its new place; where it has none (a panel open beside the
   * page with no toggle there, Default's `panelToggle`), into the pane while it shows; and
   * where it is still to come, among the controls of a view whose code is on its way or
   * never came, to the Body, which gives it to that view.
   */
  const follow = () =>
    followFocus(
      () =>
        toggle() ??
        (pane.current && !pane.current.hidden ? focus(pane.current) : null),
      () => {
        for (const element of covered())
          giveFocus(
            viewIn(element.querySelector<HTMLElement>(".clover-body")),
            true,
          );
      },
    );
  /*
   * Focus in the pane as it goes is handed to its toggle, never left on what is hidden; or,
   * where that has gone with what the pane showed, to the view in the Body (`body`), or the
   * Body itself while it loads the next. What it covered is back in reach first, for focus
   * to go there.
   */
  const handBack = (to?: HTMLElement | null, body?: HTMLElement | null) => {
    if (over) for (const element of covered()) element.removeAttribute("inert");
    const active = document.activeElement as HTMLElement | null;
    if (!pane.current?.contains(active)) return;
    if (to || !body) {
      to?.focus();
      return follow();
    }
    active!.blur();
    giveFocus(viewIn(body), true);
  };
  /*
   * Opening over the page, the pane takes focus, as an overlay should: the reader's next
   * keys belong to it. It goes in as the pane shows, once its slide takes `hidden` off,
   * a commit or two later: tried after each, three at most. Otherwise focus follows the
   * toggle.
   */
  const tries = useRef(0);
  const setOpen = (next: boolean) => {
    tries.current = over && next ? 3 : 0;
    if (!tries.current) follow();
    if (over) setOpenOver(next);
    setOpenBeside(next);
  };
  const close = () => {
    handBack(
      toggle(),
      main.current?.querySelector<HTMLElement>(".clover-body"),
    );
    setOpen(false);
  };
  /*
   * With nothing left to show (a resource that failed, or one without its sections), it
   * goes from over the page, never left open and empty over what it keeps out of reach
   * (WCAG 2.1.1, 2.4.3, 4.1.3). Beside the page it is as the reader left it, for what comes.
   */
  const leave = (body: HTMLElement | null) => {
    if (!over || !openOver) return;
    tries.current = 0;
    handBack(null, body);
    setOpenOver(false);
  };

  /*
   * Narrowed under it open beside the page: focus in the pane, on a bar beside it, which
   * goes with it, or on its toggle goes to the toggle in its new place, before paint.
   * Widened, focus on its toggle follows it there (onto its spine, or into the pane where
   * none is drawn beside the page); focus in the pane stays where it is, unless what it was
   * on went with the drawer (its close button), and then it is followed as the toggle's is,
   * never left on the page (WCAG 2.4.3). Where focus was is read as the render begins, while
   * the toggle is still where it was: the commit takes it away, and focus with it, and
   * another drawer's toggle may have had it.
   */
  const was = useRef(measured);
  const held = useRef(false);
  const inside = useRef(false);
  if (
    was.current !== undefined &&
    measured !== undefined &&
    was.current !== measured
  ) {
    const active = document.activeElement;
    const bar = active?.closest<HTMLElement>(".clover-split-handle");
    const within = Boolean(
      active &&
        pane.current &&
        (pane.current.contains(active) ||
          (bar && Object.values(neighbors(bar)).includes(pane.current))),
    );
    held.current = Boolean(
      active && (toggle()?.contains(active) || (!measured && within)),
    );
    inside.current = measured && within;
  }
  useIsomorphicLayoutEffect(() => {
    if (held.current) {
      held.current = false;
      toggle()?.focus();
      follow();
    } else if (inside.current) follow();
    inside.current = false;
    // Beside the page again: over it, it starts closed next time.
    if (measured === true) setOpenOver(false);
    was.current = measured;
    // Only as `measured` changes; `toggle` and `follow` are read as it does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measured]);

  const slide = useSlide(slides && over && open);
  const sliding = slides && over;
  const shown = sliding ? slide.mounted : open;
  const opened = sliding ? slide.open : open;
  const covering = over && opened;
  useIsomorphicLayoutEffect(() => {
    // Only while it covers: what another drawer of the layout's covers is left to it.
    if (!covering) return;
    const elements = covered();
    for (const element of elements) element.setAttribute("inert", "");
    return () => {
      for (const element of elements) element.removeAttribute("inert");
    };
    // As it covers the page or uncovers it; what it covers is read then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [covering]);
  useEffect(() => {
    if (!tries.current || !pane.current) return;
    tries.current -= 1;
    const target = focus(pane.current);
    // One that slides in comes from out of the window, which is not to be scrolled to it.
    target?.focus({ preventScroll: slides });
    if (target && document.activeElement === target) tries.current = 0;
  });
  useDragToClose(pane, {
    enabled: over && opened,
    side,
    onClose: close,
    scrim,
    alongside,
    exits: !slides,
  });

  return {
    pane,
    /** The page's pane it covers, inert while it is open over the page: the layout's `ref`. */
    main,
    /** The wash's element (`scrim`), for a Split that draws it for the pane. */
    wash: scrim,
    /** Over the page, where there is no room beside it. */
    over,
    open,
    /** In the layout: open, or over the page still sliding out. Its pane's `hidden` is `!shown`. */
    shown,
    /** Open and, over the page, slid in: its pane's `data-open`. */
    opened,
    setOpen,
    close,
    /** Puts it away from over the page as it has nothing left to show: focus to the Body. */
    leave,
    /** For the layout's `onKeyDown`: Escape anywhere puts it away over the page. */
    onKeyDown: (event: React.KeyboardEvent) => {
      if (over && open && event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        close();
      }
    },
    /*
     * The wash over the page beside it, while it is over the page and shown. A press on it
     * takes no focus, so focus in the pane is still there to hand back to its toggle,
     * never left to fall to the page (WCAG 2.4.3).
     */
    scrim: over &&
      shown && {
        ref: scrim,
        "data-open": opened,
        "aria-hidden": true,
        onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
        onClick: close,
      },
  };
}

/** What `useDrawer` gives a layout, and what its Split floats (`Split`'s `float`). */
export type Drawer = ReturnType<typeof useDrawer>;
