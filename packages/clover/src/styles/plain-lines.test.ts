import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/*
 * Plain text keeps its own line breaks wherever Clover shows it (Mat, 2026-12-17:
 * "respect newlines in plain text"), as `Markup` keeps a plain value's with a `<br>`: a
 * label, which IIIF makes plain text, an annotation's words (`plainTextOf`) and a value
 * shown as its words (`textLines`). `pre-line` shows each break while the words still
 * wrap to the room there is (WCAG 1.4.10, 1.4.12). Until then most were `normal`, so a
 * title on a line of its own ran into the sentence under it. A control's Tip keeps one
 * flow, a layout's one line stays one, text out of sight runs on in one line
 * (`visuallyHidden`), and markup keeps its markup's lines. The sheets are read as written.
 */
const SRC = resolve(__dirname, "..");

function stylesheets(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return stylesheets(path);
    return name.endsWith(".css") ? [path] : [];
  });
}

/** Each rule as written: its selector and its declarations (innermost blocks). */
const rules = (path: string) =>
  [
    ...readFileSync(path, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .matchAll(/([^{}]+)\{([^{}]*)\}/g),
  ].map(([, selector, body]) => ({
    selector: selector.trim().replace(/\s+/g, " "),
    body,
  }));

const whiteSpace = (body: string) =>
  /(?:^|;)\s*white-space:\s*([^;]+);/.exec(body)?.[1].trim();

const whiteSpaceOf = (path: string, selector: string) => {
  const rule = rules(resolve(SRC, path)).find(
    (rule) => rule.selector === selector,
  );
  return rule && whiteSpace(rule.body);
};

/** Where plain text shows: what it is, its sheet, and the rule that keeps its lines. */
const KEPT = [
  [
    "a label (`Label`), every title, as a layout leaves it",
    "components/Label/Label.css",
    ":where(.clover-label)",
  ],
  [
    "an item's label in Items",
    "components/Items/Items.css",
    ".clover-items-label",
  ],
  [
    "a member's summary in Items",
    "components/Items/Items.css",
    ".clover-items-summary",
  ],
  [
    "Items' own title and description",
    "components/Items/Items.css",
    ".clover-items-header",
  ],
  [
    "the title over a content state's targets",
    "components/Collection/Collection.css",
    ".clover-collection-title",
  ],
  [
    "a Range's label in Contents",
    "components/Contents/Contents.css",
    ".clover-contents-entry",
  ],
  [
    "a legend in the Canvas's menus",
    "components/Canvas/ControlMenu.css",
    ".clover-canvas-menu legend",
  ],
  [
    "an entry in the Canvas's menus (Choice, chapters, annotations)",
    "components/Canvas/ControlMenu.css",
    ".clover-canvas-menu label",
  ],
  [
    "a hotspot's popover",
    "components/Canvas/Annotations.css",
    ":is(label, a).clover-canvas-annotation > span.clover-tip",
  ],
  [
    "a point's popover on the seek bar",
    "components/Canvas/media/Transport.css",
    ".clover-canvas-transport-mark-words",
  ],
  [
    "a captions file in the transport's menu",
    "components/Canvas/media/Transport.css",
    ".clover-canvas-transport-option",
  ],
  [
    "a recording's cue",
    "components/Canvas/media/MediaBody.css",
    ".clover-canvas-captions-cue",
  ],
  [
    "a recording's title and what it is part of",
    "components/Canvas/media/Player.css",
    ".clover-canvas-player-title, .clover-canvas-player-part-of",
  ],
  [
    "a sound's name in its empty Body",
    "components/Canvas/Canvas.css",
    ".clover-canvas-sound-label",
  ],
  [
    "a Canvas's name in a Body it paints nothing in, or why it cannot load",
    "ui/BodyUnloadable.css",
    ".clover-body-unloadable > p, .clover-body-note > p",
  ],
  [
    "the label in the Canvas's information box",
    "components/Body/Caption.css",
    ".clover-canvas-caption .clover-canvas-caption-label",
  ],
  [
    "an access service's heading",
    "components/Canvas/AccessGate.css",
    ".clover-access-title",
  ],
  [
    "an access service's label",
    "components/Canvas/AccessGate.css",
    ".clover-access-label, .clover-access-hint",
  ],
  [
    "each Canvas's heading in the Annotations list",
    "components/Annotations/Annotations.css",
    ".clover-annotations-canvas-label",
  ],
  [
    "a place's name in the Annotations list",
    "components/Annotations/Annotations.css",
    ".clover-annotations-place .clover-annotations-text",
  ],
  [
    "each Canvas's heading over Search's results",
    "components/Search/Search.css",
    ".clover-content-search-canvas",
  ],
  [
    "a place's name in About",
    "components/Panel/Panel.css",
    ".clover-about-places > li",
  ],
  [
    "each Manifest About says a Canvas is part of",
    "components/Panel/Panel.css",
    ".clover-about-part-of > li",
  ],
  [
    "a label in Metadata and RequiredStatement",
    "components/Primitives/Primitives.css",
    ":is(.clover-metadata, .clover-required-statement) dt",
  ],
  [
    "a link's words (Homepage, Rendering, SeeAlso, PartOf)",
    "components/Primitives/Primitives.css",
    ":is(.clover-homepage, .clover-rendering, .clover-see-also, .clover-part-of) > li",
  ],
  [
    "a transcript's cue",
    "components/Transcript/Transcript.css",
    ".clover-transcript-text",
  ],
  [
    "each Canvas's heading in a Transcript of several",
    "components/Transcript/Transcript.css",
    ".clover-transcript-canvas-label",
  ],
  [
    "a transcript as plain text",
    "components/Transcript/Transcript.css",
    ".clover-transcript-body > p",
  ],
  [
    "a file in Download",
    "components/Download/Download.css",
    ".clover-download-link",
  ],
  [
    "the aside's title in Document",
    "templates/document/Document.css",
    ".clover-template-document-aside-title",
  ],
];

describe("plain text's lines", () => {
  it.each(KEPT)("show in %s", (_, path, selector) => {
    expect(whiteSpaceOf(path, selector)).toBe("pre-line");
  });

  it("are no other Tip's: a control's keeps one flow", () => {
    const tips = stylesheets(SRC).flatMap((path) =>
      rules(path)
        .filter(
          ({ selector, body }) =>
            /\.clover-tip(?![\w-])/.test(selector) && whiteSpace(body),
        )
        .map(({ selector, body }) => [selector, whiteSpace(body)]),
    );
    expect(tips.sort()).toEqual([
      [".clover-tip", "normal"],
      [":is(label, a).clover-canvas-annotation > span.clover-tip", "pre-line"],
    ]);
  });

  // The list's words are markup (`Markup`), whose source's own line breaks are spaces.
  it("are a place's name alone among the Annotations list's words: the rest are markup", () => {
    const words = stylesheets(SRC).flatMap((path) =>
      rules(path)
        .filter(
          ({ selector, body }) =>
            /\.clover-annotations-(?:text|body|entry|list)(?![\w-])/.test(
              selector,
            ) && whiteSpace(body),
        )
        .map(({ selector, body }) => [selector, whiteSpace(body)]),
    );
    expect(words).toEqual([
      [".clover-annotations-place .clover-annotations-text", "pre-line"],
    ]);
  });

  // Where a layout keeps a line to one (Mat, 2026-11-10: Document's title), or text is
  // out of sight, its line breaks are spaces.
  it.each([
    [
      "Document's title",
      "templates/document/Document.css",
      ".clover-template-document-title",
    ],
    [
      "the chapter playing, by the transport's time",
      "components/Canvas/media/Transport.css",
      ".clover-canvas-transport-status > .clover-canvas-transport-chapter",
    ],
    [
      "the places Document's map lists out of sight",
      "templates/document/Document.css",
      ".clover-template-document-map .clover-geomap-items:not(:focus-within) *",
    ],
  ])("run on in one line in %s", (_, path, selector) => {
    expect(whiteSpaceOf(path, selector)).toBe("nowrap");
  });
});
