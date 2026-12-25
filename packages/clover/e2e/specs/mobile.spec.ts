import { type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";

/*
 * A phone: WebKit at iPhone size, with touch (the `iphone` project). Playwright's WebKit
 * is the desktop engine, so iPhone-only behavior (full screen for a video alone, HLS
 * through the system player) is covered by unit tests; this covers layout and touch.
 */
test.beforeEach(({ isMobile }) => {
  test.skip(!isMobile, "phone only");
});

const region = (page: Page) =>
  page.evaluate(() => (window as any).__viewport?.region ?? null);

/** How much of the Canvas shows: zooming in shows less. */
const area = async (page: Page) => {
  const { w, h } = await region(page);
  return w * h;
};

/** Two touch pointers, moved apart (or together) across the middle of `element`. */
async function pinch(page: Page, selector: string, from: number, to: number) {
  await page.locator(selector).evaluate(
    (element, { from, to }) => {
      // Synthetic pointers are not active ones, so the browser refuses to capture them.
      Element.prototype.setPointerCapture = () => {};
      Element.prototype.releasePointerCapture = () => {};
      const box = element.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      const fire = (type: string, id: number, x: number) =>
        element.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: id,
            pointerType: "touch",
            isPrimary: id === 1,
            clientX: x,
            clientY: cy,
            button: 0,
            buttons: type === "pointerup" ? 0 : 1,
          }),
        );
      fire("pointerdown", 1, cx - from);
      fire("pointerdown", 2, cx + from);
      for (let step = 1; step <= 10; step++) {
        const half = from + ((to - from) * step) / 10;
        fire("pointermove", 1, cx - half);
        fire("pointermove", 2, cx + half);
      }
      fire("pointerup", 1, cx - to);
      fire("pointerup", 2, cx + to);
    },
    { from, to },
  );
}

test("the Viewer fits a phone: no sideways scroll, and the pager taps", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.goto("/?content=https://fixtures.test/0009-book-1.json");
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Simple Manifest - Book",
    }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Next" }).tap();
  await expect(page.locator(".clover-pager-position")).toHaveText(
    /Item 2 of 3/,
  );
});

test("a pinch zooms the Canvas in, and back out", async ({ page }) => {
  await serveIIIF(page);
  await page.goto(
    "/?scene=composed&content=https://fixtures.test/0009-book-1.json",
  );
  await expect(page.locator(".clover-canvas")).toHaveAttribute(
    "data-status",
    "ready",
  );
  await expect.poll(() => region(page)).not.toBeNull();
  const before = await area(page);

  await pinch(page, ".clover-canvas-viewport", 30, 120);
  await expect.poll(() => area(page)).toBeLessThan(before * 0.5);

  await pinch(page, ".clover-canvas-viewport", 120, 30);
  await expect.poll(() => area(page)).toBeGreaterThan(before * 0.8);
});

test("the transport's bar wraps onto two rows, every control in the Body", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.goto("/?content=https://fixtures.test/0026-toc-opera.json");
  const bar = page.locator(".clover-canvas-transport-bar");
  await expect(bar).toHaveCount(1);
  const layout = await bar.evaluate((el) => {
    const figure = el.closest(".clover-canvas")!.getBoundingClientRect();
    const shown = [...el.children].filter(
      (child) => getComputedStyle(child).display !== "none",
    ) as HTMLElement[];
    // Where the layout puts each piece, not its tuck while faded (`Canvas.css`).
    shown.forEach((child) => {
      child.style.transition = "none";
      child.style.transform = "none";
    });
    // A row's parts are centered on one line.
    const rows = new Set(
      shown.map((child) => {
        const b = child.getBoundingClientRect();
        return Math.round((b.top + b.bottom) / 2);
      }),
    );
    return {
      rows: rows.size,
      // The time and chapter over the buttons, and nothing outside the Body.
      inside: shown.every((child) => {
        const b = child.getBoundingClientRect();
        return b.left >= figure.left - 0.5 && b.right <= figure.right + 0.5;
      }),
    };
  });
  expect(layout.rows).toBe(2);
  expect(layout.inside).toBe(true);
});

/** Until the floating pane around `selector` has slid in and rests in the window. */
async function atRest(page: Page, selector: string) {
  const pane = page
    .locator(selector)
    .first()
    .locator("xpath=ancestor::*[contains(@class, 'clover-split-pane')][1]");
  await expect
    .poll(() =>
      pane.evaluate(
        (node) =>
          !node.getAnimations().length &&
          node.getBoundingClientRect().right <= innerWidth + 0.5,
      ),
    )
    .toBe(true);
}

/**
 * A finger's slow drag across `selector`, `dx` pixels from 40 in from its start edge (from
 * its end edge for a leftward drag), as real touches: through Chromium's own input, so the
 * browser's `touch-action` decides what the page is given, as it does under a finger. A
 * synthetic `PointerEvent` skips it, which let the browser's taking a slow drag go unseen.
 * Returns the farthest the floating pane around it moved meanwhile.
 */
async function slowFingerDrag(page: Page, selector: string, dx: number) {
  const element = page.locator(selector).first();
  const pane = element.locator(
    "xpath=ancestor::*[contains(@class, 'clover-split-pane')][1]",
  );
  const cdp = await page.context().newCDPSession(page);
  const moved = () =>
    pane.evaluate((node) =>
      Math.abs(
        parseFloat(node.style.transform.replace("translateX(", "")) || 0,
      ),
    );
  // About 175px a second, slow enough that a browser takes the gesture if it may.
  const STEPS = 20;
  let farthest = 0;
  let x = 0;
  let y = 0;
  const touch = (type: string, at = x) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: at, y }],
    });
  const at = (step: number) => x + (dx * step) / STEPS;
  /*
   * The pane slides in as it opens, and the drag's code loads then (`dragToClose.ts`): a
   * busy machine can take a while for either. So the finger waits for the pane to rest in
   * the window and presses where the box is then; if the pane does not follow its first
   * moves (nobody's yet), it lifts and presses again, then goes on.
   */
  const until = Date.now() + 10_000;
  for (;;) {
    await atRest(page, selector);
    const box = (await element.boundingBox())!;
    x = dx > 0 ? box.x + 40 : box.x + box.width - 40;
    y = box.y + Math.min(box.height / 2, 120);
    await touch("touchStart");
    for (let step = 1; step <= 4; step++) {
      await touch("touchMove", at(step));
      await page.waitForTimeout(40);
      farthest = Math.max(farthest, await moved());
    }
    if (farthest > 0) break;
    await touch("touchEnd");
    if (Date.now() > until) {
      await cdp.detach();
      return 0;
    }
    await page.waitForTimeout(100);
  }
  for (let step = 5; step <= STEPS; step++) {
    await touch("touchMove", at(step));
    await page.waitForTimeout(40);
    farthest = Math.max(farthest, await moved());
  }
  await touch("touchEnd");
  await cdp.detach();
  return farthest;
}

/*
 * A pane floating over the page goes back off its edge under a finger at any speed, from
 * anywhere in it, a box that scrolls inside it too: the browser reads `touch-action` only
 * as far up as the nearest box that scrolls, so each such box says `pan-y` itself, as the
 * pane does. Without it, a slow drag in the Panel's open section was the browser's, which
 * let it go midway, and the Panel sprang back (4.14.6 to 4.14.8). Chromium only, whose
 * input can be driven as a finger's.
 */
test.describe("a finger's slow drag in a box that scrolls in a floating pane", () => {
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== "chromium", "real touches need Chromium's input");
  });

  test("puts the Panel away from its open section, which still scrolls", async ({
    page,
  }) => {
    await serveIIIF(page);
    // The docs' `paged` catalog, whose About runs on past the box.
    await page.goto(
      "/?content=https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json",
    );
    const toggle = page.getByRole("button", { name: "More information" });
    await toggle.tap();
    const panel = page.getByRole("complementary", {
      name: "Information panel",
    });
    await expect(panel).toBeVisible();
    const selector = ".clover-panel .clover-sections-panel";
    const box = page.locator(selector).first();
    await expect(box).toHaveCSS("touch-action", "pan-y");
    await expect
      .poll(() => box.evaluate((node) => node.scrollHeight - node.clientHeight))
      .toBeGreaterThan(200);

    // Up and down, a finger scrolls the box.
    await atRest(page, selector);
    const rect = (await box.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const point = (y: number) => [{ x: rect.x + rect.width / 2, y }];
    const y0 = rect.y + rect.height * 0.75;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: point(y0),
    });
    for (let step = 1; step <= 10; step++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: point(y0 - step * 10),
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await cdp.detach();
    const top = () => box.evaluate((node) => node.scrollTop);
    await expect.poll(top).toBeGreaterThan(0);
    // At rest before the next finger: one on a box still flinging only stops it.
    let last = -1;
    await expect
      .poll(async () => {
        const now = await top();
        const still = now === last;
        last = now;
        return still;
      })
      .toBe(true);

    // Sideways, slowly, it is the Panel's.
    expect(await slowFingerDrag(page, selector, 200)).toBeGreaterThan(100);
    await expect(panel).toBeHidden();
    await expect(toggle).toBeFocused();
  });

  test("puts the Panel away from a Transcript's list", async ({ page }) => {
    await serveIIIF(page);
    await page.goto(
      "/?content=https://clover.iiif.library.northwestern.edu/mocks/transcripts/manifest.json",
    );
    await page.getByRole("button", { name: "More information" }).tap();
    await page.getByRole("button", { name: "Transcript" }).tap();
    const list = ".clover-transcript[data-sticky] > .clover-transcript-scroll";
    await expect(page.locator(list).first()).toBeVisible();
    expect(await slowFingerDrag(page, list, 200)).toBeGreaterThan(100);
    await expect(
      page.getByRole("complementary", { name: "Information panel" }),
    ).toBeHidden();
  });
});
