import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { type Locator, type Page, expect, test } from "@playwright/test";

import {
  boxesIn,
  readInit,
  samplesOf,
} from "../../src/components/Canvas/media/dash/mp4";
import {
  bytes,
  ccData,
  initSegment,
  mediaSegment,
  nalSample,
  sei,
  wvttSample,
} from "../../src/fixtures/mp4";
import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

const COOKBOOK = resolve(__dirname, "../../src/fixtures/iiif-cookbook");

const PLAYLIST = "https://fixtures.test/streams/unloadable/master.m3u8";
const MPD = "https://fixtures.test/streams/unloadable/manifest.mpd";

/**
 * A stream by its kind: HLS, which hls.js plays, by its playlist; or MPEG-DASH, which
 * Clover's own player plays, by its MPD.
 */
const STREAMS = {
  hls: {
    file: "playlist",
    id: PLAYLIST,
    format: "application/vnd.apple.mpegurl",
  },
  dash: { file: "MPD", id: MPD, format: "application/dash+xml" },
};
type Stream = keyof typeof STREAMS;

/** What the Body says of a recording it could not load, by its kind. */
const NOTE = {
  video: "This video could not be loaded.",
  audio: "This audio could not be loaded.",
};

/**
 * A Cookbook recording as a stream whose playlist is `PLAYLIST` (HLS), or whose MPD is
 * `MPD` (DASH): 0003's film, or 0002's sound.
 */
const recording = (kind: keyof typeof NOTE, stream: Stream = "hls") => {
  const manifest = JSON.parse(
    readFileSync(
      resolve(
        COOKBOOK,
        kind === "video" ? "0003-mvm-video.json" : "0002-mvm-audio.json",
      ),
      "utf8",
    ),
  );
  manifest.id = `https://fixtures.test/stream-unloadable-${kind}-${stream}.json`;
  Object.assign(manifest.items[0].items[0].items[0].body, {
    id: STREAMS[stream].id,
    format: STREAMS[stream].format,
  });
  return manifest;
};

/** Opens a resource in Clover, and gives the part of the page that shows it. */
type Open = (page: Page, id: string) => Promise<Locator>;

/** One of the harness's scenes (`e2e/app/main.tsx`) over the resource, in React. */
const scene =
  (name?: string): Open =>
  async (page, id) => {
    await page.goto(`/?${name ? `scene=${name}&` : ""}content=${id}`);
    return page.locator("main");
  };

/**
 * An element alone over the resource, on the elements' page in place of what it holds,
 * made as the page loads, so a page loaded again makes it again.
 */
const element =
  (tag: string): Open =>
  async (page, id) => {
    await page.addInitScript(
      ([tag, id]) =>
        addEventListener("DOMContentLoaded", () => {
          const part = document.createElement(tag);
          part.setAttribute("iiif-content", id);
          document.querySelector("main")!.replaceChildren(part);
        }),
      [tag, id],
    );
    await page.goto(ELEMENTS_URL);
    return page.locator(tag);
  };

/*
 * Where a recording plays: the Viewer in its Default template, whose Body plays a film on
 * a Canvas and sound on a Timeline, and a Canvas and a Timeline alone, in React and as
 * elements.
 */
const PLACES: {
  where: string;
  kind: keyof typeof NOTE;
  open: Open;
  elements?: boolean;
}[] = [
  { where: "in the Default template", kind: "video", open: scene() },
  { where: "in the Default template", kind: "audio", open: scene() },
  { where: "in a Canvas alone", kind: "video", open: scene("canvas") },
  { where: "in a Timeline alone", kind: "audio", open: scene("timeline") },
  {
    where: "in the Default template of a <clover-viewer>",
    kind: "video",
    open: element("clover-viewer"),
    elements: true,
  },
  {
    where: "in the Default template of a <clover-viewer>",
    kind: "audio",
    open: element("clover-viewer"),
    elements: true,
  },
  {
    where: "in a <clover-canvas> alone",
    kind: "video",
    open: element("clover-canvas"),
    elements: true,
  },
  {
    where: "in a <clover-timeline> alone",
    kind: "audio",
    open: element("clover-timeline"),
    elements: true,
  },
];

/*
 * A stream whose playlist (or MPD) cannot be had: one that answers 404 (or 401 or 403, as
 * access control answers until access is granted), or one that CORS refuses. hls.js, and
 * Clover's DASH player, play a stream through Media Source Extensions, so the element
 * fires no `error` of its own, and the player gives up, trying no 4xx again. The Body
 * says so in its middle, in a status (WCAG 4.1.3), as it says of a recording the browser
 * cannot load.
 */
const FAILURES = [
  { name: "answers 404", headers: (origin: string) => cors(origin) },
  { name: "is refused by CORS", headers: () => ({}) },
];

for (const { where, kind, open, elements } of PLACES)
  for (const { name, headers } of FAILURES)
    for (const stream of ["hls", "dash"] as const)
      test(`says "${NOTE[kind]}" ${where}, when its ${stream === "dash" ? "DASH " : ""}stream's ${STREAMS[stream].file} ${name}`, async ({
        page,
      }, info) => {
        // The elements are one build, whichever React the harness has.
        test.skip(
          Boolean(elements) && info.project.name === "react19",
          "the elements, checked once",
        );
        await serveIIIF(page);
        await watchMedia(page);
        const resource = recording(kind, stream);
        await page.route(resource.id, async (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: cors(await route.request().headerValue("origin")),
            body: JSON.stringify(resource),
          }),
        );
        const asked: string[] = [];
        await page.route(STREAMS[stream].id, async (route) => {
          asked.push(route.request().url());
          await route.fulfill({
            status: 404,
            contentType: "text/plain",
            headers: headers(
              (await route.request().headerValue("origin")) ?? "*",
            ),
            body: "Not found",
          });
        });
        const shown = await open(page, resource.id);

        await expect(
          shown.getByRole("status").filter({ hasText: NOTE[kind] }),
        ).toBeVisible();
        // Asked for once: its player gave up on it, where it would try a 5xx or a timeout again.
        expect(asked).toEqual([STREAMS[stream].id]);
        // No media element failed of itself: it is its player's failure that the Body tells.
        const media = await page.evaluate(() => {
          const made = (window as unknown as Watched).__media;
          return {
            made: made.length,
            failed: made.filter((each) => each.error).length,
          };
        });
        expect(media.made).toBeGreaterThan(0);
        expect(media.failed).toBe(0);
      });

/*
 * A page that gives Clover a `fetch` of its own (`request.fetch`, the harness's
 * `&fetch=1`) is asked for a stream's playlist through it, as for everything else Clover
 * fetches: hls.js asks by a loader of Clover's then, where its own asks by
 * XMLHttpRequest, which no `fetch` of a page's sees. One that cannot be had is said as
 * ever, and asked for once.
 */
for (const { where, kind, name, stream } of [
  {
    where: "in the Default template",
    kind: "video",
    name: undefined,
    stream: "hls",
  },
  {
    where: "in a Timeline alone",
    kind: "audio",
    name: "timeline",
    stream: "hls",
  },
  {
    where: "in the Default template",
    kind: "video",
    name: undefined,
    stream: "dash",
  },
] as const)
  test(`asks for a ${stream === "dash" ? "DASH stream's MPD" : "stream's playlist"} through a fetch of the page's own ${where}, and says "${NOTE[kind]}" when it answers 404`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await watchMedia(page);
    const resource = recording(kind, stream);
    await page.route(resource.id, async (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: cors(await route.request().headerValue("origin")),
        body: JSON.stringify(resource),
      }),
    );
    const asked: string[] = [];
    await page.route(STREAMS[stream].id, async (route) => {
      asked.push(route.request().resourceType());
      await route.fulfill({
        status: 404,
        contentType: "text/plain",
        headers: cors(await route.request().headerValue("origin")),
        body: "Not found",
      });
    });
    await page.goto(
      `/?fetch=1&${name ? `scene=${name}&` : ""}content=${resource.id}`,
    );

    await expect(
      page.locator("main").getByRole("status").filter({ hasText: NOTE[kind] }),
    ).toBeVisible();
    // Once, by `fetch`: hls.js's own loader would have asked by XMLHttpRequest.
    expect(asked).toEqual(["fetch"]);
    expect(
      await page.evaluate(
        () => (window as unknown as { __asked: string[] }).__asked,
      ),
    ).toContain(STREAMS[stream].id);
  });

/** Clover's stream fixture: six seconds of VP9 in three parts of 2 s, under an MPD. */
const STREAM_FILES = resolve(__dirname, "../../mcp/e2e/fixtures/stream");
const DASH_AT = "https://fixtures.test/streams/dash/";

/** 0003's Canvas, six seconds long, painted by a DASH stream at `at`: that fixture's. */
const dashFilm = (
  at = DASH_AT,
  id = "https://fixtures.test/stream-dash-video.json",
) => {
  const manifest = recording("video", "dash");
  manifest.id = id;
  const size = { width: 160, height: 120, duration: 6 };
  Object.assign(manifest.items[0], size);
  Object.assign(manifest.items[0].items[0].items[0].body, size, {
    id: `${at}video.mpd`,
  });
  return manifest;
};

/** The types a stream's files are served as, by their extension. */
const STREAM_TYPES: Record<string, string> = {
  mpd: "application/dash+xml",
  mp4: "video/mp4",
  m4s: "video/mp4",
  ttml: "application/ttml+xml",
  vtt: "text/vtt",
};

/**
 * Serves `resource`, and the stream at `at`: each file `made` by its name, when asked
 * for, else the file of that name in `from`. Gives the names asked for, in order.
 */
async function serveStream(
  page: Page,
  resource: { id: string },
  at: string,
  from: string,
  made: Record<string, () => string | Uint8Array> = {},
) {
  await page.route(resource.id, async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: cors(await route.request().headerValue("origin")),
      body: JSON.stringify(resource),
    }),
  );
  const asked: string[] = [];
  await page.route(`${at}*`, async (route) => {
    const name = route.request().url().slice(at.length);
    asked.push(name);
    await route.fulfill({
      status: 200,
      contentType: STREAM_TYPES[name.split(".").pop()!],
      headers: cors(await route.request().headerValue("origin")),
      body: made[name]
        ? Buffer.from(made[name]())
        : readFileSync(resolve(from, name)),
    });
  });
  return asked;
}

/** What the media element Clover's DASH player feeds shows: its source and its state. */
const dashElement = (page: Page) =>
  page.evaluate(() => {
    const media = (window as unknown as Watched).__media.find((each) =>
      each.currentSrc.startsWith("blob:"),
    );
    return media
      ? {
          long: media.duration,
          shows: media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA,
          ended: media.ended,
          failed: Boolean(media.error),
        }
      : null;
  });

/*
 * A DASH stream plays through Clover's own player: as the view opens, it asks for the MPD,
 * the initialization and the part at the play head, so the first frame shows, and nothing
 * more until it plays; a seek asks from where the play head is; and it plays to its end.
 */
for (const { where, open, elements } of [
  { where: "in a Canvas alone", open: scene("canvas") },
  {
    where: "in a <clover-canvas> alone",
    open: element("clover-canvas"),
    elements: true,
  },
])
  test(`plays a DASH stream ${where}, the part at the play head first`, async ({
    page,
  }, info) => {
    test.skip(
      Boolean(elements) && info.project.name === "react19",
      "the elements, checked once",
    );
    await serveIIIF(page);
    await watchMedia(page);
    const resource = dashFilm();
    const asked = await serveStream(page, resource, DASH_AT, STREAM_FILES);
    const shown = await open(page, resource.id);

    // The element shows its first frame, from a `blob:` address, as long as the MPD says.
    await expect
      .poll(() => dashElement(page), { timeout: 15_000 })
      .toMatchObject({ long: 6, shows: true, failed: false });
    await page.waitForTimeout(1_000);
    expect(asked).toEqual(["video.mpd", "init.mp4", "part-0.m4s"]);

    await page.evaluate(() => {
      const media = (window as unknown as Watched).__media.find((each) =>
        each.currentSrc.startsWith("blob:"),
      )!;
      media.currentTime = 4.5;
    });
    await expect.poll(() => asked).toContain("part-2.m4s");
    expect(asked).not.toContain("part-1.m4s");

    // Muted, as every playback here is.
    await page.evaluate(() =>
      (window as unknown as Watched).__media
        .find((each) => each.currentSrc.startsWith("blob:"))!
        .play(),
    );
    await expect
      .poll(() => dashElement(page), { timeout: 15_000 })
      .toMatchObject({ ended: true, failed: false });
    await expect(shown.getByText(NOTE.video)).toHaveCount(0);
  });

/**
 * One of the stream fixture's parts with each fragment's `tfdt` after its `trun`, as some
 * older packagers write them (Akamai's Elephants Dream), which WebKit's Media Source
 * Extensions refuse as they are.
 */
const tfdtLast = (name: string) => () => {
  const part = new Uint8Array(readFileSync(resolve(STREAM_FILES, name)));
  for (const moof of boxesIn(part).filter(({ type }) => type === "moof"))
    for (const traf of boxesIn(part, moof.body, moof.end))
      if (traf.type === "traf") {
        const inside = boxesIn(part, traf.body, traf.end);
        const k = inside.findIndex(({ type }) => type === "tfdt");
        const [tfdt, trun] = [inside[k], inside[k + 1]];
        if (trun?.type !== "trun") continue;
        const moved = part.slice(tfdt.start, tfdt.end);
        part.copyWithin(tfdt.start, trun.start, trun.end);
        part.set(moved, tfdt.start + trun.end - trun.start);
      }
  return part;
};

/*
 * A DASH stream whose fragments put `tfdt` after `trun` plays in every browser: Clover
 * puts it first before the browser is given them.
 */
test("plays a DASH stream whose fragments put tfdt after trun", async ({
  page,
}) => {
  await serveIIIF(page);
  await watchMedia(page);
  const resource = dashFilm();
  const parts = ["part-0.m4s", "part-1.m4s", "part-2.m4s"];
  await serveStream(
    page,
    resource,
    DASH_AT,
    STREAM_FILES,
    Object.fromEntries(parts.map((name) => [name, tfdtLast(name)])),
  );
  const shown = await scene("canvas")(page, resource.id);
  await expect
    .poll(() => dashElement(page), { timeout: 15_000 })
    .toMatchObject({ long: 6, shows: true, failed: false });
  await fed(page);
  await expect
    .poll(() => dashElement(page), { timeout: 15_000 })
    .toMatchObject({ ended: true, failed: false });
  await expect(shown.getByText(NOTE.video)).toHaveCount(0);
});

/** Seeks the media element Clover's DASH player feeds to `time`, or plays it, muted. */
const fed = (page: Page, time?: number) =>
  page.evaluate((time) => {
    const media = (window as unknown as Watched).__media.find((each) =>
      each.currentSrc.startsWith("blob:"),
    )!;
    if (time === undefined) return media.play();
    media.currentTime = time;
  }, time);

/** Opens the Captions menu and chooses the track it names `name`, by the keyboard. */
async function chooseCaptions(page: Page, name: RegExp) {
  await page.getByRole("button", { name: "Captions" }).focus();
  await page.keyboard.press("Enter");
  const track = page.getByRole("radio", { name });
  await track.focus();
  await page.keyboard.press("Enter");
}

/** What a stream's own captions say, two seconds each, as long as its parts. */
const SAID = [
  "The stream's own first words.",
  "Its own second words.",
  "Its own last words.",
];
const SAID_WHEN = SAID.map(
  (words, n) => [2 * n, 2 * n + 2, words] as [number, number, string],
);

/** A TTML document of its cues, each its start and end in seconds, and its words. */
const ttml = (cues: Array<[number, number, string]>) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="en"><body><div>${cues
    .map(
      ([begin, end, words]) =>
        `<p begin="${begin}s" end="${end}s">${words}</p>`,
    )
    .join("")}</div></body></tt>`;

/** A set of captions in English, read from what it holds. */
const captionsSet = (attributes: string, holds: string) => `
    <AdaptationSet contentType="text" ${attributes} lang="en">
      <Label>English</Label>
      <Role schemeIdUri="urn:mpeg:dash:role:2011" value="caption"/>
      ${holds}
    </AdaptationSet>`;

/** Captions in segments cut as the video's are, in MP4, each one sample. */
const inSegments = (
  codec: "wvtt" | "stpp",
  codecs: string,
  sample: (n: number) => Uint8Array,
) => ({
  set: captionsSet(
    'mimeType="application/mp4"',
    `<SegmentTemplate timescale="1000" duration="2000" startNumber="0" initialization="text-init.mp4" media="text-$Number$.m4s"/>
      <Representation id="text" codecs="${codecs}" bandwidth="800"/>`,
  ),
  made: {
    "text-init.mp4": () => initSegment([{ id: 1, timescale: 1000, codec }]),
    ...Object.fromEntries(
      SAID.map((_, n) => [
        `text-${n}.m4s`,
        () =>
          mediaSegment([
            {
              track: 1,
              time: 2000 * n,
              samples: [{ data: sample(n), duration: 2000 }],
            },
          ]),
      ]),
    ),
  },
  // The part at the play head, read once they are chosen.
  first: "text-0.m4s",
  segmented: true,
});

/** Captions in one file. */
const inFile = (type: string, file: string, text: string) => ({
  set: captionsSet(
    `mimeType="${type}"`,
    `<Representation id="text" bandwidth="800"><BaseURL>${file}</BaseURL></Representation>`,
  ),
  made: { [file]: () => text },
  first: file,
  segmented: false,
});

const TEXT_AT = "https://fixtures.test/streams/dash-text/";

/*
 * A DASH stream's own captions, offered in the Captions menu after the Manifest's and
 * read only once chosen: WebVTT or TTML in its segments (`wvtt`, `stpp`), the part at the
 * play head and none between it and a seek's, or a TTML or WebVTT file, whole. Each over
 * the VP9 fixture, which every browser here plays.
 */
for (const [name, { set, made, first, segmented }] of Object.entries({
  "WebVTT in its segments (wvtt)": inSegments("wvtt", "wvtt", (n) =>
    wvttSample([{ payload: SAID[n] }]),
  ),
  "TTML in its segments (stpp)": inSegments("stpp", "stpp.ttml.im1t", (n) =>
    new TextEncoder().encode(ttml([SAID_WHEN[n]])),
  ),
  "a TTML file": inFile(
    "application/ttml+xml",
    "captions.ttml",
    ttml(SAID_WHEN),
  ),
  "a WebVTT file": inFile(
    "text/vtt",
    "captions.vtt",
    `WEBVTT\n\n${SAID_WHEN.map(
      ([begin, end, words]) =>
        `00:00:0${begin}.000 --> 00:00:0${end}.000\n${words}`,
    ).join("\n\n")}\n`,
  ),
}))
  test(`offers a DASH stream's own captions, ${name}, and shows them once chosen`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await watchMedia(page);
    const resource = dashFilm(
      TEXT_AT,
      "https://fixtures.test/stream-dash-text.json",
    );
    const mpd = readFileSync(
      resolve(STREAM_FILES, "video.mpd"),
      "utf8",
    ).replace("  </Period>", `${set}\n  </Period>`);
    const asked = await serveStream(page, resource, TEXT_AT, STREAM_FILES, {
      "video.mpd": () => mpd,
      ...made,
    });
    await scene("canvas")(page, resource.id);
    await expect
      .poll(() => dashElement(page), { timeout: 15_000 })
      .toMatchObject({ long: 6, shows: true, failed: false });
    // Offered by its label, and nothing of it asked for until it is chosen.
    await expect(page.getByRole("button", { name: "Captions" })).toBeVisible();
    expect(asked.filter((each) => !each.startsWith("part-"))).toEqual([
      "video.mpd",
      "init.mp4",
    ]);

    // Chosen, they are read where the play head is. Until the video plays or seeks, a
    // browser need not show a cue that comes after its first frame (HTML's "show poster
    // flag"): Chromium and Firefox show none, WebKit does.
    await chooseCaptions(page, /English$/);
    await expect
      .poll(() => asked.filter((each) => !each.startsWith("part-")))
      .toContain(first);

    // A seek to the last part: its words, read where the play head lands, and none of the
    // part between.
    const cue = page.locator(".clover-canvas-captions-cue");
    await fed(page, 4.5);
    await expect(cue).toHaveText(SAID[2]);
    // Back to the first, which it read once: its words again, not asked for again.
    await fed(page, 0.5);
    await expect(cue).toHaveText(SAID[0]);
    if (segmented) {
      expect(asked.filter((each) => each.startsWith("text-"))).toEqual([
        "text-init.mp4",
        "text-0.m4s",
        "text-2.m4s",
      ]);
    }
  });

/**
 * Clover's H.264 fixture: the same six seconds of 160 by 120, in H.264, which Playwright's
 * Chromium cannot play, written by ffmpeg (`-f lavfi -i color=s=160x120:r=10:d=6 -c:v
 * libx264 -profile:v baseline -bf 0 -g 20 -f dash -seg_duration 2`), its parts renamed
 * from 0.
 */
const H264_FILES = resolve(__dirname, "../media/h264");
const H264_AT = "https://fixtures.test/streams/dash-h264/";

/** CEA-608's pairs, each its field and two bytes, for a pop-on caption on CC1's row 15. */
const popOn = (words: string): Array<[number, number, number]> => {
  const codes = Array.from(words, (character) => character.charCodeAt(0));
  const pairs: Array<[number, number, number]> = [];
  for (let k = 0; k < codes.length; k += 2)
    pairs.push([0, codes[k], codes[k + 1] ?? 0]);
  // Loading (RCL), its memory erased (ENM), row 15 (a PAC), its words, then shown (EOC).
  return [
    [0, 0x14, 0x20],
    [0, 0x14, 0x2e],
    [0, 0x14, 0x70],
    ...pairs,
    [0, 0x14, 0x2f],
  ];
};

/** What CC1 is sent, by the time in seconds of the frame that carries it. */
const ON_CC1: Record<string, Array<[number, number, number]>> = {
  0: popOn("Captions inside the video."),
  // The caption taken off (EDM).
  3: [[0, 0x14, 0x2c]],
  4: popOn("Their second caption."),
};

/** One of the fixture's parts, its frames carrying `ON_CC1` as ATSC A/53 does, in an SEI. */
const captionedPart = (part: string) => {
  const tracks = readInit(
    new Uint8Array(readFileSync(resolve(H264_FILES, "init.mp4"))),
  );
  const [{ id, timescale }] = tracks;
  const ticks = (seconds: number) => Math.round(seconds * timescale);
  const samples = samplesOf(
    new Uint8Array(readFileSync(resolve(H264_FILES, part))),
    tracks,
  );
  return mediaSegment([
    {
      track: id,
      time: ticks(samples[0].start),
      samples: samples.map(({ start, end, data }) => {
        const pairs = ON_CC1[Math.round(start * 1000) / 1000];
        return {
          duration: ticks(end) - ticks(start),
          data: pairs ? bytes(nalSample([sei([ccData(pairs)])]), data) : data,
        };
      }),
    },
  ]);
};

/*
 * The CEA-608 captions an H.264 video carries, which a DASH stream's MPD may name
 * (`Accessibility`, `urn:scte:dash:cc:cea-608:2015`) or not: offered in the Captions menu
 * as their channel, by its language where the MPD names it, and shown as the video plays,
 * each caption from the frame that shows it until the one that takes it off. In the
 * browsers that play H.264.
 */
for (const { named, accessibility, choice } of [
  {
    named: "names",
    accessibility:
      '<Accessibility schemeIdUri="urn:scte:dash:cc:cea-608:2015" value="CC1=eng"/>',
    choice: /^EN en$/,
  },
  { named: "does not name", accessibility: "", choice: /^CC1$/ },
])
  test(`offers the CEA-608 captions of a DASH stream's H.264 video, which its MPD ${named}, and shows them as it plays`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await watchMedia(page);
    const resource = dashFilm(
      H264_AT,
      "https://fixtures.test/stream-dash-h264.json",
    );
    const mpd = readFileSync(resolve(H264_FILES, "video.mpd"), "utf8").replace(
      /(<AdaptationSet [^>]*>)/,
      `$1\n      ${accessibility}`,
    );
    await serveStream(page, resource, H264_AT, H264_FILES, {
      "video.mpd": () => mpd,
      ...Object.fromEntries(
        ["part-0.m4s", "part-1.m4s", "part-2.m4s"].map((part) => [
          part,
          () => captionedPart(part),
        ]),
      ),
    });
    await scene("canvas")(page, resource.id);
    const plays = await page.evaluate(() => {
      const Source =
        (window as unknown as { ManagedMediaSource?: typeof MediaSource })
          .ManagedMediaSource ?? window.MediaSource;
      return Boolean(
        Source?.isTypeSupported('video/mp4; codecs="avc1.42c00a"'),
      );
    });
    test.skip(!plays, "this browser plays no H.264");
    await expect
      .poll(() => dashElement(page), { timeout: 15_000 })
      .toMatchObject({ long: 6, shows: true, failed: false });

    // Shown as it plays, muted, as every playback here is: the first from its first frame
    // to the one that takes it off, then the second.
    await chooseCaptions(page, choice);
    await fed(page);
    const cue = page.locator(".clover-canvas-captions-cue");
    await expect(cue).toHaveText("Captions inside the video.");
    await expect(cue).toHaveText("Their second caption.", { timeout: 15_000 });
    await expect
      .poll(() => dashElement(page), { timeout: 15_000 })
      .toMatchObject({ ended: true, failed: false });
  });

/** The media elements a page has made, as `watchMedia` keeps them. */
type Watched = { __media: HTMLMediaElement[] };

/**
 * Keeps each media element the page makes on `window.__media`, in the page or out of it
 * (a Timeline keeps its sound out of the page), and every one muted, as every playback in
 * these tests is.
 */
async function watchMedia(page: Page) {
  await page.addInitScript(() => {
    // Muted for real, by the element's own setter, and kept so whatever a player sets.
    const muted = Object.getOwnPropertyDescriptor(
      HTMLMediaElement.prototype,
      "muted",
    )!;
    Object.defineProperty(HTMLMediaElement.prototype, "muted", {
      get(this: HTMLMediaElement) {
        return muted.get!.call(this);
      },
      set(this: HTMLMediaElement) {
        muted.set!.call(this, true);
      },
      configurable: true,
    });
    const made: HTMLMediaElement[] = [];
    const create = Document.prototype.createElement;
    Document.prototype.createElement = function (
      this: Document,
      ...args: Parameters<Document["createElement"]>
    ) {
      const element = create.apply(this, args);
      if (element instanceof HTMLMediaElement) {
        muted.set!.call(element, true);
        made.push(element);
      }
      return element;
    } as Document["createElement"];
    Object.assign(window, { __media: made });
  });
}

/** The harness's own origin, with credentials, as `serveIIIF` answers. */
function cors(origin?: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Credentials": "true",
  };
}
