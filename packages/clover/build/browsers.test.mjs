/*
 * What the built package asks of a browser, against those Clover is built for
 * (`browsers.mjs`). A browser drops what it can't read of a stylesheet and says nothing, so
 * a test has to. Run `npm run build -w @nulib/clover` first.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const dist = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");

/** Every file under `dist/` whose name ends so, but what the elements' build bundles. */
const built = (ending) =>
  readdirSync(dist, { recursive: true })
    .filter((file) => file.endsWith(ending) && !/^web-components\b/.test(file))
    .map((file) => [
      relative(".", resolve(dist, file)),
      readFileSync(resolve(dist, file), "utf8"),
    ]);

/** Fails, saying where and why, if any of those files holds one of the patterns. */
const none = (ending, why, ...patterns) => {
  const files = built(ending);
  assert.ok(files.length > 20, "run npm run build first");
  assert.deepEqual(
    files.flatMap(([file, text]) =>
      patterns.flatMap((pattern) =>
        [...text.matchAll(pattern)].map(
          ([use]) => `${file}: ${use.replace(/^[{;]/, "")}: ${why}`,
        ),
      ),
    ),
    [],
  );
};

/*
 * `translate`, `rotate` and `scale` as properties of their own are Chrome's from 104, and
 * Clover is built for 99, where each was dropped: every popover lay half its width to the
 * right of its control, and rotate left had rotate right's arrow. `transform` says the same
 * in every browser. Where two meet on one element, one `transform` gives both, or takes the
 * other's from a custom property (`--clover-tip-shift`, `ui/Tip.css`).
 */
const MOVES = "write it with `transform`: Chrome reads this from 104";

test("no stylesheet moves, turns or scales by a property of its own", () =>
  none(
    ".css",
    MOVES,
    // As a declaration, a rule's or a keyframe's.
    /[{;]\s*(?:translate|rotate|scale)\s*:[^;}]*/g,
    // As what a transition moves, or `will-change` names; not `transform`'s functions.
    /[{;](?:transition(?:-property)?|will-change):(?:[^;}]*[\s,])?(?:translate|rotate|scale)(?![\w(-])[^;}]*/g,
  ));

test("no script does either", () =>
  // Not a method, as a matrix's `scale()` is.
  none(".mjs", MOVES, /(?:\bstyle|\))\.(?:translate|rotate|scale)\b(?!\()/g));

/*
 * A share of a container beside a `var()` is dropped only as the rule computes, with
 * nothing to fall back to, and a popover was then one long line, off the Body's edge.
 */
test("a share of a container is only ever what stands in for its measured size", () =>
  none(
    ".css",
    "read `--clover-box-width` or `-height` first (ui/sizeBox.ts): Chrome reads this from 105, Firefox from 110, Safari from 16",
    /(?<!var\(--[\w-]+, ?)(?<![\w.])[\d.]+cq(?:[whib]|min|max)\b/g,
  ));

test("no media query is a range", () =>
  none(
    ".css",
    "write `not all and (min-width: …)`: Chrome reads this from 104, Safari from 16.4",
    /@media[^{]*[<>][^{]*/g,
  ));

test("full screen is read by Safari's name for it too", () =>
  none(
    ".css",
    "write `:is(:fullscreen, :-webkit-full-screen)`: Safari reads this from 16.4",
    /:fullscreen(?!, ?:-webkit-full-screen)/g,
  ));
