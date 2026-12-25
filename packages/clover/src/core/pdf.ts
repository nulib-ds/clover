import { bodiesOf, paintingsOf } from "./painting";
import { asArray } from "../lib/asArray";
import { findImageServiceId } from "../lib/renderer/sources/imageService";
import type { Json } from "./json";

/*
 * What a painted PDF is, and which view is one: the one rule for every part that asks
 * (Body, `Canvas`, `Pdf`, Document). Most of them ask before any PDF is on the page, so
 * this loads nothing of the view, nor of PDF.js (`components/Pdf/`).
 */

/**
 * Whether a body is a PDF: its `format` says so, read as a media type (its parameters
 * left out, in any case). Its `type` says nothing, as publishers write several ("Text",
 * "Dataset", one of their own, none), and neither does how its address ends. But an image
 * that its image service draws is one: a server that reads PDFs (Cantaloupe) gives their
 * pages so, some under the file's own format.
 */
export const isPdf = (body: Json | undefined): boolean =>
  /^\s*application\/pdf\s*(;|$)/i.test(String(body?.format)) &&
  !(body?.type === "Image" && findImageServiceId(body.service));

/**
 * The PDFs a view shows, where it shows one: the view is one Canvas, and all it paints is
 * PDFs, every item of a `Choice` among them, at addresses a browser fetches over http: or
 * https:. None for a Canvas that paints a PDF beside anything else, or offers one in a
 * Choice with an image, which is a Canvas's to show, as is a spread or a continuous run,
 * whatever is in it.
 */
export function pdfsOfView(
  canvases: readonly (Json | undefined)[] | undefined,
): Json[] {
  if (canvases?.length !== 1) return [];
  const bodies = paintingsOf(canvases[0])
    .flatMap(bodiesOf)
    .flatMap((body) =>
      body?.type === "Choice" ? (asArray(body.items) as Json[]) : [body],
    )
    .map((body): Json | undefined =>
      body?.type === "SpecificResource" ? body.source : body,
    );
  return bodies.every((body) => isPdf(body) && /^https?:/i.test(body?.id))
    ? (bodies as Json[])
    : [];
}

/** The first of them, which tells that the view is a PDF's. */
export const pdfOfView = (
  canvases: readonly (Json | undefined)[] | undefined,
): Json | undefined => pdfsOfView(canvases)[0];
