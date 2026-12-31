/**
 * Whether a web address says whose it is: what is counted of addresses, by the docs' own
 * analytics (`docs/lib/tag-manager.ts`) and by the log of the server for everyone
 * (`packages/clover/mcp/src/record.ts`), names no person that the address itself says it
 * is of (Mat, 2026-12-31: the export gives a person's annotations an address of their own
 * to share, so what they share is read there). A library's own site is said, as ever, and
 * so is a `manifest.json` at a host of someone's own, which nothing tells from a library's.
 */

/** Services that give a person a site at their own name: the host before it says who. */
const SERVICES =
  /(?:^|\.)(github\.io|githubusercontent\.com|gitlab\.io|codeberg\.page|netlify\.app|vercel\.app|pages\.dev|web\.app|firebaseapp\.com|neocities\.org|wordpress\.com|blogspot\.com)$/;

/**
 * A person's own part of a site, as many a university's web space has, at its root or
 * further in: `/~ahalloran/`, `/people/~ahalloran/`.
 */
const OWN_PART = /\/(?:~|%7e)[^/]/i;

/** The files an export names itself, on whatever site they are put (`published.ts`). */
const EXPORTED = /\/(?:annotations(?:-\d+)?|clover-layout)\.json$/;

/**
 * Where an address is, naming no person: its host with its port; of a site a service
 * gives, the service alone; and nothing for a file Clover wrote for someone, which may be
 * at a name of their own.
 */
export function siteOnly(address: URL): string | undefined {
  const [, service] = SERVICES.exec(address.hostname.toLowerCase()) ?? [];
  if (service) return service;
  return EXPORTED.test(address.pathname)
    ? undefined
    : address.host.toLowerCase();
}

/** Whether an address says whose it is by itself, so that its site alone may be said. */
export const saysWhose = (address: URL) =>
  siteOnly(address) !== address.host.toLowerCase() ||
  OWN_PART.test(address.pathname);
