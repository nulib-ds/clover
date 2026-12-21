/*
 * What the elements' tests run with besides `setupBrowser.ts`, under Preact alone
 * (`vitest.preact.config.mjs`).
 */
import { afterAll } from "vitest";

/**
 * How long Preact waits for a frame before it runs a component's effects without one
 * (`RAF_TIMEOUT`, preact/hooks). `web-components/setupPreact.test.tsx` holds it to the
 * Preact installed.
 */
const FRAME_WAIT = 35;

// Node's own timer, as Preact's is, even where a test left fake timers in its place.
const { setTimeout: later } = globalThis;

const timer = (ms: number) =>
  new Promise<void>((resolve) => {
    later(resolve, ms);
  });

/**
 * Resolves once Preact has run the effects it has waiting. Preact waits for the next
 * frame, or `FRAME_WAIT` where none comes, and then runs them from a timer with no delay
 * (`afterNextFrame`, preact/hooks). Node runs timers of one length in the order they
 * were set: a timer as long as Preact's, set after it, runs after it, and one with no
 * delay, set then, runs after the effects.
 */
export const effectsRun = async () => {
  await timer(FRAME_WAIT);
  await timer(0);
};

/*
 * Every test file ends by waiting for them. Preact's timer is Node's, which Vitest's
 * jsdom leaves in place, so it outlives the file's jsdom, and run after that it throws,
 * the browser's functions gone: "ReferenceError: cancelAnimationFrame is not defined".
 * Vitest fails the run for it, with every test passing, while the file's worker is still
 * there to report it, which it is while a module the last test left loading is still on
 * its way. `elements/standalone.test.tsx` ends so, its last test done as the Gallery's
 * lightbox opens, the lightbox's view still loading: one full run in four failed on
 * 2026-12-19, and every run with that module slowed by 200 ms.
 */
afterAll(effectsRun);
