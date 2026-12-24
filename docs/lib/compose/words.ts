import type { Issue, Layout, LayoutNode } from "docs/lib/compose/layout";

import { readAs } from "../../../packages/clover/src/core/text";

/**
 * A layout's own words, read as Clover reads them (`readAs`, `core/text.ts`): Markdown only
 * in a `Value` whose `format` says so, HTML only from a first tag to a last, and of either
 * only what Clover has. A model writes Markdown by habit and leaves the `format` out, and
 * its `**` and `[…](…)` went online as they were typed, with nothing said (2026-12-23).
 * Words that can be nothing else are read as Markdown, and what would still show as typed,
 * or be dropped, is a note.
 */

/** The parts that show words a layout gives them, whether as `value` or as `label`. */
const SHOW_WORDS: ReadonlySet<string> = new Set([
  "Label",
  "Metadata",
  "RequiredStatement",
  "Summary",
  "Value",
]);

/** The HTML IIIF allows in a value, all that Clover keeps of it (`core/sanitize.ts`). */
export const KEPT_TAGS = [
  "a",
  "b",
  "br",
  "i",
  "img",
  "p",
  "small",
  "span",
  "sub",
  "sup",
] as const;

const KEPT = `${KEPT_TAGS.slice(0, -1)
  .map((tag) => `\`${tag}\``)
  .join(", ")} and \`${KEPT_TAGS.at(-1)}\``;

/**
 * Markdown's marks that nobody types for anything else, each as a note names it. A single
 * `*` or `_` is one around words alone, as a work's title has it: never a size's
 * (`25*37*4`), a footnote's or a file's name (`scan_0282_final`).
 */
const MARKS: readonly (readonly [RegExp, string])[] = [
  [/\*\*[^\s*][^*]*\*\*/, "`**`"],
  [
    /(?:^|[^\p{Script=Latin}\p{N}*])\*[^\s*](?:[^*\n]*[^\s*])?\*(?![\p{Script=Latin}\p{N}*])/mu,
    "`*`",
  ],
  [/(?:^|[^\p{L}\p{N}_])_[^\s_](?:[^_\n]*[^\s_])?_(?![\p{L}\p{N}_])/mu, "`_`"],
  // Held to a length, so many a `[` with no end is not read to the end from each.
  [/\[[^\][\n]{1,500}\]\((?:https?:|mailto:|[/#])[^)\s]{0,2000}\)/, "`[…](…)`"],
  [/^#{1,6} +\S/m, "`#`"],
  [/^[-*+] +\S.*\n+[-*+] +\S/m, "a list's `-`"],
];

/** Of a link to a page beside this one, or by a scheme Clover does not follow. */
const NO_LINK =
  "Clover follows only a link that begins `https://`, `http://` or `mailto:`, as IIIF allows, so this one is no link here. Give its whole address.";
const UNFOLLOWED =
  /<a\b[^<>]*\shref\s*=\s*(?:["']\s*)?(?!["'\s]|https?:|mailto:)/i;

/** What Markdown has elsewhere and has not in Clover (`core/markdown.ts`). */
export const NOT_IN_MARKDOWN: readonly (readonly [RegExp, string])[] = [
  [
    /^ {0,3}> ?\S/m,
    "Clover's Markdown has no quotations, so `>` shows as written. Put the words in quotation marks, and say whose they are.",
  ],
  [
    /^ {0,3}\|.*\|\s*\n {0,3}\|[\s:|-]+\|/m,
    "Clover's Markdown has no tables, so each `|` shows as written. Give facts to a `Metadata`, as its `value`.",
  ],
  [
    /!\[[^\][\n]{0,500}\]\([^)\s]{1,2000}\)/,
    "Clover's Markdown has no pictures, so `!` and a link show in place of one. A picture is a `Canvas`'s to show, by its `src`.",
  ],
  [
    /\[[^\][\n]{1,500}\]\((?!https?:\/\/|mailto:)(?=[^\s()]{0,2000}\))[^\s()/.#?:]*[/.#?:][^\s()]*\)/,
    NO_LINK,
  ],
];

const TAG =
  /<\/?(?:a|b|blockquote|br|div|em|h[1-6]|i|img|li|ol|p|small|span|strong|sub|sup|table|u|ul)\b[^<>]*>/i;

const MARKDOWN = "text/markdown";
const READ_AS_MARKDOWN =
  "These words are written in Markdown, so they are read as it: their `format` is now `text/markdown`.";

/** The marks of Markdown in some words, as a note names them. */
export const marksIn = (text: string): string[] =>
  MARKS.flatMap(([mark, name]) => (mark.test(text) ? [name] : []));

/** The tags in some HTML that Clover drops, their words kept. */
const droppedFrom = (html: string): string[] => [
  ...new Set(
    [...html.matchAll(/<([a-z][a-z0-9-]*)\b/gi)]
      .map(([, name]) => name.toLowerCase())
      .filter((name) => !(KEPT_TAGS as readonly string[]).includes(name))
      .map((name) => `\`<${name}>\``),
  ),
];

/** Each string in a prop: a text, a language map, or a list of labels and values. */
const textsIn = (value: unknown): string[] =>
  typeof value === "string"
    ? [value]
    : value && typeof value === "object"
      ? Object.values(value).flatMap(textsIn)
      : [];

/** What is said of some words a part is given, where any of them would not show as meant. */
function saidOf(
  part: string,
  format: string | undefined,
  text: string,
): string | undefined {
  // A Label's tags are taken off, and it reads no markup at all.
  const kind = part === "Label" ? "plain" : readAs(format, text);
  if (kind === "markdown" && TAG.test(text))
    return "In Markdown, HTML's tags show as written. Write these words in one or the other.";
  if (kind === "html") {
    const dropped = droppedFrom(text);
    return dropped.length
      ? `Of HTML, Clover keeps what IIIF allows: ${KEPT}. The rest goes, its words left: ${dropped.join(", ")}. A \`Value\` whose \`format\` is \`${MARKDOWN}\` has lists, titles and bold type.`
      : UNFOLLOWED.test(text)
        ? NO_LINK
        : undefined;
  }
  // Said to be plain, they are meant as they are written.
  if (kind === "plain" && format) return undefined;
  if (part === "Value") {
    const lacks = NOT_IN_MARKDOWN.find(([mark]) => mark.test(text))?.[1];
    if (lacks || kind === "markdown") return lacks;
  }
  const marks = marksIn(text);
  if (marks.length && part !== "Value")
    return `Markdown's marks show as written here: ${marks.join(", ")}. Take them out: only a \`Value\` reads Markdown, by its \`format\`, \`${MARKDOWN}\`.`;
  return part !== "Label" && TAG.test(text)
    ? "HTML's tags show as written here: it is read only from a first tag to a last. Put these words in a `<p>`."
    : undefined;
}

/**
 * A layout with its own words read, and what is said of them, each thing once: at the first
 * words it is so of, with how many more there are, as a story's paragraphs are all written
 * one way.
 */
export function wordsRead(layout: Layout): { layout: Layout; notes: Issue[] } {
  if (!("parts" in layout)) return { layout, notes: [] };
  const said = new Map<string, { at: string; count: number }>();
  const say = (says: string, at: string) => {
    const before = said.get(says);
    if (before) before.count += 1;
    else said.set(says, { at, count: 1 });
  };
  const read = (nodes: LayoutNode[], where: string): LayoutNode[] =>
    nodes.map((node, index) => {
      const at = `${where}[${index}]`;
      const children = node.children && read(node.children, `${at}.children`);
      const settled = { ...node, ...(children && { children }) };
      if (!("part" in settled) || !SHOW_WORDS.has(settled.part)) return settled;
      let format = settled.props?.format;
      for (const name of ["label", "value"]) {
        const texts = textsIn(settled.props?.[name]);
        if (
          settled.part === "Value" &&
          !format &&
          texts.some((text) => marksIn(text).length) &&
          !texts.some((text) => TAG.test(text))
        ) {
          format = MARKDOWN;
          settled.props = { ...settled.props, format };
          say(READ_AS_MARKDOWN, `${at}.props.${name}`);
        }
        const says = texts
          .map((text) =>
            saidOf(
              settled.part,
              typeof format === "string" ? format : undefined,
              text,
            ),
          )
          .find(Boolean);
        if (says) say(says, `${at}.props.${name}`);
      }
      return settled;
    });
  return {
    layout: { ...layout, parts: read(layout.parts, "parts") },
    notes: [...said].map(([says, { at, count }]) => ({
      level: "note",
      at,
      says:
        count > 1
          ? `${says} The same is so of ${count - 1} more after these.`
          : says,
    })),
  };
}
