import { useEffect, useState } from "react";

/** How many frames a control's new place is waited for: half a second at 60 a second. */
const FRAMES = 30;

/**
 * Focus that follows a control as it moves. A toggle drawn in one place while its pane is
 * open and in another while it is shut is a new element after every press, and the one
 * pressed goes with focus on it; focus is never left on what is gone or hidden (WCAG
 * 2.4.3). Call the returned function, with a way to find the control, as the change that
 * moves it is made. From the next frame, once the control is in its new place and focus
 * has gone (with the element it was on, or the pane it was in), the control takes it.
 * Frame by frame, not after a render: React may commit the move a render or more later
 * (a Canvas draws its controls later still). If the reader puts focus somewhere of their
 * own meanwhile, it is left there, and a press is that too, even on what takes no focus
 * (an entry of a list), which puts focus on the page itself: taken back, focus would
 * scroll the page to the control, and what was pressed would be gone from under the
 * pointer before it is let go. A layout whose panes' toggles all move gives them one, so a
 * later follow takes over from any before it: focus has one place to go.
 */
export function useFollowFocus() {
  const [follow] = useState(following);
  useEffect(() => follow.cancel, [follow]);
  return follow.to;
}

/**
 * The follow itself, apart from React: a Split keeps one for all the panes it floats
 * (`floats.ts`), its elements' too, which share no component. `cancel` lets go of a
 * follow under way.
 */
export function following() {
  let frame = 0;
  // A press made while it waits; the one that began it was made before.
  let pressed = false;
  const press = () => {
    pressed = true;
  };
  const cancel = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointerdown", press, true);
  };
  return {
    to(find: () => HTMLElement | null | undefined) {
      cancel();
      pressed = false;
      window.addEventListener("pointerdown", press, true);
      let frames = 0;
      const land = () => {
        const element = find();
        if (element && lost(pressed)) {
          cancel();
          // In sight, for a keyboard's next key; under a press, the page holds still.
          element.focus({ preventScroll: pressed });
        } else if (++frames < FRAMES) frame = requestAnimationFrame(land);
        else cancel();
      };
      frame = requestAnimationFrame(land);
    },
    cancel,
  };
}

/**
 * Focus is nowhere of the reader's own: on what is gone or hidden, or on the page itself,
 * unless a press put it there.
 */
function lost(pressed: boolean) {
  const active = document.activeElement;
  return (
    !active ||
    (active === document.body && !pressed) ||
    !active.isConnected ||
    active.closest("[hidden], [inert]") !== null
  );
}
