import { manifest, pageText } from "docs/mocks/page-transcript/index.mjs";

/**
 * The page transcript mock, live, in `npm run dev`: its Manifest and each page's text,
 * with ids under this server (http://localhost:3000/api/mocks/page-transcript/…), so the
 * text files it names are ones this server answers. The published copy is static
 * (`public/mocks/page-transcript/`); both come from `docs/mocks/page-transcript`. See
 * /docs/mocks.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const host = request.headers.get("host") ?? "localhost:3000";
  const protocol = request.headers.get("x-forwarded-proto") ?? "http";
  const base = `${protocol}://${host}/api/mocks/page-transcript`;
  const path = (await params).path.join("/");
  // Other viewers on other ports test against it too.
  const headers = { "Access-Control-Allow-Origin": "*" };
  if (path === "manifest.json")
    return Response.json(manifest(base), { headers });
  const page = /^text\/p(\d+)\.txt$/.exec(path);
  const text = page && pageText(Number(page[1]));
  if (!text)
    return Response.json(
      { error: `No mock at ${path}` },
      { status: 404, headers },
    );
  // As a library serves a page's OCR text: plain, in UTF-8.
  return new Response(text, {
    headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
  });
}
