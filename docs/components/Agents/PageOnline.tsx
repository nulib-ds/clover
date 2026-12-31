import React from "react";

import type { ExportCallKey } from "docs/lib/agents-calls";

import styles from "./Agents.module.css";
import { Result } from "./Result";
import { exportedFor } from "./served";

/**
 * The page an export makes, as it is once it is online (Mat, 2026-12-31: "how would a
 * layperson do this?"): what Clover shows for the call, live (`Result.tsx`), in a browser's
 * window, under the address the page has there, which is the export's own answer
 * (`exportedFor`), written as a browser writes one. The place is an example's, so its
 * address is words, and no link.
 */
export async function PageOnline({
  call,
  level,
}: {
  call: ExportCallKey;
  level: number;
}) {
  const { online } = await exportedFor(call);
  const address = online?.addresses?.["index.html"];
  if (!address) throw new Error(`${call} is exported for no address.`);
  return (
    <div className={styles.window}>
      <p className={styles.windowBar}>
        <span className={styles.visuallyHidden}>The page’s address: </span>
        <code className={styles.windowAddress}>{asShown(address)}</code>
      </p>
      <Result call={call} level={level} />
    </div>
  );
}

/** An address as a browser's bar shows it: without its scheme, or the last slash. */
export const asShown = (address: string) =>
  address.replace(/^https:\/\//, "").replace(/\/$/, "");
