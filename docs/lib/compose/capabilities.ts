import type { PartDemoResource } from "docs/lib/part-demo-resources";

/**
 * What Clover handles, by what a reader or an agent would ask for ("3D", "captions", "a
 * map"), each with the parts that handle it and a sample to show it on. It is the one
 * table the compose helpers keep by hand (AGENTS.md, "Agent tools (WebMCP)"): nothing
 * else in the code says what a part is for in these words. The IIIF properties each
 * property part reads (`label`, `requiredStatement`) are not here: `catalog.ts` reads
 * them from the parts' specs.
 *
 * It grows with Clover: `catalog.test.ts` fails while a part is in no capability, or a
 * capability names a part or a sample Clover does not have. A new part gets a line here,
 * in an entry it belongs to or a new one; a new format or feature, an entry, with the
 * words a reader would ask for it by. A word is found in its inflections too ("zoomed",
 * "zooming" and "zooms" are "zoom"; `suggest.ts`), so each is written once, in its plain
 * form; what is said only in words apart ("tick up to four … to compare") is `together`.
 *
 * Two groups lead what an agent is told first (`overview` in `suggest.ts`, and
 * `llms.txt`): the formats Clover shows with nothing to set up (`modality`: images, video,
 * sound, 3D models and text), and what it has for research (`research`: annotations and
 * their layers, comparing, transcripts, search, contents, maps, a view to cite). A word
 * may be in several entries, where a kind of material means several things (a newspaper
 * is pages, their text, a search and its articles): a need by that word gets them all.
 * Its order is kept: a part's own sample is its first entry's (`sampleOfPart`), so a new
 * entry goes after those that already name its parts.
 */
export type CapabilityGroup = "modality" | "research";

/**
 * Each group, as an agent is told of it, and the words a need asks for all of it by
 * ("research", "media"), besides its own name. `catalog.test.ts` holds each to a
 * capability or more.
 */
export const GROUPS = {
  modality: {
    says: "The formats Clover shows, each ready in the Viewer, or in a Body in a layout of your own, with nothing to set up.",
    words: ["modalities", "media", "media types", "formats"],
  },
  research: {
    says: "What Clover has for research: annotating and comparing, reading and searching text, mapping, and citing a view.",
    words: ["researchers", "scholarship", "scholarly", "close reading"],
  },
} as const satisfies Record<
  CapabilityGroup,
  { says: string; words: readonly string[] }
>;

export interface Capability {
  /** What it is, in one sentence a reader could have asked for. */
  says: string;
  /**
   * Other words a reader asks for it by ("captions" for `transcripts`), besides its own
   * name, lowercase: what `suggest.ts` matches a need against.
   */
  words?: readonly string[];
  /**
   * Words that mean it only together, wherever each is in a need: one from each list, so
   * "tick up to four in a gallery to compare" is choosing to compare, where no phrase of
   * `words` is in it. Each a single lowercase word, found in its inflections as `words`
   * are; a word that means something else beside another ("check whether Clover can
   * compare") stays out.
   */
  together?: readonly (readonly string[])[];
  /** The parts that handle it, by their names (`Body`), the one to show it with first. */
  parts: readonly string[];
  /**
   * A sample that has it, among the docs' mocks and examples (`part-demo-resources.ts`):
   * where a preview shows it. None for what needs the page's own code (a tooltip).
   */
  resource?: PartDemoResource;
  /** Where an agent is told of it first: a format Clover shows, or what it has for research. */
  group?: CapabilityGroup;
  /**
   * A second sample, shown beside the first, each in a Root of its own: for what is two
   * resources at once (comparing). An address of its own, never a mock's path, as a
   * preview reads the pair as it is written.
   */
  beside?: PartDemoResource;
  /**
   * What the page itself does, for what Clover takes from it (an index's results, the
   * resources chosen): said with the capability, so an agent builds it with Clover and
   * knows what is the page's. One with no sample takes the page's own content, as its
   * note says, and is listed rather than placed.
   */
  page?: string;
  /**
   * What only code gives its parts for it, by part: `{ Items: ["items", "onSelect"] }`,
   * each a code prop the part has (`catalog.test.ts`), answered whole with the need.
   */
  code?: Readonly<Record<string, readonly string[]>>;
}

export const CAPABILITIES = {
  image: {
    says: "Images, zoomed deep through the IIIF Image API, or as plain files.",
    words: [
      "photo",
      "photograph",
      "picture",
      "deep zoom",
      "zoom",
      "tiles",
      "iiif image api",
      "image service",
      "info.json",
      "artwork",
      "scan",
    ],
    parts: ["Body", "Canvas"],
    resource: "paged",
    group: "modality",
  },
  paged: {
    says: "Books: pages one at a time or facing, in any viewing direction.",
    words: [
      "book",
      "pages",
      "page turning",
      "spread",
      "facing pages",
      "viewing direction",
      "right to left",
      "top to bottom",
      "manuscript",
      "newspaper",
      "documents",
    ],
    parts: ["Body", "Canvas", "Items"],
    resource: "paged",
  },
  video: {
    says: "Video, with its captions, chapters and annotations on its time.",
    words: [
      "film",
      "movie",
      "moving image",
      "footage",
      "hls",
      "dash",
      "streaming",
    ],
    parts: ["Body", "Canvas", "Transcript"],
    resource: "footage",
    group: "modality",
  },
  audio: {
    says: "Sound on a timeline, with its captions, chapters and the Canvas that accompanies it.",
    words: [
      "sound",
      "recording",
      "music",
      "podcast",
      "timeline",
      "oral history",
      "interview",
      "broadcast",
      "radio",
      "listen",
      "hear",
      "speech",
      "spoken",
      "talk",
    ],
    parts: ["Body", "Timeline", "Transcript"],
    resource: "audio",
    group: "modality",
  },
  "3d": {
    says: "3D: glTF models in a IIIF Presentation 4 Scene, turned and zoomed by pointer, key or control.",
    words: [
      "3d model",
      "3d object",
      "model",
      "gltf",
      "glb",
      "scene",
      "three dimensional",
      "sculpture",
      "artifact",
    ],
    parts: ["Body", "Scene"],
    resource: "model",
    group: "modality",
  },
  navigation: {
    says: "Moving between views: thumbnails as a slider, across or down, a list, a grid or masonry, or a pager.",
    words: [
      "thumbnails",
      "thumbnail strip",
      "pager",
      "slider",
      "carousel",
      "vertical slider",
      "masonry",
      "next and previous",
    ],
    parts: ["Items", "Position", "Previous", "Next"],
    resource: "paged",
  },
  annotations: {
    says: "Annotations (commenting, tagging, linking), listed by layer and framed on the Body when picked.",
    words: [
      "annotation",
      "comments",
      "commenting",
      "tags",
      "tagging",
      "notes",
      "hotspots",
      "highlights",
    ],
    parts: ["Annotations", "Body"],
    resource: "tagging",
    group: "research",
  },
  annotationCollections: {
    says: "AnnotationCollections: annotation pages across Canvases read as one named layer, their annotations stepped and listed as a Collection's members are.",
    words: [
      "annotation collection",
      "annotationcollection",
      "layer",
      "layers",
      "markup",
      "crowdsourcing",
    ],
    parts: ["Items", "Annotations", "Body"],
    resource: "layers",
    group: "research",
  },
  compare: {
    says: "Comparing: resources side by side, each in a Root of its own, moved and zoomed apart; Canvases painted side by side in one view; one image of a Choice at a time (an X-ray, then the natural light); and annotation sets shown or hidden over the view.",
    words: [
      "comparison",
      "comparing",
      "collate",
      "collation",
      "versions",
      "variants",
      "juxtapose",
      "before and after",
      "choice",
      "multispectral",
      "x-ray",
    ],
    parts: ["Body", "Annotations", "Canvas"],
    resource: "wave",
    beside: "fuji",
    group: "research",
  },
  discovery: {
    says: "Browsing resources from many collections and institutions at once: Items, alone, lays out the resources a page gives it (`items`) as a grid, masonry or a list, each item's figure the page's own where it wants (`renderItem`), and says which is chosen (`onSelect`); a chosen one opens in a Root, or several side by side.",
    page: "Facets, and search across collections, come from the page's own index of the resources' metadata (their `metadata`, `navDate`, `navPlace`, `provider` and `rights`, and records their `seeAlso` links to): its results are what Items is given.",
    words: [
      "facets",
      "faceted",
      "faceted search",
      "faceted controls",
      "facet controls",
      "faceted browse",
      "faceting",
      "filters",
      "filtering",
      "refine",
      "browse",
      "browsing",
      "discovery",
      "search across collections",
      "search across institutions",
      "across collections",
      "across institutions",
      "cross collection",
      "aggregation",
      "aggregator",
      "results grid",
      // A collection as a field of the index, never a IIIF Collection to step through.
      "by collection",
      "collection facet",
      "collection facets",
      "collection filter",
      // The index's terms, never the Body's controls.
      "controlled vocabulary",
    ],
    parts: ["Items"],
    code: { Items: ["items", "renderItem", "onSelect"] },
    group: "research",
  },
  selection: {
    says: "Choosing resources to compare: a card of the page's own for each, pictured by Thumbnail and titled by Label, each given its resource outside a Root (`value`, `label`); the addresses chosen, two to four, are then a layout's `resources`, each shown in a Root of its own.",
    page: "The choice is the page's to keep, a checkbox on each card: Items' items are links, and a checkbox cannot sit in a link.",
    words: [
      "selection",
      "multi select",
      "multiselect",
      "select items",
      "select multiple",
      "select to compare",
      "choose to compare",
      "pick to compare",
      "compare selected",
      "selected items",
      "checkbox",
      "checkboxes",
      "check box",
      "check boxes",
      "tick box",
      "tick boxes",
      "select several",
      "pick several",
      "choose several",
      "add to compare",
      "add to comparison",
      "compare list",
      "comparison list",
      "comparison tray",
      "shortlist",
    ],
    /*
     * "Check" and "mark" stay out: a need checks whether Clover compares, and marks a
     * region to compare. "Chose" and "chosen" are no inflection `suggest.ts` finds.
     */
    together: [
      ["select", "pick", "choose", "chose", "chosen", "tick"],
      ["compare", "comparison"],
    ],
    parts: ["Thumbnail", "Label"],
    group: "research",
  },
  sync: {
    says: 'Views kept in step, as when comparing: each Body hands its view\'s handle to `onReady` (`clover-ready` as an element), so as one moves (`on("viewport")`, `getBounds()`) the page frames the same part of the others (`fitBounds()`), each as a share of its own image (`getHomeBounds()`).',
    page: "Which view leads is the page's to say, the one pressed, scrolled or focused, so the views never follow one another round.",
    words: [
      "synchronized",
      "synchronize",
      "synchronised",
      "synchronise",
      "synced",
      "sync zoom",
      "sync views",
      "lock zoom",
      "zoom lock",
      "linked views",
      "linked zoom",
      "locked together",
      "same zoom",
      "same region",
      "same area",
      "lockstep",
      "in step",
      "in tandem",
      "in unison",
      // Never "mirrored" alone, which an image flipped is.
      "mirrored views",
      "mirrored zoom",
    ],
    /*
     * A view's own moves, never a page's: a transcript scrolls with its recording, and
     * pages are stepped through together, neither of which is a view kept in step.
     * "Follow" stays out too, as a transcript follows its video. "Moving" and "moved" are
     * written out, as no word is cut to fewer than four letters (`suggest.ts`).
     */
    together: [
      ["zoom", "pan", "move", "moving", "moved"],
      ["together", "lock", "tandem", "unison", "mirror"],
    ],
    parts: ["Body", "Canvas"],
    code: { Body: ["onReady"] },
    resource: "wave",
    beside: "fuji",
    group: "research",
  },
  transcripts: {
    says: "Captions and plain-text transcripts, following a recording as it plays.",
    words: [
      "transcript",
      "captions",
      "subtitles",
      "webvtt",
      "vtt",
      "oral history",
      "interview",
      "lecture",
    ],
    parts: ["Transcript", "Body"],
    resource: "transcripts",
    group: "research",
  },
  search: {
    says: "Content Search: a field, and its results by Canvas, from the resource's search service.",
    words: [
      "content search",
      "full text search",
      "search inside",
      "find in text",
      "newspaper",
    ],
    parts: ["Search", "Body"],
    resource: "search",
    group: "research",
  },
  text: {
    says: "Text: a transcription and its translation, each language to choose; OCR to select and copy over the page's image; a page's plain text beside it; and its words found through a Content Search service.",
    words: [
      "ocr",
      "transcription",
      "full text",
      "fulltext",
      "select text",
      "copy text",
      "reading",
      "handwriting",
      "manuscript",
      "newspaper",
    ],
    parts: ["Annotations", "Transcript", "Search", "Body"],
    resource: "manuscript",
    group: "modality",
  },
  contents: {
    says: "A table of contents from the resource's Ranges, the section in view marked.",
    words: [
      "table of contents",
      "toc",
      "ranges",
      "structures",
      "sections",
      "chapters",
      "newspaper",
    ],
    parts: ["Contents", "Body"],
    resource: "paged",
    group: "research",
  },
  collections: {
    says: "Collections: their members to pick, step through or list.",
    words: ["collection", "members", "many manifests", "exhibit", "exhibition"],
    parts: ["Collection", "CollectionSelect", "Items"],
    resource: "collection",
  },
  maps: {
    says: "Maps: a resource's places (navPlace) and its georeferenced images.",
    words: [
      "map",
      "navplace",
      "places",
      "georeference",
      "georeferenced",
      "geolocation",
    ],
    parts: ["Map"],
    resource: "navplace",
    group: "research",
  },
  downloads: {
    says: "Downloads: a resource's renderings (a PDF, a text), for the page in view and for all pages.",
    words: ["download", "pdf", "renderings"],
    parts: ["Download", "Rendering"],
    resource: "page-transcript",
  },
  "information-panel": {
    says: "An information panel of sections, as tabs or stacked boxes, shown and hidden by a toggle.",
    words: [
      "information panel",
      "panel",
      "sidebar",
      "tabs",
      "accordion",
      "about",
      "description",
      "details",
    ],
    parts: ["Panel", "Tab", "About", "PanelToggle"],
    resource: "paged",
  },
  panes: {
    says: "Panes side by side, resized by drag or keyboard, a pane shown and hidden by its toggle (a PanelToggle naming it) or shut by dragging its handle; a pane that doesn't fit floats over the others, opened by its toggle.",
    words: [
      "split",
      "side by side",
      "resizable",
      "columns",
      "drawer",
      "floating",
      "responsive",
    ],
    parts: ["Split", "SplitPane", "SplitHandle"],
    resource: "paged",
  },
  status: {
    says: "Loading and what went wrong, shown and announced.",
    words: ["loading", "errors", "error"],
    parts: ["Status"],
    resource: "paged",
  },
  languages: {
    says: "Resources in several languages, each value in the visitor's language, and Clover's interface language (control labels, section titles, announcements), with an A 文 glyph to choose between them.",
    words: [
      "multilingual",
      "translation",
      "translations",
      "language toggle",
      "interface language",
      "i18n",
      "internationalization",
      "localization",
    ],
    parts: ["Panel", "About", "Language"],
    resource: "languages",
  },
  "content-state": {
    says: "IIIF content states: open a resource at a Canvas, a region or a time, and report the view as one, as an object or encoded for a link.",
    words: [
      "deep link",
      "share link",
      "permalink",
      "bookmark",
      "start time",
      "cite",
      "citation",
      "share a view",
      "link to a region",
    ],
    parts: ["Body", "Items"],
    resource: "paged",
    group: "research",
  },
  // No sample: the docs' provider answers in `npm run dev` alone (`docs/mocks/auth/`).
  authorization: {
    says: "Images whose provider controls access, asked for as IIIF Authorization Flow 2.0 defines it: the provider's prompt in its own words, its page in a new tab, and Log out in the Body's controls.",
    words: [
      "iiif auth",
      "auth",
      "authentication",
      "access control",
      "restricted",
      "protected",
      "login",
      "log in",
      "logout",
      "clickthrough",
      "terms of use",
      "content advisory",
      "kiosk",
      "probe service",
    ],
    parts: ["Body", "Canvas"],
  },
  controls: {
    says: "The Body's controls: zoom, rotation, reset and full screen, with its captions and annotations menus, each shown or hidden, or replaced by a button of the page's own.",
    words: [
      "zoom controls",
      "fullscreen",
      "full screen",
      "rotate",
      "rotation",
      "toolbar",
      "buttons",
    ],
    parts: ["Body", "Canvas", "Scene", "Timeline"],
    resource: "paged",
  },
  values: {
    says: "Any IIIF language map as text, HTML or Markdown, in the defined language.",
    words: ["language map", "markdown", "html"],
    parts: ["Value"],
  },
  "own-controls": {
    says: "Clover's tooltip and Read more, for controls and text of the page's own.",
    words: ["tooltip", "tip", "read more", "own controls", "custom button"],
    parts: ["Tip", "ReadMore"],
  },
  inset: {
    says: "A thumb in a small box, a picture or a map kept small, laid over a Body under its controls, a press on which expands what it is a thumb of.",
    words: ["inset", "minimap", "picture in picture", "small map", "thumb box"],
    parts: ["Inset"],
  },
} as const satisfies Record<string, Capability>;

/**
 * Other words for the IIIF properties the property parts read, where a person asks for one
 * by an everyday word ("the title", never "the label"; 2026-12-21, as AI + MCP's pages have
 * a researcher ask for a layout), by the property's own name, which `catalog.ts` gives each
 * already. A work's description is no one property's: it is what the information panel's
 * About shows, above.
 */
export const PROPERTY_WORDS: Readonly<Record<string, readonly string[]>> = {
  label: ["title"],
  requiredStatement: ["attribution"],
  rights: ["license", "copyright"],
};

export type CapabilityName = keyof typeof CAPABILITIES;
