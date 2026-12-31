/*
 * Whether a page on another site can read a work's record. A conversation shows a record
 * its server read; a page Clover exports has no server, and a browser gives it only what
 * the record's own site lets others read (CORS). So an export says where that is refused,
 * or the page opens on an error and nobody was told.
 *
 * What a site says of its record is all a server can ask, and one that answers a server may
 * still stop a browser: the Art Institute of Chicago's record is open to every site, and
 * the bot check before it refused it to two browsers here (2026-12-30). So a page is also
 * said to be worth opening once where it will be (`index.html`'s `about`,
 * `docs/lib/compose/export.ts`).
 */
import { type Issue, layoutGiven, worksRead } from "./engine";

/** A site no work is on, named as a browser names the page that asks. */
const ELSEWHERE = "https://example.org";

/** How long a record's site is given to answer: the files are written either way. */
export const CLOSED_WAIT = 6_000;

/** Whether the record's site lets another read it; nothing where it did not answer. */
async function letsOthers(
  address: string,
  fetch: typeof globalThis.fetch,
  signal?: AbortSignal,
): Promise<boolean | undefined> {
  const wait = AbortSignal.timeout(CLOSED_WAIT);
  try {
    const response = await fetch(address, {
      headers: { origin: ELSEWHERE },
      signal: signal ? AbortSignal.any([signal, wait]) : wait,
    });
    const lets = (
      response.headers.get("access-control-allow-origin") ?? ""
    ).trim();
    await response.body?.cancel().catch(() => undefined);
    if (response.status >= 500 || response.status === 429) return undefined;
    return lets === "*" || lets === ELSEWHERE;
  } catch {
    return undefined;
  }
}

/**
 * One work for each site a page reads as it opens (`worksRead`): what a site lets others
 * read is its rule for all of them, and a gallery has many.
 */
const worksIn = (input: unknown): string[] => [
  ...new Map(
    worksRead(layoutGiven(input)).map((work) => [new URL(work).origin, work]),
  ).values(),
];

/**
 * What an export that holds says of the works whose sites keep their records to
 * themselves.
 */
export async function closedSaid(
  input: unknown,
  fetch: typeof globalThis.fetch,
  signal?: AbortSignal,
): Promise<Issue[]> {
  const works = worksIn(input);
  const lets = await Promise.all(
    works.map((work) => letsOthers(work, fetch, signal)),
  );
  const closed = works.filter((_, at) => lets[at] === false);
  return closed.map((work) => ({
    level: "note",
    at: "resource",
    says: `${new URL(work).origin} lets no other site read its record, so a page with it opens on "Error loading resource." The conversation shows it because Clover's server reads it. Tell the user before they publish: link to the work's own page, or use a copy of the record and its images from a site that allows it.`,
  }));
}
