// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WEB_META_KEY, type WebAnswer, webRequestOf } from "../../src/wire";
import {
  ASKING,
  type Asks,
  type AsksForPdf,
  callContents,
  FILE_PART,
  holdsAnswer,
  type HostWay,
  imagesThroughServer,
  MOST_AT_ONCE,
  MOST_IN_PARTS,
  MOST_PAUSE,
  NotPassed,
  type Passed,
  type Reads,
  responseOf,
  SERVER_DID_NOT_READ,
  serverAsks,
  SITE_AT_ONCE,
  throughHost,
  webOrServer,
} from "./through-server";

const ORIGIN = "https://iiif.example.org";
const ADDRESS = `${ORIGIN}/works/abc/manifest.json`;
const PICTURES = "https://images.example.org";
const PICTURE = `${PICTURES}/iiif/3/abc/full/200,/0/default.jpg`;

const base64 = (text: string) => btoa(text);

/** A read's answer as the server gives one (`src/web.ts`). */
const read = (answer: WebAnswer, body?: { type: string; text: string }) => ({
  contents: [
    {
      uri: "clover-mcp://web/x",
      mimeType: "application/json",
      text: JSON.stringify(answer),
    },
    ...(body
      ? [
          {
            uri: "clover-mcp://web/x",
            mimeType: body.type,
            blob: base64(body.text),
          },
        ]
      : []),
  ],
});

const JSON_BODY = { type: "application/json", text: '{"type":"Manifest"}' };
const passes = (body = JSON_BODY) =>
  read({ status: 200, bytes: body.text.length }, body);

/** What the page's `fetch` does where a host's policy refuses a request. */
const refused = () => Promise.reject(new TypeError("Failed to fetch"));

describe("asking the server", () => {
  it("reads the server's address for the one on the web, with the types asked for", async () => {
    const reads = vi.fn<Reads>(async () => passes());
    const asks = serverAsks(reads);
    const accept = "application/ld+json, application/json";
    await expect(asks(ADDRESS, { accept })).resolves.toEqual({
      status: 200,
      type: "application/json",
      blob: base64(JSON_BODY.text),
    });
    expect(reads).toHaveBeenCalledOnce();
    expect(webRequestOf(reads.mock.calls[0][0])).toEqual({
      address: ADDRESS,
      accept,
    });
  });

  it("says why the server passed nothing on, in the server's word", async () => {
    for (const why of [
      "address",
      "private",
      "large",
      "slow",
      "unreachable",
      "page",
    ] as const) {
      const asks = serverAsks(async () => read({ refused: why }));
      await expect(asks(ADDRESS)).rejects.toMatchObject({
        name: "NotPassed",
        why,
      });
    }
    // A word it does not know is no reason to trust what came with it.
    const asks = serverAsks(async () =>
      read({ refused: "MARKED" as never }, JSON_BODY),
    );
    await expect(asks(ADDRESS)).rejects.toMatchObject({ why: "unreachable" });
  });

  it("says the host passed nothing on where no answer of the server's came", async () => {
    const answers: Array<() => Promise<{ contents?: unknown }>> = [
      () => Promise.reject(new Error("Method not found")),
      async () => ({}),
      async () => ({ contents: [] }),
      async () => ({ contents: [{ uri: "x", text: "not JSON" }] }),
      async () => ({ contents: [{ uri: "x", text: '"a string"' }] }),
      async () => ({ contents: [{ uri: "x", text: "{}" }] }),
      // The bytes the server said follow its answer did not come with it.
      async () => read({ status: 200, bytes: 19 }),
    ];
    for (const answer of answers) {
      const asks = serverAsks(answer);
      await expect(asks(ADDRESS)).rejects.toMatchObject({ why: "host" });
    }
  });

  it("passes on an answer with nothing in it", async () => {
    const asks = serverAsks(async () => read({ status: 204, bytes: 0 }));
    await expect(asks(ADDRESS)).resolves.toEqual({
      status: 204,
      type: "",
      blob: "",
    });
  });

  describe("for a file larger than one answer holds", () => {
    const type = "image/jpeg";
    /** A server whose answers hold less than the file, which it reads a part of at a time. */
    const cutting = (of: number, part?: (from: number) => WebAnswer) =>
      vi.fn<Reads>(async (uri) => {
        const { range } = webRequestOf(uri)!;
        if (!range) return read({ refused: "large" });
        const [from, last] = range;
        const text = "x".repeat(Math.min(last, of - 1) - from + 1);
        return read(
          part?.(from) ?? { status: 206, bytes: text.length, from, of },
          { type, text },
        );
      });

    it("reads it a part after another, and gives it whole", async () => {
      const of = 2 * FILE_PART + 5;
      const reads = cutting(of);
      const whole = await serverAsks(reads)(ADDRESS, { accept: "image/*" });
      expect(whole).toEqual({
        status: 200,
        type,
        blob: base64("x".repeat(of)),
      });
      expect(reads.mock.calls.map(([uri]) => webRequestOf(uri))).toEqual([
        { address: ADDRESS, accept: "image/*" },
        ...[
          [0, FILE_PART - 1],
          [FILE_PART, 2 * FILE_PART - 1],
          [2 * FILE_PART, of - 1],
        ].map((range) => ({ address: ADDRESS, accept: "image/*", range })),
      ]);
    });

    it("refuses one past what it reads so, one whose site gives no parts, and one that changes meanwhile", async () => {
      const of = FILE_PART + 9;
      for (const [name, reads, asked] of [
        ["past the most", cutting(MOST_IN_PARTS + 1), 2],
        [
          "given whole",
          cutting(of, () => ({ status: 200, bytes: FILE_PART })),
          2,
        ],
        [
          "another file by its second part",
          cutting(of, (from) => ({
            status: 206,
            bytes: from ? 9 : FILE_PART,
            from,
            of: from ? of + 1 : of,
          })),
          3,
        ],
        [
          "a part cut short",
          cutting(of, (from) => ({ status: 206, bytes: 9, from, of: of + 90 })),
          3,
        ],
      ] as const) {
        await expect(serverAsks(reads)(ADDRESS), name).rejects.toMatchObject({
          name: "NotPassed",
          why: "large",
        });
        expect(reads, name).toHaveBeenCalledTimes(asked);
      }
    });

    it("asks for no parts of what was asked for by its range, or refused for another reason", async () => {
      const large = vi.fn<Reads>(async () => read({ refused: "large" }));
      await expect(
        serverAsks(large)(ADDRESS, { range: [0, 9] }),
      ).rejects.toMatchObject({ why: "large" });
      expect(large).toHaveBeenCalledOnce();
      const slow = vi.fn<Reads>(async () => read({ refused: "slow" }));
      await expect(serverAsks(slow)(ADDRESS)).rejects.toMatchObject({
        why: "slow",
      });
      expect(slow).toHaveBeenCalledOnce();
    });
  });

  it("asks for a part of a file, and says which part of how much came", async () => {
    const reads = vi.fn<Reads>(async () =>
      read(
        { status: 206, bytes: 4, from: 8, of: 36 },
        { type: "video/mp2t", text: "89ab" },
      ),
    );
    const asks = serverAsks(reads);
    await expect(asks(ADDRESS, { range: [8, 11] })).resolves.toEqual({
      status: 206,
      type: "video/mp2t",
      blob: base64("89ab"),
      from: 8,
      of: 36,
    });
    expect(webRequestOf(reads.mock.calls[0][0])).toEqual({
      address: ADDRESS,
      range: [8, 11],
    });
    // What the web did not say of a part is not made up.
    reads.mockResolvedValueOnce(
      read(
        { status: 206, bytes: 4, from: "8" as never },
        { type: "video/mp2t", text: "89ab" },
      ),
    );
    const said = await asks(ADDRESS, { range: [8, 11] });
    expect("from" in said || "of" in said).toBe(false);
  });

  it("gives no part of a file larger than is wanted, to that asker alone", async () => {
    const asks = serverAsks(async () =>
      read(
        { status: 206, bytes: 4, from: 0, of: 36 },
        { type: "application/pdf", text: "0123" },
      ),
    );
    const range = [0, 3] as const;
    const [small, larger, any] = await Promise.allSettled([
      asks(ADDRESS, { range: [...range], most: 35 }),
      asks(ADDRESS, { range: [...range], most: 36 }),
      asks(ADDRESS, { range: [...range] }),
    ]);
    expect(small).toMatchObject({ reason: { why: "large" } });
    expect(larger).toMatchObject({ value: { of: 36 } });
    expect(any.status).toBe("fulfilled");
  });

  it("says where a redirect led the server's read, and only an address on the web", async () => {
    const moved = "https://cdn.example.org/works/abc/manifest.json";
    const asks = (at: unknown) =>
      serverAsks(async () =>
        read(
          { status: 200, bytes: JSON_BODY.text.length, at } as WebAnswer,
          JSON_BODY,
        ),
      );
    expect((await asks(moved)(ADDRESS)).at).toBe(moved);
    for (const at of [undefined, "file:///etc/passwd", "not an address", 7])
      expect((await asks(at)(ADDRESS)).at).toBeUndefined();
  });

  /**
   * Reads that wait to be answered, by the address each asks for, in turn, and let go
   * where their signal does.
   */
  const held = () => {
    const waiting: Array<{
      address: string;
      answer: (result: { contents?: unknown }) => void;
    }> = [];
    const reads = vi.fn<Reads>(
      (uri, signal) =>
        new Promise((answer, failed) => {
          const entry = { address: webRequestOf(uri)!.address, answer };
          waiting.push(entry);
          signal?.addEventListener(
            "abort",
            () => {
              const at = waiting.indexOf(entry);
              if (at >= 0) waiting.splice(at, 1);
              failed(signal.reason);
            },
            { once: true },
          );
        }),
    );
    /** Answers the first read waiting for an address on a site, or the first of all. */
    const answer = (result = passes(), site?: string) => {
      const at = site
        ? waiting.findIndex(({ address }) => address.startsWith(site))
        : 0;
      const [read] = waiting.splice(at, 1);
      read.answer(result);
    };
    /** How many reads of a site are under way. */
    const under = (site: string) =>
      waiting.filter(({ address }) => address.startsWith(site)).length;
    return { reads, waiting, answer, under };
  };

  /**
   * Answers each read as it is asked, in turn, until all that was asked has settled,
   * moving fake timers on between answers where they are in use; `each` sees each turn.
   */
  const drain = async (
    { waiting, answer }: ReturnType<typeof held>,
    settling: Promise<unknown>,
    each: () => void = () => undefined,
  ) => {
    let done = false;
    void settling.then(() => {
      done = true;
    });
    for (let turns = 0; !done; turns += 1) {
      if (turns > 1_000) throw new Error("Reads were left unanswered.");
      each();
      if (waiting.length) answer();
      if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
      else await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return settling;
  };

  it("asks a site two at once to start, and one more at once for each round of answers", async () => {
    const reading = held();
    const { reads, answer, waiting } = reading;
    const asks = serverAsks(reads);
    const all = Array.from({ length: 12 }, (_, at) => asks(`${ADDRESS}?${at}`));
    const settling = Promise.allSettled(all);
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(SITE_AT_ONCE));
    // One answer gives up its turn, and the next is asked.
    answer();
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(3));
    // A round of two answers: three at once now.
    answer();
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(5));
    // One that fails gives up its turn too, and says nothing of the site; nor does a
    // site's own failure, which is no reason to ask it more.
    answer(read({ refused: "slow" }));
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(6));
    answer(read({ status: 500, bytes: 0 }));
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(7));
    // Two answers since: with the failure, a round of three, which it is not.
    answer();
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(8));
    answer();
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(9));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(reads).toHaveBeenCalledTimes(9);
    expect(waiting).toHaveLength(3);
    const settled = await drain(reading, settling);
    expect(
      (settled as PromiseSettledResult<Passed>[]).filter(
        ({ status }) => status === "rejected",
      ),
    ).toHaveLength(1);
    expect(reads).toHaveBeenCalledTimes(12);
  });

  it("asks only so much at once in all, of every site together", async () => {
    const reading = held();
    const { reads, answer } = reading;
    const asks = serverAsks(reads);
    const sites = ["a", "b", "c", "d"].map(
      (name) => `https://${name}.example.org`,
    );
    const all = sites.flatMap((site) =>
      Array.from({ length: 3 }, (_, at) => asks(`${site}/${at}.jpg`)),
    );
    const settling = Promise.allSettled(all);
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(MOST_AT_ONCE));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(reads).toHaveBeenCalledTimes(MOST_AT_ONCE);
    answer();
    await vi.waitFor(() =>
      expect(reads).toHaveBeenCalledTimes(MOST_AT_ONCE + 1),
    );
    await drain(reading, settling);
    expect(reads).toHaveBeenCalledTimes(all.length);
  });

  it("reads once for everyone who asks for the same thing while it is read", async () => {
    const { reads, answer } = held();
    const asks = serverAsks(reads);
    // A map's places, each showing its Manifest's picture.
    const each = Array.from({ length: 11 }, () => asks(PICTURE));
    await vi.waitFor(() => expect(reads).toHaveBeenCalledOnce());
    answer(passes({ type: "image/jpeg", text: "jpeg" }));
    const passed = await Promise.all(each);
    expect(reads).toHaveBeenCalledOnce();
    for (const one of passed)
      expect(one).toEqual({
        status: 200,
        type: "image/jpeg",
        blob: base64("jpeg"),
      });
    // What is asked once it has come is read again: it is not kept here.
    const again = asks(PICTURE);
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
    answer();
    await again;
    // Nor is one asked for in other types, or another part of a file, the same read.
    const kinds = [
      asks(PICTURE, { accept: "image/webp" }),
      asks(PICTURE, { range: [0, 9] }),
    ];
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(4));
    answer();
    answer();
    await Promise.all(kinds);
  });

  it("lets go of a read everyone asked for only once everyone has let go", async () => {
    const { reads, answer } = held();
    const asks = serverAsks(reads);
    const one = new AbortController();
    const first = asks(PICTURE, { signal: one.signal });
    const second = asks(PICTURE);
    await vi.waitFor(() => expect(reads).toHaveBeenCalledOnce());
    one.abort();
    await expect(first).rejects.not.toBeInstanceOf(NotPassed);
    // The other is still given what comes.
    expect(reads.mock.calls[0][1]?.aborted).toBe(false);
    answer();
    await expect(second).resolves.toMatchObject({ status: 200 });

    // And where both let go, so does the read.
    const both = [new AbortController(), new AbortController()];
    const asked = both.map(({ signal }) => asks(ADDRESS, { signal }));
    const settling = Promise.allSettled(asked);
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
    both[0].abort();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(reads.mock.calls[1][1]?.aborted).toBe(false);
    both[1].abort();
    await vi.waitFor(() => expect(reads.mock.calls[1][1]?.aborted).toBe(true));
    for (const each of await settling) expect(each.status).toBe("rejected");
  });

  describe("a site that asks to be asked less", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    /** Too many requests, as the server passes it on, with the wait the site said. */
    const tooMany = (again?: number) =>
      read({ status: 429, bytes: 0, ...(again !== undefined && { again }) });

    it("is asked one at a time after the wait it asked for, and once more for what it refused", async () => {
      const { reads, answer, under } = held();
      const asks = serverAsks(reads);
      const first = asks(`${ORIGIN}/1.jpg`);
      const second = asks(`${ORIGIN}/2.jpg`);
      const third = asks(`${ORIGIN}/3.jpg`);
      await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
      answer(tooMany(2));
      // Left for the two seconds it asked for: nothing more is asked meanwhile.
      await vi.advanceTimersByTimeAsync(1_999);
      expect(reads).toHaveBeenCalledTimes(2);
      answer();
      await expect(second).resolves.toMatchObject({ status: 200 });
      await vi.advanceTimersByTimeAsync(1);
      // Then one at a time: what it refused first, asked once more.
      expect(reads).toHaveBeenCalledTimes(3);
      expect(webRequestOf(reads.mock.calls[2][0])?.address).toBe(
        `${ORIGIN}/1.jpg`,
      );
      expect(under(ORIGIN)).toBe(1);
      answer(passes({ type: "image/jpeg", text: "one" }));
      await expect(first).resolves.toMatchObject({ blob: base64("one") });
      await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(4));
      answer();
      await expect(third).resolves.toMatchObject({ status: 200 });
    });

    it("is waited for a second where it says not how long, and too busy only where it does", async () => {
      const { reads, answer } = held();
      const asks = serverAsks(reads);
      const one = asks(`${ORIGIN}/1.jpg`);
      await vi.waitFor(() => expect(reads).toHaveBeenCalledOnce());
      answer(tooMany());
      await vi.advanceTimersByTimeAsync(999);
      expect(reads).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(1);
      expect(reads).toHaveBeenCalledTimes(2);
      answer();
      await expect(one).resolves.toMatchObject({ status: 200 });

      // Busy, for a time: the same. Busy, with no time: a failure like any other.
      const busy = asks(`${PICTURES}/1.jpg`);
      await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(3));
      answer(read({ status: 503, bytes: 0, again: 0 }), PICTURES);
      await vi.advanceTimersByTimeAsync(0);
      await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(4));
      answer(passes(), PICTURES);
      await expect(busy).resolves.toMatchObject({ status: 200 });
      const down = asks(`${PICTURES}/2.jpg`);
      await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(5));
      answer(read({ status: 503, bytes: 0 }), PICTURES);
      await expect(down).resolves.toMatchObject({ status: 503 });
      expect(reads).toHaveBeenCalledTimes(5);
    });

    it("is not asked again for what it refused where it asks to be left longer than is waited", async () => {
      const { reads, answer } = held();
      const asks = serverAsks(reads);
      const refused = asks(`${ORIGIN}/1.jpg`);
      await vi.waitFor(() => expect(reads).toHaveBeenCalledOnce());
      answer(tooMany(3_600));
      // Its answer, as it came: Clover hears of it.
      await expect(refused).resolves.toMatchObject({
        status: 429,
        again: 3_600,
      });
      // The rest wait no longer than is waited, then are asked one at a time.
      const next = asks(`${ORIGIN}/2.jpg`);
      await vi.advanceTimersByTimeAsync(MOST_PAUSE - 1);
      expect(reads).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(1);
      expect(reads).toHaveBeenCalledTimes(2);
      answer();
      await expect(next).resolves.toMatchObject({ status: 200 });
    });

    it("is never asked more than two at once again, however it answers after", async () => {
      const reading = held();
      const { reads, answer, under } = reading;
      const asks = serverAsks(reads);
      const all = Array.from({ length: 30 }, (_, at) =>
        asks(`${ORIGIN}/${at}.jpg`),
      );
      const settling = Promise.allSettled(all);
      await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
      answer(tooMany(0));
      let most = 0;
      await drain(reading, settling, () => {
        most = Math.max(most, under(ORIGIN));
      });
      expect(most).toBe(SITE_AT_ONCE);
      // Each was read once, and the one it refused once more.
      expect(reads).toHaveBeenCalledTimes(31);
      for (const each of await settling) expect(each.status).toBe("fulfilled");
    });
  });

  it("lets go when its asker does, without asking, and gives up its turn", async () => {
    const reads = vi.fn<Reads>(async () => passes());
    const asks = serverAsks(reads, 1);
    const gone = new AbortController();
    gone.abort();
    await expect(asks(ADDRESS, { signal: gone.signal })).rejects.toThrow();
    expect(reads).not.toHaveBeenCalled();
    await expect(asks(ADDRESS)).resolves.toMatchObject({ status: 200 });

    // One that lets go while the server reads is its own abort, not the host's word.
    const asker = new AbortController();
    const hung = serverAsks(
      (_uri, signal) =>
        new Promise((_answered, failed) =>
          signal?.addEventListener("abort", () => failed(signal.reason)),
        ),
    );
    const asking = hung(ADDRESS, { signal: asker.signal });
    asker.abort();
    await expect(asking).rejects.not.toBeInstanceOf(NotPassed);
  });
});

describe("the ways a host passes the server's answer on", () => {
  const URI = "clover-mcp://web/https%3A%2F%2Fiiif.example.org";
  const WAITS = { said: 45_000, trial: 5_000 };
  /** A way through the host: one it said it passes a request on by, or not. */
  const way = (
    said: boolean,
    asks: HostWay["asks"] = vi.fn(async () => passes()),
  ): HostWay & { asks: ReturnType<typeof vi.fn> } => ({
    said: () => said,
    asks: vi.fn(asks),
  });
  /** A way that passes nothing on, as a host refuses a method it does not know. */
  const unknown = () =>
    Promise.reject(
      Object.assign(new Error("Method not found"), { code: -32601 }),
    );

  it("reads by the first way the host passes an answer on, waiting as long as the server may take where it said it does", async () => {
    const read = way(true);
    const call = way(true);
    const reads = throughHost([read, call], WAITS);
    await expect(reads(URI)).resolves.toEqual(passes());
    expect(read.asks).toHaveBeenCalledWith(URI, WAITS.said, undefined);
    expect(call.asks).not.toHaveBeenCalled();
  });

  it("tries the next way where one passes nothing on, and that way alone from then on", async () => {
    const read = way(false, unknown);
    const call = way(false);
    const reads = throughHost([read, call], WAITS);
    await expect(reads(URI)).resolves.toEqual(passes());
    expect(read.asks).toHaveBeenCalledWith(URI, WAITS.trial, undefined);
    expect(call.asks).toHaveBeenCalledWith(URI, WAITS.trial, undefined);
    await reads(URI);
    await reads(URI);
    expect(read.asks).toHaveBeenCalledOnce();
    expect(call.asks).toHaveBeenCalledTimes(3);
    // Waited for as long as any, once it has passed an answer on.
    expect(call.asks).toHaveBeenLastCalledWith(URI, WAITS.said, undefined);
  });

  it("tries first a way the host said it passes on, then the rest in order", async () => {
    const read = way(false, unknown);
    const call = way(true);
    const reads = throughHost([read, call], WAITS);
    await expect(reads(URI)).resolves.toEqual(passes());
    expect(call.asks).toHaveBeenCalledWith(URI, WAITS.said, undefined);
    // The read was never tried: the call passed the answer on.
    expect(read.asks).not.toHaveBeenCalled();
  });

  it("takes what is not the server's answer as nothing passed on", async () => {
    // A host's own answer to a read it cannot pass on: no contents of the server's.
    const read = way(false, async () => ({ contents: [] }));
    const call = way(false);
    const reads = throughHost([read, call], WAITS);
    await expect(reads(URI)).resolves.toEqual(passes());
    // A way the host did not say it passes on is waited for until it has passed one on.
    expect(call.asks).toHaveBeenNthCalledWith(1, URI, WAITS.trial, undefined);
    await reads(URI);
    expect(call.asks).toHaveBeenNthCalledWith(2, URI, WAITS.said, undefined);
    expect(read.asks).toHaveBeenCalledOnce();
  });

  it("passes the server's refusal on as an answer, by the way it came", async () => {
    const refusal = read({ refused: "private" });
    const call = way(false, async () => refusal);
    const reads = throughHost([way(false, unknown), call], WAITS);
    await expect(reads(URI)).resolves.toEqual(refusal);
  });

  it("says the host passed nothing on where no way did, and asks no way again", async () => {
    const read = way(false, unknown);
    const call = way(false, unknown);
    const reads = throughHost([read, call], WAITS);
    await expect(reads(URI)).rejects.toEqual(new NotPassed("host"));
    await expect(reads(URI)).rejects.toEqual(new NotPassed("host"));
    expect(read.asks).toHaveBeenCalledOnce();
    expect(call.asks).toHaveBeenCalledOnce();
  });

  it("keeps a way that has passed an answer on, where a later request fails by it", async () => {
    let fails = false;
    const read = way(true, async () => {
      if (fails) throw new Error("Request timed out");
      return passes();
    });
    const call = way(true);
    const reads = throughHost([read, call], WAITS);
    await reads(URI);
    fails = true;
    await expect(reads(URI)).rejects.toEqual(new NotPassed("host"));
    fails = false;
    await expect(reads(URI)).resolves.toEqual(passes());
    expect(call.asks).not.toHaveBeenCalled();
  });

  it("gives the asker's own abort, and tries no other way", async () => {
    const asker = new AbortController();
    const read = way(true, async (_uri, _wait, signal) => {
      if (!signal) return passes();
      asker.abort();
      throw signal.reason;
    });
    const call = way(true);
    const reads = throughHost([read, call], WAITS);
    await expect(reads(URI, asker.signal)).rejects.toBe(asker.signal.reason);
    expect(call.asks).not.toHaveBeenCalled();
    // The way is asked again: a request let go of says nothing of the host.
    await expect(reads(URI)).resolves.toEqual(passes());
    expect(read.asks).toHaveBeenCalledTimes(2);
    expect(call.asks).not.toHaveBeenCalled();
  });

  it("reads what a call of the server's tool holds as a read holds it", () => {
    const { contents } = passes();
    expect(
      callContents({
        content: [
          { type: "text", text: "Read from the web for the viewer app." },
        ],
        _meta: { [WEB_META_KEY]: contents },
      }),
    ).toEqual({ contents });
    // A call the server refused, or that holds nothing of a read, holds nothing.
    for (const result of [
      { content: [], isError: true, _meta: { [WEB_META_KEY]: contents } },
      { content: [] },
      { content: [], _meta: { [WEB_META_KEY]: "contents" } },
      undefined,
      null,
    ])
      expect(callContents(result)).toEqual({});
  });

  it("knows the server's answer by what it says of a read and the bytes it says follow", () => {
    expect(holdsAnswer(passes())).toBe(true);
    expect(holdsAnswer(read({ refused: "large" }))).toBe(true);
    expect(holdsAnswer(read({ status: 204 }))).toBe(true);
    expect(holdsAnswer(read({ status: 200, bytes: 8 }))).toBe(false);
    expect(holdsAnswer({ contents: [] })).toBe(false);
    expect(holdsAnswer({})).toBe(false);
    expect(holdsAnswer(undefined)).toBe(false);
  });
});

describe("what the server passed on, as an answer", () => {
  it("is the web's: its status, its type and its bytes", async () => {
    const bytes = String.fromCharCode(0, 1, 2, 253, 254, 255);
    const response = responseOf({
      status: 200,
      type: "image/jpeg",
      blob: base64(bytes),
    });
    expect(response.status).toBe(200);
    expect(response.ok).toBe(true);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([
      0, 1, 2, 253, 254, 255,
    ]);
  });

  it("keeps a status that is not a success, and one with nothing to hold", async () => {
    const missing = responseOf({
      status: 404,
      type: "text/plain",
      blob: base64("Not found"),
    });
    expect(missing.status).toBe(404);
    expect(missing.ok).toBe(false);
    expect(await missing.text()).toBe("Not found");

    for (const status of [204, 205, 304]) {
      const empty = responseOf({ status, type: "", blob: base64("x") });
      expect(empty.status).toBe(status);
      expect(empty.body).toBeNull();
    }
    expect(responseOf({ status: 200, type: "", blob: "" }).body).toBeNull();
    // A status a page's answer cannot have is a gateway's failure.
    expect(responseOf({ status: 0, type: "", blob: "" }).status).toBe(502);
    expect(responseOf({ status: 101, type: "", blob: "" }).status).toBe(502);
  });

  it("says which part of a file it is, as the web said it", async () => {
    const part = responseOf({
      status: 206,
      type: "video/mp2t",
      blob: base64("89ab"),
      from: 8,
      of: 36,
    });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 8-11/36");
    expect(await part.text()).toBe("89ab");
    // Where the web did not say how much the file holds.
    expect(
      responseOf({
        status: 206,
        type: "video/mp2t",
        blob: base64("89ab"),
        from: 8,
      }).headers.get("content-range"),
    ).toBe("bytes 8-11/*");
    // A whole answer names no part, whatever else came with it.
    expect(
      responseOf({
        status: 200,
        type: "video/mp2t",
        blob: base64("89ab"),
        from: 8,
        of: 36,
      }).headers.get("content-range"),
    ).toBeNull();
  });

  it("is not the server's where its bytes are not base64", () => {
    expect(() =>
      responseOf({ status: 200, type: "image/jpeg", blob: "not base64!" }),
    ).toThrow(NotPassed);
  });
});

describe("a fetch that tries the web, then the server", () => {
  const passed: Passed = {
    status: 200,
    type: "application/json",
    blob: base64(JSON_BODY.text),
  };
  const web = () =>
    vi.fn<typeof fetch>(
      async () =>
        new Response('{"from":"the web"}', {
          headers: { "content-type": "application/json" },
        }),
    );

  it("gives what the web answers, and asks the server nothing", async () => {
    const fetcher = web();
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch, owns } = webOrServer(fetcher, asks, () => true);
    const init = { headers: { accept: "application/json" } };
    const response = await fetch(ADDRESS, init);
    expect(await response.json()).toEqual({ from: "the web" });
    expect(fetcher).toHaveBeenCalledWith(ADDRESS, init);
    expect(asks).not.toHaveBeenCalled();
    // An answer that is not a success is the web's answer all the same.
    fetcher.mockResolvedValueOnce(new Response("No", { status: 404 }));
    expect((await fetch(`${ORIGIN}/missing.json`)).status).toBe(404);
    expect(asks).not.toHaveBeenCalled();
    expect(owns(ADDRESS)).toBe(false);
  });

  it("asks the server where the page could not load it, for the types the request takes", async () => {
    const fetcher = vi.fn<typeof fetch>(refused);
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch } = webOrServer(fetcher, asks, () => true);
    const asker = new AbortController();
    const response = await fetch(ADDRESS, {
      headers: {
        Accept: "application/ld+json, application/json",
        Authorization: "Bearer secret",
      },
      signal: asker.signal,
    });
    expect(response.ok).toBe(true);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual({ type: "Manifest" });
    expect(asks).toHaveBeenCalledOnce();
    expect(asks).toHaveBeenCalledWith(ADDRESS, {
      accept: "application/ld+json, application/json",
      signal: asker.signal,
    });
  });

  it("gives Clover an answer that says where it came from, as the web's own does", async () => {
    const fetcher = vi.fn<typeof fetch>(refused);
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch } = webOrServer(fetcher, asks, () => true);
    // The address asked for, without what follows a `#`.
    expect((await fetch(`${ADDRESS}#page`)).url).toBe(ADDRESS);
    // Or the one a redirect led the server's read to: a playlist names its parts
    // against it.
    const moved = "https://cdn.example.org/works/abc/manifest.json";
    asks.mockResolvedValueOnce({ ...passed, at: moved });
    const response = await fetch(ADDRESS);
    expect(response.url).toBe(moved);
    expect(await response.json()).toEqual({ type: "Manifest" });
  });

  it("asks the server for a search with its words, and gives Clover the results it read", async () => {
    const fetcher = vi.fn<typeof fetch>(refused);
    // A Content Search service's answer, as the server passes it on.
    const results = {
      "@context": "http://iiif.io/api/search/2/context.json",
      type: "AnnotationPage",
      items: [{ type: "Annotation", motivation: "highlighting" }],
    };
    const asks = vi.fn<Asks>(async () => ({
      status: 200,
      type: "application/json",
      blob: base64(JSON.stringify(results)),
    }));
    const { fetch } = webOrServer(fetcher, asks, () => true);
    const search = `${ORIGIN}/works/abc/search?q=crank%20arm&motivation=highlighting`;
    const response = await fetch(search, {
      headers: { Accept: "application/json" },
    });
    expect(asks).toHaveBeenCalledWith(search, {
      accept: "application/json",
      signal: null,
    });
    expect(response.url).toBe(search);
    expect(await response.json()).toEqual(results);
    // A service that does not answer the search, whose page the server left behind, is
    // said as the web said it.
    asks.mockResolvedValueOnce({ status: 404, type: "", blob: "" });
    expect((await fetch(`${ORIGIN}/works/abc/search?q=bicycle`)).status).toBe(
      404,
    );
  });

  it("asks the server first for an origin it has read for the page, and the web for any other", async () => {
    const fetcher = vi.fn<typeof fetch>(refused);
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch } = webOrServer(fetcher, asks, () => true);
    await fetch(ADDRESS);
    await fetch(`${ORIGIN}/works/def/manifest.json`);
    await fetch(new URL(`${ORIGIN}/works/ghi/manifest.json`));
    // The one refusal was enough: it is not waited for again.
    expect(fetcher).toHaveBeenCalledOnce();
    expect(asks).toHaveBeenCalledTimes(3);
    await fetch(`${PICTURES}/iiif/3/abc/info.json`);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(asks).toHaveBeenCalledTimes(4);
  });

  it("tells Clover what the page's own failure said, where the server passed nothing on", async () => {
    const failure = new TypeError("Failed to fetch");
    const fetcher = vi.fn<typeof fetch>(() => Promise.reject(failure));
    const asks = vi.fn<Asks>(() => Promise.reject(new NotPassed("private")));
    const { fetch } = webOrServer(fetcher, asks, () => true);
    await expect(fetch(ADDRESS)).rejects.toBe(failure);
    // Nothing was learned of the origin: the web is tried again.
    await expect(fetch(ADDRESS)).rejects.toBe(failure);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("says the server did not read it, for an origin that is the server's to read", async () => {
    const fetcher = vi.fn<typeof fetch>(refused);
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch } = webOrServer(fetcher, asks, () => true);
    await fetch(ADDRESS);
    asks.mockRejectedValueOnce(new NotPassed("large"));
    const failure = await fetch(`${ORIGIN}/model.glb`).catch((error) => error);
    expect(failure).toBeInstanceOf(TypeError);
    expect(failure.message).toBe(SERVER_DID_NOT_READ);
    expect(failure.cause).toMatchObject({ why: "large" });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("asks the server for the part of a file a request asks for", async () => {
    const fetcher = vi.fn<typeof fetch>(refused);
    const asks = vi.fn<Asks>(async (_address, init) => ({
      status: 206,
      type: "video/mp2t",
      blob: base64("89ab"),
      from: init?.range?.[0],
      of: 36,
    }));
    const { fetch } = webOrServer(fetcher, asks, () => true);
    const segment = `${ORIGIN}/stream/segment.ts`;
    const response = await fetch(segment, {
      headers: { Range: "bytes=8-11" },
    });
    expect(asks).toHaveBeenCalledWith(segment, {
      accept: null,
      range: [8, 11],
      signal: null,
    });
    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 8-11/36");
    expect(await response.text()).toBe("89ab");
    // And of the server at once from then on, as a whole file is.
    await fetch(new Request(segment, { headers: { range: "bytes=12-15" } }));
    expect(fetcher).toHaveBeenCalledOnce();
    expect(asks.mock.calls[1][1]?.range).toEqual([12, 15]);
  });

  it("leaves to the web a part of a file the server cannot be asked for", async () => {
    const fetcher = vi.fn<typeof fetch>(refused);
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch } = webOrServer(fetcher, asks, () => true);
    // To a file's end, from its end, several parts, backwards, or not in bytes: the
    // whole file in such a part's place would be the wrong bytes.
    for (const range of [
      "bytes=8-",
      "bytes=-4",
      "bytes=0-1, 4-5",
      "bytes=4-1",
      "items=0-1",
      "",
    ]) {
      await expect(fetch(ADDRESS, { headers: { range } })).rejects.toThrow(
        "Failed to fetch",
      );
    }
    expect(asks).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(6);
  });

  describe("a PDF", () => {
    const report = `${ORIGIN}/download/report.pdf`;
    const accept = "application/pdf, */*;q=0.1";
    const given = () =>
      vi.fn<AsksForPdf>(async () => new Response("%PDF-1.7", { status: 200 }));

    it("is asked of the server by its own way, whatever part of it is wanted", async () => {
      const fetcher = vi.fn<typeof fetch>(refused);
      const asks = vi.fn<Asks>(async () => passed);
      const pdfs = given();
      const { fetch } = webOrServer(fetcher, asks, () => true, pdfs);
      const { signal } = new AbortController();
      // To its end, which the server is asked for of no other file.
      for (const range of [null, "bytes=8-", "bytes=0-3"]) {
        const response = await fetch(report, {
          headers: { accept, ...(range && { range }) },
          signal,
        });
        expect(pdfs).toHaveBeenLastCalledWith(report, {
          accept,
          range,
          signal,
        });
        // From the address asked for: a redirect may lead each part to another host.
        expect(response.url).toBe(report);
        expect(await response.text()).toBe("%PDF-1.7");
      }
      expect(asks).not.toHaveBeenCalled();
      expect(fetcher).toHaveBeenCalledOnce();
      // Anything else at the origin is read as it was.
      await fetch(ADDRESS, { headers: { accept: "application/json" } });
      expect(asks).toHaveBeenCalledOnce();
    });

    it("is the web's own where the page may read it", async () => {
      const pdfs = given();
      const { fetch } = webOrServer(
        web(),
        vi.fn<Asks>(async () => passed),
        () => true,
        pdfs,
      );
      await fetch(report, { headers: { accept } });
      expect(pdfs).not.toHaveBeenCalled();
    });

    it("is refused where the server never reads it, so it is not asked for again", async () => {
      for (const why of ["address", "private", "large", "page"] as const) {
        const fetcher = vi.fn<typeof fetch>(refused);
        const pdfs = given().mockRejectedValue(new NotPassed(why));
        const { fetch } = webOrServer(
          fetcher,
          vi.fn<Asks>(async () => passed),
          () => true,
          pdfs,
        );
        const response = await fetch(report, { headers: { accept } });
        expect(response.status, why).toBe(403);
        expect(response.url).toBe(report);
        // And where the origin is the server's by then.
        await fetch(ADDRESS);
        const again = await fetch(report, { headers: { accept } });
        expect(again.status, why).toBe(403);
      }
    });

    it("is to be asked for again shortly where the server may yet read it, so it is", async () => {
      for (const why of ["slow", "unreachable", "host"] as const) {
        const pdfs = given().mockRejectedValue(new NotPassed(why));
        const { fetch } = webOrServer(
          vi.fn<typeof fetch>(refused),
          vi.fn<Asks>(async () => passed),
          () => true,
          pdfs,
        );
        const response = await fetch(report, { headers: { accept } });
        expect(response.status, why).toBe(503);
        expect(response.url).toBe(report);
        // And where the origin is the server's by then.
        await fetch(ADDRESS);
        const again = await fetch(report, { headers: { accept } });
        expect(again.status, why).toBe(503);
      }
    });

    it("goes on through the server from where the web gave it, which a redirect may have led to", async () => {
      const LED = "https://files7.example.net/report.pdf";
      const fetcher = vi.fn<typeof fetch>(refused).mockResolvedValueOnce(
        Object.defineProperty(new Response("%PDF-1.7"), "url", {
          value: LED,
        }),
      );
      const pdfs = given();
      const { fetch } = webOrServer(
        fetcher,
        vi.fn<Asks>(async () => passed),
        () => true,
        pdfs,
      );
      const ask = () => fetch(report, { headers: { accept } });
      expect((await ask()).url).toBe(LED);
      // Clover takes no part of a file from another address than the rest.
      expect((await ask()).url).toBe(LED);
      expect(pdfs).toHaveBeenCalledOnce();
    });
  });

  it("leaves to the web alone a request that asks why the web failed", async () => {
    const fetcher = vi.fn<typeof fetch>(refused);
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch } = webOrServer(fetcher, asks, () => true);
    await fetch(ADDRESS);
    // As Clover asks to tell a server it cannot reach from one that does not let it read.
    const init = { mode: "no-cors" } as const;
    await expect(fetch(ADDRESS, init)).rejects.toThrow("Failed to fetch");
    expect(asks).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenLastCalledWith(ADDRESS, init);
  });

  it("asks the server for nothing a request changes, nor for an address off the web", async () => {
    const fetcher = vi.fn<typeof fetch>(refused);
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch, owns } = webOrServer(fetcher, asks, () => true);
    await expect(fetch(ADDRESS, { method: "POST" })).rejects.toThrow();
    await expect(
      fetch(new Request(ADDRESS, { method: "post" })),
    ).rejects.toThrow();
    await expect(fetch("blob:https://example.org/abc")).rejects.toThrow();
    await expect(fetch("data:text/plain,hello")).rejects.toThrow();
    expect(asks).not.toHaveBeenCalled();
    expect(owns(ADDRESS)).toBe(false);
  });

  it("asks the server for nothing once the asker has let go", async () => {
    const asker = new AbortController();
    const fetcher = vi.fn<typeof fetch>(() => {
      asker.abort();
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch } = webOrServer(fetcher, asks, () => true);
    await expect(fetch(ADDRESS, { signal: asker.signal })).rejects.toThrow(
      "Aborted",
    );
    expect(asks).not.toHaveBeenCalled();
  });

  it("gives the asker's own abort while the server reads, not the page's failure", async () => {
    const asker = new AbortController();
    const abort = new DOMException("Aborted", "AbortError");
    const fetcher = vi.fn<typeof fetch>(refused);
    const asks = vi.fn<Asks>(() => Promise.reject(abort));
    const { fetch } = webOrServer(fetcher, asks, () => true);
    await expect(fetch(ADDRESS, { signal: asker.signal })).rejects.toBe(abort);
  });

  it("asks the server for nothing where it cannot be asked", async () => {
    const failure = new TypeError("Failed to fetch");
    const fetcher = vi.fn<typeof fetch>(() => Promise.reject(failure));
    const asks = vi.fn<Asks>(async () => passed);
    let can = false;
    const { fetch } = webOrServer(fetcher, asks, () => can);
    await expect(fetch(ADDRESS)).rejects.toBe(failure);
    expect(asks).not.toHaveBeenCalled();
    // And once it can no longer be asked, the web is all there is again.
    can = true;
    await fetch(ADDRESS);
    can = false;
    await expect(fetch(ADDRESS)).rejects.toBe(failure);
    expect(asks).toHaveBeenCalledOnce();
  });

  it("owns a refusal of what it is asking for, whole or by its origin alone", async () => {
    let fail: (error: unknown) => void = () => undefined;
    const fetcher = vi.fn<typeof fetch>(
      () => new Promise<Response>((_answered, failed) => (fail = failed)),
    );
    const asks = vi.fn<Asks>(async () => passed);
    const { fetch, owns } = webOrServer(fetcher, asks, () => true);
    const other = `${ORIGIN}/stream/master.m3u8`;
    expect(owns(ADDRESS)).toBe(false);
    const asking = fetch(`${ADDRESS}#canvas`);
    // As the browser names it, while the request is on its way and once it has failed.
    expect(owns(ADDRESS)).toBe(true);
    expect(owns(ORIGIN)).toBe(true);
    expect(owns(`${ORIGIN}/`)).toBe(true);
    // Another request to the same origin is someone else's: a stream's player, say.
    expect(owns(other)).toBe(false);
    expect(owns(PICTURES)).toBe(false);
    expect(owns("blob")).toBe(false);
    expect(owns("")).toBe(false);
    fail(new TypeError("Failed to fetch"));
    await asking;
    expect(owns(ADDRESS)).toBe(true);
    expect(owns(other)).toBe(false);
  });
});

describe("pictures the page's elements load", () => {
  const PNG = "iVBORw0KGgo=";
  const picture: Passed = { status: 200, type: "image/png", blob: PNG };
  const DATA = `data:image/png;base64,${PNG}`;
  let stop = () => {};

  /** An image on the page, as one of Clover's elements has it, with what it heard. */
  const image = (src = PICTURE) => {
    const img = document.createElement("img");
    const heard: string[] = [];
    img.addEventListener("error", () => heard.push("error"));
    img.addEventListener("load", () => heard.push("load"));
    img.src = src;
    document.body.append(img);
    return { img, heard };
  };
  /** What a browser tells an image: it could not load, or it has. */
  const fails = (img: HTMLImageElement) =>
    img.dispatchEvent(new Event("error"));
  const loads = (img: HTMLImageElement) => img.dispatchEvent(new Event("load"));
  const settle = () => new Promise((done) => setTimeout(done, 0));

  beforeEach(() => {
    document.body.innerHTML = "";
  });
  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
  });

  it("asks the server for one that failed, before Clover hears, and gives the image what came", async () => {
    const asks = vi.fn<Asks>(async () => picture);
    stop = imagesThroughServer(document, asks, () => true);
    const { img, heard } = image();
    fails(img);
    // Out of sight meanwhile, so no broken picture shows.
    expect(img.hasAttribute(ASKING)).toBe(true);
    expect(heard).toEqual([]);
    expect(asks).toHaveBeenCalledOnce();
    expect(asks).toHaveBeenCalledWith(PICTURE);
    await settle();
    expect(img.src).toBe(DATA);
    expect(img.hasAttribute(ASKING)).toBe(true);
    loads(img);
    expect(img.hasAttribute(ASKING)).toBe(false);
    // Clover hears that it loaded, and never that it failed.
    expect(heard).toEqual(["load"]);
  });

  it("gives a picture's type without what follows it, and none where there is none", async () => {
    const asks = vi.fn<Asks>();
    stop = imagesThroughServer(document, asks, () => true);
    asks.mockResolvedValueOnce({
      ...picture,
      type: "image/svg+xml; charset=utf-8",
    });
    const first = image();
    fails(first.img);
    await settle();
    expect(first.img.src).toBe(`data:image/svg+xml;base64,${PNG}`);
    asks.mockResolvedValueOnce({ ...picture, type: "" });
    const second = image(`${PICTURE}?2`);
    fails(second.img);
    await settle();
    expect(second.img.src).toBe(`data:application/octet-stream;base64,${PNG}`);
  });

  it("tells Clover where nothing came, as the browser would have, and asks no more", async () => {
    const asks = vi.fn<Asks>();
    stop = imagesThroughServer(document, asks, () => true);
    for (const answer of [
      () => Promise.reject(new NotPassed("unreachable")),
      async () => ({ ...picture, status: 404 }),
      async () => ({ ...picture, blob: "" }),
    ]) {
      asks.mockImplementationOnce(answer);
      const { img, heard } = image(`${PICTURE}?${asks.mock.calls.length}`);
      fails(img);
      expect(heard).toEqual([]);
      await settle();
      expect(heard).toEqual(["error"]);
      expect(img.hasAttribute(ASKING)).toBe(false);
      expect(img.src).toBe(`${PICTURE}?${asks.mock.calls.length - 1}`);
      // Asked for again, Clover hears at once.
      const asked = asks.mock.calls.length;
      fails(img);
      expect(heard).toEqual(["error", "error"]);
      expect(asks).toHaveBeenCalledTimes(asked);
    }
  });

  it("leaves to Clover what is not a picture on the web, or cannot be asked for", async () => {
    const asks = vi.fn<Asks>(async () => picture);
    let can = true;
    stop = imagesThroughServer(document, asks, () => can);
    for (const src of [DATA, "blob:https://example.org/abc", ""]) {
      const { img, heard } = image(src);
      fails(img);
      expect(heard, src).toEqual(["error"]);
    }
    can = false;
    const { img, heard } = image();
    fails(img);
    expect(heard).toEqual(["error"]);
    expect(img.hasAttribute(ASKING)).toBe(false);
    expect(asks).not.toHaveBeenCalled();
    // Anything else that fails to load is not a picture's failure.
    const video = document.createElement("video");
    const failed = vi.fn();
    video.addEventListener("error", failed);
    document.body.append(video);
    video.dispatchEvent(new Event("error"));
    expect(failed).toHaveBeenCalledOnce();
  });

  it("gives a picture asked for again what it kept, with no word to the server", async () => {
    const asks = vi.fn<Asks>(async () => picture);
    stop = imagesThroughServer(document, asks, () => true);
    const first = image();
    fails(first.img);
    await settle();
    loads(first.img);
    const second = image();
    fails(second.img);
    expect(second.img.src).toBe(DATA);
    expect(second.heard).toEqual([]);
    expect(asks).toHaveBeenCalledOnce();
  });

  it("gives the image nothing of an address Clover has moved it on from", async () => {
    let answer: (passed: Passed) => void = () => undefined;
    const asks = vi.fn<Asks>(
      () => new Promise((answered) => (answer = answered)),
    );
    stop = imagesThroughServer(document, asks, () => true);
    const { img, heard } = image();
    fails(img);
    const next = `${PICTURES}/iiif/3/def/full/200,/0/default.jpg`;
    img.src = next;
    answer(picture);
    await settle();
    expect(img.src).toBe(next);
    // The one it moved on to loaded from the web: nothing is left hiding it.
    loads(img);
    expect(img.hasAttribute(ASKING)).toBe(false);
    expect(heard).toEqual(["load"]);
  });

  it("tries a blob: address where a data: one did not show, and that way first from then on", async () => {
    const made: Blob[] = [];
    const revoked: string[] = [];
    vi.stubGlobal(
      "URL",
      Object.assign(URL, {
        createObjectURL: (blob: Blob) =>
          `blob:https://app.test/${made.push(blob)}`,
        revokeObjectURL: (address: string) => void revoked.push(address),
      }),
    );
    const asks = vi.fn<Asks>(async () => picture);
    stop = imagesThroughServer(document, asks, () => true);
    const { img, heard } = image();
    fails(img);
    await settle();
    expect(img.src).toBe(DATA);
    // The page's policy takes no `data:` picture: the browser says it failed.
    fails(img);
    expect(heard).toEqual([]);
    expect(img.src).toBe("blob:https://app.test/1");
    expect(made[0].type).toBe("image/png");
    expect(img.hasAttribute(ASKING)).toBe(true);
    loads(img);
    expect(heard).toEqual(["load"]);
    expect(img.hasAttribute(ASKING)).toBe(false);
    // Loaded, the image holds the picture: its address is let go of.
    expect(revoked).toEqual(["blob:https://app.test/1"]);

    const next = image(`${PICTURE}?2`);
    fails(next.img);
    await settle();
    expect(next.img.src).toBe("blob:https://app.test/2");
  });

  it("tells Clover where what was passed on did not show either way", async () => {
    vi.stubGlobal(
      "URL",
      Object.assign(URL, {
        createObjectURL: () => "blob:https://app.test/1",
        revokeObjectURL: () => undefined,
      }),
    );
    const asks = vi.fn<Asks>(async () => picture);
    stop = imagesThroughServer(document, asks, () => true);
    const { img, heard } = image();
    fails(img);
    await settle();
    fails(img);
    expect(img.src).toBe("blob:https://app.test/1");
    fails(img);
    // The address Clover gave it is back, and fails as it did: Clover hears of that.
    expect(img.src).toBe(PICTURE);
    expect(img.hasAttribute(ASKING)).toBe(false);
    expect(heard).toEqual([]);
    fails(img);
    expect(heard).toEqual(["error"]);
    expect(asks).toHaveBeenCalledOnce();
  });

  it("stops following the page's pictures when stopped", () => {
    const asks = vi.fn<Asks>(async () => picture);
    imagesThroughServer(document, asks, () => true)();
    const { img, heard } = image();
    fails(img);
    expect(heard).toEqual(["error"]);
    expect(asks).not.toHaveBeenCalled();
  });
});
