"use client";

import React from "react";
import frame from "docs/components/Clover4/ViewerDocs.module.css";
import { example } from "docs/lib/example";
import { LANGUAGE_EXAMPLES } from "docs/lib/i18n-examples";
import { useRouter } from "docs/lib/router";
import styles from "./LanguageExample.module.css";

/**
 * A live example of one call to `initCloverI18n`, on the i18n page
 * (`content/docs/i18n.mdx`; Mat, 2026-12-02: "show example for this"): the Viewer over the
 * catalog after the call, and under it the call's code, which the page gives as children,
 * in both flavors. The Viewer is on a page of its own in a frame
 * (`app/examples/i18n/[page]`, `docs/lib/i18n-examples.ts`), as Clover's translator is one
 * for a page: called here, it would change every example on the docs' page. The frame is
 * named for what it shows, loads as it nears the window, and its title takes the level
 * one below the heading the example sits under (`level`, 3 under an `h2`). Not a preview
 * host: an agent's preview would speak the docs page's language, not the example's.
 */
export function LanguageExample({
  children,
  page,
  level = 3,
}: {
  children?: React.ReactNode;
  page: keyof typeof LANGUAGE_EXAMPLES;
  level?: 2 | 3 | 4 | 5 | 6;
}) {
  const { basePath } = useRouter();
  return (
    <figure className={frame.example}>
      {/* A template, to the card's edges; the frame names it, as an example. */}
      <div className={frame.preview} data-bleed="" {...example()}>
        <iframe
          className={styles.frame}
          loading="lazy"
          src={`${basePath}/examples/i18n/${page}.html?level=${level}`}
          title={`Example: ${LANGUAGE_EXAMPLES[page].name}`}
        />
      </div>
      <div className={frame.code}>{children}</div>
    </figure>
  );
}
