import { describe, expect, it } from "vitest";
import { BLACK, WHITE, mix, rgb } from "./engine";
import { STYLING_TAKES, cssOf, restyle } from "./restyle";
import {
  DARK_PALETTE,
  GROUNDS,
  RING,
  WORDS,
  askedHolds,
  ratio,
} from "./styling";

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
    expect(asked({})).toEqual({ notes: [], wrong: [] });
  });

  it("is either palette, as it is, whatever the host's theme", () => {
    for (const theme of ["light", "dark"])
      expect(asked({ theme })).toEqual({
        styling: { theme },
        notes: [],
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
    // Light, as it is; dark, a lighter step of it (below); the font in both.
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
        font: "Georgia, serif",
      },
    });
    expect(askedHolds(styling)).toEqual(styling);
    expect(notes[0]).toBe(
      "With no theme, the accent is worn in the host's, light or dark.",
    );
    expect(notes[1]).toMatch(
      /^On the dark ground the accent is a lighter step/,
    );
    expect(notes).toHaveLength(3);
  });

  it("keeps Clover's own accent in a light view where one asked for cannot ring there", () => {
    const { styling, notes, wrong } = asked({ accent: "#ffdd00" });
    // Nothing is refused: a dark view wears it as it is.
    expect(wrong).toEqual([]);
    expect(styling).toEqual({
      light: { theme: "light" },
      dark: { theme: "dark", accent: "#ffdd00", accentText: "#ffdd00" },
    });
    expect(notes[1]).toMatch(
      /^#ffdd00 is 1\.\d+:1 against Clover's light ground, #ffffff, .+ give a darker one, as #[0-9a-f]{6}\. Until then a light view shows Clover's own accent, and a dark one wears it\.$/,
    );
  });

  it("wears an accent lighter on the dark ground, as Clover's own blue is there", () => {
    // Clover's blue, asked for by name, is the dark palette's own accent.
    expect(asked({ theme: "dark", accent: "#0065c3" }).styling).toEqual({
      theme: "dark",
      accent: DARK_PALETTE.accent,
      accentText: DARK_PALETTE["accent-text"],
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
    expect(styling).toEqual({ theme: "dark", accent: step, accentText: step });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain(purple);
    expect(notes[0]).toContain(step);

    // One that reads there already is worn as it is.
    expect(asked({ theme: "dark", accent: "#b9a5e0" })).toEqual({
      styling: { theme: "dark", accent: "#b9a5e0", accentText: "#b9a5e0" },
      notes: [],
      wrong: [],
    });
  });

  it("takes a font as families, and says where one shows", () => {
    const { styling, notes, wrong } = asked({ font: "Georgia, serif" });
    expect(wrong).toEqual([]);
    expect(styling).toEqual({ font: "Georgia, serif" });
    expect(notes).toEqual([
      "A font shows where the person's computer has it, and a generic family (serif, sans-serif, monospace) always does.",
    ]);
  });

  it("says what is wrong with each thing that is not one, and wears nothing", () => {
    expect(asked("dark").wrong.map(([at]) => at)).toEqual(["styling"]);
    expect(asked(["dark"]).wrong.map(([at]) => at)).toEqual(["styling"]);

    const { styling, notes, wrong } = asked({
      theme: "sepia",
      accent: "purple",
      font: "url(https://example.org/font.woff2)",
      spacing: "tight",
    });
    expect(styling).toBeUndefined();
    expect(notes).toEqual([]);
    expect(wrong.map(([at]) => at)).toEqual([
      "styling.spacing",
      "styling.theme",
      "styling.accent",
      "styling.font",
    ]);
    expect(wrong[0][1]).toContain(
      STYLING_TAKES.map((name) => `\`${name}\``)
        .join(", ")
        .replace(/, (`font`)$/, " and $1"),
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
          }
        }
  });
});

describe("a look as a page's CSS", () => {
  it("is none for Clover's own colors", () => {
    expect(cssOf({})).toBe("");
    expect(cssOf({ theme: "light" })).toBe("");
  });

  it("is Clover's custom properties, and the page's font", () => {
    expect(
      cssOf({
        accent: "#0f62fe",
        accentText: "#0a48c0",
        font: "Georgia, serif",
      }),
    ).toBe(
      ":root { --clover-color-accent: #0f62fe; --clover-color-accent-text: #0a48c0; font-family: Georgia, serif; }",
    );
  });

  it("is the whole dark palette with its ground, an accent given in its place", () => {
    const css = cssOf({
      theme: "dark",
      accent: "#b9a5e0",
      accentText: "#b9a5e0",
    });
    expect(css).toMatch(
      /^:root \{ color-scheme: dark; background: #111113; color: #edeef0; /,
    );
    for (const [name, value] of Object.entries(DARK_PALETTE))
      if (!name.startsWith("accent"))
        expect(css).toContain(`--clover-color-${name}: ${value};`);
    expect(css).toContain("--clover-color-accent: #b9a5e0;");
    expect(css).toContain("--clover-color-accent-text: #b9a5e0;");
    expect(css).not.toContain(DARK_PALETTE.accent);
  });
});
