/*
 * A host for the viewer app, to try it by hand and to test it
 * (`npm run e2e:mcp -w @nulib/clover`): a page that frames the app as a host that shows
 * MCP Apps does, and speaks the protocol to it.
 *
 * The framing is the MCP Apps reference host's (`modelcontextprotocol/ext-apps`,
 * `examples/basic-host`): the host's page on one origin, and on another a sandbox page,
 * served with the Content Security Policy as a header, which writes the app's HTML into
 * a frame inside it, so the app runs under that policy. The policies:
 *
 *   reference   as that host builds one from the domains a server declares
 *   spec        as the specification writes one, which allows no `blob:` and no `eval`
 *   named       the specification's, for a host that takes an origin only by name
 *   closed      the specification's, for a host that keeps no origin a server declares
 *   claude      as Claude's frame service answers one: `blob:` and `data:` media, a
 *               `blob:` worker, and of what a server declares only an origin by name
 *   none        no policy, to compare
 *
 *   node e2e/serve.mjs      then http://localhost:4330/?content=<a IIIF address>
 *
 * It is a client of the ready server too (`dist/mcp/bin.mjs`, started over stdio as an
 * agent's client starts it, `clover mcp`), or, with `MCP_SERVER=hosted`, of the same
 * server as the service on AWS Lambda (`dist/mcp/lambda.mjs`), served on this computer
 * as its function URL and CloudFront serve it (`build/function-url.mjs`), over HTTP as a
 * host on the web reaches it, with nothing kept from one request to the next
 * (`npm run e2e:mcp:hosted -w @nulib/clover`). The page's `preview` is what
 * `clover_preview_layout` is asked, the server's answer is the result the app is sent,
 * and the app is the one the server gives, allowed what the server declares. So a
 * layout is tried as a conversation has it, from the tool to the frame. The server is
 * started to read this host's own origin, where Clover's fixtures answer (`/iiif/…`),
 * so a test reads nothing from the network.
 *
 * And it passes a read of one of that server's resources on to it, where the page asks
 * it to (`can=server`), as a host does for an app that asks its own server for what the
 * frame's policy will not let it load (`viewer/src/through-server.ts`). The server reads
 * with requests of its own, so what it is asked for there is on this host's origin too:
 * a book whose every address is (`/iiif/pictures.json`), a `Video` and a `Sound` by
 * their files, streaming media (`m3u8`), a sheet with geospatial data under a basemap
 * of this host's own (`/iiif/places.json`, `/map/style.json`), a page under three
 * providers' logos (`/iiif/logos.json`), and PDFs, one of sixty pages, as an archive's
 * server gives them (`/iiif/report.json`, `/archive/`).
 *
 * Run `npm run build -w @nulib/clover` first: the app's HTML is read from `dist/mcp/`
 * through the resource `CloverUIResource` registers, as a host reads it, and read again
 * whenever the build changes, as the server is started again. The service is loaded
 * once: start the host again after a build.
 */
import { existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { build } from "esbuild";
import { PdfFile, dict, str } from "../../src/fixtures/pdf/make/file.mjs";
import { serveFunctionUrl, standInRuntime } from "../build/function-url.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

const HOST_PORT = Number(process.env.HOST_PORT) || 4330;
const SANDBOX_PORT = Number(process.env.SANDBOX_PORT) || 4331;
const ORIGIN = `http://localhost:${HOST_PORT}`;
const LIBRARY = here("../../dist/mcp/index.mjs");
const HOSTED = process.env.MCP_SERVER === "hosted";
const SERVER = here(`../../dist/mcp/${HOSTED ? "lambda" : "bin"}.mjs`);
const RESOURCE_URI = "ui://clover-mcp-test-host/viewer";
const PREVIEW_TOOL = "clover_preview_layout";
/** The ready server's tools whose results the app shows: the preview, and the export. */
const SHOWN_TOOLS = [PREVIEW_TOOL, "clover_export_layout"];

/** Clover's own fixtures: the Cookbook's recipes, and copies of the docs' mocks. */
const FIXTURES = here("../../src/fixtures/iiif-cookbook/");
const MOCKS = here("../../src/fixtures/mocks/");
/** And its test PDFs, whose README says what each has. */
const PDFS = here("../../src/fixtures/pdf/");

/**
 * A `Video` to open at a time: the repository's own copy of Dickson Greeting (1891; 320
 * by 240, 17.672 seconds, VP9 in WebM), which the docs' site publishes for its examples.
 * Clover's fixtures paint their videos from addresses on the network, and a test reads
 * nothing from it, so this host gives the video a Manifest of its own
 * (`/iiif/video.json`) and the file beside it (`/media/video.webm`). No test plays it.
 */
const VIDEO_FILE = here(
  "../../../../public/media/video/dickson_greeting.ogv.240p.vp9.webm",
);
const VIDEO = { width: 320, height: 240, duration: 17.672 };

/**
 * A `Sound`: two seconds of silence as a WAV file, which a browser plays with no codec
 * to find, made here (`/media/sound.wav`, under `/iiif/sound.json`).
 */
const SOUND = { duration: 2 };
const soundFile = () => {
  // PCM, one channel, 8,000 samples a second of 8 bits each, every one at rest.
  const samples = 8000 * SOUND.duration;
  const file = Buffer.alloc(44 + samples, 128);
  file.write("RIFF", 0, "ascii");
  file.writeUInt32LE(36 + samples, 4);
  file.write("WAVEfmt ", 8, "ascii");
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(8000, 24);
  file.writeUInt32LE(8000, 28);
  file.writeUInt16LE(1, 32);
  file.writeUInt16LE(8, 34);
  file.write("data", 36, "ascii");
  file.writeUInt32LE(samples, 40);
  return file;
};

/**
 * Streaming media (`m3u8`): six seconds of that video, 160 by 120, in three parts under
 * a multivariant playlist (`e2e/fixtures/stream/`: VP9 in fragmented MP4, which Media
 * Source Extensions take in Chromium, WebKit and Firefox alike; the package's AGENTS.md
 * says how it was made). `/iiif/stream.json` paints `/media/stream/master.m3u8`, and
 * `/iiif/stream-moved.json` an address that redirects there (`/media/moved/`), as a
 * publisher's may: a playlist names its parts beside the address it came from. The same
 * parts are an MPEG-DASH stream too, under `video.mpd`, which `/iiif/stream-dash.json`
 * paints. No test plays them.
 */
const STREAM_FILES = here("fixtures/stream/");
const STREAM = { width: 160, height: 120, duration: 6 };
const STREAM_TYPES = {
  m3u8: "application/vnd.apple.mpegurl",
  mpd: "application/dash+xml",
  mp4: "video/mp4",
  m4s: "video/iso.segment",
};

/**
 * A PDF of many pages: sixty, each its number in words and 100 kB of nothing after them,
 * 6 MB in all. Its pages are in fives in the tree they are listed in, as a PDF of many has
 * them, so one far in is found with most of the file unread. Or at another size, by the
 * bytes of each page.
 */
const REPORT = { pages: 60, bytesOfEach: 100_000 };
const REPORT_SIZE = { width: 612, height: 792 };
const reports = new Map();
const reportFile = (bytesOfEach = REPORT.bytesOfEach) => {
  if (reports.has(bytesOfEach)) return reports.get(bytesOfEach);
  const file = new PdfFile();
  const font = file.add(
    dict({ Type: "/Font", Subtype: "/Type1", BaseFont: "/Helvetica" }),
  );
  const { width, height } = REPORT_SIZE;
  const page = (number, parent) =>
    file.add(
      dict({
        Type: "/Page",
        Parent: parent,
        MediaBox: `[0 0 ${width} ${height}]`,
        Resources: dict({ Font: dict({ F1: font }) }),
        Contents: file.stream(
          {},
          `BT /F1 24 Tf 72 680 Td ${str(`This is page ${number} of the report.`)} Tj ET`.padEnd(
            bytesOfEach,
          ),
        ),
      }),
    );
  const tree = file.ref();
  const nodes = Array.from({ length: REPORT.pages / 5 }, (_, at) => {
    const node = file.ref();
    const kids = [1, 2, 3, 4, 5].map((each) => page(at * 5 + each, node));
    return file.set(
      node,
      dict({
        Type: "/Pages",
        Parent: tree,
        Count: 5,
        Kids: `[${kids.join(" ")}]`,
      }),
    );
  });
  file.set(
    tree,
    dict({ Type: "/Pages", Count: REPORT.pages, Kids: `[${nodes.join(" ")}]` }),
  );
  const report = file.bytes({
    root: file.add(dict({ Type: "/Catalog", Pages: tree, Lang: str("en-US") })),
  });
  reports.set(bytesOfEach, report);
  return report;
};

/** A Manifest of one Canvas, painted by one file on this host. */
const painted = (name, label, size, body) => {
  const canvas = `${ORIGIN}/iiif/${name}/canvas`;
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${ORIGIN}/iiif/${name}.json`,
    type: "Manifest",
    label: { en: [label] },
    items: [
      {
        id: canvas,
        type: "Canvas",
        ...size,
        items: [
          {
            id: `${canvas}/page`,
            type: "AnnotationPage",
            items: [
              {
                id: `${canvas}/painting`,
                type: "Annotation",
                motivation: "painting",
                body: { ...body, ...size },
                target: canvas,
              },
            ],
          },
        ],
      },
    ],
  };
};

/** The Manifests this host makes, by the name each is asked for by under `/iiif/`. */
const MADE = {
  "video.json": () =>
    painted("video", "Dickson Greeting", VIDEO, {
      id: `${ORIGIN}/media/video.webm`,
      type: "Video",
      format: "video/webm",
    }),
  "sound.json": () =>
    painted("sound", "Two seconds of silence", SOUND, {
      id: `${ORIGIN}/media/sound.wav`,
      type: "Sound",
      format: "audio/wav",
    }),
  "stream.json": () =>
    painted("stream", "Dickson Greeting, as a stream", STREAM, {
      id: `${ORIGIN}/media/stream/master.m3u8`,
      type: "Video",
      format: "application/vnd.apple.mpegurl",
    }),
  "stream-dash.json": () =>
    painted("stream-dash", "Dickson Greeting, as a DASH stream", STREAM, {
      id: `${ORIGIN}/media/stream/video.mpd`,
      type: "Video",
      format: "application/dash+xml",
    }),
  "stream-moved.json": () =>
    painted("stream-moved", "Dickson Greeting, as a stream", STREAM, {
      id: `${ORIGIN}/media/moved/master.m3u8`,
      type: "Video",
      format: "application/vnd.apple.mpegurl",
    }),
  // That video, its file at an address the ready server does not read: this computer's,
  // by another name than the one it was started to read.
  "video-unread.json": () =>
    painted("video-unread", "Dickson Greeting", VIDEO, {
      id: `http://127.0.0.1:${HOST_PORT}/media/video.webm`,
      type: "Video",
      format: "video/webm",
    }),
  // That report, on a server that lets no other site read it.
  "report.json": () =>
    painted("report", "A report of sixty pages", REPORT_SIZE, {
      id: `${ORIGIN}/archive/download/report.pdf`,
      type: "Text",
      format: "application/pdf",
    }),
  "places.json": () => placesManifest(),
  "logos.json": () => logosManifest(),
};

/** A 64 × 64 PNG of one gray, which a browser decodes: every picture this host gives. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAKklEQVR42u3MQREAAAwCIPtnM5Qh9ttBANKjCAQCgUAgEAgEAoFAIPgeDCKCwLUQIrrjAAAAAElFTkSuQmCC",
  "base64",
);

/**
 * A book of two pages, or as many as `pages` says, whose every address is under `base`,
 * on this host: its Manifest, each page's image service, the tiles, and a thumbnail an
 * element loads. So a frame whose policy lets it load from nowhere can still be shown
 * all of it, through the ready server, and nothing is read from the network.
 */
const pictureBook = (
  base,
  { pages = 2, label = "A book of two pictures" } = {},
) => ({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: `${base}/pictures.json`,
  type: "Manifest",
  label: { en: [label] },
  items: Array.from({ length: pages }, (_, at) => at + 1).map((page) => {
    const canvas = `${base}/pictures/canvas/${page}`;
    const service = `${base}/image/page-${page}`;
    return {
      id: canvas,
      type: "Canvas",
      label: { en: [`Page ${page}`] },
      width: 4096,
      height: 4096,
      thumbnail: [
        {
          id: `${service}/full/64,64/0/default.jpg`,
          type: "Image",
          format: "image/jpeg",
          width: 64,
          height: 64,
        },
      ],
      items: [
        {
          id: `${canvas}/page`,
          type: "AnnotationPage",
          items: [
            {
              id: `${canvas}/painting`,
              type: "Annotation",
              motivation: "painting",
              body: {
                id: `${service}/full/max/0/default.jpg`,
                type: "Image",
                format: "image/jpeg",
                width: 4096,
                height: 4096,
                service: [
                  { id: service, type: "ImageService3", profile: "level0" },
                ],
              },
              target: canvas,
            },
          ],
        },
      ],
    };
  }),
});

/** An image service's `info.json`, as Clover's own suite answers one: tiled, level 0. */
const imageInfo = (id) => ({
  "@context": "http://iiif.io/api/image/3/context.json",
  id,
  type: "ImageService3",
  protocol: "http://iiif.io/api/image",
  profile: "level0",
  width: 4096,
  height: 4096,
  sizes: [{ width: 64, height: 64 }],
  tiles: [{ width: 512, scaleFactors: [1, 2, 4, 8] }],
});

/** A PNG of `width` by `height` pixels, each as `at` paints it: red, green, blue, alpha. */
const pngOf = (width, height, at) => {
  const crc = (bytes) => {
    let value = ~0;
    for (const byte of bytes) {
      value ^= byte;
      for (let bit = 0; bit < 8; bit += 1)
        value = (value >>> 1) ^ (0xedb88320 & -(value & 1));
    }
    return ~value >>> 0;
  };
  const chunk = (name, data) => {
    const named = Buffer.concat([Buffer.from(name, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(named));
    return Buffer.concat([length, named, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits a channel, with alpha.
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      rows.set(at(x, y), y * (width * 4 + 1) + 1 + x * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

/**
 * Providers' logos as publishers print them (`/logos/…`): lettering across the middle,
 * black and then purple, on a white box (`boxed.png`), and white on nothing, for a dark
 * page (`light.png`); and the box again from a server that does not let other sites
 * read it (`/logos-closed/boxed.png`). `/iiif/logos.json` names the three providers.
 */
const LOGO = { width: 160, height: 48 };
const lettered = (x, y) => x >= 16 && x < 144 && y >= 14 && y < 34;
const LOGOS = {
  "boxed.png": pngOf(LOGO.width, LOGO.height, (x, y) =>
    !lettered(x, y)
      ? [255, 255, 255, 255]
      : x < LOGO.width / 2
        ? [0, 0, 0, 255]
        : [78, 42, 132, 255],
  ),
  "light.png": pngOf(LOGO.width, LOGO.height, (x, y) =>
    lettered(x, y) ? [255, 255, 255, 255] : [0, 0, 0, 0],
  ),
};

/** A logo of `LOGOS`, with `headers`. */
const logo = (folder, headers) => (url, response) => {
  const file = LOGOS[url.pathname.slice(folder.length)];
  if (!file) return send(response, 404, "text/plain", "Not found", headers);
  response.writeHead(200, {
    "Content-Type": "image/png",
    "Cache-Control": "no-store",
    ...headers,
  });
  response.end(file);
};

/** A book's first page, under three providers, each with its logo. */
const logosManifest = () => {
  const base = `${ORIGIN}/iiif`;
  const [page] = pictureBook(base).items;
  const agent = (name, label, address) => ({
    id: `${base}/logos/${name}`,
    type: "Agent",
    label: { en: [label] },
    logo: [{ id: address, type: "Image", format: "image/png", ...LOGO }],
  });
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${base}/logos.json`,
    type: "Manifest",
    label: { en: ["A page from three presses"] },
    provider: [
      agent("boxed", "The boxed press", `${ORIGIN}/logos/boxed.png`),
      agent("light", "The light press", `${ORIGIN}/logos/light.png`),
      agent("closed", "The closed press", `${ORIGIN}/logos-closed/boxed.png`),
    ],
    items: [page],
  };
};

/**
 * A sheet with geospatial data, every address on this host: a navPlace feature on the
 * Manifest, and on its Canvas a georeferencing annotation over the image painted there
 * (the book of pictures' first), so the Map component names a place and lays the image
 * over the ground.
 */
const PLACE = "The town hall";
const placesManifest = () => {
  const base = `${ORIGIN}/iiif`;
  const canvas = `${base}/places/canvas`;
  const [page] = pictureBook(base).items;
  const corner = (resource, coordinates) => ({
    type: "Feature",
    properties: { resourceCoords: resource },
    geometry: { type: "Point", coordinates },
  });
  return {
    "@context": [
      "http://iiif.io/api/extension/navplace/context.json",
      "http://iiif.io/api/extension/georef/1/context.json",
      "http://iiif.io/api/presentation/3/context.json",
    ],
    id: `${base}/places.json`,
    type: "Manifest",
    label: { en: ["A sheet of a town"] },
    navPlace: {
      id: `${base}/places/place`,
      type: "FeatureCollection",
      features: [
        {
          id: `${base}/places/place/1`,
          type: "Feature",
          properties: { label: { en: [PLACE] } },
          geometry: { type: "Point", coordinates: [10.02, 50.01] },
        },
      ],
    },
    items: [
      {
        ...page,
        id: canvas,
        label: { en: ["Sheet 1"] },
        items: [
          {
            id: `${canvas}/page`,
            type: "AnnotationPage",
            items: [{ ...page.items[0].items[0], target: canvas }],
          },
        ],
        annotations: [
          {
            id: `${canvas}/georeference`,
            type: "AnnotationPage",
            items: [
              {
                id: `${canvas}/georeference/1`,
                type: "Annotation",
                motivation: "georeferencing",
                target: canvas,
                body: {
                  id: `${canvas}/georeference/1/points`,
                  type: "FeatureCollection",
                  transformation: { type: "polynomial", options: { order: 1 } },
                  features: [
                    corner([0, 0], [10, 50.02]),
                    corner([4096, 0], [10.04, 50.02]),
                    corner([0, 4096], [10, 50]),
                    corner([4096, 4096], [10.04, 50]),
                  ],
                },
              },
            ],
          },
        ],
      },
    ],
  };
};

/**
 * A basemap of this host's own, for the Map component's `styleUrl`: raster tiles, which
 * MapLibre asks for itself, and a GeoJSON source by its address, which its worker asks
 * for. Every tile is the one gray picture.
 */
const mapStyle = () => ({
  version: 8,
  sources: {
    ground: {
      type: "raster",
      tiles: [`${ORIGIN}/map/tiles/{z}/{x}/{y}.png`],
      tileSize: 256,
      maxzoom: 6,
    },
    area: { type: "geojson", data: `${ORIGIN}/map/area.geojson` },
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#e6e8eb" },
    },
    { id: "ground", type: "raster", source: "ground" },
    {
      id: "area",
      type: "line",
      source: "area",
      paint: { "line-color": "#60646c" },
    },
  ],
});
const mapArea = () => ({
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [9.98, 49.99],
          [10.06, 49.99],
          [10.06, 50.03],
          [9.98, 50.03],
          [9.98, 49.99],
        ],
      },
    },
  ],
});

if (!existsSync(LIBRARY)) {
  console.error(
    "No build of @nulib/clover/mcp to frame: run `npm run build -w @nulib/clover` first.",
  );
  process.exit(1);
}

/**
 * A domain as a policy may name it: nothing that would end a directive or start another
 * (the reference host's own check).
 */
const domainsOf = (value) =>
  (Array.isArray(value) ? value : String(value ?? "").split(","))
    .map((domain) => String(domain).trim())
    .filter((domain) => domain && !/[;\r\n'" ]/.test(domain));

/**
 * An origin by name: a scheme, a host, a port where it has one, and `*.` before the host
 * for its subdomains. A scheme alone (`https:`, `blob:`) names none.
 */
const NAMED =
  /^(https?|wss?):\/\/(\*\.)?[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d+)?$/i;

/**
 * What a policy keeps of the domains a resource declares. `named` is a host that applies
 * an origin given by name and drops any other entry, as Claude's documentation says of
 * an entry it cannot read; that a scheme alone is such an entry there is inferred, not
 * verified.
 */
const KEEPS = {
  named: (domain) => NAMED.test(domain),
  // A host that lets the app load from nowhere but the page's own origin.
  closed: () => false,
  /*
   * An origin by name, but this host's own: the ready server declares it here only
   * because it is started to read it (`--allow-origin`), and an item's origin is one no
   * server declared. As an agent starts that server, it declares a scheme alone, of
   * which that frame keeps nothing.
   */
  claude: (domain) => NAMED.test(domain) && domain !== ORIGIN,
};

/** Each policy's directives, for the domains a resource declares. */
const POLICIES = {
  reference: ({ resource, connect }) => [
    "default-src 'self' 'unsafe-inline'",
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data: ${resource}`,
    `style-src 'self' 'unsafe-inline' blob: data: ${resource}`,
    `img-src 'self' data: blob: ${resource}`,
    `font-src 'self' data: blob: ${resource}`,
    `media-src 'self' data: blob: ${resource}`,
    `connect-src 'self' ${connect}`,
    `worker-src 'self' blob: ${resource}`,
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
  ],
  spec: ({ resource, connect }) => [
    "default-src 'none'",
    `script-src 'self' 'unsafe-inline' ${resource}`,
    `style-src 'self' 'unsafe-inline' ${resource}`,
    `connect-src 'self' ${connect}`,
    `img-src 'self' data: ${resource}`,
    `font-src 'self' ${resource}`,
    `media-src 'self' data: ${resource}`,
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
  ],
  named: (domains) => POLICIES.spec(domains),
  closed: (domains) => POLICIES.spec(domains),
  /*
   * As Claude's frame service answered one on 2026-12-10 (the header of
   * `https://sandbox.claudemcpcontent.com/mcp_apps`, read with the domains a server
   * declares; not seen inside Claude's apps): a scheme given alone and a wildcard were
   * dropped and an origin by name kept, and the frame's own origin stood where this
   * sandbox's does. So a page there loads from no origin of an item's, and plays a
   * `blob:` or a `data:` address, starts a `blob:` worker, and fetches either.
   */
  claude: ({ resource, connect }) => [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data: ${resource}`,
    `style-src 'self' 'unsafe-inline' ${resource}`,
    `img-src 'self' data: blob: ${resource}`,
    `connect-src 'self' blob: data: ${connect}`,
    `font-src 'self' data: ${resource}`,
    `media-src 'self' blob: data: ${resource}`,
    `worker-src 'self' blob: ${resource}`,
    "frame-src blob: data:",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
  ],
  none: () => [],
};

/**
 * What a host reads of the app (`resources/read`) from a server that declares `domains`
 * for its resources and its requests alike.
 */
const readResource = async (domains) => {
  // The build as it is now: a module is kept by its address, so a new build has a new one.
  const { CloverUIResource } = await import(
    `${new URL("../../dist/mcp/index.mjs", import.meta.url).href}?${statSync(LIBRARY).mtimeMs}`
  );
  let read;
  new CloverUIResource({
    description: "Clover's Viewer, for the test host",
    resourceUri: RESOURCE_URI,
    resourceDomains: domains,
    connectDomains: domains,
  }).registerResource({
    registerResource: (_name, _uri, _config, handler) => {
      read = handler;
    },
  });
  const { contents } = await read(new URL(RESOURCE_URI));
  return contents[0];
};

/** What a client that shows MCP Apps says of itself as it connects. */
const SHOWS_APPS = {
  capabilities: {
    extensions: {
      "io.modelcontextprotocol/ui": {
        mimeTypes: ["text/html;profile=mcp-app"],
      },
    },
  },
};

/**
 * The service on AWS Lambda, served on this computer as its function URL serves it,
 * with CloudFront's header added: loaded the first time it is asked for, and allowed to
 * read this host's origin, as the command is started to.
 */
let hosted;
const functionUrl = () =>
  (hosted ??= (async () => {
    globalThis.awslambda = standInRuntime();
    const { handlerFor } = await import(SERVER);
    const secret = "known-to-the-test-host-alone";
    return serveFunctionUrl({
      handler: handlerFor(globalThis.awslambda, secret, { allow: [ORIGIN] }),
      secret,
    });
  })());

/**
 * The ready server on a client, one that shows MCP Apps and one that does not say so:
 * each started the first time it is asked for, and again once the build has changed.
 */
const servers = new Map();
const serverFor = async (apps) => {
  const built = HOSTED ? 0 : statSync(SERVER).mtimeMs;
  const running = servers.get(apps);
  if (running?.built === built) return running.client;
  await running?.client.close().catch(() => undefined);
  const client = new Client(
    { name: "clover-mcp-test-host", version: "0.0.0" },
    apps ? SHOWS_APPS : undefined,
  );
  await client.connect(
    HOSTED
      ? new StreamableHTTPClientTransport(new URL((await functionUrl()).url))
      : new StdioClientTransport({
          command: process.execPath,
          args: [SERVER, "mcp", "--allow-origin", ORIGIN],
          stderr: "inherit",
        }),
  );
  servers.set(apps, { built, client });
  return client;
};

/** One of Clover's fixtures by the name the page asks for it by, or nothing. */
const fixtureOf = async (name) => {
  const mock = /^mocks\/([\w-]+)\/([\w.-]+)$/.exec(name);
  const recipe = /^[\w.-]+$/.exec(name);
  const file = mock
    ? `${MOCKS}${mock[1]}/${mock[2]}`
    : recipe
      ? `${FIXTURES}${name}`
      : null;
  if (!file || file.includes("..") || !existsSync(file)) return null;
  return {
    body: await readFile(file),
    type: file.endsWith(".json") ? "application/json" : "text/plain",
  };
};

/** The host page's script, with the SDK's bridge in it. */
const hostScript = (
  await build({
    entryPoints: [here("host/host.ts")],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    write: false,
    logLevel: "warning",
    define: { __SANDBOX_PORT__: String(SANDBOX_PORT) },
  })
).outputFiles[0].text;

const send = (response, status, type, body, headers = {}) => {
  response.writeHead(status, {
    "Content-Type": `${type}; charset=utf-8`,
    "Cache-Control": "no-store",
    ...headers,
  });
  response.end(body);
};

const CORS = { "Access-Control-Allow-Origin": "*" };

/**
 * A file by the part of it a player or a server asks for, from a server open to any
 * origin, or as `open` says: one seeks, and one reads a file a part at a time, only where
 * a range is answered.
 */
const ranged = (file, type, open) => async (_url, response, request) => {
  const bytes = await file();
  const headers = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
    ...(open ?? CORS),
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
  if (!range || (!range[1] && !range[2])) {
    response.writeHead(200, { ...headers, "Content-Length": bytes.length });
    return response.end(bytes);
  }
  // `bytes=10-`, `bytes=10-20`, or the last of it, `bytes=-20`.
  const start = range[1]
    ? Number(range[1])
    : Math.max(bytes.length - Number(range[2]), 0);
  const end =
    range[1] && range[2]
      ? Math.min(Number(range[2]), bytes.length - 1)
      : bytes.length - 1;
  if (start > end) {
    response.writeHead(416, { "Content-Range": `bytes */${bytes.length}` });
    return response.end();
  }
  response.writeHead(206, {
    ...headers,
    "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
    "Content-Length": end - start + 1,
  });
  response.end(bytes.subarray(start, end + 1));
};

/**
 * The book of pictures in a folder of this host, with `headers`: its Manifest, and its
 * image services, each `info.json` and every picture asked of one.
 */
const pictures = (folder, headers, book) => ({
  [`/${folder}/pictures.json`]: (_url, response) =>
    send(
      response,
      200,
      "application/json",
      JSON.stringify(pictureBook(`${ORIGIN}/${folder}`, book)),
      headers,
    ),
  [`/${folder}/image/`]: (url, response) => {
    if (url.pathname.endsWith("/info.json")) {
      const id = `${ORIGIN}${url.pathname.slice(0, -"/info.json".length)}`;
      return send(
        response,
        200,
        "application/json",
        JSON.stringify(imageInfo(id)),
        headers,
      );
    }
    response.writeHead(200, {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      ...headers,
    });
    response.end(PNG);
  },
});

/**
 * A publisher that answers only so many requests at once, as Wikimedia asks of software
 * that reads its files (two): one more is answered 429, too many requests, as a page,
 * saying when to ask again (`Retry-After`). Each answer takes a moment, so requests
 * meet. A test names its own (`/limited/<run>/`), so tests in other browsers at the same
 * time never meet it: a book of twelve pictures there, and at `seen`, how many requests
 * it answered and how many it refused.
 */
const LIMITED_AT_ONCE = 2;
const limitedRuns = new Map();
const limited = async (url, response, request) => {
  const [, , run = "", ...rest] = url.pathname.split("/");
  if (!/^[\w-]{1,64}$/.test(run))
    return send(response, 404, "text/plain", "Not found");
  let seen = limitedRuns.get(run);
  if (!seen) {
    const folder = `limited/${run}`;
    seen = {
      running: 0,
      answered: 0,
      refused: 0,
      folder,
      routes: pictures(
        folder,
        {},
        { pages: 12, label: "A book of twelve pictures" },
      ),
    };
    limitedRuns.set(run, seen);
  }
  if (rest.join("/") === "seen")
    return send(
      response,
      200,
      "application/json",
      JSON.stringify({ answered: seen.answered, refused: seen.refused }),
    );
  const route =
    seen.routes[url.pathname] ??
    (url.pathname.startsWith(`/${seen.folder}/image/`)
      ? seen.routes[`/${seen.folder}/image/`]
      : undefined);
  if (!route) return send(response, 404, "text/plain", "Not found");
  if (seen.running >= LIMITED_AT_ONCE) {
    seen.refused += 1;
    return send(
      response,
      429,
      "text/html",
      "<!doctype html><title>Too many requests</title>",
      { "Retry-After": "1" },
    );
  }
  seen.running += 1;
  try {
    await new Promise((done) => setTimeout(done, 40));
    await route(url, response, request);
    seen.answered += 1;
  } finally {
    seen.running -= 1;
  }
};

/** A PDF in `folder`, by its file's name, from a server open to others as `open` says. */
const pdf = (folder, open) => (url, response, request) => {
  const name = url.pathname.slice(folder.length);
  const file = `${PDFS}${name}`;
  const isReport = name === "report.pdf";
  if (!isReport && !(/^[\w-]+\.pdf$/.test(name) && existsSync(file)))
    return send(response, 404, "text/plain", "Not found", open);
  const bytes = isReport ? () => reportFile() : () => readFile(file);
  return ranged(bytes, "application/pdf", open)(url, response, request);
};

/** A route by its path, or by the folder its path is in (`/iiif/`). */
const answer = (routes) => async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  try {
    const folder = Object.keys(routes).find(
      (path) =>
        path.endsWith("/") && path !== "/" && url.pathname.startsWith(path),
    );
    const route = routes[url.pathname] ?? routes[folder];
    if (!route) return send(response, 404, "text/plain", "Not found");
    await route(url, response, request);
  } catch (error) {
    console.error(error);
    send(response, 500, "text/plain", "The test host failed; see its output.");
  }
};

const host = createServer(
  answer({
    "/": async (_url, response) =>
      send(response, 200, "text/html", await readFile(here("host/index.html"))),
    "/host.js": (_url, response) =>
      send(response, 200, "text/javascript", hostScript),
    // The app, as a server of the test's own declares it, or as the ready server does.
    "/resource.json": async (url, response) => {
      const fromServer = url.searchParams.get("from") === "server";
      const resource = fromServer
        ? (
            await (
              await serverFor(true)
            ).readResource({ uri: "ui://clover-mcp/viewer" })
          ).contents[0]
        : await readResource(domainsOf(url.searchParams.get("domains")));
      send(response, 200, "application/json", JSON.stringify(resource));
    },
    // What the ready server answers a call of its tool, for a client as `apps` says.
    "/tool.json": async (url, response) => {
      let input;
      try {
        input = JSON.parse(url.searchParams.get("arguments") ?? "{}");
      } catch {
        return send(response, 400, "text/plain", "`arguments` is not JSON.");
      }
      const named = url.searchParams.get("name") ?? PREVIEW_TOOL;
      if (!SHOWN_TOOLS.includes(named))
        return send(response, 400, "text/plain", "No such tool to show.");
      const client = await serverFor(url.searchParams.get("apps") !== "0");
      const result = await client.callTool({ name: named, arguments: input });
      send(response, 200, "application/json", JSON.stringify(result));
    },
    // A call of one of the ready server's tools, passed on as a host passes one on.
    "/call.json": async (url, response) => {
      let input;
      try {
        input = JSON.parse(url.searchParams.get("arguments") ?? "{}");
      } catch {
        return send(response, 400, "text/plain", "`arguments` is not JSON.");
      }
      const client = await serverFor(url.searchParams.get("apps") !== "0");
      try {
        const result = await client.callTool({
          name: url.searchParams.get("name") ?? "",
          arguments: input,
        });
        send(response, 200, "application/json", JSON.stringify(result));
      } catch (error) {
        send(
          response,
          502,
          "text/plain",
          error instanceof Error ? error.message : String(error),
        );
      }
    },
    // A read of one of the ready server's resources, passed on as a host passes one on.
    "/read.json": async (url, response) => {
      const client = await serverFor(url.searchParams.get("apps") !== "0");
      try {
        const read = await client.readResource({
          uri: url.searchParams.get("uri") ?? "",
        });
        send(response, 200, "application/json", JSON.stringify(read));
      } catch (error) {
        // The server's refusal, as its client hears it.
        send(
          response,
          502,
          "text/plain",
          error instanceof Error ? error.message : String(error),
        );
      }
    },
    // The book of pictures, as a IIIF server open to any origin gives one, and as one
    // that does not let other sites read it does: with no header that says they may.
    ...pictures("iiif", CORS),
    ...pictures("closed", {}),
    // A longer book, from a publisher that answers only two requests at once.
    "/limited/": limited,
    // Providers' logos, the same two ways.
    "/logos/": logo("/logos/", CORS),
    "/logos-closed/": logo("/logos-closed/", {}),
    // Clover's fixtures, as a IIIF server open to any origin gives them.
    "/iiif/": async (url, response) => {
      const name = url.pathname.slice("/iiif/".length);
      const fixture = Object.hasOwn(MADE, name)
        ? { type: "application/json", body: JSON.stringify(MADE[name]()) }
        : await fixtureOf(name);
      if (!fixture) return send(response, 404, "text/plain", "Not found");
      send(response, 200, fixture.type, fixture.body, CORS);
    },
    // A `Video` and a `Sound`, each by its file.
    "/media/video.webm": ranged(() => readFile(VIDEO_FILE), "video/webm"),
    "/media/sound.wav": ranged(async () => soundFile(), "audio/wav"),
    // Streaming media: its playlists and its parts.
    "/media/stream/": (url, response, request) => {
      const name = url.pathname.slice("/media/stream/".length);
      const type = STREAM_TYPES[name.split(".").pop()];
      const file = `${STREAM_FILES}${name}`;
      if (!/^[\w.-]+$/.test(name) || !type || !existsSync(file))
        return send(response, 404, "text/plain", "Not found", CORS);
      return ranged(() => readFile(file), type)(url, response, request);
    },
    // The stream's playlist, from an address that sends its asker on to it.
    "/media/moved/master.m3u8": (_url, response) => {
      response.writeHead(302, {
        Location: "/media/stream/master.m3u8",
        ...CORS,
      });
      response.end();
    },
    // PDFs from an archive: at an address that sends its asker on to the file, whose
    // server lets no other site read it. And from a server open to any origin.
    "/archive/download/": (url, response) => {
      const name = url.pathname.slice("/archive/download/".length);
      response.writeHead(302, { Location: `/archive/files/${name}` });
      response.end();
    },
    "/archive/files/": pdf("/archive/files/", {}),
    // That report at 9 MB, from an archive that gives a file only whole and never says how
    // large it is, whatever part of it is asked for.
    "/archive/whole/report.pdf": (_url, response) => {
      response.writeHead(200, { "Content-Type": "application/pdf" });
      response.end(reportFile(150_000));
    },
    "/media/pdf/": pdf("/media/pdf/", CORS),
    // The basemap of this host's own: its style, a source's data, and its tiles.
    "/map/style.json": (_url, response) =>
      send(response, 200, "application/json", JSON.stringify(mapStyle()), CORS),
    "/map/area.geojson": (_url, response) =>
      send(
        response,
        200,
        "application/geo+json",
        JSON.stringify(mapArea()),
        CORS,
      ),
    "/map/tiles/": (_url, response) => {
      response.writeHead(200, {
        "Content-Type": "image/png",
        "Cache-Control": "no-store",
        ...CORS,
      });
      response.end(PNG);
    },
  }),
);

const sandbox = createServer(
  answer({
    "/sandbox.html": async (url, response) => {
      let declared = {};
      try {
        declared = JSON.parse(url.searchParams.get("csp") ?? "{}") ?? {};
      } catch {
        // No policy to read: the app declared none.
      }
      const asked = url.searchParams.get("policy");
      const policy = Object.hasOwn(POLICIES, asked)
        ? POLICIES[asked]
        : POLICIES.reference;
      const kept = (domains) =>
        domainsOf(domains)
          .filter(KEEPS[asked] ?? (() => true))
          .join(" ");
      const directives = policy({
        resource: kept(declared.resourceDomains),
        connect: kept(declared.connectDomains),
      }).map((directive) => directive.trim());
      // As a header, so the page it frames cannot change it.
      if (directives.length) {
        response.setHeader("Content-Security-Policy", directives.join("; "));
      }
      send(
        response,
        200,
        "text/html",
        await readFile(here("host/sandbox.html")),
      );
    },
    "/sandbox.js": async (_url, response) =>
      send(
        response,
        200,
        "text/javascript",
        await readFile(here("host/sandbox.js")),
      ),
  }),
);

host.listen(HOST_PORT, () =>
  console.log(
    `Test host: ${ORIGIN}, a client of ${HOSTED ? "the service on AWS Lambda" : "the command"}`,
  ),
);
sandbox.listen(SANDBOX_PORT, () =>
  console.log(`Its sandbox: http://localhost:${SANDBOX_PORT}`),
);
