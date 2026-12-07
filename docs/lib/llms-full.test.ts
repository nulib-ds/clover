import { describe, expect, it } from "vitest";

import { composeGuide, handlesGuide, viewerGuide } from "./agents";
import { fullParts, linkedPages, listsPages } from "./llms-full.mjs";
import { siteUrl } from "./site";

const page = (route: string) => `${siteUrl}${route}.md`;

/** `llms.txt` as the site writes it, its guides whole and its menu cut to a few pages. */
const LLMS = [
  "# Clover IIIF",
  "",
  "> What Clover is.",
  "",
  "## At a glance",
  "",
  "- Two ways to use it.",
  "",
  ...handlesGuide(),
  "",
  ...viewerGuide(),
  "",
  ...composeGuide(),
  "",
  "## Tools for agents",
  "",
  "- `clover_suggest_layout` (Suggest a Clover layout): Start here.",
  "",
  "## Use Clover",
  "",
  `- [Get started](${page("/docs")}): A quick start.`,
  `- [Viewer](${page("/docs/viewer")}): The Viewer.`,
  `- [Default template](${page("/docs/viewer/default")}): Its Default template.`,
  "",
  "## Components",
  "",
  `- [Body](${page("/docs/body")}): The current view.`,
  `- [Viewer](${page("/docs/viewer")}): Listed again.`,
  "",
  "## Optional",
  "",
  `- [Clover 3.x](${page("/docs/deprecated-versions")}): deprecated.`,
  `- [All of Clover 4's docs](${siteUrl}/llms-full.txt): every page.`,
  "",
].join("\n");

describe("what llms-full.txt takes from llms.txt", () => {
  it("keeps every section that says something, as its head", () => {
    const { head } = fullParts(LLMS);
    expect(head.startsWith("# Clover IIIF")).toBe(true);
    for (const title of [
      "At a glance",
      "What Clover handles",
      "Use the Viewer",
      "Compose a layout",
      "Tools for agents",
    ])
      expect(head, title).toMatch(new RegExp(`^## ${title}$`, "m"));
    // The Viewer's templates, each a link at the start of its line, are no menu.
    expect(head).toContain(`- [Document](${page("/docs/viewer/document")}): `);
    for (const title of ["Use Clover", "Components", "Optional"])
      expect(head, title).not.toMatch(new RegExp(`^## ${title}$`, "m"));
  });

  it("lists the menu's pages once, in its order, and none a section links as it goes", () => {
    // "What Clover handles" links Body, Canvas and the rest where it first names them.
    expect(LLMS).toContain(`[\`Canvas\`](${page("/docs/canvas")})`);
    expect(fullParts(LLMS).pages).toEqual([
      page("/docs"),
      page("/docs/viewer"),
      page("/docs/viewer/default"),
      page("/docs/body"),
    ]);
  });

  it("names every page linked anywhere, an anchor aside, for the build to check", () => {
    const linked = linkedPages(LLMS);
    expect(new Set(linked).size).toBe(linked.length);
    for (const each of linked) expect(each).toMatch(/\.md$/);
    expect(linked).toEqual(
      expect.arrayContaining([
        page("/docs/canvas"),
        // Linked by a section of it alone: `…/docs/panel.md#sections`.
        page("/docs/panel"),
        page("/docs/viewer/gallery"),
        page("/docs/deprecated-versions"),
      ]),
    );
  });

  it("takes a section for a list of pages only when every line of it is a link", () => {
    expect(
      listsPages("## Components\n\n- [Body](https://x/docs/body.md)\n"),
    ).toBe(true);
    expect(
      listsPages(
        "## Use the Viewer\n\nIts templates:\n\n- [Default](https://x/docs/viewer/default.md)\n",
      ),
    ).toBe(false);
    expect(listsPages("## Empty\n\n")).toBe(false);
  });
});
