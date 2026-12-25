import type { MetadataItem } from "@iiif/presentation-3";
import React, { forwardRef, useEffect, useState } from "react";

import { hasMarkup, readAs, toPlainText } from "../core/text";
import { type LanguageMapLike, localize } from "../core/value";
import { languageProps } from "../i18n/direction";

/**
 * A IIIF value, which may hold the HTML the Presentation API allows.
 *
 * Plain values render as text, at once. A value with markup renders as text first and
 * becomes sanitized HTML once the sanitizer (DOMPurify, loaded on demand) arrives, so a
 * page whose values carry no markup never loads it.
 */
function useSanitized(
  text: string,
  markdown = false,
  headingLevel = 3,
  lists = false,
): Sanitized | null {
  const markup = markdown || hasMarkup(text);
  const key = markdown ? `${headingLevel}\n${text}` : text;
  const [html, setHtml] = useState<(Sanitized & { for: string }) | null>(null);
  useEffect(() => {
    if (!markup) return;
    let live = true;
    Promise.all([
      import("../core/sanitize"),
      markdown ? import("../core/markdown") : null,
    ]).then(([{ sanitizeHTML, trusted }, md]) => {
      const source = md ? md.markdownToHtml(text, { headingLevel }) : text;
      const clean = sanitizeHTML(source, { markdown: !!md, lists });
      if (live) setHtml({ for: key, html: clean, inner: trusted(clean) });
    });
    return () => {
      live = false;
    };
  }, [text, key, markup, markdown, headingLevel, lists]);
  return markup && html?.for === key ? html : null;
}

/**
 * Sanitized HTML, and the same for the element's `innerHTML`: through Clover's policy
 * where the page requires Trusted Types (`core/trusted.ts`), made once, so a render
 * writes it again only when it changes.
 */
interface Sanitized {
  html: string;
  inner: string;
}

type MarkupProps = {
  as?: React.ElementType;
  markup?: LanguageMapLike;
  /**
   * Read strictly by it (`readAs`): `text/markdown` is converted to HTML (then
   * sanitized), keeping its lists and headings; `text/html` is IIIF's HTML; `text/plain`
   * (or any other type) is shown as written, its line breaks kept. With none, IIIF's
   * rule: HTML only from a first `<` to a last `>`.
   */
  format?: string;
  /**
   * The level of a Markdown value's first heading, a level under the part around it;
   * the rest follow under it, none skipped. Default 3.
   */
  headingLevel?: number;
  /** The language to read the value in; the reader's by default. */
  language?: string;
  /**
   * How Markdown reads as plain text until the sanitizer arrives (`markdownToPlainText`,
   * `core/markdown-text.ts`), from the parts that pass a `format`, the only values that
   * can be Markdown: so a first view, whose values pass none, never loads it.
   */
  markdownText?: (markdown: string) => string;
  /**
   * Its lists kept (`ul`, `ol`, `li`), for words a provider writes that are not a
   * Presentation value, whose HTML has none: an access service's note.
   */
  lists?: boolean;
} & Omit<
  React.HTMLAttributes<HTMLElement>,
  "dangerouslySetInnerHTML" | "lang" | "dir"
>;

/** Elements that may hold only inline content, which a value of blocks is never put in. */
const INLINE_ONLY = new Set([
  "p",
  "span",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "a",
  "b",
  "i",
  "em",
  "strong",
  "small",
  "sub",
  "sup",
  "label",
]);

/** A IIIF language map, in the closest language, as sanitized HTML. Nothing when empty. */
export const Markup = forwardRef<HTMLElement, MarkupProps>(function Markup(
  {
    as: Tag = "span",
    markup,
    language,
    format,
    headingLevel,
    markdownText,
    lists,
    ...rest
  },
  ref,
) {
  const { text, lang } = localize(markup, language);
  // Written right to left where its language is (Arabic, Hebrew…), else as the page is.
  const written = languageProps(lang);
  const kind = readAs(format, text);
  const markdown = kind === "markdown";
  // Plain text is never markup: nothing is sanitized, so nothing loads for it.
  const sanitized = useSanitized(
    kind === "plain" ? "" : text,
    markdown,
    headingLevel,
    lists,
  );
  const html = sanitized?.html ?? null;
  if (!text) return null;
  if (kind === "plain")
    return (
      <Tag ref={ref} {...rest} {...written}>
        {text.split(/\r?\n/).map((line, index) => (
          <React.Fragment key={index}>
            {index > 0 && <br />}
            {line}
          </React.Fragment>
        ))}
      </Tag>
    );
  /*
   * A value of blocks of its own (IIIF HTML wraps its text in an element, often a `p`;
   * Cookbook 0007; Markdown's lists) is never put in an element that may only hold inline
   * content (a `p`, a `span`, a heading): a `div` stands in for it, its class and props
   * kept, so no paragraph sits in a paragraph or a span (Mat, 2026-10-29).
   */
  const Box =
    typeof Tag === "string" &&
    INLINE_ONLY.has(Tag) &&
    html &&
    /<(p|ul|ol|div)[\s>]/i.test(html)
      ? "div"
      : Tag;
  return sanitized ? (
    <Box
      ref={ref}
      {...rest}
      {...written}
      dangerouslySetInnerHTML={{ __html: sanitized.inner }}
    />
  ) : (
    // Until the sanitizer arrives, Markdown shows without its syntax.
    <Tag ref={ref} {...rest} {...written}>
      {markdown && markdownText ? markdownText(text) : toPlainText(text)}
    </Tag>
  );
});

type MetadataListProps = {
  metadata?: MetadataItem[] | null;
  language?: string;
  /** Your own rendering of a value; Clover's for the rest when it returns undefined. */
  renderValue?: (item: MetadataItem) => React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLDListElement>, "lang">;

/** IIIF `metadata` (or a `requiredStatement`) as a description list. */
export const MetadataList: React.FC<MetadataListProps> = ({
  metadata,
  language,
  renderValue,
  ...rest
}) => {
  // As it comes: a `null` among them says nothing.
  const pairs = metadata?.length ? metadata.filter(Boolean) : [];
  if (!pairs.length) return null;
  return (
    <dl {...rest}>
      {pairs.map((item, index) => {
        const label = localize(item.label as LanguageMapLike, language);
        const custom = renderValue?.(item);
        return (
          // `dl` accepts a plain `div` around each pair, keeping dt and dd associated.
          <div
            key={index}
            data-label={localize(item.label as LanguageMapLike, "none")
              .text.replace(/\s+/g, "-")
              .toLowerCase()}
          >
            <dt {...languageProps(label.lang)}>{label.text}</dt>
            {custom !== undefined ? (
              <dd>{custom}</dd>
            ) : (
              <Markup
                as="dd"
                markup={item.value as LanguageMapLike}
                language={language}
              />
            )}
          </div>
        );
      })}
    </dl>
  );
};
