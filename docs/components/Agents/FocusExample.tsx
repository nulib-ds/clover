"use client";

import React from "react";

import {
  AgentPreview,
  usePreviewHost,
} from "docs/components/Clover4/PreviewHost";
import docs from "docs/components/Clover4/ViewerDocs.module.css";

import styles from "./Agents.module.css";
import { askedText } from "./Ask";
import { useChosen } from "./chosen";
import {
  type Conversation,
  EXAMPLES,
  type Focus,
  PREVIEW_TOOL,
  type Turn,
} from "./focuses";
import { Played } from "./Played";
import { Result } from "./Result";
import { Reply, ToolChip, WORK, at } from "./Talk";
import { usePlay } from "./usePlay";

/** When the call comes in, then what Clover shows for it and its words, as it plays. */
const CALLED = 320;
const SHOWN = CALLED + WORK + 80;
const REPLIED = SHOWN + 240;

/** What comes after what is asked in a turn: the call, what Clover shows, its words. */
function Answered({ call, given, reply, level }: Turn & { level: number }) {
  return (
    <>
      <ToolChip title={PREVIEW_TOOL} given={given} from={CALLED} />
      <Result
        call={call}
        level={level}
        className={`${styles.answer} ${styles.rise}`}
        style={at(SHOWN)}
      />
      <Reply from={REPLIED}>{reply}</Reply>
    </>
  );
}

/**
 * One of a story's conversations (`focuses.ts`), on an example's card, as every docs
 * example is: what a person asks, as their message, the tool their assistant calls for
 * it, by its title, what Clover's MCP server shows for it, live (`Result`), and Clover's
 * words on it, played in that order as it comes into view (`usePlay`, `Talk.tsx`). Then
 * the follow-ups asked of it, where there are any (`then`), each a turn of its own, which
 * plays as it comes into view in its turn (`Played`). A frame for an agent's preview too
 * (`usePreviewHost`), the first the page shows taking one's place, on the page's own
 * ground (`data-previewed`), not the conversation's. Its titles are at `level`, one below
 * the heading it sits under (WCAG 1.3.1).
 *
 * It is `of` one of the page's examples, and on the page only while that one is chosen
 * (`shown`): the others are in the page's HTML too, out of sight and out of the
 * accessibility tree (`display: none`, `Agents.module.css`), so the page's Markdown keeps
 * every example's conversation, each saying which example it is of, and no script is
 * needed to read the first. One coming on plays as it comes into view, as the page's
 * first did.
 */
function Conversed({
  of,
  shown,
  conversation: { then, ...turn },
  level,
}: {
  of: string;
  shown: boolean;
  conversation: Conversation;
  level: number;
}) {
  const { ref, preview } = usePreviewHost<HTMLElement>();
  usePlay(ref, shown);
  return (
    <figure
      ref={ref}
      className={`${docs.example} ${styles.focus}`}
      data-shown={shown ? "" : undefined}
      data-previewed={preview ? "" : undefined}
    >
      {preview ? (
        <AgentPreview shown={preview} />
      ) : (
        <>
          <figcaption className={`${styles.ask} ${styles.pop}`} style={at(0)}>
            <span className={styles.visuallyHidden}>{of} example. Asked: </span>
            {askedText(turn.asked)}
          </figcaption>
          <Answered {...turn} level={level} />
          {then?.map((next) => (
            <Played key={next.call} className={styles.then} live={shown}>
              <p className={`${styles.ask} ${styles.pop}`} style={at(0)}>
                <span className={styles.visuallyHidden}>Then asked: </span>
                {askedText(next.asked)}
              </p>
              <Answered {...next} level={level} />
            </Played>
          ))}
        </>
      )}
    </figure>
  );
}

/**
 * What one of AI + MCP's first three stories shows: its conversation over the example
 * chosen above them (`ExamplePicker.tsx`, `chosen.ts`; Mat, 2026-12-19: "each example
 * should adjust the present/answer/compose sections accordingly."), the first until one
 * is chosen.
 */
export function FocusExample({
  focus,
  level = 4,
}: {
  focus: Focus;
  level?: number;
}) {
  const chosen = useChosen();
  return (
    <>
      {EXAMPLES.map(({ key, name, focuses }) => (
        <Conversed
          key={key}
          of={name}
          shown={key === chosen}
          conversation={focuses[focus]}
          level={level}
        />
      ))}
    </>
  );
}
