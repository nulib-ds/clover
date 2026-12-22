import React from "react";

import { ADD_TO_CLAUDE } from "docs/lib/mcp-server";

import styles from "./Agents.module.css";

/**
 * The link that opens Claude's form for a custom connector with Clover filled in, as a
 * solid call to action (`.cta-solid`), the first of Connect's steps for Claude.
 * Opened in a new tab, as the docs' links to other sites are, and said so.
 */
export function AddToClaude() {
  return (
    <p className={styles.cta}>
      <a
        className="cta-solid"
        href={ADD_TO_CLAUDE}
        target="_blank"
        rel="noreferrer"
      >
        Add Clover to Claude
        <span className={styles.visuallyHidden}> (opens in a new tab)</span>
        <span aria-hidden="true">↗</span>
      </a>
    </p>
  );
}
