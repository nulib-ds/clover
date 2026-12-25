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
) => Promise<void> | void;

const awaiting = new Map<string, Parameters<Awaiting>>();
/** What each was last asked, which settles as its answer comes. */
const answers = new Map<string, Promise<void> | void>();
let ask: Awaiting | undefined;

/**
 * A picture of `address` waits for access to it, to be asked about quietly, once for all
 * that wait. Where a flow is under way, what it returns settles as the answer comes.
 */
export function awaitAccess(
  address: string,
  probes: ProbeEntry[],
  request?: CloverRequest,
): Promise<void> | void {
  if (!awaiting.has(address)) {
    awaiting.set(address, [address, probes, request]);
    answers.set(address, ask?.(address, probes, request));
  }
  return answers.get(address);
}

/** The flow asks about `address` again, as a token is had: that answer, for all that wait. */
export function askedAgain(address: string, answer: Promise<void>): void {
  answers.set(address, answer);
}

/** The flow, as it begins: told of each picture waiting, and of each that comes. */
export function askAwaiting(asker: Awaiting): void {
  ask = asker;
  for (const each of awaiting.values()) answers.set(each[0], asker(...each));
}

/** Test seam: forget the pictures waiting. */
export function resetAwaiting(): void {
  awaiting.clear();
  answers.clear();
}
