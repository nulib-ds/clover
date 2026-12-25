/*
 * PDF.js's files in the package's builds, beside the modules that load it (`pdfjs.mjs`
 * compiles them all). Its worker and its decoders are scripts, not modules: React's build
 * has them as text too, to start a worker from a `blob:`, and the elements' as files alone.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NOTICES, PDFJS_OUT } from "./pdfjs.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OWN_WORKER = resolve(root, "src/components/Pdf/ownWorker.ts");
const read = (file) => readFileSync(resolve(PDFJS_OUT, file));

/**
 * For React's build: the worker and its decoders by the names `package.json`'s `exports`
 * give them, for a page to serve from its own site (`setPdfWorkerUrl()`), and the licenses
 * of all that both builds carry of PDF.js.
 */
export const pdfJsFiles = () => ({
  name: "clover-pdfjs-files",
  apply: "build",
  generateBundle() {
    for (const [fileName, file] of [
      ["pdf-worker.js", "pdfjs-worker.js"],
      ["pdf-decoders.js", "pdfjs-decoders.js"],
      [NOTICES, NOTICES],
    ])
      this.emitFile({ type: "asset", fileName, source: read(file) });
  },
});

/**
 * For the elements' builds: the worker and its decoders as files beside the modules, as
 * MapLibre's worker is, and the first one's address in place of their text
 * (`ownWorker.ts`). Their names share one hash, of both, since the worker finds the
 * decoders by its own name (`inWorker.ts`).
 */
export const pdfJsWorkerFiles = () => ({
  name: "clover-pdfjs-worker-files",
  apply: "build",
  load(id) {
    if (id !== OWN_WORKER) return null;
    const files = ["worker", "decoders"].map((name) => ({
      name,
      source: read(`pdfjs-${name}.js`),
    }));
    const hash = createHash("sha256");
    for (const { source } of files) hash.update(source);
    const by = hash.digest("base64url").slice(0, 8);
    const [worker] = files.map(({ name, source }) =>
      this.emitFile({
        type: "asset",
        fileName: `assets/pdfjs-${name}-${by}.js`,
        source,
      }),
    );
    return `export const ownWorker = async () => import.meta.ROLLUP_FILE_URL_${worker};`;
  },
});
