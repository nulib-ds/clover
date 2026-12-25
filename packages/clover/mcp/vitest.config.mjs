import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineProject } from "vitest/config";
import { withoutPdfJs } from "../build/pdfjs-stub.mjs";

const versionOf = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")).version;
const from = (path) => fileURLToPath(new URL(path, import.meta.url));
/** The server's icon as the build hands it over: the plugin's PNG, as a `data:` address. */
const icon = `data:image/png;base64,${readFileSync(
  new URL("./plugin/icon.png", import.meta.url),
).toString("base64")}`;

/**
 * The test project of `@nulib/clover/mcp`, Clover for MCP servers: Node, as a server runs
 * the library; the viewer app's tests ask for jsdom themselves. None needs a build: in
 * source the app's HTML is a stand-in (`src/viewer-html.ts`), the example server imports
 * the library by its name and gets its source, the ready server takes the docs' engine
 * from the docs' own source (`src/engine.ts`, by the root's names for it, `docs/…` and
 * `content/…`), and what the build writes is checked by `npm run test:build`. Its root is
 * this folder, wherever it is run from (`npm run test:ci -w @nulib/clover` runs it from
 * the package's).
 */
export default defineProject({
  root: from("."),
  define: {
    __APP_ICON__: JSON.stringify(icon),
    __CLOVER_VERSION__: JSON.stringify(versionOf("../package.json")),
  },
  plugins: [withoutPdfJs()],
  resolve: {
    alias: [
      { find: /^@nulib\/clover\/mcp$/, replacement: from("./src/index.ts") },
      { find: /^docs\//, replacement: from("../../../docs/") },
      { find: /^content\//, replacement: from("../../../content/") },
    ],
  },
  test: {
    name: "clover-mcp",
    environment: "node",
    include: [
      "src/**/*.test.ts",
      "viewer/src/**/*.test.ts",
      "examples/**/*.test.ts",
    ],
    pool: "forks",
  },
});
