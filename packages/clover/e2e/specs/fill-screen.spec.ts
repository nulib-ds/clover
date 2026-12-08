import { type Locator, type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * Full screen where an element cannot have it, as on iPhone Safari (Playwright's WebKit
 * has the Fullscreen API, so it is taken away): the root fills the window in its place
 * (`fillWindow`, `lib/fullscreen.ts`), in React and as elements.
 */
const BOOK = "https://fixtures.test/0009-book-1.json";

const noFullscreenApi = (page: Page) =>
  page.addInitScript(() => {
    for (const key of ["fullscreenEnabled", "webkitFullscreenEnabled"])
      Object.defineProperty(Document.prototype, key, { get: () => undefined });
  });

const PLACES: { where: string; open: (page: Page) => Promise<Locator> }[] = [
  {
    where: "the Viewer in React",
    open: async (page) => {
      await page.goto(`/?content=${BOOK}`);
      return page.locator(".clover-root").first();
    },
  },
  {
    where: "a <clover-viewer>",
    open: async (page) => {
      await page.addInitScript(
        (id) =>
          addEventListener("DOMContentLoaded", () => {
            const viewer = document.createElement("clover-viewer");
            viewer.setAttribute("iiif-content", id);
            document.querySelector("main")!.replaceChildren(viewer);
          }),
        BOOK,
      );
      await page.goto(ELEMENTS_URL);
      return page.locator("clover-viewer .clover-root").first();
    },
  },
];

for (const { where, open } of PLACES) {
  test(`${where} fills the window where the Fullscreen API is missing`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await noFullscreenApi(page);
    const root = await open(page);
    await expect(page.locator(".clover-canvas").first()).toHaveAttribute(
      "data-status",
      "ready",
    );

    await page.getByRole("button", { name: "Full screen" }).first().click();
    await expect(root).toHaveAttribute("data-fill-screen", "");
    const size = page.viewportSize()!;
    const box = (await root.boundingBox())!;
    expect(box.x).toBe(0);
    expect(box.y).toBe(0);
    expect(Math.round(box.width)).toBe(size.width);
    expect(Math.round(box.height)).toBe(size.height);
    expect(
      await page.evaluate(() => document.documentElement.style.overflow),
    ).toBe("hidden");

    const exit = page.getByRole("button", { name: "Exit full screen" });
    await expect(exit.first()).toBeVisible();
    await exit.first().click();
    await expect(root).not.toHaveAttribute("data-fill-screen");
    expect(
      await page.evaluate(() => document.documentElement.style.overflow),
    ).toBe("");
  });
}

test("Escape gives the window back", async ({ page, isMobile }) => {
  test.skip(isMobile, "A phone has no Escape key.");
  await serveIIIF(page);
  await noFullscreenApi(page);
  const root = await PLACES[0].open(page);
  await page.getByRole("button", { name: "Full screen" }).first().click();
  await expect(root).toHaveAttribute("data-fill-screen", "");
  // One Escape closes one thing: where the pressed button kept focus, the first puts
  // its Tip away (WCAG 1.4.13), and the next gives the window back.
  await expect
    .poll(async () => {
      await page.keyboard.press("Escape");
      return root.getAttribute("data-fill-screen");
    })
    .toBeNull();
});
