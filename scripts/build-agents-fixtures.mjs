/*
 * AI + MCP's examples read resources this repository has no file of its own for
 * (`docs/lib/agents-calls.ts`): Hokusai's Thirty-six Views of Mount Fuji, as Understory
 * publishes it, and the photographs of James Turner, as Northwestern's Digital
 * Collections publish them. What the page writes as the site is built (a layout's code,
 * the summary an assistant is given, the line the server keeps), and what its tests hold
 * its results to, is read from copies of them, the Collection and each print's Manifest
 * the page names in `docs/fixtures/thirty-six-views/` and each photograph's Manifest in
 * `docs/fixtures/digital-collections/`, so a build reads nothing from the web
 * (`docs/lib/agents-read.ts`).
 *
 * This fetches them again: `npm run build:agents-fixtures`, after a print is added to
 * `PRINTS` or a photograph to `PHOTOGRAPHS`, or when its publisher's copy of one changes.
 * Each file is the answer's own text, never formatted, so a change to it is its
 * publisher's.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, relative } from "node:path";

import { COPIED_ADDRESSES } from "docs/lib/agents-calls";
import { fileOf } from "docs/lib/agents-read";

for (const address of COPIED_ADDRESSES) {
  const file = fileOf(address);
  if (!file) throw new Error(`${address} is not one the page keeps a copy of.`);
  const response = await fetch(address);
  if (!response.ok)
    throw new Error(`${address} answered with ${response.status}.`);
  const text = await response.text();
  const { type, label } = JSON.parse(text);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
  const named = Object.values(label ?? {})[0]?.[0] ?? "";
  console.log(`${type} ${named}: ${relative(process.cwd(), file)}`);
}
