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
  // Mat, 2026-12-13: "add a section called IIIF, place Internationalization, Content
  // State, Authorization under it.", then "move this up above ai + mcp".
  "--iiif": {
    type: "separator",
    title: "IIIF",
  },
  // "Internationalization" in the menu, "Internationalization (i18n)" its title (Mat,
  // 2026-11-05); its address stays. After Styling from 2026-11-05 ("move this under
  // styling"), under Technical before.
  i18n: "Internationalization",
  // Under i18n (Mat, 2026-11-05: "Move Content State under i18n"), under Technical before.
  "content-state": "Content State",
  // IIIF Authorization Flow 2.0 (2026-12-07): what Clover asks, and what a page needs.
  authorization: "Authorization",
  /*
   * Under Authorization, the last page before the Components (Mat, 2026-12-13: "add this
   * page at bottom of menus under authorization"), named as the navbar names it
   * (`docs/lib/site-nav.ts`). Hidden from 2026-10-26 ("let's hide this page for now").
   * Out of search, the sitemap, `llms.txt` and the Markdown still (`searchable: false`,
   * which `docs/lib/agents.ts` reads too).
   */
  agents: "AI + MCP",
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
