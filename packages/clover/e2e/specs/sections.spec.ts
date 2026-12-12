import { expect, type Locator, type Page, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";

/*
 * The accordion in a narrow pane of a height of its own (`?scene=panel`): a site's own
 * sections, long named, each a list of links. Where the pane leaves the open section
 * room, it scrolls in a box of its own between the headings (`data-fit`); where it does
 * not, the sections run on and the pane scrolls. JSDOM lays nothing out, so this is
 * where the room is measured and focus is walked.
 */

/** WCAG 1.4.12's spacing, as its Understanding document's bookmarklet sets it. */
const SPACING = `
  * {
    line-height: 1.5 !important;
    letter-spacing: 0.12em !important;
    word-spacing: 0.16em !important;
  }
  p { margin-bottom: 2em !important; }
`;

async function open(page: Page, spaced: boolean) {
  await serveIIIF(page);
  await page.goto("/?scene=panel");
  if (spaced) await page.addStyleTag({ content: SPACING });
  await expect(
    page.getByRole("button", { name: "Notes on this work" }),
  ).toBeVisible();
}

/**
 * The pane's height (24rem, to start). Spaced, the labels wrap, and 22rem leaves the open
 * box too little in any window: the Panel's inset, around the sections, is the window's
 * (16px in a phone's, 26px in a desktop's, where 24rem leaves too little already).
 */
function tall(page: Page, height: string) {
  return page
    .getByTestId("pane")
    .evaluate((node, height) => (node.style.height = height), height);
}

/** The open section's box. */
const openBox = (page: Page) =>
  page.locator(
    '.clover-sections-item[data-open="true"] > .clover-sections-panel',
  );

/** Each heading's top and bottom. */
const edges = (page: Page) =>
  page.locator(".clover-sections-heading").evaluateAll((nodes) =>
    nodes.map((node) => {
      const { top, bottom } = node.getBoundingClientRect();
      return { top, bottom };
    }),
  );

/** How far, in px, any heading covers the element: 0 when none does. */
function covered(element: Locator) {
  return element.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const overlaps = [
      ...document.querySelectorAll(".clover-sections-heading"),
    ].map((heading) => {
      const { top, bottom } = heading.getBoundingClientRect();
      return Math.min(box.bottom, bottom) - Math.max(box.top, top);
    });
    return Math.max(0, ...overlaps);
  });
}

/**
 * How far, in px, the element runs past what shows it: the boxes around it that clip
 * their content, and the window.
 */
function cut(element: Locator) {
  return element.evaluate((node) => {
    const box = node.getBoundingClientRect();
    let top = 0;
    let bottom = window.innerHeight;
    for (let at = node.parentElement; at; at = at.parentElement) {
      if (getComputedStyle(at).overflowY === "visible") continue;
      const port = at.getBoundingClientRect().top + at.clientTop;
      top = Math.max(top, port);
      bottom = Math.min(bottom, port + at.clientHeight);
    }
    return Math.max(0, top - box.top, box.bottom - bottom);
  });
}

/**
 * Focused, all of it in sight (within a pixel: a scroll stops on whole pixels, an
 * element's edge may not), and under no heading.
 */
async function inSight(element: Locator) {
  await expect(element).toBeFocused();
  await expect(element).toBeInViewport();
  expect(await cut(element)).toBeLessThan(1);
  expect(await covered(element)).toBeLessThanOrEqual(0.5);
}

for (const spaced of [false, true]) {
  test(`focus in the open section shows whole in its box${spaced ? ", text spaced" : ""} (WCAG 2.4.11, 2.1.1)`, async ({
    page,
    browserName,
  }) => {
    // Safari's Tab skips links unless the reader turns that on; Option+Tab reaches them.
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    await open(page, spaced);
    if (spaced) await tall(page, "28rem");
    await expect(page.locator(".clover-sections")).toHaveAttribute(
      "data-fit",
      "",
    );
    const section = page.getByRole("region", { name: "Notes on this work" });
    const links = section.getByRole("link");
    const count = await links.count();
    expect(count).toBe(24);

    await page.getByRole("button", { name: "Notes on this work" }).focus();
    // The box first: a stop of its own while it scrolls, as a tab panel is.
    await page.keyboard.press(tab);
    await expect(section).toBeFocused();
    for (let index = 0; index < count; index++) {
      await page.keyboard.press(tab);
      await inSight(links.nth(index));
    }
    // On to the next heading, in sight under the box all along, and back up.
    await page.keyboard.press(tab);
    await expect(
      page.getByRole("button", { name: "Provenance notes" }),
    ).toBeFocused();
    for (let index = count - 1; index >= 0; index--) {
      await page.keyboard.press(`Shift+${tab}`);
      await inSight(links.nth(index));
    }
    await page.keyboard.press(`Shift+${tab}`);
    await expect(section).toBeFocused();
    // Only the box moved: the pane, and so the headings, stayed where they are.
    expect(
      await page.getByTestId("pane").evaluate((node) => node.scrollTop),
    ).toBe(0);
  });
}

test("the open section scrolls between the headings, which stay where they are", async ({
  page,
}) => {
  await open(page, false);
  await page.getByRole("button", { name: "Provenance notes" }).click();
  const box = openBox(page);
  const rest = await edges(page);
  const shown = await box.evaluate((node) => {
    const { top, bottom } = node.getBoundingClientRect();
    return { top, bottom, scrolls: node.scrollHeight > node.clientHeight };
  });
  expect(shown.scrolls).toBe(true);
  // Its heading over it and the next under it: nothing in it is ever under a heading.
  expect(shown.top).toBeGreaterThanOrEqual(rest[1].bottom - 0.5);
  expect(shown.bottom).toBeLessThanOrEqual(rest[2].top + 0.5);
  rest.slice(1).forEach((edge, index) => {
    expect(edge.top).toBeGreaterThanOrEqual(rest[index].bottom - 0.5);
  });
  // The pane holds them all, so it has nothing to scroll.
  expect(
    await page
      .getByTestId("pane")
      .evaluate((node) => node.scrollHeight - node.clientHeight),
  ).toBeLessThanOrEqual(1);
  // However far and fast the box goes, the headings hold still.
  for (const at of [0.5, 1, 0]) {
    await box.evaluate(
      (node, at) =>
        node.scrollTo({
          top: at * (node.scrollHeight - node.clientHeight),
          behavior: "instant",
        }),
      at,
    );
    expect(await edges(page)).toEqual(rest);
  }
});

test("the wheel over a heading leaves the open box where it is", async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(
    browserName === "webkit" && isMobile,
    "Mobile WebKit has no wheel to send, as an iPhone has no trackpad",
  );
  await open(page, false);
  const box = openBox(page);
  const heading = (await page
    .locator(".clover-sections-heading")
    .nth(1)
    .boundingBox())!;
  await page.mouse.move(
    heading.x + heading.width / 2,
    heading.y + heading.height / 2,
  );
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(300);
  expect(await box.evaluate((node) => node.scrollTop)).toBe(0);

  // Over the box, the wheel scrolls it.
  const inside = (await box.boundingBox())!;
  await page.mouse.move(
    inside.x + inside.width / 2,
    inside.y + inside.height / 2,
  );
  await page.mouse.wheel(0, 200);
  await expect
    .poll(() => box.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(0);
});

test("a pane too short for the open section's box lets the sections run on (WCAG 2.4.11, 1.4.12)", async ({
  page,
  browserName,
}) => {
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await open(page, true);
  await tall(page, "22rem");
  const list = page.locator(".clover-sections");
  // The wrapped labels would leave the open box under two lines.
  await expect(list).not.toHaveAttribute("data-fit");
  const section = page.getByRole("region", { name: "Notes on this work" });
  // All of it shows, so it is no stop of its own.
  await expect(section).not.toHaveAttribute("tabindex");

  // The pane scrolls instead, and brings focus whole into view: Firefox's own leaves a
  // link in sight in part where it is.
  const links = section.getByRole("link");
  await page.getByRole("button", { name: "Notes on this work" }).focus();
  for (let index = 0; index < 24; index++) {
    await page.keyboard.press(tab);
    await inSight(links.nth(index));
  }
  for (let index = 22; index >= 0; index--) {
    await page.keyboard.press(`Shift+${tab}`);
    await inSight(links.nth(index));
  }

  // Room again, and the open section has its box again.
  await page.getByTestId("pane").evaluate((node) => node.scrollTo({ top: 0 }));
  await tall(page, "28rem");
  await expect(list).toHaveAttribute("data-fit", "");
  await expect(section).toHaveAttribute("tabindex", "0");
});

test("what is scrolled to in the open section shows whole in its box", async ({
  page,
}) => {
  await open(page, false);
  const links = page
    .getByRole("region", { name: "Notes on this work" })
    .getByRole("link");
  const box = openBox(page);
  // A Transcript's current cue is brought into view so, without focus.
  for (const [scroll, index] of [
    [0, 23],
    [1e6, 0],
  ] as const) {
    await box.evaluate(
      (node, top) => node.scrollTo({ top, behavior: "instant" }),
      scroll,
    );
    await links
      .nth(index)
      .evaluate((node) => node.scrollIntoView({ block: "nearest" }));
    expect(await cut(links.nth(index))).toBeLessThan(1);
    expect(await covered(links.nth(index))).toBeLessThanOrEqual(0.5);
  }
  expect(
    await page.getByTestId("pane").evaluate((node) => node.scrollTop),
  ).toBe(0);
});

test("a label wraps, and each heading keeps the height it needs (WCAG 1.4.12)", async ({
  page,
}) => {
  await open(page, true);
  await tall(page, "28rem");
  await expect(page.locator(".clover-sections")).toHaveAttribute(
    "data-fit",
    "",
  );
  const labels = page.locator(".clover-sections-label");

  // Every label whole: none runs past its box or is cut, and the longest wrap.
  const shown = await labels.evaluateAll((nodes) =>
    nodes.map((node) => {
      const style = getComputedStyle(node);
      return {
        text: node.textContent,
        cut: node.scrollWidth > node.clientWidth + 0.5,
        ellipsis: style.textOverflow === "ellipsis",
        lines: Math.round(
          node.getBoundingClientRect().height / parseFloat(style.lineHeight),
        ),
      };
    }),
  );
  expect(shown.map(({ cut, ellipsis }) => cut || ellipsis)).toEqual([
    false,
    false,
    false,
    false,
  ]);
  const lines = Object.fromEntries(
    shown.map((label) => [label.text, label.lines]),
  );
  expect(lines["Notes on this work"]).toBeGreaterThan(1);
  expect(lines["Map"]).toBe(1);

  // Open the second: two headings over its box, two under it.
  await page.getByRole("button", { name: "Provenance notes" }).click();
  const at = await edges(page);
  const box = await openBox(page).evaluate((node) => {
    const { top, bottom } = node.getBoundingClientRect();
    return { top, bottom };
  });
  const near = (a: number, b: number) =>
    expect(Math.abs(a - b)).toBeLessThan(1);
  // Each touching the next, the box between the second and the third: no overlap.
  near(at[1].top, at[0].bottom);
  near(box.top, at[1].bottom);
  expect(box.bottom).toBeLessThanOrEqual(at[2].top + 0.5);
  near(at[3].top, at[2].bottom);
  // The wrapped heading is the taller.
  expect(at[0].bottom - at[0].top).toBeGreaterThan(at[2].bottom - at[2].top);
});
