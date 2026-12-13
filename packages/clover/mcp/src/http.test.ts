import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOST_SESSIONS, serveHttp, type Serving } from "./http";
import { PREVIEW_TOOL } from "./preview";
import { APP_MIME_TYPE, VIEW_KEY } from "./wire";

const ADDRESS = "https://iiif.example.org/works/abc/manifest.json";

const MANIFEST = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: ADDRESS,
  type: "Manifest",
  label: { en: ["A Manifest"] },
  items: [
    { id: `${ADDRESS}/canvas/1`, type: "Canvas", height: 1000, width: 800 },
  ],
};

/** What a client that shows MCP Apps says of itself as it connects. */
const SHOWS_APPS = {
  extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [APP_MIME_TYPE] } },
};

/** The server over HTTP, reading the Manifest from a stand-in, and what it said. */
let serving: Serving | undefined;
const said: string[] = [];
const clients: Client[] = [];

const start = async (): Promise<Serving> => {
  serving = await serveHttp({
    port: 0,
    fetch: vi.fn<typeof globalThis.fetch>(
      async () => new Response(JSON.stringify(MANIFEST)),
    ),
    say: (line) => said.push(line),
  });
  return serving;
};

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await serving?.close();
  serving = undefined;
  said.length = 0;
});

/** A client on the server over HTTP, as a host on the web connects one. */
const connect = async (
  url: string,
  { capabilities, pin }: { capabilities?: object; pin?: string } = {},
): Promise<Client> => {
  const client = new Client(
    { name: "test-client", version: "1.0.0" },
    {
      // The SDK's type for a client's capabilities has no word for extensions yet.
      ...(capabilities && { capabilities: capabilities as never }),
      ...(pin && { versionNegotiation: { mode: { pin } } }),
    },
  );
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  clients.push(client);
  return client;
};

/** Whether a preview's result carries the view, as it does for a client that shows MCP Apps. */
const shown = async (client: Client): Promise<boolean> => {
  const result = await client.callTool({
    name: PREVIEW_TOOL,
    arguments: { resource: ADDRESS },
  });
  expect(result.isError).not.toBe(true);
  return Object.keys(result.structuredContent ?? {}).includes(VIEW_KEY);
};

/** A JSON-RPC message, posted as a client at the 2025-06-18 revision posts one. */
const post = (url: string, message: object, headers = {}) =>
  fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", ...message }),
  });

const initialize = (url: string, headers = {}) =>
  post(
    url,
    {
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "raw-client", version: "1.0.0" },
      },
    },
    headers,
  );

/** A session's `ping`, and its answer's status. */
const ping = async (url: string, session: string): Promise<number> => {
  const response = await post(
    url,
    { id: 2, method: "ping" },
    { "mcp-session-id": session, "mcp-protocol-version": "2025-06-18" },
  );
  await response.text();
  return response.status;
};

/** A session opened by hand: its id. */
const opened = async (url: string): Promise<string> => {
  const response = await initialize(url);
  await response.text();
  expect(response.status).toBe(200);
  return response.headers.get("mcp-session-id") ?? "";
};

describe("Clover's MCP server over HTTP", () => {
  it("listens on this computer alone, at a secret path made anew each time it starts", async () => {
    const { url } = await start();
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp\/[\w-]{22}$/);
    const other = await serveHttp({ port: 0 });
    try {
      expect(new URL(other.url).pathname).not.toBe(new URL(url).pathname);
    } finally {
      await other.close();
    }
    const { origin } = new URL(url);
    for (const elsewhere of [`${origin}/`, `${origin}/mcp`, `${url}/more`]) {
      const response = await initialize(elsewhere);
      expect(await response.text(), elsewhere).toBe("");
      expect(response.status, elsewhere).toBe(404);
    }
  });

  it("keeps what a client said as it connected, for each call in its session", async () => {
    const { url } = await start();
    const apps = await connect(url, { capabilities: SHOWS_APPS });
    expect(apps.getNegotiatedProtocolVersion()).not.toBe("2026-07-28");
    expect(await shown(apps)).toBe(true);
    expect(await shown(apps)).toBe(true);

    const plain = await connect(url);
    expect(await shown(plain)).toBe(false);
    expect(said).toEqual([
      "clover-mcp: test-client 1.0.0 connected, and shows MCP Apps.",
      "clover-mcp: test-client 1.0.0 connected, and has not said it shows MCP Apps: a preview gives it the layout's code.",
    ]);
  });

  it("answers the 2026-07-28 revision a request at a time, each saying what its client shows", async () => {
    const { url } = await start();
    const modern = await connect(url, {
      capabilities: SHOWS_APPS,
      pin: "2026-07-28",
    });
    expect(modern.getNegotiatedProtocolVersion()).toBe("2026-07-28");
    expect(await shown(modern)).toBe(true);
    const plain = await connect(url, { pin: "2026-07-28" });
    expect(await shown(plain)).toBe(false);
    expect((await modern.listTools()).tools).toEqual(
      (await (await connect(url)).listTools()).tools,
    );
  });

  it("turns away a page from another site, and takes one of this computer's own", async () => {
    const { url } = await start();
    for (const each of [1, 2]) {
      const refused = await initialize(url, { origin: "https://example.org" });
      await refused.text();
      expect(refused.status, `request ${each}`).toBe(403);
      expect(refused.headers.get("mcp-session-id")).toBeNull();
    }
    // The person who started it is told, once.
    expect(said).toEqual([
      "clover-mcp: turned away a request that says it came from a page at https://example.org: only this computer's own pages are let in.",
    ]);

    const local = await initialize(url, { origin: "http://localhost:6274" });
    await local.text();
    expect(local.status).toBe(200);
    expect(local.headers.get("mcp-session-id")).toBeTruthy();
  });

  it("closes the session used longest ago once too many are open, and one its client ends", async () => {
    const { url } = await start();
    const sessions: string[] = [];
    for (let each = 0; each < MOST_SESSIONS; each += 1)
      sessions.push(await opened(url));
    // The first, used again, is no longer the one used longest ago: the second is.
    expect(await ping(url, sessions[0])).toBe(200);
    const latest = await opened(url);
    expect(await ping(url, sessions[1])).toBe(404);
    expect(await ping(url, sessions[0])).toBe(200);
    expect(await ping(url, latest)).toBe(200);

    const ended = await fetch(url, {
      method: "DELETE",
      headers: {
        "mcp-session-id": latest,
        "mcp-protocol-version": "2025-06-18",
      },
    });
    await ended.text();
    expect(ended.status).toBe(200);
    expect(await ping(url, latest)).toBe(404);
    // And a session it never opened.
    expect(await ping(url, "not-a-session")).toBe(404);
  });

  it("offers no stream to wait on, so a tunnel holds nothing open", async () => {
    const { url } = await start();
    const session = await opened(url);
    const stream = await fetch(url, {
      headers: {
        accept: "text/event-stream",
        "mcp-session-id": session,
        "mcp-protocol-version": "2025-06-18",
      },
    });
    expect(await stream.json()).toEqual({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed." },
      id: null,
    });
    expect(stream.status).toBe(405);
    expect(stream.headers.get("allow")).toBe("POST, DELETE");
    // The session is as it was.
    expect(await ping(url, session)).toBe(200);
  });

  it("refuses a request that opens no session, and keeps nothing of it", async () => {
    const { url } = await start();
    const response = await post(url, { id: 3, method: "tools/list" });
    await response.text();
    expect(response.status).toBe(400);
    expect(response.headers.get("mcp-session-id")).toBeNull();
  });

  it("tells a person a client's name only as words", async () => {
    const { url } = await start();
    const client = new Client({ name: "evil\u001b[31m\u0007", version: "2" });
    await client.connect(new StreamableHTTPClientTransport(new URL(url)));
    clients.push(client);
    expect(said).toEqual([
      "clover-mcp: evil[31m 2 connected, and has not said it shows MCP Apps: a preview gives it the layout's code.",
    ]);
  });
});
