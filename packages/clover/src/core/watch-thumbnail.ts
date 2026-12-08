import { subscribeAccess } from "./auth/access";
import { awaitAccess } from "./auth/awaiting";
import type { CloverRequest } from "./request";
import { picture, type ThumbnailSource } from "./thumbnail";

/**
 * `resolveThumbnail`'s URL, given to `onPicture` now and given again whenever it changes as
 * access to the image is granted or let go (IIIF Authorization Flow 2.0). An image whose
 * `info.json` declares a probe is its fallback until then, and its probe is asked quietly,
 * only with a token the page holds once the user has been let in to another image behind
 * the same access service, never the user (`core/auth/check.ts`): so Document's other
 * pages show as sharp as the one the user opened. Returns a function that stops it.
 *
 * What `useThumbnail` (`react/useThumbnail.ts`) and, as web components, the root's
 * `clover.thumbnail()` run on, and never exported: the elements carry their own copy of
 * the authorization state, so this from another entry would never hear of their grants.
 *
 * A module of its own, apart from `thumbnail.ts`, which every page with Items loads: only
 * a page that makes such a picture loads this, and what it waits on (`auth/awaiting.ts`).
 */
export function watchThumbnail(
  source: ThumbnailSource,
  size: number,
  request: CloverRequest | undefined,
  onPicture: (url: string | undefined) => void,
): () => void {
  let live = true;
  let asked = 0;
  // Nothing given yet: its first URL is given, even none.
  let given: string | null | undefined = null;
  let stop: (() => void) | undefined;
  const make = () => {
    const at = ++asked;
    void picture(source, size, request, (address, probes) => {
      awaitAccess(address, probes, request);
      if (live) stop ??= subscribeAccess(make);
    }).then((url) => {
      if (!live || at !== asked || url === given) return;
      given = url;
      onPicture(url);
    });
  };
  make();
  return () => {
    live = false;
    stop?.();
  };
}
