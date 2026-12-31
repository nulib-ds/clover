import { lookup } from "node:dns";
import {
  createServer,
  type IncomingHttpHeaders,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo, LookupFunction } from "node:net";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { Refused } from "./engine";
import {
  ALLOW_FLAG,
  guardedFetch,
  isLinkLocal,
  isPublicAddress,
  linkLocal,
  MOST_REDIRECTS,
  NotPublic,
  notOnTheWeb,
  notPublic,
  originOf,
  publicLookup,
  REDIRECTS_OFF_THE_WEB,
  USER_AGENT,
} from "./guard";

/*
 * No test here reaches the network: what is read is a server of the test's own, on this
 * computer, which is exactly what the guard refuses unless its origin is allowed; and a
 * name's addresses are a stand-in's wherever a public one is wanted.
 */
vi.mock("node:dns", async (original) => {
  const dns = await original<typeof import("node:dns")>();
  return { ...dns, lookup: vi.fn(dns.lookup) };
});

const BODY = JSON.stringify({ type: "Manifest", words: "ĉiuj ŝanĝoj" });

interface Asked {
  method?: string;
  url?: string;
  headers: IncomingHttpHeaders;
}

let server: Server;
let origin: string;
let asked: Asked[] = [];
/** Resolved as each request the server holds open is closed from the other end. */
let closed: Promise<void>[] = [];

const send = (
  response: ServerResponse,
  body: string | Buffer,
  headers: Record<string, string> = {},
  status = 200,
) => {
  response.writeHead(status, {
    "content-type": "application/json",
    "content-length":
      typeof body === "string" ? Buffer.byteLength(body) : body.length,
    ...headers,
  });
  response.end(body);
};

beforeAll(async () => {
  server = createServer((request, response) => {
    asked.push({
      method: request.method,
      url: request.url,
      headers: request.headers,
    });
    const url = new URL(request.url ?? "/", "http://local.test");
    const held = () =>
      closed.push(new Promise((done) => response.on("close", () => done())));
    switch (url.pathname) {
      case "/manifest.json":
        return send(response, BODY);
      case "/gzip":
        return send(response, gzipSync(BODY), { "content-encoding": "gzip" });
      case "/deflate":
        return send(response, deflateSync(BODY), {
          "content-encoding": "deflate",
        });
      case "/br":
        return send(response, brotliCompressSync(BODY), {
          "content-encoding": "br",
        });
      case "/missing":
        return send(response, JSON.stringify({ error: "Not here" }), {}, 404);
      case "/empty":
        response.writeHead(204);
        return response.end();
      case "/redirect":
        response.writeHead(Number(url.searchParams.get("status") ?? 302), {
          location: url.searchParams.get("to") ?? "/manifest.json",
        });
        return response.end();
      case "/loop": {
        const turn = Number(url.searchParams.get("turn") ?? 0);
        response.writeHead(302, { location: `/loop?turn=${turn + 1}` });
        return response.end();
      }
      case "/slow":
        // Never answered.
        return held();
      case "/drip":
        // Answered, and its body begun, never ended.
        held();
        response.writeHead(200, { "content-type": "application/json" });
        return response.write('{"type":');
      default:
        return send(response, "{}", {}, 500);
    }
  });
  await new Promise<void>((listening) =>
    server.listen(0, "127.0.0.1", listening),
  );
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
});

beforeEach(() => {
  asked = [];
  closed = [];
  vi.mocked(lookup).mockClear();
});

/** What a `fetch` refused with, or nothing if it did not refuse. */
const refusalOf = async (answer: Promise<Response>) => {
  try {
    await answer;
  } catch (error) {
    if (error instanceof Refused) return error.message;
    throw error;
  }
  return undefined;
};

/** A name's addresses, for the next lookup, in place of the network's answer. */
const resolveTo = (...addresses: string[]) =>
  vi.mocked(lookup).mockImplementationOnce(((
    _hostname: string,
    options: { all?: boolean },
    callback: (...result: unknown[]) => void,
  ) => {
    const found = addresses.map((address) => ({
      address,
      family: address.includes(":") ? 6 : 4,
    }));
    if (options.all) callback(null, found);
    else callback(null, found[0].address, found[0].family);
  }) as unknown as typeof lookup);

describe("the addresses of the public web", () => {
  it.each([
    "8.8.8.8",
    "1.1.1.1",
    "129.105.136.48",
    "172.15.255.255",
    "172.32.0.1",
    "100.63.255.255",
    "100.128.0.1",
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
    "2a00:1450:4001:81b::200e",
    // A public IPv4 address, as IPv6 writes one.
    "::ffff:8.8.8.8",
    "::ffff:808:808",
    "64:ff9b::808:808",
    "64:ff9b::8.8.8.8",
  ])("%s is one", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    // This computer.
    "127.0.0.1",
    "127.255.255.254",
    "0.0.0.0",
    "::1",
    "::",
    // A private network.
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "100.64.0.1",
    "fc00::1",
    "fd12:3456:789a::1",
    // The link, where a cloud's metadata answers.
    "169.254.169.254",
    "fe80::1",
    "fe80::1%en0",
    "fec0::1",
    // Set aside: protocols, documentation, benchmarks, 6to4, Teredo, discard.
    "192.0.0.1",
    "192.0.2.1",
    "192.88.99.1",
    "198.18.0.1",
    "198.51.100.1",
    "203.0.113.1",
    "100::1",
    "2001::1",
    "2001:2::1",
    "2001:10::1",
    "2001:db8::1",
    "2002:7f00:1::1",
    "3fff::1",
    "5f00::1",
    "64:ff9b:1::1",
    // Many at once, and none.
    "224.0.0.1",
    "239.255.255.250",
    "255.255.255.255",
    "240.0.0.1",
    "ff02::1",
    // A private IPv4 address, as IPv6 writes one.
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:10.0.0.1",
    "::ffff:169.254.169.254",
    "64:ff9b::7f00:1",
    "64:ff9b::10.0.0.1",
    "::127.0.0.1",
    "::ffff:0:127.0.0.1",
    // Not an address at all.
    "localhost",
    "example.org",
    "",
  ])("%s is not", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each([
    "169.254.169.254",
    "169.254.0.1",
    "fe80::1",
    "fe80::1%en0",
    "febf::1",
    "fd00:ec2::254",
    "100.100.100.200",
    "::ffff:169.254.169.254",
    "64:ff9b::a9fe:a9fe",
  ])("%s is link-local, or a cloud's metadata address", (address) => {
    expect(isLinkLocal(address)).toBe(true);
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each([
    "127.0.0.1",
    "10.0.0.1",
    "100.64.0.1",
    "fd00:ec2::253",
    "fec0::1",
    "8.8.8.8",
    "metadata.google.internal",
  ])("%s is not link-local", (address) => {
    expect(isLinkLocal(address)).toBe(false);
  });
});

describe("an origin to allow", () => {
  it.each([
    ["http://localhost:3000", "http://localhost:3000"],
    ["http://localhost:3000/", "http://localhost:3000"],
    ["HTTP://LocalHost:3000", "http://localhost:3000"],
    ["http://127.0.0.1:80", "http://127.0.0.1"],
    ["https://dev.example.org", "https://dev.example.org"],
    ["http://[::1]:8080", "http://[::1]:8080"],
  ])("%s is %s", (given, expected) => {
    expect(originOf(given)).toBe(expected);
  });

  it.each([
    "localhost:3000",
    "localhost",
    "http://localhost:3000/docs",
    "http://localhost:3000/?q=1",
    "http://localhost:3000/#top",
    "http://user:secret@localhost:3000",
    "ftp://localhost",
    "*",
    "",
  ])("%s is not one, and says what one is", (given) => {
    expect(() => originOf(given)).toThrow(ALLOW_FLAG);
    expect(() => originOf(given)).toThrow("http://localhost:3000");
  });
});

describe("a name's addresses", () => {
  const resolved = (name: string, options: { all?: boolean } = {}) =>
    new Promise<unknown[]>((done) =>
      (publicLookup("No.") as LookupFunction)(
        name,
        options,
        (...result: unknown[]) => done(result),
      ),
    );

  it("are given where every one is public", async () => {
    resolveTo("8.8.8.8", "2606:4700:4700::1111");
    expect(await resolved("iiif.test", { all: true })).toEqual([
      null,
      [
        { address: "8.8.8.8", family: 4 },
        { address: "2606:4700:4700::1111", family: 6 },
      ],
    ]);
    resolveTo("8.8.8.8", "2606:4700:4700::1111");
    expect(await resolved("iiif.test")).toEqual([null, "8.8.8.8", 4]);
  });

  it("are refused where any one is not, in the words given", async () => {
    resolveTo("8.8.8.8", "10.0.0.1");
    const [error, addresses] = await resolved("two-faced.test", { all: true });
    expect(error).toBeInstanceOf(NotPublic);
    expect(error).toBeInstanceOf(Refused);
    expect((error as Error).message).toBe("No.");
    expect(addresses).toEqual([]);
  });

  it("are refused in the words for the address found, a link-local one first", async () => {
    resolveTo("10.0.0.1", "169.254.169.254");
    const said = await new Promise<unknown[]>((done) =>
      (publicLookup((address) => `Not ${address}.`) as LookupFunction)(
        "metadata.test",
        { all: true },
        (...result: unknown[]) => done(result),
      ),
    );
    expect((said[0] as Error).message).toBe("Not 169.254.169.254.");
  });

  it("are every address the name has, whichever one was asked for", async () => {
    resolveTo("8.8.8.8");
    await resolved("iiif.test");
    expect(vi.mocked(lookup).mock.calls[0][1]).toMatchObject({ all: true });
  });

  it("pass on a name that has none", async () => {
    vi.mocked(lookup).mockImplementationOnce(((
      _hostname: string,
      _options: unknown,
      callback: (error: Error) => void,
    ) =>
      callback(
        Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" }),
      )) as unknown as typeof lookup);
    const [error] = await resolved("nowhere.test");
    expect(error).not.toBeInstanceOf(Refused);
    expect((error as NodeJS.ErrnoException).code).toBe("ENOTFOUND");
  });
});

describe("a guarded fetch", () => {
  it("reads nothing of this computer or a private network by number, and connects to none", async () => {
    const fetch = guardedFetch();
    for (const address of [
      `${origin}/manifest.json`,
      `http://[::1]:${new URL(origin).port}/manifest.json`,
      // 127.0.0.1, as a number and in hexadecimal.
      `http://2130706433:${new URL(origin).port}/manifest.json`,
      `http://0x7f.1:${new URL(origin).port}/manifest.json`,
      "http://10.0.0.1/manifest.json",
      "http://192.168.1.1/manifest.json",
      "https://[fd00::1]/manifest.json",
    ])
      expect(await refusalOf(fetch(address)), address).toBe(
        notPublic(new URL(address).origin),
      );
    expect(asked).toEqual([]);
    // Judged by its number: nothing was looked up.
    expect(lookup).not.toHaveBeenCalled();
  });

  it("never offers to allow a link-local address, where a cloud keeps its instance metadata", async () => {
    for (const address of [
      "http://169.254.169.254/latest/meta-data/",
      "http://[fd00:ec2::254]/latest/meta-data/",
      "http://100.100.100.200/latest/meta-data/",
      "http://[::ffff:169.254.169.254]/latest/meta-data/",
    ])
      for (const hosted of [false, true]) {
        const said = await refusalOf(guardedFetch({ hosted })(address));
        expect(said, address).toBe(linkLocal(new URL(address).origin));
        expect(said).not.toMatch(/npx|allow|JSON/);
      }
    // By a name that answers with one.
    resolveTo("169.254.169.254");
    const named = "http://metadata.test/computeMetadata/v1/";
    expect(await refusalOf(guardedFetch()(named))).toBe(
      linkLocal("http://metadata.test"),
    );
    expect(asked).toEqual([]);
  });

  it("offers no flag on the service for everyone, which nobody starts", async () => {
    const address = `${origin}/manifest.json`;
    const said = await refusalOf(guardedFetch({ hosted: true })(address));
    expect(said).toBe(notOnTheWeb(origin));
    expect(said).toMatch(/this computer or a private network/);
    expect(said).not.toMatch(/npx|--allow-origin|as they start it/);
    expect(asked).toEqual([]);
  });

  it("reads none by name either", async () => {
    const address = `http://localhost:${new URL(origin).port}/manifest.json`;
    expect(await refusalOf(guardedFetch()(address))).toBe(
      notPublic(new URL(address).origin),
    );
    expect(asked).toEqual([]);
  });

  it("refuses a name with any address that is not public, and connects to none", async () => {
    // One name, a public address and this computer's: whichever it gave when asked.
    resolveTo("8.8.8.8", "127.0.0.1");
    const address = `http://two-faced.test:${new URL(origin).port}/manifest.json`;
    expect(await refusalOf(guardedFetch()(address))).toBe(
      notPublic(new URL(address).origin),
    );
    expect(asked).toEqual([]);
  });

  it("says how the user can have the origin read, by its flag", () => {
    expect(notPublic("http://localhost:3000")).toContain(
      `npx -y @nulib/clover@latest mcp ${ALLOW_FLAG} http://localhost:3000`,
    );
    expect(notPublic("http://localhost:3000")).toContain("the user");
  });

  it("reads an origin it was started with, as it is", async () => {
    const response = await guardedFetch({ allow: [origin] })(
      `${origin}/manifest.json`,
    );
    expect(response.ok).toBe(true);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.text()).toBe(BODY);
  });

  it("allows an origin whole, and no other", async () => {
    const port = new URL(origin).port;
    const fetch = guardedFetch({ allow: [`http://localhost:${port}`] });
    // The same server, by another origin.
    expect(await refusalOf(fetch(`${origin}/manifest.json`))).toBe(
      notPublic(origin),
    );
    expect(asked).toEqual([]);
  });

  it("asks as a page does, with nothing of the user's, and says what it is", async () => {
    await guardedFetch({ allow: [origin] })(`${origin}/manifest.json`, {
      credentials: "include",
      headers: { authorization: "Bearer secret", cookie: "session=secret" },
      referrer: "https://example.org/private",
    });
    expect(asked).toHaveLength(1);
    const [{ method, headers }] = asked;
    expect(method).toBe("GET");
    expect(headers.accept).toBe("*/*");
    // Its name, its version, and where its makers are found.
    expect(headers["user-agent"]).toMatch(
      /^clover-mcp\/\d+\.\d+\.\d+\S* \(https:\/\/clover\.iiif\.library\.northwestern\.edu\)$/,
    );
    expect(headers["user-agent"]).toBe(USER_AGENT);
    expect(headers).not.toHaveProperty("cookie");
    expect(headers).not.toHaveProperty("authorization");
    expect(headers).not.toHaveProperty("referer");
    expect(headers).not.toHaveProperty("origin");
    // But the site a page would ask from, where that is what is asked about (`closed.ts`).
    await guardedFetch({ allow: [origin] })(`${origin}/manifest.json`, {
      headers: { origin: "https://example.org", cookie: "session=secret" },
    });
    expect(asked[1].headers.origin).toBe("https://example.org");
    expect(asked[1].headers).not.toHaveProperty("cookie");
  });

  it("asks for the types its caller names, and sends on nothing else of the caller's", async () => {
    const accept = "application/ld+json, application/json";
    await guardedFetch({ allow: [origin] })(`${origin}/manifest.json`, {
      headers: {
        accept,
        authorization: "Bearer secret",
        cookie: "session=secret",
        "if-none-match": '"abc"',
        // A part of a file is sent on only as one: its first byte and its last.
        range: "bytes=0-10, 20-30",
        "x-other": "1",
      },
    });
    // And across a redirect, as a page's request does.
    await guardedFetch({ allow: [origin] })(`${origin}/redirect`, {
      headers: { accept },
    });
    expect(asked).toHaveLength(3);
    for (const { headers } of asked) {
      expect(headers.accept).toBe(accept);
      expect(Object.keys(headers).sort()).toEqual([
        "accept",
        "accept-encoding",
        "connection",
        "host",
        "user-agent",
      ]);
    }
  });

  it("asks for the part of a file its caller names, as the file's own bytes", async () => {
    const fetch = guardedFetch({ allow: [origin] });
    await fetch(`${origin}/manifest.json`, {
      headers: { range: "bytes=100-4194403", cookie: "session=secret" },
    });
    // Across a redirect too, as a player's request is.
    await fetch(`${origin}/redirect`, { headers: { range: "bytes=0-0" } });
    expect(asked.map(({ headers }) => headers.range)).toEqual([
      "bytes=100-4194403",
      "bytes=0-0",
      "bytes=0-0",
    ]);
    for (const { headers } of asked) {
      // A part of a packed copy would not be a part of the file.
      expect(headers["accept-encoding"]).toBe("identity");
      expect(headers).not.toHaveProperty("cookie");
    }
    asked = [];
    // Anything else a `Range` header may hold is not sent on at all.
    for (const range of [
      "bytes=0-",
      "bytes=-500",
      "bytes=0-5,10-15",
      "items=0-5",
      "bytes=0-5\r\nx-other: 1",
    ]) {
      await fetch(`${origin}/manifest.json`, { headers: { range } }).catch(
        () => undefined,
      );
    }
    for (const { headers } of asked) {
      expect(headers).not.toHaveProperty("range");
      expect(headers["accept-encoding"]).toBe("gzip, deflate, br");
    }
  });

  it.each(["gzip", "deflate", "br"])(
    "reads an answer packed as %s",
    async (packed) => {
      const response = await guardedFetch({ allow: [origin] })(
        `${origin}/${packed}`,
      );
      expect(await response.text()).toBe(BODY);
      // They would describe the answer as it was sent, not as it is read.
      expect(response.headers.has("content-encoding")).toBe(false);
      expect(response.headers.has("content-length")).toBe(false);
    },
  );

  it("gives an answer's status as it came", async () => {
    const fetch = guardedFetch({ allow: [origin] });
    const missing = await fetch(`${origin}/missing`);
    expect([missing.ok, missing.status]).toEqual([false, 404]);
    expect(await missing.json()).toEqual({ error: "Not here" });
    const empty = await fetch(`${origin}/empty`);
    expect([empty.status, empty.body]).toEqual([204, null]);
  });

  it.each([301, 302, 303, 307, 308])(
    "follows a %s redirect, to an address beside the first",
    async (status) => {
      const response = await guardedFetch({ allow: [origin] })(
        `${origin}/redirect?status=${status}&to=${encodeURIComponent("/manifest.json")}`,
      );
      expect(await response.text()).toBe(BODY);
      expect(asked.map(({ url }) => url?.split("?")[0])).toEqual([
        "/redirect",
        "/manifest.json",
      ]);
    },
  );

  it("says where an answer came from: the address asked for, or the one a redirect led to", async () => {
    const fetch = guardedFetch({ allow: [origin] });
    const asked = await fetch(`${origin}/manifest.json`);
    expect(asked.url).toBe(`${origin}/manifest.json`);
    expect(await asked.text()).toBe(BODY);
    const moved = await fetch(
      `${origin}/redirect?to=${encodeURIComponent("/manifest.json")}`,
    );
    expect(moved.url).toBe(`${origin}/manifest.json`);
    expect(await moved.text()).toBe(BODY);
  });

  it("holds each redirect to the same rule, and never repeats where one led", async () => {
    const fetch = guardedFetch({ allow: [origin] });
    for (const to of [
      "http://127.0.0.2/secret.json",
      "http://10.0.0.1/secret.json",
      "http://169.254.169.254/latest/meta-data/",
      `http://localhost:${new URL(origin).port}/manifest.json`,
    ]) {
      asked = [];
      const refusal = await refusalOf(
        fetch(`${origin}/redirect?to=${encodeURIComponent(to)}`),
      );
      expect(refusal, to).toBe(REDIRECTS_OFF_THE_WEB);
      expect(refusal).not.toContain(new URL(to).hostname);
      expect(refusal).not.toContain(ALLOW_FLAG);
      // The redirect was read, and what it led to never asked.
      expect(asked.map(({ url }) => url?.split("?")[0])).toEqual(["/redirect"]);
    }
  });

  it("follows no redirect off the web's two schemes", async () => {
    expect(
      await refusalOf(
        guardedFetch({ allow: [origin] })(
          `${origin}/redirect?to=${encodeURIComponent("file:///etc/passwd")}`,
        ),
      ),
    ).toBe("Only an http: or https: address is read.");
  });

  it(`follows ${MOST_REDIRECTS} redirects and no more`, async () => {
    expect(
      await refusalOf(guardedFetch({ allow: [origin] })(`${origin}/loop`)),
    ).toBe(`The resource redirected more than ${MOST_REDIRECTS} times.`);
    expect(asked).toHaveLength(MOST_REDIRECTS + 1);
  });

  it("reads only http: and https:, and no address with a password in it", async () => {
    const fetch = guardedFetch({ allow: [origin] });
    expect(await refusalOf(fetch("file:///etc/passwd"))).toBe(
      "Only an http: or https: address is read.",
    );
    expect(
      await refusalOf(
        fetch(`http://user:secret@127.0.0.1:${new URL(origin).port}/`),
      ),
    ).toBe("An address with a user name or a password in it is not read.");
    expect(asked).toEqual([]);
  });

  it("stops asking when its caller does, and lets go of the connection", async () => {
    const caller = new AbortController();
    const answer = guardedFetch({ allow: [origin] })(`${origin}/slow`, {
      signal: caller.signal,
    });
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    caller.abort();
    await expect(answer).rejects.toMatchObject({ name: "AbortError" });
    await Promise.all(closed);
    expect(closed).toHaveLength(1);
  });

  it("stops reading an answer when its caller does, and lets go of the connection", async () => {
    const caller = new AbortController();
    const response = await guardedFetch({ allow: [origin] })(`${origin}/drip`, {
      signal: caller.signal,
    });
    const reader = response.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toBe('{"type":');
    caller.abort();
    await expect(reader.read()).rejects.toThrow();
    await Promise.all(closed);
    expect(closed).toHaveLength(1);
  });
});
