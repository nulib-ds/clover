/*
 * The app over real resources, framed as the servers that show them frame it. It needs
 * the network and the servers it names, so it runs only when asked:
 *
 *   LIVE=1 npm run e2e:mcp -w @nulib/clover -- live
 *
 * Nothing is played, so nothing sounds: a `Sound` is loaded once its stream's parts
 * have been fetched.
 */
import { type Page, expect, test } from "@playwright/test";

import {
  AS_CLAUDE,
  app,
  appFrame,
  displayedWork,
  paintedPdf,
  pdfPlace,
  violations,
  visit,
} from "./host";

test.skip(
  !process.env.LIVE,
  "Opens real resources over the network: run it with LIVE=1.",
);

const DC = "https://api.dc.library.northwestern.edu/api/v2";
const IMAGES = "https://iiif.dc.library.northwestern.edu";
const STREAMS = "https://meadow-streaming.rdc.library.northwestern.edu";

/**
 * The origins a server for Digital Collections declares for the Viewer, for its
 * resources and its requests alike: its API, its image server and its streams.
 */
const DC_DOMAINS = [new URL(DC).origin, IMAGES, STREAMS];

/** What such a server's tools hand the Viewer. */
const POSTCARD = `${DC}/works/0e66d6d8-5dc5-4686-b056-d18682c79ebf?as=iiif`;
const MASKS = `${DC}/collections/c373ecd2-2c45-45f2-9f9e-52dc244870bd?as=iiif`;
const RESULTS = `${DC}/search/works?query=bicycle&size=5&as=iiif`;
const VIDEO = `${DC}/works/d8fb6329-f7fb-48bf-8bb7-70a64ded5a15?as=iiif`;
const SOUND = `${DC}/works/f184ccf3-4ee6-4b64-bb7b-a87bb9d15254?as=iiif`;

/** The IIIF Cookbook's model, and where its file is. */
const MODEL =
  "https://iiif.io/api/cookbook/recipe/0608-mvm-3d/v4/manifest.json";
const MODEL_DOMAINS = ["https://iiif.io", "https://fixtures.iiif.io"];

/** Each answer from `origin`, by how it was asked for and its address. */
const answersFrom = (page: Page, origin: string) => {
  const answers: { how: string; url: string; status: number }[] = [];
  page.on("response", (response) => {
    if (!response.url().startsWith(origin)) return;
    answers.push({
      how: response.request().resourceType(),
      url: response.url(),
      status: response.status(),
    });
  });
  return answers;
};

/**
 * A host's policy, and the domains a server declares under it: the reference host's
 * with those origins alone, and the specification's own, which lets a stream play
 * only where the server declares `blob:` too (`viewer.spec.ts`, "a stream").
 */
const HOSTS = [
  { policy: "reference", more: [] },
  { policy: "spec", more: ["blob:"] },
] as const;

for (const { policy, more } of HOSTS) {
  test.describe(`under the ${policy} policy`, () => {
    test("shows a work's picture, and its image once asked for", async ({
      page,
    }) => {
      const images = answersFrom(page, IMAGES);
      await visit(page, { content: POSTCARD, policy, domains: DC_DOMAINS });
      const viewer = app(page);
      await expect(
        viewer.getByRole("heading", {
          level: 2,
          name: "Deering Library, Northwestern University, Evanston, Ill.",
        }),
      ).toBeVisible();

      // The work names a placeholder for its Canvas: Clover shows that picture first.
      const figure = viewer.locator("figure.clover-canvas");
      const still = figure.locator("img");
      await expect
        .poll(() =>
          still.evaluate((picture: HTMLImageElement) => picture.naturalWidth),
        )
        .toBeGreaterThan(0);

      // Then the image itself, in parts from its server, as its controls are asked for.
      await figure
        .getByRole("button", { name: "Expand viewer controls" })
        .click();
      await expect(figure).toHaveAttribute("data-status", "ready");
      await expect(figure).not.toHaveAttribute("data-unloadable", "true");
      const parts = images.filter(({ how }) => how === "fetch");
      expect(parts.length).toBeGreaterThan(1);
      expect(parts.every(({ status }) => status === 200)).toBe(true);

      expect(await displayedWork(page)).toMatchObject({
        id: POSTCARD,
        type: "Manifest",
        itemCount: 1,
      });
      expect(await violations(page)).toEqual([]);
    });

    for (const [name, content] of [
      ["a Collection", MASKS],
      ["search results", RESULTS],
    ] as const) {
      test(`opens ${name} on its first work, and says so`, async ({ page }) => {
        await visit(page, { content, policy, domains: DC_DOMAINS });
        const viewer = app(page);
        await expect(
          viewer.getByRole("navigation", { name: "Collection" }),
        ).toBeVisible();
        await expect
          .poll(async () => (await displayedWork(page))?.type)
          .toBe("Manifest");
        const { tools } = await page.evaluate(() => window.host.tools());
        expect(tools[0].description).toContain(
          "(opened by default, not user-selected)",
        );
        expect(await violations(page)).toEqual([]);
      });
    }

    test("goes on to the next page of search results", async ({ page }) => {
      // A page of results is a Collection whose last member is the next page's.
      const first = await (await page.request.get(RESULTS)).json();
      const members: { id: string; type: string }[] = first.items;
      expect(members.at(-1)?.type).toBe("Collection");

      await visit(page, { content: RESULTS, policy, domains: DC_DOMAINS });
      const collection = app(page).getByRole("navigation", {
        name: "Collection",
      });
      const count = collection.getByRole("button").first();
      await expect(count).toContainText(`1 / ${members.length}`);

      // To its last member, the next page: Clover enters it, and opens its first work.
      for (let at = 2; at <= members.length; at += 1) {
        await collection.getByRole("button", { name: "Next" }).click();
        if (at < members.length) {
          await expect(count).toContainText(`${at} / ${members.length}`);
        }
      }
      await expect
        .poll(
          async () => {
            const work = await displayedWork(page);
            return (
              work?.type === "Manifest" &&
              !members.some(({ id }) => id === work.id)
            );
          },
          { timeout: 30_000 },
        )
        .toBe(true);
      await expect(count).toContainText("1 / ");
      expect(await violations(page)).toEqual([]);
    });

    test("loads a video's stream", async ({ page, browserName }) => {
      test.skip(
        browserName === "chromium",
        "Playwright's Chromium has none of the codecs these streams use.",
      );
      await visit(page, {
        content: VIDEO,
        policy,
        domains: [...DC_DOMAINS, ...more],
      });
      const element = app(page).locator("video");
      await expect
        .poll(
          () =>
            element.evaluate((video: HTMLVideoElement) => ({
              loaded: video.readyState >= HTMLMediaElement.HAVE_METADATA,
              paused: video.paused,
            })),
          { timeout: 30_000 },
        )
        .toEqual({ loaded: true, paused: true });
      await expect(
        app(page).getByText("This video could not be loaded."),
      ).toHaveCount(0);
      expect(await violations(page)).toEqual([]);
    });

    test("loads a sound's stream", async ({ page, browserName }) => {
      test.skip(
        browserName === "chromium",
        "Playwright's Chromium has none of the codecs these streams use.",
      );
      const stream = answersFrom(page, STREAMS);
      await visit(page, {
        content: SOUND,
        policy,
        domains: [...DC_DOMAINS, ...more],
      });
      await expect(
        app(page).locator(".clover-canvas-player-title"),
      ).toBeVisible();
      // Its parts, after the lists that name them.
      await expect
        .poll(() => stream.filter(({ url }) => !url.includes(".m3u8")).length, {
          timeout: 30_000,
        })
        .toBeGreaterThan(0);
      await expect(
        app(page).getByText("This audio could not be loaded."),
      ).toHaveCount(0);
      expect(await violations(page)).toEqual([]);
    });

    test("draws a model", async ({ page }) => {
      // Its file is some megabytes, from a server that takes its time over them.
      test.setTimeout(120_000);
      await visit(page, { content: MODEL, policy, domains: MODEL_DOMAINS });
      await expect(app(page).getByTestId("clover-scene")).toHaveAttribute(
        "data-status",
        "ready",
        { timeout: 90_000 },
      );
      expect(await violations(page)).toEqual([]);
    });
  });
}

/*
 * PDFs whose servers let no other site read them, so the app asks its own for them
 * (`pdf.spec.ts`): Douglass's Narrative, from the Internet Archive, and NASA's report on
 * Apollo 11, 12 MB, each opened at a page well into it.
 */
for (const { title, file, at, of, says } of [
  {
    title: "Narrative of the life of Frederick Douglass",
    file: "https://archive.org/download/DKC0109/DKC_0109_text.pdf",
    at: 25,
    of: 142,
    says: /I hid myself in a closet/,
  },
  {
    title: "Apollo 11 mission report",
    file: "https://ntrs.nasa.gov/api/citations/19710015566/downloads/19710015566.pdf",
    at: 131,
    of: 230,
    // As a machine read it: some of its words run together.
    says: /435\s*seconds/,
  },
])
  test(`opens the ${title}, a PDF, at page ${at}`, async ({ page }) => {
    test.setTimeout(120_000);
    await visit(page, {
      preview: {
        resource: paintedPdf(
          "https://example.org/report/manifest.json",
          title,
          file,
        ),
        at: { pdfPage: at },
      },
      ...AS_CLAUDE,
    });
    const view = app(page).locator(".clover-pdf");
    await expect(view).toHaveAttribute("data-status", "ready", {
      timeout: 90_000,
    });
    await expect(pdfPlace(page)).toHaveText(`${at} / ${of}`);
    await expect(
      view.getByRole("group", { name: new RegExp(`(^| )${at} / ${of}$`) }),
    ).toContainText(says, { timeout: 30_000 });
    // Both the file and what reads it came through the app's own server.
    expect(
      (await violations(page)).every(
        ({ directive }) => directive === "connect-src",
      ),
    ).toBe(true);
  });

test("is refused a real stream by the specification's policy, as the server's domains stand", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "webkit",
    "Chromium has no codec for it, and Firefox holds no stream to that policy.",
  );
  await visit(page, { content: VIDEO, policy: "spec", domains: DC_DOMAINS });
  await expect(app(page).locator("video")).toBeVisible();
  await expect
    .poll(async () =>
      (await violations(page)).map(({ directive, blocked }) => [
        directive,
        blocked,
      ]),
    )
    .toEqual([["media-src", "blob"]]);
  const frame = await appFrame(page);
  expect(
    await frame.evaluate(() => document.querySelector("video")!.readyState),
  ).toBe(0);
});
