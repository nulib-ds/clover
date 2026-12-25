/*
 * PDF.js as Clover compiles it (`pdfjs.mjs`): each change to it still applies, nothing in
 * it is newer than the browsers Clover is built for, its data is PDF.js's own byte for
 * byte, and its licenses go with it, into both of the package's builds. Run
 * `npm run build -w @nulib/clover` first.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Script } from "node:vm";
import { Worker } from "node:worker_threads";

import {
  NOTICES,
  PDFJS_OUT,
  VERSION,
  buildPdfJs,
  changed,
  scan,
} from "./pdfjs.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PDFJS = dirname(
  createRequire(resolve(root, "package.json")).resolve(
    "pdfjs-dist/package.json",
  ),
);
const out = (file) => readFileSync(resolve(PDFJS_OUT, file), "utf8");
const files = readdirSync(PDFJS_OUT);

test("nothing is compiled again where nothing it reads has changed", async () => {
  await buildPdfJs();
  assert.equal(await buildPdfJs(), false);
});

test("a change that no longer applies stops the build, and says which", () => {
  const changes = [["its greeting", "hello", "goodbye"]];
  assert.equal(changed("say hello", changes), "say goodbye");
  assert.throws(() => changed("say hi", changes), /its greeting .* 0 times/);
  assert.throws(
    () => changed("hello, hello", changes),
    /its greeting .* 2 times/,
  );
});

test("a method newer than Clover's browsers stops the build, unless it is covered", () => {
  const source = "const { promise } = Promise.withResolvers();";
  assert.throws(() => scan("It", source, {}), /Promise\.withResolvers: 1 time/);
  scan("It", source, {}, ["Promise.withResolvers"]);
  scan("It", source, { "Promise.withResolvers": 1 });
  // One allowed is not the next one.
  assert.throws(
    () => scan("It", source + source, { "Promise.withResolvers": 1 }),
    /2 times, not 1/,
  );
  assert.throws(() => scan("It", "map.keys().find(is)", {}), /iterator/);
  assert.throws(() => scan("It", 'node.ariaHidden = "true"', {}), /ARIA/);
  scan("It", "Object.values(map).find(is); [...map.keys()].find(is)", {});
});

test("the display code and the worker are the version package.json pins", () => {
  for (const file of ["pdfjs-display.mjs", "pdfjs-worker.js"])
    assert.ok(out(file).includes(`"${VERSION}"`), file);
});

test("the display code is a module that sets no global of PDF.js's", async () => {
  for (const file of ["pdfjs-display.mjs", "pdfjs-worker.js"])
    for (const name of ["pdfjsLib", "_pdfjsTestingUtils"])
      assert.ok(!out(file).includes(name), `${file} names ${name}`);
  const before = Object.keys(globalThis);
  const display = await import(
    pathToFileURL(resolve(PDFJS_OUT, "pdfjs-display.mjs")).href
  );
  assert.deepEqual(Object.keys(globalThis), before);
  assert.equal(display.version, VERSION);
  assert.equal(typeof display.getDocument, "function");
  // Its forms and its editors, about half of it, are gone (`DISPLAY`).
  for (const name of ["freeTextEditor", "stampEditor", "annotationLayer"])
    assert.ok(!out("pdfjs-display.mjs").includes(name), `it holds ${name}`);
});

test("the worker and its decoders are classic scripts, alike as files and as text", async () => {
  for (const name of ["pdfjs-worker", "pdfjs-decoders"]) {
    const code = out(`${name}.js`);
    // It compiles as a script, so it has no `import`, `export` or `import.meta`.
    assert.ok(new Script(code));
    const text = await import(
      pathToFileURL(resolve(PDFJS_OUT, `${name}-text.mjs`)).href
    );
    assert.equal(text.default, code);
  }
});

/** The worker as a page runs it, but in a thread of Node's, with its display code. */
async function engine() {
  const thread = new Worker(
    `const { parentPort, workerData } = require("node:worker_threads");
    const target = new EventTarget();
    globalThis.self = globalThis;
    globalThis.onmessage = null;
    globalThis.postMessage = (message, transfer) =>
      parentPort.postMessage(message, transfer?.transfer ?? transfer);
    globalThis.addEventListener = (...rest) => target.addEventListener(...rest);
    parentPort.on("message", (data) =>
      target.dispatchEvent(Object.assign(new Event("message"), { data })));
    require("node:vm").runInThisContext(workerData);`,
    { eval: true, workerData: out("pdfjs-worker.js") },
  );
  const target = new EventTarget();
  thread.on("message", (data) =>
    target.dispatchEvent(Object.assign(new Event("message"), { data })),
  );
  const { PDFWorker, getDocument } = await import(
    pathToFileURL(resolve(PDFJS_OUT, "pdfjs-display.mjs")).href
  );
  const worker = PDFWorker.create({
    port: {
      addEventListener: (...rest) => target.addEventListener(...rest),
      removeEventListener: (...rest) => target.removeEventListener(...rest),
      postMessage: (message, transfer) => thread.postMessage(message, transfer),
    },
  });
  return {
    /** What a page's text has, a mark's own words and its language after its tag. */
    async read(bytes) {
      const { promise } = getDocument({ data: bytes, worker, verbosity: 0 });
      const page = await (await promise).getPage(1);
      const { items } = await page.getTextContent({
        includeMarkedContent: true,
      });
      return items.flatMap(({ type, tag, id, str, actualText, lang }) =>
        type === "endMarkedContent"
          ? "end"
          : type
            ? `${tag} ${id && /mc\d+$/.exec(id)} ${actualText} ${lang}`
            : str || [],
      );
    },
    end: () => thread.terminate(),
  };
}

/** A PDF of one page that paints `content`, its marks' names those of object 6, `off` its place. */
function onePage(content, named = "null", off = 0) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Contents 4 0 R
      /Resources << /Font << /F1 5 0 R >> /Properties << /MC0 6 0 R >>
        /XObject << /Fm0 6 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
    named,
  ];
  let file = "%PDF-1.7\n";
  const places = objects.map((object, n) => {
    const at = file.length + (n === 5 ? off : 0);
    file += `${n + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(at).padStart(10, "0")} 00000 n \n`;
  });
  const start = file.length;
  file += `xref\n0 7\n0000000000 65535 f \n${places.join("")}`;
  file += `trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(file, "latin1"));
}

test("a page's text has what its marks say, and goes on past one that can't be read", async () => {
  const { read, end } = await engine();
  const line = (words, y) => `BT /F1 12 Tf 40 ${y} Td (${words}) Tj ET`;
  const marked = (mark, ...rest) => {
    const lines = [line("Before", 200), mark, line("inside", 180), "EMC"];
    return read(onePage([...lines, line("after", 160)].join("\n"), ...rest));
  };
  try {
    assert.deepEqual(
      [
        await marked("/P << /MCID 3 /Lang (pl-PL) /ActualText (it) >> BDC"),
        await marked("/P /MC0 BDC", "<< /MCID 4 /Lang (he-IL) >>"),
        await marked("/P << /MCID 5 /Lang << /Is (pl) >> >> BDC"),
        // A layer whose place in the file is off, which PDF.js paints all the same.
        await marked("/OC /MC0 BDC", "<< /Type /OCG /Name (A layer) >>", 7),
      ],
      [
        "P mc3 it pl-PL",
        "P mc4 null he-IL",
        "P mc5 null null",
        "OC null null null",
      ].map((mark) => ["Before", mark, "inside", "end", "after"]),
    );
  } finally {
    await end();
  }
});

test("a page's text has the words of a form on it, and what their marks say", async () => {
  const { read, end } = await engine();
  const line = (words, y) => `BT /F1 12 Tf 40 ${y} Td (${words}) Tj ET`;
  const inside = `/P << /MCID 1 /Lang (fr-FR) >> BDC\n${line("inside", 180)}\nEMC`;
  const form = `<< /Type /XObject /Subtype /Form /BBox [0 0 400 300]
    /Resources << /Font << /F1 5 0 R >> >> /Length ${inside.length} >>
    stream\n${inside}\nendstream`;
  try {
    assert.deepEqual(
      await read(
        onePage(
          [line("Before", 200), "/Fm0 Do", line("after", 160)].join("\n"),
          form,
        ),
      ),
      ["Before", "P mc1 null fr-FR", "inside", "end", "after"],
    );
  } finally {
    await end();
  }
});

test("each file PDF.js asks for is in the chunk its name leads to, byte for byte", async () => {
  const { chunkOf } = await import(
    pathToFileURL(resolve(PDFJS_OUT, "pdfjs-data.mjs")).href
  );
  const asked = [
    ...readdirSync(resolve(PDFJS, "cmaps"))
      .filter((file) => file.endsWith(".bcmap"))
      .map((file) => `cmaps/${file}`),
    "standard_fonts/FoxitSymbol.pfb",
    "standard_fonts/FoxitDingbats.pfb",
    "wasm/jbig2.wasm",
    "wasm/openjpeg.wasm",
  ];
  assert.equal(asked.length, 172);
  const chunks = new Set();
  for (const path of asked) {
    const file = path.split("/").pop();
    const load = chunkOf(file);
    assert.ok(load, `${file} has no chunk`);
    const chunk = (await load()).default;
    assert.ok(file in chunk, `${file} is not in the chunk its name leads to`);
    assert.ok(
      Buffer.from(chunk[file], "base64").equals(
        readFileSync(resolve(PDFJS, path)),
      ),
      `${file} is not PDF.js's`,
    );
    chunks.add(chunk);
  }
  // Every file asked for is in one chunk, and no chunk holds another.
  assert.equal(
    [...chunks].reduce((sum, chunk) => sum + Object.keys(chunk).length, 0),
    asked.length,
  );
  assert.equal(chunks.size, 29);
  // Liberation's fonts, its scripts' engine and its color module are not carried.
  for (const file of ["LiberationSans-Regular.ttf", "qcms_bg.wasm"])
    assert.equal(chunkOf(file), undefined);
});

test("each compiled file names its licenses, whose texts go with it", () => {
  const compiled = files.filter(
    (file) => /\.m?js$/.test(file) && !/-(text|data)\.mjs$/.test(file),
  );
  assert.ok(compiled.length > 30);
  for (const file of compiled)
    assert.match(out(file).slice(0, 400), /^\/\*! @license .*PDF\.js/, file);
  const notices = out(NOTICES);
  assert.ok(notices.includes(`PDF.js ${VERSION}`));
  for (const path of [
    "LICENSE",
    "cmaps/LICENSE",
    "standard_fonts/LICENSE_FOXIT",
    "wasm/LICENSE_JBIG2",
    "wasm/LICENSE_OPENJPEG",
    "wasm/LICENSE_PDFJS_JBIG2",
    "wasm/LICENSE_PDFJS_OPENJPEG",
    "wasm/LICENSE_PDFJS_QCMS",
    "wasm/LICENSE_QCMS",
  ])
    assert.ok(
      notices.includes(readFileSync(resolve(PDFJS, path), "utf8").trim()),
      `${path} is not in ${NOTICES}`,
    );
});

/*
 * What a page gets: the same files in React's build and in the elements', the worker and
 * its decoders by fixed names besides, for a page to serve itself (`setPdfWorkerUrl()`).
 */
const dist = resolve(root, "dist");
const built = readdirSync(dist, { recursive: true }).filter((file) =>
  /\.(m?js|txt)$/.test(file),
);

test("both builds carry PDF.js with its worker and decoders, one version, each naming its licenses", () => {
  const here = (pattern) => {
    const found = built.filter((file) => pattern.test(file));
    assert.equal(found.length, 1, `${pattern} is ${found.length} files`);
    return readFileSync(resolve(dist, found[0]), "utf8");
  };
  for (const display of [
    here(/^components\/Pdf\/pdfjs\/pdfjs-display\.mjs$/),
    here(/^web-components\/pdfjs-display-[\w-]+\.mjs$/),
  ])
    assert.ok(display.includes(`"${VERSION}"`));
  // The chunks of its data too, all but the index of them, which is Clover's.
  const theirs = built.filter((file) => /(^|\/)pdfjs-(?!data)/.test(file));
  assert.ok(theirs.length > 60);
  for (const file of theirs)
    assert.match(
      readFileSync(resolve(dist, file), "utf8").slice(0, 400),
      /\/\*! @license .*PDF\.js/,
      file,
    );
  // Byte for byte as compiled, for every page: one worker speaks to one display code.
  for (const name of ["worker", "decoders"])
    for (const script of [
      here(new RegExp(`^pdf-${name}\\.js$`)),
      here(new RegExp(`^web-components/assets/pdfjs-${name}-[\\w-]+\\.js$`)),
    ])
      assert.equal(script, out(`pdfjs-${name}.js`));
  assert.equal(here(new RegExp(`^${NOTICES}$`)), out(NOTICES));
});

test("neither build names a global of PDF.js's, so a page's own PDF.js stands", () => {
  for (const file of built)
    assert.doesNotMatch(
      readFileSync(resolve(dist, file), "utf8"),
      /pdfjsLib|_pdfjsTestingUtils/,
      file,
    );
});
