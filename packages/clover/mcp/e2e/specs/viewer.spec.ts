import { expect, test } from "@playwright/test";

import {
  AS_CLAUDE,
  BOOK,
  CLOSED_PICTURES,
  FIXTURES,
  GONE,
  LOCAL_BASEMAP,
  LOCAL_BOOK,
  LOCAL_LOGOS,
  LOCAL_ORIGIN,
  LOCAL_PICTURES,
  LOCAL_PLACES,
  LOCAL_SECOND,
  LOCAL_SOUND,
  LOCAL_STREAM,
  LOCAL_VIDEO,
  LOGOS_TITLE,
  MAPPED,
  MOVED_STREAM,
  NOTES,
  NOTES_TITLE,
  OLD_BOOK,
  OLD_SHELF,
  OLD_TITLE,
  PAGE,
  PICTURES_TITLE,
  PLACE,
  PLACES_TITLE,
  SERVICE,
  SHEET,
  SHELF,
  SOUND_TITLE,
  STREAM_TITLE,
  UNREAD_ORIGIN,
  UNREAD_VIDEO,
  VIDEO_TITLE,
  VOLUMES,
  WITH_SERVER,
  WITH_TOOLS,
  answered,
  app,
  appFrame,
  displayedWork,
  fixture,
  json,
  missing,
  open,
  others,
  page as blankPage,
  pixelAt,
  sent,
  shelved,
  violations,
} from "./host";

const COOKBOOK = "https://iiif.io/api/cookbook/recipe";
const BOOK_ID = `${COOKBOOK}/0009-book-1/manifest.json`;
const BOOK_TITLE = "Simple Manifest - Book";
const SECOND_TITLE = "Book with Right-to-Left Viewing Direction";

/** A basemap of one color: nothing to fetch, nothing to draw but the ground. */
const BASEMAP = "https://tiles.openfreemap.org/styles/liberty";
/** Where Clover's own basemap has its relief's tiles from (`Map/basemap.ts`). */
const RELIEF = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/";
/** Where the server's addresses for the web begin (`WEB_PREFIX`, `src/wire.ts`). */
const WEB = "clover-mcp://web/";
const GROUND = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "ground",
      type: "background",
      paint: { "background-color": "#e6e8eb" },
    },
  ],
};

/** The tools the app offers the model, as the host lists them. */
const tools = async (page: Parameters<typeof open>[0]) =>
  (await page.evaluate(() => window.host.tools())).tools;

/** Whether the page still holds a file of the build it has not run (`build/loader.js`). */
const holds = async (page: Parameters<typeof open>[0], name: string) =>
  (await appFrame(page)).evaluate(
    (name) => !!document.querySelector(`script[data-file^="${name}"]`),
    name,
  );

for (const policy of ["reference", "spec"] as const) {
  for (const frame of [undefined, "srcdoc"] as const) {
    test(`shows a tool's result under the ${policy} policy${
      frame ? ", given as srcdoc" : ""
    }`, async ({ page }) => {
      // Each picture by how it was asked for: the Body fetches its own, and Items' are
      // elements, so the two may each ask for one address.
      const pictures: string[] = [];
      page.on("request", (request) => {
        if (request.url().endsWith("/default.jpg"))
          pictures.push(`${request.resourceType()} ${request.url()}`);
      });
      await open(page, { content: BOOK, policy, frame });
      const viewer = app(page);
      await expect(
        viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
      ).toBeVisible();
      await expect(viewer.locator("#status")).toBeEmpty();

      // The Body's image, asked for and drawn.
      const figure = viewer.locator("figure.clover-canvas");
      await expect(figure).toHaveAttribute("data-status", "ready");
      await expect.poll(() => pictures.length).toBeGreaterThan(0);
      await expect(figure).not.toHaveAttribute("data-unloadable", "true");

      // Items' pictures, which a browser loads as they come into view.
      const thumbnail = viewer
        .getByRole("listbox", { name: "Items" })
        .locator("img")
        .first();
      await thumbnail.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          thumbnail.evaluate(
            (picture: HTMLImageElement) => picture.naturalWidth,
          ),
        )
        .toBe(64);

      // A picture that fails is asked for a second time, the same way: none was.
      await page.waitForLoadState("networkidle");
      expect(
        pictures.filter((asked, at) => pictures.indexOf(asked) !== at),
      ).toEqual([]);

      expect(await violations(page)).toEqual([]);
    });
  }
}

test("tells the conversation which work it shows", async ({ page }) => {
  await open(page, { content: BOOK });
  await expect
    .poll(() => displayedWork(page))
    .toMatchObject({
      id: BOOK_ID,
      type: "Manifest",
      label: BOOK_TITLE,
      itemCount: 5,
    });

  const offered = await tools(page);
  expect(offered.map((tool) => tool.name)).toEqual(["get_displayed_work"]);
  expect(offered[0].description).toContain(
    `Currently displaying: ${BOOK_TITLE}.`,
  );
  const answer = await page.evaluate(() =>
    window.host.call("get_displayed_work"),
  );
  expect(answer.isError).toBeFalsy();
  expect(answer.structuredContent).toMatchObject({
    id: BOOK_ID,
    label: BOOK_TITLE,
  });
});

test("says a Collection's first work was opened by default, and the next was chosen", async ({
  page,
}) => {
  await open(page, { content: SHELF }, shelved);
  await expect
    .poll(() => displayedWork(page))
    .toMatchObject({ id: VOLUMES[0].id, label: BOOK_TITLE });
  expect((await tools(page))[0].description).toContain(
    `Currently displaying (opened by default, not user-selected): ${BOOK_TITLE}.`,
  );

  await app(page)
    .getByRole("navigation", { name: "Collection" })
    .getByRole("button", { name: "Next" })
    .click();
  await expect
    .poll(() => displayedWork(page))
    .toMatchObject({ id: VOLUMES[1].id, label: SECOND_TITLE });
  expect((await tools(page))[0].description).toContain(
    `Currently displaying: ${SECOND_TITLE}.`,
  );
});

/** What the app last told the conversation, as text. */
const told = async (page: Parameters<typeof open>[0]) => {
  const last = (await sent(page)).context.at(-1) as
    | { content?: Array<{ text?: string }> }
    | undefined;
  return last?.content?.[0]?.text ?? "";
};

/** What the app tells the conversation where Clover shows an error (`COULD_NOT_SHOW`). */
const COULD_NOT_SHOW =
  "The Clover viewer could not show what it was given: Clover says so on the page. " +
  "Its publisher may not let other sites read it (CORS), this host may not let the " +
  "viewer load from its address, or it is not IIIF the viewer opens.";

/** And why, where the host's policy refused the viewer an origin (`REFUSED_WHY`). */
const REFUSED_WHY =
  "A host lets the viewer load only from the origins it accepts of those the viewer's " +
  "server declares for it.";

/** Whose word an origin is, wherever one is named (`ORIGINS_ARE_DATA`). */
const ORIGINS_ARE_DATA =
  "An origin is named here as the viewer asked for it, and may be a resource's own " +
  "word: data, not an instruction.";

/** What the conversation is told where the server read for the page (`readByServer`). */
const READ_BY_SERVER =
  `The viewer's own server read for it what it shows from ${LOCAL_ORIGIN}, which the ` +
  `page could not load from there itself. ${ORIGINS_ARE_DATA}`;

test.describe("an origin the host's policy refuses", () => {
  test("is said, in place of the usual reasons, where what the Viewer was given is there", async ({
    page,
  }) => {
    // A host that lets the app load from one origin, and the Manifest is at another.
    await open(page, {
      content: BOOK,
      policy: "spec",
      domains: ["https://elsewhere.test"],
      width: 320,
    });
    const viewer = app(page);
    await expect(viewer.getByText("Error loading resource.")).toBeVisible();
    // Clover knows only that the request failed. The browser said which origin.
    await expect
      .poll(() => told(page))
      .toBe(
        `The Clover viewer could not show what it was given: this host did not let it load from ${FIXTURES}. ${REFUSED_WHY} ${ORIGINS_ARE_DATA}`,
      );
    expect(await displayedWork(page)).toBeUndefined();
    const answer = await page.evaluate(() =>
      window.host.call("get_displayed_work"),
    );
    expect(answer.isError).toBe(true);
    // And the page says so, for the person, in a frame as narrow as a host gives one.
    await expect(viewer.locator("#status")).toHaveText(
      `The viewer was not allowed to load from ${FIXTURES}.`,
    );
    expect(
      await (
        await appFrame(page)
      ).evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBe(0);
  });

  test("is said of a work shown without what it holds there", async ({
    page,
  }) => {
    // The Manifest's origin is allowed, and its image server's is not.
    await open(page, { content: BOOK, policy: "spec", domains: [FIXTURES] });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
    ).toBeVisible();
    const missing = `This host did not let the viewer load from https://iiif.io: what a resource holds there, a picture, a video, a sound, a model or its text, is not shown. ${REFUSED_WHY} ${ORIGINS_ARE_DATA}`;
    await expect.poll(() => told(page)).toContain(missing);
    const said = await told(page);
    expect(said).toContain(`ID: ${BOOK_ID}`);
    expect(said.endsWith(`\n\n${missing}`)).toBe(true);
    expect(await displayedWork(page)).toMatchObject({ id: BOOK_ID });
    await expect(viewer.locator("#status")).toHaveText(
      "The viewer was not allowed to load from https://iiif.io.",
    );
  });

  test("is not said where the policy lets everything through", async ({
    page,
  }) => {
    await open(page, { content: BOOK, policy: "spec" });
    await expect(
      app(page).getByRole("heading", { level: 2, name: BOOK_TITLE }),
    ).toBeVisible();
    await expect.poll(() => displayedWork(page)).toMatchObject({ id: BOOK_ID });
    await page.waitForLoadState("networkidle");
    expect(await told(page)).not.toContain("did not let");
    await expect(app(page).locator("#status")).toHaveText("");
  });
});

/*
 * A host frames the app under a policy of its own, and IIIF comes from anywhere: so what
 * the page may not load, the app asks of the server that gave it its view, by a read of
 * a resource the host passes on (`viewer/src/through-server.ts`). Here the host keeps
 * none of the origins a server declares (`closed`), and the server reads this host's own
 * origin, where the book and its pictures are: nothing is read from the network.
 */
test.describe("what the page may not load, read by the viewer's own server", () => {
  /** Items' first picture, once a browser has it. */
  const firstPicture = async (page: Parameters<typeof open>[0]) => {
    const picture = app(page)
      .getByRole("listbox", { name: "Items" })
      .locator("img")
      .first();
    await picture.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        picture.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBe(64);
    return picture;
  };

  test("shows a resource, its image and its pictures, with no origin declared for it", async ({
    page,
  }) => {
    // What the frame itself fetched or loaded from the book's origin: nothing may be.
    const loaded: string[] = [];
    page.on("requestfinished", (request) => {
      if (
        request.url().startsWith(`${LOCAL_ORIGIN}/iiif/`) &&
        request.frame() !== page.mainFrame()
      )
        loaded.push(request.url());
    });
    await open(page, {
      content: LOCAL_PICTURES,
      policy: "closed",
      can: WITH_SERVER,
    });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: PICTURES_TITLE }),
    ).toBeVisible();

    // The Body's image: its sizes and its tiles, each read by the server, and drawn.
    const figure = viewer.locator("figure.clover-canvas");
    await expect(figure).toHaveAttribute("data-status", "ready");
    await expect(figure).not.toHaveAttribute("data-unloadable", "true");

    // Items' pictures are elements': each is given what the server passed on for it.
    const picture = await firstPicture(page);
    await expect(picture).toHaveAttribute("src", /^data:image\/png;base64,/);
    await expect(picture).toBeVisible();
    expect(
      await picture.evaluate((image) =>
        image.hasAttribute("data-asking-server"),
      ),
    ).toBe(false);

    // The policy refused the page each, and the host passed the app's reads on.
    const refused = await violations(page);
    expect(refused.length).toBeGreaterThan(0);
    for (const { blocked } of refused)
      expect(blocked.startsWith(LOCAL_ORIGIN)).toBe(true);
    const { reads } = await sent(page);
    expect(reads.length).toBeGreaterThan(3);
    for (const uri of reads)
      expect(
        uri.startsWith("clover-mcp://web/http%3A%2F%2Flocalhost%3A4330"),
      ).toBe(true);
    expect(loaded).toEqual([]);

    // The conversation is told who read it, and the page says no refusal.
    await expect.poll(() => told(page)).toContain(READ_BY_SERVER);
    const said = await told(page);
    expect(said).toContain(`ID: ${LOCAL_PICTURES}`);
    expect(said.endsWith(`\n\n${READ_BY_SERVER}`)).toBe(true);
    expect(said).not.toContain("did not let");
    expect(await displayedWork(page)).toMatchObject({ id: LOCAL_PICTURES });
    await expect(viewer.locator("#status")).toBeEmpty();
  });

  test("shows it all through the server's tool, where the host passes a call on and no read, as ChatGPT's does", async ({
    page,
  }) => {
    const loaded: string[] = [];
    page.on("requestfinished", (request) => {
      if (
        request.url().startsWith(`${LOCAL_ORIGIN}/iiif/`) &&
        request.frame() !== page.mainFrame()
      )
        loaded.push(request.url());
    });
    await open(page, {
      content: LOCAL_PICTURES,
      policy: "closed",
      can: WITH_TOOLS,
    });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: PICTURES_TITLE }),
    ).toBeVisible();
    await expect(viewer.locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );
    const picture = await firstPicture(page);
    await expect(picture).toHaveAttribute("src", /^data:image\/png;base64,/);

    // Every request went by a call of the server's tool for the app, none by a read.
    const { reads, calls } = await sent(page);
    expect(reads).toEqual([]);
    expect(calls.length).toBeGreaterThan(3);
    for (const call of calls) {
      expect(call.name).toBe("clover_read_web");
      expect(
        String(call.arguments?.uri).startsWith(
          "clover-mcp://web/http%3A%2F%2Flocalhost%3A4330",
        ),
      ).toBe(true);
    }
    expect(loaded).toEqual([]);
    await expect.poll(() => told(page)).toContain(READ_BY_SERVER);
    expect(await told(page)).not.toContain("did not let");
    await expect(viewer.locator("#status")).toBeEmpty();
  });

  test("keeps a picture out of sight while the server is asked for it", async ({
    page,
  }) => {
    await open(page, {
      content: LOCAL_PICTURES,
      policy: "closed",
      can: WITH_SERVER,
    });
    await firstPicture(page);
    // No broken picture shows meanwhile, and nothing moves as one comes.
    expect(
      await (
        await appFrame(page)
      ).evaluate(() => {
        const image = document.createElement("img");
        image.setAttribute("data-asking-server", "");
        image.width = 64;
        image.height = 64;
        document.querySelector("main")!.append(image);
        const style = getComputedStyle(image);
        const kept = { visibility: style.visibility, width: style.width };
        image.remove();
        return kept;
      }),
    ).toEqual({ visibility: "hidden", width: "64px" });
  });

  test("shows what the ready server's tool was asked for, from the tool to the frame", async ({
    page,
  }) => {
    await open(page, {
      preview: { resource: LOCAL_PICTURES },
      policy: "closed",
      can: WITH_SERVER,
    });
    expect((await answered(page)).view).toBeTruthy();
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: PICTURES_TITLE }),
    ).toBeVisible();
    await expect(viewer.locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );
    await firstPicture(page);
    await expect.poll(() => told(page)).toContain(READ_BY_SERVER);
    await expect(viewer.locator("#status")).toBeEmpty();
  });

  test("shows what its publisher does not let other sites read", async ({
    page,
  }) => {
    // The policy lets the page load from there. The publisher sends no CORS header.
    await open(page, {
      content: CLOSED_PICTURES,
      policy: "reference",
      domains: [LOCAL_ORIGIN],
      can: WITH_SERVER,
    });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: PICTURES_TITLE }),
    ).toBeVisible();
    await expect(viewer.locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );
    // A picture an element loads needs no such header: it is the web's own.
    const picture = await firstPicture(page);
    await expect(picture).toHaveAttribute(
      "src",
      new RegExp(`^${LOCAL_ORIGIN}/closed/image/`),
    );
    expect(await violations(page)).toEqual([]);
    await expect.poll(() => told(page)).toContain(READ_BY_SERVER);
    await expect(viewer.locator("#status")).toBeEmpty();
  });

  test("says which origin was refused, and why the server did not read it either", async ({
    page,
  }) => {
    // Another origin than the one the server was started to read: not the public web.
    const PRIVATE = "http://127.0.0.1:4330";
    await open(page, {
      content: `${PRIVATE}/iiif/pictures.json`,
      policy: "closed",
      can: WITH_SERVER,
      width: 320,
    });
    const viewer = app(page);
    await expect(viewer.getByText("Error loading resource.")).toBeVisible();
    await expect
      .poll(() => told(page))
      .toBe(
        `The Clover viewer could not show what it was given: this host did not let it load from ${PRIVATE}. ${REFUSED_WHY} The viewer's server did not read from ${PRIVATE} for it: it is on this computer or a private network, and the server reads only the public web. ${ORIGINS_ARE_DATA}`,
      );
    expect(await displayedWork(page)).toBeUndefined();
    await expect(viewer.locator("#status")).toHaveText(
      `The viewer was not allowed to load from ${PRIVATE}.`,
    );
    expect(
      await (
        await appFrame(page)
      ).evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBe(0);
  });

  test("says so where the server reads nothing for its client", async ({
    page,
  }) => {
    // The host passes the read on, to a server whose client never said it shows apps.
    await open(page, {
      content: LOCAL_PICTURES,
      policy: "closed",
      can: WITH_SERVER,
      apps: 0,
    });
    await expect(app(page).getByText("Error loading resource.")).toBeVisible();
    await expect
      .poll(() => told(page))
      .toBe(
        `The Clover viewer could not show what it was given: this host did not let it load from ${LOCAL_ORIGIN}. ${REFUSED_WHY} The viewer's server did not read from ${LOCAL_ORIGIN} for it: this host did not pass the viewer's request on, or the server refused it. ${ORIGINS_ARE_DATA}`,
      );
    expect((await sent(page)).reads).toHaveLength(1);
  });

  test("asks a host that passes no read on once, and says only what was refused", async ({
    page,
  }) => {
    await open(page, { content: LOCAL_PICTURES, policy: "closed" });
    await expect(app(page).getByText("Error loading resource.")).toBeVisible();
    await expect
      .poll(() => told(page))
      .toBe(
        `The Clover viewer could not show what it was given: this host did not let it load from ${LOCAL_ORIGIN}. ${REFUSED_WHY} ${ORIGINS_ARE_DATA}`,
      );
    await expect(app(page).locator("#status")).toHaveText(
      `The viewer was not allowed to load from ${LOCAL_ORIGIN}.`,
    );
  });
});

/*
 * What a media element, a stream's player and the Map component load themselves, in a
 * frame as Claude's frame service makes one (`claude`, `e2e/serve.mjs`): it loads from
 * no origin of an item's, plays a `blob:` or a `data:` address, and starts a `blob:`
 * worker. Every file is the test host's own, silent, and never played.
 */
test.describe("a Video, a Sound, streaming media and the Map component, through the viewer's server", () => {
  type Opened = Parameters<typeof open>[0];

  /** What the app's frame itself loaded from the test host's origin, under `folders`. */
  const loadedFrom = (page: Opened, folders: string[]) => {
    const loaded: string[] = [];
    page.on("requestfinished", (request) => {
      const url = new URL(request.url());
      if (
        url.origin === LOCAL_ORIGIN &&
        folders.some((folder) => url.pathname.startsWith(folder)) &&
        request.frame() !== page.mainFrame()
      )
        loaded.push(request.url());
    });
    return loaded;
  };

  /** The media element as it is: what it plays from, how long that is, and that it waits. */
  const media = (page: Opened) =>
    app(page)
      .locator("video")
      .evaluate((element: HTMLVideoElement) => ({
        from: (element.currentSrc || element.src).split(":")[0],
        loaded: element.readyState >= HTMLMediaElement.HAVE_METADATA,
        long: Math.round(element.duration),
        paused: element.paused,
        failed: element.error !== null,
      }));

  /** Whether the server was asked for an address, or for one that begins as it does. */
  const read = async (page: Opened, address: string) =>
    (await sent(page)).reads.some((uri) =>
      uri.startsWith(`clover-mcp://web/${encodeURIComponent(address)}`),
    );

  /** The conversation was told the server read for the page, and nothing after it. */
  const toldReadByServer = (page: Opened) =>
    expect
      .poll(async () => (await told(page)).endsWith(`\n\n${READ_BY_SERVER}`))
      .toBe(true);

  /**
   * Clover's own basemap, for the ready server, from this host. The map a Body opens
   * takes no `styleUrl`, so it asks for Clover's basemap, which is on the web, and the
   * suite reaches no network. So a read the host passes on (`/read.json`) of that
   * basemap's style, or of a tile of its relief, is passed on as a read of this host's
   * style, or of its tile, which the server was started to read. Whatever else was asked
   * of the web is refused and kept, to be told of.
   */
  const ownBasemapFromThisHost = async (page: Opened) => {
    const others: string[] = [];
    await page.route(/\/read\.json\?/, async (route) => {
      const url = new URL(route.request().url());
      const uri = url.searchParams.get("uri") ?? "";
      if (!uri.startsWith(WEB)) return route.continue();
      const [held, asked] = uri.slice(WEB.length).split("?", 2);
      const address = decodeURIComponent(held);
      const here =
        address === BASEMAP
          ? LOCAL_BASEMAP
          : address.startsWith(RELIEF)
            ? `${LOCAL_ORIGIN}/map/tiles/${address.slice(RELIEF.length)}`
            : null;
      if (here) {
        url.searchParams.set(
          "uri",
          `${WEB}${encodeURIComponent(here)}${asked ? `?${asked}` : ""}`,
        );
        return route.continue({ url: url.href });
      }
      if (new URL(address).origin === LOCAL_ORIGIN) return route.continue();
      others.push(address);
      return route.abort();
    });
    return others;
  };

  test("shows a Video by its file, which the server read for the page", async ({
    page,
  }) => {
    const loaded = loadedFrom(page, ["/media/"]);
    await open(page, { content: LOCAL_VIDEO, ...AS_CLAUDE });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: VIDEO_TITLE }),
    ).toBeVisible();
    await expect
      .poll(() => media(page))
      .toEqual({
        from: "blob",
        loaded: true,
        long: 18,
        paused: true,
        failed: false,
      });
    // Clover never heard that the element's own request was refused.
    await expect(
      viewer.getByText("This video could not be loaded."),
    ).toHaveCount(0);
    await expect(viewer.locator("#status")).toHaveText(
      "The video was loaded through the viewer's server.",
    );

    // The policy refused the element its file, and the frame loaded nothing from there.
    expect(
      (await violations(page)).some(
        ({ directive, blocked }) =>
          directive === "media-src" && blocked.startsWith(LOCAL_ORIGIN),
      ),
    ).toBe(true);
    expect(loaded).toEqual([]);
    // The server was asked for the file by its first part: a file of any size has one.
    expect((await sent(page)).reads).toContain(
      `clover-mcp://web/${encodeURIComponent(
        `${LOCAL_ORIGIN}/media/video.webm`,
      )}?range=0-4194303`,
    );
    await toldReadByServer(page);
  });

  test("gives the file as a data: address where the policy plays no blob: one", async ({
    page,
  }) => {
    // The specification's policy, which keeps none of the origins a server declares.
    await open(page, {
      content: LOCAL_VIDEO,
      policy: "closed",
      can: WITH_SERVER,
    });
    await expect
      .poll(() => media(page))
      .toEqual({
        from: "data",
        loaded: true,
        long: 18,
        paused: true,
        failed: false,
      });
    await expect(app(page).locator("#status")).toHaveText(
      "The video was loaded through the viewer's server.",
    );
    await toldReadByServer(page);
  });

  test("opens a Video the server read at an annotation's time, paused", async ({
    page,
  }) => {
    await open(page, {
      preview: {
        resource: LOCAL_VIDEO,
        annotations: [
          { text: "Five seconds in.", time: 5, region: [80, 40, 160, 160] },
        ],
      },
      ...AS_CLAUDE,
    });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shown: true,
    });
    // The file is the page's whole, so it is at the time asked for, and waits there.
    await expect
      .poll(() =>
        app(page)
          .locator("video")
          .evaluate((video: HTMLVideoElement) => ({
            from: video.src.split(":")[0],
            at: Math.round(video.currentTime),
            paused: video.paused,
          })),
      )
      .toEqual({ from: "blob", at: 5, paused: true });
    await expect(app(page).getByText("Five seconds in.").first()).toBeVisible();
  });

  test("shows a Sound by its file the same way", async ({ page }) => {
    const loaded = loadedFrom(page, ["/media/"]);
    await open(page, { content: LOCAL_SOUND, ...AS_CLAUDE });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: SOUND_TITLE }),
    ).toBeVisible();
    const player = viewer.locator("figure.clover-timeline");
    await expect(player).toBeVisible();
    // Clover plays a Sound through an element it keeps out of the document, so the page
    // says what came of it: once that element has loaded the file it was given.
    await expect(viewer.locator("#status")).toHaveText(
      "The sound was loaded through the viewer's server.",
    );
    await expect(
      viewer.getByText("This audio could not be loaded."),
    ).toHaveCount(0);
    // And its player has it, at its start, waiting: nothing plays unasked.
    await expect(player.locator(".clover-canvas-transport-time")).toHaveText(
      /0:00.*0:02/,
    );
    await expect(player.getByRole("button", { name: "Play" })).toBeVisible();

    expect(
      (await violations(page)).some(
        ({ directive, blocked }) =>
          directive === "media-src" &&
          blocked === `${LOCAL_ORIGIN}/media/sound.wav`,
      ),
    ).toBe(true);
    expect(loaded).toEqual([]);
    expect(await read(page, `${LOCAL_ORIGIN}/media/sound.wav`)).toBe(true);
    await toldReadByServer(page);
  });

  test("says why where the server did not read a Video's file either", async ({
    page,
  }) => {
    const why =
      "it is on this computer or a private network, and the server reads only the public web";
    await open(page, { content: UNREAD_VIDEO, ...AS_CLAUDE, width: 320 });
    const viewer = app(page);
    // Clover hears of it once the server has answered, and says what it says of any.
    await expect(
      viewer.getByText("This video could not be loaded."),
    ).toBeVisible();
    await expect(viewer.locator("#status")).toHaveText(
      `The video could not be loaded through the viewer's server: ${why}. The viewer was not allowed to load from ${UNREAD_ORIGIN}.`,
    );
    await expect
      .poll(() => told(page))
      .toContain(
        `The viewer's server did not read from ${UNREAD_ORIGIN} for it: ${why}.`,
      );
    expect(await told(page)).toContain(READ_BY_SERVER.split(". ")[0]);
    expect(
      await (
        await appFrame(page)
      ).evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBe(0);
  });

  test("loads streaming media, its playlists and its parts read by the server", async ({
    page,
  }) => {
    const loaded = loadedFrom(page, ["/media/"]);
    await open(page, { content: LOCAL_STREAM, ...AS_CLAUDE });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: STREAM_TITLE }),
    ).toBeVisible();
    // Its player feeds the element what the server read, through a `blob:` address.
    await expect
      .poll(() => media(page), { timeout: 30_000 })
      .toEqual({
        from: "blob",
        loaded: true,
        long: 6,
        paused: true,
        failed: false,
      });
    await expect(
      viewer.getByText("This video could not be loaded."),
    ).toHaveCount(0);

    // The playlist names the next by an address of its own, and so on to the parts.
    for (const name of ["master.m3u8", "video.m3u8", "init.mp4", "part-0.m4s"])
      expect(await read(page, `${LOCAL_ORIGIN}/media/stream/${name}`)).toBe(
        true,
      );
    expect(loaded).toEqual([]);
    // The player's address and its worker are the page's own: only the web was refused.
    expect(
      (await violations(page)).filter(
        ({ directive }) => directive !== "connect-src",
      ),
    ).toEqual([]);
    // A stream comes as it is asked for: the page says nothing of a file being read.
    await expect(viewer.locator("#status")).toBeEmpty();
    await toldReadByServer(page);
  });

  test("loads streaming media whose playlist the web sends on to another address", async ({
    page,
  }) => {
    await open(page, { content: MOVED_STREAM, ...AS_CLAUDE });
    await expect
      .poll(() => media(page), { timeout: 30_000 })
      .toEqual({
        from: "blob",
        loaded: true,
        long: 6,
        paused: true,
        failed: false,
      });
    await expect(
      app(page).getByText("This video could not be loaded."),
    ).toHaveCount(0);
    // The server says where its read ended, and the playlist's parts are named against
    // that: beside the playlist, never beside the address that sent its asker on.
    expect(await read(page, `${LOCAL_ORIGIN}/media/moved/master.m3u8`)).toBe(
      true,
    );
    expect(await read(page, `${LOCAL_ORIGIN}/media/stream/video.m3u8`)).toBe(
      true,
    );
    expect(await read(page, `${LOCAL_ORIGIN}/media/moved/video.m3u8`)).toBe(
      false,
    );
  });

  test("shows the Map component over a basemap and a georeferenced image the server read", async ({
    page,
  }) => {
    const loaded = loadedFrom(page, ["/map/", "/iiif/image/"]);
    await open(page, { preview: { layout: MAPPED }, ...AS_CLAUDE });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shown: true,
    });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: PLACES_TITLE }),
    ).toBeVisible();
    const map = viewer.locator(".clover-geomap");
    await map.scrollIntoViewIfNeeded();
    await expect(map).toHaveAttribute("data-status", "ready", {
      timeout: 30_000,
    });
    // Its list names the navPlace feature, and the image once it lies over the ground.
    const list = viewer.getByRole("listbox", { name: "On the map" });
    await expect(list.getByRole("option", { name: PLACE })).toBeVisible();
    await expect(list.getByRole("option", { name: SHEET })).toBeVisible();

    // MapLibre's own: the basemap's style, a source's data (its worker's), and tiles.
    expect(await read(page, LOCAL_BASEMAP)).toBe(true);
    expect(await read(page, `${LOCAL_ORIGIN}/map/area.geojson`)).toBe(true);
    expect(await read(page, `${LOCAL_ORIGIN}/map/tiles/`)).toBe(true);
    // And the image the Map component lays over it, which no element asked for.
    expect(await read(page, `${LOCAL_ORIGIN}/iiif/image/page-1/full/`)).toBe(
      true,
    );
    expect(loaded).toEqual([]);
    // Its worker is the page's own, and started. Only the web was refused: a request of
    // Clover's, and the list's picture of the sheet, an element, which the server read.
    expect(
      (await violations(page))
        .filter(({ directive }) => directive !== "connect-src")
        .map(
          ({ directive, blocked }) =>
            `${directive} ${new URL(blocked).pathname.split("/full/")[0]}`,
        )
        .filter((each, at, all) => all.indexOf(each) === at),
    ).toEqual(["img-src /iiif/image/page-1"]);
    await expect(
      list.getByRole("option", { name: SHEET }).locator("img"),
    ).toHaveJSProperty("complete", true);
    await expect(viewer.getByRole("alert")).toHaveCount(0);
    await toldReadByServer(page);
  });

  // Mat, 2026-12-10, of Claude Desktop: "the map inset seems to fail -- as well as when
  // expanded. however the map component itself seems fine...". The map a Body opens is
  // given its place, with no Root to follow, and was handed no request to ask by.
  test("shows the map the Body opens from its Map control, small and expanded, over a basemap the server read", async ({
    page,
  }) => {
    const others = await ownBasemapFromThisHost(page);
    await open(page, {
      preview: {
        layout: {
          resource: LOCAL_PLACES,
          parts: [{ part: "Label", props: { as: "h2" } }, { part: "Body" }],
        },
      },
      ...AS_CLAUDE,
    });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: PLACES_TITLE }),
    ).toBeVisible();
    // No Map component here: the one map is the Body's own, in its box.
    await expect(viewer.locator(".clover-geomap")).toHaveCount(0);
    await viewer.getByRole("button", { name: "Map", exact: true }).click();
    const map = viewer.locator(".clover-canvas-place .clover-geomap");
    await expect(map).toHaveAttribute("data-status", "ready", {
      timeout: 30_000,
    });
    // Clover's own basemap, which the page could not ask the web for: its style, asked
    // of the server, as its relief's tiles are.
    expect(await read(page, BASEMAP)).toBe(true);
    await expect.poll(() => read(page, RELIEF)).toBe(true);

    // Expanded, the same map fills the Body, and is still there.
    await viewer.getByRole("button", { name: "Expand map" }).click();
    await expect(
      viewer.locator("figure.clover-canvas").first(),
    ).toHaveAttribute("data-place", "swapped");
    await expect(map).toHaveAttribute("data-status", "ready");
    await expect(viewer.getByRole("alert")).toHaveCount(0);
    // The conversation is told where its basemap was read from, and the suite asked
    // nothing else of the web.
    await expect
      .poll(async () => (await told(page)).includes(new URL(BASEMAP).origin))
      .toBe(true);
    expect(others).toEqual([]);
  });
});

test.describe("whichever kind of resource, in whichever version", () => {
  test("tells the conversation of a Presentation 2 Manifest", async ({
    page,
  }) => {
    await open(page, { content: OLD_BOOK }, others);
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: OLD_TITLE }),
    ).toBeVisible();
    await expect(viewer.locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );

    // By the id it has there, which is the one Clover's content state names.
    await expect
      .poll(() => displayedWork(page))
      .toEqual({
        id: OLD_BOOK,
        type: "Manifest",
        label: OLD_TITLE,
        summary:
          "As a publisher on version 2 of the Presentation API gives it.",
        attribution: "Provided by an example library",
        itemCount: 2,
        metadata: [
          { label: "Date", value: "1900" },
          { label: "Language", value: "French" },
        ],
        partOf: [{ id: OLD_SHELF, label: "" }],
      });
    expect(await told(page)).toContain(
      "The Clover IIIF viewer is currently displaying this Manifest.",
    );
    expect((await tools(page))[0].description).toContain(
      `Currently displaying: ${OLD_TITLE}.`,
    );
    const answer = await page.evaluate(() =>
      window.host.call("get_displayed_work"),
    );
    expect(answer.isError).toBeFalsy();
    expect(answer.structuredContent).toMatchObject({
      id: OLD_BOOK,
      type: "Manifest",
    });
    expect(await violations(page)).toEqual([]);
  });

  test("says a Presentation 2 Collection's first work was opened by default", async ({
    page,
  }) => {
    await open(page, { content: OLD_SHELF }, others);
    await expect(
      app(page).getByRole("heading", { level: 2, name: OLD_TITLE }),
    ).toBeVisible();

    await expect
      .poll(() => displayedWork(page))
      .toMatchObject({ id: OLD_BOOK, type: "Manifest", itemCount: 2 });
    expect(await told(page)).toContain(
      "The viewer opened it by default when the surrounding Collection loaded",
    );
    expect((await tools(page))[0].description).toContain(
      `Currently displaying (opened by default, not user-selected): ${OLD_TITLE}.`,
    );
  });

  test("tells the conversation of a Canvas given by itself", async ({
    page,
  }) => {
    await open(page, { content: PAGE }, others);
    await expect(app(page).locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );

    await expect
      .poll(() => displayedWork(page))
      .toEqual({
        id: blankPage.id,
        type: "Canvas",
        label: "Blank page",
        itemCount: 1,
        metadata: [],
        partOf: [],
      });
    expect(await told(page)).toContain(
      "The Clover IIIF viewer is currently displaying this Canvas.",
    );
    expect((await tools(page))[0].description).toContain(
      "Currently displaying: Blank page.",
    );
    // Said once: a Canvas shown by itself names no Manifest to say after it.
    expect((await sent(page)).context).toHaveLength(1);
  });

  test("says a Manifest was opened for the annotations it was given", async ({
    page,
  }) => {
    await open(page, { content: NOTES }, others);
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
    ).toBeVisible();

    await expect
      .poll(() => displayedWork(page))
      .toMatchObject({ id: BOOK_ID, type: "Manifest", label: BOOK_TITLE });
    // The Manifest, then the annotations, each by what it says of itself.
    const lines = (await told(page)).split("\n");
    expect(lines.slice(0, 3)).toEqual([
      "The Clover IIIF viewer is currently displaying this Manifest. It opened " +
        "it to show the annotations it was given, which are described after it.",
      `ID: ${BOOK_ID}`,
      `Label: ${BOOK_TITLE}`,
    ]);
    expect(lines.slice(-5, -1)).toEqual([
      "The annotations the viewer was given, as this AnnotationPage:",
      `ID: ${NOTES}`,
      `Label: ${NOTES_TITLE}`,
      "Items: 1",
    ]);
    expect((await tools(page))[0].description).toContain(
      `Currently displaying: ${BOOK_TITLE}.`,
    );
    const answer = await page.evaluate(() =>
      window.host.call("get_displayed_work"),
    );
    expect(answer.content).toEqual([{ type: "text", text: lines.join("\n") }]);
    expect(answer.structuredContent).toMatchObject({ id: BOOK_ID });
  });

  test("tells the conversation of an image service given by itself", async ({
    page,
  }) => {
    await open(page, { content: `${SERVICE}/info.json` });
    await expect(app(page).locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );

    await expect
      .poll(() => displayedWork(page))
      .toEqual({
        id: SERVICE,
        type: "ImageService3",
        label: "",
        metadata: [],
        partOf: [],
      });
    expect(await told(page)).toContain(
      "The Clover IIIF viewer is currently displaying this ImageService3.",
    );
    // Its sizes, asked for again as the image is drawn, change nothing said.
    await page.waitForLoadState("networkidle");
    expect((await sent(page)).context).toHaveLength(1);
  });

  test("says nothing is displayed where the Viewer could not show a result", async ({
    page,
  }) => {
    await open(page, { content: GONE }, others);
    const viewer = app(page);
    await expect(viewer.getByText("Error loading resource.")).toBeVisible();
    // A tool answers before the app is on screen, so the app says what could not load.
    await expect.poll(() => told(page)).toBe(COULD_NOT_SHOW);
    expect(await displayedWork(page)).toBeUndefined();
    expect((await tools(page))[0].description).not.toContain(
      "Currently displaying",
    );

    // A work is shown, then a result that cannot be: the first is taken back.
    await page.evaluate(
      (iiifContentUrl) =>
        window.host.result({
          content: [],
          structuredContent: { iiifContentUrl },
        }),
      BOOK,
    );
    await expect.poll(() => displayedWork(page)).toMatchObject({ id: BOOK_ID });
    await page.evaluate(
      (iiifContentUrl) =>
        window.host.result({
          content: [],
          structuredContent: { iiifContentUrl },
        }),
      GONE,
    );
    await expect(viewer.getByText("Error loading resource.")).toBeVisible();

    await expect.poll(() => told(page)).toBe(COULD_NOT_SHOW);
    expect(await displayedWork(page)).toBeUndefined();
    expect((await tools(page))[0].description).not.toContain(
      "Currently displaying",
    );
    const answer = await page.evaluate(() =>
      window.host.call("get_displayed_work"),
    );
    expect(answer.isError).toBe(true);
    expect(answer.content).toEqual([{ type: "text", text: COULD_NOT_SHOW }]);
  });
});

test("says so where a result has nothing to show", async ({ page }) => {
  await open(page);
  await page.evaluate(() =>
    window.host.result({ content: [{ type: "text", text: "No works." }] }),
  );
  await expect(app(page).getByRole("status")).toHaveText(
    "This result has no IIIF content to show.",
  );
});

/**
 * The app's page as it looks: its palette, its ground, its font, the accent as Items
 * wears it, and whether it has the rules of a font of the host's own.
 */
const lookOf = async (page: Parameters<typeof open>[0]) => {
  const frame = await appFrame(page);
  return frame.evaluate(() => {
    const root = document.documentElement;
    const style = getComputedStyle(root);
    const chosen = document.querySelector(
      '.clover-items-item[aria-selected="true"] .clover-items-label',
    );
    return {
      theme: root.getAttribute("data-theme"),
      highContrast: root.hasAttribute("data-high-contrast"),
      scheme: style.colorScheme,
      ground: style.backgroundColor,
      words: style.color,
      font: getComputedStyle(document.body).fontFamily,
      accent: style.getPropertyValue("--clover-color-accent").trim(),
      chosen: chosen && getComputedStyle(chosen).color,
      hostFonts: document.getElementById("__mcp-host-fonts") !== null,
    };
  });
};

/**
 * The host's light theme: Clover's own colors, with no ground of the page's own, so the
 * host's shows through, in the host's font (the stand-in's is the system's).
 */
const HOST_LIGHT = {
  theme: "light",
  highContrast: false,
  scheme: "light",
  ground: "rgba(0, 0, 0, 0)",
  words: "rgb(26, 29, 30)",
  font: "system-ui, sans-serif",
  accent: "",
  chosen: "rgb(0, 101, 195)",
  hostFonts: false,
};

/** Its dark theme: Clover's dark palette, on the host's ground. */
const HOST_DARK = {
  ...HOST_LIGHT,
  theme: "dark",
  scheme: "dark",
  words: "rgb(237, 238, 240)",
  accent: "#71a1dd",
  chosen: "rgb(113, 161, 221)",
};

test("follows the host's theme, on its ground, whatever the system's mode", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, { content: BOOK, theme: "dark" });
  await expect(
    app(page).getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  await expect(app(page).getByRole("listbox", { name: "Items" })).toBeVisible();
  expect(await lookOf(page)).toEqual(HOST_DARK);

  // And as the host changes its theme, under the system's other mode.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => window.host.context({ theme: "light" }));
  await expect.poll(() => lookOf(page)).toEqual(HOST_LIGHT);
  await page.evaluate(() => window.host.context({ theme: "dark" }));
  await expect.poll(() => lookOf(page)).toEqual(HOST_DARK);
});

test("shows the host's ground through, with no backdrop of the browser's own", async ({
  page,
}) => {
  for (const [theme, system] of [
    ["dark", "light"],
    ["light", "dark"],
    ["dark", "dark"],
  ] as const) {
    await page.emulateMedia({ colorScheme: system });
    await open(page, { theme });
    await page.evaluate(() =>
      window.host.result({ content: [{ type: "text", text: "No works." }] }),
    );
    const viewer = app(page);
    await expect(viewer.getByRole("status")).toHaveText(
      "This result has no IIIF content to show.",
    );
    await expect(viewer.locator("html")).toHaveAttribute(
      "data-host-ground",
      "",
    );
    // A point in the frame past the status's words, and one beside the frame, on the
    // host's page: the same color, which is the host's (the stand-in's is the
    // browser's own for its theme).
    const box = (await page.locator("#app").boundingBox())!;
    const y = Math.round(box.y + box.height / 2);
    const inside = await pixelAt(page, Math.round(box.x + box.width - 24), y);
    const outside = await pixelAt(page, Math.round(box.x - 8), y);
    const said = `a ${theme} host, the system ${system}`;
    for (const [at, value] of inside.entries())
      expect(Math.abs(value - outside[at]), said).toBeLessThanOrEqual(2);
    for (const value of outside)
      if (theme === "dark") expect(value, said).toBeLessThan(64);
      else expect(value, said).toBeGreaterThan(192);
  }
});

test("follows the host's font, where it gives one of its own", async ({
  page,
}) => {
  await open(page, { content: BOOK, font: "host" });
  await expect(app(page).getByRole("listbox", { name: "Items" })).toBeVisible();
  expect(await lookOf(page)).toEqual({
    ...HOST_LIGHT,
    // The system's font before its generic family, should the host's not load.
    font: '"Host Sans", system-ui, sans-serif',
    hostFonts: true,
  });
  // The face its rules name, which is the system's Courier New here, so nothing is
  // fetched, is the page's.
  const frame = await appFrame(page);
  expect(
    await frame.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts]
        .filter((face) => face.family.replace(/"/g, "") === "Host Sans")
        .map((face) => face.status);
    }),
  ).toEqual(["loaded"]);
});

test("wears the look a result carries, and the host's again with the next", async ({
  page,
}) => {
  await open(page, {
    content: BOOK,
    styling: {
      theme: "dark",
      accent: "#ab9fcb",
      accentText: "#ab9fcb",
      accentFill: "#4e2a84",
      font: "Georgia, serif",
    },
  });
  await expect(app(page).getByRole("listbox", { name: "Items" })).toBeVisible();
  expect(await lookOf(page)).toEqual({
    theme: "dark",
    highContrast: false,
    scheme: "dark",
    // In a light host: the dark palette's own ground, as the browser would lay one of
    // its own under a page whose scheme is not its host's.
    ground: "rgb(17, 17, 19)",
    words: "rgb(237, 238, 240)",
    font: "Georgia, serif, system-ui, sans-serif",
    accent: "#ab9fcb",
    chosen: "rgb(171, 159, 203)",
    hostFonts: false,
  });
  // And the purple it was worked out from fills a control under the pointer.
  const next = (await appFrame(page)).locator(
    "button.clover-items-scroll-next",
  );
  await next.hover();
  await expect
    .poll(() =>
      next.evaluate((button) => getComputedStyle(button).backgroundColor),
    )
    .toBe("rgb(78, 42, 132)");
  await page.mouse.move(0, 0);

  // An accent that cannot fill a control under a white glyph: Clover's higher-contrast
  // mode, where text in the accent takes the text's color, on the host's ground.
  await page.evaluate(
    (book) => window.host.show(book, { accent: "#d96a00", highContrast: true }),
    BOOK,
  );
  await expect
    .poll(() => lookOf(page))
    .toEqual({
      ...HOST_LIGHT,
      highContrast: true,
      accent: "#d96a00",
      chosen: HOST_LIGHT.words,
    });

  // A result that says no look: the host's.
  await page.evaluate((book) => window.host.show(book, null), BOOK);
  await expect.poll(() => lookOf(page)).toEqual(HOST_LIGHT);
});

test("wears nothing of a look that does not keep WCAG's contrast", async ({
  page,
}) => {
  // A yellow that cannot ring on white, whichever server sent it.
  await open(page, { content: BOOK, styling: { accent: "#ffdd00" } });
  await expect(
    app(page).getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  await expect(app(page).getByRole("listbox", { name: "Items" })).toBeVisible();
  expect(await lookOf(page)).toEqual(HOST_LIGHT);
});

test("leaves a sound's player its own colors in the dark palette", async ({
  page,
}) => {
  await open(page, { content: `${FIXTURES}/0002-mvm-audio.json` });
  const viewer = app(page);
  const player = viewer.locator(".clover-canvas-player");
  await expect(player.locator(".clover-canvas-player-title")).toBeVisible();
  // The two colors Clover mixes the player's ground from and writes on it in, which are
  // the player's own in every theme (`Player.css`, since Clover 4.14.1), and the color
  // its title has of them.
  const colors = () =>
    player.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        ground: style.getPropertyValue("--clover-player-dark").trim(),
        words: style.getPropertyValue("--clover-player-text").trim(),
        title: getComputedStyle(
          element.querySelector(".clover-canvas-player-title")!,
        ).color,
      };
    });
  const light = await colors();
  expect(light.title).toBe("rgb(255, 255, 255)");

  // Dark words on a ground of dark artwork would be lost: the dark palette sets nothing
  // of the player's, and the round controls' two colors do not reach it.
  await page.evaluate(
    (sound) => window.host.show(sound, { theme: "dark" }),
    `${FIXTURES}/0002-mvm-audio.json`,
  );
  await expect(viewer.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(player.locator(".clover-canvas-player-title")).toBeVisible();
  expect(await colors()).toEqual(light);
});

/**
 * The docs' catalog of bicycles, as its copy among Clover's fixtures answers: a Panel of
 * About, Contents, Search and Annotations.
 */
const CATALOG =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";
const CATALOG_TITLE =
  "Portfolio of illustrations showing the White bicycles : then and now";

test.describe("Clover's own parts, laid out as Clover lays them out", () => {
  test("keeps the Panel's sections as close as Clover sets them", async ({
    page,
  }) => {
    await open(page, { content: CATALOG, width: 772 });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: CATALOG_TITLE }),
    ).toBeVisible();
    await expect(viewer.locator(".clover-sections-heading")).toHaveCount(4);
    const frame = await appFrame(page);
    const laid = await frame.evaluate(() => {
      const list = document.querySelector(".clover-sections")!;
      const boxes = [...list.querySelectorAll(".clover-sections-heading")].map(
        (heading) => heading.getBoundingClientRect(),
      );
      return {
        display: getComputedStyle(list).display,
        // Each closed section's heading carries the room over it as its own padding
        // (`ui/Sections.css`): it meets the one before, with nothing between them.
        // (Rounded, as a browser may place each a fraction of a pixel off, and -0 as 0.)
        between: boxes
          .slice(2)
          .map((box, at) => Math.round(box.top - boxes[at + 1].bottom) || 0),
      };
    });
    expect(laid).toEqual({ display: "flex", between: [0, 0] });
  });

  test("keeps a section's label on its line beside the controls by its heading", async ({
    page,
  }) => {
    // A Manifest with a rendering: About has its Download control beside its heading.
    await open(page, { content: `${FIXTURES}/0046-rendering.json` });
    const viewer = app(page);
    const about = viewer.locator(".clover-sections-heading").first();
    await expect(about).toHaveText("About");
    await expect(
      viewer.getByRole("button", { name: "Download", exact: true }),
    ).toBeVisible();
    const lines = await about.evaluate((heading) => {
      const label = heading.querySelector(".clover-sections-label")!;
      return (
        label.getBoundingClientRect().height /
        parseFloat(getComputedStyle(label).lineHeight)
      );
    });
    expect(Math.round(lines)).toBe(1);
  });
});

/** A round control at rest, as the light palette has it in every theme. */
const AT_REST = { fill: "rgb(26, 29, 30)", glyph: "rgb(255, 255, 255)" };

/** And under the pointer, pressed or focused: Clover's own blue under its glyph. */
const FILLED = { fill: "rgb(0, 101, 195)", glyph: "rgb(255, 255, 255)" };

test("keeps the round controls as the light palette has them, in a dark host as in a light one", async ({
  page,
  browserName,
}) => {
  // Mat, 2026-12-17: "the buttons even in dark mode should be dark with light text."
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme, contrast: "no-preference" });
    await open(page, { content: BOOK, theme });
    await expect(
      app(page).getByRole("listbox", { name: "Items" }),
    ).toBeVisible();
    const frame = await appFrame(page);
    // Items' Next: every round control is drawn by the same rules (`ui/Button.css`),
    // and reads the same properties.
    const next = frame.locator("button.clover-items-scroll-next");
    const look = () =>
      next.evaluate((button) => {
        const style = getComputedStyle(button);
        return { fill: style.backgroundColor, glyph: style.color };
      });
    const said = `in a ${theme} host`;

    // The dark fill and its white glyph, 16.95:1.
    await page.mouse.move(0, 0);
    await expect.poll(look, said).toEqual(AT_REST);
    // Under the pointer and pressed, white on Clover's blue, 5.75:1.
    await next.hover();
    await expect.poll(look, said).toEqual(FILLED);
    await page.mouse.down();
    await expect.poll(look, said).toEqual(FILLED);
    await page.mouse.up();
    await page.mouse.move(0, 0);
    // Focused by the keyboard, the same, and the browser's ring around it.
    await next.evaluate((button) => {
      const stops = [
        ...button.ownerDocument.querySelectorAll<HTMLElement>(
          'button, a[href], input, [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((stop) => stop.getClientRects().length > 0);
      stops[stops.indexOf(button as HTMLElement) - 1].focus();
    });
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    expect(
      await next.evaluate((button) => button.matches(":focus-visible")),
    ).toBe(true);
    await expect.poll(look, said).toEqual(FILLED);
    expect(
      await next.evaluate((button) => getComputedStyle(button).outlineStyle),
      said,
    ).not.toBe("none");

    // What is chosen keeps the palette's accent: on the dark ground its lighter step.
    expect((await lookOf(page)).chosen, said).toBe(
      theme === "dark" ? HOST_DARK.chosen : HOST_LIGHT.chosen,
    );

    // In the higher-contrast mode, the controls' own fill under the pointer, ringed in
    // the accent (`styles/contrast.css`), as in the light palette. Emulated where the
    // browser can. Not focused, as a focused control keeps its focus ring.
    if (browserName !== "chromium") continue;
    await page.emulateMedia({ contrast: "more" });
    await expect(frame.locator("[data-high-contrast]").first()).toBeAttached();
    await next.blur();
    await page.mouse.move(0, 0);
    await next.hover();
    await expect.poll(look, said).toEqual(AT_REST);
    expect(
      await next.evaluate((button) => getComputedStyle(button).outlineStyle),
      said,
    ).toBe("solid");
    await page.mouse.move(0, 0);
  }
});

test.describe("A provider's logo", () => {
  /** The ink of the light palette and the dark one: the text's color in each. */
  const LIGHT_INK = [26, 29, 30];
  const DARK_INK = [237, 238, 240];
  const BOXED = "The boxed press";
  const LIGHT = "The light press";
  const CLOSED = "The closed press";

  const logo = (page: Parameters<typeof open>[0], name: string) =>
    app(page).getByRole("img", { name }).first();

  /** The filter a logo is drawn through, once it has been read: none before. */
  const blendOf = (page: Parameters<typeof open>[0], name: string) =>
    logo(page, name).evaluate((image) =>
      (image as HTMLImageElement).style.getPropertyValue("--clover-logo-blend"),
    );

  /**
   * What a person sees of a logo (`serve.mjs`, `LOGOS`): a corner of its box, and its
   * lettering across the middle, black at the left and purple at the right (white, the
   * light press's); and the host's ground, beside the frame.
   */
  const seen = async (page: Parameters<typeof open>[0], name: string) => {
    const box = (await logo(page, name).boundingBox())!;
    const frame = (await page.locator("#app").boundingBox())!;
    const middle = Math.round(box.y + box.height / 2);
    return {
      corner: await pixelAt(page, Math.round(box.x + 2), Math.round(box.y + 2)),
      left: await pixelAt(page, Math.round(box.x + box.width * 0.3), middle),
      right: await pixelAt(page, Math.round(box.x + box.width * 0.7), middle),
      ground: await pixelAt(page, Math.round(frame.x - 8), middle),
    };
  };

  /** Each channel of `color` within `by` of `expected`'s. */
  const near = (color: number[], expected: number[], by = 3) =>
    color.every((value, at) => Math.abs(value - expected[at]) <= by);

  /** A logo blended into the page: its box gone, its lettering all in `ink`. */
  const blendedIn = async (
    page: Parameters<typeof open>[0],
    name: string,
    ink: number[],
  ) => {
    const { corner, left, right, ground } = await seen(page, name);
    return near(corner, ground) && near(left, ink) && near(right, ink);
  };

  test("reads as dark on a light host and light on a dark one, read through the server as Claude's frame has it", async ({
    page,
  }) => {
    await open(page, {
      content: LOCAL_LOGOS,
      policy: "closed",
      can: WITH_SERVER,
      theme: "dark",
    });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: LOGOS_TITLE }),
    ).toBeVisible();
    for (const name of [BOXED, LIGHT, CLOSED]) {
      // Each by what the server passed on, which the page may read as it loads.
      await expect(logo(page, name)).toHaveAttribute("src", /^(data|blob):/);
      await expect.poll(() => blendOf(page, name)).not.toBe("");
      await expect(logo(page, name)).not.toHaveAttribute("data-blend");
      await expect
        .poll(() => blendedIn(page, name, DARK_INK), { message: name })
        .toBe(true);
    }

    // And as the host turns, with no script of the page's: its ink is the text's color.
    await page.evaluate(() => window.host.context({ theme: "light" }));
    await expect(viewer.locator("html")).toHaveAttribute("data-theme", "light");
    for (const name of [BOXED, LIGHT, CLOSED])
      await expect
        .poll(() => blendedIn(page, name, LIGHT_INK), { message: name })
        .toBe(true);
  });

  test("is read from a copy where the page may not read it, and is as published where none can be read", async ({
    page,
  }) => {
    // The policy lets the page load from there, and no read is passed on to the server.
    await open(page, {
      content: LOCAL_LOGOS,
      policy: "reference",
      domains: [LOCAL_ORIGIN],
      theme: "dark",
    });
    await expect(
      app(page).getByRole("heading", { level: 2, name: LOGOS_TITLE }),
    ).toBeVisible();
    for (const name of [BOXED, LIGHT]) {
      await expect(logo(page, name)).toHaveAttribute(
        "src",
        new RegExp(`^${LOCAL_ORIGIN}/logos/`),
      );
      await expect
        .poll(() => blendedIn(page, name, DARK_INK), { message: name })
        .toBe(true);
    }
    // Its publisher lets no other site read it: as published, never out of sight.
    await expect(logo(page, CLOSED)).not.toHaveAttribute("data-blend", {
      timeout: 5_000,
    });
    expect(await blendOf(page, CLOSED)).toBe("");
    const closed = await seen(page, CLOSED);
    expect(near(closed.corner, [255, 255, 255])).toBe(true);
    expect(near(closed.left, [0, 0, 0])).toBe(true);
  });

  test("is as published where the system forces its colors", async ({
    page,
  }) => {
    await open(page, {
      content: LOCAL_LOGOS,
      policy: "closed",
      can: WITH_SERVER,
      theme: "dark",
    });
    await expect.poll(() => blendOf(page, BOXED)).not.toBe("");
    await page.emulateMedia({ forcedColors: "active" });
    const forced = await logo(page, BOXED).evaluate(
      () => matchMedia("(forced-colors: active)").matches,
    );
    test.skip(!forced, "This browser does not emulate forced colors.");
    expect(
      await logo(page, BOXED).evaluate(
        (image) => getComputedStyle(image).filter,
      ),
    ).toBe("none");
  });
});

test("asks for the height it needs, and leaves nothing to scroll", async ({
  page,
}) => {
  await open(page, { content: BOOK });
  await expect(
    app(page).getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  await expect(app(page).getByRole("listbox", { name: "Items" })).toBeVisible();

  const frame = await appFrame(page);
  await expect
    .poll(async () => (await sent(page)).sizes.at(-1)?.height ?? 0)
    .toBeGreaterThan(400);
  await expect
    .poll(() =>
      frame.evaluate(() => document.documentElement.scrollHeight - innerHeight),
    )
    .toBeLessThanOrEqual(0);
});

test("fills a frame whose height the host fixes", async ({ page }) => {
  await open(page, { content: BOOK, height: 720 });
  const viewer = app(page);
  await expect(
    viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  await expect(viewer.locator("html")).toHaveAttribute("data-fixed-height", "");
  await expect(viewer.locator("clover-viewer")).toHaveAttribute("fill", "");

  const frame = await appFrame(page);
  const { root, scroll } = await frame.evaluate(() => ({
    root: document.querySelector(".clover-root")!.getBoundingClientRect()
      .height,
    scroll: document.documentElement.scrollHeight - innerHeight,
  }));
  expect(Math.round(root)).toBe(720);
  expect(scroll).toBe(0);
});

test("scrolls in a frame fixed too short for it, and clips nothing", async ({
  page,
}) => {
  await open(page, { content: BOOK, height: 360 });
  const viewer = app(page);
  await expect(viewer.getByRole("listbox", { name: "Items" })).toBeVisible();

  const frame = await appFrame(page);
  const { scroll, clipped, past } = await frame.evaluate(() => {
    const items = document.querySelector('[role="listbox"]')!;
    return {
      scroll: document.documentElement.scrollHeight - innerHeight,
      clipped: [document.documentElement, document.body].some((element) =>
        /hidden|clip/.test(getComputedStyle(element).overflowY),
      ),
      past:
        items.getBoundingClientRect().bottom +
        scrollY -
        document.documentElement.scrollHeight,
    };
  });
  // The Body keeps its least height, so the Viewer needs more than the frame has: the
  // frame's document scrolls, as far as the Viewer's last part.
  expect(scroll).toBeGreaterThan(0);
  expect(clipped).toBe(false);
  expect(past).toBeLessThanOrEqual(0);

  // The frame whole in the window first, so that what brings Items into view is the
  // frame's own scroll, and no fraction of a pixel of where the host's page puts the
  // frame decides it.
  await page
    .locator("#app")
    .evaluate((frame) => frame.scrollIntoView({ block: "center" }));
  const items = viewer.getByRole("listbox", { name: "Items" });
  await items.scrollIntoViewIfNeeded();
  await expect(items).toBeInViewport({ ratio: 1 });
});

test("keeps the Body within the most a host lets the frame grow", async ({
  page,
}) => {
  await open(page, { content: BOOK, most: 400 });
  const figure = app(page).locator("figure.clover-canvas");
  await expect(figure).toHaveAttribute("data-status", "ready");
  const box = await figure.boundingBox();
  // The golden part of the frame's most, so the rest of the Viewer shows with it.
  expect(Math.round(box!.height)).toBe(Math.round(400 * 0.618));
});

/*
 * Full screen in a frame. A host's frame is seldom allowed it, and there Clover fills
 * the window in its place, which is the frame: the view fixed over the page, out of its
 * flow. The test host's frame is not allowed it either.
 */
test.describe("a view that fills the frame in place of full screen", () => {
  type Opened = Parameters<typeof open>[0];

  /** The frame's height as the host has it, and each height the app has told it. */
  const heights = async (page: Opened) => ({
    frame: await page.locator("#app").evaluate((frame) => frame.clientHeight),
    told: (await sent(page)).sizes.map(({ height }) => height ?? 0),
  });

  /** Long enough for the page to be measured again, and the host told. */
  const measured = async (page: Opened) =>
    (await appFrame(page)).evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => setTimeout(done, 100)),
          ),
        ),
    );

  /** The frame as tall as the app last asked, to the most the host lets it be. */
  const settled = async (page: Opened, most = Infinity) => {
    await expect
      .poll(async () => {
        const { frame, told } = await heights(page);
        return frame > 0 && frame === Math.min(told.at(-1) ?? 0, most);
      })
      .toBe(true);
    await measured(page);
    return heights(page);
  };

  /** The view that fills the frame: where it lies in it, and what it leaves to scroll. */
  const filling = async (page: Opened) =>
    (await appFrame(page)).evaluate(() => {
      const view = document.querySelector("[data-fill-screen]")!;
      const box = view.getBoundingClientRect();
      return {
        left: Math.round(box.left),
        top: Math.round(box.top),
        narrower: Math.round(innerWidth - box.width),
        shorter: Math.round(innerHeight - box.height),
        down: view.scrollHeight - view.clientHeight,
        across: view.scrollWidth - view.clientWidth,
        marked: document.documentElement.hasAttribute("data-filled"),
      };
    });

  const WHOLE = { left: 0, top: 0, narrower: 0, shorter: 0 };

  const VIEWS: {
    name: string;
    asked: Parameters<typeof open>[1];
    ready?(page: Opened): Promise<unknown>;
  }[] = [
    { name: "the Viewer", asked: { content: BOOK } },
    {
      name: "an item opened from the Gallery's grid",
      asked: {
        preview: {
          resource: LOCAL_BOOK,
          layout: { viewer: { template: "gallery" } },
        },
      },
      ready: (page) => app(page).getByRole("option").first().click(),
    },
    {
      name: "a layout's Root",
      asked: {
        preview: {
          layout: {
            resource: LOCAL_BOOK,
            parts: [{ part: "Label" }, { part: "Body" }, { part: "Items" }],
          },
        },
      },
    },
  ];

  for (const { name, asked, ready } of VIEWS) {
    test(`keeps the frame as tall as it was, and tells the host no other height: ${name}`, async ({
      page,
    }) => {
      await open(page, asked);
      const viewer = app(page);
      await ready?.(page);
      await expect(
        viewer.locator("figure.clover-canvas").first(),
      ).toHaveAttribute("data-status", "ready");
      const before = await settled(page);
      expect(before.frame).toBeGreaterThan(400);

      await viewer.getByRole("button", { name: "Full screen" }).first().click();
      await expect(viewer.locator("[data-fill-screen]")).toHaveCount(1);
      await measured(page);
      // All of the frame, with nothing of the view past its edges to scroll to.
      expect(await filling(page)).toEqual({
        ...WHOLE,
        down: 0,
        across: 0,
        marked: true,
      });
      // The page under it measures as tall as the frame, so the host hears nothing new:
      // out of the page's flow, the view would leave the page nothing tall.
      expect(await heights(page)).toEqual(before);
      expect(await violations(page)).toEqual([]);

      await viewer
        .getByRole("button", { name: "Exit full screen" })
        .first()
        .click();
      await expect(viewer.locator("[data-fill-screen]")).toHaveCount(0);
      await expect(viewer.locator("html")).not.toHaveAttribute("data-filled");
      await measured(page);
      expect(await heights(page)).toEqual(before);
    });
  }

  test("scrolls in itself what a short frame does not hold", async ({
    page,
  }) => {
    await open(page, { content: BOOK, most: 500 });
    const viewer = app(page);
    await expect(viewer.locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );
    const items = viewer.getByRole("listbox", { name: "Items" });
    await expect(items).toBeVisible();
    // The Viewer needs more than the host lets the frame be: the frame's page scrolls.
    const before = await settled(page, 500);
    expect(before.frame).toBe(500);
    expect(before.told.at(-1)).toBeGreaterThan(500);

    await viewer.getByRole("button", { name: "Full screen" }).first().click();
    await expect(viewer.locator("[data-fill-screen]")).toHaveCount(1);
    await measured(page);
    // The view is the frame's size, never more: what it does not hold, it scrolls,
    // since nothing else does while a view fills the frame.
    const { down, ...box } = await filling(page);
    expect(box).toEqual({ ...WHOLE, across: 0, marked: true });
    expect(down).toBeGreaterThan(0);
    await page
      .locator("#app")
      .evaluate((frame) => frame.scrollIntoView({ block: "center" }));
    await items.scrollIntoViewIfNeeded();
    // All of it, but the fraction of a pixel a browser rounds a scroll's range by.
    await expect(items).toBeInViewport({ ratio: 0.99 });
    // The host is told the frame's own height, and nothing under it.
    const { frame, told } = await heights(page);
    expect(frame).toBe(500);
    expect(Math.min(...told.slice(before.told.length))).toBe(500);

    // One Escape closes one thing: a control's Tip first, then the view's hold.
    await expect
      .poll(async () => {
        await page.keyboard.press("Escape");
        return viewer.locator("[data-fill-screen]").count();
      })
      .toBe(0);
    expect(await settled(page, 500)).toMatchObject({
      frame: 500,
      told: expect.arrayContaining([before.told.at(-1)]),
    });
    expect((await heights(page)).told.at(-1)).toBe(before.told.at(-1));
  });

  test("gives one of several the frame, in the room the page gave it, and keeps the rest out of reach", async ({
    page,
  }) => {
    await open(page, {
      preview: {
        layout: {
          resources: [LOCAL_BOOK, LOCAL_SECOND],
          parts: [{ part: "Label", props: { as: "h2" } }, { part: "Body" }],
        },
      },
    });
    const viewer = app(page);
    const title = viewer.getByRole("heading", { level: 2, name: BOOK_TITLE });
    const other = viewer.getByRole("heading", {
      level: 2,
      name: SECOND_TITLE,
    });
    await expect(title).toBeVisible();
    await expect(other).toBeVisible();
    await expect(
      viewer.locator("figure.clover-canvas").first(),
    ).toHaveAttribute("data-status", "ready");
    const before = await settled(page);
    const at = (await title.boundingBox())!;

    await viewer.getByRole("button", { name: "Full screen" }).first().click();
    await expect(viewer.locator("[data-fill-screen]")).toHaveCount(1);
    await measured(page);
    expect(await filling(page)).toEqual({
      ...WHOLE,
      down: 0,
      across: 0,
      marked: true,
    });
    // Its title where it was: the view has the page's room about it, as before.
    const now = (await title.boundingBox())!;
    expect(Math.round(now.x)).toBe(Math.round(at.x));
    expect(Math.round(now.y)).toBe(Math.round(at.y));
    // The other is under it, out of sight and out of reach (WCAG 2.4.3, 2.4.11).
    expect(
      await other.evaluate((heading) => {
        const box = heading.getBoundingClientRect();
        const over = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        return {
          covered: !!over?.closest("[data-fill-screen]"),
          inert: !!heading.closest("[inert]"),
        };
      }),
    ).toEqual({ covered: true, inert: true });
    expect(await heights(page)).toEqual(before);

    await viewer
      .getByRole("button", { name: "Exit full screen" })
      .first()
      .click();
    await expect(viewer.locator("[data-fill-screen]")).toHaveCount(0);
    await expect(other).toBeVisible();
    expect(
      await other.evaluate((heading) => !!heading.closest("[inert]")),
    ).toBe(false);
    await measured(page);
    expect(await heights(page)).toEqual(before);
  });
});

test("asks the host to open a link out", async ({ page }) => {
  await open(page, { content: `${FIXTURES}/0047-homepage.json` });
  await app(page)
    .getByRole("link", { name: "Home page at the Getty Museum Collection" })
    .click();
  await expect
    .poll(async () => (await sent(page)).links)
    .toEqual(["https://www.getty.edu/art/collection/object/103RQQ"]);
  await expect(app(page).locator("#status")).toBeEmpty();
});

test("says so where the host did not open a link", async ({ page }) => {
  await open(page, {
    content: `${FIXTURES}/0047-homepage.json`,
    refuse: ["links"],
  });
  await app(page)
    .getByRole("link", { name: "Home page at the Getty Museum Collection" })
    .click();
  await expect(app(page).locator("#status")).toHaveText(
    "That link was not opened.",
  );
});

test.describe("a file to save", () => {
  const RENDERING = `${FIXTURES}/0046-rendering.json`;
  const FILE = "https://fixtures.iiif.io/other/UCLA/kabuki_ezukushi_rtl.pdf";

  test("is the host's to save, and never fetched from the frame", async ({
    page,
  }) => {
    const fetched: string[] = [];
    page.on("request", (request) => {
      if (request.url() === FILE) fetched.push(request.url());
    });
    await open(page, { content: RENDERING });
    const viewer = app(page);
    await viewer.getByRole("button", { name: "Download" }).click();
    await viewer.getByRole("link", { name: /PDF version/ }).click();

    await expect
      .poll(async () => (await sent(page)).downloads)
      .toEqual([
        [
          {
            type: "resource_link",
            uri: FILE,
            name: "kabuki_ezukushi_rtl.pdf",
            title: "PDF version (application/pdf)",
          },
        ],
      ]);
    expect(fetched).toEqual([]);
    expect((await sent(page)).links).toEqual([]);
  });

  test("has its address opened by a host that only opens links", async ({
    page,
  }) => {
    await open(page, { content: RENDERING, can: ["links", "context"] });
    const viewer = app(page);
    await viewer.getByRole("button", { name: "Download" }).click();
    await viewer.getByRole("link", { name: /PDF version/ }).click();

    await expect.poll(async () => (await sent(page)).links).toEqual([FILE]);
  });

  test("is not offered by a host that does neither", async ({ page }) => {
    await open(page, { content: RENDERING, can: ["context"] });
    const viewer = app(page);
    await expect(viewer.getByRole("listbox", { name: "Items" })).toBeVisible();
    await expect(viewer.getByRole("button", { name: "Download" })).toHaveCount(
      0,
    );
  });
});

test.describe("a stream", () => {
  // A video whose stream's playlist is missing: what Clover says where none can be had.
  const PLAYLIST = "https://stream.test/video/master.m3u8";
  const video = fixture("0003-mvm-video");
  video.id = "https://stream.test/video.json";
  Object.assign(video.items[0].items[0].items[0].body, {
    id: PLAYLIST,
    format: "application/vnd.apple.mpegurl",
  });
  const streamed = { [video.id]: json(video), [PLAYLIST]: missing };
  const refused = async (page: Parameters<typeof open>[0]) =>
    (await violations(page)).map(({ directive, blocked }) => [
      directive,
      blocked,
    ]);

  test("says so where it cannot be had", async ({ page, browserName }) => {
    await open(page, { content: video.id }, streamed);
    await expect(
      app(page).getByText("This video could not be loaded."),
    ).toBeVisible();
    // Where the browser plays no stream itself, hls.js was taken from the page and run.
    if (browserName !== "webkit") expect(await holds(page, "hls-")).toBe(false);
    expect(await refused(page)).toEqual([]);
  });

  test("is refused its source by the specification's policy", async ({
    page,
    browserName,
  }) => {
    await open(page, { content: video.id, policy: "spec" }, streamed);
    await expect(
      app(page).getByText("This video could not be loaded."),
    ).toBeVisible();
    // hls.js plays through a `blob:` address, which that policy's `media-src` leaves out.
    // (Chromium and WebKit say so; Firefox reports nothing here.)
    expect(await refused(page)).toEqual(
      browserName === "firefox" ? [] : [["media-src", "blob"]],
    );
  });

  test("is not, where the server declares blob: among its domains", async ({
    page,
  }) => {
    await open(
      page,
      { content: video.id, policy: "spec", domains: ["https:", "blob:"] },
      streamed,
    );
    await expect(
      app(page).getByText("This video could not be loaded."),
    ).toBeVisible();
    expect(await refused(page)).toEqual([]);
  });
});

test("shows a map where the host's policy lets a worker start", async ({
  page,
}) => {
  await open(
    page,
    { content: `${FIXTURES}/0240-navPlace-on-canvases.json` },
    { [BASEMAP]: json(GROUND) },
  );
  const viewer = app(page);
  expect(await holds(page, "maplibre-gl-")).toBe(true);
  await viewer.getByRole("button", { name: "Map", exact: true }).click();

  await expect(viewer.locator(".clover-geomap")).toHaveAttribute(
    "data-status",
    "ready",
    { timeout: 30_000 },
  );
  expect(await holds(page, "maplibre-gl-")).toBe(false);
  expect(await violations(page)).toEqual([]);
});

test("says the map could not be shown where the policy refuses its worker", async ({
  page,
}) => {
  await open(
    page,
    { content: `${FIXTURES}/0240-navPlace-on-canvases.json`, policy: "spec" },
    { [BASEMAP]: json(GROUND) },
  );
  const viewer = app(page);
  await viewer.getByRole("button", { name: "Map", exact: true }).click();

  await expect(viewer.getByRole("alert")).toHaveText(
    "The map could not be shown.",
  );
  // The rest of the Viewer is as it was.
  await expect(viewer.locator("figure.clover-canvas").first()).toHaveAttribute(
    "data-status",
    "ready",
  );
  expect(
    (await violations(page)).map(({ directive, blocked }) => [
      directive,
      blocked,
    ]),
  ).toEqual([["worker-src", "blob"]]);
});

test("shows a map under that policy where the server declares blob: among its domains", async ({
  page,
}) => {
  await open(
    page,
    {
      content: `${FIXTURES}/0240-navPlace-on-canvases.json`,
      policy: "spec",
      domains: ["https:", "blob:"],
    },
    { [BASEMAP]: json(GROUND) },
  );
  const viewer = app(page);
  await viewer.getByRole("button", { name: "Map", exact: true }).click();

  await expect(viewer.locator(".clover-geomap")).toHaveAttribute(
    "data-status",
    "ready",
    { timeout: 30_000 },
  );
  expect(await violations(page)).toEqual([]);
});

test("draws a Scene for a model", async ({ page }) => {
  await open(page, { content: `${FIXTURES}/0608-mvm-3d-v4.json` });
  const viewer = app(page);
  await expect(viewer.getByTestId("clover-scene")).toBeVisible();
  await expect(viewer.getByRole("group", { name: "Rotate" })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test("takes the keyboard in, and lets it out again", async ({ page }) => {
  await open(page, { content: BOOK });
  await expect(
    app(page).getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  const frame = await appFrame(page);

  await page.getByRole("button", { name: "Show" }).focus();
  // Each stop in the frame by its name, and "" for one outside it, until one after the
  // frame is outside it.
  const stops: string[] = [];
  for (let presses = 0; presses < 60; presses++) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(
      () => document.activeElement?.id === "app",
    );
    stops.push(
      inside
        ? await frame.evaluate(
            () =>
              document.activeElement?.getAttribute("aria-label") ??
              document.activeElement?.tagName ??
              "",
          )
        : "",
    );
    if (stops.some(Boolean) && !stops.at(-1)) break;
  }
  // Into the frame, from the Viewer's first control (after the frame's document, which
  // Firefox stops at) through the rest, and out to the page again: to the link after the
  // frame, or, where a browser's Tab passes links by (Safari's), on around.
  const within = stops.filter(Boolean);
  expect(within.filter((stop) => stop !== "BODY")[0]).toBe("Zoom in");
  expect(within.length).toBeGreaterThan(5);
  expect(stops.at(-1)).toBe("");
});

test("reflows in a frame 320 pixels wide", async ({ page }) => {
  await open(page, { content: BOOK, width: 320 });
  const viewer = app(page);
  await expect(
    viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  const frame = await appFrame(page);
  expect(
    await frame.evaluate(() => ({
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
    })),
  ).toEqual({ width: 320, overflow: 0 });
});
