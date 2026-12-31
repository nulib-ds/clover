/*
 * Which addresses the ready server reads. An agent hands `clover_suggest_layout` an
 * address, and the server itself fetches it, on the machine and the network of whoever
 * runs it, where a page's `fetch` would be held by the browser. So this `fetch` keeps to
 * the public web: no address of this computer or of a private network, by name or by
 * number, checked where the connection is made (the lookup a request resolves its host
 * with, so a name cannot answer one way to a check and another to the request) and again
 * at each redirect. An origin the server was started with (`--allow-origin`, a
 * development server's) is read as it is.
 *
 * It is over `node:http` and `node:https`, since the `fetch` Node gives takes no lookup
 * of its caller's, and it adds no dependency. It answers with a `Response`, as the docs'
 * reader takes one (`readResource`, which holds how long it waits and how much it reads,
 * and lets go of the connection through the signal it gives), and says why it will not
 * read an address by throwing the reader's `Refused`.
 */
import { type LookupAddress, lookup as resolve } from "node:dns";
import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { pipeline, Readable } from "node:stream";
import zlib from "node:zlib";
import { pageAddress, Refused } from "./engine";

declare const __CLOVER_VERSION__: string;

/** The flag that names an origin to read besides the public web. */
export const ALLOW_FLAG = "--allow-origin";

/**
 * The server as `npx` starts it, from the release, `clover mcp`. For a package named
 * alone, `npx` runs the copy a project has installed, if it has one, and Clover 4.14 and
 * earlier have no command: named by its tag, the release is fetched wherever it starts.
 */
export const NPX_START = "npx -y @nulib/clover@latest mcp";

/** How many redirects are followed, each held to the same rule. */
export const MOST_REDIRECTS = 5;

/**
 * What an agent is told of an address it gave that is not on the public web, on a server
 * a person starts: why, and how the user can have its origin read, which is theirs to
 * choose.
 */
export const notPublic = (origin: string): string =>
  `${origin} is on this computer or a private network, and this server reads only the public web, ` +
  `unless the user allows an origin as they start it: ${NPX_START} ${ALLOW_FLAG} ${origin}`;

/**
 * And on the service for everyone, which nobody starts, so no flag is offered: why, and
 * what can be given instead (2026-12-18).
 */
export const notOnTheWeb = (origin: string): string =>
  `${origin} is on this computer or a private network, and this server reads only the public web: give the resource itself as JSON, or an address on the public web.`;

/**
 * And of a link-local address, where a cloud keeps its instance metadata, on any server:
 * why, and never how to allow its origin, which no one should (2026-12-18).
 */
export const linkLocal = (origin: string): string =>
  `${origin} is a link-local address, as a cloud's instance metadata is, and this server reads only the public web.`;

/**
 * A refusal of an address off the public web, as the viewer app is told one: "private"
 * (`web.ts`). Its words are the refusal, as any `Refused`'s are.
 */
export class NotPublic extends Refused {}

/**
 * And of one a resource redirects to. Where it leads is the resource's word, not the
 * agent's, so it is neither repeated nor offered to be allowed.
 */
export const REDIRECTS_OFF_THE_WEB =
  "The resource redirects to an address on this computer or a private network, which this server does not read.";

/*
 * The addresses that are not the public web's, from IANA's special-purpose registries.
 * IPv4: each block listed. IPv6: everything outside global unicast (2000::/3), and the
 * blocks inside it set aside for protocols, documentation and 6to4.
 */
const SPECIAL_4: [network: string, prefix: number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];
const SPECIAL_6: [network: string, prefix: number][] = [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
];

const special = new BlockList();
for (const [network, prefix] of SPECIAL_4)
  special.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of SPECIAL_6)
  special.addSubnet(network, prefix, "ipv6");

/*
 * The link-local blocks, where a cloud keeps what it tells the machines it runs (their
 * instance metadata, 169.254.169.254), and the clouds' metadata addresses outside them:
 * AWS's over IPv6, and Alibaba Cloud's.
 */
const linkLocals = new BlockList();
linkLocals.addSubnet("169.254.0.0", 16, "ipv4");
linkLocals.addAddress("100.100.100.200", "ipv4");
linkLocals.addSubnet("fe80::", 10, "ipv6");
linkLocals.addAddress("fd00:ec2::254", "ipv6");

/** An IPv6 address, its syntax already checked, as its eight groups. */
const groupsOf = (address: string): number[] => {
  let text = address;
  const tailAt = text.lastIndexOf(":") + 1;
  const tail = text.slice(tailAt);
  // An IPv4 address written as its last two groups: ::ffff:192.0.2.1.
  if (tail.includes(".")) {
    const [a, b, c, d] = tail.split(".").map(Number);
    text = `${text.slice(0, tailAt)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, rest] = text.split("::");
  const before = head ? head.split(":") : [];
  const after = rest ? rest.split(":") : [];
  const between = rest === undefined ? 0 : 8 - before.length - after.length;
  return [...before, ...Array<string>(between).fill("0"), ...after].map(
    (group) => parseInt(group, 16),
  );
};

/**
 * The IPv4 address an IPv6 one stands for, which is then the one to judge: mapped
 * (::ffff:0:0/96), or reached through NAT64 (64:ff9b::/96), as a network with no IPv4 of
 * its own gives every IPv4 host.
 */
const standsFor = (groups: number[]): string | undefined => {
  const zero = (from: number, to: number) =>
    groups.slice(from, to).every((group) => group === 0);
  const mapped = zero(0, 5) && groups[5] === 0xffff;
  const nat64 = groups[0] === 0x64 && groups[1] === 0xff9b && zero(2, 6);
  if (!mapped && !nat64) return undefined;
  const [high, low] = groups.slice(6);
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
};

/** Whether an address, by number, is on the public web. */
export const isPublicAddress = (address: string): boolean => {
  const family = isIP(address);
  if (family === 4) return !special.check(address, "ipv4");
  if (family !== 6) return false;
  // A zone names an interface of this computer: fe80::1%en0.
  const [bare] = address.split("%");
  const groups = groupsOf(bare);
  const inside = standsFor(groups);
  if (inside) return !special.check(inside, "ipv4");
  return (groups[0] & 0xe000) === 0x2000 && !special.check(bare, "ipv6");
};

/** Whether an address, by number, is link-local, or a cloud's metadata address. */
export const isLinkLocal = (address: string): boolean => {
  const family = isIP(address);
  if (family === 4) return linkLocals.check(address, "ipv4");
  if (family !== 6) return false;
  const [bare] = address.split("%");
  const inside = standsFor(groupsOf(bare));
  return inside
    ? linkLocals.check(inside, "ipv4")
    : linkLocals.check(bare, "ipv6");
};

/**
 * A lookup that gives a host's addresses only where every one of them is public: what a
 * request resolves its host with, so the address checked is the one connected to. It
 * refuses in the words given, or in those for the address found, a link-local one first.
 */
export const publicLookup =
  (refusal: string | ((address: string) => string)): LookupFunction =>
  (hostname, options, callback) => {
    resolve(hostname, { ...options, all: true }, (error, addresses) => {
      const found = addresses as LookupAddress[] | undefined;
      if (error || !found?.length)
        return callback(error ?? new Error(`${hostname} has no address.`), []);
      const off =
        found.find(({ address }) => isLinkLocal(address)) ??
        found.find(({ address }) => !isPublicAddress(address));
      if (off)
        return callback(
          new NotPublic(
            typeof refusal === "string" ? refusal : refusal(off.address),
          ),
          [],
        );
      if (options.all) callback(null, found);
      else callback(null, found[0].address, found[0].family);
    });
  };

/** An origin as `--allow-origin` takes one: a scheme, a host and a port, nothing after. */
export const originOf = (value: string): string => {
  let url: URL | undefined;
  try {
    url = new URL(value);
  } catch {
    url = undefined;
  }
  const plain =
    url &&
    (url.protocol === "http:" || url.protocol === "https:") &&
    url.pathname === "/" &&
    !url.search &&
    !url.hash &&
    !url.username &&
    !url.password;
  if (!url || !plain)
    throw new Error(
      `${ALLOW_FLAG} takes an origin, a scheme, a host and a port (http://localhost:3000), not "${value}".`,
    );
  return url.origin;
};

/**
 * How an address is to be resolved: as it is, for an origin allowed; else through the
 * public lookup. An address this server will not read at all is refused here. One a
 * redirect led to is held to the same rule, whichever address led to it. A refusal says
 * how to allow an origin only where a person starts the server, and never for a
 * link-local address.
 */
const lookupFor = (
  url: URL,
  allowed: ReadonlySet<string>,
  redirected: boolean,
  hosted: boolean,
): LookupFunction | undefined => {
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new Refused("Only an http: or https: address is read.");
  if (url.username || url.password)
    throw new Refused(
      "An address with a user name or a password in it is not read.",
    );
  if (allowed.has(url.origin)) return undefined;
  const refusal = (address: string) =>
    redirected
      ? REDIRECTS_OFF_THE_WEB
      : isLinkLocal(address)
        ? linkLocal(url.origin)
        : hosted
          ? notOnTheWeb(url.origin)
          : notPublic(url.origin);
  // A host given by number is connected to with no lookup, so it is judged here.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host)) throw new NotPublic(refusal(host));
  return publicLookup(refusal);
};

/**
 * What a request names itself: this package, its version, and where its makers are
 * found, as a publisher asks of software that reads it (Wikimedia's User-Agent policy:
 * a name, a version, and a contact), so a publisher can tell what is reading and reach
 * the people behind it rather than block it. The contact is Clover's site (Mat,
 * 2026-12-18: "use the northwestern.edu site url as it has a .edu and is more legit").
 */
export const USER_AGENT = `clover-mcp/${__CLOVER_VERSION__} (${pageAddress("")})`;

/*
 * What a request says of itself. It asks for any type, as a page's `fetch` does, so a
 * server that answers by type answers as it would to Clover on a page; and it names this
 * package (`USER_AGENT`).
 */
const HEADERS = {
  accept: "*/*",
  "accept-encoding": "gzip, deflate, br",
  "user-agent": USER_AGENT,
};

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const NO_BODY = new Set([204, 205, 304]);

/** A part of a file as a request asks for one: its first byte and its last. */
const RANGE = /^bytes=\d{1,15}-\d{1,15}$/;

/**
 * One request, with no redirect followed. A socket is used once: none is kept. It asks
 * for the types its caller names, where it names any, as the viewer app does for what
 * Clover asks for (`web.ts`): a publisher that answers by type then answers as it would
 * have to Clover on a page. And for the part of a file its caller names, as the app
 * does for a `Video` or a `Sound`: the file's own bytes then, never a packed copy's. And
 * as a page of the site its caller names (`origin`), to learn what a site lets another
 * read (`closed.ts`): some say it only to a request that names one, as Wellcome
 * Collection's does.
 */
const ask = (
  url: URL,
  lookup: LookupFunction | undefined,
  signal: AbortSignal | undefined,
  accept: string | undefined,
  range: string | undefined,
  origin: string | undefined,
) =>
  new Promise<IncomingMessage>((answered, failed) => {
    const { request } = url.protocol === "https:" ? https : http;
    const headers = {
      ...HEADERS,
      ...(accept && { accept }),
      ...(range && { range, "accept-encoding": "identity" }),
      ...(origin && { origin }),
    };
    request(url, { agent: false, headers, lookup, signal }, answered)
      .on("error", failed)
      .end();
  });

/** An answer's body as it was before it was packed to be sent. */
const unpacked = (answer: IncomingMessage): Readable => {
  const packed = `${answer.headers["content-encoding"] ?? ""}`
    .trim()
    .toLowerCase();
  const unpack =
    packed === "gzip" || packed === "x-gzip"
      ? zlib.createGunzip()
      : packed === "deflate"
        ? zlib.createInflate()
        : packed === "br"
          ? zlib.createBrotliDecompress()
          : undefined;
  // A failure of either stream ends the other, and whoever reads the body hears of it.
  return unpack ? pipeline(answer, unpack, () => {}) : answer;
};

/** An answer as a `Response`, its body read as it arrives. */
const responseOf = (answer: IncomingMessage): Response => {
  const status = answer.statusCode ?? 0;
  if (status < 200 || status > 599) {
    answer.destroy();
    throw new Error(`The server answered ${status}.`);
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries(answer.headers))
    for (const each of [value].flat()) {
      if (each === undefined) continue;
      try {
        headers.append(name, each);
      } catch {
        // A header a `Response` cannot hold is left out: none is needed to read a body.
      }
    }
  if (NO_BODY.has(status)) {
    answer.destroy();
    return new Response(null, { status, headers });
  }
  const body = unpacked(answer);
  if (body !== answer) {
    // They describe the body as it was sent, not as it is read here.
    headers.delete("content-encoding");
    headers.delete("content-length");
  }
  return new Response(Readable.toWeb(body) as unknown as BodyInit, {
    status,
    headers,
  });
};

/**
 * An answer that says where it came from, as a browser's does (`Response.url`): the
 * address asked for, or the last one a redirect led to. What a file names beside itself,
 * a playlist's parts say, is named against it.
 */
const cameFrom = (response: Response, url: URL): Response =>
  Object.defineProperty(response, "url", { value: url.href });

export interface GuardOptions {
  /** Origins to read as they are, besides the public web: a development server's. */
  allow?: readonly string[];
  /**
   * Whether this is the service for everyone (`hosted.ts`), which nobody starts, so a
   * refusal offers no flag to start it with.
   */
  hosted?: boolean;
}

/** A `fetch` that keeps to the addresses this server may read. */
export const guardedFetch = ({
  allow = [],
  hosted = false,
}: GuardOptions = {}): typeof globalThis.fetch => {
  const allowed = new Set(allow);
  return async (input, init) => {
    let url = new URL(input instanceof Request ? input.url : `${input}`);
    // Of what a caller sends with a request, only the types it takes are sent on, which
    // part of a file it asks for, and the site a page that asks would be on.
    const sent = new Headers(init?.headers);
    const accept = sent.get("accept") ?? undefined;
    const part = sent.get("range") ?? "";
    const range = RANGE.test(part) ? part : undefined;
    const origin = sent.get("origin") ?? undefined;
    for (let followed = 0; ; followed += 1) {
      const answer = await ask(
        url,
        lookupFor(url, allowed, followed > 0, hosted),
        init?.signal ?? undefined,
        accept,
        range,
        origin,
      );
      const location = REDIRECTS.has(answer.statusCode ?? 0)
        ? answer.headers.location
        : undefined;
      if (!location) return cameFrom(responseOf(answer), url);
      answer.destroy();
      if (followed === MOST_REDIRECTS)
        throw new Refused(
          `The resource redirected more than ${MOST_REDIRECTS} times.`,
        );
      url = new URL(location, url);
    }
  };
};
