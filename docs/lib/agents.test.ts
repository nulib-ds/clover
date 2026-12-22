import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

import docsMenu from "../../content/docs/_meta";
import cloverPackage from "../../packages/clover/package.json";
import {
  agentGuides,
  cloverVersion,
  composeGuide,
  folderKeys,
  glance,
  guidePages,
  handlesGuide,
  llmsTxt,
  packageGuide,
  viewerGuide,
} from "./agents";
import { GROUPS } from "./compose/capabilities";
import { catalog } from "./compose/catalog";
import { overview } from "./compose/suggest";
import { publishedAddress } from "./live-code";
import { MCP_ADDRESS } from "./mcp-server";
import { RESOURCES } from "./part-demo-resources";
import { siteUrl } from "./site";
import { SITE_NAV } from "./site-nav";

// Nextra's page map is the site's build's: here `llms.txt` is written from the menu alone,
// its pages without their descriptions, which is all these tests read of them.
vi.mock("nextra/page-map", () => ({ getPageMap: async () => [] }));

const DOCS = resolve(__dirname, "../../content/docs");

describe("the docs' folders", () => {
  // A folder with a menu of its own lists its pages after its index, in llms.txt and the
  // Markdown, only once `FOLDERS` names it. 3.x's is read on its own (`isEarlierVersion`).
  it("are each in FOLDERS, so llms.txt lists their pages", () => {
    const folders = readdirSync(DOCS, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() &&
          entry.name !== "deprecated-versions" &&
          existsSync(join(DOCS, entry.name, "_meta.ts")),
      )
      .map((entry) => entry.name);
    const listed = folderKeys();
    for (const folder of folders)
      expect(
        listed,
        `content/docs/${folder}/ has a menu: add it to FOLDERS in docs/lib/agents.ts`,
      ).toContain(folder);
  });
});

/*
 * Until they have been walked through in Claude and ChatGPT (Mat, 2026-12-21: "I'm not
 * ready. we need some end to end tests. lets hide ai/mcp pages for now"), AI + MCP and the
 * pages under it are at their addresses alone. Each place that would list them is here, so
 * none is left out as they are hidden, nor as they come back.
 */
describe("AI + MCP and the pages under it, hidden for now", () => {
  it("are out of the menu and the navbar", () => {
    expect(docsMenu.agents).toMatchObject({ display: "hidden" });
    expect(SITE_NAV.map(({ href }) => href)).toEqual([
      "/docs/viewer",
      "/docs/composing",
    ]);
  });

  // `searchable: false` keeps a page out of search, the sitemap and the Markdown, and has
  // search engines leave it out (`page.tsx`, `publishedPages`).
  it("are each out of search and the sitemap", () => {
    const pages = readdirSync(join(DOCS, "agents")).filter((file) =>
      file.endsWith(".mdx"),
    );
    expect(pages.length).toBeGreaterThan(3);
    for (const file of pages)
      expect(
        readFileSync(join(DOCS, "agents", file), "utf8").split("\n---\n")[0],
        `content/docs/agents/${file} is not \`searchable: false\``,
      ).toMatch(/^searchable: false$/m);
  });

  it("are not in llms.txt, nor is the server's address", async () => {
    const text = await llmsTxt();
    expect(text).not.toContain("/docs/agents");
    expect(text).not.toContain(MCP_ADDRESS);
  });
});

describe("llms.txt's guide to composing", () => {
  // `composeGuide` throws, saying why, when its layout no longer holds.
  it("writes its layout in both flavors, as the compose tool would", () => {
    const guide = composeGuide().join("\n");
    expect(guide).toMatch(/^## Compose a layout$/m);
    expect(guide).toMatch(/<Clover\.Root\s+iiifContent=/);
    expect(guide).toContain('<clover-root\n  iiif-content="');
    // What goes inside what, read from the catalog.
    expect(guide).toContain("`Tab` goes inside `Panel`");
  });

  it("says where what only code gives a part is documented", () => {
    const guide = composeGuide().join("\n");
    expect(guide).toContain("`clover-canvas-change`");
    for (const page of ["helpers", "customizing"])
      expect(guide).toContain(`${siteUrl}/docs/composing/${page}.md`);
  });

  it("shows resources compared, each in a Root of its own, in both flavors", () => {
    const guide = composeGuide().join("\n");
    const pair = [RESOURCES.wave, RESOURCES.fuji].map(publishedAddress);
    // Each address a Root's own, in React and in HTML.
    const rooted = (pattern: RegExp) =>
      [...guide.matchAll(pattern)].map(([, address]) => address);
    expect(rooted(/<Clover\.Root\s+iiifContent="([^"]+)"/g)).toEqual(
      expect.arrayContaining(pair),
    );
    expect(rooted(/<clover-root\s+iiif-content="([^"]+)"/g)).toEqual(
      expect.arrayContaining(pair),
    );
    // After the one layout, so an agent reads how a layout nests first.
    expect(guide.indexOf("To compare resources")).toBeGreaterThan(
      guide.indexOf("<Clover.RequiredStatement />"),
    );
  });
});

describe("llms.txt's account of what Clover handles", () => {
  const text = handlesGuide().join("\n");

  // What `clover_suggest_layout` answers given nothing, so an agent that reads the file
  // alone knows as much: a capability added to `capabilities.ts` is here with no more.
  it("leads with the formats, then what is for research, then the rest, each said once", () => {
    const { modalities, research, more } = overview();
    // What the page itself does for it follows what Clover does.
    const item = (each: { says: string; page?: string }) =>
      `- ${each.says}${each.page ? ` ${each.page}` : ""} Parts: `;
    const order = [
      "## What Clover handles",
      GROUPS.modality.says,
      ...modalities.map(item),
      GROUPS.research.says,
      ...research.map(item),
      "Besides those:",
      ...more.map(item),
      "IIIF's descriptive properties, each shown by the primitive named for it: ",
    ];
    let from = 0;
    for (const each of order) {
      const at = text.indexOf(each, from);
      expect(
        at,
        `"${each}" is out of place, or missing`,
      ).toBeGreaterThanOrEqual(from);
      expect(text.indexOf(each, at + 1), `"${each}" is said twice`).toBe(-1);
      from = at + each.length;
    }
    expect(modalities.map((each) => each.name)).toEqual([
      "image",
      "video",
      "audio",
      "3d",
      "text",
    ]);
  });

  it("names every IIIF property with its primitive", () => {
    for (const [property, name] of Object.entries(overview().properties))
      expect(text).toMatch(new RegExp(`\`${property}\` \\(\\[?\`${name}\``));
  });

  it("links a part to its page's Markdown where it first names it, an anchor kept", () => {
    const links = [...text.matchAll(/\[`(\w+)`\]\(([^)]+)\)/g)];
    const names = links.map(([, name]) => name);
    expect(new Set(names).size).toBe(names.length);
    for (const [link, name, address] of links) {
      expect(address.startsWith(`${siteUrl}/docs/`), address).toBe(true);
      expect(address, address).toMatch(/\/docs\/[\w/-]+\.md(#[\w-]+)?$/);
      // Nothing names it before its link.
      expect(text.indexOf(`\`${name}\``), name).toBe(text.indexOf(link) + 1);
    }
    // Every part with docs that the section names is linked.
    const parts = catalog().parts.filter(
      (part) => part.docs && text.includes(`\`${part.name}\``),
    );
    expect(names.sort()).toEqual(parts.map((part) => part.name).sort());
    expect(text).toContain(`[\`About\`](${siteUrl}/docs/panel.md#sections)`);
  });
});

describe("llms.txt's guide to the Viewer", () => {
  const guide = viewerGuide().join("\n");

  it("gives each template with what it lays out, what it is for and what it loads", () => {
    expect(guide).toMatch(/^## Use the Viewer$/m);
    const { templates } = catalog();
    expect(templates.length).toBeGreaterThanOrEqual(3);
    for (const template of templates) {
      const line = guide
        .split("\n")
        .find((each) => each.startsWith(`- [${template.name}](`));
      expect(line, `${template.name} is missing`).toBeDefined();
      expect(line).toContain(
        `(${siteUrl}${template.docs}.md): ${template.description}. ${template.use}`,
      );
      expect(line).toContain(
        `A page with it loads ${template.loads} kB gzipped to first view`,
      );
    }
  });

  it("writes it in a template, in both flavors, as the compose tool would", () => {
    expect(guide).toContain('import Viewer from "@nulib/clover";');
    expect(guide).toContain(
      'import { Document } from "@nulib/clover/templates";',
    );
    expect(guide).toContain("template={Document}");
    expect(guide).toMatch(
      /<clover-viewer\n  iiif-content="[^"]+"\n  template="document">/,
    );
    expect(guide).toContain("With no `template`, the Viewer is in Default");
  });
});

describe("what both guides for agents say first", () => {
  // One writer for the site's `llms.txt` and the package's guide (Mat, 2026-12-06: "the
  // guide should be maintained like docs and webmcp and seo"), so a section added to it,
  // or one reworded, is in both.
  it("is Clover at a glance, what it handles, the Viewer and composing, in that order", () => {
    expect(agentGuides().join("\n")).toBe(
      [
        "## At a glance",
        "",
        ...glance().map((fact) => `- ${fact}`),
        "",
        ...handlesGuide(),
        "",
        ...viewerGuide(),
        "",
        ...composeGuide(),
      ].join("\n"),
    );
  });

  it("is in llms.txt and in the package's guide alike, but for the browser's tools", async () => {
    const site = await llmsTxt();
    const carried = packageGuide();
    expect(
      site,
      "llms.txt no longer takes its first sections from agentGuides",
    ).toContain(`\n${agentGuides().join("\n")}\n\n## Tools for agents\n`);
    expect(
      carried,
      "the package's guide no longer takes its sections from agentGuides",
    ).toContain(
      `\n${agentGuides({ tools: false }).join("\n")}\n\n## In this package\n`,
    );
    // The one difference: the sentence that points at the tools.
    const lines = (text: string[]) => new Set(text);
    const [withTools, without] = [agentGuides(), agentGuides({ tools: false })];
    expect(withTools.length).toBe(without.length);
    expect(withTools.filter((line) => !lines(without).has(line))).toHaveLength(
      1,
    );
  });
});

describe("the guide the package carries", () => {
  // Written into the package at its build (`scripts/build-package-guide.mjs`), for a
  // coding agent in a project that has Clover installed.
  const guide = packageGuide();
  const specifier = (subpath: string) =>
    `${cloverPackage.name}${subpath.slice(1)}`;
  const inPackage = (file: string) => file.replace(/^\.\//, "");

  it("says what llms.txt says first, in its order, for the package's version", () => {
    const order = [
      "# Clover IIIF\n",
      `It comes with \`${cloverPackage.name}\` ${cloverVersion} `,
      "## At a glance",
      "## What Clover handles",
      "## Use the Viewer",
      "## Compose a layout",
      "## In this package",
      "## The docs",
      `at its tag \`${cloverPackage.name}@${cloverVersion}\``,
    ];
    let from = 0;
    for (const each of order) {
      const at = guide.indexOf(each, from);
      expect(
        at,
        `"${each}" is out of place, or missing`,
      ).toBeGreaterThanOrEqual(from);
      from = at + each.length;
    }
    expect(guide.endsWith("\n")).toBe(true);
  });

  it("names none of the browser's tools, which a coding agent does not have", () => {
    // llms.txt's own guide points at them; the package's leaves the sentence out.
    expect(composeGuide().join("\n")).toContain("the tools below");
    expect(guide).not.toContain("the tools below");
    expect(guide).not.toMatch(/WebMCP|modelContext|clover_\w+_layout/);
  });

  // A part is in the guide through what Clover handles: a new one with no capability is
  // one an agent with the package alone never hears of.
  it("names every part, and links each to its page's Markdown", () => {
    for (const part of catalog().parts) {
      expect(
        guide,
        `the package's guide does not name ${part.name}: give it a capability in docs/lib/compose/capabilities.ts, which "What Clover handles" is written from`,
      ).toContain(`\`${part.name}\``);
      if (!part.docs) continue;
      const [route, anchor] = part.docs.split("#");
      expect(
        guide,
        `the package's guide names ${part.name} without its page, ${part.docs}`,
      ).toContain(
        `[\`${part.name}\`](${siteUrl}${route}.md${anchor ? `#${anchor}` : ""})`,
      );
    }
    for (const template of catalog().templates)
      expect(guide).toContain(
        `- [${template.name}](${siteUrl}${template.docs}.md)`,
      );
  });

  it("names the package's own files for its API, each one the package exports", () => {
    const exported = new Set(
      Object.values(cloverPackage.exports)
        .flatMap((target) =>
          typeof target === "string" ? [target] : Object.values(target),
        )
        .map(inPackage),
    );
    const named = [...guide.matchAll(/`(dist\/[^`\s]+)`/g)].map(
      ([, file]) => file,
    );
    expect(named).toContain("dist/index.d.mts");
    expect(named).toContain("dist/web-components/custom-elements.json");
    for (const file of named)
      expect(
        exported.has(file),
        `the guide names ${file}, which package.json's exports do not`,
      ).toBe(true);
  });

  /*
   * What the package exports that the guide leaves unnamed, each with why. Anything else
   * it exports is named under "In this package", by what `packageGuide` reads of
   * `exports`: an entry point with types, a stylesheet, the Custom Elements Manifest.
   */
  const LEFT_OUT: Record<string, string> = {
    "./web-components/three":
      "a script with no types of its own: the README says when to load it",
    "./styles/*.css": "each part's own sheet, which its code loads",
    "./llms.txt": "the guide itself",
    "./package.json": "the package's own record",
  };

  it("accounts for everything the package exports, so a new export is named or left out on purpose", () => {
    const exportsOf = cloverPackage.exports as Record<
      string,
      string | { types?: string }
    >;
    for (const [subpath, target] of Object.entries(exportsOf)) {
      if (subpath in LEFT_OUT) continue;
      const file = typeof target === "string" ? target : target.types;
      expect(
        file,
        `package.json exports ${subpath} with no types: say in LEFT_OUT here why the guide leaves it out, or give it types`,
      ).toBeDefined();
      const named =
        inPackage(file ?? "") === inPackage(cloverPackage.customElements)
          ? `- \`${inPackage(file ?? "")}\`: the Custom Elements Manifest`
          : `  - \`${specifier(subpath)}\`: \`${inPackage(file ?? "")}\``;
      expect(
        guide,
        `package.json exports ${subpath}, which the guide for agents does not name: have packageGuide name it under "In this package" (docs/lib/agents.ts), or add it to LEFT_OUT here, saying why`,
      ).toContain(named);
    }
    for (const subpath of Object.keys(LEFT_OUT))
      expect(
        exportsOf[subpath],
        `LEFT_OUT names ${subpath}, which package.json no longer exports`,
      ).toBeDefined();
  });

  // The docs' own pages, as their menu names them and each page describes itself, which
  // `llms.txt` lists them by too: a page added, renamed or described anew is so here.
  it("lists the docs' pages by the menu's name and each page's own description", () => {
    const pages = guidePages();
    const routes = pages.map((page) => page.route);
    for (const route of ["/docs", "/docs/viewer", "/docs/composing"])
      expect(routes).toContain(route);
    // Not the hidden (AI + MCP, until it has been walked through in Claude and ChatGPT;
    // Mocks), a component's (linked where the guide names its part), or 3.x's.
    for (const route of [
      "/docs/agents",
      "/docs/mocks",
      "/docs/body",
      "/docs/primitives",
      "/docs/deprecated-versions",
    ])
      expect(routes).not.toContain(route);
    const menu = docsMenu as Record<string, string | { title?: string }>;
    for (const page of pages) {
      const key =
        page.route === "/docs" ? "index" : page.route.slice("/docs/".length);
      const entry = menu[key];
      expect(page.title).toBe(typeof entry === "string" ? entry : entry?.title);
      const file = [
        join(DOCS, `${key}.mdx`),
        join(DOCS, key, "index.mdx"),
      ].find((each) => existsSync(each));
      expect(file, `${page.route} has no page`).toBeDefined();
      // Its description is its page's, word for word.
      expect(page.description?.length).toBeGreaterThan(20);
      const [matter] = readFileSync(file ?? "", "utf8").split("\n---");
      expect(
        matter.includes(page.description ?? "\0"),
        `${page.route}'s description is not its page's own`,
      ).toBe(true);
      expect(guide).toContain(
        `- [${page.title}](${siteUrl}${page.route}.md): ${page.description}\n`,
      );
    }
  });

  it("links only pages the docs have, each as Markdown", () => {
    const site = siteUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const routes = new Set(
      [
        ...guide.matchAll(new RegExp(`${site}(/docs(?:/[\\w-]+)*)\\.md`, "g")),
      ].map(([, route]) => route),
    );
    expect(routes.size).toBeGreaterThan(20);
    for (const route of routes) {
      const file = route === "/docs" ? "index" : route.slice("/docs/".length);
      expect(
        existsSync(join(DOCS, `${file}.mdx`)) ||
          existsSync(join(DOCS, file, "index.mdx")),
        `the guide links ${route}, which is not a page of the docs`,
      ).toBe(true);
    }
    // The docs' index for agents, and all of them in one file.
    for (const file of ["llms.txt", "llms-full.txt"])
      expect(guide).toContain(`(${siteUrl}/${file})`);
  });
});
