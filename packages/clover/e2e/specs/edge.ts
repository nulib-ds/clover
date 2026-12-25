import type { Locator, Page } from "@playwright/test";

/** A focus ring's two bands, dark then light, whichever pixel the edge falls on. */
export const RINGED = /dark .*light/;

/** The same where the page is dark, and so its own colors are: light then dark. */
export const RINGED_ON_DARK = /light .*dark/;

export type Side = "top" | "right" | "bottom" | "left";

/**
 * The tones at the middle of one of the element's edges, its lower one unless told
 * otherwise, from the edge in, or from `out` pixels past it, a pixel each: what shows
 * there, whatever a style says. Clover's gray test picture is `between`.
 */
export async function edge(
  page: Page,
  locator: Locator,
  { pixels = 9, side = "bottom" as Side, out = 0 } = {},
) {
  const own = (await locator.boundingBox())!;
  const box = {
    x: own.x - out,
    y: own.y - out,
    width: own.width + 2 * out,
    height: own.height + 2 * out,
  };
  const across = side === "left" || side === "right";
  const x = Math.round(
    side === "left"
      ? box.x
      : side === "right"
        ? box.x + box.width - pixels
        : box.x + box.width / 2,
  );
  const y = Math.round(
    side === "top"
      ? box.y
      : side === "bottom"
        ? box.y + box.height - pixels
        : box.y + box.height / 2,
  );
  const shot = await page.screenshot({
    clip: {
      x,
      y,
      width: across ? pixels : 1,
      height: across ? 1 : pixels,
    },
  });
  const tones = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const read = context.getImageData(0, 0, image.width, image.height).data;
    return Array.from({ length: read.length / 4 }, (_, at) => {
      const tone = read[at * 4];
      return tone < 64 ? "dark" : tone > 192 ? "light" : "between";
    });
  }, shot.toString("base64"));
  // From the edge in: the far edges are read outward.
  if (side === "right" || side === "bottom") tones.reverse();
  return tones.join(" ");
}
