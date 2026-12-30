import type { PDFPageProxy } from "./engine";

/*
 * A page's picture: how many pixels it takes, which part of it is in view, and PDF.js's
 * paint of it on a canvas.
 */

/** A page `wide` by `tall` pixels, or the part of it that begins at `left` and `top`. */
export interface Area {
  wide: number;
  tall: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The most pixels a canvas holds in every browser: iOS's, past which one is blank. */
const CANVAS_MOST = 16_777_216;

/**
 * The most pixels that all the canvases of one PDF hold together, 192 MB of them: a guess on
 * the safe side, for a phone's tests to set. Safari before 17 gave a web page's canvases a
 * total too, past which one stays blank: on iOS a quarter of the memory the page may use, as
 * WebKit's source had it (224 MB is the least reported), and on a Mac 2,151 MB or more.
 * Since then nothing stops a page there, which is closed when it runs out of memory. A box
 * with more pixels than an iPad's screen, a computer's, has eight times its own.
 */
const CANVASES_MOST = 3 * CANVAS_MOST;
const canvasesMost = (view: number) => Math.max(CANVASES_MOST, 8 * view);

/**
 * The whole of a page that shows `wide` pixels across, as many of them as its picture gets:
 * all, for one as wide as the box (`fit`). Zoomed in, a page grows by the square, so its
 * picture stops at three times the box's own pixels (`view`), and the part in view is
 * painted over it as sharp as the screen. It is softer yet where the pictures kept with it,
 * of `count` pages, would pass what all the canvases hold: told by its size and the box's
 * alone, so that no page is painted again for where the column is.
 */
export function wholePage(
  { width, height }: { width: number; height: number },
  {
    wide,
    fit,
    view,
    count,
  }: { wide: number; fit: number; view: number; count: number },
): Area {
  const shape = height / width;
  // Those within a screen of the one in view, and of the one before it: four screens of
  // pages, the first and the last of them cut (`look`, `column.ts`).
  const tall = wide * shape;
  const kept = Math.min(count, Math.floor((4 * view) / fit / tall) + 2);
  let most = Math.min(CANVAS_MOST, Math.max(fit * fit * shape, 3 * view));
  const isSharp = wide * tall <= most;
  if (!isSharp || wide * tall * kept > canvasesMost(view)) {
    // Beside the parts in view, each a quarter wider all round, and the next of them.
    const parts = 2.25 * view + Math.min(2.25 * view, CANVAS_MOST);
    most = Math.min(most, (canvasesMost(view) - parts) / kept);
  }
  const across = Math.min(wide, Math.floor(Math.sqrt(most / shape)));
  const down = across * shape;
  return {
    wide: across,
    tall: down,
    left: 0,
    top: 0,
    width: across,
    height: down,
  };
}

/** The part of a page in the box, the page showing `wide` pixels across: none, out of it. */
export function partInView(
  page: DOMRect,
  box: DOMRect,
  wide: number,
): Area | undefined {
  const sharp = wide / page.width;
  const tall = page.height * sharp;
  const within = (at: number, most: number) =>
    Math.min(Math.max(at * sharp, 0), most);
  const left = within(box.left - page.left, wide);
  const top = within(box.top - page.top, tall);
  const width = within(box.right - page.left, wide) - left;
  const height = within(box.bottom - page.top, tall) - top;
  return width > 0 && height > 0
    ? { wide, tall, left, top, width, height }
    : undefined;
}

/**
 * A part with some way round it, so a short scroll shows no edge: up to a quarter of its
 * size each way, as far as one canvas holds.
 */
export function widened({ wide, tall, left, top, width, height }: Area): Area {
  const most = (Math.sqrt(CANVAS_MOST / (width * height)) - 1) / 2;
  const more = Math.min(0.25, Math.max(0, most));
  const from = (at: number, by: number) => Math.max(0, Math.floor(at - by));
  const [x, y] = [from(left, width * more), from(top, height * more)];
  return {
    wide,
    tall,
    left: x,
    top: y,
    width: Math.min(wide, left + width * (1 + more)) - x,
    height: Math.min(tall, top + height * (1 + more)) - y,
  };
}

/** Whether all of a part is in another, at the same sharpness, to the pixel. */
export const holds = (area: Area | undefined, part: Area) =>
  area?.wide === part.wide &&
  area.left < part.left + 1 &&
  area.top < part.top + 1 &&
  area.left + area.width > part.left + part.width - 1 &&
  area.top + area.height > part.top + part.height - 1;

/**
 * Paints a page, or a part of one, on a canvas of its own, which `place` puts in the page:
 * at once where it is to show as it is painted (`shown`), else once it is done.
 */
export async function paintPage(
  page: PDFPageProxy,
  area: Area,
  {
    systemColors,
    shown,
    place,
    signal,
  }: {
    /** In forced colors, a page of words takes the system's (WCAG 1.4.3). */
    systemColors: boolean;
    shown: boolean;
    place(canvas: HTMLCanvasElement): void;
    signal: AbortSignal;
  },
): Promise<HTMLCanvasElement> {
  if (signal.aborted) throw signal.reason;
  const { wide, tall, left, top, width, height } = area;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const share = (part: number, of: number) => `${(100 * part) / of}%`;
  // By its share of the page, so it follows as the page changes size, until it is painted
  // again. By the pixels it has, not those it asked for, so each is one of the screen's.
  Object.assign(canvas.style, {
    position: "absolute",
    // In one, as Firefox warns of a `left` or a `top` set while a page scrolls.
    inset: `${share(top, tall)} auto auto ${share(left, wide)}`,
    width: share(canvas.width, wide),
    height: share(canvas.height, tall),
    // The page takes a press in its place: painted again meanwhile it goes, and a browser gives no
    // `click` for a press on what has gone.
    pointerEvents: "none",
  });
  if (shown) place(canvas);
  const task = page.render({
    canvas,
    viewport: page.getViewport({
      scale: wide / page.getViewport({ scale: 1 }).width,
    }),
    transform: [1, 0, 0, 1, -left, -top],
    pageColors: systemColors
      ? { background: "Canvas", foreground: "CanvasText" }
      : undefined,
  });
  const cancel = () => task.cancel();
  signal.addEventListener("abort", cancel);
  try {
    await task.promise;
    // Done in the moment it was given up.
    if (signal.aborted) throw signal.reason;
    if (!shown) place(canvas);
    return canvas;
  } catch (error) {
    discard(canvas);
    throw error;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

/** A page's picture once more, small: `wide` pixels across. */
export function smaller(picture: HTMLCanvasElement, wide: number) {
  const canvas = document.createElement("canvas");
  canvas.width = wide;
  canvas.height = Math.round((wide * picture.height) / picture.width);
  Object.assign(canvas.style, { display: "block", width: "100%" });
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Takes a canvas off the page, and its memory with it, which Safari is slow to collect. */
export function discard(canvas: HTMLCanvasElement | undefined) {
  if (!canvas) return;
  canvas.remove();
  canvas.width = canvas.height = 0;
}
