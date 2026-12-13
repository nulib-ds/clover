/*
 * Fills `src/viewer-html.ts`, a stand-in in source, with the viewer app the build has
 * just written, as Clover's build fills its map's worker
 * (`packages/clover/build/maplibre-worker.mjs`): the library carries the app as text, with
 * no file to find at run time.
 */
import { fileURLToPath } from "node:url";

const PLACEHOLDER = fileURLToPath(
  new URL("../src/viewer-html.ts", import.meta.url),
);

/** A Vite plugin that loads the stand-in as `html`, the built app. */
export const viewerHtml = (html) => ({
  name: "clover-mcp:viewer-html",
  load: (id) =>
    id === PLACEHOLDER ? `export default ${JSON.stringify(html)};` : null,
});
