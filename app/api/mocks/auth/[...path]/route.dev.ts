import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import {
  WAYS,
  accessPage,
  cookieName,
  grantedPage,
  info,
  loggedOutPage,
  manifest,
  networkPage,
  probeResult,
  shows,
  tokenAnswer,
  tokenPage,
  upstreamOf,
} from "docs/mocks/auth/index.mjs";

/**
 * The IIIF Authorization Flow 2.0 mock, live, in `npm run dev` only
 * (http://localhost:3000/api/mocks/auth/…): four ways in (`clickthrough`, `login`,
 * `kiosk`, `external`), each a Manifest, its access, token and logout services, its
 * probes, and its images, whose tiles are fetched from Northwestern's IIIF Image API for
 * a browser with the way in's cookie. See `docs/mocks/auth` and /docs/mocks.
 */

/** The tokens given, by token, each for its way in: forgotten as its user logs out. */
const tokens = new Map<string, string>();

/** Each image's `info.json` upstream, read once. */
const infos = new Map<string, Promise<Record<string, unknown>>>();
function upstreamInfo(address: string) {
  let read = infos.get(address);
  if (!read) {
    read = fetch(`${address}/info.json`).then((response) => {
      if (!response.ok) throw new Error(`${address}: ${response.status}`);
      return response.json();
    });
    read.catch(() => infos.delete(address));
    infos.set(address, read);
  }
  return read;
}

const SESSION = "Path=/api/mocks/auth; HttpOnly; SameSite=Lax";

/** Other viewers on other ports try it too: they read the Manifest and the probes. */
const OPEN = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Accept",
};

/** A probe's preflight, from another port. */
export function OPTIONS() {
  return new Response(null, { status: 204, headers: OPEN });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const host = request.headers.get("host") ?? "localhost:3000";
  const protocol = request.headers.get("x-forwarded-proto") ?? "http";
  const base = `${protocol}://${host}/api/mocks/auth`;
  const url = new URL(request.url);
  const [way = "", kind = "", key = "", ...rest] = (await params).path;
  const json = (
    status: number,
    body: unknown,
    headers: Record<string, string> = {},
  ) => Response.json(body, { status, headers: { ...OPEN, ...headers } });
  if (!(way in WAYS)) return json(404, { error: `No way in: ${way}` });
  const signedIn = request.cookies.get(cookieName(way))?.value === "1";
  const html = (body: string, cookie?: string) =>
    new Response(body, {
      headers: {
        ...OPEN,
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        ...(cookie && { "Set-Cookie": cookie }),
      },
    });

  if (kind === "manifest.json") return json(200, manifest(base, way));

  if (kind === "iiif" && shows(way, key)) {
    const upstream = upstreamOf(key)!;
    // Each answer is the user's own: never kept for another.
    const own = { "Cache-Control": "private, no-store" };
    if (rest.join("/") === "info.json") {
      const described = info(base, way, key, await upstreamInfo(upstream));
      // Described as it is refused, its probe saying whether the user may see it.
      return json(signedIn ? 200 : 401, described, own);
    }
    if (!signedIn)
      return new Response(null, { status: 401, headers: { ...OPEN, ...own } });
    const tile = await fetch(`${upstream}/${rest.join("/")}`);
    return new Response(await tile.arrayBuffer(), {
      status: tile.status,
      headers: {
        ...OPEN,
        ...own,
        "Content-Type": tile.headers.get("content-type") ?? "image/jpeg",
      },
    });
  }

  if (kind === "probe" && shows(way, key)) {
    const bearer = /^Bearer (.+)$/.exec(
      request.headers.get("authorization") ?? "",
    )?.[1];
    return json(200, probeResult(way, tokens.get(bearer ?? "") === way), {
      "Cache-Control": "no-store",
    });
  }

  if (kind === "token") {
    const origin = url.searchParams.get("origin") ?? "";
    const messageId = url.searchParams.get("messageId") ?? "";
    let token: string | undefined;
    if (signedIn) {
      token = `mock-${way}-${randomUUID()}`;
      tokens.set(token, way);
    }
    return html(tokenPage(tokenAnswer(way, token, messageId), origin || "*"));
  }

  if (
    kind === "access" &&
    WAYS[way as keyof typeof WAYS].profile !== "external"
  ) {
    if (url.searchParams.get("accept") !== "1")
      return html(accessPage(way, url.searchParams.get("origin")));
    return html(grantedPage(), `${cookieName(way)}=1; ${SESSION}`);
  }

  if (kind === "logout") {
    for (const [token, of] of tokens) if (of === way) tokens.delete(token);
    return html(
      loggedOutPage(way),
      `${cookieName(way)}=; Max-Age=0; ${SESSION}`,
    );
  }

  // The external service's network: joined by a page of its own, as being on site is.
  if (way === "external" && kind === "network") {
    const join = url.searchParams.get("join");
    let cookie: string | undefined;
    if (join === "1") cookie = `${cookieName(way)}=1; ${SESSION}`;
    if (join === "0") {
      for (const [token, of] of tokens) if (of === way) tokens.delete(token);
      cookie = `${cookieName(way)}=; Max-Age=0; ${SESSION}`;
    }
    return html(networkPage(join === null ? signedIn : join === "1"), cookie);
  }

  return json(404, { error: `No mock at ${way}/${kind}` });
}
