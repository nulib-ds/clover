/** A `TrustedScriptURL`, which a policy of the page's own makes (Trusted Types). */
interface TrustedScriptUrl {
  toJSON(): string;
}

/**
 * Where PDF.js's worker is served from, for every PDF. Clover brings the worker itself
 * (`components/Pdf/worker.ts`), so a page sets one only to serve its own copy, as a Content
 * Security Policy that refuses `blob:` workers needs, or one that asks for Trusted Types.
 */
let workerUrl: string | TrustedScriptUrl | undefined;

/**
 * Serve PDF.js's worker from `url` for every PDF Clover shows: a copy of
 * `@nulib/clover/pdf-worker.js`, with one of `@nulib/clover/pdf-decoders.js` beside it, both
 * by their own names and copied again at each upgrade of Clover. A page that asks for
 * Trusted Types gives a `TrustedScriptURL` from a policy of its own.
 */
export function setPdfWorkerUrl(
  url: string | TrustedScriptUrl | undefined,
): void {
  workerUrl = url;
}

export function getPdfWorkerUrl(): string | TrustedScriptUrl | undefined {
  return workerUrl;
}
