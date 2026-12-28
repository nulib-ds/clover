import { type Locator, type Page, expect, test } from "@playwright/test";

import { manifestOf, serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * Document's pages down one column (`templates/document/Sheets.tsx`), as a PDF reader's
 * continuous view, the scroll resting where it is left and the sheet most in view the
 * active one:
 *
 * - a sheet for each view, the next one's top in sight under the one at rest, none muted;
 * - a scroll, a fling or a trackpad's run resting where it stops, never nudged, the
 *   sheet most in view active;
 * - a thumbnail, PageDown and PageUp bringing theirs to the top, and a scroll taking over
 *   from one on its way;
 * - a press on a page, or a zoom, opening it as the full viewer over the whole column,
 *   Escape closing it and bringing its page to the top;
 * - the column held where it rests as it resizes;
 * - a finger that scrolls the column until the page is zoomed in;
 * - a recording's or a Scene's sheet taking the column, and a Scene keeping a finger's
 *   drag;
 * - a video waiting as its still until it is pressed into;
 * - a section's button in the toolbar opening it alone in the aside, its close handing
 *   focus back.
 *
 * After every move, `settled` (a sheet brought to the top) or `rested` (a scroll left
 * where it stopped) checks the whole of it: the active sheet, the live Canvas over it and
 * the gap around it, nothing on its way.
 */
const BOOK = "https://fixtures.test/0009-book-1.json";
/** Twelve single pages, portrait: room to scroll, every sheet as tall as the column allows. */
const PAGES = "https://fixtures.test/generated/12.json";
const VIDEO = "https://fixtures.test/0003-mvm-video.json";
/** The bicycle catalog, its title long and its thumbnail its own. */
const CATALOG =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";

async function open(page: Page, content = PAGES) {
  await serveIIIF(page);
  await go(page, content);
}

/** Its resources served, the document open, React's or as an element. */
async function go(page: Page, content: string, element = false) {
  await page.setViewportSize({ width: 1100, height: 760 });
  if (element)
    await page.addInitScript(
      (html) =>
        addEventListener("DOMContentLoaded", () => {
          document.querySelector("main")!.innerHTML = html;
        }),
      `<clover-viewer template="document" iiif-content="${content}"></clover-viewer>`,
    );
  await page.goto(
    element ? ELEMENTS_URL : `/?scene=document&content=${content}`,
  );
  await expect(page.locator(".clover-canvas")).toHaveAttribute(
    "data-status",
    /ready|loading/,
  );
  await settled(page, 0);
}

const column = (page: Page) => page.locator(".clover-template-document-column");
const sheets = (page: Page) => page.locator(".clover-template-document-sheet");
const viewport = (page: Page) =>
  page.locator(".clover-template-document-live .clover-canvas-viewport");
/** Plus, on the page's Canvas once its picture is there to zoom. */
async function zoomByKey(page: Page) {
  await expect(page.locator(".clover-canvas")).toHaveAttribute(
    "data-status",
    "ready",
  );
  await viewport(page).focus();
  await page.keyboard.press("+");
}
const thumbnails = (page: Page) =>
  page.locator(".clover-template-document-sidebar [role='option']");
/** Which thumbnail is selected: the current view, as the sidebar shows it. */
const selected = (page: Page) =>
  thumbnails(page).evaluateAll((options) =>
    options.findIndex(
      (option) => option.getAttribute("aria-selected") === "true",
    ),
  );

/** The column now: where it is, each sheet, the live Canvas, and what is on its way. */
const read = (page: Page) =>
  column(page).evaluate((element) => {
    const all = [
      ...element.querySelectorAll<HTMLElement>(
        ".clover-template-document-sheet",
      ),
    ];
    const end = element.scrollHeight - element.clientHeight;
    const live = element.querySelector<HTMLElement>(
      ".clover-template-document-live",
    )!;
    const box = element.querySelector(".clover-template-document-sheets")!;
    // The space over the first sheet, which a sheet brought to the top keeps (`Sheets`).
    const gap = parseFloat(getComputedStyle(box).paddingTop) || 0;
    return {
      scrollTop: element.scrollTop,
      clientHeight: element.clientHeight,
      gap,
      places: all.map((sheet) =>
        Math.max(0, Math.min(sheet.offsetTop - gap, end)),
      ),
      sheets: all.map((sheet) => ({
        top: sheet.offsetTop,
        height: sheet.offsetHeight,
        // The space at its sides, the gap, which the live Canvas lies over too.
        inset: parseFloat(getComputedStyle(sheet).paddingInlineStart) || 0,
      })),
      active: all.findIndex((sheet) => sheet.hasAttribute("data-active")),
      /* The sheet most in view, as `Sheets` chooses it: the first of two as shown. */
      inView: (() => {
        const top = element.scrollTop;
        if (top <= 0.5) return 0;
        if (top >= end - 0.5) return all.length - 1;
        const bottom = top + element.clientHeight;
        let best = 0;
        let most = -1;
        all.forEach((sheet, index) => {
          const shown =
            Math.min(sheet.offsetTop + sheet.offsetHeight, bottom) -
            Math.max(sheet.offsetTop, top);
          if (shown > most + 0.5) {
            most = shown;
            best = index;
          }
        });
        return best;
      })(),
      live: {
        top: live.offsetTop,
        height: live.offsetHeight,
        // Its player: among the pages a page that plays keeps it out of sight.
        shown:
          getComputedStyle(live.querySelector(".clover-body") ?? live)
            .visibility !== "hidden",
      },
      moving:
        element.hasAttribute("data-scrolling") ||
        live.hasAttribute("data-moved"),
      zoomed: element.hasAttribute("data-zoomed"),
      expanded: element.hasAttribute("data-expanded"),
    };
  });

type Read = Awaited<ReturnType<typeof read>>;

/** The live Canvas over sheet `index`, the gap around it too. */
const over = (now: Read, index: number) => {
  const sheet = now.sheets[index];
  return (
    !!sheet &&
    Math.abs(now.live.top - (sheet.top - sheet.inset)) < 1 &&
    Math.abs(now.live.height - (sheet.height + 2 * sheet.inset)) < 1
  );
};

/** At rest on sheet `index`: in place, the Canvas over it. */
async function settled(page: Page, index: number) {
  await expect
    .poll(
      async () => {
        const now = await read(page);
        return {
          active: now.active,
          moving: now.moving,
          inPlace: Math.abs(now.scrollTop - now.places[index]) < 2,
          over: over(now, index),
        };
      },
      { timeout: 8000 },
    )
    .toEqual({ active: index, moving: false, inPlace: true, over: true });
  expect(await selected(page)).toBe(index);
}

/**
 * At rest where the scroll left it, at `top`: not nudged, the sheet most in view active,
 * the Canvas over it. The active sheet's index.
 */
async function rested(page: Page, top: number) {
  await expect
    .poll(
      async () => {
        const now = await read(page);
        return {
          moving: now.moving,
          left: Math.abs(now.scrollTop - top) < 2,
          inView: now.active === now.inView,
          over: over(now, now.active),
        };
      },
      { timeout: 8000 },
    )
    .toEqual({ moving: false, left: true, inView: true, over: true });
  // A moment on, still there: nothing brings a sheet in after the rest.
  await page.waitForTimeout(400);
  const now = await read(page);
  expect(Math.abs(now.scrollTop - top)).toBeLessThan(2);
  expect(await selected(page)).toBe(now.active);
  return now.active;
}

/** The full viewer: open, the live Canvas over the whole of the column's view. */
async function full(page: Page) {
  await expect
    .poll(async () => {
      const now = await read(page);
      return (
        now.expanded &&
        Math.abs(now.live.top - now.scrollTop) < 1 &&
        Math.abs(now.live.height - now.clientHeight) < 1
      );
    })
    .toBe(true);
}

/** A scroll as the wheel, a finger or the scrollbar makes it, by a share of a sheet. */
const scrollBy = async (page: Page, share: number) => {
  const { sheets: all } = await read(page);
  await column(page).evaluate(
    (element, by) =>
      // Until the column has heard of it, and is on its way.
      new Promise<void>((heard) => {
        element.addEventListener("scroll", () => heard(), { once: true });
        element.scrollBy(0, by);
      }),
    Math.round(all[0].height * share),
  );
};

/** How far down a sheet the column was left, from where it rests at the top: a share of it. */
const leftAt = async (page: Page, index: number) => {
  const { scrollTop, gap, sheets: all } = await read(page);
  return (scrollTop - (all[index].top - gap)) / all[index].height;
};

test("the thumbnails' toggle sits on their spine while they show, its far end over the page, and over the page's top left once put away", async ({
  page,
}) => {
  await open(page);
  const toggle = page.getByRole("button", { name: /^Show items/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const where = () =>
    page.evaluate(() => {
      const box = (selector: string) =>
        document.querySelector(selector)?.getBoundingClientRect();
      const button = box(".clover-template-document-sidebar-toggle")!;
      const bar = box(
        ".clover-template-document-sidebar + .clover-split-handle",
      );
      const sidebar = box(".clover-template-document-sidebar")!;
      const main = box(".clover-template-document-main")!;
      // The template's own controls over the page's top left.
      const lead = box(".clover-template-document-lead")!;
      const first = box(
        ".clover-template-document-sidebar [role='option'] .clover-items-pictures",
      );
      return {
        // How far it hangs past the bar, or the drawer's edge, over the page.
        over:
          button.right -
          (bar && bar.width ? (bar.left + bar.right) / 2 : sidebar.right),
        // Its far rounded end's radius: all that is over the page.
        rest: button.height / 2,
        top: button.top - main.top,
        start: button.left - main.left,
        leadTop: lead.top - main.top,
        leadStart: lead.left - main.left,
        // The first thumbnail as far from the pane's top as the list's room over it.
        first: first ? first.top - sidebar.top : null,
        room: parseFloat(
          getComputedStyle(
            document.querySelector(".clover-template-document-thumbnails")!,
          ).paddingTop,
        ),
      };
    });
  let now = await where();
  // Over the thumbnails, but for its far rounded end, over the page, level with the
  // template's controls there.
  expect(Math.abs(now.over - now.rest)).toBeLessThan(1);
  expect(Math.abs(now.top - now.leadTop)).toBeLessThan(1);
  expect(Math.abs(now.first! - now.room)).toBeLessThan(1);
  // No magnifier among the pages: a page opens from itself (Mat, 2026-11-10).
  await expect(page.locator(".clover-template-document-view")).toHaveCount(0);

  // Put away: first over the page's top left, focus with it.
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
  now = await where();
  expect(Math.abs(now.top - now.leadTop)).toBeLessThan(1);
  expect(Math.abs(now.start - now.leadStart)).toBeLessThan(1);

  // On a phone the thumbnails float over the page: the toggle sits so on their inner edge.
  // Opened there, they take focus at the current page; Escape gives it back.
  await page.setViewportSize({ width: 375, height: 700 });
  // Once the template has measured itself narrow: opened before, they would close with it.
  await expect(page.locator(".clover-template-document-panes")).toHaveAttribute(
    "data-narrow",
  );
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.locator(
      ".clover-template-document-sidebar [role='option'][aria-selected='true']",
    ),
  ).toBeFocused();
  await expect
    .poll(async () => {
      const { over, rest } = await where();
      return Math.abs(over - rest) < 1;
    })
    .toBe(true);
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
});

test("narrowing under the thumbnails puts them away, focus on their toggle going with it, and widening brings them back", async ({
  page,
}) => {
  await open(page);
  const toggle = page.getByRole("button", { name: /^Show items/ });
  const sidebar = page.locator(".clover-template-document-sidebar");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // On their spine, as they show beside the page.
  await toggle.focus();
  await page.setViewportSize({ width: 375, height: 700 });
  await expect(page.locator(".clover-template-document-panes")).toHaveAttribute(
    "data-narrow",
  );
  await expect(sidebar).toBeHidden();
  // The toggle is over the page's top left now, a new element, and focus is on it.
  await expect(
    page.locator(
      ".clover-template-document-sidebar-closed .clover-template-document-sidebar-toggle",
    ),
  ).toBeFocused();
  await page.setViewportSize({ width: 1100, height: 760 });
  await expect(sidebar).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
});

test("a sheet for each view, the next one in sight under the first, none muted", async ({
  page,
}) => {
  await open(page, BOOK);
  const { sheets: all, clientHeight } = await read(page);
  // The cover, and the two spreads.
  expect(all).toHaveLength(3);
  expect(all[1].top).toBeLessThan(clientHeight);
  await expect(sheets(page).nth(0)).toHaveCSS("opacity", "1");
  await expect(sheets(page).nth(1)).toHaveCSS("opacity", "1");
});

test("a scroll rests where it stops, either way, the sheet most in view active", async ({
  page,
}) => {
  await open(page);
  const height = (await read(page)).sheets[0].height;
  const at = (share: number) => Math.round(height * share);

  await scrollBy(page, 0.15);
  expect(await rested(page, at(0.15))).toBe(0);

  await scrollBy(page, 0.45);
  expect(await rested(page, at(0.15) + at(0.45))).toBe(1);

  // Half up the column, a sheet stays there.
  await scrollBy(page, 0.6);
  expect(await rested(page, at(0.15) + at(0.45) + at(0.6))).toBe(1);

  // Back up a little, and past the one before.
  await scrollBy(page, -0.15);
  await rested(page, at(0.15) + at(0.45) + at(0.6) - at(0.15));
  await scrollBy(page, -0.9);
  expect(await rested(page, at(0.15) + at(0.45) + at(0.6) - at(1.05))).toBe(0);
});

test("a fling rests where it stops, the Canvas never shown on the way", async ({
  page,
}) => {
  await open(page);
  // Record every time the Canvas shows while the column moves.
  await page.evaluate(() => {
    const live = document.querySelector(".clover-template-document-live")!;
    const column = document.querySelector(".clover-template-document-column")!;
    (window as any).__shownMoving = 0;
    new MutationObserver(() => {
      if (
        !live.hasAttribute("data-moved") &&
        column.hasAttribute("data-scrolling")
      )
        (window as any).__shownMoving++;
    }).observe(live, { attributes: true, attributeFilter: ["data-moved"] });
  });
  const height = (await read(page)).sheets[0].height;
  await scrollBy(page, 5.5);
  expect(await rested(page, Math.round(height * 5.5))).toBeGreaterThan(4);
  expect(await page.evaluate(() => (window as any).__shownMoving)).toBe(0);
});

test("a trackpad's run of small wheel steps rests where it stops, and PageDown pressed quickly goes a sheet each", async ({
  page,
  browserName,
  isMobile,
}) => {
  await open(page);
  let from = 0;
  // Mobile WebKit has no wheel to send, as an iPhone has no trackpad.
  if (!(browserName === "webkit" && isMobile)) {
    const box = (await column(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    // Forty small steps, 12px each, a frame or two apart: one gesture.
    for (let step = 0; step < 40; step++) {
      await page.mouse.wheel(0, 12);
      await page.waitForTimeout(16);
    }
    from = await rested(page, 480);
  }

  await viewport(page).focus();
  for (let press = 0; press < 4; press++) await page.keyboard.press("PageDown");
  await settled(page, from + 4);
});

test("a press on a page opens it as the full viewer over the column; Escape closes it, that page at the top", async ({
  page,
}) => {
  await open(page);
  await expect(viewport(page)).toHaveCSS("cursor", "zoom-in");
  // Pressed where it shows, its top at the column's foot, as nothing scrolls first.
  const shown = (await column(page).boundingBox())!;
  const next = (await sheets(page).nth(1).boundingBox())!;
  await page.mouse.click(
    next.x + next.width / 2,
    (next.y + shown.y + shown.height) / 2,
  );
  await full(page);
  expect(await selected(page)).toBe(1);
  // Its keys work at once: the press was into it.
  await expect(viewport(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(column(page)).not.toHaveAttribute("data-expanded");
  // Pressed where it partly showed, the page comes to the top as it closes.
  await settled(page, 1);

  // A zoom on the page's Canvas opens it too, the keyboard's way in: the view's controls
  // are the Canvas's own, at its top end, and centered at its foot the arrow back, the
  // pager's steps after it (Mat, 2026-11-13: "maybe move these down to here. centered.").
  await zoomByKey(page);
  await full(page);
  const view = page.locator(".clover-template-document-view");
  const magnifier = view.locator("> button").first();
  await expect(magnifier).toHaveAccessibleName(/^Back to /);
  const live = page.locator(".clover-template-document-live");
  await expect(live.getByRole("button", { name: "Zoom in" })).toBeVisible();
  await expect(
    live.getByRole("button", { name: "Rotate right" }),
  ).toBeVisible();
  const zoom = (await live
    .getByRole("button", { name: "Zoom in" })
    .boundingBox())!;
  const back = (await magnifier.boundingBox())!;
  expect(zoom.x).toBeGreaterThan(back.x);
  const row = (await view.boundingBox())!;
  const pages = (await page
    .locator(".clover-template-document-main")
    .boundingBox())!;
  expect(
    Math.abs(row.x + row.width / 2 - (pages.x + pages.width / 2)),
  ).toBeLessThan(1);
  expect(row.y).toBeGreaterThan(zoom.y);
  expect(pages.y + pages.height - (row.y + row.height)).toBeLessThan(40);
  // Next and Previous step through the pages, the full viewer open.
  await view.getByRole("button", { name: "Next" }).click();
  await expect.poll(() => selected(page)).toBe(2);
  await expect(column(page)).toHaveAttribute("data-expanded");
  await view.getByRole("button", { name: "Previous" }).click();
  await expect.poll(() => selected(page)).toBe(1);
  // Wholly in view, at the top, it stays where it rests as it closes, focus back on its
  // Canvas.
  await magnifier.click();
  await expect(column(page)).not.toHaveAttribute("data-expanded");
  await settled(page, 1);
  await expect(viewport(page)).toBeFocused();
});

/*
 * Mat, 2026-11-16: "open 0240. expand first canvas. navigate to second canvas. collapse.
 * scroll initial view", "also, expand/collapse map as well. all variations." Closing the
 * full viewer, or putting the map back, leaves focus in the Canvas; its picture, moved to
 * the next sheet before it had drawn there, showed the last one in its place.
 */
test("closed, the full viewer leaves focus on its Canvas, whose picture still gives way to the still as the column scrolls", async ({
  page,
}) => {
  await open(page);
  await zoomByKey(page);
  await full(page);
  const view = page.locator(".clover-template-document-view");
  await view.getByRole("button", { name: "Next" }).click();
  await expect.poll(() => selected(page)).toBe(1);
  await view.locator("> button").first().click();
  await expect(column(page)).not.toHaveAttribute("data-expanded");
  await settled(page, 1);
  await expect(viewport(page)).toBeFocused();
  // Every frame the Canvas is moved, its picture is out of sight.
  await page.evaluate(() => {
    const live = document.querySelector(".clover-template-document-live")!;
    const seen = ((window as any).__moved = { frames: 0, shown: 0 });
    const tick = () => {
      if (live.hasAttribute("data-moved")) {
        seen.frames++;
        const picture = live.querySelector(".clover-canvas-viewport > canvas");
        if (picture && getComputedStyle(picture).opacity !== "0") seen.shown++;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const { scrollTop, sheets: all } = await read(page);
  const step = Math.round(all[0].height);
  await scrollBy(page, -1);
  expect(await rested(page, scrollTop - step)).toBe(0);
  await scrollBy(page, 1);
  expect(await rested(page, scrollTop)).toBe(1);
  await expect(viewport(page)).toBeFocused();
  const moved = await page.evaluate(() => (window as any).__moved);
  expect(moved.frames).toBeGreaterThan(0);
  expect(moved.shown).toBe(0);
});

test("a thumbnail, PageDown and PageUp bring their sheets; a scroll takes over from one on its way", async ({
  page,
}) => {
  await open(page);
  // Where the thumbnails start hidden (a narrow page), their toggle shows them.
  const showItems = async () => {
    const show = page.getByRole("button", { name: "Show items" });
    if ((await show.getAttribute("aria-expanded")) !== "true")
      await show.click();
  };
  await showItems();
  await thumbnails(page).nth(8).click();
  await settled(page, 8);

  await viewport(page).focus();
  await page.keyboard.press("PageDown");
  await settled(page, 9);
  await page.keyboard.press("PageUp");
  await page.keyboard.press("PageUp");
  await settled(page, 7);

  // On its way to another, a scroll goes on: the scroll decides.
  await showItems();
  await thumbnails(page).nth(0).click();
  await page.waitForTimeout(60);
  await column(page).dispatchEvent("wheel", { deltaY: 1 });
  await scrollBy(page, 1);
  await expect
    .poll(async () => (await read(page)).moving, { timeout: 8000 })
    .toBe(false);
  // At rest where the scroll left it, nothing brought in after.
  await rested(page, (await read(page)).scrollTop);
});

test("zoomed in or out, the page opens as the full viewer; home leaves it open, Escape puts it back", async ({
  page,
}) => {
  await open(page);
  await expect(viewport(page)).toHaveCSS("touch-action", "pan-x pan-y");
  await zoomByKey(page);
  await expect(column(page)).toHaveAttribute("data-zoomed", "");
  await full(page);
  await expect(viewport(page)).toHaveCSS("touch-action", "none");

  // Home again: the full viewer stays, at home.
  await page.keyboard.press("0");
  await expect(column(page)).not.toHaveAttribute("data-zoomed");
  await full(page);

  // Out past home counts too.
  await page.keyboard.press("-");
  await expect(column(page)).toHaveAttribute("data-zoomed", "");
  await page.keyboard.press("Escape");
  await expect(column(page)).not.toHaveAttribute("data-expanded");
  await expect(column(page)).not.toHaveAttribute("data-zoomed");
  await settled(page, 0);
  await expect(viewport(page)).toHaveCSS("touch-action", "pan-x pan-y");
});

test("a recording's or a Scene's sheet takes the column, and a finger's drag is the Scene's", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.setViewportSize({ width: 375, height: 812 });
  // No width and height to fit: a Timeline (a Canvas of sound alone), then a Scene.
  for (const name of ["0002-mvm-audio", "0608-mvm-3d-v4"]) {
    await page.goto(
      `/?scene=document&content=https://fixtures.test/${name}.json`,
    );
    await expect(sheets(page).first()).toHaveAttribute("data-fill", "true");
    // The sheet the column less the gap over and under it; the Canvas over the gap too,
    // as tall as the column is once its toolbar's controls are in.
    await expect
      .poll(async () => {
        const now = await read(page);
        return [
          Math.abs(now.sheets[0].height + 2 * now.gap - now.clientHeight) < 1,
          Math.abs(now.live.height - now.clientHeight) < 1,
        ];
      })
      .toEqual([true, true]);
  }
  // A Scene keeps every drag, as in Default; at home a page's Canvas lets a finger scroll.
  await expect(viewport(page)).toHaveCSS("touch-action", "none");
});

test("a video waits as its still until it is pressed into, then fills the column on black", async ({
  page,
}) => {
  await serveIIIF(page);
  // Never playing aloud: the player is kept muted.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, "muted", {
      get: () => true,
      set: () => undefined,
      configurable: true,
    });
  });
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto(`/?scene=document&content=${VIDEO}`);
  await expect(
    page.locator(".clover-template-document-live .clover-canvas"),
  ).toHaveAttribute("data-media", "video");
  // Its still and play button, nothing of the player.
  await expect(
    page.locator(".clover-template-document-live-play"),
  ).toBeVisible();
  await expect.poll(async () => (await read(page)).live.shown).toBe(false);
  // Its play button is a real one, the keyboard's way in, and nothing over the top left.
  await expect(
    page.locator(".clover-template-document-live-play"),
  ).toHaveAccessibleName("Play");
  await expect(page.locator(".clover-template-document-view")).toHaveCount(0);

  // Pressed off its play button (and the thumbnails' toggle on its edge), it opens
  // without playing.
  const sheet = (await sheets(page).first().boundingBox())!;
  await page.mouse.click(
    sheet.x + sheet.width * 0.25,
    sheet.y + sheet.height * 0.75,
  );
  await full(page);
  await expect.poll(async () => (await read(page)).live.shown).toBe(true);
  await expect(
    page.locator(".clover-template-document-live .clover-canvas"),
  ).toHaveCSS("background-color", "rgb(0, 0, 0)");
  // No picture's controls: its player has its own.
  await expect(
    page
      .locator(".clover-template-document-live")
      .getByRole("button", { name: "Zoom in" }),
  ).toHaveCount(0);
  // The arrow back closes it, and the video goes back to its still.
  await page.locator(".clover-template-document-view > button").first().click();
  await expect.poll(async () => (await read(page)).expanded).toBe(false);
  await expect.poll(async () => (await read(page)).live.shown).toBe(false);
});

test("a section's button opens it alone in the aside, beside the page; its close hands focus back", async ({
  page,
}) => {
  await open(page, BOOK);
  const toolbar = page.locator(".clover-template-document-toolbar");
  const about = toolbar.getByRole("button", { name: "About" });
  const aside = page.locator(".clover-template-document-aside");
  await expect(about).toHaveAttribute("aria-expanded", "false");
  await about.click();
  await expect(aside).toBeVisible();
  await expect(about).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("complementary", { name: "About" }),
  ).toBeVisible();
  await expect(page.locator(".clover-template-document-panes")).toHaveAttribute(
    "data-panel",
    "beside",
  );
  // Its close, on its inner edge, puts it away, focus back on the section's button.
  const close = aside.getByRole("button", { name: "Close information panel" });
  await close.focus();
  await page.keyboard.press("Enter");
  await expect(aside).toBeHidden();
  await expect(about).toBeFocused();
});

test("on a phone, one panel at a time, the aside over the page as Default's panel is", async ({
  page,
}) => {
  await open(page, BOOK);
  await page.setViewportSize({ width: 375, height: 812 });
  const panes = page.locator(".clover-template-document-panes");
  await expect(panes).toHaveAttribute("data-panel", "over");
  // The thumbnails, opened over the page.
  await page
    .getByRole("button", { name: /^Show items/ })
    .first()
    .click();
  await expect(panes).toHaveAttribute("data-sidebar", "open");
  // About opened: the thumbnails go, and the aside leaves a strip of the page.
  await page
    .locator(".clover-template-document-toolbar")
    .getByRole("button", { name: "About" })
    .click();
  const aside = page.locator(".clover-template-document-aside");
  await expect(aside).toBeVisible();
  await expect(panes).toHaveAttribute("data-sidebar", "closed");
  await expect(aside).toHaveCSS("position", "absolute");
  const [asideBox, panesBox] = await Promise.all([
    aside.boundingBox(),
    panes.boundingBox(),
  ]);
  expect(asideBox!.width).toBeLessThan(panesBox!.width - 16);
});

test("the aside's close stands level with the thumbnails' toggle at every width, and clear of it over the page", async ({
  page,
}) => {
  await open(page, BOOK);
  const panes = page.locator(".clover-template-document-panes");
  const aside = page.locator(".clover-template-document-aside");
  const close = aside.getByRole("button", { name: "Close information panel" });
  const toggle = page
    .getByRole("button", { name: /^(Show|Hide) items/ })
    .filter({ visible: true })
    .first();
  const about = page
    .locator(".clover-template-document-toolbar")
    .getByRole("button", { name: "About" });
  // Each side of the small screen's inset (31rem), beside the page and over it.
  let was: string | undefined;
  for (const [width, mode] of [
    [1100, "beside"],
    [600, "beside"],
    [480, "over"],
    [320, "over"],
  ] as const) {
    await page.setViewportSize({ width, height: 760 });
    await expect(panes).toHaveAttribute("data-panel", mode);
    // Shut to start, and as it comes to float over the page: opened again.
    if (mode !== was) {
      await expect(aside).toBeHidden();
      await about.click();
    }
    was = mode;
    await expect(close).toBeVisible();
    // Settled in its place, the drawer slid in: the same two readings running.
    let last: number | undefined;
    await expect
      .poll(async () => {
        const now = (await close.boundingBox())?.x;
        const same = now !== undefined && now === last;
        last = now;
        return same;
      })
      .toBe(true);
    const [closeBox, toggleBox] = await Promise.all([
      close.boundingBox(),
      toggle.boundingBox(),
    ]);
    expect(Math.abs(closeBox!.y - toggleBox!.y), `at ${width}px`).toBeLessThan(
      1,
    );
    if ((await panes.getAttribute("data-panel")) === "over")
      // `xs` (0.382rem) or more between them.
      expect(
        closeBox!.x - (toggleBox!.x + toggleBox!.width),
        `at ${width}px`,
      ).toBeGreaterThanOrEqual(6);
  }
});

test("on a phone, the aside's close, focused as the aside slides in, shows its name whole", async ({
  page,
}) => {
  await open(page, BOOK);
  await page.setViewportSize({ width: 320, height: 760 });
  const panes = page.locator(".clover-template-document-panes");
  await expect(panes).toHaveAttribute("data-panel", "over");
  // By the keyboard, so focus goes to the close as the aside opens, and its name shows.
  await page
    .locator(".clover-template-document-toolbar")
    .getByRole("button", { name: "About" })
    .focus();
  await page.keyboard.press("Enter");
  const close = page
    .locator(".clover-template-document-aside")
    .getByRole("button", { name: "Close information panel" });
  await expect(close).toBeFocused();
  const tip = close.locator(".clover-tip");
  await expect(tip).toBeVisible();
  // Once the aside has slid in, its name lies within the layout, which cuts it.
  await expect
    .poll(async () => {
      const [box, within] = await Promise.all([
        tip.boundingBox(),
        panes.boundingBox(),
      ]);
      return (
        box!.x >= within!.x - 0.5 &&
        box!.x + box!.width <= within!.x + within!.width + 0.5
      );
    })
    .toBe(true);
});

test("on a very small screen, About's thumbnail is over its label, every word of it whole; wider, beside it", async ({
  page,
}) => {
  await open(page, CATALOG);
  const aside = page.locator(".clover-template-document-aside");
  const thumbnail = aside.locator(".clover-about-thumbnail");
  const label = aside.locator(".clover-about-label");
  // The label's words that run onto a second line.
  const broken = () =>
    label.evaluate((element) => {
      const range = document.createRange();
      const split: string[] = [];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        for (const word of (node as Text).data.matchAll(/\S+/g)) {
          range.setStart(node, word.index!);
          range.setEnd(node, word.index! + word[0].length);
          const tops = new Set(
            [...range.getClientRects()].map(({ top }) => Math.round(top)),
          );
          if (tops.size > 1) split.push(word[0]);
        }
      return split;
    });
  for (const [width, over] of [
    [320, true],
    [400, false],
  ] as const) {
    await page.setViewportSize({ width, height: 760 });
    if (!(await aside.isVisible()))
      await page
        .locator(".clover-template-document-toolbar")
        .getByRole("button", { name: "About" })
        .click();
    await expect(label).toBeVisible();
    await expect(thumbnail).toHaveCSS("float", over ? "none" : "right");
    const [picture, title] = await Promise.all([
      thumbnail.boundingBox(),
      label.boundingBox(),
    ]);
    if (over)
      expect(picture!.y + picture!.height, `at ${width}px`).toBeLessThanOrEqual(
        title!.y,
      );
    else
      expect(Math.abs(picture!.y - title!.y), `at ${width}px`).toBeLessThan(1);
    expect(await broken(), `at ${width}px`).toEqual([]);
  }
});

test("the column holds where it rests as it resizes", async ({ page }) => {
  await open(page);
  await thumbnails(page).nth(3).click();
  await settled(page, 3);
  await page.setViewportSize({ width: 900, height: 640 });
  await settled(page, 3);
  await page.setViewportSize({ width: 1280, height: 860 });
  await settled(page, 3);

  // Left a third of the way down the sheet, it stays a third of the way down it, from
  // where it rests at the top, the gap over it.
  await scrollBy(page, 0.3);
  expect(await rested(page, (await read(page)).scrollTop)).toBe(3);
  await holds(page, 3);
});

/** Left where it is, the column is as far down the sheet once its window is smaller. */
async function holds(page: Page, index: number) {
  const share = await leftAt(page, index);
  expect(share).toBeGreaterThan(0.1);
  await page.setViewportSize({ width: 900, height: 640 });
  await expect
    .poll(async () => ({
      active: (await read(page)).active,
      moved: Math.abs((await leftAt(page, index)) - share) > 0.01,
    }))
    .toEqual({ active: index, moved: false });
}

/*
 * Found on 4.17.1 (2026-12-25). As the column kept its page in place through a resize, it
 * took every scroll of the next two frames for its own: one made in that moment was not
 * heard, and the next resize brought its page back to the top.
 */
test("a scroll made in the moment the column resizes is kept through the next", async ({
  page,
}) => {
  await open(page);
  await thumbnails(page).nth(3).click();
  await settled(page, 3);
  await column(page).evaluate((element) => {
    const { clientWidth } = element;
    // Called after the column's own, its page back in place.
    const sizes = new ResizeObserver(() => {
      if (element.clientWidth === clientWidth) return;
      sizes.disconnect();
      element.addEventListener(
        "scroll",
        () => element.setAttribute("data-heard", ""),
        { once: true },
      );
      element.scrollBy(0, 100);
    });
    sizes.observe(element);
  });
  await page.setViewportSize({ width: 1280, height: 860 });
  await expect(column(page)).toHaveAttribute("data-heard");
  expect(await rested(page, (await read(page)).scrollTop)).toBe(3);
  await holds(page, 3);
});

test("for less motion, a sheet chosen comes to the top at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await viewport(page).focus();
  await page.keyboard.press("PageDown");
  const { scrollTop, places } = await read(page);
  expect(Math.abs(scrollTop - places[1])).toBeLessThan(2);
  await settled(page, 1);
});

test("an annotation chosen in the aside opens the full viewer on it, a picture's or a recording's", async ({
  page,
}) => {
  // A picture's comment on a region, framed in the full viewer.
  await open(
    page,
    "https://fixtures.test/0261-non-rectangular-commenting.json",
  );
  const toolbar = page.locator(".clover-template-document-toolbar");
  await toolbar.getByRole("button", { name: "Annotations" }).click();
  const aside = page.locator(".clover-template-document-aside");
  await aside.locator(".clover-annotations-entry").first().click();
  await expect(column(page)).toHaveAttribute("data-expanded");

  // A recording's: the full viewer opens at its time.
  await page.addInitScript(() => {
    // Every playback in these tests stays muted.
    Object.defineProperty(HTMLMediaElement.prototype, "muted", {
      get: () => true,
      set: () => {},
      configurable: true,
    });
  });
  await open(
    page,
    "https://fixtures.test/0103-poetry-reading-annotations.json",
  );
  await toolbar.getByRole("button", { name: "Annotations" }).click();
  await aside.locator(".clover-annotations-entry").first().click();
  await expect(column(page)).toHaveAttribute("data-expanded");
});

/*
 * Found on 4.16.6 (2026-12-23). For half a second after a section's button is pressed,
 * focus waited to follow it, and took a press on what takes no focus, an entry in the list
 * it opened, for focus lost: it went back to the button, the page scrolled to it, and the
 * entry was gone from under the pointer before it was let go.
 */
for (const element of [false, true])
  test(`an annotation pressed as soon as its list opens is chosen, focus and the page left where they are${element ? ", as an element" : ""}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a mouse's press");
    // The aside opens in place, with no slide to wait through.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await serveIIIF(page);
    await go(
      page,
      "https://fixtures.test/generated/12-commented-3,9.json",
      element,
    );
    const button = page
      .locator(".clover-template-document-toolbar")
      .getByRole("button", { name: "Annotations" });
    const entry = page
      .locator(".clover-template-document-aside .clover-annotations-entry")
      .filter({ hasText: "A comment on Page 3" });
    // Opened once, so the list is there at the next press, and where its entry is known.
    await button.click();
    await expect(entry).toBeVisible();
    // A page that scrolls, its toolbar out of sight over the window, the entry in it.
    const top = await page.evaluate(() => {
      document.body.style.paddingBottom = "2000px";
      return scrollY;
    });
    const middle = async (of: typeof entry) => {
      const box = (await of.boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const on = await middle(button);
    const at = await middle(entry);
    const down = Math.ceil((on.y + at.y) / 2);
    await button.click();
    await expect(entry).toBeHidden();

    await page.mouse.click(on.x, on.y);
    // Two frames on: in WebKit, where a press gives a button no focus, it has it by then.
    await page.evaluate(
      (y) =>
        new Promise<void>((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              scrollTo(0, y);
              done();
            }),
          ),
        ),
      top + down,
    );
    await page.mouse.move(at.x, at.y - down);
    // The entry is under the pointer, a frame or so on.
    await page.waitForFunction(
      ({ x, y }) =>
        document.elementFromPoint(x, y)?.closest(".clover-annotations-entry"),
      { x: at.x, y: at.y - down },
    );
    await page.mouse.down();
    // Held for as long as the follow would have waited.
    await page.waitForTimeout(600);
    await expect(button).not.toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(top + down);
    await page.mouse.up();
    await expect(column(page)).toHaveAttribute("data-expanded");
    await expect.poll(() => selected(page)).toBe(2);
  });

test("an annotation on a page far down opens the full viewer there, its thumbnail chosen; closed, that page rests at the top", async ({
  page,
}) => {
  await open(page, "https://fixtures.test/generated/12-commented-3,9.json");
  await page
    .locator(".clover-template-document-toolbar")
    .getByRole("button", { name: "Annotations" })
    .click();
  const entries = page.locator(
    ".clover-template-document-aside .clover-annotations-entry",
  );
  await expect(entries).toHaveCount(2);
  await entries.filter({ hasText: "A comment on Page 9" }).click();
  // Its page under the viewer, its thumbnail chosen, the comment framed.
  await expect(column(page)).toHaveAttribute("data-expanded");
  await expect.poll(() => selected(page)).toBe(8);
  await expect.poll(async () => (await read(page)).active).toBe(8);
  // Back: page 9 at the top of the column, where the reader was taken.
  await page.locator(".clover-template-document-view > button").first().click();
  await expect(column(page)).not.toHaveAttribute("data-expanded");
  await settled(page, 8);
});

/*
 * Found on 4.16.6 (2026-12-22). The Back button leaves an annotation picked in the full
 * viewer picked, as every template does one whose page is left. As that page came back the
 * Canvas went to the annotation again, and the column took the zoom for someone opening
 * the page. An annotation is gone to as it is picked, and once: among the pages only a
 * person's own zoom or press, or a pick, opens the full viewer.
 */
const annotation = (page: Page) =>
  page.locator(
    ".clover-template-document-live .clover-canvas-annotation > input",
  );
/** The annotations' entries, their list open in the aside. */
const listed = async (page: Page) => {
  await page
    .locator(".clover-template-document-toolbar")
    .getByRole("button", { name: "Annotations" })
    .click();
  return page.locator(
    ".clover-template-document-aside .clover-annotations-entry",
  );
};
/** Back to the pages, by the full viewer's own button. */
const back = async (page: Page) => {
  await page.locator(".clover-template-document-view > button").first().click();
  await expect(column(page)).not.toHaveAttribute("data-expanded");
};
/** The view drawn, and a moment more, in which it would go to what it is still to. */
const drawn = async (page: Page) => {
  await expect(page.locator(".clover-canvas")).toHaveAttribute(
    "data-status",
    "ready",
  );
  await page.waitForTimeout(500);
};
/** Still among the pages then, sheet `index` in place. */
const stays = async (page: Page, index: number) => {
  await expect.poll(() => selected(page)).toBe(index);
  await drawn(page);
  await expect(column(page)).not.toHaveAttribute("data-expanded");
  await settled(page, index);
};

for (const [between, element] of [
  ["a page with no annotations", false],
  ["a page with no annotations", true],
  ["a recording", false],
] as const)
  test(`a page come back to with its annotation still picked stays among the pages: ${between} between${element ? ", as an element" : ""}`, async ({
    page,
  }, { project }) => {
    test.skip(element && project.name === "react19", "the elements, once");
    const pages = manifestOf(12, [3]);
    if (between === "a recording") {
      const recording: Record<string, unknown> = pages.items[3];
      delete recording.width;
      delete recording.height;
      recording.duration = 60;
      Object.assign(pages.items[3].items[0].items[0].body, {
        id: "https://media.test/recording.mp3",
        type: "Sound",
        format: "audio/mp3",
        duration: 60,
      });
    }
    await serveIIIF(page);
    await page.route(pages.id, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify(pages),
      }),
    );
    await go(page, pages.id, element);
    await viewport(page).focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await settled(page, 2);
    // Opened, and its annotation picked: the view goes to it.
    await page.keyboard.press("Enter");
    await full(page);
    await drawn(page);
    await expect(column(page)).not.toHaveAttribute("data-zoomed");
    await annotation(page).focus();
    await page.keyboard.press("Space");
    await expect(annotation(page)).toBeChecked();
    await expect(column(page)).toHaveAttribute("data-zoomed");
    await back(page);
    await stays(page, 2);
    // Down to the next page, and Up to it again.
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => selected(page)).toBe(3);
    await settled(page, 3);
    await page.keyboard.press("ArrowUp");
    await stays(page, 2);
    // The same by the thumbnails' arrow keys, which move the focus alone (WCAG 3.2.1).
    const thumbnails = page.locator(".clover-items [role='option']");
    await thumbnails.nth(2).focus();
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => selected(page)).toBe(3);
    await settled(page, 3);
    await page.keyboard.press("ArrowUp");
    await stays(page, 2);
    await expect(thumbnails.nth(2)).toBeFocused();
    // Opened by someone, it is whole, its annotation still marked as the one picked.
    await viewport(page).focus();
    await page.keyboard.press("Enter");
    await full(page);
    await expect(annotation(page)).toBeChecked();
    await drawn(page);
    await expect(column(page)).not.toHaveAttribute("data-zoomed");
  });

for (const element of [false, true])
  test(`a page closed before it is drawn stays among the pages as it arrives, the annotation it was opened at still marked${element ? ", as an element" : ""}`, async ({
    page,
  }, { project }) => {
    test.skip(element && project.name === "react19", "the elements, once");
    await serveIIIF(page);
    // Page 9's image on its way until it is let go.
    let arrive = () => {};
    const held = new Promise<void>((resolve) => (arrive = resolve));
    await page.route("**/iiif/12/9/**", async (route) => {
      await held;
      await route.fallback();
    });
    await go(
      page,
      "https://fixtures.test/generated/12-commented-3,9.json",
      element,
    );
    const entry = (await listed(page)).filter({ hasText: "Page 9" });
    await entry.click();
    await expect(column(page)).toHaveAttribute("data-expanded");
    await expect.poll(() => selected(page)).toBe(8);
    await back(page);
    arrive();
    await stays(page, 8);
    await expect(entry.getByRole("radio")).toBeChecked();
  });

// Its Manifest loading, where the page above was: it opens there, unless it was closed.
for (const closed of [false, true])
  test(`an annotation on another Manifest, picked in the list, ${closed ? "stays among its pages once closed as they load" : "opens its page there at it"}`, async ({
    page,
  }) => {
    const [book, other] = [manifestOf(12), manifestOf(5)];
    const notes = "https://fixtures.test/notes/across.json";
    const note = (value: string, manifest: typeof book, index: number) => ({
      id: `${notes}#${value.toLowerCase()}`,
      type: "Annotation",
      motivation: "commenting",
      body: { type: "TextualBody", value, format: "text/plain" },
      target: {
        type: "SpecificResource",
        source: {
          id: manifest.items[index].id,
          type: "Canvas",
          partOf: [{ id: manifest.id, type: "Manifest" }],
        },
        selector: { type: "FragmentSelector", value: "xywh=200,300,400,500" },
      },
    });
    await serveIIIF(page);
    await page.route(notes, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({
          "@context": "http://iiif.io/api/presentation/3/context.json",
          id: notes,
          type: "AnnotationPage",
          items: [note("Here", book, 2), note("Elsewhere", other, 1)],
        }),
      }),
    );
    let arrive = () => {};
    const held = new Promise<void>((resolve) => (arrive = resolve));
    await page.route(other.id, async (route) => {
      await held;
      await route.fallback();
    });
    // Annotations as the content open their first's page at it.
    await page.setViewportSize({ width: 1100, height: 760 });
    await page.goto(`/?scene=document&content=${notes}`);
    await full(page);
    await expect(annotation(page)).toBeChecked();
    await back(page);
    const entry = (await listed(page)).filter({ hasText: "Elsewhere" });
    await entry.click();
    await expect(column(page)).toHaveAttribute("data-expanded");
    if (closed) await back(page);
    arrive();
    await expect(page.locator(".clover-template-document-title")).toHaveText(
      "5 Canvases",
    );
    if (closed) await stays(page, 1);
    else {
      await full(page);
      await expect.poll(() => selected(page)).toBe(1);
      await expect(annotation(page)).toBeChecked();
      await expect(column(page)).toHaveAttribute("data-zoomed");
    }
    await expect(entry.getByRole("radio")).toBeChecked();
  });

// What a pick from the list does, its annotation picked already or not.
test("an annotation picked in the list again opens its page at it again, from that page or another", async ({
  page,
}) => {
  await open(page, "https://fixtures.test/generated/12-commented-3,9.json");
  const entry = (await listed(page)).filter({ hasText: "Page 3" });
  const opened = async () => {
    await full(page);
    await expect.poll(() => selected(page)).toBe(2);
    await expect(annotation(page)).toBeChecked();
    await expect(column(page)).toHaveAttribute("data-zoomed");
  };
  await entry.click();
  await opened();
  await back(page);
  await stays(page, 2);
  await entry.click();
  await opened();
  await back(page);
  await viewport(page).focus();
  await page.keyboard.press("End");
  await settled(page, 11);
  await entry.click();
  await opened();
});

/*
 * Audit of 2026-12-02: the aside's lists are radios (`ui/radioPick`), whose arrow keys
 * move and whose Space, Enter and press pick. Only a pick is a choice made in the aside:
 * a move sends no click, so the aside over the page stays for the next key.
 */
test("by keyboard in the aside over the page, an arrow key goes to an annotation and the aside stays; Space picks it, and the aside goes", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's keys");
  await open(page, "https://fixtures.test/generated/12-commented-3,9.json");
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator(".clover-template-document-panes")).toHaveAttribute(
    "data-panel",
    "over",
  );
  const annotations = page
    .locator(".clover-template-document-toolbar")
    .getByRole("button", { name: "Annotations" });
  await annotations.click();
  const aside = page.locator(".clover-template-document-aside");
  const radios = aside.getByRole("radio");
  await expect(radios).toHaveCount(2);
  await radios.first().focus();
  await page.keyboard.press("ArrowDown");
  // Gone to: its page under the full viewer, its entry checked, focus on it in the aside.
  await expect(radios.nth(1)).toBeFocused();
  await expect(radios.nth(1)).toBeChecked();
  await expect.poll(() => selected(page)).toBe(8);
  await expect(column(page)).toHaveAttribute("data-expanded");
  await expect(aside).toBeVisible();
  // Picked: the aside goes, so the viewer shows it, focus on the section's button.
  await page.keyboard.press("Space");
  await expect(aside).toBeHidden();
  await expect(column(page)).toHaveAttribute("data-expanded");
  await expect(annotations).toBeFocused();
});

test("among the pages, Up and Down step from page to page, Home and End to the first and last, the page's place said", async ({
  page,
}) => {
  await open(page);
  await viewport(page).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => selected(page)).toBe(2);
  await settled(page, 2);
  // Among the pages, never the full viewer, and focus on the page in view.
  await expect(column(page)).not.toHaveAttribute("data-expanded");
  await expect(viewport(page)).toBeFocused();
  const said = page.locator(
    ".clover-template-document-column > [role='status']",
  );
  await expect(said).toHaveText("Page 3, Item 3 of 12");
  await page.keyboard.press("End");
  await expect.poll(() => selected(page)).toBe(11);
  await expect(said).toHaveText("Page 12, Item 12 of 12");
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => selected(page)).toBe(10);
  await page.keyboard.press("Home");
  await expect.poll(() => selected(page)).toBe(0);
  await settled(page, 0);
  // Its keys said as they are among the pages, not the camera's (N44, 2026-11-25).
  await expect(viewport(page)).toHaveAttribute(
    "aria-keyshortcuts",
    "ArrowUp ArrowDown Home End PageUp PageDown Enter",
  );
  await expect(viewport(page)).toHaveAccessibleDescription(
    /previous or next page.*Enter to open the page/,
  );
  // Enter opens the page in view as the full viewer, focus kept on its Canvas.
  await page.keyboard.press("Enter");
  await expect(column(page)).toHaveAttribute("data-expanded");
  await expect(viewport(page)).toBeFocused();
  // There, the camera's keys.
  await expect(viewport(page)).toHaveAccessibleDescription(/arrow keys to pan/);
});

/*
 * Review of 2026-12-02: among the pages the column takes the Canvas's arrows, Home and
 * End, to go from page to page. Where a page shows its annotations there too
 * (`defaultAnnotationsShown`), an annotation's radio keeps its own keys, which go
 * through its group (`ui/radioPick`): the column took them, so focus stayed where it was
 * and the page turned.
 */
test("among the pages, an annotation's radio keeps its arrow keys: they go through its group, never to another page", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's keys");
  const twice = manifestOf(12, [3]);
  const comments = twice.items[2].annotations![0].items;
  comments.push({
    ...comments[0],
    id: `${comments[0].id}-again`,
    body: { ...comments[0].body, value: "Another comment on Page 3" },
    target: comments[0].target.replace("300,400,500", "900,400,300"),
  });
  await serveIIIF(page);
  await page.route(twice.id, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(twice),
    }),
  );
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto(`/?scene=document&annotations=1&content=${twice.id}`);
  await settled(page, 0);
  // To the third page, by the column's own keys.
  await viewport(page).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await settled(page, 2);
  const radios = page.locator(
    ".clover-template-document-live .clover-canvas-annotation > input",
  );
  await expect(radios).toHaveCount(2);
  await radios.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(radios.nth(1)).toBeFocused();
  await expect.poll(() => selected(page)).toBe(2);
  await page.keyboard.press("ArrowUp");
  await expect(radios.first()).toBeFocused();
  await expect.poll(() => selected(page)).toBe(2);
});

/*
 * Found on 4.16.5 (2026-12-22): PageUp and PageDown go to another page wherever focus is
 * in the view, and one of its annotations, which goes with its page, took focus with it.
 */
for (const shown of ["in the full viewer", "among the pages"])
  test(`PageDown and PageUp from an annotation ${shown} keep focus in the view (WCAG 2.4.3)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's keys");
    const pages = "https://fixtures.test/generated/12-commented-1,2.json";
    await serveIIIF(page);
    await page.setViewportSize({ width: 1100, height: 760 });
    const annotations = shown === "among the pages" ? "&annotations=1" : "";
    await page.goto(`/?scene=document${annotations}&content=${pages}`);
    await settled(page, 0);
    await viewport(page).focus();
    if (!annotations) {
      await page.keyboard.press("Enter");
      await full(page);
    }
    const annotation = page.locator(
      ".clover-template-document-live .clover-canvas-annotation > input",
    );
    await annotation.focus();
    await page.keyboard.press("PageDown");
    await expect.poll(() => selected(page)).toBe(1);
    await expect(viewport(page)).toBeFocused();
    await expect(annotation).toHaveAccessibleName("A comment on Page 2");
    await annotation.focus();
    await page.keyboard.press("PageUp");
    await expect.poll(() => selected(page)).toBe(0);
    await expect(viewport(page)).toBeFocused();
  });

// Audit of 2026-11-25: Escape from one of the full viewer's own controls dropped focus.
test("Escape from a full viewer's own control closes it, focus on the page's Canvas", async ({
  page,
}) => {
  await open(page);
  await zoomByKey(page);
  await full(page);
  const zoom = page
    .locator(".clover-template-document-live")
    .getByRole("button", { name: "Zoom in" });
  await zoom.focus();
  // The first Escape puts away its Tip, if focus showed one; the next closes the viewer.
  await page.keyboard.press("Escape");
  if ((await column(page).getAttribute("data-expanded")) !== null)
    await page.keyboard.press("Escape");
  await expect(column(page)).not.toHaveAttribute("data-expanded");
  await expect(viewport(page)).toBeFocused();

  // From a recording's player, put away among the pages: its page's Play takes focus.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, "muted", {
      get: () => true,
      set: () => undefined,
      configurable: true,
    });
  });
  await page.goto(`/?scene=document&content=${VIDEO}`);
  const play = page.locator(".clover-template-document-live-play");
  await expect(play).toBeVisible();
  const sheet = (await sheets(page).first().boundingBox())!;
  await page.mouse.click(
    sheet.x + sheet.width * 0.25,
    sheet.y + sheet.height * 0.75,
  );
  await full(page);
  const seek = page
    .locator(".clover-template-document-live .clover-canvas-transport")
    .getByRole("slider")
    .first();
  await seek.focus();
  await page.keyboard.press("Escape");
  if ((await column(page).getAttribute("data-expanded")) !== null)
    await page.keyboard.press("Escape");
  await expect(column(page)).not.toHaveAttribute("data-expanded");
  await expect(play).toBeFocused();
});

/*
 * Audit of 2026-12-02: with the pointer resting on a step's preview, off its button, one
 * Escape put the preview away and closed the full viewer too (DESIGN.md §0: one Escape
 * closes one thing).
 */
test("Escape over a step's preview puts the preview away, and the next closes the full viewer", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a pointer that hovers");
  await open(page, BOOK);
  await zoomByKey(page);
  await full(page);
  const step = page
    .locator(".clover-template-document-step")
    .filter({ has: page.getByRole("button", { name: "Next" }) })
    .filter({ visible: true })
    .first();
  await step.getByRole("button", { name: "Next" }).hover();
  const preview = step.locator(".clover-template-document-step-preview");
  await expect(preview).toBeVisible();
  // Onto the preview itself, off the button, focus still in the Canvas.
  const box = (await preview.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(preview).toBeVisible();
  await viewport(page).focus();
  await page.keyboard.press("Escape");
  await expect(step).toHaveAttribute("data-dismissed", "true");
  await expect(column(page)).toHaveAttribute("data-expanded");
  await page.keyboard.press("Escape");
  await expect(column(page)).not.toHaveAttribute("data-expanded");
});

// Audit of 2026-11-25: a choice of page layout closed the full viewer (WCAG 3.2.2).
test("a page layout chosen in the full viewer keeps it open", async ({
  page,
}) => {
  await open(page, BOOK);
  await zoomByKey(page);
  await full(page);
  const layout = page
    .locator(".clover-template-page-layout-button")
    .filter({ visible: true })
    .first();
  await layout.click();
  const radios = page.locator(".clover-template-page-layout-menu input");
  const checked = () =>
    radios.evaluateAll((all) =>
      all.findIndex((radio) => (radio as HTMLInputElement).checked),
    );
  const before = await checked();
  await radios.nth(before).focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(checked).not.toBe(before);
  await page.waitForTimeout(300);
  await expect(column(page)).toHaveAttribute("data-expanded");
});

// Audit of 2026-11-25: the page's place said its labels in Clover's language.
test("a step among the pages says each label in its own language", async ({
  page,
}) => {
  await open(page, "https://fixtures.test/0025-newspaper-article-index.json");
  await viewport(page).focus();
  await page.keyboard.press("ArrowDown");
  const said = page.locator(
    ".clover-template-document-column > [role='status']",
  );
  await expect(said).toHaveText(/^Seite 2\., Item 2 of \d+$/);
  await expect(said).not.toHaveAttribute("lang");
  await expect(said.locator("span").first()).toHaveAttribute("lang", "de");
});

// Audit of 2026-11-25: on a phone the menu opened off the screen's edge (WCAG 1.4.10).
test("on a phone, the page layout's menu opens over the thumbnails, whole", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(`/?scene=document&content=${BOOK}`);
  await page.getByRole("button", { name: /^Show items/ }).click();
  const layout = page
    .locator(
      ".clover-template-document-spine .clover-template-page-layout-button",
    )
    .first();
  await layout.click();
  const menu = page.locator(".clover-template-page-layout-menu");
  await expect(menu).toBeVisible();
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

// Audit of 2026-11-25: the search field went from under focus as the toolbar narrowed.
test("the toolbar's search keeps focus as the toolbar narrows past its width", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a phone's own width");
  await open(
    page,
    "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json",
  );
  const field = page.locator(".clover-template-document-search input");
  await expect(field).toBeVisible();
  await field.focus();
  await page.setViewportSize({ width: 700, height: 760 });
  await page.waitForTimeout(300);
  await expect(field).toBeFocused();
});

// Audit of 2026-11-25: a step from a moving page to a picture drew the full viewer's
// controls in their other place, and focus on Next fell to the page (WCAG 2.4.3).
test("Next in the full viewer keeps focus as its controls move, a moving page to a picture", async ({
  page,
}) => {
  await open(page, "https://fixtures.test/0688-stereogram-timeline.json");
  await thumbnails(page).nth(1).click();
  await settled(page, 1);
  const sheet = (await sheets(page).nth(1).boundingBox())!;
  await page.mouse.click(
    sheet.x + sheet.width * 0.25,
    sheet.y + sheet.height * 0.75,
  );
  await full(page);
  const next = page
    .locator(".clover-template-document-view")
    .getByRole("button", { name: "Next" });
  await next.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => selected(page)).toBe(2);
  await expect(
    page
      .locator(".clover-template-document-view")
      .getByRole("button", { name: "Next" }),
  ).toBeFocused();
});

/*
 * PDFs (`views/…`, `viewsOf`): one among the pages, held still on its sheet as they are,
 * and one that is the whole of the work, which opens in the full viewer at once.
 */
const PDF = "https://fixtures.test/views/tagged.json";
const OTHER_PDF = "https://fixtures.test/views/mixed-sizes.json";
const AMONG = "https://fixtures.test/views/page,tagged,page.json";

/** The PDF's view, its pages laid out. */
const pdf = (page: Page) =>
  page.locator('.clover-pdf[data-status="ready"] > .clover-canvas-viewport');
/** How far down its pages it is. */
const down = (page: Page) => viewport(page).evaluate((view) => view.scrollTop);
const wayBack = (page: Page) => page.getByRole("button", { name: /^Back to / });

for (const element of [false, true])
  test(`a PDF among the pages is held still on its sheet; Enter or a press opens it, Escape or the way back holds it again${element ? ", as an element" : ""}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's keys");
    await serveIIIF(page);
    await go(page, AMONG, element);
    const before = await read(page);
    await viewport(page).focus();
    await page.keyboard.press("ArrowDown");
    await pdf(page).waitFor();
    await settled(page, 1);

    // One picture among the pages, focus on it, its first page where its sheet is, and
    // no sheet nor the column a pixel taller for the pages under it.
    const isHeld = async () => {
      await settled(page, 1);
      await expect(viewport(page)).toHaveRole("img");
      await expect(viewport(page)).toBeFocused();
      expect(await down(page)).toBe(0);
      const now = await read(page);
      expect(now.sheets).toEqual(before.sheets);
      expect(now.places).toEqual(before.places);
      const sheet = (await sheets(page)
        .nth(1)
        .locator(".clover-template-document-frame")
        .boundingBox())!;
      const first = (await page
        .locator(".clover-pdf-paper")
        .first()
        .boundingBox())!;
      for (const side of ["x", "y", "width", "height"] as const)
        expect(Math.abs(first[side] - sheet[side]), side).toBeLessThan(3);
    };
    await isHeld();
    // The column's keys go on through the pages, the PDF's among them.
    await page.keyboard.press("PageDown");
    await settled(page, 2);
    await page.keyboard.press("ArrowUp");
    await pdf(page).waitFor();
    await isHeld();

    // Open, its keys are its own, and never go on to another page of the document.
    await page.keyboard.press("Enter");
    await full(page);
    await expect(viewport(page)).toHaveRole("group");
    await expect(viewport(page)).toBeFocused();
    await page.keyboard.press("PageDown");
    await expect.poll(() => down(page)).toBeGreaterThan(200);
    // As Page Down's own scroll goes on, which Safari and Firefox take a while over.
    await page.keyboard.press("End");
    await expect
      .poll(() =>
        viewport(page).evaluate(
          (box) => box.scrollHeight - box.clientHeight - box.scrollTop,
        ),
      )
      .toBeLessThanOrEqual(1);
    // Its last page ends clear of the way back, over the view's foot.
    const back = (await wayBack(page).boundingBox())!;
    const last = (await page.locator(".clover-pdf-page").last().boundingBox())!;
    expect(last.y + last.height).toBeLessThan(back.y);
    const end = await down(page);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(300);
    expect(Math.abs((await down(page)) - end)).toBeLessThanOrEqual(1);
    expect(await selected(page)).toBe(1);
    await page.keyboard.press("Home");
    await page.keyboard.press("PageUp");
    await page.waitForTimeout(300);
    expect(await selected(page)).toBe(1);
    await expect(column(page)).toHaveAttribute("data-expanded");

    await page.keyboard.press("Escape");
    await expect(column(page)).not.toHaveAttribute("data-expanded");
    await isHeld();
    // Pressed, it opens too, and the way back holds it again.
    await viewport(page).click();
    await full(page);
    await expect(viewport(page)).toBeFocused();
    await wayBack(page).click();
    await expect(column(page)).not.toHaveAttribute("data-expanded");
    await isHeld();
  });

test("a press on a PDF held still opens it though its page is painted again meanwhile", async ({
  page,
}) => {
  await serveIIIF(page);
  await go(page, AMONG);
  await scrollBy(page, 1);
  await pdf(page).waitFor();
  await rested(page, (await read(page)).scrollTop);
  const heard = page.evaluate(
    () =>
      new Promise((is) =>
        addEventListener("click", () => is(true), { once: true }),
      ),
  );
  const canvas = page.locator(".clover-pdf-paper canvas").first();
  const before = (await canvas.elementHandle())!;
  const { x, y, width, height } = (await viewport(page).boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 3);
  await page.mouse.down();
  await page.setViewportSize({ width: 1000, height: 760 });
  await expect
    .poll(() => before.evaluate((element) => element.isConnected))
    .toBe(false);
  await page.mouse.up();
  expect(await Promise.race([heard, page.waitForTimeout(1000)])).toBe(true);
});

/*
 * On a narrow page the thumbnails' toggle and the page layout's control are one over the
 * other at the view's top start. A link at a line's start, a note's number, is smaller
 * than either, so the pages keep clear of both (WCAG 2.4.11).
 */
test("on a phone, a PDF's first page and a link in it that takes focus are clear of every control over them", async ({
  page,
}) => {
  await serveIIIF(page);
  await go(page, AMONG);
  await page.setViewportSize({ width: 390, height: 700 });
  await settled(page, 0);
  await scrollBy(page, 1);
  await pdf(page).waitFor();
  await rested(page, (await read(page)).scrollTop);
  // A press in the middle of it, whichever of its layers is there.
  const { x, y, width, height } = (await viewport(page).boundingBox())!;
  await page.mouse.click(x + width / 2, y + height / 2);
  await full(page);
  const clear = async (what: Locator) => {
    const { y } = (await what.boundingBox())!;
    for (const over of [
      page.locator(".clover-template-document-lead"),
      page.locator(".clover-pdf > .clover-canvas-controls"),
    ]) {
      const box = (await over.boundingBox())!;
      expect(y).toBeGreaterThanOrEqual(box.y + box.height);
    }
  };
  await expect(
    page.getByRole("button", { name: "Page layout" }).first(),
  ).toBeVisible();
  await clear(page.locator(".clover-pdf-page").first());
  // Further down, a link over the view's top comes in under them as it takes focus.
  const link = page
    .locator(".clover-pdf")
    .getByRole("link", { name: "Sheets" });
  await viewport(page).evaluate((view) => {
    view.scrollTop = 400;
  });
  await link.focus();
  await expect
    .poll(async () => (await link.boundingBox())!.y, { timeout: 2000 })
    .toBeGreaterThan(0);
  await page.waitForTimeout(300);
  await clear(link);
});

/** A page that has focus before the document loads, and keeps it as it does. */
const focusFirst = (page: Page) =>
  page.addInitScript(() =>
    addEventListener("DOMContentLoaded", () => {
      const button = document.createElement("button");
      button.textContent = "Before";
      document.body.prepend(button);
      button.focus();
    }),
  );
/** Another resource, given to the document on the page. */
const give = (page: Page, content: string) =>
  page.evaluate((url) => {
    const element = document.querySelector("clover-viewer");
    if (element) element.setAttribute("iiif-content", url);
    else dispatchEvent(new CustomEvent("content", { detail: url }));
  }, content);

for (const element of [false, true])
  test(`a work that is one PDF opens in the full viewer at once, focus left where it was; closed, it stays closed till another comes${element ? ", as an element" : ""}`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await focusFirst(page);
    // Its pages laid out behind it, so only the full viewer is waited for.
    await page.setViewportSize({ width: 1100, height: 760 });
    if (element)
      await page.addInitScript(
        (html) =>
          addEventListener("DOMContentLoaded", () => {
            document.querySelector("main")!.innerHTML = html;
          }),
        `<clover-viewer template="document" iiif-content="${PDF}"></clover-viewer>`,
      );
    await page.goto(element ? ELEMENTS_URL : `/?scene=document&content=${PDF}`);
    await pdf(page).waitFor();
    await full(page);
    await expect(viewport(page)).toHaveRole("group");
    await expect(page.getByRole("button", { name: "Before" })).toBeFocused();

    // Closed, focus is on its page, which opens again when asked.
    await viewport(page).focus();
    await page.keyboard.press("Escape");
    await settled(page, 0);
    await expect(column(page)).not.toHaveAttribute("data-expanded");
    await expect(viewport(page)).toHaveRole("img");
    await expect(viewport(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await full(page);
    await wayBack(page).click();
    await settled(page, 0);
    await expect(column(page)).not.toHaveAttribute("data-expanded");
    await expect(viewport(page)).toBeFocused();

    // Another PDF opens at once too, focus kept in the view; and a book does not.
    await give(page, OTHER_PDF);
    await expect(
      page.getByRole("heading", { name: "Views: mixed-sizes" }),
    ).toBeVisible();
    await pdf(page).waitFor();
    await full(page);
    await expect(viewport(page)).toBeFocused();
    await give(page, PAGES);
    await expect(
      page.getByRole("heading", { name: "12 Canvases" }),
    ).toBeVisible();
    await settled(page, 0);
    await expect(column(page)).not.toHaveAttribute("data-expanded");
  });
