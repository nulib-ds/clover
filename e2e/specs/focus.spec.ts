import { expect, test } from "@playwright/test";

/*
 * Focus and the navbar, which stays over the window's top as a page scrolls: what a key
 * brings focus to is never under it (WCAG 2.4.11; `docs/components/SiteEffects.tsx`).
 */

test("brings what takes focus by a key out from under the navbar", async ({
  page,
}) => {
  await page.goto("/docs/content-state");
  // Once the page's scripts run: they mark its link in the sidebar.
  await expect(
    page.locator('.nextra-sidebar a[aria-current="page"]'),
  ).toBeVisible();
  const copy = page.locator("main").getByRole("button", { name: "Copy" });
  await expect(copy.nth(1)).toBeVisible();
  // Wherever the page has settled, with focus just before it and it under the navbar.
  const under = await copy.nth(1).evaluate((button) => {
    const before = document.createElement("button");
    before.textContent = "Before";
    button.before(before);
    before.focus({ preventScroll: true });
    window.scrollBy({
      top: button.getBoundingClientRect().top - 16,
      behavior: "instant",
    });
    return button.getBoundingClientRect().bottom;
  });
  const navbar = (await page.locator(".nextra-navbar").boundingBox())!;
  expect(under).toBeLessThanOrEqual(navbar.height);
  await page.keyboard.press("Tab");
  await expect(copy.nth(1)).toBeFocused();
  await expect
    .poll(async () => (await copy.nth(1).boundingBox())!.y)
    .toBeGreaterThan(navbar.y + navbar.height);
});
