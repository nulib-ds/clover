import type { Georeference } from "../../core/geo";
import { drawOverlay } from "./overlayImage";

const IMAGE = "https://images.example.org/sheets/17.jpg";

/** A georeferenced image with no service: asked for by its own address. */
const overlay: Georeference = {
  id: "https://example.org/georeference/17",
  canvasId: "https://example.org/canvas/17",
  points: [
    { resource: [0, 0], geo: [-87.7, 42.06] },
    { resource: [1000, 0], geo: [-87.69, 42.06] },
  ],
  transformation: "helmert",
  width: 1000,
  height: 1000,
  image: { id: IMAGE },
};

/** What was drawn on the overlay's canvas. */
let drawn: unknown[] = [];
/** Each image element made, with what it was asked for and how. */
let elements: Array<{ src: string; crossOrigin: string | null }> = [];
const getContext = HTMLCanvasElement.prototype.getContext;
const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");

beforeAll(() => {
  // jsdom has no 2D canvas, and loads no images.
  HTMLCanvasElement.prototype.getContext = (() => ({
    drawImage: (image: unknown) => drawn.push(image),
  })) as never;
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    configurable: true,
    set(this: HTMLImageElement, value: string) {
      elements.push({ src: value, crossOrigin: this.crossOrigin });
      Object.defineProperty(this, "naturalWidth", { value: 1528 });
      Object.defineProperty(this, "naturalHeight", { value: 2048 });
      queueMicrotask(() => this.onload?.(new Event("load")));
    },
  });
});
afterAll(() => {
  HTMLCanvasElement.prototype.getContext = getContext;
  if (src) Object.defineProperty(HTMLImageElement.prototype, "src", src);
});

beforeEach(() => {
  drawn = [];
  elements = [];
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A browser's `createImageBitmap`, which jsdom has none of. */
const decodes = () => {
  const bitmap = { width: 300, height: 200, close: vi.fn() };
  const decode = vi.fn<(file: Blob) => Promise<typeof bitmap>>(
    async () => bitmap,
  );
  vi.stubGlobal("createImageBitmap", decode);
  return { bitmap, decode };
};

describe("drawOverlay", () => {
  it("asks for an overlay's image through the page's fetch, and draws what it answers", async () => {
    const { bitmap, decode } = decodes();
    const fetch = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3, 4, 5]), {
          headers: { "Content-Type": "image/jpeg" },
        }),
    );
    const canvas = await drawOverlay(
      overlay,
      [overlay],
      {
        fetch,
        credentials: "include",
        headers: { Authorization: "Bearer token" },
      },
      2048,
      "use-credentials",
    );
    // As Clover asks for a Canvas's images: with the request's settings.
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(IMAGE, {
      credentials: "include",
      headers: { Authorization: "Bearer token" },
    });
    expect(decode).toHaveBeenCalledOnce();
    // The file itself, never an address of it.
    expect(decode.mock.calls[0][0]).toMatchObject({
      size: 5,
      type: "image/jpeg",
    });
    // The canvas is the image's size, the image drawn on it and then let go.
    expect(canvas?.width).toBe(300);
    expect(canvas?.height).toBe(200);
    expect(drawn).toEqual([bitmap]);
    expect(bitmap.close).toHaveBeenCalledOnce();
    // No element asked for it: nothing for a page's policy to refuse an address of.
    expect(elements).toEqual([]);
  });

  it("asks for it as an element that asks for CORS, where the fetch gives no answer", async () => {
    decodes();
    const fetch = vi.fn(() => Promise.reject(new TypeError("Failed to fetch")));
    const canvas = await drawOverlay(
      overlay,
      [overlay],
      { fetch },
      2048,
      "anonymous",
    );
    expect(fetch).toHaveBeenCalledOnce();
    expect(elements).toEqual([{ src: IMAGE, crossOrigin: "anonymous" }]);
    expect(canvas?.width).toBe(1528);
    expect(canvas?.height).toBe(2048);
    expect(drawn).toHaveLength(1);
  });

  it("does the same where the answer is an error, its body let go", async () => {
    const { decode } = decodes();
    const response = new Response("Forbidden", { status: 403 });
    const cancel = vi.spyOn(response.body!, "cancel");
    const canvas = await drawOverlay(
      overlay,
      [overlay],
      { fetch: async () => response },
      2048,
      "anonymous",
    );
    expect(cancel).toHaveBeenCalledOnce();
    expect(decode).not.toHaveBeenCalled();
    expect(elements).toHaveLength(1);
    expect(canvas).not.toBeNull();
  });

  it("asks for it as an element where the page gives no fetch, as before", async () => {
    const { decode } = decodes();
    const own = vi.spyOn(globalThis, "fetch");
    const canvas = await drawOverlay(
      overlay,
      [overlay],
      { credentials: "include" },
      2048,
      "use-credentials",
    );
    expect(own).not.toHaveBeenCalled();
    expect(decode).not.toHaveBeenCalled();
    expect(elements).toEqual([{ src: IMAGE, crossOrigin: "use-credentials" }]);
    expect(canvas?.width).toBe(1528);
  });
});
