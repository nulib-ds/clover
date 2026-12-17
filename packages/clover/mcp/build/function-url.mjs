/*
 * An AWS Lambda function URL, as far as Clover's service needs one (`src/lambda.ts`):
 * the event it hands the function for a request, and how it reads what the function
 * streams back, which the deploy reads too as it checks a release (`deploy.mjs`). And
 * Lambda's Node.js runtime as such a function sees it, standing in for the tests and
 * for the function served on this computer (`serveFunctionUrl`), as the server's end to
 * end tests use it.
 *
 * A function that streams writes its status and headers as JSON, then eight zero
 * bytes, then its body: the runtime's `HttpResponseStream.from` writes the first two
 * ahead of the function's first write (aws-lambda-nodejs-runtime-interface-client,
 * `HttpResponseStream.js`), and the function URL answers with them. Invoked directly,
 * as the deploy invokes a version, the function's answer is those bytes as written.
 */
import { createServer } from "node:http";
import { Writable } from "node:stream";

/** Between the status and headers a function writes and its body. */
export const DELIMITER = Buffer.alloc(8);

/** The header CloudFront adds to each request it passes on (`src/hosted.ts`). */
export const FROM_CLOUDFRONT = "x-clover-from-cloudfront";

/**
 * A request as a function URL hands it over, an event of its version 2.0: the
 * request's method, path, query and headers, and its body as text.
 */
export const functionUrlEvent = ({
  method = "POST",
  path = "/mcp",
  query = "",
  headers = {},
  body,
  domain = "function.lambda-url.us-east-1.on.aws",
}) => ({
  version: "2.0",
  routeKey: "$default",
  rawPath: path,
  rawQueryString: query,
  headers: Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]),
  ),
  requestContext: {
    domainName: domain,
    http: { method, path, protocol: "HTTP/1.1", sourceIp: "127.0.0.1" },
    routeKey: "$default",
    stage: "$default",
  },
  ...(body !== undefined && { body, isBase64Encoded: false }),
});

/**
 * What a function streamed, as its function URL reads it: the status and headers it
 * wrote first, then its body.
 */
export const readStreamed = (bytes) => {
  const at = bytes.indexOf(DELIMITER);
  if (at < 0)
    throw new Error(
      "The function wrote no status and headers ahead of its answer.",
    );
  const { statusCode, headers = {} } = JSON.parse(
    bytes.subarray(0, at).toString("utf8"),
  );
  return { status: statusCode, headers, body: bytes.subarray(at + 8) };
};

/**
 * The stream the runtime hands a function's handler: what is written to it kept, the
 * status and headers ahead of the first write, as the runtime's own does.
 */
class ResponseStream extends Writable {
  bytes = [];
  beforeFirstWrite = null;
  wrote = false;

  write(chunk, encoding, callback) {
    if (!this.wrote) {
      this.wrote = true;
      this.beforeFirstWrite?.((each) => this.bytes.push(Buffer.from(each)));
    }
    return super.write(chunk, encoding, callback);
  }

  _write(chunk, encoding, done) {
    this.bytes.push(Buffer.from(chunk, encoding));
    done();
  }
}

/** Lambda's runtime, `awslambda`, as a function that streams sees it. */
export const standInRuntime = () => ({
  streamifyResponse: (handler) => handler,
  HttpResponseStream: {
    from: (stream, prelude) => {
      stream.beforeFirstWrite = (write) => {
        write(JSON.stringify(prelude));
        write(DELIMITER);
      };
      return stream;
    },
  },
});

/** A handler invoked with an event, as the stand-in runtime invokes it: what it wrote. */
export const invoke = async (handler, event) => {
  const stream = new ResponseStream();
  await handler(event, stream, {});
  return Buffer.concat(stream.bytes);
};

/**
 * A function served on this computer, as its function URL and CloudFront in front of it
 * would serve it: each request handed over as an event, with CloudFront's header, and
 * answered with what the function wrote. Returns its address.
 */
export const serveFunctionUrl = async ({ handler, port = 0, secret }) => {
  const server = createServer(async (request, response) => {
    try {
      const parts = [];
      for await (const part of request) parts.push(part);
      const { pathname, search } = new URL(request.url ?? "/", "http://host");
      const headers = { ...request.headers };
      delete headers.host;
      if (secret) headers[FROM_CLOUDFRONT] = secret;
      const answer = readStreamed(
        await invoke(
          handler,
          functionUrlEvent({
            method: request.method,
            path: pathname,
            query: search.slice(1),
            headers: Object.fromEntries(
              Object.entries(headers).map(([name, value]) => [
                name,
                [value].flat().join(", "),
              ]),
            ),
            body: parts.length ? Buffer.concat(parts).toString("utf8") : undefined,
          }),
        ),
      );
      response.writeHead(answer.status, answer.headers);
      response.end(answer.body);
    } catch (error) {
      console.error(error);
      response.writeHead(502).end();
    }
  });
  await new Promise((listening) => server.listen(port, "127.0.0.1", listening));
  return {
    url: `http://127.0.0.1:${server.address().port}/mcp`,
    close: () =>
      new Promise((closed) => {
        server.closeAllConnections();
        server.close(closed);
      }),
  };
};
