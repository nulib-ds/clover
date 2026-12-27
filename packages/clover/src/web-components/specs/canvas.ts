import type { ElementDocs, ElementSpec, MethodDocs } from "../spec";

/**
 * The Body's own: the Canvas's handle (`CanvasHandle`, what `onReady` hands a React host),
 * kept as `handle` and sent with `clover-ready` once its view is laid out.
 */
export const READY = {
  "clover-ready": { prop: "onReady", detail: ["handle"], keeps: "handle" },
} as const;

/** Where it is, as a content state, as it changes: `{ json, encoded }`, as a root's. */
export const CONTENT_STATE = {
  "clover-content-state-change": {
    prop: "onContentStateChange",
    detail: "first",
  },
} as const;

/** The content state's detail, as `<clover-root>`'s. */
export const CONTENT_STATE_DETAIL =
  "{ json: Record<string, unknown>; encoded: string }";

/**
 * `<clover-canvas>`: Clover's renderer for images, video, sound and PDFs. Alone, it draws what
 * it is given (`iiif-content`, `src`, or Canvases as a property); inside a
 * `<clover-root>`, given nothing, the root's view, as `Canvas` does.
 */
export const canvas: ElementSpec = {
  tag: "clover-canvas",
  kind: "part",
  attributes: {
    "iiif-content": { prop: "iiifContent", type: "string" },
    src: { prop: "src", type: "string" },
    tiled: { prop: "isTiledImage", type: "boolean" },
    label: { prop: "label", type: "string" },
    language: { prop: "language", type: "string" },
    "high-contrast": { prop: "highContrast", type: "boolean" },
    controls: { prop: "controls", type: "boolean" },
    "collapse-controls": { prop: "collapseControls", type: ["auto", "always"] },
    navigator: { prop: "navigator", type: "boolean" },
    placeholder: { prop: "placeholder", type: "boolean" },
    "heading-level": { prop: "headingLevel", type: "number", min: 1 },
    "viewing-direction": {
      prop: "viewingDirection",
      type: [
        "left-to-right",
        "right-to-left",
        "top-to-bottom",
        "bottom-to-top",
      ],
    },
    "animate-annotations": { prop: "animateAnnotations", type: "boolean" },
    "annotation-numbers": { prop: "annotationNumbers", type: "boolean" },
  },
  properties: [
    "iiifContent",
    "canvases",
    "src",
    "annotations",
    "options",
    "controlButtons",
    "controls",
  ],
  events: {
    ...READY,
    ...CONTENT_STATE,
    "clover-annotation-select": { prop: "onAnnotationSelect", detail: ["id"] },
    "clover-annotation-active": { prop: "onAnnotationActive", detail: ["id"] },
    "clover-caption-change": { prop: "onCaptionChange", detail: ["caption"] },
    "clover-ended": { prop: "onEnded", detail: [] },
  },
};

const RECT = "CloverRect";
const POINT = "CloverPoint";
const LATER = ["immediate?", "boolean"] as const;

/** The handle's methods, as the types declare `CloverCanvasHandle`. Never loaded by a page. */
export const handleMethodDocs: MethodDocs = {
  home: {
    parameters: [LATER],
    returns: "void",
    description: "Fit the whole view again, as Reset does.",
  },
  zoomBy: {
    parameters: [
      ["factor", "number"],
      ["at?", POINT],
      ["animate?", "boolean"],
    ],
    returns: "void",
    description:
      "Zoom by a factor (2 in, 0.5 out), about a point on the screen if given.",
  },
  panBy: {
    parameters: [
      ["dx", "number"],
      ["dy", "number"],
      ["animate?", "boolean"],
    ],
    returns: "void",
    description: "Move the view, in screen pixels.",
  },
  rotateBy: {
    parameters: [["degrees", "number"]],
    returns: "void",
    description: "Turn the view by an angle, clockwise.",
  },
  setRotation: {
    parameters: [["degrees", "number"], LATER],
    returns: "void",
    description: "Turn the view to an angle, clockwise.",
  },
  getRotation: {
    parameters: [],
    returns: "number",
    description: "The view's angle, in degrees clockwise.",
  },
  fitBounds: {
    parameters: [["bounds", RECT], LATER],
    returns: "void",
    description: "Frame a rectangle, in world units.",
  },
  fitItemRect: {
    parameters: [["index", "number"], ["rect", RECT], LATER],
    returns: "void",
    description:
      "Frame a rectangle in one image's own coordinates, by its place among those shown.",
  },
  fitCanvasRect: {
    parameters: [["canvasId", "string"], ["rect", RECT], LATER],
    returns: "boolean",
    description:
      "Frame a region of a Canvas shown, in its own coordinates (an xywh), kept whole as the view changes size, until it is moved; all of one shown alone is home. False before it is laid out.",
  },
  zoomToAnnotation: {
    parameters: [["id", "string"]],
    returns: "boolean",
    description:
      "Frame an annotation's hotspot and focus it, as picking it does: false while it has none.",
  },
  getBounds: {
    parameters: [],
    returns: RECT,
    description: "The visible rectangle, in world units.",
  },
  getHomeBounds: {
    parameters: [],
    returns: `${RECT} | null`,
    description: "What home fits: the whole view, in world units.",
  },
  getCamera: {
    parameters: [],
    returns: "CloverCamera",
    description: "The camera: where it looks, its zoom and its turn.",
  },
  getCanvasRegion: {
    parameters: [],
    returns: `{ canvasId: string; rect: ${RECT} } | null`,
    description:
      "The visible part of the Canvas filling most of the view, in its own coordinates: what a share link records.",
  },
  itemRectToWorld: {
    parameters: [
      ["index", "number"],
      ["rect", RECT],
    ],
    returns: `${RECT} | null`,
    description: "A rectangle in one image's own coordinates, in world units.",
  },
  worldToScreenPoint: {
    parameters: [["point", POINT]],
    returns: POINT,
    description: "A point in world units, on the screen.",
  },
  screenToWorldPoint: {
    parameters: [["point", POINT]],
    returns: POINT,
    description: "A point on the screen, in world units.",
  },
  on: {
    parameters: [
      [
        "event",
        '"open" | "viewport" | "change" | "error" | "backend" | "tap" | "hint"',
      ],
      ["listener", "(detail?: unknown) => void"],
    ],
    returns: "() => void",
    description:
      "Hear the renderer (viewport: the camera moved; change: new images); returns the way to stop.",
  },
};

/** The handle, as a property, and the event that brings it. */
export const handleDocs = {
  property: {
    type: "CloverCanvasHandle | null",
    readonly: true,
    description:
      "The Canvas's handle once its view is laid out (clover-ready), as onReady hands it in React: the camera and its coordinates (handle.zoomBy(2), handle.home()). Null before.",
  },
  event: {
    detail: "{ handle: CloverCanvasHandle }",
    description:
      "The view is laid out and fitted: its handle is here, and works from now on.",
  },
  controls: {
    type: "boolean | { zoom?: boolean; fullPage?: boolean; rotation?: boolean; reset?: boolean; annotations?: boolean; information?: boolean; map?: boolean; open?: boolean; [option: string]: unknown } | null",
    description:
      "Which of the Body's controls it shows, as Canvas's controls takes it: false for none, or some ({ rotation: false }), in place of the attribute. open is a PDF's: the link that opens its file in a new tab.",
  },
  controlButtons: {
    type: "CloverControlButtons | null",
    description:
      "The Body's controls, each replaced by a button you make: a function given the control's name, label and Clover's icon, returning the button. Clover keeps it named, keyed and in its state, presses the control with it, and adds its popover. Where zoom in, zoom out or reset would do nothing, its props carry aria-disabled and no click handler: spread them.",
  },
};

export const canvasDocs: ElementDocs = {
  name: "CloverCanvasElement",
  description:
    "Clover's renderer for images, video, sound and PDFs. Alone, it draws what it is given: a IIIF resource by URL (a Manifest gives its first Canvas), image URLs, or Canvases as a property. Inside a clover-root, given nothing, the root's view. As tall as --clover-body-height (60vh) or its own style.",
  attributes: {
    "iiif-content": {
      description:
        "A Canvas, a Manifest (its first Canvas) or a content state, by URL, in any Presentation version.",
    },
    src: {
      description:
        "An image's URL; with tiled, a IIIF Image API service's (its base URI or info.json).",
    },
    tiled: {
      description: "Read src as a IIIF Image API service.",
      default: "false",
    },
    label: {
      description:
        "The viewport's name, for an image given by src. A Canvas names it by its own label.",
    },
    language: { description: "The language to read IIIF text in." },
    "high-contrast": {
      description:
        "Clover's higher-contrast mode, for what is inside: the accent kept to rings, outlines and marks, never under words or a glyph, where the controls' dark fill takes its place, edged in the accent. On wherever the system asks for more contrast, too.",
      default: "false",
    },
    controls: {
      description: '"false" leaves out the controls over the Body.',
      default: "true",
    },
    "collapse-controls": {
      description:
        "When the view's controls (zoom, the turns, reset, full screen) collapse behind one button, at the end of the controls' one row, so the row fits any width and leaves the media more room: auto, only where the row cannot hold them all; always, wherever there are any. Pressed, the button opens a tray of them beside the rest.",
      default: "auto",
    },
    navigator: {
      description: "A small map of the whole image, while zoomed in.",
      default: "false",
    },
    placeholder: {
      description:
        '"false" opens a Canvas straight away, past its placeholderContainer.',
      default: "true",
    },
    "heading-level": {
      description:
        "The level of a PDF's first headings, one under the heading the PDF sits beneath. Past 6, each names what it heads instead.",
      default: "3",
    },
    "viewing-direction": {
      description:
        "How several Canvases (a spread) are laid out, in reading order.",
      default: "left-to-right",
    },
    "animate-annotations": {
      description:
        "Glide to a picked annotation, rather than frame it in one cut. Where reduced motion is asked for, it cuts.",
      default: "false",
    },
    "annotation-numbers": {
      description:
        "Number the annotations: each has its number by its hotspot and in the annotations menu, counted from 1, the Canvases shown together. Numbers that would overlap are one control, which opens them as a list. The menu shows and hides them all. Inside a root, the root's, as clover-annotations counts them.",
      default: "false",
    },
  },
  properties: {
    handle: handleDocs.property,
    controlButtons: handleDocs.controlButtons,
    controls: handleDocs.controls,
    iiifContent: {
      type: "string | Record<string, unknown> | null",
      description: "What to load and draw, as a URL or a IIIF resource.",
    },
    canvases: {
      type: "Record<string, unknown>[] | null",
      description:
        "Presentation 4 Canvases to draw, one or several shown together (a spread).",
    },
    src: {
      type: "string | string[] | null",
      description: "Image URLs, or image services with tiled.",
    },
    annotations: {
      type: "Array<{ id: string; target: string; label?: string; [key: string]: unknown }> | null",
      description:
        "Annotations to draw as hotspots, with rectangular (xywh) targets in the image's own coordinates.",
    },
    options: {
      type: "{ request?: { credentials?: RequestCredentials; headers?: Record<string, string>; fetch?: typeof fetch }; [key: string]: unknown } | null",
      description:
        "The Canvas's options: the request it loads with (credentials, headers, a fetch of your own), its gestures and more.",
    },
  },
  events: {
    "clover-ready": handleDocs.event,
    "clover-content-state-change": {
      detail: CONTENT_STATE_DETAIL,
      description:
        "Where it is, as a IIIF content state, as it changes: the Canvas within its Manifest, and the region in view or the media's time. Only for a Canvas loaded (iiif-content), handed as a property, or the root's.",
    },
    "clover-annotation-select": {
      detail: "{ id: string | null }",
      description:
        "An annotation was picked, on the Body or in its menu; null when it is let go.",
    },
    "clover-annotation-active": {
      detail: "{ id: string | null }",
      description: "An annotation is hovered or focused; null when none is.",
    },
    "clover-caption-change": {
      detail: "{ caption: { id: string; language?: string } | null }",
      description:
        "A caption file was chosen in the Captions menu, or Off (null).",
    },
    "clover-ended": {
      detail: "Record<string, never>",
      description: "A recording played to its end.",
    },
  },
};
