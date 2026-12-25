import {
  type Color,
  type Variables,
  groundsIn,
  over,
  readColor,
  written,
} from "docs/lib/compose/color";
import type { Issue, Layout, LayoutNode, Props } from "docs/lib/compose/layout";
import { darkerOf, ofPage, restyle } from "docs/lib/compose/look";
import { once } from "docs/lib/compose/nodes";
import { reactProperty } from "docs/lib/live-code";

import {
  DARK_PALETTE,
  GROUNDS,
  LIGHT_PALETTE,
  RING,
  type Theme,
  WORDS,
  ratio,
  said,
} from "../../../packages/clover/mcp/src/styling";

/**
 * What a layout's own colors do to its text (WCAG 1.4.3). A `style` may set any, and is
 * never refused (Mat, 2026-12-10: "no limits"), so one that cannot be read is said, at
 * its place, with the way that holds: a color of the text's own, or `styling`, which every
 * part of Clover's takes its colors from. One that cannot be told here, a page's own
 * variable or a picture, is said to be unchecked, never passed over (2026-12-22: a title
 * of 1.1:1 on `lemonchiffon` was).
 */

/** What is around a node: what is behind it, its text's color, and the variables set. */
interface Around {
  /** One color, or each a gradient goes through; none where it cannot be told. */
  grounds?: string[];
  /** As it is set, over whatever is behind it; none where it cannot be told. */
  text?: Color;
  /** Clover's own among them, as the page's look gives them. */
  variables: Variables;
}

/** The variable Clover's own text takes its color from. */
const PRIMARY = "var(--clover-color-primary)";

/** Where a color is hardest to read: over which of the grounds, as what, and how clear. */
const worstOf = (color: Color, grounds: string[]) =>
  grounds
    .map((ground) => {
      const shown = over(color, ground);
      return { ground, shown, clear: ratio(shown, ground) };
    })
    .sort((one, other) => one.clear - other.clear)[0];

/** The nearest gray that reads on every ground: what to give in a faint color's place. */
const readable = (grounds: string[]) =>
  [LIGHT_PALETTE.primary, "#ffffff", "#000000"].find((each) =>
    grounds.every((ground) => ratio(each, ground) >= WORDS),
  );

/** The parts whose words are Clover's own color, on whatever ground they are put. */
const KEEPS = new Set([
  "About",
  "Annotations",
  "Collection",
  "Contents",
  "Download",
  "Items",
  "Panel",
  "Position",
  "Search",
  "Transcript",
]);

/** And those that paint a ground of their own under theirs. */
const GROUNDED = new Set([
  "Body",
  "Canvas",
  "CollectionSelect",
  "Map",
  "PanelToggle",
  "Pdf",
  "Scene",
  "Timeline",
]);

/** The parts whose words are in a node, each once: those that keep Clover's color, and the rest. */
interface Words {
  keeping: readonly string[];
  around: readonly string[];
}
const wordsOf = once((node): Words => {
  if ("part" in node && (KEEPS.has(node.part) || GROUNDED.has(node.part)))
    return { keeping: KEEPS.has(node.part) ? [node.part] : [], around: [] };
  const inside = (node.children ?? []).map(wordsOf);
  return {
    keeping: [...new Set(inside.flatMap((each) => each.keeping))],
    around: [
      ...new Set([
        ...("part" in node ? [node.part] : []),
        ...inside.flatMap((each) => each.around),
      ]),
    ],
  };
});

/** The palette a layout's page wears, light where nothing says which. */
const paletteOf = (layout: Layout, theme?: Theme) => {
  const asked =
    layout.styling && restyle({ theme, ...layout.styling }, () => {}).styling;
  const look = asked && ofPage(asked);
  return {
    accent: look?.accentText ?? look?.accent ?? LIGHT_PALETTE["accent-text"],
    ...(look?.palette ??
      ((look?.theme ?? theme) === "dark" ? DARK_PALETTE : LIGHT_PALETTE)),
  };
};

/**
 * Whether the colors a layout sets itself read on a light page and not on a dark one: a
 * band of cream, under a dark theme's white words. They were chosen for a page, which is
 * light unless its look says, so where a theme is not the layout's to say, a
 * conversation's or the docs', such a layout is shown in light.
 */
export const readsInLight = (layout: Layout): boolean =>
  colorNotes(layout, "dark").length > colorNotes(layout, "light").length;

/** Clover's colors as variables, as a page of the layout's look has them. */
const variablesOf = (palette: ReturnType<typeof paletteOf>): Variables =>
  Object.fromEntries(
    Object.entries(palette).flatMap(([name, color]) =>
      typeof color === "string" ? [[`--clover-color-${name}`, color]] : [],
    ),
  );

/** Whether a node's style gives it a ground of its own, one that can be told or not. */
export const hasGround = (style: Props): boolean =>
  ["#ffffff", "#000000"].some(
    (page) => groundsIn(named(style), [page], {})?.join() !== page,
  );

/**
 * Whether the words Clover colors itself, a link and a title in the accent, and quieter
 * ones, as a file's format after its link, read on the ground a node's style gives them: on
 * one it cannot tell, they may not, and where none is given, they do.
 */
export const cloverReads = (layout: Layout, style: Props): boolean => {
  const page = ["#ffffff"];
  const palette = paletteOf(layout);
  const grounds = groundsIn(named(style), page, variablesOf(palette));
  return grounds === page
    ? true
    : !!grounds?.every((ground) =>
        [palette.accent, palette["primary-muted"]].every(
          (each) => ratio(each, ground) >= WORDS,
        ),
      );
};

/** A style by the names React gives its properties, however it was written. */
const named = (style: object): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(style).map(([name, value]) => [reactProperty(name), value]),
  );

/** A color that is the text's around it, as CSS says so. */
const INHERITED = /^(inherit|unset|revert(-layer)?|currentcolor)$/i;

/**
 * What each color a layout sets itself does to the text on it, in the theme the page has:
 * light, or, where a conversation's is dark, dark.
 */
export function colorNotes(layout: Layout, theme?: Theme): Issue[] {
  const notes: Issue[] = [];
  const palette = paletteOf(layout, theme);
  const page: Around = {
    grounds: [palette.secondary],
    text: readColor(palette.primary),
    variables: variablesOf(palette),
  };

  const read = (
    props: Props | undefined,
    around: Around,
    at: string,
    words: () => Words,
  ): Around => {
    const style = props?.style;
    if (!style || typeof style !== "object") return around;
    const own = named(style);
    const variables: Variables = {
      ...around.variables,
      ...Object.fromEntries(
        Object.entries(own)
          .filter(([name]) => name.startsWith("--"))
          .map(([name, value]) => [name, written(value, around.variables)]),
      ),
    };
    const grounds = groundsIn(own, around.grounds, variables);
    const color = written(own.color, variables);
    const text =
      own.color === undefined || INHERITED.test(color)
        ? around.text
        : readColor(color);
    const next: Around = { grounds, text, variables };
    const say = (says: string) =>
      notes.push({ level: "note", at: `${at}.style`, says });
    const { keeping, around: others } = words();
    const ground = own.background ?? own.backgroundImage ?? own.backgroundColor;
    const grounded = ground !== undefined;
    // What a page alone can tell is the page's to check.
    const untold = [
      ...(grounded &&
      around.grounds &&
      !grounds &&
      (others.length || keeping.length)
        ? [`background \`${ground}\``]
        : []),
      ...(own.color !== undefined && !text && others.length
        ? [`color \`${own.color}\``]
        : []),
    ];
    if (untold.length)
      say(
        `The ${untold.join(" and the ")} cannot be told here, so the text was not checked: it needs ${WORDS}:1 (WCAG 1.4.3). A color written out is checked.`,
      );
    if (!grounds) return next;

    const primary = readColor(written(PRIMARY, variables));
    const kept = primary && worstOf(primary, grounds);
    if (keeping.length && grounded && kept && kept.clear < WORDS)
      say(
        `${keeping.join(", ")} ${keeping.length > 1 ? "keep" : "keeps"} Clover's own colors on this background: ${keeping.length > 1 ? "their" : "its"} text, ${kept.shown}, is ${said(kept.clear)} on ${kept.ground}, where text needs ${WORDS}:1 (WCAG 1.4.3). Give it as \`styling\`, { "background": "${kept.ground}" }, and Clover takes its colors from it.`,
      );
    const set = text && worstOf(text, grounds);
    if (
      others.length &&
      (grounded || own.color !== undefined) &&
      set &&
      set.clear < WORDS
    ) {
      const reads = readable(grounds);
      say(
        `Text here is ${set.shown} on ${set.ground}, ${said(set.clear)}, where it needs ${WORDS}:1 (WCAG 1.4.3): ${reads ? `${reads} reads` : "no one color reads on all of it"}.`,
      );
    }
    const asked = readColor(written(own["--clover-color-accent"], variables));
    const accent = asked && worstOf(asked, grounds);
    if (
      accent &&
      (accent.clear < RING || ratio("#ffffff", accent.shown) < WORDS)
    ) {
      const rings = accent.clear >= RING;
      const holds = rings
        ? accent.shown
        : darkerOf(accent.shown, { ...GROUNDS.light, ground: accent.ground });
      say(
        `The accent ${accent.shown} is ${said(accent.clear)} on ${accent.ground} and ${said(ratio("#ffffff", accent.shown))} under a control's white glyph, which need ${RING}:1 and ${WORDS}:1${holds ? `: give ${rings ? "it" : "a darker one"} as \`styling\`, { "accent": "${holds}" }, which wears it so both hold.` : "."}`,
      );
    }
    return next;
  };

  if ("viewer" in layout) {
    read(layout.viewer.props, page, "viewer.props", () => ({
      keeping: ["The Viewer"],
      around: [],
    }));
    return notes;
  }
  const walk = (nodes: LayoutNode[], around: Around, at: string): void =>
    nodes.forEach((node, index) => {
      const here = `${at}[${index}]`;
      const next = read(node.props, around, `${here}.props`, () =>
        wordsOf(node),
      );
      walk(node.children ?? [], next, `${here}.children`);
    });
  const root = read(layout.root || undefined, page, "root", () =>
    wordsOf({ element: "div", children: layout.parts }),
  );
  walk(layout.parts, root, "parts");
  return notes;
}
