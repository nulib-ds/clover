import { respond } from "docs/mocks/content-search/index.mjs";

/**
 * The Content Search 2.0 mock, live, in `npm run dev`: any query, any page, with ids under
 * this server (http://localhost:3000/api/mocks/content-search/…). The published copy is
 * static (`public/mocks/content-search/`); both come from `docs/mocks/content-search`.
 * See /docs/mocks.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const host = request.headers.get("host") ?? "localhost:3000";
  const protocol = request.headers.get("x-forwarded-proto") ?? "http";
  const base = `${protocol}://${host}/api/mocks/content-search`;
  const url = new URL(request.url);
  const path = (await params).path.join("/");
  const body = respond(base, path, url.searchParams);
  // Other viewers on other ports test against it too.
  const headers = { "Access-Control-Allow-Origin": "*" };
  if (!body)
    return Response.json(
      { error: `No mock at ${path}` },
      { status: 404, headers },
    );
  return Response.json(body, { headers });
}
