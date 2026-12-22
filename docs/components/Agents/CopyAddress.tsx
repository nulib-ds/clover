"use client";

import React, { useEffect, useState } from "react";

import styles from "./Agents.module.css";

/**
 * An address, free to break after its scheme and before each dot and path, never inside
 * a word: a break there (`<wbr>`) adds nothing it reads or copies.
 */
const breakable = (address: string) =>
  address.split(/(?<=:\/\/)|(?=\.)|(?<!\/)(?=\/(?!\/))/).map((piece, index) => (
    <React.Fragment key={index}>
      {index > 0 && <wbr />}
      {piece}
    </React.Fragment>
  ));

/**
 * The server's address, to copy, as every code block's Copy works (`CodeBlock.tsx`): it
 * says Copied for a moment, and a status that stays mounted says so to a screen reader
 * (WCAG 4.1.3). Its name says what it copies, its visible word first (WCAG 2.5.3).
 */
export function CopyAddress({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () =>
    navigator.clipboard?.writeText(address).then(
      () => setCopied(true),
      () => undefined,
    );
  return (
    <div className={styles.address}>
      <code className={styles.addressText}>{breakable(address)}</code>
      <button type="button" className={styles.addressCopy} onClick={copy}>
        {copied ? (
          "Copied"
        ) : (
          <>
            Copy<span className={styles.visuallyHidden}> the address</span>
          </>
        )}
      </button>
      <span role="status" className={styles.visuallyHidden}>
        {copied ? "Copied the address" : ""}
      </span>
    </div>
  );
}
