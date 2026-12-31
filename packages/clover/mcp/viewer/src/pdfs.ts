/*
 * A PDF's file, read through the app's own server a part at a time.
 *
 * Clover asks for a PDF whole and, as a page of it is needed sooner, for parts of it, and
 * its requests say that it is a PDF they ask for (`Accept`; `components/Pdf/file.ts`). An
 * answer of the server's holds only so much of a file, and comes once all of that has. So
 * the file is asked of the server in blocks, and Clover is answered as a web server that
 * gives parts of a file answers: with the whole, or the part it asked for, as the blocks
 * that holds come one after another. So a PDF larger than one answer shows, and the page an
 * answer is on shows before the rest of the file has come.
 */
import { MOST_MEDIA } from "./media";
import {
  type Asks,
  type AsksForPdf,
  bytesOf,
  type Passed,
  responseOf,
  SERVER_DID_NOT_READ,
} from "./through-server";

/** A PDF is asked of the server this much at a time: a few pages, which come soon. */
export const PDF_BLOCK = 1024 * 1024;

/** The largest PDF read, as a `Video` or a `Sound`. */
export const MOST_PDF = MOST_MEDIA;

/** A part of a file, as a request's `Range` names one: its last byte may be left unsaid. */
const RANGE = /^bytes=(\d{1,15})-(\d{0,15})$/;

/** A file on its way to Clover, whole. */
interface Coming {
  /** How many bytes it holds, where its server says. */
  of?: number;
  /** Blocks that have come before their turn, by the byte each begins at. */
  ahead: Map<number, Uint8Array<ArrayBuffer>>;
}

/** Answers Clover's requests for PDFs through `asks`, none of one larger than `most`. */
export const pdfsThroughServer = (
  asks: Asks,
  { block = PDF_BLOCK, most = MOST_PDF } = {},
): AsksForPdf => {
  const files = new Map<string, Coming>();

  return async (address, { accept, range, signal }) => {
    const ask = (from: number, to: number) =>
      asks(address, { accept, range: [from, to - 1], signal, most });
    /**
     * A block's bytes: all it holds of the file, and of no other part. A server may give
     * less at once than it is asked for, so the rest of the block is asked for from where
     * that ended, until it is full or the file has no more.
     */
    const blockAt = async (from: number, of?: number, first?: Passed) => {
      const end = Math.min(from + block, of ?? Infinity);
      const bytes = new Uint8Array(end - from);
      let at = from;
      for (let passed = first; at < end; passed = undefined) {
        passed ??= await ask(at, from + block);
        // Its end, of a file whose server did not say where that is.
        if (!of && at && passed.status === 416) break;
        const came = bytesOf(passed.blob);
        if (
          passed.from !== at ||
          passed.of !== of ||
          !came.length ||
          came.length > end - at ||
          (!of && at >= most)
        )
          throw new TypeError(SERVER_DID_NOT_READ);
        bytes.set(came, at - from);
        at += came.length;
      }
      return bytes.subarray(0, at - from);
    };

    const part = RANGE.exec(range ?? "");
    let at = Number(part?.[1] ?? 0);
    /** Where a part that says so ends. */
    const to = part?.[2] && Number(part[2]) + 1;
    let file = files.get(address);
    if (!to) {
      // The whole file, or all that is left of it.
      const from = at - (at % block);
      const passed = await ask(from, from + block);
      const { status, of } = passed;
      // An error, or all of the file, where its server gives no parts of one.
      if (status !== 206) return responseOf(passed);
      file = { of, ahead: new Map([[from, await blockAt(from, of, passed)]]) };
      files.set(address, file);
      signal?.addEventListener("abort", () => files.delete(address));
    }
    // Read from the web itself until now: what was asked for, and no more.
    if (!file) return responseOf(await ask(at, Number(to)));

    const { of, ahead } = file;
    const end = Math.min(to || Infinity, of ?? Infinity);
    // Clover asks for parts only of a file that says so, and how large it is.
    const headers: Record<string, string> = of
      ? {
          "accept-ranges": "bytes",
          "content-length": `${end - at}`,
          ...(part && { "content-range": `bytes ${at}-${end - 1}/${of}` }),
        }
      : {};
    const body = new ReadableStream<Uint8Array<ArrayBuffer>>(
      {
        async pull(stream) {
          const from = at - (at % block);
          const bytes = ahead.get(from) ?? (await blockAt(from, of));
          // Kept for the whole file's own turn at it, which is the last.
          if (to) ahead.set(from, bytes);
          else ahead.delete(from);
          // Never a view of a larger buffer: PDF.js takes the whole of the buffer it is in.
          stream.enqueue(bytes.slice(at - from, end - from));
          at = from + block;
          if (at < end && bytes.length === block) return;
          if (!to) files.delete(address);
          stream.close();
        },
      },
      { highWaterMark: 0 },
    );
    return new Response(body, { status: part ? 206 : 200, headers });
  };
};
