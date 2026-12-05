import { expect, type Page, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";

const PAGED =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";

/**
 * How far past the page's width it reaches, and what does, outside anything that scrolls
 * or clips it: a popover laid out out of sight counts, as the page scrolls to it too.
 */
async function across(page: Page) {
  return page.evaluate(() => {
    const edge = document.documentElement.clientWidth;
    const clipped = (element: Element) => {
      for (
        let up = element.parentElement;
        up && up !== document.body;
        up = up.parentElement
      )
        if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(up).overflowX))
          return true;
      return false;
    };
    const wide = [...document.querySelectorAll("#app *")]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return (
          box.width > 0 &&
          box.height > 0 &&
          box.right > edge + 1 &&
          !clipped(element)
        );
      })
      .map(
        (element) =>
          `${element.localName}.${String(element.className).split(" ")[0]}`,
      );
    return {
      past: document.documentElement.scrollWidth - edge,
      wide: [...new Set(wide)].slice(0, 8),
    };
  });
}

/*
 * At 320px nothing a part holds takes the page past its width, so it never scrolls
 * sideways (WCAG 1.4.10): the parts on the page itself, nothing of the page's around them
 * to clip what reaches past them (`?scene=edge`). Audit of 2026-12-03: a Transcript's
 * language codes and a Contents entry's toggle hung their hidden popovers past the
 * page's edge, and a Thumbnail at its `size` was wider than the page; each fails without
 * its fix, with base.css alone and with styles.css.
 */
const CASES = [
  [
    "a Transcript's language codes",
    "https://fixtures.test/0074-multiple-language-captions.json",
    (page: Page) => page.getByRole("group", { name: "Captions" }),
  ],
  [
    "a Contents entry's toggle",
    "https://fixtures.test/0026-toc-opera.json",
    (page: Page) => page.locator("button.clover-contents-toggle").first(),
  ],
  [
    "a Thumbnail",
    PAGED,
    (page: Page) => page.locator(".clover-thumbnail").first(),
  ],
] as const;

for (const [what, content, shown] of CASES) {
  for (const css of ["base", "1"] as const) {
    test(`at 320px, ${what} keeps the page from scrolling sideways, ${css === "base" ? "with base.css alone" : "with styles.css"} (WCAG 1.4.10)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await serveIIIF(page);
      await page.goto(`/?scene=edge&css=${css}&content=${content}`);
      await expect(shown(page)).toBeVisible();
      await expect.poll(() => across(page)).toEqual({ past: 0, wide: [] });
    });
  }
}

/*
 * A root in the page's grid track or flex row (`&host=grid`, `&host=flex`) is as wide as
 * the track, never as wide as what it holds would make it. Audit of 2026-12-03: with
 * base.css alone, the Default template over the catalog was 506px wide at 320px, its
 * panel beside the Body, and the page scrolled sideways by 194px. With base.css alone
 * each fails without the roots' `min-inline-size: 0` (`styles/scale.css`).
 */
for (const host of ["grid", "flex"] as const) {
  for (const css of ["base", "1"] as const) {
    test(`at 320px, a Viewer in the page's ${host === "grid" ? "grid track" : "flex row"} is no wider than it, ${css === "base" ? "with base.css alone" : "with styles.css"} (WCAG 1.4.10)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await serveIIIF(page);
      await page.goto(`/?host=${host}&css=${css}&content=${PAGED}`);
      await expect(page.locator(".clover-body")).toBeVisible();
      await expect.poll(() => across(page)).toEqual({ past: 0, wide: [] });
    });
  }
}
