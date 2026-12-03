import { fireEvent } from "@testing-library/react";

/**
 * An arrow key's move to a radio, as a reader makes it: Down from the one before it in
 * its group, or Up from the one after where it is the first. For tests of what leads
 * somewhere by a radio (`ui/radioPick`).
 */
export function arrowTo(radio: HTMLElement) {
  const input = radio as HTMLInputElement;
  const group = [
    ...document.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
  ].filter((each) => each.name === input.name && !each.disabled);
  const at = group.indexOf(input);
  if (at > 0) fireEvent.keyDown(group[at - 1], { key: "ArrowDown" });
  else fireEvent.keyDown(group[at + 1], { key: "ArrowUp" });
}
