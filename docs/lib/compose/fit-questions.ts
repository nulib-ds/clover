import type { FitRule } from "docs/lib/compose/fit";
import type { Layout, LayoutNode } from "docs/lib/compose/layout";

/**
 * The fitter's worked questions (`fit.ts`): for each rule, a resource, the words asked
 * and the layout expected. `fit.test.ts` holds the fitter to each, over the docs' mocks
 * as they are published (`public/mocks/`), and `/test/fit` shows each live at the widths
 * hosts give, fitted as the page loads, so each layout is judged with Clover's own parts
 * before its rule is kept (the plan's fourth phase). A new rule is a new question here.
 *
 * Each layout is written out as the fitter is to give it, at a title's level of 2, as a
 * conversation's frame has it: a rule that changes what it gives changes its question.
 * Its spaces are given where it is written or shown (`space.ts`), and are in none here.
 */

export interface FitQuestion {
  /** Its key, for its test and its place on `/test/fit`. */
  key: string;
  /** The question, as a person asks it. */
  asked: string;
  /** What an agent names for it, as `clover_suggest_layout` reads needs. */
  needs: string[];
  /** Words to search for, where the question is a search. */
  searchQuery?: string;
  /** Whether the answer is annotations made for it, which sit beside the picture. */
  annotated?: true;
  /**
   * The resources, each a mock's path under the site's `/mocks/`, or a path on the site
   * from its root (`/annotations/…`): `sitePath`.
   */
  resources: string[];
  /** The rule it is fitted by. */
  rule: FitRule;
  /** The layout it gives, with no resource in it. */
  layout: Layout;
  /** More than four resources: one Collection made of them. */
  gather?: true;
  /** What is said of a need the resources cannot meet, need by need. */
  unmet?: Record<string, string>;
  /**
   * Needs what the resource opens may meet, which the fitter does not read (a
   * Collection's members, the Manifests annotations are on): said not to be known.
   */
  unread?: string[];
}

/** A question's resource as a path on the site: a mock's, else as it is given. */
export const sitePath = (resource: string) =>
  resource.startsWith("/") ? resource : `/mocks/${resource}`;

const PAGED = "paged/manifest.json";

/** The Body as each of several has it: a small one, its controls under one button. */
const SMALL: LayoutNode = {
  part: "Body",
  props: { collapseControls: "always" },
};

/**
 * The Label, the Split, and the Body beside what was asked for: its pane named for what
 * it holds first, and shown and hidden by a toggle among the Body's controls, which a drag
 * of its handle past half its narrowest shuts too (Mat, 2026-12-12: "lean into building
 * panes with visible toggles and ones that can be dragged to close using the split.").
 */
const beside = (
  side: LayoutNode[],
  items: boolean,
  share = { size: "38.2%", min: "14rem", max: "24rem" },
): LayoutNode[] => {
  const id = `${"part" in side[0] ? side[0].part.toLowerCase() : "side"}-pane`;
  return [
    { part: "Label", props: { as: "h2" } },
    {
      part: "Split",
      children: [
        {
          part: "SplitPane",
          props: { min: "16rem" },
          children: [
            {
              part: "Body",
              children: [{ part: "PanelToggle", props: { controls: id } }],
            },
            ...(items ? [{ part: "Items", props: { layout: "pager" } }] : []),
          ],
        },
        { part: "SplitHandle" },
        {
          part: "SplitPane",
          props: {
            id,
            ...share,
            style: { contain: "size", overflowY: "auto" },
          },
          children: side,
        },
      ],
    },
  ];
};

export const FIT_QUESTIONS: readonly FitQuestion[] = [
  {
    // The plan's own example: "the catalog's Label, then the Body beside Annotations,
    // with Items as a pager under the Body. Every Canvas's annotations are listed."
    key: "annotations",
    asked: "What do the tags on this bicycle catalog say?",
    needs: ["annotations"],
    resources: [PAGED],
    rule: "beside",
    layout: {
      parts: beside([{ part: "Annotations" }], true),
    },
  },
  {
    // Annotations made apart from a Manifest, on one: an AnnotationCollection told by its
    // first page, which names more, so Items moves among the Canvases they are on.
    key: "annotations-one",
    asked: "What lines of text were read from this catalog?",
    needs: ["annotations"],
    resources: ["annotation-collection/collection.json"],
    rule: "beside",
    layout: {
      parts: beside([{ part: "Annotations" }], true),
    },
  },
  {
    // Annotations on the Canvases of several Manifests: a cell for each, each opening in its own.
    key: "annotations-across",
    asked: "Show me where each of these tags is.",
    needs: ["annotations"],
    resources: ["/annotations/james-turner.json"],
    rule: "browse",
    layout: { viewer: { template: "Gallery" } },
  },
  {
    key: "search",
    asked: "Where does the catalog mention tires?",
    needs: [],
    searchQuery: "tires",
    resources: [PAGED],
    rule: "beside",
    layout: {
      root: { searchQuery: "tires" },
      parts: beside([{ part: "Search" }], true),
    },
  },
  {
    key: "transcript",
    asked: "What do they say in this video?",
    needs: ["captions"],
    resources: ["transcripts/manifest.json"],
    rule: "beside",
    layout: {
      parts: beside([{ part: "Transcript" }], false),
    },
  },
  {
    // Read together, line by line: the words take as much of the width as the page.
    key: "document",
    asked: "Show me this newspaper with its transcript side by side.",
    needs: ["its transcript side by side"],
    resources: ["page-transcript/manifest.json"],
    rule: "beside",
    layout: {
      parts: beside([{ part: "Transcript" }], true, {
        size: "50%",
        min: "16rem",
        max: "40rem",
      }),
    },
  },
  {
    // Its words are its OCR, in the pages of annotations it names, a few of which are read.
    key: "document-ocr",
    asked: "Show me this catalog with the text of each page beside it.",
    needs: ["the text of each page beside it"],
    resources: [PAGED],
    rule: "beside",
    layout: {
      parts: beside([{ part: "Transcript" }], true, {
        size: "50%",
        min: "16rem",
        max: "40rem",
      }),
    },
  },
  {
    key: "map",
    asked: "Where was this photograph taken?",
    needs: ["map"],
    resources: ["navplace/manifest.json"],
    rule: "beside",
    layout: {
      parts: beside([{ part: "Map" }], false),
    },
  },
  {
    // The Panel named besides: the Map apart, after it.
    key: "panel-map",
    asked: "Where was this photograph taken, and what else is known of it?",
    needs: ["Panel", "map"],
    resources: ["navplace/manifest.json"],
    rule: "beside",
    layout: {
      parts: beside([{ part: "Panel" }, { part: "Map" }], false),
    },
  },
  {
    // Georeferences alone, told by the AnnotationCollection's first page: one map of them all.
    key: "georeferences",
    asked: "Lay these fire insurance maps over the town.",
    needs: ["map"],
    resources: ["sanborn/annotation-collection.json"],
    rule: "map",
    layout: { root: false, parts: [{ part: "Map" }] },
  },
  {
    key: "contents",
    asked: "What sections does the catalog have?",
    needs: ["table of contents"],
    resources: [PAGED],
    rule: "beside",
    layout: {
      parts: beside([{ part: "Contents" }], true),
    },
  },
  {
    key: "panel",
    asked: "Show me the catalog's tags and its sections.",
    needs: ["annotations", "table of contents"],
    resources: [PAGED],
    rule: "beside",
    layout: {
      parts: beside(
        [
          {
            part: "Panel",
            props: {
              sections: ["annotations", "contents"],
              value: "annotations",
            },
          },
        ],
        true,
      ),
    },
  },
  {
    // What its record says, as text of its own beside the photograph: every part of it,
    // where the Panel's About would give the title and the picture again.
    key: "record",
    asked: "Show me this photograph with what the library says about it.",
    needs: ["what the library says about it"],
    resources: ["navplace/manifest.json"],
    rule: "beside",
    layout: {
      parts: beside(
        [
          { part: "Summary" },
          { part: "Metadata" },
          { part: "RequiredStatement" },
          { part: "Rights" },
          { part: "Homepage" },
        ],
        false,
      ),
    },
  },
  {
    // Annotations made for the question, over what its record says, which here has no
    // summary: as none are made here, the photograph's own are in their place.
    key: "answer",
    asked: "What should I look at in this photograph?",
    needs: [],
    annotated: true,
    resources: ["tagging/manifest.json"],
    rule: "beside",
    layout: {
      parts: beside(
        [
          { part: "Annotations" },
          { part: "Metadata" },
          { part: "RequiredStatement" },
        ],
        false,
      ),
    },
  },
  {
    // With a part a resource has besides: the Panel, whose About says it.
    key: "record-panel",
    asked: "Show me the catalog's tags, and its details.",
    needs: ["annotations", "its details"],
    resources: [PAGED],
    rule: "beside",
    layout: {
      parts: beside([{ part: "Panel", props: { value: "annotations" } }], true),
    },
  },
  {
    key: "compare",
    asked: "How do these two photographs compare?",
    needs: ["compare"],
    resources: ["tagging/manifest.json", "navplace/manifest.json"],
    rule: "compare",
    layout: {
      parts: [
        { part: "Label", props: { as: "h2" } },
        SMALL,
        { part: "RequiredStatement" },
      ],
    },
  },
  {
    key: "compare-annotations",
    asked: "Compare the tags on these two pictures.",
    needs: ["compare", "annotations"],
    resources: ["tagging/manifest.json", "standalone-canvas/canvas.json"],
    rule: "compare",
    layout: {
      parts: [
        { part: "Label", props: { as: "h2" } },
        SMALL,
        {
          element: "div",
          props: { style: { maxHeight: "24rem", overflowY: "auto" } },
          children: [{ part: "Annotations" }],
        },
        { part: "RequiredStatement" },
      ],
    },
  },
  {
    // One thing of the record asked for: its facts, and its credit, which it always has.
    key: "compare-record",
    asked: "When were these two photographs taken, and by whom?",
    needs: ["compare", "dates and who made them"],
    resources: ["tagging/manifest.json", "navplace/manifest.json"],
    rule: "compare",
    layout: {
      parts: [
        { part: "Label", props: { as: "h2" } },
        SMALL,
        {
          element: "div",
          props: { style: { maxHeight: "24rem", overflowY: "auto" } },
          children: [{ part: "Metadata" }, { part: "RequiredStatement" }],
        },
      ],
    },
  },
  {
    key: "browse",
    asked: "What recipes are in this Collection?",
    needs: ["browse"],
    resources: ["cookbook/collection.json"],
    rule: "browse",
    layout: { viewer: { template: "Gallery" } },
  },
  {
    // A part asked of a Collection: its members are read only as each opens, so the
    // Gallery, whose lightbox shows what each has, and a word that it is not known here.
    key: "collection-annotations",
    asked: "Show me the annotations in these recipes.",
    needs: ["annotations"],
    resources: ["cookbook/collection.json"],
    rule: "browse",
    layout: { viewer: { template: "Gallery" } },
    unread: ["annotations"],
  },
  {
    key: "gather",
    asked: "Show me these five items.",
    needs: [],
    resources: [
      PAGED,
      "tagging/manifest.json",
      "navplace/manifest.json",
      "transcripts/manifest.json",
      "hindenburg/manifest.json",
    ],
    rule: "browse",
    layout: { viewer: { template: "Gallery" } },
    gather: true,
  },
  {
    key: "read",
    asked: "Let me read the catalog like a book.",
    needs: ["book"],
    resources: [PAGED],
    rule: "read",
    layout: { viewer: { template: "Document" } },
  },
  {
    // Only to look: the Viewer presents it in Document, which gives it the room it has.
    key: "look",
    asked: "Show me this photograph.",
    needs: [],
    resources: ["tagging/manifest.json"],
    rule: "look",
    layout: { viewer: { template: "Document" } },
  },
  {
    key: "unmet",
    asked: "Where was the catalog printed?",
    needs: ["map"],
    resources: [PAGED],
    rule: "look",
    layout: { viewer: { template: "Document" } },
    unmet: { map: "It has no navPlace or georeferencing." },
  },
];
