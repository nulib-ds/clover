import type { AnnotationBodyEntry } from "./annotation-bodies";
import { languageToRead } from "../i18n/languages";
import { markdownToPlainText } from "./markdown-text";
import { htmlBreaks, readAs, toPlainText } from "./text";
import { localize } from "./value";

/*
 * Apart from `annotation-bodies.ts`, which every Body loads with the annotation sets: only
 * the hotspots and the Annotations list name an annotation, and both load on demand.
 */
const tagOf = (body: AnnotationBodyEntry) =>
  body.language && body.language !== "none" ? body.language : "none";

/**
 * Of these bodies, the first in the language to read, chosen between as any IIIF text is
 * (`languageToRead`, the reader's languages by default): an annotation's name, and which
 * item of a `Choice` shows (Cookbook 0346).
 */
export function bodyInLanguage<T extends AnnotationBodyEntry>(
  bodies: T[],
  language?: string,
): T | undefined {
  const tag = languageToRead([...new Set(bodies.map(tagOf))], language);
  return bodies.find((body) => tagOf(body) === tag);
}

/**
 * An annotation's name, as plain text, and the language it is in: what its hotspot, the
 * Canvas's menu and the Annotations list all call it, so the one annotation is named
 * alike wherever it shows (WCAG 3.2.4). Of its text bodies, the first in each language,
 * chosen between as any IIIF text is (`localize`, the reader's languages by default), and
 * read by its format (`readAs`): HTML for its text, never as markup; Markdown without its
 * syntax; any other format as written, a "<" included. With no text, an image's label
 * names it (Cookbook 0377), or a place's (Cookbook 0139), else nothing does.
 */
export function annotationName(
  bodies: AnnotationBodyEntry[],
  language?: string,
): { text?: string; lang?: string } {
  const named = (text: string, lang?: string) =>
    text ? { text, ...(lang ? { lang } : {}) } : {};
  const texts = bodies.filter((body) => body.value?.trim());
  if (!texts.length) {
    const image = bodies.find(
      (body) => (body.image || body.place) && body.label,
    );
    if (!image) return {};
    const { text, lang } = localize(image.label, language);
    return named(toPlainText(text).trim(), lang);
  }
  const body = bodyInLanguage(texts, language)!;
  const tag = tagOf(body);
  return named(plainTextOf(body), tag === "none" ? undefined : tag);
}

/**
 * A text body as plain text, read by its format (`readAs`), with a line break only where
 * the Annotations list shows one (`EntryBodies`). Wherever Clover shows it, each line
 * shows (`white-space: pre-line`): a hotspot's popover, a point's on the seek bar, a
 * recording's cue, the Canvas's annotations menu (`EntryWords`) and an annotation's item
 * in Items. HTML for its text, never as markup, as a browser lays it out (`htmlBreaks`):
 * its whitespace one space, a line break in its source too, and a line at each `<br>`
 * and paragraph.
 * Markdown without its syntax, a line that carries a paragraph or an item on joined to
 * the one before, as its soft line break shows. Any other format as written, each of its
 * line breaks kept.
 */
export function plainTextOf(body: AnnotationBodyEntry): string {
  const value = body.value ?? "";
  const kind = readAs(body.format, value);
  if (kind === "plain") return value.trim();
  return (
    kind === "markdown"
      ? markdownToPlainText(joinSoftBreaks(value))
      : toPlainText(htmlBreaks(value))
  )
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .trim();
}

/**
 * Markdown's soft line breaks as spaces, as Clover's Markdown shows them (`blocksOf` in
 * `markdown.ts`, whose rules these follow): a line that carries a paragraph or a list's
 * item on joins the line before it. Its other line breaks stay: between blocks (a blank
 * line, a heading, a note, a list's item) and after a hard break. A line numbered other
 * than 1 carries a paragraph on, as a year opening a line does.
 */
function joinSoftBreaks(markdown: string): string {
  const lines: string[] = [];
  // In no block yet (0), a paragraph (1) or a list (2).
  let open = 0;
  for (const line of markdown.split(/\r\n?|\n/)) {
    const number = /^\s*(\d+)[.)]\s+/.exec(line);
    // A line that starts a block, or ends one: blank, a heading, a note's definition.
    if (/^(?:[ \t]*$|#{1,6}\s+\S|\[\^[^\]]+\]:)/.test(line)) open = 0;
    // A list's item, by its bullet or its number (`BULLET`, `NUMBER` in `markdown.ts`):
    // a number other than 1 never breaks into a paragraph.
    else if (
      /^\s*[-*+]\s+/.test(line) ||
      (number && (open !== 1 || +number[1] === 1))
    )
      open = 2;
    // Else joined to the line before, unless that one ends in a hard break: two spaces,
    // or a backslash.
    else if (open && !/(?: {2}|\\)$/.test(lines.at(-1)!)) {
      lines.push(`${lines.pop()!.trimEnd()} ${line.trimStart()}`);
      continue;
    } else open ||= 1;
    lines.push(line);
  }
  return lines.join("\n");
}
