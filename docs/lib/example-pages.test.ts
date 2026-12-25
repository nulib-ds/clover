// @vitest-environment node
// esbuild, which reads the elements' specs, runs in Node, not jsdom.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { withCodeFlavors } from "./code-flavors.mjs";

/*
 * Every Clover 4 page as its two flavors compile (`code-flavors.mjs`), for what no one
 * example's test can say: slips that each page's words or code could make.
 */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const root = resolve(__dirname, "../..");
const pages = readdirSync(resolve(root, "content"), {
  recursive: true,
  encoding: "utf8",
})
  .filter(
    (path) =>
      path.endsWith(".mdx") && !/^test\/|deprecated-versions\//.test(path),
  )
  .map((path) => `content/${path}`);

/** Each page as compiled, by its path. */
const compiled = new Map<string, string>();
beforeAll(async () => {
  for (const path of pages)
    compiled.set(
      path,
      await withCodeFlavors(readFileSync(resolve(root, path), "utf8")),
    );
});

/** A place in a page, as a failure names it. */
const at = (path: string, text: string) => `${path}: ${text.trim()}`;

describe("The pages in web components", () => {
  /*
   * An element that shows a view keeps a height of its own, `--clover-body-height`, 60vh,
   * where React's Canvas, Timeline, Scene and Pdf fill their parent: in a shorter box, however
   * far around it, it lies over what follows.
   */
  it("give a view's element its height, never a box around it alone", () => {
    const sized = (tag: string) =>
      /\sstyle="(?:[^"]*[;\s])?(?:height|--clover-body-height):/.test(tag);
    const slips = [...compiled].flatMap(([path, text]) =>
      [...text.matchAll(/^```html[^\n]*\n([\s\S]*?)^```/gm)].flatMap(
        ([, code]) => {
          const open: string[] = [];
          return [...code.matchAll(/<(\/?)([a-z][\w-]*)\b[^>]*>/g)].flatMap(
            ([tag, closing, name]) => {
              if (closing) {
                while (open.length && !open.pop()!.startsWith(`<${name}`));
                return [];
              }
              const slip =
                /^clover-(canvas|timeline|scene|pdf|body)$/.test(name) &&
                !sized(tag) &&
                open.some(sized);
              if (!/^(img|input|br|hr|link|meta)$/.test(name)) open.push(tag);
              return slip ? [at(path, `${open.at(-2)} ${tag}`)] : [];
            },
          );
        },
      ),
    );
    expect(slips).toEqual([]);
  });

  /*
   * `Tab` is the Panel's section or the key. A key is left as written, in a
   * `<span data-code-flavor="both">` (AGENTS.md).
   */
  it("turn `Tab` into its element only where the words are of a Panel's", () => {
    const slips = [...compiled].flatMap(([path, text]) =>
      text
        .split(/\n\s*\n|\n(?=[-|] )/)
        .filter(
          (block) =>
            block.includes("`<clover-tab>`") &&
            !/`Panel`|\bpanel|\bsection|\bplugin|of your own/i.test(block),
        )
        .map((block) => at(path, block)),
    );
    expect(slips).toEqual([]);
  });

  /* A row that gives both names, a callback's and its event's, gives them in both flavors. */
  it("name a thing once in a table's row", () => {
    const slips = [...compiled].flatMap(([path, text]) =>
      text
        .split("\n")
        .filter((line) => line.startsWith("| "))
        .filter((line) => {
          const web = line.replace(
            /<span data-code-flavor="react">.*?<\/span>/g,
            "",
          );
          const events = web.match(/`clover-[a-z-]+`/g) ?? [];
          return new Set(events).size < events.length;
        })
        .map((line) => at(path, line)),
    );
    expect(slips).toEqual([]);
  });
});
