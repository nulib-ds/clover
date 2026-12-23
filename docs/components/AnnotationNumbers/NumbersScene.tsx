"use client";

import * as Clover from "@nulib/clover";
import React from "react";

import styles from "./AnnotationNumbers.module.css";

/**
 * The resource's Body, its annotations numbered (`annotationNumbers`), and beside it
 * Search, whose round buttons the numbers match (Mat, 2026-12-10), and its Annotations, to
 * pick one from the list as from the picture.
 */
export default function NumbersScene({
  content,
  canvasId,
  numbered,
}: {
  content: string;
  canvasId?: string;
  numbered: boolean;
}) {
  return (
    <Clover.Root
      iiifContent={content}
      defaultCanvasId={canvasId}
      annotationNumbers={numbered}
      className={styles.root}
    >
      {/* Straight to the Canvas, as its placeholder shows no annotations. */}
      <Clover.Body placeholder={false} style={{ height: "36rem" }} />
      <div className={styles.side}>
        <Clover.Label as="h2" className={styles.label} />
        {/* Small, as the Panel has it: its round buttons are the numbers' size. */}
        <Clover.Search size="small" headingLevel={3} />
        <Clover.Annotations headingLevel={3} />
      </div>
    </Clover.Root>
  );
}
