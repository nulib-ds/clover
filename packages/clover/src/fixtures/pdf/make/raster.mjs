/**
 * The pictures in the test PDFs, made here so that no one else's rights are in them: a
 * small landscape, and pages of words set as a scanner sees them, dot by dot.
 */
import { UNITS, glyphOf, widthOf } from "./font.mjs";

/** The landscape's colors: a sky, a sun, two hills and a field. */
const COLORS = [
  [205, 226, 240],
  [244, 186, 70],
  [112, 150, 120],
  [58, 104, 84],
  [222, 206, 150],
];
export const PALETTE = Uint8Array.from(COLORS.flat());

/** The landscape's color at a point, by its number in `PALETTE`; both run from 0 to 1. */
export function landscapeAt(x, y) {
  if (y > 0.84 + 0.03 * Math.sin(x * 5)) return 4;
  if (y > 0.62 + 0.16 * Math.sin(x * 4 + 2.6)) return 3;
  if (y > 0.5 + 0.12 * Math.sin(x * 5.4)) return 2;
  return Math.hypot((x - 0.74) * 1.5, y - 0.26) < 0.13 ? 1 : 0;
}

/** The landscape as one byte a pixel, each a color's number. */
export function landscape(width, height) {
  return Uint8Array.from({ length: width * height }, (_, i) =>
    landscapeAt(
      ((i % width) + 0.5) / width,
      (Math.floor(i / width) + 0.5) / height,
    ),
  );
}

/** A sheet of dots, one byte each: 1 where there is ink. */
export class Sheet {
  constructor(width, height) {
    Object.assign(this, { width, height });
    this.dots = new Uint8Array(width * height);
  }

  /**
   * Sets `text` with its first letter's foot at `x`, `y`, `size` dots to the em. `turn`
   * is the slope of a sheet that lay a little askew on the glass.
   */
  text(text, x, y, size, { turn = 0 } = {}) {
    const scale = size / UNITS;
    const edges = [];
    let left = x;
    for (const char of text) {
      const { contours, advance } = glyphOf(char);
      const place = ({ x: gx, y: gy }) => {
        const [px, py] = [left + gx * scale, y - gy * scale];
        return [px - py * turn, py + px * turn];
      };
      for (const contour of contours) addEdges(edges, contour, place);
      left += advance * scale;
    }
    this.fill(edges);
  }

  /** Fills an outline's edges, a row at a time, by the nonzero rule. */
  fill(edges) {
    const { width, height, dots } = this;
    const rows = new Map();
    for (const [x0, y0, x1, y1] of edges) {
      const [top, foot] = y0 < y1 ? [y0, y1] : [y1, y0];
      for (let row = Math.ceil(top - 0.5); row + 0.5 < foot; row++) {
        if (row < 0 || row >= height) continue;
        const at = x0 + ((row + 0.5 - y0) / (y1 - y0)) * (x1 - x0);
        if (!rows.has(row)) rows.set(row, []);
        rows.get(row).push([at, y0 < y1 ? 1 : -1]);
      }
    }
    for (const [row, crossings] of rows) {
      crossings.sort((a, b) => a[0] - b[0]);
      let winding = 0;
      crossings.forEach(([at, way], i) => {
        winding += way;
        if (!winding) return;
        const end = Math.min(width, Math.ceil(crossings[i + 1][0] - 0.5));
        for (let x = Math.max(0, Math.ceil(at - 0.5)); x < end; x++)
          dots[row * width + x] = 1;
      });
    }
  }
}

/** A contour's edges, its curves cut into short lines. */
function addEdges(edges, contour, place) {
  const start = contour.findIndex(({ on }) => on);
  const points = [...contour.slice(start), ...contour.slice(0, start + 1)];
  let from = place(points[0]);
  const lineTo = (to) => {
    if (from[1] !== to[1]) edges.push([...from, ...to]);
    from = to;
  };
  for (let i = 1; i < points.length; i++) {
    if (points[i].on) {
      lineTo(place(points[i]));
      continue;
    }
    const [a, b, c] = [from, place(points[i]), place(points[i + 1])];
    for (let t = 0.25; t <= 1; t += 0.25) {
      const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      lineTo([p * a[0] + q * b[0] + r * c[0], p * a[1] + q * b[1] + r * c[1]]);
    }
    i++;
  }
}

/** `text` in lines no wider than `width`. */
export function wrap(text, size, width) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const line = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (widthOf(line, size) <= width) lines[lines.length - 1] = line;
    else lines.push(word);
  }
  return lines;
}
