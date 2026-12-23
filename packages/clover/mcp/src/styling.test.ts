import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ratio as docsRatio, rgb } from "docs/lib/accent-contrast";
import {
  DARK_FILL,
  DARK_PALETTE,
  GROUNDS,
  LIGHT_PALETTE,
  MOST_FONT,
  RING,
  WORDS,
  askedHolds,
  fontHolds,
  groundHolds,
  isLooks,
  ratio,
  said,
  stylingHolds,
} from "./styling";

const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

/** Every stylesheet of Clover's, as one text: what its colors fall back to is in them. */
const cloverStyles = () => {
  const root = fileURLToPath(new URL("../../src", import.meta.url));
  return (readdirSync(root, { recursive: true }) as string[])
    .filter((file) => file.endsWith(".css"))
    .map((file) => readFileSync(`${root}/${file}`, "utf8"))
    .join("\n");
};

/** `color-mix(in srgb, a p, b)`, as the docs' contrast guide mixes a placeholder. */
const srgbMix = (a: number[], p: number, b: number[]) =>
  a.map((c, i) => c * p + b[i] * (1 - p));

/** A color as six hex digits, in lowercase, however a stylesheet wrote it. */
const six = (hex: string) => {
  const digits = hex.slice(1).toLowerCase();
  return `#${digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits}`;
};

describe("the colors a look is held against", () => {
  it("has the dark palette as the page's stylesheet has it", () => {
    const css = read("../viewer/src/viewer.css");
    const rule = /:root\[data-theme="dark"\]\s*\{([^}]+)\}/.exec(css)![1];
    const declared = Object.fromEntries(
      [...rule.matchAll(/--clover-color-([a-z-]+):\s*(#[0-9a-f]+)/g)].map(
        ([, name, value]) => [name, value],
      ),
    );
    expect(declared).toEqual(DARK_PALETTE);
    // And its ground and its text are the palette's own.
    expect(rule).toContain(`background: ${DARK_PALETTE.secondary}`);
    expect(rule).toContain(`color: ${DARK_PALETTE.primary}`);
  });

  it("has the dark palette's controls as the light one has them, and its fill as the stylesheet does", () => {
    // Mat, 2026-12-17: "the buttons even in dark mode should be dark with light text."
    expect(DARK_PALETTE.control).toBe(LIGHT_PALETTE.control);
    expect(DARK_PALETTE["control-glyph"]).toBe(LIGHT_PALETTE["control-glyph"]);
    expect(GROUNDS.dark.glyph).toBe(LIGHT_PALETTE["control-glyph"]);
    // Under the pointer, Clover's own blue, but in the higher-contrast mode, whose fill
    // is the controls' own (`styles/contrast.css`).
    expect(DARK_FILL).toBe(LIGHT_PALETTE.accent);
    const css = read("../viewer/src/viewer.css");
    const rule =
      /:root\[data-theme="dark"\]:not\(\[data-high-contrast\]\)\s*\{([^}]+)\}/.exec(
        css,
      )![1];
    expect(rule.trim()).toBe(`--clover-accent-fill: ${DARK_FILL};`);
  });

  it("holds each palette, as the page wears it, to every row of the docs' contrast guide", () => {
    // `docs/components/ContrastGuide.tsx`, `PAIRS`: each row that asks for a ratio, the
    // fill under a control's glyph read as the page's, the dark palette's own.
    for (const [palette, fill] of [
      [LIGHT_PALETTE, LIGHT_PALETTE.accent],
      [DARK_PALETTE, DARK_FILL],
    ] as const) {
      const hex = (color: number[]) =>
        `#${color
          .map((c) =>
            Math.round(c * 255)
              .toString(16)
              .padStart(2, "0"),
          )
          .join("")}`;
      const into = (color: string, share: number) =>
        hex(srgbMix(rgb(color), share, rgb(palette.secondary)));
      const placeholder = into(palette.primary, 0.65);
      const chosen = into(palette.accent, 0.08);
      const rows: [name: string, fg: string, bg: string, needs: number][] = [
        ["Text", palette.primary, palette.secondary, 4.5],
        ["Quieter text", palette["primary-muted"], palette.secondary, 4.5],
        [
          "Text under the pointer",
          palette.primary,
          palette["secondary-muted"],
          4.5,
        ],
        [
          "Text under the pointer",
          palette["primary-muted"],
          palette["secondary-muted"],
          4.5,
        ],
        ["Text on a chosen row", palette.primary, chosen, 4.5],
        ["Text on a chosen row", palette["primary-muted"], chosen, 4.5],
        ["Words found", palette.primary, into(palette.accent, 0.36), 4.5],
        [
          "Quieter text in a popover",
          palette["secondary-alt"],
          palette.primary,
          4.5,
        ],
        ["Placeholder", placeholder, palette.secondary, 4.5],
        ["Accent text", palette["accent-text"], palette.secondary, 4.5],
        [
          "Accent text under the pointer",
          palette["accent-text"],
          palette["secondary-muted"],
          4.5,
        ],
        ["Rings", palette.accent, palette.secondary, 3],
        ["Control glyphs", palette["control-glyph"], palette.control, 4.5],
        ["Glyphs on the accent", palette["control-glyph"], fill, 4.5],
        ["Over a picture", palette.primary, palette.secondary, 9],
        ["A point at rest", palette.control, palette["control-glyph"], 3],
      ];
      for (const [name, fg, bg, needs] of rows)
        expect(
          ratio(fg, bg),
          `${palette.secondary} ${name}`,
        ).toBeGreaterThanOrEqual(needs);
    }
    // The dark palette's accent rings and marks: it would carry the glyphs at 2.67:1.
    expect(ratio(GROUNDS.dark.glyph, DARK_PALETTE.accent)).toBeLessThan(WORDS);
  });

  it("has the light ones as Clover's stylesheets fall back to them", () => {
    const css = cloverStyles();
    const fallbacks = (token: string) => [
      ...new Set(
        [
          ...css.matchAll(
            new RegExp(`--clover-color-${token}, (#[0-9a-fA-F]{3,6})\\b`, "g"),
          ),
        ].map(([, value]) => six(value)),
      ),
    ];
    // Text in the accent falls back to the accent itself, by way of its own property.
    for (const [name, color] of Object.entries(LIGHT_PALETTE))
      if (name !== "accent-text")
        expect(fallbacks(name), name).toEqual([color]);
    expect(LIGHT_PALETTE["accent-text"]).toBe(LIGHT_PALETTE.accent);
    expect(GROUNDS.light).toEqual({
      ground: LIGHT_PALETTE.secondary,
      hover: LIGHT_PALETTE["secondary-muted"],
      glyph: LIGHT_PALETTE["control-glyph"],
    });
  });

  it("works out a ratio as the docs' contrast guide does", () => {
    for (const [a, b] of [
      ["#ffffff", "#000000"],
      ["#0065c3", "#ffffff"],
      ["#71a1dd", "#111113"],
      ["#e6e8eb", "#4e2a84"],
      ["#767676", "#ffffff"],
    ]) {
      expect(ratio(a, b)).toBeCloseTo(docsRatio(rgb(a), rgb(b)), 10);
      expect(ratio(b, a)).toBe(ratio(a, b));
    }
    expect(ratio("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });

  it("says a ratio without rounding it up", () => {
    expect(said(4.499)).toBe("4.49:1");
    expect(said(3)).toBe("3:1");
    expect(said(2.999)).toBe("2.99:1");
  });

  it("holds each palette's own accent to what it asks of one given", () => {
    for (const look of [
      { accent: "#0065c3", accentText: "#0065c3" },
      {
        theme: "dark",
        accent: DARK_PALETTE.accent,
        accentText: DARK_PALETTE["accent-text"],
        accentFill: DARK_FILL,
      },
    ])
      expect(stylingHolds(look)).toEqual(look);
    // The dark palette's accent fills no control by itself.
    expect(
      stylingHolds({
        theme: "dark",
        accent: DARK_PALETTE.accent,
        accentText: DARK_PALETTE["accent-text"],
      }),
    ).toBeNull();
  });
});

describe("a look the page may wear", () => {
  it("is each thing a conversation may ask for, or none", () => {
    expect(stylingHolds({})).toEqual({});
    expect(stylingHolds({ theme: "dark" })).toEqual({ theme: "dark" });
    expect(stylingHolds({ theme: "light" })).toEqual({ theme: "light" });
    expect(stylingHolds({ font: "Georgia, serif" })).toEqual({
      font: "Georgia, serif",
    });
    const whole = {
      theme: "dark",
      accent: "#ab9fcb",
      accentText: "#ab9fcb",
      accentFill: "#4e2a84",
      font: '"Helvetica Neue", Arial, sans-serif',
    };
    expect(stylingHolds(whole)).toEqual(whole);
  });

  it("is nothing that is not a look", () => {
    for (const given of [
      undefined,
      null,
      "dark",
      ["dark"],
      { theme: "sepia" },
      { theme: "dark", ground: "#000000" },
      { accent: "#4E2A84" },
      { accent: "#4e2" },
      { accent: "purple" },
      { accent: "#4e2a84", accentText: "rgb(0 0 0)" },
      { accentText: "#4e2a84" },
      { highContrast: true },
      { accent: "#4e2a84", highContrast: "yes" },
      // A fill of its own is a dark look's, with an accent, and no mode's.
      { accent: "#4e2a84", accentFill: "#4e2a84" },
      { theme: "light", accent: "#4e2a84", accentFill: "#4e2a84" },
      { theme: "dark", accentFill: "#4e2a84" },
      {
        theme: "dark",
        accent: "#ab9fcb",
        accentFill: "#4e2a84",
        highContrast: true,
      },
      {
        theme: "dark",
        accent: "#ab9fcb",
        accentText: "#ab9fcb",
        accentFill: "purple",
      },
      { font: "url(https://example.org/font.woff2)" },
    ])
      expect(stylingHolds(given), JSON.stringify(given)).toBeNull();
  });

  it("holds an accent to 3:1 as a ring, whatever the mode", () => {
    // A yellow on white: 1.3:1.
    expect(ratio("#ffdd00", GROUNDS.light.ground)).toBeLessThan(RING);
    expect(stylingHolds({ accent: "#ffdd00" })).toBeNull();
    expect(stylingHolds({ accent: "#ffdd00", highContrast: true })).toBeNull();
    // And a dark purple on the dark ground.
    expect(ratio("#4e2a84", GROUNDS.dark.ground)).toBeLessThan(RING);
    expect(stylingHolds({ theme: "dark", accent: "#4e2a84" })).toBeNull();
  });

  it("holds an accent that fills a control to 4.5:1 under its glyph, or to ringing it", () => {
    // An orange that rings on white, and cannot carry white.
    const orange = "#d96a00";
    expect(ratio(orange, GROUNDS.light.ground)).toBeGreaterThanOrEqual(RING);
    expect(ratio(GROUNDS.light.glyph, orange)).toBeLessThan(WORDS);
    expect(stylingHolds({ accent: orange, accentText: "#1a1d1e" })).toBeNull();
    expect(stylingHolds({ accent: orange, highContrast: true })).toEqual({
      accent: orange,
      highContrast: true,
    });
  });

  it("holds a dark look's fill to 4.5:1 under the controls' white glyphs, or to the mode", () => {
    // A lilac that reads on the dark ground, and cannot carry white: 2.2:1.
    const lilac = "#b9a5e0";
    expect(ratio(lilac, GROUNDS.dark.hover)).toBeGreaterThanOrEqual(WORDS);
    expect(ratio(GROUNDS.dark.glyph, lilac)).toBeLessThan(WORDS);
    const dark = { theme: "dark", accent: lilac, accentText: lilac } as const;
    expect(stylingHolds(dark)).toBeNull();
    expect(stylingHolds({ ...dark, accentFill: lilac })).toBeNull();
    expect(stylingHolds({ ...dark, highContrast: true })).toEqual({
      ...dark,
      highContrast: true,
    });
    // Filled with the purple it was worked out from, at 10.56:1.
    expect(stylingHolds({ ...dark, accentFill: "#4e2a84" })).toEqual({
      ...dark,
      accentFill: "#4e2a84",
    });
  });

  it("holds the text in an accent to 4.5:1, on the ground and on a row pointed at", () => {
    // A blue that carries white, and falls under 4.5:1 on a row under the pointer.
    const blue = "#0f62fe";
    expect(ratio(blue, GROUNDS.light.ground)).toBeGreaterThanOrEqual(WORDS);
    expect(ratio(blue, GROUNDS.light.hover)).toBeLessThan(WORDS);
    expect(stylingHolds({ accent: blue })).toBeNull();
    expect(stylingHolds({ accent: blue, accentText: blue })).toBeNull();
    expect(stylingHolds({ accent: blue, accentText: "#0a48c0" })).toEqual({
      accent: blue,
      accentText: "#0a48c0",
    });
    // In the higher-contrast mode such text takes the text's color, unless one is given.
    expect(stylingHolds({ accent: blue, highContrast: true })).not.toBeNull();
    expect(
      stylingHolds({ accent: blue, accentText: blue, highContrast: true }),
    ).toBeNull();
  });
});

describe("a look for each palette", () => {
  const light = { theme: "light", accent: "#4e2a84", accentText: "#4e2a84" };
  const dark = {
    theme: "dark",
    accent: "#ab9fcb",
    accentText: "#ab9fcb",
    accentFill: "#4e2a84",
  };

  it("holds where each half holds in its own palette", () => {
    const looks = askedHolds({ light, dark });
    expect(looks).toEqual({ light, dark });
    expect(isLooks(looks!)).toBe(true);
    // A light half may keep Clover's own accent.
    expect(askedHolds({ light: { theme: "light" }, dark })).toEqual({
      light: { theme: "light" },
      dark,
    });
    // One look is held as one.
    expect(askedHolds(dark)).toEqual(dark);
    expect(isLooks(askedHolds(dark)!)).toBe(false);
  });

  it("is nothing where a half is missing, not its palette's, or does not hold", () => {
    for (const given of [
      { light },
      { dark },
      { light: dark, dark: light },
      { light: { accent: "#4e2a84" }, dark },
      { light, dark: { theme: "dark", accent: "#4e2a84" } },
      { light, dark, theme: "dark" },
      { light: null, dark },
    ])
      expect(askedHolds(given), JSON.stringify(given)).toBeNull();
  });
});

describe("a host's ground", () => {
  it("stands in for Clover's where its colors keep their contrast on it", () => {
    // Claude's dark ground as measured on 2026-12-11, and Clover's own grounds.
    expect(groundHolds("#191919", "dark")).toBe(true);
    expect(groundHolds(DARK_PALETTE.secondary, "dark")).toBe(true);
    expect(groundHolds(LIGHT_PALETTE.secondary, "light")).toBe(true);
    expect(groundHolds("#faf9f5", "light")).toBe(true);
  });

  it("does not where any of them would fall short", () => {
    // Text in Clover's blue needs a gray as light as #e4e4e4, and the dark palette's
    // one as dark as #363636.
    expect(groundHolds("#e4e4e4", "light")).toBe(true);
    expect(groundHolds("#e3e3e3", "light")).toBe(false);
    expect(groundHolds("#767676", "light")).toBe(false);
    expect(groundHolds("#363636", "dark")).toBe(true);
    expect(groundHolds("#373737", "dark")).toBe(false);
    // A palette worn on the other's ground.
    expect(groundHolds("#ffffff", "dark")).toBe(false);
    expect(groundHolds("#191919", "light")).toBe(false);
    // What is not six hex digits.
    expect(groundHolds("#fff", "light")).toBe(false);
    expect(groundHolds("white", "light")).toBe(false);
  });

  it("holds an accent asked for to it, as it holds Clover's", () => {
    const purple = { theme: "light", accent: "#4e2a84", accentText: "#4e2a84" };
    expect(groundHolds("#faf9f5", "light", purple as never)).toBe(true);
    // An orange that rings Clover's white at 3:1 does not ring a light gray.
    const orange = { accent: "#d96a00", highContrast: true } as const;
    expect(groundHolds(LIGHT_PALETTE.secondary, "light", orange)).toBe(true);
    expect(groundHolds("#e8e8e8", "light", orange)).toBe(false);
    // In the higher-contrast mode text in the accent is the text's color.
    expect(groundHolds("#e8e8e8", "light")).toBe(true);
  });
});

describe("a font", () => {
  it("is families, as CSS lists them", () => {
    for (const font of [
      "Georgia, serif",
      "system-ui",
      "ui-serif, Georgia, serif",
      '"Helvetica Neue", Arial, sans-serif',
      "'Source Sans 3', sans-serif",
      "Times New Roman",
      "游ゴシック, sans-serif",
    ])
      expect(fontHolds(font), font).toBe(true);
  });

  it("is nothing that could be more than a family", () => {
    for (const font of [
      "",
      " ",
      "Georgia,",
      "url(https://example.org/font.woff2)",
      "Georgia; color: red",
      "Georgia } body { display: none",
      "var(--font-sans)",
      'Georgia", serif',
      "Georgia\\, serif",
      "3D, serif",
      "inherit",
      "Georgia, unset",
      "a".repeat(MOST_FONT + 1),
      42,
      null,
    ])
      expect(fontHolds(font), String(font)).toBe(false);
  });
});
