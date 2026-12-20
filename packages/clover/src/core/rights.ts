/**
 * A resource's `rights`, the address of the license or rights statement that applies to
 * it: the string Presentation 3 gives, or the `id` of an object that names one, as
 * Europeana writes its Manifests' and Canvases' (`{ "id": "http://…", "type": "Text" }`;
 * Mat, 2026-12-19: "Link to its id"). Of several, which Presentation 3 does not give
 * either, the first that reads; nothing for anything else, which no link could hold. In
 * a module of its own, so a page that never shows rights never carries it.
 */
export function rightsOf(value: unknown): string | undefined {
  for (const each of Array.isArray(value) ? value : [value]) {
    const address =
      typeof each === "string" ? each : (each as { id?: unknown } | null)?.id;
    if (typeof address === "string" && address) return address;
  }
  return undefined;
}
