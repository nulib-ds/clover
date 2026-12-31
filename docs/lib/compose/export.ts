import {
  type LayoutNode,
  type Issue,
  type Layout,
  isViewer,
  nodesOf,
  inPassages,
  pdfNotes,
  tileNotes,
  titled,
  wayOnNotes,
  withElements,
} from "docs/lib/compose/layout";
import { isBeside } from "docs/lib/compose/several";
import {
  addressOf,
  isWebAddress,
  jsonOf,
  wholeOf,
} from "docs/lib/compose/read-resource";
import { marksIn } from "docs/lib/compose/space";
import {
  STYLESHEET,
  declarationsOf,
  emptyRule,
  isAccented,
  fontsOf,
  lookOf,
  rulesOf,
  stylesheetRules,
} from "docs/lib/compose/stylesheet";
import {
  COMPONENT,
  codeOf,
  readied,
  saysTitled,
  overSample,
  treeOf,
} from "docs/lib/compose/write";
import {
  type CodeEntry,
  type CodeNode,
  type CodeTree,
  codeLines,
  cssProperty,
  htmlValue,
  literalLines,
  pageAddress,
  textOf,
} from "docs/lib/live-code";

import {
  PAGE_RULES,
  layered,
  layoutRules,
} from "../../../packages/clover/mcp/src/sheet";
import { version } from "../../../packages/clover/package.json";

/**
 * A checked layout as files to save, download or commit (Mat, 2026-12-21: "add export as
 * an additional tool in our MCP. we should be able to export React code, Web Components,
 * HTML, CSS, JS, and JSON."): `clover_export_layout`'s answer, for a docs page and Clover
 * for MCP servers alike (`run.ts`). Each file is written from the tree the docs' writer
 * writes every example's code from (`treeOf`, `live-code.ts`), never from a copy of it:
 * React's component and the web components' markup are what `clover_compose_layout`
 * writes, and the rest are written from the same tree.
 *
 * Each file is its path and its content, as a project holds it and as a commit of
 * several files takes them (GitHub's own MCP server, `push_files`), so an agent saves,
 * offers or commits them as they come.
 */

/** The formats a layout is exported in, as they are asked for. */
export const EXPORT_FORMATS = [
  "react",
  "web-components",
  "html",
  "css",
  "js",
  "json",
] as const;

export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ExportedFile {
  /** Where it goes, in a folder of its own: `CloverLayout.jsx`. */
  path: string;
  format: ExportFormat;
  /** Its media type, as a download names it. */
  type: string;
  /** What it is, and how it is used, in a sentence or two. */
  about: string;
  content: string;
}

export type Exported =
  | {
      ok: true;
      /**
       * The files, those a page online needs first: the page, then the layout's own file,
       * which brings it back to change; then the code, for a page of one's own; and last,
       * a resource given whole, to publish.
       */
      files: ExportedFile[];
      /** What a project installs for the React, web components and JavaScript files. */
      install?: string;
      notes: Issue[];
    }
  | { ok: false; issues: Issue[] };

/**
 * What is said of a page with nothing to title it by. A stock title says nothing of it, in
 * a tab, a bookmark or a screen reader (WCAG 2.4.2; Mat, 2026-12-30: "no generic
 * titling"), so none is written: until then it was "Clover".
 */
const NO_TITLE: Issue = {
  level: "error",
  at: "title",
  says: "index.html needs a `title` that says what it shows, for its tab and its bookmarks: give one, or leave `html` out of `formats`.",
};

/**
 * Said where files would be written over Clover's sample, the layout naming no work
 * (2026-12-30: three pages came out over the sample's book, and were said to be fine).
 */
export const NO_WORK: Issue = {
  level: "error",
  at: "resource",
  says: "No work is named, so these files would show Clover's sample book. Give `resource` or `resources` with the layout: the work's address, or the JSON given to clover_preview_layout.",
};

/**
 * What a page reads from other sites as it opens, by address: each work a layout or a part
 * of its own names, by its address or a content state, and those that a Collection or
 * annotations given whole name, a member or the Manifest they are on. A Manifest given
 * whole is in the page itself.
 */
export function worksRead({
  resource,
  resources = [],
  parts = [],
}: {
  resource?: unknown;
  resources?: readonly unknown[];
  parts?: LayoutNode[];
}): string[] {
  const found = new Set<string>();
  const follow = (value: unknown, key = ""): void => {
    if (Array.isArray(value)) return value.forEach((each) => follow(each, key));
    if (!value || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    const type = String(record.type ?? record["@type"]);
    const id = record.id ?? record["@id"];
    const [, named] = /^(?:sc:)?(Manifest|Collection)$/.exec(type) ?? [];
    // What a work is part of is not read with it: but for annotations, the work they are on.
    const within = /^(partOf|within)$/.test(key) && named === "Collection";
    if (named && !within && !record.items && isWebAddress(String(id)))
      found.add(String(id));
    else for (const [name, each] of Object.entries(record)) follow(each, name);
  };
  for (const each of [
    resource,
    ...resources,
    ...nodesOf(parts).map((node) => node.props?.iiifContent),
  ]) {
    const address = addressOf(each);
    if (address) found.add(address);
    const whole = wholeOf(each);
    if (/Collection|Annotation/.test(String(whole?.type ?? whole?.["@type"])))
      follow(whole);
  }
  return [...found];
}

/**
 * Said of a page that reads its work from its site as it opens. A site may refuse a browser
 * what it gave Clover's server: one's bot check did (2026-12-30), and nobody was told.
 */
const OPEN_ONCE =
  'Open it once where it will be: it says "Error loading resource." if the work\'s own site refuses it to other pages.';

/** The most a title holds, as a tab or a bookmark shows one. */
const TITLE_MOST = 200;

/**
 * The most the files hold together, in characters. An answer is read in one go only so
 * far: Claude.ai and Claude Desktop take about 150,000 characters of a tool's result, and
 * Claude Code 25,000 tokens, saving one past 50,000 characters to a file that Claude then
 * reads (Anthropic's docs, read 2026-12-21). A layout's own code is a few thousand; only
 * a resource given whole comes near it, written out in each file so that each works by
 * itself.
 */
export const CONTENT_MOST = 96_000;

/**
 * And the room an answer is kept to where it can be, in characters: as JSON, both times a
 * host is handed it, as text and as structured content (`exportResult`,
 * `packages/clover/mcp/src/result.ts`), since Claude.ai's docs do not say which of the
 * two its 150,000 counts. Past it, a resource given as JSON is written more closely, and
 * then its own file left out (`exportLayout`).
 */
export const ANSWER_ROOM = 150_000;

/**
 * Where the page loads Clover's web components from: the classic script Get started's
 * CDN step loads, at the exact version the layout was checked against. An address that
 * names no version mixes releases a file at a time (jsDelivr resolves each apart: Elisa
 * Nury's page, 2026-11-23), and a page that is saved is kept as it was.
 */
export const CDN_SCRIPT = `https://cdn.jsdelivr.net/npm/@nulib/clover@${version}/dist/web-components/index.umd.js`;

/** The docs' page for Clover's variables, which the stylesheet points to. */
const VARIABLES = pageAddress("/docs/styling/variables");

/** HTML's text, escaped where it would be read as markup. */
const escaped = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* ── The stylesheet ─────────────────────────────────────────────────────────────── */

/** A class's name for what a node is: its element, its part, or the grid of several. */
function stemOf(node: CodeNode) {
  const style = node.attrs.find((each) => each.style)?.style ?? [];
  const beside =
    node.html === "div" &&
    isBeside(style.map(({ name, value }) => ({ name, value })));
  if (beside) return "beside";
  return node.html.replace(/^clover-/, "");
}

/**
 * React's parts that set styles on their own element, a Body's height and its Split's
 * `display`, which no class comes before: what a layout gives them stays in their
 * `style`, which does. In HTML it is their element's, around the one Clover styles.
 */
const STYLED_INLINE = new Set([
  "Clover.Body",
  "Clover.Split",
  "Clover.SplitPane",
]);

/**
 * The tree with each element's style moved to a class of its own, and the rules that give
 * the classes those styles: `.clover-layout-aside { … }`. A class is added to any the
 * element has already, and named by what the element is, numbered where several are
 * alike. For React's code, a few keep theirs (`STYLED_INLINE`), and the rest have the
 * same names.
 */
function classed(
  tree: CodeTree,
  forReact = false,
): { tree: CodeTree; rules: string[] } {
  const rules: string[] = [];
  const counts = new Map<string, number>();
  const name = (node: CodeNode) => {
    const stem = stemOf(node);
    const count = (counts.get(stem) ?? 0) + 1;
    counts.set(stem, count);
    return `clover-layout-${stem}${count > 1 ? `-${count}` : ""}`;
  };
  const walk = (node: CodeNode): CodeNode => {
    const style = node.attrs.find((each) => each.style);
    const fixed = (style?.style ?? []).filter(
      (entry) => entry.value !== undefined,
    );
    let attrs = node.attrs;
    const own = fixed.length > 0 && name(node);
    if (own && !(forReact && STYLED_INLINE.has(node.jsx))) {
      rules.push(
        [
          `.${own} {`,
          ...fixed.map((entry) => {
            const [property, value] = cssProperty(entry.name, entry.value!);
            return `  ${property}: ${value};`;
          }),
          "}",
        ].join("\n"),
      );
      const given = attrs.find((each) => each.prop === "className");
      const className = [
        typeof given?.value === "string" ? given.value : "",
        own,
      ]
        .filter(Boolean)
        .join(" ");
      attrs = [
        ...attrs.filter((each) => each !== style && each.prop !== "className"),
        { prop: "className", attribute: "class", value: className },
      ];
    }
    return {
      ...node,
      attrs,
      ...(node.children && { children: node.children.map(walk) }),
    };
  };
  return { tree: { ...tree, nodes: tree.nodes.map(walk) }, rules };
}

/**
 * The stylesheet: the layout's own rules, after a word on what is in it. Its rules for words
 * give way to the page's; its look, which was asked for, holds in the layout.
 */
const stylesheetOf = (rules: string[], layout: Layout) => {
  const look = lookOf(layout);
  return [
    [
      "/*",
      ...(isViewer(layout)
        ? [
            " * The Viewer's look, its colors and its fonts, by its class: the React, web",
            " * components and JavaScript files give it that.",
          ]
        : [
            " * This layout's own styles, by class: the React, web components and JavaScript",
            " * files give each element its class. How its words are set is in Clover's layer,",
            " * so a rule of your page's comes before it.",
            ...(look
              ? [
                  " * Its look, its colors and its fonts, gives way to a class of your page's on the",
                  " * layout, in a stylesheet loaded after this one.",
                ]
              : []),
          ]),
      " * Clover's variables change its colors, fonts and sizes:",
      ` * ${VARIABLES}`,
      " */",
    ].join("\n"),
    ...rules,
  ].join("\n\n");
};

/* ── The JavaScript module ──────────────────────────────────────────────────────── */

/** A plain value of an object's keys, as `CodeEntry` writes them. */
const valueOfEntries = (entries: CodeEntry[]): Record<string, unknown> =>
  Object.fromEntries(
    entries.map((entry) => [
      entry.name,
      entry.entries ? valueOfEntries(entry.entries) : entry.value,
    ]),
  );

/** A call's line, its arguments a line each where it would run past 80 columns. */
function callLines(indent: string, callee: string, args: string[]) {
  const one = `${indent}${callee}(${args.join(", ")});`;
  if (one.length <= 80) return [one];
  return [
    `${indent}${callee}(`,
    ...args.map((each) => `${indent}  ${each},`),
    `${indent});`,
  ];
}

/** A name of script's for an element: `viewer`, `requiredStatement`, `aside2`. */
function variableOf(node: CodeNode, taken: Map<string, number>) {
  const stem = node.html
    .replace(/^clover-/, "")
    .replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
  const count = (taken.get(stem) ?? 0) + 1;
  taken.set(stem, count);
  return count > 1 ? `${stem}${count}` : stem;
}

/**
 * A module that builds the layout with the DOM's own calls, element by element, as the
 * viewer app of Clover for MCP servers builds a view, for an app that makes its interface
 * in script: each element by its name, each attribute as the web components' HTML says
 * it (`htmlValue`), a style a property at a time (`cssProperty`), and a resource given
 * whole as its JSON.
 */
function moduleOf(tree: CodeTree, styled: boolean) {
  const lines = [
    'import "@nulib/clover/web-components";',
    ...(styled ? [`import "./${STYLESHEET}";`] : []),
    "",
  ];
  for (const { name, value } of tree.constants ?? [])
    lines.push(...literalLines(value, "", `const ${name} = `, ";"), "");
  const body: string[] = [];
  const taken = new Map<string, number>();
  const build = (node: CodeNode): string => {
    const name = variableOf(node, taken);
    body.push(
      `  const ${name} = document.createElement(${JSON.stringify(node.html)});`,
    );
    for (const attribute of node.attrs) {
      const set = (value: string) =>
        body.push(
          ...callLines("  ", `${name}.setAttribute`, [
            JSON.stringify(attribute.attribute),
            value,
          ]),
        );
      if (attribute.constant) {
        set(`JSON.stringify(${attribute.constant})`);
        continue;
      }
      if (attribute.style) {
        for (const entry of attribute.style)
          if (entry.value !== undefined)
            body.push(
              ...callLines(
                "  ",
                `${name}.style.setProperty`,
                cssProperty(entry.name, entry.value).map((each) =>
                  JSON.stringify(each),
                ),
              ),
            );
        continue;
      }
      if (attribute.entries) {
        body.push(
          ...literalLines(
            valueOfEntries(attribute.entries),
            "  ",
            `${name}.${attribute.attribute} = `,
            ";",
          ),
        );
        continue;
      }
      const said = htmlValue(attribute, tree.url);
      if (said !== undefined) set(JSON.stringify(said === true ? "" : said));
    }
    // An Inset expands as its page says, here as it is pressed (`wireInsets`, `write.ts`).
    if (node.html === "clover-inset")
      body.push(
        `  ${name}.addEventListener("clover-expand", () =>`,
        `    ${name}.toggleAttribute("expanded", true),`,
        "  );",
      );
    for (const child of node.children ?? []) {
      const added = build(child);
      body.push(`  ${name}.append(${added});`);
    }
    return name;
  };
  const added = tree.nodes.map(build);
  lines.push(
    "/**",
    " * Builds the layout in an element of the page's, and gives back the elements it",
    ' * added: `mountCloverLayout(document.querySelector("#clover"))`.',
    " */",
    "export function mountCloverLayout(target) {",
    ...body,
    `  target.append(${added.join(", ")});`,
    `  return [${added.join(", ")}];`,
    "}",
  );
  return lines.join("\n");
}

/* ── The page ───────────────────────────────────────────────────────────────────── */

/** A color as CSS writes one, and nothing a stylesheet or a page would read as more. */
const COLOR =
  /^(#[\da-f]{3,8}|[a-z]+|(rgba?|hsla?|hwb|(ok)?l(ab|ch)|color(-mix)?|light-dark|var)\([\w\s#%.,/()+-]+\))$/i;

/**
 * What a layout's one Root or Viewer says of the ground it is on, for the page to be on
 * too: a dark layout on a white page is a box on it, where a conversation showed it on a
 * page as dark as itself. Resources side by side have a ground each, and the page none.
 */
function groundOf({ nodes }: CodeTree): string[] {
  const [own, ...others] = nodes;
  if (others.length || !["clover-root", "clover-viewer"].includes(own.html))
    return [];
  const said = own.attrs.flatMap(({ style }) => style ?? []);
  const of = (names: string[], holds: RegExp) =>
    said
      .filter(
        ({ name, value }) => names.includes(name) && holds.test(`${value}`),
      )
      .slice(-1)
      .map(({ name, value }) => {
        const [property, text] = cssProperty(name, value!);
        return `${property}: ${text};`;
      });
  return [
    ...of(["colorScheme"], /^[a-z ]+$/),
    ...of(["background", "backgroundColor"], COLOR),
  ];
}

/** The Gallery's title on a page of its own, whose title it is: the size of a layout's. */
const GALLERY_TITLE = `/* The Gallery's title is the page's. */
.clover-template-gallery-title {
  font-size: clamp(1.618rem, 4.236vw, 2.618rem);
}`;

/**
 * A whole page that works by itself, opened from a folder or put on any server: Clover's
 * web components from jsDelivr, and the layout's markup in its `main`, its styles where
 * the markup says them, so the page needs no other file. Its own rules are what the page
 * around a layout gives it in a conversation (Clover for MCP servers' `viewer.css`), so
 * the page is what was shown there (Mat, 2026-12-21):
 *
 *   - its look, on `html`, which Clover's text and colors take (`look.ts`): its font,
 *     the system's where none was asked for, as a page left alone would be in the
 *     browser's serif, its lines set to be read; and its ground, and a layout's own
 *     where its `style` says one (`groundOf`);
 *   - how its titles look, and its layout's words (`sheet.ts`), with no margins of the
 *     browser's, as the room between is the layout's to give (`space.ts`), or Clover's
 *     own: in Clover's layer, so any rule of a page's comes first (its styles go first in
 *     the head, so a layer of the page's own would come after them, and win). The
 *     layout's title is the page's `h1` (`titling`);
 *   - no room for a part with nothing to show (`emptyRule`);
 *   - the room Clover gives a region (`--clover-inset`) around a layout of parts, and
 *     more of it where the window has more, in place of the browser's margin. The Viewer
 *     has its own, to the window's edges, and in Document is as tall as the window; the
 *     Gallery, a page of pictures and no tool, has the room a layout's page has.
 */
const FALLBACK = ", system-ui, sans-serif";

function pageOf(layout: Layout, title: string) {
  const tree = treeOf(titling(layout));
  const look = lookOf(layout);
  const viewer = isViewer(layout);
  // The one template whose height is its own, and not what it holds.
  const template = viewer && !layout.resources && layout.viewer.template;
  const fills = template === "Document";
  const empty = emptyRule(tree);
  const markup = textOf(
    codeLines({ ...tree, loaded: true, component: undefined }, [], {}, "html"),
  )
    .split("\n")
    .map((line) => (line ? `      ${line}` : ""));
  return [
    "<!doctype html>",
    '<html lang="en">',
    "  <head>",
    '    <meta charset="utf-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
    `    <title>${escaped(title)}</title>`,
    `    <script src="${CDN_SCRIPT}"></script>`,
    ...(look ? fontsOf(look) : []).map(
      (address) => `    <link rel="stylesheet" href="${address}" />`,
    ),
    "    <style>",
    "      /* Clover takes the page's font, and its colors from these: change them here. */",
    "      html {",
    ...[
      ...(look ? declarationsOf(look, FALLBACK) : []),
      ...(look?.font ? [] : [`font-family: ${FALLBACK.slice(2)}`]),
      "line-height: 1.5",
    ].map((each) => `        ${each};`),
    ...groundOf(tree).map((each) => `        ${each}`),
    "      }",
    "",
    "      body {",
    "        margin: 0;",
    "      }",
    "",
    layered(
      [
        PAGE_RULES,
        ...(viewer ? [] : [layoutRules(marksIn(layout))]),
        ...(template === "Gallery" ? [GALLERY_TITLE] : []),
      ].join("\n\n"),
      "      ",
    ),
    ...[
      ...(look
        ? rulesOf(look, { accented: isAccented(layout), fallback: FALLBACK })
        : []),
      ...empty,
    ].flatMap((each) => [
      "",
      ...each.split("\n").map((line) => (line ? `      ${line}` : line)),
    ]),
    ...(fills
      ? [
          "",
          "      /* The Document template, alone on the page, is as tall as the window. */",
          "      .clover-template-document {",
          "        --clover-template-document-height: 100dvh;",
          "      }",
        ]
      : []),
    ...(template === "Gallery"
      ? [
          "",
          "      /* More room around the Gallery, which has its own, where the window has more. */",
          "      main {",
          "        padding: clamp(0rem, 5vw - var(--clover-inset, 1.618rem), 2.618rem);",
          "      }",
        ]
      : []),
    ...(viewer
      ? []
      : [
          "",
          "      /* The room around the layout, more of it where the window has more. */",
          "      main {",
          "        margin-inline: auto;",
          "        max-inline-size: 90rem;",
          "        padding: clamp(var(--clover-inset, 1.618rem), 5vw, 4.236rem);",
          "      }",
        ]),
    "    </style>",
    "  </head>",
    "  <body>",
    "    <main>",
    ...markup,
    "    </main>",
    "  </body>",
    "</html>",
  ].join("\n");
}

/* ── The layout as JSON ─────────────────────────────────────────────────────────── */

/** A IIIF type as a file's name: `Manifest`, `manifest.json`. */
const TYPE_FILES: Record<string, string> = {
  Manifest: "manifest",
  Collection: "collection",
  Canvas: "canvas",
  Timeline: "timeline",
  Scene: "scene",
  Range: "range",
  Annotation: "annotation",
  AnnotationPage: "annotation-page",
  AnnotationCollection: "annotation-collection",
  "sc:Manifest": "manifest",
  "sc:Collection": "collection",
  "sc:Canvas": "canvas",
  "sc:Range": "range",
  "sc:AnnotationList": "annotation-list",
  "sc:Layer": "layer",
  "oa:Annotation": "annotation",
};

/** A resource's type, as IIIF names it, never a string of the resource's own besides. */
const typeOf = (resource: Record<string, unknown>) => {
  const type = resource.type ?? resource["@type"];
  return typeof type === "string" && TYPE_FILES[type] ? type : undefined;
};

/**
 * JSON over lines to a depth, and on one line past it: a resource's properties a line
 * each, and each of its Canvases, or a Collection's members, a line of its own. So a long
 * one is near the size it was given at, and still read, and compared, a Canvas at a time.
 */
function closeJson(value: unknown, indent = "", depth = 2): string {
  if (!depth || !value || typeof value !== "object")
    return JSON.stringify(value);
  const inner = `${indent}  `;
  const list = Array.isArray(value);
  const lines = list
    ? value.map((each) => `${inner}${closeJson(each, inner, depth - 1)}`)
    : Object.entries(value)
        .filter(([, each]) => each !== undefined)
        .map(
          ([key, each]) =>
            `${inner}${JSON.stringify(key)}: ${closeJson(each, inner, depth - 1)}`,
        );
  const [open, shut] = list ? "[]" : "{}";
  return lines.length
    ? `${open}\n${lines.join(",\n")}\n${indent}${shut}`
    : `${open}${shut}`;
}

/** The layout's own JSON, the resources in it written closely, the rest as ever. */
const closeLayout = (data: Record<string, unknown>) =>
  [
    "{",
    Object.entries(data)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => {
        // Several resources are a list of them, so a level further in.
        const said =
          key === "resource" || key === "resources"
            ? closeJson(value, "  ", key === "resource" ? 2 : 3)
            : JSON.stringify(value, null, 2).replace(/\n/g, "\n  ");
        return `  ${JSON.stringify(key)}: ${said}`;
      })
      .join(",\n"),
    "}",
  ].join("\n");

/**
 * The layout as Clover's tools take it, a resource or a content state given as JSON the
 * object it is, so the file reads as JSON and goes back to the tools as it is, with the
 * page's title where it was given one, so the file alone exports the page it came from
 * (2026-12-21: given back by itself, it lost the title); and each resource given whole as
 * a file of its own, to publish: `manifest.json`, or by its place among several
 * (`manifest-2.json`). Over lines throughout, or, where the files run long, a resource
 * written `close`.
 */
function jsonFiles(
  layout: Layout,
  title: string | undefined,
  close: boolean,
): { own: ExportedFile; resources: ExportedFile[] } {
  const shown = layout.resources ?? (layout.resource ? [layout.resource] : []);
  const wholes = shown.map((each) => wholeOf(each));
  const opened = (each: string | undefined) => jsonOf(each) ?? each;
  const data = {
    ...(title && { title }),
    ...layout,
    ...(layout.resource !== undefined && {
      resource: opened(layout.resource),
    }),
    ...(layout.resources && { resources: layout.resources.map(opened) }),
  };
  const own: ExportedFile = {
    path: "clover-layout.json",
    format: "json",
    type: "application/json",
    about:
      "The layout itself. Keep it, and attach it to a conversation to change the page later: Clover's tools take it as it is.",
    content: `${close ? closeLayout(data) : JSON.stringify(data, null, 2)}\n`,
  };
  const resources: ExportedFile[] = [];
  const stems = wholes.map((whole) =>
    whole ? (TYPE_FILES[typeOf(whole) ?? ""] ?? "resource") : undefined,
  );
  wholes.forEach((whole, index) => {
    if (!whole) return;
    const stem = stems[index]!;
    const alike = stems.filter((each) => each === stem).length;
    const place = stems.slice(0, index + 1).filter((each) => each === stem);
    const type = typeOf(whole);
    resources.push({
      path: `${stem}${alike > 1 ? `-${place.length}` : ""}.json`,
      format: "json",
      type: "application/json",
      about: `The ${type ? type.replace(/^\w+:/, "") : "resource"} given as JSON, to publish on a server of your own: its address can then take the JSON's place in the layout.`,
      content: `${close ? closeJson(whole) : JSON.stringify(whole, null, 2)}\n`,
    });
  });
  return { own, resources };
}

/* ── The export ─────────────────────────────────────────────────────────────────── */

/** The formats asked for, in their order, and those not known. */
function formatsOf(given: unknown) {
  if (given === undefined || (Array.isArray(given) && !given.length))
    return { formats: [...EXPORT_FORMATS], unknown: [] as string[] };
  const asked = (Array.isArray(given) ? given : [given]).map((each) =>
    String(each).trim().toLowerCase(),
  );
  const named = (word: string) =>
    word === "web components" || word === "webcomponents"
      ? "web-components"
      : word;
  const words = new Set(asked.map(named));
  return {
    formats: EXPORT_FORMATS.filter((format) => words.has(format)),
    unknown: [...words].filter(
      (word) => !(EXPORT_FORMATS as readonly string[]).includes(word),
    ),
  };
}

const figure = (count: number) => count.toLocaleString("en-US");

const contentOf = (files: ExportedFile[]) =>
  files.reduce((sum, file) => sum + file.content.length, 0);

/** Whether an answer that holds these files, handed twice, is within `ANSWER_ROOM`. */
const hasRoom = (files: ExportedFile[]) =>
  JSON.stringify(files).length * 2 <= ANSWER_ROOM;

/** That resources' own files are left out, and how to have them. */
const leftOut = (files: ExportedFile[], alone: boolean): Issue => ({
  level: "note",
  at: "formats",
  says: `Left out ${files.map(({ path }) => path).join(", ")}, to keep the answer short enough to read: clover-layout.json holds the same JSON. To publish it, save it from there under that name${alone ? ", or ask for `json` alone" : ""}.`,
});

/** A page online, and the layout's own file, kept to change it by (`content/docs/agents/build.mdx`). */
const ONLINE: readonly string[] = ["html", "json"];

/**
 * What to do where the files are more than an answer holds: each one's size, and the
 * formats that fit when asked for alone, each with the stylesheet that comes with it, if
 * its code loads one. Of `json`, the layout's own file is enough. What makes them long is
 * a resource given as JSON (`whole`), which could be published, or the layout's own words.
 */
function tooLong(
  files: ExportedFile[],
  asked: readonly string[],
  whole: boolean,
): Issue {
  const loadsSheet = new Set<string>(CODE_FORMATS);
  const fits = [...new Set(files.map(({ format }) => format))].filter(
    (format) =>
      (format !== "css" || asked.includes("css")) &&
      contentOf(
        files.filter(
          (file) =>
            file.format === format ||
            (file.format === "css" && loadsSheet.has(format)),
        ),
      ) <= CONTENT_MOST,
  );
  const sizes = files.map(
    ({ path, content }) => `${path} ${figure(content.length)}`,
  );
  const online = files.filter(({ format }) => ONLINE.includes(format));
  const together =
    online.length === ONLINE.length &&
    online.length < files.length &&
    contentOf(online) <= CONTENT_MOST;
  const how = [
    fits.length
      ? `Each of these fits when asked for alone: ${fits.join(", ")}.`
      : "None fits alone.",
    together &&
      "`html` and `json` fit together, and are all a page online needs.",
    whole
      ? fits.length
        ? "Ask for one at a time, or publish the resource and give its address in its place."
        : "Publish the resource, and give its address in its place."
      : fits.length
        ? "Ask for those you need."
        : "Give the layout fewer words, or tell it as two pages.",
  ];
  return {
    level: "error",
    at: "formats",
    says: `These files would hold ${figure(contentOf(files))} characters, more than an answer holds (${figure(CONTENT_MOST)}), as each writes out ${whole ? "the resource given as JSON" : "all the layout says"} (${sizes.join(", ")}). ${how.filter(Boolean).join(" ")}`,
  };
}

/**
 * Whether a page of one layout has no heading of its own: nothing on it says what it
 * shows, as a model leaves out a title it gave the page's tab (2026-12-22). The Viewer
 * titles itself, and several side by side are said to need one each (`TITLE_EACH`).
 */
const untitled = (layout: Layout) =>
  !isViewer(layout) && !layout.resources && !titled(layout.parts);
const UNHEADED: Issue = {
  level: "note",
  at: "parts",
  says: "Nothing on index.html titles what it shows: `title` is its tab's alone. A Label before the view is its heading.",
};

/** The formats whose files load the stylesheet, which comes with any of them. */
const CODE_FORMATS = ["react", "web-components", "js"] as const;

/**
 * The layout as a page of its own has it: the title it gives itself, an `h2` as in a page
 * of someone else's, is that page's `h1`, where it has none. Several works side by side
 * are each titled, a Root each or with none, and no one of them is the page's.
 */
function titling(layout: Layout): Layout {
  // Several are titled together: that is the page's, and each one's own is under it.
  if (layout.resources)
    return layout.title === undefined ? layout : { ...layout, heading: "h1" };
  if (isViewer(layout)) return layout;
  const all = nodesOf(layout.parts);
  const told = inPassages(layout.parts);
  const titles = [...all.keys()].filter((at) => {
    const node = all[at];
    return (
      !told.has(at) &&
      "part" in node &&
      node.part === "Label" &&
      node.props?.as === "h2" &&
      (node.props.of ?? "manifest") === "manifest"
    );
  });
  if (
    !titles.length ||
    all.some(({ props }) => props?.as === "h1") ||
    (layout.root === false && titles.length > 1)
  )
    return layout;
  const parts = withElements(layout.parts, new Set(titles.slice(0, 1)), "h1");
  // A story's passages follow it up, so no level is passed over.
  const under = [...told.keys()].filter((at) => all[at].props?.as === "h3");
  const next = [...told.keys()].some((at) => all[at].props?.as === "h2");
  return {
    ...layout,
    parts: next ? parts : withElements(parts, new Set(under), "h2"),
  };
}

/**
 * A layout as an agent gives it, checked and, where it holds, written as the files asked
 * for (`formats`, all by default), the page titled as asked (`title`); else what is wrong
 * with each place, and how to put it right.
 */
export function exportLayout(input: unknown): Exported {
  const given =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  const { formats: asked, title: titled, ...rest } = given;
  const { formats, unknown } = formatsOf(asked);
  const notes: Issue[] = [];
  if (unknown.length)
    notes.push({
      level: formats.length ? "note" : "error",
      at: "formats",
      says: `${formats.length ? "Left out" : "No file for"} ${unknown.map((each) => `\`${each}\``).join(", ")}: the formats are ${EXPORT_FORMATS.join(", ")}.`,
    });
  // The page's title is also what several works are together: the heading over them.
  const together =
    Array.isArray(rest.resources) && rest.resources.length > 1 && titled;
  const checked = readied(together ? { ...rest, title: titled } : rest);
  if (!formats.length)
    return { ok: false, issues: [...notes, ...checked.issues] };
  if (!checked.ok || !checked.layout)
    return { ok: false, issues: [...checked.issues, ...notes] };
  const layout = checked.layout;
  const wants = new Set<ExportFormat>(formats);
  const coded = CODE_FORMATS.some((format) => wants.has(format));
  // A page Clover writes has the layout's title as its `h1` already (`titling`).
  const own = titling(layout);
  const heading = isViewer(own)
    ? undefined
    : nodesOf(own.parts).find(({ props }) => props?.as === "h1");
  const headed = Boolean(heading);
  notes.unshift(
    ...checked.issues.flatMap((issue) =>
      !saysTitled(issue)
        ? [issue]
        : !coded
          ? []
          : wants.has("html") && headed
            ? [{ ...issue, says: `${issue.says} In index.html it is.` }]
            : [issue],
    ),
    ...wayOnNotes(layout),
    ...pdfNotes(layout),
    ...tileNotes(layout),
  );

  const tree = treeOf(layout);
  // The page above all: it opened on a book nobody asked for, and nothing said so.
  if ((coded || wants.has("html")) && overSample(layout, tree))
    return { ok: false, issues: [NO_WORK, ...notes] };
  /*
   * With the stylesheet, the files that hold the markup take their styles from it. A
   * layout with no styles of its own has none to write: Clover's elements bring theirs.
   */
  const { tree: withClasses, rules } = classed(tree);
  const empty = emptyRule(tree);
  const sheet = stylesheetRules(layout);
  const styled = rules.length + sheet.length > 0 && (wants.has("css") || coded);
  const look = lookOf(layout);
  if (wants.has("css") && !styled)
    notes.push({
      level: "note",
      at: "formats",
      says: `No stylesheet: this layout has no styles of its own, and Clover's elements bring theirs. Clover's variables change its colors, fonts and sizes: ${VARIABLES}`,
    });
  const marked = styled ? withClasses : tree;
  const wordsIn = (given: unknown) => {
    // A language map's first words, where that is how it was given.
    const said =
      given && typeof given === "object"
        ? Object.values(given).flat()[0]
        : given;
    return typeof said === "string" && said.trim()
      ? said.trim().slice(0, TITLE_MOST)
      : undefined;
  };
  const title = wordsIn(titled);
  // With none given, the page's is its heading's, where the layout writes that itself.
  const pageTitle = title ?? wordsIn(heading?.props?.label);
  if (wants.has("html") && !pageTitle)
    return { ok: false, issues: [NO_TITLE, ...notes] };

  const files: ExportedFile[] = [];
  const read =
    worksRead("parts" in layout ? layout : { ...layout, parts: [] }).length > 0;
  if (wants.has("html")) {
    files.push({
      path: "index.html",
      format: "html",
      type: "text/html",
      about: `A whole page that works by itself: open it in a browser, or put it on any server. It loads Clover ${version} from jsDelivr.${read ? ` ${OPEN_ONCE}` : ""}`,
      content: `${pageOf(layout, pageTitle!)}\n`,
    });
    if (untitled(layout)) notes.push(UNHEADED);
  }
  if (wants.has("react"))
    files.push({
      path: `${COMPONENT}.jsx`,
      format: "react",
      type: "text/javascript",
      about: `A React component, its default export: save it, and render <${COMPONENT} />.${styled ? ` It imports ${STYLESHEET}.` : ""}`,
      content: `${codeOf(styled ? classed(tree, true).tree : tree, "react", styled)}\n`,
    });
  if (wants.has("web-components"))
    files.push({
      path: "clover-layout.html",
      format: "web-components",
      type: "text/html",
      about: `Clover's web components, for a page built with a bundler: the script that loads them, then their markup.${styled ? ` It links ${STYLESHEET}.` : ""}`,
      content: `${codeOf(marked, "html", styled)}\n`,
    });
  // Its class names, the sheet, and the look are one file, whichever code loads it.
  if (styled)
    files.push({
      path: STYLESHEET,
      format: "css",
      type: "text/css",
      about: `The ${isViewer(layout) ? "Viewer's look" : "layout's stylesheet"}, which the React, web components and JavaScript files load: ${
        isViewer(layout)
          ? "its colors and its fonts"
          : `its spaces, and its titles and words, which any rule of the page's own comes before${look ? ", and its look, which a class of the page's on the layout does, in a stylesheet loaded after it" : ""}`
      }.`,
      content: `${stylesheetOf([...sheet, ...rules, ...empty], layout)}\n`,
    });
  if (wants.has("js"))
    files.push({
      path: "clover-layout.mjs",
      format: "js",
      type: "text/javascript",
      about: `A JavaScript module for an app that builds its interface in script: mountCloverLayout(element) builds the layout in an element of the page's.${styled ? ` It imports ${STYLESHEET}.` : ""}`,
      content: `${moduleOf(styled ? withClasses : tree, styled)}\n`,
    });
  /*
   * The layout's own file goes after the page, and the resources given whole last. Where
   * that is more than an answer has room for, each resource is written closely, then left
   * out as a file of its own, as the layout's file holds it.
   */
  const page = files.filter(({ format }) => format === "html");
  const code = files.filter(({ format }) => format !== "html");
  let written = files;
  if (wants.has("json"))
    for (const close of [false, true]) {
      const { own, resources } = jsonFiles(layout, title, close);
      written = [...page, own, ...code, ...resources];
      if (hasRoom(written)) break;
      if (!close || !resources.length) continue;
      written = [...page, own, ...code];
      notes.push(leftOut(resources, hasRoom([own, ...resources])));
    }

  if (contentOf(written) > CONTENT_MOST)
    return {
      ok: false,
      issues: [
        tooLong(
          written,
          given.formats ? formats : [],
          (layout.resources ?? [layout.resource]).some((each) => wholeOf(each)),
        ),
      ],
    };

  return {
    ok: true,
    files: written,
    ...(coded && { install: "npm install @nulib/clover" }),
    notes,
  };
}
