import { type Locator, type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import {
  type PageOf,
  paintedBy,
  pdfAt,
  pdfOf,
  serveManifests,
  violations,
} from "./pdfs";
import { ELEMENTS_URL } from "./split-reader";

/*
 * A PDF's seek bar (`src/components/Pdf/PdfSeek.tsx`) as a browser has it: any page by a
 * press, a drag, a key or its two buttons, the small picture of the page there, and the room
 * it leaves for the pages, for what a layout has under it, and in a short or a narrow view.
 */

/** Pages of a PDF, each with its number in words, and a link along its very foot. */
const numbered = (count: number) =>
  Array.from({ length: count }, (_, at): PageOf => {
    const page = at + 1;
    return {
      words: [
        [`Page ${page} of a PDF written here`, 60, 760],
        [`The foot of ${page}`, 60, 6],
      ],
      links: [[`https://example.org/foot/${page}`, [60, 2, 600, 19]]],
    };
  });
const PDFS = {
  pages: pdfOf(numbered(40)),
  // The first four by Roman numerals, and the rest an appendix's, in the PDF's own labels.
  labeled: pdfOf(
    numbered(12),
    "en-US) /PageLabels << /Nums [0 << /S /r >> 4 << /P (Appendix of tables ) /S /D >>] >> /X (x",
  ),
};
const PAGES = paintedBy(pdfAt("pages"));

const slider = (page: Page) =>
  page.getByRole("slider", { name: "Page", exact: true });
const turn = (page: Page, name: "Previous page" | "Next page") =>
  page.getByRole("button", { name, exact: true });
const bar = (page: Page) => page.locator(".clover-pdf-seek");
const popover = (page: Page) => page.locator(".clover-pdf-rail > .clover-tip");
/** Put away by Escape it is unseen and takes no pointer, whether or not one is still on the rail. */
const isAway = (page: Page) =>
  expect
    .poll(() =>
      popover(page).evaluateAll((tips) =>
        tips.every((tip) => {
          const { opacity, pointerEvents } = getComputedStyle(tip);
          return opacity === "0" && pointerEvents === "none";
        }),
      ),
    )
    .toBe(true);
const pages = (page: Page) =>
  page.locator(".clover-pdf > .clover-canvas-viewport");

const inReact = async (page: Page, content: string, scene = "pdf") => {
  await page.goto(`/?scene=${scene}&content=${encodeURIComponent(content)}`);
  await expect(bar(page)).toBeVisible();
};
const asElement = async (page: Page, content: string) => {
  await page.addInitScript(
    (html) =>
      addEventListener("DOMContentLoaded", () => {
        document.querySelector("main")!.innerHTML = html;
      }),
    `<div style="height: 60vh"><clover-pdf iiif-content="${content.replace(/&/g, "&amp;")}"></clover-pdf></div>`,
  );
  await page.goto(ELEMENTS_URL);
  await expect(bar(page)).toBeVisible();
};

/** The page whose top is at the line the first page's is at, under the controls, from 1. */
const pageAtTop = (page: Page) =>
  pages(page).evaluate((view) => {
    const line =
      view.getBoundingClientRect().top +
      parseFloat(getComputedStyle(view).paddingTop);
    return (
      [...view.querySelectorAll(".clover-pdf-page")].findIndex(
        (each) => each.getBoundingClientRect().bottom > line + 1,
      ) + 1
    );
  });
/** The bar has a page as the one in view, and so do the pages. */
const isAt = async (page: Page, at: number, count = 40) => {
  await expect(slider(page)).toHaveAttribute(
    "aria-valuetext",
    `${at} / ${count}`,
  );
  await expect(page.locator(".clover-pdf-place > :first-child")).toHaveText(
    `${at} / ${count}`,
  );
  await expect.poll(() => pageAtTop(page)).toBe(at);
};
const placeOf = async (page: Page) => Number(await slider(page).inputValue());

/** A place along the slider, a share of the way. */
const along = async (page: Page, share: number) => {
  const { x, y, width, height } = (await slider(page).boundingBox())!;
  return { x: x + width * share, y: y + height / 2 };
};
/** One box is inside another, to a part of a pixel. */
const isInside = async (inner: Locator, outer: Locator) => {
  const [a, b] = [(await inner.boundingBox())!, (await outer.boundingBox())!];
  return (
    a.x >= b.x - 0.5 &&
    a.y >= b.y - 0.5 &&
    a.x + a.width <= b.x + b.width + 0.5 &&
    a.y + a.height <= b.y + b.height + 0.5
  );
};

test.beforeEach(async ({ page }, { project, title }) => {
  test.skip(
    project.name === "react19" && title.includes("<"),
    "the elements, once",
  );
  await serveIIIF(page);
  await serveManifests(page, PDFS);
});

for (const [where, open] of [
  ["in React", inReact],
  ["as a <clover-pdf>", asElement],
] as const)
  test(`any page ${where} by a press, a drag, a key or a button, focus left where it is (WCAG 2.1.1, 2.4.3, 2.5.7)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a mouse's and a keyboard's");
    await open(page, PAGES);
    await isAt(page, 1);
    await expect(turn(page, "Previous page")).toBeDisabled();

    // Pressed halfway, then dragged on, the pages go with it.
    const half = await along(page, 0.5);
    await page.mouse.move(half.x, half.y);
    await page.mouse.down();
    await expect.poll(() => placeOf(page)).toBeGreaterThan(18);
    const pressed = await placeOf(page);
    expect(pressed).toBeLessThan(23);
    await isAt(page, pressed);
    const on = await along(page, 0.75);
    await page.mouse.move(on.x, on.y - 60, { steps: 8 });
    await expect.poll(() => placeOf(page)).toBeGreaterThan(28);
    const dragged = await placeOf(page);
    await page.mouse.up();
    await isAt(page, dragged);

    // Its keys: Down and Page Down go on, as the pages run.
    await slider(page).focus();
    for (const [key, at] of [
      ["Home", 1],
      ["ArrowRight", 2],
      ["ArrowDown", 3],
      ["PageDown", 7],
      ["ArrowLeft", 6],
      ["ArrowUp", 5],
      ["PageUp", 1],
      ["End", 40],
      ["PageDown", 40],
    ] as const) {
      await page.keyboard.press(key);
      await isAt(page, at);
      await expect(slider(page)).toBeFocused();
    }
    expect(await page.evaluate(() => scrollY)).toBe(0);

    // A page back and on, said as it is not where focus is (WCAG 4.1.3).
    await expect(turn(page, "Next page")).toBeDisabled();
    const status = page.locator('.clover-pdf > [role="status"]');
    await expect(status).toHaveText("");
    await turn(page, "Previous page").focus();
    await page.keyboard.press("Enter");
    await isAt(page, 39);
    await expect(status).toHaveText("39 / 40");
    await expect(turn(page, "Previous page")).toBeFocused();
    await turn(page, "Next page").focus();
    await page.keyboard.press("Enter");
    await isAt(page, 40);
    // Gone as far as it goes, it keeps focus.
    await expect(turn(page, "Next page")).toBeDisabled();
    await expect(turn(page, "Next page")).toBeFocused();

    // And the bar goes with the pages, scrolled over it or over them.
    const over = (await turn(page, "Next page").boundingBox())!;
    await page.mouse.move(over.x + over.width / 2, over.y + over.height / 2);
    await page.mouse.wheel(0, -4000);
    await expect.poll(() => placeOf(page)).toBeLessThan(39);
    await expect
      .poll(async () => (await pageAtTop(page)) === (await placeOf(page)))
      .toBe(true);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

/*
 * Chromium and Safari scroll the pages bit by bit for a key, and go on with what is left of
 * that from wherever they are put meanwhile.
 */
test("it rests on the page it goes to, though a key's scroll of the pages is still going on", async ({
  page,
}) => {
  await inReact(page, PAGES);
  for (let times = 0; times < 3; times++) {
    await pages(page).focus();
    await page.keyboard.press("End");
    await expect
      .poll(() => placeOf(page), { intervals: [10] })
      .toBeGreaterThan(1);
    await slider(page).focus();
    await page.keyboard.press("Home");
    // Longer than any key's scroll.
    await page.waitForTimeout(800);
    await isAt(page, 1);
    expect(await pages(page).evaluate(({ scrollTop }) => scrollTop)).toBe(0);
  }
});

// Tailwind's reset is a page's own: nothing marked `hidden` takes room there, whatever Clover says.
test("its rail never moves from under a finger as the count grows, on a page with Tailwind's reset too", async ({
  page,
}) => {
  await inReact(page, PAGES);
  await page.addStyleTag({
    content: `[hidden]:where(:not([hidden="until-found"])) { display: none !important }`,
  });
  const rail = async () => {
    const { x, width } = (await slider(page).boundingBox())!;
    return [x, width];
  };
  const first = await rail();
  await slider(page).focus();
  for (const [key, at] of [
    ["End", 40],
    ["Home", 1],
  ] as const) {
    await page.keyboard.press(key);
    await isAt(page, at);
    expect(await rail()).toEqual(first);
  }
});

test("the page pointed at shows as a small picture with its name, stays while pointed at, and goes at Escape (WCAG 1.4.13)", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a pointer that hovers");
  await inReact(page, paintedBy(pdfAt("labeled")));
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "i 1 / 12");
  const { x, y } = await along(page, 0.997);
  await page.mouse.move(x, y);
  await expect(popover(page)).toBeVisible();
  await expect(popover(page)).toHaveText(/^Appendix of tables 8\s?12\s\/\s12$/);
  // The page as it looks, and not a blank one.
  const picture = popover(page).locator("canvas");
  await expect(picture).toBeVisible();
  expect(
    await picture.evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const { data } = canvas
        .getContext("2d")!
        .getImageData(0, 0, width, height);
      return data.some((tone, at) => at % 4 < 3 && tone < 200);
    }),
  ).toBe(true);
  // Only pointed at, it is not gone to.
  expect(await placeOf(page)).toBe(1);
  expect(await violations(page)).toEqual([]);

  // A pointer goes onto it, and it stays as it is.
  const box = (await popover(page).boundingBox())!;
  await page.mouse.move(x, box.y + box.height / 2, { steps: 6 });
  await expect(popover(page)).toBeVisible();
  await expect(popover(page)).toContainText("Appendix of tables 8");
  await page.keyboard.press("Escape");
  await isAway(page);
  await page.mouse.move(x, 5);
  await expect(popover(page)).toHaveCount(0);
  // It is back as the pointer is, and goes with it.
  await page.mouse.move(x, y);
  await expect(popover(page)).toHaveCSS("opacity", "1");
  await page.mouse.move(x, 5);
  await expect(popover(page)).toHaveCount(0);

  // From the keyboard it is the page gone to, over the thumb, until focus goes on.
  await slider(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(popover(page)).toHaveText(/^ii\s?2\s\/\s12$/);
  await expect(popover(page).locator("canvas")).toBeVisible();
  await page.keyboard.press("Escape");
  await isAway(page);
  await expect(slider(page)).toBeFocused();
});

for (const [size, width, height] of [
  ["short", 700, 340],
  ["narrow", 320, 480],
  ["short and narrow", 320, 256],
] as const)
  test(`in a ${size} view, the bar fits, its targets are large enough, and its picture is whole (WCAG 1.4.10, 1.4.12, 2.5.8)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a pointer that hovers");
    await page.setViewportSize({ width, height });
    await inReact(page, paintedBy(pdfAt("labeled")));
    const view = page.locator(".clover-pdf");
    expect(await isInside(bar(page), view)).toBe(true);
    for (const target of [
      slider(page),
      turn(page, "Previous page"),
      turn(page, "Next page"),
    ]) {
      expect(await isInside(target, bar(page))).toBe(true);
      const box = (await target.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
    // At its end, where the name is long and there is least room beside it, text spaced out too.
    for (const spaced of ["", "0.12em"]) {
      if (spaced)
        await page.addStyleTag({
          content: `* { line-height: 1.5 !important; letter-spacing: ${spaced} !important; word-spacing: 0.16em !important }`,
        });
      const { x, y } = await along(page, 0.997);
      await page.mouse.move(x, 1);
      await page.mouse.move(x, y);
      await expect(popover(page)).toContainText("Appendix of tables 8");
      await expect.poll(() => isInside(popover(page), view)).toBe(true);
      // The page's place shows whole, or not at all.
      const room = page.locator(".clover-pdf-place-room");
      const place = page.locator(".clover-pdf-place");
      const { y: top, height: tall } = (await room.boundingBox())!;
      if ((await place.boundingBox())!.y < top + tall - 0.5)
        expect(await isInside(place, room)).toBe(true);
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
  });

test("the last page, and a link at its foot that takes focus, end clear of the bar (WCAG 2.4.11)", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's");
  await inReact(page, PAGES);
  await slider(page).focus();
  await page.keyboard.press("End");
  await isAt(page, 40);
  const link = page.getByRole("link", { name: "The foot of 40", exact: true });
  await expect(link).toBeVisible();
  await pages(page).evaluate((view) => (view.scrollTop = view.scrollHeight));
  const { y: top } = (await bar(page).boundingBox())!;
  const foot = async (what: Locator) => {
    const box = (await what.boundingBox())!;
    return box.y + box.height;
  };
  await expect
    .poll(() => foot(page.locator(".clover-pdf-page").last()))
    .toBeLessThan(top);
  // One further up, whose foot is under the bar as Tab comes to it.
  const other = page.getByRole("link", { name: "The foot of 39", exact: true });
  await pages(page).evaluate((view, name) => {
    const under = [...view.querySelectorAll("a")].find(
      (each) => each.getAttribute("aria-label") === name,
    )!;
    const { bottom } = view.getBoundingClientRect();
    view.scrollTop -= bottom - under.getBoundingClientRect().bottom - 4;
  }, "The foot of 39");
  await expect.poll(() => foot(other)).toBeGreaterThan(top);
  await other.focus();
  await expect.poll(() => foot(other)).toBeLessThan(top);
});

test("in Document's full viewer it is over the way back and the pager, and its keys go through the PDF alone", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's");
  await page.goto(
    `/?scene=document&content=${encodeURIComponent(paintedBy(pdfAt("pages"), "picture"))}`,
  );
  // Among Document's pages it is held still, one picture, with nothing to go through it by.
  const held = pages(page);
  await expect(held).toHaveRole("img");
  await expect(bar(page)).toHaveCount(0);
  await held.focus();
  await page.keyboard.press("Enter");
  await expect(bar(page)).toBeVisible();
  const back = page.getByRole("button", { name: /^Back to / });
  await expect(back).toBeVisible();
  const { y, height } = (await bar(page).boundingBox())!;
  expect(y + height).toBeLessThanOrEqual((await back.boundingBox())!.y);

  await slider(page).focus();
  for (const [key, at] of [
    ["PageDown", 5],
    ["End", 40],
    ["PageDown", 40],
    ["ArrowDown", 40],
    ["Home", 1],
    ["PageUp", 1],
  ] as const) {
    await page.keyboard.press(key);
    await isAt(page, at);
  }
  // It is still the PDF, and still open.
  await expect(pages(page)).toHaveAccessibleName("Canvas 1, pages");

  // Escape puts its picture away, and pressed again goes back among the pages.
  await expect(popover(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await isAway(page);
  await expect(bar(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar(page)).toHaveCount(0);
  await expect(held).toHaveRole("img");
  await expect(held).toBeFocused();
});

test("in a Viewer it goes through the PDF, and Items from one Canvas to the next", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's");
  await inReact(page, paintedBy(pdfAt("pages"), pdfAt("labeled")), "viewer");
  await slider(page).focus();
  await page.keyboard.press("End");
  await isAt(page, 40);
  await expect(turn(page, "Next page")).toBeDisabled();
  await expect(pages(page)).toHaveAccessibleName("Canvas 1, pages");
  // Another Canvas has a bar of its own, at its first page.
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(pages(page)).toHaveAccessibleName("Canvas 2, labeled");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "i 1 / 12");
  await expect(slider(page)).toHaveAttribute("max", "12");
});

test("on a page written right to left, its thumb, its picture and its keys go one way", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a pointer that hovers");
  await page.addInitScript(() =>
    addEventListener("DOMContentLoaded", () => {
      document.documentElement.dir = "rtl";
    }),
  );
  await inReact(page, PAGES);
  const near = await along(page, 0.25);
  await page.mouse.click(near.x, near.y);
  const at = await placeOf(page);
  expect(at).toBeGreaterThan(8);
  expect(at).toBeLessThan(13);
  // Over the thumb, which is where it was pressed.
  await expect(popover(page)).toBeVisible();
  await expect
    .poll(async () => {
      const { x, width } = (await popover(page).boundingBox())!;
      return Math.abs(x + width / 2 - near.x);
    })
    .toBeLessThan(12);
  // Safari focuses no slider as it is pressed.
  await slider(page).focus();
  await page.keyboard.press("ArrowRight");
  await isAt(page, at + 1);
  await page.keyboard.press("ArrowLeft");
  await isAt(page, at);
});

test("a finger along it goes through the pages, and shows the one it is on", async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile, "a phone's");
  await inReact(page, PAGES);
  // Nothing between the finger and the rail keeps its drag for a scroll.
  expect(
    await slider(page).evaluate((input) => getComputedStyle(input).touchAction),
  ).toBe("none");
  await turn(page, "Next page").tap();
  await isAt(page, 2);
  // Only Chromium's input can be driven as a finger's.
  if (browserName !== "chromium") return;
  const cdp = await page.context().newCDPSession(page);
  const touch = async (type: string, share?: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: share === undefined ? [] : [await along(page, share)],
    });
  await touch("touchStart", 0.3);
  for (const share of [0.4, 0.5, 0.6, 0.7]) await touch("touchMove", share);
  await expect.poll(() => placeOf(page)).toBeGreaterThan(26);
  await expect(popover(page)).toBeVisible();
  await expect(popover(page)).toHaveText(
    new RegExp(`^${await placeOf(page)}\\s/\\s40$`),
  );
  await touch("touchEnd");
  const at = await placeOf(page);
  await isAt(page, at);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("in forced colors, the bar, its rail and its thumb show in the system's own (WCAG 1.4.11)", async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile, "as on a computer");
  test.skip(
    browserName === "webkit",
    "WebKit answers the query, and forces no color",
  );
  await page.emulateMedia({ forcedColors: "active", colorScheme: "light" });
  await inReact(page, PAGES);
  const half = await along(page, 0.5);
  await page.mouse.click(half.x, half.y);
  await page.mouse.move(half.x, 1);
  await expect(popover(page)).toHaveCount(0);
  /** How many tones as dark as text there are across the bar, on a line down through a page's place. */
  const marks = async (at: number) => {
    const rail = (await slider(page).boundingBox())!;
    // The thumb's middle goes no nearer to either end than half of it.
    const x = rail.x + 6 + ((rail.width - 12) * (at - 1)) / 39;
    const { y, height } = (await bar(page).boundingBox())!;
    const shot = await page.screenshot({
      clip: { x: Math.round(x), y: y - 3, width: 1, height: height + 6 },
    });
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data: read } = context.getImageData(
        0,
        0,
        image.width,
        image.height,
      );
      const tones = Array.from({ length: read.length / 4 }, (_, at) =>
        read[4 * at] + read[4 * at + 1] + read[4 * at + 2] < 200 ? 1 : 0,
      );
      // Each run of them, once.
      return tones.filter((tone, at) => tone && !tones[at - 1]).length;
    }, shot.toString("base64"));
  };
  // Ahead of the thumb: the bar's two edges, and the rail's two between them.
  expect(await marks(35)).toBe(4);
  // Through the thumb: the edges, and it whole.
  expect(await marks(await placeOf(page))).toBe(3);
});
