import { expect, test } from "@playwright/test";

/*
 * "Why Clover"'s stories, which the page's scroll tells, one at a time, beside the example
 * viewer (`docs/components/Home/StoryLines.tsx`).
 */

test("shows the thumbnails' Next by its name while the Seamless story is up", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  // A work of many views: the one the page opens on is a single picture, with no thumbnails.
  const catalog = new URL("/mocks/paged/manifest.json", baseURL).href;
  await page.goto(`/?iiif-content=${encodeURIComponent(catalog)}`);
  const next = page.locator(
    '[data-part="items"] button.clover-items-scroll-next',
  );
  await expect(next).toBeAttached();
  await page
    .locator("[data-brand]")
    .evaluate((story) =>
      story.scrollIntoView({ block: "center", behavior: "instant" }),
    );
  await expect(next).toHaveAttribute("data-hovered", "");
  // In sight, and as wide as its words, though nothing is hovered, focused or pressed.
  const name = next.locator(".clover-tip");
  await expect(name).toHaveCSS("opacity", "1");
  await expect
    .poll(async () => (await name.boundingBox())?.width ?? 0)
    .toBeGreaterThan(40);
});
