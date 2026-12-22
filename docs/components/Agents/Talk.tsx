import React from "react";

import styles from "./Agents.module.css";

/*
 * The conversation, AI + MCP's thread (Mat, 2026-12-18: "make it look more fun", then
 * "love the idea of a conversation motiff", "dig into that"): what a person asks, as their
 * message; the call their assistant makes, by the tool's title; and what comes back, from
 * Clover. Each piece comes in at its moment (`--at`) as the conversation plays (`usePlay`),
 * in the order a conversation has them: a call's mark is at work for `WORK`, a reply's
 * dots for `THINK`.
 */
export const WORK = 520;
export const THINK = 600;

/** A piece's moment in a conversation's play, as the CSS takes it. */
export const at = (ms: number, more?: Record<string, string>) =>
  ({ "--at": `${ms}ms`, ...more }) as React.CSSProperties;

/** Clover's mark, the site's icon (`app/icon.svg`): its round accent and white caret. */
export function CloverMark({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg
      className={`${styles.cloverMark} ${className ?? ""}`}
      style={style}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="16" cy="16" r="16" />
      <path d="M13.6 10l6 6-6 6" />
    </svg>
  );
}

/** Three dots, as a conversation shows one at work: shown only while it plays. */
export function Dots({
  className,
  from,
  lasting,
}: {
  className?: string;
  from: number;
  lasting: number;
}) {
  return (
    <span
      className={`${styles.dots} ${className ?? ""}`}
      style={at(from, { "--for": `${lasting}ms` })}
      aria-hidden="true"
    >
      <span />
      <span />
      <span />
    </span>
  );
}

/**
 * A call, as a conversation shows one: on the assistant's side, Clover's mark (at work
 * for a moment as it plays), the tool's title, and what it was given, muted. Read as a
 * sentence, "Your assistant calls…".
 */
export function ToolChip({
  title,
  given,
  from = 0,
}: {
  title: string;
  given?: string;
  from?: number;
}) {
  return (
    <p className={`${styles.call} ${styles.slide}`} style={at(from)}>
      <span className={styles.callSlot}>
        <CloverMark className={styles.pop} style={at(from + WORK - 40)} />
        <Dots from={from + 40} lasting={WORK} />
      </span>
      <span>
        <span className={styles.visuallyHidden}>Your assistant calls </span>
        <span className={styles.tool}>{title}</span>
        {given ? ` ${given}` : null}
      </span>
    </p>
  );
}

/**
 * What comes back, from Clover: its mark, then its words, after its dots (`think`, none
 * for a word that follows at once). Words alone are a paragraph; more (paragraphs, a call
 * to action, a command, the address to copy) a box of them, as wide as its row (`wide`).
 * One that goes on from Clover's last has no mark of its own (`mark={false}`), only its
 * room. `who` is what a screen reader hears before it, where the mark is not seen.
 */
export function Reply({
  children,
  from = 0,
  who = "Clover: ",
  think = THINK,
  mark = true,
  wide = false,
}: {
  children: React.ReactNode;
  from?: number;
  who?: string;
  think?: number;
  mark?: boolean;
  wide?: boolean;
}) {
  const Bubble = typeof children === "string" ? "p" : "div";
  return (
    <div
      className={
        wide ? `${styles.replyRow} ${styles.replyWide}` : styles.replyRow
      }
    >
      {mark ? (
        <CloverMark
          className={`${styles.avatar} ${styles.pop}`}
          style={at(from)}
        />
      ) : (
        <span className={styles.avatar} />
      )}
      <Bubble
        className={`${styles.reply} ${styles.pop}`}
        style={at(from + think)}
      >
        <span className={styles.visuallyHidden}>{who}</span>
        {children}
      </Bubble>
      {think > 0 && (
        <Dots className={styles.replyDots} from={from + 60} lasting={think} />
      )}
    </div>
  );
}
