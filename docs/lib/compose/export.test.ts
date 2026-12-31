import { describe, expect, it } from "vitest";

import {
  PAGE_RULES,
  layered,
  layoutRules,
} from "../../../packages/clover/mcp/src/sheet";
import { version } from "../../../packages/clover/package.json";
import {
  ANSWER_ROOM,
  CDN_SCRIPT,
  EXPORT_FORMATS,
  type Exported,
  type ExportedFile,
  NO_WORK,
  exportLayout,
} from "./export";
import { STYLESHEET } from "./stylesheet";
import { NO_WAY_ON, PDF_ON_PAGES, TITLE_NOTE } from "./layout";
import { compose, saysTitled } from "./write";

const SERIES =
  "https://iiif.example.org/collection/thirty-six-views/collection.json";
const FILM = "https://iiif.example.org/film/manifest.json";

/** A layout with styles of its own: a title over a row of the Body and an aside. */
const STYLED = {
  resource: FILM,
  parts: [
    { part: "Label", props: { as: "h1" } },
    {
      element: "div",
      props: { className: "row", style: { display: "flex", gap: "1rem" } },
      children: [
        { part: "Body", props: { style: { flex: 1 } } },
        {
          element: "aside",
          props: { style: { maxHeight: 480, overflowY: "auto" } },
          children: [{ part: "Transcript" }],
        },
      ],
    },
  ],
};

/** A Manifest made in a conversation, given whole. */
const MADE = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: "https://example.org/story/manifest.json",
  type: "Manifest",
  label: { en: ["From the sea to the summit"] },
  items: [],
};

function exported(input: unknown) {
  const answer = exportLayout(input);
  if (!answer.ok) throw new Error(JSON.stringify(answer.issues));
  return answer;
}

const fileOf = (
  answer: Exported & { ok: true },
  path: string,
): ExportedFile => {
  const file = answer.files.find((each) => each.path === path);
  if (!file) throw new Error(`No ${path}.`);
  return file;
};

describe("exportLayout", () => {
  it("writes every format by default, React's and the web components' as compose writes them", () => {
    const layout = { resource: SERIES, viewer: { template: "Gallery" } };
    const answer = exported({ ...layout, title: "Thirty-six Views" });
    // The Viewer has no styles of its own, so no stylesheet: the note says so.
    // The two a page online needs come first: the page, and the layout to bring it back.
    expect(answer.files.map(({ path, format }) => [path, format])).toEqual([
      ["index.html", "html"],
      ["clover-layout.json", "json"],
      ["CloverLayout.jsx", "react"],
      ["clover-layout.html", "web-components"],
      ["clover-layout.mjs", "js"],
    ]);
    const react = compose(layout, "react");
    const html = compose(layout, "html");
    if (!react.ok || !html.ok) throw new Error("The layout does not hold.");
    expect(fileOf(answer, "CloverLayout.jsx").content).toBe(`${react.code}\n`);
    expect(fileOf(answer, "clover-layout.html").content).toBe(`${html.code}\n`);
    expect(answer.install).toBe("npm install @nulib/clover");
    expect(answer.notes).toEqual([
      expect.objectContaining({
        at: "formats",
        says: expect.stringContaining("No stylesheet"),
      }),
    ]);
    // Each file is its path and its content, as a commit of several takes them.
    for (const file of answer.files) {
      expect(file.path).toMatch(/^[\w.-]+\.(jsx|html|mjs|css|json)$/);
      expect(file.content.endsWith("\n")).toBe(true);
      expect(file.about).toMatch(/^[A-Z].*\.$/);
    }
    expect(EXPORT_FORMATS).toEqual([
      "react",
      "web-components",
      "html",
      "css",
      "js",
      "json",
    ]);
  });

  it("writes a whole page that works by itself, titled as asked, with Clover at its version", () => {
    const answer = exported({
      resource: SERIES,
      viewer: { template: "Gallery" },
      formats: ["html"],
      title: "Hokusai's <Thirty-six> Views & more",
    });
    const page = fileOf(answer, "index.html").content;
    expect(page.startsWith('<!doctype html>\n<html lang="en">\n')).toBe(true);
    expect(page).toContain(
      "<title>Hokusai's &lt;Thirty-six&gt; Views &amp; more</title>",
    );
    expect(CDN_SCRIPT).toBe(
      `https://cdn.jsdelivr.net/npm/@nulib/clover@${version}/dist/web-components/index.umd.js`,
    );
    expect(page).toContain(`<script src="${CDN_SCRIPT}"></script>`);
    // The classic script loads the elements: no module imports them by name.
    expect(page).not.toContain('import "@nulib/clover/web-components"');
    expect(page).toContain("font-family: system-ui, sans-serif;");
    expect(page).toMatch(
      /<main>\n {6}<clover-viewer\n {8}iiif-content="[^"]+"\n {8}template="gallery">\n {6}<\/clover-viewer>\n {4}<\/main>/,
    );
    expect(answer.install).toBeUndefined();
    expect(answer.notes).toEqual([]);
  });

  /*
   * What a person was shown is what the page is (Mat, 2026-12-21): the page around the
   * layout is as the viewer app's is in a conversation.
   */
  it("gives a layout the room and the ground its page had in the conversation", () => {
    const rulesOf = (layout: object) =>
      /<style>\n([\s\S]*?)\n {4}<\/style>/.exec(
        fileOf(
          exported({ ...layout, title: "A film", formats: ["html"] }),
          "index.html",
        ).content,
      )![1];
    const parts = [{ part: "Label", props: { as: "h1" } }, { part: "Body" }];
    expect(rulesOf({ resource: FILM, parts })).toBe(
      [
        "      /* Clover takes the page's font, and its colors from these: change them here. */",
        "      html {",
        "        font-family: system-ui, sans-serif;",
        "        line-height: 1.5;",
        "      }",
        "",
        "      body {",
        "        margin: 0;",
        "      }",
        "",
        layered(`${PAGE_RULES}\n\n${layoutRules([])}`, "      "),
        "",
        "      /* A part with nothing to show takes no room. */",
        "      clover-label:empty {",
        "        display: none;",
        "      }",
        "",
        "      /* The room around the layout, more of it where the window has more. */",
        "      main {",
        "        margin-inline: auto;",
        "        max-inline-size: 90rem;",
        "        padding: clamp(var(--clover-inset, 1.618rem), 5vw, 4.236rem);",
        "      }",
      ].join("\n"),
    );
    // The Viewer has its own room, to the window's edges, and lays out its own parts: the
    // page gives its titles their sizes, and nothing else.
    const viewed = rulesOf({ resource: FILM, viewer: {} });
    expect(viewed).toContain(layered(PAGE_RULES, "      "));
    expect(viewed).not.toMatch(/padding|:empty|clover-layout/);

    /*
     * Each part that sits in the Root or in an element of the page's, which are spaced
     * apart, once: never a view, which holds its room as it loads, nor what a Split
     * holds, whose bar is an element with nothing in it.
     */
    const rules = rulesOf({
      resource: FILM,
      parts: [
        {
          element: "header",
          children: [
            { part: "Label", props: { as: "h1" } },
            { part: "Summary" },
          ],
        },
        {
          part: "Split",
          children: [
            { part: "SplitPane", children: [{ part: "Body" }] },
            { part: "SplitHandle" },
            { part: "SplitPane", children: [{ part: "Panel" }] },
          ],
        },
        { part: "Items" },
        { part: "Summary", props: { of: "canvas" } },
      ],
    });
    expect(rules).toContain(
      "      clover-label:empty,\n      clover-summary:empty,\n      clover-items:empty {\n        display: none;\n      }",
    );
    expect(rules.replaceAll(":not(:empty)", "").match(/:empty/g)).toHaveLength(
      3,
    );

    // A dark layout is on a page as dark, from its Root or its Viewer.
    const style = {
      colorScheme: "dark",
      background: "#111113",
      color: "#edeef0",
    };
    for (const dark of [
      { resource: FILM, root: { style }, parts },
      { resource: FILM, viewer: { props: { style } } },
    ])
      expect(rulesOf(dark)).toContain(
        "        color-scheme: dark;\n        background: #111113;\n      }",
      );
    for (const background of [
      "rgb(17 17 19 / 90%)",
      "var(--ground)",
      "color-mix(in oklab, black 80%, #4e2a84)",
      "oklch(21% 0.006 285.9)",
      "Canvas",
    ])
      expect(
        rulesOf({ resource: FILM, root: { style: { background } }, parts }),
      ).toContain(`        background: ${background};\n`);
    // Two side by side have a ground each, and a part's is its own.
    expect(
      rulesOf({ resources: [FILM, SERIES], root: { style }, parts }),
    ).not.toContain("#111113");
    expect(
      rulesOf({
        resource: FILM,
        parts: [{ part: "Body", props: { style: { background: "#111113" } } }],
      }),
    ).not.toContain("#111113");
    // And nothing but a color is said there, where it could end the page's own styles.
    for (const background of [
      "</style><script>alert(1)</script>",
      "red; } body { display: none",
      "url(https://example.org/ground.png)",
      "url(//example.org/ground.png)",
      'url("ground.png")',
      "linear-gradient(#111113, #212225)",
    ])
      expect(
        rulesOf({ resource: FILM, root: { style: { background } }, parts }),
      ).not.toContain("background");
  });

  it("is refused with no work named, as the files would show the docs' sample book", () => {
    const parts = [{ part: "Label", props: { as: "h1" } }, { part: "Body" }];
    for (const layout of [{ parts }, { viewer: { template: "Document" } }])
      for (const formats of [undefined, ["html"], ["react"], ["html", "json"]])
        expect(
          exportLayout({ ...layout, title: "The Pagoda Jewels", formats }),
        ).toMatchObject({
          ok: false,
          issues: expect.arrayContaining([NO_WORK]),
        });
    // The layout's own file is written: it says the layout as it is, for its work to come.
    expect(
      exported({ parts, title: "The Pagoda Jewels", formats: ["json"] }).files,
    ).toHaveLength(1);
    // And one whose parts each name their own has its work.
    const canvas = { iiifContent: FILM, label: "A film" };
    expect(
      exportLayout({
        root: false,
        parts: [{ part: "Canvas", props: canvas }],
        title: "A film",
      }).ok,
    ).toBe(true);
  });

  it("says to open a page once where it will be, where it reads its work as it opens", () => {
    const about = (resource: unknown) =>
      fileOf(
        exported({ resource, viewer: {}, title: "A film", formats: ["html"] }),
        "index.html",
      ).about;
    expect(about(FILM)).toMatch(
      /Open it once where it will be: it says "Error loading resource\." if /,
    );
    // One given whole is in the page itself, but for what it only names: a member of a
    // Collection, and the work annotations are on.
    expect(about(MADE)).not.toMatch(/Open it once/);
    const members = [{ id: FILM, type: "Manifest", label: { en: ["A film"] } }];
    expect(about({ id: "urn:a", type: "Collection", items: members })).toMatch(
      /Open it once/,
    );
  });

  it("titles several together, each under that with the line about it", () => {
    const layout = {
      resources: [FILM, SERIES],
      context: ["The film, of 1959.", null],
      parts: [{ part: "Label", props: { as: "h2" } }, { part: "Body" }],
    };
    const title = "A town, on film and in prints";
    const files = exported({ ...layout, title });
    const html = fileOf(files, "index.html").content;
    expect(html).toContain(`<title>${title}</title>`);
    expect(html).toContain(`<clover-label as="h1" label="${title}">`);
    expect(html.match(/<clover-label as="h2">/g)).toHaveLength(2);
    expect(html).toContain('<clover-value as="p" value="The film, of 1959."');
    // The level is the page's: the layout's file holds what was asked for.
    const saved = JSON.parse(fileOf(files, "clover-layout.json").content);
    expect(saved).toEqual({ ...layout, title });
  });

  it("writes no page without a title that says what it shows (WCAG 2.4.2)", () => {
    const series = { resource: SERIES, viewer: {} };
    for (const title of [undefined, "", "  "])
      expect(
        exportLayout({ ...series, title, formats: ["html", "json"] }),
      ).toEqual({
        ok: false,
        issues: [expect.objectContaining({ level: "error", at: "title" })],
      });
    // Its other files are for a page that has a title of its own.
    expect(exported({ ...series, formats: ["json"] }).notes).toEqual([]);
    // With none given, it is its heading's, where the layout writes that itself.
    const page = (label?: string) =>
      exportLayout({
        resource: FILM,
        parts: [
          { part: "Label", props: { as: "h2", ...(label && { label }) } },
          { part: "Body" },
          { part: "Items" },
        ],
        formats: ["html"],
      });
    const headed = page("The harbor in winter");
    if (!headed.ok) throw new Error(JSON.stringify(headed.issues));
    expect(headed.files[0].content).toContain(
      "<title>The harbor in winter</title>",
    );
    expect(page().ok).toBe(false);
  });

  it("notes a page with nothing on it to say what it shows, where a layout leaves its title out", () => {
    const notesOf = (layout: object, formats = ["html"]) =>
      exported({
        resource: FILM,
        title: "A film",
        formats,
        ...layout,
      }).notes.map(({ says }: { says: string }) => says);
    const said = expect.stringMatching(/^Nothing on index\.html titles what/);
    const body = { part: "Body" };
    const items = { part: "Items" };
    expect(notesOf({ parts: [body, items, { part: "Summary" }] })).toEqual([
      said,
    ]);
    // And one with no way to a second page.
    expect(notesOf({ parts: [body, { part: "Summary" }] })).toEqual([
      NO_WAY_ON,
      said,
    ]);
    // The Viewer titles itself, a Label is made the page's heading, and so are words of
    // the page's own; a component is for a page that has its own.
    for (const layout of [
      { viewer: {} },
      { parts: [{ part: "Label" }, body] },
      {
        parts: [
          { part: "Label", props: { label: "The film", as: "h1" } },
          body,
        ],
      },
    ])
      expect(notesOf(layout)).not.toContainEqual(said);
    expect(notesOf({ parts: [body] }, ["react"])).not.toContainEqual(said);
  });

  it("says of a PDF given whole that the page shows it only where its server lets it", () => {
    const report = {
      "@context": "http://iiif.io/api/presentation/2/context.json",
      "@id": "https://example.org/report",
      "@type": "sc:Manifest",
      label: "Mission report",
      sequences: [
        {
          "@type": "sc:Sequence",
          canvases: [
            {
              "@id": "https://example.org/report/canvas",
              "@type": "sc:Canvas",
              label: "Report",
              height: 1000,
              width: 800,
              images: [
                {
                  "@type": "oa:Annotation",
                  motivation: "sc:painting",
                  resource: {
                    "@id": "https://archive.example.org/report.pdf",
                    "@type": "foaf:Document",
                    format: "application/pdf",
                  },
                  on: "https://example.org/report/canvas",
                },
              ],
            },
          ],
        },
      ],
    };
    // Of any version, whatever the files are.
    for (const formats of [["html"], ["react"], ["web-components"]]) {
      const { notes } = exported({
        resource: report,
        viewer: {},
        title: "Mission report",
        formats,
      });
      expect(notes, formats[0]).toContainEqual({
        level: "note",
        at: "resource",
        says: PDF_ON_PAGES,
      });
    }
    // One named by its address is not read for an export, so nothing is said of it.
    expect(
      exported({
        resource: "https://example.org/report",
        viewer: {},
        title: "Mission report",
      }).notes,
    ).not.toContainEqual(expect.objectContaining({ says: PDF_ON_PAGES }));
  });

  it("moves a layout's styles to the stylesheet, by class, where one is asked for", () => {
    const answer = exported({ ...STYLED, title: "A film" });
    const css = fileOf(answer, STYLESHEET).content;
    expect(css).toContain(
      ".clover-layout-div {\n  display: flex;\n  gap: 1rem;\n  flex-wrap: wrap;\n}",
    );
    // With the width each needs before one goes under the other (`room.ts`).
    expect(css).toContain(
      ".clover-layout-body {\n  flex: 1;\n  min-width: min(100%, 16rem);\n}",
    );
    expect(css).toContain(
      ".clover-layout-aside {\n  max-height: 480px;\n  overflow-y: auto;\n  flex: 1;\n  min-width: min(100%, 10rem);\n}",
    );
    expect(css).toContain("/docs/styling/variables");
    // Last, as the page says it: an element with nothing in it takes no space either.
    expect(css).toMatch(
      /\n\n\/\* A part with nothing to show takes no room\. \*\/\nclover-[a-z-]+:empty(,\nclover-[a-z-]+:empty)* \{\n {2}display: none;\n\}\n$/,
    );

    const react = fileOf(answer, "CloverLayout.jsx").content;
    expect(react).toContain(`import "./${STYLESHEET}";`);
    // A class the layout gave is kept beside the stylesheet's.
    expect(react).toContain('<div className="row clover-layout-div">');
    expect(react).toContain('<aside className="clover-layout-aside">');
    // React's Body sets its own height on its element, which no class comes before.
    expect(react.replace(/\s+/g, " ")).toContain(
      '<Clover.Body style={{ flex: 1, minWidth: "min(100%, 16rem)" }} />',
    );
    expect(react.match(/style=/g)).toHaveLength(1);

    const elements = fileOf(answer, "clover-layout.html").content;
    expect(
      elements.startsWith(`<link rel="stylesheet" href="${STYLESHEET}" />`),
    ).toBe(true);
    expect(elements).toContain('<aside class="clover-layout-aside">');
    expect(elements).not.toContain("style=");

    const script = fileOf(answer, "clover-layout.mjs").content;
    expect(script).toContain(`import "./${STYLESHEET}";`);
    expect(script).toContain(
      'aside.setAttribute("class", "clover-layout-aside");',
    );

    // The page works by itself, so it keeps the styles where the markup says them.
    const page = fileOf(answer, "index.html").content;
    expect(page).not.toContain(STYLESHEET);
    expect(page.replace(/\s+/g, " ")).toContain(
      '<aside style="max-height: 480px; overflow-y: auto; flex: 1; min-width: min(100%, 10rem)">',
    );
  });

  /*
   * A layout's titles and words are said in its stylesheet, as type is the page's to give
   * and never a part's own style, so the code that loads it is never without it.
   */
  it("brings the stylesheet with any file that loads it, asked for or not", () => {
    for (const [format, path, loads] of [
      ["react", "CloverLayout.jsx", `import "./${STYLESHEET}";`],
      ["js", "clover-layout.mjs", `import "./${STYLESHEET}";`],
      [
        "web-components",
        "clover-layout.html",
        `<link rel="stylesheet" href="${STYLESHEET}" />`,
      ],
    ] as const) {
      const answer = exported({ ...STYLED, formats: [format] });
      expect(answer.files.map((file) => file.path).sort()).toEqual(
        [path, STYLESHEET].sort(),
      );
      const { content } = fileOf(answer, path);
      expect(content).toContain(loads);
      // Its styles are there too, by class, so none are in the markup.
      expect(content).toContain("clover-layout-aside");
      expect(content).not.toMatch(/max-?height/i);
      expect(fileOf(answer, STYLESHEET).about).toMatch(/its titles and words/);
    }
    // The page and the layout's own file have no need of it.
    expect(
      exported({ ...STYLED, title: "A film", formats: ["html", "json"] }).files,
    ).toHaveLength(2);
  });

  it("wears the layout's look in the page and in the stylesheet, and keeps it to give back", () => {
    const styling = {
      background: "#1b2a41",
      accent: "#f2b134",
      font: "EB Garamond, serif",
    };
    const layout = {
      resource: FILM,
      styling,
      parts: [{ part: "Label" }, { part: "Body" }],
    };
    const answer = exported({ ...layout, title: "A film" });
    const page = fileOf(answer, "index.html").content;
    // An open font loads from where the page's script does, before the page's own rules.
    const font = /<link rel="stylesheet" href="([^"]+eb-garamond[^"]+)" \/>/;
    expect(page.search(font)).toBeGreaterThan(page.indexOf("</script>"));
    expect(page.search(font)).toBeLessThan(page.indexOf("<style>"));
    expect(page).toMatch(
      / {6}html \{\n {8}color-scheme: dark;\n {8}background: #1b2a41;/,
    );
    expect(page).toContain(
      "font-family: EB Garamond, serif, system-ui, sans-serif;",
    );
    const css = fileOf(answer, STYLESHEET).content;
    expect(css).toContain(`@import url("${font.exec(page)![1]}");`);
    expect(css).toMatch(
      /\n\.clover-layout \{\n {2}color-scheme: dark;\n {2}background: #1b2a41;/,
    );
    // An import is read only before any other rule.
    expect(css.lastIndexOf("@import")).toBeLessThan(css.indexOf("@layer"));
    const saved = JSON.parse(fileOf(answer, "clover-layout.json").content);
    expect(saved.styling).toEqual(styling);
    expect(exported(saved).files).toEqual(answer.files);
  });

  it("gives the Gallery the title and the room a layout's page has, and no other template", () => {
    const page = (template: string, more = {}) =>
      exported({
        resource: SERIES,
        title: "A series of prints",
        viewer: { template },
        ...more,
        formats: ["html"],
      }).files[0].content;
    const gallery = page("Gallery");
    expect(gallery).toContain(".clover-template-gallery-title {");
    expect(gallery).toContain(
      "padding: clamp(0rem, 5vw - var(--clover-inset, 1.618rem), 2.618rem);",
    );
    for (const other of ["Default", "Document"]) {
      expect(page(other)).not.toContain("template-gallery");
      expect(page(other)).not.toContain("main {");
    }
    // Several side by side are each a view on the page, not the page.
    expect(
      page("Gallery", {
        resource: undefined,
        resources: [SERIES, "https://example.org/other.json"],
      }),
    ).not.toContain("template-gallery-title");
  });

  it("says at a stylesheet's head what is in it, and what comes before that", () => {
    const head = (layout: object) => {
      const { content } = fileOf(
        exported({ resource: FILM, title: "A film", ...layout }),
        "clover-layout.css",
      );
      return content.slice(0, content.indexOf("*/")).replace(/\n \* /g, " ");
    };
    const parts = [{ part: "Label" }, { part: "Body" }];
    const styling = { background: "#faf6ee", accent: "#8b1e1e" };
    expect(head({ parts })).toContain(
      "How its words are set is in Clover's layer, so a rule of your page's comes before it. Clover's variables",
    );
    expect(head({ parts, styling })).toContain(
      "Its look, its colors and its fonts, gives way to a class of your page's on the",
    );
    // The Viewer's holds a look and no more: no layer, and no classes of a layout's.
    const viewer = head({ viewer: {}, styling });
    expect(viewer).toMatch(/^\/\* The Viewer's look, its colors and its fonts/);
    expect(viewer).not.toMatch(/layer|This layout's/);
  });

  it("titles its own page with an h1, and someone else's with an h2", () => {
    const answer = exported({
      resource: FILM,
      title: "A film",
      parts: [{ part: "Label" }, { part: "Body" }],
    });
    expect(fileOf(answer, "index.html").content).toContain(
      '<clover-label as="h1">',
    );
    expect(fileOf(answer, "CloverLayout.jsx").content).toContain(
      '<Clover.Label as="h2" />',
    );
    // The note on an `h2` is of the files for someone else's page, and not of its own.
    const given = {
      resource: FILM,
      title: "A film",
      parts: [{ part: "Label" }, { part: "Body" }],
    };
    const said = ({ notes }: Exported & { ok: true }) => notes.some(saysTitled);
    expect(
      answer.notes.filter(({ says }) => says.startsWith("Gave this Label")),
    ).toEqual([
      {
        level: "note",
        at: "parts[0]",
        says: "Gave this Label `as` h2, so the layout's title is a heading. Where it titles the whole page, give it `as` h1. In index.html it is.",
      },
    ]);
    expect(said(exported({ ...given, formats: ["react"] }))).toBe(true);
    for (const formats of [["html", "json"], ["json"]])
      expect(said(exported({ ...given, formats })), formats.join()).toBe(false);
    // Titles side by side are each a view's, and none is the page's.
    const beside = exported({
      resources: [FILM, SERIES],
      title: "Two films",
      parts: [{ part: "Label", props: { as: "h2" } }, { part: "Body" }],
    });
    const [page, h1] = [
      fileOf(beside, "index.html").content,
      "clover-label as",
    ];
    expect(page).toContain(`<${h1}="h2">`);
    expect(page).not.toContain(`<${h1}="h1">`);
    // So are works with no Root, each given its label; one alone is the page's.
    const alone = (...labels: string[]) =>
      fileOf(
        exported({
          root: false,
          title: "Prints",
          parts: labels.flatMap((label) => [
            { part: "Label", props: { label } },
            { part: "Canvas", props: { iiifContent: FILM } },
          ]),
        }),
        "index.html",
      )
        .content.match(/<clover-label [^>]*>/g)
        ?.map((tag) => /as="(h\d)"/.exec(tag)?.[1]);
    expect(alone("Wave", "Wind")).toEqual(["h2", "h2"]);
    expect(alone("Wave")).toEqual(["h1"]);
  });

  it("titles a story's passages under its page's own title, no level passed over", () => {
    const passage = (label: string, as?: string) => ({
      part: "Passage",
      children: [
        { part: "Label", props: { label, ...(as && { as }) } },
        { part: "Value", props: { as: "p", value: "Its words." } },
      ],
    });
    const headings = (parts: unknown[], title?: string) => {
      const answer = exported({
        resource: FILM,
        title: "A film",
        formats: ["html"],
        parts: [
          ...(title ? [{ part: "Label", props: { as: title } }] : []),
          ...parts,
        ],
      });
      return [
        ...fileOf(answer, "index.html").content.matchAll(
          /<clover-label [^>]*\bas="(h\d)"/g,
        ),
      ].map(([, as]) => as);
    };
    const story = [{ part: "Body" }, passage("One"), passage("Two")];
    expect(headings([{ part: "Label" }, ...story])).toEqual(["h1", "h2", "h2"]);
    expect(headings(story, "h1")).toEqual(["h1", "h2", "h2"]);
    expect(headings(story, "h2")).toEqual(["h1", "h2", "h2"]);
    // With no title of the work's, a passage's own is never the page's.
    expect(
      headings([{ part: "Body" }, passage("One", "h2"), passage("Two", "h2")]),
    ).toEqual(["h2", "h2"]);
  });

  it("names the grid of resources side by side by what it is", () => {
    const answer = exported({
      resources: [SERIES, FILM],
      viewer: {},
      formats: ["css", "react"],
    });
    expect(fileOf(answer, STYLESHEET).content).toContain(
      ".clover-layout-beside {\n  display: grid;",
    );
    expect(fileOf(answer, "CloverLayout.jsx").content).toContain(
      '<div className="clover-layout-beside">',
    );
  });

  it("builds the layout by script, each element by its name, a resource given whole as a constant", () => {
    const answer = exported({
      resource: MADE,
      parts: [{ part: "Label", props: { as: "h2" } }, { part: "Body" }],
      formats: ["js"],
    });
    const script = fileOf(answer, "clover-layout.mjs").content;
    expect(script.split("\n")).toEqual([
      'import "@nulib/clover/web-components";',
      'import "./clover-layout.css";',
      "",
      "const resource = {",
      '  "@context": "http://iiif.io/api/presentation/3/context.json",',
      '  id: "https://example.org/story/manifest.json",',
      '  type: "Manifest",',
      '  label: { en: ["From the sea to the summit"] },',
      "  items: [],",
      "};",
      "",
      "/**",
      " * Builds the layout in an element of the page's, and gives back the elements it",
      ' * added: `mountCloverLayout(document.querySelector("#clover"))`.',
      " */",
      "export function mountCloverLayout(target) {",
      '  const root = document.createElement("clover-root");',
      '  root.setAttribute("iiif-content", JSON.stringify(resource));',
      // Its spaces (`space.ts`) are in the stylesheet, by the second of these.
      '  root.setAttribute("class", "clover-layout clover-layout-root");',
      '  const label = document.createElement("clover-label");',
      '  label.setAttribute("as", "h2");',
      "  root.append(label);",
      '  const body = document.createElement("clover-body");',
      "  root.append(body);",
      "  target.append(root);",
      "  return [root];",
      "}",
      "",
    ]);
  });

  /*
   * An Inset expands only as its page says (`wireInsets`, `write.ts`): the page's files
   * say it in a script after the markup, and the module on the element it builds.
   */
  it("expands an Inset as it is pressed, in the page and in the module", () => {
    const answer = exported({
      resource: FILM,
      parts: [
        {
          part: "Inset",
          props: { label: "Expand title" },
          children: [{ part: "Label" }],
        },
      ],
      formats: ["html", "web-components", "js"],
      title: "A film",
    });
    for (const path of ["index.html", "clover-layout.html"])
      expect(fileOf(answer, path).content).toMatch(
        /<\/clover-root>\n\s*\n\s*<script type="module">\n\s*document\.querySelectorAll\("clover-inset"\)[\s\S]*toggleAttribute\("expanded", true\)[\s\S]*<\/script>/,
      );
    expect(fileOf(answer, "clover-layout.mjs").content).toContain(
      [
        '  inset.setAttribute("label", "Expand title");',
        '  inset.setAttribute("expand-id", "inset-expand");',
        '  inset.addEventListener("clover-expand", () =>',
        '    inset.toggleAttribute("expanded", true),',
        "  );",
      ].join("\n"),
    );
  });

  it("writes the layout as JSON to give back, and each resource given whole as a file of its own", () => {
    const layout = {
      resources: [MADE, { ...MADE, id: "https://example.org/other.json" }],
      parts: [{ part: "Label", props: { as: "h2" } }, { part: "Body" }],
    };
    const answer = exported({ ...layout, formats: ["json"] });
    expect(answer.files.map((file) => file.path)).toEqual([
      "clover-layout.json",
      "manifest-1.json",
      "manifest-2.json",
    ]);
    const saved = JSON.parse(fileOf(answer, "clover-layout.json").content);
    // The resource is the object it is, so the file reads as JSON.
    expect(saved.resources[0]).toEqual(MADE);
    expect(JSON.parse(fileOf(answer, "manifest-2.json").content).id).toBe(
      "https://example.org/other.json",
    );
    expect(fileOf(answer, "manifest-1.json").about).toMatch(/^The Manifest /);
    // Given back as it was saved, it exports as it did.
    expect(exportLayout({ ...saved, formats: ["json"] })).toEqual(answer);
  });

  it("keeps a content state given as JSON the object it is, with no file of its own to publish", () => {
    const state = {
      type: "Annotation",
      motivation: ["contentState"],
      target: {
        id: `${FILM}/canvas/1`,
        type: "Canvas",
        partOf: [{ id: FILM, type: "Manifest" }],
      },
    };
    const layout = { resource: state, parts: [{ part: "Body" }] };
    const answer = exported({ ...layout, title: "A film" });
    // A place is read from its Manifest's address: there is nothing of it to publish.
    expect(answer.files.map((file) => file.path)).toEqual([
      "index.html",
      "clover-layout.json",
      "CloverLayout.jsx",
      "clover-layout.html",
      STYLESHEET,
      "clover-layout.mjs",
    ]);
    const { content } = fileOf(answer, "clover-layout.json");
    expect(JSON.parse(content)).toEqual({ title: "A film", ...layout });
    expect(exportLayout(JSON.parse(content))).toEqual(answer);
    expect(fileOf(answer, "CloverLayout.jsx").content).toContain(
      '<Clover.Root iiifContent={resource} className="clover-layout">',
    );
    expect(fileOf(answer, "clover-layout.mjs").content).toContain(
      'root.setAttribute("iiif-content", JSON.stringify(resource));',
    );
    expect(fileOf(answer, "index.html").content).toContain(
      `iiif-content='${JSON.stringify(state)}'`,
    );
  });

  /*
   * Changing a page later starts from the layout's file alone, in a new conversation
   * (Build's "Change the page later"): what is given back is the file and nothing else,
   * so the page's title is in it.
   */
  it("keeps the page's title in the layout's file, so the file alone exports the same page", () => {
    const answer = exported({
      ...STYLED,
      title: "  A film and its transcript ",
    });
    const { about, content } = fileOf(answer, "clover-layout.json");
    const saved = JSON.parse(content);
    expect(Object.keys(saved)[0]).toBe("title");
    expect(saved.title).toBe("A film and its transcript");
    expect(exportLayout(saved)).toEqual(answer);
    expect(about).toContain("attach it to a conversation to change the page");
    // The other tools take the file as it is too, and say the title is an export's.
    const composed = compose(STYLED, "react");
    if (!composed.ok) throw new Error("The layout does not hold.");
    expect(compose(saved, "react")).toEqual({
      ...composed,
      notes: [
        { level: "note", at: "title", says: TITLE_NOTE },
        ...composed.notes,
      ],
    });
    // A layout exported with no title, and so no page, has none in its file.
    const untitled = exported({ ...STYLED, formats: ["json"] });
    expect(
      JSON.parse(fileOf(untitled, "clover-layout.json").content),
    ).not.toHaveProperty("title");
  });

  it("names a resource given whole by its IIIF type alone", () => {
    const answer = exported({
      resource: { ...MADE, type: "AnnotationPage" },
      parts: [{ part: "Annotations" }],
      formats: ["json"],
    });
    expect(answer.files.map((file) => file.path)).toEqual([
      "clover-layout.json",
      "annotation-page.json",
    ]);
    const unknown = exported({
      resource: { ...MADE, type: "<script>" },
      parts: [{ part: "Body" }],
      formats: ["json"],
    });
    expect(unknown.files.map((file) => file.path)).toEqual([
      "clover-layout.json",
      "resource.json",
    ]);
  });

  it("writes only the formats asked for, and says which it did not know", () => {
    const answer = exported({
      resource: SERIES,
      viewer: {},
      formats: ["React", "web components", "pdf"],
    });
    expect(answer.files.map((file) => file.format)).toEqual([
      "react",
      "web-components",
    ]);
    expect(answer.notes).toEqual([
      expect.objectContaining({
        level: "note",
        at: "formats",
        says: expect.stringContaining("`pdf`"),
      }),
    ]);
    expect(
      exportLayout({ resource: SERIES, viewer: {}, formats: ["pdf"] }),
    ).toEqual({
      ok: false,
      issues: [expect.objectContaining({ level: "error", at: "formats" })],
    });
  });

  it("gives back what is wrong, and no files, for a layout that does not hold", () => {
    const answer = exportLayout({ parts: [{ part: "Nope" }] });
    expect(answer.ok).toBe(false);
    if (answer.ok) return;
    expect(answer.issues[0]).toMatchObject({
      level: "error",
      at: "parts[0].part",
    });
    expect("files" in answer).toBe(false);
  });
});

/**
 * A page made in a conversation, as one was on 2026-12-21 (ten of Hokusai's prints along
 * the Tōkaidō): a Manifest given as JSON, each Canvas with a sentence, a credit, a place
 * and an annotation, some 2,100 characters of it.
 */
function road(canvases: number) {
  const images = "https://images-understory.library.example.org/iiif/3/image";
  const works =
    "https://iiif-understory.library.example.org/published/presentation/manifest";
  const own = "https://example.org/tokaido-hokusai";
  return {
    title: "Down the Tōkaidō with Hokusai",
    resource: {
      "@context": [
        "http://iiif.io/api/extension/navplace/context.json",
        "http://iiif.io/api/presentation/3/context.json",
      ],
      id: `${own}/manifest.json`,
      type: "Manifest",
      label: { en: ["Down the Tōkaidō with Hokusai"] },
      summary: {
        en: ["Prints from Hokusai's Thirty-six Views, in a traveler's order."],
      },
      items: Array.from({ length: canvases }, (_, index) => {
        const work = `c563497b-5ff8-4c04-8e05-7ef14f77${String(index).padStart(4, "0")}`;
        const canvas = `${works}/${work}/canvas/0`;
        return {
          id: canvas,
          type: "Canvas",
          width: 3830,
          height: 2607,
          label: {
            en: ["Gotenyama, Shinagawa Along the Tōkaidō"],
            ja: ["東海道品川御殿山の不二"],
          },
          summary: {
            en: [
              "Three picnickers settle on a red cloth under the cherry trees, while others pass with fans in their hands & children on their mothers' backs.",
            ],
          },
          requiredStatement: {
            label: { en: ["Attribution"] },
            value: {
              en: ["The Metropolitan Museum of Art, Rogers Fund, 1922"],
            },
          },
          navPlace: {
            id: `${own}/place/${index}`,
            type: "FeatureCollection",
            features: [
              {
                id: `${own}/place/${index}/point`,
                type: "Feature",
                properties: { label: { en: ["Shinagawa, station 1"] } },
                geometry: { type: "Point", coordinates: [139.737, 35.6235] },
              },
            ],
          },
          items: [
            {
              id: `${own}/page/${index}`,
              type: "AnnotationPage",
              items: [
                {
                  id: `${own}/painting/${index}`,
                  type: "Annotation",
                  motivation: "painting",
                  target: canvas,
                  body: {
                    id: `${images}/${work}/0/full/max/0/default.jpg`,
                    type: "Image",
                    format: "image/jpeg",
                    width: 3830,
                    height: 2607,
                    service: [
                      {
                        id: `${images}/${work}/0`,
                        type: "ImageService3",
                        profile: "level2",
                      },
                    ],
                  },
                },
              ],
            },
          ],
          annotations: [
            {
              id: `${own}/people/${index}`,
              type: "AnnotationPage",
              label: { en: ["Who to look for"] },
              items: [
                {
                  id: `${own}/people/${index}/mark`,
                  type: "Annotation",
                  motivation: "commenting",
                  body: {
                    type: "TextualBody",
                    value: "The three picnickers on their red cloth",
                    format: "text/plain",
                    language: "en",
                  },
                  target: `${canvas}#xywh=712,2080,544,368`,
                },
              ],
            },
          ],
        };
      }),
    },
    parts: [
      { part: "Label", props: { as: "h2" } },
      { part: "Body" },
      { part: "Items", props: { layout: "pager" } },
      { part: "Summary", props: { of: "canvas" } },
      { part: "Map" },
    ],
  };
}

const paths = (answer: Exported & { ok: true }) =>
  answer.files.map((file) => file.path);

/** What a host is handed: the answer as text, and again as structured content. */
const handed = (answer: Exported) => JSON.stringify(answer).length * 2;

/*
 * The two files a page online needs, asked for by name, were refused for a page of ten
 * Canvases (2026-12-21): the resource was written three times, once with every quotation
 * mark as an entity and twice spread over lines, 113,075 characters for the 24,047 sent.
 */
describe("a resource given as JSON, in files that run long", () => {
  it("writes the page and its layout for a dozen Canvases, with room to spare", () => {
    const layout = road(12);
    const answer = exported({ ...layout, formats: ["html", "json"] });
    expect(paths(answer)).toEqual(["index.html", "clover-layout.json"]);
    // Each file is near the size of what was sent, but for the page's own rules, which are
    // as long for any resource; and both copies of the answer fit.
    const sent = JSON.stringify(layout).length;
    for (const { path, content } of answer.files)
      expect(
        content.replace(/<style>[\s\S]*<\/style>/, "").length,
        path,
      ).toBeLessThan(sent * 1.15);
    expect(handed(answer)).toBeLessThan(ANSWER_ROOM * 0.85);
    // The resource's own file is left out, and the answer says where it is.
    expect(answer.notes).toEqual([
      {
        level: "note",
        at: "formats",
        says: "Left out manifest.json, to keep the answer short enough to read: clover-layout.json holds the same JSON. To publish it, save it from there under that name, or ask for `json` alone.",
      },
    ]);
  });

  it("gives the resource's own file where json is asked for alone", () => {
    const answer = exported({ ...road(10), formats: ["json"] });
    expect(paths(answer)).toEqual(["clover-layout.json", "manifest.json"]);
    expect(JSON.parse(fileOf(answer, "manifest.json").content)).toEqual(
      road(10).resource,
    );
    expect(answer.notes).toEqual([]);
  });

  it("writes a long resource a Canvas a line, and the layout around it as ever", () => {
    const layout = road(10);
    const { content } = fileOf(
      exported({ ...layout, formats: ["html", "json"] }),
      "clover-layout.json",
    );
    const lines = content.split("\n");
    expect(
      lines.filter((line) => line.startsWith('      {"id":"https:')),
    ).toHaveLength(10);
    expect(lines).toContain('  "parts": [');
    expect(lines).toContain('      "part": "Body"');
    expect(JSON.parse(content)).toEqual(layout);
  });

  it("exports the same files from the layout's own, given back", () => {
    const formats = ["html", "json"];
    const answer = exported({ ...road(10), formats });
    const saved = JSON.parse(fileOf(answer, "clover-layout.json").content);
    expect(exportLayout({ ...saved, formats })).toEqual(answer);
  });

  it("holds the same resource in the page's markup", () => {
    const { content } = fileOf(
      exported({ ...road(10), formats: ["html"] }),
      "index.html",
    );
    const root = new DOMParser()
      .parseFromString(content, "text/html")
      .querySelector("clover-root")!;
    expect(JSON.parse(root.getAttribute("iiif-content")!)).toEqual(
      road(10).resource,
    );
    expect(content).not.toContain("&quot;");
  });

  it("leaves a short resource's files as easy to read as they were", () => {
    const layout = road(2);
    const answer = exported({ ...layout, formats: ["html", "json"] });
    expect(paths(answer)).toEqual([
      "index.html",
      "clover-layout.json",
      "manifest.json",
    ]);
    expect(fileOf(answer, "clover-layout.json").content).toBe(
      `${JSON.stringify(layout, null, 2)}\n`,
    );
    expect(fileOf(answer, "manifest.json").content).toBe(
      `${JSON.stringify(layout.resource, null, 2)}\n`,
    );
    expect(answer.notes).toEqual([]);
  });

  it("says each file's size, and what fits, where they are more than an answer holds", () => {
    const answer = exportLayout(road(12));
    if (answer.ok) throw new Error("It fits.");
    expect(answer.issues).toHaveLength(1);
    const [{ level, at, says }] = answer.issues;
    expect({ level, at }).toEqual({ level: "error", at: "formats" });
    expect(says).toMatch(
      /^These files would hold [\d,]+ characters, more than an answer holds \(96,000\)/,
    );
    for (const path of [
      "index.html",
      "clover-layout.json",
      "CloverLayout.jsx",
      "clover-layout.html",
      "clover-layout.mjs",
    ])
      expect(says).toMatch(
        new RegExp(`${path.replace(".", "\\.")} [\\d,]+[,)]`),
      );
    expect(says).toContain(
      "Each of these fits when asked for alone: html, json, react, web-components, js.",
    );
    // And each does.
    for (const format of ["html", "json", "react", "web-components", "js"])
      expect(exportLayout({ ...road(12), formats: [format] }).ok).toBe(true);
  });

  it("says it is the layout's own words, where they are what is long", () => {
    // A story told whole, of a resource given by its address: nothing to publish.
    const told = (passages: number) => ({
      title: "How the wave was made",
      resource: "https://example.org/great-wave/manifest.json",
      parts: [
        { part: "Label", props: { as: "h2" } },
        { part: "Body" },
        ...Array.from({ length: passages }, (_, index) => ({
          part: "Passage",
          props: { target: `#xywh=${index},0,100,100` },
          children: [
            {
              part: "Value",
              props: { value: "What happened there. ".repeat(50) },
            },
          ],
        })),
      ],
    });
    const some = exportLayout(told(25));
    if (some.ok) throw new Error("It fits.");
    const [{ says }] = some.issues;
    expect(says).toContain("as each writes out all the layout says (");
    expect(says).toContain(
      "`html` and `json` fit together, and are all a page online needs. Ask for those you need.",
    );
    expect(says).not.toMatch(/publish|given as JSON/i);
    expect(exportLayout({ ...told(25), formats: ["html", "json"] }).ok).toBe(
      true,
    );

    const none = exportLayout(told(120));
    if (none.ok) throw new Error("It fits.");
    expect(none.issues[0].says).toContain(
      "None fits alone. Give the layout fewer words, or tell it as two pages.",
    );
  });

  it("names only the formats that fit, and the way on where none does", () => {
    // React's and the module's code are laid out over lines, so they run out first.
    const some = exportLayout(road(35));
    if (some.ok) throw new Error("It fits.");
    expect(some.issues[0].says).toContain(
      "Each of these fits when asked for alone: html, json, web-components.",
    );
    for (const format of ["react", "js"])
      expect(exportLayout({ ...road(35), formats: [format] }).ok).toBe(false);

    const none = exportLayout({ ...road(60), formats: ["html", "json"] });
    if (none.ok) throw new Error("It fits.");
    expect(none.issues[0].says).toContain(
      "None fits alone. Publish the resource, and give its address in its place.",
    );
    expect(none.issues[0].says).not.toContain("alone:");
  });
});
