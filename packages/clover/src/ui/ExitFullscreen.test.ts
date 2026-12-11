import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/*
 * Full screen's stand-in (`fillWindow`, `lib/fullscreen.ts`) is the window's size,
 * whatever sized or placed it on the page: a browser's own rules for `:fullscreen` are
 * all `!important`, and so are the stand-in's (`ACCESSIBILITY.md`, N63). Until
 * 2026-12-10 they were not, and it had no least sizes of its own: the Default template's
 * least height held in a window shorter than it, the Viewer 574px tall in one 390px tall
 * with nothing to scroll (WCAG 1.4.10, 2.4.7, 2.4.11), and a Canvas by itself, whose
 * figure sets its place inline, never left its box. The sheet is read as written;
 * `e2e/specs/fill-screen.spec.ts` holds each thing that fills to the window in browsers.
 */
const SELECTOR =
  ".clover-root[data-fill-screen], .clover-canvas[data-fill-screen]";

/** The stand-in's own rule: its declarations, in the order written. */
const declarations = (() => {
  const sheet = readFileSync(
    resolve(__dirname, "ExitFullscreen.css"),
    "utf8",
  ).replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(
    ([, selector]) => selector.trim().replace(/\s+/g, " ") === SELECTOR,
  );
  if (!rule) throw new Error(`ExitFullscreen.css has no rule for ${SELECTOR}`);
  return rule[2]
    .split(";")
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .map((declaration) => {
      const colon = declaration.indexOf(":");
      const value = declaration.slice(colon + 1).trim();
      return {
        property: declaration.slice(0, colon).trim(),
        value: value.replace(/\s*!important$/, ""),
        important: /!important$/.test(value),
      };
    });
})();

const valuesOf = (property: string) =>
  declarations
    .filter((declaration) => declaration.property === property)
    .map(({ value }) => value);

describe("a root filling the window in place of full screen", () => {
  it("outweighs whatever sizes or places it on the page, as a browser's rules for :fullscreen do", () => {
    expect(
      declarations
        .filter(({ important }) => !important)
        .map(({ property }) => property),
    ).toEqual([]);
  });

  // The Fullscreen specification's own sheet for `:fullscreen`, its geometry.
  it.each([
    ["position", "fixed"],
    ["inset", "0"],
    ["margin", "0"],
    ["box-sizing", "border-box"],
    ["width", "100%"],
    ["min-width", "0"],
    ["max-width", "none"],
    ["min-height", "0"],
    ["max-height", "none"],
  ])("sets %s to %s", (property, value) => {
    expect(valuesOf(property)).toEqual([value]);
  });

  it("is as tall as the window, by dvh where a browser has it", () => {
    expect(valuesOf("height")).toEqual(["100vh", "100dvh"]);
  });

  it("lies over everything else on the page", () => {
    expect(valuesOf("z-index")).toEqual(["2147483647"]);
  });
});
