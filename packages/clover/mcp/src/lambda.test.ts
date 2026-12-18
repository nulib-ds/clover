import type { Writable } from "node:stream";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  functionUrlEvent,
  invoke,
  readStreamed,
  standInRuntime,
} from "../build/function-url.mjs";
import { FROM_CLOUDFRONT } from "./hosted";
import type { FunctionUrlEvent, Runtime } from "./lambda";
import { APPS_CAPABILITIES, CLOVER_VERSION } from "./server";

const SECRET = "known-to-cloudfront-alone";

type Handler = (event: FunctionUrlEvent, stream: unknown) => Promise<void>;

/** The module as Lambda loads it: its runtime given, and CloudFront's header in its environment. */
let lambda: typeof import("./lambda");

beforeAll(async () => {
  (globalThis as { awslambda?: Runtime }).awslambda = standInRuntime();
  vi.stubEnv("CLOVER_FROM_CLOUDFRONT", SECRET);
  lambda = await import("./lambda");
  vi.unstubAllEnvs();
});

/** The function's lines at INFO, each call's (`record.ts`), kept out of the tests' output. */
let lines: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  lines = vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

/** A JSON-RPC message as CloudFront passes it on, its header with it unless left out. */
const eventOf = (
  message: object,
  { secret = SECRET, headers = {} }: { secret?: string; headers?: object } = {},
): FunctionUrlEvent =>
  functionUrlEvent({
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(secret && { [FROM_CLOUDFRONT]: secret }),
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", ...message }),
  });

const INITIALIZE = {
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: APPS_CAPABILITIES,
    clientInfo: { name: "deploy-check", version: "1.0.0" },
  },
};

/** What the function answers an event with, as its function URL reads it. */
const answered = async (handler: unknown, event: FunctionUrlEvent) => {
  const { status, headers, body } = readStreamed(
    await invoke(handler as Handler, event),
  );
  return { status, headers, text: body.toString("utf8") };
};

describe("Clover's MCP server as a Lambda function", () => {
  it("takes a request as its function URL hands it over", async () => {
    const request = lambda.requestOf({
      ...functionUrlEvent({
        path: "/mcp",
        query: "a=1&b=2",
        headers: { "Content-Type": "application/json", origin: "x" },
        body: Buffer.from('{"jsonrpc":"2.0"}').toString("base64"),
        domain: "abc.lambda-url.us-east-1.on.aws",
      }),
      isBase64Encoded: true,
      cookies: ["a=1", "b=2"],
    });
    expect(request.method).toBe("POST");
    expect(request.url).toBe(
      "https://abc.lambda-url.us-east-1.on.aws/mcp?a=1&b=2",
    );
    expect(request.headers.get("content-type")).toBe("application/json");
    expect(request.headers.get("cookie")).toBe("a=1; b=2");
    expect(await request.text()).toBe('{"jsonrpc":"2.0"}');

    const got = lambda.requestOf(
      functionUrlEvent({ method: "GET", body: "ignored" }),
    );
    expect(got.body).toBeNull();
  });

  it("leaves out a header the web's Headers cannot hold, and answers the request", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const past255 = { "x-said": "checked \u2713", "x-name": "Zo\u00eb" };
    const request = lambda.requestOf(
      functionUrlEvent({
        headers: { "content-type": "application/json", ...past255 },
      }),
    );
    expect(request.headers.get("content-type")).toBe("application/json");
    expect(request.headers.has("x-said")).toBe(false);
    // A character up to 255 is one a header holds.
    expect(request.headers.get("x-name")).toBe("Zo\u00eb");

    const opened = await answered(
      lambda.handler,
      eventOf(INITIALIZE, { headers: past255 }),
    );
    expect(opened.status).toBe(200);
    expect(said).not.toHaveBeenCalled();
  });

  it("lets go of a request before Lambda would stop the function", async () => {
    const { deadlineOf, LETS_GO_BEFORE } = lambda;
    // Where the runtime says how long is left, and that is more than the margin.
    expect(deadlineOf(undefined)).toBeUndefined();
    expect(deadlineOf({})).toBeUndefined();
    expect(
      deadlineOf({ getRemainingTimeInMillis: () => LETS_GO_BEFORE }),
    ).toBeUndefined();
    const deadline = deadlineOf({
      getRemainingTimeInMillis: () => LETS_GO_BEFORE + 20,
    })!;
    expect(deadline.aborted).toBe(false);
    await new Promise((passed) =>
      deadline.addEventListener("abort", passed, { once: true }),
    );

    // The request follows the signal it is given.
    const controller = new AbortController();
    const request = lambda.requestOf(
      functionUrlEvent({ body: "{}" }),
      controller.signal,
    );
    expect(request.signal.aborted).toBe(false);
    controller.abort();
    expect(request.signal.aborted).toBe(true);
  });

  it("answers what CloudFront passes on, its status and headers ahead of its body", async () => {
    const opened = await answered(lambda.handler, eventOf(INITIALIZE));
    expect(opened.status).toBe(200);
    expect(opened.headers["content-type"]).toBe("application/json");
    expect(opened.headers["mcp-session-id"]).toMatch(
      /^apps\.[\w-]+\.[\w-]{22}$/,
    );
    expect(JSON.parse(opened.text).result.serverInfo).toMatchObject({
      name: "clover-mcp",
      version: CLOVER_VERSION,
    });

    const listed = await answered(
      lambda.handler,
      eventOf(
        { id: 2, method: "tools/list" },
        {
          headers: {
            "mcp-session-id": opened.headers["mcp-session-id"],
            "mcp-protocol-version": "2025-06-18",
          },
        },
      ),
    );
    expect(listed.status).toBe(200);
    expect(
      JSON.parse(listed.text).result.tools.map(({ name }) => name),
    ).toEqual(
      expect.arrayContaining([
        "clover_suggest_layout",
        "clover_compose_layout",
        "clover_preview_layout",
        "clover_read_web",
      ]),
    );
  });

  it("refuses what reaches its address without CloudFront, and logs a wrong value", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const secret of ["", "a guess"]) {
      const refused = await answered(
        lambda.handler,
        eventOf(INITIALIZE, { secret }),
      );
      expect(refused.status, secret).toBe(403);
    }
    // No header is no one's mistake; another value is CloudFront's and the service's
    // disagreeing, logged as a fault so it is heard of.
    expect(said).toHaveBeenCalledTimes(1);
    expect(String(said.mock.calls[0][0])).toContain(
      "not the value the service was given",
    );
    said.mockRestore();
  });

  it("answers nothing without CloudFront's header to check, and says so", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = lambda.handlerFor(standInRuntime(), undefined);
    const unready = await answered(handler, eventOf(INITIALIZE));
    expect(unready.status).toBe(503);
    expect(said).toHaveBeenCalledTimes(1);
    expect(String(said.mock.calls[0][0])).toContain("CLOVER_FROM_CLOUDFRONT");
  });

  it("streams an answer as it comes, and writes its status for one with no body", async () => {
    const runtime = standInRuntime();
    const part = new Uint8Array(1024 * 1024).fill(97);
    let given = 0;
    /** The stream the function writes to, and what it held as the last part was asked for. */
    let written: { bytes: Uint8Array[] } | undefined;
    let beforeLast: Buffer | undefined;
    const large = new ReadableStream<Uint8Array>({
      pull: (controller) => {
        if (given === 7) return controller.close();
        if (given === 6) beforeLast = Buffer.concat(written?.bytes ?? []);
        given += 1;
        controller.enqueue(part);
      },
    });
    const streamed = readStreamed(
      await invoke(async (_event: FunctionUrlEvent, stream) => {
        written = stream as { bytes: Uint8Array[] };
        await lambda.answerInto(
          new Response(large, { headers: { "content-type": "text/plain" } }),
          stream as never,
          runtime as Runtime,
        );
      }, functionUrlEvent({})),
    );
    expect(streamed.status).toBe(200);
    expect(streamed.headers["content-type"]).toBe("text/plain");
    expect(streamed.body.length).toBe(7 * part.length);
    // Its status and headers, and its first part, went out before its last part came.
    const early = readStreamed(beforeLast ?? Buffer.alloc(0));
    expect(early.status).toBe(200);
    expect(early.headers["content-type"]).toBe("text/plain");
    expect(early.body.length).toBeGreaterThanOrEqual(part.length);

    const accepted = readStreamed(
      await invoke(async (_event: FunctionUrlEvent, stream) => {
        await lambda.answerInto(
          new Response(null, { status: 202 }),
          stream as never,
          runtime as Runtime,
        );
      }, functionUrlEvent({})),
    );
    expect(accepted.status).toBe(202);
    expect(accepted.body.toString("utf8")).toBe("\n");
  });

  it("ends an answer with no body at once, giving it one byte", async () => {
    const opened = await answered(lambda.handler, eventOf(INITIALIZE));
    // One with a body streams as it comes, its length unsaid.
    expect(opened.headers).not.toHaveProperty("content-length");

    // A notification, as a client sends one once it has connected, is answered 202 with
    // no body. Sent in chunks with none, a function URL may never end it, and CloudFront
    // waited a minute for the rest; a length said for it, the function URL renames. So
    // it is given a line's end, which a client sets aside (`answerInto`).
    let given: Writable | undefined;
    const accepted = readStreamed(
      await invoke(
        async (event: FunctionUrlEvent, stream: Writable) => {
          given = stream;
          await (lambda.handler as Handler)(event, stream);
        },
        eventOf(
          { method: "notifications/initialized" },
          {
            headers: {
              "mcp-session-id": opened.headers["mcp-session-id"],
              "mcp-protocol-version": "2025-06-18",
            },
          },
        ),
      ),
    );
    expect(accepted.status).toBe(202);
    expect(accepted.headers["content-type"]).toBe("text/plain; charset=utf-8");
    expect(accepted.headers).not.toHaveProperty("content-length");
    expect(accepted.body.toString("utf8")).toBe("\n");
    expect(given?.writableEnded).toBe(true);

    // A status that never has a body is given none (RFC 9110).
    const none = readStreamed(
      await invoke(async (_event: FunctionUrlEvent, stream: Writable) => {
        await lambda.answerInto(
          new Response(null, { status: 204 }),
          stream,
          standInRuntime() as Runtime,
        );
      }, functionUrlEvent({})),
    );
    expect(none.status).toBe(204);
    expect(none.headers).not.toHaveProperty("content-type");
    expect(none.body.length).toBe(0);
  });

  it("logs each call as one line at INFO, its fields whole, as its log's queries read them", async () => {
    const opened = await answered(lambda.handler, eventOf(INITIALIZE));
    const session = {
      "mcp-session-id": opened.headers["mcp-session-id"],
      "mcp-protocol-version": "2025-06-18",
    };
    await answered(
      lambda.handler,
      eventOf({ method: "notifications/initialized" }, { headers: session }),
    );
    await answered(
      lambda.handler,
      eventOf(
        {
          id: 2,
          method: "tools/call",
          params: {
            name: "clover_suggest_layout",
            arguments: { needs: ["3d", "captions"] },
          },
        },
        { headers: session },
      ),
    );
    // One argument, an object, which Lambda's JSON log keeps as the line's `message`.
    expect(lines.mock.calls.map((call) => call.length)).toEqual([1, 1]);
    expect(lines.mock.calls.map(([line]) => line)).toEqual([
      {
        event: "connect",
        clover: CLOVER_VERSION,
        client: "deploy-check",
        clientVersion: "1.0.0",
        revision: "2025-06-18",
        apps: true,
      },
      expect.objectContaining({
        event: "call",
        tool: "clover_suggest_layout",
        outcome: "ok",
        client: "deploy-check",
        asked: ["3d", "transcripts"],
      }),
    ]);
  });

  it("logs a fault as one line, with what caused it", () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    lambda.logged(
      new AggregateError(
        [new Error("What the SDK said.")],
        "Answered 500 to a POST.",
      ),
    );
    const [line] = said.mock.calls[0];
    expect(line).toContain("Answered 500 to a POST.");
    expect(line).toContain("What the SDK said.");
  });
});
