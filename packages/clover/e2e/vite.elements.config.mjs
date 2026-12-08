import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

import elements from "../build/web-components.config.mjs";
import { cloverTiers } from "./clover-tiers.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * A page of Clover's elements (`e2e/elements`), served over the package's source as the
 * element build makes them: Preact for React, and the stylesheet in its runs; or, for
 * `?css=base` and `?css=spacing`, base.css's tiers in its place (`e2e/elements/tiers.ts`).
 */
export default defineConfig({
  root: resolve(root, "e2e/elements"),
  resolve: elements.resolve,
  plugins: [...elements.plugins, cloverTiers()],
  esbuild: elements.esbuild,
  json: elements.json,
  // Bundled from the start, so a cold cache gives a page one Preact. The dev server's JSX
  // imports `preact/jsx-dev-runtime`, which the scan does not find, and the elements' JSX
  // loads lazily: Vite would find it only after a page had loaded, bundle Preact again
  // under new names, and reload the page, two copies of Preact meeting there meanwhile.
  optimizeDeps: { include: ["preact/jsx-dev-runtime"] },
  server: { port: 4323, strictPort: true, fs: { allow: [root] } },
  logLevel: "warn",
});
