import {
  type Issue,
  type Layout,
  checkLayout,
  isViewer,
} from "docs/lib/compose/layout";
import { jsonOf, wholeOf } from "docs/lib/compose/read-resource";
import { BESIDE, COMPONENT, treeOf } from "docs/lib/compose/write";
import {
  type CodeEntry,
  type CodeNode,
  type CodeTree,
  type Flavor,
  codeLines,
  cssProperty,
  htmlValue,
  literalLines,
  pageAddress,
  textOf,
} from "docs/lib/live-code";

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

/** The stylesheet's path, which the files that use its classes name. */
export const STYLESHEET = "clover-layout.css";

/** The page's title where none is given. */
export const UNTITLED = "Clover";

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
    style.length === Object.keys(BESIDE).length &&
    style.every(
      ({ name, value }) => BESIDE[name as keyof typeof BESIDE] === value,
    );
  if (beside) return "beside";
  return node.html.replace(/^clover-/, "");
}

/**
 * The tree with each element's style moved to a class of its own, and the rules that give
 * the classes those styles: `.clover-layout-aside { … }`. A class is added to any the
 * element has already, and named by what the element is, numbered where several are
 * alike.
 */
function classed(tree: CodeTree): { tree: CodeTree; rules: string[] } {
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
    if (fixed.length) {
      const own = name(node);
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

/** The views, which hold their room on the page before they have loaded. */
const VIEWS = new Set([
  "clover-body",
  "clover-canvas",
  "clover-timeline",
  "clover-scene",
]);

/**
 * That a part with nothing to show for a resource takes no room, for each that may have
 * nothing, by its element's name: those in the Root or in an element of the page's own,
 * which are spaced apart (`space.ts`). In HTML such a part leaves its element there,
 * empty, and a space on each side of it, where React's leaves nothing. Nothing is said
 * where a layout has no such part.
 */
function emptyRule({ nodes }: CodeTree, indent = ""): string[] {
  const names = new Set<string>();
  const walk = (node: CodeNode, apart: boolean) => {
    const part = node.html.startsWith("clover-");
    if (part && apart && !node.children?.length && !VIEWS.has(node.html))
      names.add(`${indent}${node.html}:empty`);
    const own = !part || node.html === "clover-root";
    node.children?.forEach((child) => walk(child, own));
  };
  nodes.forEach((node) => walk(node, false));
  if (!names.size) return [];
  return [
    `${indent}/* A part with nothing to show takes no room. */`,
    `${[...names].join(",\n")} {`,
    `${indent}  display: none;`,
    `${indent}}`,
  ];
}

/** The stylesheet: the layout's own rules, after a word on what it is for. */
const stylesheetOf = (rules: string[]) =>
  [
    [
      "/*",
      " * This layout's own styles, by class: the React, web components and JavaScript",
      " * files give each element its class. Clover's elements bring their own styles; set",
      " * Clover's variables here to change its colors, fonts and sizes:",
      ` * ${VARIABLES}`,
      " */",
    ].join("\n"),
    ...rules,
  ].join("\n\n");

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

/**
 * A whole page that works by itself, opened from a folder or put on any server: Clover's
 * web components from jsDelivr, and the layout's markup in its `main`, its styles where
 * the markup says them, so the page needs no other file. Its own rules are what the page
 * around a layout gives it in a conversation (Clover for MCP servers' `viewer.css`), so
 * the page is what was shown there (Mat, 2026-12-21):
 *
 *   - its font, on `html`, which Clover's text takes (the docs' Fonts page): the
 *     system's, where a page left alone would be in the browser's serif, its lines set
 *     to be read;
 *   - its layout's ground (`groundOf`);
 *   - no margins of the browser's on a title or a paragraph, whose room is the layout's
 *     to give (`space.ts`), or Clover's own: in Clover's layer, with no specificity, so
 *     any rule of Clover's there wins (its styles go first in the head, so a layer of the
 *     page's own would come after them, and win);
 *   - no room for a part with nothing to show (`emptyRule`);
 *   - the room Clover gives a region (`--clover-inset`) around a layout of parts, in
 *     place of the browser's margin. The Viewer has its own, to the window's edges.
 */
function pageOf(tree: CodeTree, title: string, viewer: boolean) {
  const empty = emptyRule(tree, "      ");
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
    "    <style>",
    "      /* Clover's text takes the page's font: change it here. */",
    "      html {",
    "        font-family: system-ui, sans-serif;",
    "        line-height: 1.5;",
    ...groundOf(tree).map((each) => `        ${each}`),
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
    ...(empty.length ? ["", ...empty] : []),
    ...(viewer
      ? []
      : [
          "",
          "      /* The room around the layout, as Clover leaves around its own. */",
          "      main {",
          "        padding: var(--clover-inset, 1.618rem);",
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

/** Words as a list says them: "a", "a and b", "a, b and c". */
const listed = (words: string[]) =>
  words.length < 2
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

const contentOf = (files: ExportedFile[]) =>
  files.reduce((sum, file) => sum + file.content.length, 0);

/** Whether an answer that holds these files, handed twice, is within `ANSWER_ROOM`. */
const hasRoom = (files: ExportedFile[]) =>
  JSON.stringify(files).length * 2 <= ANSWER_ROOM;

/** The files `json` alone asks for, written closely. */
const jsonAlone = (layout: Layout, title?: string) => {
  const { own, resources } = jsonFiles(layout, title, true);
  return [own, ...resources];
};

/** That resources' own files are left out, and how to have them. */
function leftOut(files: ExportedFile[], layout: Layout, alone: boolean): Issue {
  const paths = listed(files.map(({ path }) => path));
  const many = files.length > 1;
  return {
    level: "note",
    at: "formats",
    says: `Left out ${paths}, to keep the answer short enough to read: the same ${many ? "resources are" : "resource is"} \`${layout.resources ? "resources" : "resource"}\` in clover-layout.json. To publish ${many ? "one" : "it"}, save ${many ? "it as a file of its own" : `that as ${paths}`}${alone ? ", or ask for `json` alone" : ""}.`,
  };
}

/**
 * What to do where the files are more than an answer holds: each one's size, and the
 * formats that fit when asked for alone. Of `json`, the layout's own file is enough.
 */
function tooLong(files: ExportedFile[]): Issue {
  const fits = [...new Set(files.map(({ format }) => format))].filter(
    (format) =>
      contentOf(files.filter((file) => file.format === format)) <= CONTENT_MOST,
  );
  const sizes = files.map(
    ({ path, content }) => `${path} ${figure(content.length)}`,
  );
  return {
    level: "error",
    at: "formats",
    says: `These files would hold ${figure(contentOf(files))} characters, more than an answer holds (${figure(CONTENT_MOST)}), as each writes out the resource given as JSON (${sizes.join(", ")}). ${
      fits.length
        ? `Each of these fits when asked for alone: ${fits.join(", ")}. Ask for one at a time, or publish the resource and give its address in its place.`
        : "None fits alone. Publish the resource, and give its address in its place."
    }`,
  };
}

/** A layout's code in one flavor, as `clover_compose_layout` writes it. */
const codeOf = (tree: CodeTree, flavor: Flavor) =>
  textOf(codeLines({ ...tree, component: COMPONENT }, [], {}, flavor));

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
  const checked = checkLayout(rest);
  if (!formats.length)
    return { ok: false, issues: [...notes, ...checked.issues] };
  if (!checked.ok || !checked.layout)
    return { ok: false, issues: [...checked.issues, ...notes] };
  const layout = checked.layout;
  notes.unshift(...checked.issues);

  const wants = new Set<ExportFormat>(formats);
  const tree = treeOf(layout);
  /*
   * With the stylesheet, the files that hold the markup take their styles from it. A
   * layout with no styles of its own has none to write: Clover's elements bring theirs.
   */
  const { tree: withClasses, rules } = classed(tree);
  const empty = emptyRule(tree);
  const styled = wants.has("css") && rules.length > 0;
  if (wants.has("css") && !styled)
    notes.push({
      level: "note",
      at: "formats",
      says: `No stylesheet: this layout has no styles of its own, and Clover's elements bring theirs. Clover's variables change its colors, fonts and sizes: ${VARIABLES}`,
    });
  const marked: CodeTree = styled
    ? {
        ...withClasses,
        imports: [...(withClasses.imports ?? []), `import "./${STYLESHEET}";`],
      }
    : tree;
  const title =
    typeof titled === "string" && titled.trim()
      ? titled.trim().slice(0, TITLE_MOST)
      : undefined;

  const files: ExportedFile[] = [];
  if (wants.has("html")) {
    files.push({
      path: "index.html",
      format: "html",
      type: "text/html",
      about: `A whole page that works by itself: open it in a browser, or put it on any server. It loads Clover ${version} from jsDelivr.`,
      content: `${pageOf(tree, title ?? UNTITLED, isViewer(layout))}\n`,
    });
    if (!title)
      notes.push({
        level: "note",
        at: "title",
        says: `index.html is titled "${UNTITLED}": give \`title\`, what the page shows, so its tab and its bookmarks say so.`,
      });
  }
  if (wants.has("react"))
    files.push({
      path: `${COMPONENT}.jsx`,
      format: "react",
      type: "text/javascript",
      about: `A React component, its default export: save it, and render <${COMPONENT} />.${styled ? ` It imports ${STYLESHEET}.` : ""}`,
      content: `${codeOf(marked, "react")}\n`,
    });
  if (wants.has("web-components"))
    files.push({
      path: "clover-layout.html",
      format: "web-components",
      type: "text/html",
      about: `Clover's web components, for a page built with a bundler: the script that loads them, then their markup.${styled ? ` It links ${STYLESHEET}.` : ""}`,
      content: `${[
        ...(styled
          ? [`<link rel="stylesheet" href="${STYLESHEET}" />`, ""]
          : []),
        codeOf(marked, "html"),
      ].join("\n")}\n`,
    });
  if (styled)
    files.push({
      path: STYLESHEET,
      format: "css",
      type: "text/css",
      about:
        "The layout's own styles, by class, which the React, web components and JavaScript files give its elements.",
      content: `${stylesheetOf([...rules, ...(empty.length ? [empty.join("\n")] : [])])}\n`,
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
  const withJson = (close: boolean, whole = true) => {
    if (!wants.has("json")) return files;
    const { own, resources } = jsonFiles(layout, title, close);
    const page = files.filter(({ format }) => format === "html");
    const code = files.filter(({ format }) => format !== "html");
    return [...page, own, ...code, ...(whole ? resources : [])];
  };
  let written = withJson(false);
  if (!hasRoom(written)) written = withJson(true);
  if (!hasRoom(written)) {
    const left = written.slice(withJson(true, false).length);
    if (left.length) {
      const alone = formats.length > 1 && hasRoom(jsonAlone(layout, title));
      notes.push(leftOut(left, layout, alone));
      written = withJson(true, false);
    }
  }

  if (contentOf(written) > CONTENT_MOST)
    return { ok: false, issues: [tooLong(written)] };

  const installs = ["react", "web-components", "js"] as const;
  return {
    ok: true,
    files: written,
    ...(installs.some((format) => wants.has(format)) && {
      install: "npm install @nulib/clover",
    }),
    notes,
  };
}
