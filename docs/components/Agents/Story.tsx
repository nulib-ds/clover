import Link from "next/link";
import React from "react";

import styles from "./Agents.module.css";
import { Stroke } from "./Stroke";

/**
 * A title, its words under the stroke (`mark`) drawn under it as they come into view: a
 * story's last words, or a card's action word (`Ways.tsx`).
 */
export function marked(title: string, mark?: string) {
  if (!mark) return title;
  const start = title.lastIndexOf(mark);
  if (start < 0) throw new Error(`"${mark}" is not in "${title}".`);
  return (
    <>
      {title.slice(0, start)}
      <Stroke>{mark}</Stroke>
      {title.slice(start + mark.length)}
    </>
  );
}

/**
 * One of AI + MCP's stories, as the homepage tells its own (Mat, 2026-12-18: "think about
 * how the homepage is one long scroll. I want this page to be like that."): a label in
 * the code's face, in capitals by its style alone (Mat, 2026-12-19: "CAPS this"), a title
 * in the homepage's one title size, its last words under the hero's stroke, and its
 * words, then what shows it, a conversation each (`Talk.tsx`). A title is a whole
 * sentence that says what Clover does there, as one person would say it to another (Mat,
 * 2026-12-19: "make each of these Apple marketing language. highly human. conversational.
 * don't use generic words. don't use fragments. say exactly what it is trying to do."),
 * never a fragment ("Right in the conversation.", until then). The label is the heading's
 * first words, so a list of the page's headings says which story is which ("Present:
 * Open any Manifest right in your conversation."); its `id` is the section's address,
 * kept as the stories change their titles.
 */
export function Story({
  id,
  label,
  title,
  mark,
  children,
}: {
  id: string;
  label: string;
  title: string;
  mark?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.story}>
      <h2 id={id} className={styles.storyTitle}>
        <span className={styles.storyLabel}>{label}</span>
        <span className={styles.visuallyHidden}>: </span>
        {marked(title, mark)}
      </h2>
      <div className={styles.storyBody}>{children}</div>
    </section>
  );
}

/**
 * Where a story goes on, to the page under AI + MCP that says the rest, as a homepage
 * section's way on is (`SectionIntro.tsx`'s `cta-outline`).
 */
export function More({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <p className={styles.more}>
      <Link href={href} className="cta-outline">
        {children}
        <span className="cta-arrow" aria-hidden="true">
          →
        </span>
      </Link>
    </p>
  );
}
