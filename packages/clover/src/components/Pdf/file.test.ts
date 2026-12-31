/*
 * A PDF's file, asked for as PDF.js asks for it, from a server that is a function here. What
 * PDF.js makes of it is held in browsers (`e2e/specs/pdf-engine.spec.ts`).
 */
import type { CloverRequest } from "../../core/request";
import { pdfFile } from "./file";

const URL_ = "https://example.org/report.pdf";
const FILE = Uint8Array.from({ length: 1000 }, (_, at) => at % 251);
const RANGED = { "Accept-Ranges": "bytes" };

type Asked = { range?: string; mode?: string; signal: AbortSignal };
type Give = (asked: Asked) => Response | Promise<Response>;

/** The file from `at` to `end`, in two pieces, or cut off once `most` of it has come. */
function bytes(at: number, end = FILE.length, most = Infinity) {
  const pieces = [at, Math.floor((at + end) / 2), end];
  return new ReadableStream({
    pull(stream) {
      const from = pieces.shift()!;
      if (from - at >= most) return stream.error(new TypeError("cut off"));
      if (from === end) return stream.close();
      stream.enqueue(FILE.slice(from, pieces[0]));
    },
  });
}
/** What a good server answers. */
const good: Give = ({ range }) => {
  const [, from, to] = /(\d+)-(\d*)/.exec(range ?? "") ?? [];
  return range
    ? new Response(bytes(Number(from), to ? Number(to) + 1 : undefined), {
        status: 206,
      })
    : new Response(bytes(0), { headers: RANGED });
};
const down: Give = () => Promise.reject(new TypeError("Failed to fetch"));
const never: Give = ({ signal }) =>
  new Promise((_, reject) =>
    signal.addEventListener("abort", () => reject(signal.reason)),
  );
const answers =
  (status: number): Give =>
  () =>
    new Response("no", { status });
/** An answer from another address than was asked, as after a redirect. */
const from = (url: string, give: Give) => async (asked: Asked) =>
  Object.defineProperty(await give(asked), "url", { value: url });

let asked: Asked[];
let give: Give;
let closing: AbortController;
let onLost: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  give = good;
  closing = new AbortController();
  onLost = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_: string, { headers, mode, signal }: any) => {
      const now = { range: headers.Range, mode, signal };
      asked.push(now);
      return give(now);
    }),
  );
});
afterEach(() => {
  closing.abort();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const made = (request?: CloverRequest) =>
  pdfFile({ url: URL_, request, signal: closing.signal, onLost });

/** Asks as PDF.js does, for the file or a part of it, and reads what comes. */
function read(
  file: ReturnType<typeof made>,
  range?: string,
  stop = new AbortController(),
) {
  const read = { bytes: [] as number[], done: false, error: undefined as any };
  const go = async () => {
    // jsdom's `Headers` keeps no `Range`.
    const headers = { get: () => range && `bytes=${range}` };
    const answer = await (file.url as any).cloverFetch(headers, stop);
    const reader = answer.body.getReader();
    const pull = async () => {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        // PDF.js takes the buffer, not the view of it.
        read.bytes.push(...new Uint8Array(value.buffer));
      }
    };
    // It asks for the next pieces before the last has come.
    await Promise.all([pull(), pull(), pull()]);
    read.done = true;
  };
  go().catch((error) => {
    read.error = error;
  });
  return read;
}
const pass = (time = 0) => vi.advanceTimersByTimeAsync(time);
const ranges = () => asked.map(({ range }) => range);
/** A file whose whole has been given up on, so that a part of it is all there is. */
async function partsOnly() {
  const file = made();
  give = () => new Response(bytes(0, 20, 1), { headers: RANGED });
  read(file);
  await pass();
  give = down;
  await pass(1000);
  give = answers(404);
  await pass(2000);
  asked = [];
  return file;
}

describe("a PDF's file", () => {
  it("comes whole, and in parts, by the page's own request", async () => {
    const file = made({ credentials: "include", headers: { a: "1" } });
    const whole = read(file);
    const part = read(file, "100-299");
    await pass();
    expect(whole).toMatchObject({ bytes: [...FILE], done: true });
    expect(part).toMatchObject({
      bytes: [...FILE.slice(100, 300)],
      done: true,
    });
    expect(ranges()).toEqual([undefined, "bytes=100-299"]);
    expect(vi.mocked(fetch).mock.calls[1]).toMatchObject([
      URL_,
      { credentials: "include", headers: { a: "1" } },
    ]);
  });

  it("comes in parts by the page's own fetch too, told that it is a PDF", async () => {
    const own = vi.fn(async (_: string, { headers }: any) =>
      give({ range: headers.Range, signal: closing.signal }),
    );
    const file = made({ fetch: own as never, credentials: "omit" });
    const whole = read(file);
    const part = read(file, "100-299");
    await pass();
    expect(whole.done).toBe(true);
    expect(part.bytes).toEqual([...FILE.slice(100, 300)]);
    expect(own.mock.calls.map(([, { headers }]) => headers)).toEqual([
      { Accept: "application/pdf, */*;q=0.1" },
      { Accept: "application/pdf, */*;q=0.1", Range: "bytes=100-299" },
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("comes in parts past Chrome's cache, where each would wait for the last", async () => {
    const file = made();
    read(file);
    read(file, "100-299");
    await pass();
    expect(
      vi.mocked(fetch).mock.calls.map(([, options]) => options?.cache),
    ).toEqual([undefined, "no-store"]);
  });

  it("is asked for again, further apart each time, from where it broke off", async () => {
    const file = await partsOnly();
    give = down;
    const part = read(file, "100-299");
    for (const [at, times] of [
      [0, 1],
      [999, 1],
      [1, 2],
      [2_000, 3],
    ]) {
      await pass(at);
      expect(asked).toHaveLength(times);
    }
    // Half of it comes, so what follows starts afresh.
    give = () => new Response(bytes(100, 300, 100), { status: 206 });
    await pass(4_000);
    expect(part.bytes).toHaveLength(100);
    give = good;
    await pass(1_000);
    expect(ranges().slice(-2)).toEqual(["bytes=100-299", "bytes=200-299"]);
    expect(part).toMatchObject({
      bytes: [...FILE.slice(100, 300)],
      done: true,
    });
    expect(onLost).not.toHaveBeenCalled();
  });

  it("is given up on after a while, and asked for again once someone asks", async () => {
    const file = await partsOnly();
    give = down;
    const part = read(file, "600-799");
    await pass(14_999);
    expect(onLost).not.toHaveBeenCalled();
    await pass(1);
    await pass();
    expect(onLost).toHaveBeenCalledTimes(1);
    await pass(100_000);
    expect(asked).toHaveLength(5);
    // PDF.js hears nothing: it waits.
    expect(part).toMatchObject({ done: false, error: undefined });

    file.again();
    await pass();
    expect(asked).toHaveLength(6);
    // One that is on its way to be asked for again is left to it.
    file.again();
    await pass();
    expect(asked).toHaveLength(6);
    await pass(15_000);
    expect(onLost).toHaveBeenCalledTimes(2);
    give = good;
    file.again();
    await pass();
    expect(part.done).toBe(true);
  });

  it("is asked for at once as the page is online again", async () => {
    const file = await partsOnly();
    give = down;
    const part = read(file, "0-99");
    await pass(4_000);
    dispatchEvent(new Event("online"));
    await pass();
    expect(asked).toHaveLength(4);
    // Afresh, as the line can take a while to answer.
    await pass(14_999);
    expect(onLost).not.toHaveBeenCalled();
    give = good;
    dispatchEvent(new Event("online"));
    await pass();
    expect(part.done).toBe(true);
  });

  it("is asked for again as the page is online, where the last line went without a word", async () => {
    const file = await partsOnly();
    give = never;
    const part = read(file, "0-99");
    await pass(4_000);
    give = good;
    dispatchEvent(new Event("online"));
    await pass(1_000);
    expect(part.done).toBe(true);
  });

  it("is asked for again where a line goes without a word, but for a server that takes its time", async () => {
    give = never;
    const file = made();
    const whole = read(file);
    await pass(120_000);
    expect(asked).toHaveLength(1);
    closing.abort();
    expect(whole.done).toBe(false);

    closing = new AbortController();
    const parts = await partsOnly();
    give = never;
    const part = read(parts, "0-99");
    await pass(30_000);
    expect(asked[0].signal.aborted).toBe(true);
    give = good;
    await pass(1_000);
    expect(part.done).toBe(true);
  });

  it.each([408, 429, 500, 503])(
    "waits for a server that answers %s",
    async (status) => {
      const file = made();
      give = answers(status);
      const whole = read(file);
      await pass();
      give = good;
      await pass(1_000);
      expect(whole.done).toBe(true);
    },
  );

  it.each([
    ["the start again", {}, undefined],
    ["where it broke off", RANGED, "bytes=500-"],
  ])("comes from %s where it breaks off whole", async (_, headers, range) => {
    const file = made();
    give = () => new Response(bytes(0, undefined, 500), { headers });
    const whole = read(file);
    await pass();
    expect(whole.bytes).toHaveLength(500);
    give = good;
    await pass(1_000);
    expect(ranges()).toEqual([undefined, range]);
    expect(whole).toMatchObject({ bytes: [...FILE], done: true });
  });

  it("isn't asked for again where its server refuses it", async () => {
    const file = made();
    give = answers(404);
    const whole = read(file);
    await pass();
    expect(whole.error).toMatchObject({ status: 404 });
    expect(file.refusal()).toMatchObject({ status: 404 });
    await pass(20_000);
    expect(asked).toHaveLength(1);
    expect(onLost).not.toHaveBeenCalled();
  });

  it("isn't asked for again where its server lets the page read none of it", async () => {
    const file = made();
    give = (now) => (now.mode === "no-cors" ? good(now) : down(now));
    const whole = read(file);
    await vi.waitFor(() => expect(whole.error).toBeDefined());
    expect(file.refusal()).toMatchObject({ reason: "cors" });
    expect(asked.map(({ mode }) => mode)).toEqual([
      undefined,
      "no-cors",
      undefined,
    ]);
    // Which would have brought all of it, for no one to read.
    expect(asked[1].signal.aborted).toBe(true);
  });

  it("isn't taken for refused where the line was down for a moment", async () => {
    const file = made();
    give = (now) => (asked.length === 1 ? down(now) : good(now));
    const whole = read(file);
    await vi.waitFor(() => expect(whole.done).toBe(true));
    expect(file.refusal()).toBeUndefined();
  });

  it("is told of as lost again, where the page is online and its server is not", async () => {
    const file = await partsOnly();
    give = down;
    read(file, "100-199");
    await pass(15_000);
    expect(onLost).toHaveBeenCalledTimes(1);
    dispatchEvent(new Event("online"));
    expect(file.isLost()).toBe(false);
    await pass(15_000);
    expect(onLost).toHaveBeenCalledTimes(2);
  });

  it("is told of as lost where none of it comes, and comes once the page is online", async () => {
    const file = made();
    give = down;
    const whole = read(file);
    await vi.waitFor(() => expect(asked).toHaveLength(2));
    await pass(15_000);
    await vi.waitFor(() => expect(onLost).toHaveBeenCalledTimes(1));
    give = good;
    dispatchEvent(new Event("online"));
    await pass();
    expect(whole.done).toBe(true);
  });

  it("stops as the PDF closes, and as PDF.js stops asking", async () => {
    const file = await partsOnly();
    give = down;
    const stop = new AbortController();
    const one = read(file, "0-99", stop);
    const other = read(file, "100-199");
    await pass(500);
    stop.abort();
    await pass();
    expect(one.error).toBeDefined();
    await pass(500);
    expect(ranges()).toEqual(["bytes=0-99", "bytes=100-199", "bytes=100-199"]);
    closing.abort();
    await pass(60_000);
    expect(other.error).toBeDefined();
    expect(asked).toHaveLength(3);
    expect(vi.getTimerCount()).toBe(0);
    expect(onLost).not.toHaveBeenCalled();
  });
});

it("lets go of a part that the file brings first, or that the line dropped meanwhile", async () => {
  const file = made();
  let whole!: ReadableStreamDefaultController;
  give = () =>
    new Response(new ReadableStream({ start: (stream) => (whole = stream) }), {
      headers: RANGED,
    });
  read(file);
  await pass();
  give = never;
  const first = read(file, "0-99");
  const second = read(file, "500-599");
  await pass();
  give = down;
  const third = read(file, "100-199");
  await pass();
  whole.enqueue(FILE.slice(0, 300));
  await pass();
  expect(asked.map(({ signal }) => signal.aborted)).toEqual([
    false,
    true,
    false,
    true,
  ]);
  // They bring nothing, as PDF.js has them already.
  await pass(1000);
  expect([first, second, third].map(({ done }) => done)).toEqual([
    true,
    false,
    true,
  ]);
  expect(first.bytes).toEqual([]);
  expect(asked).toHaveLength(4);
});

describe("a part its server doesn't give", () => {
  it.each([
    ["is said not to be there", answers(416)],
    ["is forbidden", answers(403)],
    ["comes as the whole file", () => new Response(bytes(0))],
    ["comes from another host", from("https://other.example/report.pdf", good)],
  ])("waits for the file where it %s", async (_, refuse) => {
    const file = made();
    let come = () => {};
    const rest = new Promise<void>((done) => (come = done));
    give = from(URL_, async () => {
      const first = new ReadableStream({
        async pull(stream) {
          await rest;
          stream.enqueue(FILE.slice());
          stream.close();
        },
      });
      return new Response(first, { headers: RANGED });
    });
    const whole = read(file);
    await pass();
    give = refuse;
    read(file, "100-199");
    await pass(29_000);
    // Not asked for again, and not lost: it is on its way.
    expect(ranges()).toEqual([undefined, "bytes=100-199"]);
    expect(asked[1].signal.aborted).toBe(true);
    file.again();
    await pass();
    expect(asked).toHaveLength(2);
    come();
    await pass();
    expect(whole.done).toBe(true);
    expect(onLost).not.toHaveBeenCalled();
  });

  it("asks for no other, where one came as the whole file", async () => {
    const file = made();
    let come = () => {};
    // As a page's own `fetch` may answer, passing no `Range` on.
    give = () =>
      new Response(
        new ReadableStream({
          start(stream) {
            come = () => {
              stream.enqueue(FILE.slice());
              stream.close();
            };
          },
        }),
        { headers: RANGED },
      );
    const whole = read(file);
    await pass();
    const comes = come;
    const parts = ["100-199", "600-699", "800-899"].map((range) =>
      read(file, range),
    );
    await pass();
    // The three are asked for together, and each finds out for itself.
    expect(asked).toHaveLength(4);
    parts.push(read(file, "300-399"));
    await pass(29_000);
    expect(asked).toHaveLength(4);
    comes();
    await pass();
    expect(whole.done).toBe(true);
    // They bring nothing, as PDF.js has them already.
    expect(parts.map(({ done, bytes }) => [done, bytes.length])).toEqual(
      parts.map(() => [true, 0]),
    );
    expect(onLost).not.toHaveBeenCalled();
  });

  it("is lost once the file no longer comes, but for one that has come with it", async () => {
    const file = made();
    let cut = () => {};
    give = () =>
      new Response(
        new ReadableStream({
          start(stream) {
            stream.enqueue(FILE.slice(0, 500));
            cut = () => stream.error(new TypeError("cut off"));
          },
        }),
        { headers: RANGED },
      );
    read(file);
    await pass();
    give = answers(403);
    read(file, "100-199");
    await pass();
    cut();
    await pass(1_000);
    expect(onLost).not.toHaveBeenCalled();
    read(file, "600-699");
    await pass();
    expect(onLost).toHaveBeenCalledTimes(1);
  });
});
