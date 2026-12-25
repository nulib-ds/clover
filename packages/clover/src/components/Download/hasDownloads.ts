import { followable } from "../../core/followable";
import { selectSequence, selectVisibleCanvases } from "../../core/selectors";
import { asArray } from "../../lib/asArray";
import { useClover, useCloverSelector } from "../../react/context";
import { printable } from "./printable";

/*
 * Whether there is anything to download, read apart from the downloads themselves
 * (`downloads.ts`), which load with what lists them (`Download.tsx`): About offers its
 * Download button and its section by this, and Document's toolbar its button, so a first
 * view never carries the list.
 */

type Json = Record<string, any>;

/**
 * A `rendering` that names a file by an address Clover follows (`followable`): what
 * `useDownloads` lists.
 */
const offers = (resource: Json | null | undefined) =>
  (asArray(resource?.rendering) as Json[]).some((item) =>
    followable(item?.id ?? item?.["@id"]),
  );

/**
 * Whether the Manifest, or a Canvas in view, has a `rendering` to download, or, where the
 * Root's `print` is on, a Canvas has an image Print can ask for: whether `Download` lists
 * anything. A layout of your own can ask first, and leave out the button or the box that
 * would hold it. Known as soon as the resource is, so an offer never comes late, or goes
 * from under focus:
 *
 * ```jsx
 * return Clover.useHasDownloads() ? <Clover.Download /> : null;
 * ```
 */
export function useHasDownloads(): boolean {
  const { print } = useClover();
  return useCloverSelector(
    ({ manifest, canvasId }) =>
      offers(manifest as never) ||
      selectVisibleCanvases(manifest, canvasId).some((canvas) =>
        offers(canvas as never),
      ) ||
      Boolean(print && selectSequence(manifest).canvases.some(printable)),
  );
}
