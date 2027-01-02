import Link from "next/link";
import React from "react";

import styles from "./Related.module.css";

/**
 * Where a page goes on: related content and next steps, as small cards, each a link to a
 * page by the menu's own name, a sentence of what it holds under it, and an arrow in its
 * corner, as the homepage's tiles lead to the parts' pages (Mat, 2026-10-26: "make this
 * little cards. we will use this type of thing for related content/next steps"). A list,
 * so assistive technology counts them. Its sentence is a prop, as MDX makes children a
 * paragraph, which a link's span cannot hold. Where the cards are choices, each may say
 * what comes of it, an address say (`gives`; Export's degrees, Mat, 2026-12-31: "I also
 * want degrees of export/deploy"), in the code's face at its foot.
 *
 * ```mdx
 * <Related>
 *   <RelatedLink
 *     href="/docs/viewer"
 *     title="Viewer"
 *     note="Its templates, and every prop."
 *   />
 * </Related>
 * ```
 */
export function Related({
  pairs,
  children,
}: {
  /** Two to a row at the most, for four choices to weigh against one another. */
  pairs?: boolean;
  children: React.ReactNode;
}) {
  return (
    <ul className={`${styles.related}${pairs ? ` ${styles.pairs}` : ""}`}>
      {children}
    </ul>
  );
}

export function RelatedLink({
  href,
  title,
  note,
  gives,
}: {
  href: string;
  title: string;
  /** What the page holds, in a sentence. */
  note: string;
  /** What comes of it, where the cards are choices: an address, as a browser shows it. */
  gives?: string;
}) {
  // To a place on its own page, the browser's own link, as the docs' other links there are:
  // it takes the keyboard to the heading, where Next's leaves it on the card (WCAG 2.4.3).
  const To = href.startsWith("#") ? "a" : Link;
  return (
    <li className={styles.card}>
      <To href={href} className={styles.link}>
        <span className={styles.title}>{title}</span>{" "}
        {/*
         * A space keeps the two apart in the link's name, "Viewer Its templates…"; the
         * Markdown puts the note after the link (`build-agent-docs.mjs`).
         */}
        <span className={styles.note} data-link-note="">
          {gives ? `${note} ` : note}
          {gives && <code className={styles.gives}>{gives}</code>}
        </span>
        <span className={styles.arrow} aria-hidden="true">
          →
        </span>
      </To>
    </li>
  );
}
