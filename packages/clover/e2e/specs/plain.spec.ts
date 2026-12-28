import { type Page, expect, test } from "@playwright/test";

import { RINGED, edge } from "./edge";
import { serveIIIF } from "./fixtures";
import { wordsShow } from "./pdfs";

/*
 * The plain-layout promise: with no stylesheet at all, every part still lays out
 * usably — reading order, a Body with height, icons at their own size, nothing hidden
 * that should show or shown that should hide.
 */
test("without the stylesheet, the Viewer still lays out usably", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.goto("/?css=0&content=https://fixtures.test/0009-book-1.json");
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Simple Manifest - Book",
    }),
  ).toBeVisible();
  expect(await page.locator("style[data-vite-dev-id]").count()).toBe(0);

  const box = await page.locator(".clover-body").boundingBox();
  expect(box!.height).toBeGreaterThan(200);

  // No icon fills its container: each SVG keeps the size its attributes give it.
  const icons = await page.locator("button svg").evaluateAll((svgs) =>
    svgs.map((svg) => {
      const button = svg.closest("button")!;
      return {
        button:
          button.getAttribute("aria-label") ||
          button.textContent?.trim() ||
          button.className,
        width: Math.round(svg.getBoundingClientRect().width),
      };
    }),
  );
  expect(icons.length).toBeGreaterThan(3);
  expect(icons.filter((icon) => icon.width > 48)).toEqual([]);

  // Closed things stay closed; the pager and items are there to use.
  await expect(page.locator(".clover-download-panel")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Next" })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".clover-pager-position")).toHaveText(
    /Item 2 of 3/,
  );
});

/** How much of the Canvas shows, from the composed scene's viewport channel. */
const area = async (page: Page) => {
  const region = await page.evaluate(
    () => (window as any).__viewport?.region ?? null,
  );
  return region ? region.w * region.h : null;
};

test("without the stylesheet, the Canvas's controls sit over the picture and take their presses (WCAG 2.5.8)", async ({
  page,
  isMobile,
}) => {
  await serveIIIF(page);
  await page.goto(
    "/?css=0&scene=composed&content=https://fixtures.test/0009-book-1.json",
  );
  await expect(page.locator(".clover-canvas")).toHaveAttribute(
    "data-status",
    "ready",
  );
  await expect.poll(() => area(page)).not.toBeNull();
  // On a phone the view's controls wait behind More (4.1.0), once their row has been measured:
  // pressed, as a pointer would.
  if (isMobile)
    await page.getByRole("button", { name: "Expand viewer controls" }).click();

  // What a pointer reaches at each control's center is the control, not the picture.
  const missed = await page
    .locator(".clover-canvas-controls button")
    .evaluateAll((buttons) =>
      buttons
        .filter((button) => {
          const box = button.getBoundingClientRect();
          const hit = document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height / 2,
          );
          return !button.contains(hit);
        })
        .map((button) => button.getAttribute("aria-label")),
    );
  expect(missed).toEqual([]);

  const before = (await area(page))!;
  await page.getByRole("button", { name: "Zoom in" }).click();
  // Less of the Canvas shows (clipped to the Canvas, so not a quarter as much).
  await expect.poll(() => area(page)).toBeLessThan(before * 0.9);
});

/*
 * A PDF's words lie over their glyphs for a screen reader and a selection, and are never
 * seen: with no stylesheet of a page's either, nor the ring they would hide.
 */
for (const css of ["0", "base"])
  test(`${css === "0" ? "without the stylesheet" : "with base.css alone"}, a PDF's words leave no mark over its pages, and its focus shows (WCAG 2.4.7)`, async ({
    page,
    isMobile,
  }) => {
    await serveIIIF(page);
    await page.goto(
      `/?css=${css}&scene=pdf&content=https://fixtures.test/views/tagged.json`,
    );
    const view = page.locator(".clover-pdf > .clover-canvas-viewport");
    const sides = ["top", "right", "bottom", "left"] as const;
    // Its pages in, which come over a ring of the view's own.
    await expect(page.locator(".clover-pdf-text")).toHaveCount(3);
    // Without Clover's own, it is the browser's, around the view.
    const around = (side: (typeof sides)[number]) =>
      edge(page, view, { side, out: 6, pixels: 6 });
    const unfocused: Record<string, string> = {};
    for (const side of sides) unfocused[side] = await around(side);
    await view.focus();
    await page.keyboard.press("End");
    if (!isMobile)
      for (const side of sides)
        if (css === "0")
          await expect.poll(() => around(side)).not.toBe(unfocused[side]);
        else
          await expect.poll(() => edge(page, view, { side })).toMatch(RINGED);
    // Its place, said over the pages, before they are looked at.
    const place = page.locator(".clover-pdf-place > :first-child");
    await expect(place).toHaveText("3 / 3");
    await page.keyboard.press("Home");
    await expect(place).toHaveText("1 / 3");
    // Its seek bar goes through them too, over the foot of the view.
    const seek = page.getByRole("slider", { name: "Page", exact: true });
    await seek.focus();
    await page.keyboard.press("End");
    await expect(place).toHaveText("3 / 3");
    const [bar, box] = [
      (await seek.boundingBox())!,
      (await view.boundingBox())!,
    ];
    expect(bar.height).toBeGreaterThanOrEqual(24);
    expect(bar.width).toBeGreaterThan(100);
    expect(bar.y).toBeGreaterThan(box.y + box.height / 2);
    expect(bar.y + bar.height).toBeLessThanOrEqual(box.y + box.height + 6);
    await page.keyboard.press("Home");
    await expect(place).toHaveText("1 / 3");
    // A ring of the browser's own may lie partly under what is hidden to look.
    await seek.blur();
    expect(await wordsShow(page)).toBe(false);
  });

/*
 * What cuts off its own edge cuts off the browser's focus ring there, in Firefox and Safari
 * all of it: without Clover's stylesheets, whose ring lies inside, a view and a strip's items
 * keep clear of the edge by the ring's room, and by none with any of them.
 */
for (const [what, scene, stop, edges] of [
  [
    "Canvas",
    "canvas&content=https://fixtures.test/0009-book-1.json",
    ".clover-canvas-viewport",
    ".clover-canvas",
  ],
  [
    "Canvas with a video",
    "canvas&content=https://fixtures.test/0003-mvm-video.json",
    ".clover-canvas-viewport",
    ".clover-canvas",
  ],
  [
    "Timeline",
    "timeline&content=https://fixtures.test/0014-accompanyingcanvas.json",
    ".clover-canvas-viewport",
    ".clover-canvas",
  ],
  [
    "Scene",
    "scene&content=https://fixtures.test/0608-mvm-3d-v4.json",
    ".clover-canvas-viewport",
    ".clover-canvas",
  ],
  [
    "strip of items",
    "items&perView=3&content=https://fixtures.test/0009-book-1.json",
    "[role=option]",
    ".clover-items-viewport",
  ],
] as const)
  test(`without the stylesheet, a ${what} keeps its focus ring clear of the edge that would cut it off, and fills that edge with one (WCAG 2.4.7)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "keys");
    await serveIIIF(page);
    const open = async (css: string) => {
      await page.goto(`/?css=${css}&scene=${scene}`);
      await expect(page.locator(stop).first()).toBeVisible();
      await expect(
        page.locator('.clover-canvas[data-status="loading"]'),
      ).toHaveCount(0);
      return page.locator(stop).first();
    };
    const stopAt = await open("0");
    // Its controls are first in the page without the stylesheet, over its top.
    for (const side of ["right", "bottom", "left"] as const) {
      const around = () => edge(page, stopAt, { side, out: 6, pixels: 6 });
      await stopAt.focus();
      await page.keyboard.press("Shift");
      const focused = await around();
      await stopAt.blur();
      await expect.poll(around).not.toBe(focused);
    }
    for (const css of ["1", "base"]) {
      await open(css);
      const room = await page.evaluate(
        ([stop, edges]) => {
          const at = document.querySelector<HTMLElement>(edges)!;
          const view = at.querySelector<HTMLElement>(stop)!;
          const box = view.matches("[role=option]")
            ? view.parentElement!
            : view;
          return [getComputedStyle(box).inset, getComputedStyle(box).padding];
        },
        [stop, edges] as const,
      );
      expect(room).toEqual(
        what === "strip of items" ? ["auto", "0px"] : ["0px", room[1]],
      );
    }
  });
