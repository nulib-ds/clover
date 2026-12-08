/**
 * What the page knows of access to the resources Clover shows, by IIIF Authorization Flow
 * 2.0: each address a probe covers (an image service, by its base; any other resource, by
 * its own URL), and whether access to it is granted, and with the browser's cookies. The
 * gate writes it as its checks end (`check.ts`). What loads a picture reads it, so a
 * granted image service's tiles go with the cookies its access service set
 * (`lib/renderer/io/decode.ts`), its pictures are made from its `info.json`
 * (`core/thumbnail.ts`) and made again as it changes (`core/watch-thumbnail.ts`), and a refusal of its tiles is never taken for a size the server
 * will not make (`CanvasRenderer`'s `refused`).
 *
 * One record for the page, as the cookies are the browser's: every Clover on it follows.
 * Here, apart from the rest of the flow, as the renderer and every Canvas read it.
 */

import type { ProbeEntry } from "./probes";

export interface Access {
  /** The probe said the resource would answer: show it. */
  granted: boolean;
  /**
   * Its requests go with the browser's cookies: access came by a token, which stands for
   * a cookie its access service set. Access granted with no token (an open resource, an
   * address the server knows) needs none, and a request without them is the one a
   * server that answers any origin (`Access-Control-Allow-Origin: *`) lets the page read.
   */
  credentials: boolean;
}

const known = new Map<string, Access>();
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of [...listeners]) listener();
};

/** An Image API request's last four parts: its region, size, rotation and quality. */
const IMAGE_REQUEST =
  /\/[^/?#]+\/[^/?#]+\/[^/?#]+\/[^/?#]+\.[a-z0-9]+(?:[?#].*)?$/i;

/**
 * What is known of access to `url`: its own, else its image service's, where `url` is one
 * of that service's requests or its `info.json`. Nothing where no probe covers it.
 */
export function accessTo(url: string | undefined): Access | undefined {
  if (!known.size || !url) return undefined;
  return (
    known.get(url) ??
    known.get(url.replace(/\/info\.json$/, "")) ??
    known.get(url.replace(IMAGE_REQUEST, ""))
  );
}

/** Record what a check found for `address`; `null` forgets it. */
export function setAccess(address: string, access: Access | null): void {
  const was = known.get(address);
  const same = access
    ? was?.granted === access.granted && was.credentials === access.credentials
    : !was;
  if (same) return;
  if (access) known.set(address, access);
  else known.delete(address);
  tell();
}

/**
 * Called whenever access to a resource on the page is granted or let go, as a picture made
 * of one may then be made again (`watchThumbnail`). Returns a function that stops it.
 */
export function subscribeAccess(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * A resource a probe covers, found before access to it is granted: where it is (its
 * image service, as its `info.json` names it, or its own URL), the probes that say so,
 * and the scene's image it is (`image`), for the Canvas to hold back and check.
 */
export class AccessError extends Error {
  constructor(
    readonly address: string,
    readonly probes: ProbeEntry[],
    readonly image?: string,
  ) {
    super(`Access to ${address} is controlled`);
    this.name = "AccessError";
  }
}

/** Whether an error says a resource waits for access (`AccessError`), by its name. */
export const isAccessError = (error: unknown): error is AccessError =>
  (error as AccessError | null)?.name === "AccessError";

/** Test seam: forget what is known. */
export function resetAccess(): void {
  known.clear();
  tell();
}
