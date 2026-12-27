import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { render } from "@testing-library/react";
import React from "react";

import { FieldPill } from "../ui/FieldPill";

/*
 * The scale is the only source of space and type size (DESIGN.md). Every stylesheet in the
 * package is read: a spacing, inset or font-size declaration may use the scale's custom
 * properties (`--clover-space-*`, `--clover-text-*`, `--clover-control`), `0`, percentages,
 * keywords and hairlines (at most 4px), never a literal rem or em. A font size is one of
 * the four text steps or `inherit`, nothing in between, or `0`, for what takes no room (the
 * line a PDF's unseen words are on). No font family is ever set: type is the page's.
 */
const SRC = resolve(__dirname, "..");
const SCALE = resolve(__dirname, "scale.css");

function stylesheets(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return stylesheets(path);
    return name.endsWith(".css") ? [path] : [];
  });
}

const SPACING =
  /^(padding|margin|gap|row-gap|column-gap|inset|top|right|bottom|left|font-size)(-[a-z-]+)?$/;

function declarations(css: string) {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...plain.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g)].map(
    ([, property, value]) => ({ property, value: value.trim() }),
  );
}

describe("the scale", () => {
  const files = stylesheets(SRC).filter((file) => file !== SCALE);

  it("is the only source of space and type size", () => {
    const off: string[] = [];
    for (const file of files) {
      for (const { property, value } of declarations(
        readFileSync(file, "utf8"),
      )) {
        if (!SPACING.test(property)) continue;
        const literal = value.match(/(?<![\w-])-?\d*\.?\d+(rem|em)\b/);
        const wide = [...value.matchAll(/(?<![\w-])-?(\d*\.?\d+)px\b/g)].find(
          ([, n]) => Math.abs(Number(n)) > 4,
        );
        if (literal || wide)
          off.push(`${relative(SRC, file)}: ${property}: ${value}`);
      }
    }
    expect(off).toEqual([]);
  });

  it("sizes text only on the type scale: four steps and the page's own size", () => {
    const steps = [
      ...readFileSync(SCALE, "utf8").matchAll(/(--clover-text-[a-z0-9]+)\s*:/g),
    ].map(([, name]) => name);
    expect(steps).toEqual([
      "--clover-text-xs",
      "--clover-text-s",
      "--clover-text-m",
      "--clover-text-l",
    ]);
    const allowed = new Set([
      "inherit",
      "0",
      ...steps.map((name) => `var(${name})`),
    ]);
    const off: string[] = [];
    for (const file of files) {
      for (const { property, value } of declarations(
        readFileSync(file, "utf8"),
      )) {
        if (
          property === "font-size" &&
          !allowed.has(value.replace(/\s*!important$/, ""))
        )
          off.push(`${relative(SRC, file)}: ${property}: ${value}`);
      }
    }
    expect(off).toEqual([]);
  });

  it("never sets a font family: type is the page's", () => {
    const set: string[] = [];
    for (const file of [...files, SCALE]) {
      for (const { property, value } of declarations(
        readFileSync(file, "utf8"),
      )) {
        // `inherit`, `!important` or not (over MapLibre's own on its map), is the page's.
        if (
          property === "font-family" ||
          (property === "font" &&
            value.replace(/\s*!important$/, "") !== "inherit")
        )
          set.push(`${relative(SRC, file)}: ${property}: ${value}`);
      }
    }
    expect(set).toEqual([]);
  });

  it("sets a region's inset in one place, a small screen's too, so every part steps with it", () => {
    /*
     * A part or a template that stepped it on its own left its edges out of line with the
     * rest (Document's aside, its close beside the page's controls; Mat, 2026-12-05: "make
     * it easy/automatic to align things from the composable level"). Any stylesheet reads
     * it; only the scale gives it a value.
     */
    const set: string[] = [];
    for (const file of files)
      for (const { property, value } of declarations(
        readFileSync(file, "utf8"),
      ))
        if (property === "--clover-inset")
          set.push(`${relative(SRC, file)}: ${value}`);
    expect(set).toEqual([]);
    expect(readFileSync(SCALE, "utf8")).toMatch(
      /@media not all and \(min-width: 31rem\) \{\s*:root \{\s*--clover-inset: var\(--clover-space-m\);/,
    );
  });
});

/*
 * A field's placeholder is the theme's text mixed into its ground, at full opacity:
 * browsers' own (Safari's gray, Firefox's half opacity) fall under 4.5:1. Every field
 * pill's query takes it, the Transcript's find as Search's.
 */
describe("a field's placeholder", () => {
  const [, selector, rule] =
    readFileSync(SCALE, "utf8").match(
      /:where\(([^)]*)\)::placeholder\s*\{([^}]*)\}/,
    ) ?? [];

  it("is every field pill's query, whatever classes its part adds", () => {
    const parts = {
      search: {
        form: "clover-content-search-form",
        query: "clover-content-search-query",
      },
      transcript: { form: "clover-transcript-find-field" },
    };
    for (const [part, classes] of Object.entries(parts)) {
      const { container, unmount } = render(
        React.createElement(FieldPill, {
          id: `${part}-find`,
          value: "",
          onChange: () => {},
          onSubmit: () => {},
          onClear: () => {},
          classes,
        }),
      );
      const query = container.querySelector("input");
      expect(query?.matches(selector), part).toBe(true);
      unmount();
    }
  });

  it("is drawn at full opacity", () => {
    expect(rule).toMatch(/opacity:\s*1;/);
  });

  it("keeps 4.5:1 on the field with the default theme", () => {
    const [, text, share, ground] =
      rule?.match(
        /color-mix\(\s*in srgb,\s*var\([^,]+,\s*(#[0-9a-f]{3,6})\)\s*(\d+)%,\s*var\([^,]+,\s*(#[0-9a-f]{3,6})\)/,
      ) ?? [];
    const rgb = (hex: string) =>
      hex.length === 4
        ? [1, 2, 3].map((i) => parseInt(hex[i] + hex[i], 16))
        : [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const luminance = (channels: number[]) =>
      channels
        .map((c) => c / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const p = Number(share) / 100;
    const mixed = rgb(text).map((c, i) => c * p + rgb(ground)[i] * (1 - p));
    const ratio = (luminance(rgb(ground)) + 0.05) / (luminance(mixed) + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});
