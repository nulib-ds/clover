import {
  type LayoutNode,
  type Issue,
  type Layout,
  annotationsGiven,
  isViewer,
  nodesOf,
  inPassages,
  pdfNotes,
  tileNotes,
  titled,
  wayOnNotes,
  withElements,
} from "docs/lib/compose/layout";
import { labelOf } from "docs/lib/compose/fit";
import { isBeside } from "docs/lib/compose/several";
import { linkCarrying, linkTo, openIn } from "docs/lib/compose/carried";
import {
  type Place,
  type Step,
  LAYOUT_FILE,
  isNearby,
  listed,
  placeOf,
  stepsFor,
} from "docs/lib/compose/online";
import {
  type FileThere,
  type PublishedFile,
  filesThere,
  leftBefore,
  namedAndHeld,
  manifestsNamed,
  onlyNamed,
  published,
  workUnnamed,
} from "docs/lib/compose/published";
import {
  addressOf,
  isWebAddress,
  jsonOf,
  wholeOf,
} from "docs/lib/compose/read-resource";
import { type Several, countOf, runsOf } from "docs/lib/compose/runs";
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

/**
 * The formats a layout is exported in, as they are asked for, the least to do first: a link
 * is no file, and asks nothing of whoever sends it (Mat, 2026-12-31: "I also want degrees of
 * export/deploy.").
 */
export const EXPORT_FORMATS = [
  "link",
  "html",
  "json",
  "react",
  "web-components",
  "css",
  "js",
] as const;

export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ExportedFile {
  /** Where it goes, in a folder of its own: `CloverLayout.jsx`. */
  path: string;
  format: Exclude<ExportFormat, "link">;
  /** Its media type, as a download names it. */
  type: string;
  /** What it is, and how it is used, in a sentence or two. */
  about: string;
  content: string;
}

/**
 * Where the files are once they are online, and what puts them there (Mat, 2026-12-31:
 * "how would a layperson do this?"): before the files in an answer, as it is what a
 * person is told, and what a long answer must not lose.
 */
export interface Online {
  /**
   * What a person does to put the files there, in order, then opens and shares: the page,
   * and the annotations by an address of their own.
   */
  steps?: Step[];
  /** Each file's web address, by its path: the page's is its folder's. */
  addresses?: Record<string, string>;
  /**
   * With no site, or where a `link` is asked for: what opens the work in Clover, on its own
   * site, now (`linkTo`), or the annotations made on it, where they are few, which it carries
   * (`linkCarrying`).
   */
  open?: string;
}

export type Exported =
  | {
      ok: true;
      online?: Online;
      /** What to say and ask of the files, before them: a long answer is cut at its end. */
      notes: Issue[];
      /** What a project installs for the React, web components and JavaScript files. */
      install?: string;
      /**
       * The files, those that go online first: the page, its annotations, and any other
       * resource given whole; then the layout's own file, which brings it back to change;
       * then the code, for a page of one's own.
       */
      files: ExportedFile[];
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

/** A layout, as far as what it gives a page to read goes. */
interface Reads {
  resource?: unknown;
  resources?: readonly unknown[] | null;
  parts?: LayoutNode[] | null;
}

/** What it gives: its works, and those of its parts and of a story's passages. */
export const worksGiven = ({
  resource,
  resources,
  parts,
}: Reads): unknown[] => [
  resource,
  ...(resources ?? []),
  ...nodesOf(parts ?? []).flatMap(({ props }) => [
    props?.iiifContent,
    props?.manifestId,
  ]),
];

/**
 * What a page reads from other sites as it opens, or as it is read, by address: each work a
 * layout, a part of its own or a story's passage names, by its address or a content state,
 * and those that a Collection or annotations given whole name, a member or the Manifest they
 * are on. A Manifest given whole is in the page itself.
 */
export function worksRead(layout: Reads): string[] {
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
  for (const each of worksGiven(layout)) {
    const address = addressOf(each);
    if (address) found.add(address);
    const whole = wholeOf(each);
    if (/Collection|Annotation/.test(String(whole?.type ?? whole?.["@type"])))
      follow(whole);
  }
  return [...found];
}

/**
 * Why nobody else's browser reads a work by its address, where the address says so itself,
 * and what to give in its place. Clover's site and GitHub's are at `https://`, from where a
 * browser reads nothing at `http://` (mixed content): a conversation shows such a work, as
 * its server reads it, and the page of it would open on an error (2026-12-31).
 */
const unreadAt = (at: string, whose: string): Unread | undefined => {
  const { protocol, hostname } = new URL(at);
  return isNearby(hostname)
    ? {
        why: `only the user's own computer or network answers at ${whose} address`,
        give: "the address it is published at, or its JSON",
      }
    : protocol === "http:"
      ? {
          why: `${whose} address starts with http://, which no browser lets a page at https:// read`,
          give: "its https:// address, if its site has one",
        }
      : undefined;
};

const unreadable = (work: string) => unreadAt(work, "the work's");

interface Unread {
  why: string;
  give: string;
}

/**
 * The same, said of what is to go online: a page, and where one was asked about, a link to
 * it now (`linking`), or annotations alone, whose own address then opens them nowhere.
 */
const unreadableNote = (
  reads: readonly string[],
  page: boolean,
  linking: boolean,
): Issue | undefined => {
  const unread = reads.map(unreadable).find(Boolean);
  return (
    unread && {
      level: "note",
      at: "resource",
      says: `Online, ${
        page
          ? `a page with this opens on "Error loading resource."${linking ? ", and so would a link to it now" : ""}`
          : "Clover can't open these annotations over the work"
      }, as ${unread.why}. Give ${unread.give}.`,
    }
  );
};

/**
 * And of annotations the page reads there beside its work, of which it has none: it shows
 * the work alone, and says nothing of it (2027-01-01).
 */
const unmarkedNote = (layout: Layout): Issue | undefined => {
  const why = (each: string) => unreadAt(each, "their")?.why;
  const at = annotationsGiven(layout)
    .flatMap((each) => onlyNamed(each) ?? [])
    .find((each) => isWebAddress(each) && why(each));
  return at === undefined
    ? undefined
    : {
        level: "note",
        at: "annotations",
        says: `Online, a page with this shows none of the annotations at ${at}, and says nothing of it, as ${why(at)}. Give their JSON in place of that address, and the page holds them.`,
      };
};

/** Whether annotations at an address, or what has some, open from it in Clover's own site. */
const opensOnline = (each: PublishedFile | FileThere, reads: string[]) => {
  const on = "json" in each ? manifestsNamed(each.json) : reads;
  return (
    each.opens &&
    ![each.address ?? "", ...on].some(
      (address) => isWebAddress(address) && unreadable(address),
    )
  );
};

/**
 * Said of a page that reads its work from its site as it opens. A site may refuse a browser
 * what it gave Clover's server: one's bot check did (2026-12-30), and nobody was told.
 */
const OPEN_ONCE =
  'Open it once where it will be: it says "Error loading resource." if the work\'s own site refuses it to other pages.';

/**
 * And of one with a Map. A page opened from a folder is given no module worker by Chromium,
 * and MapLibre's is one (`packages/clover/src/components/Map/MapView.tsx`), so the map waits
 * for it, and nothing on the page says so. Firefox and Safari show it.
 */
const MAP_IN_A_FOLDER =
  "In Chrome or Edge, its map stays empty until the page is online.";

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
    ...of(["color"], COLOR),
  ];
}

/** How tall the line under the Viewer is that links to the annotations' own file. */
const LINK_LINE = "2.618rem";

/** A file of annotations a page is online with: one kept there alone has no words here. */
type Linked = Pick<PublishedFile, "path"> & Partial<PublishedFile>;

/**
 * A line under what is shown, with a link to each file of annotations a page is online
 * with, by its label: so whoever opens the page finds the annotations themselves, to read
 * in another viewer or to cite (Mat, 2026-12-31: "we should always make sure the
 * annotation share is available"). Its words are the page's color, as its ground is a
 * layout's own.
 */
function annotationsLine(files: readonly Linked[], viewer: boolean) {
  if (!files.length) return undefined;
  const links = files.map(({ path, json }, at) => {
    const label = labelOf(json?.label) ?? {};
    const said = wordsIn(label);
    const [language = "none"] = Object.keys(label);
    // In another language than the page's own words, and said to be (WCAG 3.1.2).
    const marked = /^(?!(?:en|none)\b)[a-z]{2,8}(?:-[a-z\d]{1,8})*$/i.test(
      language,
    );
    const words = !said
      ? files.length > 1
        ? `Annotations ${at + 1}`
        : "These annotations"
      : marked
        ? `<span lang="${language}">${escaped(said)}</span>`
        : escaped(said);
    return `<a href="${path}">${words}, as IIIF data</a>`;
  });
  return {
    markup: [
      '      <p class="annotations-files">',
      ...links.map((link) => `        ${link}`),
      "      </p>",
    ],
    rules: [
      "",
      "      /* The annotations' own file, linked for anyone to read or cite. */",
      "      .annotations-files {",
      "        align-items: center;",
      "        box-sizing: border-box;",
      "        display: flex;",
      "        flex-wrap: wrap;",
      "        font-size: 0.875rem;",
      "        gap: 0.618rem 1.618rem;",
      `        margin: ${viewer ? "0" : "1.618rem 0 0"};`,
      ...(viewer
        ? [
            `        min-block-size: ${LINK_LINE};`,
            "        padding-inline: var(--clover-inset, 1.618rem);",
          ]
        : []),
      "      }",
      "",
      "      .annotations-files a {",
      "        color: inherit;",
      "      }",
    ],
  };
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
 *
 * Written for a place online, it links to its annotations' own files (`annotationsLine`).
 */
const FALLBACK = ", system-ui, sans-serif";

function pageOf(layout: Layout, title: string, annotations: readonly Linked[]) {
  const tree = treeOf(titling(layout));
  const look = lookOf(layout);
  const viewer = isViewer(layout);
  // The one template whose height is its own, and not what it holds.
  const template = viewer && !layout.resources && layout.viewer.template;
  const fills = template === "Document";
  const line = annotationsLine(annotations, viewer);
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
          `        --clover-template-document-height: ${line ? `calc(100dvh - ${LINK_LINE})` : "100dvh"};`,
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
    ...(line?.rules ?? []),
    "    </style>",
    "  </head>",
    "  <body>",
    "    <main>",
    ...markup,
    ...(line?.markup ?? []),
    "    </main>",
    "  </body>",
    "</html>",
  ].join("\n");
}

/* ── The layout as JSON ─────────────────────────────────────────────────────────── */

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
 * (2026-12-21: given back by itself, it lost the title), and where it is online, so what
 * is changed later is written for the same place. Over lines throughout, or, where the
 * files run long, a resource written `close`.
 */
function layoutFile(
  given: Layout,
  title: string | undefined,
  place: Place | undefined,
  close: boolean,
  /** The files it reads at their addresses, holding no copy: what comes back with it. */
  reads: readonly string[] = [],
): ExportedFile {
  const { numbered, ...layout } = given;
  delete layout.site;
  const opened = (each: string | undefined) => jsonOf(each) ?? each;
  const data = {
    ...(title && { title }),
    ...(place && { site: place.kept }),
    ...(numbered && { numbered }),
    ...layout,
    ...(layout.resource !== undefined && {
      resource: opened(layout.resource),
    }),
    ...(layout.resources && { resources: layout.resources.map(opened) }),
  };
  return {
    path: LAYOUT_FILE,
    format: "json",
    type: "application/json",
    about: [
      reads.length
        ? `The layout itself, which reads ${listed(reads)} from ${reads.length > 1 ? "their addresses" : "its address"}. Attach ${reads.length > 1 ? "them all" : "both"} to a conversation to change this later: Clover's tools take them as they are.`
        : "The layout itself. Attach it to a conversation to change this later: Clover's tools take it as it is.",
      place
        ? "It goes online with the others so that it isn't lost, and nothing there reads it."
        : "Keep it.",
    ].join(" "),
    content: `${close ? closeLayout(data) : JSON.stringify(data, null, 2)}\n`,
  };
}

/** A resource given whole, as a file of its own: annotations made, or another resource. */
function resourceFile(
  {
    path,
    type = "resource",
    annotations,
    annotated,
    json,
    address,
  }: PublishedFile,
  close: boolean,
): ExportedFile {
  const what = annotations
    ? "The annotations"
    : `The ${type}${annotated ? ", with the annotations in it" : ""}`;
  return {
    path,
    format: "json",
    type: "application/json",
    about: address
      ? `${what}, as IIIF. Once this file is online, anyone can ${annotations ? "read or cite them" : "open or cite it"} at ${address}.`
      : annotations
        ? `${what}, as IIIF, in a file of their own. Keep it, give it to someone, or put it online.`
        : `${what}, as IIIF. Once this file is online, its address can take its place in the layout.`,
    content: `${close ? closeJson(json) : JSON.stringify(json, null, 2)}\n`,
  };
}

/**
 * What a file is, without what its `about` says of putting it online: for one that would
 * show nothing there, as the site its work is on lets no other page read it (`closed.ts` in
 * the server). It was told to people under the words that it would open on an error.
 */
export const aboutKept = (about: string) =>
  about
    .split(/(?<=\.) (?=[A-Z])/)
    .filter((each) => each !== OPEN_ONCE && !/\bonline\b/.test(each))
    .join(" ");

/* ── The export ─────────────────────────────────────────────────────────────────── */

/**
 * The formats asked for, in their order, and those not known. With none asked for, all of
 * them; or, for a place online, what goes there: the page and the layout's own file, each
 * with its annotations.
 */
function formatsOf(given: unknown, online: boolean) {
  if (given === undefined || (Array.isArray(given) && !given.length))
    return {
      formats: EXPORT_FORMATS.filter(
        (format) => !online || ONLINE.includes(format),
      ),
      unknown: [] as string[],
    };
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

/** Whether an answer of these files and their steps, handed twice, is within `ANSWER_ROOM`. */
const hasRoom = (answer: { online?: Online; files: ExportedFile[] }) =>
  JSON.stringify(answer).length * 2 <= ANSWER_ROOM;

/**
 * That resources' own files are left out, where the rest hold the same (`holders`), and how
 * to have them: saved from the layout's file, or as `json` alone, where that has room for
 * both (`alone`), or for a place, where only its own file holds each.
 */
const leftOut = (
  files: readonly PublishedFile[],
  holders: readonly string[],
  alone: boolean,
): Issue => {
  const several = files.length > 1;
  const [it, save, own] = several
    ? ["them", "save each", "files of their own"]
    : ["it", "save it", "a file of its own"];
  const kept = holders.includes(LAYOUT_FILE);
  const says = kept
    ? `${LAYOUT_FILE} holds the same JSON. To publish ${it}, ${save} from there under that name${alone ? ", or ask for `json` alone" : ""}.`
    : `${listed(holders)} ${holders.length > 1 ? "hold" : "holds"} the same. For ${own}, ${alone ? "ask for `json` alone" : "give `site`, where it will all be online"}.`;
  return {
    level: "note",
    at: "formats",
    says: `Left out ${listed(files.map(({ path }) => path))}, to keep the answer short enough to read: ${says}`,
  };
};

/** What goes online: a page, and the layout's own file, kept to change it by. */
const ONLINE: readonly string[] = ["html", "json"];

/**
 * How annotations too long for one answer go in several. A set that has a file there
 * already (`known`) stays as it is, by its address, and only what is added goes beside it:
 * told to halve it, an assistant took a third of it out of its file, each a number someone
 * may have cited, and was then refused the address it had been told to give (2027-01-01).
 */
function inSets(known: readonly PublishedFile[]) {
  if (!known.length)
    return "Make two sets of the annotations. With `site`, export the first alone, as `json`. Then put that file's address in its place, with the second set beside it, and export again.";
  const [addresses, their, them] =
    known.length > 1
      ? ["their addresses", "their", "them"]
      : ["its address", "its", "it"];
  return `Give ${listed(known.map(({ path }) => path))} by ${addresses}, ${listed(known.map(({ address }) => `\`${address}\``))}, in place of ${their} JSON, with only those you add in a set of their own beside ${them}, and export again. Where you changed one that is in ${them}, export that file alone first, as \`json\`, with none added.`;
}

/**
 * What to do where the files are more than an answer holds: each one's size, and which of
 * the formats asked for `fits` alone, each found by writing it, as for a place one may
 * read there what the others would hold. What makes them long is annotations or another
 * resource given as JSON, which for a place online is in one file alone, or the layout's
 * own words.
 */
function tooLong(
  files: ExportedFile[],
  asked: readonly ExportFormat[],
  {
    long,
    placed,
    known,
  }: {
    long: "annotations" | "resource" | "words";
    placed: boolean;
    known: readonly PublishedFile[];
  },
  fits: (more: { formats: readonly string[]; site?: string }) => boolean,
): Issue {
  // What goes online first, as it is what most ask for.
  const alone =
    asked.length > 1
      ? asked.filter((format) => fits({ formats: [format] }))
      : [];
  const together =
    asked.length > ONLINE.length &&
    ONLINE.every((format) => (asked as readonly string[]).includes(format)) &&
    fits({ formats: ONLINE });
  const what = `the ${long}`;
  const way = {
    annotations: alone.length ? "Ask for one at a time." : inSets(known),
    resource: `${alone.length ? "Ask for one at a time, or publish" : "Publish"} the resource and give its address in its place.`,
    words: alone.length
      ? "Ask for those you need."
      : "Give the layout fewer words, or tell it as two pages.",
  }[long];
  const sizes = files.map(
    ({ path, content }) => `${path} ${figure(content.length)}`,
  );
  const how = [
    alone.length
      ? `Each of these fits when asked for alone: ${alone.join(", ")}.`
      : asked.length > 1 && "None fits alone.",
    together &&
      "`html` and `json` fit together, and are all a page online needs.",
    way,
    // Any place will do to find out: what is written for one is as long for another.
    long !== "words" &&
      !placed &&
      fits({ formats: asked, site: "nulib/page" }) &&
      `To put it all online, give \`site\`: each file then reads ${what} there, and only ${long === "annotations" ? "their" : "its"} own holds ${long === "annotations" ? "them" : "it"}.`,
  ];
  return {
    level: "error",
    at: "formats",
    says: `These files would hold ${figure(contentOf(files))} characters, more than an answer holds (${figure(CONTENT_MOST)}), as each writes out ${long === "words" ? "all the layout says" : `${what} given as JSON`} (${sizes.join(", ")}). ${how.filter(Boolean).join(" ")}`,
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

/** The first words of a text or a label, as a title is said by. */
function wordsIn(given: unknown): string | undefined {
  const [said] = Object.values(labelOf(given) ?? {}).flat();
  return said?.trim().slice(0, TITLE_MOST) || undefined;
}

/**
 * Said first of files written for a place: whose it is, before anything is put there, as
 * a name spelled otherwise is someone else's site; what is public once it is; and that the
 * steps are a person's own, as they are, with a tool that could do them used on a yes to
 * what it would write. Asked, a model gave steps of its own for a host nobody had chosen
 * (2026-12-31: four of five did).
 */
const writtenFor = (
  { folder, github }: Place,
  whole: PublishedFile | undefined,
  changed: boolean,
): Issue => ({
  level: "note",
  at: "site",
  says: [
    `These files are written for ${folder}, and this tool puts nothing there. Say that address to the user, and ask whether it is theirs: a name one letter off is someone else's. If it isn't, give this tool what you gave it here, with the right \`site\`.`,
    "Then give them `online.steps` as they are, each with its link, and add none.",
    `What they put there is public, and takes the place of any file there of the same name. Have them read the work's rights and its credit first${whole ? `, and ask whether the whole ${whole.type ?? "resource"} may be public` : ""}.`,
    github &&
      "With a tool that writes to GitHub, do it for them only once they say yes to that repository and these files.",
    changed &&
      `To change it later, in this conversation too, change the JSON of this ${LAYOUT_FILE}, and give this tool all of it, not an earlier \`layout\`: it keeps the address, and each annotation's number, which someone may have cited.`,
  ]
    .filter(Boolean)
    .join(" "),
});

/**
 * Said of annotations that had no number at their address before: right of a first export,
 * and of one begun again from their words alone, a citation's number come to be another's.
 * Two of three did that, one with the file it had made pasted in front of it (2026-12-31).
 */
const numberedAnew = (paths: readonly string[]): Issue => ({
  level: "note",
  at: "numbered",
  says: `The annotations in ${listed(paths)} are numbered anew. If they are online there already, someone may have cited one by its number: make this call again with the JSON of the ${LAYOUT_FILE} from before, changed, or as you made it, with the \`id\` each has there, and none on one you add, so that each keeps its number.`,
});

/**
 * Numbers as a sentence lists them: "#1, #2, and #3", or "#4 to #12"; and of many runs of
 * them, the first three and how many more numbers.
 */
const numbersSaid = (numbers: readonly Several[]) =>
  listed(
    numbers.map((each) =>
      typeof each === "number" ? `#${each}` : `#${each[0]} to #${each[1]}`,
    ),
    countOf(runsOf(numbers.slice(3))),
  );

/** The first of them. */
const firstOf = ([first]: readonly Several[]) =>
  typeof first === "number" ? first : first[0];

/**
 * Said of annotations none of which has a number there, where the layout says that some were
 * given: those online would be written over, each cited number with them. An assistant asked
 * to add one that gave back that one alone did so, and one that wrote a page again with no
 * `id`s, told to give them after, was then asked for three that there had never been
 * (2027-01-01). So none of it is written: others in their place go in a file beside it. Each
 * is named as the layout has it, where the page goes to another place (`moved`): by the
 * address it was to have there, it no longer said where it had been cited.
 */
const begunAgain = (
  { path, address, moved = address, missing = [] }: PublishedFile,
  numbered: Layout["numbered"] = {},
): Issue => {
  const folder = address!.slice(0, address!.lastIndexOf("/") + 1);
  const fileOf = (count: number) => `${folder}annotations-${count}.json`;
  let next = 2;
  while (Object.hasOwn(numbered, fileOf(next))) next += 1;
  return {
    level: "error",
    at: "annotations",
    says: `${path} has ${numbersSaid(missing)} already, as this layout's \`numbered\` says, and none of these says that it is one of them, so each would be gone. Give those, changed or not, each with its \`id\` (\`${moved}#${firstOf(missing)}\`), and leave it out of one you add. For others in their place, give their page an \`id\` of its own, \`${fileOf(next)}\`, and those stay online as they are.`,
  };
};

/** Said of a file that a layout only names, with some of what is in it beside that. */
const heldBeside = (address: string): Issue => ({
  level: "error",
  at: "annotations",
  says: `This layout reads ${address} there, and has some of its annotations beside it too. To change one, give the layout that file's JSON in place of its address, and change it there.`,
});

/**
 * Said once of files of annotations that the page had, and has no more: those of its folder,
 * or those it had in another place (`isElsewhere`), by their addresses, which a page that
 * went from there is to have with it, and not read there.
 */
const offPage = (paths: readonly string[], isElsewhere: boolean): Issue => {
  const [are, stay, they, their, addresses, them] =
    paths.length > 1
      ? ["are", "stay", "they were", "their", "addresses", "them"]
      : ["is", "stays", "it was", "its", "address", "it"];
  return {
    level: "note",
    at: "annotations",
    says: `${listed(paths)} ${are} on this page no more, and ${stay} online as ${they}, as an export takes nothing down. Unless the user means that, give ${their} JSON${isElsewhere ? "" : `, or ${their} ${addresses},`} again where the layout had ${them}.`,
  };
};

/**
 * Said of annotations that came back with the numbers they have online, where some that may
 * be there are not among them, or nothing says the last number given there (`after`). One
 * corrected by its `id` alone was written as the whole of its file, and the last taken out,
 * its number went to the next (2027-01-01). One that a person took out is said so once: the
 * layout keeps what each file is without. The `id` to give is as it is there: one left out
 * as a page went to another address was given by the one it had before, and took a new number.
 */
const numberedOn = ({
  path,
  address,
  after,
  missing = [],
}: PublishedFile): Issue => {
  const few = numbersSaid(missing);
  const [that, it, its] =
    countOf(runsOf(missing)) === 1
      ? ["that number", "it", "with its"]
      : ["those numbers", "them", "each with its"];
  return {
    level: "note",
    at: "numbered",
    says:
      after === undefined
        ? `${path} is without ${few} now: where it is online already, this takes its place, and nothing will be at ${that}. Unless the user means to take ${it} out, give ${it} too, ${its} \`id\` there (\`${address}#${firstOf(missing)}\`).`
        : `${path} holds these annotations alone${few ? `, without ${few}` : ""}, and takes the place of the one online: any other that is there will be gone. Unless the user means to take them out, make this call again as you made it, with those too, each with its \`id\`. Nothing here says which number was the last given there either: if one taken out had a higher than #${after}, the next one made takes it, though someone may have cited it. The ${LAYOUT_FILE} from before has it: if there is one, give this tool its JSON, changed.`,
  };
};

/**
 * Said of a number the layout had as gone, which one of these has again by its `id` alone.
 * It may be the one that was taken out; but an assistant that added one, and wrote the next
 * number it knew of, gave it what the other had been cited by, with no word (2027-01-01).
 */
const backAgain = ({ path, again = [] }: PublishedFile): Issue => ({
  level: "note",
  at: "numbered",
  says: `${path} has ${numbersSaid(again)} again, which it was without. A number is for the annotation that had it before, as someone may have cited it: if one is new, make this call again with its \`id\` left out, and it takes the next.`,
});

/**
 * Said of a page that is somebody else's, and goes online with a person's own: whose it is,
 * and what to do where it is theirs after all, from a place nothing here speaks of.
 */
const copied = ({ path, from, type }: PublishedFile): Issue => ({
  level: "note",
  at: "annotations",
  says: `${path} is a copy of the annotations at ${from}, and says so (\`via\`): ask the user whether they may publish it. What they add goes in a set of their own.${
    // None is added to a list of Presentation 2's, nor to an AnnotationCollection.
    type === "AnnotationPage"
      ? ` If that address was theirs, give this tool the ${LAYOUT_FILE} from there with this \`site\`, or take \`via\` off the page in this one, and it is theirs to add to.`
      : ""
  }`,
});

/**
 * Said with a file of annotations. Asked what to send a colleague whose viewer is another,
 * both models that were said that any viewer opens one (2026-12-31), and few do.
 */
const OTHER_VIEWERS: Issue = {
  level: "note",
  at: "files",
  says: "Few viewers but Clover open annotations by themselves. To show these in another, whoever runs it names their address, once they are online, in `annotations` on the work's Canvas, in a Manifest of its own.",
};

/** Said where a place was given, and code alone asked for, which goes nowhere there. */
const NONE_GO: Issue = {
  level: "note",
  at: "site",
  says: "None of these files goes at `site`: the code goes in the user's own project. `html` and `json` are what go online there.",
};

/**
 * What opens a layout's work now, or its annotations over it, from Clover's own site: a
 * link, or why there is none. Asked for one, a model could only say that there was none
 * (2026-12-31). `kept` is what the layout holds whole that a link has to carry.
 */
function linkOf(
  layout: Layout,
  kept: readonly PublishedFile[],
  reads: readonly string[],
): { open?: string } & Partial<Unread> {
  const [first, ...more] = kept.filter(
    ({ annotations, annotated }) => annotations && annotated,
  );
  const named = annotationsGiven(layout).some(
    (each) => typeof each === "string",
  );
  if (more.length || (first && named))
    return { why: "they are in more than one set" };
  if (named)
    return {
      why: "it reads its annotations from an address of their own, which a link to the work would leave out",
    };
  if (first && (!first.opens || kept.length > 1))
    return {
      why:
        first.opens || kept.some(({ needed }) => needed)
          ? "the work they are on is not online itself"
          : "they don't say which published Manifest their Canvas is in",
    };
  if (!first && (layout.resources?.length ?? 0) > 1) {
    // Each alone, said here: asked for one link to two prints, a model had no other to give.
    const each = layout
      .resources!.filter(
        (work) => !worksRead({ resource: work }).some(unreadable),
      )
      .flatMap((work) => linkTo(work) ?? []);
    return {
      why: `a link opens one work alone${each.length ? `. Each${each.length < layout.resources!.length ? " that is published" : ""} ${ITS_OWN} ${each.map((link) => `\`${link}\``).join(", ")}` : ""}`,
    };
  }
  const unread = reads.map(unreadable).find(Boolean);
  if (unread) return unread;
  const open = first ? linkCarrying(first.json) : linkTo(layout.resource);
  if (open) return { open };
  return {
    why: first
      ? first.type === "AnnotationPage"
        ? "they are more than a link can hold"
        : "a link holds only an AnnotationPage"
      : !layout.resource
        ? "the layout names no one work"
        : wholeOf(layout.resource)
          ? "it shows a work given as JSON, which is not online itself"
          : "its address is more than a link can hold",
  };
}

/** Said before the link of each of several works, where one for them all was asked for. */
const ITS_OWN = "has its own:";
/**
 * The same, with no link to these, which no other site can read, or which are not there:
 * only a server can tell. Each goes by the work it opens, as one to a place in that work
 * does: two places in one record that its library keeps to itself each had a link, said to
 * be its own (2027-01-01). Where none is left, nothing is said of each having one.
 */
export const unlinked = (says: string, works: readonly string[]) =>
  says
    .replace(/`([^`\s]+)`/g, (quoted, link: string) => {
      if (!link.startsWith(openIn(""))) return quoted;
      const opened = new URL(link).searchParams.get("iiif-content");
      const work = worksRead({ resource: opened }).find((each) =>
        works.includes(each),
      );
      return work ? `none for ${work}` : quoted;
    })
    .replace(NONE_LEFT, "");
/** What says that each has a link of its own, where every one of them has none. */
const NONE_LEFT = new RegExp(
  ` Each[^.:]* ${ITS_OWN} none for [^\`]*?\\.(?=\\s|$)`,
);

/** What a link is to do with, and for whom it opens, where nothing says it may not. */
const TO_SEND = "is a link to send now:";
const ANYONE = ", for anyone";

/**
 * What is said of a link (`linkSaid`) where only a browser can tell whether it opens, as
 * the work's site gave Clover's server no record: one note had the user open it once before
 * they sent it, and this one that it was to send now, for anyone (2027-01-01).
 */
export const toTry = (says: string) =>
  says
    .replace(TO_SEND, "is a link to try first, then send:")
    .replace(ANYONE, "");

/** Whether what is said is that there is no link to something until it is online. */
export const isUntilOnline = (says: string) =>
  /^There is no link to (?:this until it is|these annotations until they are) online, as /.test(
    says,
  );

/**
 * What is said of annotations that have an address already, which is best sent: to whom, and
 * with what link, where one opens them from it (`opens`).
 */
const namedSaid = (named: string, opens = true) =>
  `They have an address already, ${named}. If the user put them there, send that to whoever will name it in a Manifest of their own${opens ? `, and to anyone else \`${openIn(named)}\`, which opens them from it in Clover: both show` : ": it shows"} them as they are there, changed or not.`;

/** The address a note says that of. */
export const addressSaid = (says: string) =>
  /They have an address already, (\S+)\. If the user put them there/.exec(
    says,
  )?.[1];

/**
 * The same note where that link would open on an error, which only a server can tell: the
 * work they are on is one no other site reads, or they are themselves, or are not there, and
 * then the address is no use to anyone (`isRead`). It said "to anyone else" (2027-01-01).
 */
export const unnamed = (says: string, named: string, isRead: boolean) =>
  says
    .replace(namedSaid(named), () => (isRead ? namedSaid(named, false) : ""))
    .replace(/ {2,}/g, " ")
    .trim();

/** What is said of a link that there is: what it opens, and for whom. */
const sending = (annotated: boolean) =>
  `\`online.open\` ${TO_SEND} it opens ${annotated ? "these annotations, over the work," : "the work"} in Clover's Viewer, not in this layout${ANYONE}, with nothing to put online or sign up for.${annotated ? " It holds them, so whoever has it can read them, and a change to them needs a new link." : ""}`;

/** The same note with none of it, where the link is left out after all (`closed.ts`). */
export const unsent = (says: string) =>
  says.replace(sending(true), "").replace(sending(false), "").trim();

/**
 * Said of files that could go online, where no place was given: the link there is already,
 * to the work or to annotations a link holds, or why there is none; and what to ask for to
 * put the rest (`goes`) online. A link opens Clover's own Viewer, never the layout, so no
 * one is told that it does. Annotations that say they are online already (`named`) are best
 * sent by that address, as a link that holds them is a copy, and soon an old one. Where no
 * page online could read the work, what is asked for is an address that one can (`give`),
 * and never a place to put it: a person was sent to GitHub for that first (2026-12-31).
 */
const linkSaid = (
  goes: readonly string[],
  annotated: boolean,
  { open, why, give }: { open?: string } & Partial<Unread>,
  named?: string,
) =>
  [
    open
      ? sending(annotated)
      : give
        ? `There is no link to ${annotated ? "these annotations" : "this"}, as ${why}. Give ${give}.`
        : why &&
          `There is no link to ${annotated ? "these annotations until they are" : "this until it is"} online, as ${why}.`,
    named && namedSaid(named),
    !give &&
      goes.length > 0 &&
      `Where the user wants ${listed(goes)} online, ask for their GitHub username (an account is free, at https://github.com/signup), for web space where they can add files, or, where it is online already, for its address. Then export again with that as \`site\`, and after a username a folder that you name, not the user: the answer has ${goes.length > 1 ? "an address for each" : `${annotated ? "their" : "its"} address`}, and each step there.`,
  ]
    .filter(Boolean)
    .join(" ");

/**
 * Said of annotations that name no Manifest anyone can read: `all` of a set, which then
 * opens nowhere, or some of one, which are left out of it where it opens.
 */
const unplaced = (all: boolean): Issue => ({
  level: "note",
  at: "annotations",
  says: `${
    all
      ? "These annotations don't say which published Manifest their Canvas is in, so no viewer can open them by their own address."
      : "Some of these annotations don't say which published Manifest their Canvas is in, so a viewer that opens the set by its own address may leave them out."
  } Name it in each \`target\`: { "type": "SpecificResource", "source": { "id": the Canvas, "type": "Canvas", "partOf": [{ "id": the Manifest, "type": "Manifest" }] }, "selector": … }. In a Presentation 2 list, \`on\` has it: { "@type": "oa:SpecificResource", "full": the Canvas, "selector": …, "within": { "@id": the Manifest, "@type": "sc:Manifest" } }.`,
});

/** Said where a work's own address is given as the place its files go. */
const WORKS_OWN =
  "That is the work's own address. `site` is where the user's files will be: their GitHub username and a folder for the page (`nulib/van-gogh`), or a folder of web space where they can add files.";

/**
 * What a page does while what it reads online is not there, as a sentence ends: it says
 * Clover's own words for what it cannot show, or, where only annotations are missing, it
 * shows the work without them and says nothing (2026-12-31, when a page of sixty was said
 * to give an error that it never gave).
 */
const notYet = (files: readonly PublishedFile[]) =>
  files.some(({ shown }) => shown)
    ? 'says "Error loading resource."'
    : "opens without its annotations, and says nothing of them.";

/** What a page is that reads files at their addresses, and then what is to be done with it. */
const readsOf = (files: readonly { path: string }[], does: string) => [
  `A page, which reads ${listed(files.map(({ path }) => path))} from ${files.length > 1 ? "their addresses" : "its address"}.`,
  does,
];

/**
 * Said where what is long is read from its address, in place of being in the layout's file,
 * and, where it is longer still, in the page too, which is whole only once it is there.
 */
const readThere = (
  files: readonly PublishedFile[],
  { own, page }: { own: boolean; page: boolean },
): Issue => {
  const [their, that, are] =
    files.length > 1
      ? ["their addresses", "those files", "those are"]
      : ["its address", "that file", "that is"];
  const [reads, holds] = own && page ? ["read", "hold"] : ["reads", "holds"];
  return {
    level: "note",
    at: "site",
    says: [
      `To keep the answer short enough to read, ${listed([...(page ? ["index.html"] : []), ...(own ? [LAYOUT_FILE] : [])])} ${reads} ${listed(files.map(({ path }) => path))} from ${their}, and ${holds} no copy.`,
      page && `Until ${are} online, the page ${notYet(files)}`,
      own &&
        `To change the page later, bring ${that} back with ${page ? LAYOUT_FILE : "it"}.`,
    ]
      .filter(Boolean)
      .join(" "),
  };
};

/**
 * Said where the layout reads a file that is in its folder already, as one brought back
 * without the files `readThere` names does: none is written for it, and nobody is to think
 * it is gone.
 */
const readAlready = (addresses: readonly string[]): Issue => {
  const [their, them, those] =
    addresses.length > 1
      ? ["their", "they say", "those"]
      : ["its", "it says", "that"];
  return {
    level: "note",
    at: "site",
    says: `This layout reads ${listed(addresses)}, and holds no copy, so none is among these files: leave ${those} online. To change what ${them}, give the file itself in ${their} address's place.`,
  };
};

/**
 * Said where a layout only names its annotations, as `readThere` has it, and was given
 * another `site`: its page went online with none of them, or read them from the address of
 * a stranger, and no word said so (2026-12-31).
 */
const leftThere = (addresses: readonly string[]) => {
  const [these, each] =
    addresses.length > 1
      ? ["those files'", "their addresses"]
      : ["that file's", "its address"];
  return `This layout only names its annotations, at ${listed(addresses)}, where it was for before: a page at another \`site\` would have none of its own. Give the layout ${these} JSON in place of ${each}, and they go with it. To have it read them there, take ${each} out of \`numbered\`.`;
};

/** A layout's tool's input, with what is the export's own apart from the layout. */
function parted(input: unknown) {
  const given =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  const { formats, title, ...rest } = given;
  // The page's title is also what several works are together: the heading over them.
  const together =
    Array.isArray(rest.resources) && rest.resources.length > 1 && title;
  const checked = readied(together ? { ...rest, title } : rest);
  return { formats, title, site: given.site ?? undefined, checked };
}

/**
 * The work to read before an export can say which Manifest its annotations are in
 * (`workUnnamed`): `run.ts` reads it, and says so in turn if it is one.
 */
export const workToRead = (input: unknown): string | undefined => {
  const { layout } = parted(input).checked;
  return layout && workUnnamed(layout);
};

/** An address without what can differ in one of the same place: a query, and its end. */
function bare(address: string) {
  const [path] = address.split(/[?#]/, 1);
  let end = path.length;
  while (path[end - 1] === "/") end -= 1;
  return path.slice(0, end);
}

/**
 * A layout as an agent gives it, checked and, where it holds, written as the files asked
 * for (`formats`), the page titled as asked (`title`), and all of them for the place they
 * are to be online at (`site`); else what is wrong with each place, and how to put it
 * right. `manifest` is the layout's work, where it was read to say so (`workToRead`).
 */
export const exportLayout = (input: unknown, manifest?: string): Exported =>
  exportedAs(input, manifest);

/** The same; `trying` it only to learn whether it fits, so that a refusal says nothing. */
function exportedAs(
  input: unknown,
  manifest: string | undefined,
  trying = false,
): Exported {
  const { formats: asked, title: titled, site, checked } = parted(input);
  const { formats, unknown } = formatsOf(asked, site !== undefined);
  const notes: Issue[] = [];
  if (unknown.length)
    notes.push({
      level: formats.length ? "note" : "error",
      at: "formats",
      says: `${formats.length ? "Left out" : "No file for"} ${unknown.map((each) => `\`${each}\``).join(", ")}: the formats are ${EXPORT_FORMATS.join(", ")}.`,
    });
  if (!formats.length)
    return { ok: false, issues: [...notes, ...checked.issues] };
  if (!checked.ok || !checked.layout)
    return { ok: false, issues: [...checked.issues, ...notes] };
  const wants = new Set<ExportFormat>(formats);
  const coded = CODE_FORMATS.some((format) => wants.has(format));
  // A page Clover writes has the layout's title as its `h1` already (`titling`).
  const own = titling(checked.layout);
  const heading = isViewer(own)
    ? undefined
    : nodesOf(own.parts).find(({ props }) => props?.as === "h1");
  const headed = Boolean(heading);
  // A link opens the work in Clover's own Viewer: what is said of the layout is not of it.
  const linkAlone = wants.size === 1 && wants.has("link");
  if (!linkAlone)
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
      ...wayOnNotes(checked.layout),
      ...pdfNotes(checked.layout),
      ...tileNotes(checked.layout),
    );
  const title = wordsIn(titled);
  // With none given, the page's is its heading's, where the layout writes that itself.
  const pageTitle = title ?? wordsIn(heading?.props?.label);

  /*
   * Where it is all to be online, and with it the address of each resource the layout
   * holds whole, its annotations first: what each file says it is, from then on.
   */
  const reads = worksRead(
    "parts" in checked.layout
      ? checked.layout
      : { ...checked.layout, parts: [] },
  );
  const placed = site === undefined ? undefined : placeOf(site);
  const wrong = !placed
    ? undefined
    : !placed.ok
      ? placed.says
      : reads.some((work) => bare(work) === bare(String(site).trim()))
        ? WORKS_OWN
        : undefined;
  if (wrong)
    return {
      ok: false,
      issues: [{ level: "error", at: "site", says: wrong }, ...notes],
    };
  const place = placed?.ok ? placed.place : undefined;
  // Annotations left where the layout was for before would go nowhere with the page.
  const left = place ? leftBefore(checked.layout) : [];
  const beside = place && namedAndHeld(checked.layout);
  if (left.length || beside)
    return {
      ok: false,
      issues: [
        left.length
          ? { level: "error", at: "annotations", says: leftThere(left) }
          : heldBeside(beside!),
        ...notes,
      ],
    };
  const {
    layout,
    byAddress,
    files: wholes,
    off,
  } = published(checked.layout, place, manifest);
  const begun = wholes.find(({ anew, missing }) => anew && missing);
  if (begun)
    return {
      ok: false,
      issues: [begunAgain(begun, layout.numbered), ...notes],
    };

  // Code of a page's own reads them where they are, so its site and anyone else's read one.
  const tree = treeOf(place ? byAddress : layout);
  // The page above all: it opened on a book nobody asked for, and nothing said so.
  if (
    (coded || wants.has("html") || wants.has("link")) &&
    overSample(layout, tree)
  )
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
  if (wants.has("html") && !pageTitle)
    return { ok: false, issues: [NO_TITLE, ...notes] };
  if (wants.has("html") && untitled(layout)) notes.push(UNHEADED);
  const mine = wholes.filter(({ annotations }) => annotations);
  const names = listed(wholes.map(({ path }) => path));
  /*
   * What it reads in its folder already, as a layout brought back reads a set too long to
   * hold twice: the annotations among it are still the page's to link to, and theirs to
   * share. Changed and exported again, a page lost both (2026-12-31).
   */
  const there = place ? filesThere(checked.layout, place.folder) : [];
  const linked: Linked[] = place
    ? [...there.filter(({ annotations }) => annotations), ...mine]
    : [];
  const page = (held: Layout): ExportedFile[] =>
    wants.has("html")
      ? [
          {
            path: "index.html",
            format: "html",
            type: "text/html",
            about: [
              ...(held === layout
                ? there.length
                  ? readsOf(
                      there,
                      `Open it in a browser, or put it online, where ${there.length > 1 ? "those files are" : "that file is"}.`,
                    )
                  : [
                      "A whole page, which needs no other file.",
                      "Open it in a browser, or put it online.",
                    ]
                : readsOf(
                    wholes,
                    `Put ${wholes.length > 1 ? "them all" : "both"} online: until ${wholes.length > 1 ? "those are" : "that is"} there, the page ${notYet(wholes)}`,
                  )),
              `It loads Clover ${version} from jsDelivr.`,
              ...(!isViewer(layout) &&
              nodesOf(layout.parts).some(
                (node) => "part" in node && node.part === "Map",
              )
                ? [MAP_IN_A_FOLDER]
                : []),
              ...(reads.length ? [OPEN_ONCE] : []),
            ].join(" "),
            content: `${pageOf(held, pageTitle!, linked)}\n`,
          },
        ]
      : [];
  const code: ExportedFile[] = [];
  // What a page of one's own loads as it opens, and so has to be there first.
  const loads =
    place && wholes.length
      ? ` It reads ${names} from ${wholes.length > 1 ? "their addresses" : "its address"}, so put ${wholes.length > 1 ? "those" : "that"} online first.`
      : "";
  if (wants.has("react"))
    code.push({
      path: `${COMPONENT}.jsx`,
      format: "react",
      type: "text/javascript",
      about: `A React component, its default export: save it, and render <${COMPONENT} />.${styled ? ` It imports ${STYLESHEET}.` : ""}${loads}`,
      content: `${codeOf(styled ? classed(tree, true).tree : tree, "react", styled)}\n`,
    });
  if (wants.has("web-components"))
    code.push({
      path: "clover-layout.html",
      format: "web-components",
      type: "text/html",
      about: `Clover's web components, for a page built with a bundler: the script that loads them, then their markup.${styled ? ` It links ${STYLESHEET}.` : ""}${loads}`,
      content: `${codeOf(marked, "html", styled)}\n`,
    });
  // Its class names, the sheet, and the look are one file, whichever code loads it.
  if (styled)
    code.push({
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
    code.push({
      path: "clover-layout.mjs",
      format: "js",
      type: "text/javascript",
      about: `A JavaScript module for an app that builds its interface in script: mountCloverLayout(element) builds the layout in an element of the page's.${styled ? ` It imports ${STYLESHEET}.` : ""}${loads}`,
      content: `${moduleOf(styled ? withClasses : tree, styled)}\n`,
    });

  /*
   * What the layout holds whole goes with every file but a stylesheet alone, so its
   * annotations are never without a file of their own, nor without the Manifest they are
   * on; any other resource with the layout's own file, or with code that reads it there.
   */
  const alone = formats.every((format) => format === "css");
  /*
   * And the layout's own comes with annotations written for a place, asked for or not: it
   * keeps the last number given, for the next to go on from. With a component asked for by
   * itself, a fourth was numbered that no file said, and the next was the fourth too
   * (2027-01-01).
   */
  const keeps =
    wants.has("json") || (place !== undefined && mine.length > 0 && !alone);
  const kept = alone
    ? []
    : wholes.filter(
        ({ annotations, annotated, needed }) =>
          annotations || annotated || needed || keeps || (place && coded),
      );
  /*
   * A link to send now, asked for, or for a page with no place yet, or annotations: asked
   * for `html` alone, for something to text a father, there was none (2026-12-31).
   */
  const annotated = kept.some((each) => each.annotated);
  const linking =
    wants.has("link") || (!place && (wants.has("html") || annotated));
  const link: ReturnType<typeof linkOf> = linking
    ? linkOf(checked.layout, kept, reads)
    : {};
  // A page at an `http://` address of the person's own reads what is at one.
  const isPlain = place?.folder.startsWith("http:");
  const unread =
    !isPlain &&
    (wants.has("html") || (!linkAlone && place && annotated)) &&
    unreadableNote(reads, wants.has("html"), linking);
  const unmarked =
    !isPlain && wants.has("html") && unmarkedNote(checked.layout);
  notes.unshift(...[unread, unmarked].flatMap((each) => each || []));
  const named = kept.find((each) => each.named && each.opens)?.named;
  // On a Manifest given whole, they open once it is online too.
  const lost = wholes.some(({ needed }) => needed)
    ? []
    : mine.filter((each) => each.unplaced);
  if (lost.length) notes.unshift(unplaced(lost.some(({ opens }) => !opens)));
  if (linkAlone) {
    const at = link.open ? "site" : "formats";
    const it = annotated ? "them" : "it";
    const says = linkSaid(link.open ? [] : [it], annotated, link, named);
    return link.open
      ? {
          ok: true,
          online: { open: link.open },
          notes: [{ level: "note", at, says }, ...notes],
          files: [],
        }
      : { ok: false, issues: [{ level: "error", at, says }, ...notes] };
  }
  /*
   * Where all of it is more than an answer has room for, each resource is written closely;
   * then, for a place, the layout's file reads it there, and only then the page too, so
   * that a page opens from a person's own computer, before it is online, for as long as it
   * can (the page read it first until 2026-12-31, and 17 annotations were enough). With
   * none, a resource's own file is left out, as the others hold the same: annotations' last.
   */
  const written = ({
    pageHolds = layout,
    ownHolds = layout,
    resources = kept,
    close = true,
    says,
  }: {
    pageHolds?: Layout;
    ownHolds?: Layout;
    resources?: PublishedFile[];
    close?: boolean;
    says?: Issue;
  } = {}) => {
    const files = [
      ...page(pageHolds),
      ...resources.map((each) => resourceFile(each, close)),
      ...(keeps
        ? [
            layoutFile(
              ownHolds,
              title,
              place,
              close,
              ownHolds === layout ? [] : resources.map(({ path }) => path),
            ),
          ]
        : []),
      ...code,
    ];
    const steps = onlineOf(files, resources, there, place, coded, reads);
    const { open } = link;
    return {
      online: open || steps ? { ...(open && { open }), ...steps } : undefined,
      files,
      says,
    };
  };
  const without = (left: PublishedFile[]) => {
    const answer = written({
      resources: kept.filter((each) => !left.includes(each)),
    });
    const alone = [
      ...kept.map((each) => resourceFile(each, true)),
      layoutFile(layout, title, place, true),
    ];
    const holders = answer.files.filter(
      ({ format, path }) =>
        format !== "css" && !kept.some((each) => each.path === path),
    );
    return {
      ...answer,
      says: leftOut(
        left,
        holders.map(({ path }) => path),
        hasRoom({ files: alone }),
      ),
    };
  };
  const others = kept.filter(({ annotations }) => !annotations);
  const tries: (() => ReturnType<typeof written>)[] = [
    () => written({ close: false }),
    () => written(),
    ...(place && wholes.length && !alone
      ? [
          { own: true, page: false },
          { own: true, page: true },
        ].flatMap(({ own, page: paged }) => {
          const there = {
            own: own && keeps,
            page: paged && wants.has("html"),
          };
          return there.page || (there.own && !paged)
            ? [
                () =>
                  written({
                    pageHolds: there.page ? byAddress : layout,
                    ownHolds: byAddress,
                    resources: wholes,
                    says: readThere(wholes, there),
                  }),
              ]
            : [];
        })
      : []),
    ...(!place && others.length && others.length < kept.length
      ? [() => without(others)]
      : []),
    ...(!place && kept.length ? [() => without(kept)] : []),
  ];
  /*
   * One longer than any answer holds is in every file but a stylesheet alone: the last try
   * says so as well as all of them, which took seconds over a long Manifest (2027-01-01).
   */
  const tooMuch = kept.some(
    ({ json }) => JSON.stringify(json).length > CONTENT_MOST * 2,
  );
  let answer: ReturnType<typeof written> | undefined;
  for (const each of tooMuch ? tries.slice(-1) : tries) {
    answer = each();
    if (hasRoom(answer)) break;
  }
  const { online, files, says } = answer!;
  if (contentOf(files) > CONTENT_MOST) {
    if (trying) return { ok: false, issues: [] };
    const size = (each: PublishedFile[]) =>
      contentOf(each.map((one) => resourceFile(one, true)));
    return {
      ok: false,
      issues: [
        tooLong(
          files,
          // The stylesheet comes with the code that loads it, unless it is asked for.
          formats.filter(
            (format) =>
              format !== "link" && (format !== "css" || asked !== undefined),
          ),
          {
            long: !wholes.length
              ? "words"
              : size(mine) * 2 > size(wholes)
                ? "annotations"
                : "resource",
            placed: Boolean(place),
            known: mine.filter(({ address = "" }) =>
              Object.hasOwn(checked.layout!.numbered ?? {}, address),
            ),
          },
          (more) =>
            (!tooMuch || more.formats.every((format) => format === "css")) &&
            exportedAs(
              { ...(input as Record<string, unknown>), ...more },
              manifest,
              true,
            ).ok,
        ),
      ],
    };
  }
  if (files.some(({ path }) => mine.some((each) => each.path === path)))
    notes.push(OTHER_VIEWERS);
  if (says) notes.push(says);
  if (there.length)
    notes.push(readAlready(there.map(({ address }) => address)));

  const anew = kept.flatMap(({ anew: is, path }) => (is ? [path] : []));
  if (placed?.ok)
    notes.unshift(
      ...(online?.steps
        ? [
            writtenFor(
              placed.place,
              kept.find(({ annotations }) => !annotations),
              keeps,
            ),
            ...placed.notes.map((each) => ({
              level: "note" as const,
              at: "site",
              says: each,
            })),
            ...kept.filter(({ from }) => from).map(copied),
            ...(anew.length ? [numberedAnew(anew)] : []),
            ...kept
              .filter(({ after, missing }) => after || missing)
              .map(numberedOn),
            ...kept.filter(({ again }) => again).map(backAgain),
          ]
        : [NONE_GO]),
      ...[false, true].flatMap((isElsewhere) => {
        const paths = off.filter((each) => isWebAddress(each) === isElsewhere);
        return paths.length ? [offPage(paths, isElsewhere)] : [];
      }),
    );
  // Of a work that no page online could read, that is all there is to say (`unread`).
  if (linking && !(unread && link.give)) {
    // Where it goes is asked of what has no place yet.
    const goes = place
      ? []
      : [
          ...(wants.has("html") ? ["the page"] : []),
          ...(annotated ? ["the annotations"] : []),
        ];
    const says = linkSaid(goes, annotated, link, named);
    if (says) notes.unshift({ level: "note", at: "site", says });
  }
  return {
    ok: true,
    ...(online && { online }),
    notes,
    ...(coded && { install: "npm install @nulib/clover" }),
    files,
  };
}

/** Where the files are once they are online, and what puts them there. */
function onlineOf(
  files: readonly ExportedFile[],
  resources: readonly PublishedFile[],
  there: readonly FileThere[],
  place: Place | undefined,
  coded: boolean,
  reads: string[],
): Online | undefined {
  if (!place) return undefined;
  // Those there already first, as they came first.
  const pages = [...there, ...resources].filter(
    ({ annotations }) => annotations,
  );
  // What is theirs to share: annotations, or what has them in it, or what they made.
  const made =
    resources.find(({ annotated }) => annotated) ??
    resources[0] ??
    there.find(({ type }) => type);
  const shared = pages.length ? pages : made ? [made] : [];
  const page = files.some(({ format }) => format === "html");
  if (!page && !shared.length) return undefined;
  const [first] = shared;
  const going = files
    .filter(({ format }) => ONLINE.includes(format))
    .map(({ path }) => path);
  return {
    steps: stepsFor(place, {
      files: going,
      page,
      coded,
      ...(first && {
        share: {
          what: first.annotations ? "annotations" : (first.type ?? "file"),
          annotated: !first.annotations && first.annotated,
          addresses: shared.map(({ address }) => address!),
          ...(opensOnline(first, reads) && { open: openIn(first.address!) }),
        },
      }),
    }),
    addresses: Object.fromEntries(
      going.map((path) => [
        path,
        path === "index.html" ? place.folder : place.folder + path,
      ]),
    ),
  };
}
