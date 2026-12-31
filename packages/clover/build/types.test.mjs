/*
 * The published declarations, as a project with `skipLibCheck: false` reads them: every
 * entry's bundled `.d.mts` must compile. dts-bundle-generator neither renames clashing
 * names (an import and a part both called `Canvas`) nor keeps a re-exported external
 * type's import, and nothing else would notice: a project that skips library checks
 * silently reads such a type as `any`. Run `npm run build -w @nulib/clover` first.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { ENTRIES as PACKAGE_ENTRIES } from "./entries.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(resolve(root, "package.json"));
const ts = require("typescript");
// The web components' own are written from their specs (`custom-elements.mjs`).
const ELEMENTS = ["web-components/index", "web-components/viewer/index"];
const ENTRIES = [...Object.keys(PACKAGE_ENTRIES), ...ELEMENTS].map((entry) =>
  resolve(root, `dist/${entry}.d.mts`),
);

/** What TypeScript says of `files`, and of a module of `text` beside them. */
function compile(files, text) {
  const dir = mkdtempSync(join(tmpdir(), "clover-types-"));
  try {
    const config = join(dir, "tsconfig.json");
    const module = join(dir, "check.mts");
    if (text) writeFileSync(module, text);
    writeFileSync(
      config,
      JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "bundler",
          jsx: "react-jsx",
          strict: true,
          skipLibCheck: false,
          noEmit: true,
          lib: ["ES2022", "DOM", "DOM.Iterable"],
          types: [],
        },
        files: text ? [...files, module] : files,
      }),
    );
    const tsc = require.resolve("typescript/bin/tsc");
    const run = spawnSync(process.execPath, [tsc, "-p", config], {
      cwd: root,
      encoding: "utf8",
    });
    return run.stdout.split("\n").filter(Boolean);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("every entry's declarations compile with skipLibCheck off", () => {
  for (const file of ENTRIES) assert.ok(existsSync(file), `${file} is missing`);
  // Only Clover's own: a dependency's declarations (Node's, which `@iiif/presentation-3`
  // references) may disagree with this TypeScript, and are not ours to fix here.
  const ours = compile(ENTRIES).filter(
    (line) => line.includes("/dist/") || line.startsWith("dist/"),
  );
  assert.deepEqual(ours, [], ours.join("\n"));
});

/*
 * A name that the declarations lack still works, and TypeScript says that it does not
 * exist: `Clover.Map`, until 2026-12-30 (`build/entry-types.mjs`). Each entry's are held to
 * what it exports as it runs, the elements' and the MCP server's too.
 */
test("every entry's declarations name what it exports", () => {
  const entries = Object.entries(require("./package.json").exports).filter(
    ([, to]) => to.types,
  );
  const at = (file) => resolve(root, file);
  const program = ts.createProgram(
    entries.flatMap(([, to]) => [at(to.import), at(to.types)]),
    {
      allowJs: true,
      noEmit: true,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ES2022,
      types: [],
    },
  );
  const checker = program.getTypeChecker();
  /** What a page can use of a module as it runs: its types alone left out. */
  const values = (file) =>
    checker
      .getExportsOfModule(
        checker.getSymbolAtLocation(program.getSourceFile(at(file))),
      )
      .filter((name) => {
        const alias = name.flags & ts.SymbolFlags.Alias;
        const { flags } = alias ? checker.getAliasedSymbol(name) : name;
        return flags & ts.SymbolFlags.Value;
      })
      .map(({ name }) => name)
      .sort();
  for (const [entry, to] of entries)
    assert.deepEqual(
      values(to.types),
      values(to.import),
      `${entry}: its declarations (${to.types}) do not name what it exports. A name renamed on its way out is written by build/entry-types.mjs.`,
    );
});

/*
 * The elements' types are written by hand, with none of React's (`web-components-api.d.ts`):
 * a Canvas's options, the same for both, are held to React's here, key by key and value by
 * value, those of its `gestures`, `animation` and `request` too.
 */
test("the elements' CloverCanvasOptions is React's", () => {
  const from = (entry) => JSON.stringify(resolve(root, `dist/${entry}.mjs`));
  const wrong = compile(
    [],
    `import type { CloverCanvasOptions as React } from ${from("canvas/index")};
import type { CloverCanvasOptions as Elements } from ${from("web-components/index")};
type Deep<T> = T extends (...given: never[]) => unknown
  ? T
  : { [Key in keyof T]-?: Deep<NonNullable<T[Key]>> };
type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Differing<A, B> = {
  [Key in keyof A | keyof B]: Key extends keyof A & keyof B
    ? Same<Deep<A>[Key], Deep<B>[Key]> extends true ? never : Key
    : Key;
}[keyof A | keyof B];
declare const differing: { [Key in Differing<React, Elements>]: Key };
export const none: Record<string, never> = differing;
`,
  ).filter((line) => line.includes("check.mts"));
  assert.deepEqual(
    wrong,
    [],
    `CloverCanvasOptions in build/web-components-api.d.ts is not React's (src/components/Canvas/Canvas.types.ts): the keys that differ are named here.\n${wrong.join("\n")}`,
  );
});
