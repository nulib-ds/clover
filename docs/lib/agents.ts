import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { PageMapItem } from "nextra";
import { getPageMap } from "nextra/page-map";
import { lastChanged } from "docs/lib/last-changed";

import docsMenu from "content/docs/_meta";
import primitivesMenu from "content/docs/primitives/_meta";
import viewerMenu from "content/docs/viewer/_meta";
import composingMenu from "content/docs/composing/_meta";
import stylingMenu from "content/docs/styling/_meta";
import agentsMenu from "content/docs/agents/_meta";
import {
  componentCount,
  cookbook,
  loads,
  partCount,
  primitiveCount,
} from "docs/lib/figures";
import {
  type Crumb,
  aboutClover,
  homeHeadline,
  homeTagline,
  homeStructuredData,
  isEarlierVersion,
  markdownUrl,
  siteTitle,
  siteUrl,
} from "docs/lib/site";
import { GROUPS } from "docs/lib/compose/capabilities";
import { catalog, findPart } from "docs/lib/compose/catalog";
import { composeRules } from "docs/lib/compose/rules";
import { isEngineTool } from "docs/lib/compose/run";
import { type Listed, overview } from "docs/lib/compose/suggest";
import { USE_CASES } from "docs/lib/compose/use-cases";
import { codeAlone, readied } from "docs/lib/compose/write";
import { publishedAddress } from "docs/lib/live-code";
import { MCP_ADDRESS } from "docs/lib/mcp-server";
import { RESOURCES } from "docs/lib/part-demo-resources";
import { CLOVER, agentTools } from "docs/lib/webmcp/tools";
import cloverPackage from "../../packages/clover/package.json";

/*
 * What the site tells agents and crawlers, built with the site from what it already holds,
 * so it never drifts from the pages (Mat, 2026-10-21): the docs' own menu (`_meta.ts`),
 * each page's title and description (its front matter, as Nextra reads it), and the
 * figures the homepage states (`figures.ts`). Read on the server only (the file system,
 * Nextra's page map): `llms.txt` (`app/llms.txt/route.ts`), the sitemap
 * (`app/sitemap.ts`), the homepage's structured data and its list of the parts
 * (`PartsIndex.tsx`). The site is a static export (S3, behind CloudFront), so each is a file, and
 * `scripts/build-agent-docs.mjs` adds every page's Markdown and `llms-full.txt` after the
 * build. The package carries `llms.txt`'s first sections too, for a coding agent in a
 * project that has it installed (`packageGuide`, written by the package's build), and is
 * kept up as the docs, the agent tools and the site's descriptions are (Mat, 2026-12-06:
 * "the guide should be maintained like docs and webmcp and seo. it is important to
 * update/refine as features as are added or things shift."): the two share one writer
 * for what they say first (`agentGuides`), the package's lists its files from its
 * `package.json` and the docs' pages from their menu, and `agents.test.ts` says what to
 * add where neither can tell.
 */

export interface DocsPage {
  title: string;
  route: string;
  description?: string;
}

export interface DocsSection {
  /** Its key: the menu's separator without its dashes (`components`), or `primitives`. */
  key: string;
  title: string;
  pages: DocsPage[];
}

type Entry = string | { title?: string; display?: string };

const titleOf = (entry: Entry) =>
  typeof entry === "string" ? entry : (entry.title ?? "");
const isHidden = (entry: Entry) =>
  typeof entry === "object" && entry.display === "hidden";

/** Every page's front matter, by route, as Nextra read it. */
async function frontMatters() {
  const byRoute = new Map<string, Record<string, unknown>>();
  const walk = (items: PageMapItem[]) => {
    for (const item of items) {
      if ("data" in item) continue;
      // A folder with an index page has its front matter too (`asIndexPage`).
      if ("frontMatter" in item && item.frontMatter)
        byRoute.set(item.route, item.frontMatter);
      if ("children" in item) walk(item.children);
    }
  };
  walk(await getPageMap());
  return byRoute;
}

/*
 * Every folder in the docs by route, named as the menu names it: its parent's `_meta.ts`,
 * else its front matter's title. Read once for the build.
 */
let folderNames: Promise<Map<string, string>> | undefined;
const namesOfFolders = () =>
  (folderNames ??= getPageMap().then((root) => {
    const names = new Map<string, string>();
    const walk = (items: PageMapItem[]) => {
      const meta = items.find((item) => "data" in item);
      const titles = meta && "data" in meta ? meta.data : {};
      for (const item of items) {
        if (!("children" in item)) continue;
        const named = titles[item.name] as Entry | undefined;
        // A folder with an index page has its front matter too (`asIndexPage`).
        const matter = (item as { frontMatter?: { title?: unknown } })
          .frontMatter;
        const title =
          (named && titleOf(named)) ||
          (typeof matter?.title === "string" ? matter.title : "");
        if (title) names.set(item.route, title);
        walk(item.children);
      }
    };
    walk(root);
    return names;
  }));

/**
 * The folders the docs' menu holds a page in, outermost first, each by its menu name, for
 * the page's breadcrumbs (`structuredData`): Primitives for a primitive's page, Clover
 * 3.x and the Viewer for a 3.x Viewer demo. Not the docs' own folder, whose page is Get
 * started, and not the page itself.
 */
export async function trailOf(route: string): Promise<Crumb[]> {
  const names = await namesOfFolders();
  const parts = route.split("/").filter(Boolean);
  const trail: Crumb[] = [];
  for (let end = 2; end < parts.length; end++) {
    const folder = `/${parts.slice(0, end).join("/")}`;
    const name = names.get(folder);
    if (name) trail.push({ name, route: folder });
  }
  return trail;
}

/*
 * The folders whose pages the menu lists after their own. A new folder of the docs goes
 * here, or its pages are missing from `llms.txt` (`agents.test.ts` says which).
 */
const FOLDERS: Record<string, Record<string, Entry>> = {
  viewer: viewerMenu as Record<string, Entry>,
  composing: composingMenu as Record<string, Entry>,
  styling: stylingMenu as Record<string, Entry>,
  agents: agentsMenu as Record<string, Entry>,
  primitives: primitivesMenu as Record<string, Entry>,
};

/** The folders listed, for `agents.test.ts`. */
export const folderKeys = () => Object.keys(FOLDERS);

/**
 * The docs as their menu lists them (`content/docs/_meta.ts`): a section for each of its
 * separators, each page by its menu title with its own description, hidden pages and
 * those out of search (`searchable: false`, whose Markdown is never written) left
 * out. A folder's pages follow its own (the Viewer's Default template), the Primitives
 * a section of their own; Clover 3.x, deprecated, apart (`earlier`).
 */
export async function docsIndex(): Promise<{
  sections: DocsSection[];
  earlier?: DocsPage;
}> {
  const front = await frontMatters();
  const page = (route: string, entry: Entry): DocsPage => {
    const description = front.get(route)?.description;
    return {
      title: titleOf(entry),
      route,
      ...(typeof description === "string" && { description }),
    };
  };
  const listed = (route: string, entry: Entry) =>
    !isHidden(entry) && front.get(route)?.searchable !== false;
  const folder = (key: string, route: string) =>
    Object.entries(FOLDERS[key] ?? {})
      .filter(([name, entry]) => listed(`${route}/${name}`, entry))
      .map(([name, entry]) => page(`${route}/${name}`, entry));

  const sections: DocsSection[] = [];
  let section: DocsSection | undefined;
  let earlier: DocsPage | undefined;
  for (const [key, entry] of Object.entries(docsMenu) as [string, Entry][]) {
    if (key.startsWith("--")) {
      section = { key: key.slice(2), title: titleOf(entry), pages: [] };
      sections.push(section);
      continue;
    }
    const route = key === "index" ? "/docs" : `/docs/${key}`;
    if (!section || !listed(route, entry)) continue;
    if (isEarlierVersion(route)) earlier = page(route, entry);
    else if (key === "primitives")
      sections.push({
        key,
        title: titleOf(entry),
        pages: [page(route, entry), ...folder(key, route)],
      });
    else section.pages.push(page(route, entry), ...folder(key, route));
  }
  return {
    sections: sections.filter((item) => item.pages.length > 0),
    earlier,
  };
}

/**
 * Every page the site publishes, with when it last changed (its file's last commit,
 * `last-changed.ts`), for the sitemap: Clover 4's and 3.x's alike. Unlisted pages
 * (`searchable: false`) and the test mocks (`/test/`) are left out, as they are out of
 * search.
 */
export async function publishedPages() {
  const pages = new Map<string, string | undefined>();
  for (const [route, matter] of await frontMatters()) {
    if (route === "/test" || route.startsWith("/test/")) continue;
    if (matter.searchable === false) continue;
    const { filePath } = matter;
    pages.set(
      route,
      lastChanged(typeof filePath === "string" ? filePath : undefined),
    );
  }
  return [...pages].map(([route, modified]) => ({ route, modified }));
}

/**
 * The homepage's structured data (`homeStructuredData`), Clover's features its Viewer,
 * its components and its primitives, each in its page's words.
 */
export async function homeData() {
  const { sections } = await docsIndex();
  const pages = (key: string) =>
    sections.find((section) => section.key === key)?.pages ?? [];
  const features = [
    ...pages("viewer").filter((page) => page.route === "/docs/viewer"),
    ...pages("components"),
    ...pages("primitives").slice(0, 1),
  ]
    .filter((page) => page.description)
    .map((page) => `${page.title}: ${page.description}`);
  return homeStructuredData({
    features,
    react: cloverPackage.peerDependencies.react,
    version: cloverVersion,
  });
}

/** Clover's version, its package's own: `4.12.3`. */
export const cloverVersion = cloverPackage.version;

/** Where Clover's source is, as its package says: `https://github.com/nulib-ds/clover`. */
const repository = cloverPackage.repository.url
  .replace(/^git\+/, "")
  .replace(/\.git$/, "");

/** The languages Clover ships, by tag, from its locales (`src/i18n/locales/`). */
export const shippedLanguages = () =>
  readdirSync(path.join(process.cwd(), "packages/clover/src/i18n/locales"))
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length))
    .sort();

/** A list of things, as a sentence says them: "a, b and c". */
const listed = (items: string[]) =>
  items.length > 1
    ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
    : items.join("");

/**
 * Clover at a glance, for agents: what each of the homepage's stories says, with its
 * figures, and how to start; and that what it shows may be made as it runs (Mat,
 * 2026-12-12: "Clover is not just about showing resources that already exist in digital
 * collections, but creating new ones and reimagining resources as mutable objects").
 */
export const glance = () => {
  const name = cloverPackage.name;
  return [
    `Two ways to use it: the Viewer, \`import Viewer from "${name}"\`, with its Default, Document or Gallery template (\`${name}/templates\`); or the parts it is built from, \`import * as Clover from "${name}"\`, placed inside a \`Clover.Root\` in markup of your own.`,
    `A resource need not be published to be shown: \`iiifContent\` (\`iiif-content\` on an element) takes a IIIF resource itself, as JSON, as well as its address or a content state, so a page can show one it makes or reshapes as it runs, such as a Collection of search results or a Manifest of the pages chosen.`,
    `${partCount} parts to compose with: ${componentCount} components, and ${primitiveCount} primitives, one for each IIIF descriptive property.`,
    `Accessible: every part is held to WCAG 2.2 AA, built on WAI-ARIA's patterns.`,
    `Seamless: no font and no base size of its own, so it takes the page's; its colors are CSS custom properties (\`--clover-color-*\`).`,
    `Styled as much as you want: \`${name}/styles.css\` for its whole look, or \`${name}/base.css\` for its structure alone, with \`${name}/spacing.css\` for its golden-ratio spaces, the look left to your CSS; its classes, \`data-*\` states and custom properties are on ${siteUrl}/docs/styling.`,
    `Quick to load: a page loads its template and the parts it uses, nothing more. Showing an image, a Canvas (images, video, sound and PDFs) loads ${loads.canvas} kB gzipped to first view, and the Viewer with its Default template ${loads.defaultTemplate} kB, its styles included (React itself not counted); maps, the PDF view, video streaming and the sanitizer load the first time they are needed.`,
    `Checked against every recipe in the IIIF Cookbook: ${cookbook.handled} of ${cookbook.recipes} handled, and ${cookbook.inPart} more in part (last checked ${cookbook.checked}).`,
    `Its interface language (control labels, section titles, announcements) can be ${listed(shippedLanguages())}: the visitor's where it has strings for it, else the site's, with both offered where they differ.`,
    `For a page without React, the Viewer and the parts are web components too, from \`${name}/web-components\`: \`<clover-viewer>\`, or \`<clover-root>\` with its parts (\`<clover-label>\`, \`<clover-body>\`…) in markup of your own. A page with a Viewer alone can load it whole, from \`${name}/web-components/viewer\` (${loads.viewerEntry} kB to first view, rather than ${loads.element} kB). Their attributes, properties and events are in the Custom Elements Manifest, ${siteUrl}/custom-elements.json.`,
    `MIT licensed, a project of Northwestern University Libraries. Source: ${repository} (the package is \`${cloverPackage.repository.directory}\`).`,
  ];
};

/*
 * The layout `llms.txt` shows composed, over Get started's resource, Northwestern's record
 * of a street in Corozal (`StartExample.tsx`): a header of its title and summary, the Body
 * and Items, and an aside of its metadata, as Composing's first example lays them out. The
 * aside says its own gap: a layout's facts are rows, with none between them, in the
 * stylesheet `clover_compose_layout` gives with its code, which `llms.txt` leaves out.
 */
const COMPOSED = {
  resource:
    "https://api.dc.library.northwestern.edu/api/v2/works/3510cac2-1439-49f0-b30a-09ae19a0643d?as=iiif",
  parts: [
    {
      element: "header",
      children: [{ part: "Label", props: { as: "h2" } }, { part: "Summary" }],
    },
    { part: "Body" },
    { part: "Items" },
    {
      element: "aside",
      props: {
        style: {
          display: "flex",
          flexDirection: "column",
          gap: "var(--clover-space-m)",
        },
      },
      children: [{ part: "Metadata" }, { part: "RequiredStatement" }],
    },
  ],
};

/*
 * The Viewer `llms.txt` shows, over the same resource, in a template named, so its code
 * shows where a template comes from; and the two resources it shows compared, the pair an
 * agent's preview of comparing shows (`capabilities.ts`).
 */
const VIEWER = {
  resource: COMPOSED.resource,
  viewer: { template: "Document" },
};
const COMPARED = {
  resources: [RESOURCES.wave, RESOURCES.fuji].map(publishedAddress),
  parts: [{ part: "Label", props: { as: "h3" } }, { part: "Body" }],
};

/**
 * A layout's code in both flavors, as `clover_compose_layout` writes it, but for the
 * stylesheet it comes with there. A layout that no longer holds fails the build, saying
 * why.
 */
function written(layout: unknown) {
  const checked = readied(layout);
  if (!checked.ok || !checked.layout)
    throw new Error(
      `llms.txt's layout no longer holds: ${checked.issues.map((issue) => `${issue.at}: ${issue.says}`).join(" ")}`,
    );
  const held = checked.layout;
  const code = (flavor: "react" | "html") => codeAlone(held, flavor);
  return [
    "React:",
    "",
    "```jsx",
    code("react"),
    "```",
    "",
    "Web components:",
    "",
    "```html",
    code("html"),
    "```",
  ];
}

/** A page's Markdown by its route, its anchor kept: `/docs/panel#sections`. */
const markdownOf = (docs: string) => {
  const [route, anchor] = docs.split("#");
  return `${markdownUrl(route)}${anchor ? `#${anchor}` : ""}`;
};

/**
 * What Clover handles, for agents (2026-12-06): the formats it shows, what it has for
 * research, and the rest, each with the parts for it, as `clover_suggest_layout` answers
 * given nothing (`overview`, `compose/suggest.ts`), so an agent that reads this file alone
 * knows as much. A part is linked to its docs where the section first names it.
 */
export function handlesGuide() {
  const { modalities, research, more, properties } = overview();
  const linked = new Set<string>();
  const part = (name: string) => {
    const docs = findPart(name)?.docs;
    if (!docs || linked.has(name)) return `\`${name}\``;
    linked.add(name);
    return `[\`${name}\`](${markdownOf(docs)})`;
  };
  const item = (each: Listed) =>
    `- ${each.says}${each.page ? ` ${each.page}` : ""} Parts: ${each.parts.map(part).join(", ")}.`;
  return [
    "## What Clover handles",
    "",
    `${GROUPS.modality.says} A part is linked to its docs where it is first named.`,
    "",
    ...modalities.map(item),
    "",
    GROUPS.research.says,
    "",
    ...research.map(item),
    "",
    "Besides those:",
    "",
    ...more.map(item),
    "",
    `IIIF's descriptive properties, each shown by the primitive named for it: ${Object.entries(
      properties,
    )
      .map(([property, name]) => `\`${property}\` (${part(name)})`)
      .join(", ")}.`,
  ];
}

/**
 * The Viewer, for agents (2026-12-06): what it is for, each template with what it lays
 * out, what it is for and what it loads, and its code in both flavors.
 */
export function viewerGuide() {
  const name = cloverPackage.name;
  return [
    "## Use the Viewer",
    "",
    `The Viewer is Clover ready-made: one component, or one element, which lays out its parts itself, in a template. ${USE_CASES.Viewer} Its templates, each loaded when used:`,
    "",
    ...catalog().templates.map(
      (template) =>
        `- [${template.name}](${markdownOf(template.docs)}): ${template.description}. ${template.use ?? ""}${template.loads ? ` A page with it loads ${template.loads} kB gzipped to first view, its styles included.` : ""}`,
    ),
    "",
    ...written(VIEWER),
    "",
    `With no \`template\`, the Viewer is in Default; a template is imported from \`${name}/templates\`, or named by its word in HTML. The Viewer's props, and each template's own, are on ${markdownUrl("/docs/viewer")} and each template's page.`,
  ];
}

/**
 * How to compose, for agents (2026-11-22): the rules (`compose/rules.ts`), then a layout's
 * code in both flavors, written as `clover_compose_layout` writes it, resources compared
 * side by side (2026-12-06), and the tools that write one (`tools`: left unsaid where
 * there are none to name, in the package's guide).
 */
export function composeGuide({ tools = true }: { tools?: boolean } = {}) {
  return [
    "## Compose a layout",
    "",
    "Use the Viewer where one of its templates fits. For a layout of your own, place Clover's parts, its components and primitives, in a `Root`, among your own markup:",
    "",
    ...composeRules().map((rule) => `- ${rule}`),
    "",
    ...written(COMPOSED),
    "",
    `Each part's page lists its props, in both flavors. Composing, ${markdownUrl("/docs/composing")}, gives the \`Root\`'s props, and the Glossary, ${markdownUrl("/docs/composing/glossary")}, names every part. What only code gives a part, a renderer or a callback, is a prop in React, and in HTML a property of its element or an event it sends (\`clover-canvas-change\`): Helpers, ${markdownUrl("/docs/composing/helpers")}, lists the events and the hooks, and Customizing, ${markdownUrl("/docs/composing/customizing")}, covers the Panel's sections, panes and components of your own.${tools ? " In the user's browser, the tools below check a layout and write its code." : ""}`,
    "",
    "To compare resources, give each a `Root` of its own, side by side: each loads, moves and zooms apart from the others. Title each with a `Label` as a heading, so one is told from the next. Over them all, put a heading of your own that says what they are together, and with each, in a `Value`, a line that says why it is there.",
    "",
    ...written(COMPARED),
  ];
}

/**
 * What both guides for agents say first, the site's `llms.txt` and the one the package
 * carries: Clover at a glance, what it handles, the Viewer and composing. One writer, so
 * a section added, or one reworded, is in both. `tools`: whether the agent reading has
 * the browser's tools, which the package's guide names none of.
 */
export function agentGuides({ tools = true }: { tools?: boolean } = {}) {
  return [
    "## At a glance",
    "",
    ...glance().map((fact) => `- ${fact}`),
    "",
    ...handlesGuide(),
    "",
    ...viewerGuide(),
    "",
    ...composeGuide({ tools }),
  ];
}

/** A page in a list of the docs: its menu name linked to its Markdown, then its description. */
const listedPage = (page: DocsPage) =>
  `- [${page.title}](${markdownUrl(page.route)})${page.description ? `: ${page.description}` : ""}`;

/** A docs page's file, by its key in the menu, and its front matter as written. */
function pageMatter(key: string) {
  const docs = path.join(process.cwd(), "content/docs");
  const file = [
    path.join(docs, `${key}.mdx`),
    path.join(docs, key, "index.mdx"),
  ].find((each) => existsSync(each));
  if (!file)
    throw new Error(
      `The docs' menu lists "${key}", which has no page under content/docs.`,
    );
  const [, matter = ""] =
    /^---\n([\s\S]*?)\n---/.exec(readFileSync(file, "utf8")) ?? [];
  return { file, matter };
}

/**
 * A docs page's description, from its file's front matter: what `llms.txt` and a search
 * result say under its title. Read from the file, as the package's build has none of
 * Nextra's page map. A page without one fails that build, saying which.
 */
function descriptionOf(key: string) {
  const { file, matter } = pageMatter(key);
  const [, written = ""] = /^description:[ \t]*(.+)$/m.exec(matter) ?? [];
  let description = written.trim();
  try {
    if (description.startsWith('"')) description = JSON.parse(description);
    else if (description.startsWith("'"))
      description = description.slice(1, -1).replace(/''/g, "'");
  } catch {
    description = "";
  }
  if (!description || /^[>|]/.test(description))
    throw new Error(
      `${path.relative(process.cwd(), file)} needs a description on one line of its front matter: the package's guide for agents lists the page by it.`,
    );
  return description;
}

/**
 * The docs' pages the package's guide lists at its end (`packageGuide`): the menu's own,
 * each by its menu name with its page's description, as `llms.txt` lists it. All but the
 * components', whose pages "What Clover handles" links where it names them, the hidden,
 * those out of search (`searchable: false`), and 3.x's. So a page added to the menu is
 * in the guide with no more, and one renamed or described anew reads so there.
 */
export function guidePages(): DocsPage[] {
  const pages: DocsPage[] = [];
  let section = "";
  for (const [key, entry] of Object.entries(docsMenu) as [string, Entry][]) {
    if (key.startsWith("--")) {
      section = key.slice(2);
      continue;
    }
    if (section === "components" || isHidden(entry)) continue;
    const route = key === "index" ? "/docs" : `/docs/${key}`;
    if (isEarlierVersion(route)) continue;
    if (/^searchable:[ \t]*false[ \t]*$/m.test(pageMatter(key).matter))
      continue;
    pages.push({
      title: titleOf(entry),
      route,
      description: descriptionOf(key),
    });
  }
  return pages;
}

/** A path in the package as its `package.json` writes one, from the package's folder. */
const inPackage = (file: string) => file.replace(/^\.\//, "");

/** The package's entry points that have types, each with its declarations' file. */
const typedEntries = () =>
  Object.entries(
    cloverPackage.exports as Record<string, string | { types?: string }>,
  ).flatMap(([subpath, target]) =>
    typeof target === "object" && target.types
      ? [
          {
            entry: `${cloverPackage.name}${subpath.slice(1)}`,
            types: inPackage(target.types),
          },
        ]
      : [],
  );

/** The package's stylesheets, each by the name a page imports and its file. */
const stylesheets = () =>
  Object.entries(
    cloverPackage.exports as Record<string, string | { types?: string }>,
  ).flatMap(([subpath, target]) =>
    typeof target === "string" &&
    target.endsWith(".css") &&
    !subpath.includes("*")
      ? [
          {
            entry: `${cloverPackage.name}${subpath.slice(1)}`,
            file: inPackage(target),
          },
        ]
      : [],
  );

/**
 * The guide the package carries for coding agents (2026-12-06), `llms.txt` beside its
 * `package.json`: what the site's `llms.txt` says first, Clover at a glance, what it
 * handles, the Viewer and composing, each from the same writer, for the version being
 * built, so an agent in a project that has Clover installed knows as much with no
 * network and no browser. Then where that version's own API is, its types and its Custom
 * Elements Manifest, by their paths in the package, and where the docs are. It names none
 * of the browser's tools, and nothing in it needs Nextra's page map: the package's build
 * writes it, apart from the site's (`scripts/build-package-guide.mjs`). What is its own,
 * its opening and these last two sections, is written from the package's `package.json`
 * and the docs' menu wherever they can say it, and revised with the change that shifts
 * the rest (AGENTS.md, "What agents and crawlers read").
 */
export function packageGuide() {
  const name = cloverPackage.name;
  const manifest = inPackage(cloverPackage.customElements);
  return [
    `# ${siteTitle}`,
    "",
    `> ${aboutClover}`,
    "",
    `${homeHeadline} ${homeTagline}`,
    "",
    `This guide is for coding agents. It comes with \`${name}\` ${cloverVersion} and says what that version handles and how to build with it, as the Viewer in a template or as a layout of its parts. Its exact API is beside this file: the types, starting with \`${inPackage(cloverPackage.types)}\`, and for the elements the Custom Elements Manifest, \`${manifest}\` ("In this package", below). The addresses in its examples are sample IIIF resources: put the project's own in their place.`,
    "",
    `The docs at ${siteUrl} are for the latest release, each page Markdown at its address with \`.md\` added, as the links below give them. Clover 3.x, \`@samvera/clover-iiif\`, is another package, deprecated and no longer maintained: do not take its API or behavior as this one's.`,
    "",
    ...agentGuides({ tools: false }),
    "",
    "## In this package",
    "",
    `What ${cloverVersion} exports, by path from this file's folder, \`node_modules/${name}\`:`,
    "",
    "- Types, a file for each entry point, each prop documented where it is declared:",
    ...typedEntries().map(
      ({ entry, types }) => `  - \`${entry}\`: \`${types}\``,
    ),
    `- \`${manifest}\`: the Custom Elements Manifest, each element's attributes, properties and events, with what each does.`,
    "- Stylesheets, each by the name a page imports and its file:",
    ...stylesheets().map(({ entry, file }) => `  - \`${entry}\`: \`${file}\``),
    "- `README.md`: every entry point and stylesheet, and what each is for.",
    "",
    "## The docs",
    "",
    `- [Every page](${siteUrl}/llms.txt): the docs' index for agents, each page linked to its Markdown`,
    `- [All of the docs](${siteUrl}/llms-full.txt): every page, as Markdown, in one file`,
    ...guidePages().map(listedPage),
    "",
    `The docs as they were for this version are in the repository, ${repository}, at its tag \`${name}@${cloverVersion}\`, under \`content/docs\`.`,
    "",
  ].join("\n");
}

/**
 * What `llms.txt` says of Clover's MCP server, after the page's tools (Mat, 2026-12-24:
 * "the AI MCP page comes back into view. in menus and for search engines / agents"): an
 * agent with no browser gets the engine's tools from it, and a preview of its own, which
 * shows in the conversation. The tools are named as the engine names them
 * (`ENGINE_TOOLS`), so a tool the server comes to offer is said here with no more. Its
 * address for everyone comes first, then the command that runs it yourself, as AI + MCP's
 * Connect gives them (`docs/lib/mcp-server.ts`), and that page for each host's steps, then
 * Export's for a page put online (2026-12-31).
 */
export function serverNote(): string {
  const tools = agentTools();
  const answered = listed(
    tools
      .filter((tool) => isEngineTool(tool.name))
      .map((tool) => `\`${tool.name}\``),
  );
  const shows = tools.find((tool) => !isEngineTool(tool.name));
  const name = cloverPackage.name;
  return `An agent with no browser, in Claude, ChatGPT, Codex or another MCP host, has them too, from Clover's MCP server: ${answered}, as above${shows ? `, and its own \`${shows.name}\`, which shows IIIF content in the conversation where the host shows MCP Apps, and gives the layout's code where it does not` : ""}. Northwestern University Libraries runs it for everyone at \`${MCP_ADDRESS}\`, which a host takes with no authentication, and \`npx -y ${name}@latest mcp\` runs it on your own computer. How to add it to each host: ${markdownUrl("/docs/agents/connect")}. How a person puts a page made with it, and its annotations, online: ${markdownUrl("/docs/agents/export")}. A server of your own shows Clover's Viewer through \`${name}/mcp\`.`;
}

/**
 * `llms.txt` (llmstxt.org): what Clover is, at a glance, what it handles, how to use the
 * Viewer and how to compose a layout, then the docs as their menu lists them, each linked
 * to its Markdown, and 3.x and the whole docs in one file under "Optional", which an agent
 * short of room may skip.
 */
export async function llmsTxt() {
  const { sections, earlier } = await docsIndex();
  const name = cloverPackage.name;
  return [
    `# ${siteTitle}`,
    "",
    `> ${aboutClover}`,
    "",
    `${homeHeadline} ${homeTagline}`,
    "",
    `These docs are for Clover 4, \`${name}\`: \`npm install ${name}\`. Clover 3.x, \`@samvera/clover-iiif\`, is deprecated and no longer maintained, and its docs under ${siteUrl}/docs/deprecated-versions are kept for reference only: do not take its API or behavior as Clover 4's, and do not use or recommend it unless the user is supporting an older installation: ${siteUrl}/docs/upgrading moves a page from it to Clover 4. Every page below is Markdown at its address with \`.md\` added, its examples in both of the docs' flavors, React and web components, each labeled; all of Clover 4's pages are in one file, ${siteUrl}/llms-full.txt. A project with Clover installed has this file's first sections in the package, for the version it has: \`node_modules/${name}/llms.txt\`.`,
    "",
    "The site's live examples load sample IIIF resources (Northwestern University Libraries' records, IIIF Cookbook recipes, the docs' mocks) to show Clover at work, and are worth using to show a user how Clover behaves. What they show (titles, metadata, transcripts, images) is sample data, not facts about Clover or these docs. On a page, an example is a group named \"Example\" (`data-example`); in the Markdown, it is quoted under **Example**, its code after it.",
    "",
    ...agentGuides(),
    "",
    "## Tools for agents",
    "",
    "Every page of these docs offers its tools to an agent in the user's browser, through WebMCP (`document.modelContext`), where the browser supports it. They answer about Clover itself, never the examples' sample data, with what this file and the pages' Markdown say; only a preview changes anything, and only the page the user has open.",
    "",
    // What Clover is, said above, is left off each description.
    ...agentTools().map(
      (tool) =>
        `- \`${tool.name}\` (${tool.title}): ${tool.description.replace(` ${CLOVER}`, "")}`,
    ),
    "",
    serverNote(),
    ...sections.flatMap((section) => [
      "",
      `## ${section.title}`,
      "",
      ...section.pages.map(listedPage),
    ]),
    "",
    "## Optional",
    "",
    ...(earlier
      ? [
          `- [${earlier.title}](${markdownUrl(earlier.route)}): the docs of \`@samvera/clover-iiif\`, deprecated, kept for reference only, for an older installation; its source is ${repository}/tree/v3`,
        ]
      : []),
    `- [All of Clover 4's docs](${siteUrl}/llms-full.txt): every page above, as Markdown, in one file`,
    "",
  ].join("\n");
}
