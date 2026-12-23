"use client";

import dynamic from "next/dynamic";
import React, { useState } from "react";

import { ExampleSwitch } from "docs/components/Clover4/ExampleSwitch";
import { EXAMPLE, example } from "docs/lib/example";
import { useCanvasId } from "docs/lib/useCanvasId";
import { useMock } from "docs/lib/useMock";
import styles from "./AnnotationNumbers.module.css";

/**
 * The annotations' numbers, to try by hand (`/test/annotation-numbers`; Mat, 2026-12-10: "I
 * want to consider it for annotations numbering"): each annotation the Annotations list
 * shows numbered, on its hotspot and beside its entry, from 1 in each view, a spread's
 * Canvases together (Mat, 2026-12-10: "each spread should have numbers in the view, and
 * also in the annotations list"), never a search's results
 * (`packages/clover/src/core/annotation-numbers.ts`). A number stands outside what it
 * numbers (Mat, 2026-12-21: "the NUMBER circle should never overlap the annotation
 * bounds"; `packages/clover/src/components/Canvas/numbers/marks.ts`), squared at the corner
 * by it (Mat, 2026-12-22: "almost like a comment"), and none overlaps another: those that
 * would are one control, which lists them (2026-12-21: "if they do, they should compound to
 * a select like interface"; `JoinedNumbers.tsx`, beside it), as the spreads of lines show. A
 * toggle beside each eye hides them (2026-12-22; `ui/HideToggle.tsx`). The switches are the
 * Root's `annotationNumbers`, and a page's two properties for the number's size and gap.
 */

const Scene = dynamic(() => import("./NumbersScene"), {
  ssr: false,
  loading: () => null,
});

const RESOURCES = [
  {
    key: "catalog",
    label: "Catalog page",
    mock: "paged/manifest.json",
    canvas: "Page 24",
  },
  { key: "plate", label: "Plate", mock: "tagging/manifest.json" },
  {
    key: "point",
    label: "Point",
    url: "https://iiif.io/api/cookbook/recipe/0135-annotating-point-in-canvas/manifest.json",
  },
  // A shape drawn round a fountain: its number is by its line, never its box's corner.
  {
    key: "shape",
    label: "Shape",
    url: "https://iiif.io/api/cookbook/recipe/0261-non-rectangular-commenting/manifest.json",
  },
  // A georeference, listed as a place and never counted; a comment on the whole sheet,
  // 1, with no hotspot; and a tag, 2.
  {
    key: "sheet",
    label: "Map sheet",
    mock: "sanborn/manifest.json",
    canvas: "Sheet 24",
  },
  // Each line a tag, 4 on each page of one spread, counted on across it: 1 to 8.
  {
    key: "spread",
    label: "Spread",
    mock: "annotation-collection/manifest.json",
    canvas: "Page 3",
  },
  // The same, 30 and 32 lines on one spread: 1 to 62.
  {
    key: "lines",
    label: "Lines",
    mock: "annotation-collection/manifest.json",
    canvas: "Page 16",
  },
];

const SHOWN = [
  { key: "numbered", label: "Numbered" },
  { key: "plain", label: "Without" },
];

// Clover's own size first (`Numbers.css`), Search's round buttons in the Panel, so the page
// sets none; then two smaller, to compare.
const SIZES = [
  { key: "26", label: "26px, as Search", value: undefined },
  {
    key: "22",
    label: "22px",
    value: "calc(var(--clover-text-xs) + var(--clover-space-s))",
  },
  {
    key: "20",
    label: "20px",
    value: "calc(var(--clover-text-xs) + 2 * var(--clover-space-2xs))",
  },
];

// The default is 2xs (Mat, 2026-12-11: "2xs should be default").
const GAPS = [
  { key: "2xs", label: "2xs", value: undefined },
  { key: "xs", label: "xs", value: "var(--clover-space-xs)" },
  { key: "s", label: "s", value: "var(--clover-space-s)" },
];

export function AnnotationNumbers() {
  const [resource, setResource] = useState(0);
  const [shown, setShown] = useState(0);
  const [size, setSize] = useState(0);
  const [gap, setGap] = useState(0);
  const chosen = RESOURCES[resource];
  const mock = useMock(chosen.mock ?? "");
  const url = chosen.mock ? mock : (chosen.url ?? null);
  const canvasId = useCanvasId(chosen.canvas ? url : null, chosen.canvas);
  const ready = url && (!chosen.canvas || canvasId !== undefined);

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Annotation numbers</h1>
      <p className={styles.lede}>
        With a Root’s <code>annotationNumbers</code>, each annotation the
        Annotations list shows has its number on the picture, square at the
        corner by it as a comment is, and more quietly before it in the list and
        the Body’s annotations menu, where a toggle beside the eye hides the
        numbers. Numbers count from 1 in each view, across both pages of a
        spread, which the list heads with both its pages’ labels. A number
        stands outside its annotation, however small that is: over it, or at the
        left of lines of text, or else at the first side that is clear of the
        other annotations and the Body’s edge. The annotation’s popover opens
        beside its number. Numbers that would overlap are one control, 4–11 for
        instance, which lists them as a select does, and they part as the view
        zooms in. A search’s results have no number, and a point’s marker is its
        number.
      </p>
      <div className={styles.switches}>
        <ExampleSwitch
          id="numbers-resource"
          label="Resource"
          options={RESOURCES}
          chosen={resource}
          onChoose={setResource}
        />
        <ExampleSwitch
          id="numbers-shown"
          label="Hotspots"
          options={SHOWN}
          chosen={shown}
          onChoose={setShown}
        />
        <ExampleSwitch
          id="numbers-size"
          label="Number size"
          options={SIZES}
          chosen={size}
          onChoose={setSize}
        />
        <ExampleSwitch
          id="numbers-gap"
          label="Gap"
          options={GAPS}
          chosen={gap}
          onChoose={setGap}
        />
      </div>
      <div
        className={styles.card}
        style={
          {
            "--clover-annotation-number-size": SIZES[size].value,
            "--clover-annotation-number-gap": GAPS[gap].value,
          } as React.CSSProperties
        }
        {...example(EXAMPLE)}
      >
        {ready && (
          <Scene
            key={url}
            content={url}
            canvasId={canvasId ?? undefined}
            numbered={SHOWN[shown].key === "numbered"}
          />
        )}
      </div>
    </div>
  );
}
