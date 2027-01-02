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
  aboutKept,
  exportLayout,
} from "./export";
import { CLOVER_OPENS } from "./read-resource";
import { STYLESHEET } from "./stylesheet";
import { type Issue, NO_WAY_ON, PDF_ON_PAGES, TITLE_NOTE } from "./layout";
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
    // The two that go online come first: the page, and the layout to bring it back.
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
      expect.objectContaining({ level: "note", at: "site" }),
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
    // The least to do first: a link is no file, and asks nothing of whoever sends it.
    expect(EXPORT_FORMATS).toEqual([
      "link",
      "html",
      "json",
      "react",
      "web-components",
      "css",
      "js",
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
    // Nothing to put right: a link to send now, and what to ask for to put it online.
    expect(answer.notes.map(({ at }) => at)).toEqual(["site"]);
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
        "        color-scheme: dark;\n        background: #111113;\n        color: #edeef0;\n      }",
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
      })
        .notes.filter(({ at }) => at !== "site")
        .map(({ says }: { says: string }) => says);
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
    // The first has no number, so another added later leaves its name as it was.
    expect(answer.files.map((file) => file.path)).toEqual([
      "manifest.json",
      "manifest-2.json",
      "clover-layout.json",
    ]);
    const saved = JSON.parse(fileOf(answer, "clover-layout.json").content);
    // The resource is the object it is, so the file reads as JSON.
    expect(saved.resources[0]).toEqual(MADE);
    expect(JSON.parse(fileOf(answer, "manifest-2.json").content).id).toBe(
      "https://example.org/other.json",
    );
    expect(fileOf(answer, "manifest.json").about).toMatch(/^The Manifest, /);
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
    expect(about).toContain("Attach it to a conversation to change this later");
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
      "annotations.json",
      "clover-layout.json",
    ]);
    // And one of no type that Clover opens is no file at all: the page opened on an error.
    expect(
      exportLayout({
        resource: { ...MADE, type: "<script>" },
        parts: [{ part: "Body" }],
        formats: ["json"],
      }),
    ).toEqual({
      ok: false,
      issues: [
        {
          level: "error",
          at: "resource",
          says: `The JSON given is not a IIIF resource Clover opens: ${CLOVER_OPENS}.`,
        },
      ],
    });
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
    expect(handed(answer)).toBeLessThan(ANSWER_ROOM * 0.86);
    // The resource's own file is left out, and the answer says where it is.
    expect(answer.notes).toEqual([
      expect.objectContaining({ level: "note", at: "site" }),
      {
        level: "note",
        at: "formats",
        says: "Left out manifest.json, to keep the answer short enough to read: clover-layout.json holds the same JSON. To publish it, save it from there under that name, or ask for `json` alone.",
      },
    ]);
  });

  it("gives the resource's own file where json is asked for alone", () => {
    const answer = exported({ ...road(10), formats: ["json"] });
    expect(paths(answer)).toEqual(["manifest.json", "clover-layout.json"]);
    expect(JSON.parse(fileOf(answer, "manifest.json").content)).toEqual(
      road(10).resource,
    );
    // It has annotations in it, which have no address until it does.
    expect(answer.notes).toEqual([expect.objectContaining({ at: "site" })]);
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
      "manifest.json",
      "clover-layout.json",
    ]);
    expect(fileOf(answer, "clover-layout.json").content).toBe(
      `${JSON.stringify(layout, null, 2)}\n`,
    );
    expect(fileOf(answer, "manifest.json").content).toBe(
      `${JSON.stringify(layout.resource, null, 2)}\n`,
    );
    expect(answer.notes).toEqual([expect.objectContaining({ at: "site" })]);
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
      "None fits alone. Publish the resource and give its address in its place.",
    );
    expect(none.issues[0].says).not.toContain("alone:");
  });

  /*
   * Each way of making it shorter was written in turn, and then each format by itself, over
   * a Manifest that no answer could hold: five times as long as it had taken (2027-01-01).
   */
  it("says so as soon, of one no answer could ever hold", () => {
    const long = road(500);
    expect(JSON.stringify(long).length).toBeGreaterThan(800_000);
    const from = performance.now();
    const answer = exportLayout(long);
    expect(performance.now() - from).toBeLessThan(3000);
    expect(!answer.ok && answer.issues[0].says).toMatch(
      /^These files would hold [\d,]{9,} characters, .* None fits alone\. Publish the resource /,
    );
  });
});

/** A film that is published, as its annotations must be on one to open by themselves. */
const REEL =
  "https://clover.iiif.library.northwestern.edu/mocks/rudolf-hess-nuremberg/manifest.json";
const REEL_CANVAS = `${REEL.replace("manifest.json", "canvas/1")}`;

/** What a conversation's own annotations are, before they have an address. */
const NOTED = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: "urn:clover-mcp:conversation",
  type: "AnnotationPage",
  label: { en: ["The film, a scene at a time"] },
  items: [1, 2].map((number) => ({
    id: `urn:clover-mcp:conversation:${number}`,
    type: "Annotation",
    motivation: "commenting",
    body: {
      type: "TextualBody",
      value: `Scene ${number} begins.`,
      format: "text/plain",
      language: "en",
    },
    target: `${REEL_CANVAS}#t=${number * 10},${number * 10 + 5}`,
  })),
};

/** A page for a film with annotations of a person's own beside it. */
const SHARED = {
  title: "The film, a scene at a time",
  resource: REEL,
  root: { annotations: NOTED, manifestId: REEL },
  parts: [
    { part: "Label", props: { as: "h2" } },
    { part: "Body" },
    { part: "Annotations" },
    { part: "RequiredStatement" },
  ],
};

const SITE = "nulib/a-film-by-scene";
const FOLDER = "https://nulib.github.io/a-film-by-scene/";

/** A file's JSON, read back. */
const jsonIn = (answer: Exported & { ok: true }, path: string) =>
  JSON.parse(fileOf(answer, path).content);

/*
 * Where they will be is known before they are there (Mat, 2026-12-31: "we should always
 * make sure the annotation share is available to them at whatever URI they will host. with
 * github, we would know this.").
 */
describe("files for a place online", () => {
  const answer = exported({ ...SHARED, site: SITE });

  it("gives the page, the annotations, and the layout alone, with how they go online first", () => {
    // A long answer is cut at its end, so what a person is told comes before the files.
    expect(Object.keys(answer)).toEqual(["ok", "online", "notes", "files"]);
    expect(answer.files.map(({ path }) => path)).toEqual([
      "index.html",
      "annotations.json",
      "clover-layout.json",
    ]);
    expect(answer.online?.addresses).toEqual({
      "index.html": FOLDER,
      "annotations.json": `${FOLDER}annotations.json`,
      "clover-layout.json": `${FOLDER}clover-layout.json`,
    });
    expect(answer.online?.open).toBeUndefined();
    expect(answer.online?.steps?.map((step) => step.do)).toEqual([
      "Save the files",
      "Keep your email address private",
      "Make your website on GitHub",
      "Upload the files",
      "Open your page",
      "Share the annotations",
    ]);
    const [, , , upload, , share] = answer.online!.steps!;
    expect(upload.says).toContain(
      "pick index.html, annotations.json, and clover-layout.json.",
    );
    expect(share.says).toContain(`${FOLDER}annotations.json`);
    expect(share.at).toBe(
      `https://clover.iiif.library.northwestern.edu/?iiif-content=${encodeURIComponent(`${FOLDER}annotations.json`)}`,
    );
  });

  it("says whose address it is, to ask before anything is put there", () => {
    const [first] = answer.notes;
    expect(first.at).toBe("site");
    expect(first.says).toContain(`written for ${FOLDER}`);
    expect(first.says).toContain("ask whether it is theirs");
    expect(first.says).toContain("only once they say yes");
    // A folder of somebody's web space, which no tool here writes to.
    const own = exported({
      ...SHARED,
      site: "https://people.example.edu/~ahalloran/film/",
    });
    expect(own.notes[0].says).not.toContain("GitHub");
  });

  it("gives the annotations the address they will have, each saying the Manifest it is in", () => {
    const page = jsonIn(answer, "annotations.json");
    expect(page.id).toBe(`${FOLDER}annotations.json`);
    expect(page.items.map(({ id }: { id: string }) => id)).toEqual([
      `${FOLDER}annotations.json#1`,
      `${FOLDER}annotations.json#2`,
    ]);
    expect(page.items[0].target).toEqual({
      type: "SpecificResource",
      source: {
        id: REEL_CANVAS,
        type: "Canvas",
        partOf: [{ id: REEL, type: "Manifest" }],
      },
      selector: { type: "FragmentSelector", value: "t=10,15" },
    });
    expect(fileOf(answer, "annotations.json").about).toBe(
      `The annotations, as IIIF. Once this file is online, anyone can read or cite them at ${FOLDER}annotations.json.`,
    );
    // Any viewer opens them, an assistant said, asked what to send a colleague: few do.
    const said = ({ notes }: Exported & { ok: true }) =>
      notes.filter(({ says }) =>
        says.startsWith(
          "Few viewers but Clover open annotations by themselves",
        ),
      );
    expect(said(answer)).toHaveLength(1);
    expect(said(exported(SHARED))).toEqual(said(answer));
    expect(said(exported({ ...SHARED, root: {}, site: SITE }))).toEqual([]);
    expect(said(exported({ ...SHARED, formats: ["css"] }))).toEqual([]);
  });

  it("works from its folder, and links to the annotations' own file for whoever opens it", () => {
    const page = fileOf(answer, "index.html").content;
    // It holds its own copy, so it opens as it is before it is online.
    expect(page).toContain("Scene 2 begins.");
    expect(page).toContain(
      '<a href="annotations.json">The film, a scene at a time, as IIIF data</a>',
    );
    expect(exported(SHARED).files[0].content).not.toContain(
      'href="annotations.json"',
    );
  });

  it("marks a link's words in their own language, and keeps the Document template's in the window", () => {
    const page = fileOf(
      exported({
        title: "Der Film, Szene für Szene",
        resource: REEL,
        viewer: {
          template: "Document",
          props: {
            annotations: {
              ...NOTED,
              label: { de: ["Der Film & seine Szenen"] },
            },
          },
        },
        site: SITE,
      }),
      "index.html",
    ).content;
    // WCAG 3.1.2: a page in English says what of it is not.
    expect(page).toContain(
      '<a href="annotations.json"><span lang="de">Der Film &amp; seine Szenen</span>, as IIIF data</a>',
    );
    expect(page).toContain(
      "--clover-template-document-height: calc(100dvh - 2.618rem);",
    );
  });

  it("titles the link by an older list's label, as Presentation 2 writes one", () => {
    const list = (label: unknown) =>
      fileOf(
        exported({
          ...SHARED,
          root: {
            annotations: {
              "@context": "http://iiif.io/api/presentation/2/context.json",
              "@id": "https://example.org/list/1",
              "@type": "sc:AnnotationList",
              label,
              resources: [
                {
                  "@id": "https://example.org/list/1/1",
                  "@type": "oa:Annotation",
                  motivation: "oa:commenting",
                  resource: { "@type": "dctypes:Text", chars: "The dock." },
                  on: `${REEL_CANVAS}#t=10,15`,
                },
              ],
            },
          },
          site: SITE,
        }),
        "index.html",
      ).content;
    expect(list({ "@value": "La película", "@language": "es" })).toContain(
      '<a href="annotations.json"><span lang="es">La película</span>, as IIIF data</a>',
    );
    // The first of several, and words in no language it says.
    expect(
      list([
        { "@value": "The film", "@language": "en" },
        { "@value": "Der Film", "@language": "de" },
      ]),
    ).toContain('<a href="annotations.json">The film, as IIIF data</a>');
    expect(list("The film")).toContain(
      '<a href="annotations.json">The film, as IIIF data</a>',
    );
  });

  it("gives the same answer from the layout's own file, brought back", () => {
    const kept = jsonIn(answer, "clover-layout.json");
    expect(kept.site).toBe(SITE);
    expect(kept.title).toBe(SHARED.title);
    expect(kept.root.annotations.id).toBe(`${FOLDER}annotations.json`);
    // But for what is said where they had no number there before.
    expect(exported(kept)).toEqual({
      ...answer,
      notes: answer.notes.filter(({ at }) => at !== "numbered"),
    });
  });

  it("says where annotations are numbered anew, as someone may have cited one that is online", () => {
    const said = (given: object) =>
      exported({ ...SHARED, site: SITE, ...given })
        .notes.filter(({ at }) => at === "numbered")
        .map(({ says }) => says);
    const NEW = [
      "The annotations in annotations.json are numbered anew. If they are online there already, someone may have cited one by its number: make this call again with the JSON of the clover-layout.json from before, changed, or as you made it, with the `id` each has there, and none on one you add, so that each keeps its number.",
    ];
    expect(said({})).toEqual(NEW);
    // Where one is given with the number it has there, those beside it are new ones, and
    // what is said is of that one's file: the answer's other words on it are below.
    const [first, second] = NOTED.items;
    const withIds = (...ids: string[]) => ({
      root: {
        ...SHARED.root,
        annotations: {
          ...NOTED,
          items: [first, second].map((each, index) => ({
            ...each,
            id: ids[index],
          })),
        },
      },
    });
    expect(
      said(withIds(`${FOLDER}annotations.json#3`, "urn:clover-mcp:x:2")),
    ).toEqual([
      expect.stringMatching(
        /^annotations\.json holds these annotations alone, without #1 and #2, /,
      ),
    ]);
    // One published somewhere else has a number of its own there, and none here.
    expect(said(withIds("https://iiif.harbor.org/a/1", "urn:x:2"))).toEqual(
      NEW,
    );
    expect(
      said(
        withIds("https://iiif.harbor.org/a/1", "https://iiif.harbor.org/a/2"),
      ),
    ).toEqual([]);
    // Nor where there are none, nor no place for them to be.
    expect(said({ root: {} })).toEqual([]);
    expect(said({ site: undefined })).toEqual([]);
  });

  /*
   * Where the layout keeps count, and each was written again with no `id`, or one that is
   * new was given back alone, every one cited by the number it had would lead to nothing. It
   * was said, as of a first export, and then of three there had never been (2027-01-01).
   */
  it("writes nothing over annotations that are online with others that have no number there", () => {
    const AT = `${FOLDER}annotations.json`;
    const NEXT = `${FOLDER}annotations-2.json`;
    const withThese = (more: object) =>
      exportLayout({ ...SHARED, site: SITE, ...more });
    const refused = (few: string, first: number, next: string) => ({
      ok: false,
      issues: expect.arrayContaining([
        {
          level: "error",
          at: "annotations",
          says: `annotations.json has ${few} already, as this layout's \`numbered\` says, and none of these says that it is one of them, so each would be gone. Give those, changed or not, each with its \`id\` (\`${AT}#${first}\`), and leave it out of one you add. For others in their place, give their page an \`id\` of its own, \`${next}\`, and those stay online as they are.`,
        },
      ]),
    });
    expect(withThese({ numbered: { [AT]: 2 } })).toEqual(
      refused("#1 and #2", 1, NEXT),
    );
    // Only of those that are not known to be gone already, and a name that no file has had.
    expect(
      withThese({
        numbered: { [AT]: { last: 3, without: [1] }, [NEXT]: 1 },
      }),
    ).toEqual(refused("#2 and #3", 2, `${FOLDER}annotations-3.json`));
    // Done, either way, it holds: each by its number, or others in a file beside it.
    const pageWith = (page: object) => ({
      root: { ...SHARED.root, annotations: { ...NOTED, ...page } },
      numbered: { [AT]: 2 },
    });
    const ids = (answer: unknown, path: string) =>
      jsonIn(answer as any, path).items.map(({ id }: any) =>
        String(id).replace(FOLDER, ""),
      );
    const [first, second] = NOTED.items;
    const again = withThese(
      pageWith({
        items: [
          { ...first, id: `${AT}#1` },
          { ...second, id: `${AT}#2` },
          { ...first, id: undefined },
        ],
      }),
    );
    expect(ids(again, "annotations.json")).toEqual(
      [1, 2, 3].map((at) => `annotations.json#${at}`),
    );
    const others: any = withThese(pageWith({ id: NEXT }));
    expect(ids(others, "annotations-2.json")).toEqual(
      [1, 2].map((at) => `annotations-2.json#${at}`),
    );
    // And the first is off the page, which is said of it, once.
    const off = (answer: any) =>
      answer.notes
        .map(({ says }: any) => says)
        .filter((says: string) => /on this page no more/.test(says));
    expect(off(others)).toEqual([
      "annotations.json is on this page no more, and stays online as it was, as an export takes nothing down. Unless the user means that, give its JSON, or its address, again where the layout had it.",
    ]);
    expect(off(exported(jsonIn(others, "clover-layout.json")))).toEqual([]);
  });

  /*
   * A layout written out again without its longest part lost a person all they had made, on
   * a page that said nothing of it (2027-01-01).
   */
  it("says once which files of annotations the page has gone without", () => {
    const AT = `${FOLDER}annotations.json`;
    const off = (numbered: unknown, root: object) => {
      const answer = exported({ ...SHARED, site: SITE, numbered, root });
      return {
        said: answer.notes.flatMap(({ at, says }) =>
          at === "annotations" ? says : [],
        ),
        numbered: jsonIn(answer, "clover-layout.json").numbered,
      };
    };
    const second = `${FOLDER}annotations-2.json`;
    const gone = (last: number) => ({ last, off: true });
    expect(off({ [AT]: 3 }, {})).toEqual({
      said: [expect.stringMatching(/^annotations\.json is on this page no/)],
      numbered: { [AT]: gone(3) },
    });
    expect(off({ [AT]: 3, [second]: 1 }, {})).toEqual({
      said: [
        "annotations.json and annotations-2.json are on this page no more, and stay online as they were, as an export takes nothing down. Unless the user means that, give their JSON, or their addresses, again where the layout had them.",
      ],
      numbered: { [AT]: gone(3), [second]: gone(1) },
    });
    // One it had in another place is named by where it is, and its JSON goes with the page.
    const WAVES = "https://nulib.github.io/waves/annotations.json";
    expect(off({ [WAVES]: 3 }, {})).toEqual({
      said: [
        `${WAVES} is on this page no more, and stays online as it was, as an export takes nothing down. Unless the user means that, give its JSON again where the layout had it.`,
      ],
      numbered: { [WAVES]: { last: 3, away: true } },
    });
    expect(off({ [AT]: 3, [WAVES]: 3 }, {}).said).toHaveLength(2);
    // Not of one it reads there, or that was said.
    for (const [numbered, root] of [
      [{ [AT]: 3 }, { annotations: AT }],
      [{ [AT]: gone(3) }, {}],
      [{ [WAVES]: gone(3) }, {}],
      [{ [WAVES]: { last: 3, away: true } }, {}],
    ] as const)
      expect(off(numbered, root)).toEqual({ said: [], numbered });
  });

  /*
   * A page that goes to another place with no `id` on its annotations is refused as one is
   * that stays, and was told to give each the address it was to have there, which it never
   * had: they no longer said where they had been cited (2027-01-01).
   */
  it("names each annotation of a page that moves by the address its layout has", () => {
    const AT = "https://nulib.github.io/boats/annotations.json";
    const pageWith = (ids: boolean) => ({
      ...SHARED,
      site: SITE,
      root: {
        ...SHARED.root,
        annotations: {
          ...NOTED,
          id: AT,
          items: NOTED.items.map((each, at) => ({
            ...each,
            id: ids ? `${AT}#${at + 1}` : undefined,
          })),
        },
      },
      numbered: { [AT]: 2 },
    });
    const answer: any = exportLayout(pageWith(false));
    expect([answer.ok, answer.issues[0].at]).toEqual([false, "annotations"]);
    expect(answer.issues[0].says).toContain(
      `each with its \`id\` (\`${AT}#1\`), and leave it out of one you add`,
    );
    expect(
      jsonIn(exported(pageWith(true)), "annotations.json").items.map(
        ({ id, via }: any) => [id, via],
      ),
    ).toEqual(
      [1, 2].map((at) => [`${FOLDER}annotations.json#${at}`, `${AT}#${at}`]),
    );
  });

  /*
   * With the third taken out, an assistant wrote the next one's `id` itself, and what had
   * been cited as one annotation was another, with no word said (2027-01-01).
   */
  it("says which number is there again, in case it is another's now", () => {
    const AT = `${FOLDER}annotations.json`;
    const [first] = NOTED.items;
    const said = (numbered: unknown) =>
      exported({
        ...SHARED,
        site: SITE,
        root: {
          ...SHARED.root,
          annotations: {
            ...NOTED,
            items: [1, 2].map((each) => ({ ...first, id: `${AT}#${each}` })),
          },
        },
        numbered,
      }).notes.flatMap(({ at, says }) => (at === "numbered" ? says : []));
    expect(said({ [AT]: { last: 2, without: [2] } })).toEqual([
      "annotations.json has #2 again, which it was without. A number is for the annotation that had it before, as someone may have cited it: if one is new, make this call again with its `id` left out, and it takes the next.",
    ]);
    expect(said({ [AT]: 2 })).toEqual([]);
  });

  /*
   * One of 150 put right beside their file's address: the page showed that one alone, and
   * the answer said that it still read them all (2027-01-01).
   */
  it("refuses an annotation beside the address of the file it is in", () => {
    const AT = `${FOLDER}annotations.json`;
    const one = { ...NOTED.items[0], id: `${AT}#4` };
    const beside = { ...NOTED, id: undefined, items: [one] };
    const says = `This layout reads ${AT} there, and has some of its annotations beside it too. To change one, give the layout that file's JSON in place of its address, and change it there.`;
    const issues = expect.arrayContaining([
      { level: "error", at: "annotations", says },
    ]);
    for (const more of [
      { root: { annotations: [AT, beside] }, numbered: { [AT]: 150 } },
      { root: { annotations: [beside, { id: AT, type: "AnnotationPage" }] } },
      { resource: AT, root: { annotations: beside } },
    ])
      expect(exportLayout({ ...SHARED, site: SITE, ...more })).toEqual({
        ok: false,
        issues,
      });
    // A reply to one there is another annotation; a work's own may say so of theirs; and one
    // of a colleague's may be in a person's own set, beside all of theirs.
    const THEIRS = "https://jane.github.io/wave/annotations.json";
    for (const more of [
      {
        root: {
          annotations: [
            THEIRS,
            { ...beside, items: [{ ...one, id: `${THEIRS}#4` }] },
          ],
        },
      },
      {
        root: {
          annotations: [
            AT,
            {
              ...beside,
              items: [
                { ...one, id: "a", motivation: "replying", target: one.id },
              ],
            },
          ],
        },
      },
      {
        resource: "https://iiif.harbor-museum.org/boats/manifest.json",
        root: {
          annotations: {
            ...beside,
            items: [
              {
                ...one,
                id: "https://iiif.harbor-museum.org/boats/manifest.json#a",
              },
            ],
          },
        },
      },
    ])
      expect(exportLayout({ ...SHARED, site: SITE, ...more }).ok).toBe(true);
  });

  /*
   * The last taken out of an annotations.json, and one added: the new one took its number,
   * which someone may have cited, and the answer said that no number would (2026-12-31).
   * And one corrected by its `id` alone was written as the whole of the file, over all
   * those online, with no word said (2027-01-01).
   */
  it("says what a file of some that are online takes the place of, and what it can't know", () => {
    const AT = `${FOLDER}annotations.json`;
    const [first] = NOTED.items;
    const withThese = (numbers: readonly number[], more: object = {}) => {
      const { files, notes } = exported({
        ...SHARED,
        site: SITE,
        root: {
          ...SHARED.root,
          annotations: {
            ...NOTED,
            items: [
              ...numbers.map((each) => ({ ...first, id: `${AT}#${each}` })),
              { ...first, id: "new" },
            ],
          },
        },
        ...more,
      });
      const { items } = JSON.parse(
        files.find(({ path }) => path === "annotations.json")!.content,
      );
      return {
        last: items.at(-1).id,
        said: notes.flatMap(({ at, says }) => (at === "numbered" ? says : [])),
      };
    };
    const words = (without: string, last: number) =>
      `annotations.json holds these annotations alone${without}, and takes the place of the one online: any other that is there will be gone. Unless the user means to take them out, make this call again as you made it, with those too, each with its \`id\`. Nothing here says which number was the last given there either: if one taken out had a higher than #${last}, the next one made takes it, though someone may have cited it. The clover-layout.json from before has it: if there is one, give this tool its JSON, changed.`;
    expect(withThese([1, 2])).toEqual({
      last: `${AT}#3`,
      said: [words("", 2)],
    });
    expect(withThese([2]).said).toEqual([words(", without #1", 2)]);
    expect(withThese([40]).said).toEqual([words(", without #1 to #39", 40)]);
    // Of many runs of them, the first three, and how many more numbers.
    expect(withThese([2, 4, 6, 20]).said).toEqual([
      words(", without #1, #3, #5, and #7 to #19", 20),
    ]);
    const tens = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((each) => each * 10);
    expect(withThese(tens).said).toEqual([
      words(", without #1 to #9, #11 to #19, #21 to #29, and 54 more", 90),
    ]);
    // Which is what that file is for.
    expect(withThese([1, 2, 3], { numbered: { [AT]: 3 } })).toEqual({
      last: `${AT}#4`,
      said: [],
    });
  });

  /*
   * One put right by its `id`, and given alone in the layout that had it, went online in
   * the place of them all. It was said only of a layout that had lost its numbers, and an
   * assistant that kept them, as it is told to, had no word of it (2027-01-01).
   */
  it("says what annotations.json is without, once, in a layout that has its numbers", () => {
    const AT = `${FOLDER}annotations.json`;
    const [first] = NOTED.items;
    const three = [1, 2, 3].map((each) => ({ ...first, id: `${AT}#${each}` }));
    const withThese = (items: object[], numbered: unknown) => {
      const answer = exported({
        ...SHARED,
        site: SITE,
        root: { ...SHARED.root, annotations: { ...NOTED, items } },
        numbered,
      });
      return {
        layout: jsonIn(answer, "clover-layout.json"),
        said: answer.notes.flatMap(({ at, says }) =>
          at === "numbered" ? says : [],
        ),
      };
    };
    const all = { [AT]: 3 };
    expect(withThese(three, all).said).toEqual([]);
    const one = withThese([three[1]], all);
    expect(one.said).toEqual([
      "annotations.json is without #1 and #3 now: where it is online already, this takes its place, and nothing will be at those numbers. Unless the user means to take them out, give them too, each with its `id` there (`https://nulib.github.io/a-film-by-scene/annotations.json#1`).",
    ]);
    expect(withThese(three.slice(0, 2), all).said).toEqual([
      "annotations.json is without #3 now: where it is online already, this takes its place, and nothing will be at that number. Unless the user means to take it out, give it too, with its `id` there (`https://nulib.github.io/a-film-by-scene/annotations.json#3`).",
    ]);
    // Taken out, it is not said again, as the layout keeps it, and takes it back so.
    expect(one.layout.numbered).toEqual({
      [AT]: { last: 3, without: [1, 3] },
    });
    expect(exported(one.layout).notes.map(({ at }) => at)).not.toContain(
      "numbered",
    );
  });

  /*
   * Somebody else's annotations, given whole, were a file of the person's own with no word
   * of whose they were, and what they added after was put in it (2027-01-01).
   */
  it("says a copy is one, where it is from, and how it may be theirs", () => {
    const THEIRS = "https://jane-doe.github.io/boats/annotations.json";
    const [first] = NOTED.items;
    const page = {
      ...NOTED,
      id: THEIRS,
      items: [{ ...first, id: `${THEIRS}#1` }],
    };
    const answer = exported({
      ...SHARED,
      site: SITE,
      root: { ...SHARED.root, annotations: page },
    });
    const said = ({ notes }: { notes: Issue[] }) =>
      notes.flatMap(({ at, says }) => (at === "annotations" ? says : []));
    expect(said(answer)).toEqual([
      `annotations.json is a copy of the annotations at ${THEIRS}, and says so (\`via\`): ask the user whether they may publish it. What they add goes in a set of their own. If that address was theirs, give this tool the clover-layout.json from there with this \`site\`, or take \`via\` off the page in this one, and it is theirs to add to.`,
    ]);
    expect(jsonIn(answer, "annotations.json")).toMatchObject({
      id: `${FOLDER}annotations.json`,
      via: THEIRS,
      items: [{ id: `${FOLDER}annotations.json#1`, via: `${THEIRS}#1` }],
    });
    // Once, as the file says it from then on.
    expect(said(exported(jsonIn(answer, "clover-layout.json")))).toEqual([]);
    // And with no place for it to go, it is only named where it is.
    expect(
      said(
        exported({ ...SHARED, root: { ...SHARED.root, annotations: page } }),
      ),
    ).toEqual([]);
  });

  it("gives the annotations by themselves where json is asked for alone", () => {
    const alone = exported({ ...SHARED, site: SITE, formats: ["json"] });
    expect(alone.files.map(({ path }) => path)).toEqual([
      "annotations.json",
      "clover-layout.json",
    ]);
    expect(alone.online?.addresses).toEqual({
      "annotations.json": `${FOLDER}annotations.json`,
      "clover-layout.json": `${FOLDER}clover-layout.json`,
    });
    expect(alone.online?.steps?.map((step) => step.do)).toEqual([
      "Save the files",
      "Keep your email address private",
      "Make your website on GitHub",
      "Upload the files",
      "Share the annotations",
    ]);
  });

  it("has code read the annotations at their address, and says to put them there first", () => {
    const code = exported({ ...SHARED, site: SITE, formats: ["react"] });
    const component = fileOf(code, "CloverLayout.jsx");
    expect(component.content).toContain(`"${FOLDER}annotations.json"`);
    expect(component.content).not.toContain("Scene 2 begins.");
    expect(component.about).toContain(
      "It reads annotations.json from its address, so put that online first.",
    );
    /*
     * The layout's own comes with them, asked for or not, as it has the last number given:
     * with none, the next one added took a number that had been cited (2027-01-01).
     */
    expect(code.files.map(({ path }) => path)).toEqual([
      "annotations.json",
      "clover-layout.json",
      "CloverLayout.jsx",
      "clover-layout.css",
    ]);
    expect(jsonIn(code, "clover-layout.json").numbered).toEqual({
      [`${FOLDER}annotations.json`]: 2,
    });
    expect(code.notes.map(({ says }) => says).join(" ")).toContain(
      "change the JSON of this clover-layout.json",
    );
    for (const none of [
      { ...SHARED, formats: ["react"] },
      { ...SHARED, site: SITE, formats: ["css"] },
      { ...SHARED, root: {}, site: SITE, formats: ["react"] },
    ])
      expect(exported(none).files.map(({ path }) => path)).not.toContain(
        "clover-layout.json",
      );
    // Theirs still, in a file of its own.
    expect(jsonIn(code, "annotations.json").items).toHaveLength(2);
    // On a server of their own, their app needs it to answer other addresses.
    const own = exported({
      ...SHARED,
      site: "https://library.example.edu/film/",
      formats: ["react"],
    });
    expect(
      own.online!.steps!.find(({ do: does }) => /^Let other/.test(does))!.says,
    ).toContain("So can an app of your own at any other address");
  });

  it("says that code alone goes nowhere there, where nothing of theirs is published", () => {
    const code = exported({
      title: SHARED.title,
      resource: REEL,
      parts: SHARED.parts,
      site: SITE,
      formats: ["react"],
    });
    expect(code.online).toBeUndefined();
    expect(code.notes[0]).toEqual({
      level: "note",
      at: "site",
      says: "None of these files goes at `site`: the code goes in the user's own project. `html` and `json` are what go online there.",
    });
    expect(code.notes.map(({ says }) => says).join(" ")).not.toMatch(
      /online\.steps|ask whether it is theirs/,
    );
  });

  it("gives each set of annotations an address, and a Manifest given whole one too", () => {
    const two = exported({
      ...SHARED,
      root: {
        manifestId: REEL,
        annotations: [
          NOTED,
          {
            ...NOTED,
            id: "urn:clover-mcp:conversation-2",
            label: { en: ["Its music"] },
          },
        ],
      },
      site: SITE,
    });
    expect(Object.keys(two.online!.addresses!)).toEqual([
      "index.html",
      "annotations.json",
      "annotations-2.json",
      "clover-layout.json",
    ]);
    expect(two.online!.steps!.at(-1)!.says).toContain(
      `Their own addresses are ${FOLDER}annotations.json and ${FOLDER}annotations-2.json`,
    );
    const made = exported({
      title: "From the sea to the summit",
      resource: JSON.stringify(MADE),
      viewer: { template: "Default" },
      site: SITE,
    });
    expect(jsonIn(made, "manifest.json").id).toBe(`${FOLDER}manifest.json`);
    expect(made.notes[0].says).toContain(
      "ask whether the whole Manifest may be public",
    );
  });

  /** A set of annotations as long as a person's, a paragraph each. */
  const set = (count: number, { id = NOTED.id, from = 0 } = {}) => ({
    ...NOTED,
    id,
    items: Array.from({ length: count }, (_, index) => ({
      ...NOTED.items[0],
      id: `${id}:${from + index + 1}`,
      body: {
        ...NOTED.items[0].body,
        value: `Scene ${index + 1}: ${"what is said and done in it, ".repeat(14)}`,
      },
    })),
  });
  const noted = (annotations: object, more: object = {}) => ({
    ...SHARED,
    root: { manifestId: REEL, annotations },
    ...more,
  });

  /*
   * The page is opened from a person's own computer first, to look it over: from 17
   * annotations it read them online, where they were not yet, and said only that there was
   * an error (2026-12-31).
   */
  it("keeps the page's own copy for longer than the layout file's, so it opens before it is online", () => {
    const answer = exported(noted(set(30), { site: SITE }));
    expect(fileOf(answer, "index.html").content).toContain("Scene 30: what");
    expect(fileOf(answer, "index.html").about).toContain(
      "which needs no other file",
    );
    expect(jsonIn(answer, "clover-layout.json").root.annotations).toBe(
      `${FOLDER}annotations.json`,
    );
    expect(answer.notes.at(-1)?.says).toBe(
      "To keep the answer short enough to read, clover-layout.json reads annotations.json from its address, and holds no copy. To change the page later, bring that file back with it.",
    );
    // The person sees no note, only what each file is.
    expect(fileOf(answer, "clover-layout.json").about).toMatch(
      /^The layout itself, which reads annotations\.json from its address\. Attach both to a conversation to change this later:/,
    );
    expect(
      fileOf(exported(noted(set(3), { site: SITE })), "clover-layout.json")
        .about,
    ).toMatch(/^The layout itself\. Attach it to a conversation/);
  });

  it("reads there what is too long to hold twice, and says to bring it back too", () => {
    const answer = exported(noted(set(80), { site: SITE }));
    expect(jsonIn(answer, "annotations.json").items).toHaveLength(80);
    expect(fileOf(answer, "index.html").content).not.toContain("Scene 80");
    // What a person sees who opens it before then, said in the page's words.
    expect(fileOf(answer, "index.html").about).toMatch(
      /^A page, which reads annotations\.json from its address\. Put both online: until that is there, the page opens without its annotations, and says nothing of them\. It loads Clover/,
    );
    const kept = jsonIn(answer, "clover-layout.json");
    expect(kept.root.annotations).toBe(`${FOLDER}annotations.json`);
    expect(answer.notes.at(-1)?.says).toBe(
      "To keep the answer short enough to read, index.html and clover-layout.json read annotations.json from its address, and hold no copy. Until that is online, the page opens without its annotations, and says nothing of them. To change the page later, bring that file back with clover-layout.json.",
    );
    // Clover says so where it is what the page shows that is not there.
    const alone = exported({
      ...SHARED,
      resource: set(80),
      root: {},
      site: SITE,
    });
    expect(fileOf(alone, "index.html").about).toContain(
      'Put both online: until that is there, the page says "Error loading resource."',
    );
    expect(alone.notes.at(-1)?.says).toContain(
      'Until that is online, the page says "Error loading resource."',
    );
    // And of the page asked for alone, as the layout's own comes with it.
    expect(
      exported(noted(set(80), { site: SITE, formats: ["html"] })).notes.at(-1)
        ?.says,
    ).toMatch(
      /^To keep .*, index\.html and clover-layout\.json read .*, and hold no copy\. Until that/,
    );
    // Brought back without them, the page is still right, and nothing there is replaced.
    const again = exported(kept);
    expect(again.files.map(({ path }) => path)).toEqual([
      "index.html",
      "clover-layout.json",
    ]);
    expect(again.notes.at(-1)?.says).toBe(
      `This layout reads ${FOLDER}annotations.json, and holds no copy, so none is among these files: leave that online. To change what it says, give the file itself in its address's place.`,
    );
    // They are still the page's to link to, and the person's to share: exported so, both
    // went, and uploading it took the link off the page that was there (2026-12-31).
    const page = fileOf(again, "index.html");
    expect(page.about).toMatch(
      /^A page, which reads annotations\.json from its address\. Open it in a browser, or put it online, where that file is\. It loads Clover/,
    );
    expect(page.content).toContain(
      '<a href="annotations.json">These annotations, as IIIF data</a>',
    );
    expect(again.online?.steps?.at(-1)).toEqual(answer.online?.steps?.at(-1));
  });

  /*
   * A name one letter off, put right in that file: the page went to its new address and
   * went on reading a stranger's, its annotations nowhere, and no word said so (2026-12-31).
   */
  it("refuses another place for annotations it only names, and says how to take them there", () => {
    const answer = exported(noted(set(80), { site: SITE }));
    const kept = jsonIn(answer, "clover-layout.json");
    const OLD = `${FOLDER}annotations.json`;
    expect(kept.numbered).toEqual({ [OLD]: 80 });
    const NEW = "nulib/the-stewart-sisters-again";
    const moved = (more: object = {}) =>
      exportLayout({ ...kept, site: NEW, ...more });
    const refused = moved();
    if (refused.ok) throw new Error("They were left where they were.");
    expect(refused.issues[0]).toEqual({
      level: "error",
      at: "annotations",
      says: `This layout only names its annotations, at ${OLD}, where it was for before: a page at another \`site\` would have none of its own. Give the layout that file's JSON in place of its address, and they go with it. To have it read them there, take its address out of \`numbered\`.`,
    });
    // Where the set is what the layout shows, too.
    expect(moved({ root: {}, resource: OLD }).ok).toBe(false);
    // Each as it says: the file's JSON, which then goes with the page under its own name...
    const taken = moved({
      root: {
        ...kept.root,
        annotations: jsonIn(answer, "annotations.json"),
      },
    });
    if (!taken.ok) throw new Error(taken.issues[0].says);
    const [first] = jsonIn(taken, "annotations.json").items;
    expect(first.id).toBe(
      "https://nulib.github.io/the-stewart-sisters-again/annotations.json#1",
    );
    // ...or read where they are, as a second page of theirs may.
    const there = moved({ numbered: undefined });
    if (!there.ok) throw new Error(there.issues[0].says);
    expect(there.files.map(({ path }) => path)).toEqual([
      "index.html",
      "clover-layout.json",
    ]);
  });

  /*
   * With no place yet nothing can be read there, so a file that says what the others do is
   * left out, and how to have it said. A page alone was refused for the file beside it.
   */
  it("leaves out their own file where the rest hold the same, and says how to have it", () => {
    const names = ({ files }: Exported & { ok: true }) =>
      files.map(({ path }) => path);
    const page = exported(noted(set(80), { formats: ["html"] }));
    expect(names(page)).toEqual(["index.html"]);
    expect(page.notes.map(({ says }) => says)).toContain(
      "Left out annotations.json, to keep the answer short enough to read: index.html holds the same. For a file of its own, give `site`, where it will all be online.",
    );
    const both = exported(noted(set(50), { formats: ["html", "json"] }));
    expect(names(both)).toEqual(["index.html", "clover-layout.json"]);
    expect(both.notes.map(({ says }) => says)).toContain(
      "Left out annotations.json, to keep the answer short enough to read: clover-layout.json holds the same JSON. To publish it, save it from there under that name.",
    );
    // Asked for so, it does come.
    const some = exported(noted(set(30), { formats: ["html", "react"] }));
    expect(some.notes.map(({ says }) => says)).toContain(
      "Left out annotations.json, to keep the answer short enough to read: index.html and CloverLayout.jsx hold the same. For a file of its own, ask for `json` alone.",
    );
    expect(names(exported(noted(set(30), { formats: ["json"] })))).toContain(
      "annotations.json",
    );
  });

  it("says how annotations fit, and to make two sets of them where they do not", () => {
    const says = (layout: object) => {
      const answer = exportLayout(layout);
      if (answer.ok) throw new Error("It fits.");
      expect(answer.issues).toHaveLength(1);
      return answer.issues[0].says;
    };
    const every = says(noted(set(60)));
    expect(every).toContain("as each writes out the annotations given as JSON");
    expect(every).toMatch(
      /Each of these fits when asked for alone: html, json,.* Ask for one at a time\. To put it all online, give `site`: each file then reads the annotations there, and only their own holds them\.$/,
    );
    expect(
      exported(noted(set(60), { formats: ["html", "json"], site: SITE })).ok,
    ).toBe(true);
    // More of them than one file here holds, wherever it goes.
    for (const more of [{ site: SITE }, { formats: ["html", "json"] }])
      expect(says(noted(set(160), more))).toMatch(
        /None fits alone\. Make two sets of the annotations\. With `site`, export the first alone, as `json`\. Then put that file's address in its place, with the second set beside it, and export again\.$/,
      );
  });

  /*
   * Each set exported by itself, as it was said to be done, was one file at one address,
   * where the second took the first's place and every number in it (2026-12-31).
   */
  it("says to go on from its own file, which keeps what an earlier layout has not", () => {
    const [first] = exported(noted(set(3), { site: SITE })).notes;
    expect(first.says).toMatch(
      /To change it later, in this conversation too, change the JSON of this clover-layout\.json, and give this tool all of it, not an earlier `layout`: it keeps the address, and each annotation's number, which someone may have cited\.$/,
    );
    // Where that file is among them, as it is not for a page asked for alone with none.
    const [alone] = exported({
      ...SHARED,
      root: {},
      site: SITE,
      formats: ["html"],
    }).notes;
    expect(alone.says).toMatch(/^These files are written for/);
    expect(alone.says).not.toContain("To change it later");
  });

  it("keeps two sets of them apart, made as it says to", () => {
    const { items, ...page } = set(160);
    const first = exported(
      noted(
        { ...page, items: items.slice(0, 80) },
        { site: SITE, formats: ["json"] },
      ),
    );
    const address = first.online?.addresses?.["annotations.json"];
    expect(address).toBe(`${FOLDER}annotations.json`);
    const both = exported(
      noted([address, { ...page, items: items.slice(80) }], { site: SITE }),
    );
    expect(both.files.map(({ path }) => path)).toEqual([
      "index.html",
      "annotations-2.json",
      "clover-layout.json",
    ]);
    const second = jsonIn(both, "annotations-2.json");
    expect(second.id).toBe(`${FOLDER}annotations-2.json`);
    expect(second.items).toHaveLength(80);
    const theirs = [address, second.id];
    const [, given] = /annotations='([^']+)'/.exec(
      fileOf(both, "index.html").content,
    )!;
    expect(
      (JSON.parse(given) as (string | { id: string })[]).map((each) =>
        typeof each === "string" ? each : each.id,
      ),
    ).toEqual(theirs);
    // Both are linked from the page, and are the person's to share.
    for (const path of ["annotations.json", "annotations-2.json"])
      expect(fileOf(both, "index.html").content).toContain(
        `<a href="${path}">`,
      );
    expect(both.online?.steps?.at(-1)?.says).toContain(theirs.join(" and "));
  });

  /*
   * Sixty were online and twelve more were added: told to halve them, an assistant took
   * twenty out of the file they had been cited in, and was then refused the address it had
   * been told to give (2027-01-01).
   */
  it("says to leave a long set that is online where it is, with what is added beside it", () => {
    const first = exported(noted(set(80), { site: SITE, formats: ["json"] }));
    const layout = jsonIn(first, "clover-layout.json");
    const page = jsonIn(first, "annotations.json");
    const { items: added } = set(80, { id: "urn:clover-mcp:later" });
    const address = `${FOLDER}annotations.json`;
    const grown = (annotations: unknown) => ({
      ...layout,
      root: { ...layout.root, annotations },
    });
    const refused = exportLayout(
      grown({ ...page, items: [...page.items, ...added] }),
    );
    expect(refused).toEqual({
      ok: false,
      issues: [
        {
          level: "error",
          at: "formats",
          says: expect.stringMatching(
            /None fits alone\. Give annotations\.json by its address, `https:\/\/nulib\.github\.io\/a-film-by-scene\/annotations\.json`, in place of its JSON, with only those you add in a set of their own beside it, and export again\. Where you changed one that is in it, export that file alone first, as `json`, with none added\.$/,
          ),
        },
      ],
    });
    // Which is one more call, and every number is as it was.
    const next = exported(grown([address, { type: page.type, items: added }]));
    expect(next.files.map(({ path }) => path)).toEqual([
      "index.html",
      "annotations-2.json",
      "clover-layout.json",
    ]);
    expect(jsonIn(next, "clover-layout.json").numbered).toEqual({
      [address]: 80,
      [`${FOLDER}annotations-2.json`]: 80,
    });
    // Of two that are, both stay.
    const twice = exportLayout({
      ...grown([page, jsonIn(next, "annotations-2.json"), NOTED]),
      numbered: jsonIn(next, "clover-layout.json").numbered,
    });
    expect(!twice.ok && twice.issues[0].says).toContain(
      `Give annotations.json and annotations-2.json by their addresses, \`${address}\` and \`${FOLDER}annotations-2.json\`, in place of their JSON, with only those you add in a set of their own beside them, and export again.`,
    );
  });

  it("tells the work's own address however it ends, and as fast for one of slashes", () => {
    const refused = (resource: string, site: string) => {
      const answer = exportLayout({ ...SHARED, resource, root: {}, site });
      return !answer.ok && answer.issues[0].at === "site";
    };
    const work = "https://library.example.edu/van-gogh";
    for (const [resource, site] of [
      [`${work}/`, work],
      [work, `${work}/`],
      [`${work}/?as=iiif`, `${work}/`],
      [`${work}//#wheatfield`, `${work}/`],
    ])
      expect(refused(resource, site), `${resource} at ${site}`).toBe(true);
    expect(refused(`${work}/manifest.json`, `${work}/`)).toBe(false);
    // It took 9 seconds, as each slash was read again from the next (2026-12-31).
    const from = performance.now();
    refused(`https://library.example.edu/${"/".repeat(80_000)}a`, work);
    expect(performance.now() - from).toBeLessThan(3000);
  });

  it("is refused where the place is the work's own address, or no place at all", () => {
    for (const [site, says] of [
      [REEL, "That is the work's own address."],
      ["Aria Halloran", "reads as a full name"],
      [
        "https://drive.google.com/drive/folders/1a2b",
        "can't put files like these online",
      ],
    ]) {
      const answer = exportLayout({ ...SHARED, site });
      expect(answer.ok).toBe(false);
      if (answer.ok) continue;
      expect(answer.issues[0]).toMatchObject({ level: "error", at: "site" });
      expect(answer.issues[0].says).toContain(says);
    }
  });
});

/*
 * Opened from a folder in Chromium, a page with a map has an empty box where the map goes,
 * and says nothing of it (2027-01-01; 4.18.3's does too). Its file says to open it there.
 */
describe("a page with a map", () => {
  it("says that it shows once the page is online, and that of no other page", () => {
    const aboutOf = (more: { part: string }[]) =>
      exported({
        ...SHARED,
        parts: [{ element: "div", children: [...SHARED.parts, ...more] }],
      }).files.find(({ path }) => path === "index.html")!.about;
    const map = aboutOf([{ part: "Map" }]);
    expect(map).toContain(
      "In Chrome or Edge, its map stays empty until the page is online.",
    );
    expect(aboutOf([])).not.toMatch(/\bmap\b/);
    expect(aboutKept(map)).not.toMatch(/\bmap\b/);
  });
});

describe("aboutKept", () => {
  /*
   * Where a work's own site lets no other page read it, what a file says of going online is
   * left out (`closed.ts` in the server). Each says that in sentences of its own, so what is
   * left still says what the file is.
   */
  it("says what each file is, whole, and nothing of putting it online", () => {
    const { items, ...page } = NOTED;
    const long = {
      ...page,
      items: Array.from({ length: 80 }, (_, index) => ({
        ...items[0],
        id: `urn:clover-mcp:conversation:${index + 1}`,
        body: { ...items[0].body, value: `${index} `.repeat(300) },
      })),
    };
    const abouts = new Set<string>();
    for (const layout of [
      SHARED,
      { ...SHARED, root: { manifestId: REEL, annotations: long } },
      { ...SHARED, resource: MADE, root: {} },
      { ...SHARED, resource: NOTED, root: {} },
      { ...SHARED, resources: [REEL, MADE], resource: undefined, root: {} },
      { title: "The reel", resource: REEL, viewer: { template: "document" } },
    ])
      for (const site of [undefined, SITE, "https://library.example.edu/reel/"])
        for (const formats of [
          undefined,
          ["html"],
          ["json"],
          ["html", "json"],
          ["react", "css"],
        ]) {
          const answer = exportLayout({
            ...layout,
            ...(site && { site }),
            ...(formats && { formats }),
          });
          if (answer.ok)
            for (const { about } of answer.files) abouts.add(about);
        }
    expect(abouts.size).toBeGreaterThan(15);
    for (const about of abouts) {
      const kept = aboutKept(about);
      expect(kept, about).not.toMatch(/online|https?:/);
      expect(kept, about).toMatch(/^(?:A|The|Clover's) [\s\S]+\.$/);
      expect(about.startsWith(kept.split(". ")[0]), about).toBe(true);
    }
  });
});

describe("files with no place yet", () => {
  it("opens a few annotations now, and says what to ask for an address", () => {
    const { online, notes, files } = exported(SHARED);
    expect(online?.steps).toBeUndefined();
    expect(online?.open).toMatch(
      /^https:\/\/clover\.iiif\.library\.northwestern\.edu\/\?iiif-content=[\w-]+$/,
    );
    expect(notes[0].says).toContain("`online.open` is a link to send now");
    expect(notes[0].says).toContain(
      "Where the user wants the page and the annotations online, ask for their GitHub username",
    );
    // Theirs to keep, all the same, and with nothing said of an address they have not got.
    const page = files.find(({ path }) => path === "annotations.json");
    expect(page?.about).toBe(
      "The annotations, as IIIF, in a file of their own. Keep it, give it to someone, or put it online.",
    );
    expect(JSON.parse(page!.content).id).toBe("urn:clover-mcp:conversation");
  });

  it("says the address that annotations have already, and a link that opens them from it", () => {
    // From a pasted annotations.json, with no `site`: a copy is soon an old one.
    const at = `${FOLDER}annotations.json`;
    const online = (page: object) => ({
      ...SHARED,
      root: { ...SHARED.root, annotations: { ...NOTED, ...page } },
    });
    const link = `https://clover.iiif.library.northwestern.edu/?iiif-content=${encodeURIComponent(at)}`;
    const says = `They have an address already, ${at}. If the user put them there, send that to whoever will name it in a Manifest of their own, and to anyone else \`${link}\`, which opens them from it in Clover: both show them as they are there, changed or not.`;
    expect(exported(online({ id: at })).notes[0].says).toContain(says);
    expect(
      exported({ ...online({ id: at }), formats: ["link"] }).notes[0].says,
    ).toMatch(new RegExp(`${says.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
    // More than a link can hold have one all the same.
    const many = Array.from({ length: 30 }, (_, index) => ({
      ...NOTED.items[0],
      id: `${at}#${index + 1}`,
    }));
    const long = exported(online({ id: at, items: many }));
    expect(long.online).toBeUndefined();
    expect(long.notes[0].says).toContain(
      `as they are more than a link can hold. ${says} Where the user wants`,
    );
    // None that stands in for an address, nor with a place, which gives its own.
    for (const id of [undefined, "a", "https://example.org/annotations.json"])
      expect(exported(online({ id })).notes[0].says).not.toContain(
        "have an address",
      );
    expect(
      exported({ ...online({ id: at }), site: SITE }).notes.map(
        ({ says }) => says,
      ),
    ).not.toContainEqual(expect.stringContaining("have an address already"));
  });

  it("says why there is no link where the annotations are more than one holds", () => {
    const many = {
      ...NOTED,
      items: Array.from({ length: 30 }, (_, index) => ({
        ...NOTED.items[0],
        id: `urn:clover-mcp:conversation:${index + 1}`,
      })),
    };
    const { online, notes } = exported({
      ...SHARED,
      root: { manifestId: REEL, annotations: many },
    });
    expect(online).toBeUndefined();
    expect(notes[0].says).not.toContain("online.open");
    expect(notes[0].says).toMatch(
      /^There is no link to these annotations until they are online, as they are more than a link can hold\. Where the user wants the page and the annotations online, ask for their GitHub username/,
    );
  });

  it("says why there is none where they are in two sets, or on a work of their own", () => {
    const why = (layout: object) => {
      const { online, notes } = exported(layout);
      expect(online).toBeUndefined();
      return /^There is no link .*?, as (.*?)\./.exec(notes[0].says)?.[1];
    };
    expect(
      why({
        ...SHARED,
        root: {
          manifestId: REEL,
          annotations: [NOTED, { ...NOTED, id: "urn:clover-mcp:another" }],
        },
      }),
    ).toBe("they are in more than one set");
    // However short, only a page of them goes in a link: it was said to be too long.
    expect(
      why({
        ...SHARED,
        root: {
          manifestId: REEL,
          annotations: {
            id: "urn:clover-mcp:collection",
            type: "AnnotationCollection",
            first: NOTED,
          },
        },
      }),
    ).toBe("a link holds only an AnnotationPage");
    const canvas = `${MADE.id}/canvas/1`;
    expect(
      why({
        ...SHARED,
        resource: {
          ...MADE,
          items: [{ id: canvas, type: "Canvas", height: 9, width: 9 }],
        },
        root: {
          annotations: {
            ...NOTED,
            items: [{ ...NOTED.items[0], target: canvas }],
          },
        },
      }),
    ).toBe("the work they are on is not online itself");
  });

  it("opens a work with no annotations by its own address, and says what the link shows", () => {
    // "How do I send her this? I don't want to sign up for anything." had no answer.
    const { online, notes } = exported({ ...SHARED, root: {} });
    expect(online).toEqual({
      open: `https://clover.iiif.library.northwestern.edu/?iiif-content=${encodeURIComponent(REEL)}`,
    });
    expect(notes[0].says).toMatch(
      /^`online\.open` is a link to send now: it opens the work in Clover's Viewer, not in this layout, for anyone, with nothing to put online or sign up for\. Where the user wants the page online, ask for their GitHub username/,
    );
    // Code alone is for a project of one's own, and a place given has its own address.
    expect(
      exported({ ...SHARED, root: {}, formats: ["react"] }).online,
    ).toBeUndefined();
    expect(
      exported({ ...SHARED, root: {}, site: SITE }).online?.open,
    ).toBeUndefined();
  });

  it("says why a work with no annotations has no link", () => {
    const why = (layout: object) => {
      const { online, notes } = exported({ ...SHARED, root: {}, ...layout });
      expect(online).toBeUndefined();
      return /^(There is no link .*?\.) Where/.exec(notes[0].says)?.[1];
    };
    expect(why({ resource: MADE })).toBe(
      "There is no link to this until it is online, as it shows a work given as JSON, which is not online itself.",
    );
    // Of several, each one's own, for a person who asked for a link to two prints.
    const [one, two] = [REEL, `${REEL}?2`].map(
      (work) =>
        `\`https://clover.iiif.library.northwestern.edu/?iiif-content=${encodeURIComponent(work)}\``,
    );
    const several = (...resources: unknown[]) =>
      why({ resource: undefined, resources });
    const alone =
      "There is no link to this until it is online, as a link opens one work alone.";
    expect(several(REEL, `${REEL}?2`)).toBe(
      `${alone} Each has its own: ${one}, ${two}.`,
    );
    for (const other of [MADE, REEL.replace("https:", "http:")])
      expect(several(REEL, other)).toBe(
        `${alone} Each that is published has its own: ${one}.`,
      );
    expect(several(MADE, { ...MADE, label: { en: ["Another"] } })).toBe(alone);
    const address = "https://iiif.example.museum/annotations.json";
    expect(why({ root: { annotations: address } })).toBe(
      "There is no link to this until it is online, as it reads its annotations from an address of their own, which a link to the work would leave out.",
    );
    // And a link to annotations never leaves another set of them out in silence.
    const { online, notes } = exported({
      ...SHARED,
      root: { manifestId: REEL, annotations: [NOTED, address] },
    });
    expect(online).toBeUndefined();
    expect(notes[0].says).toMatch(/, as they are in more than one set\. /);
    expect(why({ resource: `${REEL}?${"q".repeat(2_000)}` })).toBe(
      "There is no link to this until it is online, as its address is more than a link can hold.",
    );
  });

  /*
   * A conversation shows a work at `http://`, as Clover's server reads it, and no browser
   * lets a page at `https://` read one: the page, and the link, would open on an error.
   */
  const plain = REEL.replace("https:", "http:");
  /** One annotation on the reel, by its address at `http://`. */
  const onPlain = {
    annotations: {
      ...NOTED,
      items: [
        {
          ...NOTED.items[0],
          target: {
            id: REEL_CANVAS,
            type: "Canvas",
            partOf: [{ id: plain, type: "Manifest" }],
          },
        },
      ],
    },
  };
  const WHY =
    "the work's address starts with http://, which no browser lets a page at https:// read. Give its https:// address, if its site has one.";

  it("says where nobody else's browser reads the work by its address, and gives no link to it", () => {
    const said = (layout: object) => {
      const { online, notes } = exported({ ...SHARED, root: {}, ...layout });
      return {
        open: online?.open,
        resource: notes.find(({ at }) => at === "resource")?.says,
        site: notes.find(({ at }) => at === "site")?.says,
      };
    };
    // Once, of the page and of a link to it, with no place to put either.
    for (const layout of [
      { resource: plain },
      { resource: plain, root: onPlain },
    ])
      expect(said(layout)).toEqual({
        open: undefined,
        resource: `Online, a page with this opens on "Error loading resource.", and so would a link to it now, as ${WHY}`,
        site: undefined,
      });
    for (const resource of [
      "http://localhost:3000/manifest.json",
      "http://192.168.1.4/manifest.json",
      "https://iiif.library.internal/manifest.json",
    ])
      expect(said({ resource })).toMatchObject({
        open: undefined,
        resource: expect.stringMatching(
          /as only the user's own computer or network answers at the work's address\. Give the address it is published at, or its JSON\.$/,
        ),
      });
    // A page of the person's own at `http://` reads one there. A page's code says nothing.
    const site = "http://people.example.edu/~ahalloran/harbor/";
    expect(said({ resource: plain, site }).resource).toBeUndefined();
    expect(said({ resource: plain, formats: ["react"] })).toEqual({});
  });

  /* Such a page shows its work alone, and says nothing of what it could not read (2027-01-01). */
  it("says so of annotations a page reads at such an address, beside a work it can read", () => {
    const said = (annotations: unknown, more: object = {}) =>
      exported({ ...SHARED, root: { annotations }, ...more }).notes.filter(
        ({ at, says }) => at === "annotations" && says.startsWith("Online,"),
      );
    const away = "http://people.example.edu/~ahalloran/boats.json";
    const note = (at: string, why: string) => [
      {
        level: "note",
        at: "annotations",
        says: `Online, a page with this shows none of the annotations at ${at}, and says nothing of it, as ${why}. Give their JSON in place of that address, and the page holds them.`,
      },
    ];
    const PLAIN =
      "their address starts with http://, which no browser lets a page at https:// read";
    for (const given of [
      away,
      [`${FOLDER}annotations.json`, away],
      { id: away, type: "AnnotationPage" },
    ])
      expect(said(given, { site: SITE })).toEqual(note(away, PLAIN));
    expect(said(away)).toEqual(note(away, PLAIN));
    const near = "http://localhost:3000/annotations.json";
    expect(said(near)).toEqual(
      note(
        near,
        "only the user's own computer or network answers at their address",
      ),
    );
    // Nor of a page that can read them, of code, or of what the page holds.
    for (const [given, more] of [
      [away, { site: "http://people.example.edu/~ahalloran/harbor/" }],
      [away, { formats: ["react"] }],
      [away.replace("http:", "https:"), {}],
      [{ ...NOTED, id: away }, {}],
    ] as const)
      expect(said(given, more)).toEqual([]);
  });

  /*
   * The last step sent a person to a link that "opens them in Clover", and a link asked for
   * alone to GitHub for a username, where neither could open (2026-12-31).
   */
  it("gives no link to annotations on such a work either, online or not yet", () => {
    for (const formats of [undefined, ["json"]]) {
      const { online, notes } = exported({
        ...SHARED,
        resource: plain,
        root: onPlain,
        site: SITE,
        ...(formats && { formats }),
      });
      const share = online!.steps!.at(-1)!;
      expect(share.do).toBe("Share the annotations");
      expect(share).not.toHaveProperty("at");
      expect(share.says).toContain(`${FOLDER}annotations.json`);
      expect(share.says).not.toMatch(/Clover/);
      expect(notes.map(({ says }) => says)).toContain(
        formats
          ? `Online, Clover can't open these annotations over the work, as ${WHY}`
          : `Online, a page with this opens on "Error loading resource.", as ${WHY}`,
      );
    }
    // Nor to any at a place whose own address is one.
    const own = exported({
      ...SHARED,
      site: "http://people.example.edu/~ahalloran/harbor/",
    });
    expect(own.online!.steps!.at(-1)).not.toHaveProperty("at");
    for (const layout of [
      { resource: plain },
      { resource: plain, root: onPlain },
    ]) {
      const answer = exportLayout({
        ...SHARED,
        root: {},
        ...layout,
        formats: ["link"],
      });
      expect(answer.ok ? [] : answer.issues.map(({ says }) => says)).toEqual([
        `There is no link to ${"root" in layout ? "these annotations" : "this"}, as ${WHY}`,
      ]);
    }
  });

  it("gives a link by itself, with no file and nothing to title", () => {
    // Asked only how to send it, a person was given six files, and told to ignore them.
    const { title, ...untitled } = SHARED;
    expect(title).toBeDefined();
    const answer = exported({ ...untitled, formats: ["link"] });
    expect(Object.keys(answer)).toEqual(["ok", "online", "notes", "files"]);
    expect(answer.files).toEqual([]);
    expect(answer.online).toEqual({ open: exported(SHARED).online?.open });
    // Nothing of a layout the link does not open, and nothing to ask of anyone.
    expect(answer.notes).toHaveLength(1);
    expect(answer.notes[0].says).toMatch(
      /^`online\.open` is a link to send now: it opens these annotations, over the work, in Clover's Viewer, not in this layout, .* needs a new link\.$/,
    );
    expect(
      exported({ ...untitled, root: {}, formats: ["link"] }).online?.open,
    ).toMatch(/\?iiif-content=https%3A/);
    // Beside a file it is asked for with, whatever that is.
    const both = exported({ ...untitled, formats: ["link", "react"] });
    expect(both.online).toEqual(answer.online);
    expect(both.files.map(({ path }) => path)).toContain("CloverLayout.jsx");
  });

  it("refuses a link alone where there is none, and says what to do in its place", () => {
    const refused = (layout: object) => {
      const answer = exportLayout({
        ...SHARED,
        root: {},
        ...layout,
        formats: ["link"],
      });
      if (answer.ok) throw new Error("It has a link.");
      return answer.issues;
    };
    const [none, ...more] = refused({ resource: MADE });
    expect(none).toMatchObject({ level: "error", at: "formats" });
    expect(none.says).toMatch(
      /^There is no link to this until it is online, as it shows a work given as JSON, which is not online itself\. Where the user wants it online, ask for their GitHub username .* and after a username a folder that you name, not the user: the answer has its address, and each step there\.$/,
    );
    expect(more).toEqual([]);
    // Annotations that name no Manifest: what to give each, so that there is one.
    const lost = refused({ root: { annotations: NOTED } });
    expect(lost[0].says).toMatch(/ Where the user wants them online, /);
    expect(lost.map(({ says }) => says).join(" ")).toMatch(
      /they don't say which published Manifest their Canvas is in\. .* Name it in each `target`/,
    );
    // Over no work at all, it would open Clover's sample.
    expect(refused({ resource: undefined })).toContainEqual(NO_WORK);
  });

  it("gives a link with the steps to a place, where one is asked for by name", () => {
    const { online, files } = exported({
      ...SHARED,
      site: SITE,
      formats: ["link", "html", "json"],
    });
    expect(online?.open).toBe(exported(SHARED).online?.open);
    expect(online?.steps?.length).toBeGreaterThan(3);
    expect(files.map(({ path }) => path)).toEqual([
      "index.html",
      "annotations.json",
      "clover-layout.json",
    ]);
  });

  it("says that annotations naming no Manifest open nowhere by themselves", () => {
    const { online, notes } = exported({
      ...SHARED,
      root: { annotations: NOTED },
    });
    expect(online).toBeUndefined();
    expect(notes.map(({ says }) => says).join(" ")).toContain(
      "These annotations don't say which published Manifest their Canvas is in",
    );
  });

  it("says that some of them name none, where the rest do", () => {
    const on = (manifest: string, canvas: string) => ({
      id: canvas,
      type: "Canvas",
      partOf: [{ id: manifest, type: "Manifest" }],
    });
    const mixed = {
      ...NOTED,
      items: [
        on(REEL, REEL_CANVAS),
        on(
          "https://example.org/made/manifest.json",
          "https://example.org/made/1",
        ),
      ].map((target, at) => ({
        ...NOTED.items[0],
        id: `urn:clover-mcp:conversation:${at + 1}`,
        target,
      })),
    };
    const said = (annotations: object) =>
      exported({
        ...SHARED,
        root: { manifestId: REEL, annotations },
        site: SITE,
      })
        .notes.filter(({ at }) => at === "annotations")
        .map(({ says }) => says.split(" Name it")[0]);
    expect(said(mixed)).toEqual([
      "Some of these annotations don't say which published Manifest their Canvas is in, so a viewer that opens the set by its own address may leave them out.",
    ]);
    expect(said(NOTED)).toEqual([]);
  });
});
