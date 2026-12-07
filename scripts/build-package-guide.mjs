/**
 * Writes the guide `@nulib/clover` carries for coding agents, `packages/clover/llms.txt`
 * (`packageGuide`, `docs/lib/agents.ts`): what the site's `llms.txt` says first, Clover at
 * a glance, what it handles, the Viewer and composing, for the version being built, then
 * where that version's types and Custom Elements Manifest are in the package. An agent in
 * a project that has Clover installed reads it at `node_modules/@nulib/clover/llms.txt`,
 * with no network and no browser.
 *
 * The package's build runs it last (`build:guide` in `packages/clover/package.json`),
 * after `build/sizes.mjs`, so the sizes it gives are that build's. The file is written,
 * never kept in Git, and `packages/clover/build/guide.test.mjs` holds it to the build.
 *
 * Its words are the docs' own (`docs/lib/`, TypeScript, with the docs' path aliases), so
 * they are loaded through Vite, as Vitest loads them for the docs' tests. Nothing is
 * served or watched, and the package's source still imports nothing of the docs.
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

const root = fileURLToPath(new URL("..", import.meta.url));
const OUT = "packages/clover/llms.txt";

// The docs' modules read the repository from where they run (`shippedLanguages`).
process.chdir(root);
// The guide a release carries names the site itself, whatever a build of the docs was
// told its address is (`siteUrl`, `docs/lib/site.ts`).
delete process.env.NEXT_PUBLIC_SITE_URL;

const server = await createServer({
  root,
  configFile: false,
  plugins: [tsconfigPaths()],
  appType: "custom",
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const { packageGuide } = await server.ssrLoadModule("/docs/lib/agents.ts");
  const guide = packageGuide();
  writeFileSync(resolve(root, OUT), guide);
  console.log(
    `build-package-guide: ${OUT}, ${(Buffer.byteLength(guide) / 1000).toFixed(1)} kB`,
  );
} finally {
  await server.close();
}
