import type { MetaRecord } from "nextra";

/*
 * Mocks is for those writing Clover, and never in the menu (Mat, 2026-10-20): its page
 * stays at /docs/mocks, linked from the Components pages whose examples use a mock, as
 * the Cookbook's recipes are from the Viewer's, and every mock is still documented on it
 * (AGENTS.md).
 */
const meta: MetaRecord = {
  "--viewer": {
    type: "separator",
    title: "Use Clover",
  },
  index: "Get started",
  viewer: "Viewer",
  composing: "Composing",
  styling: "Styling",
  // After Styling (Mat, 2026-11-05: "move this under styling"), under Technical before.
  // "Internationalization" in the menu, "Internationalization (i18n)" its title (Mat,
  // 2026-11-05); its address stays.
  i18n: "Internationalization",
  /*
   * At Use Clover's end, under Internationalization (Mat, 2026-12-13: "I meant that
   * internationalization and ai + mcp should be under use clover. at the bottom."), named
   * as the navbar names it (`docs/lib/site-nav.ts`). Hidden, with the pages under it, as
   * the page it took the place of was from 2026-10-26: out of the menu, the navbar,
   * search, the sitemap, `llms.txt` and the Markdown (`searchable: false`), each at its
   * address alone, until they have been walked through in Claude and ChatGPT (Mat,
   * 2026-12-21: "I'm not ready. we need some end to end tests. lets hide ai/mcp pages for
   * now").
   */
  agents: { title: "AI + MCP", display: "hidden" },
  // Mat, 2026-12-13: "add a section called IIIF", then "only IIIF should have content
  // state and authorization".
  "--iiif": {
    type: "separator",
    title: "IIIF",
  },
  // Under IIIF; under i18n from 2026-11-05 (Mat: "Move Content State under i18n"), under
  // Technical before.
  "content-state": "Content State",
  // IIIF Authorization Flow 2.0 (2026-12-07): what Clover asks, and what a page needs.
  authorization: "Authorization",
  // Hidden, and before the Components, which the menu's readers count to the next
  // separator (`counts.ts`, `catalog.test.ts`).
  mocks: { title: "Mocks", display: "hidden" },
  "--components": {
    type: "separator",
    title: "Components",
  },
  root: "Root",
  body: "Body",
  canvas: "Canvas",
  timeline: "Timeline",
  scene: "Scene",
  items: "Items",
  panel: "Panel",
  annotations: "Annotations",
  collection: "Collection",
  contents: "Contents",
  search: "Search",
  transcript: "Transcript",
  download: "Download",
  map: "Map",
  primitives: "Primitives",
  // The Technical group and its Overview went on 2026-11-05 (Mat: "move this to Glossary,
  // at the very bottom"): the package's structure ends the Glossary.
  "--earlier": {
    type: "separator",
    title: "Deprecated versions",
  },
  upgrading: "Upgrading",
  "deprecated-versions": "Clover 3.x",
};

export default meta;
