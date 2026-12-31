/*
 * How a composed layout's words look: the hierarchy that goes with the spaces the engine
 * gives it (`docs/lib/compose/space.ts`). Type is the page's, never a part's (Mat,
 * 2026-11-01: "leave size to the page"), so none of this is in a layout's own `style`: it
 * is a stylesheet, for the pages Clover writes itself, a conversation's (`viewer/`) and
 * an export's `index.html`, and for the layout wherever it goes (`clover-layout.css`).
 * It follows the templates and the docs' Composing layout, and adds nothing to them (Mat,
 * 2026-12-22: "this should follow some of our basic rules from the default, document, and
 * gallery components. it should be grounded, legible, white space focused."):
 *
 *   - Titles are the templates': regular weight, their lines close, a step of the golden
 *     scale a level, so size tells a title from text and one level from the next.
 *   - Text is held to a measure, about 75 characters a line, and a link in it is in the
 *     text accent, as Clover's own are.
 *   - A record's facts are rows on hairlines, the label small, its value beside it where
 *     there is room and under it where there is not: no frame, fill or shadow
 *     (Mat, 2026-11-04: "remove this faux container"). What follows them lines up with
 *     their values.
 *   - The attribution is small, after the rest. Text keeps the color around it, so a
 *     layout's own `color` holds for all it is on.
 *
 * All of it is in Clover's own layer, so any rule of a site's comes before it, and a
 * layout's own `style` before both. The page's rules have no specificity, so Clover's
 * parts keep their own; a layout's reach what it places itself, never what a Panel has
 * inside it (`own`), nor a Viewer, whose look is found by a class of its own.
 *
 * Plain text, imported by the engine, the server, the viewer app and the docs alike, so
 * a conversation, an export and an example look the same. A file of it is a person's to
 * read and change, so each group of rules says what it is for.
 */

/** The class a layout's Root carries, by which its rules find it. */
export const LAYOUT_CLASS = "clover-layout";

/** The class a Viewer carries where it wears a look: its words are its template's. */
export const LOOK_CLASS = "clover-look";

/** The class around several side by side, which wears their look: one ground for all. */
export const LAYOUTS_CLASS = "clover-layouts";

/** And one the engine puts around neighbors that belong together (`space.ts`). */
export const GROUP_CLASS = "clover-group";

/** And one it gives a box of the layout's own whose words are centered. */
export const CENTERED_CLASS = "clover-centered";

/** And one it gives a box, or a part, on whose own ground Clover's colors do not read. */
export const ONE_COLOR_CLASS = "clover-one-color";

/** And one it gives a part held to a height, which what it shows is held to with it. */
export const FITTED_CLASS = "clover-fitted";

/** And one it gives a view with a class of the page's own, which may say how tall it is. */
export const VIEW_CLASS = "clover-view";

/** A Split whose words go under its view where they do not fit beside it. */
export const UNDER_CLASS = "clover-under";
/** The words' pane, where it scrolls beside the view, and where it keeps an inset from it. */
export const UNDER_BOX_CLASS = "clover-under-box";
export const UNDER_INSET_CLASS = "clover-under-inset";

/** And one of a record's links after its facts: a row like theirs, in line with their values. */
export const LINKS_CLASS = "clover-links";

/**
 * What holds a story: the view, in sight in its first box, and in its second the passages
 * that move it as they are read (`Passage`).
 */
export const STORY_CLASS = "clover-story";

/** And what its first box is, where the view is right in it: as tall as the picture, all of it. */
export const HELD_CLASS = "clover-story-view";

/** And the box of the words under the view in it, the work's credit say (`underView`, `space.ts`). */
export const HELD_WORDS_CLASS = "clover-story-words";

/** The longest a line of running text goes: about 75 characters. */
export const MEASURE = "38.2rem";

/** The room a label takes beside its value: the golden share, of the measure at most. */
const LABELS = "min(38.2%, 14.6rem)";

/** The narrowest a row of facts is before a value goes under its label. */
const BESIDE = "30rem";

/** The line over a row of a record. */
const HAIRLINE = "1px solid var(--clover-color-secondary-muted, #e6e8eb)";

/*
 * In HTML a part is an element with what it shows in it, where React's is what it shows.
 * A `style` or a class a page gives a part is its element's there, so a size is set on
 * that too, by its name, and what is in it takes what it has: one a layout gives a title
 * was lost to these rules until 2026-12-22, as they found the heading inside.
 */

/** The headings, and the element of a part that shows its text as one. */
const HEADINGS = "h1, h2, h3, h4, h5, h6";
const HEADED = '[as^="h"]';

/** A heading in such an element. */
const HEADING_IN = `:where(${HEADED}) > :is(${HEADINGS})`;

/** A rule's subject, where the layout places it itself. */
const placed = (...subjects: string[]) =>
  `.${LAYOUT_CLASS} :is(${subjects.join(", ")}):not(.clover-panel *)`;

/** A part's own class, and that with its element's name. */
const own = (...names: string[]) =>
  placed(...names.map((name) => `.clover-${name}`));
const sized = (...names: string[]) =>
  placed(...names.flatMap((name) => [`.clover-${name}`, `clover-${name}`]));

const FACTS = own("metadata", "required-statement");

/** What a record links to, after its facts. */
const LINKS = ["homepage", "see-also", "rendering", "part-of", "rights", "id"];

/** The parts whose text a layout's rules give a size, or a line a length. */
const SIZED = ["summary", "value", "required-statement", ...LINKS];

/** The parts that are words on whatever ground is around them. */
const WORDED = [
  "label",
  "summary",
  "value",
  "metadata",
  "required-statement",
  "provider",
  "read-more",
  ...LINKS,
];

/** Parts by their class and, in HTML, their element. */
const either = (...names: string[]) =>
  names.flatMap((name) => [`.clover-${name}`, `clover-${name}`]).join(", ");

/**
 * The ring of a link the keyboard is on. A browser's own is a color of its choosing, which
 * a layout's ground may hide: Safari's was 1.2:1 on a gray (2026-12-22). A link's color
 * always reads on what it is on, so its ring takes that. A part of Clover's with a ring of
 * its own has that one.
 */
export const ringRule = (within: string) => `${within}:where(a:focus-visible) {
  outline: 2px solid currentcolor;
  outline-offset: 2px;
}`;

/** Text in the accent, as Clover's own styles read it. */
const ACCENT_TEXT =
  "var(--clover-color-accent-text, var(--clover-accent-text-fallback, var(--clover-color-accent, #0065c3)))";

/**
 * Titles by level, and links, everywhere on a page, or in `within`: any rule of a page's
 * wins.
 */
const titles = (within = "") => {
  const at = (...names: string[]) => `${within}:where(${names.join(", ")})`;
  const level = (name: string) => at(name, `[as="${name}"]`);
  return `/* Titles: a size for each level. */
${at(HEADINGS, "p")} {
  margin: 0;
}

/* The paragraphs of one text, as a story or a record's description has them, stand apart. */
${at("p:not([class]) + p:not([class])")} {
  margin-block-start: var(--clover-space-s);
}

${at(HEADINGS, HEADED)} {
  font-size: 1rem;
  font-weight: var(--clover-title-weight, 400);
  line-height: 1.25;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

${level("h1")} {
  font-size: clamp(1.618rem, 4.236vw, 2.618rem);
}

${level("h2")} {
  font-size: clamp(1.382rem, 2.618vw, 1.618rem);
}

${level("h3")} {
  font-size: 1.236rem;
}

${level("h4")} {
  font-size: 1.146rem;
}

/* In HTML, a title's element has its size, and the heading in it takes that. */
${within}${HEADING_IN} {
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
}

/* Links in running text, underlined whatever a page's reset does (WCAG 1.4.1), and the ring of one the keyboard is on, in the color it has. */
${at("a")} {
  color: ${ACCENT_TEXT};
  text-decoration-line: underline;
}

${ringRule(within)}`;
};

/**
 * A link where a look has colors of its own, whose ground a page's own rule for links was
 * not written for: one that carries no class, as a record's own words have it.
 */
export const LINK_RULES = `a:not([class]) {
  color: ${ACCENT_TEXT};
}`;

/** A work's title, as a heading: the Viewer's, in its template, or one a layout places. */
const WORK_TITLE = [
  `:where(.clover-template-title, .clover-label, .clover-value):is(${HEADINGS})`,
  `:where(clover-label${HEADED}, clover-value${HEADED})`,
];

/**
 * A look's titles, in `scope`: their font and their color, where it says either. Each rule
 * weighs no more than a heading's name, so one of the page's that finds a title by a
 * class comes first, as does a `style` or a class the layout gives it.
 */
export const titleRules = (
  scope: string,
  { font, color }: { font?: string; color?: string },
): string[] => {
  const rule = (subjects: string[], declarations: string[]) =>
    `${subjects.map((each) => `${scope}${each}`).join(",\n")} {\n${declarations.map((each) => `  ${each};\n`).join("")}}`;
  const taken = [
    ...(font ? ["font-family: inherit"] : []),
    ...(color ? ["color: inherit"] : []),
  ];
  return [
    ...(font
      ? [
          rule(
            [`:is(${HEADINGS})`, `:where(.clover-title, ${HEADED})`],
            [`font-family: ${font}`],
          ),
        ]
      : []),
    ...(color ? [rule(WORK_TITLE, [`color: ${color}`])] : []),
    ...(taken.length ? [rule([HEADING_IN], taken)] : []),
  ];
};

/**
 * What a color asked for by itself, with no ground and no text of its own, gives a title:
 * it is the site's, and shows there, as a site's does, where it was otherwise on links and
 * what is chosen, and a view with neither showed none of it. A step of it, where it needs
 * one to read as text; in the higher-contrast mode, the text's color.
 */
export const TITLE_COLOR = ACCENT_TEXT;

/**
 * A box of words that scrolls takes focus itself, for the keyboard (`reachable`,
 * `space.ts`). Its ring is inside its edge, as the box clips what is out of it.
 */
const REACHED_RULES = `/* A box of words that scrolls, where the keyboard's focus is in it. */
.${LAYOUT_CLASS} :is([role="group"], aside, nav, section)[tabindex="0"]:focus-visible {
  outline-offset: -2px;
}`;

/** The titles of a page Clover writes itself. */
export const PAGE_RULES = titles();

/** And a layout's own, on a page of someone else's, whose rules for them come first. */
export const TITLE_RULES = titles(`:where(.${LAYOUT_CLASS}) `);

/**
 * What Clover tints under words: a row that is chosen, wherever it lists what can be, and
 * a field's clear button. In one `:is()`, which passes over a selector a browser does not
 * have (`:has()`, Firefox before 121), where a list is lost with it.
 */
const TINTED = `:is(${[
  ...["annotations-entry", "canvas-choice-entry", "contents-entry"].map(
    (name) => `.clover-${name}[data-selected="true"]`,
  ),
  '.clover-transcript-cue[data-selected="true"] > label',
  '.clover-content-search-hit[data-selected="true"]',
  '.clover-contents-row[data-current="true"]:has(> .clover-contents-steps)',
  ".clover-canvas-menu .clover-canvas-chapters-item[data-selected]",
  "button.clover-field-pill-clear:is(:hover, :focus-visible, :active)",
].join(", ")})`;

/**
 * What a palette of a site's own needs besides its colors, in `scope`. Clover's own holds
 * what it mixes of its text and its accent, a placeholder at 65% of the text, a tint of
 * the accent under words; a site's may not, so each takes a color its text is held to
 * (`paletteHolds`, `styling.ts`). And an annotation's two edges, over a picture of any
 * color, are Clover's text and ground, one of which always shows; a site's may both be
 * near the picture's, so they take the round controls' two, and its popover with them, as
 * does what copies the words selected over a picture, whose buttons are a tint of one on
 * the other.
 */
export const paletteRules = (scope: string): string[] => [
  `/* What Clover mixes from its colors, in ones these are held to. */
${scope}.clover-field-pill-query::placeholder {
  color: var(--clover-color-primary-muted);
}`,
  `@media (forced-colors: none) {
  ${scope}${TINTED} {
    background-color: var(--clover-color-secondary-muted);
  }

  ${scope}:is(.clover-content-search-hit, .clover-transcript-cue) mark {
    background-color: transparent;
    text-decoration: underline 2px var(--clover-color-accent);
    text-underline-offset: 0.2em;
  }
}`,
  `${scope}:is(.clover-canvas-annotation, .clover-canvas-annotation-shape, .clover-canvas-text-copy) {
  --clover-color-primary: var(--clover-color-control, #1a1d1e);
  --clover-color-secondary: var(--clover-color-control-glyph, #fff);
  --clover-color-secondary-alt: var(--clover-color-control-glyph, #fff);
}`,
];

/*
 * A group of parts still empty is hidden, and shown as one of them fills. Safari does not
 * look again at a `:has()` that only asks whether something is empty, so a title that
 * came after the group did stayed hidden there (2026-12-22, WebKit 26): `> * > *`, what is
 * in a part, is what has it look.
 */
/** What shows something with nothing in it: a picture, and a view before it has loaded. */
const HOLDS = [
  "img",
  "clover-body",
  "clover-canvas",
  "clover-timeline",
  "clover-scene",
  "clover-pdf",
].join(", ");

/**
 * The rules every layout has, wherever it is. The first: neighbors that belong together, none
 * of which the resource gives anything to show, take no room, nor the space beside them.
 */
const LAYOUT_RULES = `/* A group with nothing to show takes no room. */
.${GROUP_CLASS}:not(:has(> * > *, > :not(:empty), > :is(${HOLDS}))) {
  display: none !important;
}

/* What a toggle hides is hidden, however its box lays out what it holds. */
.${LAYOUT_CLASS} [hidden]:not([hidden="until-found"]) {
  display: none !important;
}

/* Lines of text, no longer than reads well. */
${sized("summary", "value")} {
  max-inline-size: ${MEASURE};
  text-wrap: pretty;
}

/* A logo is as wide as it is, in a column too, which would have it fill the width. */
.${LAYOUT_CLASS} img.clover-logo {
  inline-size: fit-content;
}

/* A picture ends where it ends, with no line's foot under it. */
.${LAYOUT_CLASS} .clover-thumbnail {
  vertical-align: top;
}

/* A Panel is as wide as it is told to be, its own inset within. */
.${LAYOUT_CLASS} .clover-panel {
  box-sizing: border-box;
}

/* The facts of a record: a row each, its name, then its value. */
${FACTS} {
  gap: 0;
}

${FACTS} > div {
  align-items: baseline;
  border-block-start: ${HAIRLINE};
  display: flex;
  flex-wrap: wrap;
  gap: var(--clover-space-3xs) var(--clover-space-l);
  padding-block: var(--clover-space-s);
}

${FACTS} dt {
  flex: 1 1 ${LABELS};
  font-size: var(--clover-text-s);
}

${FACTS} dd {
  flex: 999 1 16.9rem;
  padding-inline-end: max(0px, 100% - 54.4rem);
  text-wrap: pretty;
}

/* Credits and links: smaller, and, after facts, a row of their own, in line with the values. */
${sized("required-statement", ...LINKS)} {
  font-size: var(--clover-text-s);
}

/* In HTML, a part's element has its size, and what it shows takes that. */
.${LAYOUT_CLASS} :is(${SIZED.map((name) => `clover-${name}`).join(", ")}) > :is(${SIZED.map((name) => `.clover-${name}`).join(", ")}):not(.clover-panel *) {
  font-size: inherit;
  max-inline-size: inherit;
}

/* And it is a box, as what it shows is, so a margin, a ground or a column it is given holds. */
.${LAYOUT_CLASS} :is(clover-label, clover-panel-toggle:not(clover-body *)):not([hidden]) {
  display: inline;
}

.${LAYOUT_CLASS} :is(clover-label, clover-value)${HEADED}:not([hidden]) {
  display: block;
}

.${LINKS_CLASS} {
  border-block-start: ${HAIRLINE};
  padding-block: var(--clover-space-s);
  padding-inline-start: clamp(0px, (100% - ${BESIDE}) * 999, ${LABELS} + var(--clover-space-l));
}

${own("homepage", "see-also", "rendering", "part-of")} {
  list-style: none;
  margin-block: 0;
  padding: 0;
}

${REACHED_RULES}`;

/**
 * What is needed besides only where the engine marked something in a layout, by the class
 * it gave: a file has those its layout has, so nobody reads a rule that does nothing in it.
 */
export const MARKED_RULES: Readonly<Record<string, string>> = {
  [CENTERED_CLASS]: `/* Where a box centers its words, what is narrower than the box is centered too. */
:is(.${CENTERED_CLASS}, .${CENTERED_CLASS} *):is(${either("summary", "value", "thumbnail", "logo")}) {
  margin-inline: auto;
}`,
  [ONE_COLOR_CLASS]: `/* On a ground of a box's own that Clover's colors do not read on, its links and its quieter words have the color of those around them. */
:is(.${ONE_COLOR_CLASS}, .${ONE_COLOR_CLASS} *):is(${either(...WORDED)}) {
  --clover-color-accent-text: currentcolor;
  --clover-color-primary-muted: currentcolor;
}`,
  [FITTED_CLASS]: `/* A Panel, a Map or a picture given a height: what it shows is that tall. A Map by itself has a root of its own around it. */
:is(clover-panel, clover-map).${FITTED_CLASS}:not([hidden]) {
  display: flex;
  flex-direction: column;
  min-block-size: 0;
}

:is(.${FITTED_CLASS}, .${FITTED_CLASS} > .clover-root) > :is(.clover-panel, .clover-geomap) {
  flex: 1 1 auto;
  min-block-size: 0;
}

:is(.clover-panel, .clover-geomap):is(.${FITTED_CLASS}, .${FITTED_CLASS} > *, .${FITTED_CLASS} > .clover-root > *) {
  box-sizing: border-box;
}

.clover-panel:is(.${FITTED_CLASS}, .${FITTED_CLASS} > *) {
  overflow-y: auto;
}

.clover-geomap:is(.${FITTED_CLASS}, .${FITTED_CLASS} > *, .${FITTED_CLASS} > .clover-root > *) {
  --clover-map-height: 100%;
  grid-template-rows: minmax(0, 1fr);
}

clover-thumbnail.${FITTED_CLASS}:not([hidden]) {
  display: block;
  object-fit: contain;
}

img.clover-thumbnail.${FITTED_CLASS} {
  inline-size: fit-content;
  object-fit: contain;
}

.${FITTED_CLASS} > img.clover-thumbnail {
  block-size: 100%;
  inline-size: auto;
  max-block-size: inherit;
  object-fit: inherit;
}`,
  [VIEW_CLASS]: `/* A view with a class of your page's: as tall as this until that says how tall it is. */
.${VIEW_CLASS} {
  block-size: var(--clover-body-height, 60vh);
}`,
  [UNDER_CLASS]: `/* What does not fit beside the view is under it, in sight, as on a phone: a long list in a box that scrolls, so the view is still there as an entry is picked. */
.${UNDER_CLASS}[data-tight] {
  flex-direction: column;
  gap: var(--clover-space-l);
}

.${UNDER_CLASS}[data-tight] > .clover-split-pane:not([data-float="over"]) {
  flex: none;
  max-inline-size: none;
}

.${UNDER_CLASS}[data-tight] > .${UNDER_BOX_CLASS} {
  contain: none !important;
  max-block-size: 24rem;
}

.${UNDER_CLASS}[data-tight] > .${UNDER_INSET_CLASS} {
  padding-inline: 0 !important;
}

/* An annotation's words are in the list there, so its label covers nothing of what it marks until that is pointed at or focused. */
.${UNDER_CLASS}[data-tight]:has(> .clover-split-pane:not([hidden]) .clover-annotations) .clover-canvas-annotation:not(:hover, :focus-within) > .clover-tip {
  display: none;
}`,
  [STORY_CLASS]: `/* A story: the picture stays in sight as its passages scroll by, over them where the window is narrow and beside them where there is room. Over them, it is as tall as a wide picture needs, and leaves the window's rest to the words. */
.${STORY_CLASS} {
  --story-window: 100vh;
  --story-picture: clamp(var(--story-window) * 0.45, 61.8vw, var(--story-window) * 0.6);
}

@supports (height: 100svh) {
  .${STORY_CLASS} {
    --story-window: 100svh;
  }
}

.${STORY_CLASS} > :first-child {
  --clover-body-height: var(--story-picture);
  background-color: var(--clover-color-secondary, #fff);
  inset-block-start: 0;
  position: sticky;
  z-index: 1;
}

/* None, where the work gives them nothing to show, or a toggle hides it: no room, and no stop for the Tab key. */
.${STORY_CLASS} .${HELD_WORDS_CLASS}:not(:has(:not(:empty:not(${HOLDS}), .${GROUP_CLASS}, [hidden], [hidden] *))) {
  display: none !important;
}

@media screen and (min-height: 24.01rem) {
  /* A pager, a strip or a credit under the picture has its room from it, so all that is held is in sight. A strip is a small one there. */
  .${STORY_CLASS} > .${HELD_CLASS} {
    --clover-items-height: min(8rem, var(--story-picture) * 0.146);

    block-size: var(--story-picture);
    display: grid;
    grid-template-rows: minmax(0, 1fr);
  }

  .${STORY_CLASS} > .${HELD_CLASS} > :first-child {
    --clover-body-height: 100%;
    flex: 1 1000 auto;
    min-block-size: 38.2%;
  }

  /* And with its pager in one group, what the pager leaves of it. */
  .${STORY_CLASS} > .${HELD_CLASS} > .${GROUP_CLASS}:first-child {
    min-block-size: 61.8%;
  }

  .${STORY_CLASS} > .${HELD_CLASS} > .${GROUP_CLASS}:first-child > :first-child {
    flex: 1 1 0;
    min-block-size: 0;
  }

  /* Words have so much of that height and scroll past it, less where there is a pager or a strip too; the picture has the rest. */
  .${STORY_CLASS} > :first-child .${HELD_WORDS_CLASS} {
    max-block-size: calc(var(--story-picture) * 0.382 - var(--clover-space-m));
    overflow-y: auto;
  }

  .${STORY_CLASS} > .${HELD_CLASS}:has(> .${GROUP_CLASS}:first-child, > :nth-child(3), > * .${HELD_WORDS_CLASS}) .${HELD_WORDS_CLASS} {
    max-block-size: calc(var(--story-picture) * 0.191);
  }

  /* A view in a box of the layout's own, which is as tall as what it holds: the two share that height, with room for the box's edges. */
  .${STORY_CLASS} > :first-child:not(.${HELD_CLASS}):has(.${HELD_WORDS_CLASS}) {
    --clover-body-height: calc(var(--story-picture) * 0.618);
  }

  .${STORY_CLASS} > :first-child:not(.${HELD_CLASS}):has(.${HELD_WORDS_CLASS}):has(.clover-items, clover-items) {
    --clover-body-height: calc(var(--story-picture) * 0.5);
  }

  .${STORY_CLASS} > :first-child:not(.${HELD_CLASS}) .${HELD_WORDS_CLASS} {
    max-block-size: calc(var(--story-picture) * 0.382 - 2 * var(--clover-space-l));
  }
}

.${STORY_CLASS} > :last-child {
  display: grid;
  padding-block-start: var(--clover-space-l);
  row-gap: var(--clover-space-2xl);
}

/* Room for the picture to get there before the next: short enough that the next one shows. */
.${STORY_CLASS} .clover-passage {
  min-block-size: calc(var(--story-window) * 0.236);
}

/* How much the picture covers: a passage is read in what is left, and nothing that takes the keyboard's focus is under it (WCAG 2.4.11). */
.${STORY_CLASS} .clover-passage,
.${STORY_CLASS} .clover-passage :is(a, button, input, select, textarea, [tabindex]) {
  scroll-margin-block: calc(var(--story-picture) + var(--clover-space-l)) var(--clover-space-l);
}

@media (min-width: 60rem) {
  .${STORY_CLASS} {
    --story-picture: calc(var(--story-window) - 2 * var(--clover-space-l));

    align-items: flex-start;
    column-gap: var(--clover-space-xl);
    display: flex;
  }

  .${STORY_CLASS} > :first-child {
    flex: 1.618 1 0;
    inset-block-start: var(--clover-space-l);
    min-inline-size: 0;
  }

  .${STORY_CLASS} > :last-child {
    flex: 1 1 0;
    min-inline-size: 0;
    padding-block-start: 0;
  }

  .${STORY_CLASS} .clover-passage {
    min-block-size: calc(var(--story-window) * 0.618);
  }

  /* As tall as the picture, which leaves with its story: so not before the last is read. */
  .${STORY_CLASS} .clover-passage:last-child {
    min-block-size: var(--story-picture);
  }

  .${STORY_CLASS} .clover-passage,
  .${STORY_CLASS} .clover-passage :is(a, button, input, select, textarea, [tabindex]) {
    scroll-margin-block: var(--clover-space-l);
  }
}

/* A window too short for both, a phone on its side or a page zoomed far in, and paper: the picture lets go (WCAG 1.4.10). */
@media print, (max-height: 24rem) {
  .${STORY_CLASS} > :first-child {
    position: static;
  }

  .${STORY_CLASS} .clover-passage,
  .${STORY_CLASS} .clover-passage :is(a, button, input, select, textarea, [tabindex]) {
    scroll-margin-block: var(--clover-space-l);
  }
}`,
};

/** A layout's rules, with those of the marks in it, or of every one. */
export const layoutRules = (
  marks: Iterable<string> = Object.keys(MARKED_RULES),
): string =>
  [LAYOUT_RULES, ...[...marks].map((mark) => MARKED_RULES[mark])].join("\n\n");

/**
 * What a conversation's view has of these (`viewer/src/main.ts`), each part of a look held
 * to what the app marks its page with as it wears one (`dress`, `viewer/src/app.ts`).
 */
export const viewRules = (): string =>
  [
    layered(`${PAGE_RULES}\n\n${layoutRules()}`),
    ...titleRules("", { font: "var(--page-title-font, inherit)" }),
    ...titleRules(":where([data-accented]) ", { color: TITLE_COLOR }),
    ...paletteRules(":where([data-palette]) "),
  ].join("\n\n");

/** Rules in Clover's layer, each line in by `indent`. */
export const layered = (rules: string, indent = "") =>
  ["@layer clover {", ...rules.split("\n").map((l) => (l ? `  ${l}` : l)), "}"]
    .map((line) => (line ? indent + line : line))
    .join("\n");
