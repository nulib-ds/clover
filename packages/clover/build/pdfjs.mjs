/*
 * PDF.js as Clover carries it: its display code, its worker, its JavaScript decoders and
 * its data, compiled for the browsers Clover is built for (`browsers.mjs`) into
 * `src/components/Pdf/pdfjs`, a folder Git leaves out. The source, both builds, the docs
 * and the end-to-end harnesses import that one output, so each runs what pages get.
 *
 *   node build/pdfjs.mjs      (`npm run build:pdfjs`)
 *
 * It runs by itself before the build, the typecheck, the end-to-end tests and the docs'
 * `npm run dev`, and does nothing where nothing it reads has changed (`STAMP`).
 *
 * PDF.js's modern build is what it compiles, never its legacy one, whose core-js replaces
 * built-ins on the page (`JSON.parse` among them) in the oldest browsers. What those lack
 * comes from `src/components/Pdf/missing.ts`: functions put in the place of the calls in
 * the display code, so a page's globals never change, and globals in the worker, only
 * where missing (`src/components/Pdf/inWorker.ts`).
 *
 * To upgrade PDF.js, move the pin in package.json and run this. It stops, saying what to
 * look at, where a change of Clover's no longer applies (`DISPLAY`, `WORKER`), where a
 * newer method is called more or fewer times than was looked at (`DISPLAY_ALLOWED`,
 * `WORKER_ALLOWED`), where a character map has no chunk (`MAPS`), and where the display
 * code and the worker disagree on their version.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  build as esbuild,
  transform,
  version as esbuildVersion,
} from "esbuild";
import { build as vite, version as viteVersion } from "vite";
import { BROWSERS } from "./browsers.mjs";

const here = fileURLToPath(import.meta.url);
const root = resolve(dirname(here), "..");
const require = createRequire(resolve(root, "package.json"));

/** PDF.js's own package, and the version Clover pins. */
const PDFJS = dirname(require.resolve("pdfjs-dist/package.json"));
const read = (path) => readFileSync(resolve(PDFJS, path), "utf8");
export const VERSION = JSON.parse(
  readFileSync(resolve(root, "package.json"), "utf8"),
).devDependencies["pdfjs-dist"];

/** Where it all goes. */
export const PDFJS_OUT = resolve(root, "src/components/Pdf/pdfjs");
const STAMP = resolve(PDFJS_OUT, "stamp.json");
const MISSING = resolve(root, "src/components/Pdf/missing.ts");
const IN_WORKER = resolve(root, "src/components/Pdf/inWorker.ts");

/** What the notices file is called, in `dist`. */
export const NOTICES = "THIRD-PARTY-NOTICES.txt";

/** Stops the build: PDF.js is not as Clover's changes to it were written for. */
const stop = (message) => {
  throw new Error(`PDF.js ${VERSION}: ${message} (build/pdfjs.mjs)`);
};

/*
 * Clover's changes to PDF.js, each `[what it is, PDF.js's code, Clover's]`. The code is
 * found word for word, once, or the build stops.
 */

/** In both files: a method for iterators that no browser has, which nothing here needs. */
const JOIN = [
  "an iterator's `join`",
  `if (typeof Iterator.prototype.join !== "function") {
  Iterator.prototype.join = function (separator) {
    return [...this].join(separator);
  };
}`,
  "",
];
/** In both: Node's side of PDF.js, which goes with its own test false. */
const NODE = [
  "its test for Node",
  `const isNodeJS = typeof process === "object" && process + "" === "[object process]" && !process.versions.nw && !(process.versions.electron && process.type && process.type !== "browser");`,
  "const isNodeJS = false;",
];

const DISPLAY = [
  JOIN,
  NODE,
  [
    /*
     * A document's id names its fonts (`g_d0_f1`), its shared images and its filters in the
     * page. With a prefix made once each time this loads, two copies of PDF.js on a page
     * (React's Clover and the elements', or the page's own) never share a name.
     */
    "a document's id",
    "docId = `d${PDFDocumentLoadingTask.#docId++}`;",
    'docId = `${PDFDocumentLoadingTask.#load}_d${PDFDocumentLoadingTask.#docId++}`;\n  static #load = Math.random().toString(36).slice(2, 8).padEnd(6, "0");',
  ],
  /*
   * PDF.js on the page's own thread, which Clover never runs; and its two globals, so a
   * page's own PDF.js stands. They held every export, so the forms, the editors and the
   * XFA layer go with them, once two more ties to an editor do.
   */
  [
    "the worker on the page's own thread",
    `const worker = await import(
      /*webpackIgnore: true*/
      /*@vite-ignore*/
      this.workerSrc);
      return worker.WorkerMessageHandler;`,
    'throw new Error("Clover starts PDF.js\'s worker itself.");',
  ],
  [
    "its testing global",
    between("globalThis._pdfjsTestingUtils = {", "};"),
    "",
  ],
  ["its global", between("globalThis.pdfjsLib = {", "};"), ""],
  [
    "the list of its editors",
    "static #editorTypes = new Map([FreeTextEditor, InkEditor, StampEditor, HighlightEditor, SignatureEditor].map(type => [type._editorType, type]));",
    "static #editorTypes = new Map();",
  ],
  [
    "its store of edits",
    between("class AnnotationStorage {", "class PrintAnnotationStorage"),
    (store) =>
      store.replaceAll("instanceof AnnotationEditor", "instanceof NoEditor"),
  ],
  [
    "its store's class",
    "class AnnotationStorage {",
    "class NoEditor {}\nclass AnnotationStorage {",
  ],
  // What the page asks of it by name; the rest is reached through a document.
  [
    "its exports",
    between("export { AbortException,", "};"),
    "export { DOMCanvasFactory, PDFWorker, TextLayer, getDocument, version };",
  ],
  // Firefox before 119 keeps `ariaHidden` to itself, so running heads would be read.
  [
    "a running head, hidden",
    'if (item.tag === "Artifact") {\n            this.#container.ariaHidden = true;',
    'if (item.tag === "Artifact") {\n            this.#container.setAttribute("aria-hidden", "true");',
  ],
  // `Response.bytes()`: Chrome 132, Firefox 128, Safari 18.
  [
    "an answer's bytes",
    "return response.bytes();",
    "return response.arrayBuffer().then(buffer => new Uint8Array(buffer));",
  ],
  /*
   * A document's address is Clover's own (`file.ts`), which knows how to ask for it: as the
   * page's requests are made, and again where one fails, which PDF.js takes for the end of
   * all that waits on it.
   */
  [
    "how a file is asked for",
    `return fetch(url, {
    method: "GET",
    headers,
    signal: abortController.signal,
    mode: "cors",
    credentials: withCredentials ? "include" : "same-origin",
    redirect: "follow"
  });`,
    "return url.cloverFetch(headers, abortController);",
  ],
  /*
   * As PDF.js itself does for a part of a file: a request that fails before the worker asks
   * how it went left an error the page never heard, beside the one Clover gives.
   */
  [
    "a file's request that fails",
    "}).catch(this._headersCapability.reject);",
    "}).catch(this._headersCapability.reject);\n    this._headersCapability.promise.catch(() => {});",
  ],
  /*
   * Firefox before 116 doesn't say how far up a font of its own goes, and PDF.js then goes by the
   * PDF's font, which the unseen words aren't set in, so a selection lay up to a quarter of a
   * line too high. Four fifths, PDF.js's own guess, is near what every plain font has.
   */
  [
    "how far up the words go",
    `if (style.ascent) {
        ratio = style.ascent;
      } else if (style.descent) {
        ratio = 1 + style.descent;
      }`,
    "",
  ],
  // It measures words by a canvas in the web page, which Chromium spaces as that spaces every element.
  [
    "how far apart letters are",
    '"letter-spacing:normal;word-spacing:normal"',
    '"letter-spacing:normal!important;word-spacing:normal!important"',
  ],
];

/** A place where the worker gives up on a picture, which it leaves out in silence: said. */
const givesUp = (what, code, said = "cloverInWorker.unread(this, w, h);") => [
  what,
  code,
  `${said}\n${code}`,
];

const WORKER = [
  JOIN,
  NODE,
  [
    // PDF.js imports a JavaScript decoder as a module, which a classic worker can't.
    "where a decoder comes from",
    `const {
      default: instantiate
    } = await import(
    /*webpackIgnore: true*/
    /*@vite-ignore*/
    \`\${WasmImage.#wasmUrl}\${this._noWasmFilename}\`);`,
    "const instantiate = await cloverInWorker.decoder(this._noWasmFilename);",
  ],
  /*
   * The worker's decoders are one for every document, but it asks for their code through
   * the first document open, whose closing would leave the others' pictures unread, or
   * waiting without end. Through the worker's own line to the page, no document's closing
   * matters.
   */
  [
    "who is asked for a decoder's code",
    "getHandler: () => BasePdfManager.#handlers.values().find(h => !h.destroyed)",
    "getHandler: () => WorkerMessageHandler.cloverHandler",
  ],
  [
    "the worker's own line to the page",
    `const handler = new MessageHandler("worker", "main", port);
    this.setup(handler, port);`,
    `const handler = this.cloverHandler = new MessageHandler("worker", "main", port);
    this.setup(handler, port);`,
  ],
  givesUp(
    "a picture without its size",
    'warn("Image dimensions are missing, or not numbers.");',
  ),
  givesUp(
    "a picture past its limit",
    'const msg = "Image exceeded maximum allowed size and was removed.";',
  ),
  givesUp(
    "a small picture in the page's own code",
    'const msg = `Unable to decode inline image: "${reason}".`;',
  ),
  givesUp(
    "a shared picture it has given up on",
    "this.globalImageCache.setData(imageRef, globalCacheData);\n        this._sendImgData(objId, null, cacheGlobally);",
  ),
  givesUp(
    "a picture it could not decode",
    'warn(`Unable to decode image "${objId}": "${reason}".`);',
  ),
  givesUp(
    "an object it left out",
    'warn(`getOperatorList - ignoring XObject: "${reason}".`);',
    "cloverInWorker.unreadObject(self, xobjs, name);",
  ),
  [
    // Its error would end the page's painting there, all that follows it left out.
    "a mask in the page's own content",
    `isInline: true,
              operatorList,
              cacheKey,
              localImageCache,
              localColorSpaceCache
            }));`,
    `isInline: true,
              operatorList,
              cacheKey,
              localImageCache,
              localColorSpaceCache
            }).catch(() => cloverInWorker.unread(self, args[0].dict.get("W", "Width"), args[0].dict.get("H", "Height"))));`,
  ],
  [
    // From its third page on, a shared picture comes from the cache, read or not.
    "a shared picture on a later page",
    `if (cachedImage) {
                  addCachedImageOps(operatorList, cachedImage);
                  resolveXObject();`,
    `if (cachedImage) {
                  if (self.globalImageCache.hasDecodeFailed(xobj)) {
                    cloverInWorker.unread(self, cachedImage.args[1], cachedImage.args[2]);
                  }
                  addCachedImageOps(operatorList, cachedImage);
                  resolveXObject();`,
  ],
  [
    "a chain of an iterator's methods",
    "return protoAttributes.keys().filter(x => allAttr.has(x) && !setAttr.has(x)).toArray();",
    "return [...protoAttributes.keys()].filter(x => allAttr.has(x) && !setAttr.has(x));",
  ],
  /*
   * The words under a link, which name it where the PDF has no tags, are the glyphs whose
   * middle it covers. PDF.js adds half a glyph's width as it is before the page's content
   * is scaled or turned, so on such a page, as every one Chrome writes is, a link has its
   * neighbors' letters in place of its own (WCAG 2.4.4, 2.5.3). The middle is halfway from
   * where a glyph starts to where the next one does.
   */
  ...[
    ["across a line", "scaledDim, 0"],
    ["down a line", "0, scaledDim"],
  ].map(([way, moved]) => [
    `where a glyph is ${way}, for a link over it`,
    `intersector?.addGlyph(getCurrentTextTransform(), ${moved}, glyph.unicode);
          textState.translateTextMatrix(${moved});`,
    `const start = intersector && getCurrentTextTransform();
          textState.translateTextMatrix(${moved});
          const end = intersector && getCurrentTextTransform();
          intersector?.addGlyph(start.map((at, i) => (at + end[i]) / 2), 0, 0, cloverPainted(cloverWords.at(-1) ? cloverWords.at(-1).pop() ?? "" : glyph.unicode));`,
  ]),
  /*
   * Glyphs can stand for words their font has no name for, and a mark round them says which
   * (`/ActualText`): Pages has one round the one glyph of its "ft", and Chrome round each letter
   * of Arabic with its vowel. PDF.js leaves it out, and "software" was read "so1ware" (WCAG
   * 1.3.1). `readingOrder` puts what the mark says in the place of its glyphs, and a link over
   * them has it with the first. A mark can say which language its words are in too, and in
   * Microsoft Word's PDFs nothing else does (WCAG 3.1.2). What one says may be in the page's
   * resources, under a name, and a layer's is there: one that can't be read says nothing, and is
   * no end to the words.
   *
   * And a glyph of two letters from the right has them as they are read, among others that are
   * as they are painted: PDF.js turns them all round, and "ahlan" in Arabic was read "ahaln".
   */
  [
    "what a page's marks say",
    'const twoLastChars = [" ", " "];',
    `const twoLastChars = [" ", " "];
    const cloverWords = [];
    const cloverPainted = letters => /^[\\u0590-\\u08ff\\ufb1d-\\ufdff\\ufe70-\\ufefc]{2,}$/.test(letters) ? [...letters].reverse().join("") : letters;`,
  ],
  [
    "a glyph's letters",
    "textChunk.str.push(glyphUnicode);",
    "textChunk.str.push(cloverPainted(glyphUnicode));",
  ],
  [
    "a mark that says nothing",
    `case OPS.beginMarkedContent:
            flushTextContentItem();`,
    `case OPS.beginMarkedContent:
            flushTextContentItem();
            cloverWords.push(cloverWords.at(-1));`,
  ],
  [
    "a mark that says something",
    `case OPS.beginMarkedContentProps:
            flushTextContentItem();`,
    `case OPS.beginMarkedContentProps:
            flushTextContentItem();
            const says = key => {
              try {
                const named = args[1] instanceof Name && resources.get("Properties");
                const said = named instanceof Dict ? named.get(args[1].name) : args[1];
                return said instanceof Dict ? said.get(key) : null;
              } catch {
                return null;
              }
            };
            // Not \`lang\`, which is the page's own here, and goes on to each form on it.
            const [actualText, spoken] = ["ActualText", "Lang"].map(says).map(words => typeof words === "string" ? stringToPDFString(words) : null);
            cloverWords.push(cloverWords.at(-1) ?? (actualText === null ? undefined : [actualText]));`,
  ],
  [
    "which words a mark is round",
    'const mcid = args[1] instanceof Dict ? args[1].get("MCID") : null;',
    'const mcid = says("MCID");',
  ],
  [
    "what a mark gives",
    `_mc\${mcid}\` : null,`,
    `_mc\${mcid}\` : null,
                actualText,
                lang: spoken,`,
  ],
  [
    "a mark's end",
    `case OPS.endMarkedContent:
            flushTextContentItem();`,
    `case OPS.endMarkedContent:
            flushTextContentItem();
            cloverWords.pop();`,
  ],
  /*
   * A tag can go by a name of the PDF's own, and that by another before it comes to one that is
   * known ("Chapter", "Fancy", "H1"). PDF.js follows one, and the heading was lost (WCAG 1.3.1).
   */
  [
    "what a tag is",
    "return root.roleMap.get(name) ?? name;",
    `const seen = new Set();
    let role = name;
    while (root.roleMap.has(role) && !seen.has(role)) {
      seen.add(role);
      role = root.roleMap.get(role);
    }
    return role;`,
  ],
  /*
   * A blank with no room is no space: Chrome paints one wherever a word could have been broken
   * and was not (`&shy;`). PDF.js leaves it out where the next letters start beside the last
   * ones' end, and added it where they start just there, in the middle of the word.
   */
  [
    "a blank with no room",
    `if (lastPosX === posX && lastPosY === posY) {
        return true;
      }`,
    `if (lastPosX === posX && lastPosY === posY) {
        resetLastChars();
        return true;
      }`,
  ],
  ["its export", "export { WorkerMessageHandler };", ""],
];

/** The one stretch of a source from `from` to the first `to` after it. */
function between(from, to) {
  return (source) => {
    const start = source.indexOf(from);
    const end = source.indexOf(to, start + from.length);
    return start < 0 || end < 0 ? null : source.slice(start, end + to.length);
  };
}

/** A source with each change made, each found once. */
export function changed(source, changes) {
  for (const [what, find, put] of changes) {
    const from = typeof find === "function" ? find(source) : find;
    const times = from ? source.split(from).length - 1 : 0;
    if (times !== 1)
      stop(
        `${what} is not where Clover changes it: found ${times} times, not once`,
      );
    const next = source.replace(from, () =>
      typeof put === "function" ? put(from) : put,
    );
    if (next === source) stop(`${what} is as Clover would have it already`);
    source = next;
  }
  return source;
}

/** An iterator's methods (Chrome 122, Firefox 131, Safari 18.4) as a list's, in both files. */
const spread = (source) =>
  source.replace(
    /([\w.#$]+\.(?:values|keys|entries)\(\))\.(some|find|filter|join)\(/g,
    "[...$1].$2(",
  );

/**
 * The display code's calls to what the oldest browsers lack, as `missing.ts`'s functions.
 * One these leave, as it is written some other way, the scan finds.
 */
const swapped = (source) =>
  source
    .replace(/\bPromise\.withResolvers\(/g, "cloverMissing.withResolvers(")
    .replace(/\bPromise\.try\(/g, "cloverMissing.promiseTry(")
    .replace(/\bURL\.parse\(/g, "cloverMissing.parseUrl(")
    .replace(
      /(?<![?).\]\w.#$])([\w.#$]+)\?\.getOrInsertComputed\(/g,
      "$1 && cloverMissing.getOrInsertComputed($1, ",
    )
    .replace(
      /(?<![?).\]\w.#$])([\w.#$]+)\.getOrInsertComputed\(/g,
      "cloverMissing.getOrInsertComputed($1, ",
    );

/**
 * What browsers gained after the oldest Clover is built for, by how a script calls it. Not
 * every such thing: what PDF.js uses, has used, or could soon.
 */
const NEWER = {
  "Promise.withResolvers": /\bPromise\.withResolvers\b/g,
  "Promise.try": /\bPromise\.try\b/g,
  "URL.parse": /\bURL\.parse\b/g,
  "URL.canParse": /\bURL\.canParse\b/g,
  getOrInsert: /\.getOrInsert\(/g,
  getOrInsertComputed: /\.getOrInsertComputed\(/g,
  "Math.sumPrecise": /\bMath\.sumPrecise\b/g,
  toHex: /\.toHex\(/g,
  fromHex: /\.(fromHex|setFromHex)\(/g,
  toBase64: /\.toBase64\(/g,
  fromBase64: /\.(fromBase64|setFromBase64)\(/g,
  transferToFixedLength: /\.transferToFixedLength\(/g,
  "a buffer's transfer": /\.transfer\(/g,
  "a buffer that grows": /\bmaxByteLength\b/g,
  "an iterator's methods":
    /\.(?:(?:values|keys|entries)\(\)|matchAll\([^()]*\))\s*\.(?:map|filter|take|drop|flatMap|reduce|toArray|forEach|some|every|find|join|chunks|windows)\(/g,
  Iterator: /\bIterator\b/g,
  "a set's methods":
    /\.(union|intersection|difference|symmetricDifference|isSubsetOf|isSupersetOf|isDisjointFrom)\(/g,
  findLast: /\.findLast(Index)?\(/g,
  "a changed copy of a list": /\.(toSpliced|toSorted|toReversed)\(/g,
  groupBy: /\b(Object|Map)\.groupBy\b/g,
  "Array.fromAsync": /\bArray\.fromAsync\b/g,
  "a well-formed string": /\.(isWellFormed|toWellFormed)\(/g,
  "Intl.Segmenter": /\bIntl\.Segmenter\b/g,
  "RegExp.escape": /\bRegExp\.escape\b/g,
  "a look behind, or a set of characters, in a pattern":
    /\(\?<[=!]|\/[dgimsuy]*v[dgimsuy]*[.,;)]/g,
  "for await": /\bfor await\b/g,
  "a stream from a list": /\bReadableStream\.from\b/g,
  "an answer's bytes": /\.bytes\(\)/g,
  DecompressionStream: /\bnew DecompressionStream\b/g,
  CompressionStream: /\bnew CompressionStream\b/g,
  "AbortSignal.any": /\bAbortSignal\.any\b/g,
  "AbortSignal.timeout": /\bAbortSignal\.timeout\b/g,
  throwIfAborted: /\.throwIfAborted\(/g,
  OffscreenCanvas: /\bnew OffscreenCanvas\b/g,
  transferControlToOffscreen: /\btransferControlToOffscreen\b/g,
  ImageDecoder: /\bnew ImageDecoder\b/g,
  VideoFrame: /\bnew VideoFrame\b/g,
  Float16Array: /\bnew Float16Array\b/g,
  "a worker of modules": /type: "module"/g,
  "import()": /\bimport\(/g,
  "import.meta": /\bimport\.meta\b/g,
  requestIdleCallback: /\brequestIdleCallback\b/g,
  scheduler: /\bscheduler\.(yield|postTask)\b/g,
  userAgentData: /\buserAgentData\b/g,
  "navigator.gpu": /\bnavigator\.gpu\b/g,
  "a canvas's roundRect": /\.roundRect\(/g,
  "a canvas's letter spacing": /[cC]tx\.(letterSpacing|wordSpacing)\b/g,
  "a canvas's reset": /[cC]tx\.reset\(\)/g,
};

/** The same of an element or a page, in the display code alone: the worker has neither. */
const NEWER_IN_PAGE = {
  "an ARIA property": /\.aria[A-Z]\w* ?=[^=]/g,
  "a role property": /\.role ?=[^=]/g,
  inert: /\.inert\b/g,
  popover: /\bshowPopover\b|\.popover\b/g,
  checkVisibility: /\.checkVisibility\(/g,
  setHTML: /\.setHTML(Unsafe)?\(/g,
  "a custom highlight": /\bCSS\.highlights\b|\bnew Highlight\(/g,
};

/** What `inWorker.ts` gives the worker. */
const GIVEN = [
  "Promise.withResolvers",
  "Promise.try",
  "URL.parse",
  "getOrInsert",
  "getOrInsertComputed",
  "Math.sumPrecise",
  "toHex",
  "transferToFixedLength",
];

/*
 * What stays, how many times, and why a browser without it never reaches it. The count is
 * the guard: another use, in another version, is looked at before it is let through.
 */
const DISPLAY_ALLOWED = {
  // `FontFace` is in every browser Clover is built for: PDF.js writes no `@font-face`.
  toBase64: 1,
  // PDF.js asks first (`FeatureTest`, `navigator.gpu?.`), and Clover never asks for WebGPU.
  OffscreenCanvas: 2,
  Float16Array: 1,
  "navigator.gpu": 2,
  // PDF.js's own workers, one in a script it writes: Clover hands it one (`worker.ts`).
  "a worker of modules": 2,
  "import()": 1,
};
const WORKER_ALLOWED = {
  // PDF.js asks first (`FeatureTest`, or its document's options, which ask it).
  OffscreenCanvas: 10,
  ImageDecoder: 2,
  VideoFrame: 1,
  Float16Array: 2,
  // Where it is missing, PDF.js inflates in JavaScript.
  DecompressionStream: 1,
  // To save, merge or edit a PDF, which Clover never does.
  CompressionStream: 2,
  "a changed copy of a list": 2,
  "a set's methods": 1,
  // To save, to edit, and for data the worker fetches itself (`useWorkerFetch: false`).
  "an answer's bytes": 4,
  // XFA forms (`enableXfa: false`).
  fromBase64: 1,
};

/**
 * Stops where a source calls what the oldest browsers lack, uncovered. Where the source is
 * given methods it is the worker's, which has no elements to ask of.
 */
export function scan(what, source, allowed, given = []) {
  const found = [];
  const newer = given.length ? NEWER : { ...NEWER, ...NEWER_IN_PAGE };
  for (const [name, pattern] of Object.entries(newer)) {
    if (given.includes(name)) continue;
    const places = [...source.matchAll(pattern)];
    const expected = allowed[name] ?? 0;
    if (places.length === expected) continue;
    found.push(
      `${name}: ${places.length} times, not ${expected}\n${places
        .map(({ index }) => {
          const near = source.slice(Math.max(0, index - 80), index + 80);
          return `    ${near.replace(/\s+/g, " ").trim()}`;
        })
        .join("\n")}`,
    );
  }
  if (found.length)
    stop(
      `${what} calls what ${BROWSERS.join(", ")} lack. Give it in missing.ts, or allow it with its reason.\n  ${found.join("\n  ")}`,
    );
}

/** What each compiled file opens with: its parts, their holders and their licenses. */
const banner = (parts) =>
  `/*! @license ${parts} Changed and compiled by Clover. Full texts: ${NOTICES} in @nulib/clover. */\n`;
const MOZILLA = `PDF.js ${VERSION} (c) Mozilla Foundation, Apache-2.0`;
const PDFIUM = "PDFium (c) The PDFium Authors, BSD-3-Clause and Apache-2.0";
const OPENJPEG = "OpenJPEG (c) its authors, BSD-2-Clause";

/**
 * The display code. Rollup, through Vite, drops what nothing reaches (its forms and its
 * editors, about half of it), which esbuild keeps; esbuild then writes it for the browsers.
 */
async function display() {
  const entry = resolve(PDFJS, "build/pdf.mjs");
  const source = `import * as cloverMissing from ${JSON.stringify(MISSING)};\n${swapped(
    spread(changed(readFileSync(entry, "utf8"), DISPLAY)),
  )}`;
  const [{ output }] = [
    await vite({
      configFile: false,
      root,
      logLevel: "error",
      plugins: [
        {
          name: "clover:pdfjs-changed",
          load: (id) => (id === entry ? source : null),
        },
      ],
      build: {
        write: false,
        minify: false,
        target: "esnext",
        lib: { entry, formats: ["es"], fileName: "display" },
      },
    }),
  ].flat();
  scan("The display code", output[0].code, DISPLAY_ALLOWED);
  const { code } = await transform(output[0].code, {
    target: BROWSERS,
    format: "esm",
    minify: true,
    legalComments: "none",
  });
  return banner(`${MOZILLA}.`) + code;
}

/** A classic script for a worker, since Firefox before 114 starts no worker of modules. */
const script = async (contents) => {
  const { outputFiles } = await esbuild({
    stdin: { contents, resolveDir: root, loader: "js" },
    bundle: true,
    write: false,
    format: "iife",
    target: BROWSERS,
    minify: true,
    legalComments: "none",
    // Read only where an address is asked of it, which Clover's hook never does.
    define: { "import.meta.url": '""' },
    logLevel: "error",
  });
  return outputFiles[0].text;
};

/** The worker, with what Clover adds to it before any of PDF.js runs. */
async function worker() {
  const source = spread(changed(read("build/pdf.worker.mjs"), WORKER));
  scan(
    "The worker",
    source.replaceAll("import.meta.url", '""'),
    WORKER_ALLOWED,
    GIVEN,
  );
  return (
    banner(
      `${MOZILLA}, with Brotli's decoder (c) the Brotli Authors, MIT, and qcms (c) Mozilla Corporation and Marti Maria, MIT.`,
    ) +
    (await script(
      `import * as cloverInWorker from ${JSON.stringify(IN_WORKER)};\n${source}`,
    ))
  );
}

/**
 * PDF.js's decoders in JavaScript, for where WebAssembly can't run, among a worker's globals
 * by PDF.js's names for their files (`inWorker.ts`, `decoder`).
 */
async function decoders() {
  const names = ["jbig2_nowasm_fallback.js", "openjpeg_nowasm_fallback.js"];
  for (const name of names)
    scan(`The decoder ${name}`, read(`wasm/${name}`), {});
  const paths = names.map((name) => resolve(PDFJS, "wasm", name));
  return (
    banner(`${PDFIUM}. ${OPENJPEG}. Wrapped by ${MOZILLA}.`) +
    (await script(
      `${paths.map((path, i) => `import decoder${i} from ${JSON.stringify(path)};`).join("\n")}
self.cloverPdfDecoders = { ${names.map((name, i) => `${JSON.stringify(name)}: decoder${i}`).join(", ")} };`,
    ))
  );
}

/*
 * The character maps by chunk: by writing system, then by encoding where a map is large.
 * One map builds on another only within a chunk or from the system's own. In this order,
 * each file goes to the first chunk whose pattern it meets, here and on the page.
 */
const MAPS = {
  "japan-ucs2": /^Adobe-Japan1-UCS2/,
  japan:
    /^(78|83pv|90|Add-|Adobe-Japan1|EUC-|Ext-|[HV]\.|Hankaku|Hiragana|Katakana|NWP-|RKSJ-|Roman|WP-)/,
  "unijis-ucs2": /^UniJIS(Pro)?-UCS2/,
  "unijis-utf16": /^UniJIS-UTF16/,
  "unijis2004-utf16": /^UniJIS2004-UTF16/,
  "unijis-utf8": /^UniJIS(Pro|2004)?-UTF8/,
  "unijis-utf32": /^UniJIS(2004)?-UTF32/,
  "unijisx0213-utf32": /^UniJISX/,
  "cns-ucs2": /^Adobe-CNS1-UCS2/,
  cns: /^(Adobe-CNS1|B5|CNS|ET|HK)/,
  "unicns-ucs2": /^UniCNS-UCS2/,
  "unicns-utf16": /^UniCNS-UTF16/,
  "unicns-utf8": /^UniCNS-UTF8/,
  "unicns-utf32": /^UniCNS-UTF32/,
  "gb-ucs2": /^Adobe-GB1-UCS2/,
  gbk: /^GBK/,
  gb: /^(Adobe-GB1|GB)/,
  "unigb-ucs2": /^UniGB-UCS2/,
  "unigb-utf16": /^UniGB-UTF16/,
  "unigb-utf8-utf32": /^UniGB-UTF/,
  "korea-ucs2": /^Adobe-Korea1-UCS2/,
  korea: /^(Adobe-Korea1|KSC)/,
  "uniks-ucs2": /^UniKS-UCS2/,
  "uniks-utf16": /^UniKS-UTF16/,
  "uniks-utf8-utf32": /^UniKS-UTF/,
};

/**
 * The data PDF.js asks for as a PDF needs it, by chunk: each file as base64, since every
 * bundler loads a chunk of JavaScript and few a `.wasm` or a font by its name. Not what
 * PDF.js never asks Clover for: its fonts that a system's stand in for, its scripts' engine
 * and its color module.
 */
function data() {
  const base64 = (path) =>
    readFileSync(resolve(PDFJS, path)).toString("base64");
  const chunks = {
    symbol: [/^FoxitSymbol/, ["standard_fonts/FoxitSymbol.pfb"], PDFIUM],
    dingbats: [/^FoxitDingbats/, ["standard_fonts/FoxitDingbats.pfb"], PDFIUM],
    jbig2: [/^jbig2/, ["wasm/jbig2.wasm"], `${PDFIUM}. Wrapped by ${MOZILLA}`],
    openjpeg: [
      /^openjpeg/,
      ["wasm/openjpeg.wasm"],
      `${OPENJPEG}. Wrapped by Mozilla Foundation, BSD-2-Clause`,
    ],
  };
  const adobe = "Character maps (c) Adobe Systems Incorporated, BSD-3-Clause";
  for (const [name, pattern] of Object.entries(MAPS))
    chunks[`cmaps-${name}`] = [pattern, [], adobe];
  for (const file of readdirSync(resolve(PDFJS, "cmaps"))) {
    if (!file.endsWith(".bcmap")) continue;
    const name = Object.keys(MAPS).find((map) => MAPS[map].test(file));
    if (!name) stop(`the character map ${file} has no chunk (MAPS)`);
    chunks[`cmaps-${name}`][1].push(`cmaps/${file}`);
  }
  const files = {};
  const loaders = Object.entries(chunks).map(([name, [pattern, paths, by]]) => {
    if (!paths.length) stop(`no character map meets ${pattern} (MAPS)`);
    files[`pdfjs-${name}.mjs`] =
      `/*! @license ${by}. As PDF.js ${VERSION} has it. Full texts: ${NOTICES} in @nulib/clover. */\nexport default ${JSON.stringify(
        Object.fromEntries(
          paths.map((path) => [path.split("/").pop(), base64(path)]),
        ),
      )};\n`;
    return `  [${pattern}, () => import("./pdfjs-${name}.mjs")],`;
  });
  files["pdfjs-data.mjs"] =
    `const CHUNKS = [\n${loaders.join("\n")}\n];\nexport const chunkOf = (file) => CHUNKS.find(([pattern]) => pattern.test(file))?.[1];\n`;
  return files;
}

/** What Brotli's decoder comes under, which PDF.js's package leaves out. */
const BROTLI = `Copyright (c) 2009, 2010, 2013-2016 by the Brotli Authors.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.`;

/** Every license of what Clover carries of PDF.js, whole. */
const notices = () => {
  const parts = [
    [`PDF.js ${VERSION}, https://github.com/mozilla/pdf.js`, read("LICENSE")],
    [
      "PDFium's decoders for JBIG2 and CCITT fax, in WebAssembly and in JavaScript",
      read("wasm/LICENSE_JBIG2"),
    ],
    ["PDF.js's wrapper around them", read("wasm/LICENSE_PDFJS_JBIG2")],
    [
      "OpenJPEG's decoder for JPEG 2000, in WebAssembly and in JavaScript",
      read("wasm/LICENSE_OPENJPEG"),
    ],
    ["PDF.js's wrapper around it", read("wasm/LICENSE_PDFJS_OPENJPEG")],
    ["Brotli's decoder, in PDF.js's worker", BROTLI],
    ["qcms's bindings, in PDF.js's worker", read("wasm/LICENSE_QCMS")],
    ["PDF.js's wrapper around them", read("wasm/LICENSE_PDFJS_QCMS")],
    [
      "Foxit's Symbol and Dingbats fonts, from PDFium",
      read("standard_fonts/LICENSE_FOXIT"),
    ],
    ["Adobe's character maps", read("cmaps/LICENSE")],
  ];
  const line = "=".repeat(78);
  return `Third-party notices for @nulib/clover

Clover carries PDF.js ${VERSION}, by Mozilla and individual contributors, to show PDFs: its
display code, its worker, its decoders and some of its data. Clover's build changes the
display code and the worker (packages/clover/build/pdfjs.mjs, in
https://github.com/nulib-ds/clover, says how) and compiles both for older browsers, so
neither is PDF.js as Mozilla publishes it. The licenses of each part follow, whole.

${parts.map(([what, text]) => `${line}\n${what}\n${line}\n\n${text.trim()}\n`).join("\n")}`;
};

/** A module that is one string: a script the page starts a worker from. */
const text = (code) => `export default ${JSON.stringify(code)};\n`;

/** Every file, by its name in the folder. */
async function files() {
  const versions = [
    /apiVersion: "([^"]+)"/.exec(read("build/pdf.mjs"))?.[1],
    /const workerVersion = "([^"]+)"/.exec(read("build/pdf.worker.mjs"))?.[1],
    JSON.parse(read("package.json")).version,
  ];
  if (versions.some((version) => version !== VERSION))
    stop(
      `its display code, its worker and its package say ${versions.join(", ")}; package.json pins ${VERSION}`,
    );
  const [displayCode, workerCode, decodersCode] = await Promise.all([
    display(),
    worker(),
    decoders(),
  ]);
  const string = "declare const code: string;\nexport default code;\n";
  return {
    "pdfjs-display.mjs": displayCode,
    "pdfjs-display.d.mts": `export { PDFWorker, TextLayer, getDocument, version } from "pdfjs-dist";\nexport { DOMCanvasFactory } from "pdfjs-dist/types/src/display/dom_canvas_factory";\n`,
    // Each script as a file (`pdfjs-files.mjs`), and as the text React's build starts from.
    "pdfjs-worker.js": workerCode,
    "pdfjs-decoders.js": decodersCode,
    "pdfjs-worker-text.mjs": text(workerCode),
    "pdfjs-worker-text.d.mts": string,
    "pdfjs-decoders-text.mjs": text(decodersCode),
    "pdfjs-decoders-text.d.mts": string,
    ...data(),
    "pdfjs-data.d.mts": `export declare const chunkOf: (file: string) => (() => Promise<{ default: Record<string, string> }>) | undefined;\n`,
    [NOTICES]: notices(),
  };
}

/** What the output comes from, and what compiles it, as one hash. */
function inputs() {
  const hash = createHash("sha256");
  const add = (path) => hash.update(path).update(readFileSync(path));
  [here, resolve(root, "build/browsers.mjs"), MISSING, IN_WORKER].forEach(add);
  add(resolve(PDFJS, "package.json"));
  hash.update(String([VERSION, esbuildVersion, viteVersion]));
  for (const folder of ["build", "cmaps", "standard_fonts", "wasm"])
    for (const file of readdirSync(resolve(PDFJS, folder)).sort())
      if (!file.endsWith(".map")) add(resolve(PDFJS, folder, file));
  return hash.digest("hex");
}

/** Writes the folder, unless what is there came from the same files. */
export async function buildPdfJs() {
  const from = inputs();
  if (existsSync(STAMP)) {
    const stamp = JSON.parse(readFileSync(STAMP, "utf8"));
    if (
      stamp.from === from &&
      stamp.files.every((file) => existsSync(resolve(PDFJS_OUT, file)))
    )
      return false;
  }
  const written = await files();
  rmSync(PDFJS_OUT, { recursive: true, force: true });
  mkdirSync(PDFJS_OUT, { recursive: true });
  for (const [file, contents] of Object.entries(written))
    writeFileSync(resolve(PDFJS_OUT, file), contents);
  // Last, so a run cut short is run again.
  writeFileSync(
    STAMP,
    JSON.stringify({ from, files: Object.keys(written) }, null, 2),
  );
  return true;
}

if (process.argv[1] === here) {
  const started = Date.now();
  if (await buildPdfJs())
    console.log(
      `PDF.js ${VERSION} compiled for Clover into packages/clover/src/components/Pdf/pdfjs (${((Date.now() - started) / 1000).toFixed(1)}s)`,
    );
}
