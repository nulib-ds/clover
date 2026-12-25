import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { catalog } from "./catalog";
import { USE_CASES } from "./use-cases";

/*
 * The use cases an agent is told are the ones the docs open on (AGENTS.md, "Agent tools
 * (WebMCP)"): each is the sentence its page's lede ends with. These fail, saying what to
 * add or which page to match, when Clover gains a component or a template, or when a
 * page's lede is reworded and `use-cases.ts` is not.
 */

const root = path.resolve(__dirname, "../../..");

/** A route's page in `content/`: `/docs/items` is `items.mdx` or `items/index.mdx`. */
function pageOf(route: string) {
  const file = path.join(root, "content", route);
  const own = `${file}.mdx`;
  return readFileSync(
    existsSync(own) ? own : path.join(file, "index.mdx"),
    "utf8",
  );
}

/** A page's lede, as one line of text. */
function ledeOf(route: string) {
  const lede = pageOf(route).match(
    /<div className="docs-lede">([\s\S]*?)<\/div>/,
  )?.[1];
  return (lede ?? "").replace(/\s+/g, " ").trim();
}

const { parts, templates } = catalog();

/** Everything with a page of its own, and the page: components, templates, the Viewer, the Root. */
const DOCUMENTED: Record<string, string> = {
  Viewer: "/docs/viewer",
  Root: "/docs/root",
  ...Object.fromEntries(
    templates.map((template) => [template.name, template.docs]),
  ),
  ...Object.fromEntries(
    parts.filter((part) => part.ownPage).map((part) => [part.name, part.docs]),
  ),
};

describe("use cases", () => {
  it("has one for every component and template with a page of its own", () => {
    // A new component or template: add the use case its page's lede ends on.
    expect(Object.keys(USE_CASES).sort()).toEqual(
      Object.keys(DOCUMENTED).sort(),
    );
  });

  it("gives each as its page's lede ends", () => {
    for (const [name, route] of Object.entries(DOCUMENTED)) {
      const lede = ledeOf(route);
      expect(lede, `${name}: ${route} has no lede`).not.toBe("");
      // Reworded the page's use case? Change it in `use-cases.ts` too.
      expect(
        lede.endsWith(USE_CASES[name]),
        `${name}: ${route}'s lede ends "${lede.slice(-90)}"`,
      ).toBe(true);
    }
  });

  it("is one sentence each, said to whoever builds the page", () => {
    for (const [name, use] of Object.entries(USE_CASES)) {
      expect(use, name).toMatch(/^Use it [^.]*\.$/);
      // Clover 4's use cases never compare it with its earlier version.
      expect(use, name).not.toMatch(/3\.x/);
    }
  });

  it("limits no component that works by itself to that", () => {
    // What a layout may place with no Root (`layout.ts`) works in a wider interface too.
    for (const name of [
      "Canvas",
      "Timeline",
      "Scene",
      "Pdf",
      "Items",
      "Map",
      "Value",
    ])
      expect(USE_CASES[name], name).toMatch(
        /by itself or within a wider interface/,
      );
  });

  it("reaches the catalog's components and templates", () => {
    for (const part of parts.filter((each) => each.ownPage))
      expect(part.use, part.name).toBe(USE_CASES[part.name]);
    for (const template of templates)
      expect(template.use, template.name).toBe(USE_CASES[template.name]);
  });
});
