import type { Locator, Page } from "@playwright/test";

/** A focus ring's two bands, dark then light, whichever pixel the edge falls on. */
export const RINGED = /dark .*light/;

/**
 * The tones at the middle of the element's lower edge, from the edge in, a pixel each:
 * what shows there, whatever a style says. Clover's gray test picture is `between`.
 */
export async function edge(page: Page, locator: Locator, pixels = 9) {
  const box = (await locator.boundingBox())!;
  const shot = await page.screenshot({
    clip: {
      x: Math.round(box.x + box.width / 2),
      y: Math.round(box.y + box.height) - pixels,
      width: 1,
      height: pixels,
    },
  });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const read = context.getImageData(0, 0, 1, image.height).data;
    const tones = Array.from({ length: image.height }, (_, at) => read[at * 4]);
    return tones
      .reverse()
      .map((tone) => (tone < 64 ? "dark" : tone > 192 ? "light" : "between"))
      .join(" ");
  }, shot.toString("base64"));
}
