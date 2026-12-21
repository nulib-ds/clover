"use client";

import React, { useEffect, useId, useState } from "react";

import styles from "./Agents.module.css";
import { at } from "./Talk";

/** An address in what is asked, to its last letter (never the sentence's period). */
const ADDRESS = /(https?:\/\/[^\s]*[^\s.,;:!?)])/;

/**
 * What is asked, each address in it in the code's face, free to break anywhere, and as
 * code, so the page's Markdown gives it as it is: as bare text it came out escaped
 * (`https\://…`), and an agent that copied it asked for no address at all.
 */
export const askedText = (text: string) =>
  text.split(ADDRESS).map((piece, index) =>
    index % 2 ? (
      <code key={index} className={styles.askAddress}>
        {piece}
      </code>
    ) : (
      piece
    ),
  );

/**
 * What a person asks, as their message in a conversation (`Talk.tsx`): at its end, in the
 * accent. With `copy`, Copy under it, as every code block's Copy works (`CodeBlock.tsx`):
 * it says Copied for a moment, and a status that stays mounted says so to a screen reader
 * (WCAG 4.1.3). Its name says what it copies, its visible word first (WCAG 2.5.3), and
 * the words it copies describe it.
 */
export function Ask({
  text,
  copy = false,
  from = 0,
}: {
  text: string;
  copy?: boolean;
  from?: number;
}) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  const write = () =>
    navigator.clipboard?.writeText(text).then(
      () => setCopied(true),
      () => undefined,
    );
  return (
    <div className={styles.askRow}>
      <p className={`${styles.ask} ${styles.pop}`} style={at(from)}>
        <span className={styles.visuallyHidden}>You: </span>
        <span id={id}>{askedText(text)}</span>
      </p>
      {copy && (
        <>
          <button
            type="button"
            className={`docs-code-copy ${styles.askCopy} ${styles.rise}`}
            style={at(from + 160)}
            aria-describedby={id}
            onClick={write}
          >
            {copied ? (
              "Copied"
            ) : (
              <>
                Copy
                <span className={styles.visuallyHidden}> the prompt</span>
              </>
            )}
          </button>
          <span role="status" className={styles.visuallyHidden}>
            {copied ? "Copied the prompt" : ""}
          </span>
        </>
      )}
    </div>
  );
}
