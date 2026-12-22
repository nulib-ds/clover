import type React from "react";

/*
 * A radio that leads somewhere, one way wherever Clover lists what it leads to (Mat,
 * 2026-12-02: "the annotations popover in the canvas uses a radio box for navigating
 * annotations. this is the way the annotations component should function in general
 * whenever annotations are rendered. likewise, chapters would function the same way"):
 * an annotation, in the Annotations list and the Canvas's menu; a georeferenced image
 * beside them; a chapter, in Contents and the chapters menu; a search's result; a
 * transcript's cue. Each is a native radio, so the group is one tab stop, and assistive
 * technology reads the group, the one checked and its place among them.
 *
 * Two things are told apart here, once, for all of them. A move: an arrow key goes to the
 * next radio of the group, or the one before, and stops at either end. A pick: a press,
 * Space or Enter, or an activation by assistive technology. The keys are handled here
 * rather than left to the browser, whose own arrow keys check a radio with a click, which
 * every listener around the list would take for a pick; Chromium sends no click for Space
 * on a radio checked already, where an arrow's move has just left it; and WebKit stops at
 * the last radio where the others go around. So a click is a pick, always, and only a
 * pick: what listens for one around a list (a template that opens its viewer on a
 * choice) hears every pick, a key's too, and never a move.
 *
 * Tab is the browser's still, and leaves the group from whichever radio has the focus
 * (`leaveGroup`), which a browser's own does only while nothing has changed under it.
 */

/** Focus is going to a radio by an arrow key: its move, as it lands. */
let moving = false;

const noChange = () => {};

/** Which way each arrow key goes: on, or back; across a line, by its direction. */
const WAYS: Record<string, 1 | -1 | "inline-end" | "inline-start"> = {
  ArrowDown: 1,
  ArrowUp: -1,
  ArrowRight: "inline-end",
  ArrowLeft: "inline-start",
};

/** A radio's group, those of it a key may land on: none disabled (a closed entry's). */
const groupOf = (radio: HTMLInputElement) => [
  ...radio.ownerDocument.querySelectorAll<HTMLInputElement>(
    `input[type="radio"][name="${CSS.escape(radio.name)}"]:not(:disabled)`,
  ),
];

/**
 * Tab pressed on a radio leaves its group, on or back (WCAG 2.4.3): for that one key the
 * others are no tab stops. Left to itself, Chromium's Tab goes on to another of them once
 * the group is drawn again under the focus: a transcript's next cue is checked as its
 * recording plays on, and React 19 writes a radio's name again each time it draws one,
 * so every entry of a list with none checked was a stop (seen 2026-12-22). Firefox's
 * Shift+Tab goes to the group's first before it leaves.
 */
function leaveGroup(radio: HTMLInputElement) {
  // Moved already, by a page that keeps Tab within a dialog of its own: no way to find.
  if (!radio.matches(":focus")) return;
  const others = groupOf(radio).filter((other) => other !== radio);
  for (const other of others) other.tabIndex = -1;
  const back = () => {
    for (const other of others) other.removeAttribute("tabindex");
  };
  // As the focus goes, the browser having found its way; or, where it had nowhere to go
  // (Firefox, on a page's last stop), as the key is let go.
  radio.addEventListener("blur", back, { once: true });
  radio.ownerDocument.addEventListener("keyup", back, {
    capture: true,
    once: true,
  });
}

export interface RadioPick {
  /**
   * Whether it is the one checked: the one the view is on, as the host holds it, never
   * what a key or a press last reached.
   */
  checked: boolean;
  /**
   * An arrow key's move to it. It goes there and does nothing more: no recording starts,
   * no menu closes and no popup opens (WCAG 3.2.2). Without one, a move only moves.
   */
  onMove?: () => void;
  /**
   * A press, Space or Enter, on the one checked already too, and an activation by
   * assistive technology: picked, with all that follows.
   */
  onPick: () => void;
}

/**
 * What makes a native radio one that leads somewhere, to spread on its `input`: its
 * `checked`, and the keys and click that move through its group and pick from it. Every
 * radio of a group takes them. What a host does as focus comes and goes (a highlight)
 * goes on the row around the radio, which hears both, never on the `input` after these.
 */
export function radioPick({ checked, onMove, onPick }: RadioPick) {
  return {
    checked,
    // What the host holds, where a click can read it for the whole group (below).
    "data-checked": checked ? "" : undefined,
    onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
      keysInUse();
      const radio = event.currentTarget;
      // With Option too, which is Safari's Tab to every control.
      if (event.key === "Tab") return leaveGroup(radio);
      // With Alt, Control or Command a key is the browser's or the page's (Alt and Left
      // goes back a page): left alone, as a button left it.
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const way = WAYS[event.key];
      if (way) {
        // The browser's own move would check the radio reached, with a click.
        event.preventDefault();
        const rtl = getComputedStyle(radio).direction === "rtl";
        const by =
          typeof way === "number"
            ? way
            : (way === "inline-end") === rtl
              ? -1
              : 1;
        const group = groupOf(radio);
        const next = group[group.indexOf(radio) + by];
        if (!next) return;
        moving = true;
        next.focus();
        moving = false;
      } else if (event.key === " " || event.key === "Enter") {
        // A pick, sent as the click a press sends, so all that hears one hears this.
        event.preventDefault();
        if (!event.repeat) radio.click();
      }
    },
    onKeyUp(event: React.KeyboardEvent<HTMLInputElement>) {
      // Space's own click would come as the key is let go: its pick is made already.
      if (event.key === " ") event.preventDefault();
    },
    onFocus(event: React.FocusEvent<HTMLInputElement>) {
      // Tab's focus, which shows: the keyboard is what points now (below).
      try {
        if (event.currentTarget.matches(":focus-visible")) keysInUse();
      } catch {
        // Not known here (a document without it).
      }
      if (moving) onMove?.();
    },
    onClick(event: React.MouseEvent<HTMLInputElement>) {
      onPick();
      /*
       * The browser has checked the radio pressed, and the check is the host's to give:
       * put back as the host last drew it, for the whole group, and drawn anew if the
       * pick changed what the host holds. React puts a radio back by itself; Preact,
       * which draws the elements, only as it draws one again, so a pick that changes
       * nothing (an entry picked twice, one that opens a map) left the browser's check
       * where no check was meant.
       */
      const radio = event.currentTarget;
      const held = radio.ownerDocument.querySelector<HTMLInputElement>(
        `input[data-checked][name="${CSS.escape(radio.name)}"]`,
      );
      if (held) held.checked = true;
      else radio.checked = false;
    },
    // Its `checked` is the host's: the keys and the click say all there is to say.
    onChange: noChange,
  };
}

/*
 * What such a radio leads to is pointed at while its row is: under the pointer, or
 * holding the keyboard's focus. The Root carries it (its `highlight`, or its `chapter`),
 * so the Canvas marks the annotation and names it in its popover, a map outlines the
 * image, and the seek bar marks the chapter (Mat, 2026-12-02: "keyboard focusing on
 * annotation should be treated like a hover. where it highlights annotation in canvas
 * and draws the popover"). One at a time, so the two must not trip over each other:
 *
 * - While a list's keys are in use, the pointer points only where it moves to. A list an
 *   arrow key scrolls, or a Canvas that frames what the key reached, brings one row or
 *   hotspot after another under a pointer at rest, and each says the pointer has
 *   entered it: taken at their word, they took the highlight from the entry in focus,
 *   for whatever came to lie under the pointer.
 * - A row lets go only of what it holds: one the pointer leaves, or that focus leaves,
 *   does not put away another's.
 *
 * The keys are in use from a key on one of these radios, or focus that shows coming to
 * one (Tab's), until the pointer moves. Not by `:focus-visible` on what holds the focus:
 * WebKit does not show a focus a script moved, as an arrow key's is here, where the
 * focus before it came by a press. And the pointer has moved when it is somewhere other
 * than where it was last known to be, told from its own `mousemove`s and from what it
 * enters: WebKit sends both where the pointer rests, as what lies under it changes.
 * Where it is not yet known (no move since the first key), what it enters has only come
 * under it.
 */

/** Where the pointer was last known to be, and whether a list's keys are in use. */
let pointerAt = "";
let watching = false;
let keyed = false;

/** The pointer is here: somewhere new, it has moved, and the keys are in use no more. */
function pointerIs(event: { clientX: number; clientY: number }) {
  const at = `${event.clientX},${event.clientY}`;
  if (pointerAt && at !== pointerAt) keyed = false;
  pointerAt = at;
}

/**
 * Whether a list's keys are in use: from a key on one of these radios, or Tab's focus on
 * one, until the pointer moves. What brings the row in focus into view reads it, as
 * WebKit shows no focus an arrow key moved where a press brought it first.
 */
export function usingKeys() {
  return keyed;
}

/** A key on one of these radios, or Tab's focus on one: its moves are watched from now. */
function keysInUse() {
  keyed = true;
  if (watching) return;
  watching = true;
  document.addEventListener("mousemove", pointerIs, true);
}

/**
 * Whether the pointer came to what it has entered: always, but while a list's keys are
 * in use, when only a pointer that moved there did.
 */
export function pointerCame(event: { clientX: number; clientY: number }) {
  pointerIs(event);
  return !keyed;
}

/**
 * For the row around a radio, to spread on it: `say(true)` as the pointer comes to it or
 * focus does, and `say(false)` as either goes, while the row is the one pointed at
 * (`held`). A pointer that moves within a row it had only come to lie on points at it
 * too: its move is the document's first (as it captures), then the row's.
 */
export function pointedAt(held: boolean, say: (pointed: boolean) => void) {
  const letGo = () => {
    if (held) say(false);
  };
  return {
    onMouseEnter(event: React.MouseEvent) {
      if (pointerCame(event)) say(true);
    },
    onMouseMove() {
      if (!held && !keyed) say(true);
    },
    onMouseLeave: letGo,
    onFocus() {
      say(true);
    },
    onBlur: letGo,
  };
}
