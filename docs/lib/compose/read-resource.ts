import {
  type Structure,
  pagesNamed,
  structureOf,
  wordsUnread,
} from "docs/lib/compose/structure";
import {
  decodeContentState,
  resolveContentState,
} from "../../../packages/clover/src/core/content-state-reader";

/**
 * A IIIF resource, read for its structure only (AGENTS.md, "Agent tools (WebMCP)"):
 * from the address an agent gives, or the content state, as Clover reads one
 * (`core/content-state-reader.ts`), or the resource itself, given whole as JSON
 * (`wholeOf`), which is read as it is given, with nothing fetched. Bounded, as what an
 * agent asks a browser or a server to fetch should be: an address on the web only
 * (`http:` or `https:`), sent from a page without the user's cookies or the page's
 * address, waited for so long, and read to so many bytes, as a resource given whole is.
 * A server gives a `fetch` of its own, which keeps to the addresses it may read and says
 * why it will not read another (`Refused`). What comes back is untrusted: of what
 * `readResource` reads, only its structure leaves this module (`structure.ts`), never its
 * words. `readJson` is the same read, for a caller that must have the resource itself:
 * Clover for MCP servers, which shows one in a conversation, checks a place against its
 * Canvases and gives the model its bounded summary (`packages/clover/mcp/src/preview.ts`).
 * No tool a docs page offers calls it.
 */

/** How long to wait for it, in ms, and how much of it to read, in bytes. */
export const WAIT = 10_000;
export const MOST_BYTES = 8_000_000;

/**
 * What was read: where from (`address`), which a resource given whole, as JSON, has
 * none of, and what it holds.
 */
export type ReadResource =
  | { ok: true; address?: string; structure: Structure }
  | { ok: false; says: string };

export type ReadJson =
  | { ok: true; address?: string; json: unknown }
  | { ok: false; says: string };

export interface ReadOptions {
  fetch?: typeof globalThis.fetch;
  signal?: AbortSignal;
  wait?: number;
  most?: number;
}

/** What else a structure is read for. */
export interface StructureOptions extends ReadOptions {
  /** A need asks for what the work's pages say (`asksForWords`, `suggest.ts`). */
  words?: boolean;
}

/** How many of a work's pages of annotations are read for its words: one may be blank. */
export const MOST_SAMPLED = 3;

/**
 * What a `fetch` given to `readResource` throws to say why it will not read an address,
 * as a server's does of one it may not reach (a private network's, say). Its message is
 * the answer, so it is written for the agent that asked.
 */
export class Refused extends Error {}

export const isWebAddress = (value: string) => {
  try {
    const { protocol, hostname } = new URL(value);
    return (protocol === "http:" || protocol === "https:") && hostname !== "";
  } catch {
    return false;
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/**
 * What a content state's target names, where it is given on its own: Clover's
 * `REFERENCED` (`packages/clover/src/core/load.ts`).
 */
const NAMED = /^(Manifest|Collection|Canvas|Timeline|Scene|Range)$/;

/**
 * Whether JSON names what to read, as a content state does, rather than being the
 * resource itself: by Clover's own rule (`isContentState`, `core/load.ts`, which
 * `read-resource.test.ts` holds this to, through Clover's loader). An annotation of any
 * motivation (Presentation 2's `oa:Annotation` too), a SpecificResource, or a resource
 * only named, by its `id` and `type`, with no `items` of its own (nor a paged
 * Collection's `first`).
 */
const namesWhatToRead = (json: Record<string, unknown>) =>
  json.type === "Annotation" ||
  json["@type"] === "oa:Annotation" ||
  json.type === "SpecificResource" ||
  (typeof json.type === "string" &&
    NAMED.test(json.type) &&
    Boolean(json.id) &&
    !json.items &&
    !json.first);

/**
 * What was given as JSON, an object or its text: a resource given whole (`wholeOf`), or a
 * content state, which names what to read. Nothing for an address, or for a content state
 * encoded, as a link carries one.
 */
export function jsonOf(given: unknown): Record<string, unknown> | undefined {
  let json = given;
  if (typeof given === "string") {
    const text = given.trim();
    if (!text.startsWith("{")) return undefined;
    try {
      json = JSON.parse(text);
    } catch {
      return undefined;
    }
  }
  return isRecord(json) ? json : undefined;
}

/**
 * A resource given whole, as JSON: an object, or its text, that Clover shows as it is
 * given, with nothing to fetch for it (Mat, 2026-12-12: "any iiif resource clover handles
 * should be able to be handed direct as on the fly created json"). One made as it is
 * needed, or one published and reshaped: a Collection of what a search found, a
 * Manifest of Canvases from several, annotations made apart from any Manifest. Nothing
 * for an address, or for a content state, which names what to read.
 */
export function wholeOf(given: unknown): Record<string, unknown> | undefined {
  const json = jsonOf(given);
  return json && !namesWhatToRead(json) ? json : undefined;
}

/**
 * The address to read: as given, or what a content state opens, as text or as an object.
 * None for a resource given whole, which is read as it is.
 */
export function addressOf(given: unknown) {
  if (wholeOf(given)) return undefined;
  const text =
    typeof given === "string"
      ? given.trim()
      : isRecord(given)
        ? JSON.stringify(given)
        : "";
  if (isWebAddress(text)) return text;
  const state = text ? decodeContentState(text) : null;
  const id = state ? resolveContentState(state)?.id : undefined;
  return id && isWebAddress(id) ? id : undefined;
}

/**
 * The Manifest a content state opens, which `addressOf` is not where that is in a
 * Collection: what the Canvas it goes to is in. Nothing for any other way of naming a
 * resource, whose address alone does not say what it is.
 */
export function manifestOpened(given: unknown) {
  if (wholeOf(given)) return undefined;
  const text = typeof given === "string" ? given.trim() : JSON.stringify(given);
  const state = text && !isWebAddress(text) ? decodeContentState(text) : null;
  const opened = state ? resolveContentState(state) : undefined;
  const id = opened?.type === "Manifest" ? opened.id : opened?.manifestId;
  return id && isWebAddress(id) ? id : undefined;
}

/** What a resource given whole weighs, in bytes: its text, as it came. */
const bytesOf = (given: unknown) =>
  new TextEncoder().encode(
    typeof given === "string" ? given : JSON.stringify(given),
  ).byteLength;

/** Its text, to `most` bytes; past that, nothing. */
async function textOf(response: Response, most: number) {
  if (Number(response.headers.get("content-length")) > most) return undefined;
  if (!response.body) {
    const text = await response.text();
    return text.length > most ? undefined : text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > most) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/**
 * A resource as the JSON its address answers with, or as it was given whole, or why it
 * could not be read: bounded as this module says, and untrusted, every word of it.
 */
export async function readJson(
  given: unknown,
  {
    fetch = globalThis.fetch,
    signal,
    wait = WAIT,
    most = MOST_BYTES,
  }: ReadOptions = {},
): Promise<ReadJson> {
  const whole = wholeOf(given);
  if (whole)
    return bytesOf(given) > most
      ? {
          ok: false,
          says: `The resource given is larger than ${most / 1_000_000} MB, more than this reads.`,
        }
      : { ok: true, json: whole };
  if (typeof given === "string" && given.trim().startsWith("{")) {
    try {
      JSON.parse(given);
    } catch {
      return {
        ok: false,
        says: "The resource given as JSON does not parse: give it as an object, or as JSON's text.",
      };
    }
  }
  const address = addressOf(given);
  if (!address)
    return {
      ok: false,
      says: "Give a IIIF resource's address on the web (https://…), a content state, or the resource itself, as JSON.",
    };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), wait);
  const stop = () => controller.abort();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    signal?.throwIfAborted();
    const response = await fetch(address, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    if (!response.ok)
      return { ok: false, says: `The resource answered ${response.status}.` };
    const text = await textOf(response, most);
    if (text === undefined)
      return {
        ok: false,
        says: `The resource is larger than ${most / 1_000_000} MB, more than this reads.`,
      };
    try {
      return { ok: true, address, json: JSON.parse(text) as unknown };
    } catch {
      return { ok: false, says: "The resource is not JSON." };
    }
  } catch (error) {
    // The caller's own cancel is theirs to hear.
    if (signal?.aborted) throw error;
    if (error instanceof Refused) return { ok: false, says: error.message };
    if (controller.signal.aborted)
      return {
        ok: false,
        says: `The resource did not answer within ${wait / 1000} seconds.`,
      };
    return {
      ok: false,
      says: "The resource could not be read: its server did not answer, or refused. Read from a web page, it must also let other sites read it (CORS).",
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
    // Nothing more is wanted of it: an answer not read to its end (one that was not
    // `ok`, or too large) is let go, so its connection is not held open.
    controller.abort();
  }
}

/**
 * An AnnotationCollection's first page, where the collection only names it, read as the
 * collection was and bounded the same way: so what its annotations are, and where they
 * open, can be told (`structureOf`'s `first`). Nothing for any other resource, for a
 * collection that holds its first page, or for a page that could not be read, which
 * leaves the collection's structure saying it names pages unread.
 */
export async function firstPageOf(
  json: unknown,
  options: ReadOptions = {},
): Promise<unknown> {
  if (!isRecord(json)) return undefined;
  const type = String(json.type ?? json["@type"] ?? "").replace(/^[a-z]+:/, "");
  if (type !== "AnnotationCollection" && type !== "Layer") return undefined;
  const first = Array.isArray(json.first) ? json.first[0] : json.first;
  if (isRecord(first) && (first.items || first.resources)) return undefined;
  const address = isRecord(first) ? (first.id ?? first["@id"]) : first;
  if (typeof address !== "string" || !isWebAddress(address)) return undefined;
  const read = await readJson(address, options);
  return read.ok ? read.json : undefined;
}

/**
 * A resource's structure from its JSON, as `readJson` gives it: an AnnotationCollection's
 * by its first page, read first (`firstPageOf`). Where its words are asked for (`words`)
 * and it says none, as most libraries' books keep their OCR in pages of annotations they
 * only name, a few of those are read, as the work was and bounded the same way. One that
 * could not be is passed over. Nothing for JSON that is no resource Clover shows.
 */
export async function structureRead(
  json: unknown,
  { words, ...options }: StructureOptions = {},
) {
  const structure = structureOf(json, {
    first: await firstPageOf(json, options),
  });
  if (!words || !structure || !wordsUnread(structure)) return structure;
  const pages = await Promise.all(
    pagesNamed(json, MOST_SAMPLED)
      .filter(isWebAddress)
      .map((address) => readJson(address, options)),
  );
  return structureOf(json, {
    pages: pages.flatMap((read) => (read.ok ? [read.json] : [])),
  });
}

/** What Clover opens, as an answer says it of JSON that is none of it. */
export const CLOVER_OPENS =
  "a Manifest, a Collection, a Canvas, a Timeline, a Scene, annotations, or an image's info.json";

/** A resource's structure, or why it could not be read. */
export async function readResource(
  given: unknown,
  options: StructureOptions = {},
): Promise<ReadResource> {
  const read = await readJson(given, options);
  if (!read.ok) return read;
  const structure = await structureRead(read.json, options);
  if (!structure)
    return {
      ok: false,
      says: `The resource is not a IIIF resource Clover opens: ${CLOVER_OPENS}.`,
    };
  return {
    ok: true,
    ...(read.address && { address: read.address }),
    structure,
  };
}

/**
 * A resource as an answer names it: its address or content state, as it was given, or,
 * for one given whole, what it is, so its JSON is not said again.
 */
export const resourceNamed = (resource: string) =>
  wholeOf(resource) ? "the resource given as JSON" : resource;
