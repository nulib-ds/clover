import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { composeGuide, folderKeys, handlesGuide, viewerGuide } from "./agents";
import { GROUPS } from "./compose/capabilities";
import { catalog } from "./compose/catalog";
import { overview } from "./compose/suggest";
import { publishedAddress } from "./live-code";
import { RESOURCES } from "./part-demo-resources";
import { siteUrl } from "./site";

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

describe("llms.txt's guide to composing", () => {
  // `composeGuide` throws, saying why, when its layout no longer holds.
  it("writes its layout in both flavors, as the compose tool would", () => {
    const guide = composeGuide().join("\n");
    expect(guide).toMatch(/^## Compose a layout$/m);
    expect(guide).toContain("<Clover.Root iiifContent=");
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
    for (const address of pair) {
      expect(guide).toContain(`<Clover.Root iiifContent="${address}">`);
      expect(guide).toContain(`iiif-content="${address}">`);
    }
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
    const item = (each: { says: string }) => `- ${each.says} Parts: `;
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
