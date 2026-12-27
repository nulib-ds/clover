import { type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * The room a picture opens in (`Gallery.css`). The lightbox fills the Gallery's bounds, and
 * a Gallery is as tall as its grid, so one of a few cells opened its picture in a strip
 * across the top of the window, the rest of it empty: 226px tall in a window of 900, three
 * cells in a row. While its lightbox is open it is at least as tall as Document is, 85% of
 * the window, to 56rem. Cookbook 0009 has three views, so three cells.
 */
const BOOK = "https://fixtures.test/0009-book-1.json";

/** The elements' page, or React's with no `height`, a Gallery of three cells alone in it. */
const gallery = async (page: Page, how: "react" | "element", height = "") => {
  await serveIIIF(page);
  if (how === "react") await page.goto(`/?scene=gallery&content=${BOOK}`);
  else {
    await page.addInitScript(
      (html) =>
        addEventListener("DOMContentLoaded", () => {
          document.querySelector("main")!.innerHTML = html;
        }),
      `<clover-viewer template="gallery" ${height && `height="${height}"`} iiif-content="${BOOK}"></clover-viewer>`,
    );
    await page.goto(ELEMENTS_URL);
  }
  await expect(page.getByRole("option")).toHaveCount(3);
};

const heightOf = async (page: Page, what: string) =>
  Math.round((await page.locator(what).first().boundingBox())?.height ?? 0);

const GALLERY = ".clover-template-gallery";
const BODY = ".clover-template-lightbox figure.clover-canvas";

/** Open the first cell, once its picture has drawn. */
const openFirst = async (page: Page) => {
  await page.getByRole("option").first().click();
  await expect(page.locator(BODY)).toHaveAttribute("data-status", "ready");
};

const sideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

for (const how of ["react", "element"] as const)
  test(`a picture opened from a few cells has the window's height to fill (${how})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1200, height: 900 });
    await gallery(page, how);
    const grid = await heightOf(page, GALLERY);
    // The grid alone is well under what it opens in, or this would hold nothing.
    expect(grid).toBeLessThan(600);

    await openFirst(page);
    await expect.poll(() => heightOf(page, GALLERY)).toBe(765);
    expect(await heightOf(page, BODY)).toBeGreaterThan(400);
    // Focus is in it, on the view shown, and the page has not moved from its top.
    await expect(page.getByRole("dialog").locator(":focus")).toHaveCount(1);

    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect.poll(() => heightOf(page, GALLERY)).toBe(grid);
    await expect(page.locator(`${GALLERY} :focus`)).toHaveRole("option");
  });

test("a Gallery given a height keeps it as a picture opens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await gallery(page, "element", "24rem");
  expect(await heightOf(page, GALLERY)).toBe(384);
  await openFirst(page);
  expect(await heightOf(page, GALLERY)).toBe(384);
});

test("a grid taller than the window keeps its height as a picture opens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await gallery(page, "react");
  const grid = await heightOf(page, GALLERY);
  expect(grid).toBeGreaterThan(640);
  await openFirst(page);
  expect(await heightOf(page, GALLERY)).toBe(grid);
});

/** Narrow, short, and the page's text at 200% (WCAG 1.4.4, 1.4.10). */
for (const { what, width, height, text } of [
  { what: "a phone", width: 390, height: 844 },
  { what: "a window 320 wide", width: 320, height: 844 },
  { what: "a short window", width: 844, height: 390 },
  { what: "text at 200%", width: 1200, height: 900, text: "200%" },
])
  test(`a picture opens whole within the window: ${what}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gallery(page, "react");
    if (text)
      await page.addStyleTag({ content: `html { font-size: ${text}; }` });
    await openFirst(page);
    // The panel is all in the window, scrolling what it cannot hold, never the page.
    const panel = page.getByRole("dialog");
    await expect
      .poll(async () => {
        const box = (await panel.boundingBox())!;
        return box.y >= -1 && box.y + box.height <= height + 1;
      })
      .toBe(true);
    expect((await panel.boundingBox())!.height).toBeGreaterThanOrEqual(
      Math.floor(Math.min(0.85 * height, 896)),
    );
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await expect(
      page.getByRole("button", { name: "Close", exact: true }),
    ).toBeInViewport();
  });

/*
 * A PDF alone, with no panel after it: the last stop in the lightbox is in the PDF's pages.
 * The About box waits out of sight after them, as it does after a Canvas, and its Close
 * was taken for the last stop where a browser has no `checkVisibility` (Chromium before
 * 105, Firefox before 106, Safari before 17.4), so focus stayed on the guard at the
 * dialog's end, a stop with no name and nothing to see (WCAG 2.4.3, 2.4.7).
 */
for (const has of [true, false])
  test(`Tab goes through a PDF alone in the lightbox and comes round, either way, and Escape goes back to its cell${has ? "" : ", in a browser with no checkVisibility"}`, async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's keys");
    // WebKit's Tab passes over buttons and links; Option+Tab does not.
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    if (!has)
      await page.addInitScript(() => {
        delete (Element.prototype as Partial<Element>).checkVisibility;
      });
    await serveIIIF(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(
      "/?scene=gallery&panel=none&content=https://clover.iiif.library.northwestern.edu/mocks/pdf/manifest.json",
    );
    const cell = page.getByRole("option");
    await cell.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.locator('.clover-pdf[data-status="ready"]').waitFor();
    const close = dialog.getByRole("button", { name: "Close" }).first();
    await expect(close).toBeFocused();
    // What each press comes to, in the dialog all the way, until it comes round.
    const stops: string[] = [];
    while (stops.at(-1) !== "Close" && stops.length < 24) {
      await page.keyboard.press(tab);
      stops.push(
        await dialog.evaluate((node) => {
          const active = document.activeElement!;
          return node.contains(active)
            ? active.getAttribute("aria-label") ||
                active.getAttribute("role") ||
                active.textContent!.trim()
            : "the page";
        }),
      );
    }
    expect(stops.slice(-7)).toEqual([
      "IIIF resources",
      "Sheets 1",
      "Folding a sheet 1",
      "Sizes of paper 1",
      "Pictures 2",
      "Back to Science and the public : a review of science communication and public attitudes to science in Britain : a joint report / by the Office of Science and Technology and the Wellcome Trust.",
      "Close",
    ]);
    const last = dialog.getByRole("link", { name: "Pictures" });
    const first = dialog.getByRole("button", { name: /^Back to / });
    await first.focus();
    await page.keyboard.press(`Shift+${tab}`);
    await expect(last).toBeFocused();
    // Back in from the page after it, at its end.
    await page.evaluate(() => {
      const after = document.createElement("button");
      document.body.append(after);
      after.focus();
    });
    await page.keyboard.press(`Shift+${tab}`);
    await expect(last).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(cell).toBeFocused();
  });
