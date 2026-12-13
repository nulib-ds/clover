/*
 * Builds @nulib/clover-mcp, in four steps:
 *
 * 1. The viewer app (`viewer/`), over the workspace's build of `@nulib/clover` (build
 *    that first), into one HTML file kept in memory (`single-file.mjs`).
 * 2. The library (`src/index.ts`) with that file inside it, as an ES module and as
 *    CommonJS: a server imports it and has the app, with no file to find at run time.
 * 3. The example server (`examples/local-server/`), for trying the app in a host.
 * 4. The ready server (`src/bin.ts`), Clover's agent tools over stdio, as one file with
 *    all it needs inside it but the library, the file beside it, whose viewer app it
 *    gives a host: the package's `bin`, which a coding agent starts.
 *
 * `npm run build:types` writes the types after it.
 */
import { existsSync, readFileSync } from "node:fs";
import { chmod, readFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { pageStyles, singleFile } from "./single-file.mjs";
import { viewerHtml } from "./viewer-html.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const { version } = JSON.parse(await read("package.json"));
// The Clover the agent tools describe: this repository's, as the build finds it.
const { version: cloverVersion } = JSON.parse(
  await read("../clover/package.json"),
);
// The server's icon, which its plugin's manifest names too: Clover's, as a PNG.
const icon = `data:image/png;base64,${(
  await readFile(new URL("../plugin/icon.png", import.meta.url))
).toString("base64")}`;

const clover = new URL(
  "../../clover/dist/web-components/index.mjs",
  import.meta.url,
);
if (!existsSync(clover)) {
  console.error(
    "The viewer app is built over @nulib/clover's build: run `npm run build -w @nulib/clover` first.",
  );
  process.exit(1);
}

/** What every step shares: no config file of its own, and only warnings said. */
const shared = { configFile: false, root, logLevel: "warn" };

/**
 * Zod marks some of its own code pure in a place Rollup does not read: Rollup drops the
 * mark and says so. Nothing of ours to fix, and nothing lost. Every other warning is said.
 */
const onwarn = (warning, warn) => {
  if (
    warning.code === "INVALID_ANNOTATION" &&
    warning.id?.includes("/node_modules/zod/")
  ) {
    return;
  }
  warn(warning);
};

/**
 * A script that Clover's build names by its address beside the module (the map's worker,
 * `new URL("../assets/….js", import.meta.url)`): the page has no addresses, so the file
 * joins the build, and the module asks the loader for it as the page runs
 * (`__cloverMcpAsset`, `loader.js`). Vite's own rule for such files does not find this
 * one in Clover's minified build.
 */
const filesByAddress = () => ({
  name: "clover-mcp:files-by-address",
  transform(code, id) {
    if (!id.includes("/clover/dist/") || !code.includes("import.meta.url")) {
      return null;
    }
    let found = false;
    const out = code.replace(
      /\bnew URL\(\s*("[^"]+\.m?js")\s*,\s*import\.meta\.url\s*\)/g,
      (match, quoted) => {
        const file = resolve(dirname(id), JSON.parse(quoted));
        if (!existsSync(file)) return match;
        found = true;
        const reference = this.emitFile({
          type: "asset",
          name: basename(file),
          source: readFileSync(file),
        });
        return `new URL(import.meta.ROLLUP_FILE_URL_${reference})`;
      },
    );
    return found ? { code: out, map: null } : null;
  },
  resolveFileUrl: ({ fileName }) =>
    `__cloverMcpAsset(${JSON.stringify(fileName)})`,
});

/**
 * The app's modules, in SystemJS's format, which `loader.js` can run from text.
 */
export const viewerOutput = async () => {
  const { output } = await build({
    ...shared,
    define: { __APP_VERSION__: JSON.stringify(version) },
    plugins: [filesByAddress()],
    build: {
      write: false,
      target: "es2022",
      minify: "esbuild",
      modulePreload: false,
      assetsInlineLimit: 0,
      reportCompressedSize: false,
      // The map and the stream player are each one large module: nothing to split.
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        input: fileURLToPath(new URL("../viewer/src/main.ts", import.meta.url)),
        output: {
          format: "system",
          entryFileNames: "[name]-[hash].js",
          chunkFileNames: "[name]-[hash].js",
          assetFileNames: "[name]-[hash][extname]",
        },
        onwarn,
      },
    },
  });
  return output;
};

/** The viewer app, one HTML file. */
export const buildViewer = async () =>
  singleFile({
    template: await read("viewer/index.html"),
    css: await pageStyles(await read("viewer/src/viewer.css")),
    output: await viewerOutput(),
  });

/** The library, the app's HTML inside it. The server SDK is the consumer's own. */
const buildLibrary = (html) =>
  build({
    ...shared,
    plugins: [viewerHtml(html)],
    build: {
      outDir: "dist",
      emptyOutDir: false,
      target: "node20",
      minify: false,
      reportCompressedSize: false,
      lib: {
        entry: "src/index.ts",
        formats: ["es", "cjs"],
        fileName: (format) => (format === "es" ? "index.js" : "index.cjs"),
      },
      rollupOptions: { external: [/^@modelcontextprotocol\//, /^node:/] },
    },
  });

/**
 * The example server: one file to run with Node. It imports the library by its name, as
 * a server of your own does; built, it takes the file beside it, so the app is in the
 * package once for each way of importing the library, not again here. Zod is inside it,
 * so it runs wherever the library does.
 */
const buildExample = () =>
  build({
    ...shared,
    define: { __APP_VERSION__: JSON.stringify(version) },
    build: {
      outDir: "dist",
      emptyOutDir: false,
      target: "node20",
      minify: false,
      reportCompressedSize: false,
      ssr: true,
      rollupOptions: {
        input: { "local-server": "examples/local-server/index.ts" },
        external: [/^@modelcontextprotocol\//, /^node:/, "@nulib/clover-mcp"],
        onwarn,
        output: {
          format: "es",
          entryFileNames: "[name].js",
          paths: { "@nulib/clover-mcp": "./index.js" },
        },
      },
    },
    ssr: { noExternal: ["zod"] },
  });

/**
 * The ready server: one file to run with Node, the package's `bin`. Everything it needs
 * is inside it or beside it, so `npx` starts it with nothing more to install, on the MCP
 * SDK it was built and tested with: the SDK and Zod, and the docs' engine
 * (`src/engine.ts`), taken from the docs' own source by the root's names for it
 * (`docs/…`, `content/…`), with what the engine reads of Clover's source and of the sizes
 * its build measured. The viewer app it gives a host is the library's, the file beside
 * it, as the example server's is: the app is in the package once for each way of
 * importing the library, not again here.
 */
const buildBin = async () => {
  await build({
    ...shared,
    define: {
      __APP_ICON__: JSON.stringify(icon),
      __APP_VERSION__: JSON.stringify(version),
      __CLOVER_VERSION__: JSON.stringify(cloverVersion),
      // The docs' pages are the published site's, whatever a build of the docs was told
      // its address is.
      "process.env.NEXT_PUBLIC_SITE_URL": "undefined",
    },
    resolve: {
      alias: [
        // The SDK's default validator, Ajv, is left out: the server never makes one.
        {
          find: "@modelcontextprotocol/server/_shims",
          replacement: fileURLToPath(
            new URL("./sdk-shims.mjs", import.meta.url),
          ),
        },
        {
          find: /^docs\//,
          replacement: fileURLToPath(
            new URL("../../../docs/", import.meta.url),
          ),
        },
        {
          find: /^content\//,
          replacement: fileURLToPath(
            new URL("../../../content/", import.meta.url),
          ),
        },
      ],
    },
    build: {
      outDir: "dist",
      emptyOutDir: false,
      target: "node20",
      minify: false,
      reportCompressedSize: false,
      ssr: true,
      rollupOptions: {
        input: { bin: "src/bin.ts" },
        external: [/^node:/, "@nulib/clover-mcp"],
        onwarn,
        output: {
          format: "es",
          entryFileNames: "[name].js",
          banner: "#!/usr/bin/env node",
          inlineDynamicImports: true,
          paths: { "@nulib/clover-mcp": "./index.js" },
        },
      },
    },
    ssr: { noExternal: true },
  });
  // Run as a command, as `npx` and a `bin` run it.
  await chmod(new URL("../dist/bin.js", import.meta.url), 0o755);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = await buildViewer();
  await buildLibrary(html);
  await buildExample();
  await buildBin();
}
