/*
 * The guide the package carries for coding agents, `llms.txt` beside `package.json`: what
 * this version handles and how to build with it, with where its types and its Custom
 * Elements Manifest are. Its words are the docs' own, written by the build's last step
 * (`build:guide`, `scripts/build-package-guide.mjs` at the repository's root), and the
 * file is not kept in Git, so these hold what a release publishes: that the build wrote
 * it, for this version, that the package publishes and exports it, and that every file
 * of the package it names is there. Run `npm run build -w @nulib/clover` first.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const GUIDE = resolve(root, "llms.txt");

const guide = () => {
  assert.ok(
    existsSync(GUIDE),
    "llms.txt is missing: the package's build writes it last (`npm run build:guide -w @nulib/clover`)",
  );
  return readFileSync(GUIDE, "utf8");
};

test("the build writes the guide, for the version it builds", () => {
  const text = guide();
  assert.match(text, /^# Clover IIIF\n/);
  assert.ok(
    text.includes(`\`${pkg.name}\` ${pkg.version} `),
    `llms.txt is not for ${pkg.version}: build again`,
  );
  // Where the docs as they were for this version are: its tag.
  assert.ok(text.includes(`\`${pkg.name}@${pkg.version}\``));
  for (const section of [
    "## At a glance",
    "## What Clover handles",
    "## Use the Viewer",
    "## Compose a layout",
    "## In this package",
    "## The docs",
  ])
    assert.ok(text.includes(`\n${section}\n`), `llms.txt has no "${section}"`);
});

test("the package publishes the guide and exports it, and a build starts without an old one", () => {
  assert.ok(
    pkg.files.includes("llms.txt"),
    "package.json's files must name llms.txt, or a release leaves it out",
  );
  assert.equal(pkg.exports["./llms.txt"], "./llms.txt");
  // A build that fails leaves no guide from the build before it.
  assert.match(pkg.scripts.clean, /(^| )llms\.txt( |$)/);
  // Written after the sizes, so the sizes it gives are this build's.
  const steps = pkg.scripts.build.split(" && ");
  assert.equal(steps.at(-1), "npm run build:guide");
  assert.ok(
    steps.indexOf("npm run build:sizes") < steps.indexOf("npm run build:guide"),
  );
});

test("every file of the package the guide names is in the build", () => {
  const named = new Set(
    [...guide().matchAll(/`((?:dist\/[^`\s]+)|README\.md)`/g)].map(
      ([, file]) => file,
    ),
  );
  assert.ok(named.has(pkg.types.replace(/^\.\//, "")));
  assert.ok(named.has(pkg.customElements.replace(/^\.\//, "")));
  for (const file of named)
    assert.ok(
      existsSync(resolve(root, file)),
      `llms.txt names ${file}, which is not in the package`,
    );
});

test("every entry point with types is named with its declarations", () => {
  const text = guide();
  const typed = Object.entries(pkg.exports).filter(
    ([, target]) => typeof target === "object" && target.types,
  );
  assert.ok(typed.length > 0);
  for (const [subpath, target] of typed)
    assert.ok(
      text.includes(
        `\`${pkg.name}${subpath.slice(1)}\`: \`${target.types.replace(/^\.\//, "")}\``,
      ),
      `llms.txt does not name ${subpath}'s types: build again`,
    );
});

test("every stylesheet the package exports is named with its file", () => {
  const text = guide();
  const sheets = Object.entries(pkg.exports).filter(
    ([subpath, target]) =>
      typeof target === "string" &&
      target.endsWith(".css") &&
      !subpath.includes("*"),
  );
  assert.ok(sheets.length > 0);
  for (const [subpath, target] of sheets)
    assert.ok(
      text.includes(
        `\`${pkg.name}${subpath.slice(1)}\`: \`${target.replace(/^\.\//, "")}\``,
      ),
      `llms.txt does not name ${subpath}: build again`,
    );
});

test("the docs' pages are listed, each linked as Markdown with what it covers", () => {
  const [, docs = ""] = guide().split("\n## The docs\n");
  const pages = [
    ...docs.matchAll(/^- \[[^\]]+\]\(https:\/\/\S+\/docs\S*\.md\): \S.+$/gm),
  ];
  assert.ok(
    pages.length >= 5,
    `llms.txt lists ${pages.length} of the docs' pages: build again`,
  );
});
