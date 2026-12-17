/*
 * A look a conversation asked for, resolved: `clover_preview_layout`'s `styling`, as the
 * person's prompt asked or suggested it, into what the app's page wears (`wire.ts`,
 * `Styling`). The page follows its host's theme and font otherwise, which the app hears
 * and the server never does, and nothing here decides a look that was not asked for.
 *
 * WCAG 2.2 AA holds over what is asked. An accent is given as a hex, so its contrast can
 * be worked out, and is worn as the docs' site wears a color of its own: as it is where
 * it holds, with a step of it for text where the color itself would not keep 4.5:1 as
 * words, and in Clover's higher-contrast mode where it cannot fill a control under a
 * white glyph. On the dark palette it is worn lighter, as Clover's own blue is there,
 * and the color itself fills a control under its white glyph, as in a light view (Mat,
 * 2026-12-17: "essentially it should look the way it works in light mode in all
 * places."), or the higher-contrast mode, where it cannot. An accent that cannot ring at
 * 3:1 against a light ground is refused, with one that holds.
 * One asked for with no theme is worn in the host's (`Looks`): it is worked out for each
 * palette, and where it cannot be worn on the light one, a light view keeps Clover's.
 */
import { BLACK, WHITE, mix, rgb } from "./engine";
import {
  DARK_FILL,
  DARK_PALETTE,
  GROUNDS,
  LIGHT_PALETTE,
  RING,
  WORDS,
  askedHolds,
  fontHolds,
  isLooks,
  ratio,
  said,
  type Theme,
} from "./styling";
import type { Asked, Styling } from "./wire";

/** A look as the tool is asked for one: what a person's prompt may name. */
export const STYLING_TAKES = ["theme", "accent", "font"] as const;

export interface Restyled {
  /** What the page wears: left out where nothing was asked, or where it does not hold. */
  styling?: Asked;
  /** What was done with what was asked, for the model to pass on. */
  notes: string[];
}

/** A color as the tool takes one: three hex digits or six, in either case. */
const GIVEN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** It as the wire carries one: six digits, in lowercase. */
const six = (hex: string): string => {
  const digits = hex.slice(1).toLowerCase();
  return `#${digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits}`;
};

const hexOf = (color: number[]): string =>
  `#${color
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/**
 * The accent's share of each step tried, the rest black: the site's own text step for an
 * accent on a light page (`--accent-11`, 82%), then on by as much, to black itself.
 */
const DARKER = [0.82, 0.64, 0.46, 0.28, 0.1, 0];

/**
 * And the rest white: the site's text step on a dark page (62%, as Clover's blue is worn
 * in the dark palette), then on by as much, to white itself.
 */
const LIGHTER = [0.62, 0.44, 0.26, 0.08, 0];

/** An accent's steps, mixed in oklab as a browser mixes them, each as a hex. */
const steps = (accent: string, shares: number[], toward: number[]): string[] =>
  shares.map((share) => hexOf(mix(rgb(accent), share, toward)));

/** Whether a color keeps what words need, on a palette's ground and on a row pointed at. */
const reads = (
  color: string,
  { ground, hover }: { ground: string; hover: string },
) => ratio(color, ground) >= WORDS && ratio(color, hover) >= WORDS;

/** An accent as a palette wears it, with what was done to keep WCAG; or why it cannot be. */
type Worn = { look: Styling; notes: string[] } | { refused: string };

const accentIn = (color: string, theme: Theme): Worn => {
  const grounds = GROUNDS[theme];
  if (theme === "dark") {
    // Its rings, its marks and text in it: the first step that reads on the dark ground,
    // the color itself first.
    const worn = [color, ...steps(color, LIGHTER, WHITE)].find((each) =>
      reads(each, grounds),
    )!;
    const lighter =
      worn === color
        ? []
        : [
            `On the dark ground the accent is a lighter step of ${color}, ${worn}: ${color} is ${said(ratio(color, grounds.ground))} there, and ${worn} keeps ${WORDS}:1, as Clover's own blue is worn lighter in this palette.`,
          ];
    // What fills a control under its white glyph, as in a light view: the color itself,
    // which is never the step that reads on the dark ground, where it carries the glyph.
    if (ratio(grounds.glyph, color) >= WORDS)
      return {
        look: { accent: worn, accentText: worn, accentFill: color },
        notes: lighter,
      };
    return {
      look: { accent: worn, accentText: worn, highContrast: true },
      notes: [
        ...lighter,
        `${color} is ${said(ratio(grounds.glyph, color))} under Clover's white glyphs, which need ${WORDS}:1, so a dark view is in Clover's higher-contrast mode: the accent rings a control and fills none.`,
      ],
    };
  }
  // No mode helps an accent that cannot ring: it is said, with one that holds.
  if (ratio(color, grounds.ground) < RING) {
    const holds = steps(color, DARKER, BLACK).find(
      (each) => ratio(grounds.glyph, each) >= WORDS,
    );
    return {
      refused: `${color} is ${said(ratio(color, grounds.ground))} against Clover's light ground, ${grounds.ground}, where a ring or what marks a choice needs ${RING}:1 (WCAG 1.4.11): give a darker one${holds ? `, as ${holds}` : ""}.`,
    };
  }
  if (ratio(grounds.glyph, color) < WORDS)
    return {
      look: { accent: color, highContrast: true },
      notes: [
        `${color} is ${said(ratio(grounds.glyph, color))} under Clover's white glyphs, which need ${WORDS}:1, so a light view is in Clover's higher-contrast mode: the accent rings a control and fills none, and text in the accent takes the text's color.`,
      ],
    };
  const words = [color, ...steps(color, DARKER, BLACK)].find((each) =>
    reads(each, grounds),
  )!;
  return {
    look: { accent: color, accentText: words },
    notes:
      words === color
        ? []
        : [
            `On the light ground, text in the accent is a darker step of it, ${words}, which keeps ${WORDS}:1 on a row under the pointer, where ${color} is ${said(ratio(color, grounds.hover))}.`,
          ],
  };
};

/**
 * What `styling` asks for, as the page wears it, with what was done to keep it within
 * WCAG; or what is wrong with it, said through `wrong` at each place, and no look.
 */
export const restyle = (
  asked: unknown,
  wrong: (at: string, says: string) => void,
): Restyled => {
  const notes: string[] = [];
  if (!asked || typeof asked !== "object" || Array.isArray(asked)) {
    wrong(
      "styling",
      '`styling` is a look the user asked for: { "theme": "dark", "accent": "#4e2a84", "font": "Georgia, serif" }, any of them.',
    );
    return { notes };
  }
  const given = asked as Record<string, unknown>;
  let held = true;
  const refuse = (at: string, says: string) => {
    held = false;
    wrong(at, says);
  };
  for (const name of Object.keys(given))
    if (!(STYLING_TAKES as readonly string[]).includes(name))
      refuse(
        `styling.${name}`,
        "`styling` takes `theme`, `accent` and `font`, and nothing else.",
      );

  const { theme, accent, font } = given;
  const themed = theme === undefined || theme === "dark" || theme === "light";
  if (!themed)
    refuse(
      "styling.theme",
      '`theme` is "dark" or "light". Left out, the view follows the host\'s.',
    );
  const hex = typeof accent === "string" && GIVEN.test(accent);
  if (accent !== undefined && !hex)
    refuse(
      "styling.accent",
      "`accent` is a color as a hex, #4e2a84, so its contrast can be worked out.",
    );
  if (font !== undefined && !fontHolds(font))
    refuse(
      "styling.font",
      '`font` is a font family or several, as CSS lists them, in letters, digits, spaces and hyphens: "Georgia, serif".',
    );

  const chosen: Theme | undefined =
    theme === "dark" || theme === "light" ? theme : undefined;
  const fonted = fontHolds(font) ? { font } : {};
  // An accent is held to its palette's ground: with no palette to go by, it waits.
  const color = hex && themed ? six(accent) : undefined;
  let styling: Asked = { ...(chosen && { theme: chosen }), ...fonted };
  if (color && chosen) {
    const worn = accentIn(color, chosen);
    if ("refused" in worn) refuse("styling.accent", worn.refused);
    else {
      styling = { theme: chosen, ...worn.look, ...fonted };
      notes.push(...worn.notes);
    }
  } else if (color) {
    // With no theme it is worn in the host's, as each palette wears it.
    const light = accentIn(color, "light");
    const dark = accentIn(color, "dark") as Extract<Worn, { look: Styling }>;
    styling = {
      light: { theme: "light", ...("look" in light && light.look), ...fonted },
      dark: { theme: "dark", ...dark.look, ...fonted },
    };
    notes.push(
      "With no theme, the accent is worn in the host's, light or dark.",
      ...("refused" in light
        ? [
            `${light.refused} Until then a light view shows Clover's own accent, and a dark one wears it.`,
          ]
        : light.notes),
      ...dark.notes,
    );
  }
  if (fonted.font)
    notes.push(
      "A font shows where the person's computer has it, and a generic family (serif, sans-serif, monospace) always does.",
    );
  if (!held) return { notes: [] };
  // What is handed on holds as the app holds it, or nothing is.
  const worn = askedHolds(styling);
  if (!worn) {
    wrong("styling", "This look does not keep WCAG's contrast: give another.");
    return { notes: [] };
  }
  return isLooks(worn) || Object.keys(worn).length
    ? { styling: worn, notes }
    : { notes };
};

/**
 * A look as a page of someone's own wears it, in the custom properties Clover documents,
 * where one accent both rings and fills (`/docs/styling/variables`). So on the dark
 * palette, the fill a control takes under the pointer is the page's accent, where it
 * also rings at 3:1 on the dark ground, with its lighter step for text in it, as Clover's
 * docs advise a dark mode (`/docs/styling/colors`): Clover's own blue so, where no accent
 * was asked for. Else the page keeps the lighter accent, in Clover's higher-contrast
 * mode, which fills nothing with it. A light look is worn as it is.
 */
export const pageLook = (look: Styling): Styling => {
  if (look.theme !== "dark") return look;
  const { accentFill, ...rest } = look;
  const accent = look.accent ?? DARK_PALETTE.accent;
  const accentText = look.accentText ?? DARK_PALETTE["accent-text"];
  const fill = look.accent ? accentFill : DARK_FILL;
  if (look.highContrast) return { ...rest, accent, accentText };
  return fill && ratio(fill, GROUNDS.dark.ground) >= RING
    ? { ...rest, accent: fill, accentText }
    : { ...rest, accent, accentText, highContrast: true };
};

/** The dark palette's colors that are not Clover's own, which a dark page sets. */
const DARK_OWN = Object.entries(DARK_PALETTE).filter(
  ([name, value]) =>
    LIGHT_PALETTE[name as keyof typeof LIGHT_PALETTE] !== value,
);

/**
 * A look as the CSS a page of someone's own would write for it (`pageLook`): what code
 * is given in the view's place, since Clover reads its colors from custom properties and
 * its font from the page. Nothing, for Clover's own colors alone.
 */
export const cssOf = (look: Styling): string => {
  const { theme, accent, accentText, font } = pageLook(look);
  const palette: Record<string, string> = {
    ...(theme === "dark" && Object.fromEntries(DARK_OWN)),
    ...(accent && { accent }),
    ...(accentText && { "accent-text": accentText }),
  };
  const declarations = [
    ...(theme === "dark"
      ? [
          "color-scheme: dark",
          `background: ${DARK_PALETTE.secondary}`,
          `color: ${DARK_PALETTE.primary}`,
        ]
      : []),
    ...Object.entries(palette).map(
      ([name, value]) => `--clover-color-${name}: ${value}`,
    ),
    ...(font ? [`font-family: ${font}`] : []),
  ];
  // Clover's own colors need none: a light palette alone says nothing.
  return declarations.length ? `:root { ${declarations.join("; ")}; }` : "";
};
