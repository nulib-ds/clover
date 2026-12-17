import { type FrameLocator, type Page, expect, test } from "@playwright/test";

import {
  AS_CLAUDE,
  BOOK,
  LOCAL,
  LOCAL_BOOK,
  LOCAL_PLACES,
  LOCAL_SOUND,
  LOCAL_VIDEO,
  MAPPED,
  answered,
  app,
  appFrame,
  open,
  sent,
} from "./host";

/*
 * Full screen, never in the conversation (Mat, 2026-12-17: "make sure clover mcp always
 * disables full screen in all instances"). The app tells its host it is shown inline
 * alone, so no host makes it full screen, and no view offers Full screen among its
 * controls, the Viewer in each template or a layout's parts, whatever the layout gave
 * them. Each is shown in a frame that may go
 * full screen, where a `Sound`'s player would offer it too, as a picture's and a
 * Scene's controls do in any frame; the rest of each cluster is held as Clover lays it
 * out, stop by stop.
 */

/** The paged catalog (Clover's copy of the docs' mock): its pages wait behind a placeholder. */
const PAGED = `${LOCAL}/mocks/paged/manifest.json`;
/** Cookbook 0608: a model in a Scene. */
const MODEL = `${LOCAL}/0608-mvm-3d-v4.json`;

/** What `clover_preview_layout` says where a layout asked for a view's controls. */
const LEFT_OUT = /without Full screen/;

/** The view's own controls on a picture, in Clover's order, which More holds where it is. */
const PICTURE = [
  "Zoom in",
  "Zoom out",
  "Rotate right",
  "Rotate left",
  "Reset zoom",
];
const SCENE = [
  "Zoom in",
  "Zoom out",
  "Rotate up",
  "Rotate left",
  "Rotate right",
  "Rotate down",
  "Reset view",
];
const MEDIA = ["Seek", "Play", "Mute", "Volume"];

/**
 * Each stop the keyboard makes in a view, by its name, from its first on, until it
 * leaves the view: what a person meets, in the order they meet it.
 */
async function stops(page: Page, view: string) {
  const frame = await appFrame(page);
  await frame.evaluate((selector) => {
    const tabbable = [
      ...document
        .querySelector(selector)!
        .querySelectorAll<HTMLElement>(
          "a[href], button, input, select, textarea, [tabindex]",
        ),
    ].filter(
      (each) =>
        each.tabIndex >= 0 &&
        !(each as HTMLButtonElement).disabled &&
        !each.closest("[inert], [hidden]") &&
        each.getClientRects().length > 0,
    );
    tabbable[0].focus();
  }, view);
  const met: string[] = [];
  for (let presses = 0; presses < 40; presses++) {
    const stop = await frame.evaluate((selector) => {
      const active = document.activeElement as HTMLElement | null;
      if (!active?.closest(selector)) return null;
      const by = active.getAttribute("aria-labelledby");
      return (
        active.getAttribute("aria-label") ??
        (by
          ? by
              .split(" ")
              .map((id) => document.getElementById(id)?.textContent ?? "")
              .join(" ")
          : active.textContent) ??
        ""
      ).trim();
    }, view);
    if (stop === null) break;
    met.push(stop);
    await page.keyboard.press("Tab");
  }
  return met;
}

/** Each control in a view's clusters whose Tip does not say its name, as each should. */
const untipped = (viewer: FrameLocator, view: string) =>
  viewer
    .locator(
      `${view} :is(.clover-canvas-controls, .clover-canvas-transport, .clover-scene-navigation) button[aria-label]`,
    )
    .evaluateAll((buttons) =>
      buttons
        .filter((button) => button.getClientRects().length > 0)
        .filter(
          (button) =>
            !button
              .querySelector(".clover-tip")
              ?.textContent?.startsWith(button.getAttribute("aria-label")!),
        )
        .map((button) => button.getAttribute("aria-label")),
    );

/** No Full screen, nor Exit full screen, anywhere in the frame. */
const noFullScreen = (viewer: FrameLocator) =>
  expect(viewer.getByRole("button", { name: /full screen/i })).toHaveCount(0);

/** A Body's picture, or a Canvas's, drawn. */
const drawn = (viewer: FrameLocator) =>
  expect(viewer.locator("figure.clover-canvas")).toHaveAttribute(
    "data-status",
    "ready",
  );

test("tells its host it is shown inline alone, so no host makes it full screen", async ({
  page,
}) => {
  await open(page, { content: BOOK });
  expect((await sent(page)).capabilities).toEqual({
    tools: { listChanged: true },
    availableDisplayModes: ["inline"],
  });
});

const VIEWS: {
  name: string;
  layout: Record<string, unknown>;
  /** What else the host is asked for: reads passed on to the server, for media. */
  asked?: Parameters<typeof open>[1];
  /** Whether the layout asks for the view's controls, which the answer speaks to. */
  asks?: true;
  /** The view whose controls are held. */
  view: string;
  /** Shown once the view's controls are. */
  ready(viewer: FrameLocator): Promise<void>;
  /** The keyboard's stops in the view. */
  met: string[];
}[] = [
  {
    name: "a Body over a picture",
    layout: { resource: LOCAL_BOOK, parts: [{ part: "Body" }] },
    view: "figure.clover-canvas",
    ready: drawn,
    met: [...PICTURE, "Blank page"],
  },
  {
    name: "a Canvas by itself, its controls asked for",
    layout: {
      resource: LOCAL_BOOK,
      parts: [{ part: "Canvas", props: { controls: true } }],
    },
    asks: true,
    view: "figure.clover-canvas",
    ready: drawn,
    met: [...PICTURE, "Blank page"],
  },
  {
    name: "a Body over a Scene",
    layout: { resource: MODEL, parts: [{ part: "Body" }] },
    view: "[data-testid=clover-scene]",
    ready: (viewer) =>
      expect(viewer.getByRole("group", { name: "Rotate" })).toBeVisible(),
    met: [...SCENE, "A Scene"],
  },
  {
    name: "a Scene by itself, its controls asked for",
    layout: {
      resource: MODEL,
      parts: [{ part: "Scene", props: { controls: true } }],
    },
    asks: true,
    view: "[data-testid=clover-scene]",
    ready: (viewer) =>
      expect(viewer.getByRole("group", { name: "Rotate" })).toBeVisible(),
    met: [...SCENE, "A Scene"],
  },
  {
    name: "a Body over a Video",
    layout: { resource: LOCAL_VIDEO, parts: [{ part: "Body" }] },
    asked: AS_CLAUDE,
    view: "figure.clover-canvas",
    ready: (viewer) =>
      expect(viewer.getByRole("button", { name: "Play" })).toBeVisible(),
    met: ["Dickson Greeting", ...MEDIA, "Fill frame"],
  },
  {
    name: "a Timeline by itself over a Sound, its controls asked for",
    layout: {
      resource: LOCAL_SOUND,
      parts: [{ part: "Timeline", props: { controls: true } }],
    },
    asked: AS_CLAUDE,
    asks: true,
    view: "figure",
    ready: (viewer) =>
      expect(viewer.getByRole("button", { name: "Play" })).toBeVisible(),
    met: ["Two seconds of silence", ...MEDIA],
  },
  {
    name: "a Body beside the Map component",
    layout: MAPPED,
    asked: AS_CLAUDE,
    view: "figure.clover-canvas",
    ready: async (viewer) => {
      await drawn(viewer);
      await expect(viewer.locator(".clover-geomap")).toBeVisible();
    },
    met: [...PICTURE, "Annotations", "Map", "Sheet 1"],
  },
];

for (const { name, layout, asked, asks, view, ready, met } of VIEWS) {
  test(`offers no Full screen, the rest of its controls in order, each named: ${name}`, async ({
    page,
  }) => {
    await open(page, { preview: { layout }, fullscreen: 1, ...asked });
    const { answer } = await answered(page);
    expect(answer).toMatchObject({ ok: true, shown: true });
    // Said where the layout asked for the view's controls, and only there.
    expect((answer.notes as string[]).some((note) => LEFT_OUT.test(note))).toBe(
      asks === true,
    );
    const viewer = app(page);
    await ready(viewer);
    // A frame where Full screen would work.
    expect(
      await (await appFrame(page)).evaluate(() => document.fullscreenEnabled),
    ).toBe(true);
    await noFullScreen(viewer);
    expect(await stops(page, view)).toEqual(met);
    expect(await untipped(viewer, view)).toEqual([]);
  });
}

test("offers no Full screen with a Body's map expanded over it, where Full screen was the one control of the view's left", async ({
  page,
}) => {
  await open(page, {
    preview: { layout: { resource: LOCAL_PLACES, parts: [{ part: "Body" }] } },
    fullscreen: 1,
    ...AS_CLAUDE,
  });
  const viewer = app(page);
  await drawn(viewer);
  await viewer.getByRole("button", { name: "Map", exact: true }).click();
  await viewer.getByRole("button", { name: "Expand map" }).click();
  await expect(viewer.locator("figure.clover-canvas")).toHaveAttribute(
    "data-place",
    "swapped",
  );
  await noFullScreen(viewer);
  // The cluster's, not the map's own, which come as it draws.
  const cluster = "figure.clover-canvas .clover-canvas-controls";
  expect(await stops(page, cluster)).toEqual(["Annotations", "Map"]);
  expect(await untipped(viewer, "figure.clover-canvas")).toEqual([]);
});

test.describe("the Viewer, in each template", () => {
  test("offers no Full screen in its Default template, a resource alone", async ({
    page,
  }) => {
    await open(page, { content: BOOK, fullscreen: 1 });
    const viewer = app(page);
    await drawn(viewer);
    expect(
      await (await appFrame(page)).evaluate(() => document.fullscreenEnabled),
    ).toBe(true);
    await noFullScreen(viewer);
    const body = ".clover-template-default figure.clover-canvas";
    expect(await stops(page, `${body} .clover-canvas-controls`)).toEqual(
      PICTURE,
    );
    expect(await untipped(viewer, body)).toEqual([]);
  });

  test("offers no Full screen in Document's full viewer, where the layout asks for its controls", async ({
    page,
  }) => {
    await open(page, {
      preview: {
        resource: LOCAL_BOOK,
        layout: {
          viewer: { template: "document", props: { controls: true } },
        },
      },
      fullscreen: 1,
    });
    const { answer } = await answered(page);
    expect((answer.notes as string[]).some((note) => LEFT_OUT.test(note))).toBe(
      true,
    );
    const viewer = app(page);
    const live = ".clover-template-document-live";
    await drawn(viewer);
    await noFullScreen(viewer);
    // Enter on the page's Canvas opens it as the full viewer, with the view's controls.
    await viewer.locator(`${live} .clover-canvas-viewport`).focus();
    await page.keyboard.press("Enter");
    await expect(
      viewer.locator(live).getByRole("button", { name: "Zoom in" }),
    ).toBeVisible();
    await noFullScreen(viewer);
    expect(await stops(page, `${live} .clover-canvas-controls`)).toEqual(
      PICTURE,
    );
    expect(await untipped(viewer, live)).toEqual([]);
  });

  test("offers no Full screen for a Video in Document's full viewer, where its player would", async ({
    page,
  }) => {
    // Never playing aloud, whatever the player does.
    await page.addInitScript(() => {
      Object.defineProperty(HTMLMediaElement.prototype, "muted", {
        get: () => true,
        set: () => undefined,
        configurable: true,
      });
    });
    await open(page, {
      preview: {
        resource: LOCAL_VIDEO,
        layout: { viewer: { template: "document" } },
      },
      fullscreen: 1,
      ...AS_CLAUDE,
    });
    const viewer = app(page);
    await expect(
      viewer.locator(".clover-template-document-live-play"),
    ).toBeVisible();
    // Pressed off its Play, the page opens as the full viewer without playing, its
    // player's controls over it.
    const page1 = viewer.locator(".clover-template-document-live");
    const { width, height } = (await page1.boundingBox())!;
    await page1.click({ position: { x: width * 0.25, y: height * 0.75 } });
    const body = ".clover-template-document-live figure.clover-canvas";
    await expect(
      viewer.locator(body).getByRole("slider", { name: "Seek" }),
    ).toBeVisible();
    await noFullScreen(viewer);
    // Its player's controls, Mute named Unmute as the guard keeps it muted.
    expect(await stops(page, body)).toEqual([
      "Dickson Greeting",
      "Seek",
      "Play",
      "Unmute",
      "Volume",
      "Fill frame",
    ]);
    expect(await untipped(viewer, body)).toEqual([]);
  });

  test("offers no Full screen in the Gallery's lightbox", async ({ page }) => {
    await open(page, {
      preview: {
        resource: LOCAL_BOOK,
        layout: { viewer: { template: "gallery" } },
      },
      fullscreen: 1,
    });
    const viewer = app(page);
    await viewer.getByRole("option").first().click();
    const body = ".clover-template-lightbox figure.clover-canvas";
    await expect(viewer.locator(body)).toHaveAttribute("data-status", "ready");
    await noFullScreen(viewer);
    expect(await stops(page, `${body} .clover-canvas-controls`)).toEqual(
      PICTURE,
    );
    expect(await untipped(viewer, body)).toEqual([]);
  });
});

test.describe("the view's controls behind More", () => {
  test("are every one but Full screen, where a Body keeps them there", async ({
    page,
  }) => {
    await open(page, {
      preview: {
        layout: {
          resource: LOCAL_BOOK,
          parts: [{ part: "Body", props: { collapseControls: "always" } }],
        },
      },
      fullscreen: 1,
    });
    const viewer = app(page);
    await drawn(viewer);
    await noFullScreen(viewer);
    await viewer
      .getByRole("button", { name: "Expand viewer controls" })
      .click();
    await noFullScreen(viewer);
    expect(await stops(page, "figure.clover-canvas")).toEqual([
      ...PICTURE,
      "Collapse viewer controls",
      "Blank page",
    ]);
    expect(await untipped(viewer, "figure.clover-canvas")).toEqual([]);
    // Pressed again, by the keyboard, More closes its tray, focus staying on it.
    await viewer
      .getByRole("button", { name: "Collapse viewer controls" })
      .press("Enter");
    await expect(
      viewer.getByRole("button", { name: "Expand viewer controls" }),
    ).toBeFocused();
    await expect(viewer.getByRole("button", { name: "Zoom in" })).toHaveCount(
      0,
    );
  });

  test("are every one but Full screen, as a placeholder opens the view and them", async ({
    page,
  }) => {
    await open(page, {
      preview: { layout: { resource: PAGED, parts: [{ part: "Body" }] } },
      fullscreen: 1,
    });
    const viewer = app(page);
    await viewer
      .getByRole("button", { name: "Expand viewer controls" })
      .click();
    await drawn(viewer);
    await noFullScreen(viewer);
    expect(await stops(page, "figure.clover-canvas")).toEqual([
      ...PICTURE,
      "Collapse viewer controls",
      "Front Cover",
    ]);
    expect(await untipped(viewer, "figure.clover-canvas")).toEqual([]);
  });
});
