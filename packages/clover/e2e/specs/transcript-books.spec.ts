import { type Locator, type Page, expect, test } from "@playwright/test";

import { manifestOf, openPanel, serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * A book with its Transcript: the words of every page in view, each page's under its
 * Canvas's label where a spread has two, from its plain-text file or its OCR
 * (`supplementing` text on regions), with React and as elements. Until 2026-12-22 a spread
 * showed its first page's text alone, with no sign of the second's, and a page with OCR
 * showed nothing.
 */
const HOST = "https://fixtures.test/book";
/** Pages with nothing written on them: the first of a spread, and the last, by itself. */
const BLANK = [6, 8];
const LINES = 60;

/** A page's OCR by line, the third page's in French. */
const ocrOf = (page: number) => ({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: `${HOST}/ocr/${page}.json`,
  type: "AnnotationPage",
  items: Array.from({ length: LINES }, (_, line) => ({
    id: `${HOST}/ocr/${page}.json#${line + 1}`,
    type: "Annotation",
    motivation: "supplementing",
    textGranularity: "line",
    body: {
      type: "TextualBody",
      format: "text/plain",
      language: page === 3 ? "fr" : "en",
      value: `Page ${page}, ligne ${line + 1}`,
    },
    target: `${manifestOf(8).items[page - 1].id}#xywh=100,${100 + line * 20},800,16`,
  })),
});

/**
 * Eight pages, a cover and then spreads: with their OCR in annotation pages of their own,
 * loaded as the pages turn (`ocr`), or each with a text file (`text`), the second page's
 * in Arabic. `rtl`: read from right to left.
 */
const bookOf = (kind: string) => {
  const manifest = manifestOf(8);
  return {
    ...manifest,
    id: `${HOST}/${kind}.json`,
    behavior: ["paged"],
    ...(kind.endsWith("rtl") && { viewingDirection: "right-to-left" }),
    items: manifest.items.map((canvas, index) =>
      BLANK.includes(index + 1)
        ? canvas
        : {
            ...canvas,
            ...(kind.startsWith("ocr")
              ? {
                  annotations: [
                    { id: ocrOf(index + 1).id, type: "AnnotationPage" },
                  ],
                }
              : {
                  rendering: [
                    {
                      id: `${HOST}/text/${index + 1}.txt`,
                      type: "Text",
                      format: "text/plain",
                      language: index === 1 ? "ar" : "en",
                      label: { en: ["Transcription"] },
                    },
                  ],
                }),
          },
    ),
  };
};

/** The book served; the addresses of its words asked for, as they are. */
async function serveBook(page: Page) {
  await serveIIIF(page);
  const asked: string[] = [];
  await page.route(`${HOST}/**`, (route) => {
    const url = route.request().url();
    const [, kind, name] = /book\/(?:(ocr|text)\/)?([\w-]+)\.\w+$/.exec(url)!;
    if (kind) asked.push(url);
    return route.fulfill({
      status: 200,
      contentType: kind === "text" ? "text/plain" : "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body:
        kind === "text"
          ? `Text of page ${name}\n\nIts second paragraph`
          : JSON.stringify(kind ? ocrOf(Number(name)) : bookOf(name)),
    });
  });
  return asked;
}

/** `markup` alone on the elements' page. */
const elements = async (page: Page, markup: string) => {
  await page.addInitScript(
    (html) =>
      addEventListener("DOMContentLoaded", () => {
        document.querySelector("main")!.innerHTML = html;
      }),
    markup,
  );
  await page.goto(ELEMENTS_URL);
};

type How = "react" | "element";

/** The Default template over a book. */
async function open(page: Page, how: How, kind: string) {
  const content = `${HOST}/${kind}.json`;
  if (how === "react") await page.goto(`/?content=${content}`);
  else
    await elements(
      page,
      `<clover-viewer iiif-content="${content}"></clover-viewer>`,
    );
}

/** The same, its information panel's Transcript open. */
async function openTranscript(page: Page, how: How, kind: string) {
  await open(page, how, kind);
  await page.getByRole("button", { name: "Transcript" }).click();
  await expect(page.locator(".clover-transcript-body p").first()).toBeVisible();
}

const words = (page: Page) => page.locator(".clover-transcript-body");
/** The box the words scroll in: the panel's open section. */
const boxOf = (page: Page) =>
  page
    .locator(".clover-sections-panel")
    .filter({ has: page.locator(".clover-transcript") });
/** How far down its box the words' first page is named. */
const topOf = (page: Page) =>
  boxOf(page).evaluate(
    (box) =>
      box.querySelector("h4")!.getBoundingClientRect().top -
      box.getBoundingClientRect().top,
  );
const turn = (page: Page, to: "Next" | "Previous") =>
  page.getByRole("button", { name: to }).first().click();

/** WebKit's Tab stops at fields alone, as Safari's does; with Option it stops at all. */
const tabKey = (browserName: string) =>
  browserName === "webkit" ? "Alt+Tab" : "Tab";

for (const how of ["react", "element"] as const) {
  test(`a spread's words are both its pages', each named by its Canvas, in the order they are read (${how}; WCAG 1.3.1, 1.3.2, 3.1.2)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the panel floats over the pages: below");
    const asked = await serveBook(page);
    await openTranscript(page, how, "ocr");
    // The cover, alone: its words with no name over them.
    await expect(words(page)).toHaveCount(1);
    await expect(words(page)).toContainText("Page 1, ligne 1");
    await expect(boxOf(page).getByRole("group")).toHaveCount(0);

    await turn(page, "Next");
    await expect(boxOf(page).getByRole("heading", { level: 4 })).toHaveText([
      "Page 2",
      "Page 3",
    ]);
    const third = boxOf(page).getByRole("group", { name: "Page 3" });
    await expect(third).toContainText(`Page 3, ligne ${LINES}`);
    await expect(third.locator("p")).toHaveAttribute("lang", "fr");
    // Each line laid out on a line of its own (WebKit's `innerText` has no breaks for
    // `pre-line`), and each page's words asked for once.
    expect(
      await third.locator("p").evaluate((words) => {
        const range = document.createRange();
        range.selectNodeContents(words);
        return new Set([...range.getClientRects()].map((line) => line.top))
          .size;
      }),
    ).toBe(LINES);
    expect([...asked].sort()).toEqual(
      [1, 2, 3].map((each) => `${HOST}/ocr/${each}.json`),
    );
  });

  test(`its words start at their first line as pages turn, and are asked for once (${how})`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the panel floats over the pages: below");
    const asked = await serveBook(page);
    await openTranscript(page, how, "ocr");
    const names = boxOf(page).getByRole("heading", { level: 4 });
    await turn(page, "Next");
    await expect(names).toHaveText(["Page 2", "Page 3"]);
    await turn(page, "Next");
    await expect(names).toHaveText(["Page 4", "Page 5"]);
    await expect(words(page)).toHaveCount(2);
    // Read to their end, then back to pages whose words are already here.
    const toEnd = () =>
      boxOf(page).evaluate((box) => {
        box.scrollTop = box.scrollHeight;
        return box.scrollTop;
      });
    expect(await toEnd()).toBeGreaterThan(200);
    await turn(page, "Previous");
    await expect(names).toHaveText(["Page 2", "Page 3"]);
    await expect.poll(() => topOf(page)).toBeGreaterThanOrEqual(0);
    expect(await topOf(page)).toBeLessThan(40);

    // And where they turned while its section was closed, as it opens again.
    expect(await toEnd()).toBeGreaterThan(200);
    await page.getByRole("button", { name: "About", exact: true }).click();
    await turn(page, "Next");
    await page.getByRole("button", { name: "Transcript" }).click();
    await expect(names).toHaveText(["Page 4", "Page 5"]);
    await expect.poll(() => topOf(page)).toBeGreaterThanOrEqual(0);
    expect(await topOf(page)).toBeLessThan(40);
    expect(new Set(asked).size).toBe(asked.length);
  });

  test(`the keyboard reaches and scrolls its words, with no other stop among them (${how}; WCAG 2.1.1)`, async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's");
    await serveBook(page);
    await openTranscript(page, how, "ocr");
    // Somewhere to go on to: Firefox says the last stop on a page keeps the focus.
    await page.evaluate(() => {
      const after = document.createElement("button");
      after.textContent = "After";
      document.body.append(after);
    });
    await page.getByRole("button", { name: "Transcript" }).focus();
    await page.keyboard.press(tabKey(browserName));
    const box = boxOf(page);
    await expect(box).toBeFocused();
    await expect(box).toHaveAccessibleName("Transcript");
    // Again where the panel measures its room meanwhile, which puts a section at its top.
    await expect(async () => {
      await page.keyboard.press("PageDown");
      await expect
        .poll(() => box.evaluate((element) => element.scrollTop), {
          timeout: 1000,
        })
        .toBeGreaterThan(50);
    }).toPass();
    // On past them all at once: words are nothing to stop at.
    await page.keyboard.press(tabKey(browserName));
    await expect(page.getByRole("button", { name: "After" })).toBeFocused();
  });

  test(`a page with no words has no Transcript, and the next that has them brings it back (${how})`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the panel floats over the pages: below");
    await serveBook(page);
    await openTranscript(page, how, "ocr");
    const button = page.getByRole("button", { name: "Transcript" });
    for (let views = 0; views < 3; views++) await turn(page, "Next");
    // A spread whose first page is blank: the other's words alone need no name.
    await expect(words(page)).toHaveCount(1);
    await expect(words(page)).toContainText("Page 7, ligne 1");
    await expect(boxOf(page).getByRole("heading", { level: 4 })).toHaveCount(0);
    await turn(page, "Next");
    await expect(button).toHaveCount(0);
    await expect(page.locator(".clover-transcript")).toHaveCount(0);
    await turn(page, "Previous");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(words(page)).toContainText("Page 7, ligne 1");
  });

  test(`the texts of a book read from right to left come in the order they are read (${how}; WCAG 1.3.2, 3.1.2)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the panel floats over the pages: below");
    await serveBook(page);
    await openTranscript(page, how, "text-rtl");
    await turn(page, "Next");
    await expect(boxOf(page).getByRole("heading", { level: 4 })).toHaveText([
      "Page 2",
      "Page 3",
    ]);
    await expect(words(page)).toHaveText([
      /Text of page 2\s*Its second paragraph/,
      /Text of page 3\s*Its second paragraph/,
    ]);
    // Each in its file's language, Arabic from right to left.
    await expect(words(page).first()).toHaveAttribute("lang", "ar");
    await expect(words(page).first()).toHaveCSS("direction", "rtl");
    await expect(words(page).last()).toHaveCSS("direction", "ltr");
  });

  test(`on a phone, a spread's words are in the panel over the pages, each page's under its name (${how}; WCAG 1.4.10)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "a phone's");
    await serveBook(page);
    await open(page, how, "ocr");
    await turn(page, "Next");
    await openPanel(page, isMobile);
    await page.getByRole("button", { name: "Transcript" }).click();
    await expect(boxOf(page).getByRole("heading", { level: 4 })).toHaveText([
      "Page 2",
      "Page 3",
    ]);
    await expect(words(page)).toHaveCount(2);
    // Scrolling down in its own box, and nothing across.
    expect(
      await boxOf(page).evaluate((box) => [
        box.scrollHeight > box.clientHeight,
        box.scrollWidth - box.clientWidth,
      ]),
    ).toEqual([true, 0]);
  });

  test(`Document has it too, among its sections (${how})`, async ({
    page,
    isMobile,
  }) => {
    await serveBook(page);
    const content = `${HOST}/ocr.json`;
    if (how === "react") await page.goto(`/?scene=document&content=${content}`);
    else
      await elements(
        page,
        `<clover-viewer template="document" iiif-content="${content}"></clover-viewer>`,
      );
    const button = page.getByRole("button", { name: "Transcript" });
    if (isMobile) await expect(button).toHaveCount(1);
    else {
      await button.click();
      await expect(words(page)).toContainText("Page 1, ligne 1");
    }
  });
}

test("alone in a page's own layout, a page's name takes the level it is given, and long words wrap (WCAG 1.3.1, 1.4.10)", async ({
  page,
}) => {
  await serveBook(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await elements(
    page,
    `<clover-root iiif-content="${HOST}/ocr.json" canvas-id="${manifestOf(8).items[1].id}">
      <clover-transcript heading-level="2"></clover-transcript>
    </clover-root>`,
  );
  const names: Locator = page
    .locator("clover-transcript")
    .getByRole("heading", { level: 2 });
  await expect(names).toHaveText(["Page 2", "Page 3"]);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
