import React, { useEffect, useLayoutEffect, useRef } from "react";

import { join } from "../../lib/classnames";
import { keepRowClear } from "../../ui/bringIntoView";
import { noTabStop } from "../../ui/noTabStop";
import { useOneOpen } from "../../ui/useOneOpen";

interface ControlMenuProps {
  id: string;
  /** The control that opens the menu, which toggles it itself. */
  triggerId: string;
  /** Close, returning focus to the control that opened it when `restoreFocus`. */
  onClose: (restoreFocus: boolean) => void;
  "data-testid"?: string;
  /** Classes beside its own, for a menu that takes another part's look. */
  className?: string;
  /**
   * Where a press does not close it, beside the menu and its control: what it opens over
   * and holds (a pager's steps, `Items/CountMenu.tsx`).
   */
  holds?: () => Element | null | undefined;
  /**
   * Kept inside what clips it as it opens, all of it showing (WCAG 1.4.10, 2.4.11):
   * moved along its row (a pager's list, opened mid-line on a phone), and opened up
   * where it would run past the foot and there is more room over it (a pager at the
   * foot of a frame or of the window), else held to the room there is, scrolling within
   * (`keepInside`). The transport's menus place themselves (`media/placeMenu.ts`).
   */
  inside?: boolean;
  children: React.ReactNode;
}

/**
 * The menu a control opens — Choice, annotations — hanging below the cluster; an
 * animation's frames open the same menu up from their bar.
 *
 * Its items are native radios in fieldsets, so a reader moves between them with the
 * arrow keys and hears the group's name and the current item; or a list (Items'), whose
 * own keys move through it. Opening focuses the checked
 * item (else the first that can be picked), scrolled into the menu's view; each a key
 * reaches after comes to rest whole in sight (`keepRowClear`). It closes on Escape (returning
 * focus to the control when focus was in the menu or on the control, and then closing
 * nothing else), on a press outside, when focus moves on into the viewport, and when
 * another popup opens (`useOneOpen`).
 */
const ControlMenu: React.FC<ControlMenuProps> = ({
  id,
  triggerId,
  onClose,
  "data-testid": testId,
  className,
  holds,
  inside = false,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  // Rendered only while open: another popup opening closes it.
  useOneOpen(true, () => onClose(false));

  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu || !inside) return;
    keepInside(menu);
    /*
     * Placed again, a frame on, as its height changes while it is open (an
     * AnnotationCollection's pages arriving as its list reaches them), so it never comes
     * to run past what clips it. Placing it changes its height once at most.
     */
    let placed = menu.getBoundingClientRect().height;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (menu.getBoundingClientRect().height === placed) return;
        keepInside(menu);
        placed = menu.getBoundingClientRect().height;
      });
    });
    observer.observe(menu);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [inside]);

  useEffect(() => {
    const menu = ref.current;
    // An item, never a page's hide toggle (`HideToggle`), which is checked while hidden;
    // in a list (Items' listbox, a pager's count's menu), its tab stop, the one shown.
    const item =
      menu?.querySelector<HTMLInputElement>('input[type="radio"]:checked') ??
      menu?.querySelector<HTMLInputElement>(
        'input[type="radio"]:not(:disabled)',
      ) ??
      menu?.querySelector<HTMLInputElement>("input") ??
      menu?.querySelector<HTMLElement>('[role="option"][tabindex="0"]');
    // Its whole row in sight within the menu (a long one scrolls), never the page.
    const row = item?.closest<HTMLElement>('label, [role="option"]');
    if (menu && row) {
      const bottom = row.offsetTop + row.offsetHeight;
      if (bottom > menu.scrollTop + menu.clientHeight) {
        menu.scrollTop = bottom - menu.clientHeight;
      }
      if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop;
    }
    item?.focus({ preventScroll: true });

    /** The pointer brings the focus, by a press since the last key. */
    let pressed = false;
    const onPointerDown = (event: PointerEvent) => {
      pressed = true;
      const target = event.target as Element | null;
      if (ref.current?.contains(target)) return;
      // The control that opens the menu toggles it itself.
      if (document.getElementById(triggerId)?.contains(target)) return;
      if (target && holds?.()?.contains(target)) return;
      onClose(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      pressed = false;
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Escape in the menu, or on its control, hands focus back to the control. From
      // anywhere else it only closes the menu, leaving focus where the reader is.
      const active = document.activeElement;
      const inside = Boolean(
        ref.current?.contains(active) ||
          document.getElementById(triggerId)?.contains(active),
      );
      // Handled here, so nothing around it closes as well: the Gallery's Lightbox,
      // a floating Panel. Heard in the capture phase,
      // before the page's own handlers, the panel's among them.
      if (inside) {
        event.preventDefault();
        onClose(true);
        return;
      }
      /*
       * From elsewhere, once the key has been through the page: only if nothing where
       * focus is took it (the image controls' tray, a floating panel), so one Escape
       * closes one thing (DESIGN.md §0).
       */
      const after = (late: KeyboardEvent) => {
        if (late === event && !event.defaultPrevented) onClose(false);
      };
      document.addEventListener("keydown", after, { once: true });
    };
    /*
     * Focus moving on into the viewport closes it: open, it lies over the viewport, and a
     * hotspot Tab reaches under it would be hidden (WCAG 2.4.11). So does focus moving
     * into a map filling the Body (`PlaceBox`'s `data-swapped`), the view while it does,
     * whose Collapse map and Close lie under the annotations menu. Focus stays where it
     * went. Among the controls it stays open, so Escape there closes one thing at a time
     * (DESIGN.md §0: the tray, then the menu).
     */
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Element | null;
      // On from the row it opened on, focused above: whole in sight, as any list's is.
      if (ref.current?.contains(target)) keepRowClear(event, !pressed);
      else if (
        target?.closest(
          ".clover-canvas-viewport, .clover-canvas-place[data-swapped]",
        )
      )
        onClose(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [triggerId, onClose, holds]);

  return (
    <div
      className={join("clover-canvas-menu", className)}
      data-testid={testId}
      id={id}
      ref={ref}
      {...noTabStop}
    >
      {children}
    </div>
  );
};

/**
 * Keeps a menu inside what clips it (`roomOf`), before it is drawn. Down its column:
 * where it would run past the foot, it opens up (`data-opens="up"`, which its own
 * styles lay out: a pager's list over the pager's row) if all of it fits there; else it
 * takes the side with more room, held to that room, and scrolls within. A menu whose
 * styles do not open it up stays under its control, held to the room there. Along its
 * row: moved back in by as much as it runs past either end, never past the start.
 */
function keepInside(menu: HTMLElement) {
  // From where its styles put it, so placing it again starts afresh.
  menu.removeAttribute("data-opens");
  menu.style.maxHeight = menu.style.transform = "";
  const room = roomOf(menu);
  // A window with no size (a test's) has nothing to keep it in.
  if (room.bottom > room.top) {
    const down = menu.getBoundingClientRect();
    if (down.bottom > room.bottom) {
      const below = room.bottom - down.top;
      menu.setAttribute("data-opens", "up");
      const up = menu.getBoundingClientRect();
      const above = up.bottom - room.top;
      if (up.top === down.top || (up.top < room.top && above <= below)) {
        menu.removeAttribute("data-opens");
        menu.style.maxHeight = `${Math.max(below, 0)}px`;
      } else if (up.top < room.top) {
        menu.style.maxHeight = `${above}px`;
      }
    }
  }
  if (room.right > room.left) {
    const box = menu.getBoundingClientRect();
    const shift = Math.max(
      room.left - box.left,
      Math.min(0, room.right - box.right),
    );
    if (shift) menu.style.transform = `translateX(${shift}px)`;
  }
}

/** The overflow that clips what lies past a box's edge: all but `visible`. */
const CLIPS = /hidden|clip|auto|scroll|overlay/;

/**
 * The part of the window a menu can show in: inside every box around it that clips it,
 * on each axis it clips (its overflow, or its paint contained), as an MCP App's frame
 * or a panel's pane does. The root's overflow is the window's, and so is the body's
 * while the root's is visible.
 */
function roomOf(menu: HTMLElement) {
  const html = document.documentElement;
  const room = {
    top: 0,
    right: html.clientWidth,
    bottom: html.clientHeight,
    left: 0,
  };
  const root = getComputedStyle(html);
  const bodyIsWindow =
    !CLIPS.test(root.overflowX) && !CLIPS.test(root.overflowY);
  for (
    let node = menu.parentElement;
    node && node !== html;
    node = node.parentElement
  ) {
    if (node === document.body && bodyIsWindow) continue;
    const style = getComputedStyle(node);
    const paint = /paint|strict|content/.test(style.contain);
    const x = paint || CLIPS.test(style.overflowX);
    const y = paint || CLIPS.test(style.overflowY);
    if (!x && !y) continue;
    const clip = node.getBoundingClientRect();
    if (x) {
      room.left = Math.max(room.left, clip.left);
      room.right = Math.min(room.right, clip.right);
    }
    if (y) {
      room.top = Math.max(room.top, clip.top);
      room.bottom = Math.min(room.bottom, clip.bottom);
    }
  }
  return room;
}

export default ControlMenu;
