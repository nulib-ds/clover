/*
 * A painted PDF in the oldest browsers Clover is built for (`build/browsers.mjs`), and in
 * today's: what PDF.js and Clover's view of it must do in each, asked of the pages rather
 * than by comparing pictures. Run it at each upgrade of PDF.js, and before a release that
 * changes the view (`packages/clover/AGENTS.md`). It is no part of CI.
 *
 *   npm run build -w @nulib/clover
 *   npm run check:pdf-floor -w @nulib/clover -- [folder] [browser…]
 *
 * With no folder it runs in Playwright's own Chromium, Firefox and WebKit, as they are and
 * again without the methods the oldest lack (`chromium-less`…). The oldest themselves are
 * in a folder kept outside the repository, which this script only reads: it downloads
 * nothing, starts none that is not the very one named in `OLDEST` by its hash, and says
 * which it did not find. In the folder, each archive unpacked under its name:
 *
 *   chromium-99/   Chromium 99.0.4844.0, the archive `chrome-mac.zip`
 *   firefox-97/    Firefox 97.0.1, as Playwright 1.20 has it
 *   webkit-15.4/   WebKit 15.4, as Playwright 1.20 has it, for macOS on Apple silicon
 *   playwright-1.20/   `npm install playwright-core@1.20`, which drives the three
 *
 * They are years behind on security. Every browser here opens this script's own server
 * alone: a proxy that answers nothing takes any other address.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  readlinkSync,
} from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PdfDocument } from "../src/fixtures/pdf/make/document.mjs";

const pkg = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(pkg, "dist/web-components");
const TODAY = ["chromium", "firefox", "webkit"];
const OLDEST = {
  chromium: {
    folder: "chromium-99",
    run: "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
    sha256: "52c0ca438f0414395d3604e05eb1119e18c1e81823b1210904f0dfa1868500f9",
  },
  firefox: {
    folder: "firefox-97",
    run: "firefox/Nightly.app/Contents/MacOS/firefox",
    sha256: "0d1371758997ab3048e4bd3e503dea2d79f2a1dc2c84d52853a1bde76572063b",
  },
  webkit: {
    folder: "webkit-15.4",
    run: "pw_run.sh",
    sha256: "1b8a3df72a3c11363230467b8a86b34f59847830447a665577bcb9e566747343",
  },
};

/** One hash of everything in a folder: each file's path and its own hash, in order. */
function hashOf(folder) {
  const all = createHash("sha256");
  const walk = (at) => {
    for (const name of readdirSync(join(folder, at)).sort()) {
      const path = at ? `${at}/${name}` : name;
      const whole = join(folder, path);
      const found = lstatSync(whole);
      if (found.isDirectory()) walk(path);
      // The Finder's own, which a look at the folder leaves in it.
      else if (name !== ".DS_Store")
        all
          .update(`${path}\n`)
          .update(
            found.isSymbolicLink()
              ? readlinkSync(whole)
              : createHash("sha256").update(readFileSync(whole)).digest(),
          );
    }
  };
  walk("");
  return all.digest("hex");
}

/**
 * Takes away what the oldest lack and PDF.js or Clover's view might call, before a page's
 * own script runs, and before the worker's.
 */
const LESS = `(() => {
  const lists = ["findLast", "findLastIndex", "toSorted", "toReversed", "toSpliced", "with"];
  const steps = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  for (const [from, ...names] of [
    [Promise, "withResolvers", "try"],
    [URL, "parse", "canParse"],
    [Map.prototype, "getOrInsert", "getOrInsertComputed"],
    [WeakMap.prototype, "getOrInsert", "getOrInsertComputed"],
    [Map, "groupBy"],
    [Object, "groupBy"],
    [Math, "sumPrecise", "f16round"],
    [Uint8Array, "fromHex", "fromBase64"],
    [Uint8Array.prototype, "toHex", "toBase64", "setFromHex", "setFromBase64"],
    [ArrayBuffer.prototype, "transfer", "transferToFixedLength", "resize"],
    [steps, "map", "filter", "take", "drop", "flatMap", "reduce", "toArray", "forEach", "some", "every", "find"],
    [Array, "fromAsync"],
    [Array.prototype, ...lists],
    [Object.getPrototypeOf(Uint8Array.prototype), ...lists],
    [String.prototype, "isWellFormed", "toWellFormed"],
    [Set.prototype, "union", "intersection", "difference", "symmetricDifference", "isSubsetOf", "isSupersetOf", "isDisjointFrom"],
    [RegExp, "escape"],
    [Intl, "Segmenter"],
    [ReadableStream, "from"],
    [ReadableStream.prototype, Symbol.asyncIterator, "values"],
    [Response.prototype, "bytes"],
    [Blob.prototype, "bytes"],
    [AbortSignal, "any", "timeout"],
    [AbortSignal.prototype, "throwIfAborted"],
    [self, "Iterator", "OffscreenCanvas", "ImageDecoder", "Float16Array", "DecompressionStream", "CompressionStream", "scheduler", "requestIdleCallback"],
    ...(self.document
      ? [
          [Element.prototype, "checkVisibility", "setHTMLUnsafe", "moveBefore"],
          [HTMLElement.prototype, "inert", "popover", "showPopover", "hidePopover", "togglePopover"],
          [HTMLCanvasElement.prototype, "transferControlToOffscreen"],
          [CanvasRenderingContext2D.prototype, "roundRect", "reset", "letterSpacing", "wordSpacing"],
        ]
      : []),
  ])
    for (const name of names) delete from[name];
})();
`;

/** A PDF of more pages than are ever painted at once, each with words of its own. */
const FAR = 120;
function long() {
  const doc = new PdfDocument({ title: "A long PDF", lang: "en-US" });
  for (let page = 1; page <= FAR; page++)
    doc
      .page(420, 595)
      .paragraph(undefined, [`These words are on page ${page}.`], {
        x: 40,
        y: 60,
        width: 340,
        size: 14,
      });
  return doc.bytes();
}
/** Each PDF, and how many pages it has. */
const PDFS = {
  tagged: 3,
  untagged: 2,
  turned: 3,
  "mixed-sizes": 5,
  jbig2: 1,
  jpeg2000: 1,
  japanese: 1,
};
const files = new Map(
  Object.keys(PDFS).map((name) => [
    name,
    readFileSync(join(pkg, `src/fixtures/pdf/${name}.pdf`)),
  ]),
);
files.set("long", long());

const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript" };
/** While it is set, the worker starts without what `LESS` takes away. */
let less = false;
const server = createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  const send = (type, body) => {
    response.writeHead(200, { "Content-Type": type });
    response.end(body);
  };
  const [, kind, ...rest] = url.pathname.split("/");
  const name = rest.join("/");
  if (kind === "page")
    return send(
      "text/html",
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>PDFs</title><link rel="icon" href="data:,"><script type="module" src="/clover/index.mjs"></script></head><body><h1>PDFs</h1><div style="height: 640px">${url.searchParams.get("markup")}</div></body></html>`,
    );
  if (kind === "pdf" && files.has(basename(name, ".pdf")))
    return send("application/pdf", files.get(basename(name, ".pdf")));
  if (kind === "manifest")
    return send(
      "application/json",
      JSON.stringify(manifestOf(url.href, name.split(","))),
    );
  const file = join(dist, name);
  if (kind !== "clover" || !existsSync(file)) {
    response.writeHead(404);
    return response.end();
  }
  const body = readFileSync(file);
  send(
    TYPES[extname(file)] ?? "application/octet-stream",
    less && /worker[^/]*\.js$/.test(name) ? LESS + body : body,
  );
});
await new Promise((done) => server.listen(0, "localhost", done));
const HOST = `http://localhost:${server.address().port}`;

function manifestOf(id, names) {
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id,
    type: "Manifest",
    label: { en: [names.join(", ")] },
    items: names.map((name) => {
      const canvas = `${HOST}/canvas/${name}`;
      return {
        id: canvas,
        type: "Canvas",
        label: { en: [name] },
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
                  id: `${HOST}/pdf/${name}.pdf`,
                  type: "Text",
                  format: "application/pdf",
                },
                target: canvas,
              },
            ],
          },
        ],
      };
    }),
  };
}

const failures = [];
const [given, ...others] = process.argv.slice(2);
const folder = given && existsSync(given) ? resolve(given) : undefined;
const only = folder ? others : given ? [given, ...others] : [];

/** Every browser there is to ask, by name, and how each is started. */
const browsers = {};
const HOLE = "http://127.0.0.1:9";
const LOCAL = "localhost,127.0.0.1";
/** How an engine is started with every address but this machine's sent to that proxy. */
const offline = (engine) =>
  // Playwright sends Chromium's own localhost to a proxy it is given.
  engine === "chromium"
    ? {
        args: [
          `--proxy-server=${HOLE}`,
          `--proxy-bypass-list=${LOCAL.replace(",", ";")}`,
        ],
      }
    : { proxy: { server: HOLE, bypass: LOCAL } };
const today = createRequire(join(pkg, "package.json"))("playwright");
for (const engine of TODAY)
  for (const name of [engine, `${engine}-less`])
    browsers[name] = () => today[engine].launch(offline(engine));
for (const [engine, { folder: own, run, sha256 }] of Object.entries(OLDEST)) {
  const name = `old-${engine}`;
  if (only.length && !only.includes(name)) continue;
  const at = folder && join(folder, own);
  const driver = folder && join(folder, "playwright-1.20");
  const missing = !folder
    ? "no folder of the oldest browsers was given"
    : !existsSync(join(at, run))
      ? `it is not in ${at}`
      : !existsSync(join(driver, "node_modules/playwright-core"))
        ? `Playwright 1.20, which drives it, is not in ${driver}`
        : hashOf(at) !== sha256
          ? `what is in ${at} is not the one this script knows by its hash`
          : undefined;
  if (missing) {
    console.log(`${name}: NOT ASKED, as ${missing}`);
    if (folder || only.length)
      failures.push(`${name} was not asked: ${missing}`);
    continue;
  }
  const old = createRequire(join(driver, "package.json"))("playwright-core");
  browsers[name] = () =>
    old[engine].launch({
      executablePath: join(at, run),
      timeout: 240_000,
      ...offline(engine),
    });
}

/**
 * Asks again until the answer is a true one, else gives the last. Playwright 1.20 has no
 * `expect`, and its `waitForFunction` can't be told what to give back.
 */
async function until(ask, seconds = 120) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const answer = await ask();
    if (answer || Date.now() > end) return answer;
    await new Promise((done) => setTimeout(done, 100));
  }
}

/** In a page, before its own: how its runs of words lie over the ink of their page's picture. */
const HELPERS = () => {
  const inkIn = (canvas, { x, y, width, height }) => {
    const [left, top, wide, tall] = [x, y, width, height].map(Math.round);
    if (wide < 1 || tall < 1) return undefined;
    const { data } = canvas
      .getContext("2d")
      .getImageData(left, top, wide, tall);
    let found;
    for (let dot = 0; dot < wide * tall; dot++) {
      // Dark, or the blue of a link.
      if (data[4 * dot] > 160 || !data[4 * dot + 3]) continue;
      const [across, down] = [dot % wide, Math.floor(dot / wide)];
      found = found ?? { left: wide, top: tall, right: 0, bottom: 0, dots: 0 };
      found.left = Math.min(found.left, across);
      found.top = Math.min(found.top, down);
      found.right = Math.max(found.right, across + 1);
      found.bottom = Math.max(found.bottom, down + 1);
      found.dots += 1;
    }
    return found;
  };
  /** A box on the page, in the dots of a picture. */
  const over = (canvas, box) => {
    const at = canvas.getBoundingClientRect();
    const scale = canvas.width / at.width;
    return {
      x: (box.left - at.left) * scale,
      y: (box.top - at.top) * scale,
      width: box.width * scale,
      height: box.height * scale,
    };
  };
  // WebKit gives what it has painted so far to a read outside a frame.
  const inFrame = (read) =>
    new Promise((done, fail) =>
      requestAnimationFrame(() => {
        try {
          done(read());
        } catch (error) {
          fail(error);
        }
      }),
    );
  // PDF.js's own, which alone are blocks in a line.
  const runsOf = (page) =>
    [...page.querySelectorAll(".clover-pdf-text span")].filter(
      (run) =>
        run.style.display === "inline-block" && /\S/.test(run.textContent),
    );
  window.floor = {
    /** A page's picture: how much of it has ink. */
    ink: (index) =>
      inFrame(() => {
        const page = document.querySelectorAll(".clover-pdf-page")[index];
        const canvas = page?.querySelector("canvas");
        if (!canvas?.width) return 0;
        const { width, height } = canvas;
        return inkIn(canvas, { x: 0, y: 0, width, height })?.dots ?? 0;
      }),
    /** Runs, or links, with no ink under one of their ends, by their words. */
    bare: (index, selector) =>
      inFrame(() => {
        const page = document.querySelectorAll(".clover-pdf-page")[index];
        const canvas = page.querySelector("canvas");
        const all = selector
          ? [...page.querySelectorAll(selector)]
          : runsOf(page).filter((run) => /\S{3}/.test(run.textContent));
        return all
          .filter((run) => {
            const box = over(canvas, run.getBoundingClientRect());
            const long = box.width > box.height;
            const third = (at) =>
              long
                ? { ...box, x: box.x + at * box.width, width: box.width / 3 }
                : {
                    ...box,
                    y: box.y + at * box.height,
                    height: box.height / 3,
                  };
            return !inkIn(canvas, third(0)) || !inkIn(canvas, third(2 / 3));
          })
          .map((run) => run.textContent || run.getAttribute("aria-label"));
      }),
    /**
     * How far each side of a line's ink is from its words' own, in their height, with
     * room for it to be outside them: a line alone, with nothing near.
     */
    off: (index, words) =>
      inFrame(() => {
        const page = document.querySelectorAll(".clover-pdf-page")[index];
        // The whole page's, which a sharper one of what is in view lies over.
        const canvas = [...page.querySelectorAll("canvas")].sort(
          (one, other) => other.clientWidth - one.clientWidth,
        )[0];
        const run = runsOf(page).find((one) => one.textContent === words);
        // Not painted yet, at this size.
        if (!canvas?.width || !run) return Infinity;
        const box = over(canvas, run.getBoundingClientRect());
        const room = box.height / 2;
        const ink = inkIn(canvas, {
          x: box.x - room,
          y: box.y - room,
          width: box.width + 2 * room,
          height: box.height + 2 * room,
        });
        if (!ink) return Infinity;
        return Math.max(
          ...[
            ink.left - room,
            ink.top - room,
            ink.right - room - box.width,
            ink.bottom - room - box.height,
          ].map((by) => Math.abs(by) / box.height),
        );
      }),
  };
};

/** A page of these PDFs, once the first shows, and what it has said since. */
async function open(browser, markup) {
  const context = await browser.newContext({
    viewport: { width: 1000, height: 760 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(240_000);
  const said = [];
  page.on("console", (message) => {
    if (message.type() === "error") said.push(message.text());
  });
  page.on("pageerror", (error) => said.push(error.message));
  page.on("request", (request) => {
    if (!/^(http:\/\/localhost|data:|blob:)/.test(request.url()))
      said.push(`asked for ${request.url()}`);
  });
  if (less) await page.addInitScript(LESS);
  await page.addInitScript(HELPERS);
  await page.goto(`${HOST}/page?markup=${encodeURIComponent(markup)}`);
  await until(() =>
    page.evaluate(
      () =>
        document.querySelector(
          ".clover-pdf[data-status=ready], .clover-pdf[data-status=error]",
        ) !== null,
    ),
  );
  return { page, said, close: () => context.close() };
}
const alone = (name) =>
  `<clover-pdf iiif-content="${HOST}/manifest/${name}"></clover-pdf>`;

const goTo = (page, index) =>
  page.evaluate((at) => {
    const box = document.querySelector(".clover-canvas-viewport");
    box.scrollTop = box.querySelectorAll(".clover-pdf-page")[at].offsetTop;
  }, index);

/** A page's accessibility tree, as its browser has it, in one form: each node that says something. */
const ROLES = {
  graphic: "img",
  image: "img",
  gridcell: "cell",
};
const SAYS =
  /^(heading|link|img|figure|table|listitem|columnheader|rowheader|cell)$/;
/**
 * What the tagged PDF's three pages say, in order: each heading by its level and a list's
 * items by theirs, a link, a picture and a table by its name, a cell by its words.
 */
const TREE = `
heading 3 Paper and pages
link IIIF resources
heading 4 Contents
listitem 1
link Sheets 1
listitem 1
listitem 2
link Folding a sheet 1
listitem 2
link Sizes of paper 1
listitem 1
link Pictures 2
heading 4 Sheets
heading 5 Folding a sheet
listitem 1
listitem 1
listitem 2
listitem 2
listitem 1
heading 5 Sizes of paper
table Table 1. Sheets of paper.
columnheader Series
columnheader Size
columnheader Millimeters
columnheader Width
columnheader Height
rowheader A series: each sheet is half the
rowheader A3
cell 297
cell 420
rowheader A4
cell 210
cell 297
table Table 1. Sheets of paper.
columnheader Series
columnheader Size
columnheader Millimeters
columnheader Width
columnheader Height
rowheader one before it
rowheader A5
cell 148
cell 210
rowheader A6
cell 105
cell 148
rowheader B series: sizes between those of the A series
rowheader B4
cell 250
cell 353
rowheader B5
cell 176
cell 250
rowheader B6
cell 125
cell 176
heading 4 Pictures
figure Figure 1. A landscape in five colors.
img A low sun over two green hills and a yellow field
link Folding a sheet
`;
/** The cells over more than one row or column: their words, their rows, their columns. */
const SPANS = `
Series 2 1
Size 2 1
Millimeters 1 2
A series: each sheet is half the 2 1
Series 2 1
Size 2 1
Millimeters 1 2
one before it 2 1
B series: sizes between those of the A series 3 1
`;
/** Its links, and where each goes: a page, from 0, the cover, or an address. */
const LINKS = [
  ["IIIF resources", "https://iiif.io/ in _blank"],
  ["Sheets 1", 1],
  ["Folding a sheet 1", 1],
  ["Sizes of paper 1", 1],
  ["Pictures 2", 2],
  ["Folding a sheet", 1],
];
const flat = (words) => (words ?? "").replace(/\s+/g, " ").trim();
async function treeOf(engine, page) {
  const lines = [];
  const wordsOf = (node) =>
    flat(
      /^(text leaf|StaticText|text)$/.test(node.role)
        ? node.name
        : (node.children ?? []).map(wordsOf).join(" "),
    );
  const read = (node) => {
    const role = ROLES[node.role] ?? node.role;
    if (SAYS.test(role)) {
      const name = /cell|header/.test(role)
        ? wordsOf(node)
        : role === "listitem"
          ? ""
          : flat(node.name);
      lines.push([role, node.level, name].filter(Boolean).join(" "));
    }
    // WebKit lists a table's cells again, by column.
    if (/^(Column|TableHeaderContainer)$/.test(role)) return;
    (node.children ?? []).forEach(read);
  };
  if (engine !== "chromium") {
    for (const root of await page.$$(".clover-pdf-page"))
      read(await page.accessibility.snapshot({ interestingOnly: false, root }));
    return lines;
  }
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send("Accessibility.getFullAXTree");
  const by = new Map(nodes.map((node) => [node.nodeId, node]));
  const plain = (node) => {
    const children = (node.childIds ?? [])
      .map((id) => by.get(id))
      .filter(Boolean)
      .flatMap(plain);
    if (node.ignored) return children;
    const level = node.properties?.find(({ name }) => name === "level");
    return [
      {
        role: node.role?.value,
        name: node.name?.value,
        level: level?.value.value,
        children: node.role?.value === "StaticText" ? [] : children,
      },
    ];
  };
  const pages = nodes.filter(
    ({ ignored, role, name }) =>
      !ignored && role?.value === "group" && /\d \/ \d/.test(name?.value),
  );
  for (const node of pages.flatMap(plain)) read(node);
  return lines;
}

/** All that must hold in one browser. */
async function ask(browser, engine, check) {
  // Each PDF: every page's picture, and its words and links over it.
  for (const [file, pages] of Object.entries(PDFS)) {
    const { page, said, close } = await open(browser, alone(file));
    const count = await page.evaluate(
      () => document.querySelectorAll(".clover-pdf-page").length,
    );
    check(count === pages, `${file} has ${count} pages, not ${pages}`);
    for (let index = 0; index < count; index++) {
      const where = `${file}, page ${index + 1}`;
      await goTo(page, index);
      const ink = await until(() =>
        page.evaluate((at) => window.floor.ink(at), index),
      );
      check(ink > 300, `${where}: ${ink} dots of ink`);
      if (!/^j(big|peg)/.test(file)) {
        const words = await until(() =>
          page.evaluate(
            (at) =>
              document
                .querySelectorAll(".clover-pdf-page")
                [at].querySelector(".clover-pdf-text")?.textContent,
            index,
          ),
        );
        check(words, `${where}: no words`);
        // A font that is not in the file is this Mac's, whose letters are not under every run's ends.
        if (words && file !== "japanese")
          for (const what of [undefined, ".clover-pdf-link"]) {
            // The rest of a page may still be painting.
            let bare;
            await until(async () => {
              bare = await page.evaluate(
                ([at, selector]) => window.floor.bare(at, selector),
                [index, what],
              );
              return !bare.length;
            }, 60);
            check(
              !bare.length,
              `${where}: ${what ? "links" : "words"} with no ink under them: ${bare.join("; ")}`,
            );
          }
      }
    }
    check(!said.length, `${file}: ${said.join("; ")}`);
    await close();
  }

  // Turned pages, at their own size and zoomed in five times over: the same line on each.
  {
    const { page, close } = await open(browser, alone("turned"));
    await page.focus(".clover-canvas-viewport");
    for (const zoomed of [false, true]) {
      if (zoomed) {
        for (let press = 0; press < 4; press++) await page.keyboard.press("+");
        const wide = await until(() =>
          page.evaluate(
            () =>
              document.querySelector(".clover-pdf-pages").clientWidth > 4500,
          ),
        );
        check(wide, "+ pressed four times did not zoom the pages in");
      }
      for (const [index, turn] of [90, 180, 270].entries()) {
        const words = `Turned ${turn} degrees`;
        await until(() =>
          page.evaluate(
            ([at, line]) =>
              document
                .querySelectorAll(".clover-pdf-page")
                [at].textContent.includes(line),
            [index, words],
          ),
        );
        let off;
        await until(async () => {
          await page.evaluate(
            (line) =>
              [...document.querySelectorAll(".clover-pdf-text span")]
                .find((run) => run.textContent === line)
                .scrollIntoView({ block: "center" }),
            words,
          );
          off = await page.evaluate(
            ([at, line]) => window.floor.off(at, line),
            [index, words],
          );
          return off < 0.2;
        });
        check(
          off < 0.2,
          `"${words}"${zoomed ? ", zoomed in," : ""} is off its ink by ${off} of its height`,
        );
      }
    }
    await close();
  }

  // The tagged PDF, as its browser's accessibility tree has it, and the press of each link.
  {
    const { page, close } = await open(browser, alone("tagged"));
    await until(() =>
      page.evaluate(
        () => document.querySelectorAll(".clover-pdf-text").length === 3,
      ),
    );
    // WebKit says no item's level: only where its list lies.
    const all =
      engine === "webkit" ? TREE.replace(/^listitem \d$/gm, "listitem") : TREE;
    // The last page's words come into the tree a little after the page itself.
    let tree;
    await until(async () => {
      tree = await treeOf(engine, page);
      return tree.join("\n") === all.trim();
    }, 40);
    const told = (what, lines, expected) => {
      const wanted = expected.trim().split("\n");
      const at = wanted.findIndex((line, index) => line !== lines[index]);
      check(
        at < 0 && lines.length === wanted.length,
        `the tagged PDF's ${what} differ at ${at < 0 ? "the end" : at + 1}: "${lines[at < 0 ? wanted.length : at]}", not "${wanted[at] ?? "nothing"}"`,
      );
    };
    told("tree", tree, all);
    const spans = await page.evaluate(() =>
      [...document.querySelectorAll("[aria-rowspan], [aria-colspan]")].map(
        (cell) =>
          [
            cell.textContent,
            cell.getAttribute("aria-rowspan") ?? 1,
            cell.getAttribute("aria-colspan") ?? 1,
          ].join(" "),
      ),
    );
    told("cells", spans.map(flat), SPANS);
    // Each link, in the order they are read: where a press on it goes, a page or an address.
    const press = async (name) => {
      const at = await page.evaluate((label) => {
        // Three in a row go to one page, which has focus from the one before.
        document.activeElement.blur();
        const link = [...document.querySelectorAll(".clover-pdf-link")].find(
          (one) => one.getAttribute("aria-label") === label,
        );
        if (!link) return undefined;
        link.scrollIntoView({ block: "center" });
        const box = link.getBoundingClientRect();
        return [box.left + box.width / 2, box.top + box.height / 2];
      }, name);
      if (at) await page.mouse.click(...at);
    };
    // One that goes out is heard and stopped, as the script opens no address but its own.
    await page.evaluate(() =>
      addEventListener("click", (event) => {
        const link = event.target.closest?.("a[target]");
        if (!link) return;
        window.wentOut = event.defaultPrevented
          ? "nowhere"
          : `${link.href} in ${link.target}`;
        event.preventDefault();
      }),
    );
    for (const [name, to] of LINKS) {
      await press(name);
      const went = await until(
        () =>
          page.evaluate(
            (to) =>
              typeof to === "string"
                ? window.wentOut === to
                : document.activeElement ===
                  document.querySelectorAll(".clover-pdf-page")[to],
            to,
          ),
        20,
      );
      check(
        went,
        `a press on the link "${name}" did not go to ${typeof to === "string" ? to : `page ${to + 1}`}`,
      );
    }
    await close();
  }

  // Page 97 of 120, never scrolled to: its words are read, and the browser finds them.
  {
    const { page, close } = await open(browser, alone("long"));
    const words = "These words are on page 97.";
    const found = await until(() =>
      page.evaluate(
        (line) =>
          document
            .querySelectorAll(".clover-pdf-page")[96]
            .textContent.includes(line),
        words,
      ),
    );
    check(found, "page 97 of 120 was never read");
    const at = await page.evaluate((line) => {
      getSelection().removeAllRanges();
      if (!window.find(line)) return "nowhere";
      const { anchorNode } = getSelection();
      return [...document.querySelectorAll(".clover-pdf-page")].findIndex(
        (one) => one.contains(anchorNode),
      );
    }, words);
    check(at === 96, `page 97's words were found on ${at}`);
    await close();
  }

  // A drag from a line into the gap under its paragraph, and on into the margin.
  {
    const { page, close } = await open(browser, alone("tagged"));
    const line = () =>
      page.evaluate(() => {
        const runs = [...document.querySelectorAll(".clover-pdf-text span")];
        const run = (start) =>
          runs
            .find(
              (one) =>
                one.style.display === "inline-block" &&
                one.textContent.startsWith(start),
            )
            ?.getBoundingClientRect();
        const [from, to] = [run("How a sheet"), run("Contents")];
        return (
          from &&
          to && {
            from: [from.left + 2, from.top + from.height / 2],
            gap: [from.left + 60, to.top - 6],
            margin: [from.left - 20, to.top - 6],
          }
        );
      });
    const { from, gap, margin } = await until(line);
    await page.mouse.move(...from);
    await page.mouse.down();
    for (const [where, to] of Object.entries({ gap, margin })) {
      await page.mouse.move(...to, { steps: 8 });
      const selected = flat(await page.evaluate(() => String(getSelection())));
      check(
        selected.startsWith("How a sheet") &&
          !/Contents|Sheets|Pictures/.test(selected),
        `a drag into the ${where} selected "${selected.slice(0, 40)}…${selected.slice(-40)}"`,
      );
    }
    // Let go of there, over the page's blank, it is over: an older Firefox went on with it.
    const words = () => page.evaluate(() => String(getSelection()));
    const made = await words();
    await page.mouse.up();
    await page.mouse.move(...from, { steps: 4 });
    const left = await words();
    check(
      left === made,
      `a drag went on once it was let go of, and selected "${flat(left).slice(0, 40)}"`,
    );
    await close();
  }

  // A PDF held still among Document's pages: focus shows on each of its sides, by Tab.
  {
    const { page, said, close } = await open(
      browser,
      `<clover-viewer template="document" style="height: 640px" iiif-content="${HOST}/manifest/tagged,untagged"></clover-viewer>`,
    );
    const shot = async () =>
      (await page.screenshot({ timeout: 240_000 })).toString("base64");
    await until(() => page.evaluate(() => window.floor.ink(0)));
    const without = await shot();
    const tab = engine === "webkit" ? "Alt+Tab" : "Tab";
    const isHeld = () =>
      page.evaluate(
        () =>
          document.activeElement.getAttribute("role") === "img" &&
          document.activeElement.classList.contains("clover-canvas-viewport"),
      );
    for (let press = 0; press < 40 && !(await isHeld()); press++)
      await page.keyboard.press(tab);
    check(await isHeld(), "Tab never came to the PDF held in Document");
    const shows = async () => {
      // Its page is what shows it, or the view itself where the browser has no `:has()`.
      const box = await page.evaluate(() => {
        const { x, y, width, height } = (
          CSS.supports("selector(:has(a))")
            ? document.querySelector(
                ".clover-template-document-sheet[data-active] > .clover-template-document-frame",
              )
            : document.activeElement
        ).getBoundingClientRect();
        return { x, y, width, height };
      });
      return page.evaluate(
        async ([one, other, { x, y, width, height }]) => {
          const read = async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = document.createElement("canvas");
            canvas.width = image.width;
            canvas.height = image.height;
            const context = canvas.getContext("2d");
            context.drawImage(image, 0, 0);
            return (left, top, wide, tall) =>
              context.getImageData(left, top, wide, tall).data;
          };
          const [was, is] = [await read(one), await read(other)];
          const REACH = 8;
          const [left, top] = [x - REACH, y - REACH];
          const [middle, center] = [x + width / 2, y + height / 2];
          const foot = Math.min(y + height, innerHeight - REACH);
          return Object.entries({
            left: [left, center, 2 * REACH, 1],
            top: [middle, top, 1, 2 * REACH],
            right: [x + width - REACH, center, 2 * REACH, 1],
            ...(y + height <= innerHeight - REACH && {
              bottom: [middle, foot - REACH, 1, 2 * REACH],
            }),
          })
            .filter(([, strip]) => {
              const [a, b] = [was(...strip), is(...strip)];
              return !a.some((tone, at) => Math.abs(tone - b[at]) > 60);
            })
            .map(([side]) => side);
        },
        [without, await shot(), box],
      );
    };
    let plain;
    await until(async () => !(plain = await shows()).length, 15);
    check(
      !plain.length,
      `the PDF held in Document shows no focus on its ${plain.join(", ")}`,
    );
    check(!said.length, `Document: ${said.join("; ")}`);
    await close();
  }
}

const known = [
  ...TODAY.flatMap((engine) => [engine, `${engine}-less`]),
  ...Object.keys(OLDEST).map((engine) => `old-${engine}`),
];
for (const name of only)
  if (!known.includes(name))
    failures.push(`${name} is none of its browsers: ${known.join(", ")}`);
for (const [name, launch] of Object.entries(browsers)) {
  if (only.length && !only.includes(name)) continue;
  less = name.endsWith("-less");
  const began = Date.now();
  const before = failures.length;
  const check = (holds, what) => {
    if (holds) return;
    failures.push(`${name}: ${what}`);
    console.log(`  FAILED ${what}`);
  };
  const browser = await launch();
  console.log(`${name} ${browser.version()}`);
  try {
    await ask(browser, name.replace(/^old-|-less$/g, ""), check);
  } catch (error) {
    check(false, `it went no further: ${error.message}`);
  }
  await browser.close();
  const failed = failures.length - before;
  console.log(
    `  ${failed ? `${failed} failed` : "all held"}, in ${Math.round((Date.now() - began) / 1000)} s`,
  );
}

server.close();
for (const failure of failures) console.log(`✗ ${failure}`);
console.log(failures.length ? `\n${failures.length} failures` : "\nall held");
process.exitCode = failures.length ? 1 : 0;
