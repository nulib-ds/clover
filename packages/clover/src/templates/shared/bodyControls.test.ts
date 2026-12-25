import { describe, expect, it } from "vitest";
import { bodyControls } from "./bodyControls";

/** Every one of the Body's controls, on or off. */
const all = (on: boolean) => ({
  zoom: on,
  fullPage: on,
  rotation: on,
  reset: on,
  annotations: on,
  information: on,
  map: on,
  open: on,
});

/** A template that keeps fewer, as Document's full viewer does: the view's alone. */
const VIEW = {
  ...all(false),
  zoom: true,
  fullPage: true,
  rotation: true,
  reset: true,
};

describe("bodyControls", () => {
  it("leaves the template's own controls as they are, given none or true", () => {
    expect(bodyControls(undefined)).toBeUndefined();
    expect(bodyControls(true)).toBe(true);
    expect(bodyControls(undefined, VIEW)).toBe(VIEW);
    expect(bodyControls(true, VIEW)).toBe(VIEW);
  });

  it("leaves out each control set false, and only those", () => {
    expect(bodyControls({ fullPage: false })).toEqual({
      ...all(true),
      fullPage: false,
    });
    // A control set true is never added where the template leaves it out.
    expect(bodyControls({ fullPage: false, map: true }, VIEW)).toEqual({
      ...VIEW,
      fullPage: false,
    });
  });

  it("reads a PDF's Open as on where a template's own say nothing of it", () => {
    const older = {
      zoom: true,
      fullPage: true,
      rotation: true,
      reset: true,
      annotations: false,
      information: false,
      map: false,
    };
    expect(bodyControls({ fullPage: false }, older)).toEqual({
      ...older,
      fullPage: false,
      open: true,
    });
    expect(bodyControls({ open: false }, older)).toEqual({
      ...older,
      open: false,
    });
  });

  it("leaves out every one given false, as an object, so the Body keeps its row", () => {
    // A Body given `false` draws none of what the template puts among its controls (its
    // PanelToggle); given each control off, it still draws those.
    expect(bodyControls(false)).toEqual(all(false));
    expect(bodyControls(false, VIEW)).toEqual(all(false));
  });
});
