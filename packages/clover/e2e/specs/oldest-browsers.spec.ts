import { type Page, expect, test } from "@playwright/test";

import { manifestOf, openPanel, serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * What the oldest browsers Clover is built for (`build/browsers.mjs`) can't read of its
 * styles, and must not need: units of a container's size and rules by it (Chrome's from
 * 105, Firefox's from 110, Safari's from 16), `color-mix()` (from 111, 113 and 16.2) and
 * `:dir()` (Chrome's from 120). Each page here is read as they read it (`asTheOldest`): a
 * value they can't read takes its whole declaration with it, a selector its whole rule.
 */

const BOOK = "https://fixtures.test/0009-book-1.json";
const NOTED = "https://fixtures.test/noted.json";

/** Asked for the units, the page says it has none, as a script of Clover's asks. */
test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, "each sets the window's size itself");
  await serveIIIF(page);
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS) as (...asked: string[]) => boolean;
    CSS.supports = (...asked: string[]) =>
      !/\dcq/.test(asked.join()) && supports(...asked);
  });
});

/** Every stylesheet of the page, its adopted ones too, as such a browser reads it. */
const asTheOldest = (page: Page) =>
  page.evaluate(() => {
    const walk = (parent: CSSStyleSheet | CSSGroupingRule) => {
      for (let index = parent.cssRules.length - 1; index >= 0; index -= 1) {
        const rule = parent.cssRules[index];
        if (rule instanceof CSSStyleRule) {
          const read = rule.cssText
            .replace(/color-mix\(/g, "unread(")
            .replace(/(\d)cq(?:w|h|i|b)\b/g, "$1unread")
            .replace(/:dir\(/g, ":unread(");
          if (read === rule.cssText) continue;
          parent.deleteRule(index);
          try {
            parent.insertRule(read, index);
          } catch {
            // Its selector is one such a browser can't read: it drops the rule.
          }
        } else if (
          rule instanceof CSSContainerRule ||
          (rule instanceof CSSSupportsRule &&
            /color-mix/.test(rule.conditionText))
        )
          parent.deleteRule(index);
        else if ("cssRules" in rule) walk(rule as CSSGroupingRule);
      }
    };
    for (const sheet of [
      ...document.styleSheets,
      ...document.adoptedStyleSheets,
    ])
      try {
        walk(sheet);
      } catch {
        // Another origin's, which holds none of Clover's.
      }
  });

/** A computed value of the first `selector`, or of its `pseudo`. */
const computed = (
  page: Page,
  selector: string,
  property: string,
  pseudo?: string,
) =>
  page
    .locator(selector)
    .first()
    .evaluate(
      (node, [name, over]) =>
        getComputedStyle(node, over).getPropertyValue(name!),
      [property, pseudo] as const,
    );

const boxOf = async (page: Page, selector: string) =>
  (await page.locator(selector).first().boundingBox())!;

const CLEAR = "rgba(0, 0, 0, 0)";

test("the Panel over a page keeps its ground", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto(`/?content=${BOOK}`);
  await openPanel(page, true);
  await expect(page.locator(".clover-about")).toBeVisible();
  await asTheOldest(page);
  expect(
    await computed(page, ".clover-template-panel", "background-color"),
  ).toBe("rgb(255, 255, 255)");
});

test("a sound's words keep a dark ground, its picture in its place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 700, height: 760 });
  await page.goto(
    "/?scene=timeline&content=https://fixtures.test/0014-accompanyingcanvas.json",
  );
  const art = ".clover-canvas-player-art";
  await expect(page.locator(art)).toBeVisible();
  await asTheOldest(page);
  const ground = ".clover-canvas-player-ground";
  expect(await computed(page, ground, "background-color")).not.toBe(CLEAR);
  if (await page.locator(`${ground}[data-art]`).count())
    expect(
      await computed(page, ground, "background-color", "::after"),
    ).not.toBe(CLEAR);
  const [body, picture] = [
    await boxOf(page, ".clover-canvas"),
    await boxOf(page, art),
  ];
  expect(picture.height).toBeLessThan(body.height / 2);
  expect(picture.width).toBeLessThan(body.width / 2);
});

test("a chapter's name reads over a film", async ({ page }) => {
  await page.goto("/?content=https://fixtures.test/0026-toc-opera.json");
  const name = ".clover-canvas-transport-status > *:nth-child(2)";
  await expect(page.locator(name).first()).toBeAttached();
  await asTheOldest(page);
  expect(await computed(page, name, "color")).toBe("rgb(255, 255, 255)");
});

test("a field keeps its edge", async ({ page }) => {
  await page.goto(
    "/?scene=document&content=https://fixtures.test/0009-book-1.json",
  );
  const tools = ".clover-template-document-tools";
  await expect(page.locator(tools).first()).toBeVisible();
  await asTheOldest(page);
  expect(await computed(page, tools, "border-top-width")).toBe("1px");
  expect(await computed(page, tools, "border-top-color")).not.toBe(CLEAR);
});

test("an annotation's words wrap inside the Body", async ({ page }) => {
  const long = Array.from({ length: 24 }, (_, n) => `word ${n + 1}`).join(" ");
  const noted = manifestOf(1, [1]);
  const [{ body }] = noted.items[0].annotations![0].items;
  body.value = long;
  await page.route(NOTED, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ ...noted, id: NOTED }),
    }),
  );
  await page.setViewportSize({ width: 320, height: 700 });
  for (const numbers of ["", "&numbers=1"]) {
    await page.goto(`/?scene=composed${numbers}&content=${NOTED}`);
    const hotspot = page.locator(".clover-canvas-annotation").first();
    await expect(hotspot).toBeVisible();
    await hotspot.locator("input").focus();
    const words = page.locator(".clover-tip").filter({ hasText: "word 24" });
    await expect(words.first()).toBeVisible();
    await asTheOldest(page);
    await expect
      .poll(async () => {
        const [tip, around] = [
          (await words.first().boundingBox())!,
          await boxOf(page, ".clover-canvas"),
        ];
        return (
          tip.x >= around.x - 0.5 &&
          tip.x + tip.width <= around.x + around.width + 0.5
        );
      })
      .toBe(true);
  }
});

test("a slider of so many items to a view shares its width among them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 700, height: 760 });
  await page.goto(`/?scene=items&perView=3&content=${BOOK}`);
  await expect(page.locator(".clover-items-item").first()).toBeVisible();
  await asTheOldest(page);
  const [frame, item, next] = [
    await boxOf(page, ".clover-items-frame"),
    await boxOf(page, ".clover-items-item"),
    await boxOf(page, ".clover-items-scroll-next"),
  ];
  expect(item.width).toBeGreaterThan(frame.width / 4);
  expect(item.width).toBeLessThan(frame.width / 3);
  // By the middle of the pictures, which are as tall as they are wide.
  expect(
    Math.abs(next.y + next.height / 2 - (frame.y + item.width / 2)),
  ).toBeLessThan(6);
});

test("a film's page in Document has its size", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto(
    "/?scene=document&content=https://fixtures.test/0003-mvm-video.json",
  );
  const frame = ".clover-template-document-frame";
  await expect(page.locator(frame).first()).toBeAttached();
  await asTheOldest(page);
  await expect
    .poll(async () => (await page.locator(frame).first().boundingBox())?.height)
    .toBeGreaterThan(100);
  expect((await boxOf(page, frame)).width).toBeGreaterThan(200);
});

/*
 * Document's column goes to the page it opens at by the height of its sheets, which is a
 * share of the column's: sized by code that came after them (`lib/standIns.ts`), it stayed
 * at its top, over the first, and the page asked for out of sight below.
 */
test("Document opens at the page asked for, whatever comes late", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 760 });
  // Its styles as such a browser reads them, from the first.
  await page.route(/\.css(\?|$)/, async (route) => {
    const response = await route.fetch();
    const text = await response.text();
    await route.fulfill({
      response,
      body: text.replace(/(\d)cq(?:w|h|i|b)\b/g, "$1unread"),
    });
  });
  await page.route(/\/lib\/standIns\.ts/, async (route) => {
    await new Promise((go) => setTimeout(go, 1200));
    await route.continue();
  });
  const book = manifestOf(8);
  const asked = "https://fixtures.test/asked.json";
  await page.route(asked, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        ...book,
        id: asked,
        start: { id: book.items[5].id, type: "Canvas" },
      }),
    }),
  );
  /** How far below the column's top a part of the page is, in px. */
  const below = async (selector: string) =>
    Math.round(
      (await boxOf(page, selector)).y -
        (await boxOf(page, ".clover-template-document-column")).y,
    );
  const active = ".clover-template-document-sheet[data-active]";
  const late = page.waitForResponse(/\/lib\/standIns\.ts/);
  await page.goto(`/?scene=document&content=${asked}`);
  await expect(page.locator(".clover-canvas").first()).toHaveAttribute(
    "data-status",
    "ready",
  );
  for (const when of ["at first", "once it has come"]) {
    await expect.poll(() => below(active), when).toBeLessThan(100);
    expect(await below(active), when).toBeGreaterThanOrEqual(0);
    expect(await below(".clover-canvas"), when).toBeLessThan(100);
    expect((await boxOf(page, active)).height, when).toBeGreaterThan(300);
    await late;
  }
});

test("right to left, what turns with the line still does", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.goto(`/?content=${BOOK}`);
  const toggle = ".clover-template-spine > *";
  await expect(page.locator(toggle).first()).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  await asTheOldest(page);
  // The Panel's toggle by the middle of the bar between it and the view, never over it.
  const [button, bar] = [
    await boxOf(page, toggle),
    await boxOf(page, ".clover-template-panel-handle"),
  ];
  expect(
    Math.abs(button.x + button.width / 2 - (bar.x + bar.width / 2)),
  ).toBeLessThan(2);
  // Its glyph's panel on the side its panel is on: the left. It eases there.
  await expect
    .poll(() => computed(page, `${toggle} svg`, "transform"))
    .toBe("matrix(-1, 0, 0, 1, 0, 0)");
  // Over the page, the Panel waits off its own edge, the left, and slides there.
  await page.setViewportSize({ width: 390, height: 760 });
  await openPanel(page, true);
  await expect(page.locator(".clover-template-panel")).toBeVisible();
  await asTheOldest(page);
  const waits = await page
    .locator(".clover-template-panel")
    .evaluate((pane) => {
      pane.style.transition = "none";
      pane.dataset.open = "false";
      return new DOMMatrix(getComputedStyle(pane).transform).e;
    });
  expect(waits).toBeLessThan(-200);
});

test("right to left, a Canvas's controls stay by the popups they open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.goto(`/?content=${BOOK}`);
  const zoom = '.clover-canvas-controls [data-button="zoom-in"]';
  await expect(page.locator(zoom).first()).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  await asTheOldest(page);
  // The row's first control in the Body's top right corner, as today's browsers put it.
  const [body, first] = [
    await boxOf(page, ".clover-canvas"),
    await boxOf(page, zoom),
  ];
  expect(body.x + body.width - (first.x + first.width)).toBeLessThan(40);
});

/*
 * `inert`, which Chrome reads from 102, Firefox from 112 and Safari from 15.5: Clover's
 * scripts write an attribute that no browser reads in its place, and ask for that one, as
 * they would there. What stands in for it (`lib/inertStandIn.ts`) is all that keeps Tab, and
 * a screen reader, out of what is covered (WCAG 2.4.3, 2.4.11).
 */
const withoutInert = async (page: Page) => {
  await page.route(/\/src\/.*\.tsx?(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(["'[])inert(?=["'\]])/g,
      "$1data-unread",
    );
    await route.fulfill({ response, body });
  });
};
type Written = Map<Element, string>;
declare global {
  interface Window {
    __written: Written;
    __covered: Element[];
  }
}
/** The `tabindex` and `aria-hidden` of everything on the page, kept as they are now. */
const keepWritten = (page: Page) =>
  page.evaluate(() => {
    window.__written = new Map();
    for (const element of document.body.querySelectorAll("*"))
      window.__written.set(
        element,
        ["tabindex", "aria-hidden"]
          .map((name) => element.getAttribute(name))
          .join(),
      );
  });
/** Those in what was covered that are not as they were. */
const rewritten = (page: Page) =>
  page.evaluate(() =>
    Array.from(window.__written)
      .filter(
        ([element, written]) =>
          element.isConnected &&
          window.__covered.some((part) => part.contains(element)) &&
          written !==
            ["tabindex", "aria-hidden"]
              .map((name) => element.getAttribute(name))
              .join(),
      )
      .map(([element, written]) => `${written}: ${element.outerHTML}`),
  );
const inElements = (attributes: string) => async (page: Page) => {
  await page.addInitScript(
    (html) =>
      addEventListener("DOMContentLoaded", () => {
        document.querySelector("main")!.innerHTML = html;
      }),
    `<clover-viewer iiif-content="${BOOK}" ${attributes}></clover-viewer>`,
  );
  await page.goto(ELEMENTS_URL);
};
const over = (page: Page) =>
  page.locator('[data-float="over"][data-open="true"]');
for (const [what, open, opener, covering] of [
  [
    "Default's Panel",
    (page: Page) => page.goto(`/?content=${BOOK}`),
    (page: Page) => page.getByRole("button", { name: "More information" }),
    over,
  ],
  [
    "a <clover-viewer>'s Panel",
    inElements(""),
    (page: Page) => page.getByRole("button", { name: "More information" }),
    over,
  ],
  [
    "Document's aside",
    (page: Page) => page.goto(`/?scene=document&content=${BOOK}`),
    (page: Page) => page.getByRole("button", { name: "About" }).first(),
    over,
  ],
  [
    "the Gallery's lightbox",
    (page: Page) => page.goto(`/?scene=gallery&content=${BOOK}`),
    (page: Page) => page.getByRole("option").first(),
    (page: Page) => page.getByRole("dialog"),
  ],
] as const)
  test(`Tab stays out of what ${what} covers, with no inert`, async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width: 390, height: 760 });
    await withoutInert(page);
    await open(page);
    await expect(opener(page)).toBeVisible();
    await opener(page).focus();
    await expect(page.locator("[data-unread]")).toHaveCount(0);
    await keepWritten(page);
    await page.keyboard.press("Enter");
    await expect(covering(page)).toBeVisible();
    const covered = page.locator("[data-unread]");
    await expect(covered.first()).toHaveAttribute("aria-hidden", "true");
    await covered.evaluateAll((elements) => {
      window.__covered = elements;
    });
    // Safari's Tab stops on every control only with Option held.
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    const stops: string[] = [];
    for (const key of [tab, `Shift+${tab}`])
      for (let press = 0; press < 25; press += 1) {
        await page.keyboard.press(key);
        const at = await page.evaluate(() => {
          const on = document.activeElement!;
          if (on.closest("[data-unread]")) return `covered: ${on.outerHTML}`;
          return on.getAttribute("aria-label") ?? on.className;
        });
        expect(at).not.toContain("covered: ");
        stops.push(at);
      }
    expect(new Set(stops).size).toBeGreaterThan(1);
    await covering(page).getByRole("button").first().focus();
    // The first may put away the button's name alone, which its focus shows (WCAG 1.4.13).
    await expect(async () => {
      if (await covered.count()) await page.keyboard.press("Escape");
      await expect(covered).toHaveCount(0, { timeout: 1000 });
    }).toPass();
    await expect(opener(page)).toBeFocused();
    await expect(covering(page)).toHaveCount(0);
    await expect.poll(() => rewritten(page)).toEqual([]);
  });
