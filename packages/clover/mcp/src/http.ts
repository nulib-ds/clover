/*
 * The ready server over HTTP (Mat, 2026-12-11: "I also want to tese this in chatgpt
 * somehow", then, of serving over HTTP for it, "Yes, add it"): `clover mcp --http
 * <port>`, for a host that reaches MCP servers on the web, as ChatGPT does, through a
 * tunnel to this computer. It is the server stdio gives (`createCloverServer`): the same
 * tools, the same viewer app, and the same reading of the web for the app.
 *
 * It listens on this computer alone (`HTTP_HOST`), at a path made anew each time it
 * starts and too long to guess, which is what keeps others out once a tunnel puts it on
 * the web: a host there cannot send a key (ChatGPT "cannot present custom API keys"), but
 * it takes the address whole. A page in a browser is turned away unless it is one of this
 * computer's own (the SDK's `originValidationResponse`), and could not know the path in
 * any case, so a site that points its name at this computer gets nowhere. The `Host` a
 * request names is left unchecked: a tunnel gives its own.
 *
 * The 2026-07-28 revision is answered a request at a time, as the SDK's handler answers
 * it, each request saying what its client shows. The revisions before it are answered in
 * a session for each client, which keeps what the client said as it connected, above all
 * whether it shows MCP Apps, for every call it makes after: answered without one, a
 * preview's call would come to a server that never heard it, and show nothing.
 */
import { randomBytes, randomUUID } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  createMcpHandler,
  isLegacyRequest,
  localhostAllowedOrigins,
  type McpServer,
  originValidationResponse,
  WebStandardStreamableHTTPServerTransport,
} from "@modelcontextprotocol/server";
import {
  type CloverServerOptions,
  createCloverServer,
  SERVER_NAME,
  showsApps,
} from "./server";

/** Where it listens: this computer alone. A tunnel reaches it here. */
export const HTTP_HOST = "127.0.0.1";

/** The secret part of its path, in random bytes: 128 bits, as long as a session's id. */
const PATH_BYTES = 16;

/**
 * Sessions open at once, at the most. Past it, the one used longest ago is closed, and
 * its client, told so by a 404, starts another, as the protocol has a client do.
 */
export const MOST_SESSIONS = 32;

export interface HttpOptions extends CloverServerOptions {
  /** The port to listen on: 0 takes any that is free. */
  port: number;
  /** What it tells a person, a line at a time: each client as it connects. */
  say?: (line: string) => void;
  /** An error no answer carries. */
  onerror?: (error: Error) => void;
}

export interface Serving {
  /** Its address, the secret path with it. */
  url: string;
  /** Closes every session, then stops listening. */
  close: () => Promise<void>;
}

/** What it says of itself once it listens, to the person who started it. */
export const servingNote = (url: string): string =>
  `${SERVER_NAME} serves MCP over HTTP at ${url}

Only this computer can reach it. A host on the web, as ChatGPT is, reaches it through a
tunnel to its port: give the host the tunnel's HTTPS address with this path. Anyone with
the path can use the server while it runs, so keep the path to yourself.`;

/** A client's words, as they may be shown in a terminal: no control characters, and short. */
const shown = (text: string): string =>
  text.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").slice(0, 80);

/**
 * What a person is told of a client as it connects: its name, as it gives it, and
 * whether it said it shows MCP Apps, which decides whether a preview shows the view.
 */
export const connectedNote = (server: McpServer): string => {
  const client = server.server.getClientVersion();
  const name = client
    ? shown(`${client.name} ${client.version}`).trim() || "A client"
    : "A client";
  return showsApps(server.server.getClientCapabilities())
    ? `${SERVER_NAME}: ${name} connected, and shows MCP Apps.`
    : `${SERVER_NAME}: ${name} connected, and has not said it shows MCP Apps: a preview gives it the layout's code.`;
};

/**
 * What a person is told of a request turned away for the page it says it came from (its
 * `Origin`), once for each: a host on the web that sends one would otherwise fail to
 * connect, and nobody would know why. What is let in is this computer's own pages,
 * unless said otherwise: the log of the service for everyone says what it lets in
 * (`hosted.ts`).
 */
export const turnedAwayNote = (
  origin: string,
  letIn = "only this computer's own pages are let in",
): string =>
  `${SERVER_NAME}: turned away a request that says it came from a page at ${shown(origin) || "no address"}: ${letIn}.`;

/** The answer for a session that is not open, in the words the SDK's transport uses. */
export const sessionGone = (): Response =>
  new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Session not found" },
      id: null,
    }),
    { status: 404, headers: { "content-type": "application/json" } },
  );

/**
 * The answer to any method but POST and DELETE, in the words the SDK's own handler uses.
 * A GET asks for a stream of what the server says unasked, and it says nothing unasked,
 * so it offers none, as MCP lets a server say with a 405: a stream held open would carry
 * nothing, and through a tunnel that does not carry one, as Cloudflare's quick tunnels do
 * not carry Server-Sent Events, it would keep its client waiting.
 */
export const notAllowed = (): Response =>
  new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed." },
      id: null,
    }),
    {
      status: 405,
      headers: { allow: "POST, DELETE", "content-type": "application/json" },
    },
  );

/** A request Node received, as the web's `Request`, its body read as it is asked for. */
const webRequest = (
  incoming: IncomingMessage,
  signal: AbortSignal,
): Request => {
  const headers = new Headers();
  for (const [name, value] of Object.entries(incoming.headers))
    for (const each of [value ?? []].flat()) headers.append(name, each);
  const method = incoming.method ?? "GET";
  const body =
    method === "GET" || method === "HEAD"
      ? undefined
      : (Readable.toWeb(incoming) as ReadableStream<Uint8Array>);
  // Its path is what is read of its address.
  return new Request(new URL(incoming.url ?? "/", `http://${HTTP_HOST}`), {
    method,
    headers,
    body,
    signal,
    // A body that streams in, which a `Request` takes only so.
    duplex: "half",
  } as RequestInit);
};

/** The web's `Response`, sent as Node sends one: its headers at once, then its body. */
const send = async (
  response: Response,
  outgoing: ServerResponse,
): Promise<void> => {
  outgoing.writeHead(response.status, Object.fromEntries(response.headers));
  if (!response.body) {
    outgoing.end();
    return;
  }
  // A stream's headers go before its first event, which may be a while coming.
  outgoing.flushHeaders();
  await pipeline(
    Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
    outgoing,
  );
};

/** Serves Clover's MCP server over HTTP, on this computer, until it is closed. */
export const serveHttp = async ({
  port,
  say,
  onerror,
  ...options
}: HttpOptions): Promise<Serving> => {
  const path = `/mcp/${randomBytes(PATH_BYTES).toString("base64url")}`;
  const make = () => createCloverServer(options);

  // The 2026-07-28 revision: a server for each request, as the SDK's handler makes one.
  const modern = createMcpHandler(make, { legacy: "reject", onerror });

  // The pages turned away and said, each once, and no more of them than sessions.
  const toldOf = new Set<string>();

  // The revisions before it: a session for each client, the latest used last.
  const sessions = new Map<
    string,
    { server: McpServer; transport: WebStandardStreamableHTTPServerTransport }
  >();

  /** A request with no session: an `initialize`, which opens one, or else refused. */
  const open = async (request: Request): Promise<Response> => {
    const server = make();
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: randomUUID,
      // Each answer whole, as JSON: nothing is said before a result, and a tunnel then
      // has no stream to hold back.
      enableJsonResponse: true,
      onsessioninitialized: (id) => {
        sessions.set(id, { server, transport });
        for (const [oldest, { server: old }] of sessions) {
          if (sessions.size <= MOST_SESSIONS) break;
          sessions.delete(oldest);
          void old.close();
        }
      },
      onsessionclosed: (id) => void sessions.delete(id),
    });
    server.server.oninitialized = () => say?.(connectedNote(server));
    await server.connect(transport);
    const response = await transport.handleRequest(request);
    // It opened no session: there is nothing to keep.
    if (transport.sessionId === undefined) await server.close();
    return response;
  };

  const answer = async (request: Request): Promise<Response> => {
    if (new URL(request.url).pathname !== path)
      return new Response(null, { status: 404 });
    const refused = originValidationResponse(
      request,
      localhostAllowedOrigins(),
    );
    if (refused) {
      const origin = request.headers.get("origin") ?? "";
      if (!toldOf.has(origin) && toldOf.size < MOST_SESSIONS) {
        toldOf.add(origin);
        say?.(turnedAwayNote(origin));
      }
      return refused;
    }
    if (request.method !== "POST" && request.method !== "DELETE")
      return notAllowed();
    if (!(await isLegacyRequest(request))) return modern.fetch(request);
    const id = request.headers.get("mcp-session-id");
    if (id === null) return open(request);
    const session = sessions.get(id);
    if (!session) return sessionGone();
    sessions.delete(id);
    sessions.set(id, session);
    return session.transport.handleRequest(request);
  };

  const http = createServer((incoming, outgoing) => {
    // The client gone before its answer: whatever was asked for it is let go.
    const left = new AbortController();
    outgoing.on("close", () => {
      if (!outgoing.writableFinished) left.abort();
    });
    void (async () => {
      try {
        await send(await answer(webRequest(incoming, left.signal)), outgoing);
      } catch (error) {
        if (left.signal.aborted || outgoing.destroyed) return;
        onerror?.(error as Error);
        if (outgoing.headersSent) outgoing.destroy();
        else outgoing.writeHead(500).end();
      }
    })();
  });
  await new Promise<void>((listening, failed) => {
    http.once("error", failed);
    http.listen(port, HTTP_HOST, () => {
      http.off("error", failed);
      listening();
    });
  });
  const { port: bound } = http.address() as AddressInfo;

  return {
    url: `http://${HTTP_HOST}:${bound}${path}`,
    close: async () => {
      await modern.close();
      const held = [...sessions.values()];
      sessions.clear();
      await Promise.all(held.map(({ server }) => server.close()));
      http.closeAllConnections();
      await new Promise((closed) => http.close(closed));
    },
  };
};
