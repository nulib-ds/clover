/*
 * Every size budget beside what the last build measured, at once and to the byte, from
 * `sizes.json` (written by `npm run build`) and `size-budget.json`. `bundle.test.mjs`
 * holds the same figures, but stops at the first over its budget and prints them to a
 * tenth of a kB.
 *
 *   node build/budgets.mjs            each budget, its size, and the room left
 *   node build/budgets.mjs --raise    each budget a size is over set to the next 50 B
 *                                     past it, in `size-budget.json`
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SIZES_FILE = resolve(here, "sizes.json");
const BUDGET_FILE = resolve(here, "size-budget.json");

/** A row a budget, its key's size, and the bytes left (under 0 where it is over). */
export function compare(sizes, budget) {
  return Object.entries(budget).map(([key, limit]) => {
    if (typeof sizes[key] !== "number")
      throw new Error(`${key} has a budget but no size in sizes.json`);
    return { key, size: sizes[key], budget: limit, room: limit - sizes[key] };
  });
}

/** The budget with each one a size is over set to the next 50 B past that size. */
export function raise(sizes, budget) {
  return Object.fromEntries(
    Object.entries(budget).map(([key, limit]) => [
      key,
      sizes[key] > limit ? Math.ceil((sizes[key] + 1) / 50) * 50 : limit,
    ]),
  );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const sizes = JSON.parse(readFileSync(SIZES_FILE, "utf8"));
  const budget = JSON.parse(readFileSync(BUDGET_FILE, "utf8"));
  const rows = compare(sizes, budget);
  const width = Math.max(...rows.map((row) => row.key.length));
  for (const { key, size, budget: limit, room } of rows)
    console.log(
      `${key.padEnd(width)}  ${String(size).padStart(7)} / ${String(limit).padStart(7)}  ${room < 0 ? `over by ${-room}` : `${room} left`}`,
    );
  const over = rows.filter((row) => row.room < 0);
  console.log(`\n${over.length} of ${rows.length} over budget.`);
  if (over.length && process.argv.includes("--raise")) {
    writeFileSync(
      BUDGET_FILE,
      `${JSON.stringify(raise(sizes, budget), null, 2)}\n`,
    );
    console.log(`Raised ${over.length} in build/size-budget.json.`);
  } else if (over.length) process.exitCode = 1;
}
