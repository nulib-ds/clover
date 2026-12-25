/**
 * `@nulib/clover/web-components` as built (`npm run build:web-components`): Preact, not
 * React; kept by a bundler that imports it for its effect; each element's code loaded
 * only when one is on the page; MapLibre and hls.js only on demand; MapLibre's worker
 * found from any path; its types and Custom Elements Manifest written from the specs; and
 * what each page loads, against its budget and as `sizes.json` records it.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import ts from "typescript";

import { SHEETS } from "./clover-sheets.mjs";
import { manifestOf, readSpecs, typesOf } from "./custom-elements.mjs";
import {
  ELEMENT_DIR as dir,
  PAGES,
  pageFiles,
  pageGzip,
  VIEWER_DIR,
  viewerEntryFiles,
  viewerEntryGzip,
  pageSource,
} from "./element-size.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const budget = JSON.parse(
  readFileSync(join(root, "build/size-budget.json"), "utf8"),
);
const VIEWER = ["clover-viewer"];
const LABELS = ["clover-root", "clover-label"];
const FOUR = ["clover-root", "clover-label", "clover-body", "clover-items"];

test("the elements are built, with a classic-script loader beside them", () => {
  assert.ok(existsSync(join(dir, "index.mjs")), "run npm run build first");
  assert.ok(existsSync(join(dir, "index.umd.js")));
});

test("the classic-script loader says when the module cannot load", () => {
  const loader = readFileSync(join(dir, "index.umd.js"), "utf8");
  assert.match(loader, /\.catch\(/);
  assert.match(loader, /could not load/);
});

test("Preact draws them, not React", () => {
  const source = pageSource(VIEWER);
  assert.ok(!/react-dom\.production|scheduler\.production/.test(source));
  assert.ok(
    /\.__H\b|\.__k\b/.test(source),
    "Preact's internals should be there",
  );
});

test("a page loads only the elements it uses", () => {
  // The script defines every element and draws none: no Preact until one connects.
  assert.ok(!/\.__H\b|\.__k\b/.test(pageSource([])));
  /*
   * A page of labels never loads a Canvas (its renderer), or the Viewer's template; a
   * Canvas alone, once it draws (its renderer loads then), not the template. The template
   * is known by its class as its code writes it, quoted: its stylesheet has it as a
   * selector, and the entry's spec names its props.
   */
  const CANVAS = "webglcontextlost";
  const TEMPLATE = '"clover-template-default"';
  const labels = pageSource(LABELS);
  assert.ok(!labels.includes(CANVAS) && !labels.includes(TEMPLATE));
  assert.ok(pageSource(FOUR).includes(CANVAS));
  const canvas = pageSource(
    PAGES.find(([, key]) => key === "canvasElementGzip")[2],
  );
  assert.ok(canvas.includes(CANVAS) && !canvas.includes(TEMPLATE));
  assert.ok(pageSource(VIEWER).includes(TEMPLATE));
});

/*
 * What tells that a view is a PDF's (`core/pdf.ts`), which the Body, a Canvas and a
 * `<clover-pdf>` each ask, rides with what lays a Canvas out (`sharedChunk`,
 * `web-components.config.mjs`), so no page loads a chunk for it, nor one with no view its
 * code. Told by the code itself, as `<clover-pdf>`'s own chunk is a `pdf-….mjs` too.
 */
test("what tells a PDF's view loads with a view's layout, and never with a page of labels", () => {
  const holding = readdirSync(dir).filter(
    (file) =>
      file.endsWith(".mjs") &&
      readFileSync(join(dir, file), "utf8").includes("application\\/pdf"),
  );
  assert.equal(holding.length, 1, holding.join(", "));
  assert.match(holding[0], /^layout-/);
  assert.ok(pageFiles(FOUR).has(holding[0]));
  assert.ok(!pageFiles(LABELS).has(holding[0]));
});

test("a page loads the sheets of what it draws, and most of the stylesheet with the first part that draws any of it", () => {
  // The sheets a page's files register, by key (`addSheet`, `clover-sheets.mjs`).
  const sheetsOf = (tags) => {
    const source = pageSource(tags);
    return [
      ...SHEETS.map(({ key }) => key),
      ...["styles-1", "styles-2", "styles-3", "styles-4"],
    ].filter((key) => source.includes(`"${key}"`));
  };
  // A page of labels: the light parts' sheets, which every page loads, and no run.
  const labels = sheetsOf(LABELS);
  assert.deepEqual(labels, [
    "styles/scale",
    "styles/contrast",
    "ui/ReadMore",
    "components/Primitives/Primitives",
    "components/Label/Label",
    "components/Status/Status",
  ]);
  // Nor has a Passage a run, though what it asks of full screen rides with the views'.
  assert.deepEqual(sheetsOf(["clover-root", "clover-passage"]), labels);
  // A viewer: the runs too, its template among them; never what media, maps or the other
  // templates bring, which load as those draw.
  const viewer = sheetsOf(VIEWER);
  for (const run of ["styles-1", "styles-2", "styles-3", "styles-4"])
    assert.ok(viewer.includes(run), `a viewer's page must load ${run}`);
  for (const lazy of [
    "maplibre",
    "components/Map/Map",
    "components/Canvas/media/MediaBody",
    "components/Canvas/media/Transport",
    "templates/document/Document",
    "templates/gallery/Gallery",
  ])
    assert.ok(!viewer.includes(lazy), `${lazy} must load as it draws`);
  // Each lazy sheet rides with its code, in a chunk a page loads only for it.
  const files = readdirSync(dir).filter((file) => file.endsWith(".mjs"));
  const holding = (key) =>
    files.filter((file) =>
      readFileSync(join(dir, file), "utf8").includes(`"${key}"`),
    );
  assert.ok(holding("maplibre").some((file) => file.startsWith("MapView-")));
  assert.ok(
    holding("templates/document/Document").some((file) =>
      file.startsWith("Document-"),
    ),
  );
});

test("MapLibre, hls.js and PDF.js load only on demand; their workers are found from any path", () => {
  const files = readdirSync(dir).filter((file) => file.endsWith(".mjs"));
  const front = pageFiles(VIEWER);
  for (const name of ["maplibre-gl", "hls", "pdfjs-display"]) {
    const chunk = files.find((file) => file.startsWith(`${name}-`));
    assert.ok(chunk, `${name} must be emitted`);
    assert.ok(!front.has(chunk), `${name} must stay deferred`);
  }
  const source = pageSource([]);
  assert.ok(
    /new URL\("assets\/maplibre-gl-worker-[^"]+",\s*import\.meta\.url\)/.test(
      source,
    ),
    "MapLibre's worker must resolve against the module, not the site root",
  );
  // PDF.js's, named where a PDF opens: its address is on no page's first view.
  const worker =
    /new URL\("assets\/(pdfjs-worker-([\w-]+)\.js)",\s*import\.meta\.url\)/;
  assert.doesNotMatch(source, /pdfjs-/);
  const opens = files
    .map((file) => readFileSync(join(dir, file), "utf8"))
    .filter((code) => worker.test(code));
  assert.equal(opens.length, 1);
  const [, file, hash] = worker.exec(opens[0]);
  assert.ok(existsSync(join(dir, "assets", file)));
  // It finds its decoders beside it by its own name.
  assert.ok(existsSync(join(dir, `assets/pdfjs-decoders-${hash}.js`)));
  assert.ok(!/["']\/assets\//.test(pageSource(VIEWER)));
});

test("the Viewer's own entry is built whole, and a page with it alone loads less", (t) => {
  for (const file of ["index.mjs", "index.umd.js", "index.d.mts"])
    assert.ok(
      existsSync(join(VIEWER_DIR, file)),
      `viewer/${file} must be built`,
    );
  const files = [...viewerEntryFiles()];
  const source = files
    .map((file) => readFileSync(join(VIEWER_DIR, file), "utf8"))
    .join("\n");
  assert.ok(/"clover-viewer"/.test(source), "it defines <clover-viewer>");
  assert.ok(!/react-dom\.production|scheduler\.production/.test(source));
  // Whole: a few files, not the shared entry's dozens, and fewer bytes for it.
  assert.ok(files.length <= 6, `${files.length} files`);
  const whole = viewerEntryGzip();
  const shared = pageGzip(["clover-viewer"]);
  t.diagnostic(
    `<clover-viewer>, its own entry: ${(whole / 1000).toFixed(1)} kB gzip in ${files.length} files (shared entry ${(shared / 1000).toFixed(1)} kB; budget ${(budget.viewerEntryGzip / 1000).toFixed(1)} kB)`,
  );
  assert.ok(whole < shared);
  assert.ok(whole <= budget.viewerEntryGzip, `${whole} B gzip, over budget`);
});

test("every file the Viewer's own entry names is there, in its folder or the one above", (t) => {
  // From its two entry files along every module and asset their code names (an import, a
  // lazy `import()`, a `new URL(…, import.meta.url)`), each resolved against the file that
  // names it, as a browser resolves it. `dedupe-viewer.mjs` takes the copies both builds
  // wrote out of `viewer/` and points them at `../`: none may lead nowhere, or out of
  // `web-components/`.
  const NAMED = /(["'`])((?:\.\.?\/|assets\/)[\w./-]+)\1/g;
  const reached = new Set();
  const queue = ["index.mjs", "index.umd.js"].map((file) =>
    join(VIEWER_DIR, file),
  );
  while (queue.length) {
    const file = queue.pop();
    if (reached.has(file)) continue;
    reached.add(file);
    // PDF.js's worker names no file so: what its WebAssembly calls its imports only looks
    // like one. It finds its decoders by its own name, as above.
    if (!/\.m?js$/.test(file) || /\/pdfjs-worker-/.test(file)) continue;
    for (const [, , path] of readFileSync(file, "utf8").matchAll(NAMED)) {
      const named = resolve(dirname(file), path);
      const by = relative(dir, file);
      assert.ok(
        !relative(dir, named).startsWith(".."),
        `${by} names ${path}, outside web-components/`,
      );
      assert.ok(existsSync(named), `${by} names ${path}, which is not there`);
      queue.push(named);
    }
  }
  const above = [...reached].filter(
    (file) => !file.startsWith(VIEWER_DIR + sep),
  );
  t.diagnostic(
    `<clover-viewer>'s own entry reaches ${reached.size} files, ${above.length} of them in the folder above`,
  );
  assert.ok(
    above.length > 0,
    "what both entries use loads from the folder above",
  );
  // And the chunk map the size measures read (`element-size.mjs`).
  const map = JSON.parse(
    readFileSync(join(VIEWER_DIR, ".vite/manifest.json"), "utf8"),
  );
  for (const { file } of Object.values(map))
    assert.ok(
      existsSync(join(VIEWER_DIR, file)),
      `viewer/.vite/manifest.json names ${file}, which is not there`,
    );
});

test("what each page loads stays within budget", (t) => {
  for (const [name, key, tags] of PAGES) {
    const size = pageGzip(tags);
    t.diagnostic(
      `${name.padEnd(22)} ${(size / 1000).toFixed(1)} kB gzip (budget ${(budget[key] / 1000).toFixed(1)} kB)`,
    );
    assert.ok(size <= budget[key], `${name}: ${size} B gzip, over budget`);
  }
});

test('a bundler keeps `import "@nulib/clover/web-components"`, which defines the elements, and the Viewer\'s own entry', async () => {
  // The package is side-effect free but for its CSS and these entries (`sideEffects`), so
  // an import for its effect alone, as Get Started shows, must survive tree-shaking.
  for (const entry of ["web-components", "web-components/viewer"]) {
    const { outputFiles } = await build({
      stdin: {
        contents: `import "@nulib/clover/${entry}";`,
        resolveDir: resolve(root, "../.."),
      },
      bundle: true,
      format: "esm",
      write: false,
      logLevel: "silent",
    });
    assert.match(outputFiles[0].text, /customElements\.define\(/, entry);
    assert.match(outputFiles[0].text, /"clover-viewer"/, entry);
  }
});

/*
 * `root.clover`'s own methods (`own()` in `elements/api.ts`) are typed by hand in
 * `web-components-api.d.ts`, which no compiler holds to the code: one left out there is
 * one a typed page cannot call (`contents()` was, until 4.0.0-beta.1).
 */
test("every method root.clover adds is in CloverRootApi", () => {
  const api = readFileSync(
    join(root, "src/web-components/elements/api.ts"),
    "utf8",
  );
  const body = api.slice(api.indexOf("function own("), api.indexOf("\n}\n"));
  const names = [...body.matchAll(/^ {4}(?:get )?([a-zA-Z]+)\(/gm)].map(
    ([, name]) => name,
  );
  assert.ok(names.length > 10, `read ${names.length} methods from own()`);
  const types = readFileSync(
    join(root, "build/web-components-api.d.ts"),
    "utf8",
  );
  const from = types.indexOf("export interface CloverRootApi {");
  const typed = types.slice(from, types.indexOf("\n}\n", from));
  for (const name of names) {
    assert.match(
      typed,
      new RegExp(`\\n  (?:readonly )?${name}[?(:]`),
      `root.clover.${name} is not in CloverRootApi (build/web-components-api.d.ts): add its type`,
    );
  }
});

/*
 * The page's own buttons in place of Clover's (`controlButtons`) are typed by hand there
 * too, while the elements use every one they are given (`toControlButtons`): a key left
 * out is a button that works and that a typed page cannot write (a Scene's `rotateUp` and
 * `rotateDown` were, until 2026-12-22).
 */
test("CloverControlButtons names each control React's ControlButtons does, and no other", () => {
  const REACT = "src/ui/controlButtons.ts";
  const ELEMENTS = "build/web-components-api.d.ts";
  const keysOf = (file, type) => {
    const { statements } = ts.createSourceFile(
      file,
      readFileSync(join(root, file), "utf8"),
      ts.ScriptTarget.Latest,
    );
    const declared = statements.find(({ name }) => name?.text === type);
    const members = (declared?.type ?? declared)?.members;
    assert.ok(members?.length, `${file} must declare ${type}, key by key`);
    return members.map(({ name }) => name.text);
  };
  const react = keysOf(REACT, "ControlButtons");
  const elements = keysOf(ELEMENTS, "CloverControlButtons");
  const missing = react.filter((key) => !elements.includes(key));
  assert.deepEqual(
    missing,
    [],
    `CloverControlButtons (${ELEMENTS}) leaves out what ControlButtons (${REACT}) has: add ${missing
      .map((key) => `\`${key}?: (control: CloverControl) => Element;\``)
      .join(" and ")}`,
  );
  const unknown = elements.filter((key) => !react.includes(key));
  assert.deepEqual(
    unknown,
    [],
    `CloverControlButtons (${ELEMENTS}) has ${unknown.join(" and ")}, which ControlButtons (${REACT}) has not: add it there too, or take it out`,
  );
});

test("the types and the manifest are the specs', every element, attribute and event", async () => {
  const { SPECS, DOCS, HANDLE } = await readSpecs();
  const written = JSON.parse(
    readFileSync(join(dir, "custom-elements.json"), "utf8"),
  );
  assert.deepEqual(written, manifestOf(SPECS, DOCS));
  const types = readFileSync(join(dir, "index.d.mts"), "utf8");
  assert.equal(types, typesOf(SPECS, DOCS, HANDLE));
  // What a page's script reaches is typed too: the root's API, the Canvas's handle.
  assert.match(types, /export interface CloverRootApi \{/);
  assert.match(types, /export interface CloverCanvasHandle \{[^}]*zoomBy\(/);
  assert.match(types, /readonly clover: CloverRootApi \| null;/);
  assert.match(types, /readonly handle: CloverCanvasHandle \| null;/);
  const declared = written.modules[0].declarations;
  for (const spec of SPECS) {
    const declaration = declared.find((each) => each.tagName === spec.tag);
    assert.ok(declaration, `${spec.tag} must be in the manifest`);
    assert.deepEqual(
      declaration.attributes.map(({ name }) => name),
      Object.keys(spec.attributes),
    );
    assert.deepEqual(
      declaration.events.map(({ name }) => name),
      Object.keys(spec.events ?? {}),
    );
  }
  for (const spec of SPECS) {
    assert.match(types, new RegExp(`"${spec.tag}": ${DOCS[spec.tag].name};`));
  }
  assert.match(
    types,
    /"clover-canvas-change": CustomEvent<\{ canvasId: string \}>;/,
  );
});

test("sizes.json records what each page loads, as measured", () => {
  const sizes = JSON.parse(
    readFileSync(join(root, "build/sizes.json"), "utf8"),
  );
  for (const [, key, tags] of PAGES) {
    assert.equal(
      sizes[key],
      pageGzip(tags),
      `${key}: run npm run build:sizes after the element's build`,
    );
  }
});
