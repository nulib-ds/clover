/*
 * The web, read for the viewer app. A host frames the app under a policy that may refuse
 * it the web, and what the page could not load it asks of this server (`wire.ts`), which
 * reads it as it reads a resource for a tool: the public web alone, with nothing of the
 * user's in the request (`guard.ts`). The answer is passed on as it came, its status,
 * its type and its bytes, so Clover reads it as it would have on a page: no string of it
 * is read here, and none goes to a model.
 *
 * A `Video`, a `Sound` or a PDF may be larger than one answer holds, so the app asks for
 * its file a part at a time (`WebRequest.range`), and the answer says which part of how
 * much came. Where a site gives a file only whole, and over stdio an answer holds less of
 * it, the server cuts the parts itself (`wholeFiles`).
 *
 * A web page is never passed on (Mat, 2026-12-14: "Yes, make them"). Clover opens none,
 * so every IIIF item stays viewable, and the server's addresses are no way to read the
 * web for anything else: served for everyone (`hosted.ts`), the server would otherwise
 * be a proxy anyone could browse through. So it is refused alike wherever the server
 * reads for the app, over stdio, `--http` or hosted. Where the web answered with a page
 * as a failure (a server's own page for a 404, say), the failure's status alone is
 * passed on, as Clover reads a failure by its status.
 *
 * The app asks by a read of a resource, which a host passes on, or, through a host that
 * passes no read on, as ChatGPT does not, by a call of the server's tool for the app
 * alone (`WEB_TOOL`), whose result holds the same contents (`webResult`).
 */
import type {
  CallToolResult,
  ReadResourceResult,
} from "@modelcontextprotocol/server";
import { NotPublic } from "./guard";
import {
  MOST_AGAIN,
  WEB_META_KEY,
  type WebAnswer,
  type WebRange,
  type WebRefusal,
  webRequestOf,
  webUri,
} from "./wire";

/** The most of an answer that is passed on: an image at its full size, a model, a text. */
export const MOST_WEB_BYTES = 16 * 1024 * 1024;

/**
 * The most of a file one answer holds over stdio. The MCP SDK's client there takes no
 * message past 10 MiB: it hangs up, and nothing asked after it in the conversation is
 * answered (tried on 2026-12-30). A file's bytes are a third longer as base64.
 */
export const MOST_OVER_STDIO = 7 * 1024 * 1024;

/** How long an answer is waited for. */
export const WEB_WAIT = 30_000;

/** What a read is refused with where its client has not said it shows MCP Apps. */
export const WEB_FOR_APPS =
  "This address is the viewer app's to read, through a client that shows MCP Apps.";

/**
 * What the tool's result says in its text, the one part of it a host may hand a model:
 * what came is in its `_meta`, which a host hands the app alone.
 */
export const WEB_READ =
  "Read from the web for the viewer app, which alone is given what came.";

/**
 * A read as the tool's result: its contents in the result's `_meta` (`WEB_META_KEY`), as
 * a read gives them, and a line of text that says nothing of the web.
 */
export const webResult = ({
  contents,
}: ReadResourceResult): CallToolResult => ({
  content: [{ type: "text", text: WEB_READ }],
  _meta: { [WEB_META_KEY]: contents },
});

/** A media type as a header gives one: anything else is passed on as bytes of no type. */
const TYPE = /^[\w.+-]+\/[\w.+-]+(\s*;\s*[\w.+-]+=("[^"\r\n]*"|[\w.+-]+))*$/;
const NO_TYPE = "application/octet-stream";

const typeOf = (response: Response): string => {
  const type = (response.headers.get("content-type") ?? "").trim();
  return type.length <= 128 && TYPE.test(type) ? type : NO_TYPE;
};

/** An address as long as one is passed on. */
const MOST_ADDRESS = 2048;

/** The types a web page is given. */
const PAGE_TYPES = new Set(["text/html", "application/xhtml+xml"]);

/** Whether an answer's type is a web page's, whatever its parameters or capitals. */
const typedAsPage = (response: Response): boolean =>
  PAGE_TYPES.has(
    (response.headers.get("content-type") ?? "")
      .split(";", 1)[0]
      .trim()
      .toLowerCase(),
  );

/** White space, which a page and JSON alike may open with. */
const SPACE = new Set([0x09, 0x0a, 0x0c, 0x0d, 0x20]);

/** How a text's characters are written, by its byte order mark: one byte each, or two. */
const MARKS: ReadonlyArray<[readonly number[], 1 | "le" | "be"]> = [
  [[0xef, 0xbb, 0xbf], 1],
  [[0xff, 0xfe], "le"],
  [[0xfe, 0xff], "be"],
];

/**
 * Whether a text opens with `<`, past white space and a byte order mark, as a page does
 * and JSON never does: so JSON a server mislabels as a page is passed on, and a
 * publisher's mistake hides no item. Told the text's bytes as they come, it says `true`
 * or `false` once it can tell, and nothing until then: a text of white space alone, or
 * none, opens with nothing.
 */
const opensWithTag = () => {
  /** The text's first bytes, while they may be the start of a byte order mark. */
  let start: number[] = [];
  let width: 1 | "le" | "be" | undefined;
  /** A two-byte character's first byte, its second yet to come. */
  let half: number | undefined;
  let opens: boolean | undefined;

  const character = (code: number) => {
    if (opens === undefined && !SPACE.has(code)) opens = code === 0x3c;
  };
  const byte = (value: number) => {
    if (width === 1) character(value);
    else if (half === undefined) half = value;
    else {
      character(width === "le" ? half | (value << 8) : (half << 8) | value);
      half = undefined;
    }
  };
  return (bytes: Uint8Array): boolean | undefined => {
    for (const value of bytes) {
      if (opens !== undefined) break;
      if (width) {
        byte(value);
        continue;
      }
      start.push(value);
      const mark = MARKS.find(([marked]) =>
        start.every((each, at) => marked[at] === each),
      );
      if (mark && mark[0].length === start.length) {
        width = mark[1];
        start = [];
      } else if (!mark) {
        // No mark: the bytes held for one are the text's own.
        width = 1;
        const held = start;
        start = [];
        held.forEach(byte);
      }
    }
    return opens;
  };
};

/**
 * Where an answer came from, where that is not the address asked for: a redirect led
 * the read there, on the public web as every address it reads is (`guard.ts`).
 */
const movedTo = (response: Response, asked: string): Pick<WebAnswer, "at"> => {
  try {
    const at = new URL(response.url);
    return /^https?:$/.test(at.protocol) &&
      !at.username &&
      !at.password &&
      at.href.length <= MOST_ADDRESS &&
      at.href !== new URL(asked).href
      ? { at: at.href }
      : {};
  } catch {
    // An answer that names no address: the one asked for stands.
    return {};
  }
};

/** Which part of a file an answer holds, as its `Content-Range` says: `bytes 0-9/100`. */
const PART = /^bytes (\d{1,15})-(\d{1,15})\/(\d{1,15}|\*)$/;

/** The byte a part begins at and how many the whole has, where the web said so. */
const partOf = (response: Response): Pick<WebAnswer, "from" | "of"> => {
  if (response.status !== 206) return {};
  const said = PART.exec((response.headers.get("content-range") ?? "").trim());
  if (!said) return {};
  return {
    from: Number(said[1]),
    ...(said[3] !== "*" && { of: Number(said[3]) }),
  };
};

/** The statuses a site asks to be asked less with: too many requests, and too busy. */
const ASKED_LESS = new Set([429, 503]);

/**
 * A date as HTTP writes one (RFC 9110): a day's name, then the date and the time in GMT.
 * Only such a text is read as a date, as `Date.parse` takes "1.5" for one.
 */
const HTTP_DATE = /^[A-Za-z]{3,9}, [\w -]{9,11} \d{2}:\d{2}:\d{2} GMT$/;

/**
 * How long a site asks to be left before it is asked again, where it asked to be asked
 * less: its `Retry-After`, a number of seconds or a date (RFC 9110), as seconds from
 * now, no more than a day (`MOST_AGAIN`). Wikimedia's robot policy asks that it be
 * respected; the app waits it out before it asks there again (`through-server.ts`).
 */
const againOf = (response: Response): Pick<WebAnswer, "again"> => {
  if (!ASKED_LESS.has(response.status)) return {};
  const said = (response.headers.get("retry-after") ?? "").trim();
  const seconds = /^\d{1,10}$/.test(said)
    ? Number(said)
    : HTTP_DATE.test(said)
      ? Math.ceil((Date.parse(said) - Date.now()) / 1000)
      : Number.NaN;
  return Number.isFinite(seconds)
    ? { again: Math.min(Math.max(seconds, 0), MOST_AGAIN) }
    : {};
};

/**
 * An answer's bytes, or why they are not passed on: there are more of them than are, or
 * they are a web page, told by its type and its first characters, as they come, so no
 * more of a page is read than tells it is one. A part of a file (`partial`) is told by
 * its type alone: its first characters may come after a page's first `<`, as a part
 * from its second byte on does. Clover reads media and PDFs in parts, and nothing else.
 */
const bytesOf = async (
  response: Response,
  most: number,
  partial: boolean,
): Promise<Buffer | "large" | "page"> => {
  if (Number(response.headers.get("content-length")) > most) return "large";
  const typed = typedAsPage(response);
  if (typed && partial) return "page";
  const page = typed ? opensWithTag() : undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  for (;;) {
    const { done, value } = (await reader?.read()) ?? { done: true };
    if (done || !value) break;
    size += value.byteLength;
    if (size > most) return "large";
    if (page?.(value)) return "page";
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
};

/** A file its site gave whole to a request for a part of it. */
interface WholeFile extends Pick<WebAnswer, "at"> {
  type: string;
  bytes: Buffer;
}

/** How long such a file is kept from the last part asked of it, and how many are at once. */
const KEPT_FOR = 60_000;
const MOST_KEPT = 8;

/**
 * The files that came whole where a part was asked for, as from a site that gives no parts
 * of one, and that are larger than one answer holds (`holds`). Each is kept a little while,
 * so that the parts the app asks for next are cut from it, and its site is asked for it
 * once.
 */
export const wholeFiles = (holds: number) => {
  const files = new Map<
    string,
    { whole: WholeFile; timer: ReturnType<typeof setTimeout> }
  >();
  const drop = (file: string) => {
    clearTimeout(files.get(file)?.timer);
    files.delete(file);
  };
  const keep = (file: string, whole: WholeFile) => {
    drop(file);
    const timer = setTimeout(drop, KEPT_FOR, file);
    // Nothing kept holds the server open.
    timer.unref();
    files.set(file, { whole, timer });
    // The one asked for longest ago makes room.
    if (files.size > MOST_KEPT) drop([...files.keys()][0]);
  };
  return {
    holds,
    keep,
    /** A file that is kept, for a while longer. */
    take(file: string): WholeFile | undefined {
      const whole = files.get(file)?.whole;
      if (whole) keep(file, whole);
      return whole;
    },
  };
};

/** Why an address was not read, as the app is told it: never in a resource's words. */
const refusalOf = (error: unknown): WebRefusal =>
  error instanceof NotPublic ? "private" : "unreachable";

export interface WebOptions {
  /** What reads the web: the server's guarded `fetch`. */
  fetch: typeof globalThis.fetch;
  /** The asker's own signal: it lets go, and so does this. */
  signal?: AbortSignal;
  most?: number;
  wait?: number;
  /** Where an answer holds less than `most`: a larger file is passed on in parts. */
  wholes?: ReturnType<typeof wholeFiles>;
}

/**
 * A read of one of the server's addresses for the web (`webUri`): what the web answered
 * there, or why nothing is passed on.
 */
export const readWeb = async (
  uri: string,
  { fetch, signal, most = MOST_WEB_BYTES, wait = WEB_WAIT, wholes }: WebOptions,
): Promise<ReadResourceResult> => {
  const answered = (
    answer: WebAnswer,
    body?: { type: string; bytes: Buffer },
  ): ReadResourceResult => ({
    contents: [
      { uri, mimeType: "application/json", text: JSON.stringify(answer) },
      ...(body?.bytes.byteLength
        ? [{ uri, mimeType: body.type, blob: body.bytes.toString("base64") }]
        : []),
    ],
  });

  /** A part of a file that came whole, as a site that gives parts answers with one. */
  const partIn = (
    { type, bytes, ...where }: WholeFile,
    [from, last]: WebRange,
  ) => {
    const part = bytes.subarray(from, last + 1);
    return part.byteLength
      ? answered(
          {
            status: 206,
            bytes: part.byteLength,
            from,
            of: bytes.byteLength,
            ...where,
          },
          { type, bytes: part },
        )
      : answered({ status: 416, bytes: 0 });
  };

  const request = webRequestOf(uri);
  if (!request) return answered({ refused: "address" });
  const { range } = request;
  // A part is no larger than an answer: more is asked for in more parts.
  if (range && range[1] - range[0] + 1 > (wholes?.holds ?? most))
    return answered({ refused: "large" });
  /** The file itself, whichever part of it is asked for. */
  const file = webUri({ ...request, range: undefined });
  const kept = range && wholes?.take(file);
  if (kept) return partIn(kept, range);
  const headers = {
    ...(request.accept && { accept: request.accept }),
    ...(range && { range: `bytes=${range[0]}-${range[1]}` }),
  };

  const controller = new AbortController();
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    controller.abort();
  }, wait);
  const stop = () => controller.abort();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    signal?.throwIfAborted();
    const response = await fetch(request.address, {
      ...(Object.keys(headers).length > 0 && { headers }),
      signal: controller.signal,
    });
    // A server that takes no range answers with the whole file, which may be too much,
    // or more than one answer holds: then only the part asked for is passed on.
    // What is judged a page is the answer read, where a redirect led the read too, and
    // a part asked for, or answered, is judged by its type alone.
    /*
     * A whole file is answered whole only where the connection holds it: a larger one is
     * refused as such, and the app asks for it again in parts (`inParts`).
     */
    const bytes = await bytesOf(
      response,
      wholes && !range ? Math.min(most, wholes.holds) : most,
      Boolean(range) || response.status === 206,
    );
    if (bytes === "large") return answered({ refused: "large" });
    if (bytes === "page")
      return answered(
        response.ok
          ? { refused: "page" }
          : { status: response.status, bytes: 0, ...againOf(response) },
      );
    if (range && wholes && bytes.byteLength > wholes.holds) {
      if (response.status !== 200) return answered({ refused: "large" });
      const whole = {
        type: typeOf(response),
        bytes,
        ...movedTo(response, request.address),
      };
      wholes.keep(file, whole);
      return partIn(whole, range);
    }
    return answered(
      {
        status: response.status,
        bytes: bytes.byteLength,
        ...(range && partOf(response)),
        ...movedTo(response, request.address),
        ...againOf(response),
      },
      { type: typeOf(response), bytes },
    );
  } catch (error) {
    // The asker let go: there is no one to answer.
    if (signal?.aborted) throw error;
    return answered({
      refused: late ? "slow" : refusalOf(error),
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
    // An answer not read to its end is let go of, so nothing holds the server open.
    controller.abort();
  }
};
