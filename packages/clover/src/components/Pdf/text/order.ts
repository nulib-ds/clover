/** A run of a page's text as PDF.js reads it. */
interface Piece {
  str: string;
  dir: string;
  width: number;
  /** Which way it goes, how large it is, and where it starts, up from the page's foot. */
  transform: number[];
  fontName: string;
  hasEOL: boolean;
  /** The language the PDF says its words are in, by a mark round them. */
  lang?: unknown;
}
/** What has a way of its own on a line: a run, or a letter. */
type Way = Pick<Piece, "str" | "dir">;

/** Hebrew, Arabic and what else is written from the right. */
const IS_RIGHT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

const isLetter = (str: string) => /\p{L}/u.test(str);
const hasLetter = ({ str }: Way) => isLetter(str);
const isWord = ({ str }: Way) => /[\p{L}\p{N}]/u.test(str);
const isBlank = ({ str }: Way) => !/\S/.test(str);
/** A number goes from the left whatever its digits are, and whatever it is among. */
const wayOf = (one: Way) => (hasLetter(one) ? one.dir : "ltr");
/** A mark on a letter, or several, painted by themselves: a vowel in Hebrew or Arabic, mostly. */
const isPoint = ({ str }: Way) => /^\s*\p{M}+\s*$/u.test(str);

/** A run or a letter in one letter: R from the right, L from the left, 1 a number, or the mark. */
function kindOf(one: Way): string {
  if (isWord(one))
    return wayOf(one) === "rtl" ? "R" : hasLetter(one) ? "L" : "1";
  return isBlank(one) ? " " : one.str.length > 1 ? "*" : one.str;
}

/** In a line from the left, words from the right with what is between them, or any other piece. */
const FROM_RIGHT = /R(?:[^L]*R)?|[^]/g;
/**
 * In a line from the right, words from the left with what is between them ("Mac (2024), Inc."),
 * brackets round the last of them, and a mark right after it; or any other piece. A bracket round
 * the first of them, or a comma with its space before it, is there by words read from the right.
 */
const FROM_LEFT =
  /[\p{Sc}#]?[L1](?:(?:(?!\s[.,:;!?\u060c\u061b\u061f])[^RL1)\]}])*?(?:\([^R()]*\)|\[[^R[\]]*\]|["\u201c][^R"\u201c\u201d]*["\u201d]|[L1]))*[^\sRL1\p{Pd}\p{Ps}\p{Pe}\p{Pi}\p{Pf}"']*|[^]/gu;
/** Numbers with no word among them are read from the right too, but for a mark that parts one. */
const NUMBERS =
  /[\p{Sc}#]?1(?:[,.:/+-]?1)*[^\s1\p{Pd}\p{Ps}\p{Pe}\p{Pi}\p{Pf}"']*|[^]/gu;

/**
 * What is painted along a line from its left, in the order it is read where the line as a whole
 * goes `dir`: Hebrew and Arabic from the right, and the numbers and other words from the left. A
 * space or a mark beside them goes the line's way, so "9." in Hebrew is painted ".9".
 */
function inOrder<P extends Way>(line: P[], dir: string): P[] {
  const isRight = dir === "rtl";
  const kinds = line.map(kindOf).join("");
  let at = 0;
  const stretches = (kinds.match(isRight ? FROM_LEFT : FROM_RIGHT) ?? [])
    .flatMap((these) =>
      isRight && !these.includes("L") ? these.match(NUMBERS)! : [these],
    )
    .map(({ length }) => line.slice(at, (at += length)));
  return isRight
    ? stretches.reverse().flat()
    : stretches.flatMap((these) =>
        these.length > 1 ? inOrder(these, "rtl") : these,
      );
}

const sizeOf = ({ transform: [, , c, d] }: Piece) => Math.hypot(c, d);

/** Where a run starts and ends along the way `line` goes, and how far off its line it is. */
function along({ transform, width }: Piece, line: Piece) {
  const [a, b] = line.transform;
  const length = Math.hypot(a, b) || 1;
  const [x, y] = transform.slice(4);
  const start = (x * a + y * b) / length;
  return { start, end: start + width, off: (y * a - x * b) / length };
}

/** `next` goes the same way as `one`, on the same line. */
function isAligned(one: Piece, next: Piece): boolean {
  const [[a, b], [x, y]] = [one.transform, next.transform];
  const isTurned = a * x + b * y < 0.99 * Math.hypot(a, b) * Math.hypot(x, y);
  const far = along(next, one).off - along(one, one).off;
  return !isTurned && Math.abs(far) < sizeOf(one) / 2;
}

/** `next` is on the same line as `one`, and is painted from where that ends. */
function follows(one: Piece, next: Piece): boolean {
  if (!isAligned(one, next)) return false;
  const [here, there] = [along(one, one), along(next, one)];
  const near = sizeOf(one) / 2;
  // A mark comes before a space at its letter's left, and with the end of the line over it.
  if (isPoint(one) || isPoint(next))
    return (
      there.start > here.start - 2 * near && there.start < here.end + 2 * near
    );
  return (
    !one.hasEOL &&
    // Or where it starts, as a space does that PDF.js gives again after a mark.
    there.start > here.start - near / 10 &&
    Math.abs(there.start - here.end) < near
  );
}

/** A mark lies on a word's letters. It may start a little before them, and never by their end. */
function isOn(point: Piece, word: Piece): boolean {
  const { start, end } = along(word, word);
  const at = along(point, word).start + sizeOf(word) / 10;
  return at > start && at < end;
}

/**
 * A line with each mark that is painted apart after its letter: the last letter of the next word,
 * as most lines are painted from the left, or of the word before it, in one painted from the right.
 */
function pointed(line: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const one of line) {
    const last = out[out.length - 1];
    if (last && isPoint(one) && isOn(one, last)) {
      last.str += one.str.trim();
      continue;
    }
    if (wayOf(one) === "rtl")
      for (let n = out.length - 1; n >= 0 && !hasLetter(out[n]); n--)
        if (isPoint(out[n]) && isOn(out[n], one))
          // From the left, the outer of two comes first.
          one.str += [...out.splice(n, 1)[0].str.trim()].reverse().join("");
    out.push(one);
  }
  // PDF.js gives a space after a mark whether or not there is one, or has given it already.
  return out.filter((one, n) => {
    const before = out[n - 1];
    if (!before || !isBlank(one)) return true;
    if (isBlank(before)) return false;
    const after = out.slice(n + 1, n + 3).find((it) => !isBlank(it));
    const { end } = along(before, before);
    return !(after && along(after, before).start - end < sizeOf(before) / 10);
  });
}

/** The marks and spaces at either end of words, each by itself, and the words. */
const WORDS = /[\p{L}\p{N}](?:.*[\p{L}\p{N}\p{M}])?|[^]/gsu;

/**
 * A run in the pieces that may be read apart, as they are painted from the left: its letters, or
 * where it goes from the right, which PDF.js has turned round, its words and what is beside them.
 */
function cut(run: Piece): Piece[] {
  const { str, dir, width } = run;
  const letters = [...str];
  // One that PDF.js has turned words in, and goes from the left itself.
  if (
    dir === "ltr" &&
    letters.some((one) => IS_RIGHT.test(one) && isLetter(one))
  )
    return [run];
  const [a, b, c, d, x, y] = run.transform;
  const each = width / (str.length * (Math.hypot(a, b) || 1));
  let at = 0;
  return (dir === "ltr" ? letters : str.match(WORDS)!.reverse()).map((one) => {
    const far = at * each;
    at += one.length;
    return {
      ...run,
      str: one,
      width: (one.length / str.length) * width,
      transform: [a, b, c, d, x + a * far, y + b * far],
    };
  });
}

/**
 * Turns each bracket of a line the way it is read. A PDF mostly has one by its shape, which in
 * words from the right is the other one's.
 */
function face<W extends Way>(line: W[]): W[] {
  const text = line.map(({ str }) => str).join("");
  let isOpen = false;
  let last = -1;
  const said = text.replace(
    /[()[\]{}\u00ab\u00bb\u2039\u203a]/g,
    (mark, at) => {
      // At a word's start or its end, or else it closes the one before it.
      const isFirst = at === last + 1 || /\s/.test(text[at - 1]);
      const isLast = /^[^\p{L}\p{N}\s]{0,9}(?:\s|$)/u.test(text.slice(at + 1));
      isOpen = isFirst === isLast ? !isOpen : isFirst;
      if (isOpen) last = at;
      const pair = ["()", "[]", "{}", "\u00ab\u00bb", "\u2039\u203a"].find(
        (two) => two.includes(mark),
      )!;
      return pair[isOpen ? 0 : 1];
    },
  );
  let at = 0;
  for (const one of line) one.str = said.slice(at, (at += one.str.length));
  return line;
}

/** Two that PDF.js would have read as one run, with no mark between them. */
const isOneRun = (one: Piece, next: Piece) =>
  one.fontName === next.fontName &&
  one.lang === next.lang &&
  one.transform.slice(0, 4).join() === next.transform.slice(0, 4).join() &&
  (follows(one, next) || follows(next, one)) &&
  // Across a wide blank the words of one run would not lie over their glyphs.
  [one, next].every((it) => !isBlank(it) || it.width < sizeOf(it));

/** Makes `one` as long as it and `next` are, which may be at either end of it: whether at its end. */
function reach(one: Piece, next: Piece): boolean {
  // A vowel's mark has no width, and lies over its letter's line or under it.
  if (!one.width) {
    Object.assign(one, { width: next.width, transform: next.transform });
    return true;
  }
  const [here, there] = [along(one, one), along(next, one)];
  const start = Math.min(here.start, there.start);
  one.width = Math.max(here.end, there.end) - start;
  if (start === here.start) return true;
  one.transform = next.transform;
  return false;
}

/** What is read in turn, with those that are one run as one. */
function joined(line: Piece[], dir: string): Piece[] {
  const out: Piece[] = [];
  for (const next of line) {
    const one = out[out.length - 1];
    if (!one || !isOneRun(one, next)) {
      out.push({ ...next, hasEOL: false });
      continue;
    }
    if (!reach(one, next) || one.dir !== next.dir) one.dir = dir;
    one.str += next.str;
  }
  return out;
}

/** A mark that ends words has a space only at its left: they are at its right, and read first. */
const IS_ENDED = /(?:^|\s)[.,:;!?\u060c\u061b\u061f][RL1]/;

/**
 * A line with Hebrew or Arabic in it, in the order it is read, each stretch of a font one run.
 * `dir` is the way that it goes by its letters, and those of the lines over it.
 */
function turned(line: Piece[], dir: string): Piece[] {
  const pieces = pointed(line).flatMap(cut);
  const way = IS_ENDED.test(pieces.map(kindOf).join("")) ? "rtl" : dir;
  const read = face(inOrder(pieces, way));
  // A blank at its left is read last, and would come between its words and a mark after them.
  while (read.length > 1 && isBlank(read[read.length - 1])) read.pop();
  // The letters of a word from the left first, whose first is not by the word read before it.
  const out = joined(joined(read, way), way);
  // The line still ends at its end.
  out[out.length - 1].hasEOL = line[line.length - 1].hasEOL;
  return out;
}

/**
 * Letters by their plain names, where a PDF has them by the shape each takes in a word, by two or
 * by a letter and its mark in one, or by the radicals that look like Chinese characters: Firefox's
 * find doesn't take one for the other. PDF.js knows most of these (its `normalizeUnicode`), but
 * names them before it turns a word round, so a letter in Hebrew came after its mark.
 *
 * A glyph the PDF names no letter for is U+0000, at which words that are pasted may end. A mark
 * that turns words round is for one that lays them out.
 */
const plain = (words: string) =>
  words
    .replace(
      /[\u00a0\u00b5\u037e\u0eb3\u2000-\u200a\u202f\u2126\u2f00-\u2fd5\ufb00-\ufdff\ufe70-\ufefc]+/g,
      // A mark by itself has a space to stand on, which would part the word it is in.
      (shapes) => shapes.normalize("NFKC").replace(/ (?=\p{M})/gu, ""),
    )
    .replace(/[\0\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");

/**
 * A page's text, from PDF.js a piece at a time, with each line of Hebrew or Arabic in the order
 * it is read (WCAG 1.3.2). It takes each piece, and nothing once there are no more.
 *
 * PDF.js turns round what is painted from the left within a run, but it ends a run at every mark
 * and at every change of font. Chrome's PDFs have a mark round each letter of Arabic, so its
 * words came out backwards, and a line of several runs began with its last.
 */
export function readingOrder(): (items?: any[]) => any[] {
  /** For each mark that is open, whether it is left out, and the language of its words. */
  const marks: { isOut: boolean; lang?: unknown }[] = [];
  /**
   * What the PDF says the glyphs in a mark stand for (its `/ActualText`), how many marks are
   * around it, and the first of their runs, which has it all: a font may have "ft" in one glyph,
   * and name it as neither.
   */
  let actual: { text: string; depth: number; run?: Piece } | undefined;
  let line: Piece[] = [];
  /** The last of the line but for the marks on its letters. */
  let last: Piece | undefined;
  /**
   * How many more letters go from the left than from the right, those of each line half as many as
   * of the next. The lines of a paragraph go one way, so where one has words of both, the lines
   * over it tell which.
   */
  let more = 0;
  return (items) => {
    const out: any[] = [];
    const endLine = () => {
      if (!line.length) return;
      const letters = line.filter(hasLetter);
      const isRight = ({ dir }: Piece) => dir === "rtl";
      for (const one of letters)
        more += isRight(one) ? -one.str.length : one.str.length;
      const dir = more < 0 || letters.every(isRight) ? "rtl" : "ltr";
      out.push(...(line.some(isRight) ? turned(line, dir) : line));
      more /= 2;
      line = [];
      last = undefined;
    };
    for (const item of items ?? []) {
      const lang = marks[marks.length - 1]?.lang;
      if (item.str !== undefined) {
        const next = { ...item, str: plain(item.str), lang };
        if (actual?.run) {
          const { run } = actual;
          run.hasEOL ||= next.hasEOL;
          if (!isBlank(item)) {
            if (!run.width || isAligned(run, next)) reach(run, next);
          } else if (along(next, run).start < along(run, run).start) {
            // The space at their left comes after a vowel's mark, which is the first of them, and
            // may have come with it.
            const again = isBlank(line[line.length - 2] ?? run) ? 1 : 0;
            line.splice(-1 - again, again, next);
          }
          continue;
        }
        if (last && !follows(last, next)) endLine();
        if (actual && !isBlank(item)) {
          const said = plain(actual.text).replace(/\s+/g, " ");
          // PDF.js has the space before them with the first.
          if (/^\s/.test(item.str) && !/^\s/.test(said))
            line.push({ ...next, str: " ", width: 0 });
          next.str = said;
          next.dir = IS_RIGHT.test(said) ? "rtl" : "ltr";
          actual.run = next;
        }
        line.push(next);
        if (!last || !isPoint(next)) last = next;
        continue;
      }
      // One that names no words and hides none is nothing to a line.
      const isEnd = item.type === "endMarkedContent";
      const isOut = isEnd
        ? marks.pop()!.isOut
        : !item.id && item.tag !== "Artifact";
      if (!isEnd) {
        if (!actual && item.actualText != null)
          actual = { text: item.actualText, depth: marks.length };
        marks.push({ isOut, lang: item.lang ?? lang });
      } else if (marks.length === actual?.depth) actual = undefined;
      if (isOut) continue;
      endLine();
      out.push(item);
    }
    if (!items) endLine();
    return out;
  };
}

/** The letters and marks of Chinese and Japanese, which are written with no space, for a RegExp. */
export const UNSPACED =
  "\\p{Script=Han}\\u3000-\\u312f\\ufe10-\\ufe4f\\uff00-\\uff9f";
const BROKEN = new RegExp(`([${UNSPACED}])\\s+(?=[${UNSPACED}])`, "gu");

/**
 * Words PDF.js gives as they are painted (those under a link), in the order the page's own text
 * has them. `text` is all of that, with no space in it.
 */
export function asRead(words: string, text: string): string {
  const isThere = (one: string) => text.includes(one.replace(/\s/g, ""));
  const read = ordered(words, isThere);
  if (isThere(read)) return read;
  // Painted twice in one place, which the page's text has once (`layer.ts`).
  const half = words.slice(0, words.length / 2).trim();
  const isTwice =
    words.endsWith(half) && !words.slice(half.length, -half.length).trim();
  const once = half && isTwice ? asRead(half, text) : "";
  return once && isThere(once) ? once : read;
}

function ordered(words: string, isThere: (one: string) => boolean): string {
  const said = plain(words).replace(BROKEN, "$1");
  if (!IS_RIGHT.test(said)) return said;
  const letters = [...words].map((one) => ({
    str: plain(one),
    dir: IS_RIGHT.test(one) ? "rtl" : "ltr",
  }));
  const orders = ["rtl", "ltr"].map((dir) =>
    face(inOrder(letters, dir))
      .map(({ str }) => str)
      .join(""),
  );
  return [said, ...orders].find(isThere) ?? said;
}
