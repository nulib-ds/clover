/**
 * The pictures made of an image under a probe that no Body shows (`watchThumbnail`, as
 * Document's other pages are), by the image's service: its probes, and how to ask them.
 * The flow reads them once it has loaded with the first probe a Body found (`check.ts`),
 * and asks about each quietly, never the user (IIIF Authorization Flow 2.0).
 *
 * Apart from `access.ts`, which every Canvas loads: only a page that makes such a
 * picture, and the flow, load this.
 */

import type { CloverRequest } from "../request";
import type { ProbeEntry } from "./probes";

type Awaiting = (
  address: string,
  probes: ProbeEntry[],
  request?: CloverRequest,
) => void;

const awaiting = new Map<string, Parameters<Awaiting>>();
let ask: Awaiting | undefined;

/** A picture of `address` waits for access to it, to be asked about quietly. */
export function awaitAccess(
  address: string,
  probes: ProbeEntry[],
  request?: CloverRequest,
): void {
  if (awaiting.has(address)) return;
  awaiting.set(address, [address, probes, request]);
  ask?.(address, probes, request);
}

/** The flow, as it begins: told of each picture waiting, and of each that comes. */
export function askAwaiting(asker: Awaiting): void {
  ask = asker;
  for (const each of awaiting.values()) asker(...each);
}

/** Test seam: forget the pictures waiting. */
export function resetAwaiting(): void {
  awaiting.clear();
}
