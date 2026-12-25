import type { ElementDocs, ElementSpec } from "../spec";
import { handleDocs } from "./canvas";

/** `<clover-viewer>`: the Viewer, in one of its templates, Default unless it names another. */
export const viewer: ElementSpec = {
  tag: "clover-viewer",
  kind: "alone",
  attributes: {
    template: { prop: "template", type: ["default", "document", "gallery"] },
    "iiif-content": { prop: "iiifContent", type: "string" },
    "canvas-id": { prop: "defaultCanvasId", type: "string" },
    // Where it opens, not held there: the view moves on through the Collection.
    "manifest-id": { prop: "defaultManifestId", type: "string" },
    language: { prop: "language", type: "string" },
    "high-contrast": { prop: "highContrast", type: "boolean" },
    "search-query": { prop: "searchQuery", type: "string" },
    annotations: { prop: "annotations", type: "data" },
    "annotation-numbers": { prop: "annotationNumbers", type: "boolean" },
    "annotations-shown": { prop: "defaultAnnotationsShown", type: "boolean" },
    print: { prop: "print", type: "boolean" },
    // Past 6 the titles name what they head instead (`ui/heading.ts`).
    "heading-level": { prop: "headingLevel", type: "number", min: 2 },
    items: {
      prop: "items",
      type: ["slider", "list", "grid", "masonry", "false"],
    },
    "single-item": { prop: "singleItem", type: "boolean" },
    // A boolean, but for "collection" (`elements/viewer.tsx`).
    header: { prop: "header", type: "string" },
    panel: { prop: "panel", type: "boolean" },
    download: { prop: "download", type: "boolean" },
    languages: { prop: "languages", type: "boolean" },
    "interface-languages": { prop: "interfaceLanguages", type: "boolean" },
    // The templates' own (`templates/`): each one's, where it has it.
    "panel-open": { prop: "defaultPanelOpen", type: "boolean" },
    "panel-toggle": { prop: "panelToggle", type: "boolean" },
    "panel-layout": { prop: "panelLayout", type: ["accordion", "tabs"] },
    "panel-sections": { prop: "panelSections", type: "data" },
    "part-of-collection": { prop: "partOfCollection", type: "boolean" },
    "panel-labels": { prop: "panelLabels", type: "data" },
    "sidebar-open": { prop: "defaultSidebarOpen", type: "boolean" },
    "page-layout": { prop: "pageLayout", type: "boolean" },
    "storage-key": { prop: "storageKey", type: "string" },
    "animate-panes": { prop: "animatePanes", type: "boolean" },
    fill: { prop: "fill", type: "boolean" },
    "collapse-controls": { prop: "collapseControls", type: ["auto", "always"] },
    controls: { prop: "controls", type: "boolean" },
    size: { prop: "size", type: "string" },
    height: { prop: "height", type: "string" },
    gap: { prop: "gap", type: "string" },
    secondary: { prop: "secondary", type: ["summary", "navDate", "none"] },
    summary: { prop: "summary", type: "boolean" },
    "lightbox-items": { prop: "lightboxItems", type: ["slider", "pager"] },
    "lightbox-background-color": {
      prop: "lightboxBackgroundColor",
      type: "string",
    },
    "aria-label": { prop: "aria-label", type: "string" },
    "aria-labelledby": { prop: "aria-labelledby", type: "string" },
  },
  properties: [
    "iiifContent",
    "annotations",
    "request",
    "renderers",
    "canvasOptions",
    "controls",
  ],
  events: {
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

export const viewerDocs: ElementDocs = {
  name: "CloverViewerElement",
  description:
    "Clover's Viewer, in one of its templates: Default (the title over the Body, the thumbnails under it, the information panel beside them), Document (a work's pages in one column that scrolls, thumbnails beside them) or Gallery (a grid, each item opening in a lightbox). Each template loads when used, its styles with it.",
  attributes: {
    template: {
      description:
        "The layout: default, document or gallery. Default's comes with the element; another loads the first time one is shown.",
      default: "default",
    },
    "iiif-content": {
      description:
        "What to show: a URL, a content state, or a IIIF resource itself, as JSON.",
    },
    "canvas-id": { description: "The Canvas to open on." },
    "manifest-id": {
      description:
        "In a Collection, the Manifest to open first. The others stay reachable from it.",
    },
    language: { description: "The language to read IIIF text in." },
    "high-contrast": {
      description:
        "Clover's higher-contrast mode, for what is inside: the accent kept to rings, outlines and marks, never under words or a glyph, where the controls' dark fill takes its place, edged in the accent. On wherever the system asks for more contrast, too.",
      default: "false",
    },
    "search-query": {
      description: "A Content Search to run as the Manifest opens.",
    },
    annotations: {
      description:
        "Annotations to show beside the Manifest's own: a URL, or JSON (a list of URLs, or an AnnotationPage).",
    },
    "annotation-numbers": {
      description:
        "Number the annotations: each has its number on the picture and in the Annotations list, counted from 1 in each view, a spread's Canvases together. Numbers that would overlap on the picture are one control, which opens them as a list. The list and the Canvas's annotations menu show and hide them all.",
      default: "false",
    },
    "annotations-shown": {
      description:
        'Whether annotations start shown on the Body. "false" starts each annotation set hidden, and its toggle in Annotations or the Canvas\'s annotations menu shows it. Default and Gallery show them by default; Document, unless it is given, shows them in its full viewer and not on its pages.',
    },
    print: {
      description:
        "Offers Print in its Download, after the files: a view of the images the Canvases paint, under the resource's own words, in a new tab, for the browser to print, or to save as a PDF. In This page, the Canvases in view; in All pages, the Manifest's. Clover reads no license, so turn it on only for what may be copied.",
      default: "false",
    },
    "heading-level": {
      description:
        "The title's level, 2 or more, to fit the page's outline. The panel's sections are a level below.",
      default: "2",
    },
    items: {
      description:
        "Default and Gallery: Default's thumbnails, as a slider, list or grid, or \"false\" for none; Gallery's grid, as grid (its default) or masonry.",
      default: "slider",
    },
    "single-item": {
      description:
        "Default and Document: the thumbnails where the resource has one view too, which Document shows by default and Default does not; \"false\" leaves Document's out. Gallery's grid always shows them.",
      default: "false",
    },
    header: {
      description:
        'Default: "false" leaves out the title and provider over the Body. "collection" keeps only the Collection\'s line, where the Viewer is opened on a Collection (its title and a pager among its members), or an AnnotationCollection\'s, with no title or provider of the Manifest\'s; elsewhere there is no header.',
      default: "true",
    },
    panel: {
      description:
        "Default and Gallery: \"false\" leaves out the information panel, Default's beside its Body, the Gallery's beside its lightbox's view.",
      default: "true",
    },
    download: {
      description:
        "Default, Document and Gallery: \"false\" leaves out the downloads: Default's and the Gallery's from a Download button beside its panel's About heading, Document's from a Download button in its toolbar (its About offers none).",
      default: "true",
    },
    languages: {
      description:
        "Default, Document and Gallery: where what the resource says of itself comes in several languages, the panel's About heading offers them (Document's toolbar, as the A 文 glyph), and the whole Viewer reads in the one chosen. \"false\" leaves the choice out.",
      default: "true",
    },
    "interface-languages": {
      description:
        "Default, Document and Gallery: the panel's language toggle, beside its About heading (Document's A 文 glyph, in its toolbar), also offers Clover's interface languages (its control labels, section titles and announcements) that the resource has none of: the visitor's and the site's, where they differ. \"false\" leaves them out.",
      default: "true",
    },
    "panel-open": {
      description:
        "Default, Document and Gallery: whether the information panel starts open beside the page (the Gallery's, beside its lightbox's view). Default's and the Gallery's do, by default; Document's aside, on About, starts shut. Where it would slide over the page (a phone), it starts shut.",
    },
    "panel-toggle": {
      description:
        'Default: whether the panel\'s toggle shows while the panel is open beside the Body. "false" leaves it open there with nothing to close it. Wherever the panel is shut, or slides over the Body where there is no room beside it, the toggle still shows: the one way to open it.',
      default: "true",
    },
    "panel-layout": {
      description:
        "Default and Gallery: the panel's sections as stacked boxes, each opened by its heading, or as tabs. Document opens each alone in its aside.",
      default: "accordion",
    },
    "panel-sections": {
      description:
        'Default, Document and Gallery: which of the panel\'s sections it may have (Document\'s toolbar\'s buttons), as a JSON array: ["contents","search","transcript","annotations"] leaves out About and the rest. Each still shows only where the resource has data for it, and there is no panel where none of them does. "map" gives the map a section of its own; else About names the places and Annotations lists the georeferenced images, each shown on the map over the clover-body (Document: over its pages) as it is pressed.',
      default: "every section but the map",
    },
    "part-of-collection": {
      description:
        "Default, Document and Gallery: the panel's Collection section for the Collection the Manifest is partOf, fetched as it opens, listing its members. By default only a Collection the viewer was reached through has the section; About names the one the Manifest is part of either way.",
      default: "false",
    },
    "panel-labels": {
      description:
        "Default, Document and Gallery: what a panel section's tab or heading says (Document's button and aside), in place of its word in Clover's interface language, as JSON by the section's value: {\"annotations\": \"Chapters\"}, or a word by language tag to say it in several (clover-panel's labels).",
    },
    "sidebar-open": {
      description:
        "Document: whether the page thumbnails start shown beside the page. By default, where the resource has several pages; a single page's starts put away. Where they would float over the page (a phone), they start put away.",
    },
    "page-layout": {
      description:
        "Document: the page layout's control under the thumbnails' toggle, a small menu of Automatic (as the Manifest says), Single page and Two pages. Shown where the Manifest lays its pages out one or two at a time and has three or more. \"false\" leaves it out.",
      default: "true",
    },
    "storage-key": {
      description:
        'Default, Document and Gallery: where the width chosen for a pane is remembered (localStorage); "false" forgets it.',
    },
    "animate-panes": {
      description:
        'Default, Document and Gallery: slide a pane beside the others in and out as its toggle opens and shuts it, as a drag on past its narrowest slides it out (the Split\'s animate-panes); "false" shows and hides it at once. Where reduced motion is asked for, it always does.',
      default: "true",
    },
    fill: {
      description:
        "Default: as tall as the box it is in, the Body taking what the header and the thumbnails leave.",
      default: "false",
    },
    "collapse-controls": {
      description:
        "Default, Document and Gallery: when the Body's view controls (zoom, the turns, reset, full screen) collapse behind one button, the Gallery's in its lightbox: auto, only where the row cannot hold them all; always, wherever there are any, leaving the media more room. Document's view controls are its own, behind its magnifier: there, it is the Body's others (Views, a Canvas's information).",
      default: "auto",
    },
    controls: {
      description:
        "Default, Document and Gallery: \"false\" leaves out the Body's controls, the Gallery's in its lightbox. The panel's toggle stays, and the controls property leaves out some of them ({ fullPage: false }).",
      default: "true",
    },
    size: {
      description: "Gallery: the size of a cell in the grid.",
      default: "10rem",
    },
    height: {
      description:
        "Gallery: its height, auto (growing with its grid) or a CSS length, the grid scrolling under the header.",
      default: "auto",
    },
    gap: {
      description:
        "Gallery: the space between the grid's cells, a CSS length. Its inset unless set.",
    },
    secondary: {
      description:
        "Gallery: the line under each cell's label, where it has one: summary, navDate or none.",
      default: "summary",
    },
    summary: {
      description:
        'Gallery: the resource\'s summary under the title, cut to two lines with Read more under it where it runs longer; "false" leaves it out.',
      default: "true",
    },
    "lightbox-items": {
      description:
        "Gallery: how its lightbox moves on from the view it shows: a short strip of thumbnails (slider), or a pager, Previous, the position and Next.",
      default: "slider",
    },
    "lightbox-background-color": {
      description:
        "Gallery: its lightbox's background, any CSS color. None unless set: the page shows through, the grid out of sight while it is open; set, the grid stays in sight around it.",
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
    renderers: {
      type: "CloverRenderer[] | null",
      description:
        "Renderers of yours, for its Body: each claims views (canvasId, format or match) and draws one into a box of its own (render), returning what undoes it.",
    },
    canvasOptions: {
      type: "CloverCanvasOptions | null",
      description:
        "Default, Document and Gallery: the Body's Canvas options (its gestures, zoom limits and motion), the Gallery's in its lightbox.",
    },
    controls: {
      type: handleDocs.controls.type,
      description:
        "Default, Document and Gallery: which of the Body's controls it shows, the Gallery's in its lightbox, in place of the attribute: false for none of them, or some ({ fullPage: false }). It leaves controls out, never adding one a template leaves out (Document's pages show none of the view's), and the panel's toggle stays. open is a PDF's: the link that opens its file in a new tab.",
    },
    iiifContent: {
      type: "string | Record<string, unknown> | null",
      description:
        "What to show, as the attribute takes it, or a IIIF resource as an object.",
    },
  },
  events: {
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
