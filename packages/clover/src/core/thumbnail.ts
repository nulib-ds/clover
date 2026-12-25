import type { CloverRequest } from "./request";
import { accessTo } from "./auth/access";
import type { ProbeEntry } from "./auth/probes";
import {
  type ImageServiceInfo,
  fetchInfo,
  findImageServiceId,
  protectedInfo,
} from "../lib/renderer/sources/imageService";
import {
  type RegionShare,
  sizedImageUrl,
} from "../lib/renderer/sources/sizedImage";
import { paintedBodies } from "./painted-bodies";
import { asArray } from "../lib/asArray";

/**
 * A small picture of a IIIF resource, for a list or a strip of them.
 *
 * - The resource's own `thumbnail` comes first; then, for a Canvas, the first image it
 *   paints, cut to the region of it the painting shows where it shows only part (an
 *   `ImageApiSelector`'s, Cookbook 0299); then its placeholder or accompanying Canvas's
 *   (video and sound).
 * - An image service is asked for nothing until its own `info.json` has been read (the
 *   renderer's cached fetch, so a Canvas shown later does not ask again), and then only
 *   as strictly as it says it can answer (`sizedImageUrl`): never more than the image has,
 *   nor than its limits, at level 0 only a size it lists (Mat, 2026-10-24: "be
 *   responsible when making IIIF image server requests"). What a manifest says of a
 *   service is not trusted to say what its server does.
 * - A `thumbnail` whose own `width` and `height` already fit the size (`resolveThumbnail`)
 *   is used as the manifest gives it, with no `info.json` read: the publisher's own URL,
 *   not one built from what a service says.
 * - Without a service, the image itself is used.
 */

export interface ThumbnailSource {
  /** Ready to use: an image with no service. */
  src?: string;
  /** An image service: its `info.json` is read before a URL is made (`resolveThumbnail`). */
  service?: string;
  /**
   * Only part of the image: shares of it (a target's region), or a region in Image API
   * syntax in the service's own pixels (a painting's selector), read against its `info.json`.
   */
  region?: RegionShare | string;
  /**
   * Where the server cannot cut `region` (level 0), the whole image instead, at a size it
   * lists, rather than nothing: a georeferenced sheet's picture (`Map`).
   */
  orWhole?: boolean;
  /** Used if the service cannot answer. */
  fallback?: string;
  /** The pixels `fallback` is, as its own `width` and `height` say (a `thumbnail`'s). */
  fallbackSize?: { width: number; height: number };
}

type Json = Record<string, any>;

/**
 * A painted body (`paintedBodies`) as a source, where it is an image (`Image`, or, with no
 * type, one whose `format` does not say it is something else, a PDF or a video, which would
 * show as a broken picture): all of it, or only the region of it the painting shows (an
 * `ImageApiSelector`'s, Cookbook 0299), as the Canvas cuts it. A server that cannot cut
 * the region gives the whole image at a size it lists (`orWhole`), never nothing.
 */
export function paintedImage({
  body,
  region,
}: {
  body: Json;
  region?: string;
}): ThumbnailSource | null {
  if (
    body.type
      ? body.type !== "Image"
      : !body.id || !/^image\//i.test(body.format || "image/")
  )
    return null;
  const source = imageSource(body, region);
  return source?.region === undefined ? source : { ...source, orWhole: true };
}

/** The first image a Canvas paints (a `Choice`'s first item, a SpecificResource's source). */
function paintedSource(container: Json | undefined): ThumbnailSource | null {
  for (const painted of paintedBodies(container)) {
    const source = paintedImage(painted);
    if (source) return source;
  }
  return null;
}

/**
 * A region in Image API syntax (`x,y,w,h` in the image's pixels, or `pct:`) as shares of
 * an image this size. Null for one it cannot read (`square`, `1.2.3,0,9,9`).
 */
function regionShare(
  region: string,
  { width, height }: { width: number; height: number },
): RegionShare | null {
  if (region === "full") return { x: 0, y: 0, width: 1, height: 1 };
  const [, percent, ...parts] =
    /^(pct:)?([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/.exec(region) ?? [];
  const [x, y, w, h] = parts.map(Number);
  // `NaN` where one is missing, or is no number.
  if (Number.isNaN(x + y + w + h)) return null;
  const [across, down] = percent ? [100, 100] : [width, height];
  return { x: x / across, y: y / down, width: w / across, height: h / down };
}

/**
 * An image body (or a bare `{ service }`) as a source: its service, to be read before it
 * is asked for anything (`resolveThumbnail`), with all of it or the `region` of it a
 * painting cuts out (Image API region syntax); or, without a service, the image itself.
 * The image is the fallback, for a service that cannot answer.
 */
export function imageSource(
  image: Json | undefined,
  region = "full",
  sized = false,
): ThumbnailSource | null {
  if (!image) return null;
  const service = findImageServiceId(image.service);
  if (service) {
    if (region !== "full") return { service, region, fallback: image.id };
    // Only a `thumbnail`'s dimensions are the picture its `id` is; a painted body's can be
    // the whole image's while its `id` cuts a region.
    const { width, height } = image;
    return sized && image.id && width > 0 && height > 0
      ? { service, fallback: image.id, fallbackSize: { width, height } }
      : { service, fallback: image.id };
  }
  return image.id ? { src: image.id } : null;
}

/**
 * Where a resource's thumbnail comes from, to be sized by `resolveThumbnail`. Null if it
 * has nothing to show.
 */
export function thumbnailSource(resource: unknown): ThumbnailSource | null {
  const value = resource as Json | undefined;
  if (!value) return null;
  return (
    imageSource(
      asArray(value.thumbnail)[0] as Json | undefined,
      "full",
      true,
    ) ??
    paintedSource(value) ??
    paintedSource(value.placeholderContainer) ??
    paintedSource(value.accompanyingContainer)
  );
}

/**
 * The shape a resource's picture has before its image is in, as width over height, so the
 * room it is shown in is kept from the first: its own size (a Canvas's), else the Canvas it
 * stands for (a Manifest's first), else that Canvas's placeholder's or accompanying
 * Canvas's (sound shows its artwork), else its `thumbnail`'s own `width` and `height`. The
 * `thumbnail`'s comes last, as some publishers give each one the square it fits in
 * (Northwestern's say 300 by 300 of a picture 300 by 200). Undefined where nothing says.
 */
export function pictureShape(resource: unknown): number | undefined {
  const value = resource as Json | undefined;
  const canvas: Json | undefined =
    value?.type === "Manifest" ? asArray(value.items)[0] : value;
  for (const sized of [
    canvas,
    canvas?.placeholderContainer,
    canvas?.accompanyingContainer,
    asArray(value?.thumbnail)[0] as Json | undefined,
  ]) {
    // Both sizes, or none: anything else is not a number over 0 and under infinity.
    const shape = sized?.width / sized?.height;
    if (shape > 0 && shape < Infinity) return shape;
  }
  return undefined;
}

/**
 * A picture to stand in for a Canvas as large as it is drawn, to be sized by
 * `resolveThumbnail`: the first image it paints first, then its placeholder's or
 * accompanying Canvas's, and only then its own `thumbnail`, which is often small. Null if
 * it has nothing to show.
 */
export function stillSource(resource: unknown): ThumbnailSource | null {
  const value = resource as Json | undefined;
  if (!value) return null;
  return (
    paintedSource(value) ??
    paintedSource(value.placeholderContainer) ??
    paintedSource(value.accompanyingContainer) ??
    imageSource(asArray(value.thumbnail)[0] as Json | undefined, "full", true)
  );
}

/**
 * What to show once `failed`, a URL `resolveThumbnail` made, does not load: the resource's
 * own picture (`fallback`), where that is another URL, else nothing. A service can say
 * more than its server answers. Wellcome's `thumbs` services, for one, give the protected
 * image service as their `@id`, and that service answers their full size with 401
 * (2026-12-07).
 */
export function thumbnailFallback(
  source: ThumbnailSource | null | undefined,
  failed: string | undefined,
): string | undefined {
  const fallback = source?.fallback;
  return fallback !== failed ? fallback : undefined;
}

/**
 * A source's URL at about `size` pixels on its longer side: a service's, made from its own
 * `info.json` (`sizedImageUrl`), else the fallback, as where the service cannot answer.
 * The fallback itself, with no `info.json` read, when it is all of the image and its
 * longer side is from `size` to twice it: no blurrier than the service would be asked
 * for, and not much heavier.
 *
 * A service whose access is controlled (its `info.json` declares a probe) gives the
 * fallback, the resource's own picture, until access to it is granted: its server would
 * refuse what Clover made (IIIF Authorization Flow 2.0; `core/auth/access.ts`). To show
 * the service's own once access is granted, `useThumbnail` (as web components, the root's
 * `clover.thumbnail()`).
 */
export function resolveThumbnail(
  source: ThumbnailSource,
  size = 200,
  request?: CloverRequest,
): Promise<string | undefined> {
  return picture(source, size, request);
}

/**
 * `resolveThumbnail`, telling `probed` of an image whose `info.json` declares probes, by
 * its image service, whether access to it is granted or not (`watchThumbnail`, in
 * `core/watch-thumbnail.ts`).
 */
export async function picture(
  source: ThumbnailSource,
  size: number,
  request?: CloverRequest,
  probed?: (address: string, probes: ProbeEntry[]) => void,
): Promise<string | undefined> {
  if (source.src) return source.src;
  if (!source.service) return source.fallback;
  const own = source.fallbackSize;
  if (own && source.fallback && source.region === undefined) {
    const longer = Math.max(own.width, own.height);
    if (longer >= size && longer <= size * 2) return source.fallback;
  }
  try {
    let info: ImageServiceInfo;
    try {
      info = await fetchInfo(source.service, { request });
    } catch (error) {
      // A refusal that described the image, to be shown once access is granted.
      const described = protectedInfo(error);
      if (!described) throw error;
      info = described;
    }
    if (info.probes) {
      probed?.(info.id, info.probes);
      if (!accessTo(info.id)?.granted) return source.fallback;
    }
    const share =
      typeof source.region === "string"
        ? regionShare(source.region, info)
        : source.region;
    // All of the image, where that is wanted in the region's place.
    const whole = () => (source.orWhole ? sizedImageUrl(info, size) : null);
    // A region this cannot read (`square`): the Canvas shows the whole image for it too.
    if (share === null) return whole() ?? source.fallback;
    return (
      sizedImageUrl(info, size, share) ??
      (share ? whole() : null) ??
      source.fallback
    );
  } catch {
    return source.fallback;
  }
}
