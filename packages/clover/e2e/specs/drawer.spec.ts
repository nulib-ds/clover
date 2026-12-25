import { type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * A pane put away beside the page slides out, kept in the layout and `inert` as it goes
 * (`shutting.ts`). Narrowed meanwhile, the layout floats it over the page: it is out of
 * sight at once, and opened there it takes focus, as an overlay should (WCAG 2.4.3).
 * Still `inert`, it could not: focus went back to its toggle, or was lost to the page.
 *
 * Every pane that floats: the templates' own, and one a Split floats itself, in React and
 * as elements. The slide is held where it starts, so it is under way however slow the
 * machine is.
 */
const PAGES = "https://fixtures.test/generated/12.json";
const BOOK = "https://fixtures.test/0009-book-1.json";

const PANES = [
  {
    name: "Document's thumbnails",
    template: "document",
    content: PAGES,
    pane: ".clover-template-document-sidebar",
  },
  {
    name: "Document's aside",
    template: "document",
    content: PAGES,
    pane: ".clover-template-document-aside",
    // A button for each section: About's, which opens it.
    toggle: ".clover-template-document-toolbar button[data-section='about']",
    // Focus goes to its close button, whose Tip the first Escape hides.
    tip: true,
  },
  {
    name: "Default's panel",
    content: BOOK,
    pane: ".clover-template-default-panes > .clover-template-panel",
  },
  {
    name: "the Gallery's lightbox's panel",
    template: "gallery",
    content: BOOK,
    pane: ".clover-template-lightbox .clover-template-panel",
  },
  { name: "a Split's own pane", content: BOOK, pane: "#info" },
];

/** The pane's toggle: the first button that names it, or its own (`toggle`). */
const toggleOf = async (page: Page, { pane, toggle }: (typeof PANES)[number]) =>
  page
    .locator(
      toggle ??
        `button[aria-controls~="${await page.locator(pane).getAttribute("id")}"]`,
    )
    .first();

/** The slides of a Split's panes, held where they start from now on, or let go. */
const hold = (page: Page, held: boolean) =>
  page.evaluate((now) => {
    (window as unknown as { __held: boolean }).__held = now;
  }, held);

async function open(
  page: Page,
  flavor: string,
  { template, content, pane }: (typeof PANES)[number],
) {
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...how) {
      const motion = animate.apply(this, how);
      const { __held } = window as unknown as { __held?: boolean };
      if (__held && this.closest(".clover-split-pane")) motion.pause();
      return motion;
    };
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await serveIIIF(page);
  if (pane === "#info") {
    const query = `layout=page-toggle&content=${content}`;
    await page.goto(
      flavor === "react"
        ? `/?scene=split&${query}`
        : `${ELEMENTS_URL}/split.html?${query}`,
    );
  } else if (flavor === "react")
    await page.goto(`/?scene=${template ?? "viewer"}&content=${content}`);
  else {
    await page.addInitScript(
      (html) =>
        addEventListener("DOMContentLoaded", () => {
          document.querySelector("main")!.innerHTML = html;
        }),
      `<clover-viewer template="${template ?? "default"}" iiif-content="${content}"></clover-viewer>`,
    );
    await page.goto(ELEMENTS_URL);
  }
  if (template === "gallery") await page.getByRole("option").first().click();
  // Its toggles move as the resource comes, focus on one going with it.
  await expect(page.locator("figure.clover-canvas").first()).toHaveAttribute(
    "data-status",
    "ready",
  );
}

for (const flavor of ["react", "elements"])
  for (const each of PANES)
    test(`${each.name}, put away and opened again as the layout narrows, takes focus over the page (${flavor})`, async ({
      page,
    }) => {
      await open(page, flavor, each);
      const pane = page.locator(each.pane);
      await expect(pane).toBeAttached();
      const toggle = await toggleOf(page, each);
      const press = async (expanded: boolean) => {
        await page.keyboard.press("Enter");
        await expect(toggle).toHaveAttribute("aria-expanded", `${expanded}`);
      };

      // Beside the page, put away: until its slide's code has come, it goes at once.
      await hold(page, true);
      await expect(async () => {
        await toggle.focus();
        if ((await toggle.getAttribute("aria-expanded")) === "false")
          await press(true);
        await expect(toggle).toBeFocused();
        await press(false);
        await expect(pane).toHaveAttribute("data-split-leaving", "", {
          timeout: 500,
        });
      }).toPass();
      await expect(toggle).toBeFocused();
      await hold(page, false);

      // Narrowed as it goes, it is out of sight at once, its toggle kept in hand.
      await page.setViewportSize({ width: 375, height: 700 });
      await expect(pane).toHaveAttribute("data-float", "over");
      await expect(pane).toBeHidden();
      await expect(toggle).toBeFocused();

      // Opened over the page, it has focus, and keeps it: half a second is as long as
      // focus is followed to a toggle that has moved.
      await press(true);
      await expect(pane.locator(":focus")).toHaveCount(1);
      await page.waitForTimeout(600);
      await expect(pane.locator(":focus")).toHaveCount(1);

      await page.keyboard.press("Escape");
      if (each.tip) await page.keyboard.press("Escape");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toBeFocused();
    });

/*
 * As the view narrows, its controls fold into a tray whose code loads only then
 * (`RowFits.tsx`). Where focus was on one of them, the panel's toggle among them, it is
 * handed on once the code has come, but only where it was lost by then: moved on
 * meanwhile, to an item under the view or into a panel opened over it, it stays there
 * (WCAG 2.4.3). A panel's own controls are `inert` a frame after it takes focus, too soon
 * to meet here, so this one moves to an item.
 */
for (const flavor of ["react", "elements"])
  test(`focus moved on as the view's controls fold away stays where it went (${flavor})`, async ({
    page,
  }) => {
    let arrive = () => undefined as void;
    const held = new Promise<void>((done) => (arrive = done));
    await page.route(/Canvas\/ImageControls\.tsx/, async (route) => {
      await held;
      await route.continue();
    });
    const panel = PANES.find(({ name }) => name === "Default's panel")!;
    await open(page, flavor, panel);
    const toggle = await toggleOf(page, panel);
    // Put away beside the view, its toggle is among the view's controls.
    await toggle.focus();
    if ((await toggle.getAttribute("aria-expanded")) === "true")
      await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();

    const asked = page.waitForRequest(/Canvas\/ImageControls\.tsx/);
    await page.setViewportSize({ width: 320, height: 700 });
    await asked;
    await expect(toggle).toBeFocused();
    const item = page.getByRole("option").first();
    await item.focus();
    await expect(item).toBeFocused();

    arrive();
    await expect(page.locator(".clover-canvas-more")).toBeAttached();
    await page.waitForTimeout(100);
    await expect(item).toBeFocused();
  });

/*
 * The bar beside a pane goes with it as the layout narrows under it: focus on it goes where
 * focus in the pane does, to the pane's toggle in its new place (WCAG 2.4.3).
 */
for (const flavor of ["react", "elements"])
  for (const each of PANES)
    test(`${each.name}, put away as the layout narrows, takes focus on its bar to its toggle (${flavor})`, async ({
      page,
    }) => {
      await open(page, flavor, each);
      const pane = page.locator(each.pane);
      await expect(async () => {
        const toggle = await toggleOf(page, each);
        if ((await toggle.getAttribute("aria-expanded")) === "false")
          await toggle.click();
        await expect(pane).toBeVisible({ timeout: 1000 });
      }).toPass();
      // The nearest to it, whichever side it is on, past the wash some panes come with.
      const bar = pane.locator(
        "xpath=following-sibling::*[@role='separator'][1] | preceding-sibling::*[@role='separator'][1]",
      );
      await bar.focus();
      await expect(bar).toBeFocused();

      await page.setViewportSize({ width: 375, height: 700 });
      await expect(pane).toBeHidden();
      await expect(await toggleOf(page, each)).toBeFocused();
      await expect(await toggleOf(page, each)).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    });

/*
 * One that stays while its panes do, but has nothing left to move, is not shown: never while
 * it has focus, which would fall to the page.
 */
for (const flavor of ["react", "elements"])
  test(`a bar with nothing left to move keeps focus until it moves on (${flavor})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await serveIIIF(page);
    const query = `layout=never&content=${BOOK}`;
    await page.goto(
      flavor === "react"
        ? `/?scene=split&${query}`
        : `${ELEMENTS_URL}/split.html?${query}`,
    );
    const bar = page.getByRole("separator");
    await bar.focus();
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(bar).toHaveAttribute("data-still", "");
    await expect(bar).toBeFocused();
    await page.waitForTimeout(100);
    await expect(bar).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveCount(1);
    // Out of sight and out of reach from then.
    await expect(page.getByRole("separator")).toHaveCount(0);
  });

/*
 * Its toggle over the view is among the view's controls: where the view's code is still to
 * come (a recording's here) there is none, and focus waits on the Body, for the view.
 */
for (const flavor of ["react", "elements"])
  test(`a panel put away before its view has come leaves focus on the Body, for the view (${flavor})`, async ({
    page,
  }) => {
    let arrive = () => undefined as void;
    const held = new Promise<void>((done) => (arrive = done));
    await page.route(/Timeline\/Connected\.tsx/, async (route) => {
      await held;
      await route.continue();
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await serveIIIF(page);
    const content = "https://fixtures.test/0002-mvm-audio.json";
    if (flavor === "react")
      await page.goto(`/?scene=viewer&content=${content}`);
    else {
      await page.addInitScript(
        (html) =>
          addEventListener("DOMContentLoaded", () => {
            document.querySelector("main")!.innerHTML = html;
          }),
        `<clover-viewer iiif-content="${content}"></clover-viewer>`,
      );
      await page.goto(ELEMENTS_URL);
    }
    const toggle = page.locator(
      ".clover-template-spine button[data-button='panel']",
    );
    await expect(toggle).toBeVisible();
    // It goes once its press is heard, which may be a moment after it is there.
    await expect(async () => {
      if (await toggle.count()) {
        await toggle.focus();
        await page.keyboard.press("Enter");
      }
      await expect(toggle).toHaveCount(0, { timeout: 500 });
    }).toPass();
    await expect(page.locator(".clover-body")).toBeFocused();
    arrive();
    await expect(
      page.locator(".clover-body .clover-canvas-viewport"),
    ).toBeFocused();
  });

/*
 * Opened over the page, the thumbnails take focus at the page they are on, which may be far
 * down their list: they scroll to it, as focus is always in sight (WCAG 2.4.7).
 */
for (const flavor of ["react", "elements"])
  test(`Document's thumbnails, opened over the last page, show the one that takes focus (${flavor})`, async ({
    page,
  }) => {
    const thumbnails = PANES[0];
    await open(page, flavor, thumbnails);
    await page.setViewportSize({ width: 320, height: 640 });
    const pane = page.locator(thumbnails.pane);
    await expect(pane).toBeHidden();
    await page.locator(".clover-canvas-viewport").first().focus();
    await page.keyboard.press("End");
    await expect(
      page.locator(".clover-template-document-column > [role='status']"),
    ).toHaveText("Page 12, Item 12 of 12");
    const toggle = await toggleOf(page, thumbnails);
    await toggle.focus();
    await page.keyboard.press("Enter");
    const last = pane.getByRole("option").last();
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 0.5 });
  });
