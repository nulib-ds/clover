import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/*
 * What each box of Clover's that scrolls is to the keyboard (WCAG 2.1.1, 2.4.7). Firefox
 * makes a Tab stop of any box that scrolls and has no `tabindex`, whatever it holds, and
 * in many that nobody asked for nothing showed where the focus was (2026-12-22). Chromium
 * makes one of a box with nothing in it to focus, and WebKit of none, so a box of words
 * alone has to ask for its own. A rule that has a new box scroll fails here until it is
 * settled, one of two ways:
 *
 * - `never` a stop, where it always holds stops of its own, which reach and scroll all of
 *   it: spread `noTabStop` on it (`ui/noTabStop.ts`);
 * - a `stop`, where it may hold words alone: `tabindex="0"` while it scrolls, a role and a
 *   name, and Clover's focus ring, as an accordion's open section (`ui/Sections.tsx`).
 *
 * The sheets and what draws each box are read as written; `e2e/specs/scroll-boxes.spec.ts`
 * holds them to it in browsers.
 */
const SRC = resolve(__dirname, "..");

/** Each box that scrolls: its sheet, its rule, what it is, and what draws it. */
const BOXES: [
  sheet: string,
  selector: string,
  settled: "never" | "stop",
  drawnBy: string[],
][] = [
  [
    "ui/ExitFullscreen.css",
    ".clover-root:is(:fullscreen, :-webkit-full-screen, [data-fill-screen])",
    "never",
    ["ui/ExitFullscreen.tsx"],
  ],
  [
    "ui/Sections.css",
    ".clover-sections[data-fit] .clover-sections-panel",
    "stop",
    ["ui/Sections.tsx"],
  ],
  [
    "components/Canvas/AccessGate.css",
    ".clover-access[data-shown]",
    "stop",
    ["components/Canvas/AccessGate.tsx"],
  ],
  // A hotspot's popover, which its radio's or its link's own keys scroll.
  [
    "components/Canvas/Annotations.css",
    ":is(label, a).clover-canvas-annotation > span.clover-tip",
    "never",
    ["ui/Tip.tsx"],
  ],
  [
    "components/Canvas/Canvas.css",
    ".clover-canvas-more-list[data-past]",
    "never",
    ["components/Canvas/ImageControls.tsx"],
  ],
  [
    "components/Canvas/ControlMenu.css",
    ":is(.clover-canvas-caption, .clover-canvas-menu)",
    "never",
    [
      "components/Body/Caption.tsx",
      "components/Canvas/ControlMenu.tsx",
      "templates/shared/PageLayoutMenu.tsx",
    ],
  ],
  // A point's popover, which its button's own keys scroll.
  [
    "components/Canvas/media/Transport.css",
    ".clover-canvas-transport-mark-words",
    "never",
    ["components/Canvas/media/SeekMarks.tsx"],
  ],
  [
    "components/Canvas/media/Transport.css",
    ".clover-canvas-transport-options",
    "never",
    ["components/Canvas/media/Transport.tsx"],
  ],
  [
    "components/Canvas/text/TextLayer.css",
    ".clover-canvas-text-copy-words",
    "stop",
    ["components/Canvas/text/TextLayer.tsx"],
  ],
  [
    "components/Items/Pager.css",
    ".clover-pager-count > .clover-pager-menu > .clover-pager-list",
    "never",
    ["components/Items/CountMenu.tsx"],
  ],
  [
    "components/Map/Map.css",
    ".clover-geomap .maplibregl-compact-show .maplibregl-ctrl-attrib-inner",
    "stop",
    ["components/Map/MapView.tsx"],
  ],
  [
    "components/Panel/Panel.css",
    "[data-spine] > .clover-panel",
    "never",
    ["components/Panel/Panel.tsx"],
  ],
  [
    "components/Search/Search.css",
    ".clover-content-search[data-sticky] > .clover-content-search-results",
    "never",
    ["components/Search/Search.tsx"],
  ],
  [
    "components/Split/Split.css",
    ':where(.clover-split-pane[data-float="over"]:not([data-spine]))',
    "never",
    ["components/Split/Split.tsx", "web-components/elements/split.tsx"],
  ],
  [
    "components/Transcript/Transcript.css",
    ".clover-transcript[data-sticky] > .clover-transcript-scroll",
    "never",
    ["components/Transcript/Transcript.tsx"],
  ],
  [
    "templates/default/Default.css",
    ".clover-template-panel",
    "never",
    ["templates/shared/PanelPane.tsx"],
  ],
  [
    "templates/document/Document.css",
    ".clover-template-document-aside-scroll",
    "stop",
    ["templates/document/SectionContent.tsx"],
  ],
  [
    "templates/document/Document.css",
    ".clover-template-document-column",
    "never",
    ["templates/document/Sheets.tsx"],
  ],
  [
    "templates/document/Document.css",
    ".clover-template-document-map .clover-geomap-items:focus-within",
    "never",
    ["components/Map/MapItems.tsx"],
  ],
  [
    "templates/document/Document.css",
    ".clover-template-document-thumbnails",
    "never",
    ["templates/document/Document.tsx"],
  ],
  [
    "templates/gallery/Gallery.css",
    '.clover-template-gallery[data-height="fixed"] > .clover-items',
    "never",
    ["templates/gallery/Gallery.tsx"],
  ],
  [
    "templates/shared/Lightbox.css",
    ".clover-template-lightbox-content",
    "never",
    ["templates/shared/Lightbox.tsx"],
  ],
  // In code, not a rule: the row of items and the row of tabs (`useScrollTrack`).
  [
    "ui/useScrollTrack.ts",
    "overflowX",
    "never",
    ["components/Items/Items.tsx", "ui/Sections.tsx"],
  ],
  // A PDF's pages, which scroll with no stylesheet too: a stop whether they do or not, as
  // every view's viewport is.
  [
    "components/Pdf/PdfView.tsx",
    "overflow",
    "stop",
    ["components/Pdf/PdfView.tsx"],
  ],
];

const read = (path: string) => readFileSync(resolve(SRC, path), "utf8");

function files(dir: string, kind: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path, kind);
    return kind.test(name) && !/\.test\.tsx?$/.test(name)
      ? [relative(SRC, path)]
      : [];
  });
}

/** Each rule of a sheet as written: its selector and its declarations. */
const rulesOf = (sheet: string) =>
  [
    ...read(sheet)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .matchAll(/([^{}]+)\{([^{}]*)\}/g),
  ].map(([, selector, body]) => ({
    selector: selector.trim().replace(/\s+/g, " "),
    declarations: Object.fromEntries(
      body
        .split(";")
        .filter((declaration) => declaration.includes(":"))
        .map((declaration) => {
          const colon = declaration.indexOf(":");
          return [
            declaration.slice(0, colon).trim(),
            declaration.slice(colon + 1).trim(),
          ];
        }),
    ) as Record<string, string>,
  }));

/**
 * Whether a rule has its box scroll. One axis kept from scrolling (`hidden`) with nothing
 * said of the other makes that one `auto`, as CSS computes it.
 */
const scrolls = (declarations: Record<string, string>) => {
  const { overflow, "overflow-x": x, "overflow-y": y } = declarations;
  return (
    /auto|scroll/.test(`${overflow} ${x} ${y}`) ||
    (!overflow && [x, y].includes("hidden") && !(x && y))
  );
};

describe("a box that scrolls", () => {
  it("is settled for the keyboard, every one of them", () => {
    const found = files(SRC, /\.css$/).flatMap((sheet) =>
      rulesOf(sheet)
        .filter(({ declarations }) => scrolls(declarations))
        .map(({ selector }) => `${sheet}: ${selector}`),
    );
    const inCode = files(SRC, /\.tsx?$/).flatMap((path) => {
      const set = /(overflow[XY]?)\s*[:=][^;,\n]*["'`](auto|scroll)/.exec(
        read(path),
      );
      return set ? [`${path}: ${set[1]}`] : [];
    });
    expect(
      [...found, ...inCode].sort(),
      "a box that scrolls with nothing said of it in `BOXES` above (or a rule that has gone): spread `noTabStop` on it where it always holds stops of its own, else make it a stop while it scrolls, named and ringed; then say so there",
    ).toEqual(BOXES.map(([sheet, selector]) => `${sheet}: ${selector}`).sort());
  });

  it.each(
    BOXES.filter(([, , settled]) => settled === "never").flatMap(
      ([sheet, selector, , drawnBy]) =>
        drawnBy.map((path) => [selector, path, sheet]),
    ),
  )("%s is out of the Tab order, in %s", (_, path) => {
    // Its own way where its keys or its focus are its own: a Tip's, the Caption's.
    const own = /Tip\.tsx$|Caption\.tsx$/.test(path);
    expect(read(path)).toMatch(
      own
        ? /tabIndex(=\{|: )-1/
        : /\{\.\.\.(Clover\.)?noTabStop\}|&& noTabStop\)\}|takeTabStop\(/,
    );
  });

  it.each(
    BOXES.filter(([, , settled]) => settled === "stop").map(
      ([sheet, selector, , [path]]) => [selector, path, sheet],
    ),
  )(
    "%s is a stop while it scrolls, in %s, with a focus ring",
    (selector, path, sheet) => {
      expect(read(path)).toMatch(/tabIndex(=\{| = )[^;}]*\b0\b/);
      if (sheet === path) {
        // One that scrolls in code: its ring is an element beside it, which stays in place
        // as its pages scroll, in the bands every view's has (`rings.test.ts`).
        expect(read(path)).toContain('className="clover-pdf-ring"');
        expect(
          rulesOf("components/Pdf/Pdf.css").filter(
            ({ selector, declarations }) =>
              /:focus-visible ~ \.clover-pdf-ring::after/.test(selector) &&
              /^inset 0 0 0 2px/.test(declarations["box-shadow"] ?? ""),
          ),
        ).not.toEqual([]);
        return;
      }
      const box = selector.match(/\.[\w-]+(?=[^.]*$)/)![0];
      expect(
        rulesOf(sheet).filter(
          (rule) =>
            rule.selector.includes(`${box}`) &&
            rule.selector.includes(":focus-visible") &&
            /^2px solid /.test(rule.declarations.outline ?? ""),
        ),
      ).not.toEqual([]);
    },
  );
});
