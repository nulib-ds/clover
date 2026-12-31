import { resetAccess, setAccess } from "../../../core/auth/access";
import { loadImage } from "./decode";

describe("loadImage", () => {
  const original = globalThis.createImageBitmap;
  beforeEach(() => {
    globalThis.createImageBitmap = vi.fn(async () => ({
      width: 4,
      height: 3,
      close: vi.fn(),
    })) as any;
  });
  afterEach(() => {
    globalThis.createImageBitmap = original;
  });

  it("asks for a tile with the request's credentials, headers and fetch", async () => {
    const fetch = vi.fn(
      async () => new Response(new Blob(["x"], { type: "image/jpeg" })),
    );
    await loadImage("https://example.org/tile.jpg", {
      request: {
        fetch,
        credentials: "include",
        headers: { Authorization: "Bearer t" },
      },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://example.org/tile.jpg");
    expect(init).toMatchObject({
      mode: "cors",
      credentials: "include",
      headers: { Authorization: "Bearer t" },
    });
  });

  it("asks for a tile with the browser's cookies once a token granted access to it", async () => {
    const service = "https://example.org/image/page-1";
    const fetch = vi.fn(
      async () => new Response(new Blob(["x"], { type: "image/jpeg" })),
    );
    try {
      setAccess(service, { granted: true, credentials: true });
      await loadImage(`${service}/0,0,512,512/512,/0/default.jpg`, {
        request: { fetch },
      });
      const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
      expect(init).toMatchObject({ mode: "cors", credentials: "include" });
      // Granted with no token, a resource needs no cookies.
      setAccess(service, { granted: true, credentials: false });
      await loadImage(`${service}/full/max/0/default.jpg`, {
        request: { fetch },
      });
      const open = (fetch.mock.calls[1] as unknown as [string, RequestInit])[1];
      expect(open.credentials).toBe("same-origin");
    } finally {
      resetAccess();
    }
  });

  it("gives an image with no CORS header an empty alt, as its view has its name", async () => {
    const image = document.createElement("img");
    Object.defineProperty(image, "src", {
      set: () => queueMicrotask(() => image.onload?.(new Event("load"))),
    });
    const { Image } = globalThis;
    globalThis.Image = function () {
      return image;
    } as any;
    try {
      const loaded = await loadImage("https://no-cors.example.org/photo.jpg", {
        request: {
          fetch: async () => {
            throw new TypeError("Failed to fetch");
          },
        },
      });
      // The picture itself, on the page: with none, a screen reader reads its file's name.
      expect(loaded).toMatchObject({ kind: "element", source: image });
      expect(image).toHaveAttribute("alt", "");
    } finally {
      globalThis.Image = Image;
    }
  });

  it("lets a refused tile's body go, so the browser closes its request", async () => {
    // A restricted image's tiles answer 403 (Northwestern's do, 2026-11-06).
    const response = new Response("Forbidden", { status: 403 });
    const cancel = vi.spyOn(response.body!, "cancel");
    await expect(
      loadImage("https://example.org/tile.jpg", {
        request: { fetch: vi.fn(async () => response) },
      }),
    ).rejects.toMatchObject({ name: "ImageLoadError", status: 403 });
    expect(cancel).toHaveBeenCalled();
  });
});
