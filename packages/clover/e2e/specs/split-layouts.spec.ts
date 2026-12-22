import { createRequire } from "node:module";

import { type Page, expect, test } from "@playwright/test";

import {
  type LayoutDef,
  type PaneDef,
  type RowItem,
  SPLIT_LAYOUTS,
  WIDTHS,
  layoutOf,
  panesOf,
} from "../split-layouts";
import {
  type Flavor,
  type PageState,
  openLayout,
  readSplits,
} from "./split-reader";

/*
 * A Split floats its side panes over the others where they do not fit side by side,
 * measured on its own width (Mat, 2026-12-04: "work 20 different possible layouts:
 * right/left/both, splits of different sizes. splits with different minimums/maximums.
 * add ability for splits that always float if values are set a certain way … stacking
 * shold not be a thing. neither should a split that disappears completely"; and "we
 * should not see the split if it is closed/not moveable").
 *
 * Every layout of `split-layouts.ts`, drawn with React (`Split`) and as elements
 * (`<clover-split>`), read by one reader (`split-reader.ts`) and held to one set of
 * rules at a phone's width, a narrow column's and a desktop's:
 *
 * - the page never scrolls sideways, and nothing reaches past its edges (WCAG 1.4.10);
 * - the panes are never stacked: those in the row share a top, in their order, inside
 *   the Split, each with room;
 * - a Split is never empty, and no pane is lost: one floating over the others is shut
 *   with exactly one toggle in sight that names it, a target of 24px or more (2.5.8)
 *   that nothing lies over, and no two toggles overlap;
 * - a bar shows only between two panes in the row, where it has something to move;
 * - opened, a pane lies inside the Split from its own edge, takes focus, keeps the rest
 *   out of reach under its wash, and has one close button; Escape, that button, a press
 *   on the wash and its toggle each put it away, focus back on its toggle (2.4.3).
 */

const axePath = createRequire(__filename).resolve("axe-core/axe.min.js");

const FLAVORS: Flavor[] = ["react", "elements"];

/** Each pane of a layout with the row it is in, a Split inside a pane's too. */
function rowsOf(row: RowItem[]): { pane: PaneDef; row: RowItem[] }[] {
  return row.flatMap((item) =>
    item === "handle"
      ? []
      : [
          { pane: item, row },
          ...(typeof item.holds === "object" ? rowsOf(item.holds.split) : []),
        ],
  );
}

/** The panes of a layout that float at some width. */
const floatersOf = (layout: LayoutDef) =>
  new Set(Object.values(layout.lies).flatMap((lies) => lies.over));

/** The edge a pane floats from: the start, where a pane that always stays follows it. */
function sideOf(layout: LayoutDef, id: string): "start" | "end" {
  const floats = floatersOf(layout);
  const { row } = rowsOf(layout.row).find(({ pane }) => pane.id === id)!;
  const panes = row.filter((item): item is PaneDef => item !== "handle");
  const stays = panes.findIndex((pane) => !floats.has(pane.id));
  return panes.findIndex((pane) => pane.id === id) < stays ? "start" : "end";
}

/** Where a floating pane's toggle is: the page's own, a Body's controls, or the Split's edge. */
function whereOf(layout: LayoutDef, id: string): "page" | "body" | "edge" {
  if (layout.toggle === id) return "page";
  const { row } = rowsOf(layout.row).find(({ pane }) => pane.id === id)!;
  return panesOf(row).some((pane) => pane.holds === "body") ? "body" : "edge";
}

/** Whether the page has a toggle of its own for a pane. */
const pageToggles = (layout: LayoutDef, id: string) =>
  layout.toggle === id ||
  panesOf(layout.row).some((pane) => pane.toggles === id);

/** A pane's toggle's name: its `label`, else Clover's own. */
const nameOf = (layout: LayoutDef, id: string) =>
  panesOf(layout.row).find((pane) => pane.id === id)?.label ??
  "More information";

const splitWith = (state: PageState, id: string) =>
  state.splits.find((split) => split.panes.some((pane) => pane.id === id));

/** What every state must hold: the page's width, and each Split's row. */
function always(state: PageState): string[] {
  const out: string[] = [];
  if (state.past > 0) out.push(`the page scrolls sideways by ${state.past}px`);
  if (state.wide.length)
    out.push(`past the page's edges: ${state.wide.join(", ")}`);
  if (!state.splits.length) out.push("no Split in the page");
  for (const split of state.splits) {
    if (split.width < 1 || split.height < 1) out.push("a Split with no size");
    const row = split.panes.filter((pane) => !pane.hidden && !pane.over);
    const names = row.map((pane) => pane.id).join(", ");
    if (!row.length) {
      out.push("a Split with no pane left in its row");
      continue;
    }
    for (const pane of row) {
      if (pane.width < 96)
        out.push(`${pane.id} is ${Math.round(pane.width)}px wide in the row`);
      if (pane.height < 24) out.push(`${pane.id} has no height`);
      if (pane.left < split.left - 1 || pane.right > split.right + 1)
        out.push(`${pane.id} reaches past its Split`);
    }
    if (row.some((pane) => Math.abs(pane.top - row[0].top) > 1))
      out.push(`stacked: ${names}`);
    for (let index = 1; index < row.length; index++) {
      const [before, after] = [row[index - 1], row[index]];
      const apart = split.rtl
        ? before.left - after.right
        : after.left - before.right;
      if (apart < -1) out.push(`${before.id} and ${after.id} overlap`);
    }
  }
  return out;
}

/**
 * What a layout must hold at a width with nothing open over it. `hides`: the panes the
 * page keeps hidden beside the others now.
 */
function atRest(
  state: PageState,
  layout: LayoutDef,
  width: number,
  hides = panesOf(layout.row)
    .filter((pane) => pane.hidden)
    .map((pane) => pane.id),
): string[] {
  const out = always(state);
  const lies = layout.lies[width];
  const over = state.splits.flatMap((split) =>
    split.panes.filter((pane) => pane.over).map((pane) => pane.id),
  );
  if ([...over].sort().join() !== [...lies.over].sort().join())
    out.push(`over the others: ${over.join(", ") || "none"}`);
  const tight = state.splits.some((split) => split.tight);
  if (tight !== Boolean(lies.tight))
    out.push(tight ? "the row is shared" : "the row is not shared");

  const toggles = state.splits.flatMap((split) => split.toggles);
  for (const split of state.splits) {
    if (split.washes) out.push("a wash with nothing open");
    if (split.float === "over") out.push("a Split still held under a pane");
    for (const pane of split.panes) {
      const mine = toggles.filter(
        (toggle) => toggle.pane === pane.id && toggle.shown,
      );
      if (pane.inert) out.push(`${pane.id} is out of reach`);
      if (pane.over) {
        if (!pane.hidden) out.push(`${pane.id} is in sight while shut`);
        if (mine.length !== 1) {
          out.push(`${pane.id} has ${mine.length} toggles in sight`);
          continue;
        }
        const [toggle] = mine;
        const said = (problem: string) =>
          out.push(`${pane.id}'s toggle ${problem}`);
        if (toggle.width < 24 || toggle.height < 24)
          said(`is ${toggle.width} by ${toggle.height}px`);
        if (toggle.left < 0 || toggle.right > width + 0.5 || toggle.top < 0)
          said("is off the page");
        if (toggle.inert) said("is out of reach");
        if (!toggle.reachable) said("lies under something");
        if (toggle.expanded) said("says its pane is open");
        if (toggle.where !== whereOf(layout, pane.id))
          said(`is drawn in the ${toggle.where}`);
        if (toggle.name !== nameOf(layout, pane.id))
          said(`is named "${toggle.name}"`);
      } else {
        // Beside the others only the page's own toggle is there for it.
        const own = pageToggles(layout, pane.id) ? 1 : 0;
        if (mine.length !== own)
          out.push(`${pane.id}, beside the others, has ${mine.length} toggles`);
        if (pane.hidden !== hides.includes(pane.id))
          out.push(`${pane.id} is ${pane.hidden ? "hidden" : "shown"}`);
      }
    }
    // A bar shows between two panes in the row, where it has something to move.
    const inRow = (id: string | null) =>
      split.panes.some((pane) => pane.id === id && !pane.hidden && !pane.over);
    for (const handle of split.handles) {
      const wanted =
        inRow(handle.before) &&
        inRow(handle.after) &&
        !split.tight &&
        !layout.still;
      if (handle.shown !== wanted)
        out.push(
          `the bar between ${handle.before} and ${handle.after} is ${handle.shown ? "shown" : "not shown"}`,
        );
      if (handle.focusable !== wanted)
        out.push(
          `the bar between ${handle.before} and ${handle.after} ${handle.focusable ? "takes" : "takes no"} focus`,
        );
    }
  }
  const shown = toggles.filter((toggle) => toggle.shown);
  for (const [index, a] of shown.entries())
    for (const b of shown.slice(index + 1))
      if (
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5
      )
        out.push(`the toggles of ${a.pane} and ${b.pane} overlap`);
  return out;
}

/** What a layout must hold while the pane `id` is open over the others. */
function whileOpen(state: PageState, layout: LayoutDef, id: string): string[] {
  const out = always(state);
  const split = splitWith(state, id);
  const pane = split?.panes.find((each) => each.id === id);
  if (!split || !pane) return [...out, `no pane ${id}`];
  if (!pane.over) out.push(`${id} is not over the others`);
  if (pane.hidden || !pane.open) out.push(`${id} is not open`);
  if (pane.inert) out.push(`${id} is out of reach`);
  if (pane.left < split.left - 1 || pane.right > split.right + 1)
    out.push(`${id} reaches past its Split`);
  if (pane.width < 160) out.push(`${id} is ${Math.round(pane.width)}px wide`);
  if (split.width - pane.width < 40)
    out.push(`${id} leaves nothing of what it covers in sight`);
  const side = sideOf(layout, id);
  if (pane.side !== side) out.push(`${id} is at the ${pane.side}`);
  // The start is the left, the right in a page that reads right to left.
  const atLeft = (side === "start") !== split.rtl;
  if (
    Math.abs(atLeft ? pane.left - split.left : split.right - pane.right) > 1.5
  )
    out.push(`${id} is not on its edge`);
  if (pane.closers !== 1) out.push(`${id} has ${pane.closers} close buttons`);
  if (split.washes !== 1) out.push(`${split.washes} washes`);
  if (split.float !== "over") out.push("its Split is not held under it");
  for (const other of split.panes)
    if (other !== pane && !other.hidden && !other.inert)
      out.push(`${other.id} is in reach under ${id}`);
  for (const handle of split.handles)
    if (handle.focusable && !handle.inert)
      out.push(
        `the bar between ${handle.before} and ${handle.after} is in reach`,
      );
  if (state.focus.pane !== id)
    out.push(
      `focus is on a ${state.focus.tag}${state.focus.pane ? ` in ${state.focus.pane}` : ""}`,
    );
  for (const toggle of split.toggles.filter((each) => each.pane === id))
    if (!toggle.expanded) out.push(`${id}'s toggle says it is shut`);
  return out;
}

const WAIT = { timeout: 15_000 };

/** The layout lies as it should at `width`, nothing open. */
const rests = (
  page: Page,
  layout: LayoutDef,
  width: number,
  hides?: string[],
  what = `${layout.key} at ${width}px`,
) =>
  expect
    .poll(async () => atRest(await readSplits(page), layout, width, hides), {
      ...WAIT,
      message: what,
    })
    .toEqual([]);

const opens = (page: Page, layout: LayoutDef, id: string, what: string) =>
  expect
    .poll(async () => whileOpen(await readSplits(page), layout, id), {
      ...WAIT,
      message: what,
    })
    .toEqual([]);

/** The one toggle in sight for a pane. */
const toggleOf = (page: Page, id: string) =>
  page.locator(`button[aria-controls~="${id}"]:visible`);

/** Focus is on a pane's toggle, the pane put away. */
const handedBack = (page: Page, id: string, what: string) =>
  expect
    .poll(async () => (await readSplits(page)).focus.toggle, {
      ...WAIT,
      message: `${what}: focus back on ${id}'s toggle`,
    })
    .toBe(id);

/** A press on the wash beside a pane open over the others. */
async function pressWash(page: Page, id: string) {
  const split = splitWith(await readSplits(page), id)!;
  const pane = split.panes.find((each) => each.id === id)!;
  const before = pane.left - split.left;
  const after = split.right - pane.right;
  await page.mouse.click(
    before > after ? split.left + before / 2 : pane.right + after / 2,
    split.top + split.height / 2,
  );
}

async function axe(page: Page) {
  if (!(await page.evaluate(() => "axe" in window)))
    await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    // Text fades in as it first shows: its color is read once it has, not partway.
    const fading = () =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.playState === "running" &&
            animation.effect?.getComputedTiming().endTime !== Infinity,
        );
    while (fading().length)
      await Promise.allSettled(fading().map((animation) => animation.finished));
    const result = await (window as any).axe.run(document, {
      resultTypes: ["violations"],
    });
    return result.violations
      .filter((v: any) => v.impact === "serious" || v.impact === "critical")
      .map((v: any) => ({
        id: v.id,
        nodes: v.nodes.map((n: any) => n.target.join(" ")).slice(0, 5),
      }));
  });
}

for (const flavor of FLAVORS) {
  test.describe(`${flavor === "react" ? "Split" : "<clover-split>"}`, () => {
    test.beforeEach(({}, info) => {
      // The elements are one build, whichever React the harness has.
      test.skip(
        flavor === "elements" && info.project.name === "react19",
        "the elements, checked once",
      );
    });

    for (const layout of SPLIT_LAYOUTS) {
      test(`${layout.title}: holds at every width, and each pane it floats opens and goes`, async ({
        page,
      }) => {
        test.slow();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        await openLayout(page, flavor, layout, WIDTHS[0]);
        /*
         * The panes the page keeps hidden beside the others: those it starts hidden,
         * then as its own toggle leaves them. Over the others too: a pane with a toggle
         * of the page's, put away there, is hidden beside them, as a template's panel is.
         */
        const hides = new Set(
          panesOf(layout.row)
            .filter((pane) => pane.hidden)
            .map((pane) => pane.id),
        );
        const resting = (width: number, what?: string) =>
          rests(page, layout, width, [...hides], what);

        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 720 });
          await resting(width);
          if (width === WIDTHS[0]) expect(await axe(page)).toEqual([]);

          for (const id of layout.lies[width].over) {
            const what = `${layout.key} at ${width}px, ${id}`;
            const toggle = toggleOf(page, id);
            const own = pageToggles(layout, id);
            if (own) hides.add(id);

            // By the keyboard, and away by Escape.
            await toggle.focus();
            await page.keyboard.press("Enter");
            await opens(page, layout, id, `${what}, opened by Enter`);
            if (width === WIDTHS[0]) expect(await axe(page)).toEqual([]);
            /*
             * One Escape closes one thing (`DESIGN.md` §0): where focus is on the pane's
             * close button, its name in sight, the first puts the name away (WCAG
             * 1.4.13) and the pane stays; the next puts the pane away.
             */
            const named = await page.evaluate(() => {
              const control = document.activeElement;
              const tip = control?.querySelector(":scope > .clover-tip");
              return Boolean(
                tip &&
                  (control!.matches(":focus-visible") ||
                    getComputedStyle(tip).visibility !== "hidden"),
              );
            });
            await page.keyboard.press("Escape");
            if (named) {
              await opens(
                page,
                layout,
                id,
                `${what}, its close button's name away`,
              );
              await page.keyboard.press("Escape");
            }
            await handedBack(page, id, `${what}, after Escape`);
            await resting(width, `${what}, after Escape`);
            // Once is enough past the narrowest width: its other ways out are the same.
            if (width !== WIDTHS[0]) continue;

            // By a press, and away by its close button.
            await toggle.click();
            await opens(page, layout, id, `${what}, opened by a press`);
            await page
              .locator(`#${id} button.clover-panel-close:visible`)
              .click();
            await handedBack(page, id, `${what}, after its close button`);
            await resting(width, `${what}, closed`);

            // Away by a press on the wash beside it.
            await toggle.click();
            await opens(page, layout, id, `${what}, opened again`);
            await pressWash(page, id);
            await handedBack(page, id, `${what}, after a press on the wash`);
            await resting(width, `${what}, washed`);

            // And by its toggle, where the page keeps one in reach beside it.
            if (whereOf(layout, id) !== "page") continue;
            await toggle.click();
            await opens(page, layout, id, `${what}, opened once more`);
            await toggle.click();
            await resting(width, `${what}, toggled`);
          }
        }

        // Narrowed again, each pane floats as it did, shut.
        for (const width of [...WIDTHS].reverse().slice(1)) {
          await page.setViewportSize({ width, height: 720 });
          await resting(width, `${layout.key}, back at ${width}px`);
        }
        expect(errors).toEqual([]);
      });
    }

    /*
     * A pane open over the others as the Split widens goes back beside them, the rest in
     * reach again, and focus stays with it (a phone turned on its side), though its close
     * button, which had it, is gone; narrowed under it again, it is shut, and focus in it
     * goes to its toggle, never left on what is hidden (WCAG 2.4.3, 2.4.11).
     */
    for (const key of ["end", "start", "no-body", "page-hidden", "nested"]) {
      const layout = layoutOf(key);
      const [narrow, , wide] = WIDTHS;
      const id = layout.lies[narrow].over[0];
      test(`${layout.title}: a pane open as the Split widens goes beside the others, and focus stays with it`, async ({
        page,
      }) => {
        await openLayout(page, flavor, layout, narrow);
        await rests(page, layout, narrow);
        await toggleOf(page, id).click();
        await opens(page, layout, id, "opened");

        await page.setViewportSize({ width: wide, height: 720 });
        // Opened, a pane the page had hidden shows beside the others too.
        await rests(page, layout, wide, []);
        // In the pane still; or, its close button gone, on the page's own toggle for it.
        await expect
          .poll(async () => {
            const { focus } = await readSplits(page);
            return focus.pane === id || focus.toggle === id;
          }, WAIT)
          .toBe(true);

        await page.setViewportSize({ width: narrow, height: 720 });
        await rests(page, layout, narrow, []);
        await handedBack(page, id, "narrowed under it");
      });
    }

    test("A toggle of the page’s: beside the Body it hides and shows the pane, and its bar goes with it", async ({
      page,
    }) => {
      const layout = layoutOf("page-toggle");
      const wide = WIDTHS[2];
      await openLayout(page, flavor, layout, wide);
      await rests(page, layout, wide);
      const toggle = toggleOf(page, "info");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");

      await toggle.click();
      await rests(page, layout, wide, ["info"], "hidden by the page's toggle");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      // The Body has the whole row.
      const split = (await readSplits(page)).splits[0];
      const body = split.panes.find((pane) => pane.id === "body")!;
      expect(body.width).toBeCloseTo(split.width, 0);

      await toggle.click();
      await rests(page, layout, wide, [], "shown again");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
    });

    test("A toggle of the page’s: put away over the Body, the pane is hidden beside it too, until its toggle shows it", async ({
      page,
    }) => {
      const layout = layoutOf("page-toggle");
      const [narrow, , wide] = WIDTHS;
      await openLayout(page, flavor, layout, narrow);
      await rests(page, layout, narrow);
      const toggle = toggleOf(page, "info");
      await toggle.click();
      await opens(page, layout, "info", "opened");
      await page.keyboard.press("Escape");
      await rests(page, layout, narrow, undefined, "put away by Escape");

      await page.setViewportSize({ width: wide, height: 720 });
      await rests(page, layout, wide, ["info"], "hidden beside the Body");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await toggle.click();
      await rests(page, layout, wide, [], "shown by its toggle");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
    });

    test("Hidden by the page: its own button shows the pane beside the others, and hides it", async ({
      page,
    }) => {
      const layout = layoutOf("page-hidden");
      const wide = WIDTHS[2];
      await openLayout(page, flavor, layout, wide);
      await rests(page, layout, wide);
      const toggle = toggleOf(page, "notes");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");

      await toggle.click();
      await rests(page, layout, wide, [], "shown by the page's button");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");

      await toggle.click();
      await rests(page, layout, wide, ["notes"], "hidden again");
    });

    /*
     * A pane with a close button of its own keeps it in a bar along its top, over what
     * scrolls under it: the first item's ring shows whole under the bar at rest, and an
     * item focus moves to scrolls into view below it, never under it (WCAG 2.4.11).
     */
    test("Always floats, from the start: its close button’s bar covers neither the first item’s ring nor the item focused", async ({
      page,
    }) => {
      const layout = layoutOf("always-start");
      const narrow = WIDTHS[0];
      await openLayout(page, flavor, layout, narrow);
      await rests(page, layout, narrow);
      // A short Split, so the book's pages, three items as it pairs them, scroll under the bar.
      await page.evaluate(() => {
        document.querySelector<HTMLElement>(".split-box")!.style.height =
          "9rem";
      });
      await toggleOf(page, "pages").click();
      await opens(page, layout, "pages", "opened");
      const chosen = page.locator(
        '#pages [role="option"][aria-selected="true"]',
      );
      await expect(chosen).toBeVisible();
      // How far below the bar an item's ring is (1px clear of its pictures, 3px wide).
      const below = (which: "first" | "focused") =>
        page.evaluate((which) => {
          const pane = document.getElementById("pages")!;
          const bar = pane
            .querySelector(".clover-split-close")!
            .getBoundingClientRect().bottom;
          const item =
            which === "first"
              ? pane.querySelector('[role="option"]')!
              : document.activeElement!;
          const pictures = item.querySelector(".clover-items-pictures") ?? item;
          return {
            gap: pictures.getBoundingClientRect().top - 4 - bar,
            scrolled: pane.scrollTop,
            inside: pane.contains(item),
          };
        }, which);
      expect((await below("first")).gap).toBeGreaterThanOrEqual(0);
      expect(
        await page.evaluate(() => {
          const pane = document.getElementById("pages")!;
          return pane.scrollHeight - pane.clientHeight;
        }),
      ).toBeGreaterThan(0);

      await chosen.focus();
      await page.keyboard.press("End");
      await expect
        .poll(async () => (await below("focused")).scrolled)
        .toBeGreaterThan(0);
      let underBar = 0;
      for (let press = 0; press < 4; press += 1) {
        await page.keyboard.press("ArrowUp");
        // It comes to rest clear of the bar: a browser's own scroll may come a frame later.
        await expect
          .poll(async () => (await below("focused")).gap, {
            message: `after ${press + 1} presses`,
          })
          .toBeGreaterThanOrEqual(-0.5);
        const { scrolled, inside } = await below("focused");
        expect(inside).toBe(true);
        if (scrolled > 0) underBar += 1;
      }
      // It scrolled while focus moved up, so the pane, not the list's own start, held it clear.
      expect(underBar).toBeGreaterThan(0);
    });

    test("Panel at the end: its bar is a separator that the arrow keys move, within the pane’s limits", async ({
      page,
    }) => {
      const layout = layoutOf("end");
      const wide = WIDTHS[2];
      await openLayout(page, flavor, layout, wide);
      await rests(page, layout, wide);
      const bar = page.getByRole("separator", { name: "Resize panels" });
      await expect(bar).toHaveAttribute("aria-valuenow", /\d+/);
      const widthOf = async () =>
        (await readSplits(page)).splits[0].panes.find(
          (pane) => pane.id === "panel",
        )!.width;
      const own = await widthOf();
      expect(own).toBeCloseTo(384, 0);

      await bar.focus();
      await page.keyboard.press("ArrowLeft");
      await expect.poll(widthOf).toBeGreaterThan(own);
      // Its narrowest is the pane's `min`; its widest leaves the Body its own.
      await page.keyboard.press("Home");
      await expect.poll(widthOf).toBeCloseTo(224, 0);
      await page.keyboard.press("End");
      await expect.poll(widthOf).toBeCloseTo(wide - 3 - 256, 0);
      await rests(page, layout, wide, undefined, "after the keys");
    });

    /*
     * A finger's drag back off the way it came puts an open pane away, as a template's
     * panel goes: toward the end, and toward the start for a pane from there, the right
     * in a page that reads right to left.
     */
    for (const [key, id, toward] of [
      ["end", "panel", 1],
      ["start", "panel", -1],
      ["rtl", "pages", 1],
    ] as const) {
      test(`${layoutOf(key).title}: a finger’s drag back off its edge puts ${id} away`, async ({
        page,
      }) => {
        const layout = layoutOf(key);
        const narrow = WIDTHS[0];
        await openLayout(page, flavor, layout, narrow);
        await rests(page, layout, narrow);
        await toggleOf(page, id).click();
        await opens(page, layout, id, "opened");
        await page.evaluate(
          async ({ id, toward }) => {
            const pane = document.getElementById(id)!;
            const box = pane.getBoundingClientRect();
            const y = box.top + box.height / 2;
            const from = box.left + box.width / 2;
            /** Whether the event went unhandled: false once the drag takes it. */
            const fire = (type: string, x: number) =>
              pane.dispatchEvent(
                new PointerEvent(type, {
                  bubbles: true,
                  cancelable: true,
                  pointerId: 7,
                  pointerType: "touch",
                  isPrimary: true,
                  clientX: x,
                  clientY: y,
                }),
              );
            const frame = () =>
              new Promise((done) => requestAnimationFrame(done));
            // The drag's code loads as the pane opens, and a busy machine can take a
            // while: until it is there, nothing takes the move, so the finger presses
            // again. A fixed wait for it was missed now and then.
            const until = performance.now() + 10_000;
            for (;;) {
              fire("pointerdown", from);
              if (!fire("pointermove", from + toward * 20)) break;
              if (performance.now() > until)
                throw new Error(`${id}: the drag never took the finger`);
              await frame();
            }
            await frame();
            for (let step = 2; step <= 8; step++) {
              fire("pointermove", from + toward * step * 20);
              await frame();
            }
            fire("pointerup", from + toward * 160);
          },
          { id, toward },
        );
        await rests(page, layout, narrow, undefined, "dragged away");
      });
    }
  });
}
