"use client";

import React, { useEffect, useId, useRef } from "react";

import { example } from "docs/lib/example";
import { closePreview } from "docs/lib/webmcp/preview-store";
import { chooseByArrow } from "../../../packages/clover/src/ui/radioKeys";

import styles from "./Agents.module.css";
import { choose, useChosen } from "./chosen";
import { EXAMPLES } from "./focuses";

/**
 * The examples AI + MCP's first three stories show, above them (Mat, 2026-12-19: "above
 * this, show three examples. 1 hokusai, 2 nuremburg trials, 3, james turner", then "each
 * example should adjust the present/answer/compose sections accordingly."): a picture of
 * each, its name, and a few words of IIIF on what it is, and the one chosen is what
 * Present, Answer, and Compose each show (`FocusExample.tsx`).
 *
 * Worked and drawn as the homepage's formats are (`FormatPicker.tsx`): native radios, one
 * stop in the tab order, the arrow keys moving between them, each named by its visible
 * words (WCAG 2.5.3), its picture decoration. The chosen one is ringed as Clover's Items
 * rings an item, and its name is semibold, so the choice never rests on color (1.4.1).
 * The group says what choosing does, in the words under it (`aria-describedby`), so a
 * change further down the page is no surprise (3.2.2). Choosing one puts away an agent's
 * preview, which has the place of Present's example, so the stories show what was chosen.
 * What it lists is sample material, so it is marked as the playground's select is
 * (`example()`, with no name of its own: the group has one). In the page's Markdown each
 * reads "Hokusai: Collection of 46 Manifests": its picture, which says nothing its name
 * does not, is left out (`aria-hidden`), and what it is comes after its name as a note
 * does (`data-entry-note`, `scripts/build-agent-docs.mjs`).
 */
export function ExamplePicker() {
  const name = useId();
  const says = useId();
  const chosen = useChosen();
  const group = useRef<HTMLDivElement>(null);
  // One chosen before the page's scripts came is the stories' too: its radio is checked by
  // then, so pressing it again would change nothing.
  useEffect(() => {
    const checked =
      group.current?.querySelector<HTMLInputElement>("input:checked")?.value;
    const each = EXAMPLES.find(({ key }) => key === checked);
    if (each) choose(each.key);
  }, []);
  return (
    <div className={styles.picker}>
      <div
        ref={group}
        className={styles.picks}
        role="radiogroup"
        aria-label="Example"
        aria-describedby={says}
        {...example()}
      >
        {EXAMPLES.map((each) => (
          <label key={each.key} className={styles.pick}>
            <input
              className={styles.visuallyHidden}
              type="radio"
              name={name}
              value={each.key}
              checked={chosen === each.key}
              onChange={() => {
                closePreview();
                choose(each.key);
              }}
              onKeyDown={chooseByArrow}
            />
            <span className={styles.pickThumb} aria-hidden="true">
              {/* A static export, images unoptimized: next/image adds nothing. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={each.thumbnail} alt="" />
            </span>
            <span className={styles.pickName}>{each.name}</span>
            <span className={styles.pickHolds} data-entry-note="">
              {each.holds}
            </span>
          </label>
        ))}
      </div>
      <p id={says} className={styles.pickerSays}>
        Choose an example, and Present, Answer, and Compose each show it.
      </p>
    </div>
  );
}
