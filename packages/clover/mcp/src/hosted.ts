/*
 * The ready server as a service on the web, at one address for everyone (Mat,
 * 2026-12-13: "do it. make sure we keep it simple and bullet proof."): Northwestern
 * University Libraries', https://clover.iiif.library.northwestern.edu/mcp, which a person
 * adds to an assistant by its address alone (`lambda.ts` answers there). It is the
 * server stdio and `--http` give (`createCloverServer`): the same tools, the same viewer
 * app, and the same reading of the web for the app.
 *
 * It keeps nothing between requests. Each is answered by a server of its own, made for
 * it and closed once it has answered, so any copy of the service answers any request
 * alike, however many run at once. The 2026-07-28 revision is answered so by the SDK's
 * own handler, each request saying what its client shows. The revisions before it are
 * answered in sessions with no memory: a client's session id carries what it said as it
 * connected that decides an answer, whether it shows MCP Apps, the name and version it
 * gave itself, which the line each call is recorded by carries (`record.ts`), and a
 * random part, none of which is secret. Each later call comes to a fresh server told
 * what the id says, so a preview's call still shows its view.
 *
 * It is no page's. A request a page in a browser makes from another site is turned away
 * (the SDK's `originValidationResponse`), nothing it answers lets a page read it (no
 * CORS headers), and a GET, which asks for a stream of what a server says unasked, is
 * offered none, as on this computer (`http.ts`). Behind CloudFront it answers only what
 * CloudFront passes on: a request without the header CloudFront adds to each
 * (`fromCloudFront`) is refused, so the function's own address leads nowhere.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  createMcpHandler,
  isLegacyRequest,
  localhostAllowedOrigins,
  type McpServer,
  originValidationResponse,
  WebStandardStreamableHTTPServerTransport,
} from "@modelcontextprotocol/server";
import { MOST_SESSIONS, notAllowed, sessionGone, turnedAwayNote } from "./http";
import { asRecord } from "./iiif";
import { MOST_NAME, MOST_VERSION, printable } from "./record";
import {
  APPS_CAPABILITIES,
  type CloverServerOptions,
  createCloverServer,
  showsApps,
} from "./server";

/** Where it answers: one path, the same for everyone, with nothing secret in it. */
export const HOSTED_PATH = "/mcp";

/** The header CloudFront adds to each request it passes on, its value known to no one else. */
export const FROM_CLOUDFRONT = "x-clover-from-cloudfront";

/** The random part of a session's id, in random bytes: 128 bits, as the SDK's own ids are. */
const SESSION_BYTES = 16;

/**
 * A session's id as this service gives one: what its client shows, the name and version
 * it gave itself, then the random part. An id of 4.15.3 and before has no name in it,
 * and is still read.
 */
const SESSION_ID = /^(apps|plain)(?:\.([\w-]{1,132}))?\.([\w-]{22})$/;

export interface HostedOptions extends CloverServerOptions {
  /**
   * The value of the header CloudFront adds: a request without it is refused. Left out,
   * where nothing stands in front of the service, every request is answered.
   */
  fromCloudFront?: string;
  /**
   * A fault of the service's own, which its answer cannot carry, and a request turned
   * away that would otherwise leave no trace (a page, for its `Origin`, or CloudFront's
   * header with another value): to be heard of.
   */
  onerror?: (error: Error) => void;
}

export interface Hosted {
  /** Answers a request. */
  fetch: (request: Request) => Promise<Response>;
  /** Lets go of what is still being answered. */
  close: () => Promise<void>;
}

/**
 * A session's id, as a client is given it as it connects: whether it said it shows MCP
 * Apps, the name and version it gave itself (`clientInfo`), so each call in the session
 * is recorded with them (`record.ts`), then the random part, so no two are alike. A
 * client's own words, which it is given back, and nothing of the person using it.
 */
export const sessionIdFor = (apps: boolean, clientInfo?: unknown): string => {
  const info = asRecord(clientInfo);
  const name = printable(info?.name, MOST_NAME);
  const version = printable(info?.version, MOST_VERSION) ?? "";
  const named = name
    ? `.${Buffer.from(`${name}\n${version}`).toString("base64url")}`
    : "";
  return `${apps ? "apps" : "plain"}${named}.${randomBytes(SESSION_BYTES).toString("base64url")}`;
};

/**
 * What a session's id says its client said of itself, as a server is told it
 * (`createCloverServer`'s `client`), or `null` for an id this service never gives.
 */
export const clientOfSession = (id: string): object | null => {
  const read = SESSION_ID.exec(id);
  if (!read) return null;
  return read[1] === "apps" ? APPS_CAPABILITIES : {};
};

/**
 * And the name and version it gave itself, where its id carries them, as a server is
 * told them (`createCloverServer`'s `clientInfo`).
 */
export const clientInfoOfSession = (
  id: string,
): { name: string; version?: string } | undefined => {
  const named = SESSION_ID.exec(id)?.[2];
  if (!named) return undefined;
  const [name, version] = Buffer.from(named, "base64url")
    .toString("utf8")
    .split("\n");
  const kept = printable(name, MOST_NAME);
  const of = printable(version, MOST_VERSION);
  return kept ? { name: kept, ...(of && { version: of }) } : undefined;
};

/** A text as its digest, so two are compared in a time that says nothing of either. */
const digest = (text: string): Uint8Array =>
  new Uint8Array(createHash("sha256").update(text).digest());

/** The answer to a request CloudFront did not pass on. */
const notFromCloudFront = (): Response =>
  Response.json(
    {
      jsonrpc: "2.0",
      error: { code: -32000, message: "Forbidden." },
      id: null,
    },
    { status: 403 },
  );

/** The answer where the service failed, in the words the SDK's handler uses. */
const internalError = (): Response =>
  Response.json(
    {
      jsonrpc: "2.0",
      error: { code: -32603, message: "Internal server error" },
      id: null,
    },
    { status: 500 },
  );

/** What the SDK reports of a request as it answers it, and whether it has answered. */
interface Reports {
  errors: Error[];
  answered: boolean;
}

/** Answers MCP at one address, for everyone, keeping nothing between requests. */
export const createHostedHandler = ({
  fromCloudFront,
  onerror,
  ...options
}: HostedOptions = {}): Hosted => {
  if (fromCloudFront === "")
    throw new Error("The header CloudFront adds needs a value.");
  const expected = fromCloudFront === undefined ? null : digest(fromCloudFront);
  const make = (
    told: Pick<CloverServerOptions, "client" | "clientInfo" | "revision"> = {},
  ): McpServer => createCloverServer({ ...options, hosted: true, ...told });

  /*
   * What the SDK reports is kept with the request it reports of, and said only where
   * the answer is the service's own fault: a client's mistake (a body that is not JSON,
   * a header missing) is answered, and is the client's to hear. What it reports once a
   * request has its answer is said as it comes.
   */
  const reports = new AsyncLocalStorage<Reports>();
  const report = (error: Error): void => {
    const kept = reports.getStore();
    if (kept && !kept.answered) kept.errors.push(error);
    else onerror?.(error);
  };

  /**
   * The pages requests were turned away for, each said once, as on this computer
   * (`http.ts`): a host that sends an `Origin` from its own server would otherwise fail
   * to connect with no trace, as CloudFront answers the refusal with the docs' page for
   * an address they do not have.
   */
  const toldOf = new Set<string>();

  // The 2026-07-28 revision: a server for each request, as the SDK's handler makes one.
  const modern = createMcpHandler(() => make(), {
    legacy: "reject",
    onerror: report,
  });

  /**
   * The revisions before it: a server for each request, told what its session's id says,
   * and the revision its client speaks, which it sends with each request after the first.
   */
  const legacy = async (request: Request): Promise<Response> => {
    const id = request.headers.get("mcp-session-id");
    const client = id === null ? undefined : clientOfSession(id);
    if (client === null) return sessionGone();
    const server = make({
      client,
      clientInfo: id === null ? undefined : clientInfoOfSession(id),
      revision: request.headers.get("mcp-protocol-version") ?? undefined,
    });
    server.server.onerror = report;
    // A transport that keeps no session: the id is this service's, read above.
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      // Each answer whole, as JSON, as on this computer: it is ready once this resolves.
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(request);
      // A fresh server knows its client only from an `initialize`, which this was.
      if (!response.ok || server.server.getClientVersion() === undefined)
        return response;
      const headers = new Headers(response.headers);
      headers.set(
        "mcp-session-id",
        sessionIdFor(
          showsApps(server.server.getClientCapabilities()),
          server.server.getClientVersion(),
        ),
      );
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } finally {
      await server.close();
    }
  };

  const answer = async (request: Request): Promise<Response> => {
    if (expected) {
      const given = request.headers.get(FROM_CLOUDFRONT);
      if (given === null) return notFromCloudFront();
      if (!timingSafeEqual(digest(given), expected)) {
        /*
         * The header with another value: CloudFront's and the service's differ, as where
         * one was changed and the other not yet, and every request is refused until they
         * agree, so it is heard of. A request with no such header is no one's mistake.
         */
        onerror?.(
          new Error(
            `A request came with ${FROM_CLOUDFRONT}, but not the value the service was given.`,
          ),
        );
        return notFromCloudFront();
      }
    }
    if (new URL(request.url).pathname !== HOSTED_PATH)
      return new Response(null, { status: 404 });
    const refused = originValidationResponse(
      request,
      localhostAllowedOrigins(),
    );
    if (refused) {
      const origin = request.headers.get("origin") ?? "";
      if (!toldOf.has(origin) && toldOf.size < MOST_SESSIONS) {
        toldOf.add(origin);
        onerror?.(
          new Error(
            turnedAwayNote(
              origin,
              "only a request with no Origin, or from a page on localhost, is let in",
            ),
          ),
        );
      }
      return refused;
    }
    if (request.method !== "POST" && request.method !== "DELETE")
      return notAllowed();
    return (await isLegacyRequest(request))
      ? legacy(request)
      : modern.fetch(request);
  };

  return {
    fetch: (request) => {
      const kept: Reports = { errors: [], answered: false };
      return reports.run(kept, async () => {
        try {
          const response = await answer(request);
          if (response.status >= 500)
            onerror?.(
              new AggregateError(
                kept.errors,
                `Answered ${response.status} to a ${request.method}.`,
              ),
            );
          return response;
        } catch (error) {
          onerror?.(error instanceof Error ? error : new Error(String(error)));
          return internalError();
        } finally {
          kept.answered = true;
        }
      });
    },
    close: () => modern.close(),
  };
};
