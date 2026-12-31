import type { Layout, LayoutNode } from "docs/lib/compose/layout";
import { pageAddress, publishedAddress } from "docs/lib/live-code";
import { RESOURCES } from "docs/lib/part-demo-resources";

/**
 * What AI + MCP's conversations ask Clover's MCP server to show (`content/docs/agents/`;
 * Mat, 2026-12-18: "make it show results in all cases where conversations occur"): each
 * a call of `clover_preview_layout` as the server takes one
 * (`packages/clover/mcp/src/preview.ts`), which the page draws as the server shows it
 * (`agents-shown.ts`, `docs/components/Agents/Result.tsx`), and whose code, summary and
 * log line the page writes as the server does (`docs/components/Agents/served.ts`).
 * Plain data, so the page, its results and their tests read the same calls.
 *
 * Each is over one of the page's three examples (Mat, 2026-12-19: "above this, show three
 * examples. 1 hokusai, 2 nuremburg trials, 3, james turner"; every one was over the
 * first until then, as he had it that morning, "all exaamples on ai mcp page should be
 * the thirty six viewers."), and asked as a person studying it would ask ("use IIIF
 * language and frame things from a researchers perspective"):
 *
 * - Hokusai's Thirty-six Views of Mount Fuji, its Collection or a print's Manifest, as
 *   Understory publishes them;
 * - the Nuremberg trials, the judgment's film as this site's mock gives it (`FOOTAGE`), a
 *   Manifest of one Canvas of video with captions, a transcript, chapters and annotations
 *   that follow Rudolf Hess through it;
 * - James Turner, an AnnotationPage of this site's that tags him in photographs across
 *   Northwestern's Digital Collections (`TURNER`), and those photographs' Manifests.
 */

/** Where Understory publishes the series: its Collection, and each print's Manifest. */
export const PUBLISHED =
  "https://iiif-understory.dc.library.northwestern.edu/published/presentation/";

const print = (id: string) => `${PUBLISHED}manifest/${id}/manifest.json`;

/**
 * The series: a Collection of 46 Manifests, a print each, labeled in English and
 * Japanese.
 */
export const SERIES = `${PUBLISHED}collection/thirty-six-views-of-mount-fuji/collection.json`;

/**
 * The prints the page asks about, each a Manifest of one Canvas, with a `summary`,
 * `metadata`, a `requiredStatement` and its holder's page as its `homepage`.
 */
export const PRINTS = {
  /** The Great Wave off Kanagawa (9568 × 6583), at the Minneapolis Institute of Art. */
  wave: RESOURCES.wave,
  /** Fine Wind, Clear Morning (12310 × 8433), at the Cleveland Museum of Art. */
  fineWind: RESOURCES.fuji,
  /** Thunderstorm Beneath the Summit (9278 × 6431). */
  thunderstorm: print("cc077a3f-ded0-4789-b653-d2258c708ef9"),
  /** Climbing on Fuji (7920 × 5468). */
  climbing: print("cb285c10-544c-48cc-969a-16912455b53c"),
} as const;

/**
 * Each address of the series the page's answers read, which the build reads from a copy
 * kept as fetched (`docs/fixtures/thirty-six-views/`, `agents-read.ts`; fetched again by
 * `npm run build:agents-fixtures`).
 */
export const SERIES_ADDRESSES: readonly string[] = [
  SERIES,
  ...Object.values(PRINTS),
];

/**
 * The Nuremberg trials: "Rudolf Hess at Nuremberg Sentencing", the National Archives'
 * reel of the judgment as this site's mock publishes it
 * (`docs/mocks/rudolf-hess-nuremberg/`), a Manifest of one Canvas of video (654 × 480,
 * 671.164 s).
 */
export const FOOTAGE = publishedAddress(RESOURCES.footage);

/**
 * James Turner: an AnnotationPage of this site's own (`public/annotations/`), 15
 * annotations that tag him in photographs of the University Archives, each naming the
 * Manifest its Canvas is part of.
 */
export const TURNER = pageAddress("/annotations/james-turner.json");

/** Where Northwestern's Digital Collections publish a work's Manifest. */
export const WORKS = "https://api.dc.library.northwestern.edu/api/v2/works/";

const work = (id: string) => `${WORKS}${id}?as=iiif`;

/**
 * The photographs of James Turner the page asks about, each a Manifest of Northwestern's
 * Digital Collections that the AnnotationPage tags him in.
 */
export const PHOTOGRAPHS = {
  /**
   * "Outside of the Bursar's Office, May 3, 1968" (6268 × 6933), a contact sheet of twelve
   * frames, whose `summary` says who is in them and what a protester's sign says.
   */
  sheet: work("a6d5305a-dbdd-4659-a1a6-b78ad2a3e1b1"),
  /** "James Turner lecturing during Black History Week, Feb 1973" (1200 × 1800). */
  lecturing: work("202da601-02ac-4a4f-b32e-b2902abb3a43"),
} as const;

/**
 * Each address the page's answers read that this repository has no file of its own for,
 * which the build reads from a copy kept as fetched (`docs/fixtures/`, `agents-read.ts`;
 * fetched again by `npm run build:agents-fixtures`): the series, and the photographs.
 */
export const COPIED_ADDRESSES: readonly string[] = [
  ...SERIES_ADDRESSES,
  ...Object.values(PHOTOGRAPHS),
];

/** An annotation made in the conversation, as the server's preview takes one (`places.ts`). */
export interface Annotating {
  /** The view it is on, by its place in the Manifest, from 1. */
  canvas: number;
  region?: [number, number, number, number];
  time?: [number, number];
  text: string;
  language?: string;
}

/**
 * A Manifest an assistant makes for the conversation, of the first Canvas of each
 * resource, and gives the server whole, as JSON: what `made` asks the page to make, as an
 * assistant would, before it is shown.
 */
export interface Making {
  label: string;
  of: string[];
}

/**
 * A story an assistant tells across resources for the conversation and gives whole, as
 * JSON: a Manifest it makes of the first view of each, in turn, as `made` does, its parts
 * annotations on those views. What `told` asks the page to make, as an assistant would,
 * before it is shown.
 */
export interface Telling extends Making {
  /** The story's parts, each on a view by its place among them, from 1. */
  annotations: Annotating[];
}

/**
 * A call of `clover_preview_layout`, as the server takes it, but for `made`, `told` and
 * `page`, which the page makes as an assistant would.
 */
export interface Call {
  resource?: string;
  resources?: string[];
  made?: Making;
  told?: Telling;
  /**
   * A story told as one AnnotationPage across the resources' own Manifests, given whole:
   * each part an annotation on the first view of its resource, which names the Manifest
   * it is part of (`partOf`), as Clover follows annotations given as its content.
   */
  page?: Telling;
  /** A layout of Clover's parts, as `clover_compose_layout` takes one, to show it in. */
  layout?: Layout;
  needs?: string[];
  search?: string;
  annotations?: Annotating[];
  /** What the annotations are together, which their page is listed under. */
  title?: string;
  /** A look asked for, as `styling` takes one, where no layout has it. */
  styling?: Layout["styling"];
}

/*
 * A story across four of the prints, from the sea to the summit, its parts each a region
 * read from its print: The Great Wave's crest and Mount Fuji between the waves (9568 ×
 * 6583); in Fine Wind, Clear Morning, the red mountain and the clouds beside it (12310 ×
 * 8433); in Thunderstorm Beneath the Summit, the snowy summit and the lightning below
 * (9278 × 6431); and in Climbing on Fuji, the climbers with their staffs and a ladder, and
 * the cave near the summit (7920 × 5468). Each part's `canvas` is its print's place.
 */
const STORY: Telling = {
  label: "From the sea to the summit",
  of: [PRINTS.wave, PRINTS.fineWind, PRINTS.thunderstorm, PRINTS.climbing],
  annotations: [
    {
      canvas: 1,
      region: [2390, 720, 3270, 2235],
      text: "The journey begins at sea, under a great wave off Kanagawa.",
      language: "en",
    },
    {
      canvas: 1,
      region: [5200, 4120, 1450, 620],
      text: "From here, Mount Fuji is only a small peak between the waves.",
      language: "en",
    },
    {
      canvas: 2,
      region: [4000, 1520, 8245, 6005],
      text: "Closer, on a clear morning, the mountain fills the view, red in the early light.",
      language: "en",
    },
    {
      canvas: 2,
      region: [1760, 1120, 6565, 4160],
      text: "Rows of small clouds drift across a blue sky.",
      language: "en",
    },
    {
      canvas: 3,
      region: [5125, 760, 2640, 1920],
      text: "Its snowy summit stays clear above the clouds.",
      language: "en",
    },
    {
      canvas: 3,
      region: [3760, 3920, 5445, 2440],
      text: "Below, a storm breaks, lightning across the dark slopes.",
      language: "en",
    },
    {
      canvas: 4,
      region: [640, 2880, 3040, 2520],
      text: "Then pilgrims climb its steep slopes with staffs and a ladder.",
      language: "en",
    },
    {
      canvas: 4,
      region: [6160, 680, 1600, 1000],
      text: "Near the summit, they crowd into a cave to rest.",
      language: "en",
    },
  ],
};

/*
 * The story refined, the step between the narrative layout and its animation (Mat,
 * 2026-12-18: "add an inbetween step and this final one. we want to demonstrate
 * refinement."), as Mat refined it on this page, composed by its parts: a header of the
 * story's title, at Clover's larger text size, a little room under it, over the title of
 * the print in view, quieter, in Clover's muted text and regular weight, kept in place as
 * the next print loads (`keep`), and the pager at its end, so its list opens over the
 * Body, inside the frame, where at the foot the frame cut it off ("move it to top right
 * along with arrows. keep manifest as subheading, make heading the narrative title.",
 * "mute this, not bold, add padding under.", of the title "make this smaller, more
 * padding on bottom.", "added padding should be under this, not under the header.", then
 * "way too much padding"); then the Body, the whole width, with no pane beside it
 * ("remove this side pane."), framing each part as it is picked, at once. Its titles as
 * a conversation's frame has them, a document by itself (`h2`).
 */
const REFINED: Layout = {
  parts: [
    {
      element: "header",
      props: {
        style: {
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-start",
          gap: "var(--clover-space-m)",
        },
      },
      children: [
        {
          element: "div",
          props: {
            style: {
              flex: "1 1 16rem",
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              gap: "var(--clover-space-xs)",
            },
          },
          children: [
            {
              part: "Label",
              props: {
                as: "h2",
                label: { en: [STORY.label] },
                style: { fontSize: "var(--clover-text-l)" },
              },
            },
            {
              part: "Label",
              props: {
                as: "h3",
                keep: true,
                style: {
                  color: "var(--clover-color-primary-muted)",
                  fontWeight: "normal",
                },
              },
            },
          ],
        },
        {
          part: "Items",
          props: {
            of: "annotations",
            layout: "pager",
            style: { marginInlineStart: "auto" },
          },
        },
      ],
    },
    { part: "Body" },
  ],
};

/*
 * Then the story animated, as the last step asks: the same layout, its Body gliding to
 * each part as it is picked (`animateAnnotations`).
 */
const WALKED: Layout = {
  parts: [
    ...REFINED.parts.slice(0, -1),
    { part: "Body", props: { animateAnnotations: true } },
  ],
};

/*
 * James Turner's story, an article whose picture moves as it is read (`Passage`;
 * 2026-12-22: "I'd like one that also does a scrolltelly"), from the contact sheet of May
 * 3, 1968 to a lecture of 1973. What each passage says is in the photographs' own records,
 * but for how many students there were, which is the
 * Libraries' history of the takeover (https://sites.northwestern.edu/bursars1968/), and
 * the Africana center, which is Cornell's obituary of him
 * (https://news.cornell.edu/stories/2022/08/james-turner-giant-africana-studies-dies-82).
 * Each of those links to its
 * source, as Clover's storytelling skill says to. The credit is last, and once, as both
 * Manifests have the same one: held in sight under the picture, one this long left it no
 * height on a phone (WCAG 1.4.10). Who is in a frame is a record's word or the AnnotationPage's, never read from a face.
 * Each place is a frame of the sheet, measured on it.
 */
const passage = (
  props: Record<string, unknown>,
  title: string,
  words: string,
): LayoutNode => ({
  part: "Passage",
  props,
  children: [
    { part: "Label", props: { label: title } },
    // Markdown, for a link to a source; a paragraph as it is.
    { part: "Value", props: { value: words, format: "text/markdown" } },
  ],
});
const at = (x: number, y: number, w: number, h: number) => ({
  target: `#xywh=${x},${y},${w},${h}`,
});
const TURNER_STORY: LayoutNode[] = [
  {
    part: "Label",
    props: { label: "James Turner, from the Bursar’s Office to the lectern" },
  },
  { part: "Body" },
  passage(
    {},
    "One day in twelve frames",
    "On May 3, 1968, [more than 100 Black students](https://sites.northwestern.edu/bursars1968/) occupied Northwestern’s Bursar’s Office. This contact sheet shows what happened outside.",
  ),
  passage(
    at(2085, 550, 1360, 1370),
    "619 Clark Street",
    "Students, university staff, and the press gathered in front of the building.",
  ),
  passage(
    at(600, 580, 1350, 1370),
    "On the steps",
    "Laura Murray holds a sign: “Black students occupy this building because the administration has turned a deaf ear.” The students had voted to keep athletes out of the takeover, since they could lose their scholarships. Some of those athletes are pictured here.",
  ),
  passage(
    at(2060, 2040, 1400, 1345),
    "The negotiator",
    "James Turner, president of the Afro-American Student Union and a lead negotiator, speaks with the press.",
  ),
  passage(
    at(525, 5020, 1355, 1345),
    "The demands",
    "The sheet also shows him holding the list of demands that the students had given the university on April 22.",
  ),
  passage(
    { manifestId: PHOTOGRAPHS.lecturing },
    "The lecturer",
    "In 1969, he became the founding director of [Cornell’s Africana Studies and Research Center](https://news.cornell.edu/stories/2022/08/james-turner-giant-africana-studies-dies-82). Here he lectures during Black History Week, in February 1973.",
  ),
  { part: "RequiredStatement" },
];

export const CALLS = {
  /*
   * Present, Answer and Compose, a conversation around Mount Fuji (`focuses.ts`). First,
   * the series, a Collection, which opens as a gallery of its prints.
   */
  collection: { resource: SERIES },
  /*
   * Then one of them, asked for as a person remembers it: Fine Wind, Clear Morning, from
   * the list of the Collection's members the server gives an assistant.
   */
  red: { resource: PRINTS.fineWind },
  /*
   * Then where Mount Fuji is in The Great Wave. Its region read from the print (9568 ×
   * 6583): the peak, small and white under its snow, in the trough of the wave, from its
   * summit near (6025, 4170) to its foot near y 4740. Privacy shows what the server reads
   * and keeps for it.
   */
  fuji: {
    resource: PRINTS.wave,
    title: "Mount Fuji in The Great Wave",
    annotations: [
      {
        canvas: 1,
        region: [5200, 4120, 1450, 620],
        text: "Mount Fuji, small and snow-capped, in the trough of the great wave.",
        language: "en",
      },
    ],
  },
  /*
   * And the story, a narrative layout asked for by its parts: a Manifest the assistant
   * makes of the four prints, its parts annotations on each, which Clover sets beside the
   * print in view, with a pager between the prints.
   */
  story: { told: STORY, needs: ["annotations"] },
  /*
   * Then the story refined, asked for by what changes: the story as one page of
   * annotations across the prints' own Manifests, which the pager walks part by part, in
   * a layout composed for it (`REFINED`), the Body opening the next print's Manifest
   * where the next part is there.
   */
  refined: { page: STORY, layout: REFINED },
  /*
   * Then, asked to animate it, the same story and layout, the Body gliding to each part
   * as Next picks it (`WALKED`).
   */
  walked: { page: STORY, layout: WALKED },
  /*
   * The Nuremberg trials. First, the film's Manifest, which opens in the Viewer.
   */
  footage: { resource: FOOTAGE },
  /*
   * Then when Rudolf Hess is led out of the dock: from 1:25.67 to 1:40.5, as the mock's
   * own annotation follows him (`tracks.json`, "Hess is led out of the dock"), in the
   * region he moves through meanwhile, each of its stretches' regions together (from 222,
   * 86, 278 wide and 259 tall, of 654 × 480).
   */
  dock: {
    resource: FOOTAGE,
    title: "Rudolf Hess leaves the dock",
    annotations: [
      {
        canvas: 1,
        time: [85.67, 100.5],
        region: [222, 86, 278, 259],
        text: "Rudolf Hess stands and is led out of the dock.",
        language: "en",
      },
    ],
  },
  /*
   * And a layout for reading the judgment as it is read, asked for by what it needs: the
   * film beside its transcript.
   */
  judgment: { resource: FOOTAGE, needs: ["transcript"] },
  /*
   * Then refined, asked for by what is added: the film's chapters, beside the transcript in
   * a Panel.
   */
  studied: { resource: FOOTAGE, needs: ["transcript", "chapters"] },
  /*
   * James Turner. First, the AnnotationPage, which opens as a gallery of the Canvases its
   * annotations are on.
   */
  tagged: { resource: TURNER },
  /*
   * Then what the students' signs say, on the contact sheet: two of them, each read from
   * its frame, the first as the sheet's own record quotes it whole.
   */
  signs: {
    resource: PHOTOGRAPHS.sheet,
    title: "What the students' signs say",
    annotations: [
      {
        canvas: 1,
        region: [1330, 1480, 340, 480],
        text: "“Black students occupy this building because the administration has turned a deaf ear.”",
        language: "en",
      },
      {
        canvas: 1,
        region: [2860, 5430, 300, 430],
        text: "“Black autonomy, Black self-determination.”",
        language: "en",
      },
    ],
  },
  /*
   * And his story, an article whose picture moves from frame to frame as it is read, and
   * to another Manifest for its end.
   */
  article: { resource: PHOTOGRAPHS.sheet, layout: { parts: TURNER_STORY } },
  /*
   * Then the same article in a library's own colors, asked for by one of them:
   * Northwestern's purple, and white on it.
   */
  dressed: {
    resource: PHOTOGRAPHS.sheet,
    layout: {
      styling: { background: "#4e2a84", text: "#ffffff" },
      parts: TURNER_STORY,
    },
  },
  /*
   * Export: a page for a class about the three boats in The Great Wave, which its
   * Manifest's summary counts, an annotation on each, its region read from the print (9568
   * × 6583): under the wave at the left, in front, and beyond, under Mount Fuji. Exported
   * as it is shown (`EXPORT_CALLS`).
   */
  boats: {
    resource: PRINTS.wave,
    needs: ["title", "annotations", "credit"],
    title: "The three boats in The Great Wave",
    annotations: [
      {
        canvas: 1,
        region: [460, 3080, 1980, 1560],
        text: "The first boat climbs into the great wave, its sides already under the foam.",
        language: "en",
      },
      {
        canvas: 1,
        region: [3900, 4860, 3780, 1270],
        text: "The second boat’s rowers bend low over their oars.",
        language: "en",
      },
      {
        canvas: 1,
        region: [5230, 3420, 3400, 1520],
        text: "The third boat comes down into the trough, where Mount Fuji stands behind it.",
        language: "en",
      },
    ],
  },
} satisfies Record<string, Call>;

export type CallKey = keyof typeof CALLS;

/** Whether a call shows several resources side by side, each shorter in its share. */
export const isBeside = (key: CallKey) =>
  Boolean((CALLS[key] as Call).resources);

/**
 * What an assistant exports: what a call of the page's shows, for the place it is to be
 * online at, as the person names it (`site`).
 */
export interface ExportCall extends Call {
  title: string;
  site?: string;
}

/*
 * The page's export (Mat, 2026-12-21: "name this export instead of build"), of The Great
 * Wave off Kanagawa, which the build reads from its copy (`served.ts`), as the server
 * reads it from the web: a page online at an address of its own, with annotations that have
 * one too (Mat, 2026-12-31: "currently the docs really just say downloading is the way in
 * a prominent way. how can we make this easier for people", and "we should always make
 * sure the annotation share is available to them at whatever URI they will host"). The
 * username is Northwestern University Libraries' own on GitHub, as one that is nobody's is
 * anyone's to take.
 */
export const EXPORT_CALLS = {
  boats: { ...CALLS.boats, site: "nulib/great-wave" },
} satisfies { [Key in CallKey]?: ExportCall };

export type ExportCallKey = keyof typeof EXPORT_CALLS;

/** Where the site is published, and the files of its own an assistant is given. */
const SITE = pageAddress("");
export const SITE_FILES = [
  publishedAddress(""),
  pageAddress("/annotations/"),
] as const;

/**
 * An address as this page reads it: a file of the site's own from the site it is on, so a
 * preview shows it before the docs deploy (as `sitePath` gives it, `fit-questions.ts`),
 * and anything else as it is.
 */
export const here = (address: string, base: string) =>
  SITE_FILES.some((files) => address.startsWith(files))
    ? `${base}${address.slice(SITE.length)}`
    : address;
