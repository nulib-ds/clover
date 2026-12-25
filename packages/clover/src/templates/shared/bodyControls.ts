import type { CanvasControlsConfig } from "../../parts";

/** Every one of the Body's own controls: what it shows unless told otherwise. */
const EVERY: Required<CanvasControlsConfig> = {
  zoom: true,
  fullPage: true,
  rotation: true,
  reset: true,
  annotations: true,
  information: true,
  map: true,
  open: true,
};

/**
 * The Body's `controls` in a template, as the Viewer's `controls` leaves them (Mat,
 * 2026-12-17: "Yes, add it"): the template's own (`own`, every one where it names none),
 * less each that `controls` sets `false` (`{ fullPage: false }`), or every one, given
 * `false`. It never adds one a template leaves out, so the prop reads alike in every
 * template. Given `false`, the Body still holds what the template puts among its controls
 * (the PanelToggle) and a Choice's images, which a Body given `false` itself leaves out.
 */
export const bodyControls = (
  controls: boolean | CanvasControlsConfig | undefined,
  own?: Required<Omit<CanvasControlsConfig, "open">> & { open?: boolean },
): boolean | CanvasControlsConfig | undefined => {
  if (controls === undefined || controls === true) return own ?? controls;
  return Object.fromEntries(
    // A template that names no `open` has it, as a Body does.
    Object.entries({ ...EVERY, ...own }).map(([key, on]) => [
      key,
      on &&
        controls !== false &&
        controls[key as keyof CanvasControlsConfig] !== false,
    ]),
  ) as Required<CanvasControlsConfig>;
};
