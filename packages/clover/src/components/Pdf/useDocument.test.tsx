import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakePdf } from "./testing/pdf";
import { useDocument } from "./useDocument";

const engine = vi.hoisted(() => ({ openPdf: vi.fn() }));
vi.mock("./engine", () => engine);

type Asked = {
  url: string;
  signal: AbortSignal;
  onUnread(picture: object): void;
  onLost(): void;
};
const asked = () => engine.openPdf.mock.calls.map(([asked]) => asked as Asked);

const A = "https://example.org/a.pdf";
const B = "https://example.org/b.pdf";
const LETTER = [600, 800] as const;

beforeEach(() => {
  engine.openPdf.mockReset();
  engine.openPdf.mockImplementation(async () => fakePdf([LETTER, LETTER]).doc);
});

const mount = (url: string | undefined, isWanted = true, request?: object) =>
  renderHook(
    ({ url, isWanted, request }) => useDocument(url, request, isWanted),
    { initialProps: { url, isWanted, request } },
  );

describe("useDocument", () => {
  it("opens the PDF once it is wanted, and gives its pages", async () => {
    const { result, rerender } = mount(A, false);
    expect(engine.openPdf).not.toHaveBeenCalled();
    expect(result.current).toEqual({});
    rerender({ url: A, isWanted: true, request: undefined });
    await waitFor(() => expect(result.current.column?.count).toBe(2));
    expect(asked().map(({ url }) => url)).toEqual([A]);
  });

  it("keeps it open as a placeholder covers it again", async () => {
    const { result, rerender } = mount(A);
    await waitFor(() => expect(result.current.doc).toBeDefined());
    const { doc } = result.current;
    rerender({ url: A, isWanted: false, request: undefined });
    expect(result.current.doc).toBe(doc);
    rerender({ url: A, isWanted: true, request: undefined });
    expect(result.current.doc).toBe(doc);
    expect(asked()).toHaveLength(1);
    expect(asked()[0].signal.aborted).toBe(false);
  });

  it("puts it away at once for another, and closes it", async () => {
    const { result, rerender, unmount } = mount(A);
    await waitFor(() => expect(result.current.doc).toBeDefined());
    const { doc } = result.current;
    rerender({ url: B, isWanted: true, request: undefined });
    expect(result.current.doc).toBeUndefined();
    expect(asked()[0].signal.aborted).toBe(true);
    await waitFor(() => expect(result.current.doc).toBeDefined());
    expect(result.current.doc).not.toBe(doc);
    unmount();
    expect(asked()[1].signal.aborted).toBe(true);
  });

  it("waits to be wanted again where it was left, covered by its placeholder", async () => {
    const { result, rerender } = mount(A);
    await waitFor(() => expect(result.current.doc).toBeDefined());
    rerender({ url: A, isWanted: false, request: undefined });
    rerender({ url: B, isWanted: false, request: undefined });
    rerender({ url: A, isWanted: false, request: undefined });
    expect(result.current).toEqual({});
    expect(asked().map(({ url }) => url)).toEqual([A]);
    rerender({ url: A, isWanted: true, request: undefined });
    await waitFor(() => expect(result.current.doc).toBeDefined());
    expect(asked().map(({ url }) => url)).toEqual([A, A]);
  });

  it("asks again where the request is another, and not for one that is the same", async () => {
    const { result, rerender } = mount(A, true, { headers: { a: "1" } });
    await waitFor(() => expect(result.current.doc).toBeDefined());
    rerender({ url: A, isWanted: true, request: { headers: { a: "1" } } });
    expect(asked()).toHaveLength(1);
    rerender({ url: A, isWanted: true, request: { headers: { a: "2" } } });
    await waitFor(() => expect(result.current.doc).toBeDefined());
    expect(asked()).toHaveLength(2);
  });

  it("says that it can't be read, and says so of no other", async () => {
    engine.openPdf.mockRejectedValueOnce(new Error("No"));
    const { result, rerender } = mount(A);
    await waitFor(() => expect(result.current.failed).toBe(true));
    rerender({ url: B, isWanted: true, request: undefined });
    expect(result.current.failed).toBeUndefined();
    await waitFor(() => expect(result.current.doc).toBeDefined());
    expect(result.current.failed).toBeUndefined();
  });

  it("opens still where it was lost for a while, once its file comes", async () => {
    let come: (doc: unknown) => void;
    engine.openPdf.mockReturnValueOnce(new Promise((open) => (come = open)));
    const { result } = mount(A);
    act(() => asked()[0].onLost());
    expect(result.current.failed).toBe(true);
    const pdf = fakePdf([LETTER]);
    await act(async () => come!(pdf.doc));
    expect(result.current).toMatchObject({ doc: pdf.doc, failed: undefined });
    // What is lost now is its pages' to say.
    const { column } = result.current;
    const lost = vi.spyOn(column!, "lost");
    act(() => asked()[0].onLost());
    expect(lost).toHaveBeenCalled();
    expect(result.current.failed).toBeUndefined();
  });

  it("gives its pages' labels and its language, where it has a tag for one", async () => {
    const of = async (language?: string) => {
      engine.openPdf.mockResolvedValueOnce(
        fakePdf([LETTER, LETTER], { labels: ["iii", "1"], language }).doc,
      );
      const { result, unmount } = mount(A);
      await waitFor(() => expect(result.current.labels).toEqual(["iii", "1"]));
      // Let what else it asks of itself come.
      await act(async () => {});
      const { language: is } = result.current;
      unmount();
      return is;
    };
    expect(await of("en-US")).toBe("en-US");
    expect(await of("zh-Hant-TW")).toBe("zh-Hant-TW");
    expect(await of("English (US)")).toBeUndefined();
    expect(await of("")).toBeUndefined();
    expect(await of()).toBeUndefined();
  });

  it("hands its pages each picture that couldn't be read", async () => {
    const { result } = mount(A);
    await waitFor(() => expect(result.current.column).toBeDefined());
    act(() => asked()[0].onUnread({ pageIndex: 1, width: 3, height: 4 }));
    expect(result.current.column!.page(1).unread).toEqual({
      width: 3,
      height: 4,
    });
  });

  it("opens nothing where there is no address", () => {
    expect(mount(undefined).result.current).toEqual({});
    expect(engine.openPdf).not.toHaveBeenCalled();
  });
});
