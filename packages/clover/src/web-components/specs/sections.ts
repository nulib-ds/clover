import type { ElementDocs, ElementSpec } from "../spec";

/*
 * The parts that read their root's state: the current view, what the Manifest holds,
 * and what Clover is doing. Each draws nothing outside a `<clover-root>` (`needsRoot`),
 * but the map, which can show what it is given.
 */

const headingLevel = {
  "heading-level": { prop: "headingLevel", type: "number", min: 1 },
} as const;
const headingLevelDocs = (what: string) => ({
  "heading-level": {
    description: `The level of ${what}, one under the heading it sits beneath. Past 6, each names what it heads instead.`,
    default: "3",
  },
});
const OF_STEPS = {
  of: { prop: "of", type: ["views", "members", "targets"] },
} as const;
const ofStepsDocs = {
  of: {
    description:
      "What it steps through: the root's views, its Collection's members, or a content state's targets.",
    default: "views",
  },
};

export const status: ElementSpec = {
  tag: "clover-status",
  kind: "part",
  needsRoot: true,
  attributes: {
    loading: { prop: "loading", type: ["false"] },
    error: { prop: "error", type: ["false"] },
  },
  slots: ["loading", "error"],
};
export const statusDocs: ElementDocs = {
  name: "CloverStatusElement",
  description:
    "What the root is doing: its loading mark while it loads, announced as Loading…, and why it failed if it did, as an alert. Empty and out of sight once it is ready.",
  attributes: {
    loading: {
      description:
        '"false" shows no loading mark and only announces it, for a layout whose Body shows its own.',
    },
    error: {
      description:
        '"false" shows no alert when it fails, for a layout whose Body says it in its middle.',
    },
  },
  slots: {
    loading: {
      description:
        "What it shows and announces while loading, in place of the mark: words, as a copy (a span; give it no ids).",
    },
    error: {
      description:
        "What it shows, as an alert, if loading failed, in place of Clover's interface words: as a copy (give it no ids).",
    },
  },
};

export const position: ElementSpec = {
  tag: "clover-position",
  kind: "part",
  needsRoot: true,
  attributes: { ...OF_STEPS, as: { prop: "as", type: ["span", "p", "div"] } },
};
export const positionDocs: ElementDocs = {
  name: "CloverPositionElement",
  description:
    "The current position, as a count: Item 3 of 12. It keeps the room of its widest count, so nothing beside it moves.",
  attributes: {
    ...ofStepsDocs,
    as: { description: "The element to draw.", default: "span" },
  },
};

export const next: ElementSpec = {
  tag: "clover-next",
  kind: "part",
  needsRoot: true,
  attributes: OF_STEPS,
};
export const nextDocs: ElementDocs = {
  name: "CloverNextElement",
  description:
    "A button to the next view (or member), shown disabled where there is none.",
  attributes: ofStepsDocs,
};

export const previous: ElementSpec = {
  tag: "clover-previous",
  kind: "part",
  needsRoot: true,
  attributes: OF_STEPS,
};
export const previousDocs: ElementDocs = {
  name: "CloverPreviousElement",
  description:
    "A button to the previous view (or member), shown disabled where there is none.",
  attributes: ofStepsDocs,
};

export const language: ElementSpec = {
  tag: "clover-language",
  kind: "part",
  needsRoot: true,
  attributes: {
    "interface-languages": { prop: "interfaceLanguages", type: "boolean" },
    menu: { prop: "menu", type: "boolean" },
  },
};
export const languageDocs: ElementDocs = {
  name: "CloverLanguageElement",
  description:
    "The languages to read the resource in, as About offers them, for a layout to place where it likes: the languages its values come in, then Clover's interface languages it has none of, the one in use chosen, which sets the root's reading. A row of their codes after the A 文 glyph, folded past five into the glyph and the code in use, which opens them. Nothing under two languages.",
  attributes: {
    "interface-languages": {
      description:
        '"false" offers the languages the resource comes in alone, without Clover\'s interface languages it has none of.',
      default: "true",
    },
    menu: {
      description:
        "Folded into the A 文 glyph and the code in use, which opens the rest as a menu, however few there are.",
      default: "false",
    },
  },
};

export const download: ElementSpec = {
  tag: "clover-download",
  kind: "part",
  needsRoot: true,
  attributes: headingLevel,
};
export const downloadDocs: ElementDocs = {
  name: "CloverDownloadElement",
  description:
    "The renderings of the page in view and of the Manifest (a PDF, a text, a full-size file), as links in two groups, This page and All pages. Where the clover-root's print is on, each group with an image to print ends in Print. Nothing while there is nothing to download or print.",
  attributes: headingLevelDocs("its groups' titles"),
};

export const search: ElementSpec = {
  tag: "clover-search",
  kind: "part",
  needsRoot: true,
  attributes: {
    ...headingLevel,
    sticky: { prop: "sticky", type: "boolean" },
    size: { prop: "size", type: ["large", "small"] },
  },
};
export const searchDocs: ElementDocs = {
  name: "CloverSearchElement",
  description:
    "Renders the search responses for the Manifest's IIIF Content Search service: a search field, and a list of results that walks the user through its Canvases. It renders nothing when the Manifest has no service.",
  attributes: {
    ...headingLevelDocs("each Canvas's group of results"),
    size: {
      description: "The field's size. Use small for a narrow column.",
      default: "large",
    },
    sticky: {
      description:
        "Keeps the field in view while the results scroll in a box of their own under it, inside whatever holds the element to a height (a panel's open section, a box of the page's own); where nothing does, they run on with the page.",
    },
  },
};

export const contents: ElementSpec = {
  tag: "clover-contents",
  kind: "part",
  needsRoot: true,
  attributes: {},
};
export const contentsDocs: ElementDocs = {
  name: "CloverContentsElement",
  description:
    "The Manifest's table of contents (its Ranges), as a tree of links to each section, the one in view marked.",
  attributes: {},
};

export const transcript: ElementSpec = {
  tag: "clover-transcript",
  kind: "part",
  needsRoot: true,
  attributes: {
    follow: { prop: "follow", type: "boolean" },
    find: { prop: "find", type: "boolean" },
    ...headingLevel,
    sticky: { prop: "sticky", type: "boolean" },
    size: { prop: "size", type: ["large", "small"] },
  },
};
export const transcriptDocs: ElementDocs = {
  name: "CloverTranscriptElement",
  description:
    "The words of the recording or pages in view. A recording's are its captions as a transcript (or its WebVTT transcript, as its annotation provides one), following where it plays: each cue goes to its time, and a field over them finds words in them, with steps through the cues that have them. Then come any plain-text transcripts. A page with no such file shows its OCR, the supplementing text on its regions, by paragraph, line or word. Where several pages in view have words, each page's are under its Canvas's label.",
  attributes: {
    follow: {
      description:
        '"false" stops the current cue being kept in view as it plays, and opened at as its section opens.',
      default: "true",
    },
    find: {
      description:
        '"false" leaves out the field that finds words in the captions, and its steps.',
      default: "true",
    },
    ...headingLevelDocs("each page's label, where several in view have words"),
    sticky: {
      description:
        "The find field held in view as the cues scroll in a box of their own under it, inside whatever holds the element to a height (a panel's open section, a box of the page's own); where nothing does, they run on with the page. A plain-text transcript, a page's OCR and several pages' words scroll with what holds them.",
    },
    size: {
      description:
        "The find field's size, as clover-search's: large, or small, a tad smaller, for a narrow column.",
      default: "large",
    },
  },
};

export const annotations: ElementSpec = {
  tag: "clover-annotations",
  kind: "part",
  needsRoot: true,
  attributes: {
    scope: { prop: "scope", type: ["view", "all"] },
    places: { prop: "places", type: "boolean" },
    ...headingLevel,
  },
  properties: ["renderEntry"],
};
export const annotationsDocs: ElementDocs = {
  name: "CloverAnnotationsElement",
  description:
    "The annotations, by Canvas: each to pick, which frames it on the Body, with its region pictured.",
  attributes: {
    scope: {
      description: "Every Canvas's annotations, or only the view's.",
      default: "all",
    },
    places: {
      description:
        "\"false\" leaves out the resource's georeferenced images, listed by Canvas as its other annotations are, each pressed to show it on the map over the clover-body. Its places are clover-about's.",
      default: "true",
    },
    ...headingLevelDocs("its Canvases' labels"),
  },
  properties: {
    renderEntry: {
      type: "((entry: { id: string; canvasId: string; annotation: Record<string, unknown> }) => Node | string | null | undefined) | null",
      description:
        "Your own drawing of an annotation's content: a node or text, in place of its bodies. A new node each time.",
    },
  },
};

export const collection: ElementSpec = {
  tag: "clover-collection",
  kind: "part",
  needsRoot: true,
  attributes: headingLevel,
};
export const collectionDocs: ElementDocs = {
  name: "CloverCollectionElement",
  description:
    "The Collection the Manifest was reached through: its label, summary and members, each to open, its homepage and its address.",
  attributes: headingLevelDocs("its titles"),
};

export const collectionSelect: ElementSpec = {
  tag: "clover-collection-select",
  kind: "part",
  needsRoot: true,
  attributes: {},
  events: {
    "clover-change": { prop: "onChange", detail: ["manifestId"] },
  },
};
export const collectionSelectDocs: ElementDocs = {
  name: "CloverCollectionSelectElement",
  description:
    "A menu of the Collection's members, choosing the Manifest shown. A key steps through it and Enter opens the one stepped to.",
  attributes: {},
  events: {
    "clover-change": {
      detail: "{ manifestId: string }",
      description: "A member was chosen, before Clover opens it.",
    },
  },
};

export const about: ElementSpec = {
  tag: "clover-about",
  kind: "part",
  needsRoot: true,
  attributes: {
    "canvas-summary": { prop: "canvasSummary", type: "boolean" },
    download: { prop: "download", type: "boolean" },
    languages: { prop: "languages", type: "boolean" },
    "interface-languages": { prop: "interfaceLanguages", type: "boolean" },
    thumbnail: { prop: "thumbnail", type: "boolean" },
    label: { prop: "label", type: "boolean" },
    ...headingLevel,
  },
};
export const aboutDocs: ElementDocs = {
  name: "CloverAboutElement",
  description:
    "The information panel's first section, on its own: the label and thumbnail, summary, places (navPlace, each shown on the map over the clover-body as it is pressed), metadata, required statement, date, rights, homepage, see also, downloads and address.",
  attributes: {
    "canvas-summary": {
      description: "Also the Canvas in view's summary, before the resource's.",
      default: "false",
    },
    download: {
      description: '"false" leaves out the downloads.',
      default: "true",
    },
    languages: {
      description:
        'Alone: outside a clover-panel, where what the resource says of itself comes in several languages, a choice of them over what it says, the whole clover-root reading in the one chosen. "false" leaves it out.',
      default: "true",
    },
    "interface-languages": {
      description:
        "Alone: outside a clover-panel, its language toggle also offers Clover's interface languages (its control labels, section titles and announcements) that the resource has none of: the visitor's and the site's, where they differ. \"false\" leaves them out.",
      default: "true",
    },
    thumbnail: {
      description: '"false" leaves out the resource\'s thumbnail.',
      default: "true",
    },
    label: {
      description: '"false" leaves out the resource\'s label, its heading.',
      default: "true",
    },
    ...headingLevelDocs("each section's title"),
  },
};

export const map: ElementSpec = {
  tag: "clover-map",
  kind: "part",
  attributes: {
    "iiif-content": { prop: "iiifContent", type: "string" },
    overlay: { prop: "overlay", type: "boolean" },
    "overlay-opacity": { prop: "overlayOpacity", type: "number", min: 0 },
    overlays: { prop: "overlays", type: ["view", "all"] },
    items: {
      prop: "items",
      type: ["list", "grid", "slider", "masonry", "false"],
    },
    outlines: { prop: "outlines", type: "boolean" },
    allmaps: { prop: "allmaps", type: "boolean" },
    "style-url": { prop: "styleUrl", type: "string" },
    "scroll-zoom": { prop: "scrollZoom", type: "boolean" },
    cooperative: { prop: "cooperative", type: "boolean" },
    zoom: { prop: "zoom", type: "number", min: 0 },
    "animation-duration": {
      prop: "animationDuration",
      type: "number",
      min: 0,
    },
    navigable: { prop: "navigable", type: "boolean" },
    credits: { prop: "credits", type: "boolean" },
    language: { prop: "language", type: "string" },
    "high-contrast": { prop: "highContrast", type: "boolean" },
  },
  properties: ["iiifContent", "navPlace", "georeferences", "request"],
  events: { "clover-select": { prop: "onSelect", detail: ["feature"] } },
};
export const mapDocs: ElementDocs = {
  name: "CloverMapElement",
  description:
    "Shows where a IIIF resource is: the places in its navPlace, and its georeferenced images laid over the map. Inside a clover-root it maps the root's resource; alone, its iiif-content. Items lists each place and image under it.",
  attributes: {
    "iiif-content": {
      description: "Alone: a IIIF resource, by URL, to map.",
    },
    overlay: {
      description: '"false" leaves out the georeferenced images.',
      default: "true",
    },
    "overlay-opacity": {
      description: "The georeferenced images' opacity, 0 to 1.",
      default: "1",
    },
    overlays: {
      description:
        "Inside a root: whose georeferenced images to show, the Canvases' in view (view) or every Canvas's (all), the map then zooming to the one in view as it changes. Content that is georeference annotations shows all unless set. Alone, every image shows.",
      default: "view",
    },
    items: {
      description:
        'How Items lists the places and images under the map: list, grid, slider or masonry. "false" lists none, and the page must then give a list of its own (a clover-items of="georeferences", say): the list is the map in words, and how a keyboard reaches each place.',
      default: "list",
    },
    outlines: {
      description:
        'Shows a gear beside the zoom buttons with two options, wherever the map lays georeferenced images and can be moved (never in the Canvas\'s small map box until it is expanded). Outlines draws the edge of every georeferenced image; Selection outline hides the accent outline around the chosen one. "false" shows no gear.',
      default: "true",
    },
    allmaps: {
      description:
        "Adds a link to Allmaps Viewer, Allmaps' mark on a control at the map's lower corner, where Allmaps can open what the map shows by its address: georeference annotations given as the content (an Annotation or an AnnotationPage), or an annotation Allmaps hosts. It opens in a new tab.",
      default: "false",
    },
    "style-url": {
      description: "A MapLibre style URL. Clover's relief basemap by default.",
    },
    "scroll-zoom": {
      description:
        "Zooms with a plain wheel too, not only one with Ctrl or ⌘ held (as a trackpad's pinch comes). Off by default, so scrolling the page never gets caught in the map.",
      default: "false",
    },
    cooperative: {
      description:
        "Leaves one finger's drag to the page, as an embedded Google map does, and says over the map to use two. A mouse's drag still pans, a plain wheel scrolls the page (Ctrl or ⌘ with it zooms), and in full screen the map takes both. \"false\" gives one finger's drag to the map.",
      default: "true",
    },
    zoom: {
      description:
        "How close it frames its places: a lone point at this zoom, several no closer. 8 for a point and 12 for several by default; 15 shows a point's streets.",
    },
    "animation-duration": {
      description:
        'Seconds it takes to glide from what it frames to the next: another Canvas, a place or an image chosen, as clover-canvas\'s options.animationDuration is for its camera. "0" goes there at once, as it always does where less motion is asked for.',
      default: "0.6",
    },
    navigable: {
      description:
        'Whether it can be moved at all: dragged, pinched, wheeled, double-clicked or keyed, with its zoom buttons, and its places named as they are pointed at or pressed, as clover-canvas\'s options.gestures.navigable is for its view. "false" keeps it where it frames, its places marked, a press left to the page; turned "false", it lets go of the place it named.',
      default: "true",
    },
    credits: {
      description:
        "\"false\" hides the basemap's credits, the ⓘ in the map's corner. The basemap's license may require them, so credit it on the page yourself first.",
      default: "true",
    },
    language: { description: "Alone: the language to read IIIF text in." },
    "high-contrast": {
      description:
        "Clover's higher-contrast mode, for what is inside: the accent kept to rings, outlines and marks, never under words or a glyph, where the controls' dark fill takes its place, edged in the accent. On wherever the system asks for more contrast, too.",
      default: "false",
    },
  },
  properties: {
    iiifContent: {
      type: "string | Record<string, unknown> | null",
      description: "Alone: what to map, by URL or as a IIIF resource.",
    },
    navPlace: {
      type: "Record<string, unknown> | null",
      description: "Alone: GeoJSON to draw, as navPlace is.",
    },
    georeferences: {
      type: "unknown[] | null",
      description: "Alone: Georeference Extension annotations to overlay.",
    },
    request: {
      type: "{ credentials?: RequestCredentials; headers?: Record<string, string>; fetch?: typeof fetch } | null",
      description: "Alone: credentials, headers and a fetch of your own.",
    },
  },
  events: {
    "clover-select": {
      detail:
        "{ feature: { title?: string; canvasId?: string; [key: string]: unknown } }",
      description: "A place was chosen, on the map or in its list.",
    },
  },
};
