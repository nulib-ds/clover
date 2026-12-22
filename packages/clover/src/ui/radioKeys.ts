import type React from "react";

/*
 * The arrow keys of Clover's radios, its own and one way for every group of them: those
 * that lead somewhere (`radioPick.ts`), and those that choose, an image of a `Choice`, a
 * recording's captions, a language, how the pages are laid out (`chooseByArrow`, below).
 *
 * Left to the browser, the focus went out of sight in Safari (WCAG 2.4.7): a radio
 * WebKit's own arrow keys reach never matches `:focus-visible`, so the ring drawn by it
 * was gone from the first of them (seen 2026-12-22). So Clover moves the focus itself and
 * asks for it to show.
 */

/** Which way each arrow key goes through a group: on, or back. */
const WAYS: Record<string, number> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

/**
 * With Alt, Control or Command a key is the browser's or the page's (Alt and Left goes
 * back a page): left alone, as a button leaves it.
 */
export const isHeld = (event: React.KeyboardEvent) =>
  event.altKey || event.ctrlKey || event.metaKey;

/**
 * A radio's group as the browser has it, by name among one form's radios, or those of
 * none, in a page's shadow root too; those a key may land on, none disabled (a closed
 * entry's).
 */
export const groupOf = (radio: HTMLInputElement) =>
  [
    ...(radio.getRootNode() as Document).querySelectorAll<HTMLInputElement>(
      "input[type=radio]:enabled",
    ),
  ].filter(({ name, form }) => name === radio.name && form === radio.form);

/**
 * The radio an arrow key goes to from the one it is pressed on: the next of its group or
 * the one before, none disabled (a closed entry's), with nothing past either end unless
 * the group goes `around`. The key is Clover's then, never the browser's too, whose own
 * move would check the radio reached, with a click.
 */
export function reachedBy(
  event: React.KeyboardEvent<HTMLInputElement>,
  around?: boolean,
): HTMLInputElement | undefined {
  const way = WAYS[event.key];
  if (!way) return;
  event.preventDefault();
  const radio = event.currentTarget;
  // Right goes back, and Left on, where the line runs right to left.
  const turned =
    (event.key === "ArrowRight" || event.key === "ArrowLeft") &&
    getComputedStyle(radio).direction === "rtl";
  const group = groupOf(radio);
  const to = group.indexOf(radio) + (turned ? -way : way);
  return around ? group.at(to % group.length) : group[to];
}

/**
 * Focus as a key moves it: it shows. By itself a focus a script moves shows in WebKit
 * only where a press was not the last to move it. A browser before `focusVisible` (Safari
 * 18.4, Chrome 145, Firefox 104) goes by its own rule, which shows it where the keyboard
 * brought it.
 */
export const SHOWN = { focusVisible: true } as FocusOptions;

/**
 * For a native radio that chooses, on its `onKeyDown`: an arrow key checks the one it
 * reaches, with the click and the change the browser's own would send, and goes around
 * from either end to the other, as WAI-ARIA's radio group does and as Chromium and Firefox
 * do (WebKit stopped there, and went left to right on a page read right to left).
 */
export function chooseByArrow(event: React.KeyboardEvent<HTMLInputElement>) {
  const radio = isHeld(event) ? undefined : reachedBy(event, true);
  radio?.focus(SHOWN);
  radio?.click();
}
