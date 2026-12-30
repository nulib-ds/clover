import { type Locator, type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * Full screen where an element cannot have it, as on iPhone Safari (Playwright's WebKit
 * has the Fullscreen API, so it is taken away): the root fills the window in its place
 * (`fillWindow`, `lib/fullscreen.ts`), in React and as elements.
 */
const BOOK = "https://fixtures.test/0009-book-1.json";
const PDF = "https://fixtures.test/views/tagged.json";

const noFullscreenApi = (page: Page) =>
  page.addInitScript(() => {
    for (const key of ["fullscreenEnabled", "webkitFullscreenEnabled"])
      Object.defineProperty(Document.prototype, key, { get: () => undefined });
  });

/** The elements' page with `markup` alone in it, and rules of the page's own. */
const elements = async (page: Page, markup: string, css = "") => {
  await page.addInitScript(
    ([html, rules]) =>
      addEventListener("DOMContentLoaded", () => {
        document.querySelector("main")!.innerHTML = html;
        if (!rules) return;
        const style = document.createElement("style");
        style.textContent = rules;
        document.head.append(style);
      }),
    [markup, css],
  );
  await page.goto(ELEMENTS_URL);
};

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
      await elements(
        page,
        `<clover-viewer iiif-content="${BOOK}"></clover-viewer>`,
      );
      return page.locator("clover-viewer .clover-root").first();
    },
  },
];

/** Press Full screen once the view has drawn, and wait for `root` to fill the window. */
const fill = async (page: Page, root: Locator) => {
  await expect(page.locator(".clover-canvas").first()).toHaveAttribute(
    "data-status",
    "ready",
  );
  await page.getByRole("button", { name: "Full screen" }).first().click();
  await expect(root).toHaveAttribute("data-fill-screen", "");
};

/** `filled` lies over the whole window, and no further. */
const coversWindow = async (page: Page, filled: Locator) => {
  const size = page.viewportSize()!;
  const box = (await filled.boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.y).toBe(0);
  expect(Math.round(box.width)).toBe(size.width);
  expect(Math.round(box.height)).toBe(size.height);
};

for (const { where, open } of PLACES) {
  test(`${where} fills the window where the Fullscreen API is missing`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await noFullscreenApi(page);
    const root = await open(page);
    await fill(page, root);
    await coversWindow(page, root);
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

/*
 * A window too short for what fills it: a phone on its side (844 × 390), a frame its
 * host keeps short. The Default template keeps a least height while it fills a box, for
 * the box to scroll, and kept it filling the window, where the page's own scroll is
 * locked: the Viewer was 574px tall there, its thumbnails under the window's foot with
 * nothing to scroll them into reach. What fills the window is as tall as the window, as a
 * browser makes an element in full screen, and scrolls what the window does not hold
 * (WCAG 1.4.10), its Body never squashed to fit.
 */
const SHORT = { width: 844, height: 390 };

for (const { where, open } of PLACES) {
  test(`${where} scrolls in a window too short for it`, async ({ page }) => {
    await page.setViewportSize(SHORT);
    await serveIIIF(page);
    await noFullscreenApi(page);
    const root = await open(page);
    await fill(page, root);
    await coversWindow(page, root);

    // The Body keeps its least height (16rem), and the thumbnails start under the foot.
    const rem = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).fontSize),
    );
    const body = (await root
      .locator(".clover-template-default-body")
      .boundingBox())!;
    expect(Math.round(body.height)).toBeGreaterThanOrEqual(16 * rem);
    const items = root.locator(".clover-items");
    const under = (await items.boundingBox())!;
    expect(under.y + under.height).toBeGreaterThan(SHORT.height);

    // The root scrolls them into reach, the page under it still locked.
    expect(
      await root.evaluate((node) => node.scrollHeight - node.clientHeight),
    ).toBeGreaterThan(0);
    await items.scrollIntoViewIfNeeded();
    const reached = (await items.boundingBox())!;
    expect(reached.y).toBeGreaterThanOrEqual(0);
    expect(reached.y + reached.height).toBeLessThanOrEqual(SHORT.height);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  /*
   * By keyboard: the thumbnail in view is under the window's foot, and focus that moves
   * to it brings it into the window (WCAG 2.4.7, 2.4.11).
   */
  test(`${where} brings focus under a short window's foot into view`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "A phone has no Tab key.");
    await page.setViewportSize(SHORT);
    await serveIIIF(page);
    await noFullscreenApi(page);
    const root = await open(page);
    await fill(page, root);

    const focused = () =>
      page.evaluate(() => {
        const at = document.activeElement!;
        const box = at.getBoundingClientRect();
        return {
          inItems: Boolean(at.closest(".clover-items")),
          top: box.top,
          bottom: box.bottom,
        };
      });
    // From the control pressed, on through the Body's controls to the thumbnails.
    let at = await focused();
    for (let press = 0; press < 24 && !at.inItems; press++) {
      await page.keyboard.press("Tab");
      at = await focused();
    }
    expect(at.inItems).toBe(true);
    // WebKit scrolls to what is focused a moment after it takes focus.
    await expect
      .poll(async () => {
        const { top, bottom } = await focused();
        return top >= 0 && bottom <= SHORT.height;
      })
      .toBe(true);
  });
}

/*
 * Whatever fills the window is the window's size, however the page sized or placed it:
 * a browser's rules for an element in full screen are `!important`, and so are its
 * stand-in's (`ExitFullscreen.css`). Each of these kept the size or the place it had on
 * the page, with the page around it locked and out of reach: a Canvas by itself, whose
 * figure sets its geometry inline; a Gallery of a fixed height; a root the page's own
 * rules size, or its `style`. In the short window, where what ran past it was lost.
 */
const FILLS: {
  what: string;
  open: (page: Page) => Promise<Locator>;
}[] = [
  {
    what: "a Canvas by itself in React",
    open: async (page) => {
      await page.goto(`/?scene=canvas&content=${BOOK}`);
      return page.locator(".clover-canvas");
    },
  },
  {
    what: "a <clover-canvas> by itself",
    open: async (page) => {
      await elements(
        page,
        `<div style="height: 60vh"><clover-canvas iiif-content="${BOOK}"></clover-canvas></div>`,
      );
      return page.locator("clover-canvas .clover-canvas");
    },
  },
  {
    what: "a Root of parts in React",
    open: async (page) => {
      await page.goto(`/?scene=composed&content=${BOOK}`);
      return page.locator(".clover-root");
    },
  },
  {
    what: "a <clover-root> of parts",
    open: async (page) => {
      await elements(
        page,
        `<clover-root iiif-content="${BOOK}"><clover-label as="h2"></clover-label><clover-body style="height: 60vh"></clover-body><clover-items></clover-items></clover-root>`,
      );
      return page.locator("clover-root.clover-root");
    },
  },
  {
    what: "a Pdf by itself in React",
    open: async (page) => {
      await page.goto(`/?scene=pdf&content=${PDF}`);
      return page.locator(".clover-canvas");
    },
  },
  {
    what: "a <clover-pdf> by itself",
    open: async (page) => {
      await elements(
        page,
        `<div style="height: 60vh"><clover-pdf iiif-content="${PDF}"></clover-pdf></div>`,
      );
      return page.locator("clover-pdf .clover-canvas");
    },
  },
  {
    what: "a Root of parts in React, over a PDF",
    open: async (page) => {
      await page.goto(`/?scene=composed&content=${PDF}`);
      return page.locator(".clover-root");
    },
  },
  {
    what: "a <clover-root> of parts, over a PDF",
    open: async (page) => {
      await elements(
        page,
        `<clover-root iiif-content="${PDF}"><clover-label as="h2"></clover-label><clover-body style="height: 60vh"></clover-body><clover-items></clover-items></clover-root>`,
      );
      return page.locator("clover-root.clover-root");
    },
  },
  {
    what: "an item opened from the Gallery's grid in React",
    open: async (page) => {
      await page.goto(`/?scene=gallery&content=${BOOK}`);
      await page.getByRole("option").first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      return page.locator(".clover-root");
    },
  },
  {
    what: "an item opened from a Gallery of a fixed height",
    open: async (page) => {
      await elements(
        page,
        `<clover-viewer template="gallery" height="30rem" iiif-content="${BOOK}"></clover-viewer>`,
      );
      await page.getByRole("option").first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      return page.locator("clover-viewer .clover-root");
    },
  },
  {
    // Among its pages Document offers no full screen; its full viewer does.
    what: "a page opened in Document's full viewer",
    open: async (page) => {
      await page.goto(`/?scene=document&content=${BOOK}`);
      const live = page.locator(".clover-template-document-live");
      await expect(live.locator(".clover-canvas")).toHaveAttribute(
        "data-status",
        "ready",
      );
      await live.locator(".clover-canvas-viewport").click();
      await expect(
        page.locator(".clover-template-document-column"),
      ).toHaveAttribute("data-expanded", "");
      return page.locator(".clover-root");
    },
  },
  {
    what: "a root the page's own rules size",
    open: async (page) => {
      await elements(
        page,
        `<clover-root class="mine" iiif-content="${BOOK}"><clover-label as="h2"></clover-label><clover-body style="height: 60vh"></clover-body><clover-items></clover-items></clover-root>`,
        `.mine { position: relative; z-index: 1; box-sizing: content-box;
           width: 80%; min-width: 10rem; max-width: 30rem;
           height: 30rem; min-height: 45rem; max-height: 20rem; margin: 2rem auto; }`,
      );
      return page.locator("clover-root.clover-root");
    },
  },
  {
    what: "a root sized by its own style",
    open: async (page) => {
      await elements(
        page,
        `<clover-root style="display: block; height: 30rem; min-height: 45rem; max-width: 30rem; margin: 2rem" iiif-content="${BOOK}"><clover-label as="h2"></clover-label><clover-body style="height: 60vh"></clover-body><clover-items></clover-items></clover-root>`,
      );
      return page.locator("clover-root.clover-root");
    },
  },
];

for (const { what, open } of FILLS) {
  test(`${what} is the window's size as it fills a short window`, async ({
    page,
  }) => {
    await page.setViewportSize(SHORT);
    await serveIIIF(page);
    await noFullscreenApi(page);
    const filled = await open(page);
    await fill(page, filled);
    await coversWindow(page, filled);
    // Over everything else on the page, as full screen is, and with no least size.
    await expect(filled).toHaveCSS("position", "fixed");
    await expect(filled).toHaveCSS("z-index", "2147483647");
    await expect(filled).toHaveCSS("min-width", "0px");
    await expect(filled).toHaveCSS("min-height", "0px");
  });
}
