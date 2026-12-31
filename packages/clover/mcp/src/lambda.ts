/*
 * The service (`hosted.ts`) as an AWS Lambda function, behind a function URL that
 * streams its answers (`RESPONSE_STREAM`), which CloudFront passes `/mcp` on to. An
 * answer streams as it is written: Lambda holds an answer handed to it whole to 6 MB,
 * and what the viewer app reads through the server comes to more (a file of 16 MiB, as
 * base64 in JSON).
 *
 * Lambda's Node.js runtime gives a function that streams its global `awslambda`:
 * `streamifyResponse` hands the handler the stream its answer is written to, and
 * `HttpResponseStream.from` writes ahead of the body the status and headers the
 * function URL answers with. An answer with no body, as the 202 a notification is
 * answered with, is given one byte (`answerInto`), or the function URL may leave it open
 * and CloudFront wait out its minute for the rest. The function's
 * environment gives the value of the header CloudFront adds (`CLOVER_FROM_CLOUDFRONT`);
 * without one it answers nothing, and says so each time it is asked.
 *
 * Each call it answers is a line of its log (`recorded`, `record.ts`), at INFO, as is
 * each read of the web for the viewer app and each client that connects; its faults are
 * lines at ERROR. Its log keeps both a year (`terraform/mcp.tf`).
 *
 * It is written into `dist/mcp/lambda.mjs` by the build, beside the library it imports,
 * and the deploy runs those two files as npm has them, with PDF.js's beside them
 * (`build/deploy.mjs`, `viewer-files.ts`).
 */
import { Readable, type Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { inspect } from "node:util";
import {
  createHostedHandler,
  FROM_CLOUDFRONT,
  type Hosted,
  type HostedOptions,
} from "./hosted";
import type { Recorder } from "./record";

/** A request as a function URL hands it to the function: its event, version 2.0. */
export interface FunctionUrlEvent {
  rawPath: string;
  rawQueryString?: string;
  cookies?: string[];
  headers?: Record<string, string | undefined>;
  requestContext: { domainName: string; http: { method: string } };
  body?: string;
  isBase64Encoded?: boolean;
}

/** What a function URL answers with, ahead of the body: its status and headers. */
export interface Prelude {
  statusCode: number;
  headers: Record<string, string>;
}

/** What Lambda's runtime says of an invocation, as much of it as the function reads. */
export interface Invocation {
  /** How long the invocation has left, in milliseconds, before Lambda stops it. */
  getRemainingTimeInMillis?: () => number;
}

/** Lambda's runtime, as much of it as a function that streams uses. */
export interface Runtime {
  streamifyResponse: (
    handler: (
      event: FunctionUrlEvent,
      stream: Writable,
      invocation?: Invocation,
    ) => Promise<void>,
  ) => unknown;
  HttpResponseStream: {
    from: (stream: Writable, prelude: Prelude) => Writable;
  };
}

/** The environment's name for the value of the header CloudFront adds. */
export const SECRET_VARIABLE = "CLOVER_FROM_CLOUDFRONT";

/**
 * How long before Lambda would stop an invocation its request is let go of, in
 * milliseconds: what is still being answered then ends (a stream is closed), so the
 * function answers and returns rather than being stopped mid-answer.
 */
export const LETS_GO_BEFORE = 5_000;

/**
 * What lets go of an invocation's request before Lambda would stop it, where the
 * runtime says how long it has left.
 */
export const deadlineOf = (
  invocation: Invocation | undefined,
): AbortSignal | undefined => {
  const left = invocation?.getRemainingTimeInMillis?.();
  return left !== undefined && left > LETS_GO_BEFORE
    ? AbortSignal.timeout(left - LETS_GO_BEFORE)
    : undefined;
};

/**
 * The request a function URL hands over, as the web's `Request`, let go of as `signal`
 * says. A header the web's `Headers` cannot hold (a character past 255) is left out, as
 * the guard leaves one out of an answer (`guard.ts`): none is needed to answer, and the
 * request is answered rather than failing before it is read.
 */
export const requestOf = (
  event: FunctionUrlEvent,
  signal?: AbortSignal,
): Request => {
  const { domainName, http } = event.requestContext;
  const headers = new Headers();
  const put = (name: string, value: string): void => {
    try {
      headers.set(name, value);
    } catch {
      // Left out, as above.
    }
  };
  for (const [name, value] of Object.entries(event.headers ?? {}))
    if (value !== undefined) put(name, value);
  if (event.cookies?.length) put("cookie", event.cookies.join("; "));
  const query = event.rawQueryString ? `?${event.rawQueryString}` : "";
  const hasBody =
    event.body !== undefined && http.method !== "GET" && http.method !== "HEAD";
  return new Request(`https://${domainName}${event.rawPath}${query}`, {
    method: http.method,
    headers,
    ...(signal && { signal }),
    ...(hasBody && {
      body: event.isBase64Encoded
        ? new Uint8Array(Buffer.from(event.body!, "base64"))
        : event.body,
    }),
  });
};

/**
 * The statuses an answer never has a body for (RFC 9110, 8.6): a function URL ends them
 * by itself.
 */
const NEVER_A_BODY = new Set([204, 304]);

/** The body an answer with none is given (`answerInto`): a line's end. */
const ONE_BYTE = "\n";

/**
 * An answer, written to the stream the runtime gave: its status and headers, which the
 * runtime writes ahead of the first write (and an answer with no body makes one), then
 * its body as it comes, so a large one starts at once.
 *
 * An answer with no body, as the 202 a notification is answered with, is given one
 * byte, a line's end, typed as text where it says no type, and is ended at once. A
 * function URL sends what a function streams in chunks, and for an answer with none it
 * may never send the chunk that ends it (aws/aws-lambda-nodejs-runtime-interface-client#95,
 * awslabs/aws-lambda-web-adapter#499): the function had long since ended it, but
 * CloudFront waited a minute for the rest (`origin_read_timeout`), then broke the
 * answer off. Saying its length was 0 did not help (4.15.2, 2026-12-17): the function
 * URL renames the header (`x-amzn-remapped-content-length`) and sends the answer in
 * chunks all the same. MCP answers a notification with a 202 and no body, and a client
 * sets aside what one holds; the SDK's own client reads it to its end first, and so had
 * waited out the minute as it connected.
 */
export const answerInto = async (
  response: Response,
  stream: Writable,
  runtime: Runtime,
): Promise<void> => {
  const headers = Object.fromEntries(response.headers);
  const oneByte = !response.body && !NEVER_A_BODY.has(response.status);
  if (oneByte) headers["content-type"] ??= "text/plain; charset=utf-8";
  const answer = runtime.HttpResponseStream.from(stream, {
    statusCode: response.status,
    headers,
  });
  answer.write("");
  if (!response.body) {
    if (oneByte) answer.write(ONE_BYTE);
    answer.end();
    return;
  }
  await pipeline(
    Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
    answer,
  );
};

/** A fault, said as one line of the function's log, at its level, ERROR. */
export const logged = (error: unknown): void =>
  console.error(inspect(error, { depth: 4, breakLength: Infinity }));

/**
 * A call, a read of the web for the viewer app, or a client connecting, said as one line
 * of the function's log (`record.ts`), at INFO. The log is JSON, and a line given one
 * object keeps it whole, as the line's `message`, so its queries name each field
 * (`message.tool`).
 */
export const recorded: Recorder = (line) => console.info(line);

/** The answer while the function has no value for CloudFront's header. */
const unready = (): Response =>
  Response.json(
    {
      jsonrpc: "2.0",
      error: { code: -32000, message: "Service unavailable." },
      id: null,
    },
    { status: 503 },
  );

/**
 * The function's handler: each request the function URL hands over answered by the
 * service, a line for each call to the log and its faults too, and let go of before
 * Lambda would stop it (`deadlineOf`). With no value for CloudFront's header, every
 * request is answered as unavailable, and logged.
 */
export const handlerFor = (
  runtime: Runtime,
  secret: string | undefined,
  options: Omit<HostedOptions, "fromCloudFront" | "onerror"> = {},
): unknown => {
  const hosted: Hosted | null = secret
    ? createHostedHandler({
        record: recorded,
        ...options,
        fromCloudFront: secret,
        onerror: logged,
      })
    : null;
  return runtime.streamifyResponse(async (event, stream, invocation) => {
    let response: Response;
    if (!hosted) {
      logged(
        new Error(
          `The function has no ${SECRET_VARIABLE}, the value of CloudFront's ${FROM_CLOUDFRONT} header: it answers nothing until it has one.`,
        ),
      );
      response = unready();
    } else {
      try {
        response = await hosted.fetch(requestOf(event, deadlineOf(invocation)));
      } catch (error) {
        logged(error);
        response = Response.json(
          {
            jsonrpc: "2.0",
            error: { code: -32603, message: "Internal server error" },
            id: null,
          },
          { status: 500 },
        );
      }
    }
    try {
      await answerInto(response, stream, runtime);
    } catch (error) {
      logged(error);
    }
  });
};

const runtime = (globalThis as { awslambda?: Runtime }).awslambda;
if (!runtime)
  throw new Error(
    "Clover's function runs in AWS Lambda's Node.js runtime, which gives it `awslambda`.",
  );

/** What Lambda calls: `lambda.handler`, in `lambda.mjs`. */
export const handler = handlerFor(runtime, process.env[SECRET_VARIABLE]);
