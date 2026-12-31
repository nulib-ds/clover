import type { ElementDocs, ElementSpec } from "../spec";
import {
  CONTENT_STATE,
  CONTENT_STATE_DETAIL,
  canvasDocs,
  handleDocs,
} from "./canvas";

/**
 * `<clover-pdf>`: a PDF that a Canvas paints. Alone, it shows what it is given; inside a
 * `<clover-root>`, given nothing, the root's view when it is one, as `Pdf` does.
 */
export const pdf: ElementSpec = {
  tag: "clover-pdf",
  kind: "part",
  attributes: {
    "iiif-content": { prop: "iiifContent", type: "string" },
    label: { prop: "label", type: "string" },
    language: { prop: "language", type: "string" },
    "high-contrast": { prop: "highContrast", type: "boolean" },
    controls: { prop: "controls", type: "boolean" },
    "collapse-controls": { prop: "collapseControls", type: ["auto", "always"] },
    placeholder: { prop: "placeholder", type: "boolean" },
    "heading-level": { prop: "headingLevel", type: "number", min: 1 },
  },
  properties: [
    "iiifContent",
    "canvas",
    "options",
    "controls",
    "controlButtons",
  ],
  events: { ...CONTENT_STATE },
};

export const pdfDocs: ElementDocs = {
  name: "CloverPdfElement",
  description:
    "A PDF that a IIIF Canvas paints, shown as its pages in one column that scrolls, with a seek bar through them, zoom, full screen, and a link that opens it in the browser. PDF.js, which reads it, loads only when one is shown. Alone, it shows what it is given; inside a clover-root, given nothing, the root's view when that is a PDF. As tall as --clover-body-height (60vh) or its own style.",
  attributes: {
    "iiif-content": {
      description:
        "A Canvas that paints a PDF, a Manifest (its first Canvas that does) or a content state, which can name a page of it (#page=6), by URL, in any Presentation version.",
    },
    label: {
      description:
        "The view's name. A PDF names it by its own label, its Canvas's or its Manifest's.",
    },
    language: { description: "The language to read IIIF text in." },
    "high-contrast": canvasDocs.attributes["high-contrast"],
    controls: canvasDocs.attributes.controls,
    "collapse-controls": {
      description:
        "When the view's controls (zoom, reset, full screen) collapse behind one button, at the end of the controls' one row, so the row fits any width: auto, only where the row cannot hold them all; always, wherever there are any. Pressed, the button opens a tray of them beside the rest.",
      default: "auto",
    },
    placeholder: canvasDocs.attributes.placeholder,
    "heading-level": {
      description:
        "The level of the PDF's own first headings, one under the heading it sits beneath.",
      default: "3",
    },
  },
  properties: {
    iiifContent: {
      type: "string | Record<string, unknown> | null",
      description: "What to load and show, as a URL or a IIIF resource.",
    },
    canvas: {
      type: "Record<string, unknown> | null",
      description:
        "A Presentation 4 Canvas that paints a PDF, to show in place of iiifContent.",
    },
    options: {
      type: "{ request?: { credentials?: RequestCredentials; headers?: Record<string, string>; fetch?: typeof fetch } } | null",
      description:
        "request: credentials, headers and a fetch of your own, for what it loads, the PDF among it.",
    },
    controls: {
      type: "boolean | { zoom?: boolean; fullPage?: boolean; reset?: boolean; information?: boolean; open?: boolean } | null",
      description:
        "Which of the Body's controls it shows: false for none, or some ({ open: false }), in place of the attribute.",
    },
    controlButtons: handleDocs.controlButtons,
  },
  events: {
    "clover-content-state-change": {
      detail: CONTENT_STATE_DETAIL,
      description:
        "The Canvas shown, within its Manifest, as a IIIF content state, each time that changes. It names no page of the PDF, so scrolling leaves it as it is.",
    },
  },
};
