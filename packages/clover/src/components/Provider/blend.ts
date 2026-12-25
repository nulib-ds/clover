/*
 * A logo blended into the page (`Logo`'s `blend`; Mat, 2026-12-17: "logos should be
 * treated special as well in both light or dark mode. use css blending, filters, to make
 * them always appear light/white against the dark OR dark/black against white. it is
 * okay if color is desaturated.", then "do this everywhere. not just mcp. add a prop to
 * the logo component that can disable this.", "call it `blend`", "make `true` default.").
 *
 * A logo is printed on paper: a box of one color, white most often, or nothing, its
 * pixels transparent. Its paper is read from its pixels (`paperOf`), and a filter of its
 * own (`filterOf`, in the `svg` beside it) keeps of each pixel how far it is from the
 * paper, the most of its three channels, as the share of ink there, in the text's color
 * (`--clover-color-primary`, `Provider.css`). So the paper is gone, whatever its color,
 * and the rest is dark on a light page and light on a dark one. Blending
 * (`mix-blend-mode`) could not: it takes a white box away only on a light ground, and
 * nothing in a frame of its own over a ground it cannot see, as an MCP App's is.
 *
 * Loaded with the first logo to blend (`loadBlend.ts`), so a page with none loads none of
 * it, and a template's first view, on a resource with no logo, is as light as it was.
 */
import {
  type CloverRequest,
  cloverFetch,
  discardBody,
} from "../../core/request";

/** A color, each channel 0 to 255. */
export type Rgb = readonly [number, number, number];

/** A picture's pixels, four values each (red, green, blue, alpha), row by row. */
export interface Pixels {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

/** The most pixels a side is read at: enough to tell a logo's paper from its ink. */
export const MOST_SIDE = 96;

/** What a blended logo's `filter` reads (`Provider.css`): its own filter, once written. */
const BLENDED = "--clover-logo-blend";

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

const median = (values: number[]) =>
  values.sort((a, b) => a - b)[values.length >> 1];

/**
 * What a logo is printed on. Its edge, where at least half of it is opaque: a box, its
 * color the edge's middle one (a JPEG's noise, or a corner's rounding, set aside). Else
 * it is printed on nothing, and its paper is what its ink is not: white under dark ink,
 * black under light, by the ink's mean lightness. Null where nothing is drawn.
 */
export function paperOf({ data, width, height }: Pixels): Rgb | null {
  const edge: number[][] = [[], [], []];
  let around = 0;
  let weight = 0;
  let light = 0;
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const alpha = data[at + 3];
      weight += alpha;
      light +=
        alpha *
        (0.2126 * data[at] + 0.7152 * data[at + 1] + 0.0722 * data[at + 2]);
      if (x && y && x < width - 1 && y < height - 1) continue;
      around += 1;
      if (alpha < 128) continue;
      for (const channel of [0, 1, 2]) edge[channel].push(data[at + channel]);
    }
  if (!weight) return null;
  if (edge[0].length * 2 >= around)
    return [median(edge[0]), median(edge[1]), median(edge[2])];
  return light / weight < 255 / 2 ? WHITE : BLACK;
}

/** Each channel's table is read at this many steps, its paper set on one of them. */
const STEPS = 16;

/**
 * How far each value of a channel is from the paper's, as a filter's table reads it
 * (`feFuncR`, `feFuncG`, `feFuncB`): the paper is set on the table's nearest step, so the
 * distance is nothing there exactly, and a paper as much as half a step off it is still
 * well within `LEAST`.
 */
export const tablesFor = (paper: Rgb): string[] =>
  paper.map((channel) => {
    const at = Math.round((channel / 255) * STEPS);
    return Array.from(
      { length: STEPS + 1 },
      (_, step) => Math.abs(step - at) / STEPS,
    ).join(" ");
  });

/**
 * How far from the paper a pixel is ink: none of it within `LEAST` (a JPEG's noise, the
 * paper's own grain), all of it from `WHOLE` (a pale yellow on white is ink), and in
 * between as much as it is far.
 */
const LEAST = 0.08;
const WHOLE = 0.6;
const GAIN = 1 / (WHOLE - LEAST);

/** One channel's distance in every channel, and opaque (`feColorMatrix`'s `values`). */
const spread = (row: string) => `${row} 0 0 ${row} 0 0 ${row} 0 0 0 0 0 0 1`;

/** The most distance, as the share of ink there: black, at that alpha. */
const INK = `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${GAIN.toFixed(4)} 0 0 0 ${(
  -GAIN * LEAST
).toFixed(4)}`;

/**
 * The filter that takes a logo's paper out, in the order it works: how far each channel
 * is from the paper's; each channel's distance in all three; the most of the three
 * (`lighten` keeps the larger); that as the share of ink there, where the logo has
 * anything; and the ink, in the color CSS gives `feFlood`. In sRGB, as CSS colors are.
 */
export function filterOf(doc: Document, id: string, paper: Rgb): SVGElement {
  const make = (name: string, attributes: Record<string, string> = {}) => {
    const element = doc.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes))
      element.setAttribute(key, value);
    return element;
  };
  const distance = make("feComponentTransfer", { result: "distance" });
  distance.append(
    ...tablesFor(paper).map((tableValues, at) =>
      make(`feFunc${"RGB"[at]}`, { type: "table", tableValues }),
    ),
  );
  const filter = make("filter", {
    id,
    x: "0",
    y: "0",
    width: "1",
    height: "1",
    "color-interpolation-filters": "sRGB",
  });
  filter.append(
    distance,
    ...["1 0 0", "0 1 0", "0 0 1"].map((row, at) =>
      make("feColorMatrix", {
        in: "distance",
        values: spread(row),
        result: "rgb"[at],
      }),
    ),
    make("feBlend", { in: "r", in2: "g", mode: "lighten", result: "rg" }),
    make("feBlend", { in: "rg", in2: "b", mode: "lighten" }),
    make("feColorMatrix", { values: INK }),
    make("feComposite", {
      in2: "SourceGraphic",
      operator: "in",
      result: "ink",
    }),
    make("feFlood"),
    make("feComposite", { in2: "ink", operator: "in" }),
  );
  return filter;
}

/** Read where the page may not read a picture's pixels (another site's, without CORS). */
type Read = Pixels | "closed" | null;

/** A picture's pixels, at most `MOST_SIDE` to a side: null where nothing can be drawn. */
export function pixelsOf(
  source: CanvasImageSource,
  width: number,
  height: number,
  doc: Document,
): Read {
  if (!(width > 0 && height > 0)) return null;
  const scale = Math.min(1, MOST_SIDE / Math.max(width, height));
  const canvas = doc.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (typeof context?.getImageData !== "function") return null;
  try {
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return {
      data: context.getImageData(0, 0, canvas.width, canvas.height).data,
      width: canvas.width,
      height: canvas.height,
    };
  } catch (error) {
    // Another site's picture the page may not read; else one that would not draw (an
    // SVG of no size of its own, in some browsers).
    return (error as Error | null)?.name === "SecurityError" ? "closed" : null;
  }
}

/** A logo's size: its own, else as it is drawn (an SVG may have none of its own). */
const sizeOf = (image: HTMLImageElement) => ({
  width: image.naturalWidth || image.width,
  height: image.naturalHeight || image.height,
});

/**
 * Whether a picture is another site's, asked for as an `img` asks, without CORS. Told from
 * its address, before it is read: WebKit writes an error in the console each time a page
 * reads what it may not, though it is caught.
 */
function isAnothers(image: HTMLImageElement) {
  const address = image.currentSrc || image.src;
  const { origin, protocol } = new URL(address, image.baseURI);
  return (
    image.crossOrigin === null &&
    protocol !== "data:" &&
    origin !== image.ownerDocument.defaultView?.origin
  );
}

/**
 * A logo's paper, from its own pixels, as it has loaded: `"closed"` where the page may
 * not read them, a picture from another site sent without CORS, as a picture an `img`
 * asks for is.
 */
export function paperNow(image: HTMLImageElement): Rgb | "closed" | null {
  // A picture that has not loaded (or a test's, which never does) has nothing to read.
  if (!image.naturalWidth && !image.complete) return null;
  if (isAnothers(image)) return "closed";
  const { width, height } = sizeOf(image);
  const read = pixelsOf(image, width, height, image.ownerDocument);
  return read === "closed" || read === null ? read : paperOf(read);
}

/**
 * A logo's paper, from a copy the page may read, as Clover reads a georeferenced image
 * (`Map/overlayImage.ts`): through the page's own `fetch` where it gives one
 * (`request.fetch`), decoded from what it answers, else as a picture that asks for CORS.
 * Never with the request's credentials or headers, which are for the resource's server,
 * as MapLibre's requests are not (`Map/mapRequests.ts`): a logo is often another site's.
 * Null where neither gives the page what it may read.
 */
export async function paperLater(
  image: HTMLImageElement,
  request: CloverRequest | undefined,
  signal: AbortSignal,
): Promise<Rgb | null> {
  const address = image.currentSrc || image.src;
  const doc = image.ownerDocument;
  const fallback = sizeOf(image);
  if (request?.fetch && typeof createImageBitmap === "function") {
    try {
      const response = await cloverFetch({ fetch: request.fetch }, address, {
        signal,
      });
      if (response.ok) {
        const bitmap = await createImageBitmap(await response.blob());
        const read = pixelsOf(bitmap, bitmap.width, bitmap.height, doc);
        bitmap.close();
        if (read && read !== "closed") return paperOf(read);
      } else discardBody(response);
    } catch {
      // No answer, or nothing a picture can be made of (an SVG's): the picture, below.
    }
  }
  if (signal.aborted || !doc.defaultView) return null;
  const copy = await new Promise<HTMLImageElement | null>((done) => {
    const picture = new doc.defaultView!.Image();
    picture.crossOrigin = "anonymous";
    picture.onload = () => done(picture);
    picture.onerror = () => done(null);
    signal.addEventListener("abort", () => done(null), { once: true });
    picture.src = address;
  });
  if (!copy || signal.aborted) return null;
  const read = pixelsOf(
    copy,
    copy.naturalWidth || fallback.width,
    copy.naturalHeight || fallback.height,
    doc,
  );
  return read && read !== "closed" ? paperOf(read) : null;
}

/** A logo as published again. */
export const unblend = (image: HTMLImageElement) =>
  image.style.removeProperty(BLENDED);

/**
 * Blends a logo that has loaded into the page: reads its paper, writes its filter into
 * `svg` (its `Logo`'s, empty until then) and draws it through it. At once where its own
 * pixels may be read, so it is never seen as published first; else once a copy has been
 * read, by the promise it gives. One that cannot be read, or is let go first (`signal`),
 * is left as published.
 */
export function blendLogo(
  image: HTMLImageElement,
  svg: SVGSVGElement,
  id: string,
  request: CloverRequest | undefined,
  signal: AbortSignal,
): Promise<void> | undefined {
  unblend(image);
  const wear = (paper: Rgb | null) => {
    if (!paper || signal.aborted) return;
    svg.replaceChildren(filterOf(svg.ownerDocument, id, paper));
    image.style.setProperty(BLENDED, `url("#${id}")`);
  };
  const now = paperNow(image);
  if (now === "closed") return paperLater(image, request, signal).then(wear);
  wear(now);
}
