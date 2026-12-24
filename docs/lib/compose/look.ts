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
import { BLACK, WHITE, mix, rgb } from "docs/lib/accent-contrast";

import { fontLoads } from "../../../packages/clover/mcp/src/fonts";
import {
  DARK_FILL,
  DARK_PALETTE,
  GROUNDS,
  type Grounds,
  LIGHT_PALETTE,
  MOST_FONT,
  RING,
  type Theme,
  WORDS,
  askedHolds,
  fontHolds,
  groundsOf,
  isLooks,
  paletteHolds,
  luminance,
  ratio,
  said,
} from "../../../packages/clover/mcp/src/styling";
import type {
  Asked,
  Palette,
  Styling,
} from "../../../packages/clover/mcp/src/wire";

/** A look as the tool is asked for one: what a person's prompt may name. */
export const STYLING_TAKES = [
  "theme",
  "accent",
  "background",
  "text",
  "font",
  "titleFont",
] as const;

/** They as a sentence, for a key that is none of them. */
const TAKEN = `\`styling\` takes ${new Intl.ListFormat("en").format(
  STYLING_TAKES.map((name) => `\`${name}\``),
)}, and nothing else.`;

/** Whether a ground is a strong color, a school's yellow, and no paper or ink. */
const strong = (ground: string): boolean => {
  const channels = rgb(ground);
  return Math.max(...channels) - Math.min(...channels) > 0.5;
};

/**
 * What Clover mixes from a background and a text color, a palette for each set of shares:
 * the text's in the quieter text, then the ground's in a row pointed at and in what is
 * chosen. The first are near Clover's own palettes'; each after keeps closer to the two
 * colors given, for a ground nearer the middle, where less can be taken from either. A
 * strong color takes a little text at the most: a twelfth of black in yellow is mustard,
 * and the picture's own ground beside it looked soiled (2026-12-22).
 */
const palettesOf = (text: string, ground: string, theme: Theme): Palette[] => {
  const mixed = (a: string, share: number, b: string) =>
    hexOf(mix(rgb(a), share, rgb(b)));
  return [
    ...(strong(ground)
      ? [[0.92, 0.97, 0.9]]
      : [
          [theme === "dark" ? 0.78 : 0.9, 0.92, 0.8],
          [0.92, 0.95, 0.88],
        ]),
    [1, 0.98, 0.95],
    // A ground so near the middle that only white or black reads on it, as given.
    [1, 0.98, 1],
  ].map(([quieter, row, chosen]) => ({
    primary: text,
    "primary-muted": mixed(text, quieter, ground),
    secondary: ground,
    "secondary-muted": mixed(ground, row, text),
    "secondary-alt": mixed(ground, chosen, text),
  }));
};

/**
 * A palette of a site's own, from the background and the text color asked for, either
 * left out being its theme's: the text as it is where every pair Clover shows holds
 * (`paletteHolds`), else the nearest step of it that does. A text color from the other
 * side of its ground, white on yellow, has no step that is still that color, only a gray
 * that barely reads, so the theme's own text takes its place, at its clearest. Nothing
 * where no text does, not even white or black.
 */
const paletteIn = (
  theme: Theme,
  background: string | undefined,
  text: string | undefined,
): { palette: Palette; notes: string[] } | undefined => {
  const base = theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE;
  const ground = background ?? base.secondary;
  const across =
    text !== undefined &&
    (theme === "dark"
      ? luminance(text) < luminance(ground)
      : luminance(text) > luminance(ground));
  const asked = across ? base.primary : (text ?? base.primary);
  const [shares, toward] =
    theme === "dark" ? [LIGHTER, WHITE] : [DARKER, BLACK];
  const palette = [asked, ...steps(asked, shares, toward)]
    .flatMap((each) => palettesOf(each, ground, theme))
    .find(paletteHolds);
  return (
    palette && {
      palette,
      notes:
        text && palette.primary !== text
          ? [
              `Text is ${palette.primary}, ${across && palette.primary === base.primary ? `Clover's own on a ${theme} ground` : `a ${theme === "dark" ? "lighter" : "darker"} step of ${across ? "Clover's own" : text}`}: ${text} is ${said(ratio(text, ground))} on ${ground}, and text, or the quieter text Clover mixes from it, needs ${WORDS}:1 there and on a row under the pointer.`,
            ]
          : [],
    }
  );
};

/**
 * Families as CSS reads them. One with a word that starts with a digit ("Source Serif 4")
 * is a name only in quotation marks, which a person who names it leaves out.
 */
const named = (families: unknown): unknown =>
  typeof families === "string"
    ? families
        .split(",")
        .map((each) => each.trim())
        .map((each) => (/^[^"']*(^|\s)\d/.test(each) ? `"${each}"` : each))
        .join(", ")
    : families;

/** How a look that names no theme is worn where a host has one. */
const WORN_IN_HOSTS =
  "With no `theme`, a conversation's view is light or dark as the app is, and a page on the web is light.";

export interface Restyled {
  /** What the page wears: left out where nothing was asked, or where it does not hold. */
  styling?: Asked;
  /** What was done with what was asked, for the model to pass on. */
  notes: string[];
  /**
   * Those of them that are so on a page of someone's own, which is light where the look
   * says neither light nor dark: how it is worn in a dark host is not its files' to say.
   */
  onPage: string[];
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

/** The first darker step of an accent that rings on a ground and fills under a glyph. */
export const darkerOf = (accent: string, { ground, glyph }: Grounds) =>
  steps(accent, DARKER, BLACK).find(
    (each) => ratio(each, ground) >= RING && ratio(glyph, each) >= WORDS,
  );

/** An accent as a palette wears it, with what was done to keep WCAG; or why it cannot be. */
type Worn = { look: Styling; notes: string[] } | { refused: string };

const accentIn = (
  color: string,
  theme: Theme,
  grounds: Grounds = GROUNDS[theme],
): Worn => {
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
            `In a dark view the accent is ${worn}, a lighter step of ${color}: ${color} is ${said(ratio(color, grounds.ground))} there, and ${worn} keeps ${WORDS}:1.`,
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
    const holds = darkerOf(color, grounds);
    return {
      refused: `${color} is ${said(ratio(color, grounds.ground))} against ${grounds === GROUNDS.light ? "Clover's light ground, " : "the background, "}${grounds.ground}, where a ring or what marks a choice needs ${RING}:1 (WCAG 1.4.11): give a darker one${holds ? `, as ${holds}` : ""}.`,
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
  /** Those only a host's theme makes so, light or dark. */
  let hosted: string[] = [];
  if (!asked || typeof asked !== "object" || Array.isArray(asked)) {
    wrong(
      "styling",
      '`styling` is a look the user asked for: { "accent": "#4e2a84", "background": "#faf6ee", "font": "Georgia, serif" }, any of what it takes.',
    );
    return { notes, onPage: notes };
  }
  const given = asked as Record<string, unknown>;
  let held = true;
  const refuse = (at: string, says: string) => {
    held = false;
    wrong(at, says);
  };
  for (const name of Object.keys(given))
    if (!(STYLING_TAKES as readonly string[]).includes(name))
      refuse(`styling.${name}`, TAKEN);

  const { theme, accent, background, text } = given;
  const [font, titleFont] = [named(given.font), named(given.titleFont)];
  const themed = theme === undefined || theme === "dark" || theme === "light";
  if (!themed)
    refuse(
      "styling.theme",
      '`theme` is "dark" or "light". Left out, the view follows the host\'s.',
    );
  // Whether what the colors are held to is known: each that is given, and the theme.
  let known = themed;
  const colors = Object.fromEntries(
    Object.entries({ accent, background, text }).map(([name, color]) => {
      const hex = typeof color === "string" && GIVEN.test(color);
      if (color !== undefined && !hex) {
        known = false;
        refuse(
          `styling.${name}`,
          `\`${name}\` is a color as a hex, #4e2a84, so its contrast can be worked out.`,
        );
      }
      return [name, hex ? six(color) : undefined];
    }),
  );
  for (const [name, families] of Object.entries({ font, titleFont }))
    if (families !== undefined && !fontHolds(families))
      refuse(
        `styling.${name}`,
        `\`${name}\` is a font family or several, as CSS lists them, in letters, digits, spaces and hyphens, ${MOST_FONT} characters at most: "Georgia, serif".`,
      );
  // What else is wrong is said with the rest, so it is all put right at once.
  if (!known) return { notes: [], onPage: [] };

  const fonted = {
    ...(fontHolds(font) && { font }),
    ...(fontHolds(titleFont) && { titleFont }),
  };
  const color = colors.accent;
  const own = colors.background ?? colors.text;
  // A site's own ground says which theme it is: dark, where white reads on it. Its text
  // alone says so only where it is light itself: a gray or a red is as often on white.
  const inferred = (): Theme | undefined => {
    if (colors.background)
      return ratio(colors.background, "#ffffff") >
        ratio(colors.background, "#000000")
        ? "dark"
        : "light";
    if (!colors.text) return undefined;
    return luminance(colors.text) >= 0.5 ? "dark" : "light";
  };
  const chosen: Theme | undefined =
    theme === "dark" || theme === "light" ? theme : inferred();
  let styling: Asked = { ...(chosen && { theme: chosen }), ...fonted };
  if (own && chosen) {
    const made = paletteIn(chosen, colors.background, colors.text);
    if (!made)
      refuse(
        colors.background ? "styling.background" : "styling.text",
        colors.background
          ? `No ${chosen === "dark" ? "light" : "dark"} text keeps ${WORDS}:1 on ${colors.background} and on a row under the pointer there (WCAG 1.4.3): give a ${chosen === "dark" ? "darker" : "lighter"} background${theme ? ", or leave out `theme`" : ""}.`
          : `${colors.text} does not read on Clover's ${chosen} ground: give a \`background\` with it.`,
      );
    else {
      const { palette } = made;
      const grounds = groundsOf({ theme: chosen, palette });
      const base = chosen === "dark" ? DARK_PALETTE : LIGHT_PALETTE;
      let worn = accentIn(color ?? base.accent, chosen, grounds);
      // Clover's own accent, where none was asked for, is worn at a step that rings.
      if ("refused" in worn && !color)
        worn = accentIn(
          steps(base.accent, DARKER, BLACK).find(
            (each) => ratio(each, grounds.ground) >= RING,
          )!,
          chosen,
          grounds,
        );
      if ("refused" in worn) refuse("styling.accent", worn.refused);
      else {
        styling = { theme: chosen, palette, ...worn.look, ...fonted };
        notes.push(
          ...(theme === undefined && !colors.background && chosen === "dark"
            ? [
                `Text this light is on Clover's dark ground, ${palette.secondary}: give the site's own as \`background\`.`,
              ]
            : []),
          ...made.notes,
          ...(color ? worn.notes : []),
        );
      }
    }
  } else if (color && chosen) {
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
    const [here, there] = ["notes" in light ? light.notes : [], dark.notes];
    hosted = [WORN_IN_HOSTS, ...there.filter((each) => !here.includes(each))];
    notes.push(
      WORN_IN_HOSTS,
      ...("refused" in light
        ? [
            `${light.refused} Until then a light view shows Clover's own accent, and a dark one wears it.`,
          ]
        : light.notes),
      ...dark.notes,
    );
  }
  const unknown = [
    ...new Set(
      Object.values(fonted)
        .filter((each) => !fontLoads(each))
        .map((each) => each.split(",")[0].trim()),
    ),
  ];
  if (unknown.length)
    notes.push(
      unknown.length > 1
        ? `${unknown.join(" and ")} show where a person's computer or the page has them, and the next in their lists where not.`
        : `${unknown[0]} shows where a person's computer or the page has it, and the next in its list where not.`,
    );
  if (!held) return { notes: [], onPage: [] };
  const onPage = notes.filter((each) => !hosted.includes(each));
  // What is handed on holds as the app holds it, or nothing is.
  const worn = askedHolds(styling);
  if (!worn) {
    wrong("styling", "This look does not keep WCAG's contrast: give another.");
    return { notes: [], onPage: [] };
  }
  return isLooks(worn) || Object.keys(worn).length
    ? { styling: worn, notes, onPage }
    : { notes, onPage };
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
  return fill && ratio(fill, groundsOf(look).ground) >= RING
    ? { ...rest, accent: fill, accentText }
    : { ...rest, accent, accentText, highContrast: true };
};

/** The dark palette's colors that are not Clover's own, which a dark page sets. */
const DARK_OWN = Object.fromEntries(
  Object.entries(DARK_PALETTE).filter(
    ([name, value]) =>
      LIGHT_PALETTE[name as keyof typeof LIGHT_PALETTE] !== value,
  ),
);

/** The look a page wears: with none said of light or dark, it is a light page's. */
export const ofPage = (asked: Asked): Styling =>
  pageLook(isLooks(asked) ? asked.light : asked);

/** A look as a page's CSS says it: what Clover reads, and what the page has itself. */
export interface LookCss {
  /** The ground and the text on it, where the look has one of its own. */
  ground: string[];
  /** Clover's colors, as its custom properties. */
  colors: string[];
  font?: string;
  titleFont?: string;
}

/**
 * A page's look (`ofPage`) as the CSS a page of someone's own would write for it: Clover
 * reads its colors from custom properties and its font from the page. A color that is
 * Clover's own is not said, so a light look with no accent says none, but on a page that
 * is dark itself (`around`: the docs'). An accent comes with its text's color, as a page
 * may have set one of its own; in the higher-contrast mode, the text's.
 */
export const cssOf = (look: Styling, around: Theme = "light"): LookCss => {
  const { theme, accent, accentText, font, titleFont, palette } = look;
  const dark = theme === "dark";
  const lit = !dark && around === "dark" ? LIGHT_PALETTE : undefined;
  const colors: Record<string, string> = {
    ...(dark ? DARK_OWN : lit),
    ...palette,
    ...(accent && {
      accent,
      "accent-text": accentText ?? "var(--clover-color-primary, #1a1d1e)",
    }),
  };
  const own = palette ?? (dark ? DARK_PALETTE : lit);
  const [ground, text] = own ? [own.secondary, own.primary] : [];
  return {
    ground: ground
      ? [
          `color-scheme: ${dark ? "dark" : "light"}`,
          `background: ${ground}`,
          `color: ${text}`,
        ]
      : [],
    colors: Object.entries(colors).map(
      ([name, value]) => `--clover-color-${name}: ${value}`,
    ),
    ...(font && { font }),
    ...(titleFont && { titleFont }),
  };
};
