/**
 * Where what no tag names goes among a PDF page's words. Most of it is signs, as bullets, the
 * dots of a contents list, arrows and stars are, which a PDF's maker leaves out of its tags. It
 * goes after the whole paragraph, list or table that the page paints before it, never inside.
 *
 * But what isn't read, or has no letter or number in it, goes beside the words on its line. A
 * selection goes by the order all of it has here, so one that ended on a contents list's dots
 * would take the whole list, and a tick heard after its list says nothing. It is read in an item
 * or a cell only where it can be no other's: a tick heard with the wrong one would be false
 * (WCAG 1.3.1).
 */
import type { Run } from "./layer";
import { NAMED, UNREAD } from "./tags";

/** A table's cells, */
const CELL = '[role$="cell"], [role$="header"]';
const ITEM = '[role="listitem"]';
/** and all there can be several of on a line, each with words of its own. */
const BESIDE = `${ITEM}, ${CELL}`;
/** What can hold nothing but those. */
const HOLDS = '[role="list"], [role="table"]';
const HIDDEN = '[aria-hidden="true"]';
const LETTER = /\p{L}/u;
/** Something to see, and not what only says how what is before it looks, as after a telephone's sign. */
const SEEN = /[^\s\p{M}\p{Cf}]/u;
const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;
/** What is read for the hidden words after it. */
const STANDS = 'a, [data-unseen], [role="img"]';
/** How many words a page's signs are measured against, as a chart may have thousands of dots. */
const LOOKS_MOST = 200_000;
/** How many ems off words' line what is on it can be, as a raised star is: within their height. */
const ON_LINE = 0.5;
/** And how exactly a larger one has its foot where theirs is, as an icon in a line of them does. */
const ON_FOOT = 0.25;

/** Where a run is from another: how far away and how far off its line, in ems, and on which side. */
function apart({ from, to, size }: Run, by: Run, isFromRight = false) {
  // Of the larger, as an icon has more room round it than the words beside it have.
  const em = Math.max(size, by.size);
  const [left, top] = by.from;
  const [right, down] = [by.to[0] - left, by.to[1] - top];
  const length = Math.hypot(right, down);
  const along = ([x, y]: number[]) =>
    ((x - left) * right + (y - top) * down) / length;
  const [x, y] = from;
  const start = along(from);
  const gap = Math.max(start - length, -along(to), 0);
  const lower = ((y - top) * right - (x - left) * down) / length;
  // By their middles, or beside the words by their feet, which a large one may have on one line.
  const foot = lower + 0.3 * (size - by.size);
  const off = gap && Math.abs(foot) < ON_FOOT * by.size ? foot : lower;
  // Within the words' own height, or lower beside them where it is larger, as an icon at the top is.
  const under = off / (gap && off > 0 ? em : by.size);
  const isOn = Math.abs(under) < ON_LINE;
  const far = Math.hypot(gap, lower);
  return {
    run: by,
    isOn,
    /** How far under those words it is, or over them where that is less than nothing. */
    under,
    gap: gap / em,
    away: far / em,
    /** In the page's own units, to tell which of two is nearer. */
    far,
    isAhead: gap || isOn ? start < 0 !== isFromRight : under < 0,
    /**
     * Whether those words say where it is: not a mark of no width, as a vowel's may be, nor words
     * set down the page where it isn't, as a column's turned head is over the ticks under it.
     */
    isBy:
      length > 0 &&
      !(
        Math.abs(down) > Math.abs(right) &&
        Math.abs(to[0] - x) > Math.abs(to[1] - y)
      ),
  };
}
type Near = ReturnType<typeof apart>;

/** The nearer, or the first where it is as near to both. */
const nearer = (one?: Near, two?: Near) =>
  one && !(two && two.far < one.far) ? one : two;

/** Where a sign is by all the words of a paragraph, an item or a cell. */
interface By {
  /** The nearest on its line, or else off it. */
  near?: Near;
  /** Between two of them, on that line. */
  isIn?: boolean;
  /** How far it is under the last of their lines, and the first. */
  least: number;
  most: number;
}
/** On a line of theirs, or between two of them. */
const isLevel = ({ least, most }: By) => least < ON_LINE && most > -ON_LINE;
/** Whether some words are beside others, and not over them or under. */
const areBeside = (one: By, two: By) =>
  one.least < two.most + ON_LINE && two.least < one.most + ON_LINE;

/** What no tag names, painted between two marks that tags do. */
interface Piece {
  /** With the blanks painted after it. */
  it: HTMLElement[];
  runs: Run[];
  isRead: boolean;
  /** With a letter or a number in it. */
  hasWords: boolean;
  /** Read with those, or right by others that are. */
  isWords: boolean;
  /** The marks with words around it, and the last before it, with words or not. */
  before?: HTMLElement;
  after?: HTMLElement;
  last?: HTMLElement;
  /** The words it is by, and no others, or those on each side of it. */
  near: (Near | undefined)[];
  /** The places whose words the page paints it by, where they are on its line. */
  by?: Element[];
}

/** Puts what no tag names in its place, in a page whose words are in the elements of their tags. */
export function placeSigns(
  element: HTMLElement,
  {
    painted,
    taken,
    sections,
    runsIn,
  }: {
    /** All the page paints, in its order. */
    painted: HTMLElement[];
    /** What of it the tags name. */
    taken: Set<Element>;
    /** The groups that headings past h6 name. */
    sections: Set<Element>;
    runsIn(elements: HTMLElement[]): Run[];
  },
) {
  /** The whole paragraph, list or table that what a tag names is in. */
  const wholeOf = (one: Element): Element => {
    const up = one.parentElement!;
    return up === element || (sections.has(up) && !up.closest(HIDDEN))
      ? one
      : wholeOf(up);
  };
  /** The cell or the item it is in, or the whole. */
  const placeOf = (one: Element) => one.closest(BESIDE) ?? wholeOf(one);
  /** The mark a tag names that it is in: all painted with it, which may go on over several lines. */
  const markOf = (one: Element | null) => {
    while (one && !taken.has(one)) one = one.parentElement;
    return one;
  };
  /**
   * All the words it is in, where something else is read for them, or that before them. What isn't
   * read stays among them, as the dots do in a contents list whose lines are links.
   */
  const outOf = (one: Element, isBefore: boolean, isRead: boolean) => {
    let out = one;
    for (let up = one; isRead && up !== element; up = up.parentElement!)
      if (up.matches(HIDDEN)) out = up;
    while (isBefore && out.previousElementSibling?.matches(STANDS))
      out = out.previousElementSibling;
    return out;
  };
  const gone = new Map<Element | undefined, Element>();
  /** After this, and what has already gone there. With nothing before it, it is there already. */
  const putAfter = (one: Element | undefined, it: HTMLElement[]) => {
    // A heading past h6 takes what comes after it into its group, in whatever mark that heading is.
    if (one && it.some((mark) => mark.contains(one))) return;
    (gone.get(one) ?? one)?.after(...it);
    gone.set(one, it.at(-1)!);
  };

  /** What the tags name in each place, but for what is read for some of it. */
  const wordsOf = new Map<Element, Run[]>();
  for (const run of runsIn([element])) {
    if (!markOf(run.element)) continue;
    const place = placeOf(run.element);
    // A mark no tag names, with a tag's in it, has no place itself until it goes after the whole.
    if (place.matches(".markedContent") && !taken.has(place)) continue;
    if (!wordsOf.has(place)) wordsOf.set(place, []);
    wordsOf.get(place)!.push(run);
  }
  const named = [...wordsOf.values()].flat();
  /** Those in lines that start at the right, a number among them too. */
  const fromRight = new Set<Run>();
  const isLettered = ({ text }: Run) => LETTER.test(text);
  const lettered = named.find(isLettered);
  for (const words of wordsOf.values()) {
    const first = words.find(isLettered) ?? lettered;
    if (first?.element.dir === "rtl")
      words.forEach((run) => fromRight.add(run));
  }
  const found = new Map<HTMLElement | undefined, Run[]>();
  /** The words of a mark, or of all the item or the cell it is in. */
  const wordsBy = (one?: HTMLElement) => {
    if (!found.has(one))
      found.set(
        one,
        (one?.closest(BESIDE) && wordsOf.get(placeOf(one))) ||
          runsIn(one ? [one] : []),
      );
    return found.get(one)!;
  };
  const itemOf = (one?: Element) => one?.closest(ITEM);
  /** The list whose item it is in. */
  const listOf = (by?: Near) => itemOf(by?.run.element)?.parentElement;
  /** What signs each list has that can be no other item's, and on which side of its words. */
  const sides = new Map<
    Element,
    { look: string; isAhead: boolean; gap: number }[]
  >();
  /** Rows with a cell fewer than others, as Chrome leaves out those with nothing in them. */
  const short = new Set<Element>();
  for (const table of element.querySelectorAll('[role="table"]')) {
    const rows = [...table.querySelectorAll('[role="row"]')];
    const most = Math.max(...rows.map((row) => row.childElementCount));
    for (const row of rows) if (row.childElementCount < most) short.add(row);
  }

  let looks = 0;
  const byWords = ({ runs, hasWords }: Piece, of: Run[]) => {
    const by: By = { least: Infinity, most: -Infinity };
    const [first, end] = [runs[0], runs.at(-1)!];
    // Signs of several lines are by none, and go after the whole.
    if (!first || !apart(end, first).isOn) return by;
    for (const one of new Set([first, end]))
      for (const run of of) {
        if (looks++ > LOOKS_MOST) return { least: Infinity, most: -Infinity };
        const near = apart(one, run, fromRight.has(run));
        // A number in the margin would be copied with the sentence it is level with.
        if (!near.isBy || (hasWords && near.away > 2)) continue;
        by.least = Math.min(by.least, near.under);
        by.most = Math.max(by.most, near.under);
        const { isOn = near.isOn, far = Infinity, isAhead } = by.near ?? {};
        if (isOn && near.isOn && by.near) by.isIn ||= isAhead !== near.isAhead;
        if (isOn === near.isOn ? near.far < far : near.isOn) by.near = near;
      }
    return by;
  };
  const isOne = ({ before, after }: Piece) =>
    !!before && !!after && placeOf(before) === placeOf(after);
  const textOf = ({ runs }: Piece) => runs.map(({ text }) => text).join("");
  /** The words it can be no others' than, or those on each side of it. */
  const nearOf = (piece: Piece, one: By, two: By): Piece["near"] => {
    const [here, there] = [one.near, two.near];
    if (!piece.isRead || isOne(piece))
      return [here, there].filter((by) => by?.isOn);
    const isBeside = areBeside(one, two);
    const list = listOf(here);
    // All that is painted between two items of a list is of one of them.
    if (here && there && list && list === listOf(there)) {
      if (isBeside)
        return here.isAhead === there.isAhead && here.isOn && there.isOn
          ? [nearer(here, there)]
          : [here, there];
      const level = [here, there].filter((_, n) => isLevel(n ? two : one));
      return level.length === 1 ? level : [here, there];
    }
    // On a line of its own, as a divider is, or the stars under a heading.
    const isUnder = here && !here.gap && !here.isAhead && here.away < 2;
    const isOver = there && !there.gap && there.isAhead && there.away < 2;
    if (!here?.isOn && !there?.isOn && (isUnder || isOver)) return [];
    // The words on its line that the page paints it by, after them or before.
    const flow = nearer(
      here?.isOn && !here.isAhead ? here : undefined,
      there?.isOn && there.isAhead ? there : undefined,
    );
    const its = flow?.run.element.closest(BESIDE);
    if (flow)
      piece.by = [here, there].flatMap((by) =>
        by ? placeOf(by.run.element) : [],
      );
    // A paragraph's, unless it is on the line of a list's last item, whose others may tell.
    if (flow && !its)
      return flow === there && here?.isOn && !here.isAhead && list
        ? [flow, here]
        : [flow];
    if (looks > LOOKS_MOST) return [];
    // Else it goes by all the words of the page that it is level with, and those over it or under.
    const [behind, ahead, over, inside] = [...wordsOf.values()].reduce<
      Piece["near"]
    >((all, words) => {
      const by = byWords(piece, words);
      const side = by.isIn ? 3 : isLevel(by) ? Number(by.near?.isAhead) : 2;
      all[side] = nearer(all[side], by.near);
      return all;
    }, []);
    const near = inside ?? nearer(behind, ahead);
    // Past what it is measured against, all but some of the page's words are.
    if (!near || looks > LOOKS_MOST) return [];
    if (inside) return [near];
    // An item's, however far along the line it is, where no other words are nearer.
    if (
      near.run === flow?.run &&
      its?.matches(ITEM) &&
      !isBeside &&
      !near.isAhead
    )
      return over && !over.gap && over.far < near.far ? [near, over] : [near];
    if (behind && ahead) return [behind, ahead];
    const most = near.run.element.closest(CELL) ? 1 : 2;
    const isClose = near.gap < 0.75 || nearer(near, over) === near;
    return near.away < most && isClose ? [near] : [];
  };
  const look = (piece: Piece, n: number, all: Piece[]) => {
    // Words go after the whole, however near they are to others.
    if (piece.isWords) return;
    const [one, two] = [piece.before, piece.after].map((mark) =>
      byWords(piece, wordsBy(mark)),
    );
    for (const other of [all[n - 1], all[n + 1]]) {
      const by = other?.isWords && byWords(piece, other.runs).near;
      // Nearest to words that no tag names either, it stays with those, as a formula's brace does.
      if (
        by &&
        by.isOn &&
        ![one, two].some(({ near }) => near && near.far <= by.far)
      ) {
        piece.isWords = true;
        return;
      }
    }
    piece.near = nearOf(piece, one, two);
    const [near, other] = piece.near;
    const list = !other && piece.isRead && listOf(near);
    if (!list) return;
    if (!sides.has(list)) sides.set(list, []);
    sides
      .get(list)!
      .push({ look: textOf(piece), isAhead: near!.isAhead, gap: near!.gap });
  };
  /** Whether it is on the side of an item's words that others of its list with its look are. */
  const isUsual = (by: Near, piece: Piece) => {
    const its = [...textOf(piece)].filter((one) => SEEN.test(one));
    const those = (sides.get(listOf(by)!) ?? []).filter(({ look }) =>
      its.some((one) => look.includes(one)),
    );
    return (
      those.every(({ isAhead }) => isAhead === by.isAhead) &&
      // Before its words, as far from them as another is.
      those.some(({ gap }) => !by.isAhead || Math.abs(gap - by.gap) < 0.5)
    );
  };
  /** The words it goes beside, where that is certain. */
  const choose = (piece: Piece) => {
    const [one, two] = piece.near;
    let near = nearer(one, two);
    if (!near || !piece.isRead || isOne(piece)) return near;
    const far = near === one ? two : one;
    if (far) {
      const [isNear, isFar] = [near, far].map((by) => isUsual(by, piece));
      // Right by one, and not by the other.
      const { isAhead } = near;
      const others = sides.get(listOf(near)!) ?? [];
      const isPlain =
        near.gap < 0.6 &&
        far.gap > near.gap * 2 + 0.1 &&
        (near.isOn || !far.isOn) &&
        (!others.length || others.some((other) => other.isAhead === isAhead));
      const by = isNear === isFar ? isPlain && near : isNear ? near : far;
      if (!by) return;
      // Where the page paints it by words on its line it is theirs, or it is no one's for sure.
      const isTheirs = piece.by
        ? piece.by.includes(placeOf(by.run.element)) ||
          (by === near && fromRight.has(by.run))
        : by === near || listOf(near) === listOf(far);
      if (!isTheirs) return;
      near = by;
    }
    const place = near.run.element.closest(BESIDE);
    if (!place) return near.away > 2 ? undefined : near;
    // A cell with nothing in it that a tag names may be left out of its row, or empty.
    const beside = near.isAhead
      ? place.previousElementSibling
      : place.nextElementSibling;
    if (
      place.matches(CELL) &&
      (short.has(place.parentElement!) || beside?.textContent!.trim() === "")
    )
      return;
    return near;
  };
  const place = (piece: Piece) => {
    const { it, isRead, before, isWords, last: prior } = piece;
    const near = choose(piece);
    if (!near) {
      const isIn = isOne(piece) && !isWords && before?.closest(BESIDE);
      putAfter(
        isIn ? outOf(before!, false, isRead) : prior && wholeOf(prior),
        it,
      );
      return;
    }
    const { run, isOn, isAhead } = near;
    const to = placeOf(run.element);
    /** The first of all its words, or the last. */
    const end = wordsOf.get(to)?.at(isAhead ? 0 : -1) ?? run;
    // One that hangs beside them all, as a quotation's mark does, is heard before the first.
    const isHung =
      isAhead &&
      isRead &&
      !isOne(piece) &&
      apart(piece.runs[0], end, fromRight.has(end)).isAhead;
    const mark = markOf((isOn && !isHung ? run : end).element)!;
    // By a paragraph it goes outside, unless that goes on past it in another mark.
    const isIn =
      to.matches(BESIDE) ||
      (!to.matches(HOLDS) && markOf(end.element) !== mark);
    const beside = outOf(isIn ? mark : to, isAhead, isRead);
    if (!isAhead) putAfter(beside, it);
    else if (isIn || isHung || !isRead) beside.before(...it);
    else putAfter(outOf(to, false, isRead), it);
  };

  const pieces: Piece[] = [];
  let [before, last]: (HTMLElement | undefined)[] = [];
  let between: Piece[] = [];
  for (const one of [...painted, undefined]) {
    const isBlank = one && !one.textContent!.trim();
    const open = between.at(-1);
    if (!one || taken.has(one)) {
      last = one;
      // A mark with no words is no place for a sign, as a card's border is painted before its words.
      if (isBlank) continue;
      for (const piece of between) piece.after = one;
      pieces.push(...between);
      [before, between] = [one, []];
    } else if (isBlank) {
      // What has no words goes with what is painted before it, as the blank before a sign does.
      if (open) open.it.push(one);
      else if (before) putAfter(before, [one]);
    } else {
      const isRead = !one.matches(UNREAD);
      const hasWords = LETTER_OR_NUMBER.test(one.textContent!);
      // One that holds words a tag names is no sign.
      const isWords = isRead && (hasWords || !!one.querySelector(NAMED));
      const runs = runsIn([one]);
      // A row of stars is one sign, however many pieces it is in, and a formula's are with its letters.
      const isWith =
        open?.last === last &&
        open?.isRead === isRead &&
        runs[0] &&
        open.runs.slice(-4).some((run) => {
          const { isOn, gap, away } = apart(runs[0], run);
          return isWords ? away < 1 : isOn && gap < 0.5;
        });
      if (isWith) {
        open.it.push(one);
        open.runs.push(...runs);
        open.hasWords ||= hasWords;
        open.isWords ||= isWords;
      } else
        between.push({
          it: [one],
          runs,
          isRead,
          hasWords,
          isWords,
          before,
          last,
          near: [],
        });
    }
  }
  pieces.forEach(look);
  pieces.forEach(place);
}
