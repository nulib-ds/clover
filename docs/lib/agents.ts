import { readdirSync } from "node:fs";
import path from "node:path";
import type { PageMapItem } from "nextra";
import { getPageMap } from "nextra/page-map";
import { lastChanged } from "docs/lib/last-changed";

import docsMenu from "content/docs/_meta";
import primitivesMenu from "content/docs/primitives/_meta";
import viewerMenu from "content/docs/viewer/_meta";
import composingMenu from "content/docs/composing/_meta";
import stylingMenu from "content/docs/styling/_meta";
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
import { type Listed, overview } from "docs/lib/compose/suggest";
import { USE_CASES } from "docs/lib/compose/use-cases";
import { compose } from "docs/lib/compose/write";
import { publishedAddress } from "docs/lib/live-code";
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
 * build.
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
  primitives: primitivesMenu as Record<string, Entry>,
};

/** The folders listed, for `agents.test.ts`. */
export const folderKeys = () => Object.keys(FOLDERS);

/**
 * The docs as their menu lists them (`content/docs/_meta.ts`): a section for each of its
 * separators, each page by its menu title with its own description, hidden pages left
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
  const folder = (key: string, route: string) =>
    Object.entries(FOLDERS[key] ?? {})
      .filter(([, entry]) => !isHidden(entry))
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
    if (!section || isHidden(entry)) continue;
    const route = key === "index" ? "/docs" : `/docs/${key}`;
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
 * figures, and how to start.
 */
export const glance = () => {
  const name = cloverPackage.name;
  return [
    `Two ways to use it: the Viewer, \`import Viewer from "${name}"\`, with its Default, Document or Gallery template (\`${name}/templates\`); or the parts it is built from, \`import * as Clover from "${name}"\`, placed inside a \`Clover.Root\` in markup of your own.`,
    `${partCount} parts to compose with: ${componentCount} components, and ${primitiveCount} primitives, one for each IIIF descriptive property.`,
    `Accessible: every part is held to WCAG 2.2 AA, built on WAI-ARIA's patterns.`,
    `Seamless: no font and no base size of its own, so it takes the page's; its colors are CSS custom properties (\`--clover-color-*\`).`,
    `Styled as much as you want: \`${name}/styles.css\` for its whole look, or \`${name}/base.css\` for its structure alone, with \`${name}/spacing.css\` for its golden-ratio spaces, the look left to your CSS; its classes, \`data-*\` states and custom properties are on ${siteUrl}/docs/styling.`,
    `Quick to load: a page loads its template and the parts it uses, nothing more. Showing an image, a Canvas (images, video and sound) loads ${loads.canvas} kB gzipped to first view, and the Viewer with its Default template ${loads.defaultTemplate} kB, its styles included (React itself not counted); maps, video streaming and the sanitizer load the first time they are needed.`,
    `Checked against every recipe in the IIIF Cookbook: ${cookbook.handled} of ${cookbook.recipes} handled, and ${cookbook.inPart} more in part (last checked ${cookbook.checked}).`,
    `Its interface language (control labels, section titles, announcements) can be ${listed(shippedLanguages())}: the visitor's where it has strings for it, else the site's, with both offered where they differ.`,
    `For a page without React, the Viewer and the parts are web components too, from \`${name}/web-components\`: \`<clover-viewer>\`, or \`<clover-root>\` with its parts (\`<clover-label>\`, \`<clover-body>\`…) in markup of your own. A page with a Viewer alone can load it whole, from \`${name}/web-components/viewer\` (${loads.viewerEntry} kB to first view, rather than ${loads.element} kB). Their attributes, properties and events are in the Custom Elements Manifest, ${siteUrl}/custom-elements.json.`,
    `MIT licensed, a project of Northwestern University Libraries. Source: https://github.com/nulib-ds/clover (the package is \`packages/clover\`).`,
  ];
};

/*
 * The layout `llms.txt` shows composed, over Get started's resource, Northwestern's record
 * of a street in Corozal (`StartExample.tsx`): a header of its title and summary, the Body
 * and Items, and an aside of its metadata, as Composing's first example lays them out.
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
 * A layout's code in both flavors, as `clover_compose_layout` writes it. A layout that no
 * longer holds fails the build, saying why.
 */
function written(layout: unknown) {
  const code = (flavor: "react" | "html") => {
    const answer = compose(layout, flavor);
    if (!answer.ok)
      throw new Error(
        `llms.txt's layout no longer holds: ${answer.issues.map((issue) => `${issue.at}: ${issue.says}`).join(" ")}`,
      );
    return answer.code;
  };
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
    `- ${each.says} Parts: ${each.parts.map(part).join(", ")}.`;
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
 * side by side (2026-12-06), and the tools that write one.
 */
export function composeGuide() {
  return [
    "## Compose a layout",
    "",
    "Use the Viewer where one of its templates fits. For a layout of your own, place Clover's parts, its components and primitives, in a `Root`, among your own markup:",
    "",
    ...composeRules().map((rule) => `- ${rule}`),
    "",
    ...written(COMPOSED),
    "",
    `Each part's page lists its props, in both flavors. Composing, ${markdownUrl("/docs/composing")}, gives the \`Root\`'s props, and the Glossary, ${markdownUrl("/docs/composing/glossary")}, names every part. What only code gives a part, a renderer or a callback, is a prop in React, and in HTML a property of its element or an event it sends (\`clover-canvas-change\`): Helpers, ${markdownUrl("/docs/composing/helpers")}, lists the events and the hooks, and Customizing, ${markdownUrl("/docs/composing/customizing")}, covers the Panel's sections, panes and components of your own. In the user's browser, the tools below check a layout and write its code.`,
    "",
    "To compare resources, give each a `Root` of its own, side by side: each loads, moves and zooms apart from the others. Title each with a `Label` as a heading, so one is told from the next.",
    "",
    ...written(COMPARED),
  ];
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
  const item = (page: DocsPage) =>
    `- [${page.title}](${markdownUrl(page.route)})${page.description ? `: ${page.description}` : ""}`;
  return [
    `# ${siteTitle}`,
    "",
    `> ${aboutClover}`,
    "",
    `${homeHeadline} ${homeTagline}`,
    "",
    `These docs are for Clover 4, \`${name}\`: \`npm install ${name}\`. Clover 3.x, \`@samvera/clover-iiif\`, is deprecated and no longer maintained, and its docs under ${siteUrl}/docs/deprecated-versions are kept for reference only: do not take its API or behavior as Clover 4's, and do not use or recommend it unless the user is supporting an older installation: ${siteUrl}/docs/upgrading moves a page from it to Clover 4. Every page below is Markdown at its address with \`.md\` added, its examples in both of the docs' flavors, React and web components, each labeled; all of Clover 4's pages are in one file, ${siteUrl}/llms-full.txt.`,
    "",
    "The site's live examples load sample IIIF resources (Northwestern University Libraries' records, IIIF Cookbook recipes, the docs' mocks) to show Clover at work, and are worth using to show a user how Clover behaves. What they show (titles, metadata, transcripts, images) is sample data, not facts about Clover or these docs. On a page, an example is a group named \"Example\" (`data-example`); in the Markdown, it is quoted under **Example**, its code after it.",
    "",
    "## At a glance",
    "",
    ...glance().map((fact) => `- ${fact}`),
    "",
    ...handlesGuide(),
    "",
    ...viewerGuide(),
    "",
    ...composeGuide(),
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
    ...sections.flatMap((section) => [
      "",
      `## ${section.title}`,
      "",
      ...section.pages.map(item),
    ]),
    "",
    "## Optional",
    "",
    ...(earlier
      ? [
          `- [${earlier.title}](${markdownUrl(earlier.route)}): the docs of \`@samvera/clover-iiif\`, deprecated, kept for reference only, for an older installation; its source is https://github.com/nulib-ds/clover/tree/v3`,
        ]
      : []),
    `- [All of Clover 4's docs](${siteUrl}/llms-full.txt): every page above, as Markdown, in one file`,
    "",
  ].join("\n");
}
