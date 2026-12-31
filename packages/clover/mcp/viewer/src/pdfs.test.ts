// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { pdfFile } from "../../../src/components/Pdf/file";
import { MOST_PDF, PDF_BLOCK, pdfsThroughServer } from "./pdfs";
import {
  type Asks,
  NotPassed,
  type Passed,
  SERVER_DID_NOT_READ,
  webOrServer,
} from "./through-server";

const ADDRESS = "https://archive.example.org/download/report.pdf";
const ACCEPT = "application/pdf, */*;q=0.1";
const FILE = Uint8Array.from({ length: 1000 }, (_, at) => at % 251);
const BLOCK = 300;

const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/** What the app's server passes on of the file, as its own server gives parts of it. */
const part = (from: number, last: number): Passed => {
  const bytes = FILE.slice(from, last + 1);
  return {
    status: 206,
    type: "application/pdf",
    blob: base64(bytes),
    from,
    of: FILE.length,
  };
};
const whole: Passed = {
  status: 200,
  type: "application/pdf",
  blob: base64(FILE),
};
const serving = () =>
  vi.fn<Asks>(async (_address, init) =>
    init?.range ? part(...init.range) : whole,
  );

/** The parts asked of the app's server, in turn. */
const askedOf = (asks: ReturnType<typeof serving>) =>
  asks.mock.calls.map(([, init]) => init?.range);

const reading = (asks: Asks, most?: number) =>
  pdfsThroughServer(asks, { block: BLOCK, ...(most && { most }) });
const init = (range: string | null = null, signal: AbortSignal | null = null) =>
  ({ accept: ACCEPT, range, signal }) as const;
const bytesOf = async (response: Response) =>
  new Uint8Array(await response.arrayBuffer());

describe("a PDF, read through the app's server a part at a time", () => {
  it("is given whole as its blocks come, each asked for once it is wanted", async () => {
    const asks = serving();
    const response = await reading(asks)(ADDRESS, init());
    expect(response.status).toBe(200);
    // As a web server says that it gives parts, and how large the file is.
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("content-length")).toBe("1000");
    expect(response.headers.has("content-range")).toBe(false);
    // How large it is came with its first block, and no more is asked for ahead of need.
    expect(askedOf(asks)).toEqual([[0, 299]]);
    expect(asks).toHaveBeenLastCalledWith(ADDRESS, {
      accept: ACCEPT,
      range: [0, 299],
      signal: null,
      most: MOST_PDF,
    });
    expect(await bytesOf(response)).toEqual(FILE);
    expect(askedOf(asks)).toEqual([
      [0, 299],
      [300, 599],
      [600, 899],
      [900, 1199],
    ]);
  });

  it("is given in part before the rest has come, and no block is read twice", async () => {
    const asks = serving();
    const read = reading(asks);
    const file = await read(ADDRESS, init());
    // In one block, then across two, as a page needs it.
    const one = await read(ADDRESS, init("bytes=640-699"));
    expect(one.status).toBe(206);
    expect(one.headers.get("content-range")).toBe("bytes 640-699/1000");
    expect(one.headers.get("content-length")).toBe("60");
    expect(await bytesOf(one)).toEqual(FILE.slice(640, 700));
    const two = await read(ADDRESS, init("bytes=850-949"));
    expect(await bytesOf(two)).toEqual(FILE.slice(850, 950));
    expect(askedOf(asks)).toEqual([
      [0, 299],
      [600, 899],
      [900, 1199],
    ]);
    // The whole then takes what they brought, and asks for what is left.
    expect(await bytesOf(file)).toEqual(FILE);
    expect(askedOf(asks).slice(3)).toEqual([[300, 599]]);
  });

  it("goes on from where it broke off, and gives a first byte alone", async () => {
    const asks = serving();
    const read = reading(asks);
    const rest = await read(ADDRESS, init("bytes=350-"));
    expect(rest.status).toBe(206);
    expect(rest.headers.get("content-range")).toBe("bytes 350-999/1000");
    expect(askedOf(asks)).toEqual([[300, 599]]);
    const first = await read(ADDRESS, init("bytes=0-0"));
    expect(first.headers.get("content-range")).toBe("bytes 0-0/1000");
    expect(await bytesOf(first)).toEqual(FILE.slice(0, 1));
    expect(await bytesOf(rest)).toEqual(FILE.slice(350));
  });

  it("gives PDF.js nothing in a larger buffer, which it takes whole", async () => {
    const response = await reading(serving())(ADDRESS, init("bytes=350-"));
    const reader = response.body!.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      expect(value.buffer.byteLength).toBe(value.length);
    }
  });

  it("asks for a part alone of a file the page was reading from the web itself", async () => {
    const asks = serving();
    const response = await reading(asks)(ADDRESS, init("bytes=640-699"));
    expect(askedOf(asks)).toEqual([[640, 699]]);
    expect(response.headers.get("content-range")).toBe("bytes 640-699/1000");
    expect(await bytesOf(response)).toEqual(FILE.slice(640, 700));
  });

  it("is given in one answer where its server gives no parts of it", async () => {
    // All of it came to the first block's asking.
    const plain = vi.fn<Asks>(async () => whole);
    const all = await reading(plain)(ADDRESS, init());
    expect(all.status).toBe(200);
    expect(all.headers.has("accept-ranges")).toBe(false);
    expect(await bytesOf(all)).toEqual(FILE);
    expect(plain).toHaveBeenCalledOnce();
  });

  it("is read on to its end where its server does not say how large it is", async () => {
    /** A file so long, of which a part past the end is answered as the web does. */
    const unsaid = (length: number) =>
      vi.fn<Asks>(async (_address, asked) => {
        const [from, last] = asked!.range!;
        return from < length
          ? {
              ...part(from, Math.min(last, length - 1)),
              of: undefined,
            }
          : { status: 416, type: "", blob: "" };
      });
    // It ends where nothing comes: less than was asked for may be all a server gives at once.
    for (const [length, blocks] of [
      [1000, 5],
      [900, 4],
      [200, 2],
    ]) {
      const asks = unsaid(length);
      const response = await reading(asks)(ADDRESS, init());
      expect(response.status).toBe(200);
      // So Clover asks for no part of it sooner, nor says how much is left.
      expect([...response.headers.keys()]).toEqual([]);
      expect(await bytesOf(response)).toEqual(FILE.slice(0, length));
      expect(askedOf(asks), `${length}`).toHaveLength(blocks);
      expect(askedOf(asks).at(-1)?.[0]).toBe(length);
      expect(askedOf(asks)).not.toContain(undefined);
    }
    // One that never ends is let go of at the most that is read.
    const endless: Asks = async (_address, asked) => ({
      ...part(0, 299),
      from: asked!.range![0],
      of: undefined,
    });
    const response = await reading(endless, 900)(ADDRESS, init());
    await expect(response.arrayBuffer()).rejects.toThrow(SERVER_DID_NOT_READ);
  });

  it("is asked for on from where a part ended that its server gave less of", async () => {
    /** Its server gives 200 bytes at once at the most, and says how large the file is or not. */
    const sparing = (of?: number) =>
      vi.fn<Asks>(async (_address, asked) => {
        const [from, last] = asked!.range!;
        return from < FILE.length
          ? { ...part(from, Math.min(last, from + 199)), of }
          : { status: 416, type: "", blob: "" };
      });
    for (const of of [FILE.length, undefined]) {
      const asks = sparing(of);
      const read = reading(asks);
      const response = await read(ADDRESS, init());
      expect(askedOf(asks), "its first block").toEqual([
        [0, 299],
        [200, 299],
      ]);
      expect(await bytesOf(response), `of ${of}`).toEqual(FILE);
      expect(askedOf(asks).slice(2)).toEqual([
        [300, 599],
        [500, 599],
        [600, 899],
        [800, 899],
        [900, 1199],
        // Past its end only where its server has not said where that is.
        ...(of ? [] : [[1000, 1199]]),
      ]);
    }
    // A page of it needed sooner, too.
    const asks = sparing(FILE.length);
    const read = reading(asks);
    await read(ADDRESS, init());
    const sooner = await read(ADDRESS, init("bytes=820-879"));
    expect(await bytesOf(sooner)).toEqual(FILE.slice(820, 880));
  });

  it("is what the web said of it, where that is an error", async () => {
    const asks = vi.fn<Asks>(async () => ({ status: 404, type: "", blob: "" }));
    const response = await reading(asks)(ADDRESS, init());
    expect(response.status).toBe(404);
    expect(asks).toHaveBeenCalledOnce();
  });

  it("is never put together from what is not the part asked for", async () => {
    for (const wrong of [
      { from: 1 },
      { blob: base64(FILE.slice(0, 301)) },
      // Nothing at all of a file that has more, which is not asked for without end.
      { blob: "" },
    ]) {
      const asks: Asks = async () => ({ ...part(0, 299), ...wrong });
      await expect(
        reading(asks)(ADDRESS, init()),
        JSON.stringify(wrong),
      ).rejects.toThrow(SERVER_DID_NOT_READ);
    }
    // One further on, of a file that has changed since: what has come is all that does.
    const changed: Asks = async (_address, asked) => ({
      ...part(...asked!.range!),
      ...(asked!.range![0] > 0 && { of: 2000 }),
    });
    const response = await reading(changed)(ADDRESS, init());
    await expect(response.arrayBuffer()).rejects.toThrow(SERVER_DID_NOT_READ);
  });

  it("is let go of as Clover lets go, and forgotten", async () => {
    const asks = serving();
    const read = reading(asks);
    const asker = new AbortController();
    await read(ADDRESS, init(null, asker.signal));
    expect(asks.mock.calls[0][1]?.signal).toBe(asker.signal);
    asker.abort();
    // Nothing of it is kept: a part is asked for alone, as of a file never opened.
    await read(ADDRESS, init("bytes=640-699"));
    expect(askedOf(asks).at(-1)).toEqual([640, 699]);
  });

  it("is asked for well within what one answer of the server's holds", () => {
    // As base64, in an answer of AWS Lambda's, 6 MB at the most.
    expect((PDF_BLOCK * 4) / 3).toBeLessThan(6_000_000 / 2);
    expect(PDF_BLOCK).toBeLessThan(MOST_PDF);
  });
});

/** Clover's own reader of a PDF's file, given the app's `fetch`, on a page let read none. */
describe("a PDF, as Clover asks for it", () => {
  const opened = async (
    asks: Asks,
    web: typeof fetch = () => Promise.reject(new TypeError("Failed to fetch")),
  ) => {
    const { fetch } = webOrServer(web, asks, () => true, reading(asks));
    const closing = new AbortController();
    const file = pdfFile({
      url: ADDRESS,
      request: { fetch },
      signal: closing.signal,
      onLost: vi.fn(),
    });
    const { cloverFetch } = file.url as unknown as {
      cloverFetch(
        headers: Pick<Headers, "get">,
        controller: AbortController,
      ): Promise<Response>;
    };
    const read = async (range?: string) => {
      const answer = await cloverFetch(
        // jsdom's `Headers` keeps no `Range`.
        { get: () => range ?? null },
        new AbortController(),
      );
      const reader = answer.body!.getReader();
      return {
        answer,
        rest: async () => {
          const bytes: number[] = [];
          for (;;) {
            const { value, done } = await reader.read();
            if (done) return Uint8Array.from(bytes);
            bytes.push(...value);
          }
        },
      };
    };
    return { file, read, close: () => closing.abort() };
  };

  it("comes whole, and in part sooner, from the server alone", async () => {
    const asks = serving();
    const { read, close } = await opened(asks);
    const all = await read();
    expect(all.answer.status).toBe(200);
    expect(all.answer.headers.get("Accept-Ranges")).toBe("bytes");
    // The last of it first, as PDF.js reads where each page is.
    const end = await read("bytes=900-999");
    expect(await end.rest()).toEqual(FILE.slice(900));
    expect(await all.rest()).toEqual(FILE);
    expect(askedOf(asks)).toEqual([
      [0, 299],
      [900, 1199],
      [300, 599],
      [600, 899],
    ]);
    close();
  });

  describe("in a host that lets the page reach the PDF's own site", () => {
    afterEach(() => vi.useRealTimers());

    it("is asked for again where the server could not read it for now, though the site lets no page", async () => {
      vi.useFakeTimers();
      const asks = serving();
      for (const why of ["unreachable", "slow", "unreachable"] as const)
        asks.mockRejectedValueOnce(new NotPassed(why));
      // It answers a request that asks why the page was not let read the file.
      const site = vi.fn<typeof fetch>(async (_address, asked) => {
        if (asked?.mode === "no-cors") return new Response();
        throw new TypeError("Failed to fetch");
      });
      const { file, read, close } = await opened(asks, site);
      const coming = read();
      coming.catch(() => {});
      await vi.advanceTimersByTimeAsync(15_000);
      const all = await coming;
      expect(await all.rest()).toEqual(FILE);
      expect(file.refusal()).toBeUndefined();
      close();
    });

    it("goes on through the server as the web breaks off, wherever a redirect had led", async () => {
      vi.useFakeTimers();
      const LED = "https://files7.example.net/report.pdf";
      const asks = serving();
      const breaking = new ReadableStream({
        start: (stream) => stream.enqueue(FILE.slice(0, 350)),
        pull: (stream) => stream.error(new TypeError("network error")),
      });
      const site = vi
        .fn<typeof fetch>(() =>
          Promise.reject(new TypeError("Failed to fetch")),
        )
        .mockResolvedValueOnce(
          Object.defineProperty(
            new Response(breaking, {
              headers: { "accept-ranges": "bytes", "content-length": "1000" },
            }),
            "url",
            { value: LED },
          ),
        );
      const { read, close } = await opened(asks, site);
      const all = await read();
      const rest = all.rest();
      rest.catch(() => {});
      await vi.advanceTimersByTimeAsync(15_000);
      expect(await rest).toEqual(FILE);
      expect(askedOf(asks)).toEqual([
        [300, 599],
        [600, 899],
        [900, 1199],
      ]);
      close();
    });
  });

  it("is refused at once where the server never reads it, and not asked for again", async () => {
    const asks = vi.fn<Asks>(() => Promise.reject(new NotPassed("large")));
    const { file, read, close } = await opened(asks);
    await expect(read()).rejects.toMatchObject({ status: 403 });
    expect(file.refusal()).toMatchObject({ status: 403 });
    expect(asks).toHaveBeenCalledOnce();
    close();
  });
});
