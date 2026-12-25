import type { ElementDocs, ElementSpec } from "../spec";

/** `<clover-root>`: a `Root` whose element is the page's own. */
export const root: ElementSpec = {
  tag: "clover-root",
  kind: "root",
  attributes: {
    "iiif-content": { prop: "iiifContent", type: "string" },
    "canvas-id": { prop: "canvasId", type: "string" },
    "manifest-id": { prop: "manifestId", type: "string" },
    language: { prop: "language", type: "string" },
    "high-contrast": { prop: "highContrast", type: "boolean" },
    "search-query": { prop: "searchQuery", type: "string" },
    annotations: { prop: "annotations", type: "data" },
    "annotation-pages": { prop: "annotationPages", type: ["view", "all"] },
    "annotation-numbers": { prop: "annotationNumbers", type: "boolean" },
    "annotations-shown": { prop: "defaultAnnotationsShown", type: "boolean" },
    print: { prop: "print", type: "boolean" },
    lang: { prop: "lang", type: "string" },
    "aria-label": { prop: "aria-label", type: "string" },
    "aria-labelledby": { prop: "aria-labelledby", type: "string" },
  },
  properties: [
    "iiifContent",
    "annotations",
    "request",
    "renderers",
    "gestures",
  ],
  events: {
    "clover-ready": { prop: "onReady", detail: ["clover"], keeps: "clover" },
    "clover-canvas-change": { prop: "onCanvasChange", detail: ["canvasId"] },
    "clover-manifest-change": {
      prop: "onManifestChange",
      detail: ["manifestId"],
    },
    "clover-status-change": {
      prop: "onStatusChange",
      detail: ["status", "error"],
    },
    "clover-content-state-change": {
      prop: "onContentStateChange",
      detail: "first",
    },
    "clover-search-change": { prop: "onSearchChange", detail: ["query"] },
    "clover-print": { prop: "onPrint", detail: ["canvases"], cancelable: true },
  },
};

export const rootDocs: ElementDocs = {
  name: "CloverRootElement",
  description:
    "The root of a layout of your own: it loads what it is given, holds the current view, and gives every part inside it the same state. The page's markup inside it stays as written.",
  attributes: {
    "iiif-content": {
      description:
        "What to show: a URL to a Manifest, Collection or Canvas, a content state, or a IIIF resource itself, as JSON.",
    },
    "canvas-id": {
      description:
        "The Canvas to open on. Changed later, the view moves there.",
    },
    "manifest-id": {
      description:
        "In a Collection, the Manifest to open first. Changed later, the view moves there.",
    },
    language: {
      description:
        "The language to read IIIF text in. The page's, then the browser's, by default.",
    },
    "high-contrast": {
      description:
        "Clover's higher-contrast mode, for what is inside: the accent kept to rings, outlines and marks, never under words or a glyph, where the controls' dark fill takes its place, edged in the accent. On wherever the system asks for more contrast, too.",
      default: "false",
    },
    "search-query": {
      description:
        "A Content Search to run once the Manifest shows, and whenever it changes.",
    },
    annotations: {
      description:
        "Annotations to show beside the Manifest's own: a URL, or JSON (a list of URLs, or an AnnotationPage).",
    },
    "annotation-pages": {
      description:
        "Whose referenced annotation pages to fetch: the current view's as it changes, or every Canvas's at once.",
      default: "view",
    },
    "annotation-numbers": {
      description:
        "Number the annotations: each has its number on the picture and in the Annotations list, counted from 1 in each view, a spread's Canvases together. Numbers that would overlap on the picture are one control, which opens them as a list. A search's results and a still Canvas's OCR have none. The list and the Canvas's annotations menu show and hide them all.",
      default: "false",
    },
    "annotations-shown": {
      description:
        "Whether annotations start shown on the Body. \"false\" starts each annotation set hidden, and its toggle in Annotations or the Canvas's annotations menu shows it. The Ranges' regions start hidden too, shown as one is picked in Contents. A search's results and a content state's own annotation still show.",
      default: "true",
    },
    print: {
      description:
        "Offers Print in Download, after the files: a view of the images the Canvases paint, under the resource's own words, in a new tab, for the browser to print, or to save as a PDF. In This page, the Canvases in view; in All pages, the Manifest's. Clover reads no license, so turn it on only for what may be copied.",
      default: "false",
    },
    lang: {
      description:
        "The language of what is inside, as anywhere in HTML. Clover marks its own words where they differ.",
    },
    "aria-label": {
      description:
        'Its name, where several sit side by side ("1 / 2"): a group so named, whose landmarks each add it to their own ("Items 1 / 2").',
    },
    "aria-labelledby": {
      description: "As aria-label, by an element of the page's that names it.",
    },
  },
  properties: {
    clover: {
      type: "CloverRootApi | null",
      readonly: true,
      description:
        "Its Clover, for a part of your own, once it has loaded (clover-ready): what React's hooks read, as methods of the same name (navigation(), visibleCanvases()…), the table of contents (contents()), its state and subscribe, its actions and channels, and its language. Null before.",
    },
    gestures: {
      type: "{ cooperative?: boolean; scrollToZoom?: boolean } | null",
      description:
        "How a pointer moves the views inside, for every clover-canvas, clover-scene and clover-map in it that leaves it unset, as clover-canvas's options.gestures: { cooperative: false } gives one finger's drag back to all of them.",
    },
    renderers: {
      type: "CloverRenderer[] | null",
      description:
        "Renderers of yours, for every clover-body in it: each claims views (canvasId, format or match) and draws one into a box of its own (render), returning what undoes it.",
    },
    iiifContent: {
      type: "string | Record<string, unknown> | null",
      description:
        "What to show, as the attribute takes it, or a IIIF resource as an object.",
    },
    annotations: {
      type: "string | Record<string, unknown> | Array<string | Record<string, unknown>> | null",
      description:
        "Annotations to show beside the Manifest's own, as URLs or objects.",
    },
    request: {
      type: "{ credentials?: RequestCredentials; headers?: Record<string, string>; fetch?: typeof fetch } | null",
      description:
        "Credentials, headers and a fetch of your own, for every request.",
    },
  },
  events: {
    "clover-ready": {
      detail: "{ clover: CloverRootApi }",
      description:
        "It has loaded what it was given: its Clover is there (clover), for a part of your own.",
    },
    "clover-canvas-change": {
      detail: "{ canvasId: string }",
      description: "The current Canvas changed.",
    },
    "clover-manifest-change": {
      detail: "{ manifestId: string }",
      description: "In a Collection, another Manifest opened.",
    },
    "clover-status-change": {
      detail: '{ status: "loading" | "ready" | "error"; error: Error | null }',
      description: "What it was given is loading, has loaded, or failed to.",
    },
    "clover-content-state-change": {
      detail: "{ json: Record<string, unknown>; encoded: string }",
      description:
        "The current view, as a IIIF content state, as it changes: at most every 100ms while it moves, and always its last place.",
    },
    "clover-search-change": {
      detail: "{ query: string }",
      description:
        'The search\'s query changed: a search run, from search-query or the Search field, and "" as it is cleared or another Manifest opens.',
    },
    "clover-print": {
      detail: "{ canvases: CloverResource[] }",
      description:
        "Print was pressed, for these Canvases, before Clover opens anything. Cancel it (preventDefault) to keep its view closed, for a page that makes the PDF itself.",
    },
  },
};
