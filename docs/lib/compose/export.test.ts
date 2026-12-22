import { describe, expect, it } from "vitest";

import { version } from "../../../packages/clover/package.json";
import {
  ANSWER_ROOM,
  CDN_SCRIPT,
  EXPORT_FORMATS,
  type Exported,
  type ExportedFile,
  STYLESHEET,
  UNTITLED,
  exportLayout,
} from "./export";
import { TITLE_NOTE } from "./layout";
import { compose } from "./write";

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
        "      /* Clover's text takes the page's font: change it here. */",
        "      html {",
        "        font-family: system-ui, sans-serif;",
        "        line-height: 1.5;",
        "      }",
        "",
        "      body {",
        "        margin: 0;",
        "      }",
        "",
        "      /* A title's and a paragraph's room is the layout's, not the browser's. */",
        "      @layer clover {",
        "        :where(h1, h2, h3, h4, h5, h6, p) {",
        "          margin: 0;",
        "        }",
        "      }",
        "",
        "      /* A part with nothing to show takes no room. */",
        "      clover-label:empty {",
        "        display: none;",
        "      }",
        "",
        "      /* The room around the layout, as Clover leaves around its own. */",
        "      main {",
        "        padding: var(--clover-inset, 1.618rem);",
        "      }",
      ].join("\n"),
    );
    // The Viewer has its own room, to the window's edges, and lays out its own parts.
    expect(rulesOf({ resource: FILM, viewer: {} })).not.toMatch(
      /padding|:empty/,
    );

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
    expect(rules.match(/:empty/g)).toHaveLength(3);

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

  it("notes a page given no title", () => {
    const answer = exported({ resource: SERIES, viewer: {}, formats: "html" });
    expect(fileOf(answer, "index.html").content).toContain(
      `<title>${UNTITLED}</title>`,
    );
    expect(answer.notes).toEqual([
      expect.objectContaining({ level: "note", at: "title" }),
    ]);
  });

  it("moves a layout's styles to the stylesheet, by class, where one is asked for", () => {
    const answer = exported(STYLED);
    const css = fileOf(answer, STYLESHEET).content;
    expect(css).toContain(
      ".clover-layout-div {\n  display: flex;\n  gap: 1rem;\n}",
    );
    expect(css).toContain(".clover-layout-body {\n  flex: 1;\n}");
    expect(css).toContain(
      ".clover-layout-aside {\n  max-height: 480px;\n  overflow-y: auto;\n}",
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
    expect(react).toContain('<Clover.Body className="clover-layout-body" />');
    expect(react).not.toContain("style=");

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
    expect(page).toContain(
      '<aside style="max-height: 480px; overflow-y: auto">',
    );
  });

  it("keeps the styles in the markup where no stylesheet is asked for", () => {
    const answer = exported({ ...STYLED, formats: ["react", "js"] });
    expect(answer.files.map((file) => file.path)).toEqual([
      "CloverLayout.jsx",
      "clover-layout.mjs",
    ]);
    const react = fileOf(answer, "CloverLayout.jsx").content;
    expect(react).not.toContain(STYLESHEET);
    expect(react).toContain('style={{ maxHeight: 480, overflowY: "auto" }}');
    const script = fileOf(answer, "clover-layout.mjs").content;
    expect(script).not.toContain(STYLESHEET);
    expect(script).toContain('aside.style.setProperty("max-height", "480px");');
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
      // Spaced as Clover's templates are (`space.ts`).
      '  root.style.setProperty("display", "flex");',
      '  root.style.setProperty("flex-direction", "column");',
      '  root.style.setProperty("gap", "var(--clover-space-m)");',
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
      "clover-layout.mjs",
    ]);
    const { content } = fileOf(answer, "clover-layout.json");
    expect(JSON.parse(content)).toEqual({ title: "A film", ...layout });
    expect(exportLayout(JSON.parse(content))).toEqual(answer);
    expect(fileOf(answer, "CloverLayout.jsx").content).toContain(
      "<Clover.Root iiifContent={resource}>",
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
    expect(compose(saved, "react")).toEqual({
      ...compose(STYLED, "react"),
      notes: [{ level: "note", at: "title", says: TITLE_NOTE }],
    });
    // A page given no title has none in its file, which says so again as it comes back.
    const untitled = exported(STYLED);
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
    // Each file is near the size of what was sent, and both copies of the answer fit.
    const sent = JSON.stringify(layout).length;
    for (const { path, content } of answer.files)
      expect(content.length, path).toBeLessThan(sent * 1.15);
    expect(handed(answer)).toBeLessThan(ANSWER_ROOM * 0.8);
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
      "Each of these fits when asked for alone: html, json, react, web-components, css, js.",
    );
    // And each does.
    for (const format of ["html", "json", "react", "web-components", "js"])
      expect(exportLayout({ ...road(12), formats: [format] }).ok).toBe(true);
  });

  it("names only the formats that fit, and the way on where none does", () => {
    // React's and the module's code are laid out over lines, so they run out first.
    const some = exportLayout(road(35));
    if (some.ok) throw new Error("It fits.");
    expect(some.issues[0].says).toContain(
      "Each of these fits when asked for alone: html, json, web-components, css.",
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
