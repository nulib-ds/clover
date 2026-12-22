import { type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * ReadMore's button opens the text under it, and cuts it short again, however the text is
 * cut and whenever it comes (WCAG 4.1.2): with React, 18 and 19, and as an element. Until
 * 2026-12-22 a cut in the text's own `style` stayed as the button said it was open, and in
 * React a part that waits for its Manifest was cut short with no button at all.
 */
const WORDS = "Words, and more words. ".repeat(40);
const CONTENT = "https://fixtures.test/long-label.json";
const MANIFEST = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: CONTENT,
  type: "Manifest",
  label: { en: [WORDS] },
  items: [],
};
/** Text cut to two lines, open or not: what a page writes that does not know better. */
const CLAMP =
  "display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden";

/** What is cut short, and how, as elements: `CUT` in the harness (`e2e/app/main.tsx`). */
const CUT = {
  clamp: {
    says: "a clamp in its own style",
    html: `<p style="${CLAMP}">${WORDS}</p>`,
  },
  height: {
    says: "a height in its own style",
    html: `<p style="height: 3em; overflow: hidden">${WORDS}</p>`,
  },
  "max-height": {
    says: "a maximum height in its own style",
    html: `<p style="max-height: 3em; overflow: hidden">${WORDS}</p>`,
  },
  css: {
    says: "the page's CSS",
    html: `<p class="note">${WORDS}</p>`,
  },
  label: {
    says: "the page's CSS, a Label that waits for its Manifest",
    html: `<clover-label class="note"></clover-label>`,
  },
  "label-style": {
    says: "a maximum height in its own style, a Label",
    html: `<clover-label style="max-height: 3em; overflow: hidden"></clover-label>`,
  },
  value: {
    says: "the page's CSS, a Value",
    html: `<clover-value class="note" value='{"en":["${WORDS}"]}'></clover-value>`,
  },
  "value-style": {
    says: "a maximum height in its own style, a Value",
    html: `<clover-value style="max-height: 3em; overflow: hidden" value='{"en":["${WORDS}"]}'></clover-value>`,
  },
  own: {
    says: "the page's CSS, a component of the page's that passes on nothing",
    html: null,
  },
} as const;

/** The text in a ReadMore, and how much of it shows. */
const textIn = (page: Page) => page.locator(".clover-read-more > :first-child");
const shown = (page: Page) =>
  textIn(page).evaluate((node) => ({
    height: node.clientHeight,
    cut: node.scrollHeight > node.clientHeight + 1,
  }));

/** How far under the text its button is, the text's own margin aside. */
const under = (page: Page) =>
  page.locator(".clover-read-more").evaluate((box) => {
    const [text, button] = box.children;
    return (
      button.getBoundingClientRect().top -
      text.getBoundingClientRect().bottom -
      parseFloat(getComputedStyle(text).marginBottom)
    );
  });

async function open(page: Page, flavor: string, key: keyof typeof CUT) {
  await serveIIIF(page);
  // Late, as from the web: what waits for it shows nothing at first.
  await page.route(CONTENT, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.fulfill({
      json: MANIFEST,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  if (flavor === "react") {
    await page.goto(`/?scene=read-more&cut=${key}&content=${CONTENT}`);
    return;
  }
  await page.addInitScript(
    ([html, clamp]) =>
      addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = `.note { ${clamp} }`;
        document.head.append(style);
        document.querySelector("main")!.innerHTML = html;
      }),
    [
      `<clover-root iiif-content="${CONTENT}"><clover-read-more>${CUT[key].html}</clover-read-more><button type="button">After the text</button></clover-root>`,
      CLAMP,
    ],
  );
  await page.goto(ELEMENTS_URL);
}

for (const flavor of ["react", "elements"]) {
  for (const key of Object.keys(CUT) as (keyof typeof CUT)[]) {
    if (flavor === "elements" && !CUT[key].html) continue;
    test(`${flavor}: opens text cut short by ${CUT[key].says}, and cuts it again, by keyboard`, async ({
      page,
    }, info) => {
      // The elements are one build, whichever React the harness has.
      test.skip(
        flavor === "elements" && info.project.name === "react19",
        "the elements, checked once",
      );
      await open(page, flavor, key);
      const more = page.getByRole("button", { name: "Read more" });
      const less = page.getByRole("button", { name: "Read less" });
      await expect(more).toHaveAttribute("aria-expanded", "false");
      const before = await shown(page);
      expect(before.cut).toBe(true);
      // `--clover-space-xs`, 0.382rem, in React and as an element.
      expect(await under(page)).toBeCloseTo(6.1, 0);

      await more.focus();
      await page.keyboard.press("Enter");
      await expect(less).toBeFocused();
      await expect(less).toHaveAttribute("aria-expanded", "true");
      expect((await shown(page)).cut).toBe(false);
      expect(await textIn(page).getAttribute("id")).toBe(
        await less.getAttribute("aria-controls"),
      );

      await page.keyboard.press("Enter");
      await expect(more).toBeFocused();
      await expect(more).toHaveAttribute("aria-expanded", "false");
      expect(await shown(page)).toEqual(before);
    });
  }
}

test("elements: one the page hides is not shown", async ({ page }, info) => {
  test.skip(info.project.name === "react19", "the elements, checked once");
  await open(page, "elements", "clamp");
  await expect(page.getByRole("button", { name: "Read more" })).toBeVisible();
  const element = page.locator("clover-read-more");
  await element.evaluate((node: HTMLElement) => (node.hidden = true));
  await expect(element).toBeHidden();
  await expect(page.getByRole("button", { name: "Read more" })).toHaveCount(0);
});
