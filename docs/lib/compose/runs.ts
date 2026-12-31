/**
 * Whole numbers as runs of them: the first and the last of each, in order, with a gap
 * before the next. A layout keeps so the numbers each of its files of annotations is
 * without (`Numbers`, `layout.ts`), however many: kept each by itself, they were cut at
 * 500, and an annotation lost past those was not said (2027-01-01).
 */
export type Runs = readonly (readonly [number, number])[];

/** As a layout's file has them: a number by itself, or the first and the last of several. */
export type Several = number | [number, number];

/** These numbers as runs, in whatever order they come. */
export function runsOf(numbers: Iterable<Several>): Runs {
  const runs: [number, number][] = [];
  const all = [...numbers].map((each) =>
    typeof each === "number" ? ([each, each] as const) : each,
  );
  for (const [first, last] of all.sort(([a], [b]) => a - b)) {
    const before = runs[runs.length - 1];
    if (before && first <= before[1] + 1) before[1] = Math.max(before[1], last);
    else runs.push([first, last]);
  }
  return runs;
}

/** And back, as a layout's file has them: two in a row are each by itself. */
export const severalOf = (runs: Runs): Several[] =>
  runs.flatMap(([first, last]): Several[] =>
    last - first > 1
      ? [[first, last]]
      : first === last
        ? [first]
        : [first, last],
  );

/** How many there are. */
export const countOf = (runs: Runs) =>
  runs.reduce((count, [first, last]) => count + last - first + 1, 0);

/** Whether a number is among them. */
export function isAmong(runs: Runs, number: number) {
  let [low, high] = [0, runs.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (runs[middle][1] < number) low = middle + 1;
    else high = middle;
  }
  return low < runs.length && runs[low][0] <= number;
}

/** Those that are not among the others. */
export function without(runs: Runs, others: Runs): Runs {
  const left: [number, number][] = [];
  let at = 0;
  for (const [first, last] of runs) {
    let next = first;
    while (at < others.length && others[at][1] < next) at += 1;
    for (let each = at; each < others.length; each += 1) {
      const [from, to] = others[each];
      if (from > last) break;
      if (from > next) left.push([next, from - 1]);
      next = Math.max(next, to + 1);
    }
    if (next <= last) left.push([next, last]);
  }
  return left;
}
