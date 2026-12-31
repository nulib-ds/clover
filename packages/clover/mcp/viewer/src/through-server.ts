/*
 * What the page could not load, asked of the app's own server.
 *
 * A host frames the app under a Content Security Policy it writes itself. A server
 * declares the origins its app loads from, but a host may keep only some of them, and
 * IIIF comes from anywhere: a Manifest names an image server, which names nothing until
 * it is read. So nothing is declared ahead for an item, and no one names an origin by
 * hand. Where the page cannot load an address, the app asks the server that gave it its
 * view to read it, by a read of a resource, which a host passes on (`src/wire.ts`,
 * `src/web.ts`), or, through a host that passes no read on, as ChatGPT does not, by a
 * call of the server's tool for the app alone, which answers the same (`throughHost`),
 * and hands Clover the answer as the web gave it.
 *
 * Two things reach the web from Clover's elements. What Clover fetches (a Manifest, a
 * page of annotations, an image's sizes and its tiles, captions, a model) goes through
 * the `fetch` the app gives it, which tries the web first and the server where that
 * fails. A picture an `<img>` loads (a thumbnail, a logo, a placeholder) is the
 * browser's own request: where it fails, the app asks the server for it and gives the
 * element what came, in its address's place.
 *
 * A `Video` or a `Sound` by its file is the browser's own request too, made by a media
 * element (`media.ts`): where the page's policy refuses it, the app reads the file
 * through the server, a part at a time, and gives the element the whole of it. A
 * video's poster likewise. Streaming media (HLS's `m3u8`, MPEG-DASH's `mpd`) and the Map
 * component's own requests come through the first way, the `fetch` the app gives Clover.
 * So does a PDF, which that `fetch` asks the server for a part at a time (`pdfs.ts`).
 */
import {
  WEB_META_KEY,
  type WebAnswer,
  type WebRange,
  type WebRefusal,
  webUri,
} from "../../src/wire";

/**
 * Why nothing came: the server's reason, or `host`, where no answer of the server's
 * came back at all (the host did not pass the request on, or the server refused it).
 */
export type NotPassedWhy = WebRefusal | "host";

const REFUSALS: readonly string[] = [
  "address",
  "private",
  "large",
  "slow",
  "unreachable",
  "page",
] satisfies WebRefusal[];

/** The server passed nothing on, or the host did not ask it. */
export class NotPassed extends Error {
  constructor(readonly why: NotPassedWhy) {
    super(`The viewer's server passed nothing on (${why}).`);
    this.name = "NotPassed";
  }
}

/**
 * What the server passed on: the web's status, the answer's type, its bytes in base64,
 * of a part of a file the byte it begins at and how many the whole file has, where a
 * redirect led the read to another address than the one asked for, that address, and,
 * where the web asked to be asked less, how many seconds it asked to be left.
 */
export interface Passed {
  status: number;
  type: string;
  blob: string;
  from?: number;
  of?: number;
  at?: string;
  again?: number;
}

/** Asks the server for an address on the web, or for a part of the file there. */
export type Asks = (
  address: string,
  init?: {
    accept?: string | null;
    range?: WebRange;
    signal?: AbortSignal | null;
    /** The largest file wanted: a part of one that is larger is not passed on. */
    most?: number;
  },
) => Promise<Passed>;

/** A read of one of the server's resources, as the MCP Apps SDK's `App` gives one. */
export type Reads = (
  uri: string,
  signal?: AbortSignal,
) => Promise<{ contents?: unknown }>;

/**
 * A way a request reaches the server through the host: a read of a resource, or a call
 * of the server's tool for the app, each giving back what a read holds.
 */
export interface HostWay {
  /** Whether the host said it passes a request this way on. */
  said: () => boolean;
  /** Asks, waiting so long for an answer, in milliseconds. */
  asks: (
    uri: string,
    wait: number,
    signal?: AbortSignal,
  ) => Promise<{ contents?: unknown }>;
}

/** How long a way is waited for: one the host said it passes on, or one it did not. */
export interface Waits {
  said: number;
  trial: number;
}

/** Asked of the server at once, in all, as a browser asks only so much of one host. */
export const MOST_AT_ONCE = 6;

/**
 * Asked of one site at once: to start, and at the most once it has asked to be asked
 * less. Wikimedia's robot policy asks software for two of its files at once at the most,
 * and answered more with 429, too many requests (2026-12-18). A site that keeps
 * answering is asked one more at once for each round of answers, up to `MOST_AT_ONCE`,
 * so the many tiles of a large image still come quickly.
 */
export const SITE_AT_ONCE = 2;

/** How long a site that asked to be asked less, and said not for how long, is left. */
export const PAUSE = 1_000;

/**
 * The longest a site is left before it is asked again, in milliseconds: one that asks
 * for longer is not asked again for what it refused, and the rest wait no longer.
 */
export const MOST_PAUSE = 10_000;

/**
 * Whether an answer asks to be asked less: too many requests, or too busy for a time it
 * names (`Retry-After`, which the server passes on as `again`).
 */
export const asksLess = ({ status, again }: Passed): boolean =>
  status === 429 || (status === 503 && again !== undefined);

/** How long an answer that asks to be asked less asks to be left, in milliseconds. */
const pauseOf = ({ again }: Passed): number =>
  again === undefined ? PAUSE : again * 1000;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** An address's origin, where it is one on the web. */
export const originOf = (address: string): string | null => {
  try {
    const url = new URL(address);
    return /^https?:$/.test(url.protocol) ? url.origin : null;
  } catch {
    return null;
  }
};

/** What a request asks for, as its address. */
export const addressOf = (input: RequestInfo | URL): string =>
  typeof input === "string"
    ? input
    : input instanceof URL
      ? input.href
      : input.url;

/** An address as a browser names one it refused: whole, less what follows a `#`. */
export const named = (address: string): string | null => {
  try {
    const url = new URL(address);
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
};

/** What a host gave back, read as the server's answer and the bytes after it. */
const answerIn = (result: { contents?: unknown } | undefined) => {
  let answer: WebAnswer | null = null;
  let blob = "";
  let type = "";
  for (const each of Array.isArray(result?.contents) ? result.contents : []) {
    const content = asRecord(each);
    if (typeof content?.blob === "string") {
      blob = content.blob;
      type = typeof content.mimeType === "string" ? content.mimeType : "";
    } else if (!answer && typeof content?.text === "string") {
      try {
        answer = asRecord(JSON.parse(content.text));
      } catch {
        // Not the server's answer: the host gave something else.
      }
    }
  }
  return { answer, blob, type };
};

/**
 * Whether what a host gave back is the server's answer: what it says of a read, and the
 * bytes it says follow, where it says any do.
 */
export const holdsAnswer = (
  result: { contents?: unknown } | undefined,
): boolean => {
  const { answer, blob } = answerIn(result);
  return (
    typeof answer?.refused === "string" ||
    (typeof answer?.status === "number" && !(answer.bytes && !blob))
  );
};

/**
 * A call of the server's tool for the app, as a read: its result holds what a read holds
 * in its `_meta`, which a host hands the app and no model (`WEB_META_KEY`).
 */
export const callContents = (result: unknown): { contents?: unknown } => {
  const called = asRecord(result);
  if (!called || called.isError === true) return {};
  const contents = asRecord(called._meta)?.[WEB_META_KEY];
  return Array.isArray(contents) ? { contents } : {};
};

/**
 * Reads through whichever way the host passes the server's answers on. Until one has
 * passed an answer of the server's on, each is tried in turn, those the host said it
 * passes on first, then in the order given, and one that passes nothing on before any
 * answer has come by it is not tried again; once one has, it alone is. A way is waited
 * for as long as the server may take where the host said it passes it on, or it has
 * passed an answer on, and not long otherwise. It rejects with `NotPassed`, `host`,
 * where no way passed an answer on, or with the asker's own abort.
 */
export const throughHost = (ways: readonly HostWay[], waits: Waits): Reads => {
  /** Whether each way has passed an answer of the server's on, or none would. */
  const passes = new Map<HostWay, boolean>();
  return async (uri, signal) => {
    const found = ways.find((way) => passes.get(way));
    const left = found
      ? [found]
      : ways
          .filter((way) => passes.get(way) !== false)
          .sort((one, other) => Number(other.said()) - Number(one.said()));
    for (const way of left) {
      const wait = way.said() || passes.get(way) ? waits.said : waits.trial;
      try {
        const result = await way.asks(uri, wait, signal);
        if (holdsAnswer(result)) {
          passes.set(way, true);
          return result;
        }
      } catch (error) {
        if (signal?.aborted) throw error;
      }
      // Nothing of the server's came this way before anything did: it is not tried again.
      if (!passes.get(way)) passes.set(way, false);
    }
    throw new NotPassed("host");
  };
};

/** A read's answer as what was passed on, or the reason nothing was. */
export const passedOf = (result: { contents?: unknown }): Passed => {
  const { answer, blob, type } = answerIn(result);
  if (typeof answer?.refused === "string")
    throw new NotPassed(
      REFUSALS.includes(answer.refused)
        ? (answer.refused as WebRefusal)
        : "unreachable",
    );
  // No status, or the bytes the server said follow it did not come: not its answer.
  if (typeof answer?.status !== "number" || (answer.bytes && !blob))
    throw new NotPassed("host");
  return {
    status: answer.status,
    type,
    blob,
    ...(typeof answer.from === "number" && { from: answer.from }),
    ...(typeof answer.of === "number" && { of: answer.of }),
    ...(typeof answer.at === "string" &&
      originOf(answer.at) && { at: answer.at }),
    ...(typeof answer.again === "number" &&
      Number.isFinite(answer.again) &&
      answer.again >= 0 && { again: answer.again }),
  };
};

/** What is known of a site the server reads from for the page, while the page is open. */
interface Site {
  /** Reads of it under way. */
  running: number;
  /** How many may be under way at once. */
  most: number;
  /** Answers it gave since `most` last rose. */
  fine: number;
  /** It asked to be asked less: never more than `SITE_AT_ONCE` at once again. */
  held: boolean;
  /** How many times it has: only an answer to a read asked since counts for more. */
  refusals: number;
  /** Not asked before this time, as `Date.now()` gives one. */
  until: number;
}

/** A read waiting for its turn: what starts it, and what lets it go. */
interface Waiting {
  site: Site;
  go: () => void;
}

/** One read, for everyone who asked for the same thing while it is under way. */
interface Shared {
  passed: Promise<Passed>;
  askers: number;
  controller: AbortController;
}

/** A promise, or the asker's own abort, whichever comes first. */
const orGone = <T>(promise: Promise<T>, signal: AbortSignal): Promise<T> =>
  new Promise<T>((settled, failed) => {
    if (signal.aborted) return failed(signal.reason);
    const gone = () => failed(signal.reason);
    signal.addEventListener("abort", gone, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", gone);
        settled(value);
      },
      (error) => {
        signal.removeEventListener("abort", gone);
        failed(error);
      },
    );
  });

/**
 * The most of a file asked for at once, where one answer does not hold it whole: a size
 * three divides, so each part's base64 ends clean and the parts' text joined is the file's.
 */
export const FILE_PART = 3 * 1024 * 1024;

/** The most of a file read in parts: a photograph as it was scanned, or a model. */
export const MOST_IN_PARTS = 64 * 1024 * 1024;

/**
 * A whole file, a part after another. One answer of a large file ended a connection over
 * stdio, and every call after it failed: the client lets go of a message past 10 MiB
 * (2026-12-30: a photograph of 8.6 MB, a report of 12.5). Refused as `large`, as before,
 * where the file is past `MOST_IN_PARTS`, or its site does not give it in parts.
 */
const inParts = async (
  asks: Asks,
  address: string,
  { accept, signal }: { accept?: string | null; signal?: AbortSignal | null },
): Promise<Passed> => {
  const parts: string[] = [];
  let first: Passed | undefined;
  let of = FILE_PART;
  for (let from = 0; from < of; from += FILE_PART) {
    const last = Math.min(from + FILE_PART, first ? of : FILE_PART) - 1;
    const part = await asks(address, { accept, range: [from, last], signal });
    const total = Number(part.of);
    if (part.status !== 206 || part.from !== from || !part.blob || !total)
      throw new NotPassed("large");
    if (total > MOST_IN_PARTS || (first && total !== of))
      throw new NotPassed("large");
    first ??= part;
    of = total;
    // Joined as text, so each is just as long as what was asked for.
    if (part.blob.length !== Math.ceil(Math.min(FILE_PART, of - from) / 3) * 4)
      throw new NotPassed("large");
    parts.push(part.blob);
  }
  const whole: Passed = { ...first!, status: 200 };
  delete whole.from;
  delete whole.of;
  return { ...whole, blob: parts.join("") };
};

/**
 * Asks the server, through `reads`, as a site asks to be read: a few addresses at a
 * time in all (`atOnce`), and of each site two at once to start (`SITE_AT_ONCE`), more
 * as it keeps answering. A site that answers that it is asked too often is asked one at
 * a time, and never more than two at once again, after the wait it asked for, and is
 * asked once more for what it refused, where it asked for no longer a wait than
 * `MOST_PAUSE`. Whoever asks for what is already being read is given the same answer,
 * with no read of its own: an image a map shows beside each of its places is read once.
 * It rejects with `NotPassed` and why, or with the asker's own abort.
 */
export const serverAsks = (reads: Reads, atOnce = MOST_AT_ONCE): Asks => {
  let running = 0;
  const sites = new Map<string, Site>();
  const waiting: Waiting[] = [];
  const sharing = new Map<string, Shared>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const siteOf = (origin: string): Site => {
    let site = sites.get(origin);
    if (!site) {
      site = {
        running: 0,
        most: Math.min(SITE_AT_ONCE, atOnce),
        fine: 0,
        held: false,
        refusals: 0,
        until: 0,
      };
      sites.set(origin, site);
    }
    return site;
  };

  /** Starts each read waiting that the server and its site have room for, in turn. */
  const pump = () => {
    clearTimeout(timer);
    timer = undefined;
    const now = Date.now();
    let next = Number.POSITIVE_INFINITY;
    for (const each of [...waiting]) {
      if (running >= atOnce) break;
      const { site } = each;
      if (site.until > now) next = Math.min(next, site.until);
      else if (site.running < site.most) {
        waiting.splice(waiting.indexOf(each), 1);
        running += 1;
        site.running += 1;
        each.go();
      }
    }
    // A site left for a while is asked again once the while is over.
    if (waiting.length && next < Number.POSITIVE_INFINITY)
      timer = setTimeout(pump, next - now);
  };

  /**
   * Waits for a turn to read from a site, or for the asker to let go: after those
   * waiting already, or, for what a site refused, before them, as it was asked first.
   */
  const turn = (site: Site, signal: AbortSignal, first: boolean) =>
    new Promise<void>((go, stop) => {
      signal.throwIfAborted();
      const gone = () => {
        const at = waiting.indexOf(entry);
        if (at >= 0) waiting.splice(at, 1);
        stop(signal.reason);
        pump();
      };
      const entry: Waiting = {
        site,
        go: () => {
          signal.removeEventListener("abort", gone);
          go();
        },
      };
      signal.addEventListener("abort", gone, { once: true });
      if (first) waiting.unshift(entry);
      else waiting.push(entry);
      pump();
    });

  /** The site asked to be asked less: one at a time, after the wait it asked for. */
  const slow = (site: Site, passed: Passed) => {
    site.held = true;
    site.refusals += 1;
    site.most = 1;
    site.fine = 0;
    site.until = Math.max(
      site.until,
      Date.now() + Math.min(pauseOf(passed), MOST_PAUSE),
    );
  };

  /** It answered: after a round of answers, one more at once, as far as it allows. */
  const fine = (site: Site) => {
    site.fine += 1;
    if (site.fine < site.most) return;
    site.fine = 0;
    site.most = Math.min(site.most + 1, site.held ? SITE_AT_ONCE : atOnce);
  };

  /**
   * One read of the server's, its answer judged before its turn is given up: one that
   * asks to be asked less slows the site, and any other the site gave in good health
   * (no 5xx, which says it is struggling) counts toward asking it more at once, where it
   * has not asked to be asked less since the read was asked.
   */
  const once = async (
    site: Site,
    uri: string,
    signal: AbortSignal,
    first = false,
  ): Promise<Passed> => {
    await turn(site, signal, first);
    const round = site.refusals;
    try {
      let result: { contents?: unknown };
      try {
        result = await reads(uri, signal);
      } catch (error) {
        if (signal.aborted) throw error;
        throw new NotPassed("host");
      }
      const passed = passedOf(result);
      if (asksLess(passed)) slow(site, passed);
      else if (passed.status < 500 && round === site.refusals) fine(site);
      return passed;
    } finally {
      running -= 1;
      site.running -= 1;
      pump();
    }
  };

  /** A read, and, where the site asked to be asked less for a while, one more after it. */
  const read = async (origin: string, uri: string, signal: AbortSignal) => {
    const site = siteOf(origin);
    const passed = await once(site, uri, signal);
    return asksLess(passed) && pauseOf(passed) <= MOST_PAUSE
      ? once(site, uri, signal, true)
      : passed;
  };

  const asks: Asks = async (address, { accept, range, signal, most } = {}) => {
    signal?.throwIfAborted();
    const uri = webUri({ address, accept: accept ?? undefined, range });
    let shared = sharing.get(uri);
    if (!shared) {
      const controller = new AbortController();
      const made: Shared = {
        passed: read(originOf(address) ?? "", uri, controller.signal),
        askers: 0,
        controller,
      };
      // Settled, it is no longer shared: whoever asks after reads again.
      made.passed
        .finally(() => {
          if (sharing.get(uri) === made) sharing.delete(uri);
        })
        .catch(() => undefined);
      sharing.set(uri, made);
      shared = made;
    }
    const held = shared;
    held.askers += 1;
    try {
      const passed = await (signal ? orGone(held.passed, signal) : held.passed);
      if (most && Number(passed.of) > most) throw new NotPassed("large");
      return passed;
    } finally {
      held.askers -= 1;
      // Everyone who asked let go: the read is let go of too, and not shared again.
      if (held.askers === 0 && signal?.aborted) {
        if (sharing.get(uri) === held) sharing.delete(uri);
        held.controller.abort(signal.reason);
      }
    }
  };

  // A file larger than one answer holds is asked for again, in parts.
  return async (address, init = {}) => {
    try {
      return await asks(address, init);
    } catch (error) {
      if (init.range || !(error instanceof NotPassed) || error.why !== "large")
        throw error;
      return inParts(asks, address, init);
    }
  };
};

/** Statuses a `Response` holds no body with. */
const NO_BODY = new Set([204, 205, 304]);

/** What the server passed on, as bytes. */
export const bytesOf = (base64: string): Uint8Array<ArrayBuffer> => {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let at = 0; at < text.length; at += 1) bytes[at] = text.charCodeAt(at);
  return bytes;
};

/** What the server passed on, as the answer Clover would have had from the web. */
export const responseOf = ({
  status,
  type,
  blob,
  from,
  of,
}: Passed): Response => {
  const held = status >= 200 && status <= 599 ? status : 502;
  let body: Uint8Array<ArrayBuffer> | null = null;
  if (blob && !NO_BODY.has(held)) {
    try {
      body = bytesOf(blob);
    } catch {
      // Not base64: whatever came, it is not what the server sent.
      throw new NotPassed("host");
    }
  }
  const headers: Record<string, string> = {};
  if (body && type) headers["content-type"] = type;
  // A part of a file says which part, as the web said it.
  if (body && held === 206 && from !== undefined)
    headers["content-range"] =
      `bytes ${from}-${from + body.byteLength - 1}/${of ?? "*"}`;
  return new Response(body, { status: held, headers });
};

/**
 * The part of a file a request asks for (`Range: bytes=0-99`), as the server takes one,
 * its first byte and its last: none where the request asks for no part, and `null`
 * where it asks for one the server cannot be asked for.
 */
const rangeOf = (header: string | null): WebRange | null | undefined => {
  if (header === null) return undefined;
  const found = /^bytes=(\d{1,15})-(\d{1,15})$/.exec(header.trim());
  if (!found) return null;
  const range: WebRange = [Number(found[1]), Number(found[2])];
  return range[0] <= range[1] ? range : null;
};

/** A header of a request's, by its name in lowercase, however its headers were given. */
const headerOf = (
  headers: HeadersInit | undefined,
  name: string,
): string | null => {
  if (!headers) return null;
  if (typeof (headers as Headers).get === "function")
    return (headers as Headers).get(name);
  const values = (Array.isArray(headers) ? headers : Object.entries(headers))
    .filter(([key]) => key.toLowerCase() === name)
    .map(([, value]) => value);
  return values.length ? values.join(", ") : null;
};

/** What Clover is told where an origin is the server's to read, and it did not. */
export const SERVER_DID_NOT_READ = "The viewer's server did not read it.";

/** Answers a request of Clover's for a PDF at an address on the web (`pdfs.ts`). */
export type AsksForPdf = (
  address: string,
  init: {
    accept: string | null;
    range: string | null;
    signal: AbortSignal | null;
  },
) => Promise<Response>;

/** The types a request takes where it asks for a PDF (`components/Pdf/file.ts`). */
const FOR_PDF = /^application\/pdf\b/i;

/** Why nothing comes of an address however often it is asked for. */
const FOR_GOOD: readonly NotPassedWhy[] = [
  "address",
  "private",
  "large",
  "page",
];

/** The most addresses kept of those the page did not load and the server was asked. */
const MOST_OWNED = 4_000;

export interface WebOrServer {
  /** For Clover (`request.fetch`): the web, and the server where the web fails. */
  fetch: typeof fetch;
  /**
   * Whether an address the page was refused is one this asks the server for in its
   * place, so the refusal may yet come to nothing. A browser names what it refused
   * whole, or by its origin alone.
   */
  owns(blocked: string): boolean;
}

/**
 * A `fetch` that tries the web and, where the page cannot load from there, the server:
 * a `GET` of an address on the web, while `can` says the server can be asked. An
 * origin the server read for the page is asked of the server from then on, so one
 * refusal is not waited for at every tile. Of what a request carries, only the types it
 * takes go with it to the server, and the part of a file it asks for (a stream's
 * segment may be one). A part the server cannot be asked for is the web's alone: the
 * whole file in its place would be the wrong bytes.
 *
 * A PDF is asked of the server by `pdfs`, whatever part of it is wanted. Clover asks again
 * for one that did not come, so one the server never reads is answered as refused (403),
 * and Clover says at once that it could not be loaded; and one it may yet read, as to be
 * asked for again shortly (503).
 */
export const webOrServer = (
  fetcher: typeof fetch,
  asks: Asks,
  can: () => boolean,
  pdfs?: AsksForPdf,
): WebOrServer => {
  /** Origins the server read for the page. */
  const through = new Set<string>();
  /** Addresses tried on the web, and not loaded from it. */
  const mine = new Set<string>();
  /** Their origins. */
  const tried = new Set<string>();
  /** Where the web gave a PDF the page read there itself: a redirect may have led to it. */
  const gave = new Map<string, string>();

  const bridged: typeof fetch = async (input, init) => {
    const request =
      typeof Request !== "undefined" && input instanceof Request ? input : null;
    const address = addressOf(input);
    const origin = originOf(address);
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    const signal = init?.signal ?? request?.signal ?? null;
    const sent = init?.headers ?? request?.headers;
    const accept = headerOf(sent, "accept");
    const part = headerOf(sent, "range");
    const range = rangeOf(part);
    const pdf = FOR_PDF.test(accept ?? "") ? pdfs : undefined;
    // Asked in this mode why the web failed (`core/request-failure.ts`), which it alone says.
    const isWhy = (init?.mode ?? request?.mode) === "no-cors";
    const from = (answer: Response, at?: string) =>
      Object.defineProperty(answer, "url", {
        value: at ?? named(address) ?? address,
      });
    const ask = async () => {
      // Every part of a PDF is of one address, the one asked for or where the web gave the
      // rest: a redirect may lead each part to another host, and Clover takes no part of a
      // file from another than the rest.
      if (pdf)
        return from(
          await pdf(address, { accept, range: part, signal }),
          gave.get(address),
        );
      const passed = await asks(address, {
        accept,
        ...(range && { range }),
        signal,
      });
      // It says where it came from, as the web's own answer does: what a playlist
      // names beside itself is named against that, which a redirect may have changed.
      return from(responseOf(passed), passed.at);
    };
    /**
     * What Clover is given where the server passed nothing on: its answer, or an error. Of
     * a PDF, always an answer: Clover asks the web why it failed, and a site that lets no
     * page read it, where this page may reach it, would be taken for the reason.
     */
    const without = (error: unknown, failure: unknown) => {
      if (!(error instanceof NotPassed)) throw error;
      if (!pdf) throw failure;
      const status = FOR_GOOD.includes(error.why) ? 403 : 503;
      return from(new Response(null, { status }));
    };

    if (!origin || method !== "GET" || isWhy || (range === null && !pdf))
      return fetcher(input, init);

    if (through.has(origin) && can())
      return ask().catch((error) =>
        without(error, new TypeError(SERVER_DID_NOT_READ, { cause: error })),
      );

    const whole = named(address);
    if (whole) {
      if (mine.size >= MOST_OWNED) mine.clear();
      mine.add(whole);
      tried.add(origin);
    }
    let response: Response;
    try {
      response = await fetcher(input, init);
    } catch (error) {
      if (signal?.aborted || !can()) throw error;
      try {
        response = await ask();
      } catch (failed) {
        // Clover hears what it would have: that the page could not load it.
        return without(failed, error);
      }
      through.add(origin);
      return response;
    }
    // The page loaded it itself: no refusal of it is the server's to make good.
    if (whole) mine.delete(whole);
    if (pdf) gave.set(address, response.url);
    return response;
  };

  return {
    fetch: bridged,
    owns: (blocked) => {
      const origin = originOf(blocked);
      const whole = named(blocked);
      if (!origin || !whole) return false;
      return whole === `${origin}/` ? tried.has(origin) : mine.has(whole);
    },
  };
};

/** On an image while the server is asked for it: the page keeps it out of sight. */
export const ASKING = "data-asking-server";

/** How much of the pictures passed on is kept, in characters, for one asked for again. */
export const MOST_KEPT = 24 * 1024 * 1024;

/** The most addresses kept of those no picture came for. */
const MOST_FAILED = 2_000;

/** How what the server read is given to an element: as a `data:` address, or a `blob:` one. */
export type Way = "data" | "blob";

/** An image the server was asked for, or given what it passed on. */
interface Held {
  /** The address Clover gave the image. */
  address: string;
  /** What the server passed on for it, as a `data:` address. */
  picture?: string;
  /** What the image was given in the address's place, and how. */
  shown?: string;
  way?: Way;
  /** The ways not tried yet. */
  left?: Way[];
}

/** A `data:` address as a `blob:` one, for a policy that takes the second alone. */
const blobAddress = (picture: string): string | null => {
  const found = /^data:([^;,]*);base64,(.*)$/s.exec(picture);
  if (!found || typeof URL.createObjectURL !== "function") return null;
  try {
    return URL.createObjectURL(
      new Blob([bytesOf(found[2])], { type: found[1] }),
    );
  } catch {
    return null;
  }
};

/**
 * Follows the pictures the page's elements load themselves. An image that fails to
 * load from the web is asked of the server before Clover hears of it: what comes is
 * given to the element in its address's place, as a `data:` address, or a `blob:` one
 * where the page's policy takes that alone, and only where nothing comes is Clover
 * told, as it would have been. Returns the way to stop.
 */
export const imagesThroughServer = (
  doc: Document,
  asks: Asks,
  can: () => boolean,
): (() => void) => {
  const held = new WeakMap<Element, Held>();
  /** Pictures passed on, by address, the latest last. */
  const kept = new Map<string, string>();
  let size = 0;
  /** Addresses nothing came for: Clover hears of each, and none is asked for twice. */
  const failed = new Set<string>();
  /** A `data:` picture did not show here and a `blob:` one did: that way first. */
  let blobFirst = false;

  const imageOf = (event: Event): HTMLImageElement | null => {
    const target = event.target as Element | null;
    return target?.localName === "img" ? (target as HTMLImageElement) : null;
  };

  const keep = (address: string, picture: string) => {
    if (picture.length > MOST_KEPT / 4 || kept.has(address)) return;
    kept.set(address, picture);
    size += picture.length;
    for (const [oldest, text] of kept) {
      if (size <= MOST_KEPT) break;
      kept.delete(oldest);
      size -= text.length;
    }
  };

  /** Nothing came for an address: Clover is told, as the browser would have told it. */
  const giveUp = (img: HTMLImageElement, address: string) => {
    if (failed.size >= MOST_FAILED) failed.clear();
    failed.add(address);
    const was = held.get(img);
    held.delete(img);
    img.removeAttribute(ASKING);
    // Still broken at its own address: Clover hears of it now.
    if (img.src === address) img.dispatchEvent(new Event("error"));
    // Something of the server's is in its place: the address back, which fails again.
    else if (was?.shown && img.src === was.shown) img.src = address;
    // Else Clover gave it another address meanwhile, which is asked for in its turn.
  };

  /** A picture given to an image, by the first of `ways` that can be tried. */
  const put = (
    img: HTMLImageElement,
    address: string,
    picture: string,
    ways: Way[],
  ) => {
    for (const [at, way] of ways.entries()) {
      const shown = way === "blob" ? blobAddress(picture) : picture;
      if (!shown) continue;
      held.set(img, { address, picture, shown, way, left: ways.slice(at + 1) });
      img.src = shown;
      return;
    }
    giveUp(img, address);
  };

  const order = (): Way[] => (blobFirst ? ["blob", "data"] : ["data", "blob"]);

  const onError = (event: Event) => {
    const img = imageOf(event);
    if (!img) return;
    const was = held.get(img);

    if (was?.shown && was.picture && img.src === was.shown) {
      // What was passed on did not show: the other way, then no more.
      event.stopImmediatePropagation();
      if (was.way === "blob") URL.revokeObjectURL(was.shown);
      put(img, was.address, was.picture, was.left ?? []);
      return;
    }

    // An image given no address has none on the web, whatever its page's is.
    const address = img.getAttribute("src") ? img.src : "";
    if (!originOf(address) || failed.has(address) || !can()) {
      // Clover's to hear of, and to show as it does.
      held.delete(img);
      img.removeAttribute(ASKING);
      return;
    }
    event.stopImmediatePropagation();
    img.setAttribute(ASKING, "");
    const before = kept.get(address);
    if (before) return put(img, address, before, order());
    held.set(img, { address });
    /** The image still waits for this address: Clover has given it no other. */
    const waits = () =>
      held.get(img)?.address === address && img.src === address;
    asks(address).then(
      (passed) => {
        const type = passed.type.split(";")[0].trim();
        const came =
          passed.status >= 200 && passed.status <= 299 && !!passed.blob;
        const picture = came
          ? `data:${type || "application/octet-stream"};base64,${passed.blob}`
          : null;
        if (picture) keep(address, picture);
        if (!waits()) return;
        if (!picture) return giveUp(img, address);
        put(img, address, picture, order());
        // Out of the page, its load is not heard here: nothing is left hiding it.
        if (!img.isConnected) img.removeAttribute(ASKING);
      },
      () => {
        if (waits()) giveUp(img, address);
      },
    );
  };

  const onLoad = (event: Event) => {
    const img = imageOf(event);
    if (!img?.hasAttribute(ASKING)) return;
    img.removeAttribute(ASKING);
    const was = held.get(img);
    if (!was?.shown || img.src !== was.shown) return;
    held.delete(img);
    blobFirst = was.way === "blob";
    // The picture is the element's now: its `blob:` address is let go of.
    if (was.way === "blob") URL.revokeObjectURL(was.shown);
  };

  doc.addEventListener("error", onError, true);
  doc.addEventListener("load", onLoad, true);
  return () => {
    doc.removeEventListener("error", onError, true);
    doc.removeEventListener("load", onLoad, true);
  };
};
