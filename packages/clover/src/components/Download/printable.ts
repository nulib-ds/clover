import { bodiesOf, paintingsOf } from "../../core/painting";
import { asArray } from "../../lib/asArray";

/*
 * Which Canvases Print can make a page of, read apart from what builds one (`print.ts`),
 * which loads with a press.
 */

type Json = Record<string, any>;

/** The images a painted body paints: itself, a `Choice`'s first, or what it is a part of. */
const imagesOf = (body: Json | null | undefined): Json[] =>
  body?.type === "Choice"
    ? asArray<Json>(body.items).flatMap(imagesOf).slice(0, 1)
    : body?.source
      ? imagesOf({ type: "Image", ...body.source })
      : body?.type === "Image"
        ? [body]
        : [];

/**
 * Whether Print can make a page of a Canvas: it paints an image, and each it paints has a
 * service to be asked for it, or says that it is 1,600 pixels at the most, across and down,
 * as Print asks for no larger one whole (`find`, `print.ts`). A page with a picture missing
 * is none, and an offer of nothing else can only fail. Told apart from Print's own reading
 * of a Canvas, which loads with a press; `print.test.ts` holds the two alike.
 */
export function printable(canvas: Json): boolean {
  const images = paintingsOf(canvas).flatMap(bodiesOf).flatMap(imagesOf);
  return (
    canvas.type === "Canvas" &&
    images.length > 0 &&
    images.every(
      ({ service, width, height }) =>
        asArray(service).length > 0 ||
        [width, height].every((side) => side > 0 && side <= 1600),
    )
  );
}
