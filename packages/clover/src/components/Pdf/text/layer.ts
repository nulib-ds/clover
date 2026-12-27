import { readingOrder, UNSPACED } from "./order";
import { languageOf, NAMED, UNREAD } from "./tags";
import type { OpenPdf, PDFPageProxy } from "../engine";

/** A run of a page's text with words in it, as PDF.js reads it: a line of it, mostly. */
export interface Run {
  /** Its element in the layer. */
  element: HTMLElement;
  text: string;
  /** The height of its font. */
  size: number;
  /** Where its glyphs start and end, along their middle, from the layer's top left corner. */
  from: Point;
  to: Point;
  /** How far its last line is under its first, where it is typed on the page: a note may have several. */
  tall?: number;
  /** Whether its words are a tag's, read in place of the runs before it, by a screen reader alone (`unseen()`). */
  isUnseen?: boolean;
}
export type Point = [x: number, y: number];

/** What a run is made to lie over its glyphs by. */
interface Lie {
  /** Where PDF.js has it, from the layer's top left corner. */
  at: Point;
  /** The height of its font, and how much wider its words are there, by PDF.js's reckoning. */
  font: number;
  wide: number;
  /** What its letters are set in, for its words to be about as wide as its glyphs. */
  size: number;
  /** How far it is turned, in degrees. */
  turn: number;
  /** How long its glyphs are, where it has words. */
  length?: number;
  /** What its letters are really in over them, and how wide its words are by themselves (`fitRuns()`). */
  real?: number;
  width?: number;
}

/** A page's text layer, its runs in the order the page paints them. */
export interface Layer {
  element: HTMLDivElement;
  runs: Run[];
  /** How each of PDF.js's runs, a space alone too, lies over its glyphs. */
  lies: Map<HTMLElement, Lie>;
  /** Its runs lie as in view, or as far from it (`layRuns()`), */
  isNear?: boolean;
  /** but for these, which are still to be laid so. */
  left?: [run: HTMLElement, lie: Lie][];
  /** Where a point of the browser's window is on the page, */
  onPage: (point: Point) => Point;
  /** and one of the page in the window. */
  inWindow: (point: Point) => Point;
}

/** How far up a line its small letters' middle is, of its font's height. */
const MIDDLE = 0.3;

/**
 * How a page's layer lies once the PDF turns the page: three rules of PDF.js's sheet. By nothing, it
 * is still a transform, for Safari's Find: as that brings words of two runs into view, it goes by
 * the lines they are in too, which are all at a far page's top, but in no box with a transform.
 */
const TURNED: Record<number, string> = {
  0: "rotate(0)",
  90: "rotate(90deg) translateY(-100%)",
  180: "rotate(180deg) translate(-100%, -100%)",
  270: "rotate(270deg) translateX(-100%)",
};

/** A box on a page, from its text layer's top left corner. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A page of a PDF as its text layer has it, in CSS pixels, whatever turns it. */
export interface Sheet {
  width: number;
  height: number;
  /** How many of them one of the PDF's own units is. */
  unit: number;
  /** Where a point of the PDF's is on it, */
  at: (point: number[]) => Point;
  /** one of its own in the PDF, */
  inPdf: (point: Point) => Point;
  /** and a box of the PDF's, by its lower left corner and its upper right one. */
  box: (corners: number[]) => Box;
}

/** How many pixels a page has in its layer, at the least, along its longer side. */
const PIXELS = 400;

/**
 * At a pixel to a unit, but for a page of few of them, as one measured in inches is, which has more
 * to each. A browser starts what it stretches, or marks as having focus, at a whole pixel, and sets
 * letters under a pixel or two tall at no height, or at that: with a pixel to an inch, a drag takes
 * the next line's words, and Safari shows no ring round a link.
 */
export function sheetOf({ view }: Pick<PDFPageProxy, "view">): Sheet {
  // A PDF measures up from the page's foot, and its page may start anywhere.
  const [left, bottom, right, top] = view;
  const [width, height] = [right - left, top - bottom];
  const doubled = Math.ceil(Math.log2(PIXELS / Math.max(width, height)));
  const unit = 2 ** Math.max(doubled, 0);
  const at = ([x, y]: number[]): Point => [(x - left) * unit, (top - y) * unit];
  return {
    width: width * unit,
    height: height * unit,
    unit,
    at,
    inPdf: ([x, y]) => [left + x / unit, top - y / unit],
    box: ([left, bottom, right, top]) => {
      const [[x, y], [endX, endY]] = [at([left, top]), at([right, bottom])];
      return { left: x, top: y, right: endX, bottom: endY };
    },
  };
}

/** The height of an item's font, in the PDF's own units. */
const heightOf = ({ transform: [, , c, d] }: any) => Math.hypot(c, d);

/** From a page's layer to the size it shows at, on the pages' column. */
export const scaleOf = (page: Pick<PDFPageProxy, "view" | "userUnit">) =>
  `calc(var(--clover-pdf-scale, 1) * ${page.userUnit / sheetOf(page).unit})`;

/**
 * PDF.js's text layer for a page, built apart: each run of its text in a `span`, unseen,
 * over the run's own glyphs in the page's picture, to select, to find and to be read.
 *
 * PDF.js places the runs and says how far each is stretched, in custom properties that its
 * viewer's stylesheet reads. Clover loads none of that sheet: what the words need to lie
 * where they do, and to stay unseen, is inline, so it holds under base.css and with no
 * stylesheet at all. And it is in plain lengths, as few as will do: a scan has a run for each
 * word, and with custom properties each took a browser nearly twice the memory.
 *
 * The layer is the page at one CSS pixel to a unit, mostly (`sheetOf()`), the scale PDF.js measures
 * the runs at, turned as its page is, and one transform on the box around it takes it to the size
 * the page shows at (`PageWords.tsx`). So a zoom costs one transform a page, never a new size for
 * every run, and a run keeps the width it was measured at however far in the page is.
 */
export async function readLayer(
  { TextLayer }: OpenPdf,
  page: PDFPageProxy,
  signal: AbortSignal,
): Promise<Layer> {
  const sheet = sheetOf(page);
  const viewport = page.getViewport({ scale: sheet.unit });
  const element = document.createElement("div");
  element.className = "clover-pdf-text";
  // Nothing of the page's own type: its weight, its spacing or its capitals would move the
  // words off their glyphs, and a shadow would show them. First of all, as Chromium keeps
  // what is set before it under it for good, and PDF.js sets a width and a height.
  element.style.setProperty("all", "initial");
  // But the language, which picks the font a script is set in, and which `all` resets here.
  element.style.setProperty("-webkit-locale", "inherit");
  const items: any[] = [];
  const fonts: Record<string, any> = {};
  const reader = page
    .streamTextContent({
      includeMarkedContent: true,
      disableNormalization: true,
    })
    .getReader();
  const inOrder = readingOrder();
  const text = new TextLayer({
    container: element,
    viewport,
    // As PDF.js reads it, a piece at a time, so a long page never holds up the page's own work.
    textContentSource: new ReadableStream({
      async pull(controller) {
        const { value, done } = await reader.read();
        const styles = Object.assign(fonts, value?.styles);
        const read = inOrder(value?.items);
        items.push(...read);
        controller.enqueue({ items: read, styles, lang: value?.lang });
        if (done) controller.close();
      },
      cancel: (reason) => reader.cancel(reason),
    }),
  });
  signal.addEventListener("abort", () => text.cancel());
  await text.render();

  Object.assign(element.style, {
    // A view held back is hidden with its words and links in it.
    visibility: "inherit",
    pointerEvents: "inherit",
    position: "absolute",
    top: "0",
    left: "0",
    zIndex: "0",
    width: `${sheet.width}px`,
    height: `${sheet.height}px`,
    transform: TURNED[viewport.rotation],
    transformOrigin: "0 0",
    // Words past the page's edge, which its picture leaves out, never widen the column.
    contain: "paint",
    direction: "ltr",
    forcedColorAdjust: "none",
    whiteSpace: "pre",
    userSelect: "text",
    webkitUserSelect: "text",
    textSizeAdjust: "none",
    webkitTextSizeAdjust: "none",
    // Nor is there any mark, or any place, from what a web page gives all its text, whatever color
    // that has: an important one in a cascade layer before Clover's is over `words.css`.
    textShadow: "none",
    webkitTextFillColor: "transparent",
    webkitTextStroke: "0",
    textIndent: "0",
    // The line breaks between the runs, and what is put around them, take no room.
    fontSize: "0",
    lineHeight: "1",
  });
  // What a zoom changes ends here, as each word would inherit it and be styled again, for a
  // third of a second in Chromium over 50 pages. The box around it has the scale.
  element.style.setProperty("--clover-pdf-width", "initial");
  element.style.setProperty("--clover-pdf-scale", "initial");
  // How many pixels of the web page one of the layer's is, for a link's ring: where one has focus,
  // `words.css` lets the scale in.
  element.style.setProperty("--clover-pdf-shown", scaleOf(page));
  const said = items.filter((item) => item.str !== undefined);
  const lies: Layer["lies"] = new Map();
  for (const [n, div] of text.textDivs.entries()) {
    const { style, parentNode } = div;
    // A line's end alone, which PDF.js leaves out.
    if (!parentNode) continue;
    /** What PDF.js says of it by this name, which goes. */
    const take = (name: string) => parseFloat(style.removeProperty(name));
    const [x, y] = [take("left") / 100, take("top") / 100];
    // PDF.js has it to a hundredth of a unit, near a point on a page measured in inches.
    take("--font-height");
    const font = heightOf(said[n]) * sheet.unit;
    // For one PDF.js neither stretches nor turns, it says nothing.
    const wide = take("--scale-x") || 1;
    // Set as wide as its glyphs, or about, so that each of its words is where it will be before the
    // run is stretched: far from view, a browser's Find goes by that, and a page zoomed in may show
    // no more than a third of a line. In quarters, or less for tiny ones, as a browser keeps a font
    // for each size.
    const parts = font * wide < LETTERS ? 64 : 4;
    const size = Math.round(font * wide * parts) / parts;
    lies.set(div, {
      at: [x * sheet.width, y * sheet.height],
      font,
      wide,
      size,
      turn: take("--rotate") || 0,
    });
    Object.assign(style, {
      // On each, as a web page may give every `span` a color.
      color: "transparent",
      // Where it is in flow (`lying()`).
      display: "inline-block",
      verticalAlign: "top",
    });
  }

  const runs = text.textDivs.flatMap((div, n): Run | [] => {
    const { str, transform, width, height, fontName } = said[n];
    const lie = lies.get(div);
    if (!lie || !/\S/.test(str)) return [];
    const lang = languageOf(said[n]);
    if (lang) div.lang = lang;
    const [a, b, c, d, e, f] = transform;
    // A line of a font set down the page hangs from its middle, and any other stands on its foot.
    const { vertical } = fonts[fontName];
    const [x, y] = vertical ? [e, f] : [e + c * MIDDLE, f + d * MIDDLE];
    const [along, up] = vertical ? [-c, -d] : [a, b];
    const length = vertical ? height : width;
    lie.length = length * sheet.unit;
    const far = length / (Math.hypot(along, up) || 1);
    return {
      element: div,
      text: str,
      size: lie.font,
      from: sheet.at([x, y]),
      to: sheet.at([x + along * far, y + up * far]),
    };
  });
  /** What the page is made larger or smaller by in the window, and where it starts there. */
  const shown = () => {
    const { left, top, width } = element.getBoundingClientRect();
    return { left, top, scale: width / viewport.width };
  };
  return {
    element,
    runs: onceEach(runs, lies),
    lies,
    onPage: ([x, y]) => {
      const { left, top, scale } = shown();
      return sheet.at(
        viewport.convertToPdfPoint((x - left) / scale, (y - top) / scale),
      );
    },
    inWindow: (point) => {
      const { left, top, scale } = shown();
      const [x, y] = viewport.convertToViewportPoint(...sheet.inPdf(point));
      return [left + x * scale, top + y * scale];
    },
  };
}

/** Where a point is by a run: how far along it, of its length, and under its middle, and how far out of it. */
function placeBy({ from, to, tall = 0 }: Run, [x, y]: Point) {
  const [right, down] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(right, down);
  const along = ((x - from[0]) * right + (y - from[1]) * down) / length ** 2;
  const under = ((y - from[1]) * right - (x - from[0]) * down) / length;
  const beside = length * Math.max(0, -along, along - 1);
  const off = Math.max(0, Math.abs(under) - tall / 2);
  return { along, under, beside, off };
}

/** Where the run is that has the least of something: -1 for none. */
function leastOf(runs: Run[], of: (run: Run, n: number) => number): number {
  let [at, least] = [-1, Infinity];
  runs.forEach((run, n) => {
    const its = of(run, n);
    if (its < least) [at, least] = [n, its];
  });
  return at;
}

/**
 * How far off a line's middle is still level with it, of its size: half the blank between two lines
 * is each one's, as they are mostly 1.2 of their size apart.
 */
const LEVEL = 0.6;

/**
 * The run nearest to a point of its page, and where the point is from its middle: how far along that
 * it is, of its length, and how far under it. None is a tag's.
 *
 * In the point's column, one it is level with, however far, comes before any over or under it. The
 * run nearest to it says which column that is: for that, what is beside a run counts twice what is
 * over or under it, as the blank between two columns is often no wider than one within them. With
 * it are those before and after it in the page's order, until one goes back up as the next column's
 * first does, and those over or under its line, as a page may paint its columns in any order.
 */
export function nearestTo(
  { runs }: Pick<Layer, "runs">,
  point: Point,
): { run: Run; along: number; under: number } | undefined {
  const seen = runs.filter(({ isUnseen }) => !isUnseen);
  const at = leastOf(seen, (run) => {
    const { beside, off } = placeBy(run, point);
    return Math.hypot(2 * beside, off);
  });
  if (at < 0) return;
  const first = seen[at];
  const level = (run: Run) => placeBy(first, run.from).under;
  /** Where a run's ends are along the first one, of its length. */
  const endsOf = ({ from, to }: Run) => [
    placeBy(first, from).along,
    placeBy(first, to).along,
  ];
  let [start, end] = [0, 1];
  /** The last there is of its column that way, its line made as long as the words beside it are. */
  const lastOf = (step: 1 | -1) => {
    let n = at;
    let isLine = true;
    for (let next = seen[n + step]; next; next = seen[n + step]) {
      const up = step * (level(seen[n]) - level(next));
      if (up > Math.max(seen[n].size, next.size)) break;
      n += step;
      isLine &&= Math.abs(level(next)) < 0.75 * first.size;
      if (!isLine) continue;
      const ends = endsOf(next);
      start = Math.min(start, ...ends);
      end = Math.max(end, ...ends);
    }
    return n;
  };
  const [from, to] = [lastOf(-1), lastOf(1)];
  const { along: its } = placeBy(first, point);
  /** How far under a run it is, of its size. */
  const past = (run: Run) => placeBy(run, point).under / run.size;
  // Beside the column, and some lines over all of it or under it, as by a note in the page's margin.
  const isPast =
    (its < start || its > end) &&
    Math.max(-past(seen[from]), past(seen[to])) > 3;
  const isIn = (run: Run, n: number) => {
    if (n >= from && n <= to) return true;
    // There, a line it is level with counts too, whichever column that is in, on the same side of it.
    const { along, off } = placeBy(run, point);
    if (
      isPast &&
      off <= LEVEL * run.size &&
      (its < start ? along < 0 : along > 1)
    )
      return true;
    const [a, b] = endsOf(run);
    return Math.min(a, b) < end && Math.max(a, b) > start;
  };
  const column = seen.filter(isIn);
  /** The nearest of these, but for how much farther those that it isn't level with count as. */
  const nearest = (these: Run[], more: (out: number) => number = () => 0) =>
    these[
      leastOf(these, (run) => {
        const { beside, off } = placeBy(run, point);
        return beside + off + more(off - LEVEL * run.size);
      })
    ];
  const line = nearest(column, (out) => (out > 0 ? 1e6 + 64 * out : 0));
  // Then which of that line's, as they may be of several sizes, and the larger reach farther.
  const run = nearest(
    column.filter(
      ({ size, from }) =>
        Math.abs(placeBy(line, from).under) <= Math.min(size, line.size) / 2,
    ),
  );
  const { along, under } = placeBy(run, point);
  return { run, along, under };
}

/** The least that letters over their glyphs are set in: tiny ones too are to be pressed (`sheetOf()`). */
const LETTERS = 4;

/**
 * What takes a run from its page's corner to its glyphs. All of it is in one transform, its place
 * too, which a browser would have at a whole pixel by its margins, and a web page can take those.
 */
const over = ({ at: [x, y], font, wide, size, turn, ...is }: Lie) => {
  const { length, real = Math.max(size, LETTERS), width } = is;
  const down = font / real;
  const along = length && width ? length / width : wide * down;
  return `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${along}, ${down})`;
};

/**
 * How a run lies: over its glyphs, stretched and turned as they are, or in flow where they start,
 * as wide as its words until they are measured, and then with no room, so that none moves another.
 */
const lying = ({ dir }: HTMLElement, lie: Lie, isNear: boolean) => {
  const { size, length = 0, width } = lie;
  const room = isNear || width === undefined ? "" : "0";
  const [left, y] = lie.at;
  // Words read from the right go back from where they start, with no room for them there.
  const x = left + (room && dir === "rtl" ? length : 0);
  return {
    fontSize: `${room ? size : Math.max(size, LETTERS)}px`,
    // In flow whatever a web page gives every `span`, as with its color.
    position: isNear ? "absolute" : "static",
    transform: isNear ? over(lie) : "none",
    transformOrigin: isNear ? "0 0" : "",
    left: isNear ? "0" : "",
    top: isNear ? "0" : "",
    margin: isNear ? "initial" : `${y}px ${-x}px ${-y}px ${x}px`,
    width: room,
    height: room,
  };
};

/** How many runs are laid before the time is looked at. */
const AT_ONCE = 500;

/**
 * Lays the runs over their glyphs where the page is near view, and in flow where it is far, there
 * to be read, found and copied: Safari keeps a layer for each run that is positioned or stretched,
 * in view or not, and goes through them all at every scroll and key, a second or more over 200
 * pages of a scan.
 *
 * All of them, or as many of those left as `most` milliseconds are enough for: a newspaper has
 * thousands on a page. They go from the last, some at a time, each with its style asked for: as one
 * gets a layer, a browser looks through all after it for the next that has one. Returns whether
 * all lie so.
 */
export function layRuns(
  layer: Layer,
  isNear: boolean,
  most = Infinity,
): boolean {
  if (layer.isNear !== isNear) {
    layer.isNear = isNear;
    layer.left = [...layer.lies];
  }
  const left = layer.left!;
  const until = performance.now() + most;
  do {
    const these = left.splice(-AT_ONCE);
    for (const [run, lie] of these)
      Object.assign(run.style, lying(run, lie, isNear));
    if (these.length) void getComputedStyle(these[0][0]).position;
  } while (left.length && performance.now() < until);
  return !left.length;
}

/** Where a run is on its line: how far along that it starts and ends, and how far down it is. */
interface Place {
  text: string;
  start: number;
  end: number;
  down: number;
}
/** How much of a page's height its lines are looked for by, in its layer's pixels. */
const BAND = 8;
/** More runs than a line has: a page can have any number in one place. */
const MOST_IN_LINE = 200;

/**
 * The runs, each once. A PDF may paint words twice in one place, a hair apart, for a bolder look or
 * a shadow, and they would be read, found and copied twice (WCAG 1.3.1). PDF.js may break the two
 * into other runs, so one goes where those it lies on have all its words: the second, or the one no
 * tag names. What the PDF says is no part of its text is hidden already, and is no twin.
 */
function onceEach(runs: Run[], lies: Layer["lies"]): Run[] {
  const lines = new Map<number, Place[]>();
  const twins = new Set<Run>();
  const read = runs.filter(({ element }) => !element.closest(UNREAD));
  const isNamed = ({ element }: Run) => !!element.closest(NAMED);
  const inTurn = [
    ...read.filter(isNamed),
    ...read.filter((run) => !isNamed(run)),
  ];
  for (const run of inTurn) {
    const { element, size, from, to } = run;
    const [x, y] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(x, y);
    if (!long) continue;
    const start = (from[0] * x + from[1] * y) / long;
    const down = (from[1] * x - from[0] * y) / long;
    const text = run.text.replace(/\s/g, "");
    const place: Place = { text, start, end: start + long, down };

    const hair = Math.min(size / 10, 10);
    // Less for a narrow letter, which a word can have two of.
    const past = Math.min(hair, long / 3);
    // Those that go one way, by how far down they are.
    const way = (Math.round((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
    const keyOf = (down: number) => Math.floor(down / BAND) * 360 + way;
    const keys = new Set(
      [-hair, -hair / 3, hair / 3, hair].map((off) => keyOf(down + off)),
    );
    const under = [...keys]
      .flatMap((key) => lines.get(key)?.slice(-MOST_IN_LINE) ?? [])
      .filter(
        (one) =>
          Math.abs(one.down - down) < hair &&
          one.start < place.end - past &&
          one.end > start + past,
      )
      .sort((one, next) => one.start - next.start);
    const isUnder =
      under[0]?.start <= start + past &&
      under.some(({ end }) => end >= place.end - past);
    const isRtl = element.dir === "rtl";
    if (isRtl) under.reverse();
    // Which of their letters it starts on, were each as wide as the next.
    let at = 0;
    for (const one of under) {
      const into = isRtl ? one.end - place.end : start - one.start;
      const part = into / (one.end - one.start);
      at += one.text.length * Math.min(Math.max(part, 0), 1);
    }
    // Its own are there, or about: the more they are, the less it is by chance. In Hindi, a vowel
    // is often painted on its own, in the room its word has for it, and that word may have another.
    const off = text.length ** 2 / 3;
    if (
      isUnder &&
      under
        .map((one) => one.text)
        .join("")
        .slice(Math.max(Math.round(at - off), 0))
        .slice(0, Math.round(text.length + 2 * off))
        .includes(text)
    ) {
      twins.add(run);
      element.remove();
      lies.delete(element);
    } else {
      const key = keyOf(down);
      lines.set(key, [...(lines.get(key) ?? []).slice(-MOST_IN_LINE), place]);
    }
  }
  return runs.filter((run) => !twins.has(run));
}

/**
 * What letters are in where this size was asked for, by how tall a line of them is: a visitor can
 * have a least size for them, for one language alone too, or all text larger. Safari has a line's
 * height in whole pixels, up to half a one more than was asked for before 16, which is no size of
 * theirs.
 */
export const sizeOf = (asked: number, height: number) =>
  height > asked + 0.6 ? height : asked;

/**
 * Stretches each run to its glyphs' own length, and to their height, once the layer is in the page.
 * PDF.js goes by how long a canvas has the words, which is not always how long the page has them
 * (Chromium kerns across a space in the page alone), and leaves a run of one letter as it comes.
 */
export function fitRuns({ lies, isNear }: Layer): void {
  // Every one before any changes, which would have the page laid out again for the next.
  const boxes = [...lies.keys()].map((run) => {
    const { width, height } = getComputedStyle(run);
    // A layer in a box that is not shown has no sizes, and keeps PDF.js's.
    return [parseFloat(width) || 0, parseFloat(height) || 0];
  });
  [...lies].forEach(([run, lie], n) => {
    const [width, height] = boxes[n];
    lie.width = width;
    lie.real = sizeOf(Math.max(lie.size, LETTERS), height);
    if (isNear) run.style.transform = over(lie);
    else Object.assign(run.style, lying(run, lie, false));
  });
}

/**
 * Two runs with no gap between them along their line, or none wider than `gap`, as where a word
 * changes its font halfway, or its size: small capitals after a large one, or a chapter's first
 * letter that drops over two lines. But a number set higher or lower is a note's, or a formula's,
 * and no part of the word.
 */
export function touch(one: Run, next: Run, gap = next.size / 10): boolean {
  const [x, y] = [one, next]
    .map(({ from, to }) => [to[0] - from[0], to[1] - from[1]])
    .find(([x, y]) => x || y) ?? [1, 0];
  const length = Math.hypot(x, y);
  const isWord = /\p{L}$/u.test(one.text) && /^\p{L}/u.test(next.text);
  const most = Math.max(one.size, next.size) * (isWord ? 0.5 : 0.2);
  return [
    [one.to, next.from],
    [next.to, one.from],
  ].some(([from, to]) => {
    const [right, down] = [to[0] - from[0], to[1] - from[1]];
    return (
      Math.abs(right * x + down * y) / length < gap &&
      Math.abs(right * y - down * x) / length < most
    );
  });
}

/** And the letters of Thai, Lao, Tibetan, Burmese and Khmer, with one only where a phrase ends. */
const ANY_UNSPACED = `[${UNSPACED}\\u0e00-\\u109f\\u1780-\\u17ff]`;
const ENDS_UNSPACED = new RegExp(`${ANY_UNSPACED}$`, "u");
const STARTS_UNSPACED = new RegExp(`^${ANY_UNSPACED}`, "u");

/**
 * The next run goes on from the one before with no space to put between them: they touch, or one
 * has a space there, or a word is broken there (by a soft hyphen), or none is ever written. What is
 * typed on the page never does.
 */
export function joins(one: Run, next: Run): boolean {
  return (
    (one.tall ?? next.tall) === undefined &&
    (touch(one, next) ||
      /[\s\u00ad]$/.test(one.text) ||
      /^\s/.test(next.text) ||
      (ENDS_UNSPACED.test(one.text) && STARTS_UNSPACED.test(next.text)))
  );
}

/**
 * Puts a space after each run the next one lies apart from. PDF.js ends a line with a `br` that
 * is out of the accessibility tree, so a screen reader that joins the words of a paragraph would
 * read the last of a line and the first of the next as one.
 */
export function spaceRuns({
  element,
  runs,
}: Pick<Layer, "element" | "runs">): void {
  const runOf = new Map<Element, Run>(runs.map((run) => [run.element, run]));
  let last: Run | undefined;
  for (const one of element.querySelectorAll("span")) {
    const run = runOf.get(one);
    // A run of PDF.js's with no words is a space already.
    const isSpace = !run && one.getAttribute("role") === "presentation";
    if (!(run || isSpace) || one.closest(UNREAD)) continue;
    if (run && last && !joins(last, run)) last.element.after(" ");
    last = run;
  }
}
