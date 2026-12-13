"use client";

import React, { useEffect, useState } from "react";
import styles from "docs/components/Home/Home.module.css";

/**
 * A command on the code editor's black, with a Copy button at its end (Mat, 2026-10-22),
 * as the example viewer's editor has one: it says Copied for a moment, in its own words
 * and, for a screen reader, in a status that stays mounted (WCAG 4.1.3). Install's, for
 * the way and app chosen over it (`Install.tsx`), `npm install @nulib/clover` to start.
 * A command comes in the pieces its lines may break between, so a long one breaks where
 * it still reads as one command (`claude mcp add clover --`, then the server's), each
 * line after the first set in; settings (Claude Desktop's) come as their file has them,
 * and take the row under the button.
 */
export function InstallCommand({
  command = ["npm install @nulib/clover"],
  settings,
  copied: said = "Copied the install command",
}: {
  command?: string[];
  settings?: string;
  /** What the status says once it is copied. */
  copied?: string;
}) {
  const text = settings ?? command.join(" ");
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  // Another command's Copied is not this one's.
  const shown = copied === text;
  return (
    <div
      className={styles.install}
      id="install"
      data-settings={settings ? "" : undefined}
    >
      <pre className={styles.installCode}>
        <code>
          {settings
            ? settings.split("\n").map((line, index) => {
                const words = line.trimStart();
                return (
                  <span
                    key={index}
                    className={styles.installLine}
                    data-indent={line.length - words.length || undefined}
                  >
                    {words}
                  </span>
                );
              })
            : command.map((piece, index) => (
                <React.Fragment key={piece}>
                  {index > 0 && " "}
                  <span className={styles.installPiece}>{piece}</span>
                </React.Fragment>
              ))}
        </code>
      </pre>
      <button
        type="button"
        className={styles.installCopy}
        onClick={() =>
          navigator.clipboard?.writeText(text).then(
            () => setCopied(text),
            () => undefined,
          )
        }
      >
        {shown ? "Copied" : "Copy"}
      </button>
      <span role="status" className={styles.visuallyHidden}>
        {shown ? said : ""}
      </span>
    </div>
  );
}
