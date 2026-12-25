/** Whether the browser has the units, or cannot say: then nothing stands in for them. */
const hasUnits = () =>
  !globalThis.CSS?.supports || CSS.supports("width", "1cqw");

/**
 * Gives what is in a box the box's size, where the browser has no units for it: `cqw` and
 * `cqh` are Chrome's from 105, Firefox's from 110 and Safari's from 16, and an older one
 * drops the whole of a rule that uses them, so a popover's words ran off the Body on one
 * line (WCAG 1.4.10, 1.4.13). A stylesheet reads `var(--clover-box-width, 100cqw)` and
 * `var(--clover-box-height, 100cqh)`, one rule for every browser: set here in px, or left
 * to the units where the browser has them, which then costs nothing.
 *
 * @param on The element whose rule reads them, where it is around the box.
 * @returns what stops it, for an effect to return.
 */
export function sizeBox(
  box: HTMLElement | null | undefined,
  on: HTMLElement | null | undefined = box,
) {
  if (!box || !on || hasUnits()) return;
  const write = () => {
    on.style.setProperty("--clover-box-width", `${box.clientWidth}px`);
    on.style.setProperty("--clover-box-height", `${box.clientHeight}px`);
  };
  write();
  // A frame later: what is written may size the box, which at once is an error on the page.
  const observer = new ResizeObserver(() => requestAnimationFrame(write));
  observer.observe(box);
  return () => observer.disconnect();
}

/**
 * The boxes whose size a stylesheet reads: a Canvas, a map, and the slider that shows so
 * many items to a view. Each is a container for the units (`container-type`), or what is
 * around one. Document's column, which is scrolled by it at once, writes its own
 * (`Sheets.tsx`).
 */
const BOXES =
  ".clover-canvas, .clover-geomap > div:first-child, .clover-items-frame";

let looking = false;

/** Sizes every such box of the page, and each that comes to it (`lib/standIns.ts`). */
export function sizeBoxes() {
  if (looking || hasUnits()) return;
  looking = true;
  const sized = new Map<Element, (() => void) | undefined>();
  const look = () => {
    for (const [box, stop] of sized)
      if (!box.isConnected) {
        stop?.();
        sized.delete(box);
      }
    for (const box of document.querySelectorAll<HTMLElement>(BOXES))
      if (!sized.has(box))
        sized.set(
          box,
          // The slider's own rule reads its frame's width.
          sizeBox(
            box,
            box.matches(".clover-items-frame") ? box.parentElement : box,
          ),
        );
  };
  look();
  new MutationObserver(look).observe(document, {
    subtree: true,
    childList: true,
  });
}
