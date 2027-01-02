import React from "react";

import { filesTitle } from "../../../packages/clover/mcp/viewer/src/files";
import styles from "./Agents.module.css";
import { CodeLines } from "./CodeLines";
import { linesOf } from "./served";

/** A file an export writes, as AI + MCP lists it (`ExportedFiles`, `Answers.tsx`). */
export interface ShownFile {
  path: string;
  about: string;
  content: string;
  /** Its contents' language, as a fence names one. */
  lang: string;
  /** Its size, as Clover's viewer app says it ("1 kB"). */
  size: string;
}

/**
 * What a file is, its address in code: an example's is no link, and bare, the page's
 * Markdown would escape it (`https\://…`), which its build refuses.
 */
const withCode = (about: string) =>
  about.split(/(https?:\/\/\S+?)(?=[.,;]?(?:\s|$))/).map((part, index) =>
    index % 2 ? (
      <code key={index} className="nextra-code">
        {part}
      </code>
    ) : (
      part
    ),
  );

/**
 * What an export writes, listed as Clover's viewer app lists it in a conversation
 * (`packages/clover/mcp/viewer/src/files.ts`), on the page's ground with a hairline, as
 * what Clover shows is: how many files, then each by its name, its size and what it is,
 * and its contents, shown on a press, as a code block with Copy. It downloads none: these
 * are the example's, and the page's next line is to press Download all, in a conversation,
 * for one's own. There the steps that put them online are over them, which the page around
 * this list says in full.
 */
export function Files({ files }: { files: ShownFile[] }) {
  const count = filesTitle(files.length);
  return (
    <div className={styles.files}>
      <p className={styles.filesCount}>{count}</p>
      <ul className={styles.filesList} aria-label={count}>
        {files.map((file) => (
          <li key={file.path} className={styles.file}>
            <p className={styles.fileLine}>
              <code className={styles.fileName}>{file.path}</code>
              {/* Read, and in the Markdown, between its name and its size. */}
              <span className={styles.visuallyHidden}>, </span>
              <span className={styles.fileSize}>{file.size}</span>
            </p>
            <p className={styles.fileAbout}>{withCode(file.about)}</p>
            <details className={styles.fileContents}>
              <summary aria-label={`Contents of ${file.path}`}>
                Contents
              </summary>
              <CodeLines
                lang={file.lang}
                lines={linesOf(file.content.trimEnd())}
              />
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
