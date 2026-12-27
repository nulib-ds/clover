import { followable } from "../../../core/followable";
import type { OpenPdf, PDFPageProxy } from "../engine";
import {
  sizeOf,
  touch,
  type Box,
  type Layer,
  type Point,
  type Run,
  type Sheet,
} from "./layer";
import { clean } from "./tags";

/** A link in a PDF that goes somewhere Clover follows, as far as is known yet. */
export interface PdfLink {
  /** Its id in the page's tree of tags. */
  id: string;
  /** What a press on it lands on: a box for each line it runs over. */
  boxes: Box[];
  /** Where it goes: an address, or a page of the PDF, from 0, once PDF.js has found it, or none. */
  to: string | Promise<number | undefined>;
  /** The same by a name, alike for two that go to one place. */
  place: string;
  /** The words under it, as PDF.js finds them. */
  covers: string;
  /** What the PDF says of it. */
  says: string;
  /** Its border's look, and how wide that is at its left, top, right and bottom. */
  border?: { look: Partial<CSSStyleDeclaration>; wide: number[] };
}

/** What a page says in its picture and not in its text: a typed note, or what a field holds. */
export interface Painted {
  /** Its id in the page's tree of tags. */
  id: string;
  words: string;
  /** The one it is in. */
  boxes: Box[];
  /** The height of its font. */
  size: number;
  /** How far apart its lines are, of that. */
  line: number;
  /** Where a line of it starts, from the box's lower left corner, and how far under that its last is. */
  at: number[];
  down: number;
  /** The way its lines go, in degrees. */
  turn: number;
}

/** More lines than a page has for a link to run over: a PDF can say any number. */
const MOST_BOXES = 500;

/** How long links are looked at before the web page has its thread back, in milliseconds. */
const SLICE = 50;

/** Never on a screen: an annotation's flags for hidden, and for no view. */
const UNSEEN = 2 | 32;

/** The id of a page's group on the web page, which the PDF's links to that page name. */
export const pageId = ({ id }: OpenPdf, index: number): string =>
  `clover-pdf-${id}-page-${index + 1}`;

/**
 * A page's links that go somewhere, by their ids in its tree of tags: to an address Clover
 * follows, or to a page of the PDF. One that does something else (a named action, an
 * attachment, a layer's switch, a form's reset, a tip alone) has nothing to do here, so it is
 * left out and its words are words. With them, the words the page has in its picture alone.
 */
export async function readLinks(
  { pdf }: OpenPdf,
  page: PDFPageProxy,
  sheet: Sheet,
): Promise<{ links: Map<string, PdfLink>; painted: Painted[] }> {
  const { unit } = sheet;
  /** A point on the sheet, of 72 to an inch. */
  const point = unit / page.userUnit;
  /** Some of it is on the page, so there is something to press, and to ring. */
  const onPage = ({ left, top, right, bottom }: Box) =>
    Math.max(left, 0) < Math.min(right, sheet.width) &&
    Math.max(top, 0) < Math.min(bottom, sheet.height);
  const pageOf = async (dest: any) => {
    const [at] =
      (typeof dest === "string" ? await pdf.getDestination(dest) : dest) ?? [];
    const index = Number.isInteger(at) ? at : await pdf.getPageIndex(at);
    return index >= 0 && index < pdf.numPages ? index : undefined;
  };
  const painted: Painted[] = [];
  const read = (one: any): PdfLink[] => {
    // PDF.js has these too, as a script in the PDF may show them, which Clover runs none of. And
    // a comment's window with no size is nowhere.
    if (one.annotationFlags & UNSEEN || !one.rect) return [];
    const id = `pdfjs_internal_id_${one.id}`;
    const { rect, quadPoints: quads = [] } = one;
    const box = sheet.box(rect);
    if (one.subtype !== "Link") {
      const words = wordsOf(one);
      if (!words || !onPage(box)) return [];
      const high = box.bottom - box.top;
      const { fontSize } = one.defaultAppearanceData ?? {};
      const size = Math.abs(fontSize * unit) || Math.min(12 * point, high);
      const turn = one.rotation;
      const wide = box.right - box.left;
      // Where PDF.js makes a note's look itself it says these two wrong, with a line's height for the
      // box's: that has the first line a letter's height in from its top, whichever side is up.
      const turned: Record<number, Point> = one.hasAppearance
        ? {}
        : { 180: [wide, size], 270: [wide - size, high] };
      const at = turned[turn] ??
        one.textPosition?.map((to: number) => to * unit) ?? [
          2 * point,
          (high - 0.7 * size) / 2,
        ];
      // It says where the last line starts, but the first where it makes a note's look itself, whose
      // lines it has farther apart.
      const under = one.hasAppearance ? 0 : words.split("\n").length - 1;
      const line = under ? 1.35 : LINE;
      const down = under * line * size;
      painted.push({ id, words, boxes: [box], size, line, at, down, turn });
      return [];
    }
    const { url, dest } = one;
    // PDF.js may have to load much of the file to find a page, so nothing waits for it.
    const to = url
      ? followable(url)
      : dest && pageOf(dest).catch(() => undefined);
    const boxes: Box[] = [];
    for (let n = 0; n < Math.min(quads.length, 8 * MOST_BOXES); n += 8)
      boxes.push(
        sheet.box([quads[n], quads[n + 5], quads[n + 2], quads[n + 1]]),
      );
    const shown = (boxes.length ? boxes : [box]).filter(onPage);
    if (!to || !shown.length) return [];
    const link: PdfLink = {
      id,
      boxes: shown,
      to,
      place: url
        ? String(to)
        : JSON.stringify(typeof dest === "string" ? dest : dest[0]),
      covers: clean(one.overlaidText)?.replace(/\s+/g, " ") ?? "",
      says: clean(one.contentsObj?.str) ?? "",
      border: borderOf(one, unit),
    };
    return [link];
  };
  const found = (await page.getAnnotations()).flatMap((one) => {
    try {
      return read(one);
    } catch {
      // One that can't be read never takes the rest with it.
      return [];
    }
  });
  return { links: new Map(found.map((one) => [one.id, one])), painted };
}

/** What the page's picture has for a note typed on it, or for a field: its words, choice or tick. */
function wordsOf({
  textContent,
  hasAppearance,
  fieldType,
  fieldValue,
  password,
  options = [],
  checkBox,
  radioButton,
  exportValue,
  buttonValue,
}: any): string | undefined {
  if (textContent) return clean(textContent.join("\n"));
  if (!hasAppearance || password) return "";
  // Characters a screen reader has words of its own for, in any language.
  if (checkBox || radioButton)
    return fieldValue === (exportValue ?? buttonValue) ? "☑" : "☐";
  // Where the PDF leaves how a field looks to its viewer, PDF.js gives what is in it alone.
  if (!/^(Tx|Ch)$/.test(fieldType)) return "";
  const shownFor = (value: string) =>
    options.find((one: any) => one.exportValue === value)?.displayValue;
  return clean(
    [fieldValue ?? []]
      .flat()
      .map((value) => shownFor(value) ?? value)
      .join("\n"),
  );
}

/** The border the PDF gives a link, which PDF.js leaves out of the page's picture. */
function borderOf(
  { borderStyle, borderColor }: any,
  unit: number,
): PdfLink["border"] {
  if (!borderColor || !(borderStyle?.width > 0)) return undefined;
  const { style, horizontalCornerRadius, verticalCornerRadius } = borderStyle;
  const width = borderStyle.width * unit;
  // 5 is an underline.
  const side = style === 5 ? 0 : width;
  return {
    look: {
      borderStyle: style === 2 ? "dashed" : "solid",
      borderColor: `rgb(${[...borderColor].join(", ")})`,
      borderWidth: `${side}px ${side}px ${width}px`,
      borderRadius: `${horizontalCornerRadius * unit}px / ${verticalCornerRadius * unit}px`,
    },
    wide: [side, side, side, width],
  };
}

/** Where the last link to be pressed goes, until that is known, and gone to. */
let pressed: PdfLink["to"] | undefined;

/** How far a link keeps from the page's edge, which would cut off its ring (WCAG 2.4.7). */
const RING = "4px / var(--clover-pdf-shown)";

/**
 * The anchor for links to one place: over their words, holding none of them. It is the first
 * of their boxes and has one in it for each of the rest, so a press on any takes it, and its
 * ring shows round all.
 */
export function anchorOf(
  links: PdfLink[],
  {
    name,
    newTab,
    doc,
    sheet,
    onPage,
  }: {
    /** What its tag calls it. */
    name: string;
    /** The id of "Opens in a new tab." */
    newTab: string;
    doc: OpenPdf;
    sheet: Sheet;
    onPage(index: number): void;
  },
): HTMLAnchorElement {
  const [{ to, covers, says, border }] = links;
  const [first, ...rest] = links.flatMap(({ boxes }) => boxes);
  const anchor = document.createElement("a");
  anchor.className = "clover-pdf-link";
  const insets = ({ left, top, right, bottom }: Box) =>
    Object.entries({
      left,
      top,
      right: sheet.width - right,
      bottom: sheet.height - bottom,
    }).map(([side, at]) => [side, `max(${RING}, ${at}px)`]);
  // What is in a box is placed from inside its border.
  const wide = border?.wide ?? [0, 0, 0, 0];
  const place = (one: HTMLElement, box: Box, from?: Box) => {
    Object.assign(one.style, {
      position: "absolute",
      // A page's own look for its links would move it, or cover the words under it.
      margin: "0",
      padding: "0",
      background: "none",
      border: "0",
      ...border?.look,
    });
    const start = from && insets(from);
    const there = insets(box);
    there.forEach(([side, at], n) =>
      one.style.setProperty(
        side,
        start ? `calc(${at} - ${start[n][1]} - ${wide[n]}px)` : at,
      ),
    );
    // For its ring (`words.css`), in the web page's own pixels: of the layer's, which are larger as
    // a visitor zooms in, a band would be a part of one, and Safari has that at none, or at one. It
    // goes there from the layer's corner, as a browser starts what it stretches at a whole one.
    const [[, x], [, y]] = there;
    const ring = document.createElement("span");
    ring.className = "clover-pdf-link-ring";
    Object.assign(ring.style, {
      display: "none",
      position: "absolute",
      left: `calc(${-wide[0]}px - ${x})`,
      top: `calc(${-wide[1]}px - ${y})`,
      width: `calc((100% + ${wide[0] + wide[2]}px) * var(--clover-pdf-shown))`,
      height: `calc((100% + ${wide[1] + wide[3]}px) * var(--clover-pdf-shown))`,
      margin: "0",
      transform: `translate(${x}, ${y}) scale(calc(1 / var(--clover-pdf-shown)))`,
      transformOrigin: "0 0",
      pointerEvents: "none",
    });
    one.append(ring);
  };
  place(anchor, first);
  // Over the words, wherever it stands among them.
  anchor.style.zIndex = "1";
  for (const box of rest) {
    const more = document.createElement("span");
    more.className = "clover-pdf-link-box";
    place(more, box, first);
    anchor.append(more);
  }

  const words = name || covers || says;
  if (words) anchor.setAttribute("aria-label", words);
  if (typeof to === "string") {
    anchor.href = to;
    if (!words) anchor.setAttribute("aria-label", to);
    if (!/^\s*mailto:/i.test(to)) {
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.setAttribute("aria-describedby", newTab);
    }
  } else {
    // A link at once, though one that only its page can name is not there until it does.
    anchor.href = "#";
    if (!words) anchor.style.visibility = "hidden";
    let index: number | undefined;
    const go = () => {
      if (index === undefined || pressed !== to) return;
      pressed = undefined;
      onPage(index);
    };
    anchor.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      pressed = to;
      go();
    });
    void to.then((found) => {
      index = found;
      if (index === undefined) {
        // Never from under focus, which would go to the web page's start (WCAG 2.4.3).
        if (!anchor.matches(":focus")) anchor.remove();
        else anchor.addEventListener("blur", () => anchor.remove());
        return;
      }
      // Clover's own id for the page, never what the PDF calls the place.
      anchor.href = `#${pageId(doc, index)}`;
      if (!words)
        anchor.setAttribute("aria-label", `${index + 1} / ${doc.pdf.numPages}`);
      anchor.style.visibility = "";
      go();
    });
  }
  return anchor;
}

/**
 * A run by the line it is on: where that starts, the way it goes, how long it is, and the box it is
 * in. Worked out once for all the boxes held against it, as a page can have thousands of both.
 */
interface Line extends Box {
  run: Run;
  size: number;
  isRtl: boolean;
  x: number;
  y: number;
  /** One unit along it. */
  dx: number;
  dy: number;
  length: number;
}
const lineOf = (run: Run): Line => {
  const [[x, y], [endX, endY]] = [run.from, run.to];
  const length = Math.hypot(endX - x, endY - y);
  return {
    run,
    size: run.size,
    isRtl: run.element.dir === "rtl",
    x,
    y,
    dx: length ? (endX - x) / length : 1,
    dy: length ? (endY - y) / length : 0,
    length,
    left: Math.min(x, endX),
    top: Math.min(y, endY),
    right: Math.max(x, endX),
    bottom: Math.max(y, endY),
  };
};

/** Two boxes meet, or are no farther apart than `gap` either way. */
const isNear = (one: Box, other: Box, gap: number) =>
  one.left <= other.right + gap &&
  other.left <= one.right + gap &&
  one.top <= other.bottom + gap &&
  other.top <= one.bottom + gap;

/**
 * Where a box is from a run: how far along its line it starts and ends, the way the line is read, and
 * how far under it are its head and its foot. The line goes up or down a sheet its page turns.
 */
function fromLine(line: Line, { left, top, right, bottom }: Box) {
  const { dx, dy } = line;
  const x = (left + right) / 2 - line.x;
  const y = (top + bottom) / 2 - line.y;
  const wide = (right - left) / 2;
  const high = (bottom - top) / 2;
  const past = x * dx + y * dy;
  const along = line.isRtl ? line.length - past : past;
  const under = y * dx - x * dy;
  const reach = wide * Math.abs(dx) + high * Math.abs(dy);
  const rise = high * Math.abs(dx) + wide * Math.abs(dy);
  return {
    start: along - reach,
    end: along + reach,
    head: under - rise,
    foot: under + rise,
  };
}

/** The last of the lines that a box lies on, as far as a quarter of a letter, or half of its words. */
function lineUnder(lines: Line[], boxes: Box[]): Line | undefined {
  for (let n = lines.length - 1; n >= 0; n--)
    for (const box of boxes) {
      const line = lines[n];
      if (!isNear(line, box, 0)) continue;
      const { start, end, head, foot } = fromLine(line, box);
      const shared = Math.min(end, line.length) - Math.max(start, 0);
      const least = Math.min(line.size / 4, line.length / 2);
      if (head < 0 && foot > 0 && shared >= least) return line;
    }
}

/**
 * The words before a box that lies on none: those before it on its line, where it is no taller than
 * a few (an icon, a field), or the nearest above it, to the end of their line. A field's are its
 * label: before it on its line, however far, or right over its start.
 */
function lineBefore(
  lines: Line[],
  box: Box,
  isField: boolean,
): Line | undefined {
  let nearest = Infinity;
  let line: Line | undefined;
  for (const one of lines) {
    const { size, length } = one;
    const { start, end, head, foot } = fromLine(one, box);
    const isBeside =
      head < 0 && foot > 0 && foot - head < 3 * size && start + end > length;
    if (head < 0 && !isBeside) continue;
    const over = isBeside ? 0 : head;
    const isLabel = isBeside || (over < 1.5 * size && Math.abs(start) < size);
    const away =
      Math.hypot(over, Math.max(0, start - length, -end)) +
      // Farther than any page goes.
      (isField && !isLabel ? 1e6 : 0);
    if (
      away < nearest ||
      // No two that touch are farther apart.
      (line &&
        isNear(line, one, 2 * Math.max(line.size, size)) &&
        touch(line.run, one.run, size))
    )
      line = one;
    nearest = Math.min(nearest, away);
  }
  return line;
}

/**
 * Links, or fields, by the words each is read after (WCAG 1.3.2, 2.4.3): the last it lies on, in the
 * order of their line, or else those before it, in the PDF's own order. A PDF can have more of both
 * than are looked at in a moment, so the web page goes on meanwhile.
 */
async function byRun<T extends { boxes: Box[] }>(
  runs: Run[],
  all: Iterable<T>,
  signal: AbortSignal,
  areFields = false,
): Promise<[Run | undefined, T[]][]> {
  const lines = runs.map(lineOf);
  const after = new Map<Run | undefined, { one: T; along: number }[]>();
  let since = performance.now();
  for (const one of all) {
    if (performance.now() - since > SLICE) {
      await new Promise((resolve) => setTimeout(resolve));
      if (signal.aborted) throw signal.reason;
      since = performance.now();
    }
    const { boxes } = one;
    const on = lineUnder(lines, boxes);
    const run = (on ?? lineBefore(lines, boxes[0], areFields))?.run;
    const [last] = boxes.slice(-1);
    const along = on ? fromLine(on, last).start : Infinity;
    const these = after.get(run);
    if (these) these.push({ one, along });
    else after.set(run, [{ one, along }]);
  }
  return [...after].map(([run, these]) => [
    run,
    these.sort((a, b) => a.along - b.along || 0).map(({ one }) => one),
  ]);
}

/** How tall a line of words typed on a page mostly is, of their size, and how far under them it goes. */
const LINE = 1.2;
const HANG = 0.2;

/**
 * Puts among a page's words those its picture alone has, each after its label, as PDF.js has the
 * words a tag names, so one can name these too (WCAG 1.1.1). It gives them back.
 */
export async function addPainted(
  { element, runs }: Layer,
  painted: Painted[],
  signal: AbortSignal,
): Promise<Run[]> {
  const labeled = await byRun(runs, painted, signal, true);
  // In the order of their labels, whichever the PDF has first.
  const order = new Map<Run | undefined, number>(
    runs.map((run, n) => [run, n + 1]),
  );
  labeled.sort(([one], [two]) => (order.get(one) ?? 0) - (order.get(two) ?? 0));
  /** The last put after each mark, so those of several labels in one keep their order. */
  const gone = new Map<Element, Element>();
  return labeled.flatMap(([label, these]) => {
    const made = these.map((one): Run => {
      const { id, words, boxes, size, line, at, down, turn } = one;
      const over = document.createElement("span");
      over.className = "markedContent";
      over.dataset.typed = "";
      over.id = id;
      over.textContent = words;
      const [x, y] = [boxes[0].left + at[0], boxes[0].bottom - at[1]];
      // The foot of its last line, under which its letters hang.
      const foot = down + (HANG + (line - LINE) / 2) * size;
      Object.assign(over.style, {
        color: "transparent",
        position: "absolute",
        left: `${x}px`,
        bottom: `calc(100% - ${y}px)`,
        margin: "0",
        transformOrigin: "0 100%",
        transform: `rotate(${-turn}deg) translateY(${foot}px)`,
      });
      // Whatever a web page has every line at, or a visitor who spaces them out (WCAG 1.4.12), as
      // `fitPainted` goes by how tall they are.
      const font = `${size}px/${line} sans-serif`;
      over.style.setProperty("font", font, "important");
      const [right, up] = [Math.cos, Math.sin].map((of) =>
        of((turn * Math.PI) / 180),
      );
      const tall = line * size * (words.split("\n").length - 1);
      const middle = foot - (tall + line * size) / 2;
      const from: Point = [x + middle * up, y + middle * right];
      return {
        element: over,
        text: words,
        size,
        from,
        // One letter along: how long they are is not known until they are in the page.
        to: [from[0] + size * right, from[1] - size * up],
        tall,
      };
    });
    runs.splice(label ? runs.indexOf(label) + 1 : 0, 0, ...made);
    const elements = made.map((one) => one.element);
    let after = label?.element;
    while (after && after.parentElement !== element)
      after = after.parentElement!;
    if (after) {
      (gone.get(after) ?? after).after(...elements);
      gone.set(after, elements.at(-1)!);
    } else element.prepend(...elements);
    return made;
  });
}

/**
 * Has them as large as they show, once they are in the page, whatever size its visitor has letters
 * in, and their runs as long as they are, so that a press beside them is by the nearest words.
 */
export function fitPainted(painted: Run[]): void {
  const boxes = painted.map(({ element }) => {
    const { width, height } = getComputedStyle(element);
    return { width: parseFloat(width), height: parseFloat(height) };
  });
  painted.forEach((run, n) => {
    const { element, text, size, from, to, tall = 0 } = run;
    const { width, height } = boxes[n];
    const lines = text.split("\n").length;
    const line = tall / (lines - 1) || LINE * size;
    const down = line / sizeOf(line, height / lines);
    if (down < 1) element.style.transform += ` scale(${down})`;
    // None in a box that is not shown.
    const letters = (width * down) / size || 1;
    const [right, under] = [to[0] - from[0], to[1] - from[1]];
    run.to = [from[0] + letters * right, from[1] + letters * under];
  });
}

/** Puts each link no tag holds after its words, or where it has none, after those before it. */
export async function placeLinks(
  { element, runs }: Pick<Layer, "element" | "runs">,
  links: Iterable<PdfLink>,
  makeLink: (links: PdfLink[], name: string) => HTMLAnchorElement,
  signal: AbortSignal,
): Promise<void> {
  for (const [run, these] of await byRun(runs, links, signal)) {
    const anchors = these.map((link) => {
      const anchor = makeLink([link], "");
      // Its words are its name, in a language of their own where a mark gives them one.
      if (link.covers && run?.element.lang) anchor.lang = run.element.lang;
      return anchor;
    });
    let words: Element | undefined = run?.element;
    // Never among hidden words, since a key reaches it (WCAG 4.1.2).
    for (
      let hidden = words?.closest('[aria-hidden="true"]');
      hidden;
      hidden = hidden.parentElement?.closest('[aria-hidden="true"]')
    )
      words = hidden;
    if (words) words.after(...anchors);
    else element.prepend(...anchors);
  }
}
