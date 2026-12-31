import { describe, expect, it } from "vitest";
import {
  type Runs,
  type Several,
  countOf,
  isAmong,
  runsOf,
  severalOf,
  without,
} from "docs/lib/compose/runs";

/** Each number of some runs, by itself. */
const numbersIn = (runs: Runs) =>
  runs.flatMap(([first, last]) =>
    Array.from({ length: last - first + 1 }, (_, at) => first + at),
  );

describe("runs of numbers", () => {
  it("are what a layout's file has, whatever their order, two in a row by themselves", () => {
    for (const [given, runs, kept] of [
      [[], [], []],
      [[3], [[3, 3]], [3]],
      [[2, 1], [[1, 2]], [1, 2]],
      [[5, 3, 4, 9], [[3, 5], [9, 9]], [[3, 5], 9]], // prettier-ignore
      [[[4, 9], 2, 3, [8, 12]], [[2, 12]], [[2, 12]]],
      [[7, 7, [7, 8]], [[7, 8]], [7, 8]],
    ] as [Several[], [number, number][], Several[]][]) {
      expect(runsOf(given)).toEqual(runs);
      expect(severalOf(runs)).toEqual(kept);
      expect(runsOf(severalOf(runs))).toEqual(runs);
    }
  });

  it("are counted, looked through and taken from as the numbers they are", () => {
    // Every set of the numbers to 7, with every other.
    const sets = Array.from({ length: 128 }, (_, bits) =>
      [1, 2, 3, 4, 5, 6, 7].filter((at) => bits & (1 << (at - 1))),
    );
    for (const some of sets) {
      const runs = runsOf(some);
      expect(countOf(runs)).toBe(some.length);
      expect(numbersIn(runs)).toEqual(some);
      for (let at = 0; at <= 8; at += 1)
        expect(isAmong(runs, at)).toBe(some.includes(at));
      for (const others of sets)
        expect(numbersIn(without(runs, runsOf(others)))).toEqual(
          some.filter((at) => !others.includes(at)),
        );
    }
  });

  it("take as long for a million as for one, and no longer for many runs", () => {
    const before = performance.now();
    const all = runsOf([[1, 999_999_999]]);
    expect(countOf(without(all, runsOf([5])))).toBe(999_999_998);
    const odd = runsOf(Array.from({ length: 100_000 }, (_, at) => at * 2 + 1));
    const even = without(runsOf([[1, 200_000]]), odd);
    expect(countOf(even)).toBe(100_000);
    for (let at = 1; at <= 100_000; at += 1) isAmong(even, at);
    expect(severalOf(even)).toHaveLength(100_000);
    expect(performance.now() - before).toBeLessThan(1_000);
  });
});
