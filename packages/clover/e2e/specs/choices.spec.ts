import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Locator, type Page, expect, test } from "@playwright/test";

import { manifestOf, serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * What a visitor chooses from is a group of native radios: the images of a Choice, a
 * recording's captions, a language, how a document's pages are laid out. An arrow key
 * chooses as it goes, on or back and around from either end to the other, and what it
 * reaches shows its focus (WCAG 2.4.7). Clover moves it (`ui/radioKeys`), in every
 * browser: a focus WebKit's own arrow keys move never matches `:focus-visible`, so in
 * Safari the ring went at the first of them (until 2026-12-22).
 */

const fixture = (name: string) => `https://fixtures.test/${name}.json`;

/** A Manifest of one page, titled and described in this many languages. */
const inLanguages = (count: number) => {
  const tags = ["en", "fr", "de", "es", "it", "pt", "ja", "fi"].slice(0, count);
  const words = (word: string) =>
    Object.fromEntries(tags.map((tag) => [tag, [`${word} ${tag}`]]));
  return {
    ...manifestOf(1),
    id: fixture(`in-${count}-languages`),
    label: words("Title"),
    summary: words("Summary"),
  };
};

/** Cookbook 0074, labeled in English alone, so a Transcript offers its languages itself. */
const captioned = () => {
  const manifest = JSON.parse(
    readFileSync(
      resolve(
        __dirname,
        "../../src/fixtures/iiif-cookbook/0074-multiple-language-captions.json",
      ),
      "utf8",
    ),
  );
  return {
    ...manifest,
    id: fixture("captioned-in-two-languages"),
    label: { en: manifest.label.en },
  };
};

/** A page with three comments on it. */
const commented = () => {
  const manifest = manifestOf(1, [1]);
  const [page] = manifest.items[0].annotations!;
  const [comment] = page.items;
  page.items = [1, 2, 3].map((number) => ({
    ...comment,
    id: `${page.id}/${number}`,
    body: { ...comment.body, value: `Comment ${number}` },
  }));
  return { ...manifest, id: fixture("with-three-comments") };
};

const MADE = [inLanguages(3), inLanguages(8), captioned(), commented()];

/** What the page asks for, from disk, or made here. */
async function serve(page: Page) {
  await serveIIIF(page);
  for (const manifest of MADE)
    await page.route(manifest.id, (route) =>
      route.fulfill({
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify(manifest),
      }),
    );
}

interface Choices {
  content: string;
  /** The template it is in, where not the Default. */
  template?: "document";
  /** Read in a `<clover-viewer>` too, which Preact draws. */
  element?: boolean;
  /** Where its radios are. */
  group: string;
  /** What opens it, where it is not in sight from the start: a menu, which takes focus. */
  opener?: (page: Page) => Locator;
  /** Its menu leaves the focus on what opened it, and Tab goes in. */
  byTab?: boolean;
  /** What has to be opened before it. */
  within?: string;
}

const button = (name: string) => (page: Page) =>
  page
    .locator("figure.clover-canvas")
    .getByRole("button", { name, exact: true });

const GROUPS: Record<string, Choices> = {
  "a Choice's images": {
    content: fixture("0033-choice"),
    group: ".clover-canvas-choice-menu",
    opener: button("Views"),
    element: true,
  },
  "a recording's captions": {
    content: fixture("0074-multiple-language-captions"),
    group: ".clover-canvas-transport-options",
    opener: button("Captions"),
    byTab: true,
    element: true,
  },
  "a resource's languages": {
    content: MADE[0].id,
    group: ".clover-about-languages",
  },
  "a resource's languages, folded": {
    content: MADE[1].id,
    group: ".clover-languages-menu",
    opener: (page) => page.locator(".clover-languages-button"),
  },
  "a Transcript's languages": {
    content: MADE[2].id,
    group: ".clover-transcript-languages",
    within: "Transcript",
  },
  "a document's page layout": {
    content:
      "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json",
    template: "document",
    element: true,
    group: ".clover-template-page-layout-menu",
    opener: (page) =>
      page
        .locator(".clover-template-page-layout-button")
        .filter({ visible: true })
        .first(),
  },
};

/** The Viewer over it, in React, or as an element alone on the elements' page. */
async function open(page: Page, choices: Choices, element: boolean) {
  const { content, template } = choices;
  if (!element) {
    await page.goto(`/?scene=${template ?? "viewer"}&content=${content}`);
    return;
  }
  await page.addInitScript(
    ([content, template]) =>
      addEventListener("DOMContentLoaded", () => {
        const viewer = document.createElement("clover-viewer");
        viewer.setAttribute("iiif-content", content);
        if (template) viewer.setAttribute("template", template);
        document.querySelector("main")!.replaceChildren(viewer);
      }),
    [content, template ?? ""],
  );
  await page.goto(ELEMENTS_URL);
}

const WALKS = Object.entries(GROUPS).flatMap(([name, choices]) => [
  { name, choices, element: false },
  ...(choices.element
    ? [{ name: `${name}, in a <clover-viewer>`, choices, element: true }]
    : []),
]);

for (const { name, choices, element } of WALKS)
  test(`${name}: the arrow keys choose, and the focus shows`, async ({
    page,
    browserName,
    isMobile,
  }, info) => {
    test.skip(isMobile, "a keyboard's keys");
    // The elements are one build, whichever React the harness has.
    test.skip(
      element && info.project.name === "react19",
      "the elements, checked once",
    );
    const { group, opener, byTab = !opener, within } = choices;
    await serve(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, choices, element);
    if (within) await page.getByRole("button", { name: within }).click();

    const radios = page.locator(`${group} input[type="radio"]`);
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    /** The radio in focus: its place in the group, and whether it is checked and shows it. */
    const focus = () =>
      radios.evaluateAll((all) => {
        const at = all.indexOf(document.activeElement as HTMLInputElement);
        if (at < 0) return { at };
        const { outlineStyle, opacity } = getComputedStyle(all[at]);
        return {
          at,
          checked: (all[at] as HTMLInputElement).checked,
          ring: outlineStyle !== "none" && opacity === "1",
        };
      });
    const press = async (key: string, at: number) => {
      await page.keyboard.press(key);
      await expect
        .poll(focus, { message: `${key}, to ${at + 1}` })
        .toEqual({ at, checked: true, ring: true });
    };
    /** Into the group by the keyboard, or as its menu takes the focus. */
    const enter = async () => {
      await expect(radios.first()).toBeAttached();
      if (byTab) await page.keyboard.press(tab);
      await expect.poll(async () => (await focus()).at).not.toBe(-1);
    };

    // Opened by a press, the first arrow key shows where the focus is.
    if (opener) {
      await opener(page).click();
      await enter();
      const { at } = await focus();
      await press(at ? "ArrowUp" : "ArrowDown", at ? at - 1 : 1);
      await page.keyboard.press("Escape");
      await expect(radios).toHaveCount(0);
      await opener(page).focus();
      await page.keyboard.press("Enter");
    } else {
      // A press on one chooses it, and shows no focus.
      const pressed = radios.nth(1);
      await page.locator(`${group} label`).nth(1).click();
      await expect(pressed).toBeChecked();
      await expect(pressed).toHaveCSS("outline-style", "none");
      await pressed.focus();
      await page.keyboard.press(`Shift+${tab}`);
    }
    await enter();

    // Down through all of them and around to the first; then around and back up.
    const count = await radios.count();
    expect(count).toBeGreaterThan(1);
    let { at } = await focus();
    expect(await focus()).toEqual({ at, checked: true, ring: true });
    for (const [key, by] of [
      ["ArrowDown", 1],
      ["ArrowUp", -1],
    ] as const)
      for (let keys = 0; keys <= count; keys += 1) {
        at = (at + by + count) % count;
        await press(key, at);
      }
    await press("ArrowRight", (at + 1) % count);
    await press("ArrowLeft", at);
  });

/*
 * A menu that leads somewhere, the Canvas's Annotations, only goes to what the same keys
 * reach (`ui/radioPick`). A script moves the focus there, which WebKit does not show,
 * unless asked, once a press has moved it: on the image, say, to drag it.
 */
test("the Annotations menu, the image pressed before it: an arrow key shows the focus", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's keys");
  await serve(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/?content=${MADE[3].id}`);
  const opener = button("Annotations")(page);
  await expect(opener).toBeVisible();
  // Beside the page, on the ground of its view, which takes the focus and shows none.
  const view = page.locator(".clover-canvas-viewport");
  const { x, y, height } = (await view.boundingBox())!;
  await page.mouse.click(x + 24, y + height / 2);
  await expect(view).toBeFocused();
  await expect(view).toHaveCSS("outline-style", "none");

  await opener.click();
  const radios = page.locator('.clover-canvas-menu input[type="radio"]');
  await expect(radios).toHaveCount(3);
  await expect(radios.first()).toBeFocused();
  for (const [key, to] of [
    ["ArrowDown", 1],
    ["ArrowDown", 2],
    ["ArrowUp", 1],
  ] as const) {
    await page.keyboard.press(key);
    await expect(radios.nth(to)).toBeFocused();
    await expect(radios.nth(to)).not.toHaveCSS("outline-style", "none");
  }
});
