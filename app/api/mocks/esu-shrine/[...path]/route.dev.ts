import { createReadStream, statSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";

import { MODEL_FILE, manifest } from "docs/mocks/esu-shrine/index.mjs";

/** The model's copy, as `npm run build:mocks` keeps it. */
const MODEL = join(process.cwd(), "public/mocks/esu-shrine", MODEL_FILE);

/**
 * The esu-shrine mock, live, in `npm run dev`: its Manifest, with ids under this server
 * (http://localhost:3000/api/mocks/esu-shrine/…), and its model, the copy in
 * `public/mocks/esu-shrine/`, so both answer before they are deployed. The published copy
 * is static; both come from `docs/mocks/esu-shrine`. See /docs/mocks.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const host = request.headers.get("host") ?? "localhost:3000";
  const protocol = request.headers.get("x-forwarded-proto") ?? "http";
  const base = `${protocol}://${host}/api/mocks/esu-shrine`;
  const path = (await params).path.join("/");
  // Other viewers on other ports test against it too.
  const headers = { "Access-Control-Allow-Origin": "*" };
  if (path === "manifest.json")
    return Response.json(manifest(base), { headers });
  if (path !== MODEL_FILE)
    return Response.json(
      { error: `No mock at ${path}` },
      { status: 404, headers },
    );
  let file: { size: number; mtime: Date };
  try {
    file = statSync(MODEL);
  } catch {
    return Response.json(
      { error: "No model yet: run `npm run build:mocks`." },
      { status: 404, headers },
    );
  }
  // Its 34.5 MB, read as it is sent.
  return new Response(
    Readable.toWeb(createReadStream(MODEL)) as ReadableStream,
    {
      headers: {
        ...headers,
        "Content-Type": "model/gltf-binary",
        "Content-Length": String(file.size),
        "Last-Modified": file.mtime.toUTCString(),
      },
    },
  );
}
