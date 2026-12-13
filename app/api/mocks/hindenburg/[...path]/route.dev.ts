import { captions, manifest } from "docs/mocks/hindenburg/index.mjs";

/** The files the Manifest names, by path. */
const FILES: Record<string, { format: string; text: () => string }> = {
  "captions.vtt": { format: "text/vtt", text: captions },
};

/**
 * The hindenburg mock, live, in `npm run dev`: its Manifest and its captions, with ids
 * under this server (http://localhost:3000/api/mocks/hindenburg/…), so the files it names
 * are ones this server answers. The published copy is static (`public/mocks/hindenburg/`);
 * both come from `docs/mocks/hindenburg`. See /docs/mocks.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const host = request.headers.get("host") ?? "localhost:3000";
  const protocol = request.headers.get("x-forwarded-proto") ?? "http";
  const base = `${protocol}://${host}/api/mocks/hindenburg`;
  const path = (await params).path.join("/");
  // Other viewers on other ports test against it too.
  const headers = { "Access-Control-Allow-Origin": "*" };
  if (path === "manifest.json")
    return Response.json(manifest(base), { headers });
  const file = FILES[path];
  if (!file)
    return Response.json(
      { error: `No mock at ${path}` },
      { status: 404, headers },
    );
  return new Response(`${file.text()}\n`, {
    headers: { ...headers, "Content-Type": `${file.format}; charset=utf-8` },
  });
}
