import { useEffect, useState } from "react";

import { picture, type ThumbnailSource } from "../core/thumbnail";
import { requestKey } from "../core/request";
import { useClover } from "./context";

/**
 * A picture of `source` at about `size` pixels on its longer side, for a picture that
 * stays on the page: the URL `resolveThumbnail` gives (an image's own at once, a service's
 * once its `info.json` is read), given again as access to the image is granted or let go
 * (IIIF Authorization Flow 2.0), so it shows the image itself once the user is let in.
 * None for no source: give `null` until the picture is wanted.
 *
 * A source is read by what it holds, so a new object for the same image each render asks
 * nothing again, and another image's puts the last one's URL away at once. As web
 * components, the root's `clover.thumbnail()` (`web-components/elements/api.ts`).
 *
 * A module of its own, apart from `hooks.ts`, which every page loads. What follows access
 * (`watchThumbnail`) loads only for an image whose `info.json` declares a probe: an open
 * image's picture is made once, as `resolveThumbnail` makes it.
 */
export function useThumbnail(
  source: ThumbnailSource | null | undefined,
  size: number,
): string | undefined {
  const { clover } = useClover("useThumbnail");
  const request = clover.request;
  const key = source ? JSON.stringify(source) : "";
  const [made, setMade] = useState<{ key: string; url: string | undefined }>();
  useEffect(() => {
    const given = key ? (JSON.parse(key) as ThumbnailSource) : null;
    if (!given || given.src) return;
    let live = true;
    let stop: (() => void) | undefined;
    const give = (url: string | undefined) => {
      if (live)
        setMade((last) =>
          last?.key === key && last.url === url ? last : { key, url },
        );
    };
    void picture(given, size, request, () =>
      import("../core/watch-thumbnail").then(({ watchThumbnail }) => {
        if (live) stop = watchThumbnail(given, size, request, give);
      }),
    ).then(give);
    return () => {
      live = false;
      stop?.();
    };
    // By what the request says, as a page may write it anew at every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size, requestKey(request)]);
  return made?.key === key ? made.url : source?.src;
}
