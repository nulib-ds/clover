import { parseAnnotationTarget } from "./annotations";
import { paintedBodies } from "./painted-bodies";
import { type ThumbnailSource, paintedImage } from "./thumbnail";
import type { RegionShare } from "../lib/renderer/sources/sizedImage";

type Json = Record<string, any>;

/*
 * Apart from `thumbnail.ts`, which every strip loads: only a picture of a Canvas as large
 * as it is drawn (Document's pages) lays each of its images where the Canvas paints it.
 */

/** One image a Canvas paints, as a source, and where on the Canvas it is painted. */
export interface PaintedSource extends ThumbnailSource {
  /**
   * The part of the Canvas it is painted on (its target's `xywh`), in shares of the
   * Canvas: 0 to 1 across and down. None where it is painted on all of it.
   */
  place?: RegionShare;
}

/**
 * Every image a Canvas paints, in painting order (a later one over an earlier), each as a
 * source to be sized by `resolveThumbnail`, cut to the region of it the Canvas shows, and
 * with the part of the Canvas it is painted on (`place`). A picture of the Canvas is each
 * of them in its place, as the Canvas lays them: one photograph inset in another
 * (Cookbook 0036), a manuscript's fragments set on one page. Of its images on a time (an
 * animation's frames), the first alone, as the Canvas shows at rest. None where it paints
 * no image, for which `stillSource` finds its placeholder's or its own `thumbnail`.
 */
export function paintedSources(canvas: unknown): PaintedSource[] {
  const value = canvas as Json | undefined;
  const width = Number(value?.width);
  const height = Number(value?.height);
  const sources: PaintedSource[] = [];
  let timed = false;
  for (const painted of paintedBodies(value)) {
    const source = paintedImage(painted);
    if (!source) continue;
    const { rect, t } = parseAnnotationTarget(painted.annotation.target);
    if (t) {
      if (timed) continue;
      timed = true;
    }
    // All of the Canvas, said in full (`#xywh=0,0,width,height`), is no place of its own.
    const placed =
      rect &&
      width > 0 &&
      height > 0 &&
      (rect.x || rect.y || rect.w !== width || rect.h !== height);
    sources.push(
      placed
        ? {
            ...source,
            place: {
              x: rect.x / width,
              y: rect.y / height,
              width: rect.w / width,
              height: rect.h / height,
            },
          }
        : source,
    );
  }
  return sources;
}
