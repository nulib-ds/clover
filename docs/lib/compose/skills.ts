import type { Asked } from "docs/lib/compose/capabilities";

/** Whose look a page takes on, where its colors or its fonts are said to be theirs. */
const OWNERS = [
  "our",
  "my",
  "archive",
  "brand",
  "college",
  "department",
  "institution",
  "library",
  "museum",
  "organization",
  "school",
  "site",
  "society",
  "university",
  "website",
] as const;

/** A look said to be someone's ("our library's colors", "brand colors"), whatever it is put on. */
const OWNED = OWNERS.flatMap((whose) =>
  ["color", "colour", "font", "typeface", "palette"].flatMap((look) => [
    `${whose} ${look}`,
    `${whose}'s ${look}`,
  ]),
);

/** A work in color, or of one: its color is its own, and no page's. */
const COLORED = [
  "photo",
  "photograph",
  "photography",
  "slide",
  "print",
  "film",
  "negative",
  "lithograph",
  "engraving",
  "woodblock",
  "plate",
  "painting",
  "poster",
  "map",
  "ink",
  "pigment",
  "black and white",
  "baptismal",
] as const;

/**
 * What is said of who may show a work, or who did, and of what a page's visitors do:
 * "can I publish this photograph" asks for its rights, and "visitors share their
 * memories" for nothing Clover has.
 */
const NOT_THEIRS = [
  "can i",
  "may i",
  "can we",
  "may we",
  "allowed",
  "permission",
  "who",
  "publisher",
  "visitors",
  "share their",
  "share your",
  "add their",
  "add your",
] as const;

/** The works' own files, which are theirs to give, and no page's. */
const FILES = [
  "image",
  "photo",
  "photograph",
  "picture",
  "audio",
  "video",
  "pdf",
  "sound",
] as const;

/** Whom they send it to. */
const PEOPLE = [
  "colleague",
  "everyone",
  "my class",
  "my students",
  "the board",
  "friend",
  "family",
] as const;

/** What someone made in a conversation, as they speak of it. */
const MADE = [
  "annotation",
  "page",
  "webpage",
  "layout",
  "exhibit",
  "website",
  "web",
  "site",
  "online",
] as const;

/**
 * The skills Clover for MCP servers comes with (Mat, 2026-12-22: "the findings should be
 * rules and developed skills.", "for styling", then "this skills should plugin
 * automatically when someone uses clover mcp"): how to arrange a page, how to give it a
 * site's look, and how to hand it over. Their words are the server's
 * (`packages/clover/mcp/plugin/skills`), as they speak of its preview; what is here is how
 * a person asks for each, so a suggestion can hand one on whole (`suggest.ts`), in an app
 * that does not read a server's skills itself. Where a caller has none, as a docs page has
 * none, each is answered with the docs page that says it.
 *
 * A need asks for one by its name, by the first word of it, or in a person's own words, as
 * it asks for a capability (`Asked`). Color and type are said of the works themselves
 * first ("color slides", "a baptismal font", "the painter's palette"), so they ask for a
 * look only as the whole need (`alone`), or beside a word that says whose look it is.
 */
export const SKILLS = {
  "composing-clover-layouts": {
    says: "How to arrange a page: what goes first, what sits beside the view, works side by side, the credit, and words of the page's own.",
    docs: "/docs/composing",
    words: [
      "composing",
      "compose",
      "arrange",
      "arrangement",
      "spacing",
      "white space",
      "whitespace",
      "golden ratio",
      "visual hierarchy",
      "page layout",
    ],
    alone: ["layout"],
  },
  "storytelling-with-clover": {
    says: "How to tell a story about a work, or several, that moves its picture as it is read: its passages, the place each is about, and its sources.",
    docs: "/docs/composing/customizing",
    words: ["storytelling"],
  },
  "styling-clover-layouts": {
    says: "How to give a page a site's own look, its colors and its fonts, and keep it readable.",
    docs: "/docs/styling",
    words: [
      "styling",
      "stylesheet",
      "style sheet",
      "css",
      "branding",
      "color scheme",
      "colour scheme",
      "color palette",
      "colour palette",
      "accent color",
      "accent colour",
      "background color",
      "background colour",
      "text color",
      "text colour",
      "typography",
      "typeface",
      "web font",
      "dark mode",
      "light mode",
      "dark theme",
      "light theme",
      "look and feel",
      "house style",
    ],
    alone: [
      "color",
      "colour",
      "font",
      "theme",
      "palette",
      "brand",
      "style",
      "look",
      "dark",
      "light",
    ],
    together: [
      {
        say: ["color", "colour", "font", "theme", "palette", "brand", "style"],
        with: [
          "our",
          "my",
          "their",
          "its own",
          "site",
          "website",
          "homepage",
          "match",
          "institution",
          "heading",
          "title",
          "dark",
          "light",
        ],
        without: COLORED,
      },
      // "Show this print in our library's colors": the page's, though a work is named.
      // "Our library's color photographs" are the works'.
      {
        say: OWNED,
        without: [
          ...COLORED.flatMap((work) => [`color ${work}`, `colour ${work}`]),
          "baptismal",
        ],
      },
      {
        say: ["look like", "looks like", "the look", "a look", "match"],
        with: ["website", "homepage", "our site", "library site", "brand"],
      },
      {
        say: [
          "cream",
          "white",
          "black",
          "gray",
          "grey",
          "green",
          "blue",
          "red",
          "purple",
          "brown",
          "maroon",
          "navy",
          "gold",
          "orange",
          "yellow",
          "dark",
          "light",
        ],
        with: ["background", "accent", "heading", "website", "our site"],
        without: COLORED,
      },
    ],
  },
  "exporting-clover-pages": {
    says: "How to put a page or a person's annotations online at an address of their own, or give them as files, and change them later.",
    docs: "/docs/agents/export",
    words: [
      "exporting",
      "export",
      "html page",
      "html file",
      "standalone page",
      "index.html",
      "clover-layout.json",
      "annotations.json",
      "github",
      "github pages",
      "put online",
      "put it online",
      "put this online",
      "deploy",
      "web hosting",
      "iframe",
      "wordpress",
      "libguide",
    ],
    together: [
      {
        say: ["file", "code"],
        with: ["save", "host", "publish", "commit", "page", "site", "website"],
        without: FILES,
      },
      // What someone made, put where others find it: never a work's own publication, which
      // its record says ("the date this was published").
      {
        say: ["publish", "host"],
        with: [...MADE, "it", "this", "myself"],
        without: [
          ...NOT_THEIRS,
          "published",
          "publish date",
          "host of",
          "banquet",
          "dinner",
        ],
      },
      {
        say: ["put", "post"],
        with: ["online", "website", "web", "our site", "my site"],
        without: [...NOT_THEIRS, "blog"],
      },
      // And sent to them, or cited: a link to a place in the work is a content state's, and
      // "send this page to a colleague" is of a page of the work's, in view.
      {
        say: ["share", "send", "email"],
        with: [
          "my page",
          "our page",
          ...MADE.filter((each) => each !== "page"),
          ...PEOPLE,
        ],
        without: [
          ...NOT_THEIRS,
          "this page",
          "view",
          "moment",
          "time",
          "passage",
          "region",
        ],
      },
      {
        say: ["address", "url", "link", "cite", "citation", "download"],
        with: ["annotation"],
        without: [...NOT_THEIRS, ...FILES],
      },
      {
        say: ["website", "webpage", "web page"],
        with: [
          "make this",
          "make it",
          "turn",
          "of my own",
          "of our own",
          "of this",
        ],
        without: ["look", "match", "color", "colour", "font", "visit"],
      },
      {
        say: ["save"],
        with: ["this page", "my page", "our page", "layout", "website"],
        without: [...NOT_THEIRS, ...FILES],
      },
      // "Let readers download this page" is the work's own, which Download gives.
      {
        say: ["download"],
        with: ["my page", "our page", "my layout", "this layout", "website"],
        without: [...NOT_THEIRS, ...FILES],
      },
    ],
  },
} as const satisfies Readonly<
  Record<
    string,
    Asked & { says: string; docs: string; alone?: readonly string[] }
  >
>;

export type SkillName = keyof typeof SKILLS;

/** The word that asks for each, as the tools' schema and the server's instructions give it. */
export const SKILL_WORDS = [
  "composing",
  "storytelling",
  "styling",
  "exporting",
] as const;

/** The skill a layout of parts is composed by, which a suggestion of one comes with. */
export const COMPOSING: SkillName = "composing-clover-layouts";

/** The skill a story is told by, which one that asks for a story comes with in its place. */
export const TELLING: SkillName = "storytelling-with-clover";

/** What a caller has to hand on: each skill's text, by its name. */
export type SkillTexts = Readonly<Record<SkillName, string>>;

/** A color given as a page writes it, "#1b5e3f": a look is asked for, whatever else is. */
export const HEX = /#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b/i;

/**
 * A skill's text as an answer hands it on: what it says, without the lines that file it
 * (its name and when to use it, which the answer gives), and each layout in it on one
 * line, as it is read by a model and never by a person.
 */
export const passedOn = (text: string): string =>
  text
    .replace(/^---\n[\s\S]*?\n---\n+/, "")
    .replace(
      /```json\n([\s\S]*?)```/g,
      (_, json: string) =>
        `\`\`\`json\n${JSON.stringify(JSON.parse(json))}\n\`\`\``,
    )
    .trim();
