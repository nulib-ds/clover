import { bodiesOf, imageApiSelector, isPainting } from "./painting";
import { asArray } from "../lib/asArray";

type Json = Record<string, any>;

/*
 * Apart from `painting.ts`, which a Canvas loads up front for its layout: what walks a
 * container whole (a thumbnail, Items' kind of each, the Body's renderer) loads this with
 * it, so a Canvas alone defers it with its thumbnail.
 */

/**
 * The bodies a container's painting annotations paint, in painting order, each with its
 * annotation: a group's items, a `Choice`'s first, a `SpecificResource`'s source (a
 * bare URI as `{ id }`). With each, the `region` of it that is painted, where only part
 * is, in Image API syntax: a `SpecificResource`'s `ImageApiSelector`'s (Cookbook 0299),
 * else the image's own `region`, as the Canvas reads them (`resolveBody`), so a picture
 * of what a Canvas paints is cut as the Canvas cuts it.
 */
export function paintedBodies(
  container: Json | undefined,
): Array<{ body: Json; annotation: Json; region?: string }> {
  const painted: Array<{ body: Json; annotation: Json; region?: string }> = [];
  for (const page of asArray(container?.items) as Json[])
    for (const annotation of asArray(page?.items) as Json[]) {
      if (!isPainting(annotation)) continue;
      for (let body of bodiesOf(annotation)) {
        if (body?.type === "Choice") body = asArray(body.items)[0] as Json;
        let region: string | undefined;
        if (body?.type === "SpecificResource") {
          region = imageApiSelector(body)?.region;
          body =
            typeof body.source === "string" ? { id: body.source } : body.source;
        }
        if (!body) continue;
        if (!region && typeof body.region === "string") region = body.region;
        painted.push(
          region ? { body, annotation, region } : { body, annotation },
        );
      }
    }
  return painted;
}
