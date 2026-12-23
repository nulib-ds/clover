/*
 * Each annotation's number, where the page numbers them (`annotationNumbers`, of a Root or
 * of a Canvas alone; Mat, 2026-12-10: "each spread should have numbers in the view, and
 * also in the annotations list. consider how multi canvas spreads would show"). A Canvas
 * shows each on its hotspot (`components/Canvas/numbers/`) and in its menu, and the
 * Annotations list beside its entry, all from here, so they never disagree.
 */
import { type AnnotationSet, selectListedSets } from "./annotation-sets";
import type { Manifest } from "./presentation";
import { type Sequence, selectSequence } from "./selectors";
import { type View, viewOf } from "./sequence";

/**
 * The annotations' numbers where they show, on the picture and in its menu, and whether
 * they are switched off (Mat, 2026-12-22: "add a control to toggle numbers on/off . it
 * should be wherever the hide annotations are also toggleable"): one choice for both, and
 * for the Annotations list, a Root's (`numbersHidden`), else the Canvas's own.
 */
export interface AnnotationNumbers {
  of: ReadonlyMap<string, number>;
  hidden: boolean;
  onHide: (hidden: boolean) => void;
}

type Views = { canvases: ReadonlyArray<{ id: string }>; views: View[] };

/** Each Canvas's place in the sequence. */
const placesIn = ({ canvases }: Views) =>
  new Map(canvases.map((canvas, index) => [canvas.id, index]));

/**
 * The view each Canvas is in, by which its annotations are counted (`numberEntries`) and
 * the Annotations list heads them, a spread's pages under one heading (Mat, 2026-12-10:
 * "Head by spread"): the view's place in the sequence, or, for a Canvas outside it
 * (another Manifest's, which a set may name), its own id, alone.
 */
export function viewKeys(
  sequence: Views,
): (canvasId: string) => number | string {
  const order = placesIn(sequence);
  return (canvasId) => {
    const index = order.get(canvasId);
    return index === undefined ? canvasId : viewOf(sequence.views, index);
  };
}

/**
 * Each entry's number, from 1 again in each view, so the Canvases of a spread count on
 * together and no two numbers in view are alike: by Canvas, as the Annotations list orders
 * its groups (`inOrder` there: the Canvases' sequence where every Canvas is in it, else as
 * the annotations come), then in the entries' own order, their sets' (Mat, 2026-12-10). A
 * Canvas outside the sequence counts alone (`viewKeys`). An annotation given twice keeps
 * its first number.
 */
export function numberEntries(
  entries: ReadonlyArray<{ id: string; canvasId: string }>,
  sequence: Views,
): Map<string, number> {
  const order = placesIn(sequence);
  const viewIn = viewKeys(sequence);
  const byCanvas = new Map<string, string[]>();
  for (const { id, canvasId } of entries) {
    const ids = byCanvas.get(canvasId);
    if (ids) ids.push(id);
    else byCanvas.set(canvasId, [id]);
  }
  const groups = [...byCanvas.keys()];
  if (groups.every((canvasId) => order.has(canvasId)))
    groups.sort((a, b) => order.get(a)! - order.get(b)!);
  const numbers = new Map<string, number>();
  const counts = new Map<string | number, number>();
  for (const canvasId of groups) {
    const view = viewIn(canvasId);
    for (const id of byCanvas.get(canvasId)!) {
      if (numbers.has(id)) continue;
      const number = (counts.get(view) ?? 0) + 1;
      counts.set(view, number);
      numbers.set(id, number);
    }
  }
  return numbers;
}

const numbered = new WeakMap<
  AnnotationSet[],
  WeakMap<Sequence, Map<string, number>>
>();

/**
 * In a Root, each annotation the Annotations list shows (`selectListedSets`: never a
 * search's results, nor the OCR they point into), numbered by view (`numberEntries`). The
 * same map comes back while nothing changes.
 */
export function selectAnnotationNumbers(
  manifest: Manifest | null,
  added: AnnotationSet[],
): Map<string, number> {
  const sets = selectListedSets(manifest, added);
  const sequence = selectSequence(manifest);
  let bySequence = numbered.get(sets);
  if (!bySequence) numbered.set(sets, (bySequence = new WeakMap()));
  let numbers = bySequence.get(sequence);
  if (!numbers) {
    numbers = numberEntries(
      sets.flatMap((set) => set.entries),
      sequence,
    );
    bySequence.set(sequence, numbers);
  }
  return numbers;
}
