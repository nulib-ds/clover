/*
 * How the viewer app's page is styled. It follows its host (Mat, 2026-12-11: "Follow
 * Claude's theme", then "can you follow claude font as well"): the host's light or dark
 * theme, in Clover's palette for it; the host's ground, where Clover's colors keep
 * WCAG's contrast on it (`groundHolds`), so the page paints none of its own; and the
 * host's font. Until then it was Clover's own light look, whatever a host or a person's
 * system was set to (Mat, 2026-12-10: "keep clover defaults for light mode regardless of
 * system settings"). Another look is the conversation's to ask for ("only switch clover
 * colors/fonts/stylings if requested suggested as part of prompts. do be suggestable to
 * this but don't make the decision unless pushed.", Mat, 2026-12-10): a palette, an
 * accent, a font, which come before the host's.
 *
 * This module is what the server and the app both hold such a look to: its shape, and
 * WCAG's contrast for each pair of colors Clover then makes, the rows of the docs'
 * contrast guide that name the accent (`docs/components/ContrastGuide.tsx`, `PAIRS`). It
 * imports only the wire's types, so the app carries none of the server.
 */
import {
  type Asked,
  type Looks,
  PALETTE_KEYS,
  type Palette,
  type Styling,
} from "./wire";

/**
 * The dark palette, as the page's stylesheet has it (`viewer/src/viewer.css`, which
 * `styling.test.ts` holds this to): Clover's colors by the name each goes by once
 * `--clover-color-` is dropped. The round controls are as the light palette has them
 * (Mat, 2026-12-17: "the buttons even in dark mode should be dark with light text. this
 * should be the way it works in both light and dark mode."): Clover's own dark fill and
 * white glyphs, filled with `DARK_FILL` under the pointer.
 */
export const DARK_PALETTE = {
  primary: "#edeef0",
  "primary-muted": "#b0b4ba",
  secondary: "#111113",
  "secondary-muted": "#212225",
  "secondary-alt": "#363a3f",
  accent: "#71a1dd",
  "accent-text": "#71a1dd",
  control: "#1a1d1e",
  "control-glyph": "#ffffff",
} as const;

/**
 * Clover's own colors, as its stylesheets fall back to them (`styling.test.ts` holds
 * this to them), by the same names. Text in the accent is the accent itself.
 */
export const LIGHT_PALETTE = {
  primary: "#1a1d1e",
  "primary-muted": "#26292b",
  secondary: "#ffffff",
  "secondary-muted": "#e6e8eb",
  "secondary-alt": "#c1c8cd",
  accent: "#0065c3",
  "accent-text": "#0065c3",
  control: "#1a1d1e",
  "control-glyph": "#ffffff",
} as const;

/**
 * What fills a control under its glyph in the dark palette, pointed at, focused or
 * pressed (`--clover-accent-fill`, which every such fill of Clover's reads before the
 * accent): Clover's own blue, as in the light palette. The dark palette's accent, a
 * lighter step of it that rings and marks on the dark ground, would carry the controls'
 * white glyphs at 2.67:1, under the 4.5:1 they need.
 */
export const DARK_FILL = LIGHT_PALETTE.accent;

/** The palettes, by the theme each is worn for. */
export type Theme = "light" | "dark";

/**
 * What an accent is seen against in each palette: the ground (`secondary`), a row under
 * the pointer (`secondary-muted`), and the glyph a control keeps while it is filled
 * (`control-glyph`), white in both.
 */
export const GROUNDS = {
  light: {
    ground: LIGHT_PALETTE.secondary,
    hover: LIGHT_PALETTE["secondary-muted"],
    glyph: LIGHT_PALETTE["control-glyph"],
  },
  dark: {
    ground: DARK_PALETTE.secondary,
    hover: DARK_PALETTE["secondary-muted"],
    glyph: DARK_PALETTE["control-glyph"],
  },
} as const;

/** What an accent is held to: a palette's ground, a row pointed at, and the glyph. */
export interface Grounds {
  ground: string;
  hover: string;
  glyph: string;
}

/** A look's grounds: its own palette's, else its theme's. */
export const groundsOf = ({ theme, palette }: Styling): Grounds => ({
  ...GROUNDS[theme ?? "light"],
  ...(palette && {
    ground: palette.secondary,
    hover: palette["secondary-muted"],
  }),
});

/** What a ring, or what marks a choice, needs against its ground (WCAG 1.4.11). */
export const RING = 3;

/** What words, and a glyph that stands for them, need (WCAG 1.4.3). */
export const WORDS = 4.5;

/** A color as the wire carries one: six hex digits, in lowercase. */
export const HEX = /^#[0-9a-f]{6}$/;

export const luminance = (hex: string): number =>
  [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, index) => sum + c * [0.2126, 0.7152, 0.0722][index], 0);

/** WCAG's contrast ratio between two colors, each six hex digits. */
export const ratio = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

/** A ratio as it is said: never rounded up, as the docs' contrast guide says one. */
export const said = (value: number): string =>
  `${Math.floor(value * 100) / 100}:1`;

/** The longest a font's families run to: a site's own list of the systems' fonts fits. */
export const MOST_FONT = 240;

/**
 * A family as CSS names one: words of letters, digits, hyphens and underscores, in
 * quotes or not, the first perhaps after a hyphen (`-apple-system`). Nothing in it can
 * call a function or end the declaration.
 */
const FAMILY =
  /^(?:"[\p{L}\p{N} _-]+"|'[\p{L}\p{N} _-]+'|-?[\p{L}_][\p{L}\p{N}_-]*(?: [\p{L}_][\p{L}\p{N}_-]*)*)$/u;

/** The words CSS keeps for itself, which name no family. */
const KEPT = new Set([
  "inherit",
  "initial",
  "unset",
  "revert",
  "revert-layer",
  "default",
]);

/** Whether a font is families, as CSS lists them: `Georgia, serif`. */
export const fontHolds = (font: unknown): font is string =>
  typeof font === "string" &&
  font.length <= MOST_FONT &&
  font
    .split(",")
    .map((family) => family.trim())
    .every((family) => FAMILY.test(family) && !KEPT.has(family.toLowerCase()));

const isHex = (color: unknown): color is string =>
  typeof color === "string" && HEX.test(color);

/**
 * Whether a palette keeps WCAG's contrast for text (1.4.3) in each pair Clover shows, as
 * the docs' contrast guide lists them (`/docs/styling/colors`): text and quieter text, on
 * the ground and on a row pointed at, and quieter text in a popover, which is the text's
 * color. What Clover makes of the text, a field's placeholder at 65% of it, and of the
 * accent, a tint under words found or a row chosen, takes a color of the palette's own on
 * such a palette (`PALETTE_RULES`, `sheet.ts`), so a site's own text color is worn as it
 * is given wherever it reads.
 */
export const paletteHolds = (palette: Palette): boolean => {
  const {
    primary,
    "primary-muted": quieter,
    secondary: ground,
    "secondary-muted": hover,
    "secondary-alt": alt,
  } = palette;
  return [
    [primary, ground],
    [quieter, ground],
    [primary, hover],
    [quieter, hover],
    [alt, primary],
  ].every(([a, b]) => ratio(a, b) >= WORDS);
};

const isPalette = (given: unknown): given is Palette =>
  Boolean(given) &&
  typeof given === "object" &&
  Object.keys(given as object).length === PALETTE_KEYS.length &&
  PALETTE_KEYS.every((key) => isHex((given as Palette)[key]));

/**
 * A look as the page may wear it, or null where it is not one: a key it does not know, a
 * color that is not six hex digits, a font that is not families, or a pair of colors
 * under what WCAG asks of it. The accent keeps 3:1 against the ground as a ring; what
 * fills a control under its glyph (the accent, or on the dark palette the look's own
 * fill, `accentFill`) keeps 4.5:1 under it, unless the higher-contrast mode has the
 * accent ring the control instead; and the text in it keeps 4.5:1 on the ground and on a
 * row under the pointer.
 */
export const stylingHolds = (given: unknown): Styling | null => {
  if (!given || typeof given !== "object" || Array.isArray(given)) return null;
  const {
    theme,
    accent,
    accentText,
    accentFill,
    highContrast,
    font,
    titleFont,
    palette,
    ...rest
  } = given as Record<string, unknown>;
  if (Object.keys(rest).length) return null;
  if (theme !== undefined && theme !== "dark" && theme !== "light") return null;
  if (highContrast !== undefined && highContrast !== true) return null;
  if (font !== undefined && !fontHolds(font)) return null;
  if (titleFont !== undefined && !fontHolds(titleFont)) return null;
  if (palette !== undefined && !(isPalette(palette) && paletteHolds(palette)))
    return null;
  if (accent !== undefined && !isHex(accent)) return null;
  if (accentText !== undefined && !isHex(accentText)) return null;
  if (accentFill !== undefined && !isHex(accentFill)) return null;
  if (
    accent === undefined &&
    (accentText !== undefined || accentFill !== undefined || highContrast)
  )
    return null;
  // A fill of its own is the dark palette's, and the higher-contrast mode fills nothing.
  if (accentFill !== undefined && (theme !== "dark" || highContrast))
    return null;
  // On a ground of a site's own, the look says which theme it is and its accent.
  if (palette !== undefined && (!theme || accent === undefined)) return null;

  const { ground, hover, glyph } = groundsOf({
    theme,
    palette,
  } as Styling);
  if (accent !== undefined) {
    if (ratio(accent, ground) < RING) return null;
    if (!highContrast && ratio(glyph, accentFill ?? accent) < WORDS)
      return null;
    const words = accentText ?? (highContrast ? undefined : accent);
    if (
      words !== undefined &&
      (ratio(words, ground) < WORDS || ratio(words, hover) < WORDS)
    )
      return null;
  }
  return {
    ...((theme === "dark" || theme === "light") && { theme }),
    ...(accent !== undefined && { accent }),
    ...(accentText !== undefined && { accentText }),
    ...(accentFill !== undefined && { accentFill }),
    ...(highContrast === true && { highContrast }),
    ...(font !== undefined && { font }),
    ...(titleFont !== undefined && { titleFont }),
    ...(palette !== undefined && { palette }),
  };
};

/** Whether a look is one for each palette, not one look. */
export const isLooks = (asked: Asked): asked is Looks =>
  "light" in asked && "dark" in asked;

/**
 * A look as a result carries it, held as `stylingHolds` holds one: one look, or one for
 * each palette (`Looks`), each half with its own `theme`. Anything else is no look.
 */
export const askedHolds = (given: unknown): Asked | null => {
  if (
    given &&
    typeof given === "object" &&
    !Array.isArray(given) &&
    ("light" in given || "dark" in given)
  ) {
    const { light, dark, ...rest } = given as Record<string, unknown>;
    if (Object.keys(rest).length) return null;
    const held = { light: stylingHolds(light), dark: stylingHolds(dark) };
    return held.light?.theme === "light" && held.dark?.theme === "dark"
      ? { light: held.light, dark: held.dark }
      : null;
  }
  return stylingHolds(given);
};

/**
 * Whether a palette, with the look a conversation asked for, may be set on a host's
 * ground, so the page paints none of its own and the host's shows through: whether each
 * color Clover sets on its ground keeps what WCAG asks of it on this one. The text, and
 * the text in the accent, 4.5:1 (1.4.3). The accent 4.5:1 too, as the ground is the
 * color of words set on the accent in places, or 3:1 as a ring in the higher-contrast
 * mode, which fills nothing with it (1.4.11). The round controls ask nothing of it: in
 * either palette they are told by their white glyphs on their own dark fill, 16.95:1,
 * as over a picture (Mat, 2026-12-17), and a point at rest by its light ring or its dark
 * edge, one of which keeps 3:1 on any ground. Clover's own ground (`secondary`) stays
 * what it paints itself, the Body's and a heading's held over what scrolls, so the pairs
 * it makes there hold as they do in the palette.
 */
export const groundHolds = (
  ground: string,
  theme: Theme,
  styling?: Styling | null,
): boolean => {
  if (!HEX.test(ground)) return false;
  const palette = theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE;
  const accent = styling?.accent ?? palette.accent;
  // As the page wears it (`wear` in the app): given, else the text's color in the
  // higher-contrast mode, else the accent itself.
  const words = styling?.accent
    ? (styling.accentText ??
      (styling.highContrast ? palette.primary : styling.accent))
    : palette["accent-text"];
  const needs: [color: string, need: number][] = [
    [palette.primary, WORDS],
    [palette["primary-muted"], WORDS],
    [words, WORDS],
    [accent, styling?.highContrast ? RING : WORDS],
  ];
  return needs.every(([color, need]) => ratio(color, ground) >= need);
};
