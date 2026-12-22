import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { PUBLISHED, WORKS } from "docs/lib/agents-calls";
import { pageAddress, publishedAddress } from "docs/lib/live-code";

/**
 * What AI + MCP's written answers read as the site is built (`served.ts`), and what its
 * tests hold the page's results to (`agents-shown.test.ts`): a file of this repository,
 * for the address it stands for, and nothing else, so a build reads nothing from the web.
 * Never imported by a page's own code: it reads the disk.
 *
 * - Hokusai's Thirty-six Views of Mount Fuji (`agents-calls.ts`): the Collection and each
 *   print's Manifest, kept as Understory answered with them, a file each under
 *   `docs/fixtures/thirty-six-views/` at its path under `PUBLISHED`.
 * - The photographs of James Turner: each work's Manifest, kept as Northwestern's Digital
 *   Collections answered with it, `docs/fixtures/digital-collections/works/<id>.json`.
 *   `npm run build:agents-fixtures` fetches both again.
 * - A file of this site's own: a mock, from `public/mocks/` (the Nuremberg trials' film,
 *   and the tests' own cases), or annotations, from `public/annotations/` (James
 *   Turner's AnnotationPage).
 */

/** Where the site's mocks and its annotations are published. */
const MOCKS = publishedAddress("");
const ANNOTATIONS = pageAddress("/annotations/");

const SERIES_FILES = join("docs", "fixtures", "thirty-six-views");
const WORK_FILES = join("docs", "fixtures", "digital-collections", "works");

/** A work's Manifest, by the work's id: its address under `WORKS`, as IIIF. */
const WORK = /^([\w-]+)\?as=iiif$/;

/** The file an address is read from, if it is one of those kinds. */
export function fileOf(address: string): string | undefined {
  // An address is a file under a folder only as a plain path: nothing climbs out of it.
  const under = (root: string, path: string) =>
    /^[\w./-]+$/.test(path) && !path.split("/").includes("..")
      ? join(process.cwd(), root, path)
      : undefined;
  if (address.startsWith(PUBLISHED))
    return under(SERIES_FILES, address.slice(PUBLISHED.length));
  if (address.startsWith(WORKS)) {
    const [, id] = WORK.exec(address.slice(WORKS.length)) ?? [];
    return id ? under(WORK_FILES, `${id}.json`) : undefined;
  }
  if (address.startsWith(MOCKS))
    return under(join("public", "mocks"), address.slice(MOCKS.length));
  if (address.startsWith(ANNOTATIONS))
    return under(
      join("public", "annotations"),
      address.slice(ANNOTATIONS.length),
    );
  return undefined;
}

/** `fetch`, answered from those files alone. */
export const local: typeof globalThis.fetch = async (input) => {
  const url = String(input instanceof Request ? input.url : input);
  const file = fileOf(url);
  if (!file)
    throw new Error(
      `AI + MCP's answers read their examples' copies and this site's own files alone: ${url}`,
    );
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    throw new Error(
      `No copy of ${url}: name it in COPIED_ADDRESSES (agents-calls.ts) and run \`npm run build:agents-fixtures\`.`,
    );
  }
  return new Response(text, {
    headers: { "content-type": "application/json" },
  });
};
