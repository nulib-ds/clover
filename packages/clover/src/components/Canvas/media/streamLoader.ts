import type {
  HlsConfig,
  Loader,
  LoaderCallbacks,
  LoaderConfiguration,
  LoaderContext,
  LoaderResponse,
  LoaderStats,
  RetryConfig,
} from "hls.js";

import {
  type CloverRequest,
  cloverFetch,
  discardBody,
} from "../../../core/request";

const now = () => performance.now();

/**
 * Whether a load is tried again, by hls.js's own rule (its `shouldRetry`, which it does
 * not export): while tries remain, after a time-out, an answer that is no 4xx, or no
 * answer at all while the browser is offline. A policy's own `shouldRetry` has the last
 * word.
 */
function triesAgain(
  retry: RetryConfig | null,
  count: number,
  timedOut: boolean,
  response?: LoaderResponse,
): retry is RetryConfig {
  if (!retry) return false;
  const code = response?.code;
  const again =
    count < retry.maxNumRetry &&
    (timedOut ||
      (code === 0 && navigator.onLine === false) ||
      (!!code && (code < 400 || code > 499)));
  return retry.shouldRetry
    ? retry.shouldRetry(retry, count, timedOut, response, again)
    : again;
}

/**
 * A loader for hls.js over the `fetch` a page gives Clover (`request.fetch`), so a
 * stream's playlists, segments and keys are asked for as every other request of Clover's
 * is (`cloverFetch`): through the page's own `fetch`, which signs, logs or proxies them,
 * with the request's credentials and headers. hls.js's own loader asks by
 * XMLHttpRequest, which no `fetch` of a page's sees: it stays the loader wherever the
 * page gives none (`useMediaElement`).
 *
 * It answers as hls.js's own does: a playlist as text and a segment or a key as an
 * ArrayBuffer, each whole; a part of a file by a `Range`; an answer that is an error, no
 * answer, and one that did not come in time, each tried again as the load's policy says.
 * And it says how much of a segment has come as it comes (`stats.loaded`), as hls.js's
 * own does: by that count hls.js tells a segment that comes slowly from one that has
 * not begun, and so whether to give it up for a lower quality.
 */
export const streamLoader = (
  request: () => CloverRequest | undefined,
): HlsConfig["loader"] =>
  class StreamLoader implements Loader<LoaderContext> {
    context: LoaderContext | null = null;
    stats: LoaderStats = {
      aborted: false,
      loaded: 0,
      retry: 0,
      total: 0,
      chunkCount: 0,
      bwEstimate: 0,
      loading: { start: 0, first: 0, end: 0 },
      parsing: { start: 0, end: 0 },
      buffering: { start: 0, first: 0, end: 0 },
    };
    private config: LoaderConfiguration | null = null;
    private callbacks: LoaderCallbacks<LoaderContext> | null = null;
    private response: Response | null = null;
    /** The request on its way: one that is no longer it says nothing. */
    private controller: AbortController | null = null;
    private late: ReturnType<typeof setTimeout> | undefined;
    private again: ReturnType<typeof setTimeout> | undefined;

    destroy(): void {
      this.callbacks = null;
      this.stop();
      this.config = null;
      this.context = null;
    }

    abort(): void {
      this.stop();
      if (this.context)
        this.callbacks?.onAbort?.(this.stats, this.context, this.response);
    }

    load(
      context: LoaderContext,
      config: LoaderConfiguration,
      callbacks: LoaderCallbacks<LoaderContext>,
    ): void {
      if (this.stats.loading.start)
        throw new Error("Loader can only be used once.");
      this.stats.loading.start = now();
      this.context = context;
      this.config = config;
      this.callbacks = callbacks;
      this.ask();
    }

    getCacheAge(): number | null {
      const age = this.response?.headers.get("age");
      return age ? parseFloat(age) : null;
    }

    getResponseHeader(name: string): string | null {
      return this.response?.headers.get(name) ?? null;
    }

    /** Lets the request on its way go, with what waits on it. */
    private letGo(): void {
      clearTimeout(this.late);
      clearTimeout(this.again);
      this.controller?.abort();
      this.controller = null;
    }

    /** And says so, as hls.js reads it, of a load that had not ended. */
    private stop(): void {
      if (this.controller && !this.stats.loading.end) this.stats.aborted = true;
      this.letGo();
    }

    private ask(): void {
      const { context, config, stats } = this;
      if (!context || !config) return;
      stats.loading.first = 0;
      stats.loaded = 0;
      stats.aborted = false;
      this.response = null;
      const controller = new AbortController();
      this.controller = controller;
      const current = () => this.controller === controller;
      const { maxTimeToFirstByteMs, maxLoadTimeMs } = config.loadPolicy;
      const waits = (time: number) => {
        clearTimeout(this.late);
        this.late = setTimeout(() => this.timedOut(), time);
      };
      // Until an answer begins, then until all of it has come.
      waits(
        maxTimeToFirstByteMs && Number.isFinite(maxTimeToFirstByteMs)
          ? maxTimeToFirstByteMs
          : maxLoadTimeMs,
      );
      const headers = { ...context.headers };
      if (context.rangeEnd)
        headers.Range = `bytes=${context.rangeStart ?? 0}-${context.rangeEnd - 1}`;
      cloverFetch(request(), context.url, {
        headers,
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!current()) return discardBody(response);
          this.response = response;
          stats.loading.first = Math.max(now(), stats.loading.start);
          waits(maxLoadTimeMs - (stats.loading.first - stats.loading.start));
          if (!response.ok) {
            discardBody(response);
            return this.failed(response.status, response.statusText);
          }
          const data: string | ArrayBuffer | object =
            context.responseType === "arraybuffer"
              ? await this.bytes(response, current)
              : context.responseType === "json"
                ? await response.json()
                : await response.text();
          if (!current()) return;
          clearTimeout(this.late);
          stats.loading.end = Math.max(now(), stats.loading.first);
          stats.loaded = stats.total =
            data instanceof ArrayBuffer
              ? data.byteLength
              : typeof data === "string"
                ? data.length
                : 0;
          if (typeof data !== "object" || data instanceof ArrayBuffer)
            this.callbacks?.onProgress?.(stats, context, data, response);
          // An answer made by the page's `fetch` may name no address: the one asked for.
          this.callbacks?.onSuccess(
            {
              url: response.url || context.url,
              data,
              code: response.status,
            },
            stats,
            context,
            response,
          );
        })
        .catch((error: unknown) => {
          // No answer: a network's failure, or CORS, which a request reads as status 0.
          if (current()) this.failed(0, (error as Error | null)?.message ?? "");
        });
    }

    /**
     * An answer's bytes, counted as they come, while its request is still the one on
     * its way: an answer a page's `fetch` made may go on coming after it was let go.
     * Without a body to read a piece at a time, the whole of it at once.
     */
    private async bytes(
      response: Response,
      current: () => boolean,
    ): Promise<ArrayBuffer> {
      const reader = response.body?.getReader();
      if (!reader) return response.arrayBuffer();
      const pieces: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!current()) {
          reader.cancel().catch(() => {});
          break;
        }
        pieces.push(value);
        size += value.byteLength;
        this.stats.loaded = size;
      }
      // Into one buffer of this page's own, whatever made the pieces.
      const whole = new Uint8Array(size);
      let at = 0;
      for (const piece of pieces) {
        whole.set(piece, at);
        at += piece.byteLength;
      }
      return whole.buffer;
    }

    private failed(code: number, text: string): void {
      clearTimeout(this.late);
      const { config, context, stats } = this;
      if (!config || !context) return;
      const retry = config.loadPolicy.errorRetry;
      if (
        triesAgain(retry, stats.retry, false, {
          url: context.url,
          data: undefined,
          code,
        })
      )
        return this.retries(retry);
      this.callbacks?.onError({ code, text }, context, this.response, stats);
    }

    private timedOut(): void {
      const { config, context, stats, callbacks } = this;
      if (!config || !context) return;
      const retry = config.loadPolicy.timeoutRetry;
      if (triesAgain(retry, stats.retry, true)) return this.retries(retry);
      if (!callbacks) return;
      this.stop();
      callbacks.onTimeout(stats, context, this.response);
    }

    private retries(retry: RetryConfig): void {
      const delay = Math.min(
        (retry.backoff === "linear" ? 1 : 2 ** this.stats.retry) *
          retry.retryDelayMs,
        retry.maxRetryDelayMs,
      );
      this.stats.retry += 1;
      this.letGo();
      this.again = setTimeout(() => this.ask(), delay);
    }
  };
