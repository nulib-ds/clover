/*
 * What a logo is printed on, read from its pixels, and the filter that takes it out
 * (`blend.ts`).
 */
import {
  MOST_SIDE,
  type Pixels,
  type Rgb,
  filterOf,
  paperLater,
  paperNow,
  paperOf,
  pixelsOf,
  tablesFor,
} from "./blend";

/** A picture `width` by `height`, each pixel as `at` paints it (red, green, blue, alpha). */
function picture(
  width: number,
  height: number,
  at: (x: number, y: number) => readonly number[],
): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) data.set(at(x, y), (y * width + x) * 4);
  return { data, width, height };
}

/** Ink across the middle of a picture, its paper around it. */
const printed =
  (paper: readonly number[], ink: readonly number[]) =>
  (x: number, y: number) => (x > 2 && x < 17 && y > 2 && y < 7 ? ink : paper);

describe("paperOf", () => {
  it("reads a box's color from its edge", () => {
    expect(
      paperOf(picture(20, 10, printed([255, 255, 255, 255], [0, 0, 0, 255]))),
    ).toEqual([255, 255, 255]);
    expect(
      paperOf(
        picture(20, 10, printed([17, 17, 19, 255], [240, 240, 240, 255])),
      ),
    ).toEqual([17, 17, 19]);
  });

  it("sets a JPEG's noise and a rounded corner aside", () => {
    const noisy = picture(20, 10, (x, y) => {
      if ((x === 0 || x === 19) && (y === 0 || y === 9)) return [0, 0, 0, 0];
      if (x > 2 && x < 17 && y > 2 && y < 7) return [30, 30, 120, 255];
      const grain = (x + y) % 3;
      return [253 + grain, 252 + grain, 254 - grain, 255];
    });
    const [red, green, blue] = paperOf(noisy)!;
    expect(red).toBeGreaterThanOrEqual(253);
    expect(green).toBeGreaterThanOrEqual(252);
    expect(blue).toBeGreaterThanOrEqual(252);
  });

  it("takes a logo printed on nothing as on what its ink is not", () => {
    // Dark ink, as most logos are: on white.
    expect(
      paperOf(picture(20, 10, printed([0, 0, 0, 0], [20, 30, 90, 255]))),
    ).toEqual([255, 255, 255]);
    // Light ink, a logo made for a dark page: on black.
    expect(
      paperOf(picture(20, 10, printed([0, 0, 0, 0], [250, 250, 250, 255]))),
    ).toEqual([0, 0, 0]);
  });

  it("reads nothing where nothing is drawn", () => {
    expect(paperOf(picture(4, 4, () => [255, 255, 255, 0]))).toBeNull();
  });
});

describe("tablesFor", () => {
  it("measures each channel's distance from the paper, nothing on it", () => {
    const [red, green, blue] = tablesFor([255, 255, 255]);
    expect(red.split(" ")).toHaveLength(17);
    expect(red.split(" ").at(0)).toBe("1");
    expect(red.split(" ").at(-1)).toBe("0");
    expect(green).toBe(red);
    expect(blue).toBe(red);
    // Black paper, the other way about; a paper between steps, set on the nearest.
    expect(tablesFor([0, 0, 0])[0].split(" ").at(0)).toBe("0");
    expect(
      tablesFor([250, 0, 128] as Rgb).map((t) => t.split(" ").indexOf("0")),
    ).toEqual([16, 0, 8]);
  });
});

describe("filterOf", () => {
  it("takes the paper out and draws the rest in the flood's color, in sRGB", () => {
    const filter = filterOf(document, "clover-logo-blend-1", [255, 255, 255]);
    expect(filter.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(filter.id).toBe("clover-logo-blend-1");
    expect(filter.getAttribute("color-interpolation-filters")).toBe("sRGB");
    expect([...filter.children].map((step) => step.localName)).toEqual([
      "feComponentTransfer",
      "feColorMatrix",
      "feColorMatrix",
      "feColorMatrix",
      "feBlend",
      "feBlend",
      "feColorMatrix",
      "feComposite",
      "feFlood",
      "feComposite",
    ]);
    expect(
      [...filter.children[0].children].map((table) =>
        table.getAttribute("tableValues"),
      ),
    ).toEqual(tablesFor([255, 255, 255]));
    // The ink, where the logo has anything, never over its transparent pixels.
    expect(filter.children[7].getAttribute("in2")).toBe("SourceGraphic");
    expect(filter.children[9].getAttribute("in2")).toBe("ink");
  });
});

/**
 * A canvas context that draws nothing and reads a white box with black ink in it, at the
 * canvas's size, or refuses as a tainted canvas does where `tainted` and an `img` is drawn.
 */
function stubCanvas(tainted = false, drawn: unknown[] = []) {
  return vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(function (this: HTMLCanvasElement) {
      const { width, height } = this;
      return {
        drawImage: (source: unknown) => drawn.push(source),
        getImageData: () => {
          if (tainted && drawn.at(-1) instanceof HTMLImageElement)
            throw new DOMException("The canvas is tainted.", "SecurityError");
          return picture(width, height, (x, y) =>
            x > width / 4 &&
            x < (width * 3) / 4 &&
            y > height / 4 &&
            y < (height * 3) / 4
              ? [0, 0, 0, 255]
              : [255, 255, 255, 255],
          );
        },
      } as unknown as RenderingContext;
    });
}

/** A logo that has loaded, `width` by `height`: another site's, but where one is given. */
function loaded(
  width = 240,
  height = 60,
  address = "https://example.org/logo.png",
) {
  const image = document.createElement("img");
  image.src = address;
  Object.defineProperties(image, {
    complete: { value: true },
    naturalWidth: { value: width },
    naturalHeight: { value: height },
  });
  return image;
}

describe("pixelsOf", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reads a picture at most so many pixels to a side", () => {
    stubCanvas();
    const read = pixelsOf(loaded(), 240, 60, document);
    expect(read).toMatchObject({ width: MOST_SIDE, height: 24 });
  });

  it("says when the page may not read a picture, and when nothing can be read", () => {
    stubCanvas(true);
    expect(pixelsOf(loaded(), 240, 60, document)).toBe("closed");
    expect(pixelsOf(loaded(), 0, 0, document)).toBeNull();
  });
});

describe("paperNow", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reads a logo from its own pixels as it loads", () => {
    stubCanvas();
    for (const address of ["/logo.png", "data:image/png;base64,iVBORw0KGgo="])
      expect(paperNow(loaded(240, 60, address)), address).toEqual([
        255, 255, 255,
      ]);
    // One the page asked for with CORS, and has.
    const asked = loaded();
    asked.crossOrigin = "anonymous";
    expect(paperNow(asked)).toEqual([255, 255, 255]);
  });

  // WebKit says so in the console each time a page does, though it is caught.
  it("asks for no pixels of another site's logo, which the page may not read", () => {
    const drawn: unknown[] = [];
    stubCanvas(true, drawn);
    expect(paperNow(loaded())).toBe("closed");
    expect(drawn).toEqual([]);
  });

  it("reads nothing of a logo that has not loaded", () => {
    stubCanvas();
    expect(paperNow(document.createElement("img"))).toBeNull();
  });
});

describe("paperLater", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reads a copy fetched through the page's fetch, with nothing of the request's", async () => {
    const drawn: unknown[] = [];
    stubCanvas(true, drawn);
    const bitmap = { width: 240, height: 60, close: vi.fn() };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));
    const fetch = vi.fn().mockResolvedValue(new Response(new Blob(["png"])));
    const paper = await paperLater(
      loaded(),
      { fetch, headers: { Authorization: "Bearer secret" } },
      new AbortController().signal,
    );
    expect(paper).toEqual([255, 255, 255]);
    expect(drawn).toEqual([bitmap]);
    expect(bitmap.close).toHaveBeenCalled();
    const [address, init] = fetch.mock.calls[0];
    expect(address).toBe("https://example.org/logo.png");
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
  });

  it("asks for a copy with CORS where the page gives no fetch", async () => {
    stubCanvas(true);
    const asked: { crossOrigin: string | null; src: string }[] = [];
    class Copy {
      crossOrigin: string | null = null;
      naturalWidth = 240;
      naturalHeight = 60;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        asked.push({ crossOrigin: this.crossOrigin, src: value });
        // Drawn as an `img` is, but read as the CORS copy it is.
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", Copy);
    const paper = await paperLater(
      loaded(),
      undefined,
      new AbortController().signal,
    );
    expect(asked).toEqual([
      { crossOrigin: "anonymous", src: "https://example.org/logo.png" },
    ]);
    expect(paper).toEqual([255, 255, 255]);
  });

  it("reads nothing once let go", async () => {
    stubCanvas(true);
    const controller = new AbortController();
    const fetch = vi.fn(
      (_: string, init: RequestInit) =>
        new Promise<Response>((_, refuse) =>
          init.signal?.addEventListener("abort", () =>
            refuse(new DOMException("Aborted", "AbortError")),
          ),
        ),
    );
    vi.stubGlobal("createImageBitmap", vi.fn());
    const paper = paperLater(loaded(), { fetch }, controller.signal);
    controller.abort();
    expect(await paper).toBeNull();
  });
});
