import { respond } from "docs/mocks/annotation-collection/index.mjs";

/**
 * The catalog's lines as one AnnotationCollection, live, in `npm run dev`: its Manifest,
 * the Collection and each page of lines, with ids under this server
 * (http://localhost:3000/api/mocks/annotation-collection/…). The published copy is static
 * (`public/mocks/annotation-collection/`); both come from
 * `docs/mocks/annotation-collection`. See /docs/mocks.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const host = request.headers.get("host") ?? "localhost:3000";
  const protocol = request.headers.get("x-forwarded-proto") ?? "http";
  const base = `${protocol}://${host}/api/mocks/annotation-collection`;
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
