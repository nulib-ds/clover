import { type Layout, isViewer } from "docs/lib/compose/layout";
import { cssOf, ofPage, restyle } from "docs/lib/compose/look";
import { hasBox, marksIn } from "docs/lib/compose/space";
import type { CodeNode, CodeTree } from "docs/lib/live-code";

import { fontSheets, webFonts } from "../../../packages/clover/mcp/src/fonts";
import {
  LAYOUTS_CLASS,
  LAYOUT_CLASS,
  LINK_RULES,
  LOOK_CLASS,
  TITLE_COLOR,
  MARKED_RULES,
  TITLE_RULES,
  layoutRules,
  ringRule,
  layered,
  paletteRules,
  titleRules,
} from "../../../packages/clover/mcp/src/sheet";
import type { Theme } from "../../../packages/clover/mcp/src/styling";
import type { Styling } from "../../../packages/clover/mcp/src/wire";

/**
 * A layout's stylesheet: how its words look (`sheet.ts`), and the look it was asked for
 * (`look.ts`), as CSS that goes with its code. Its own `style`s are the markup's, or, in
 * an export, classes after these (`export.ts`).
 */

/** Its file, which a layout's code loads from beside it. */
export const STYLESHEET = "clover-layout.css";

/** What it says over the rules of a look. */
const LOOK = "/* Its look: Clover takes its colors and its font from here. */";

/** What it says of itself, over its rules. */
const SAYS = `/* ${STYLESHEET}: how the layout's words look, and its look. */`;

/** The look a layout has in a page, or none. */
export function lookOf({ styling }: Layout): Styling | undefined {
  const asked = styling && restyle(styling, () => {}).styling;
  return asked && ofPage(asked);
}

/**
 * Whether a layout asks for an accent by itself, a site's one color, which its title then
 * wears where the look has it: never the dark palette's own, which a dark look is given
 * with none asked for.
 */
export const isAccented = ({ styling }: Layout): boolean =>
  Boolean(styling?.accent && !styling.background && !styling.text);

/** The stylesheets a look's fonts load, where they are open ones (`fonts.ts`). */
export const fontsOf = (look: Styling): string[] =>
  webFonts(look).flatMap(fontSheets);

const rule = (selector: string, declarations: string[]) =>
  [`${selector} {`, ...declarations.map((each) => `  ${each};`), "}"].join(
    "\n",
  );

/** What a look says of the page it is on: its ground, Clover's colors, and its text. */
export function declarationsOf(
  look: Styling,
  fallback = "",
  around?: Theme,
): string[] {
  const { ground, colors, font } = cssOf(look, around);
  return [
    ...ground,
    ...colors,
    ...(font ? [`font-family: ${font}${fallback}`] : []),
  ];
}

/** Where a look is worn: on what a selector finds, or, with none, a page of its own. */
interface Worn {
  scope?: string;
  /** Whether its title wears the accent (`isAccented`). */
  accented: boolean;
  /** Whether its links take their ring here (`ringRule`): a layout's have it in its sheet. */
  ringed?: boolean;
  /** What follows a font it asks for, on a page of its own. */
  fallback?: string;
  /** The page's own theme, where it is known: the docs'. Light otherwise. */
  around?: Theme;
}

/**
 * And of what is on it: its titles' font and their color, its links, and a palette's
 * needs. In a page of someone else's, titles take a look's font and its text's color from
 * around them, where a page's own rule for its headings would keep its own.
 */
export function rulesOf(
  look: Styling,
  { scope = "", accented, ringed, fallback = "", around }: Worn,
): string[] {
  const { font, titleFont, palette, accent } = look;
  const { ground, colors } = cssOf(look, around);
  const inherited = scope ? "inherit" : undefined;
  return [
    ...titleRules(scope, {
      font: titleFont ? `${titleFont}${fallback}` : font && inherited,
      color:
        accented && accent
          ? TITLE_COLOR
          : ground.length
            ? inherited
            : undefined,
    }),
    // A page of Clover's own has its links' color already (`PAGE_RULES`).
    ...(scope && colors.length ? [`${scope}${LINK_RULES}`] : []),
    ...(ringed && colors.length ? [layered(ringRule(scope))] : []),
    ...(palette ? paletteRules(scope) : []),
  ];
}

/**
 * A look on one layout alone, by a class that finds it, wherever it is on a page: on a
 * ground of its own, a layout of parts keeps its words in from its edges (`inset`), as
 * the Viewer's templates do theirs. Several side by side are on one ground, which is
 * around them all. The layout's own rule is one class, so a class of the page's on it
 * comes first where its stylesheet is loaded after this one, as does the one its `style`
 * is written as. What is on it is found by no more than its own name (`:where()`), so any
 * class does.
 */
export function lookRules(
  look: Styling,
  name: string,
  { inset, ...worn }: Omit<Worn, "scope"> & { inset: boolean },
): string[] {
  const said = declarationsOf(look, "", worn.around);
  return [
    ...(said.length
      ? [
          `${LOOK}\n${rule(`.${name}`, [
            ...said,
            ...(inset && cssOf(look, worn.around).ground.length
              ? ["padding: var(--clover-inset, 1.618rem)"]
              : []),
          ])}`,
        ]
      : []),
    ...rulesOf(look, { scope: `:where(.${name}) `, ...worn }),
  ];
}

/** Whether a layout's words are kept in from its ground's edges: the Viewer has its own room. */
export const insets = (layout: Layout) =>
  !isViewer(layout) || Boolean(layout.resources);

/**
 * The stylesheet of a layout wherever it goes, held to it by its class: nothing for the
 * Viewer in Clover's own colors, whose template has all it needs, and for a part by
 * itself (`hasBox`) only what it is marked with.
 */
export function stylesheetRules(layout: Layout): string[] {
  const look = lookOf(layout);
  const marks = marksIn(layout);
  const words = hasBox(layout)
    ? `${TITLE_RULES}\n\n${layoutRules(marks)}`
    : marks.map((mark) => MARKED_RULES[mark]).join("\n\n");
  return [
    ...(look
      ? fontsOf(look).map((address) => `@import url("${address}");`)
      : []),
    ...(words ? [layered(words)] : []),
    ...(look
      ? lookRules(
          look,
          layout.resources
            ? LAYOUTS_CLASS
            : isViewer(layout)
              ? LOOK_CLASS
              : LAYOUT_CLASS,
          {
            inset: insets(layout),
            accented: isAccented(layout),
            ringed: isViewer(layout),
          },
        )
      : []),
  ];
}

/** The views, which hold their room on the page before they have loaded. */
const VIEWS = new Set([
  "clover-body",
  "clover-canvas",
  "clover-timeline",
  "clover-scene",
  "clover-pdf",
]);

/**
 * That a part with nothing to show for a resource takes no room, for each that may have
 * nothing, by its element's name: those in the Root or in an element of the page's own,
 * which are spaced apart (`space.ts`). In HTML such a part leaves its element there,
 * empty, and a space on each side of it, where React's leaves nothing. Nothing is said
 * where a layout has no such part.
 */
export function emptyRule({ nodes }: Pick<CodeTree, "nodes">): string[] {
  const names = new Set<string>();
  const walk = (node: CodeNode, apart: boolean) => {
    const part = node.html.startsWith("clover-");
    if (part && apart && !node.children?.length && !VIEWS.has(node.html))
      names.add(`${node.html}:empty`);
    const own = !part || node.html === "clover-root";
    node.children?.forEach((child) => walk(child, own));
  };
  nodes.forEach((node) => walk(node, false));
  if (!names.size) return [];
  return [
    `/* A part with nothing to show takes no room. */\n${[...names].join(",\n")} {\n  display: none;\n}`,
  ];
}

/**
 * It as a file, or nothing for a layout with none: for the elements' code, given its
 * `tree`, with what they need besides (`emptyRule`).
 */
export function stylesheetOf(
  layout: Layout,
  tree?: Pick<CodeTree, "nodes">,
): string | undefined {
  const rules = stylesheetRules(layout);
  return rules.length
    ? [SAYS, ...rules, ...(tree ? emptyRule(tree) : [])].join("\n\n")
    : undefined;
}
