import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { inflateSync } from "node:zlib";

import {
  type Frame,
  type FrameLocator,
  type Page,
  type Route,
} from "@playwright/test";

import { serveIIIF } from "../../../e2e/specs/fixtures";

/** Clover's Cookbook fixtures, as its own suite serves them (`serveIIIF`). */
export const FIXTURES = "https://fixtures.test";
export const BOOK = `${FIXTURES}/0009-book-1.json`;

/**
 * Clover's fixtures as the test host serves them itself (`e2e/serve.mjs`), for what the
 * ready server reads: its requests are its own, which no routing here answers.
 */
export const LOCAL = "http://localhost:4330/iiif";
export const LOCAL_BOOK = `${LOCAL}/0009-book-1.json`;
export const LOCAL_SECOND = `${LOCAL}/0010-book-2-viewing-direction-rtl.json`;
/** A `Video` the test host gives a Manifest of its own, its file beside it: never played. */
export const LOCAL_VIDEO = `${LOCAL}/video.json`;
export const VIDEO_TITLE = "Dickson Greeting";
/** A `Sound` likewise: two seconds of silence. */
export const LOCAL_SOUND = `${LOCAL}/sound.json`;
export const SOUND_TITLE = "Two seconds of silence";
/** Streaming media (`m3u8`): six seconds of that video, in three parts. */
export const LOCAL_STREAM = `${LOCAL}/stream.json`;
export const STREAM_TITLE = "Dickson Greeting, as a stream";
/** The same parts as an MPEG-DASH stream, under an MPD. */
export const LOCAL_DASH = `${LOCAL}/stream-dash.json`;
export const DASH_TITLE = "Dickson Greeting, as a DASH stream";
/** That stream, its playlist at an address that redirects to where it is. */
export const MOVED_STREAM = `${LOCAL}/stream-moved.json`;
/** That video's Manifest, its file at an address the ready server does not read. */
export const UNREAD_VIDEO = `${LOCAL}/video-unread.json`;
export const UNREAD_ORIGIN = "http://127.0.0.1:4330";
/**
 * A book whose every address is the test host's own, its pictures too (`pictureBook`,
 * `e2e/serve.mjs`): what the ready server reads for a frame that may load from nowhere.
 */
export const LOCAL_ORIGIN = "http://localhost:4330";
export const LOCAL_PICTURES = `${LOCAL}/pictures.json`;
export const PICTURES_TITLE = "A book of two pictures";
/** The same book, from a publisher that does not let other sites read it (no CORS). */
export const CLOSED_PICTURES = `${LOCAL_ORIGIN}/closed/pictures.json`;
/**
 * A longer book, from a publisher that answers only two requests at once, and one more
 * with 429, too many requests (`limited`, `e2e/serve.mjs`), one for each run, so runs in
 * other browsers at the same time never meet it; and what it saw, at `seen`.
 */
export const limitedPictures = (run: string) =>
  `${LOCAL_ORIGIN}/limited/${run}/pictures.json`;
export const limitedSeen = (run: string) =>
  `${LOCAL_ORIGIN}/limited/${run}/seen`;
export const LIMITED_TITLE = "A book of twelve pictures";
export const LIMITED_PAGES = 12;
/**
 * A PDF of sixty pages, 6 MB in all, as an archive's server gives one (`e2e/serve.mjs`):
 * by its parts, at an address that sends its asker on to the file, and with nothing that
 * lets another site read it (CORS). Any of Clover's test PDFs is given the same way,
 * at its file's name in the same folder, and from a server open to others at `OPEN_PDFS`.
 */
export const LOCAL_REPORT = `${LOCAL}/report.json`;
export const LOCAL_REPORT_TITLE = "A report of sixty pages";
export const ARCHIVED_PDFS = `${LOCAL_ORIGIN}/archive/download`;
export const OPEN_PDFS = `${LOCAL_ORIGIN}/media/pdf`;
/**
 * A sheet with geospatial data, every address the test host's own: a navPlace feature,
 * and a georeferencing annotation over its image. And a basemap of the test host's own
 * for the Map component, its tiles and a source's data beside its style.
 */
export const LOCAL_PLACES = `${LOCAL}/places.json`;
export const PLACES_TITLE = "A sheet of a town";
/** Its place, and its Canvas, whose image the Map component lays over the ground. */
export const PLACE = "The town hall";
export const SHEET = "Sheet 1";
export const LOCAL_BASEMAP = `${LOCAL_ORIGIN}/map/style.json`;
/** A page under three providers, each with its logo (`serve.mjs`, `LOGOS`). */
export const LOCAL_LOGOS = `${LOCAL}/logos.json`;
export const LOGOS_TITLE = "A page from three presses";
/** A layout that shows it: its title, its Body, and the Map component over that basemap. */
export const MAPPED = {
  resource: LOCAL_PLACES,
  parts: [
    { part: "Label", props: { as: "h2" } },
    { part: "Body" },
    { part: "Map", props: { styleUrl: LOCAL_BASEMAP } },
  ],
};
/** Everything a host can do, a read of the server's resources passed on among it. */
export const WITH_SERVER = ["links", "downloads", "context", "server"];
/** A host's frame as Claude's frame service makes one, its reads passed on to the server. */
export const AS_CLAUDE = { policy: "claude" as const, can: WITH_SERVER };
/** Everything a host can do, a call of the server's tool passed on and no read, as ChatGPT. */
export const WITH_TOOLS = ["links", "downloads", "context", "tools"];

/** What the test host's address may ask for (`e2e/host/host.ts`). */
export type Asked = {
  content?: string;
  /** What to ask `clover_preview_layout`, of the ready server as it was built. */
  preview?: Record<string, unknown>;
  /** And `clover_export_layout`, whose files the app lists. */
  export?: Record<string, unknown>;
  /** `0`: as a client that has not said it shows MCP Apps. */
  apps?: 0;
  policy?: "reference" | "spec" | "named" | "closed" | "claude" | "none";
  frame?: "srcdoc";
  domains?: string[];
  /** The host's own theme, which the app follows. */
  theme?: "light" | "dark";
  /** `host`: the host's font is one of its own, which the app follows too. */
  font?: "host";
  /** A look the result carries for the app's page (`cloverStyling`), with `content`. */
  styling?: Record<string, unknown>;
  height?: number;
  most?: number;
  width?: number;
  can?: string[];
  refuse?: string[];
  /** `1`: the host's frame may go full screen, and the app's inside it. */
  fullscreen?: 1;
};

/** The test host's address for what a test asks of it. */
export const addressOf = (asked: Asked = {}) => {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(asked)) {
    if (value === undefined) continue;
    query.set(
      name,
      Array.isArray(value)
        ? value.join(",")
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value),
    );
  }
  return `/?${query}`;
};

/**
 * A 64 × 64 PNG of one gray, which a browser decodes: every picture a test asks for.
 * (The stand-in Clover's own fixtures answer with does not decode, so a Canvas over it
 * says its image could not be loaded.)
 */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAKklEQVR42u3MQREAAAwCIPtnM5Qh9ttBANKjCAQCgUAgEAgEAoFAIPgeDCKCwLUQIrrjAAAAAElFTkSuQmCC",
  "base64",
);

const CORS = { "Access-Control-Allow-Origin": "*" };

/** An answer of JSON, as a IIIF server open to any origin gives one. */
export const json = (resource: unknown) => (route: Route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    headers: CORS,
    body: JSON.stringify(resource),
  });

/** No such file, from a server open to any origin. */
export const missing = (route: Route) =>
  route.fulfill({ status: 404, headers: CORS, body: "Not found" });

/**
 * Keeps what a test copies off the clipboard of whoever runs it: WebKit's is the Mac's own,
 * with no window open too, and a test took what a person had copied there (2026-12-31). The
 * page is asked what it would copy, as the browser asks it, and nothing is written.
 */
async function sparesClipboard(page: Page) {
  if (page.context().browser()?.browserType().name() !== "webkit") return;
  await page.addInitScript(() => {
    Document.prototype.execCommand = function (command) {
      const event = new ClipboardEvent(command, {
        bubbles: true,
        cancelable: true,
        clipboardData: new DataTransfer(),
      });
      return !(this.activeElement ?? this.body).dispatchEvent(event);
    };
  });
}

/**
 * Opens the test host over IIIF served from disk, and waits until the app has said it is
 * ready, after which the host sends it the result that names `content`. `answers` are a
 * test's own, by address: registered last, so each answers before the fixtures do.
 */
export async function open(
  page: Page,
  asked: Asked = {},
  answers: Record<string, (route: Route) => Promise<void>> = {},
) {
  await sparesClipboard(page);
  await serveIIIF(page);
  // Every picture as one a browser can decode, so a Canvas shows it has its image.
  await page.route(
    /^https?:\/\/(?!localhost)[^/]+\/.*\.(jpe?g|png|webp|gif)(\?.*)?$/i,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/png",
        headers: CORS,
        body: PNG,
      }),
  );
  for (const [address, answer] of Object.entries(answers)) {
    await page.route(address, answer);
  }
  await visit(page, asked);
}

/**
 * Opens the test host as asked, over the network as it is, and waits until the app has
 * said it is ready.
 */
export async function visit(page: Page, asked: Asked = {}) {
  await page.goto(addressOf(asked));
  await page.waitForFunction(() => window.host?.sent.initialized);
}

/** The app's document: the frame inside the sandbox's. */
export const app = (page: Page): FrameLocator =>
  page.frameLocator("#app").frameLocator("iframe");

/** The app's frame itself, to run a script in. */
export async function appFrame(page: Page): Promise<Frame> {
  const frame = await page
    .frameLocator("#app")
    .locator("iframe")
    .elementHandle();
  return (await frame!.contentFrame())!;
}

/** What the policy refused in the app's document (`e2e/host/sandbox.js`). */
export async function violations(page: Page) {
  const sandbox = page
    .frames()
    .find((frame) => new URL(frame.url()).pathname === "/sandbox.html");
  return sandbox!.evaluate(
    () =>
      (window as unknown as { violations: Record<string, string>[] })
        .violations,
  );
}

/** What the app has sent the host. */
export const sent = (page: Page) => page.evaluate(() => window.host.sent);

/**
 * The color a page shows at a point, red, green and blue, as a screenshot of it has the
 * pixel there: what a person sees, frames and all. The PNG holds one row: its pixels
 * after a byte naming the row's filter, which leaves a row's first pixel as it is.
 */
export async function pixelAt(page: Page, x: number, y: number) {
  const png = new Uint8Array(
    await page.screenshot({ clip: { x, y, width: 1, height: 1 } }),
  );
  const view = new DataView(png.buffer);
  const pixels: number[] = [];
  // The chunks after the PNG's signature: a length, a name, the data and a checksum.
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    if (String.fromCharCode(...png.subarray(at + 4, at + 8)) === "IDAT")
      pixels.push(...png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  return [...inflateSync(new Uint8Array(pixels)).subarray(1, 4)];
}

/**
 * What `clover_preview_layout` answered the test host (`preview`), once it has: its text
 * as the model reads it, and whether the result holds a view for the app to draw.
 */
export async function answered(page: Page) {
  await page.waitForFunction(() => window.host?.tool.result);
  const result = await page.evaluate(() => window.host.tool.result!);
  const [block] = result.content ?? [];
  return {
    answer: JSON.parse(block?.type === "text" ? block.text : "null") as Record<
      string,
      unknown
    >,
    failed: result.isError === true,
    view: (result.structuredContent as { cloverView?: unknown } | undefined)
      ?.cloverView,
  };
}

/** The work the app last told the conversation it shows. */
export const displayedWork = async (page: Page) => {
  const { context } = await sent(page);
  const last = context.at(-1) as
    | { structuredContent?: { displayedWork?: Record<string, unknown> } }
    | undefined;
  return last?.structuredContent?.displayedWork;
};

/** What a PDF's view has said of the page it came to rest on (WCAG 4.1.3): "41 / 60". */
export const pdfPlace = (page: Page) =>
  app(page).locator('.clover-pdf > [role="status"]').first();

/** What the app last told the conversation, as text. */
export const told = async (page: Page) => {
  const last = (await sent(page)).context.at(-1) as
    | { content?: Array<{ text?: string }> }
    | undefined;
  return last?.content?.[0]?.text ?? "";
};

/** One of Clover's Cookbook fixtures, as it is on disk. */
export const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      resolve(__dirname, `../../../src/fixtures/iiif-cookbook/${name}.json`),
      "utf8",
    ),
  );

/**
 * A Collection of two of the fixtures' books, each at the address the Collection names
 * for it, as a server gives them (the fixtures' own ids are the Cookbook's).
 */
export const SHELF = "https://collection.test/shelf.json";
export const VOLUMES = [
  { id: "https://collection.test/volume-1.json", name: "0009-book-1" },
  {
    id: "https://collection.test/volume-2.json",
    name: "0010-book-2-viewing-direction-rtl",
  },
].map(({ id, name }) => ({ ...fixture(name), id }));
export const shelf = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: SHELF,
  type: "Collection",
  label: { en: ["The family papers"] },
  items: VOLUMES.map(({ id, label }) => ({ id, type: "Manifest", label })),
};
/** The Collection and its books, each answered at its address. */
export const shelved = Object.fromEntries(
  [shelf, ...VOLUMES].map((resource) => [resource.id, json(resource)]),
);

/*
 * The other kinds and versions of resource Clover opens, each at an address of its own:
 * a Presentation 2 Manifest and the Collection it is within, one of the book's Canvases
 * by itself, annotations made apart from the book, a report painted as a PDF, and an image
 * service. A resource that is not there, too.
 */
export const OLD_BOOK = "https://old.test/book/manifest.json";
export const OLD_SHELF = "https://old.test/collection.json";
export const OLD_TITLE = "A book of two pages";
export const oldBook = {
  "@context": "http://iiif.io/api/presentation/2/context.json",
  "@id": OLD_BOOK,
  "@type": "sc:Manifest",
  label: OLD_TITLE,
  description: "As a publisher on version 2 of the Presentation API gives it.",
  attribution: "Provided by an example library",
  within: OLD_SHELF,
  metadata: [
    { label: "Date", value: "1900" },
    {
      label: [{ "@value": "Language", "@language": "en" }],
      value: [{ "@value": "French", "@language": "en" }],
    },
  ],
  sequences: [
    {
      "@type": "sc:Sequence",
      canvases: [1, 2].map((page) => ({
        "@id": `https://old.test/book/canvas/${page}`,
        "@type": "sc:Canvas",
        label: `Page ${page}`,
        width: 4096,
        height: 4096,
        images: [
          {
            "@type": "oa:Annotation",
            motivation: "sc:painting",
            on: `https://old.test/book/canvas/${page}`,
            resource: {
              "@id": `https://old.test/iiif/page-${page}/full/full/0/default.jpg`,
              "@type": "dctypes:Image",
              format: "image/jpeg",
              width: 4096,
              height: 4096,
              service: {
                "@context": "http://iiif.io/api/image/2/context.json",
                "@id": `https://old.test/iiif/page-${page}`,
                profile: "http://iiif.io/api/image/2/level1.json",
              },
            },
          },
        ],
      })),
    },
  ],
};
export const oldShelf = {
  "@context": "http://iiif.io/api/presentation/2/context.json",
  "@id": OLD_SHELF,
  "@type": "sc:Collection",
  label: "Old books",
  manifests: [{ "@id": OLD_BOOK, "@type": "sc:Manifest", label: OLD_TITLE }],
};

/** The book's first page, as a server gives a Canvas at an address of its own. */
export const PAGE = "https://page.test/blank-page.json";
export const page = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  ...fixture("0009-book-1").items[0],
};

/** Annotations on that page, made apart from the book, which they name. */
export const NOTES = "https://notes.test/page.json";
export const NOTES_TITLE = "Notes on the book";
export const notes = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: NOTES,
  type: "AnnotationPage",
  label: { en: [NOTES_TITLE] },
  items: [
    {
      id: `${NOTES}/1`,
      type: "Annotation",
      motivation: "commenting",
      body: {
        type: "TextualBody",
        value: "Nothing is printed on this page.",
        language: "en",
        format: "text/plain",
      },
      target: {
        id: page.id,
        type: "Canvas",
        partOf: [{ id: BOOK, type: "Manifest" }],
      },
    },
  ],
};

/** A Manifest made around PDFs that have none, a Canvas painted by each. */
export const paintedPdf = (id: string, title: string, ...files: string[]) => ({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id,
  type: "Manifest",
  label: { en: [title] },
  items: files.map((file, at) => {
    const canvas = new URL(`canvas/${at + 1}`, id).href;
    return {
      id: canvas,
      type: "Canvas",
      ...(files.length > 1 && { label: { none: [file.split("/").at(-1)] } }),
      width: 595,
      height: 842,
      items: [
        {
          id: `${canvas}/page`,
          type: "AnnotationPage",
          items: [
            {
              id: `${canvas}/painting`,
              type: "Annotation",
              motivation: "painting",
              body: { id: file, type: "Text", format: "application/pdf" },
              target: canvas,
            },
          ],
        },
      ],
    };
  }),
});

/**
 * One such: three pages labeled iii, 1 and 2, with tags, words and links, on a server that
 * lets no other site read it (`ARCHIVED_PDFS`).
 */
export const LEAFLET_TITLE = "Paper and pages";
export const LEAFLET = paintedPdf(
  "https://example.org/leaflet/manifest.json",
  LEAFLET_TITLE,
  `${ARCHIVED_PDFS}/tagged.pdf`,
);

/** A report painted as a PDF, which the app gives a link to where it has no PDF.js. */
export const REPORT = "https://report.test/manifest.json";
export const REPORT_TITLE = "The library's annual report";
export const REPORT_FILE = `${FIXTURES}/pdf/tagged.pdf`;
export const report = paintedPdf(REPORT, REPORT_TITLE, REPORT_FILE);

/** An image service, whose `info.json` the fixtures answer for any address. */
export const SERVICE = "https://images.test/iiif/3/sheet-1";

export const GONE = "https://gone.test/manifest.json";

/** Each of them, answered at its address. */
export const others = {
  [OLD_BOOK]: json(oldBook),
  [OLD_SHELF]: json(oldShelf),
  [PAGE]: json(page),
  [NOTES]: json(notes),
  [REPORT]: json(report),
  [GONE]: missing,
};
