import { createRequire } from "node:module";

import { expect, test } from "@playwright/test";

import type { BrowserContext, Page } from "@playwright/test";

/*
 * IIIF Authorization Flow 2.0 in Clover's gate (`packages/clover/src/core/auth/`,
 * `components/Canvas/AccessGate.tsx`), against the docs' mock provider
 * (`docs/mocks/auth/`), which only `npm run dev` serves: each way in, from its prompt to
 * the view and back by the Body's Log out, by keyboard and against the accessibility tree
 * (WCAG 2.2 AA), in the homepage's playground. A real tab opens for each access service's
 * page, as in a browser. Over a built site, which has no mock to answer, they are skipped.
 */

const axePath = createRequire(__filename).resolve("axe-core/axe.min.js");
const MOCK = "/api/mocks/auth";

test.beforeEach(async ({ request }) => {
  const served = await request.get(`${MOCK}/clickthrough/manifest.json`);
  test.skip(!served.ok(), "The mock provider answers in `npm run dev` alone.");
});

/** The homepage's playground, its Viewer showing the Manifest of a way in, in a template. */
async function openWay(
  page: Page,
  baseURL: string,
  way: string,
  template?: string,
) {
  const manifest = new URL(`${MOCK}/${way}/manifest.json`, baseURL).href;
  const named = template ? `&t=${template}` : "";
  await page.goto(`/?iiif-content=${encodeURIComponent(manifest)}${named}`);
  return page.getByRole("region", { name: "Try the templates" });
}

/** The access service's page, as it opens in a tab of its own. */
async function opened(context: BrowserContext, press: () => Promise<void>) {
  const [tab] = await Promise.all([context.waitForEvent("page"), press()]);
  return tab;
}

/**
 * axe, on the playground's gate: its serious and critical violations, by rule. Once it has
 * faded up as it arrives (`--clover-arrive`), so its colors are read as they rest.
 */
async function violations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const gate = document.querySelector(
      'section[aria-labelledby="playground-title"] .clover-access',
    );
    await Promise.all(
      (gate?.getAnimations({ subtree: true }) ?? []).map(
        (animation) => animation.finished,
      ),
    );
    const result = await (
      window as unknown as {
        axe: {
          run: (
            context: Element | null,
            options: object,
          ) => Promise<{ violations: { id: string; impact: string }[] }>;
        };
      }
    ).axe.run(gate, { resultTypes: ["violations"] });
    return result.violations
      .filter((each) => each.impact === "serious" || each.impact === "critical")
      .map((each) => each.id);
  });
}

test("asks first in the provider's words, then opens the view once its terms are accepted", async ({
  page,
  context,
  baseURL,
}) => {
  const viewer = await openWay(page, baseURL!, "clickthrough");
  const gate = viewer.getByRole("group", { name: "Sensitive material" });
  await expect(gate).toBeVisible();
  // Its note's list kept, and its name, which neither its heading nor its button says.
  await expect(gate.getByRole("listitem")).toHaveText([
    "Accept the terms to view it.",
    "Your acceptance lasts until you log out.",
  ]);
  await expect(gate.getByText("Clover's mock library")).toBeVisible();
  const accept = gate.getByRole("button", { name: "Accept terms and open" });
  await expect(accept).toHaveAccessibleDescription("Opens in a new tab.");
  // Why a try failed shows only after one.
  await expect(gate.getByText("The terms were not accepted")).toHaveCount(0);
  expect(await violations(page)).toEqual([]);
  // Nothing of the view is offered behind it.
  const view = viewer.locator(".clover-canvas-viewport");
  await expect(view).not.toHaveAttribute("aria-roledescription", /./);
  await expect(viewer.getByRole("button", { name: "Zoom in" })).toHaveCount(0);

  // By keyboard: the terms open in a tab, and the prompt says what happens now.
  await accept.focus();
  const terms = await opened(context, () => page.keyboard.press("Enter"));
  await expect(accept).toHaveAccessibleDescription(
    "Finish in the new tab, then come back here.",
  );
  const tile = page.waitForResponse(
    (response) =>
      /\/clickthrough\/iiif\/page-24\/.+\/default\.jpg$/.test(response.url()) &&
      response.status() === 200,
  );
  const closed = terms.waitForEvent("close");
  await terms.getByRole("button", { name: "Accept terms" }).click();
  await closed;
  await page.bringToFront();

  // Granted: the view in the prompt's place, focus on it, and its tiles answered.
  await expect(gate).toHaveCount(0);
  await expect(view).toHaveAttribute("aria-roledescription", "zoomable image");
  await expect(view).toBeFocused();
  await tile;
  await expect(viewer.locator(".clover-access [role=status]")).toHaveText(
    "Access granted.",
  );
  await expect(
    viewer.getByRole("button", { name: "Log out of Clover's mock library" }),
  ).toBeVisible();
});

test("says why a try failed, once the tab closes without access", async ({
  page,
  context,
  baseURL,
}) => {
  const viewer = await openWay(page, baseURL!, "login");
  const gate = viewer.getByRole("group", { name: "Log in to view this item" });
  const logIn = gate.getByRole("button", { name: "Log in" });
  await logIn.focus();
  const login = await opened(context, () => page.keyboard.press("Enter"));
  await login.close();
  await page.bringToFront();
  // The provider's words, said, and shown before its button, which they describe; focus
  // kept on it.
  await expect(viewer.locator(".clover-access [role=status]")).toHaveText(
    "You are not logged in",
  );
  await expect(
    gate.getByRole("paragraph").filter({ hasText: "You are not logged in" }),
  ).toBeVisible();
  await expect(logIn).toHaveAccessibleDescription(
    "You are not logged in Log in in the new tab, then come back here. Opens in a new tab.",
  );
  await expect(logIn).toBeFocused();

  // Again, logged in this time.
  const again = await opened(context, () => page.keyboard.press("Enter"));
  const closed = again.waitForEvent("close");
  await again
    .getByRole("button", { name: "Log in as the test reader" })
    .click();
  await closed;
  await page.bringToFront();
  await expect(gate).toHaveCount(0);
  await expect(viewer.locator(".clover-canvas-viewport")).toBeFocused();
});

test("logs out from the Body's controls, the gate asking again with focus on it", async ({
  page,
  context,
  baseURL,
}) => {
  // Through the terms already: the view opens with no prompt.
  await page.request.get(`${MOCK}/clickthrough/access?accept=1`);
  const viewer = await openWay(page, baseURL!, "clickthrough");
  const view = viewer.locator(".clover-canvas-viewport");
  await expect(view).toHaveAttribute("aria-roledescription", "zoomable image");
  const logOut = viewer.getByRole("button", {
    name: "Log out of Clover's mock library",
  });
  await logOut.focus();
  const bye = await opened(context, () => page.keyboard.press("Enter"));
  await expect(bye.getByRole("heading", { name: "Logged out" })).toBeVisible();
  await bye.close();
  await page.bringToFront();

  const gate = viewer.getByRole("group", { name: "Sensitive material" });
  await expect(gate).toBeVisible();
  await expect(viewer.locator(".clover-access")).toBeFocused();
  await expect(logOut).toHaveCount(0);
  // Asked before any token is had again: no failure, as nothing was tried.
  await expect(gate.getByText("The terms were not accepted")).toHaveCount(0);
});

test("shows Document's other pages as sharp as the one let in to, asking nothing more", async ({
  page,
  context,
  baseURL,
}) => {
  // Page 25's probe, by the token each ask carried.
  const asked: (string | undefined)[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/clickthrough/probe/page-25"))
      asked.push(request.headers().authorization);
  });
  const viewer = await openWay(page, baseURL!, "clickthrough", "document");
  const gate = viewer.getByRole("group", { name: "Sensitive material" });
  await expect(gate).toBeVisible();
  // Behind the gate, the next page's still is what the provider leaves open.
  const still = viewer.locator(".clover-template-document-sheet img").nth(1);
  await expect(still).toHaveAttribute(
    "src",
    /^https:\/\/iiif\.dc\.library\.northwestern\.edu\/.+\/full\/!200,200\//,
  );
  expect(asked).toEqual([]);

  const sharp = page.waitForResponse(
    (response) =>
      /\/clickthrough\/iiif\/page-25\/full\/.+\/default\.jpg$/.test(
        response.url(),
      ) && response.status() === 200,
  );
  const accept = gate.getByRole("button", { name: "Accept terms and open" });
  const terms = await opened(context, () => accept.click());
  const closed = terms.waitForEvent("close");
  await terms.getByRole("button", { name: "Accept terms" }).click();
  await closed;
  await page.bringToFront();

  // Let in to the first page, the next is asked about with its token alone, and shows
  // its own image.
  await expect(gate).toHaveCount(0);
  await expect(still).toHaveAttribute(
    "src",
    /\/clickthrough\/iiif\/page-25\/full\//,
  );
  await sharp;
  expect(asked.length).toBeGreaterThan(0);
  for (const token of asked) expect(token).toMatch(/^Bearer \S+$/);
  // One prompt, one tab: none for the next page.
  expect(context.pages()).toHaveLength(1);
});

test("opens a kiosk's page with no press, and the view once it closes", async ({
  page,
  context,
  baseURL,
}) => {
  const kiosk = context.waitForEvent("page");
  const viewer = await openWay(page, baseURL!, "kiosk");
  const room = await kiosk;
  if (!room.isClosed()) await room.waitForEvent("close");
  await page.bringToFront();
  await expect(viewer.locator(".clover-canvas-viewport")).toHaveAttribute(
    "aria-roledescription",
    "zoomable image",
  );
  await expect(viewer.locator(".clover-access[data-shown]")).toHaveCount(0);
});

test("says why an external service grants no access, and opens on its network", async ({
  page,
  baseURL,
}) => {
  const viewer = await openWay(page, baseURL!, "external");
  const gate = viewer.getByRole("group", {
    name: "Not on the library's network",
  });
  await expect(gate).toBeVisible();
  await expect(gate.getByRole("button")).toHaveCount(0);
  expect(await violations(page)).toEqual([]);

  await page.request.get(`${MOCK}/external/network?join=1`);
  await page.reload();
  await expect(viewer.locator(".clover-canvas-viewport")).toHaveAttribute(
    "aria-roledescription",
    "zoomable image",
  );
  // No logout service, so no Log out.
  await expect(viewer.getByRole("button", { name: /^Log out/ })).toHaveCount(0);
});

test("reflows at 320px, scrolling within the Body by keyboard where it is taller", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const viewer = await openWay(page, baseURL!, "clickthrough");
  const gate = viewer.getByRole("group", { name: "Sensitive material" });
  await expect(gate).toBeVisible();
  const fit = await viewer.locator(".clover-access").evaluate((root) => ({
    across: root.scrollWidth <= root.clientWidth,
    taller: root.scrollHeight > root.clientHeight + 1,
    tabIndex: root.tabIndex,
  }));
  expect(fit.across).toBe(true);
  // Taller than the Body leaves it, the box is a tab stop, to scroll by keyboard.
  expect(fit.tabIndex).toBe(fit.taller ? 0 : -1);
  const box = await gate.getByRole("button").boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(24);
});
