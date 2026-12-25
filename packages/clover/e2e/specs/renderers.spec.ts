import { type Page, expect, test } from "@playwright/test";

import { FRAME } from "../frame";
import { RINGED, edge } from "./edge";
import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * A view a page's own renderer shows (`renderers`), by keyboard alone (N71, 2026-12-22;
 * WCAG 2.1.1, 2.4.3). It may be a frame, whose keys never reach Clover: a page of this
 * site's (`&renders=frame`), or of another's (`elsewhere`), which a browser keeps apart.
 * It may take focus itself (`box`), or not at all (`still`).
 */
const ONE = "https://fixtures.test/generated/1.json";
const PAGES = "https://fixtures.test/generated/12.json";

/** What has focus: in the page, by its name or its words, or in the frame. */
async function focused(page: Page): Promise<string> {
  const own = await page.evaluate(() => {
    const active = document.activeElement;
    if (!active || active === document.body) return "the page";
    if (active.tagName === "IFRAME") return "frame";
    return active.getAttribute("aria-label") || active.textContent || "?";
  });
  if (own !== "frame") return own.trim();
  const words = await page
    .frames()[1]
    .evaluate(() => document.activeElement?.closest("button")?.textContent);
  return words ?? "the frame";
}

/** Whether focus is in the element, or in a frame in it. */
const holds = (page: Page, selector: string) =>
  page.evaluate(
    (within) =>
      Boolean(document.querySelector(within)?.contains(document.activeElement)),
    selector,
  );

/** The page's own button after the Viewer, where Tab goes on from it. */
const after = (page: Page) =>
  page.getByRole("button", { name: "After the Viewer" });

/**
 * The stops a key comes to, one press at a time, focus in the element all the way, up to
 * a last one where one is given.
 */
async function walk(
  page: Page,
  key: string,
  presses: number,
  within: string,
  last?: string,
) {
  const stops: string[] = [];
  for (let press = 0; press < presses; press++) {
    await page.keyboard.press(key);
    // A frame of another site's takes focus a moment later.
    await page.waitForTimeout(60);
    stops.push(await focused(page));
    expect(await holds(page, within), `${key}: ${stops.join(" → ")}`).toBe(
      true,
    );
    if (last && stops.at(-1) === last) break;
  }
  return stops;
}

test.describe("in the Gallery's lightbox", () => {
  const DIALOG = "[role='dialog']";

  for (const renders of ["frame", "elsewhere"])
    for (const panel of ["none", "accordion"])
      test(`Tab goes through a renderer's frame and comes round, either way (${renders}, ${panel === "none" ? "the last thing in it" : "the information panel after it"})`, async ({
        page,
        isMobile,
      }) => {
        test.skip(isMobile, "a keyboard's keys");
        await serveIIIF(page);
        await page.goto(
          `/?scene=gallery&renders=${renders}&panel=${panel}&content=${ONE}`,
        );
        await page.getByRole("option").first().click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await expect(
          page
            .frameLocator("iframe")
            .getByRole("button", { name: "First in the frame" }),
        ).toBeVisible();
        const presses = panel === "none" ? 10 : 24;
        for (const key of ["Tab", "Shift+Tab"]) {
          const stops = await walk(page, key, presses, DIALOG);
          expect(stops, `${key}: ${stops.join(" → ")}`).toEqual(
            expect.arrayContaining([
              "First in the frame",
              "Last in the frame",
              "Close",
            ]),
          );
        }
        // From the page after it, back in at its end.
        await after(page).focus();
        await page.keyboard.press("Shift+Tab");
        await page.waitForTimeout(60);
        expect(await holds(page, DIALOG)).toBe(true);
      });
});

test.describe("among Document's pages", () => {
  const column = (page: Page) =>
    page.locator(".clover-template-document-column");
  const viewport = (page: Page) =>
    page.locator(".clover-template-document-live .clover-canvas-viewport");
  /** Which page is in view, from 1. */
  const inView = (page: Page) =>
    page
      .locator(".clover-template-document-sheet")
      .evaluateAll(
        (sheets) =>
          sheets.findIndex((sheet) => sheet.hasAttribute("data-active")) + 1,
      );
  const resting = async (page: Page, index: number) => {
    await expect.poll(() => inView(page)).toBe(index);
    await expect(column(page)).not.toHaveAttribute("data-scrolling");
  };
  async function open(page: Page, renders: string, query = "") {
    await serveIIIF(page);
    await page.setViewportSize({ width: 1100, height: 760 });
    await page.goto(
      `/?scene=document&renders=${renders}&canvas=2${query}&content=${PAGES}`,
    );
    await expect(page.locator(".clover-canvas")).toHaveAttribute(
      "data-status",
      /ready|loading/,
    );
    await resting(page, 1);
  }

  for (const renders of ["frame", "elsewhere", "box", "still"]) {
    test(`Up and Down go through a page a renderer shows, Enter opens it, and focus is never lost (${renders})`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "a keyboard's keys");
      await open(page, renders);
      await viewport(page).focus();
      await page.keyboard.press("ArrowDown");
      await resting(page, 2);
      const stop = page.getByRole("button", { name: "Page 2", exact: true });
      await expect(stop).toBeFocused();
      await expect(stop).toHaveAccessibleDescription(
        /previous or next page.*Enter to open the page/,
      );
      // On, back to it from the other side, and back.
      await page.keyboard.press("ArrowDown");
      await resting(page, 3);
      await expect(viewport(page)).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await resting(page, 2);
      await expect(stop).toBeFocused();
      await page.keyboard.press("Home");
      await resting(page, 1);
      await expect(viewport(page)).toBeFocused();
      // A page at a time, onto it and off it.
      await page.keyboard.press("PageDown");
      await resting(page, 2);
      await expect(stop).toBeFocused();
      await page.keyboard.press("PageDown");
      await resting(page, 3);
      await expect(viewport(page)).toBeFocused();
      await page.keyboard.press("PageUp");
      await resting(page, 2);
      await expect(stop).toBeFocused();
      // The page's one stop: what the view shows is out of Tab's way until it is opened.
      await page.keyboard.press("Tab");
      await expect(after(page)).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(stop).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      // (Firefox makes a stop of the column itself, as of any box that scrolls.)
      expect(await holds(page, ".clover-template-document-live")).toBe(false);
      await page.keyboard.press("Tab");
      await expect(stop).toBeFocused();
      // Opened as the full viewer, focus on the view itself, named as its page, so its keys
      // work at once whatever it shows: a page on and a page back, and Escape to go back.
      await page.keyboard.press("Enter");
      await expect(column(page)).toHaveAttribute("data-expanded");
      const view = page.getByRole("group", { name: "Page 2", exact: true });
      await expect(view).toBeFocused();
      await page.keyboard.press("PageDown");
      await resting(page, 3);
      await expect(viewport(page)).toBeFocused();
      await page.keyboard.press("PageUp");
      await resting(page, 2);
      await expect(view).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(column(page)).not.toHaveAttribute("data-expanded");
      await expect(stop).toBeFocused();
      // Tab goes into what it shows, a frame's own stops too, whose keys are its own, and
      // out to the way back.
      await page.keyboard.press("Enter");
      await expect(view).toBeFocused();
      const back = page.getByRole("button", { name: "Back to 12 Canvases" });
      const stops: string[] = [];
      while (!stops.at(-1)?.startsWith("Back to") && stops.length < 6) {
        await page.keyboard.press("Tab");
        // A frame of another site's takes focus a moment later.
        await page.waitForTimeout(60);
        stops.push(await focused(page));
      }
      const own = {
        frame: "First in the frame → Last in the frame → ",
        elsewhere: "First in the frame → Last in the frame → ",
        box: "A view of the page's own → ",
        still: "",
      }[renders]!;
      expect(stops.join(" → ")).toContain(`${own}Back to 12 Canvases`);
      await back.press("Enter");
      await expect(column(page)).not.toHaveAttribute("data-expanded");
      await expect(stop).toBeFocused();
    });

    test(`a wheel over a page a renderer shows scrolls the column, and a press opens it (${renders})`, async ({
      page,
      isMobile,
    }) => {
      await open(page, renders);
      await page.getByRole("option", { name: "Page 2", exact: true }).click();
      await resting(page, 2);
      const box = (await page
        .locator(".clover-template-document-live")
        .boundingBox())!;
      const middle = [box.x + box.width / 2, box.y + box.height / 2] as const;
      const top = () => column(page).evaluate((element) => element.scrollTop);
      if (!isMobile) {
        const before = await top();
        await page.mouse.move(...middle);
        await page.mouse.wheel(0, 60);
        await expect.poll(top).toBeGreaterThan(before + 40);
        // At rest: a press as the column settles only stops it.
        let last = 0;
        await expect
          .poll(async () => last === (last = await top()), { intervals: [250] })
          .toBe(true);
        await resting(page, 2);
      }
      await page.mouse.click(...middle);
      await expect(column(page)).toHaveAttribute("data-expanded");
    });
  }

  /*
   * Focus shows over what a renderer shows, whatever its colors and however it is raised
   * (WCAG 2.4.7, 1.4.11): on the button over its preview, then on the view it opens.
   */
  for (const css of ["styles.css", "base.css"])
    for (const forcedColors of ["none", "active"] as const)
      test(`focus on a page a renderer shows is seen over it (${css}, forced colors ${forcedColors})`, async ({
        page,
        browserName,
        isMobile,
      }) => {
        test.skip(isMobile, "a keyboard's focus");
        test.skip(
          forcedColors === "active" && browserName === "webkit",
          "not emulated in WebKit",
        );
        await page.emulateMedia({ forcedColors });
        await open(page, "still", css === "base.css" ? "&css=base" : "");
        await viewport(page).focus();
        await page.keyboard.press("ArrowDown");
        await resting(page, 2);
        const stop = page.getByRole("button", { name: "Page 2", exact: true });
        await expect(stop).toBeFocused();
        await expect.poll(() => edge(page, stop)).toMatch(RINGED);
        await page.keyboard.press("Enter");
        const view = page.getByRole("group", { name: "Page 2", exact: true });
        await expect(view).toBeFocused();
        await expect.poll(() => edge(page, view)).toMatch(RINGED);
        await page.evaluate(() =>
          (document.activeElement as HTMLElement).blur(),
        );
        await expect.poll(() => edge(page, view)).not.toMatch(/dark/);
      });

  // A pointer's press opened it on 4.16.5 where a keyboard had no way to.
  for (const renders of ["box", "still"])
    test(`a press in a renderer's only page is its own (${renders})`, async ({
      page,
    }) => {
      await serveIIIF(page);
      await page.goto(`/?scene=document&renders=${renders}&content=${ONE}`);
      const view = page.getByRole("group", { name: "Page 1", exact: true });
      await expect(view).toBeVisible();
      await expect(column(page)).not.toHaveAttribute("data-scrolling");
      await view.click();
      await expect(column(page)).not.toHaveAttribute("data-expanded");
    });

  // An annotation opens the full viewer on one page too, which had no way back here.
  for (const renders of ["frame", "still"])
    test(`a renderer's only page, opened from an annotation, has its way back (${renders})`, async ({
      page,
    }) => {
      await serveIIIF(page);
      await page.goto(
        `/?scene=document&renders=${renders}&content=https://fixtures.test/generated/1-commented-1.json`,
      );
      await page
        .locator(".clover-template-document-toolbar")
        .getByRole("button", { name: "Annotations" })
        .click();
      await page.locator(".clover-annotations-entry").click();
      await expect(column(page)).toHaveAttribute("data-expanded");
      const back = page.getByRole("button", { name: "Back to 1 Canvases" });
      await back.press("Enter");
      await expect(column(page)).not.toHaveAttribute("data-expanded");
      await expect(back).toBeHidden();
      await expect(
        page.getByRole("group", { name: "Page 1", exact: true }),
      ).toBeFocused();
    });

  // The same code under Preact, which redraws in its own time.
  test("a <clover-viewer> goes through a page a renderer shows, opens it and comes back alike", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's keys");
    await serveIIIF(page);
    await page.setViewportSize({ width: 1100, height: 760 });
    await page.addInitScript(
      ([content, srcdoc]) =>
        addEventListener("DOMContentLoaded", () => {
          const viewer = document.createElement("clover-viewer");
          viewer.setAttribute("template", "document");
          viewer.setAttribute("iiif-content", content);
          Object.assign(viewer, {
            renderers: [
              {
                canvasId: [content.replace(".json", "/canvas/2")],
                render: (container: HTMLElement) =>
                  container.append(
                    Object.assign(document.createElement("iframe"), {
                      srcdoc,
                      title: "A view of the page's own",
                    }),
                  ),
              },
            ],
          });
          document.querySelector("main")!.replaceChildren(viewer);
        }),
      [PAGES, FRAME],
    );
    await page.goto(ELEMENTS_URL);
    await expect(viewport(page)).toBeVisible();
    await resting(page, 1);
    await viewport(page).focus();
    await page.keyboard.press("ArrowDown");
    await resting(page, 2);
    const stop = page.getByRole("button", { name: "Page 2", exact: true });
    await expect(stop).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(column(page)).toHaveAttribute("data-expanded");
    await expect(
      page.getByRole("group", { name: "Page 2", exact: true }),
    ).toBeFocused();
    const stops = await walk(page, "Tab", 4, "clover-viewer");
    expect(stops.join(" → ")).toContain(
      "First in the frame → Last in the frame → Back to 12 Canvases",
    );
    await page.getByRole("button", { name: "Back to 12 Canvases" }).focus();
    await page.keyboard.press("Enter");
    await expect(column(page)).not.toHaveAttribute("data-expanded");
    await expect(stop).toBeFocused();
    await page.keyboard.press("PageDown");
    await resting(page, 3);
    await expect(viewport(page)).toBeFocused();
  });

  test("a renderer's only page is live at once, as nothing scrolls past it", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's keys");
    await serveIIIF(page);
    await page.goto(`/?scene=document&renders=frame&content=${ONE}`);
    const first = page
      .frameLocator("iframe")
      .getByRole("button", { name: "First in the frame" });
    await expect(first).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Page 1", exact: true }),
    ).toHaveCount(0);
    const stops = await walk(page, "Tab", 12, "body", "After the Viewer");
    expect(stops.join(" → ")).toMatch(
      /First in the frame → Last in the frame → After the Viewer$/,
    );
  });
});

test("in Default, Tab goes through a renderer's frame and on", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's keys");
  await serveIIIF(page);
  await page.goto(`/?scene=default&renders=frame&content=${PAGES}`);
  await expect(
    page
      .frameLocator("iframe")
      .getByRole("button", { name: "First in the frame" }),
  ).toBeVisible();
  const stops = await walk(page, "Tab", 40, "body", "After the Viewer");
  expect(stops.join(" → ")).toMatch(
    /First in the frame → Last in the frame → .+ → After the Viewer$/,
  );
});

/*
 * What its Body is given, the information panel's toggle while the panel is closed, shows
 * over a view that a renderer of the page's shows, whatever the renderer does with it (N78,
 * 2026-12-22; WCAG 2.1.1, 2.4.3). One that left it out, as the documented renderer does,
 * left a panel once closed with nothing to open it, and focus on the page.
 */
test.describe("the information panel's toggle over a view a renderer shows", () => {
  const toggle = (page: Page) =>
    page.getByRole("button", { name: "More information" });
  const panel = (page: Page) => page.locator(".clover-template-panel");

  /** Whether it is open: beside the view, on the bar between; else over the view. */
  const isOpen = async (page: Page, open: boolean) => {
    await expect(toggle(page)).toHaveCount(1);
    await expect(toggle(page)).toHaveAttribute("aria-expanded", String(open));
    await expect(panel(page)).toBeVisible({ visible: open });
  };

  /** How far in it is from the Body's top end, and whether a press there is its own. */
  const place = (page: Page) =>
    toggle(page).evaluate((button) => {
      const body = button.closest(".clover-body")!;
      const box = body.getBoundingClientRect();
      const { left, right, top, width, height } =
        button.getBoundingClientRect();
      return {
        in: Math.round(
          getComputedStyle(body).direction === "rtl"
            ? left - box.left
            : box.right - right,
        ),
        down: Math.round(top - box.top),
        pressed: button.contains(
          document.elementFromPoint(left + width / 2, top + height / 2),
        ),
      };
    });
  // Clover's inset (`l`, 1.618rem), where a Canvas's controls are.
  const CORNER = { in: 26, down: 26, pressed: true };

  for (const [scene, where] of [
    ["viewer", "Default"],
    ["gallery", "the Gallery's lightbox"],
  ])
    for (const renders of ["still", "frame", "box"])
      test(`the panel closed, it has focus at the view's top end, and opens the panel again (${where}, ${renders})`, async ({
        page,
        isMobile,
      }) => {
        test.skip(isMobile, "a keyboard's keys, the panel beside the view");
        await serveIIIF(page);
        await page.goto(`/?scene=${scene}&renders=${renders}&content=${ONE}`);
        if (scene === "gallery") await page.getByRole("option").first().click();
        await isOpen(page, true);
        await toggle(page).press("Enter");
        await isOpen(page, false);
        await expect(toggle(page)).toBeFocused();
        expect(await place(page)).toEqual(CORNER);
        await page.keyboard.press("Enter");
        await isOpen(page, true);
        await expect(toggle(page)).toBeFocused();
      });

  test("on a narrow page, where the panel starts closed, it opens over the view and closes again", async ({
    page,
  }) => {
    await serveIIIF(page);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`/?scene=viewer&renders=still&content=${ONE}`);
    await isOpen(page, false);
    await toggle(page).click();
    await isOpen(page, true);
    await expect.poll(() => holds(page, ".clover-template-panel")).toBe(true);
    // In place, too: pressed as it slides in, its button is down on one thing and up on another.
    await expect
      .poll(() =>
        panel(page).evaluate(
          (pane) =>
            !pane.getAnimations().length &&
            pane.getBoundingClientRect().right <= innerWidth + 0.5,
        ),
      )
      .toBe(true);
    // The panel lies over the view and what is over the view, and its close button too.
    await page.getByRole("button", { name: "Close information panel" }).click();
    await isOpen(page, false);
    await expect(toggle(page)).toBeFocused();
  });

  test("it keeps its place from a view of Clover's to one a renderer shows, and back", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the panel beside the view");
    await serveIIIF(page);
    await page.goto(`/?scene=viewer&renders=still&canvas=2&content=${PAGES}`);
    await isOpen(page, true);
    await toggle(page).click();
    await isOpen(page, false);
    const before = await place(page);
    expect(before).toEqual(CORNER);
    const body = page.locator(".clover-body");
    for (const [name, renderer] of [
      ["Page 2", "custom"],
      ["Page 3", "canvas"],
    ]) {
      await page.getByRole("option", { name, exact: true }).click();
      await expect(body).toHaveAttribute("data-renderer", renderer);
      await isOpen(page, false);
      expect(await place(page), name).toEqual(before);
    }
  });

  for (const css of ["styles.css", "base.css"])
    for (const dir of ["ltr", "rtl"])
      test(`it is in the corner on the panel's side, over whatever the view raises (${css}, ${dir})`, async ({
        page,
        isMobile,
      }) => {
        test.skip(isMobile, "the panel beside the view");
        await page.addInitScript((given) => {
          addEventListener("DOMContentLoaded", () => {
            document.documentElement.dir = given;
          });
        }, dir);
        await serveIIIF(page);
        await page.goto(
          `/?scene=viewer&renders=still${css === "base.css" ? "&css=base" : ""}&content=${ONE}`,
        );
        await isOpen(page, true);
        await toggle(page).click();
        await isOpen(page, false);
        expect(await place(page)).toEqual(CORNER);
        // Between the view's top corners, a press is the view's own.
        const box = (await page.locator(".clover-body").boundingBox())!;
        expect(
          await page.evaluate(
            ([x, y]) => document.elementFromPoint(x, y)?.textContent,
            [box.x + box.width / 2, box.y + 40],
          ),
        ).toBe("Nothing here takes focus.");
      });

  test("without the stylesheet, it lies over the view, and takes its press", async ({
    page,
  }) => {
    await serveIIIF(page);
    await page.goto(`/?scene=viewer&renders=still&css=0&content=${ONE}`);
    await expect(toggle(page)).toHaveCount(1);
    if ((await toggle(page).getAttribute("aria-expanded")) === "true")
      await toggle(page).click();
    await isOpen(page, false);
    expect((await place(page)).pressed).toBe(true);
    await toggle(page).click();
    await isOpen(page, true);
  });

  test("a renderer that places it in a bar of its own shows the one, with focus", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's keys, the panel beside the view");
    await serveIIIF(page);
    await page.goto(`/?scene=viewer&renders=placed&content=${ONE}`);
    await isOpen(page, true);
    await toggle(page).press("Enter");
    await isOpen(page, false);
    await expect(page.locator(".bar").getByRole("button")).toBeFocused();
    await expect(page.locator(".clover-canvas-controls")).toHaveCount(0);
    await page.keyboard.press("Enter");
    await isOpen(page, true);
    await expect(toggle(page)).toBeFocused();
  });

  test("as a renderer comes to place it, or places it no more, there is still one, and focus stays on it", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's keys, the panel beside the view");
    await serveIIIF(page);
    await page.goto(`/?scene=viewer&renders=late&content=${ONE}`);
    await isOpen(page, true);
    await toggle(page).press("Enter");
    await isOpen(page, false);
    await expect(toggle(page)).toBeFocused();
    const bar = page.locator(".bar").getByRole("button");
    for (const placed of [1, 0, 1]) {
      await page.evaluate(() => dispatchEvent(new Event("bar")));
      await expect(bar).toHaveCount(placed);
      await isOpen(page, false);
      await expect(toggle(page)).toBeFocused();
    }
    // Focus elsewhere is left where it is.
    await after(page).focus();
    await page.evaluate(() => dispatchEvent(new Event("bar")));
    await expect(bar).toHaveCount(0);
    await isOpen(page, false);
    await expect(after(page)).toBeFocused();
  });

  /*
   * Document's full viewer gives its Body a control too, its Map, whose map lies in the
   * Body: in its box under the control, then expanded, over it.
   */
  test("Document's Map control opens its map over a page a renderer shows, expands it and puts it away", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's keys");
    await serveIIIF(page);
    await page.route("https://tiles.openfreemap.org/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ version: 8, sources: {}, layers: [] }),
      }),
    );
    await page.goto(
      "/?scene=document&renders=still&canvas=2&content=https://fixtures.test/0240-navPlace-on-canvases.json",
    );
    const column = page.locator(".clover-template-document-column");
    const opens = page.locator(".clover-template-document-live-open");
    await page.getByRole("option", { name: "Painting" }).click();
    await expect(opens).toBeVisible();
    await expect(column).not.toHaveAttribute("data-scrolling");
    await opens.press("Enter");
    await expect(column).toHaveAttribute("data-expanded");
    const map = page.getByRole("button", { name: "Map", exact: true });
    await map.press("Enter");
    await expect(map).toHaveAttribute("aria-expanded", "true");
    // A press on it is its own, whatever the view under it raises.
    await page.getByRole("button", { name: "Expand map" }).click();
    await expect(page.locator(".clover-geomap")).toHaveAttribute(
      "data-status",
      "ready",
      { timeout: 30_000 },
    );
    // Expanded, its own controls are where the Body's was, which goes under it.
    await expect(map).toHaveCount(0);
    await page
      .getByRole("button", { name: "Image", exact: true })
      .click({ trial: true });
    await page.getByRole("button", { name: "Collapse map" }).press("Enter");
    await expect(map).toBeVisible();
    const close = page.getByRole("button", { name: "Close", exact: true });
    await close.click({ trial: true });
    await close.press("Enter");
    await expect(map).toHaveAttribute("aria-expanded", "false");
    await expect(map).toBeFocused();
  });

  // The same code under Preact; its renderers' box had the toggle in the other corner, and
  // under a view that raises.
  for (const dir of ["ltr", "rtl"])
    test(`a <clover-viewer>'s is there alike (${dir})`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "a keyboard's keys, the panel beside the view");
      await serveIIIF(page);
      await page.addInitScript(
        ([content, given]) =>
          addEventListener("DOMContentLoaded", () => {
            document.documentElement.dir = given;
            const viewer = document.createElement("clover-viewer");
            viewer.setAttribute("iiif-content", content);
            Object.assign(viewer, {
              renderers: [
                {
                  match: () => true,
                  render: (container: HTMLElement) => {
                    const view = document.createElement("p");
                    view.textContent = "Nothing here takes focus.";
                    view.style.cssText =
                      "position: absolute; inset: 0; z-index: 400; margin: 0; background: #888";
                    container.append(view);
                  },
                },
              ],
            });
            document.querySelector("main")!.replaceChildren(viewer);
          }),
        [ONE, dir],
      );
      await page.goto(ELEMENTS_URL);
      await isOpen(page, true);
      await toggle(page).press("Enter");
      await isOpen(page, false);
      await expect(toggle(page)).toBeFocused();
      expect(await place(page)).toEqual(CORNER);
      await page.keyboard.press("Enter");
      await isOpen(page, true);
      await expect(toggle(page)).toBeFocused();
    });
});
