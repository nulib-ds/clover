/*
 * After the docs' build (`postbuild:docs`), for agents: every published page as Markdown
 * beside its HTML (`/docs/items` → `/docs/items.md`, linked from the page's head), and
 * `llms-full.txt`, all of Clover 4's pages in one file, in `llms.txt`'s order. Converted
 * from the pages as built, so each says what its page says, its examples' code and its
 * tables included. The pages are the sitemap's (`docs/lib/agents.ts`: unlisted pages and
 * the test mocks are out of it); the homepage's Markdown is `llms.txt` itself. A page
 * `llms.txt` links to that has no Markdown fails the build.
 *
 *     npm run build:docs   # next build, then Pagefind, then this
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fromHtml } from "hast-util-from-html";
import { toMdast } from "hast-util-to-mdast";
import { gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";

import { fullParts, linkedPages } from "../docs/lib/llms-full.mjs";

const out = path.resolve("out");
const read = (file) => readFileSync(path.join(out, file), "utf8");

/* The site's address (the sitemap's first entry is the homepage's), and its path on the host. */
const sitemap = read("sitemap.xml");
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const siteUrl = urls[0].replace(/\/+$/, "");
const basePath = new URL(siteUrl).pathname.replace(/\/+$/, "");
const routeOf = (url) => url.slice(siteUrl.length) || "/";

/** Every element under `node`, depth first, with its parent. */
function* elements(node, parent = null) {
  if (node.type === "element") yield [node, parent];
  for (const child of node.children ?? []) yield* elements(child, node);
}

const classes = (node) => node.properties?.className ?? [];
const find = (tree, test) => {
  for (const [node] of elements(tree)) if (test(node)) return node;
};

/*
 * What a page shows for a reader, not the page's frame: the controls (buttons, the tabs'
 * list, whose panels each keep a heading of their tab's name, every panel kept though only
 * one shows, and the code switch, as each flavor is named over its code), heading
 * anchors, icons, scripts and what is hidden, and an editor's language over its code
 * (`data-code-lang`), which the code's fence names.
 */
const isFrame = (node) =>
  ["script", "style", "svg", "button", "noscript", "template"].includes(
    node.tagName,
  ) ||
  node.properties?.role === "tablist" ||
  (node.properties?.hidden !== undefined &&
    node.properties?.role !== "tabpanel") ||
  node.properties?.ariaHidden === "true" ||
  node.properties?.dataCodeLang !== undefined ||
  classes(node).includes("subheading-anchor") ||
  classes(node).includes("docs-page-code");

/* Each of an example's flavors, named over its code: "React", "Web components". */
const FLAVORS = { react: "React", "web-components": "Web components" };
const labelOf = (flavor) => ({
  type: "element",
  tagName: "p",
  properties: {},
  children: [
    {
      type: "element",
      tagName: "strong",
      properties: {},
      children: [{ type: "text", value: FLAVORS[flavor] }],
    },
  ],
});

/*
 * An example's demo (`data-example`, `docs/lib/example.ts`), quoted under its name, said
 * to show sample IIIF data, so an agent helping a reader can use it and never takes what
 * it shows as the docs' own (Mat, 2026-10-25).
 */
const exampleNote = (name) => ({
  type: "element",
  tagName: "p",
  properties: {},
  children: [
    {
      type: "element",
      tagName: "strong",
      properties: {},
      children: [{ type: "text", value: name || "Example" }],
    },
    {
      type: "text",
      value:
        ": a live example on the page, showing sample IIIF data. What it shows is demonstration content, not about Clover; its code, where the page gives it, follows.",
    },
  ],
});

/* Each word of `node` as code, in place: a name as code writes it. */
function asCode(node) {
  node.children = node.children.map((child) => {
    if (child.type !== "text") {
      if (child.children) asCode(child);
      return child;
    }
    return child.value.trim()
      ? {
          type: "element",
          tagName: "code",
          properties: {},
          children: [{ type: "text", value: child.value.trim() }],
        }
      : child;
  });
}

function clean(node) {
  if (!node.children) return;
  /*
   * A page's head (`PartHead.tsx`): the part's name as its code writes it, then, apart
   * from it, what it adds to a page, so the two never run together ("…<clover-items>)11
   * kB").
   */
  if (classes(node).includes("docs-part-head")) {
    const name = node.children.find(
      (child) =>
        child.type === "element" &&
        classes(child).includes("docs-part-head-name"),
    );
    if (name) {
      asCode(name);
      node.children.splice(node.children.indexOf(name) + 1, 0, {
        type: "text",
        value: ": ",
      });
    }
  }
  if (node.properties?.dataExample !== undefined) {
    const name = node.properties.ariaLabel;
    node.tagName = "blockquote";
    node.children = [exampleNote(name), ...node.children];
  }
  // A live example's code (`LiveCode.tsx`): its text as it opens, without its controls.
  const live = node.properties?.dataLiveCode;
  if (node.tagName === "pre" && typeof live === "string") {
    const language = node.properties?.dataLang;
    node.children = [
      {
        type: "element",
        tagName: "code",
        properties: language ? { className: [`language-${language}`] } : {},
        children: [{ type: "text", value: live }],
      },
    ];
    return;
  }
  /*
   * A code block's language (`CodeBlock`'s `data-lang`, its fence's), where Markdown's
   * converter reads it, on its `code`: so its fence says `jsx`, `html`, `json`.
   */
  const fenced = node.properties?.dataLang;
  if (node.tagName === "pre" && typeof fenced === "string") {
    const code = node.children.find(
      (child) => child.type === "element" && child.tagName === "code",
    );
    if (code)
      code.properties.className = [
        ...classes(code).filter(
          (name) => !String(name).startsWith("language-"),
        ),
        `language-${fenced}`,
      ];
  }
  const flavor = node.properties?.dataCodeFlavor;
  // A name in prose (`code-flavors.mjs`): React's as written, then web components' after it.
  if (node.tagName === "span" && FLAVORS[flavor]) {
    if (flavor === "web-components")
      node.children = [
        { type: "text", value: " (web components: " },
        ...node.children,
        { type: "text", value: ")" },
      ];
  } else if (FLAVORS[flavor]) node.children.unshift(labelOf(flavor));
  // React's markers (`<!--$-->`) and other comments are not the page's words.
  node.children = node.children.filter(
    (child) =>
      child.type !== "comment" && (child.type !== "element" || !isFrame(child)),
  );
  /*
   * A link card (`Related.tsx`): its title the link's words, and its note after the link,
   * "[Glossary](…): Every component…", never run into the title.
   */
  node.children = node.children.flatMap((child) => {
    if (child.type !== "element" || child.tagName !== "a") return [child];
    const note = child.children.find(
      (each) => each.properties?.dataLinkNote !== undefined,
    );
    if (!note) return [child];
    child.children = child.children.filter((each) => each !== note);
    const words = note.children.filter(({ type }) => type !== "comment");
    return [child, { type: "text", value: ": " }, ...words];
  });
  /*
   * An entry of the package's tree (`ProjectStructure.tsx`): its note after its name,
   * "`templates.css`: The other templates' styles.", never run into the name. One of
   * AI + MCP's examples to choose among (`ExamplePicker.tsx`) is said the same way,
   * "Hokusai: Collection of 46 Manifests".
   */
  node.children = node.children.flatMap((child) =>
    child.type === "element" && child.properties?.dataEntryNote !== undefined
      ? [{ type: "text", value: ": " }, child]
      : [child],
  );
  // A link's words end where its words do: not on the space before Nextra's arrow for
  // another site, which is gone with its icon.
  if (node.tagName === "a")
    while (node.children.at(-1)?.type === "text") {
      const last = node.children.at(-1);
      last.value = last.value.replace(/\s+$/, "");
      if (last.value) break;
      node.children.pop();
    }
  // A callout is a quotation, without its icon.
  if (classes(node).includes("nextra-callout")) {
    node.tagName = "blockquote";
    node.children = node.children.filter(
      (child) =>
        child.type !== "element" || !child.properties?.dataPagefindIgnore,
    );
  }
  node.children.forEach(clean);
}

/*
 * A link to a page of the docs goes to its Markdown, so an agent reads on from page to
 * page as it began, in Markdown, a section's anchor kept (2026-11-22); the homepage's is
 * `llms.txt`, the docs' index. Never a link with a query, which opens a resource in a
 * demo, nor one to anything but a page.
 */
const published = new Set(urls.map((url) => url.replace(/\/+$/, "")));
function asMarkdown(href) {
  const [address, hash] = href.split("#");
  const page = address.replace(/\/+$/, "");
  if (address.includes("?") || !published.has(page)) return href;
  if (page === siteUrl) return `${siteUrl}/llms.txt`;
  return `${page}.md${hash ? `#${hash}` : ""}`;
}

/* Addresses as an agent can follow them: absolute, on the site, under its path. */
const underBase = (value) =>
  Boolean(basePath) &&
  value.startsWith(basePath) &&
  (value.length === basePath.length || "/?#".includes(value[basePath.length]));
function absolute(main, pageUrl) {
  const { origin } = new URL(siteUrl);
  for (const [node] of elements(main)) {
    for (const key of ["href", "src"]) {
      const value = node.properties?.[key];
      if (typeof value !== "string") continue;
      if (value.startsWith("#")) node.properties[key] = `${pageUrl}${value}`;
      else if (value.startsWith("/") && !value.startsWith("//"))
        node.properties[key] =
          `${origin}${underBase(value) ? "" : basePath}${value}`;
    }
    if (node.tagName === "a" && typeof node.properties?.href === "string")
      node.properties.href = asMarkdown(node.properties.href);
  }
}

/*
 * A link's query as its address has it. `mdast-util-to-markdown` escapes each `&` a
 * letter follows, as one could start a character reference, so `?a=1&b=2` came out
 * `?a=1\&b=2`, which an agent copying the address takes whole (2026-12-14: the link that
 * adds Clover's MCP server to Claude, on AI + MCP). A reference ends in `;`,
 * so an `&` before a name and its `=` never starts one: those are put back.
 */
const plainQueries = (markdown) =>
  markdown.replace(
    /\]\(([^)\s]*)\)/g,
    (link, address) => `](${address.replace(/\\&(?=[\w-]+=)/g, "&")})`,
  );

const meta = (html, pattern) => html.match(pattern)?.[1];
const unescape = (text) =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/**
 * A page as Markdown: its front matter (title, description, its address, the version it
 * documents, and the docs' index, for an agent that came straight to it), then its
 * content.
 */
function markdownOf(html, url) {
  const tree = fromHtml(html);
  // A page has one `main`, Nextra's; a 3.x page's has no `data-pagefind-body`, being out
  // of the site's search, but is written as Markdown all the same.
  const main = find(tree, (node) => node.tagName === "main");
  if (!main) return null;
  /*
   * Whether it shows the code switch, and has code in either flavor: the two go together
   * (`withCodeSwitch`, `docs/lib/code-flavors.mjs`). Words shown in both are no code.
   */
  const switched = !!find(main, (node) =>
    classes(node).includes("docs-page-code"),
  );
  const flavored = !!find(main, (node) => {
    const flavor = node.properties?.dataCodeFlavor;
    return flavor !== undefined && flavor !== "both";
  });
  clean(main);
  absolute(main, url);
  const markdown = toMarkdown(toMdast(main), {
    bullet: "-",
    /*
     * Tables unpadded: padding each column to its widest cell was a third of
     * `llms-full.txt`, spaces an agent reads for nothing (2026-11-22).
     */
    extensions: [gfmToMarkdown({ tablePipeAlign: false })],
    fences: true,
    rule: "-",
  }).trim();
  const body = plainQueries(markdown);
  const route = routeOf(url);
  const earlier =
    route === "/docs/deprecated-versions" ||
    route.startsWith("/docs/deprecated-versions/");
  const title = unescape(
    meta(html, /<meta property="og:title" content="([^"]*)"/) ?? "",
  ).replace(/ – Clover IIIF$/, "");
  const description = unescape(
    meta(html, /<meta name="description" content="([^"]*)"/) ?? "",
  );
  const front = [
    "---",
    `title: ${JSON.stringify(title)}`,
    description && `description: ${JSON.stringify(description)}`,
    `url: ${url}`,
    `version: ${earlier ? '"3.x, deprecated, superseded by Clover 4"' : '"4"'}`,
    `index: ${siteUrl}/llms.txt`,
    "---",
  ].filter(Boolean);
  return { front: front.join("\n"), body, title, switched, flavored };
}

/*
 * An address in a page's words, where the converter escaped it (`https\://…`) so it reads
 * as text: an agent copies the backslash with it. Code keeps its own.
 */
const escapedAddress = (body) =>
  /https?\\:[^\s]*/.exec(body.replace(/^```[\s\S]*?^```$/gm, ""))?.[0];

/* Every published page but the homepage, as Markdown beside its HTML. */
const written = new Map();
const wrong = [];
for (const url of urls) {
  const route = routeOf(url);
  if (route === "/") continue;
  const file = [`${route.slice(1)}.html`, `${route.slice(1)}/index.html`].find(
    (name) => existsSync(path.join(out, name)),
  );
  if (!file) throw new Error(`build-agent-docs: no HTML for ${url}`);
  const page = markdownOf(read(file), url);
  if (!page) throw new Error(`build-agent-docs: no content in ${file}`);
  writeFileSync(
    path.join(out, `${route.slice(1)}.md`),
    `${page.front}\n\n${page.body}\n`,
  );
  written.set(`${url}.md`, { url, ...page });
  if (page.switched && !page.flavored)
    wrong.push(
      `${route} shows the code switch with nothing in either flavor: give its front matter \`codeSwitch: false\``,
    );
  if (page.flavored && !page.switched)
    wrong.push(
      `${route} has code in both flavors but no code switch: give it a description (\`docs-lede\`), and no \`codeSwitch: false\``,
    );
  const escaped = escapedAddress(page.body);
  if (escaped)
    wrong.push(
      `${route} gives an address as plain text, which its Markdown escapes (${escaped}): make it a link or \`code\``,
    );
}
if (wrong.length) throw new Error(`build-agent-docs: ${wrong.join("; ")}`);

/*
 * `llms-full.txt`: `llms.txt`'s head, what Clover is, and each section of it that is no
 * list of pages (At a glance, What Clover handles, Use the Viewer, Compose a layout, the
 * tools), so an agent that reads this file alone knows them too (2026-11-22); then each
 * of Clover 4's pages its menu lists, before its "Optional" section, once, in its order,
 * each with its address under its title (`docs/lib/llms-full.mjs`).
 */
const llms = read("llms.txt");
const missing = linkedPages(llms).filter((link) => !written.has(link));
if (missing.length)
  throw new Error(
    `build-agent-docs: llms.txt links to pages with no Markdown: ${missing.join(", ")}`,
  );
const { head, pages: listed } = fullParts(llms);
const pages = listed.map((link) => written.get(link));
const full = [
  head,
  ...pages.map(({ url, body, title }) => {
    const withTitle = body.startsWith("# ") ? body : `# ${title}\n\n${body}`;
    const [first, ...rest] = withTitle.split("\n");
    return [first, "", `Source: ${url}`, ...rest].join("\n");
  }),
].join("\n\n---\n\n");
writeFileSync(path.join(out, "llms-full.txt"), `${full}\n`);

console.log(
  `build-agent-docs: ${written.size} pages as Markdown, ${pages.length} in llms-full.txt`,
);
