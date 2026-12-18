import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clientInfoOfSession,
  clientOfSession,
  createHostedHandler,
  FROM_CLOUDFRONT,
  type Hosted,
  type HostedOptions,
  sessionIdFor,
} from "./hosted";
import { linkLocal, notOnTheWeb } from "./guard";
import { PREVIEW_TOOL } from "./preview";
import type { Recorded } from "./record";
import { APPS_CAPABILITIES, CLOVER_VERSION } from "./server";
import { VIEW_KEY } from "./wire";

const ENDPOINT = "https://clover.example.org/mcp";
const SECRET = "known-to-cloudfront-alone";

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

/** Every copy of the service made, each reading the Manifest from a stand-in. */
const copies: Hosted[] = [];
const clients: Client[] = [];

/** A copy of the service, as one more running beside the others. */
const copy = (options: HostedOptions = {}): Hosted => {
  const hosted = createHostedHandler({
    fetch: vi.fn<typeof globalThis.fetch>(
      async () => new Response(JSON.stringify(MANIFEST)),
    ),
    ...options,
  });
  copies.push(hosted);
  return hosted;
};

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await Promise.all(copies.splice(0).map((hosted) => hosted.close()));
});

/**
 * A client, each of its requests answered by a copy of the service made for it, so
 * nothing one copy could keep reaches the next.
 */
const connect = async ({
  capabilities,
  pin,
  record,
}: {
  capabilities?: object;
  pin?: string;
  record?: HostedOptions["record"];
} = {}): Promise<{
  client: Client;
  transport: StreamableHTTPClientTransport;
}> => {
  const client = new Client(
    { name: "test-client", version: "1.0.0" },
    {
      // The SDK's type for a client's capabilities has no word for extensions yet.
      ...(capabilities && { capabilities: capabilities as never }),
      ...(pin && { versionNegotiation: { mode: { pin } } }),
    },
  );
  const transport = new StreamableHTTPClientTransport(new URL(ENDPOINT), {
    fetch: (url, init) => copy({ record }).fetch(new Request(url, init)),
  });
  await client.connect(transport);
  clients.push(client);
  return { client, transport };
};

/** What a promise gives, or a failure saying what never came, once `ms` have passed. */
const within = async <T>(
  promise: Promise<T>,
  ms: number,
  never: string,
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, failed) => {
        timer = setTimeout(() => failed(new Error(never)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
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

/** A request as CloudFront passes one on, at the 2025-06-18 revision. */
const asked = (
  message: object | null,
  { headers = {}, method = "POST", path = "/mcp" } = {},
): Request =>
  new Request(new URL(path, ENDPOINT), {
    method,
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...headers,
    },
    ...(message && {
      body: JSON.stringify({ jsonrpc: "2.0", ...message }),
    }),
  });

const INITIALIZE = {
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "raw-client", version: "1.0.0" },
  },
};

const PING = { id: 2, method: "ping" };

/** In a session, at the revision it was opened at. */
const inSession = (session: string) => ({
  "mcp-session-id": session,
  "mcp-protocol-version": "2025-06-18",
});

describe("Clover's MCP server as a service on the web", () => {
  it("answers the revisions before 2026-07-28 with nothing kept, each session's id carrying what its client shows", async () => {
    const apps = await connect({ capabilities: APPS_CAPABILITIES });
    expect(apps.client.getNegotiatedProtocolVersion()).not.toBe("2026-07-28");
    expect(apps.transport.sessionId).toMatch(/^apps\.[\w-]+\.[\w-]{22}$/);
    expect(await shown(apps.client)).toBe(true);
    expect(await shown(apps.client)).toBe(true);

    const plain = await connect();
    expect(plain.transport.sessionId).toMatch(/^plain\.[\w-]+\.[\w-]{22}$/);
    expect(await shown(plain.client)).toBe(false);
  });

  it("answers the 2026-07-28 revision a request at a time, each saying what its client shows", async () => {
    const modern = await connect({
      capabilities: APPS_CAPABILITIES,
      pin: "2026-07-28",
    });
    expect(modern.client.getNegotiatedProtocolVersion()).toBe("2026-07-28");
    expect(await shown(modern.client)).toBe(true);
    const plain = await connect({ pin: "2026-07-28" });
    expect(await shown(plain.client)).toBe(false);
    expect((await modern.client.listTools()).tools).toEqual(
      (await (await connect()).client.listTools()).tools,
    );
  });

  it("ends a 2026-07-28 listen at once, as nothing it lists changes", async () => {
    // Each listen's stream, read here to its end as the client reads it.
    const listens: Array<Promise<string>> = [];
    const client = new Client(
      { name: "test-client", version: "1.0.0" },
      { versionNegotiation: { mode: { pin: "2026-07-28" } } },
    );
    const transport = new StreamableHTTPClientTransport(new URL(ENDPOINT), {
      fetch: async (url, init) => {
        const response = await copy().fetch(new Request(url, init));
        if (
          !String(init?.body).includes('"subscriptions/listen"') ||
          !response.body
        )
          return response;
        const [mine, theirs] = response.body.tee();
        listens.push(new Response(mine).text());
        return new Response(theirs, response);
      },
    });
    await client.connect(transport);
    clients.push(client);
    expect(client.getServerCapabilities()).toMatchObject({
      tools: { listChanged: false },
      resources: { listChanged: false },
    });

    const listened = await client.listen({
      toolsListChanged: true,
      resourcesListChanged: true,
    });
    expect(listened.honoredFilter).toEqual({});
    expect(listens).toHaveLength(1);
    // Its stream ends, so a listen holds no function open until its time is up.
    const said = await within(
      listens[0],
      2_000,
      "The listen's stream is still open.",
    );
    expect(said).toContain('"resultType":"complete"');
    await listened.closed;
  });

  it("gives each client a session id of its own, and reads only those it gives", async () => {
    expect(sessionIdFor(true)).not.toBe(sessionIdFor(true));
    expect(clientOfSession(sessionIdFor(true))).toEqual(APPS_CAPABILITIES);
    expect(clientOfSession(sessionIdFor(false))).toEqual({});
    for (const other of ["", "not-a-session", `apps.${"x".repeat(21)}`])
      expect(clientOfSession(other), other).toBeNull();

    // The name and version its client gave itself, kept short and printable.
    const named = sessionIdFor(true, { name: "claude-ai", version: "0.1.0" });
    expect(clientOfSession(named)).toEqual(APPS_CAPABILITIES);
    expect(clientInfoOfSession(named)).toEqual({
      name: "claude-ai",
      version: "0.1.0",
    });
    const long = sessionIdFor(false, {
      name: `${"n".repeat(100)}\u0000`,
      version: "v".repeat(100),
    });
    expect(clientOfSession(long)).toEqual({});
    expect(clientInfoOfSession(long)).toEqual({
      name: "n".repeat(64),
      version: "v".repeat(32),
    });
    expect(clientInfoOfSession(sessionIdFor(true, { version: "1" }))).toBe(
      undefined,
    );
    // An id given before its client's name was in it is still read.
    const earlier = `apps.${"A".repeat(22)}`;
    expect(clientOfSession(earlier)).toEqual(APPS_CAPABILITIES);
    expect(clientInfoOfSession(earlier)).toBeUndefined();

    const hosted = copy();
    const opened = await hosted.fetch(asked(INITIALIZE));
    expect(opened.status).toBe(200);
    const session = opened.headers.get("mcp-session-id") ?? "";
    expect(session).toMatch(/^plain\./);
    expect((await opened.json()).result.serverInfo.name).toBe("clover-mcp");

    // Any copy answers in it, and a call is given no other session.
    const pinged = await copy().fetch(
      asked(PING, { headers: inSession(session) }),
    );
    expect(await pinged.json()).toEqual({ jsonrpc: "2.0", id: 2, result: {} });
    expect(pinged.headers.get("mcp-session-id")).toBeNull();

    // A session it never gave is not found, and its client opens another.
    const unknown = await hosted.fetch(
      asked(PING, { headers: inSession("not-a-session") }),
    );
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Session not found" },
      id: null,
    });
  });

  it("records each call with the client it came from, at either revision", async () => {
    const lines: Recorded[] = [];
    const record = (line: Recorded) => lines.push(line);
    const legacy = await connect({ capabilities: APPS_CAPABILITIES, record });
    expect(await shown(legacy.client)).toBe(true);
    const revision = legacy.client.getNegotiatedProtocolVersion();
    expect(lines).toEqual([
      {
        event: "connect",
        clover: CLOVER_VERSION,
        client: "test-client",
        clientVersion: "1.0.0",
        revision,
        apps: true,
      },
      expect.objectContaining({
        event: "call",
        tool: PREVIEW_TOOL,
        outcome: "ok",
        client: "test-client",
        clientVersion: "1.0.0",
        revision,
        apps: true,
        shown: true,
        hosts: ["iiif.example.org"],
      }),
    ]);

    lines.length = 0;
    const modern = await connect({
      capabilities: APPS_CAPABILITIES,
      pin: "2026-07-28",
      record,
    });
    expect(await shown(modern.client)).toBe(true);
    expect(lines).toEqual([
      expect.objectContaining({
        event: "call",
        tool: PREVIEW_TOOL,
        client: "test-client",
        clientVersion: "1.0.0",
        revision: "2026-07-28",
        apps: true,
      }),
    ]);
  });

  it("answers a call with no session as a client that has not said it shows MCP Apps", async () => {
    const hosted = copy();
    const response = await hosted.fetch(
      asked(
        {
          id: 3,
          method: "tools/call",
          params: { name: PREVIEW_TOOL, arguments: { resource: ADDRESS } },
        },
        { headers: { "mcp-protocol-version": "2025-06-18" } },
      ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("mcp-session-id")).toBeNull();
    const { result } = await response.json();
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent?.[VIEW_KEY]).toBeUndefined();
  });

  it("refuses an address off the public web, offering no command to start it with, as nobody starts it", async () => {
    // Its own guard, which refuses these by number, before any connection.
    const hosted = copy({ fetch: undefined });
    for (const [resource, says] of [
      ["http://127.0.0.1:9/manifest.json", notOnTheWeb("http://127.0.0.1:9")],
      [
        "http://169.254.169.254/latest/meta-data/",
        linkLocal("http://169.254.169.254"),
      ],
    ]) {
      const response = await hosted.fetch(
        asked(
          {
            id: 4,
            method: "tools/call",
            params: { name: "clover_suggest_layout", arguments: { resource } },
          },
          { headers: { "mcp-protocol-version": "2025-06-18" } },
        ),
      );
      const { result } = await response.json();
      expect(JSON.parse(result.content[0].text), resource).toEqual({
        ok: false,
        says,
      });
      expect(JSON.stringify(result)).not.toMatch(/npx|--allow-origin/);
    }
  });

  it("ends a session as its client asks, with nothing to let go of", async () => {
    const hosted = copy();
    const session = sessionIdFor(true);
    const ended = await hosted.fetch(
      asked(null, { method: "DELETE", headers: inSession(session) }),
    );
    expect(ended.status).toBe(200);
  });

  it("refuses what CloudFront did not pass on", async () => {
    const heard: Error[] = [];
    const hosted = copy({
      fromCloudFront: SECRET,
      onerror: (error) => heard.push(error),
    });
    for (const headers of [{}, { [FROM_CLOUDFRONT]: `${SECRET}!` }]) {
      const refused = await hosted.fetch(asked(INITIALIZE, { headers }));
      expect(refused.status).toBe(403);
      expect(refused.headers.get("mcp-session-id")).toBeNull();
      expect(await refused.json()).toEqual({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Forbidden." },
        id: null,
      });
    }
    // CloudFront's header with another value is heard of, as every request then fails;
    // a request with none is no one's mistake.
    expect(heard.map(({ message }) => message)).toEqual([
      `A request came with ${FROM_CLOUDFRONT}, but not the value the service was given.`,
    ]);
    const passed = await hosted.fetch(
      asked(INITIALIZE, { headers: { [FROM_CLOUDFRONT]: SECRET } }),
    );
    expect(passed.status).toBe(200);
    // Nothing in front of it, nothing to check; and never a header with no value.
    expect((await copy().fetch(asked(INITIALIZE))).status).toBe(200);
    expect(() => createHostedHandler({ fromCloudFront: "" })).toThrow();
  });

  it("answers at its one path alone", async () => {
    const hosted = copy();
    for (const path of ["/", "/mcp/", "/mcp/more", "/docs"]) {
      const response = await hosted.fetch(asked(INITIALIZE, { path }));
      expect(await response.text(), path).toBe("");
      expect(response.status, path).toBe(404);
    }
    // Its query is not its path.
    const queried = await hosted.fetch(asked(INITIALIZE, { path: "/mcp?a=1" }));
    expect(queried.status).toBe(200);
  });

  it("turns away a page from another site, saying so once, and takes one of this computer's own", async () => {
    const heard: Error[] = [];
    const hosted = copy({ onerror: (error) => heard.push(error) });
    for (let each = 0; each < 2; each += 1) {
      const refused = await hosted.fetch(
        asked(INITIALIZE, { headers: { origin: "https://example.org" } }),
      );
      expect(refused.status).toBe(403);
      expect(refused.headers.get("access-control-allow-origin")).toBeNull();
      expect(refused.headers.get("mcp-session-id")).toBeNull();
    }
    // Said once for each page, so a host that sends one from its server is heard of.
    expect(heard.map(({ message }) => message)).toEqual([
      expect.stringContaining("a page at https://example.org"),
    ]);

    const local = await hosted.fetch(
      asked(INITIALIZE, { headers: { origin: "http://localhost:6274" } }),
    );
    expect(local.status).toBe(200);
    expect(local.headers.get("access-control-allow-origin")).toBeNull();
    expect(heard).toHaveLength(1);
  });

  it("offers no stream to wait on, and no page a way in", async () => {
    const hosted = copy();
    for (const method of ["GET", "HEAD", "OPTIONS", "PUT"]) {
      const response = await hosted.fetch(
        asked(null, { method, headers: inSession(sessionIdFor(true)) }),
      );
      expect(response.status, method).toBe(405);
      expect(response.headers.get("allow"), method).toBe("POST, DELETE");
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    }
  });

  it("says a fault of its own, and leaves a client's mistakes to the client", async () => {
    const heard: Error[] = [];
    const hosted = copy({ onerror: (error) => heard.push(error) });
    const wrong = await hosted.fetch(
      asked(INITIALIZE, { headers: { "content-type": "text/plain" } }),
    );
    expect(wrong.status).toBe(415);
    const garbled = await hosted.fetch(
      new Request(ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: "{",
      }),
    );
    expect(garbled.status).toBeGreaterThanOrEqual(400);
    expect(garbled.status).toBeLessThan(500);
    expect(heard).toEqual([]);

    // A server that cannot be made, at either revision.
    const fault = new Error("A fault of the service's own.");
    const broken = copy({
      onerror: (error) => heard.push(error),
      allow: {
        [Symbol.iterator]: () => {
          throw fault;
        },
      } as never,
    });
    const legacy = await broken.fetch(asked(INITIALIZE));
    expect(legacy.status).toBe(500);
    expect(heard).toEqual([fault]);

    heard.length = 0;
    const transport = new StreamableHTTPClientTransport(new URL(ENDPOINT), {
      fetch: (url, init) => broken.fetch(new Request(url, init)),
    });
    const client = new Client(
      { name: "test-client", version: "1.0.0" },
      { versionNegotiation: { mode: { pin: "2026-07-28" } } },
    );
    await expect(client.connect(transport)).rejects.toThrow();
    expect(heard.length).toBeGreaterThan(0);
    expect(
      heard.every((error) => (error as AggregateError).errors?.length > 0),
    ).toBe(true);
    await transport.close();
  });
});
