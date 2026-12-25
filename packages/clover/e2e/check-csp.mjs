/*
 * Clover under a strict Content Security Policy, in a browser (Mat, 2026-11-03): pages
 * built from `dist/` as an app builds them, and the elements from `dist/web-components`,
 * each served with a policy that allows no `'unsafe-inline'`, no `data:` and no `blob:`,
 * then with Trusted Types required (`trusted-types clover`), and each compared with the
 * same page served with no policy. It fails on a policy violation Clover causes (but the
 * elements' one refused `<style>`, after which they adopt their sheets, and a map's
 * refused `blob:` worker, which it says it could not draw), on captions with no cues, on
 * IIIF HTML that does not show, on an element styled otherwise, in the view Print opens
 * too, on a map with a worker of the page's own that does not draw, and on a PDF whose
 * page is not painted as it is with no policy, or whose words are not all there.
 *
 *   node e2e/check-csp.mjs [chromium|firefox|webkit] [page]
 *
 * Run `npm run build -w @nulib/clover` first. The resources are the docs' mocks, served
 * from `public/mocks` at their published addresses, the Cookbook's video on
 * fixtures.iiif.io, so it needs the network, and a DASH stream from the page's own host
 * (Clover's stream fixture, `mcp/e2e/fixtures/stream/`). Every playback stays muted.
 */
import { createServer } from "node:http";
import { createRequire } from "node:module";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const pkg = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(pkg, "../..");
const require = createRequire(join(pkg, "package.json"));
const playwright = require("playwright");

const args = process.argv.slice(2);
const engine =
  args.find((arg) => ["chromium", "firefox", "webkit"].includes(arg)) ??
  "chromium";
const only = args.find((arg) => arg !== engine);

const MOCKS = "https://clover.iiif.library.northwestern.edu/mocks";
const VIDEO = `${MOCKS}/transcripts/manifest.json`;
const PLACE = `${MOCKS}/navplace/manifest.json`;
const RECORDING = `${MOCKS}/hindenburg/manifest.json`;
/** A Manifest of one Canvas painted by a DASH stream, both on the page's own host. */
const STREAMS = "http://localhost:4330/streams";
const DASH = `${STREAMS}/manifest.json`;
/** A Manifest to print, on the page's own host: a picture with words on it, and a logo. */
const PICTURES = "http://localhost:4330/pictures";
const PICTURED = `${PICTURES}/manifest.json`;
/** PDFs a Canvas paints, each its Manifest, on the page's own host: one with tags, two scans. */
const PDFS = "http://localhost:4330/pdfs";
const [TAGGED, JBIG2, JPEG2000] = ["tagged", "jbig2", "jpeg2000"].map(
  (name) => `${PDFS}/${name}.json`,
);
const STRICT =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https:; " +
  "media-src 'self' https:; connect-src 'self' https:; font-src 'self' https:; " +
  "worker-src 'self'; object-src 'none'; base-uri 'self'";
const POLICIES = {
  none: "",
  strict: STRICT,
  "trusted types": `${STRICT}; require-trusted-types-for 'script'; trusted-types clover`,
};

const react = (body, before = "") =>
  `import { createRoot } from "react-dom/client";
import Viewer, * as Clover from "@nulib/clover";
import "@nulib/clover/styles.css";
${before}
createRoot(document.getElementById("app")).render(<div className="tall">${body}</div>);
`;
/** Each page: its React module or its markup, and what it holds. */
const PAGES = {
  video: { react: react(`<Viewer iiifContent="${VIDEO}" />`), video: true },
  // A stream (HLS), which hls.js plays.
  /*
   * A stream (HLS): hls.js plays it through Media Source Extensions, whose media is a
   * `blob:` address, as every such player's is, so its page allows `media-src blob:`.
   */
  recording: {
    react: react(`<Clover.Timeline iiifContent="${RECORDING}" />`),
    stream: true,
    allow: { "media-src": "blob:" },
  },
  /*
   * A DASH stream, which Clover's own player plays through Media Source Extensions too,
   * its MPD read as XML through Clover's Trusted Types policy.
   */
  "dash stream": {
    react: react(`<Clover.Canvas iiifContent="${DASH}" />`),
    stream: true,
    allow: { "media-src": "blob:" },
  },
  // A Viewer whose values hold HTML, with a Map tab on Clover's own worker.
  viewer: { react: react(`<Viewer iiifContent="${PLACE}" />`), html: true },
  // A map on a worker the page serves, as a strict policy's page does.
  map: {
    react: react(
      `<Clover.Map iiifContent="${PLACE}" />`,
      `Clover.setMapWorkerUrl("/maplibre/maplibre-gl-worker.mjs");`,
    ),
    map: true,
  },
  /*
   * Print, pressed: the view it builds in a tab of its own, under its page's policy. The
   * page's own host is named, where its pictures are: in a tab that a script opened,
   * Firefox 148 takes `'self'` for nothing (142 does not, nor 163).
   */
  print: {
    react: react(`<Viewer iiifContent="${PICTURED}" print />`),
    print: true,
    allow: { "img-src": "http://localhost:4330" },
  },
  "elements, print": {
    markup: `<clover-viewer class="tall" iiif-content="${PICTURED}" print></clover-viewer>`,
    print: true,
    allow: { "img-src": "http://localhost:4330" },
  },
  "elements, video": {
    markup: `<clover-viewer class="tall" iiif-content="${VIDEO}"></clover-viewer>`,
    video: true,
    compare: true,
  },
  // The elements' map: its worker a file beside the element, on the page's own host.
  "elements, map": {
    markup: `<clover-map iiif-content="${PLACE}"></clover-map>`,
    compare: true,
    map: true,
  },
};
/*
 * Three PDFs, one of them in a Body. The scans need PDF.js's decoders: by WebAssembly
 * where the page's policy allows it, else in JavaScript, which comes with the worker.
 */
const pdfs = `<><Clover.Root iiifContent="${TAGGED}"><Clover.Body /></Clover.Root>
  <div><Clover.Pdf iiifContent="${JBIG2}" /></div>
  <div><Clover.Pdf iiifContent="${JPEG2000}" /></div></>`;
const pdfElements = `<clover-root iiif-content="${TAGGED}"><clover-body></clover-body></clover-root>
  <div><clover-pdf iiif-content="${JBIG2}"></clover-pdf></div>
  <div><clover-pdf iiif-content="${JPEG2000}"></clover-pdf></div>`;
/** The worker's address, as a page that asks for Trusted Types gives it: by a policy of its own. */
const workerUrl = `(({ trustedTypes }, url) =>
  trustedTypes
    ? trustedTypes.createPolicy("app", { createScriptURL: (given) => given }).createScriptURL(url)
    : url)(window, "/clover/pdf-worker.js")`;
Object.assign(PAGES, {
  // Clover's own worker, from a `blob:` address, which Trusted Types refuse: it says so.
  pdf: {
    react: react(pdfs),
    pdf: "refused by Trusted Types",
    compare: true,
    allow: { "worker-src": "blob:", "script-src": "'wasm-unsafe-eval'" },
  },
  // A worker the page serves, and no WebAssembly.
  "pdf, a worker of the page's own": {
    react: react(pdfs, `Clover.setPdfWorkerUrl(${workerUrl});`),
    pdf: true,
    compare: true,
    allow: { "trusted-types": "app" },
  },
  // The elements' worker is a file beside them, on the page's own host.
  "elements, pdf": {
    markup: pdfElements,
    pdf: "refused by Trusted Types",
    compare: true,
  },
  "elements, pdf, a worker of the page's own": {
    markup: pdfElements,
    before: `import { setPdfWorkerUrl } from "/elements/index.mjs";
setPdfWorkerUrl(${workerUrl});`,
    pdf: true,
    compare: true,
    allow: { "trusted-types": "app" },
  },
});
const slug = (name) => name.replace(/\W+/g, "-");

// In the workspace, as `build/first-view.mjs` builds, so the app finds Clover and React.
const app = join(site, "node_modules/.cache/clover-check-csp");
rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
const page = (title, head, body) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><link rel="stylesheet" href="/page.css">${head}</head><body><main id="app">${body}</main></body></html>`;
writeFileSync(
  join(app, "page.css"),
  "clover-viewer, clover-map { display: block } .tall { height: 640px }\n" +
    ":is(.clover-body, clover-pdf, .clover-pdf) { height: 240px }\n",
);
// The DASH stream: six seconds of VP9 in three parts, its MPD, and a Manifest that paints it.
mkdirSync(join(app, "streams"), { recursive: true });
for (const file of [
  "video.mpd",
  "init.mp4",
  "part-0.m4s",
  "part-1.m4s",
  "part-2.m4s",
])
  copyFileSync(
    join(pkg, "mcp/e2e/fixtures/stream", file),
    join(app, "streams", file),
  );
const streamSize = { width: 160, height: 120, duration: 6 };
writeFileSync(
  join(app, "streams/manifest.json"),
  JSON.stringify({
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: DASH,
    type: "Manifest",
    label: { en: ["Dickson Greeting, as a DASH stream"] },
    items: [
      {
        id: `${STREAMS}/canvas`,
        type: "Canvas",
        ...streamSize,
        items: [
          {
            id: `${STREAMS}/canvas/page`,
            type: "AnnotationPage",
            items: [
              {
                id: `${STREAMS}/canvas/painting`,
                type: "Annotation",
                motivation: "painting",
                body: {
                  id: `${STREAMS}/video.mpd`,
                  type: "Video",
                  format: "application/dash+xml",
                  ...streamSize,
                },
                target: `${STREAMS}/canvas`,
              },
            ],
          },
        ],
      },
    ],
  }),
);
// The Manifest to print: everything the view places, sizes or links.
mkdirSync(join(app, "pictures"), { recursive: true });
copyFileSync(
  join(pkg, "mcp/plugin/icon.png"),
  join(app, "pictures/picture.png"),
);
const square = {
  id: `${PICTURES}/picture.png`,
  type: "Image",
  format: "image/png",
  width: 128,
  height: 128,
};
writeFileSync(
  join(app, "pictures/manifest.json"),
  JSON.stringify({
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: PICTURED,
    type: "Manifest",
    label: { en: ["A picture"] },
    metadata: [{ label: { en: ["Kind"] }, value: { en: ["<b>An icon</b>"] } }],
    rights: "http://creativecommons.org/publicdomain/mark/1.0/",
    provider: [
      {
        id: PICTURES,
        type: "Agent",
        label: { en: ["Clover"] },
        logo: [square],
      },
    ],
    items: [
      {
        id: `${PICTURES}/canvas`,
        type: "Canvas",
        width: 1280,
        height: 1280,
        items: [
          {
            id: `${PICTURES}/canvas/page`,
            type: "AnnotationPage",
            items: [
              {
                id: `${PICTURES}/canvas/painting`,
                type: "Annotation",
                motivation: "painting",
                body: square,
                target: `${PICTURES}/canvas`,
              },
            ],
          },
        ],
        annotations: [
          {
            id: `${PICTURES}/canvas/text`,
            type: "AnnotationPage",
            items: [
              {
                id: `${PICTURES}/canvas/text/line`,
                type: "Annotation",
                motivation: "supplementing",
                body: { type: "TextualBody", value: "Clover", language: "en" },
                target: `${PICTURES}/canvas#xywh=100,100,800,200`,
              },
            ],
          },
        ],
      },
    ],
  }),
);
mkdirSync(join(app, "pdfs"), { recursive: true });
for (const id of [TAGGED, JBIG2, JPEG2000]) {
  const name = basename(id, ".json");
  copyFileSync(
    join(pkg, `src/fixtures/pdf/${name}.pdf`),
    join(app, `pdfs/${name}.pdf`),
  );
  const canvas = `${PDFS}/${name}/canvas`;
  writeFileSync(
    join(app, `pdfs/${name}.json`),
    JSON.stringify({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id,
      type: "Manifest",
      label: { en: [name] },
      items: [
        {
          id: canvas,
          type: "Canvas",
          width: 595,
          height: 842,
          items: [
            {
              id: `${canvas}/page`,
              type: "AnnotationPage",
              items: [
                {
                  id: `${canvas}/painting`,
                  type: "Annotation",
                  motivation: "painting",
                  body: {
                    id: `${PDFS}/${name}.pdf`,
                    type: "Text",
                    format: "application/pdf",
                  },
                  target: canvas,
                },
              ],
            },
          ],
        },
      ],
    }),
  );
}
for (const [name, { react: code, markup, before = "" }] of Object.entries(
  PAGES,
)) {
  if (only && name !== only) continue;
  const out = join(app, slug(name));
  if (markup) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, "before.mjs"), before);
    writeFileSync(
      join(out, "index.html"),
      page(
        name,
        `<script type="module" src="./before.mjs"></script><script type="module" src="/elements/index.mjs"></script>`,
        markup,
      ),
    );
    continue;
  }
  writeFileSync(join(app, "main.jsx"), code);
  writeFileSync(
    join(app, "index.html"),
    page(name, "", "").replace(
      "</body>",
      `<script type="module" src="./main.jsx"></script></body>`,
    ),
  );
  await build({
    configFile: false,
    root: app,
    base: `/${slug(name)}/`,
    logLevel: "error",
    esbuild: { jsx: "automatic" },
    build: {
      outDir: out,
      emptyOutDir: true,
      modulePreload: { polyfill: false },
      chunkSizeWarningLimit: Infinity,
      rollupOptions: { onwarn() {} },
    },
  });
}

const maplibre = dirname(require.resolve("maplibre-gl/dist/maplibre-gl.css"));
const TYPES = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".json": "application/json",
  ".mpd": "application/dash+xml",
  ".mp4": "video/mp4",
  ".m4s": "video/iso.segment",
  ".png": "image/png",
  ".pdf": "application/pdf",
};
let policy = "";
/** The policy goes with every file, not the page alone: a worker from an address takes its own answer's. */
let everywhere = false;
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  const file = pathname.startsWith("/elements/")
    ? join(pkg, "dist/web-components", pathname.slice(10))
    : pathname.startsWith("/maplibre/")
      ? join(maplibre, pathname.slice(10))
      : pathname.startsWith("/clover/")
        ? join(pkg, "dist", pathname.slice(8))
        : join(
            app,
            decodeURIComponent(pathname),
            pathname.endsWith("/") ? "index.html" : "",
          );
  if (!existsSync(file)) {
    response.writeHead(404);
    return response.end();
  }
  const headers = {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
  };
  if ((everywhere || extname(file) === ".html") && policy)
    headers["content-security-policy"] = policy;
  response.writeHead(200, headers);
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(4330, resolve));

// Chrome itself where asked (`CHANNEL=chrome`): Playwright's Chromium plays no H.264 or AAC.
const browser = await playwright[engine].launch(
  process.env.CHANNEL ? { channel: process.env.CHANNEL } : {},
);
const failures = [];

/** Every element a selector finds, as the browser styles it. */
const stylesOf = (tab, selector) =>
  tab.evaluate(
    (selector) =>
      [...document.querySelectorAll(selector)].map((element) => {
        const style = getComputedStyle(element);
        const values = [];
        for (let i = 0; i < style.length; i++)
          if (!/^(--|transition|animation)/.test(style[i]))
            values.push(`${style[i]}:${style.getPropertyValue(style[i])}`);
        return values.join("|");
      }),
    selector,
  );

/** Presses Print, and gives its view as styled, once it has asked the browser to print. */
async function print(tab) {
  await tab.getByRole("button", { name: "Download", exact: true }).click();
  const opened = tab.waitForEvent("popup");
  await tab.getByRole("button", { name: "Print", exact: true }).click();
  const view = await opened;
  await tab.waitForFunction(() => window.__asked);
  const styles = await stylesOf(view, "body *");
  await view.close();
  return styles;
}

/**
 * Each PDF once its first page is painted, or the view says why not: its status, how much
 * of its picture is dark, and its words.
 */
async function readPdfs(tab) {
  const read = () =>
    tab.evaluate(
      () =>
        new Promise((resolve) =>
          // WebKit gives what it has painted so far to a read outside a frame.
          requestAnimationFrame(() =>
            resolve(
              [...document.querySelectorAll(".clover-pdf")].map((figure) => {
                const canvas = figure.querySelector(".clover-pdf-page canvas");
                const { data } = canvas?.width
                  ? canvas
                      .getContext("2d")
                      .getImageData(0, 0, canvas.width, canvas.height)
                  : { data: [] };
                let ink = 0;
                for (let at = 0; at < data.length; at += 4)
                  if (data[at + 3] && data[at + 1] < 128) ink += 1;
                return {
                  status: figure.dataset.status,
                  ink,
                  words:
                    figure.querySelector(".clover-pdf-text")?.textContent ?? "",
                };
              }),
            ),
          ),
        ),
    );
  for (let wait = 0; wait < 240; wait++) {
    const pdfs = await read();
    if (
      pdfs.length === 3 &&
      pdfs.every(({ status, ink }) => status === "error" || ink) &&
      (pdfs[0].status === "error" || pdfs[0].words)
    )
      return pdfs;
    await tab.waitForTimeout(500);
  }
  return read();
}

/**
 * A page as served with a policy: what it violated, and what it shows. Its media has `patience`
 * to play, as it comes from the network.
 */
async function visit(name, policyName, patience = 15_000) {
  policy = Object.entries(PAGES[name].allow ?? {}).reduce(
    (written, [directive, source]) =>
      written.replace(
        new RegExp(`${directive} ([^;]*)`),
        `${directive} $1 ${source}`,
      ),
    POLICIES[policyName],
  );
  everywhere = Boolean(PAGES[name].pdf);
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const warnings = [];
  tab.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
  });
  await tab.addInitScript(() => {
    // Muted, whatever plays.
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      this.muted = true;
      // Kept, as a recording's element need not be in the page.
      window.__media = this;
      return play.call(this);
    };
    window.__violations = [];
    const note = (event) =>
      window.__violations.push(
        `${event.effectiveDirective} ${String(event.blockedURI).replace(/^(blob|data):.*/, "$1")}`,
      );
    document.addEventListener("securitypolicyviolation", note);
    // The tab Print opens: what is refused there, and no print dialog.
    const open = window.open;
    window.open = (...args) => {
      const view = open.apply(window, args);
      view.document.addEventListener("securitypolicyviolation", note);
      view.print = () => (window.__asked = true);
      return view;
    };
  });
  // No route where a tab is opened: with one, Playwright's Chromium holds its pictures back.
  if (!PAGES[name].print)
    await tab.route(`${MOCKS}/**`, (route) => {
      const path = new URL(route.request().url()).pathname.slice(
        "/mocks/".length,
      );
      const file = join(site, "public/mocks", decodeURIComponent(path));
      return existsSync(file)
        ? route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: { "access-control-allow-origin": "*" },
            body: readFileSync(file),
          })
        : route.fulfill({ status: 404 });
    });
  await tab.goto(`http://localhost:4330/${slug(name)}/`);
  const pdfs = PAGES[name].pdf ? await readPdfs(tab) : [];
  if (!pdfs.length) await tab.waitForTimeout(6000);
  // The Map tab, where there is one, so its map draws.
  await tab.evaluate(() =>
    [...document.querySelectorAll("button, [role=tab]")]
      .find((button) => /^Map$/.test(button.textContent.trim()))
      ?.click(),
  );
  await tab.waitForTimeout(pdfs.length ? 500 : 4000);
  // A recording, played a little (muted).
  if (PAGES[name].stream) {
    await tab
      .getByRole("button", { name: "Play", exact: true })
      .first()
      .click();
    await tab
      .waitForFunction(() => window.__media?.currentTime > 0, null, {
        timeout: patience,
      })
      .catch(() => {});
    await tab.waitForTimeout(1000);
  }
  const printed = PAGES[name].print && (await print(tab));
  const styles = await stylesOf(tab, "#app *");
  const shown = await tab.evaluate(() => {
    const video = document.querySelector("video");
    for (const track of video?.textTracks ?? [])
      if (track.mode === "disabled") track.mode = "hidden";
    const media = window.__media;
    return {
      // Whether the media played.
      played: media ? media.currentTime > 0 : null,
      cues: [...(video?.textTracks ?? [])].reduce(
        (total, track) => total + (track.cues?.length ?? 0),
        0,
      ),
      // IIIF's HTML, Clover's to write: not the map's credits, MapLibre's.
      html: [...document.querySelectorAll("[class*=clover] :is(p, a)")].filter(
        (element) => !element.closest(".clover-geomap"),
      ).length,
      map: document.querySelector(".clover-geomap")?.dataset.status,
      violations: [...new Set(window.__violations)],
    };
  });
  await tab.close();
  return { ...shown, styles, printed, warnings, pdfs };
}

for (const [name, expected] of Object.entries(PAGES)) {
  if (only && name !== only) continue;
  const open = await visit(name, "none");
  for (const policyName of ["strict", "trusted types"]) {
    // What plays with no policy is waited for: some engines have no codec for it at all.
    const seen = await visit(name, policyName, open.played ? 30_000 : 6000);
    const fail = (what) => failures.push(`${name}, ${policyName}: ${what}`);
    const compare = (seen, open, where) => {
      const differ = seen.filter((style, i) => style !== open[i]).length;
      if (differ || seen.length !== open.length)
        fail(`${differ} of ${open.length} nodes styled otherwise${where}`);
    };
    // Clover's own worker for PDFs is an address too, so Trusted Types refuse it.
    const workerless =
      expected.pdf === "refused by Trusted Types" &&
      policyName === "trusted types" &&
      seen.pdfs.some(({ status }) => status === "error");
    const allowed = new Set([
      // The elements' first `<style>`, refused: they adopt their sheets.
      ...(expected.markup ? ["style-src-elem inline"] : []),
      // Clover's own map worker, refused: the map says it could not be drawn.
      ...(name === "viewer"
        ? ["worker-src blob", "require-trusted-types-for trusted-types-sink"]
        : []),
      // MapLibre makes its worker and reads its credits from strings: the page's to allow.
      ...(expected.map && policyName === "trusted types"
        ? ["require-trusted-types-for trusted-types-sink"]
        : []),
      // WebAssembly, asked for once by starting a module of nothing.
      ...(expected.pdf && !expected.allow?.["script-src"]
        ? ["script-src wasm-eval"]
        : []),
      ...(workerless ? ["require-trusted-types-for trusted-types-sink"] : []),
    ]);
    for (const violation of seen.violations)
      if (!allowed.has(violation)) fail(`refused ${violation}`);
    if (expected.video && !seen.cues) fail("its captions have no cues");
    if (expected.stream && seen.played !== open.played)
      fail(`its stream ${seen.played ? "played" : "never played"}`);
    if (expected.html && seen.html !== open.html)
      fail(`${seen.html} of its ${open.html} HTML elements show`);
    // MapLibre makes its worker and reads its credits from strings, which Trusted Types
    // refuse but where the page's own default policy lets them through: no map to check.
    const mapless = expected.map && policyName === "trusted types";
    if (expected.compare && !mapless && !workerless)
      compare(seen.styles, open.styles, "");
    if (expected.print)
      compare(seen.printed, open.printed, " in the view it prints");
    if (expected.map && policyName === "strict" && seen.map !== "ready")
      fail(`its map is ${seen.map}, on a worker of the page's own`);
    if (name === "viewer" && seen.map) {
      if (seen.map !== "error")
        fail(`its map is ${seen.map}, its worker refused`);
      if (!seen.warnings.some((warning) => warning.includes("setMapWorkerUrl")))
        fail("its console never names setMapWorkerUrl");
    }
    for (const [at, { status, ink, words }] of seen.pdfs.entries()) {
      const free = open.pdfs[at];
      const which = `its PDF ${at + 1} of ${open.pdfs.length}`;
      if (workerless) {
        if (status !== "error")
          fail(`${which} is ${status}, its worker refused`);
      } else if (status !== "ready") fail(`${which} is ${status}`);
      else if (!free.ink || Math.abs(ink / free.ink - 1) > 0.01)
        fail(`${which} has ${ink} dots of ink, and ${free.ink} with no policy`);
      else if (words !== free.words) fail(`${which} has other words`);
    }
    if (
      workerless &&
      !seen.warnings.some((warning) => warning.includes("setPdfWorkerUrl"))
    )
      fail("its console never names setPdfWorkerUrl");
    console.log(
      `${engine} ${name}, ${policyName}: ${seen.violations.length ? seen.violations.join("; ") : "no violations"}; cues ${seen.cues}, HTML ${seen.html}, played ${seen.played}${seen.map ? `, map ${seen.map}` : ""}${seen.printed ? `, printed ${seen.printed.length} nodes` : ""}${seen.pdfs.map(({ status, ink }) => `, PDF ${status} ${ink}`).join("")}`,
    );
  }
}

await browser.close();
server.close();
rmSync(app, { recursive: true, force: true });
for (const failure of failures) console.log(`✗ ${failure}`);
console.log(failures.length ? `\n${failures.length} failures` : "\nall held");
process.exitCode = failures.length ? 1 : 0;
