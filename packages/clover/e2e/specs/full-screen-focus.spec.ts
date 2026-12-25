import { type Locator, type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * Where focus is once full screen is left (WCAG 2.4.3; `ui/ExitFullscreen.tsx`). The
 * labeled "Exit full screen" goes as full screen does, and until December 22, 2026 the
 * focus it had went with it, to the page: by Enter or Space on it, and by Escape or the
 * browser's own way out while it was focused. It hands focus on, to the Full screen
 * control, else to the view, else to what opens the view, and focus anywhere else stays
 * where it is. In full screen and where Clover fills the window in its place (iPhone),
 * in React and as elements, whose effects run at other times than React's.
 */
const BOOK = "https://fixtures.test/0009-book-1.json";
const MODEL = "https://fixtures.test/0608-mvm-3d-v4.json";
const SOUND = "https://fixtures.test/0002-mvm-audio.json";
const PDF = "https://fixtures.test/views/tagged.json";
// Cookbook 0283: its second Canvas paints nothing.
const MISSING = "https://fixtures.test/0283-missing-image.json";
// The docs' mock of a catalog, whose cover opens on a still.
const CATALOG =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";

/** With the Fullscreen API, and without it, as on iPhone, where Clover fills the window. */
const SCREENS = ["full screen", "the window filled"] as const;
type Screen = (typeof SCREENS)[number];

/** The elements' page with `markup` alone in it. */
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

const boxed = (markup: string, style = "height: 60vh") =>
  `<div style="${style}">${markup}</div>`;

const exit = (page: Page) => page.locator(".clover-canvas-exit-full-screen");
const control = (page: Page) =>
  page.getByRole("button", { name: "Full screen", exact: true });
const view = (page: Page) => page.locator(".clover-canvas-viewport");

/**
 * Open a page, with the Fullscreen API or without it, once its Body has settled: its view
 * drawn, a still in its place, or, as no model is served here, a Scene saying so.
 */
const open = async (
  page: Page,
  screen: Screen,
  go: (page: Page) => Promise<unknown>,
) => {
  await serveIIIF(page);
  if (screen === "the window filled")
    await page.addInitScript(() => {
      for (const key of ["fullscreenEnabled", "webkitFullscreenEnabled"])
        Object.defineProperty(Document.prototype, key, {
          get: () => undefined,
        });
    });
  await go(page);
  await expect(
    page.locator(
      '.clover-canvas:is([data-status="ready"], [data-status="error"], [data-placeholder="true"])',
    ),
  ).toBeVisible();
};

/** iPhone, where no element goes full screen: not at a page's own asking, nor for sound. */
const isIPhone = (browser: string, isMobile: boolean) =>
  isMobile && browser === "webkit";

/** Into full screen by keyboard, from `from`, the Full screen control unless given. */
const enter = async (page: Page, from: Locator = control(page)) => {
  await from.focus();
  await page.keyboard.press("Enter");
  await expect(exit(page)).toBeVisible();
};

/** The browser's own way out: its button, or a gesture, with no key and no press here. */
const browsersOwn = (page: Page) =>
  page.evaluate(() => document.exitFullscreen());

/** Leave by Escape, which first puts away the popover of a control that shows one. */
const escape = async (page: Page) => {
  await expect
    .poll(async () => {
      if (await exit(page).isVisible()) await page.keyboard.press("Escape");
      return exit(page).isVisible();
    })
    .toBe(false);
};

/**
 * Playwright's Chromium has no window of its own, so Escape never leaves its full screen:
 * there the browser's own way out stands for it, as they reach a page alike.
 */
const waysOut = (screen: Screen, browser: string) => ({
  ...(screen === "full screen" && { "the browser's own": browsersOwn }),
  ...((screen === "the window filled" || browser !== "chromium") && {
    Escape: escape,
  }),
});

const PLACES: Record<string, (page: Page) => Promise<unknown>> = {
  "the Viewer in React": (page) => page.goto(`/?content=${BOOK}`),
  "a <clover-viewer>": (page) =>
    elements(page, `<clover-viewer iiif-content="${BOOK}"></clover-viewer>`),
  "a Canvas by itself in React": (page) =>
    page.goto(`/?scene=canvas&content=${BOOK}`),
  "a <clover-canvas> by itself": (page) =>
    elements(
      page,
      boxed(`<clover-canvas iiif-content="${BOOK}"></clover-canvas>`),
    ),
  "a Scene by itself in React": (page) =>
    page.goto(`/?scene=scene&content=${MODEL}`),
  "a <clover-scene> by itself": (page) =>
    elements(
      page,
      boxed(`<clover-scene iiif-content="${MODEL}"></clover-scene>`),
    ),
  "a PDF in a Body in React": (page) =>
    page.goto(`/?scene=composed&content=${PDF}`),
  "a PDF in a <clover-body>": (page) =>
    elements(
      page,
      `<clover-root iiif-content="${PDF}"><clover-body style="height: 60vh"></clover-body></clover-root>`,
    ),
  "a Pdf by itself in React": (page) => page.goto(`/?scene=pdf&content=${PDF}`),
  "a <clover-pdf> by itself": (page) =>
    elements(page, boxed(`<clover-pdf iiif-content="${PDF}"></clover-pdf>`)),
};

// The elements are one build, whichever React the harness has.
test.beforeEach(({}, { project, title }) => {
  test.skip(
    project.name === "react19" && title.includes("<clover-"),
    "the elements, checked once",
  );
});

for (const screen of SCREENS) {
  for (const [where, go] of Object.entries(PLACES)) {
    test(`${screen}, ${where}: from the labeled button to the Full screen control`, async ({
      page,
      isMobile,
      browserName,
    }) => {
      test.skip(isMobile, "a phone's row keeps the control behind More");
      await open(page, screen, go);
      const ways: Record<string, (page: Page) => Promise<unknown>> = {
        Enter: () => page.keyboard.press("Enter"),
        Space: () => page.keyboard.press("Space"),
        ...waysOut(screen, browserName),
      };
      for (const [way, leave] of Object.entries(ways))
        await test.step(way, async () => {
          await enter(page);
          await exit(page).focus();
          await leave(page);
          await expect(exit(page)).toBeHidden();
          await expect(control(page)).toBeFocused();
        });

      // A PDF says which page a key has gone to: in full screen, what is said outside it is not heard (4.1.3).
      if (!/pdf/i.test(where)) return;
      await enter(page);
      await view(page).focus();
      await page.keyboard.press("End");
      await expect(
        page
          .locator('.clover-pdf > [role="status"]')
          .and(page.locator(":is(:fullscreen, [data-fill-screen]) *")),
      ).toHaveText("3 / 3");
      await expect(view(page)).toBeFocused();
    });
  }

  test(`${screen}: focus anywhere else stays where it is`, async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(isMobile, "a phone's row keeps the control behind More");
    await open(page, screen, PLACES["the Viewer in React"]);
    const places = {
      "the view": view(page),
      "Zoom in": page.getByRole("button", { name: "Zoom in", exact: true }),
      "an item": page.getByRole("option").first(),
      // The control itself, which stays, renamed.
      "Full screen": page.locator('[id^="fullPage-"]'),
    };
    for (const [place, focused] of Object.entries(places))
      for (const [way, leave] of Object.entries(waysOut(screen, browserName)))
        await test.step(`${place}, by ${way}`, async () => {
          await enter(page);
          await focused.focus();
          await leave(page);
          await expect(exit(page)).toBeHidden();
          await expect(focused).toBeFocused();
        });
  });
}

test("a pointer's press leaves no ring and no popover on the Full screen control", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's press");
  await open(page, "full screen", PLACES["the Viewer in React"]);
  await control(page).click();
  await exit(page).click();
  await expect(exit(page)).toBeHidden();
  // Away from where it pressed, so nothing is under it.
  await page.mouse.move(0, 0);
  expect(
    await page.evaluate(
      () => document.activeElement?.matches(":focus-visible") ?? false,
    ),
  ).toBe(false);
  await expect(page.locator(".clover-tip:visible")).toHaveCount(0);
});

/*
 * A Scene's controls fade, as a playing video's do, unless focus no press brought is on
 * one (`useControlsVisibility`). Focus a press left on the labeled button is handed on once
 * the browser has left full screen, however long after the press: it holds nothing then
 * either.
 */
test("a pointer's press leaves a Scene's controls to fade, however long full screen takes to go", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's press");
  await page.addInitScript(() => {
    const leave = Document.prototype.exitFullscreen;
    Document.prototype.exitFullscreen = async function () {
      await new Promise((done) => setTimeout(done, 1200));
      return leave.call(this);
    };
  });
  await open(page, "full screen", PLACES["a Scene by itself in React"]);
  await enter(page);
  await exit(page).click();
  // Away from the controls, where a resting mouse would hold them.
  await page.mouse.move(0, 0);
  await expect(exit(page)).toBeHidden();
  await expect(page.locator(".clover-canvas")).toHaveAttribute(
    "data-controls",
    "hidden",
  );
});

/*
 * On a page scrolled past the Viewer's top. Where focus has moved in full screen, Chromium
 * comes back to a page further down, by as much as what was in full screen is tall (any
 * page, with Clover on it or not), so the Viewer is out of sight above. The control that
 * takes focus is brought into sight there, as it is where the page is as it was (WCAG
 * 2.4.7).
 */
for (const screen of SCREENS)
  test(`${screen}: the control that takes focus is in sight`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a phone's row keeps the control behind More");
    await open(page, screen, async (to) => {
      await elements(
        to,
        `<div style="height: 1500px"></div><clover-viewer iiif-content="${BOOK}"></clover-viewer><div style="height: 1500px"></div>`,
      );
      // A view loads as it comes near the window.
      await to
        .locator("clover-viewer")
        .evaluate((viewer) => viewer.scrollIntoView());
    });
    await control(page).evaluate((button) => {
      button.focus();
      window.scrollBy(0, button.getBoundingClientRect().top - 20);
    });
    await enter(page);
    // By Tab, as the keyboard comes to it.
    while (!(await exit(page).evaluate((at) => at === document.activeElement)))
      await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(exit(page)).toBeHidden();
    await expect(control(page)).toBeFocused();
    await expect(control(page)).toBeInViewport({ ratio: 1 });
  });

/*
 * A Body too narrow for its row, whose view's controls wait behind More: the Full screen
 * control takes focus while their tray is open, and the view does while it is shut.
 */
test("in a narrow Body, to the control in the open tray, else to the view", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, "the window filled", PLACES["the Viewer in React"]);
  const more = page.locator(".clover-canvas-more button[aria-expanded]");
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(more).toHaveAttribute("aria-expanded", "true");

  await enter(page);
  await exit(page).focus();
  await page.keyboard.press("Enter");
  await expect(control(page)).toBeFocused();

  await enter(page);
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await exit(page).focus();
  await page.keyboard.press("Enter");
  await expect(exit(page)).toBeHidden();
  await expect(view(page)).toBeFocused();
});

/*
 * A Body narrow on the page and wide in full screen: its row's controls go behind More as
 * full screen is left, just after focus has come to one of them, and it is handed on
 * within the row (`RowFits.tsx`), never to the page.
 */
test("where the row stops fitting as full screen is left, focus stays in it", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a phone is as narrow in full screen");
  await open(page, "full screen", (to) =>
    elements(
      to,
      `<button type="button" onclick="document.querySelector('.clover-canvas').requestFullscreen()">The page's own</button>` +
        boxed(
          `<clover-canvas iiif-content="${BOOK}"></clover-canvas>`,
          "width: 240px; height: 320px",
        ),
    ),
  );
  await enter(page, page.getByRole("button", { name: "The page's own" }));
  await expect(
    page.getByRole("button", { name: "Exit full screen" }),
  ).toHaveCount(2);
  await exit(page).focus();
  await page.keyboard.press("Enter");
  await expect(exit(page)).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Expand viewer controls" }),
  ).toBeFocused();
});

test("with no controls, to the view", async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isIPhone(browserName, isMobile), "an iPhone gives a page none");
  await open(page, "full screen", (to) =>
    elements(
      to,
      `<button type="button" onclick="document.querySelector('.clover-canvas').requestFullscreen()">The page's own</button>` +
        boxed(
          `<clover-canvas controls="false" iiif-content="${BOOK}"></clover-canvas>`,
        ),
    ),
  );
  await enter(page, page.getByRole("button", { name: "The page's own" }));
  await exit(page).focus();
  await page.keyboard.press("Enter");
  await expect(exit(page)).toBeHidden();
  await expect(view(page)).toBeFocused();
});

/* Reached in full screen, a Canvas that paints nothing offers it only until it is left. */
test("on a Canvas that paints nothing, to the view", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a phone's row keeps the control behind More");
  await open(page, "full screen", (to) => to.goto(`/?content=${MISSING}`));
  await enter(page);
  await page.getByRole("option").nth(1).click();
  await expect(page.locator(".clover-body-note")).toBeVisible();
  await exit(page).focus();
  await page.keyboard.press("Enter");
  await expect(exit(page)).toBeHidden();
  await expect(view(page)).toBeFocused();
});

test("on a recording, to the Full screen control among its player's", async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isIPhone(browserName, isMobile), "an iPhone gives sound none");
  await open(page, "full screen", (to) =>
    to.goto(`/?scene=timeline&content=${SOUND}`),
  );
  await enter(page);
  await exit(page).focus();
  await page.keyboard.press("Enter");
  await expect(exit(page)).toBeHidden();
  await expect(control(page)).toBeFocused();
});

/* A still lies over the view, which takes no focus until it is opened, nor has its row. */
test("over a placeholder's still, to what opens the view", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a phone's strip of items is narrow");
  await open(page, "the window filled", (to) =>
    to.goto(`/?content=${CATALOG}`),
  );
  const figure = page.locator("figure.clover-canvas");
  const toggle = page.locator(".clover-canvas-placeholder-toggle");
  // A frame after a press it takes its focus back, so wait for that before moving focus.
  const press = async (shut: boolean) => {
    await toggle.click();
    await expect(figure).toHaveAttribute("data-placeholder", String(shut));
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
  };
  await expect(figure).toHaveAttribute("data-placeholder", "true");
  await press(false);
  await enter(page);
  // Shut again, still in full screen.
  await press(true);
  await exit(page).focus();
  await page.keyboard.press("Enter");
  await expect(exit(page)).toBeHidden();
  await expect(toggle).toBeFocused();
});
