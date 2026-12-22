import React from "react";

import styles from "./Agents.module.css";
import { Ask } from "./Ask";

/**
 * What to say to an assistant, where a page under AI + MCP takes someone through a
 * workflow (Connect's first Manifest, Build's Export a layout): a person's message as the
 * conversations show one, with Copy, so a researcher pastes it rather than work out what
 * to ask (Mat, 2026-12-21: "make sure things are clear to researchers and workflows make
 * sense"). It is an instruction, so it is there at once, never played as a conversation
 * is.
 *
 * ```mdx
 * <Say text="Open this print in Clover: https://…/manifest.json" />
 * ```
 */
export function Say({ text }: { text: string }) {
  return (
    <div className={styles.say}>
      <Ask text={text} copy />
    </div>
  );
}
