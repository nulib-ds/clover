import { describe, expect, it, vi } from "vitest";
import { Refused } from "./engine";
import {
  linkLocal,
  NotPublic,
  notOnTheWeb,
  notPublic,
  REDIRECTS_OFF_THE_WEB,
} from "./guard";
import {
  MOST_OVER_STDIO,
  MOST_WEB_BYTES,
  readWeb,
  WEB_WAIT,
  wholeFiles,
} from "./web";
import { type WebAnswer, webUri } from "./wire";

const ADDRESS = "https://iiif.example.org/works/abc/manifest.json";
const URI = webUri({ address: ADDRESS });

type Read = Awaited<ReturnType<typeof readWeb>>;

/** A read's answer: what the server says of it, and what it passes on, if anything. */
const partsOf = ({ contents }: Read) => {
  const [first, second, ...more] = contents as Array<{
    uri: string;
    mimeType?: string;
    text?: string;
    blob?: string;
  }>;
  expect(more).toEqual([]);
  expect(first.mimeType).toBe("application/json");
  return {
    answer: JSON.parse(first.text ?? "") as WebAnswer,
    uris: [first.uri, second?.uri].filter(Boolean),
    type: second?.mimeType,
    bytes: second?.blob ? Buffer.from(second.blob, "base64") : undefined,
  };
};

const answering = (body: BodyInit | null, init?: ResponseInit) =>
  vi.fn<typeof globalThis.fetch>(async () => new Response(body, init));

/** A text's bytes in UTF-8, as a body is given them. */
const utf8 = (text: string) => new Uint8Array(Buffer.from(text));

/** A text in UTF-16, after the byte order mark that says which way round. */
const utf16 = (order: "le" | "be", text: string) => {
  const units = Buffer.from(text, "utf16le");
  if (order === "be") units.swap16();
  return new Uint8Array([
    ...(order === "le" ? [0xff, 0xfe] : [0xfe, 0xff]),
    ...units,
  ]);
};

/** A UTF-8 byte order mark. */
const MARK = [0xef, 0xbb, 0xbf];

/** What a web page is typed, and an answer of one. */
const HTML = { "content-type": "text/html; charset=utf-8" };
const PAGE = "<!doctype html><title>Sign in</title>";

/**
 * An answer whose body comes in the parts given, and then, with `more`, part after part
 * of it until it is let go: how many parts were read, so it can be told it stopped.
 */
const inParts = (parts: number[][], more = false) => {
  let pulled = 0;
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () =>
      new Response(
        new ReadableStream<Uint8Array>({
          pull(controller) {
            const part = parts[pulled];
            pulled += 1;
            if (part) controller.enqueue(new Uint8Array(part));
            else if (more) controller.enqueue(new Uint8Array(400).fill(0x61));
            else controller.close();
          },
        }),
        { headers: HTML },
      ),
  );
  return { fetch, pulled: () => pulled };
};

describe("the web, read for the viewer app", () => {
  it("passes on what the web answered: its status, its type and its bytes", async () => {
    const bytes = Buffer.from([0, 1, 2, 253, 254, 255]);
    const fetch = answering(new Uint8Array(bytes), {
      status: 200,
      headers: { "content-type": "image/jpeg" },
    });
    const read = partsOf(await readWeb(URI, { fetch }));
    expect(read.answer).toEqual({ status: 200, bytes: 6 });
    expect(read.type).toBe("image/jpeg");
    expect(read.bytes).toEqual(bytes);
    // Each part is at the address that was read.
    expect(read.uris).toEqual([URI, URI]);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toBe(ADDRESS);
  });

  it("passes on an answer that is not a success as it came", async () => {
    const fetch = answering("Not found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
    const read = partsOf(await readWeb(URI, { fetch }));
    expect(read.answer).toEqual({ status: 404, bytes: 9 });
    expect(read.type).toBe("text/plain; charset=utf-8");
    expect(read.bytes?.toString()).toBe("Not found");
  });

  it("passes on an answer with nothing in it as a status alone", async () => {
    for (const fetch of [
      answering(null, { status: 204 }),
      answering("", { status: 200 }),
    ]) {
      const read = partsOf(await readWeb(URI, { fetch }));
      expect(read.answer.bytes).toBe(0);
      expect(read.bytes).toBeUndefined();
    }
  });

  it("gives bytes no type where the web gave none a header could hold", async () => {
    for (const type of [
      undefined,
      "",
      "jpeg",
      "image/jpeg, text/html",
      `image/${"x".repeat(200)}`,
      'text/html; a="é',
    ]) {
      const fetch = answering("x", {
        headers: type === undefined ? {} : { "content-type": type },
      });
      // A `Response` given text says it is text, unless told otherwise.
      if (type === undefined)
        fetch.mockImplementation(async () => {
          const response = new Response("x");
          response.headers.delete("content-type");
          return response;
        });
      expect(partsOf(await readWeb(URI, { fetch })).type, `${type}`).toBe(
        "application/octet-stream",
      );
    }
  });

  it("asks for the types the app's request asked for, and sends nothing else", async () => {
    const accept = "application/ld+json, application/json";
    const fetch = answering("{}");
    await readWeb(webUri({ address: ADDRESS, accept }), { fetch });
    await readWeb(URI, { fetch });
    const [asked, plain] = fetch.mock.calls.map(([, init]) => init);
    expect(new Headers(asked?.headers).get("accept")).toBe(accept);
    expect([...new Headers(asked?.headers).keys()]).toEqual(["accept"]);
    expect(plain?.headers).toBeUndefined();
    for (const init of [asked, plain]) {
      expect(init?.method).toBeUndefined();
      expect(init?.body).toBeUndefined();
      expect(init?.credentials).toBeUndefined();
    }
  });

  it("asks for a part of a file, and says which part of how much came", async () => {
    const bytes = Buffer.from(Array.from({ length: 100 }, (_, at) => at));
    const fetch = answering(new Uint8Array(bytes), {
      status: 206,
      headers: {
        "content-type": "video/mp4",
        "content-range": "bytes 100-199/1000",
      },
    });
    const uri = webUri({ address: ADDRESS, range: [100, 199] });
    const read = partsOf(await readWeb(uri, { fetch }));
    expect(read.answer).toEqual({
      status: 206,
      bytes: 100,
      from: 100,
      of: 1000,
    });
    expect(read.type).toBe("video/mp4");
    expect(read.bytes).toEqual(bytes);
    const sent = new Headers(fetch.mock.calls[0][1]?.headers);
    expect(sent.get("range")).toBe("bytes=100-199");
    expect([...sent.keys()]).toEqual(["range"]);

    // With the types the app asked for, too.
    await readWeb(
      webUri({ address: ADDRESS, accept: "video/*", range: [0, 9] }),
      {
        fetch,
      },
    );
    expect(
      Object.fromEntries(new Headers(fetch.mock.calls[1][1]?.headers)),
    ).toEqual({ accept: "video/*", range: "bytes=0-9" });
  });

  it("says where an answer came from, where a redirect led the read to another address", async () => {
    const moved = "https://cdn.example.org/works/abc/manifest.json";
    const from = (url: string) =>
      vi.fn<typeof globalThis.fetch>(async () =>
        Object.defineProperty(new Response("{}"), "url", { value: url }),
      );
    expect(partsOf(await readWeb(URI, { fetch: from(moved) })).answer).toEqual({
      status: 200,
      bytes: 2,
      at: moved,
    });
    // The address asked for is not said again, nor anything that is not one on the web.
    for (const url of [
      ADDRESS,
      "",
      "file:///etc/passwd",
      "https://user:secret@cdn.example.org/manifest.json",
      `https://cdn.example.org/${"a".repeat(2048)}`,
    ])
      expect(partsOf(await readWeb(URI, { fetch: from(url) })).answer).toEqual({
        status: 200,
        bytes: 2,
      });
  });

  it("says only what the web said of a part", async () => {
    const uri = webUri({ address: ADDRESS, range: [0, 9] });
    const part = (range: string | null, status = 206) =>
      answering(new Uint8Array(10), {
        status,
        headers: range === null ? {} : { "content-range": range },
      });
    // A file whose whole size its server does not say.
    expect(
      partsOf(await readWeb(uri, { fetch: part("bytes 0-9/*") })).answer,
    ).toEqual({ status: 206, bytes: 10, from: 0 });
    // Nothing a `Content-Range` does not hold as one is read as one.
    for (const range of [null, "", "bytes 0-9", "items 0-9/100", "bytes a-b/c"])
      expect(
        partsOf(await readWeb(uri, { fetch: part(range) })).answer,
        `${range}`,
      ).toEqual({ status: 206, bytes: 10 });
    // A server that takes no range answers with the whole file, and says no part.
    expect(
      partsOf(await readWeb(uri, { fetch: part("bytes 0-9/100", 200) })).answer,
    ).toEqual({ status: 200, bytes: 10 });
    // And no part is said of a read that asked for none.
    expect(
      partsOf(await readWeb(URI, { fetch: part("bytes 0-9/100") })).answer,
    ).toEqual({ status: 206, bytes: 10 });
  });

  it("reads no part larger than an answer, and no whole file that is", async () => {
    const fetch = answering(new Uint8Array(10));
    const long = webUri({ address: ADDRESS, range: [0, 1000] });
    expect(partsOf(await readWeb(long, { fetch, most: 1000 })).answer).toEqual({
      refused: "large",
    });
    expect(fetch).not.toHaveBeenCalled();
    const most = webUri({ address: ADDRESS, range: [0, 999] });
    expect(partsOf(await readWeb(most, { fetch, most: 1000 })).answer).toEqual({
      status: 200,
      bytes: 10,
    });
    // The whole file, from a server that takes no range, where it is too much.
    const whole = answering(new Uint8Array(2000));
    expect(
      partsOf(await readWeb(most, { fetch: whole, most: 1000 })).answer,
    ).toEqual({ refused: "large" });
  });

  it("refuses an address that is not one on the web, and asks for nothing", async () => {
    const fetch = answering("{}");
    for (const uri of [
      webUri({ address: "file:///etc/passwd" }),
      webUri({ address: "https://user:secret@example.org/a.json" }),
      "ui://clover-mcp/viewer",
      "clover-mcp://web/",
    ]) {
      const read = partsOf(await readWeb(uri, { fetch }));
      expect(read.answer, uri).toEqual({ refused: "address" });
      expect(read.bytes).toBeUndefined();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says an address is not on the public web, and never in the guard's words", async () => {
    const { origin } = new URL(ADDRESS);
    for (const message of [
      notPublic(origin),
      notOnTheWeb(origin),
      linkLocal(origin),
      REDIRECTS_OFF_THE_WEB,
    ]) {
      const fetch = vi.fn<typeof globalThis.fetch>(async () => {
        throw new NotPublic(message);
      });
      const read = await readWeb(URI, { fetch });
      expect(partsOf(read).answer).toEqual({ refused: "private" });
      // How to allow an origin is for whoever runs the server, not for a page.
      expect(JSON.stringify(read)).not.toContain("--allow-origin");
    }
  });

  it("says it could not reach an address, whatever the failure said", async () => {
    for (const error of [
      new TypeError("fetch failed"),
      new Refused("The resource redirected more than 5 times."),
      new Error("MARKED: getaddrinfo ENOTFOUND iiif.example.org"),
    ]) {
      const fetch = vi.fn<typeof globalThis.fetch>(async () => {
        throw error;
      });
      const read = await readWeb(URI, { fetch });
      expect(partsOf(read).answer).toEqual({ refused: "unreachable" });
      expect(JSON.stringify(read)).not.toContain("MARKED");
    }
  });

  it("refuses a web page, by its type and how it opens, and passes on nothing of it", async () => {
    const pages: Array<[string, BodyInit]> = [
      ["text/html", PAGE],
      ["Text/HTML; charset=UTF-8", "\r\n\t <html lang=en>"],
      [
        "application/xhtml+xml",
        '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"/>',
      ],
      ["text/html", new Uint8Array([...MARK, ...utf8(" <p>A page")])],
      ["text/html", utf16("le", "\n<html>")],
      ["text/html", utf16("be", "<html>")],
    ];
    for (const [type, body] of pages) {
      const fetch = answering(body, { headers: { "content-type": type } });
      const read = partsOf(await readWeb(URI, { fetch }));
      expect(read.answer).toEqual({ refused: "page" });
      expect(read.bytes).toBeUndefined();
    }
  });

  it("refuses a part of a page by its type alone, however the part opens", async () => {
    // From its second byte on, a page opens with no `<`: a part asked for, or one a
    // server answers with unasked, is judged by its type, and none of it is read.
    let pulled = 0;
    const part = (status: number) =>
      vi.fn<typeof globalThis.fetch>(
        async () =>
          new Response(
            new ReadableStream<Uint8Array>(
              {
                pull(controller) {
                  pulled += 1;
                  controller.enqueue(utf8(PAGE.slice(1)));
                  controller.close();
                },
              },
              { highWaterMark: 0 },
            ),
            {
              status,
              headers: {
                ...HTML,
                "content-range": `bytes 1-${PAGE.length - 1}/${PAGE.length}`,
              },
            },
          ),
      );
    const asked = webUri({ address: ADDRESS, range: [1, MOST_WEB_BYTES - 1] });
    for (const [uri, status] of [
      [asked, 206],
      [asked, 200],
      [URI, 206],
    ] as const) {
      const read = partsOf(await readWeb(uri, { fetch: part(status) }));
      expect(read.answer, `${status}`).toEqual({ refused: "page" });
      expect(read.bytes).toBeUndefined();
    }
    expect(pulled).toBe(0);

    // A part a server cannot give, answered as a page: its status alone.
    const unsatisfiable = answering(PAGE, { status: 416, headers: HTML });
    expect(
      partsOf(await readWeb(asked, { fetch: unsatisfiable })).answer,
    ).toEqual({ status: 416, bytes: 0 });
  });

  it("passes on JSON a server labels a page, and all else that does not open as one", async () => {
    const manifest =
      '{"id":"https://iiif.example.org/works/abc/manifest.json","type":"Manifest"}';
    const bodies = [
      utf8(manifest),
      utf8(` \n${manifest}`),
      new Uint8Array([...MARK, ...utf8(manifest)]),
      utf8("[1, 2]"),
      utf8('"<a string of JSON>"'),
      utf16("le", "{}"),
      utf8(" \n "),
    ];
    for (const body of bodies) {
      const fetch = answering(body, { headers: HTML });
      const read = partsOf(await readWeb(URI, { fetch }));
      expect(read.answer).toEqual({ status: 200, bytes: body.byteLength });
      expect(read.type).toBe(HTML["content-type"]);
      expect(read.bytes).toEqual(Buffer.from(body));
    }
    // Nothing at all is no page either: a status alone.
    const empty = partsOf(
      await readWeb(URI, { fetch: answering("", { headers: HTML }) }),
    );
    expect(empty.answer).toEqual({ status: 200, bytes: 0 });

    // What opens with `<` is a page only by a page's type: an SVG, XML or captions are not.
    for (const [type, body] of [
      ["image/svg+xml", '<svg xmlns="http://www.w3.org/2000/svg"/>'],
      ["application/xml", '<?xml version="1.0"?><list/>'],
      ["text/plain", "<b>A transcript</b>"],
    ]) {
      const fetch = answering(body, { headers: { "content-type": type } });
      const read = partsOf(await readWeb(URI, { fetch }));
      expect(read.answer).toEqual({ status: 200, bytes: body.length });
      expect(read.bytes?.toString()).toBe(body);
    }
  });

  it("passes on a failure that came as a page as its status alone", async () => {
    const fetch = answering("<html><h1>404 Not Found</h1></html>", {
      status: 404,
      headers: HTML,
    });
    const read = partsOf(await readWeb(URI, { fetch }));
    expect(read.answer).toEqual({ status: 404, bytes: 0 });
    expect(read.bytes).toBeUndefined();
    // And one that came as JSON, labeled a page, as it came.
    const json = answering('{"type":"ImageService3"}', {
      status: 401,
      headers: HTML,
    });
    const said = partsOf(await readWeb(URI, { fetch: json }));
    expect(said.answer).toEqual({ status: 401, bytes: 24 });
    expect(said.bytes?.toString()).toBe('{"type":"ImageService3"}');
  });

  it("passes on how long a site that asks to be asked less asks to be left, in seconds", async () => {
    // Too many requests, as a page, with seconds to wait: Wikimedia's way.
    const many = answering(PAGE, {
      status: 429,
      headers: { ...HTML, "retry-after": "3" },
    });
    expect(partsOf(await readWeb(URI, { fetch: many })).answer).toEqual({
      status: 429,
      bytes: 0,
      again: 3,
    });
    // Too busy, with a date: the seconds from now to then, never less than none.
    vi.useFakeTimers({ now: Date.parse("2026-12-18T19:00:00Z") });
    try {
      const busy = answering("Busy", {
        status: 503,
        headers: { "retry-after": "Fri, 18 Dec 2026 19:00:30 GMT" },
      });
      expect(partsOf(await readWeb(URI, { fetch: busy })).answer).toEqual({
        status: 503,
        bytes: 4,
        again: 30,
      });
      const past = answering(null, {
        status: 503,
        headers: { "retry-after": "Fri, 18 Dec 2026 18:00:00 GMT" },
      });
      expect(partsOf(await readWeb(URI, { fetch: past })).answer.again).toBe(0);
    } finally {
      vi.useRealTimers();
    }
    // No more than a day, and nothing where the site said nothing it means.
    const long = answering(null, {
      status: 429,
      headers: { "retry-after": "9999999" },
    });
    expect(partsOf(await readWeb(URI, { fetch: long })).answer.again).toBe(
      86_400,
    );
    for (const said of [undefined, "soon", "-5", "1.5"]) {
      const fetch = answering(null, {
        status: 429,
        headers: said === undefined ? {} : { "retry-after": said },
      });
      expect(partsOf(await readWeb(URI, { fetch })).answer).toEqual({
        status: 429,
        bytes: 0,
      });
    }
    // Only a site that asked to be asked less: a redirect's or a success's is not passed on.
    const fine = answering("{}", {
      status: 200,
      headers: { "content-type": "application/json", "retry-after": "3" },
    });
    expect(partsOf(await readWeb(URI, { fetch: fine })).answer).toEqual({
      status: 200,
      bytes: 2,
    });
  });

  it("tells a page by how it opens however its bytes come, and reads no more of it", async () => {
    // A byte order mark and white space in parts, then the page, which goes on.
    const page = inParts(
      [[0xef], [0xbb, 0xbf], [0x20, 0x0a], [0x3c, 0x21]],
      true,
    );
    expect(partsOf(await readWeb(URI, { fetch: page.fetch })).answer).toEqual({
      refused: "page",
    });
    expect(page.pulled()).toBeLessThan(8);

    // UTF-16, each character split across parts.
    const wide = inParts([[0xff], [0xfe, 0x20], [0x00, 0x3c], [0x00]], true);
    expect(partsOf(await readWeb(URI, { fetch: wide.fetch })).answer).toEqual({
      refused: "page",
    });
    expect(wide.pulled()).toBeLessThan(8);

    // JSON in parts is read to its end and passed on whole.
    const json = inParts([[0xef], [0xbb], [0xbf, 0x20], [0x7b], [0x7d]]);
    const read = partsOf(await readWeb(URI, { fetch: json.fetch }));
    expect(read.answer).toEqual({ status: 200, bytes: 6 });
    expect(read.bytes).toEqual(Buffer.from([...MARK, 0x20, 0x7b, 0x7d]));
  });

  it("refuses a page a redirect led to, as what is judged is the answer read", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Object.defineProperty(new Response(PAGE, { headers: HTML }), "url", {
        value: "https://login.example.org/sign-in",
      }),
    );
    expect(partsOf(await readWeb(URI, { fetch })).answer).toEqual({
      refused: "page",
    });
  });

  it("passes on no more than its most, by what the answer says or by what comes", async () => {
    expect(MOST_WEB_BYTES).toBe(16 * 1024 * 1024);
    const said = answering("x", { headers: { "content-length": "1000" } });
    expect(
      partsOf(await readWeb(URI, { fetch: said, most: 999 })).answer,
    ).toEqual({ refused: "large" });

    let sent = 0;
    let canceled = false;
    const streamed = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(controller) {
              sent += 1;
              controller.enqueue(new Uint8Array(400));
            },
            cancel() {
              canceled = true;
            },
          }),
        ),
    );
    const read = partsOf(await readWeb(URI, { fetch: streamed, most: 999 }));
    expect(read.answer).toEqual({ refused: "large" });
    expect(read.bytes).toBeUndefined();
    // It stopped reading as it passed the most, not at the answer's end.
    expect(sent).toBeLessThan(6);
    expect(canceled).toBe(false);

    const within = answering(new Uint8Array(999));
    expect(
      partsOf(await readWeb(URI, { fetch: within, most: 999 })).answer,
    ).toEqual({ status: 200, bytes: 999 });
  });

  it("waits only so long for an answer, and lets go of the request", async () => {
    expect(WEB_WAIT).toBe(30_000);
    let signal: AbortSignal | undefined;
    const fetch = vi.fn<typeof globalThis.fetch>(
      (_input, init) =>
        new Promise<Response>((_answered, failed) => {
          signal = init?.signal ?? undefined;
          signal?.addEventListener("abort", () => failed(signal?.reason));
        }),
    );
    const read = partsOf(await readWeb(URI, { fetch, wait: 20 }));
    expect(read.answer).toEqual({ refused: "slow" });
    expect(signal?.aborted).toBe(true);
  });

  it("waits only so long for an answer's body too", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async (_input, init) =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(new Uint8Array(10));
              init?.signal?.addEventListener("abort", () =>
                controller.error(init.signal?.reason),
              );
            },
          }),
        ),
    );
    expect(partsOf(await readWeb(URI, { fetch, wait: 20 })).answer).toEqual({
      refused: "slow",
    });
  });

  it("lets go when the app does, and answers no one", async () => {
    const asker = new AbortController();
    let signal: AbortSignal | undefined;
    const fetch = vi.fn<typeof globalThis.fetch>(
      (_input, init) =>
        new Promise<Response>((_answered, failed) => {
          signal = init?.signal ?? undefined;
          signal?.addEventListener("abort", () => failed(signal?.reason));
        }),
    );
    const reading = readWeb(URI, { fetch, signal: asker.signal });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    asker.abort();
    await expect(reading).rejects.toThrow();
    expect(signal?.aborted).toBe(true);

    // One that had let go before it asked is not read for at all.
    const before = answering("{}");
    await expect(
      readWeb(URI, { fetch: before, signal: asker.signal }),
    ).rejects.toThrow();
    expect(before).not.toHaveBeenCalled();
  });

  it("lets go of an answer once it has what it passes on", async () => {
    let signal: AbortSignal | undefined;
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      signal = init?.signal ?? undefined;
      return new Response("{}");
    });
    await readWeb(URI, { fetch });
    // Nothing of the request is left to hold the server open.
    expect(signal?.aborted).toBe(true);
  });
});

/** A site that gives a file only whole, to a server whose answers each hold less of it. */
describe("a file that comes only whole, where an answer holds less", () => {
  const PDF = "https://archive.example.org/pdf/a-long-report";
  const FILE = Uint8Array.from({ length: 2500 }, (_, at) => at % 251);
  const whole = (init: ResponseInit = {}, file = FILE) =>
    answering(file, {
      headers: { "content-type": "application/pdf" },
      ...init,
    });
  const at = (from: number, last: number, address = PDF, accept?: string) =>
    webUri({ address, accept, range: [from, last] });

  it("is passed on a part at a time, and its site is asked for it once", async () => {
    const fetch = whole();
    const wholes = wholeFiles(1000);
    const bytes: number[] = [];
    for (const from of [0, 900, 1800]) {
      const uri = at(from, from + 899);
      const read = partsOf(await readWeb(uri, { fetch, wholes }));
      expect(read.answer).toEqual({
        status: 206,
        bytes: Math.min(900, 2500 - from),
        from,
        of: 2500,
      });
      expect(read.uris).toEqual([uri, uri]);
      expect(read.type).toBe("application/pdf");
      bytes.push(...read.bytes!);
    }
    expect(Uint8Array.from(bytes)).toEqual(FILE);
    // Past its end there is nothing, as a site that gives parts says.
    const past = await readWeb(at(2500, 3399), { fetch, wholes });
    expect(partsOf(past).answer).toEqual({ status: 416, bytes: 0 });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("says of each part where a redirect led", async () => {
    const moved = "https://files.example.org/a-long-report.pdf";
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Object.defineProperty(new Response(FILE), "url", { value: moved }),
    );
    const wholes = wholeFiles(1000);
    for (const from of [0, 900])
      expect(
        partsOf(await readWeb(at(from, from + 899), { fetch, wholes })).answer,
      ).toMatchObject({ from, of: 2500, at: moved });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("is passed on whole where one answer holds it, or no less is said to be held", async () => {
    const small = whole({}, FILE.slice(0, 1000));
    const wholes = wholeFiles(1000);
    for (const from of [0, 500])
      expect(
        partsOf(await readWeb(at(from, from + 499), { fetch: small, wholes }))
          .answer,
      ).toEqual({ status: 200, bytes: 1000 });
    // Nothing of it was kept: its site was asked again.
    expect(small).toHaveBeenCalledTimes(2);
    expect(
      partsOf(await readWeb(at(0, 499), { fetch: whole() })).answer,
    ).toEqual({ status: 200, bytes: 2500 });
  });

  it("is refused where it is more than is read, and so is a part an answer cannot hold", async () => {
    const wholes = wholeFiles(1000);
    const fetch = whole();
    expect(
      partsOf(await readWeb(at(0, 899), { fetch, wholes, most: 2000 })).answer,
    ).toEqual({ refused: "large" });
    expect(fetch).toHaveBeenCalledOnce();
    // Asked for, and nothing is read; or given to a request for less.
    expect(
      partsOf(await readWeb(at(0, 1000), { fetch, wholes })).answer,
    ).toEqual({ refused: "large" });
    expect(fetch).toHaveBeenCalledOnce();
    const more = whole({ status: 206 });
    expect(
      partsOf(await readWeb(at(0, 899), { fetch: more, wholes })).answer,
    ).toEqual({ refused: "large" });
  });

  it("is kept a minute from the last part asked of it, and eight are at once", async () => {
    vi.useFakeTimers();
    try {
      const fetch = whole();
      const wholes = wholeFiles(1000);
      const reads = (address?: string, accept?: string) =>
        readWeb(at(0, 899, address, accept), { fetch, wholes });
      await reads();
      for (const wait of [59_000, 59_000]) {
        await vi.advanceTimersByTimeAsync(wait);
        await reads();
      }
      expect(fetch).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(60_000);
      await reads();
      expect(fetch).toHaveBeenCalledTimes(2);
      // Another type of what is there is another file.
      await reads(PDF, "text/plain");
      expect(fetch).toHaveBeenCalledTimes(3);
      // The one asked for longest ago makes room.
      for (let each = 1; each <= 7; each += 1) await reads(`${PDF}/${each}`);
      expect(fetch).toHaveBeenCalledTimes(10);
      await reads(PDF, "text/plain");
      expect(fetch).toHaveBeenCalledTimes(10);
      await reads();
      expect(fetch).toHaveBeenCalledTimes(11);
    } finally {
      vi.useRealTimers();
    }
  });

  it("is refused whole where an answer holds less, so that it is asked for in parts", async () => {
    // A photograph as it was scanned, or a model: Clover asks for all of it at once.
    const fetch = whole({ headers: { "content-type": "image/jpeg" } });
    const wholes = wholeFiles(1000);
    const uri = webUri({ address: "https://archive.example.org/scan.jpg" });
    expect(partsOf(await readWeb(uri, { fetch, wholes })).answer).toEqual({
      refused: "large",
    });
    // One an answer holds is passed on, and so is any where none is said to hold less.
    const small = whole({}, FILE.slice(0, 1000));
    expect(
      partsOf(await readWeb(uri, { fetch: small, wholes })).answer,
    ).toEqual({ status: 200, bytes: 1000 });
    expect(partsOf(await readWeb(uri, { fetch })).answer).toEqual({
      status: 200,
      bytes: 2500,
    });
  });

  it("holds, over stdio, what a message of the client's most does, as base64", () => {
    expect((MOST_OVER_STDIO * 4) / 3).toBeLessThan(10 * 1024 * 1024 - 500_000);
  });
});
