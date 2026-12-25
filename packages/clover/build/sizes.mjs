/*
 * What a consumer ships from @nulib/clover, measured: the built `dist/` bundled as a Vite
 * app builds it for production (`consumer-bundle.mjs`), gzipped, keyed as
 * `size-budget.json` is. `bundle.test.mjs` holds each size to its budget. The package's
 * build records them in `sizes.json` (`npm run build:sizes`), which the docs' homepage
 * shows, so its figures are measured, never claimed: a build changes them only when what
 * a consumer ships changes.
 *
 *     npm run build -w @nulib/clover   # builds dist/, then records sizes.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { transformSync } from "esbuild";

import { bundleAsConsumer, gzipSize } from "./consumer-bundle.mjs";
import {
  PAGES,
  elementAdds,
  lazyKeys,
  pageGzip,
  viewerEntryGzip,
} from "./element-size.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");

/**
 * What a consumer's app ships up front for some named exports, built as Vite builds it
 * (`consumer-bundle.mjs`): the entry and every chunk it imports statically, gzipped. Lazy
 * chunks are left out. `also` adds exports of another entry, `[exports, entry]`, for what
 * a page imports together. `onDemand` measures instead what loads later, from the lazy
 * chunks it matches (MapLibre's), not everything lazy (the upgrader loads with any
 * content), but for the lazy chunks `apart` matches, which only some pages load, and
 * those `after` matches, with what they import, which a page has loaded already (a
 * reader of a DASH stream's own captions, after its player). `draws` adds the lazy chunks a page loads to its first view, each a pattern
 * for a lazy module, with what they import; `sheets` adds stylesheets, as one file, as an
 * app's bundler joins them.
 */
async function initialGzip(
  exports,
  entry = "index.mjs",
  {
    onDemand = null,
    apart = null,
    after = null,
    also = null,
    draws = null,
    sheets = null,
  } = {},
) {
  const line = (names, file) =>
    `export { ${names} } from ${JSON.stringify(resolve(dist, file))};`;
  const bundle = await bundleAsConsumer(
    [line(exports, entry), also && line(...also)].filter(Boolean).join("\n"),
  );
  const { chunks, initial } = bundle;
  const sum = (fileNames) =>
    [...fileNames].reduce(
      (total, fileName) => total + gzipSize(chunks.get(fileName).code),
      0,
    );
  if (!onDemand) {
    const drawn = new Set();
    const add = (fileName) => {
      if (drawn.has(fileName) || initial.has(fileName) || !chunks.has(fileName))
        return;
      drawn.add(fileName);
      chunks.get(fileName).imports.forEach(add);
    };
    for (const pattern of draws ?? []) {
      // By the modules it holds: Rollup gives some lazy chunks no facade (`LoadedCanvas`).
      const found = [...chunks.values()].filter(
        (chunk) =>
          chunk.isDynamicEntry &&
          chunk.moduleIds.some((id) => pattern.test(id)),
      );
      // A pattern that finds nothing measures a lighter page than the browser loads.
      if (!found.length)
        throw new Error(`${pattern} matches no lazy chunk of ${exports}`);
      found.forEach((chunk) => add(chunk.fileName));
    }
    const styles = sheets
      ? gzipSize(
          sheets
            .map((file) => readFileSync(resolve(dist, file), "utf8"))
            .join("\n"),
        )
      : 0;
    return { size: sum([...initial, ...drawn]) + styles, bundle };
  }
  // A lazy chunk by its facade, or by the modules it holds where Rollup gives it none (a
  // chunk other lazy chunks import from: the DASH player's, which its readers share).
  const lazy = (pattern) =>
    [...chunks.values()].filter(
      (chunk) =>
        pattern &&
        chunk.isDynamicEntry &&
        (chunk.facadeModuleId
          ? pattern.test(chunk.facadeModuleId)
          : chunk.moduleIds.some((id) => pattern.test(id))),
    );
  // What the page has loaded already: up front, and what `after` names with its imports.
  const loaded = new Set(initial);
  const load = (fileName) => {
    if (loaded.has(fileName) || !chunks.has(fileName)) return;
    loaded.add(fileName);
    chunks.get(fileName).imports.forEach(load);
  };
  lazy(after).forEach((chunk) => load(chunk.fileName));
  const away = new Set(lazy(apart).map((chunk) => chunk.fileName));
  const later = new Set();
  // Never back through what the page loaded, and on to everything it loads later.
  const reach = (fileName) => {
    if (
      later.has(fileName) ||
      !chunks.has(fileName) ||
      loaded.has(fileName) ||
      away.has(fileName)
    )
      return;
    later.add(fileName);
    const chunk = chunks.get(fileName);
    [...chunk.imports, ...chunk.dynamicImports].forEach(reach);
  };
  const found = lazy(onDemand);
  // A pattern that finds nothing measures nothing.
  if (!found.length) throw new Error(`${onDemand} matches no lazy chunk`);
  found.forEach((chunk) => reach(chunk.fileName));
  return { size: sum(later), bundle };
}

/**
 * A page's up-front size split three ways: the Viewer shell, the parts its template uses
 * (with their dependencies), and the template's own code. Gzip does not add up module by
 * module, so the exact total is divided by each group's share of the minified code.
 */
function split({ chunks, initial }, size) {
  const minified = { shell: 0, parts: 0, template: 0 };
  for (const fileName of initial) {
    for (const [id, module] of Object.entries(chunks.get(fileName).modules)) {
      if (!module.code) continue;
      const group = id.endsWith("/dist/components/Viewer/Viewer.mjs")
        ? "shell"
        : id.includes("/dist/templates/")
          ? "template"
          : "parts";
      minified[group] += transformSync(module.code, {
        minify: true,
      }).code.length;
    }
  }
  const all = minified.shell + minified.parts + minified.template;
  const shell = Math.round((size * minified.shell) / all);
  const parts = Math.round((size * minified.parts) / all);
  return { shell, parts, template: size - shell - parts };
}

const gzip = (file) => gzipSync(readFileSync(file), { level: 9 }).length;

/*
 * What a page loads to its first view, on the plainest resource of its kind (an image,
 * MP4 audio, a model, a PDF, a navPlace point), for the figures the site states (Mat,
 * 2026-10-27: "to first view"). React is the page's own, never counted, nor the engines
 * others make that load on demand (MapLibre and its worker, hls.js, three.js, PDF.js). A
 * template counts the upgrader, which reads every Presentation 2 and 3 resource, and its
 * stylesheets; a part counts neither, a Presentation 4 resource needing no upgrader and
 * `styles.css` being every part's at once. `build/first-view.mjs` checks each against
 * what a browser fetches.
 */
const UPGRADER = [/\/presentation-4\/upgrader\.js$/, /\/core\/upgrade\.mjs$/];
const LOADED_CANVAS = /\/components\/Canvas\/LoadedCanvas\.mjs$/;
/**
 * What a Manifest whose Ranges name regions loads as it is shown: the regions, drawn as
 * annotations (`core/range-regions.ts`), the Ranges' reader with them in its chunk.
 */
const REGIONS = [/\/core\/range-regions\.mjs$/];

const FIRST_VIEW = {
  Canvas: [LOADED_CANVAS],
  Timeline: [
    LOADED_CANVAS,
    /\/components\/Canvas\/media\/MediaBody\.mjs$/,
    /\/core\/ranges\.mjs$/,
    /\/core\/thumbnail\.mjs$/,
  ],
  Scene: [/\/components\/Scene\/Loaded\.mjs$/, /\/Scene\/cloverEngine\.mjs$/],
  // Its view, with its pages' words and what opens it; PDF.js is weighed by itself (`PDFJS`).
  Pdf: [/\/components\/Pdf\/Loaded\.mjs$/],
  // Its list too, drawn by Items as the map shows anything to list (`MapItems`), and what
  // keeps its places clear of its controls (`room`).
  Map: [
    /\/components\/Map\/LoadedMap\.mjs$/,
    /\/components\/Map\/MapItems\.mjs$/,
    /\/components\/Map\/room\.mjs$/,
  ],
};

/** Clover's DASH player, and the readers of a stream's own captions it loads apart. */
const DASH_PLAYER = /\/components\/Canvas\/media\/dash\/player\.mjs$/;
const DASH_CAPTIONS = /\/components\/Canvas\/media\/dash\/(text|cea608)\.mjs$/;

/** What is measured: `[name, budget key, exports, entry, options]`. */
const BUNDLES = [
  ["Canvas initial JS", "canvasInitialGzip", "Canvas"],
  // Presentation 4's Timeline and Scene, and a PDF, each on a page by itself.
  ["Timeline initial JS", "timelineInitialGzip", "Timeline"],
  ["Scene initial JS", "sceneInitialGzip", "Scene"],
  ["Pdf initial JS", "pdfInitialGzip", "Pdf"],
  // What a Scene loads when it first draws: its drawing, three.js with it, or Clover's own.
  [
    "three.js, on a Scene",
    "sceneOnDemandGzip",
    "Scene",
    "index.mjs",
    // Opt-in: a page that registers it (`@nulib/clover/three`).
    {
      onDemand: /\/components\/Scene\/engine\.mjs$/,
      also: ["registerThreeEngine", "three/index.mjs"],
    },
  ],
  [
    "Clover's 3D, on a Scene",
    "sceneCloverOnDemandGzip",
    "Scene",
    "index.mjs",
    { onDemand: /\/components\/Scene\/cloverEngine\.mjs$/ },
  ],
  // What a Canvas loads as a DASH stream plays: Clover's own player, and the MPD's reader.
  [
    "Clover's DASH player, on a stream",
    "dashOnDemandGzip",
    "Canvas",
    "index.mjs",
    { onDemand: DASH_PLAYER, apart: DASH_CAPTIONS },
  ],
  // And for a stream with its own captions, their readers besides (WebVTT and TTML, CEA-608).
  [
    "Clover's DASH captions, on a stream with its own",
    "dashCaptionsOnDemandGzip",
    "Canvas",
    "index.mjs",
    { onDemand: DASH_CAPTIONS, after: DASH_PLAYER },
  ],
  // `import Viewer from "@nulib/clover"`: a shell. `<Viewer />` loads Default later.
  ["Viewer shell", "viewerShellGzip", "default"],
  // `<Viewer template={X} />`: the shell, the template, and the parts it uses.
  ...[
    ["Default", "defaultTemplateGzip"],
    ["Document", "documentTemplateGzip"],
    ["Gallery", "galleryTemplateGzip"],
  ].map(([template, key]) => [
    `Viewer, ${template}`,
    key,
    "default",
    "index.mjs",
    { also: [template, "templates/index.mjs"], template },
  ]),
  /*
   * The same pages to their first view, with an image: the upgrader and the styles too.
   * Default as the README writes it, `<Viewer />` with no template, which loads Default
   * as it first draws, in a chunk of its own.
   */
  [
    "Viewer, Default, to first view",
    "defaultTemplateFirstViewGzip",
    "default",
    "index.mjs",
    {
      draws: [/\/dist\/templates\/default\/Default\.mjs$/, ...UPGRADER],
      sheets: ["styles.css"],
    },
  ],
  ...[
    [
      "Document",
      "documentTemplateFirstViewGzip",
      ["styles.css", "templates.css"],
    ],
    [
      "Gallery",
      "galleryTemplateFirstViewGzip",
      ["styles.css", "templates.css"],
    ],
  ].map(([template, key, sheets]) => [
    `Viewer, ${template}, to first view`,
    key,
    "default",
    "index.mjs",
    {
      also: [template, "templates/index.mjs"],
      // Gallery's is the catalog, whose Ranges name regions: the Root reads them.
      draws: template === "Gallery" ? [...UPGRADER, ...REGIONS] : UPGRADER,
      sheets,
    },
  ]),
  // Each part a page holds alone, to its first view: what it loads as it draws.
  ...[
    ["Canvas", "canvasFirstViewGzip", "index.mjs"],
    ["Timeline", "timelineFirstViewGzip", "index.mjs"],
    ["Scene", "sceneFirstViewGzip", "index.mjs"],
    ["Pdf", "pdfFirstViewGzip", "index.mjs"],
    ["Map", "mapFirstViewGzip", "map/index.mjs"],
  ].map(([part, key, entry]) => [
    `${part}, to first view`,
    key,
    part,
    entry,
    { draws: FIRST_VIEW[part] },
  ]),
  ["Map, before MapLibre", "mapInitialGzip", "Map", "map/index.mjs"],
  // What a press of Print loads to build its view: what builds it, the reader of a page's
  // text, and what blends a provider's logo. Download has come already, its button there.
  [
    "Print's view, on a press",
    "printOnDemandGzip",
    "default",
    "index.mjs",
    {
      onDemand: /\/components\/Download\/print\.mjs$/,
      after: /\/components\/Download\/Download\.mjs$/,
      also: ["Default", "templates/index.mjs"],
    },
  ],
  /*
   * Clover's translator, with the English it bundles (`i18n/config.ts`), for the i18n
   * page's head (Mat, 2026-11-05: "add a little tag in top right for size"). Every other
   * language is a chunk of its own, loaded the first time Clover is to speak it.
   */
  ["Translator, with English", "translatorGzip", "initCloverI18n"],
  // What a Viewer loads when its Map tab is first shown: MapLibre, and its stylesheet.
  [
    "MapLibre, on a map",
    "mapOnDemandGzip",
    "default",
    "index.mjs",
    {
      onDemand: /maplibre-gl|\/components\/Map\/maplibre-sheet\.mjs$/,
      also: ["Default", "templates/index.mjs"],
    },
  ],
];

/*
 * PDF.js, which a page loads as it first opens a PDF: its display code and its worker for
 * every PDF, and the rest only for one that needs it, so each has a figure of its own. By
 * the start of each file's name (`build/pdfjs.mjs`); the character maps come in some two
 * dozen chunks, of which an older PDF in Chinese, Japanese or Korean loads one or two, so
 * theirs is the largest.
 */
const PDFJS = [
  ["PDF.js, on a PDF", "pdfOnDemandGzip", "display"],
  ["PDF.js's worker, on a PDF", "pdfWorkerGzip", "worker-text"],
  ["PDF.js's decoders, no WebAssembly", "pdfDecodersGzip", "decoders-text"],
  ["PDF.js's JBIG2 and fax decoder", "pdfJbig2Gzip", "jbig2"],
  ["PDF.js's JPEG 2000 decoder", "pdfJpeg2000Gzip", "openjpeg"],
  ["PDF.js's Symbol font", "pdfSymbolGzip", "symbol"],
  ["PDF.js's Dingbats font", "pdfDingbatsGzip", "dingbats"],
  ["PDF.js's character maps, most", "pdfCharacterMapsGzip", "cmaps-"],
];

/*
 * What each part adds to a page that has a `Root`, for the homepage's Lightweight story's
 * tags and each part's page in the docs (Mat, 2026-10-22): the page with `Root` and the
 * part, less the page with `Root` alone, up front. Not budgeted on their own: the
 * templates that use them are. Recorded as `parts` in `sizes.json`.
 */
const PARTS = [
  "Thumbnail",
  "Label",
  "Body",
  "Items",
  "Summary",
  "Metadata",
  "Panel",
  "Annotations",
  "Collection",
  "Contents",
  "Search",
  "Transcript",
  "Download",
  "Language",
  "RequiredStatement",
  "Rights",
  "Homepage",
  "SeeAlso",
  "Rendering",
  "PartOf",
  "Id",
  "Provider",
  "Logo",
  "Passage",
];

/*
 * The parts a page holds with no `Root` (their docs' examples do): what a page with the
 * part alone loads to its first view, its JS (`FIRST_VIEW`). `Canvas`, `Timeline`,
 * `Scene`, `Pdf` and `Map` are already measured so (`BUNDLES`); `Value`, which loads
 * nothing as it draws, is measured here. Recorded as `partsAlone`, and as elements
 * `elementPartsAlone`, each element with the modules it loads as it draws, its sheets
 * among them: the same ones as its part (`FIRST_VIEW`), found by their keys in the
 * elements' chunk map (`lazyKeys`, `build/element-size.mjs`). A list kept by hand for
 * the elements once left out the map's own list (`MapItems`), 11.9 kB a browser fetched.
 */
const ALONE = [
  ["Canvas", "canvasFirstViewGzip", "canvasElementGzip"],
  ["Timeline", "timelineFirstViewGzip"],
  ["Scene", "sceneFirstViewGzip"],
  ["Pdf", "pdfFirstViewGzip"],
  ["Map", "mapFirstViewGzip"],
  ["Value"],
];

const STYLES = [
  ["styles.css", "stylesGzip", "styles.css"],
  ["templates.css", "templatesStylesGzip", "templates.css"],
  ["styles/core.css", "coreStylesGzip", "styles/core.css"],
  // The tiers (`build/tiers.mjs`), which a page that brings its own look imports instead.
  ["base.css", "baseStylesGzip", "base.css"],
  ["spacing.css", "spacingStylesGzip", "spacing.css"],
];

/**
 * Every size, in bytes gzipped: `sizes` by budget key (and `parts`, each part's share),
 * `rows` as `[name, key, size]` for a table, and `pages`, each template's page split
 * into the Viewer, its parts and its own code.
 */
export async function measure() {
  const sizes = {};
  const rows = [];
  const pages = [];
  for (const [name, key, exports, entry, options] of BUNDLES) {
    const { size, bundle } = await initialGzip(exports, entry, options);
    sizes[key] = size;
    rows.push([name, key, size]);
    if (options?.template) {
      pages.push([options.template, split(bundle, size), size]);
    }
  }
  const { chunks } = await bundleAsConsumer(
    `export { openPdf } from ${JSON.stringify(resolve(dist, "components/Pdf/engine.mjs"))};`,
  );
  for (const [name, key, file] of PDFJS) {
    const found = [...chunks.values()].filter((chunk) =>
      chunk.facadeModuleId?.includes(`/pdfjs/pdfjs-${file}`),
    );
    if (!found.length) throw new Error(`No chunk of PDF.js's is ${file}`);
    const size = Math.max(...found.map(({ code }) => gzipSize(code)));
    sizes[key] = size;
    rows.push([name, key, size]);
  }
  for (const [name, key, file] of STYLES) {
    const size = gzip(resolve(dist, file));
    sizes[key] = size;
    rows.push([name, key, size]);
  }
  // `@nulib/clover/web-components`: what a page loads with only some elements on it, the
  // stylesheet's eager runs included (`build/element-size.mjs`).
  for (const [name, key, tags] of PAGES) {
    sizes[key] = pageGzip(tags);
    rows.push([name, key, sizes[key]]);
  }
  // `@nulib/clover/web-components/viewer`: a page with a Viewer alone, built whole.
  sizes.viewerEntryGzip = viewerEntryGzip();
  rows.push([
    "<clover-viewer>, its own entry",
    "viewerEntryGzip",
    sizes.viewerEntryGzip,
  ]);
  const { size: rootAlone } = await initialGzip("Root");
  sizes.parts = {};
  for (const part of PARTS) {
    const { size } = await initialGzip(`Root, ${part}`);
    // Two builds chunk apart: one that says a part adds nothing is wrong, not light.
    if (size <= rootAlone)
      throw new Error(`${part} measured ${size - rootAlone} B over Root alone`);
    sizes.parts[part] = size - rootAlone;
  }
  /*
   * The same parts as elements: what each adds to a page with a `<clover-root>`, its
   * sheets with it (`elementAdds`), for the story's tags when the reader chose web
   * components (Mat, 2026-10-22). Recorded as `elementParts`.
   */
  sizes.elementParts = {};
  for (const part of PARTS) {
    const tag = `clover-${part.replace(/[A-Z]/g, (letter, at) => `${at ? "-" : ""}${letter.toLowerCase()}`)}`;
    const size = elementAdds(tag);
    if (size <= 0)
      throw new Error(`<${tag}> measured ${size} B over <clover-root> alone`);
    sizes.elementParts[part] = size;
  }
  sizes.partsAlone = {};
  sizes.elementPartsAlone = {};
  for (const [part, reactKey, elementKey] of ALONE) {
    const tag = `clover-${part.toLowerCase()}`;
    sizes.partsAlone[part] = reactKey
      ? sizes[reactKey]
      : (await initialGzip(part)).size;
    const draws = lazyKeys(FIRST_VIEW[part] ?? []);
    // A part that loads as it draws, and an element that loads none of it: a lighter page.
    if (FIRST_VIEW[part] && !draws.length)
      throw new Error(
        `<${tag}> has no lazy chunk for what ${part} loads as it draws`,
      );
    sizes.elementPartsAlone[part] = elementKey
      ? sizes[elementKey]
      : pageGzip([tag, ...draws]);
  }
  return { sizes, rows, pages };
}

/** Where the build records them, for the docs. */
export const SIZES_FILE = resolve(root, "build/sizes.json");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { sizes, rows } = await measure();
  writeFileSync(SIZES_FILE, `${JSON.stringify(sizes, null, 2)}\n`);
  for (const [name, , size] of rows) {
    console.log(`${name.padEnd(22)} ${(size / 1000).toFixed(1)} kB gzip`);
  }
  for (const [part, size] of Object.entries(sizes.parts)) {
    console.log(
      `${`+ ${part}`.padEnd(22)} ${(size / 1000).toFixed(1)} kB gzip`,
    );
  }
  for (const [part, size] of Object.entries(sizes.elementParts)) {
    console.log(
      `${`+ <clover-…> ${part}`.padEnd(22)} ${(size / 1000).toFixed(1)} kB gzip`,
    );
  }
  for (const [part, size] of Object.entries(sizes.partsAlone)) {
    const element = sizes.elementPartsAlone[part];
    console.log(
      `${`${part} alone`.padEnd(22)} ${(size / 1000).toFixed(1)} kB gzip, element ${(element / 1000).toFixed(1)} kB`,
    );
  }
}
