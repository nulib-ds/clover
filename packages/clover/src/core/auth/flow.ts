/**
 * The steps of IIIF Authorization Flow 2.0 that reach outside the page: asking a probe
 * whether a resource would answer, asking a token service for a token in a hidden frame,
 * opening an access service's page in a new tab and waiting for the user to come back
 * from it, and opening a logout service's page. `check.ts` puts them in order.
 *
 * A page that sets a Content Security Policy lets them through with `connect-src` for
 * the probes and `frame-src` for the token services.
 *
 * @see https://iiif.io/api/auth/2.0/
 */

import { type CloverRequest, discardBody } from "../request";
import type { LanguageMapLike } from "../value";
import type { LogoutService, TokenService } from "./describe";

type Json = Record<string, unknown>;

/** What a probe says of the resource it is for. */
export interface ProbeResult {
  /**
   * The status the resource would answer with: 200 to show it. 0 where the probe itself
   * could not be asked (the network, or a server that will not let the page read it).
   */
  status: number;
  heading?: LanguageMapLike;
  note?: LanguageMapLike;
  /** What to show in place of the resource while access is not granted. */
  substitute?: unknown;
  /** Where the resource is, for a status of 30x. */
  location?: unknown;
}

/** Why a token service gave no token, as Authorization Flow 2.0 names the reasons. */
export type TokenErrorProfile =
  | "invalidRequest"
  | "invalidOrigin"
  | "missingAspect"
  | "invalidAspect"
  | "expiredAspect"
  | "unavailable";

export type TokenAnswer =
  | { accessToken: string; expiresIn?: number }
  | {
      error: TokenErrorProfile;
      heading?: LanguageMapLike;
      note?: LanguageMapLike;
    };

/** `address` with `params` added to its query, keeping any it has. */
export function withQuery(
  address: string,
  params: Record<string, string>,
): string {
  try {
    const url = new URL(address);
    for (const [key, value] of Object.entries(params))
      url.searchParams.set(key, value);
    return url.href;
  } catch {
    const query = new URLSearchParams(params).toString();
    return `${address}${address.includes("?") ? "&" : "?"}${query}`;
  }
}

const words = (value: unknown): LanguageMapLike =>
  typeof value === "string" || (value && typeof value === "object")
    ? (value as LanguageMapLike)
    : undefined;

/**
 * Ask a probe whether the resource it is for would answer, with a token where there is
 * one (`Authorization: Bearer …`). Through the host's own `fetch`, where it gives one,
 * but with neither its headers, whose `Authorization` would take the token's place, nor
 * its credentials: a probe reads the token, and a request that carries no cookies across
 * origins is one a server that answers any origin lets the page read.
 */
export async function runProbe(
  id: string,
  token: string | undefined,
  request?: CloverRequest,
  signal?: AbortSignal,
): Promise<ProbeResult> {
  const run = request?.fetch ?? globalThis.fetch;
  let response: Response;
  try {
    response = await run(id, {
      headers: {
        Accept: "application/ld+json, application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    return { status: 0 };
  }
  // A probe answers 200 and says the resource's status in its body; one that answers
  // with an error of its own says it that way.
  if (!response.ok) {
    discardBody(response);
    return { status: response.status };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    return { status: 0 };
  }
  const result = body as Json | null;
  const status = Number(result?.status);
  if (result?.type !== "AuthProbeResult2" || !Number.isInteger(status))
    return { status: 0 };
  return {
    status,
    heading: words(result.heading),
    note: words(result.note),
    substitute: result.substitute,
    location: result.location,
  };
}

/** How long a token service has to answer before it is taken to have none. */
export const TOKEN_WAIT = 10_000;
/** Once its page has loaded, how long a token service still has to post its answer. */
const AFTER_LOAD = 3_000;

let messages = 0;

/** A posted message's data as an object: some token services post it as JSON text. */
function messageOf(data: unknown): Json | null {
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  return data && typeof data === "object" ? (data as Json) : null;
}

/**
 * Ask a token service for a token: its page, in a hidden frame, posts it to this one
 * (`postMessage`), as a fetch would not send the cookie the token stands for. Only a
 * message from that frame, with this request's `messageId`, is read. Never rejects: a
 * service that does not answer in time (`wait`), that the page's Content Security Policy
 * keeps out, or that is cancelled answers `unavailable`.
 */
export function requestToken(
  service: TokenService,
  { signal, wait = TOKEN_WAIT }: { signal?: AbortSignal; wait?: number } = {},
): Promise<TokenAnswer> {
  return new Promise((resolve) => {
    const unavailable: TokenAnswer = { error: "unavailable" };
    if (signal?.aborted || typeof document === "undefined")
      return resolve(unavailable);
    const messageId = `clover-${++messages}`;
    const frame = document.createElement("iframe");
    // Out of sight and out of reach, whatever the page's styles say of `[hidden]`.
    frame.hidden = true;
    frame.style.display = "none";
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    let timer = setTimeout(() => finish(unavailable), wait);
    let origin = "";
    try {
      origin = new URL(service.id, location.href).origin;
    } catch {
      // Not an address: the frame will load nothing, and the wait ends it.
    }
    function finish(answer: TokenAnswer) {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      document.removeEventListener("securitypolicyviolation", onBlocked);
      signal?.removeEventListener("abort", onAbort);
      frame.remove();
      resolve(answer);
    }
    function onMessage(event: MessageEvent) {
      if (event.source !== frame.contentWindow) return;
      const data = messageOf(event.data);
      if (!data || data.messageId !== messageId) return;
      if (typeof data.accessToken === "string" && data.accessToken)
        return finish({
          accessToken: data.accessToken,
          expiresIn:
            Number(data.expiresIn) > 0 ? Number(data.expiresIn) : undefined,
        });
      if (data.type === "AuthAccessTokenError2")
        finish({
          error: (typeof data.profile === "string"
            ? data.profile
            : "unavailable") as TokenErrorProfile,
          heading: words(data.heading),
          note: words(data.note),
        });
    }
    // The page's Content Security Policy keeps the frame out (no `frame-src` for it).
    function onBlocked(event: SecurityPolicyViolationEvent) {
      if (origin && event.blockedURI.startsWith(origin)) finish(unavailable);
    }
    const onAbort = () => finish(unavailable);
    window.addEventListener("message", onMessage);
    document.addEventListener("securitypolicyviolation", onBlocked);
    signal?.addEventListener("abort", onAbort);
    // Its page has loaded: its answer is posted as it loads, or soon after.
    frame.addEventListener("load", () => {
      if (frame.src) {
        clearTimeout(timer);
        timer = setTimeout(() => finish(unavailable), AFTER_LOAD);
      }
    });
    frame.src = withQuery(service.id, {
      messageId,
      origin: location.origin,
    });
    document.body.append(frame);
  });
}

/**
 * Open an access service's page in a new tab, with this page's `origin` in its query, as
 * the specification requires (a new tab helps keep a page from passing itself off as the
 * provider's). The link to it is kept, so the tab can be seen to close, and so a browser
 * that lets a site's cookies through after the user acts there in a tab this page opened
 * (Firefox) does. `null` where the browser did not open it (a blocker of pop-ups).
 */
export function openAccess(id: string): Window | null {
  return window.open(withQuery(id, { origin: location.origin }), "_blank");
}

/** How often an opened tab is looked at, to see that it has closed. */
const LOOK_EVERY = 500;

/** This page is in front: shown, and focused. */
const inFront = () =>
  document.visibilityState !== "hidden" &&
  (typeof document.hasFocus !== "function" || document.hasFocus());

/**
 * Resolves as the user comes back from an access service's tab. `final` where the tab
 * has closed, or can no longer be seen: a page with `Cross-Origin-Opener-Policy` cuts
 * the link to it as it loads, and `closed` then reads true while the user is still
 * there, so a tab that reads closed while this page is behind it is taken to be closed
 * only as the user comes back. Not `final` where this page has its focus again while the
 * tab is still open, as when the user switched back without closing it. No time limit:
 * the user takes as long as they need (WCAG 2.2.1).
 */
export function untilBack(
  opened: Window,
  signal?: AbortSignal,
): Promise<{ final: boolean }> {
  return new Promise((resolve) => {
    let away = false;
    const finish = (final: boolean) => {
      clearInterval(timer);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      signal?.removeEventListener("abort", onAbort);
      resolve({ final });
    };
    const timer = setInterval(() => {
      if (opened.closed && inFront()) finish(true);
    }, LOOK_EVERY);
    const onBlur = () => {
      away = true;
    };
    const onFocus = () => {
      if (away) finish(opened.closed);
    };
    const onVisible = () => {
      if (document.visibilityState === "hidden") away = true;
      else onFocus();
    };
    const onAbort = () => finish(false);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    signal?.addEventListener("abort", onAbort);
  });
}

/**
 * Open a logout service's page in a new tab with an address bar, as the specification
 * asks, with no link back to this page, which waits for nothing from it.
 */
export function openLogout(service: LogoutService): void {
  window.open(service.id, "_blank", "noopener");
}
