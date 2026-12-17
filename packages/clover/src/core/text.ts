/**
 * IIIF HTML as plain text: tags dropped and the common entities decoded. What a value
 * shows before the sanitizer has loaded, and wherever markup cannot go (an `alt`, an
 * `aria-label`). Never used as HTML. A numeric reference outside Unicode (`&#0;`,
 * `&#x110000;`) stays as written, as `cueText`'s does: decoding it would throw, and parts
 * render this.
 */
const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function toPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
      if (entity[0] === "#") {
        const code =
          entity[1] === "x" || entity[1] === "X"
            ? parseInt(entity.slice(2), 16)
            : parseInt(entity.slice(1), 10);
        return code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : match;
      }
      return ENTITIES[entity.toLowerCase()] ?? match;
    });
}

/** Whether a value carries markup or entities, and so needs the sanitizer to show. */
export const hasMarkup = (value: string) =>
  /<[a-z!/]|&(#x?[0-9a-f]+|[a-z]+);/i.test(value);

/**
 * How a text is read, strictly by its `format`'s media type: `text/html` as IIIF's HTML,
 * sanitized to what the Presentation API allows; `text/markdown` as Markdown; `text/plain`
 * (and any other type) as written, a `<` included. With no format, as IIIF's property
 * values come, by IIIF's rule: HTML only from a first `<` to a last `>`, whitespace
 * aside; anything else is plain text.
 */
export function readAs(
  format: string | undefined,
  value = "",
): "markdown" | "html" | "plain" {
  const type = format?.split(";")[0].trim().toLowerCase();
  if (type) {
    return type === "text/html"
      ? "html"
      : type === "text/markdown"
        ? "markdown"
        : "plain";
  }
  const text = value.trim();
  return text.startsWith("<") && text.endsWith(">") ? "html" : "plain";
}

/**
 * HTML's whitespace as a browser lays it out, for `toPlainText` to read: any run of it
 * one space, a line break in its source too, and a `<br>` between paragraphs, so each
 * `<br>` and each paragraph is a line of the plain text.
 */
export const htmlBreaks = (html: string) =>
  html
    .replace(/[ \t\n\f\r]+/g, " ")
    .replace(/(?: ?<\/?p\b[^>]*> ?)+/gi, "<br>");

/**
 * A IIIF value's words in their lines, for an element that shows each line
 * (`white-space: pre-line`): its markup gone and its references decoded (`toPlainText`),
 * a `<br>` a line, and HTML (IIIF's rule, `readAs`) laid out as a browser lays it out
 * (`htmlBreaks`). Plain text keeps each of its own line breaks.
 */
export const textLines = (value: string) =>
  toPlainText(
    readAs(undefined, value) === "html" ? htmlBreaks(value) : value,
  ).trim();
