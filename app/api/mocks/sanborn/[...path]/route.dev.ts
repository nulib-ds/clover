import { respond } from "docs/mocks/sanborn/index.mjs";

/**
 * Sanborn's georeferenced maps, live, in `npm run dev`: the Annotation, the
 * AnnotationPage, the AnnotationCollection and its pages, and the Manifest of four sheets
 * with their annotations, with ids under this server
 * (http://localhost:3000/api/mocks/sanborn/…), so the Collection's pages load before they
 * are deployed. The published copy is static (`public/mocks/sanborn/`); both come from
 * `docs/mocks/sanborn`. See /docs/mocks.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const host = request.headers.get("host") ?? "localhost:3000";
  const protocol = request.headers.get("x-forwarded-proto") ?? "http";
  const base = `${protocol}://${host}/api/mocks/sanborn`;
  const path = (await params).path.join("/");
  const body = respond(base, path);
  // Other viewers on other ports test against it too.
  const headers = { "Access-Control-Allow-Origin": "*" };
  if (!body)
    return Response.json(
      { error: `No mock at ${path}` },
      { status: 404, headers },
    );
  return Response.json(body, { headers });
}
