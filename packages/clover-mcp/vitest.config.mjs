import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineProject } from "vitest/config";

const versionOf = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")).version;
const from = (path) => fileURLToPath(new URL(path, import.meta.url));
/** The server's icon as the build hands it over: the plugin's PNG, as a `data:` address. */
const icon = `data:image/png;base64,${readFileSync(
  new URL("./plugin/icon.png", import.meta.url),
).toString("base64")}`;

/**
 * The @nulib/clover-mcp test project: Node, as a server runs the library; the viewer
 * app's tests ask for jsdom themselves. None needs a build: in source the app's HTML is
 * a stand-in (`src/viewer-html.ts`), the example server imports the library by its name
 * and gets its source, the ready server takes the docs' engine from the docs' own source
 * (`src/engine.ts`, by the root's names for it, `docs/…` and `content/…`), and what the
 * build writes is checked by `npm run test:build`.
 */
export default defineProject({
  define: {
    __APP_ICON__: JSON.stringify(icon),
    __APP_VERSION__: JSON.stringify(versionOf("./package.json")),
    __CLOVER_VERSION__: JSON.stringify(versionOf("../clover/package.json")),
  },
  resolve: {
    alias: [
      { find: "@nulib/clover-mcp", replacement: from("./src/index.ts") },
      { find: /^docs\//, replacement: from("../../docs/") },
      { find: /^content\//, replacement: from("../../content/") },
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
