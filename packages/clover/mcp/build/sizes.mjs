/*
 * What the viewer app's one HTML file is made of: `node build/sizes.mjs` lists each file
 * of its build by size, largest first, then the page's own size, as a server sends it.
 */
import { gzipSync } from "node:zlib";
import { buildViewer, viewerOutput } from "./build.mjs";

const kB = (bytes) => `${(bytes / 1000).toFixed(1).padStart(8)} kB`;
const gzip = (text) => gzipSync(text, { level: 9 }).length;

const files = (await viewerOutput())
  .map((file) => {
    const text =
      file.type === "chunk" ? file.code : Buffer.from(file.source).toString();
    return { name: file.fileName, bytes: Buffer.byteLength(text), text };
  })
  .sort((a, b) => b.bytes - a.bytes);

for (const { name, bytes, text } of files.slice(0, 25)) {
  console.log(kB(bytes), kB(gzip(text)), name);
}
console.log(`${files.length} files in all.`);

const html = await buildViewer();
console.log(
  kB(Buffer.byteLength(html)),
  kB(gzip(html)),
  "the page (gzip beside it)",
);
