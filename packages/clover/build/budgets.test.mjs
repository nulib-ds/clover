import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { compare, raise } from "./budgets.mjs";

test("each budget is set beside its size, with the room left", () => {
  assert.deepEqual(compare({ a: 900, b: 1020 }, { a: 1000, b: 1000 }), [
    { key: "a", size: 900, budget: 1000, room: 100 },
    { key: "b", size: 1020, budget: 1000, room: -20 },
  ]);
});

test("a budget with no size is named", () => {
  assert.throws(() => compare({}, { a: 1000 }), /a has a budget but no size/);
});

test("only a budget a size is over is raised, to the next 50 B past it", () => {
  assert.deepEqual(
    raise({ a: 900, b: 1020, c: 1050 }, { a: 1000, b: 1000, c: 1000 }),
    { a: 1000, b: 1050, c: 1100 },
  );
});

test("every budget has a size in sizes.json", () => {
  const read = (name) =>
    JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
  assert.doesNotThrow(() =>
    compare(read("./sizes.json"), read("./size-budget.json")),
  );
});
