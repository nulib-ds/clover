import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/*
 * A point at rest is filled as an inactive control is, and takes its colors from the
 * controls alone, as a control does (DESIGN.md §3; `ACCESSIBILITY.md`, N62): its dot and
 * its edge the controls' fill, its ring their glyph color, never `primary` or
 * `secondary`, which a page swaps for its dark mode. Until 2026-12-08 its ring was
 * `secondary` and its edge `primary`, so on a dark page that keeps the controls' dark
 * fill, as the docs' own does, the dot was lost in its ring: 1.11:1, where the docs'
 * contrast guide asks 3:1 (WCAG 1.4.11). The sheets are read as written; the map's
 * point, which MapLibre paints, is held by `Map.test.tsx`.
 */
const SRC = resolve(__dirname, "..");

/** Each rule as written: its selector and its declarations (innermost blocks). */
const rules = (path: string) =>
  [
    ...readFileSync(resolve(SRC, path), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .matchAll(/([^{}]+)\{([^{}]*)\}/g),
  ].map(([, selector, body]) => ({
    selector: selector.trim().replace(/\s+/g, " "),
    body,
  }));

const POINTS = [
  [
    "an image's point",
    "components/Canvas/Annotations.css",
    "clover-canvas-annotation-point",
  ],
  [
    "the seek bar's point",
    "components/Canvas/media/Transport.css",
    "clover-canvas-transport-mark-point",
  ],
] as const;

describe.each(POINTS)("%s", (_, path, name) => {
  const own = rules(path).filter(({ selector }) =>
    selector.includes(`.${name}`),
  );

  it("is the controls' fill at rest, in a ring of their glyph color and an edge of the fill", () => {
    const rest = own.find(({ selector }) => selector === `.${name}`)!;
    expect(rest.body).toMatch(
      /border:\s*2px solid var\(--clover-color-control-glyph, #fff\);/,
    );
    expect(rest.body).toMatch(
      /background-color:\s*var\(--clover-color-control, #1a1d1e\);/,
    );
    expect(rest.body).toMatch(
      /box-shadow:\s*0 0 0 1px var\(--clover-color-control, #1a1d1e\);/,
    );
  });

  it("keeps that ring and edge while it is active, around the accent", () => {
    const active = own.filter(({ body }) =>
      /background-color:\s*var\(--clover-color-accent, #0065c3\);/.test(body),
    );
    expect(active.length).toBeGreaterThan(0);
    for (const { body } of active) {
      // Its ring is its border, which the rule at rest gives it.
      expect(body).not.toMatch(/border(?:-color)?:/);
      expect(body.replace(/\s+/g, " ")).toMatch(
        /box-shadow: 0 0 0 2px var\(--clover-color-accent, #0065c3\), 0 0 0 3px var\(--clover-color-control, #1a1d1e\);/,
      );
    }
  });

  it("reads none of a page's text or ground colors, which its dark mode swaps", () => {
    expect(own.length).toBeGreaterThan(1);
    expect(
      own
        .filter(({ body }) => /--clover-color-(?:primary|secondary)/.test(body))
        .map(({ selector }) => selector),
    ).toEqual([]);
  });
});
