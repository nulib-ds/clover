/*
 * The web, read for the viewer app. A host frames the app under a policy that may refuse
 * it the web, and what the page could not load it asks of this server (`wire.ts`), which
 * reads it as it reads a resource for a tool: the public web alone, with nothing of the
 * user's in the request (`guard.ts`). The answer is passed on as it came, its status,
 * its type and its bytes, so Clover reads it as it would have on a page: no string of it
 * is read here, and none goes to a model.
 *
 * A `Video` or a `Sound` by its file is larger than one answer holds, so the app asks
 * for it a part at a time (`WebRequest.range`), and the answer says which part of how
 * much came.
 *
 * The app asks by a read of a resource, which a host passes on, or, through a host that
 * passes no read on, as ChatGPT does not, by a call of the server's tool for the app
 * alone (`WEB_TOOL`), whose result holds the same contents (`webResult`).
 */
import type {
  CallToolResult,
  ReadResourceResult,
} from "@modelcontextprotocol/server";
import { Refused } from "./engine";
import { notPublic, REDIRECTS_OFF_THE_WEB } from "./guard";
import {
  WEB_META_KEY,
  type WebAnswer,
  type WebRefusal,
  webRequestOf,
} from "./wire";

/** The most of an answer that is passed on: an image at its full size, a model, a text. */
export const MOST_WEB_BYTES = 16 * 1024 * 1024;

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

/** An answer's bytes, or nothing where there are more of them than are passed on. */
const bytesOf = async (
  response: Response,
  most: number,
): Promise<Buffer | undefined> => {
  if (Number(response.headers.get("content-length")) > most) return undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  for (;;) {
    const { done, value } = (await reader?.read()) ?? { done: true };
    if (done || !value) break;
    size += value.byteLength;
    if (size > most) return undefined;
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
};

/** Why an address was not read, as the app is told it: never in a resource's words. */
const refusalOf = (error: unknown, address: string): WebRefusal =>
  error instanceof Refused &&
  (error.message === REDIRECTS_OFF_THE_WEB ||
    error.message === notPublic(new URL(address).origin))
    ? "private"
    : "unreachable";

export interface WebOptions {
  /** What reads the web: the server's guarded `fetch`. */
  fetch: typeof globalThis.fetch;
  /** The asker's own signal: it lets go, and so does this. */
  signal?: AbortSignal;
  most?: number;
  wait?: number;
}

/**
 * A read of one of the server's addresses for the web (`webUri`): what the web answered
 * there, or why nothing is passed on.
 */
export const readWeb = async (
  uri: string,
  { fetch, signal, most = MOST_WEB_BYTES, wait = WEB_WAIT }: WebOptions,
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

  const request = webRequestOf(uri);
  if (!request) return answered({ refused: "address" });
  const { range } = request;
  // A part is no larger than an answer: more is asked for in more parts.
  if (range && range[1] - range[0] + 1 > most)
    return answered({ refused: "large" });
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
    // A server that takes no range answers with the whole file, which may be too much.
    const bytes = await bytesOf(response, most);
    if (!bytes) return answered({ refused: "large" });
    return answered(
      {
        status: response.status,
        bytes: bytes.byteLength,
        ...(range && partOf(response)),
        ...movedTo(response, request.address),
      },
      { type: typeOf(response), bytes },
    );
  } catch (error) {
    // The asker let go: there is no one to answer.
    if (signal?.aborted) throw error;
    return answered({
      refused: late ? "slow" : refusalOf(error, request.address),
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
    // An answer not read to its end is let go of, so nothing holds the server open.
    controller.abort();
  }
};
