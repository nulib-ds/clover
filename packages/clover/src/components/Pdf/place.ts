/*
 * The sums of a PDF's column, apart from the browser (`column.ts`): how far a zoom goes, a
 * page's name, the page at a height, and what a picture that couldn't be read was.
 */

/** What a press or a key zooms by, as a Scene's does. */
const STEP = 1.5;
/** As far in as it goes: seven and a half times the width it opens at. */
export const MOST = STEP ** 5;

/**
 * The zoom one step in (1) or out (-1) from `zoom`, 1 being a page as wide as the box:
 * never past `MOST`, nor out past `least`, where a whole page shows. A step that would
 * pass the width a page opens at stops there.
 */
export function zoomed(zoom: number, by: 1 | -1, least: number): number {
  const next = zoom * STEP ** by;
  // One side of it and the other, or all but on it.
  if (zoom !== 1 && (zoom - 1) * (next - 1) < 0.001) return 1;
  return Math.max(Math.min(next, MOST), Math.min(least, zoom));
}

/** A page's label, "iii", where the PDF gives it one that says more than its number does. */
export function pageLabel(index: number, label?: string | null) {
  const own = label?.trim();
  return own && own !== String(index + 1) ? own : undefined;
}

/** What a page is called: its place, "3 / 137", after its label if it has one, "iii 3 / 137". */
export function pageName(index: number, count: number, label?: string | null) {
  const own = pageLabel(index, label);
  return `${own ? `${own} ` : ""}${index + 1} / ${count}`;
}

/** The first of `count` pages, one under another, that ends below `y`: else the last. */
export function pageAt(
  y: number,
  count: number,
  bottomOf: (index: number) => number,
): number {
  let from = 0;
  let to = count - 1;
  while (from < to) {
    const middle = (from + to) >> 1;
    if (bottomOf(middle) > y) to = middle;
    else from = middle + 1;
  }
  return from;
}

/**
 * Whether a picture PDF.js gave up on was the page, as a scan's is, rather than something
 * on it: it has the page's shape. One of no known size was the page where the page has no
 * words, as nothing else there would tell what is missing.
 */
export function wasThePage(
  picture: { width: number; height: number },
  page: { width: number; height: number; isTurned?: boolean },
  hasWords: boolean,
): boolean {
  if (!picture.width || !picture.height) return !hasWords;
  // The picture is as it is on the page before the PDF turns that.
  const own = page.isTurned
    ? page.height / page.width
    : page.width / page.height;
  const shape = picture.width / picture.height / own;
  return shape > 0.9 && shape < 1.1;
}
