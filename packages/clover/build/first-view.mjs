/*
 * Holds the figures the site states to what a browser fetches (Mat, 2026-10-27: "to first
 * view"). `build/sizes.mjs` measures each page to its first view without a browser, by the
 * lazy chunks it says that view loads (`FIRST_VIEW`, `UPGRADER`, the elements' module
 * keys); this builds each page as an app would, opens it in Chrome until it draws, gzips
 * every file of Clover's it fetched, as `sizes.mjs` counts them, and fails where the two
 * disagree, naming what was fetched. It needs Chrome and nothing beyond this machine, so
 * CI runs it too (`.github/workflows/test.yml`; 2026-12-06, after three figures fell under
 * what a browser fetches while it ran by hand alone). The mocks it opens are the docs'
 * own, answered from `public/mocks` at their published addresses (`MOCKS`), and the
 * Cookbook's recording from the package's copy (`RECIPE`), as the package's end-to-end
 * suite answers its copies (Mat, 2026-10-28: "lean on local mocks"): what is deployed is
 * no part of it. What those name on other hosts gets a stand-in (`answer`): one
 * description for every image service, one small picture for every image and tile, a
 * second of silence for a recording, a basemap of one color. The browser finds no host
 * but this machine (`ARGS`), so a request `answer` does not know fails here as in CI.
 *
 *     npm run build -w @nulib/clover && npm run check:first-view -w @nulib/clover
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { build } from "vite";

import { BROWSERS } from "./browsers.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const elements = join(root, "dist/web-components");
const sizes = JSON.parse(readFileSync(join(root, "build/sizes.json"), "utf8"));
// Under the workspace's `node_modules`, so the app resolves React and `@nulib/clover`.
const app = resolve(root, "../../node_modules/.cache/clover-first-view");
const PORT = 4499;
const HERE = `http://localhost:${PORT}`;
const MOCKS = "https://clover.iiif.library.northwestern.edu/mocks";
/** The mocks' files, as `npm run build:mocks` writes them for the docs. */
const LOCAL_MOCKS = resolve(root, "../../public/mocks");
/** A Cookbook recipe's Manifest, by its folder's name: the package's copy answers it. */
const RECIPE =
  /^https:\/\/iiif\.io\/api\/cookbook\/recipe\/([^/]+)\/manifest\.json$/;
const LOCAL_RECIPES = join(root, "src/fixtures/iiif-cookbook");

/**
 * The plainest resources: an image and a PDF (written here), MP4 audio, a model, a
 * navPlace point.
 */
const IMAGE = `${HERE}/image.json`;
const REPORT = `${HERE}/report.json`;
const AUDIO =
  "https://iiif.io/api/cookbook/recipe/0002-mvm-audio/manifest.json";
const MODEL = `${MOCKS}/esu-shrine/manifest.json`;
const PLACE = `${MOCKS}/navplace/manifest.json`;
// Gallery draws no grid for a Manifest of one item: the catalog has many.
const PAGES_OF = `${MOCKS}/paged/manifest.json`;
const IMAGE_SERVICE =
  "https://iiif.dc.library.northwestern.edu/iiif/3/1ece48b0-8a49-491d-9f3f-90dc8bcca1ac";
const [WIDTH, HEIGHT] = [3968, 2685];
/** A Manifest of one Canvas, `size` its width and height where it has them, painting `body`. */
const painting = (id, label, body, size) => ({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id,
  type: "Manifest",
  label: { en: [label] },
  items: [
    {
      id: `${HERE}/canvas/1`,
      type: "Canvas",
      ...size,
      items: [
        {
          id: `${HERE}/canvas/1/page`,
          type: "AnnotationPage",
          items: [
            {
              id: `${HERE}/canvas/1/page/1`,
              type: "Annotation",
              motivation: "painting",
              target: `${HERE}/canvas/1`,
              body: { ...body, ...size },
            },
          ],
        },
      ],
    },
  ],
});
/** The resources written here, by the path each is served at. */
const WRITTEN = {
  "/image.json": painting(
    IMAGE,
    "A bus on State Street",
    {
      id: `${IMAGE_SERVICE}/full/600,/0/default.jpg`,
      type: "Image",
      format: "image/jpeg",
      service: [
        { id: IMAGE_SERVICE, profile: "level2", type: "ImageService3" },
      ],
    },
    { width: WIDTH, height: HEIGHT },
  ),
  "/report.json": painting(REPORT, "A report", {
    id: `${HERE}/report.pdf`,
    type: "Text",
    format: "application/pdf",
  }),
};
/** The PDF, which its page paints whole: one of the package's own for its tests. */
const PDF = join(root, "src/fixtures/pdf/tagged.pdf");

/** A part alone, in a box it can fill, as a page gives it one. */
const boxed = (element) => `<div style="height: 600px">${element}</div>`;

/** React pages: `[figure, its value, the app, what it counts]`. */
const REACT = [
  ...[
    ["Default", "defaultTemplateFirstViewGzip", IMAGE, ""],
    ["Document", "documentTemplateFirstViewGzip", IMAGE, "Document"],
    ["Gallery", "galleryTemplateFirstViewGzip", PAGES_OF, "Gallery"],
  ].map(([name, key, url, template]) => [
    `<Viewer>, ${name}`,
    sizes[key],
    [
      `import Viewer from "@nulib/clover";`,
      template && `import { ${template} } from "@nulib/clover/templates";`,
      `import "@nulib/clover/styles.css";`,
      template && `import "@nulib/clover/templates.css";`,
      `export default () => <Viewer ${template ? `template={${template}} ` : ""}iiifContent="${url}" />;`,
    ]
      .filter(Boolean)
      .join("\n"),
    { template: true },
  ]),
  ...[
    ["Canvas", "canvasFirstViewGzip", IMAGE, "index"],
    ["Timeline", "timelineFirstViewGzip", AUDIO, "index"],
    ["Scene", "sceneFirstViewGzip", MODEL, "index"],
    ["Pdf", "pdfFirstViewGzip", REPORT, "index"],
    ["Map", "mapFirstViewGzip", PLACE, "map"],
  ].map(([part, key, url, entry]) => [
    `<${part}> alone`,
    sizes[key],
    [
      `import { ${part} } from "@nulib/clover${entry === "map" ? "/map" : ""}";`,
      `import "@nulib/clover/styles.css";`,
      `export default () => <div style={{ height: 600 }}><${part} iiifContent="${url}" style={{ height: "100%" }} /></div>;`,
    ].join("\n"),
    { template: false },
  ]),
];

/** Web component pages, as a CDN serves `dist/web-components/`: `[figure, value, entry, markup, counts]`. */
const ELEMENTS = [
  [
    "<clover-viewer>, its own entry",
    sizes.viewerEntryGzip,
    "viewer/index.mjs",
    `<clover-viewer iiif-content="${IMAGE}"></clover-viewer>`,
    { template: true },
  ],
  [
    "<clover-viewer>",
    sizes.webComponentsGzip,
    "index.mjs",
    `<clover-viewer iiif-content="${IMAGE}"></clover-viewer>`,
    { template: true },
  ],
  [
    "<clover-viewer> in Document",
    sizes.documentElementGzip,
    "index.mjs",
    `<clover-viewer template="document" iiif-content="${IMAGE}"></clover-viewer>`,
    { template: true },
  ],
  [
    "<clover-viewer> in Gallery",
    sizes.galleryElementGzip,
    "index.mjs",
    `<clover-viewer template="gallery" iiif-content="${IMAGE}"></clover-viewer>`,
    { template: true },
  ],
  [
    "<clover-root> and <clover-label>",
    sizes.labelPageGzip,
    "index.mjs",
    `<clover-root iiif-content="${IMAGE}"><clover-label></clover-label></clover-root>`,
    { template: false },
  ],
  ...[
    ["Canvas", IMAGE],
    ["Timeline", AUDIO],
    ["Scene", MODEL],
    ["Pdf", REPORT],
    // What asks the page's policy whether MapLibre's worker may start comes with the
    // worker, in a chunk of its own, as a PDF's view asks it too (`core/blob-workers.ts`).
    ["Map", PLACE, /^blob-workers-/],
  ].map(([part, url, theirs]) => [
    `<clover-${part.toLowerCase()}> alone`,
    sizes.elementPartsAlone[part],
    "index.mjs",
    boxed(
      `<clover-${part.toLowerCase()} iiif-content="${url}" style="display: block; height: 100%"></clover-${part.toLowerCase()}>`,
    ),
    { template: false, theirs },
  ]),
];

/**
 * Never counted: engines others make, loaded on demand; a part's, the upgrader too, and
 * the upgrade step that loads with it (`core/upgrade.ts`, with `keep-fragments.ts`, a
 * chunk of its own since 2026-10-30), which a Presentation 4 resource needs neither of.
 */
const THEIRS =
  /^(maplibre-gl|maplibre-gl-worker|maplibre-sheet|worker|hls|pdfjs)-/;
const UPGRADER = /^(upgrader|upgrade|keep-fragments)-/;
// What `sizes.mjs` measures as `gzipSync(…, { level: 9 })`.
const gzip = (code) => gzipSync(code, { level: 9 }).length;
// Gzip does not add up file by file: a few hundred bytes either way are its rounding.
const SLACK = 300;

let serving = { dir: app, page: "" };
const TYPES = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".html": "text/html",
};
/** The kinds of the mocks' files. */
const MOCK_TYPES = {
  ".json": "application/json",
  ".glb": "model/gltf-binary",
  ".txt": "text/plain",
  ".vtt": "text/vtt",
};

/**
 * Any image service's description of itself: the one Northwestern's server gives for this
 * script's image (`IMAGE_SERVICE`, 2026-12-06), under the id asked for, so each page asks
 * for the sizes it asks that server for.
 */
const described = (id) => ({
  "@context": "http://iiif.io/api/image/3/context.json",
  id,
  type: "ImageService3",
  protocol: "http://iiif.io/api/image",
  profile: "level2",
  width: WIDTH,
  height: HEIGHT,
  sizes: [1, 2, 4, 8, 16].map((by) => ({
    width: Math.floor(WIDTH / by),
    height: Math.floor(HEIGHT / by),
  })),
  tiles: [{ width: 256, height: 256, scaleFactors: [1, 2, 4, 8, 16] }],
  extraFeatures: [
    "canonicalLinkHeader",
    "mirroring",
    "profileLinkHeader",
    "rotationArbitrary",
    "sizeByDistortedWh",
    "sizeByForcedWh",
    "sizeByWhListed",
    "sizeUpscaling",
  ],
  extraFormats: ["gif", "tif", "webp"],
  extraQualities: ["color", "gray", "bitonal"],
});
/** A 64 × 64 gray PNG, for every image and tile. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAKUlEQVR42u3MQREAAAwCIKMb3RD77SAA6VEEAoFAIBAIBAKBQCAQfA8G320AeXC6efoAAAAASUVORK5CYII=",
  "base64",
);
/** A second of silence, as a WAV, for a recording. */
const SILENCE = (() => {
  const rate = 8000;
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + rate, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  // PCM, one channel, 8 bits a sample.
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate, 28);
  head.writeUInt16LE(1, 32);
  head.writeUInt16LE(8, 34);
  head.write("data", 36);
  head.writeUInt32LE(rate, 40);
  return Buffer.concat([head, Buffer.alloc(rate, 128)]);
})();
/** The Map's default basemap (`DEFAULT_STYLE_URL`, `src/components/Map/basemap.ts`), as one color. */
const BASEMAP = "tiles.openfreemap.org";
const STYLE = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "ground",
      type: "background",
      paint: { "background-color": "#e6e8eb" },
    },
  ],
};

/** The file that answers a mock's address, or a Cookbook recipe's Manifest. */
function fileOf(url) {
  if (url.href.startsWith(`${MOCKS}/`))
    return join(
      LOCAL_MOCKS,
      decodeURIComponent(
        url.pathname.slice(new URL(MOCKS).pathname.length + 1),
      ),
    );
  const recipe = RECIPE.exec(url.href)?.[1];
  return recipe ? join(LOCAL_RECIPES, `${recipe}.json`) : undefined;
}

/** A picture by its address, where the page fetches it as data (a tile, a size of an image). */
const PICTURE = /\.(jpe?g|png|webp|gif)$/i;

/**
 * Answers a request to another host from this machine, and notes in `strays` one it has
 * no stand-in for, which fails the check: give it one here, never the network.
 */
function answer(route, strays) {
  const url = new URL(route.request().url());
  const type = route.request().resourceType();
  const send = (contentType, body) =>
    route.fulfill({
      status: 200,
      contentType,
      headers: { "access-control-allow-origin": "*" },
      body,
    });
  // A mock or a recipe, from its file: its Manifest and everything it names under its address.
  const file = fileOf(url);
  if (file)
    return existsSync(file)
      ? send(
          MOCK_TYPES[extname(file)] ?? "application/octet-stream",
          readFileSync(file),
        )
      : route.fulfill({ status: 404 });
  if (url.pathname.endsWith("/info.json"))
    return send(
      TYPES[".json"],
      JSON.stringify(described(url.href.slice(0, -"/info.json".length))),
    );
  if (url.hostname === BASEMAP)
    return send(TYPES[".json"], JSON.stringify(STYLE));
  if (type === "media") return send("audio/wav", SILENCE);
  if (type === "image" || PICTURE.test(url.pathname))
    return send("image/png", PNG);
  strays.add(url.href);
  return route.fulfill({ status: 404 });
}

const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url.split("?")[0]);
  if (WRITTEN[path]) {
    response.writeHead(200, {
      "content-type": TYPES[".json"],
      "access-control-allow-origin": "*",
    });
    return response.end(JSON.stringify(WRITTEN[path]));
  }
  if (path === "/report.pdf") {
    response.writeHead(200, { "content-type": "application/pdf" });
    return response.end(readFileSync(PDF));
  }
  if (path === "/" && serving.page) {
    response.writeHead(200, { "content-type": TYPES[".html"] });
    return response.end(serving.page);
  }
  const file = path.startsWith("/wc/")
    ? join(elements, path.slice("/wc/".length))
    : join(serving.dir, path === "/" ? "index.html" : path);
  if (!existsSync(file)) {
    response.writeHead(404);
    return response.end();
  }
  response.writeHead(200, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
  });
  response.end(readFileSync(file));
}).listen(PORT);

/**
 * No host but this machine, so nothing a page asks for is left to a server that is not
 * here; and WebGL in software where there is no GPU, as in CI.
 */
const ARGS = [
  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost",
  "--enable-unsafe-swiftshader",
];
const browser = await chromium
  .launch({ channel: "chrome", args: ARGS })
  .catch(() => chromium.launch({ args: ARGS }));

const failures = [];

/** Opens the page until it draws, and resolves to the files of ours it fetched. */
async function fetched(name, prefix) {
  const context = await browser.newContext({
    viewport: { width: 1400, height: 900 },
  });
  const page = await context.newPage();
  const strays = new Set();
  await page.route(
    (url) => /^https?:$/.test(url.protocol) && url.origin !== HERE,
    (route) => answer(route, strays),
  );
  const files = new Set();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // A request no route met looks for its host, and finds none (`ARGS`).
  page.on("requestfailed", (request) => {
    if (/NAME_NOT_RESOLVED/.test(request.failure()?.errorText ?? ""))
      strays.add(request.url());
  });
  page.on("requestfinished", (request) => {
    const url = new URL(request.url());
    if (url.origin === HERE && url.pathname.startsWith(prefix))
      files.add(url.pathname.slice(prefix.length));
  });
  await page.goto(HERE);
  // Long enough for the resource, its renderer and what it draws with.
  await page.waitForTimeout(10_000);
  await context.close();
  if (errors.length) throw new Error(errors.join("\n"));
  if (strays.size)
    failures.push(
      `${name}: asked another host for what this check has no stand-in for: ${[...strays].join(", ")}. ` +
        `Give it one in answer() (build/first-view.mjs), never the network.`,
    );
  return files;
}

const report = (name, stated, counted, files, css = 0) => {
  const kB = (bytes) => (bytes / 1000).toFixed(1);
  const off = counted - stated;
  console.log(
    `${name.padEnd(36)} stated ${kB(stated).padStart(6)} kB, fetched ${kB(counted).padStart(6)} kB${css ? ` (CSS ${kB(css)})` : ""}`,
  );
  if (Math.abs(off) > SLACK)
    failures.push(
      `${name}: sizes.json says ${stated} B, a browser fetched ${counted} B (${off > 0 ? "+" : ""}${off}). ` +
        `Fetched: ${files.join(", ")}. Update what it says the first view loads in build/sizes.mjs ` +
        `(FIRST_VIEW, UPGRADER) or build/element-size.mjs (UPGRADER, the pages' module keys).`,
    );
};

/** Builds the app around `App.jsx` as a production app builds, into `dist/`. */
async function buildApp(code) {
  writeFileSync(join(app, "App.jsx"), code);
  const outDir = join(app, "dist");
  await build({
    configFile: false,
    root: app,
    logLevel: "error",
    esbuild: { jsx: "automatic" },
    build: {
      outDir,
      emptyOutDir: true,
      // As `consumer-bundle.mjs` builds: for Clover's browsers, no polyfill, which is not Clover's.
      target: BROWSERS,
      modulePreload: { polyfill: false },
      chunkSizeWarningLimit: Infinity,
      rollupOptions: {
        onwarn() {},
        // React in a chunk of its own, never counted.
        output: {
          manualChunks: (id) =>
            /node_modules\/(react|react-dom|scheduler)\//.test(id)
              ? "react"
              : undefined,
        },
      },
    },
  });
  return outDir;
}

try {
  mkdirSync(app, { recursive: true });
  writeFileSync(
    join(app, "index.html"),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>First view</title></head><body><div id="app"></div><script type="module" src="./main.jsx"></script></body></html>`,
  );
  writeFileSync(
    join(app, "main.jsx"),
    `import { createRoot } from "react-dom/client";\nimport App from "./App.jsx";\ncreateRoot(document.getElementById("app")).render(<App />);\n`,
  );
  /*
   * What an app with no Clover in it loads besides React (its `createRoot`, its imports),
   * taken off each page: the app's own code, never Clover's.
   */
  const bare = await buildApp("export default () => <div />;");
  const own = readdirSync(join(bare, "assets"))
    .filter((file) => file.endsWith(".js") && !file.startsWith("react-"))
    .reduce(
      (sum, file) => sum + gzip(readFileSync(join(bare, "assets", file))),
      0,
    );
  for (const [name, stated, code, { template }] of REACT) {
    const outDir = await buildApp(code);
    // Its entry counts: what a page imports statically of Clover's is bundled into it.
    serving = { dir: outDir, page: "" };
    const files = [...(await fetched(name, "/"))].filter(
      (file) => /\.(js|css)$/.test(file) && !/^assets\/react-/.test(file),
    );
    const counted = files.filter((file) => {
      const base = file.split("/").pop();
      if (THEIRS.test(base) || (!template && UPGRADER.test(base))) return false;
      // A part's React figure is its script; `styles.css` is every part's at once.
      return template || !file.endsWith(".css");
    });
    const css = counted.filter((file) => file.endsWith(".css"));
    const js = counted.filter((file) => !file.endsWith(".css"));
    const styles = css.length
      ? gzip(
          css
            .map((file) => readFileSync(join(outDir, file), "utf8"))
            .join("\n"),
        )
      : 0;
    const size =
      js.reduce(
        (sum, file) => sum + gzip(readFileSync(join(outDir, file))),
        0,
      ) +
      styles -
      own;
    report(name, stated, size, counted, styles);
  }
  for (const [name, stated, entry, markup, { template, theirs }] of ELEMENTS) {
    serving = {
      dir: app,
      page: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>First view</title><script type="module" src="/wc/${entry}"></script></head><body>${markup}</body></html>`,
    };
    const files = [...(await fetched(name, "/wc/"))].filter((file) =>
      /\.(m?js|css)$/.test(file),
    );
    const counted = files.filter((file) => {
      const base = file.split("/").pop();
      return (
        !THEIRS.test(base) &&
        !theirs?.test(base) &&
        (template || !UPGRADER.test(base))
      );
    });
    report(
      name,
      stated,
      counted.reduce(
        (sum, file) => sum + gzip(readFileSync(join(elements, file))),
        0,
      ),
      counted,
    );
  }
} finally {
  await browser.close();
  server.close();
  rmSync(app, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`\n${failures.join("\n\n")}`);
  process.exit(1);
}
