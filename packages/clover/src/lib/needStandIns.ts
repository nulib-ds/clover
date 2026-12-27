/**
 * Loads what stands in for what a browser as old as Clover is built for may lack
 * (`build/browsers.mjs`): `inert` (Chrome's from 102, Firefox's from 112, Safari's from
 * 15.5), so that what a drawer, the Gallery's lightbox or a view filling the window covers
 * is out of reach there too (WCAG 2.4.3, 2.4.11); and the units of a container's size
 * (`cqw`, from 105, 110 and 16; WCAG 1.4.10, 1.4.13). For any other browser, nothing.
 */
export const needStandIns = () => {
  if (
    !("inert" in HTMLElement.prototype) ||
    globalThis.CSS?.supports?.("width", "1cqw") === false
  )
    void import("./standIns").then(
      (module) => module.standIns(),
      // Unreachable (offline, a blocked chunk): what is covered stays in Tab's way.
      () => undefined,
    );
};
