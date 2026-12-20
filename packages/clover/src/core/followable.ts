/**
 * The one rule for an address Clover links to, or opens, from a resource: by http, https
 * or mailto, its scheme read past any white space around it, as IIIF's HTML may link
 * (`sanitize.ts`). Never a script's (`javascript:`, `vbscript:`), a document's (`data:`),
 * a file's or any other scheme a resource could write, and never an address with none,
 * which an id in IIIF always has. A module of its own, so a page that shows no link
 * loads none of it.
 */
export const FOLLOWABLE = /^(?:https?|mailto):/i;

/** The address as written, where Clover may link to it or open it; else nothing. */
export const followable = (address: unknown): string | undefined =>
  typeof address === "string" && FOLLOWABLE.test(address.trim())
    ? address
    : undefined;
