/*
 * The viewer app as one HTML file: what a server hands a host as its UI resource, which
 * can name no other file. The page holds its styles, every module of the app's build as
 * text, SystemJS, and the loader that starts it (`loader.js`, which says how).
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { transform } from "esbuild";

const require = createRequire(import.meta.url);

/**
 * A file's text, safe inside a script element: only `</` can end one early and `<!` put
 * the parser in a state that hides its end, so each such `<` is written `~1`, and a `~`
 * of the text's own `~0`. `loader.js` reads it back.
 */
export const encodeText = (text) =>
  text.replace(/~/g, "~0").replace(/<(?=[/!])/g, "~1");

/** `encodeText`, undone: the same replacement `loader.js` makes. */
export const decodeText = (text) =>
  text.replace(/~[01]/g, (mark) => (mark === "~0" ? "~" : "<"));

/** Inline text that must not hold its own element's end tag. */
const inline = (tag, text) => {
  if (new RegExp(`</${tag}`, "i").test(text)) {
    throw new Error(`An inline <${tag}> holds its own end tag.`);
  }
  return `<${tag}>${text}</${tag}>`;
};

const minified = async (text, loader) =>
  (await transform(text, { loader, minify: true })).code.trim();

/** An asset of the build as text: the map's worker, a module of its own. */
const assetText = async (asset) => {
  if (!/\.m?js$/.test(asset.fileName)) {
    throw new Error(
      `${asset.fileName}: the page holds scripts only. Give it a way to hold this, or leave it out.`,
    );
  }
  const source =
    typeof asset.source === "string"
      ? asset.source
      : Buffer.from(asset.source).toString("utf8");
  // Built by Clover with its names shortened already: only its spaces are left to take.
  return (await transform(source, { minifyWhitespace: true })).code;
};

/**
 * The page: `template` (`viewer/index.html`) with `css` in its head, and at the end of
 * its body `output`'s files (Rollup's, in SystemJS's format), SystemJS and the loader.
 */
export const singleFile = async ({ template, css, output }) => {
  const entry = output.find((file) => file.type === "chunk" && file.isEntry);
  if (!entry) throw new Error("The build has no entry to start the page from.");

  const files = await Promise.all(
    output.map(async (file) => {
      const text = file.type === "chunk" ? file.code : await assetText(file);
      return `<script type="text/plain" data-file="${file.fileName}">${encodeText(text)}</script>`;
    }),
  );
  const systemjs = await readFile(
    require.resolve("systemjs/dist/s.min.js"),
    "utf8",
  );
  const loader = await readFile(
    new URL("./loader.js", import.meta.url),
    "utf8",
  );
  const scripts = [
    ...files,
    inline("script", systemjs.trim()),
    inline(
      "script",
      await minified(loader.replace("__ENTRY__", entry.fileName), "js"),
    ),
  ].join("\n");

  for (const mark of ["<!--app:styles-->", "<!--app:scripts-->"]) {
    if (!template.includes(mark)) {
      throw new Error(`The page's template has no ${mark}.`);
    }
  }
  return template
    .replace("<!--app:styles-->", () => inline("style", css))
    .replace("<!--app:scripts-->", () => scripts);
};

/** The page's stylesheet, minified. */
export const pageStyles = (css) => minified(css, "css");
