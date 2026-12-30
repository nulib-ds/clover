import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/*
 * A lone recording of sound's player keeps a pair of colors of its own, light on dark,
 * whatever a page's color tokens are (`Player.css`; `ACCESSIBILITY.md`, N61). Until
 * 2026-12-08 the pair was the round controls' glyph and fill, so a page whose dark mode
 * gives the controls a light fill and dark glyphs, which passes every row of the docs'
 * contrast guide, had a light ground and dark words over its artwork's colors: 1.01:1
 * for its title over a dark artwork, 1.58:1 for its seek bar's rail, 1.04:1 for its
 * Captions menu's words. The sheets are read as written, and the lightest the ground
 * can be is worked out from them.
 */
const SRC = resolve(__dirname, "../../..");

const uncommented = (path: string) =>
  readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const PLAYER = uncommented(resolve(__dirname, "Player.css"));
/** The bar, and the rail its sliders run along. */
const TRANSPORT = [
  resolve(__dirname, "Transport.css"),
  resolve(SRC, "ui/Rail.css"),
]
  .map(uncommented)
  .join("\n");

function stylesheets(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return stylesheets(path);
    return name.endsWith(".css") ? [path] : [];
  });
}

/** What a sheet declares a custom property as, each time it does. */
const declared = (css: string, property: string) =>
  [...css.matchAll(new RegExp(`${property}:\\s*([^;]+);`, "g"))].map(
    ([, value]) => value.replace(/\s+/g, " ").trim(),
  );

type Color = [red: number, green: number, blue: number];

/** `#fff` and `#1a1d1e` alike. */
function color(literal: string): Color {
  const digits = literal.slice(1);
  const pairs =
    digits.length === 3
      ? [...digits].map((digit) => digit + digit)
      : (digits.match(/../g) ?? []);
  return pairs.slice(0, 3).map((pair) => parseInt(pair, 16)) as Color;
}

/** `share` of `top` over or into `under`, as `color-mix(in srgb, …)` and an alpha do. */
const blend = (top: Color, share: number, under: Color) =>
  top.map((value, i) => value * share + under[i] * (1 - share)) as Color;

/** WCAG's relative luminance. */
function luminance(rgb: Color) {
  const [red, green, blue] = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG's contrast ratio. */
function ratio(a: Color, b: Color) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

/** The one literal a declaration falls back to. */
const fallback = (value: string) => color(/#[0-9a-f]{3,8}\b/i.exec(value)![0]);

/** A percentage a declaration gives right after `before`. */
const share = (value: string, before: string) =>
  Number(
    new RegExp(`${before.replace(/[()]/g, "\\$&")}\\s*([\\d.]+)%`, "i").exec(
      value,
    )![1],
  ) / 100;

const WHITE: Color = [255, 255, 255];

/** The player's words, as it reads them wherever it uses them, and as the transport does. */
const LIGHT = "var(--clover-player-text, #fff)";

describe("a recording of sound's player", () => {
  const [dark] = declared(PLAYER, "--clover-player-dark");

  it("takes its words and its dark from properties of its own, never a color token", () => {
    const reads = PLAYER.match(/var\(\s*--clover-player-text[^)]*\)/g) ?? [];
    expect(reads.length).toBeGreaterThan(0);
    expect([...new Set(reads)]).toEqual([LIGHT]);
    expect(TRANSPORT).toContain(LIGHT);
    expect(dark).toBe("var(--clover-player-surface, #1a1d1e)");
    // The round controls' colors are a page's to swap for its dark mode.
    expect(PLAYER).not.toMatch(/--clover-color-control/);
  });

  it("declares neither, so a page's value reaches the player and its transport alike", () => {
    // But for a PDF's seek bar, which holds neither: its rail is in the bar's own colors.
    const own = (css: string) =>
      css.replace(/\.clover-pdf-seek \{[^}]*\}/g, "");
    const declaring = stylesheets(SRC).filter((path) =>
      /--clover-player-(?:text|surface)\s*:/.test(own(uncommented(path))),
    );
    expect(declaring.map((path) => relative(SRC, path))).toEqual([]);
  });

  it("keeps its ground dark enough for its words and its seek bar, whatever the picture", () => {
    // Over the artwork's colors, a multiply by this gray: no pixel comes out lighter.
    const [depth] = declared(PLAYER, "--clover-player-depth");
    expect(depth).toContain(LIGHT);
    const cap = blend(
      fallback(dark),
      share(depth, "var(--clover-player-dark)"),
      fallback(LIGHT),
    );
    expect(ratio(fallback(LIGHT), cap)).toBeGreaterThanOrEqual(4.5);

    // What a recording is part of, under its title.
    const [muted] = declared(PLAYER, "--clover-player-muted");
    const second = blend(fallback(LIGHT), share(muted, LIGHT), cap);
    expect(ratio(second, cap)).toBeGreaterThanOrEqual(4.5);

    // The seek bar's rail where nothing has played, the transport's (WCAG 1.4.11).
    const [, alpha] =
      /var\(\s*--clover-player-track,\s*rgb\(255 255 255 \/ ([\d.]+)%\)/.exec(
        TRANSPORT,
      )!;
    const rail = blend(WHITE, Number(alpha) / 100, cap);
    expect(ratio(rail, cap)).toBeGreaterThanOrEqual(3);
  });

  it("keeps it dark enough with no artwork, whatever the accent", () => {
    // The accent mixed into the player's dark: at its lightest, a white accent.
    const [mixed] = declared(PLAYER, "--clover-player-tint");
    const ground = blend(
      WHITE,
      share(mixed, "var(--clover-color-accent, #0065c3)"),
      fallback(dark),
    );
    expect(ratio(fallback(LIGHT), ground)).toBeGreaterThanOrEqual(4.5);
    const [muted] = declared(PLAYER, "--clover-player-muted");
    const second = blend(fallback(LIGHT), share(muted, LIGHT), ground);
    expect(ratio(second, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps its dark under both, for a browser that can't mix them", () => {
    // The ground, and what multiplies an artwork's colors: neither's own color is mixed.
    for (const rule of [
      ".clover-canvas-player-ground",
      ".clover-canvas-player-ground[data-art]::after",
    ])
      expect(
        PLAYER.split("}").find((each) => each.includes(`${rule} {`)),
      ).toMatch(/background-color:\s*var\(--clover-player-dark\);/);
  });
});
