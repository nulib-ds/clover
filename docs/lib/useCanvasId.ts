import { useEffect, useState } from "react";

/**
 * The id of the Canvas labeled `label` in the Manifest at `url`, as it gives it, for an
 * example that opens there: undefined until it is read, and null where it could not be, or
 * has none so labeled. A mock's ids are the published site's, but `npm run dev` answers
 * some from a live copy, its ids under the dev server (see /docs/mocks), so an example
 * names its Canvas by the label they share.
 */
export function useCanvasId(url: string | null, label?: string) {
  const [id, setId] = useState<string | null | undefined>();
  useEffect(() => {
    setId(undefined);
    if (!url || !label) return;
    const stop = new AbortController();
    fetch(url, { signal: stop.signal })
      .then((response) => response.json())
      .then((manifest) => {
        const canvas = manifest.items?.find(
          (each: { label?: Record<string, string[]> }) =>
            Object.values(each.label ?? {}).some((values) =>
              values.includes(label),
            ),
        );
        setId(canvas?.id ?? null);
      })
      .catch(() => {
        if (!stop.signal.aborted) setId(null);
      });
    return () => stop.abort();
  }, [url, label]);
  return id;
}
