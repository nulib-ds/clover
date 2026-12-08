import { renderHook, waitFor } from "@testing-library/react";

import type { ThumbnailSource } from "../core/thumbnail";
import { useEntryThumbnail } from "./EntryThumbnail";

const resolved = vi.hoisted(() => vi.fn());
vi.mock("../core/thumbnail", () => ({ resolveThumbnail: resolved }));

const service = (name: string): ThumbnailSource => ({
  service: `https://example.org/iiif/${name}`,
});

beforeEach(() => {
  resolved.mockReset();
  resolved.mockImplementation(
    async (source: ThumbnailSource, size: number) =>
      `${source.service}/full/${size},/0/default.jpg`,
  );
});

describe("useEntryThumbnail", () => {
  it("gives an image of its own at once, with nothing to read", () => {
    const { result } = renderHook(() =>
      useEntryThumbnail({ src: "https://example.org/a.jpg" }, 200),
    );
    expect(result.current).toBe("https://example.org/a.jpg");
    expect(resolved).not.toHaveBeenCalled();
  });

  it("makes a service's from its info.json, at the size asked for", async () => {
    const { result } = renderHook(() => useEntryThumbnail(service("a"), 336));
    await waitFor(() =>
      expect(result.current).toBe(
        "https://example.org/iiif/a/full/336,/0/default.jpg",
      ),
    );
    expect(resolved).toHaveBeenCalledTimes(1);
  });

  it("holds the last picture while the next is made, or lets it go at once", async () => {
    const waiting: ((url: string) => void)[] = [];
    const held = renderHook(
      ({ source }) => useEntryThumbnail(source, 200, undefined, "canvas-1"),
      { initialProps: { source: service("a") } },
    );
    const freed = renderHook(({ source }) => useEntryThumbnail(source, 200), {
      initialProps: { source: service("a") },
    });
    await waitFor(() => expect(held.result.current).toMatch(/\/a\//));
    await waitFor(() => expect(freed.result.current).toMatch(/\/a\//));
    resolved.mockImplementation(
      () => new Promise<string>((resolve) => waiting.push(resolve)),
    );
    held.rerender({ source: service("b") });
    freed.rerender({ source: service("b") });
    // A player's artwork stays until the next arrives; an entry's goes with its words.
    expect(held.result.current).toMatch(/\/a\//);
    expect(freed.result.current).toBeUndefined();
    waiting.forEach((finish) =>
      finish("https://example.org/iiif/b/full/200,/0/default.jpg"),
    );
    await waitFor(() => expect(held.result.current).toMatch(/\/b\//));
  });

  it("holds only for the same key: another recording's artwork goes at once", async () => {
    const waiting: ((url: string) => void)[] = [];
    const player = renderHook(
      ({ source, canvas }) => useEntryThumbnail(source, 200, undefined, canvas),
      { initialProps: { source: service("a"), canvas: "canvas-1" } },
    );
    await waitFor(() => expect(player.result.current).toMatch(/\/a\//));
    resolved.mockImplementation(
      () => new Promise<string>((resolve) => waiting.push(resolve)),
    );
    player.rerender({ source: service("b"), canvas: "canvas-2" });
    expect(player.result.current).toBeUndefined();
    waiting.forEach((finish) =>
      finish("https://example.org/iiif/b/full/200,/0/default.jpg"),
    );
    await waitFor(() => expect(player.result.current).toMatch(/\/b\//));
  });
});
