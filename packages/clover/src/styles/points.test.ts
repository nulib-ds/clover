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
    "var(--clover-color-accent, #0065c3)",
  ],
  [
    "the seek bar's point",
    "components/Canvas/media/Transport.css",
    "clover-canvas-transport-mark-point",
    // The bar's, which shows on its dark (`ui/Rail.test.ts`).
    "var(--clover-transport-accent)",
  ],
] as const;

describe.each(POINTS)("%s", (_, path, name, accent) => {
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
      body.replace(/\s+/g, " ").includes(`background-color: ${accent};`),
    );
    expect(active.length).toBeGreaterThan(0);
    for (const { body } of active) {
      // Its ring is its border, which the rule at rest gives it.
      expect(body).not.toMatch(/border(?:-color)?:/);
      expect(body.replace(/\s+/g, " ")).toContain(
        `box-shadow: 0 0 0 2px ${accent}, 0 0 0 3px var(--clover-color-control, #1a1d1e);`,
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

/*
 * An annotation's words over the Canvas take the same two colors, as the buttons around
 * them do (DESIGN.md §7; Mat, 2026-12-30). On `primary` and `secondary` they were light
 * over dark buttons on a dark page.
 */
describe("an annotation's words over the Canvas", () => {
  const FILL =
    /(?:^|\s)background-color:\s*var\(--clover-color-control, #1a1d1e\);/;
  const GLYPH = /(?:^|\s)color:\s*var\(--clover-color-control-glyph, #fff\);/;

  it("are on the controls' fill, in their glyph color, at a hotspot", () => {
    const tip = rules("components/Canvas/Annotations.css").find(
      ({ selector }) =>
        selector === ":is(label, a).clover-canvas-annotation > span.clover-tip",
    )!;
    expect(tip.body).toMatch(FILL);
    expect(tip.body).toMatch(GLYPH);
  });

  it("are so at a mark on the seek bar too, its time, its words and its steps", () => {
    const own = rules("components/Canvas/media/Transport.css").filter(
      ({ selector }) => selector.includes(".clover-canvas-transport-mark-tip"),
    );
    const tip = own.find(
      ({ selector }) =>
        selector ===
        ".clover-canvas-transport-mark-group > .clover-tip.clover-canvas-transport-mark-tip",
    )!;
    const lead = own.find(({ selector }) =>
      selector.endsWith(" .clover-tip-lead"),
    )!;
    expect(tip.body).toMatch(FILL);
    expect(tip.body).toMatch(GLYPH);
    expect(tip.body).toMatch(
      /--clover-color-primary-muted:\s*var\(--clover-color-control-glyph, #fff\);/,
    );
    expect(lead.body).toMatch(/(?:^|\s)color:\s*inherit;/);
    for (const { body } of own) {
      expect(body).not.toMatch(
        /var\(--clover-color-(primary|secondary)(-alt)?,/,
      );
      // Never a tone between the two: a page may set them 4.5:1 apart and no more.
      expect(body).not.toMatch(/color-mix\(/);
    }
  });
});
