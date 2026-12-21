import React from "react";

import { agentTools } from "docs/lib/webmcp/tools";

import styles from "./Agents.module.css";
import { Ask } from "./Ask";
import { Played } from "./Played";
import { Reply, ToolChip, WORK, at } from "./Talk";

/** The titles of Clover's tools: a call on the page names one, or the build fails. */
const TITLES = new Set(agentTools().map(({ title }) => title));

/** When what comes back shows, after the call that brings it, and Clover's words on it. */
const CALLED = 320;
const AFTER = 240;

/**
 * A call in a conversation: a tool by its title, and what it is given, as the call's
 * pill says it ("with the recording and an annotation").
 */
export type Calling = string | { title: string; given?: string };

/**
 * A conversation on AI + MCP, on an example's card: what to ask, each with what comes
 * back (`Exchange`), one under the other, as a conversation goes on.
 */
export function Chat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <ul className={styles.chat} aria-label={label}>
      {children}
    </ul>
  );
}

/**
 * One turn of it, played as it comes into view (`Played`): what a person asks, to copy
 * where it is a prompt to try (`copy`), the tools their assistant calls for it, by their
 * titles, then what comes back (Mat, 2026-12-18: "make it show results in all cases where
 * conversations occur"): what Clover shows or writes for it, its children (`Result`, or a
 * written answer, `Answers.tsx`), and Clover's words on it.
 */
export function Exchange({
  ask,
  reply,
  calls = [],
  copy = true,
  children,
}: {
  ask: string;
  reply?: string;
  calls?: Calling[];
  copy?: boolean;
  children?: React.ReactNode;
}) {
  const called = calls.map((call) =>
    typeof call === "string" ? { title: call } : call,
  );
  for (const { title } of called)
    if (!TITLES.has(title))
      throw new Error(`"${title}" is no tool of Clover's.`);
  const back = CALLED + called.length * WORK;
  return (
    <Played as="li" className={styles.exchange}>
      <Ask text={ask} copy={copy} />
      {called.map(({ title, given }, index) => (
        <ToolChip
          key={title}
          title={title}
          given={given}
          from={CALLED + index * WORK}
        />
      ))}
      {children && (
        <div className={`${styles.answer} ${styles.rise}`} style={at(back)}>
          {children}
        </div>
      )}
      {reply && <Reply from={children ? back + AFTER : back}>{reply}</Reply>}
    </Played>
  );
}
