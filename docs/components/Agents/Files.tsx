"use client";

import Link from "next/link";
import React, { useSyncExternalStore } from "react";

import type { Line } from "docs/lib/live-code";

import {
  filesTitle,
  ONLINE_STEPS,
  onlineOf,
} from "../../../packages/clover/mcp/viewer/src/files";
import styles from "./Agents.module.css";
import { CodeLines } from "./CodeLines";

/** A file an export writes, as AI + MCP lists it (`ExportedFiles`, `Answers.tsx`). */
export interface ShownFile {
  path: string;
  type: string;
  about: string;
  content: string;
  /** Its contents' language, as a fence names one. */
  lang: string;
  /** Its size, as Clover's viewer app says it ("1 kB"). */
  size: string;
}

/** A file's text as a code block's lines, a line of it a line of the block. */
const linesOf = (text: string): Line[] =>
  text
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => ({ depth: 0, tokens: line ? [{ text: line }] : [] }));

/** Saves a file as the browser saves a download, named by its path. */
function save({ path, type, content }: ShownFile) {
  const address = URL.createObjectURL(
    new Blob([content], { type: `${type};charset=utf-8` }),
  );
  const link = document.createElement("a");
  link.href = address;
  link.download = path;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(address), 1000);
}

/** How long between one file and the next as all of them are saved, one at a time. */
const BETWEEN = 250;

/** The steps that put the page online, as this site's own address for them. */
const steps = (({ pathname, hash }) => pathname + hash)(new URL(ONLINE_STEPS));

/** Nothing to follow: whether the page has its scripts is known once, as it hydrates. */
const subscribe = () => () => {};

/**
 * What an export writes, listed as Clover's viewer app lists it in a conversation
 * (`packages/clover/mcp/viewer/src/files.ts`), on the page's ground with a hairline, as
 * what Clover shows is: how many files, then each by its name, its size and what it is,
 * and its contents, shown on a press, as a code block with Copy. Once the page has its
 * scripts, a press of a file's name downloads it, and Download all downloads each in turn,
 * as a host that saves files does: where scripts do not run, and in the page's Markdown,
 * the list is there without them. Where the files hold a page, it says how to put it
 * online, in the app's words, with a link to the steps on Build.
 */
export function Files({ files }: { files: ShownFile[] }) {
  const saves = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const count = filesTitle(files.length);
  const online = onlineOf(files.map(({ path }) => path));
  const saveAll = async () => {
    for (const [at, file] of files.entries()) {
      if (at) await new Promise((done) => window.setTimeout(done, BETWEEN));
      save(file);
    }
  };
  return (
    <div className={styles.files}>
      <div className={styles.filesHead}>
        <p className={styles.filesCount}>{count}</p>
        {saves && files.length > 1 && (
          <button type="button" className={styles.fileSave} onClick={saveAll}>
            Download all
          </button>
        )}
      </div>
      {online && (
        <p className={styles.filesOnline}>
          {online.before}
          <Link href={steps}>{online.link}</Link>
          {online.after}
        </p>
      )}
      <ul className={styles.filesList} aria-label={count}>
        {files.map((file) => (
          <li key={file.path} className={styles.file}>
            <p className={styles.fileLine}>
              {saves ? (
                <button
                  type="button"
                  className={styles.fileSave}
                  aria-label={`Download ${file.path}`}
                  onClick={() => save(file)}
                >
                  <code>{file.path}</code>
                </button>
              ) : (
                <code className={styles.fileName}>{file.path}</code>
              )}
              {/* Read, and in the Markdown, between its name and its size. */}
              <span className={styles.visuallyHidden}>, </span>
              <span className={styles.fileSize}>{file.size}</span>
            </p>
            <p className={styles.fileAbout}>{file.about}</p>
            <details className={styles.fileContents}>
              <summary aria-label={`Contents of ${file.path}`}>
                Contents
              </summary>
              <CodeLines lang={file.lang} lines={linesOf(file.content)} />
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
