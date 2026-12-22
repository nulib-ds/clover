import React from "react";

import styles from "./Agents.module.css";
import { Ask } from "./Ask";
import { Played } from "./Played";
import { Reply } from "./Talk";

/** When Clover answers, after the question pops in. */
const ASKED = 320;

/**
 * A question and Clover's answer, on the page's own ground (Mat, 2026-12-18: "conversation
 * motif do it for the whole page"): what a person asks, at its end, then what Clover says,
 * a box of the page's own words (paragraphs, a call to action, a command), played as it
 * comes into view (`Played`).
 *
 * Its `id`, where it has one, is an address to it, as a heading's is.
 *
 * ```mdx
 * <Turn ask="What do you keep?">
 *
 * One line for each request…
 *
 * </Turn>
 * ```
 */
export function Turn({
  id,
  ask,
  children,
}: {
  id?: string;
  ask: string;
  children: React.ReactNode;
}) {
  return (
    <Played id={id} className={styles.turn}>
      <Ask text={ask} />
      <Reply from={ASKED} wide>
        {children}
      </Reply>
    </Played>
  );
}
