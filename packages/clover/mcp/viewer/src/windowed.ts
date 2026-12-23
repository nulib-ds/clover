/*
 * A layout that goes by the height of a window, which a frame in a conversation has none
 * of its own to give: the frame is as tall as what it holds, so a box that is a share of
 * the window and the frame around it would each make the other taller, without end
 * (2026-12-22: two of 80vh went past two million pixels), and nothing scrolls in it that a
 * picture could stay in sight of. Such a layout is given a window here, as tall as a whole
 * layout is (`--frame-tall`, `viewer.css`), and scrolls in it.
 */
import { STORY_CLASS } from "../../src/sheet";

/** A length that is a share of a window's height: `80vh`, `100svh`, `50vmin`. */
const SHARE = /\d[sld]?v(?:h|b|min|max)\b/i;
/** What holds a box in sight as what is around it scrolls. */
const HELD = /\b(?:sticky|fixed)\b/i;

/**
 * The window a layout is given: `tall`, always at that height, for a story, or for one with
 * a share of the window's in its styles; `most`, no taller, for one that only holds a box in
 * sight; and none for any other, whose frame is as tall as it is.
 */
export function windowOf(
  elements: readonly HTMLElement[],
): "tall" | "most" | undefined {
  const all = elements.flatMap((element) => [
    element,
    ...element.querySelectorAll<HTMLElement>("[style], [class]"),
  ]);
  const styles = all.map((element) => element.getAttribute("style") ?? "");
  if (isStory(all) || styles.some((style) => SHARE.test(style))) return "tall";
  return styles.some((style) => HELD.test(style)) ? "most" : undefined;
}

/** Whether a layout tells a story: its picture held in sight as its passages scroll. */
export const isStory = (elements: readonly HTMLElement[]) =>
  elements.some(
    (element) =>
      element.classList.contains(STORY_CLASS) ||
      element.querySelector(`.${STORY_CLASS}`),
  );
