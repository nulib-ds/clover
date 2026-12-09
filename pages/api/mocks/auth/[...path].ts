import { randomUUID } from "node:crypto";
import type { NextApiRequest, NextApiResponse } from "next";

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

// Tiles pass through whole.
export const config = { api: { responseLimit: false } };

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

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  const host = req.headers.host ?? "localhost:3000";
  const protocol = req.headers["x-forwarded-proto"] ?? "http";
  const base = `${protocol}://${host}/api/mocks/auth`;
  const url = new URL(req.url ?? "", base);
  const segments = req.query.path;
  const [way = "", kind = "", key = "", ...rest] = Array.isArray(segments)
    ? segments
    : [String(segments)];
  // Other viewers on other ports try it too: they read the Manifest and the probes.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Accept");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (!(way in WAYS))
    return res.status(404).json({ error: `No way in: ${way}` });
  const signedIn = req.cookies[cookieName(way)] === "1";
  const html = (status: number, body: string) =>
    res
      .status(status)
      .setHeader("Content-Type", "text/html; charset=utf-8")
      .setHeader("Cache-Control", "no-store")
      .send(body);

  if (kind === "manifest.json")
    return res.status(200).json(manifest(base, way));

  if (kind === "iiif" && shows(way, key)) {
    const upstream = upstreamOf(key)!;
    // Each answer is the user's own: never kept for another.
    res.setHeader("Cache-Control", "private, no-store");
    if (rest.join("/") === "info.json") {
      const described = info(base, way, key, await upstreamInfo(upstream));
      // Described as it is refused, its probe saying whether the user may see it.
      return res.status(signedIn ? 200 : 401).json(described);
    }
    if (!signedIn) return res.status(401).end();
    const tile = await fetch(`${upstream}/${rest.join("/")}`);
    res.status(tile.status);
    res.setHeader(
      "Content-Type",
      tile.headers.get("content-type") ?? "image/jpeg",
    );
    return res.send(Buffer.from(await tile.arrayBuffer()));
  }

  if (kind === "probe" && shows(way, key)) {
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
    res.setHeader("Cache-Control", "no-store");
    return res
      .status(200)
      .json(probeResult(way, tokens.get(bearer ?? "") === way));
  }

  if (kind === "token") {
    const origin = url.searchParams.get("origin") ?? "";
    const messageId = url.searchParams.get("messageId") ?? "";
    let token: string | undefined;
    if (signedIn) {
      token = `mock-${way}-${randomUUID()}`;
      tokens.set(token, way);
    }
    return html(
      200,
      tokenPage(tokenAnswer(way, token, messageId), origin || "*"),
    );
  }

  if (
    kind === "access" &&
    WAYS[way as keyof typeof WAYS].profile !== "external"
  ) {
    if (url.searchParams.get("accept") !== "1")
      return html(200, accessPage(way, url.searchParams.get("origin")));
    res.setHeader("Set-Cookie", `${cookieName(way)}=1; ${SESSION}`);
    return html(200, grantedPage());
  }

  if (kind === "logout") {
    for (const [token, of] of tokens) if (of === way) tokens.delete(token);
    res.setHeader("Set-Cookie", `${cookieName(way)}=; Max-Age=0; ${SESSION}`);
    return html(200, loggedOutPage(way));
  }

  // The external service's network: joined by a page of its own, as being on site is.
  if (way === "external" && kind === "network") {
    const join = url.searchParams.get("join");
    if (join === "1")
      res.setHeader("Set-Cookie", `${cookieName(way)}=1; ${SESSION}`);
    if (join === "0") {
      for (const [token, of] of tokens) if (of === way) tokens.delete(token);
      res.setHeader("Set-Cookie", `${cookieName(way)}=; Max-Age=0; ${SESSION}`);
    }
    return html(200, networkPage(join === null ? signedIn : join === "1"));
  }

  return res.status(404).json({ error: `No mock at ${way}/${kind}` });
}
