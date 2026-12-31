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
 * form. A word that asks for a thing wherever it is said is in `words`; one said of the
 * thing itself, or with other senses, in `passing`; one that means it by what else is
 * said ("tick up to four … to compare"), in `together`. What Clover has nothing for, where
 * a word of its own would answer for it, is `BEYOND`, below.
 *
 * Two groups lead what an agent is told first (`overview` in `suggest.ts`, and
 * `llms.txt`): the formats Clover shows with nothing to set up (`modality`: images, video,
 * sound, 3D models, PDFs and text), and what it has for research (`research`: annotations
 * and their layers, comparing, transcripts, search, contents, maps, a view to cite). A word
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

/**
 * Words that mean a thing by what else a need says, wherever each is in it: one of `say`,
 * with one of `with`, and none of `without`. What `say` finds is then read as nothing
 * else, so "rotate the helmet" is a model turned, and "rotate the page" the Body's
 * control. Each a lowercase word or phrase, found in its inflections as `words` are; a
 * word that means something else beside another ("check whether Clover can compare")
 * stays out.
 */
export interface Together {
  say: readonly string[];
  with?: readonly string[];
  without?: readonly string[];
}

/**
 * What lies flat, and how it is turned: rotated by the Body's control. Anything else
 * rotated is an object, turned to see its other sides.
 */
const FLAT = [
  "photo",
  "photograph",
  "picture",
  "image",
  "page",
  "folio",
  "sheet",
  "letter",
  "document",
  "manuscript",
  "newspaper",
  "map",
  "plan",
  "print",
  "plate",
  "drawing",
  "painting",
  "poster",
  "postcard",
  "negative",
  "slide",
  "view",
  "screen",
  "zoom",
  "button",
  "control",
  "degree",
  "clockwise",
  "upright",
  "sideways",
] as const;

/** What a page sets beside the view, a pane of its own: not a second thing to compare. */
const BESIDE = [
  "text",
  "transcript",
  "transcription",
  "translation",
  "captions",
  "annotation",
  "notes",
  "comments",
  "tags",
  "title",
  "label",
  "metadata",
  "details",
  "description",
  "summary",
  "credit",
  "contents",
  "search",
  "thumbnails",
  "list",
  "map",
  "pin",
  "recording",
  "audio",
  "video",
  "panel",
  "pane",
  "button",
  "link",
] as const;

/** Who a picture shows, for a request to name or label them. */
const PEOPLE = [
  "person",
  "people",
  "face",
  "figure",
  "men",
  "women",
  "children",
  "everyone",
] as const;

/** What is spoken in: what is said there is a transcript's, where a letter's is its text. */
const SPOKEN = [
  "interview",
  "oral history",
  "recording",
  "speech",
  "talk",
  "lecture",
  "video",
  "film",
] as const;

/** Who holds a work, and says what its record says of it. */
const HOLDERS = ["library", "museum", "archive"] as const;

/** What a work's holder says of it, never what a letter the holder has says. */
const HOLDER_SAYS = HOLDERS.flatMap((who) =>
  ["what", "does", "do"].map((word) => `${word} ${who} say`),
);

/** Whose page a link goes to, where it is no link to the view: its publisher's own. */
const ITS_SITE = ["website", ...HOLDERS, "catalog", "catalogue"] as const;

export interface Capability {
  /** What it is, in one sentence a reader could have asked for. */
  says: string;
  /**
   * Other words a reader asks for it by ("captions" for `transcripts`), besides its own
   * name, lowercase: what `suggest.ts` matches a need against.
   */
  words?: readonly string[];
  /**
   * Words that ask for it only where a need says nothing else (2026-12-21): the thing
   * itself ("photograph", "book", "interview"), and a word with other senses ("pin",
   * "panel"). So "compare two photographs" is comparing alone, and "her photographs" are
   * images.
   */
  passing?: readonly string[];
  /** Words that mean it by what else a need says (`Together`). */
  together?: readonly Together[];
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
   * For one that takes the page's own content, how a layout gives it, its content `…`. One
   * with none is for the page's code to add.
   */
  given?: string;
  /**
   * What only code gives its parts for it, by part: `{ Items: ["items", "onSelect"] }`,
   * each a code prop the part has (`catalog.test.ts`), answered whole with the need.
   */
  code?: Readonly<Record<string, readonly string[]>>;
  /**
   * What the Root is given for it, or the Viewer, which takes the Root's props: `{
   * annotationNumbers: true }`. A layout that answers the need has it set (`withRoot`), as
   * its parts by themselves would not do what was asked.
   */
  root?: Readonly<Record<string, string | number | boolean>>;
}

export const CAPABILITIES = {
  image: {
    says: "Images, zoomed deep through the IIIF Image API, or as plain files.",
    words: [
      "deep zoom",
      "zoom",
      "up close",
      "look up close",
      "close up",
      "closer",
      "high resolution",
      "enlarge",
      "magnify",
      "full size",
      "tiles",
      "iiif image api",
      "image service",
      "info.json",
    ],
    passing: [
      "image",
      "photo",
      "photograph",
      "picture",
      "artwork",
      "scan",
      "detail",
      "brushwork",
      "brushstroke",
    ],
    together: [
      {
        say: ["close", "closely"],
        with: ["look", "see", "view", "get", "examine"],
      },
      // The picture, never the page's type.
      {
        say: ["bigger", "larger"],
        without: [
          "type",
          "text",
          "font",
          "print",
          "letter",
          "word",
          "heading",
          "captions",
          "subtitles",
        ],
      },
    ],
    parts: ["Body", "Canvas"],
    resource: "paged",
    group: "modality",
  },
  paged: {
    says: "Books: pages one at a time or facing, in any viewing direction.",
    words: [
      "page turning",
      "turn pages",
      "leaf through",
      "page by page",
      "folio by folio",
      "spread",
      "facing pages",
      "viewing direction",
      "right to left",
      "top to bottom",
      "manuscript",
      "newspaper",
    ],
    passing: ["book", "pages", "documents", "sheet music"],
    together: [{ say: ["page"], with: ["through", "thru", "forward", "back"] }],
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
      "newsreel",
      "hls",
      "dash",
      "streaming",
    ],
    passing: ["watch", "play"],
    together: [
      { say: ["clip"], without: ["clippings", "paper", "audio", "sound"] },
    ],
    parts: ["Body", "Canvas", "Transcript"],
    resource: "footage",
    group: "modality",
  },
  audio: {
    says: "Sound on a timeline, with its captions, chapters and the Canvas that accompanies it.",
    words: [
      "sound",
      "listen",
      "hear",
      "heard",
      "spoken",
      "singing",
      "timeline",
      "wax cylinder",
      "phonograph",
      "cassette",
      // Never "tape" alone, which mends a letter.
      "tape of",
      "tape recording",
    ],
    passing: [
      "recording",
      "music",
      "podcast",
      "oral history",
      "interview",
      "broadcast",
      "radio",
      "speech",
      "talk",
      "play",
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
      // IIIF's Scene, never the one a painting shows (`ALONE`, `suggest.ts`).
      "iiif scene",
      "presentation 4 scene",
      "gltf",
      "glb",
      "three dimensional",
      "spin",
      "all sides",
      "all angles",
      "every side",
      "every angle",
      "every which way",
    ],
    passing: ["model", "scene", "sculpture", "artifact"],
    together: [
      { say: ["rotate"], without: FLAT },
      {
        say: ["walk around", "walk round"],
        without: ["exhibit", "exhibition", "gallery", "museum", "city", "town"],
      },
      {
        say: ["turn", "flip"],
        with: ["around", "round", "over", "side", "back", "underside"],
        without: FLAT,
      },
    ],
    parts: ["Body", "Scene"],
    resource: "model",
    group: "modality",
  },
  pdf: {
    says: "PDFs that a Canvas paints: their pages in one column to scroll and zoom, a seek bar to go to any of them, the words they have to select, copy and find, and a link that opens the file.",
    page: "A PDF with no IIIF resource goes in a Manifest the page makes, as JSON: one Canvas, painted with a body whose `format` is `application/pdf`.",
    words: ["pdf viewer", "pdf reader", "pdf document viewer", "tagged pdf"],
    // What a library has as a PDF as often as not.
    passing: [
      "thesis",
      "theses",
      "dissertation",
      "etd",
      "finding aid",
      "collection guide",
      "reports",
      "annual report",
      "technical report",
      "white paper",
      "meeting minutes",
      "born digital document",
    ],
    together: [
      // "A document viewer for our PDFs" names no template, as "in the Document viewer" does.
      {
        say: ["document viewer"],
        with: ["pdf"],
        without: ["in document viewer"],
      },
      // Where its Open opens it, and no tab of a Panel's.
      { say: ["new tab"], with: ["pdf"] },
    ],
    parts: ["Body", "Pdf"],
    resource: "pdf",
    group: "modality",
  },
  navigation: {
    says: "Moving between views: thumbnails as a slider, across or down, a list, a grid or masonry, or a pager.",
    words: [
      "thumbnails",
      "thumbnail strip",
      "filmstrip",
      "previews",
      "contact sheet",
      "light table",
      "grid",
      "pager",
      "carousel",
      "vertical slider",
      "masonry",
      "slideshow",
      "next and previous",
      "previous and next",
      "arrows",
      "arrow keys",
      "go through",
      "step through",
      "click through",
      "flip through",
      "flick through",
      "swipe",
      "one by one",
      "one after another",
      "laid out",
      "spread out",
      "at once",
      "at a glance",
    ],
    passing: ["slider", "gallery"],
    together: [
      { say: ["next", "previous"], without: ["next to"] },
      {
        say: ["item"],
        with: ["every", "all"],
        without: ["find", "look", "search"],
      },
      { say: ["at a time"], with: ["one"] },
      { say: ["one page", "one screen"], with: ["all", "every", "whole"] },
      { say: ["strip"], with: ["picture", "image", "photo", "photograph"] },
    ],
    parts: ["Items", "Position", "Previous", "Next"],
    resource: "paged",
  },
  annotations: {
    says: "Annotations (commenting, tagging, linking), listed by layer and framed on the Body when picked.",
    words: [
      "annotation",
      "annotate",
      "comments",
      "commenting",
      "tags",
      "tagging",
      "notes",
      "hotspots",
      "highlights",
      "callouts",
      "underline",
      "arrow",
      "box around",
      "point to",
      "point out",
      "point at",
      "draw attention",
      "who's who",
      "who is who",
    ],
    passing: ["circle", "identify"],
    together: [
      // To label a person in a picture, never a resource's `label`.
      {
        say: ["label", "identify", "circle", "mark"],
        with: [...PEOPLE, "her", "him", "them", "who", "part"],
      },
      {
        say: ["mark"],
        with: ["where", "spot", "area", "region", "detail", "each"],
      },
      {
        say: ["name"],
        with: PEOPLE,
        without: ["find", "look", "search"],
      },
      {
        say: ["who is in", "who's in"],
        with: ["photo", "photograph", "picture", "image", "painting"],
      },
      // Arrows drawn on a picture, never those that turn its pages.
      { say: ["arrows"], with: ["point", "draw"] },
    ],
    parts: ["Annotations", "Body"],
    resource: "tagging",
    group: "research",
  },
  annotationNumbers: {
    says: "Numbered annotations, as in the key to a group portrait: with the Root's `annotationNumbers`, or the Viewer's, each has its number on the picture and in the Annotations list, counted from 1 in each view.",
    words: [
      "numbered annotations",
      "numbered notes",
      "numbered comments",
      "numbered hotspots",
      "numbered callouts",
      "numbered markers",
      "numbered labels",
      "numbered key",
      "numbered parts",
      "numbered details",
      "numbered figures",
    ],
    together: [
      // To number what a picture shows: never how many there are, nor a number it has.
      {
        say: ["number"],
        with: [
          ...PEOPLE,
          "annotation",
          "note",
          "comment",
          "hotspot",
          "callout",
          "part",
          "detail",
          "feature",
          "building",
          "object",
        ],
        without: [
          "number of",
          "page number",
          "call number",
          "accession number",
          "catalog number",
          "inventory number",
          "object number",
          "item number",
          "part number",
          "plate number",
          "figure number",
          "negative number",
          "building number",
          "box number",
          "folder number",
        ],
      },
    ],
    root: { annotationNumbers: true },
    parts: ["Annotations", "Body"],
    resource: "tagging",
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
    says: "Comparing: resources side by side, each in a Root of its own, moved and zoomed apart, under one title (`title`), a line about each (`context`); Canvases painted side by side in one view; one image of a Choice at a time (an X-ray, then the natural light); and annotation sets shown or hidden over the view.",
    words: [
      "comparison",
      "comparing",
      "collate",
      "collation",
      "versions",
      "variants",
      "juxtapose",
      "before and after",
      "before after",
      "then and now",
      "difference",
      "next to each other",
      "flick between",
      "flip between",
      "fade between",
      "multispectral",
      "x-ray",
    ],
    passing: ["choice"],
    together: [
      { say: ["different", "differ"], with: ["what", "how"] },
      { say: ["change"], with: ["between", "over time", "over the years"] },
      // How a street changed, never how to change a color.
      { say: ["changed"], with: ["how", "what"] },
      {
        say: ["overlay", "superimpose", "line up"],
        with: ["two", "three", "both", "another", "copies"],
      },
      // Two things side by side; what sits beside the view is a pane (`panes`).
      { say: ["side by side"], without: ["compare", ...BESIDE] },
      { say: ["side by side"], with: ["two", "three"], without: ["compare"] },
      { say: ["one screen", "same screen"], with: ["two", "three", "both"] },
      {
        say: ["next to", "beside"],
        with: ["put", "set", "place"],
        without: BESIDE,
      },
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
      {
        say: ["select", "pick", "choose", "chose", "chosen", "tick"],
        with: ["compare", "comparison"],
      },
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
      {
        say: ["zoom", "pan", "move", "moving", "moved"],
        with: ["together", "lock", "tandem", "unison", "mirror"],
      },
    ],
    parts: ["Body", "Canvas"],
    code: { Body: ["onReady"] },
    resource: "wave",
    beside: "fuji",
    group: "research",
  },
  transcripts: {
    says: "Captions and plain-text transcripts, following a recording as it plays, and the words of a book's pages, from its text files or its OCR.",
    words: [
      "transcript",
      "captions",
      "subtitles",
      "follow along",
      "read along",
      "webvtt",
      "vtt",
    ],
    passing: ["oral history", "interview", "lecture"],
    together: [
      {
        say: ["lecture"],
        with: ["recorded", "listen", "hear", "watch", "play"],
      },
      {
        say: ["words"],
        with: ["speech", "speak", "talk", "say", "said", "sing", "song"],
        without: ["find", "look", "search", "where"],
      },
      {
        say: ["say", "saying", "said", "transcribe", "transcription"],
        with: SPOKEN,
        without: ["find", "look", "search", "where"],
      },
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
      "look up",
      "mention",
      "keyword",
      "newspaper",
    ],
    together: [
      {
        say: ["find", "locate", "look for"],
        with: [
          "word",
          "name",
          "surname",
          "phrase",
          "passage",
          "reference",
          "every",
          "all",
          "where",
        ],
        without: ["find out"],
      },
      {
        say: ["word", "phrase"],
        with: ["where", "which", "anyone", "appear"],
      },
      { say: ["appear"], with: ["where", "which"] },
      {
        say: ["how many times", "how often"],
        with: ["say", "said", "name", "word", "appear"],
      },
    ],
    parts: ["Search", "Body"],
    resource: "search",
    group: "research",
  },
  text: {
    says: "Text: a transcription and its translation, each language to choose; OCR to select and copy over the page's image, and to read beside it; a page's plain text beside it; and its words found through a Content Search service.",
    words: [
      "ocr",
      "transcription",
      "transcribe",
      "type up",
      "typed up",
      "full text",
      "fulltext",
      "select text",
      "copy text",
      "handwriting",
      "manuscript",
      "newspaper",
    ],
    passing: ["reading"],
    together: [
      // What a letter says; what a person says is a transcript.
      {
        say: ["say"],
        with: ["what"],
        without: [...SPOKEN, ...HOLDER_SAYS, "tags", "notes", "comments"],
      },
      // A translation is a text's, read beside it, but one of the site's own words.
      {
        say: ["translation", "translate", "translated"],
        without: [
          "interface",
          "button",
          "label",
          "control",
          "menu",
          "viewer",
          "site",
          "website",
          "caption",
          "subtitle",
        ],
      },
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
      "outline of",
      "newspaper",
    ],
    together: [{ say: ["jump", "skip", "take me"], with: ["to"] }],
    parts: ["Contents", "Body"],
    resource: "paged",
    group: "research",
  },
  collections: {
    says: "Collections: their members to pick, step through or list.",
    words: ["collection", "many manifests", "exhibit", "exhibition"],
    passing: ["members"],
    parts: ["Collection", "CollectionSelect", "Items"],
    resource: "collection",
  },
  maps: {
    says: "Maps: a resource's places (navPlace), and its georeferenced images laid over today's streets, as faint as the Map's `overlayOpacity` makes them.",
    words: [
      "map",
      "navplace",
      "places",
      "georeference",
      "georeferenced",
      "geolocation",
      "coordinates",
    ],
    passing: ["pin", "route", "location"],
    together: [
      // An old plan over today's streets, never two pictures compared.
      {
        say: ["overlay", "superimpose", "fade", "lay", "on top"],
        with: ["map", "plan", "street", "town", "city", "survey"],
      },
      {
        say: ["where"],
        with: [
          "taken",
          "took",
          "made",
          "found",
          "sent",
          "posted",
          "written",
          "printed",
          "born",
          "live",
          "lived",
          "happened",
          "from",
        ],
      },
    ],
    parts: ["Map"],
    resource: "navplace",
    group: "research",
  },
  downloads: {
    says: "Downloads: a resource's renderings (a PDF, a text), for the page in view and for all pages.",
    words: ["download", "pdf", "renderings"],
    together: [
      {
        say: ["save"],
        with: ["copy", "file", "photo", "image", "picture", "scan", "computer"],
      },
    ],
    parts: ["Download", "Rendering"],
    resource: "page-transcript",
  },
  print: {
    says: "Print, or a PDF made by the browser: with the Root's `print`, or the Viewer's, Download offers a resource's images under its own words, a page each, to print or save. Clover reads no license, so turn it on only for images the page may redistribute.",
    // Never "print" inside a need, as a print is a picture (`ALONE`), nor "printing", a trade.
    words: [
      "print to pdf",
      "print as pdf",
      "print as a pdf",
      "save as pdf",
      "save as a pdf",
      "it as a pdf",
      "make a pdf",
      "printable",
      "printout",
      "print it out",
      "print button",
      "print the images",
      "print the pages",
    ],
    root: { print: true },
    parts: ["Download"],
    resource: "search",
  },
  record: {
    says: "What a work's record says of it, as text beside the view: its summary, its metadata a row each, its credit line, its rights and its page at the library.",
    words: [
      "about",
      "description",
      "record",
      "cataloging",
      "cataloguing",
      ...HOLDER_SAYS,
    ],
    passing: ["details", "information"],
    together: [
      { say: ["tell me", "learn", "more"], with: ["about"] },
      // What is known of it, never what is said in it.
      {
        say: ["about this", "about it"],
        without: ["talk", "speak", "sing", "post", "blog", "essay"],
      },
      // A catalog's record, never a recording, a record player or a parish's records.
      {
        say: [
          "catalog record",
          "catalogue record",
          "library record",
          "museum record",
          "archival record",
          "bibliographic record",
          "item record",
          "object record",
          "full record",
          "its record",
          "record details",
          "record beside",
          "record next",
        ],
        without: ["recording", "recorded"],
      },
    ],
    parts: [
      "Summary",
      "Metadata",
      "RequiredStatement",
      "Rights",
      "Homepage",
      "Body",
    ],
    resource: "paged",
  },
  "information-panel": {
    says: "An information panel of sections, as tabs or stacked boxes, shown and hidden by a toggle.",
    words: ["information panel", "side panel", "sidebar", "accordion", "tabs"],
    passing: ["panel"],
    parts: ["Panel", "Tab", "About", "PanelToggle"],
    resource: "paged",
  },
  panes: {
    says: "Panes side by side, resized by drag or keyboard, a pane shown and hidden by its toggle (a PanelToggle naming it) or shut by dragging its handle; a pane that doesn't fit floats over the others, opened by its toggle, but one of words, in a layout written here, goes under the view.",
    words: ["split", "side by side", "resizable", "floating", "responsive"],
    passing: ["columns", "drawer"],
    parts: ["Split", "SplitPane", "SplitHandle"],
    resource: "paged",
  },
  status: {
    says: "Loading and what went wrong, shown and announced.",
    words: ["loading"],
    passing: ["errors"],
    parts: ["Status"],
    resource: "paged",
  },
  languages: {
    says: "Resources in several languages, each value in the visitor's language, and Clover's interface language (control labels, section titles, announcements), with an A 文 glyph to choose between them.",
    words: [
      "multilingual",
      "bilingual",
      "language toggle",
      "interface language",
      "i18n",
      "internationalization",
      "localization",
    ],
    together: [
      // The site's own words, never a page's: that translation is read beside it.
      {
        say: ["translate", "translated", "translation"],
        with: [
          "interface",
          "button",
          "label",
          "control",
          "menu",
          "viewer",
          "site",
          "website",
        ],
        without: ["page of", "letter", "manuscript", "transcript", "text"],
      },
    ],
    parts: ["Panel", "About", "Language"],
    resource: "languages",
  },
  "content-state": {
    says: "IIIF content states: open a resource at a Canvas, a region, a time or a page of a PDF, and report the view as one, as an object or encoded for a link.",
    words: [
      "deep link",
      "share",
      "share link",
      "shareable link",
      "permalink",
      "permanent link",
      "stable link",
      "link to this",
      "bookmark",
      "start time",
      "cite",
      "citation",
      "send this",
      "email this",
      "share a view",
      "link to a region",
    ],
    together: [
      {
        say: ["link"],
        with: [
          "moment",
          "time",
          "minute",
          "exact",
          "spot",
          "view",
          "page",
          "passage",
          "detail",
          "share",
          "send",
          "email",
        ],
        without: ITS_SITE,
      },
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
      "whole screen",
      "fill the screen",
      "rotate",
      "rotate it",
      "rotation",
      "toolbar",
    ],
    passing: ["buttons"],
    together: [
      {
        say: ["turn", "flip"],
        with: ["sideways", "upright", "upside down", "right way", "degree"],
      },
    ],
    parts: ["Body", "Canvas", "Pdf", "Scene", "Timeline"],
    resource: "paged",
  },
  values: {
    says: "Words of the page's own, a welcome, a caption or a story, or any IIIF language map: text, HTML or Markdown, in the defined language.",
    words: [
      "language map",
      "markdown",
      "html",
      "own words",
      "own text",
      "own story",
      "own introduction",
      "own description",
      "own caption",
      "we wrote",
      "i wrote",
      "we have written",
      "i have written",
      "wall text",
      "exhibit text",
      "exhibition text",
      "interpretive text",
      "curatorial text",
      "introductory text",
      "intro text",
      "welcome text",
      "blurb",
    ],
    // A story is a newspaper's too, or one told in an interview.
    passing: [
      "story",
      "narrative",
      "essay",
      "introduction",
      "welcome",
      "paragraph",
    ],
    together: [
      { say: ["write", "wrote", "written"], with: ["story", "paragraph"] },
      {
        say: ["story", "essay", "paragraph"],
        with: ["beside", "alongside", "next to", "under", "below", "above"],
        // "Its story" is what the record says of it, its summary.
        without: ["newspaper", "clipping", "article", "map", "its story"],
      },
      {
        say: ["introduction", "introduce", "welcome"],
        with: ["exhibit", "exhibition", "page", "visitor", "text", "message"],
      },
    ],
    parts: ["Value"],
    given: '{ "part": "Value", "props": { "as": "p", "value": "…" } }',
  },
  story: {
    says: "A story that moves its picture as it is read (scrollytelling): each passage is words of the page's own and the place in the work they are about, and the Body goes there as the passage is scrolled to.",
    words: [
      "scrollytelling",
      "scrollytell",
      "scrolly",
      "scroll story",
      "scrolling story",
      "scroll driven",
      "follows the scroll",
      "follow the scroll",
      "follows as i scroll",
      "visual essay",
      "photo essay",
      "picture essay",
      "blog post",
      "blog like",
      "blog style",
      "long read",
      "longread",
      "long form",
      "longform",
      "feature article",
      "tell a story",
      "tells a story",
      "telling a story",
      "tell the story",
      "tells the story",
      "telling the story",
    ],
    together: [
      {
        say: ["scroll", "scrolls", "scrolling"],
        with: [
          "story",
          "narrative",
          "essay",
          "article",
          "post",
          "tour",
          "paragraph",
          "passage",
          "moves",
          "zooms",
          "pans",
        ],
        without: ["search", "list", "thumbnail", "newspaper", "wheel"],
      },
      {
        say: ["story", "narrative", "essay", "article", "post", "tour"],
        with: [
          "moves the picture",
          "picture moves",
          "moves the view",
          "zooms in",
          "zooms to",
          "pans to",
          "detail by detail",
          "from detail to detail",
          "part by part",
        ],
      },
      // What it is about is its subject, whatever else that names: "a story about this map".
      {
        say: ["story", "narrative", "essay"],
        with: ["about"],
        without: ["newspaper", "clipping", "search", "find", "paragraph"],
      },
    ],
    parts: ["Passage", "Body"],
    given:
      '{ "part": "Passage", "props": { "target": "#xywh=1200,800,900,600" }, "children": [{ "part": "Value", "props": { "as": "p", "value": "…" } }] }',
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
    given:
      '{ "part": "Inset", "props": { "label": "…" }, "children": [{ "part": "Thumbnail" }] }',
  },
} as const satisfies Record<string, Capability>;

/** How a need asks for a thing, as a capability's `words`, `passing` and `together` say it. */
export type Asked = Pick<Capability, "words" | "passing" | "together">;

/**
 * How a person asks for the IIIF properties the property parts read, by everyday words
 * ("the title", never "the label"; 2026-12-21, as AI + MCP's pages have a researcher ask for
 * a layout), by the property's own name, which `catalog.ts` gives each already. A work's
 * description is no one property's: it is what its record says, above (`record`).
 */
export const PROPERTY_WORDS: Readonly<Record<string, Asked>> = {
  label: { words: ["title"] },
  // A photograph's caption, never a film's.
  summary: {
    // Said of the work alone: a story told across several is a layout's own (2026-12-22).
    words: ["its story"],
    together: [
      {
        say: ["captions"],
        with: ["photo", "photograph", "picture", "image", "print", "drawing"],
        without: ["video", "film", "movie", "audio", "sound", "recording"],
      },
    ],
  },
  metadata: {
    words: [
      "catalog record",
      "catalogue record",
      "catalog entry",
      "catalogue entry",
      "wall label",
      "object label",
      "museum label",
      "call number",
      "shelfmark",
      "accession number",
      "provenance",
      "dimensions",
      "what size",
      "how big",
      "how large",
      "how tall",
    ],
    passing: [
      "tombstone",
      "facts",
      "date",
      "creator",
      "maker",
      "medium",
      "materials",
      "donor",
    ],
    together: [
      { say: ["made of"], with: ["what"] },
      // Who made it, and when: "filmed" is no film to play.
      {
        say: [
          "took",
          "taken",
          "made",
          "painted",
          "drew",
          "wrote",
          "written",
          "printed",
          "built",
          "carved",
          "composed",
          "filmed",
          "recorded",
          "photographed",
          "gave",
          "donated",
        ],
        with: ["who", "when"],
      },
    ],
  },
  requiredStatement: { words: ["attribution", "credit", "courtesy"] },
  rights: {
    words: [
      "license",
      "licence",
      "copyright",
      "public domain",
      "permission",
      "reuse",
    ],
    together: [
      // In a book or a class, never "can I use it with WordPress?".
      {
        say: ["can i use", "may i use", "can we use", "may we use"],
        with: [
          "photo",
          "photograph",
          "picture",
          "image",
          "scan",
          "book",
          "article",
          "thesis",
          "dissertation",
          "class",
          "classroom",
          "exhibit",
          "poster",
          "cover",
        ],
      },
      { say: ["reproduce", "reprint", "publish"], with: ["can", "may"] },
      {
        say: ["allowed"],
        with: ["use", "print", "reproduce", "reprint", "publish"],
      },
    ],
  },
  provider: {
    words: ["holding institution", "held by"],
    together: [
      {
        say: ["archive", "museum", "library", "institution"],
        with: ["which", "name"],
        without: ["find", "look", "search"],
      },
      { say: ["who holds", "who owns"], without: ["rights", "copyright"] },
    ],
  },
  homepage: {
    together: [
      { say: ["link"], with: ITS_SITE },
      { say: ["website"], with: ["visit"] },
    ],
  },
  partOf: {
    words: ["part of a collection", "part of a series"],
    together: [{ say: ["belongs to"], with: ["collection", "series"] }],
  },
};

/** What a visitor has to say, for a page to take in, and how a need says it is theirs. */
const TOLD = ["comments", "memory", "story", "message", "feedback"] as const;
const THEIRS = ["add their", "add your", "share their", "share your"] as const;

/**
 * Who a page would let annotate. "Annotate the painting" is for the assistant to do, with
 * the preview's `annotations`; "visitors annotate the painting" is for a page to take in.
 */
const WRITERS = [
  "visitors",
  "students",
  "people",
  "readers",
  "users",
  "anyone",
  "everyone",
  "the public",
  "my class",
] as const;

/**
 * What a page is asked for that Clover has nothing for, where one of Clover's own words
 * would answer for it (2026-12-21: "a timeline of the strike" came back as the Timeline
 * that plays a recording). Each says so, and what the page does in its place. What holds
 * none of Clover's words ("a quiz") needs no entry, as nothing matches it.
 */
export const BEYOND = {
  annotating: {
    says: "Clover shows annotations, and gives nobody a way to write or save them. The page, or an annotation editor, makes them; given to Clover, they show on the view and in a list.",
    words: [
      "annotation editor",
      "annotation tool",
      "annotation tools",
      ...WRITERS.flatMap((who) => [
        `${who} annotate`,
        `${who} can annotate`,
        `${who} to annotate`,
      ]),
    ],
    together: [
      {
        say: ["annotation", "annotations"],
        with: [
          "save",
          "saves",
          "write",
          "edit",
          "create",
          "creating",
          "make",
          ...THEIRS,
        ],
      },
    ],
  },
  speed: {
    says: "Clover plays a recording at its own speed, with no slower or faster playback. An annotation can mark a passage by its time, to go back to and hear again.",
    words: ["playback speed", "playback rate", "slow motion"],
    together: [
      {
        say: ["slower", "faster", "slowly", "speed", "slow"],
        with: ["play", "plays", "playing", "playback", "listen", "watch"],
      },
    ],
  },
  chronology: {
    says: "Clover has no timeline of events: its Timeline plays a recording. The page sets out the dates, and Clover shows the letter, photograph, or film each one is about.",
    words: ["chronology", "key dates"],
    together: [
      { say: ["births"], with: ["deaths"] },
      {
        say: ["timeline"],
        without: [
          "audio",
          "sound",
          "recording",
          "interview",
          "speech",
          "broadcast",
          "music",
          "song",
          "podcast",
          "video",
          "film",
          "player",
          "captions",
          "chapters",
          "canvas",
          "container",
        ],
      },
    ],
  },
  transcribing: {
    says: "Clover makes no captions or transcripts. It shows those already made, along with the recording or beside the page.",
    words: ["speech to text"],
    together: [
      {
        say: [
          "captions",
          "subtitles",
          "transcript",
          "transcribe",
          "transcription",
        ],
        with: ["auto", "automatic", "automatically", "generate", "ai"],
      },
    ],
  },
  contributions: {
    says: "Clover takes in nothing from visitors. The page gathers what they write or send, and keeps it. Kept as annotations, their words show in Clover on the photograph or page they are about.",
    words: [
      "comment box",
      "comment form",
      "comment section",
      "public comments",
      "guest book",
      "guestbook",
      "visitor comments",
      "upload",
    ],
    together: [
      { say: TOLD, with: ["leave", "post", "submit", "send", ...THEIRS] },
      { say: THEIRS, with: [...TOLD, "photo", "photograph", "picture"] },
    ],
  },
} as const satisfies Record<string, Asked & { says: string }>;

export type CapabilityName = keyof typeof CAPABILITIES;
