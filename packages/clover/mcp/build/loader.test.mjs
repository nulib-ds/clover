/*
 * The page's loader (`loader.js`), on a page of its own with SystemJS: that it runs what
 * the page holds, and each of PDF.js's modules, which the page does not hold, from its
 * text as the web components' build wrote it, which is what the app's server gives
 * (`src/viewer-files.ts`). Run `npm run build -w @nulib/clover` first.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { JSDOM } from "jsdom";
import { encodeText } from "./single-file.mjs";

const folder = new URL("../../dist/web-components/", import.meta.url);
const read = (name) => readFileSync(new URL(name, folder), "utf8");
const loader = readFileSync(new URL("./loader.js", import.meta.url), "utf8");
const systemjs = readFileSync(
  createRequire(import.meta.url).resolve("systemjs/dist/s.min.js"),
  "utf8",
);

/** PDF.js's modules, as Clover's build has them. */
const modules = existsSync(folder)
  ? readdirSync(folder).filter((name) => /^pdfjs-[\w-]+\.mjs$/.test(name))
  : [];

/** A page whose loader starts it from a module of its own, its files given by `gives`. */
const page = async (gives) => {
  const { window } = new JSDOM(
    `<body><p id="status"></p><script type="text/plain" data-file="main.js">${encodeText(
      'System.register([], (give, module) => ({ execute() { window.imports = (name) => module.import(name); give("said", "</script> ~1"); } }));',
    )}</script></body>`,
    { runScripts: "dangerously" },
  );
  const asked = [];
  window.__cloverMcpFile = (name) => {
    asked.push(name);
    return gives(name);
  };
  for (const text of [systemjs, loader.replace("__ENTRY__", "main.js")]) {
    const script = window.document.createElement("script");
    script.textContent = text;
    window.document.body.append(script);
  }
  const { said } = await window.System.import("./main.js");
  assert.equal(said, "</script> ~1");
  return { asked, imports: window.imports, window };
};

/** What a module's last statement says it exports. */
const exportsOf = (text) =>
  [...text.slice(text.lastIndexOf("export{")).matchAll(/ as ([\w$]+)/g)]
    .map(([, name]) => name)
    .sort();

describe("the page's loader", () => {
  it("runs each of PDF.js's modules from its text, with what it exports", async () => {
    assert.ok(
      modules.length > 25,
      "dist/web-components holds none of PDF.js: run `npm run build -w @nulib/clover`",
    );
    const { asked, imports, window } = await page(async (name) => read(name));
    let withData = 0;
    for (const name of modules) {
      const ran = await imports(`./${name}`);
      const names = Object.keys(ran).filter((each) => each !== "__esModule");
      assert.deepEqual(names.sort(), exportsOf(read(name)), name);
      assert.ok(
        names.every((each) => ran[each] !== undefined),
        `${name} exports nothing by one of its names`,
      );
      if (!ran.default) continue;
      // Its data, by the names PDF.js asks for each file of it, whole.
      const data = { ...ran.default };
      assert.ok(Object.keys(data).length > 0, name);
      assert.deepEqual(
        data,
        (await import(new URL(name, folder))).default,
        name,
      );
      withData += 1;
    }
    assert.ok(withData > 25, `${withData} modules of data`);
    assert.deepEqual(asked, modules);
    // Each ran in a script of the page's, gone once it had, and left it no name.
    assert.equal(window.document.querySelectorAll("head script").length, 0);
  });

  it("gives a module the others it imports as it runs, each asked for once", async () => {
    const { asked, imports } = await page(async (name) => read(name));
    const [data] = modules.filter((name) => name.startsWith("pdfjs-data-"));
    const { chunkOf } = await imports(`./${data}`);
    assert.deepEqual(asked, [data]);
    const [jbig2] = modules.filter((name) => name.startsWith("pdfjs-jbig2-"));
    for (let time = 0; time < 2; time += 1) {
      const { default: data } = await chunkOf("jbig2.wasm")();
      assert.ok(data["jbig2.wasm"].length > 10_000);
    }
    assert.deepEqual(asked, [data, jbig2]);
  });

  it("asks again for one that did not come", async () => {
    const [data] = modules.filter((name) => name.startsWith("pdfjs-data-"));
    let comes = false;
    const { asked, imports } = await page(async (name) => {
      if (!comes) throw new Error(`The viewer's server has no ${name}.`);
      return read(name);
    });
    await assert.rejects(imports(`./${data}`), /has no pdfjs-data-/);
    comes = true;
    assert.equal(typeof (await imports(`./${data}`)).chunkOf, "function");
    assert.deepEqual(asked, [data, data]);
  });
});
