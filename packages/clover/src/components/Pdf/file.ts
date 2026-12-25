import {
  type CloverRequest,
  CloverRequestError,
  cloverFetch,
  isCorsError,
} from "../../core/request";

/*
 * A PDF's file, as PDF.js asks for it: whole, as it comes, and in parts, where a page needs
 * one sooner. PDF.js takes a request that fails for the end of all that waits on it, a page,
 * the pages after it or the whole PDF, for as long as that is open. So what fails is asked
 * for again here, from where it broke off, and PDF.js is told nothing: it waits, and goes on
 * once the bytes are there. Asked for a few times in vain, a part is given up on until
 * someone asks again (`again`) or the page is online again, and the view is told (`onLost`).
 */

/** How long before each next try. */
const WAITS = [1_000, 2_000, 4_000, 8_000];
/** How long a request may bring nothing, as one does whose line has gone without a word. */
const SILENT = 30_000;

/** What PDF.js reads an answer by: a `Response`'s own. */
interface Answer {
  url: string;
  status: number;
  headers?: Headers;
  body: { getReader(): Pick<Reader, "read" | "cancel"> };
}
type Reader = ReadableStreamDefaultReader<Uint8Array<ArrayBuffer>>;

export interface PdfFile {
  /** Its address, which PDF.js asks for it by (`build/pdfjs.mjs`). */
  url: URL;
  /** All of it, for where PDF.js is handed the file. */
  whole(): Promise<Uint8Array<ArrayBuffer>>;
  /** Something that is waited for has been given up on, and the file no longer comes. */
  isLost(): boolean;
  /** Asks again for what is lost. */
  again(): void;
  /** Why its server gives none of it, where that is what it said. */
  refusal(): CloverRequestError | undefined;
}

export function pdfFile({
  url,
  request,
  signal,
  onLost,
}: {
  url: string;
  request?: CloverRequest;
  signal: AbortSignal;
  /** Something is lost (`isLost`). */
  onLost(): void;
}): PdfFile {
  /** What waits to be asked for again: given up on (`isLost`), until someone asks. */
  const waits = new Set<{
    isLost: boolean;
    end?: number;
    go(afresh?: boolean): void;
  }>();
  /** The file still comes, all of it, so every part of it does. */
  let isComing = true;
  /** How much of it has. */
  let got = 0;
  /** What is on its way: to ask for again, or to let go of once the file has brought it. */
  const readers = new Set<{ isBrought(): boolean; letGo(): void }>();
  let hasParts = false;
  /** Where it comes from, once redirected, and whether it can come from the middle on. */
  let from = "";
  let isRanged = false;
  let refusal: CloverRequestError | undefined;

  const isLost = () =>
    !isComing &&
    [...waits].some(
      ({ isLost, end }) => isLost && (end ? end > got : !hasParts),
    );
  const letGo = (which: (reader: { isBrought(): boolean }) => boolean) => {
    for (const reader of readers) if (which(reader)) reader.letGo();
  };
  // The requests of the last line may never say that it is gone.
  addEventListener("online", () => letGo(() => true), { signal });

  /** Reads the file from `at` on, to the end of a part or its own. */
  const readerOf = (
    at: number,
    end: number | undefined,
    given: AbortSignal,
  ) => {
    let isStopped = signal.aborted;
    let asking = new AbortController();
    let body: Reader | undefined;
    /** What comes again before what is wanted, where the file is only given whole. */
    let skip = 0;
    let endWait: (() => void) | undefined;
    const start = at;
    const reader = {
      /** The file has brought this part first, and PDF.js has it. */
      isBrought: () => !!end && end <= got && at === start,
      letGo() {
        asking.abort();
        endWait?.();
      },
    };
    readers.add(reader);
    const stop = () => {
      isStopped = true;
      readers.delete(reader);
      reader.letGo();
    };
    for (const over of [signal, given])
      over.addEventListener("abort", stop, { once: true });

    /** What a request brings, or an error where it brings nothing. */
    const heard = <T>(bringing: Promise<T>) =>
      new Promise<T>((resolve, reject) => {
        const silence = () => reject(new Error(`${url} brings nothing.`));
        const timer = setTimeout(silence, SILENT);
        const settled = () => clearTimeout(timer);
        bringing.then(resolve, reject).then(settled);
      });
    const ask = async () => {
      asking = new AbortController();
      const answering = cloverFetch(request, url, {
        headers: end
          ? { Range: `bytes=${at}-${end - 1}` }
          : at && isRanged
            ? { Range: `bytes=${at}-` }
            : undefined,
        // Chrome's cache asks for one part of an address at a time, each once the last is
        // answered: a part that is slow to come would hold up every page.
        cache: end ? "no-store" : undefined,
        signal: asking.signal,
      });
      // A server can take as long as it likes to make the file.
      const response = await (at || end ? heard(answering) : answering);
      const { status } = response;
      if (
        (status !== 206 && (end || status !== 200)) ||
        // Never a part from one host in a file from another, as PDF.js has it.
        (from && originOf(response.url) !== originOf(from))
      )
        throw new CloverRequestError(`${url} answered ${status}`, url, status);
      body = response.body!.getReader() as Reader;
      skip = status === 206 ? 0 : at;
      return response;
    };
    /** Asks for the file, and says where the server lets the page read none of it. */
    const askFirst = async () => {
      try {
        return await ask();
      } catch (error) {
        if (isStopped || error instanceof CloverRequestError) throw error;
        const cause = await import("../../core/request-failure")
          .then(({ explainFailure }) =>
            explainFailure(request, url, error, asking.signal),
          )
          .catch((cause) => cause);
        // Whoever is not let read it still sets off all of it.
        asking.abort();
        if (!isCorsError(cause)) throw error;
        // Unless the line is only back since.
        return ask().catch((error) => {
          throw error instanceof CloverRequestError ? error : cause;
        });
      }
    };

    const wait = (time?: number) =>
      new Promise<boolean>((resolve) => {
        const waiting = {
          isLost: !time,
          end,
          go(afresh = false) {
            clearTimeout(timer);
            if (!waits.delete(waiting)) return;
            if (!end) isComing = true;
            resolve(afresh);
          },
        };
        const timer = time ? setTimeout(waiting.go, time) : undefined;
        waits.add(waiting);
        endWait = () => waiting.go(true);
        if (time) return;
        if (!end) isComing = false;
        if (isLost()) onLost();
      });
    /** Tries until it is done, or the file is refused. A part that is waits for the file. */
    const insist = async <T>(attempt: () => Promise<T>): Promise<T> => {
      for (let tries = 0; ; tries++)
        try {
          if (isStopped) throw new Error(`${url} is no longer wanted.`);
          return await attempt();
        } catch (error) {
          body = undefined;
          asking.abort();
          if (isStopped) throw error;
          const isRefused =
            error instanceof CloverRequestError && !isPassing(error.status);
          if (isRefused && !end) {
            refusal = error;
            isComing = false;
            if (isLost()) onLost();
            throw error;
          }
          if (await wait(isRefused ? undefined : WAITS[tries])) tries = -1;
        }
    };

    const next = async (): ReturnType<Reader["read"]> => {
      if (at === end || reader.isBrought()) {
        readers.delete(reader);
        return { value: undefined, done: true };
      }
      if (!body) await ask();
      for (;;) {
        const { value, done } = await heard(body!.read());
        if (done && (end || skip)) throw new Error(`${url} ended short.`);
        if (done) {
          readers.delete(reader);
          return { value, done };
        }
        const wanted = value.subarray(skip, end && skip + end - at);
        skip = Math.max(0, skip - value.length);
        if (!wanted.length) continue;
        at += wanted.length;
        if (!end) {
          got = at;
          letGo(({ isBrought }) => isBrought());
        }
        return {
          // PDF.js takes the buffer it is in.
          value: wanted.length === value.length ? value : wanted.slice(),
          done: false,
        };
      }
    };
    let last: Promise<unknown> = Promise.resolve();
    return {
      open: () => insist(askFirst),
      // PDF.js wants the next pieces before the last has come: each waits its turn.
      read() {
        const reading = last.then(() => insist(next));
        last = reading.catch(() => {});
        return reading;
      },
      cancel: async () => stop(),
    };
  };

  /** PDF.js's own `fetch` for the file. */
  const cloverFetchFile = async (
    asked: Headers,
    { signal: given }: AbortController,
  ): Promise<Answer> => {
    const part = /(\d+)-(\d+)/.exec(asked.get("Range") ?? "");
    if (part) {
      hasParts = true;
      const reader = readerOf(Number(part[1]), Number(part[2]) + 1, given);
      return { url: from, status: 206, body: { getReader: () => reader } };
    }
    const reader = readerOf(0, undefined, given);
    const { url, status, headers } = await reader.open();
    from = url;
    // As PDF.js tells whether a server gives parts.
    isRanged =
      headers.get("Accept-Ranges") === "bytes" &&
      (headers.get("Content-Encoding") || "identity") === "identity";
    return { url, status, headers, body: { getReader: () => reader } };
  };

  return {
    url: Object.assign(new URL(url, document.baseURI), {
      cloverFetch: cloverFetchFile,
    }),
    async whole() {
      const { body } = await cloverFetchFile(
        new Headers(),
        new AbortController(),
      );
      const reader = body.getReader();
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      const whole = new Uint8Array(got);
      let at = 0;
      for (const chunk of chunks) {
        whole.set(chunk, at);
        at += chunk.length;
      }
      return whole;
    },
    isLost,
    again() {
      if (isComing) return;
      for (const { isLost, go } of [...waits]) if (isLost) go(true);
    },
    refusal: () => refusal,
  };
}

/** Whether a server that answers so may answer otherwise soon. */
const isPassing = (status = 0) =>
  status === 408 || status === 429 || status >= 500;

const originOf = (url: string) => /^\w+:\/\/[^/]*/.exec(url)?.[0];
