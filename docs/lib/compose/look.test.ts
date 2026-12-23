import { describe, expect, it } from "vitest";

import { BLACK, WHITE, mix, rgb } from "docs/lib/accent-contrast";

import {
  DARK_FILL,
  DARK_PALETTE,
  GROUNDS,
  LIGHT_PALETTE,
  RING,
  WORDS,
  askedHolds,
  isLooks,
  ratio,
  stylingHolds,
} from "../../../packages/clover/mcp/src/styling";
import type { Styling } from "../../../packages/clover/mcp/src/wire";
import { STYLING_SCHEMA } from "./layout";
import { STYLING_TAKES, cssOf, ofPage, pageLook, restyle } from "./look";

/** What `styling` resolves to, with what was said to be wrong with it. */
const asked = (styling: unknown) => {
  const wrong: [at: string, says: string][] = [];
  const restyled = restyle(styling, (at, says) => wrong.push([at, says]));
  return { ...restyled, wrong };
};

const hexOf = (color: number[]) =>
  `#${color
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

describe("a look that was asked for", () => {
  it("is none where nothing of one was", () => {
    expect(asked({})).toEqual({ notes: [], onPage: [], wrong: [] });
  });

  it("quotes a font's name that CSS reads only in quotation marks", () => {
    const { styling, notes, wrong } = asked({
      font: "Source Serif 4, Georgia, serif",
      titleFont: "'Source Sans 3'",
    });
    expect(wrong).toEqual([]);
    expect(styling).toEqual({
      font: '"Source Serif 4", Georgia, serif',
      titleFont: "'Source Sans 3'",
    });
    // Each is an open font, which loads: nothing to say of it.
    expect(notes).toEqual([]);
    // And quotation marks let nothing else in.
    expect(asked({ font: "url(4)" }).wrong.map(([at]) => at)).toEqual([
      "styling.font",
    ]);
  });

  it("says each thing wrong with one, all at once", () => {
    expect(
      asked({ glow: true, theme: "light", accent: "#ffdd00", font: "a{b}" })
        .wrong.map(([at]) => at)
        .sort(),
    ).toEqual(["styling.accent", "styling.font", "styling.glow"]);
  });

  it("is either palette, as it is, whatever the host's theme", () => {
    for (const theme of ["light", "dark"])
      expect(asked({ theme })).toEqual({
        styling: { theme },
        notes: [],
        onPage: [],
        wrong: [],
      });
  });

  it("wears an accent as it is where it holds, its text too", () => {
    const light = { theme: "light" };
    const { styling, notes, wrong } = asked({ ...light, accent: "#4E2A84" });
    expect(wrong).toEqual([]);
    expect(styling).toEqual({
      theme: "light",
      accent: "#4e2a84",
      accentText: "#4e2a84",
    });
    expect(notes).toEqual([]);
    // Three digits are six.
    expect(asked({ ...light, accent: "#036" }).styling).toEqual({
      theme: "light",
      accent: "#003366",
      accentText: "#003366",
    });
  });

  it("gives the text in an accent a darker step where the color would not read as words", () => {
    const blue = "#0f62fe";
    const { styling, notes, wrong } = asked({ theme: "light", accent: blue });
    expect(wrong).toEqual([]);
    // The site's own text step for an accent: 82% of it, the rest black.
    const step = hexOf(mix(rgb(blue), 0.82, BLACK));
    expect(styling).toEqual({ theme: "light", accent: blue, accentText: step });
    expect(ratio(step, GROUNDS.light.hover)).toBeGreaterThanOrEqual(WORDS);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/^On the light ground, text in the accent/);
    expect(notes[0]).toContain(step);
    expect(notes[0]).toContain("4.5:1");
  });

  it("goes to Clover's higher-contrast mode for an accent that cannot carry a white glyph", () => {
    const orange = "#d96a00";
    const { styling, notes, wrong } = asked({ theme: "light", accent: orange });
    expect(wrong).toEqual([]);
    expect(styling).toEqual({
      theme: "light",
      accent: orange,
      highContrast: true,
    });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("higher-contrast mode");
    expect(notes[0]).toMatch(/^#d96a00 is \d\.\d+:1 under/);
  });

  it("refuses an accent that cannot ring at 3:1 on the light palette, with one that holds", () => {
    const { styling, notes, wrong } = asked({
      theme: "light",
      accent: "#ffdd00",
    });
    expect(styling).toBeUndefined();
    expect(notes).toEqual([]);
    expect(wrong).toHaveLength(1);
    const [at, says] = wrong[0];
    expect(at).toBe("styling.accent");
    expect(says).toMatch(
      /^#ffdd00 is 1\.\d+:1 against Clover's light ground, #ffffff/,
    );
    expect(says).toContain("WCAG 1.4.11");
    const [, offered] = /give a darker one, as (#[0-9a-f]{6})\.$/.exec(says)!;
    // What it offers holds, as it is.
    const again = asked({ theme: "light", accent: offered });
    expect(again.wrong).toEqual([]);
    expect(again.styling).toEqual({
      theme: "light",
      accent: offered,
      accentText: offered,
    });
  });

  it("wears an accent asked for with no theme in the host's, as each palette wears it", () => {
    const purple = "#4e2a84";
    const { styling, notes, wrong } = asked({
      accent: purple,
      font: "Georgia, serif",
    });
    expect(wrong).toEqual([]);
    // Light, as it is; dark, a lighter step of it (below), filling a control with the
    // color itself; the font in both.
    const step = hexOf(mix(rgb(purple), 0.44, WHITE));
    expect(styling).toEqual({
      light: {
        theme: "light",
        accent: purple,
        accentText: purple,
        font: "Georgia, serif",
      },
      dark: {
        theme: "dark",
        accent: step,
        accentText: step,
        accentFill: purple,
        font: "Georgia, serif",
      },
    });
    expect(askedHolds(styling)).toEqual(styling);
    expect(notes[0]).toBe(
      "With no `theme`, a conversation's view is light or dark as the app is, and a page on the web is light.",
    );
    expect(notes[1]).toMatch(
      /^In a dark view the accent is #[0-9a-f]{6}, a lighter step of/,
    );
    expect(notes[2]).toMatch(/^Georgia shows where a person's computer/);
    expect(notes).toHaveLength(3);
  });

  it("says of a page alone what is so there, where no host's theme is worn", () => {
    // A model asked an export for this look, and could not tell whether what it was told
    // of a dark ground was so of the files (2026-12-22).
    const { onPage } = asked({ accent: "#4e2a84", font: "Georgia, serif" });
    expect(onPage).toEqual([
      expect.stringMatching(/^Georgia shows where a person's computer/),
    ]);
    // A theme or a ground asked for is the page's too.
    for (const look of [
      { theme: "dark", accent: "#4e2a84" },
      { background: "#1b2a41", accent: "#4e2a84" },
    ]) {
      const { notes, onPage } = asked(look);
      expect(onPage).toEqual(notes);
      expect(onPage.length).toBeGreaterThan(0);
    }
  });

  it("keeps Clover's own accent in a light view where one asked for cannot ring there", () => {
    const { styling, notes, wrong } = asked({ accent: "#ffdd00" });
    // Nothing is refused: a dark view wears it as it is, ringing its controls, as it
    // carries no white glyph.
    expect(wrong).toEqual([]);
    expect(styling).toEqual({
      light: { theme: "light" },
      dark: {
        theme: "dark",
        accent: "#ffdd00",
        accentText: "#ffdd00",
        highContrast: true,
      },
    });
    expect(notes[1]).toMatch(
      /^#ffdd00 is 1\.\d+:1 against Clover's light ground, #ffffff, .+ give a darker one, as #[0-9a-f]{6}\. Until then a light view shows Clover's own accent, and a dark one wears it\.$/,
    );
    expect(notes[2]).toMatch(
      /^#ffdd00 is 1\.\d+:1 under Clover's white glyphs, which need 4\.5:1, so a dark view is in Clover's higher-contrast mode/,
    );
  });

  it("wears an accent lighter on the dark ground, as Clover's own blue is there", () => {
    // Clover's blue, asked for by name, is the dark palette's own accent and fill.
    expect(asked({ theme: "dark", accent: "#0065c3" }).styling).toEqual({
      theme: "dark",
      accent: DARK_PALETTE.accent,
      accentText: DARK_PALETTE["accent-text"],
      accentFill: DARK_FILL,
    });

    const purple = "#4e2a84";
    const { styling, notes, wrong } = asked({ theme: "dark", accent: purple });
    expect(wrong).toEqual([]);
    // The site's step for a dark page, 62% of it, does not read on a row pointed at
    // there: the next does, by as much again.
    const first = hexOf(mix(rgb(purple), 0.62, WHITE));
    expect(ratio(first, GROUNDS.dark.hover)).toBeLessThan(WORDS);
    const step = hexOf(mix(rgb(purple), 0.44, WHITE));
    expect(ratio(step, GROUNDS.dark.hover)).toBeGreaterThanOrEqual(WORDS);
    // And the color itself fills a control under its white glyph, as in a light view.
    expect(ratio(GROUNDS.dark.glyph, purple)).toBeGreaterThanOrEqual(WORDS);
    expect(styling).toEqual({
      theme: "dark",
      accent: step,
      accentText: step,
      accentFill: purple,
    });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain(purple);
    expect(notes[0]).toContain(step);
  });

  it("goes to the higher-contrast mode on the dark palette for an accent that cannot carry a white glyph", () => {
    // A lilac that reads on the dark ground already is worn as it is, ringing.
    const { styling, notes, wrong } = asked({
      theme: "dark",
      accent: "#b9a5e0",
    });
    expect(wrong).toEqual([]);
    expect(styling).toEqual({
      theme: "dark",
      accent: "#b9a5e0",
      accentText: "#b9a5e0",
      highContrast: true,
    });
    expect(notes).toEqual([
      "#b9a5e0 is 2.2:1 under Clover's white glyphs, which need 4.5:1, so a dark view is in Clover's higher-contrast mode: the accent rings a control and fills none.",
    ]);
  });

  it("takes a font as families, and says where one shows", () => {
    const { styling, notes, wrong } = asked({ font: "Georgia, serif" });
    expect(wrong).toEqual([]);
    expect(styling).toEqual({ font: "Georgia, serif" });
    expect(notes).toEqual([
      "Georgia shows where a person's computer or the page has it, and the next in its list where not.",
    ]);
    // An open one is loaded, and a generic one is anywhere: nothing to say of either.
    expect(asked({ font: "EB Garamond, serif" }).notes).toEqual([]);
    expect(asked({ font: "monospace" }).notes).toEqual([]);
    // The titles' own, each said once.
    const two = asked({ font: "Akkurat, sans-serif", titleFont: "Campton" });
    expect(two.styling).toEqual({
      font: "Akkurat, sans-serif",
      titleFont: "Campton",
    });
    expect(two.notes).toEqual([
      "Akkurat and Campton show where a person's computer or the page has them, and the next in their lists where not.",
    ]);
    expect(
      asked({ font: "Akkurat, serif", titleFont: "Akkurat, serif" }).notes,
    ).toEqual([expect.stringMatching(/^Akkurat shows/)]);
  });

  it("wears a site's own background and text, with what Clover mixes from them", () => {
    const { styling, notes, wrong } = asked({
      background: "#FAF6EE",
      text: "#2b2118",
      accent: "#7a1f1f",
    });
    expect(wrong).toEqual([]);
    expect(notes).toEqual([]);
    expect(styling).toMatchObject({
      // Its ground says which theme it is.
      theme: "light",
      accent: "#7a1f1f",
      palette: { primary: "#2b2118", secondary: "#faf6ee" },
    });
    expect(askedHolds(styling)).toEqual(styling);
    const navy = asked({ background: "#0b1d33", accent: "#d4a017" });
    expect(navy.wrong).toEqual([]);
    expect(navy.styling).toMatchObject({
      theme: "dark",
      // No text was given: the dark palette's reads there.
      palette: { primary: DARK_PALETTE.primary, secondary: "#0b1d33" },
    });
    // Text alone, on Clover's ground of the theme it reads on.
    expect(asked({ text: "#22303c" }).styling).toMatchObject({
      theme: "light",
      palette: { primary: "#22303c", secondary: LIGHT_PALETTE.secondary },
    });
    expect(asked({ text: "#e8dcc4" }).styling).toMatchObject({
      theme: "dark",
      palette: { primary: "#e8dcc4", secondary: DARK_PALETTE.secondary },
    });
  });

  it("gives a text color too faint for its ground a step that reads, and says so", () => {
    const { styling, notes, wrong } = asked({
      background: "#faf6ee",
      text: "#9a8f80",
    });
    expect(wrong).toEqual([]);
    const { primary } = (styling as Styling).palette!;
    expect(primary).not.toBe("#9a8f80");
    expect(ratio(primary, "#faf6ee")).toBeGreaterThanOrEqual(WORDS);
    expect(notes).toEqual([
      expect.stringMatching(
        /^Text is #[0-9a-f]{6}, a darker step of #9a8f80: #9a8f80 is \d\.\d+:1 on #faf6ee/,
      ),
    ]);
  });

  it("puts Clover's own text in place of a color from the wrong side of its ground", () => {
    // White on yellow has no step that is still white, only a gray that barely reads.
    const { styling, notes, wrong } = asked({
      background: "#ffe600",
      text: "#ffffff",
    });
    expect(wrong).toEqual([]);
    expect((styling as Styling).palette!.primary).toBe(LIGHT_PALETTE.primary);
    expect(notes[0]).toMatch(
      /^Text is #[0-9a-f]{6}, Clover's own on a light ground: #ffffff is 1\.2\d:1 on #ffe600, and text/,
    );
    // A strong ground's own mixes stay near it: less of the text in each than on paper.
    const mixed = (styling as Styling).palette!["secondary-muted"];
    expect(ratio(mixed, "#ffe600")).toBeLessThan(1.13);
    const dark = asked({ background: "#0b1d33", text: "#000000" });
    expect((dark.styling as Styling).palette!.primary).toBe(
      DARK_PALETTE.primary,
    );
    expect(dark.notes[0]).toContain("Clover's own on a dark ground");
  });

  it("refuses a ground no text reads on in the theme asked for, and says what would do", () => {
    // White on a mid gray in a dark theme: neither it nor a row pointed at on it holds.
    const { styling, wrong } = asked({ background: "#8a8a8a", theme: "dark" });
    expect(styling).toBeUndefined();
    expect(wrong).toEqual([
      [
        "styling.background",
        "No light text keeps 4.5:1 on #8a8a8a and on a row under the pointer there (WCAG 1.4.3): give a darker background, or leave out `theme`.",
      ],
    ]);
    // With no theme it is a light look's ground, whose text is black, or nearly.
    expect(asked({ background: "#8a8a8a" }).styling).toMatchObject({
      theme: "light",
      palette: { secondary: "#8a8a8a" },
    });
  });

  it("wears the strong colors sites are built on, mixing less from each where it must", () => {
    // Harvard's crimson, Yale's blue, Tulane's green, Carolina blue, Princeton's orange.
    for (const [background, theme] of [
      ["#a51c30", "dark"],
      ["#00356b", "dark"],
      ["#006747", "dark"],
      ["#7bafd4", "light"],
      ["#e77500", "light"],
    ]) {
      const { styling, wrong } = asked({ background });
      expect(wrong, background).toEqual([]);
      expect(styling, background).toMatchObject({
        theme,
        // The text is the theme's own: what is mixed from it gives way first.
        palette: {
          primary: (theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE).primary,
          secondary: background,
        },
      });
    }
  });

  it("says what is wrong with each thing that is not one, and wears nothing", () => {
    expect(asked("dark").wrong.map(([at]) => at)).toEqual(["styling"]);
    expect(asked(["dark"]).wrong.map(([at]) => at)).toEqual(["styling"]);

    const { styling, notes, wrong } = asked({
      theme: "sepia",
      accent: "purple",
      background: "paper",
      text: "rgb(0 0 0)",
      font: "url(https://example.org/font.woff2)",
      titleFont: "inherit",
      spacing: "tight",
    });
    expect(styling).toBeUndefined();
    expect(notes).toEqual([]);
    expect(wrong.map(([at]) => at)).toEqual([
      "styling.spacing",
      "styling.theme",
      "styling.accent",
      "styling.background",
      "styling.text",
      "styling.font",
      "styling.titleFont",
    ]);
    expect(wrong[0][1]).toBe(
      "`styling` takes `theme`, `accent`, `background`, `text`, `font`, and `titleFont`, and nothing else.",
    );
    // One wrong thing is enough for nothing to be worn.
    expect(asked({ theme: "dark", accent: "purple" }).styling).toBeUndefined();
  });

  it("holds, as the app holds it, for any accent on either palette, or none named", () => {
    const levels = ["00", "33", "66", "99", "cc", "ff"];
    for (const r of levels)
      for (const g of levels)
        for (const b of levels) {
          const accent = `#${r}${g}${b}`;
          for (const theme of ["light", "dark", undefined] as const) {
            const { styling, wrong } = asked({ theme, accent });
            if (wrong.length) {
              // Only an accent that cannot ring on white is refused, and only in light.
              expect(theme, accent).toBe("light");
              expect(ratio(accent, GROUNDS.light.ground), accent).toBeLessThan(
                RING,
              );
              expect(styling).toBeUndefined();
              continue;
            }
            expect(askedHolds(styling), `${theme} ${accent}`).toEqual(styling);
            // And as a page of someone's own wears it, in its CSS.
            const looks = isLooks(styling!)
              ? [styling.light, styling.dark]
              : [styling as Styling];
            for (const look of looks)
              expect(
                stylingHolds(pageLook(look)),
                `${theme} ${accent} in a page`,
              ).toEqual(pageLook(look));
          }
        }
  });
});

/** A look as its page says it, a declaration at a time. */
const said = (styling: unknown) => {
  const { styling: look, wrong } = asked(styling);
  if (wrong.length) throw new Error(wrong[0][1]);
  const { ground, colors, ...fonts } = cssOf(ofPage(look ?? {}));
  return { ground, colors, ...fonts };
};

describe("a look as a page's CSS", () => {
  it("is none for Clover's own colors", () => {
    expect(said({})).toEqual({ ground: [], colors: [] });
    expect(said({ theme: "light" })).toEqual({ ground: [], colors: [] });
  });

  it("is Clover's light palette on a page that is dark, where it is asked for in light", () => {
    const { ground, colors } = cssOf({ theme: "light" }, "dark");
    expect(ground).toEqual([
      "color-scheme: light",
      "background: #ffffff",
      "color: #1a1d1e",
    ]);
    expect(colors).toEqual(
      Object.entries(LIGHT_PALETTE).map(
        ([name, value]) => `--clover-color-${name}: ${value}`,
      ),
    );
    // A dark look is dark there, and one with its own ground has that.
    const dark = pageLook({ theme: "dark" });
    expect(cssOf(dark, "dark")).toEqual(cssOf(dark));
  });

  it("gives an accent's text its color, the text's where only the higher-contrast mode wears it", () => {
    // A page may have set its own for text in the accent, which this one's would be in.
    expect(said({ accent: "#d96a00" }).colors).toEqual([
      "--clover-color-accent: #d96a00",
      "--clover-color-accent-text: var(--clover-color-primary, #1a1d1e)",
    ]);
  });

  it("is Clover's custom properties, and the page's font", () => {
    expect(
      said({ accent: "#0f62fe", font: "Georgia, serif", titleFont: "Lora" }),
    ).toEqual({
      ground: [],
      colors: [
        "--clover-color-accent: #0f62fe",
        `--clover-color-accent-text: ${hexOf(mix(rgb("#0f62fe"), 0.82, BLACK))}`,
      ],
      font: "Georgia, serif",
      titleFont: "Lora",
    });
  });

  it("is a site's own ground, the text on it, and what Clover mixes from the two", () => {
    const { ground, colors } = said({
      background: "#faf6ee",
      text: "#2b2118",
      accent: "#7a1f1f",
    });
    expect(ground).toEqual([
      "color-scheme: light",
      "background: #faf6ee",
      "color: #2b2118",
    ]);
    expect(colors.map((each) => each.split(":")[0])).toEqual([
      "--clover-color-primary",
      "--clover-color-primary-muted",
      "--clover-color-secondary",
      "--clover-color-secondary-muted",
      "--clover-color-secondary-alt",
      "--clover-color-accent",
      "--clover-color-accent-text",
    ]);
  });

  it("is the dark palette's own colors with its ground, its fill the accent where it rings", () => {
    const { ground, colors } = said({ theme: "dark" });
    expect(ground).toEqual([
      "color-scheme: dark",
      "background: #111113",
      "color: #edeef0",
    ]);
    for (const name of [
      "primary",
      "primary-muted",
      "secondary",
      "secondary-muted",
      "secondary-alt",
    ] as const)
      expect(colors).toContain(`--clover-color-${name}: ${DARK_PALETTE[name]}`);
    // One accent rings and fills in a page: Clover's blue, which rings the dark ground
    // at 3.28:1, with its lighter step for text, as Clover's docs advise a dark mode.
    expect(ratio(DARK_FILL, GROUNDS.dark.ground)).toBeGreaterThanOrEqual(RING);
    expect(colors).toContain(`--clover-color-accent: ${DARK_FILL}`);
    expect(colors).toContain(
      `--clover-color-accent-text: ${DARK_PALETTE["accent-text"]}`,
    );
    // The controls are Clover's own, as on a light page.
    expect(colors.join()).not.toContain("--clover-color-control");
    expect(pageLook({ theme: "dark" }).highContrast).toBeUndefined();
  });

  it("is a dark look's lighter accent in the higher-contrast mode where its fill cannot ring there", () => {
    // Northwestern's purple, 1.79:1 on the dark ground, fills a control in the app.
    const purple = {
      theme: "dark",
      accent: "#ab9fcb",
      accentText: "#ab9fcb",
      accentFill: "#4e2a84",
    } as const;
    expect(ratio(purple.accentFill, GROUNDS.dark.ground)).toBeLessThan(RING);
    const worn = {
      theme: "dark",
      accent: "#ab9fcb",
      accentText: "#ab9fcb",
      highContrast: true,
    };
    expect(ofPage(purple)).toEqual(worn);
    const { colors } = cssOf(ofPage(purple));
    expect(colors).toContain("--clover-color-accent: #ab9fcb");
    expect(colors.join()).not.toContain(purple.accentFill);
    // One in the mode already stays in it.
    const lilac = {
      theme: "dark",
      accent: "#b9a5e0",
      accentText: "#b9a5e0",
      highContrast: true,
    } as const;
    expect(pageLook(lilac)).toEqual(lilac);
  });
});

describe("a look over any ground", () => {
  it("holds, in a conversation and on a page, or says why it cannot be worn", () => {
    const levels = ["00", "40", "80", "bf", "ff"];
    const grid = levels.flatMap((r) =>
      levels.flatMap((g) => levels.map((b) => `#${r}${g}${b}`)),
    );
    for (const background of grid)
      for (const [text, accent] of [
        [undefined, undefined],
        ["#7a6a55", "#b03a2e"],
        ["#f2e8d5", "#d4a017"],
      ]) {
        const name = `${background} ${text} ${accent}`;
        const { styling, wrong } = asked({ background, text, accent });
        if (wrong.length) {
          expect(styling, name).toBeUndefined();
          // A ground is refused only where white and black alike barely read on it.
          if (wrong[0][0] === "styling.background")
            expect(
              Math.max(
                ratio("#ffffff", background),
                ratio("#000000", background),
              ),
              name,
            ).toBeLessThan(5.1);
          else expect(wrong[0][0], name).toBe("styling.accent");
          continue;
        }
        const look = styling as Styling;
        expect(look.palette!.secondary, name).toBe(background);
        expect(askedHolds(look), name).toEqual(look);
        expect(stylingHolds(ofPage(look)), name).toEqual(ofPage(look));
      }
  });
});

describe("what a look takes", () => {
  it("is what a layout's schema lists", () => {
    expect(Object.keys(STYLING_SCHEMA)).toEqual([...STYLING_TAKES]);
  });
});
