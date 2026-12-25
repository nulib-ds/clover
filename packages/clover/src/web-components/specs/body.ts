import type { ElementDocs, ElementSpec } from "../spec";
import {
  CONTENT_STATE,
  CONTENT_STATE_DETAIL,
  READY,
  canvasDocs,
  handleDocs,
} from "./canvas";

/** `<clover-body>`: the root's view, drawn. */
export const body: ElementSpec = {
  tag: "clover-body",
  kind: "part",
  needsRoot: true,
  attributes: {
    controls: { prop: "controls", type: "boolean" },
    "collapse-controls": { prop: "collapseControls", type: ["auto", "always"] },
    navigator: { prop: "navigator", type: "boolean" },
    placeholder: { prop: "placeholder", type: "boolean" },
    "heading-level": { prop: "headingLevel", type: "number", min: 1 },
    "animate-annotations": { prop: "animateAnnotations", type: "boolean" },
  },
  properties: ["controls", "options", "controlButtons", "renderers"],
  events: {
    ...READY,
    ...CONTENT_STATE,
    "clover-annotation-active": { prop: "onAnnotationActive", detail: ["id"] },
    "clover-caption-change": { prop: "onCaptionChange", detail: ["caption"] },
    "clover-ended": { prop: "onEnded", detail: [] },
  },
};

export const bodyDocs: ElementDocs = {
  name: "CloverBodyElement",
  description:
    "The view of the clover-root it is in, drawn as Body draws it: images, video, sound, 3D models and PDFs, or by a renderer of yours. It is the Body's box, its height from --clover-body-height (60vh by default) or its own style. A clover-panel-toggle, and a button of yours, in it are among its controls.",
  attributes: {
    controls: {
      description: '"false" leaves out the controls over the Body.',
      default: "true",
    },
    "collapse-controls": canvasDocs.attributes["collapse-controls"],
    navigator: {
      description: "A small map of the whole image, while zoomed in.",
      default: "false",
    },
    placeholder: canvasDocs.attributes.placeholder,
    "heading-level": canvasDocs.attributes["heading-level"],
    "animate-annotations": canvasDocs.attributes["animate-annotations"],
  },
  properties: {
    handle: handleDocs.property,
    controlButtons: handleDocs.controlButtons,
    controls: handleDocs.controls,
    options: canvasDocs.properties!.options,
    renderers: {
      type: "CloverRenderer[] | null",
      description:
        "Renderers of yours for this Body only, in place of the root's: each claims views (canvasId, format or match) and draws one into a box of its own (render).",
    },
  },
  events: {
    "clover-ready": handleDocs.event,
    "clover-content-state-change": {
      detail: CONTENT_STATE_DETAIL,
      description:
        "The root's view, as a IIIF content state, as it changes, whatever draws it.",
    },
    "clover-annotation-active": canvasDocs.events!["clover-annotation-active"],
    "clover-caption-change": canvasDocs.events!["clover-caption-change"],
    "clover-ended": canvasDocs.events!["clover-ended"],
  },
};
