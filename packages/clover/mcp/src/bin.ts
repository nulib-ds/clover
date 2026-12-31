/*
 * The ready server: Clover's agent tools over stdio, as a coding agent starts it
 * (`npx -y @nulib/clover@latest mcp`; `server.ts`), or over HTTP on this computer, for a host on
 * the web that reaches it through a tunnel (`--http <port>`; `http.ts`). The build writes
 * it as `dist/mcp/bin.mjs`, `@nulib/clover`'s `bin`, `clover`, with everything it needs
 * inside, the MCP SDK too, so it runs wherever Node does, on the SDK it was built and
 * tested with. Standard output is the protocol's: what is said to a person goes to
 * standard error.
 */
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { HTTP_FLAG, readCommand, type Started, USAGE } from "./cli";
import { serveHttp, servingNote } from "./http";
import { CLOVER_VERSION, createCloverServer, SERVER_NAME } from "./server";
import { MOST_OVER_STDIO } from "./web";

let started: Started | undefined;
try {
  started = readCommand(process.argv.slice(2));
} catch (error) {
  console.error(`${(error as Error).message}\n\n${USAGE}`);
  process.exitCode = 2;
}

const onerror = (error: Error) =>
  console.error(`${SERVER_NAME}: ${error.message}`);

if (started?.run === "help") {
  console.log(USAGE);
} else if (started?.run === "version") {
  console.log(`@nulib/clover ${CLOVER_VERSION}`);
} else if (started?.http !== undefined) {
  const { allow, http: port } = started;
  try {
    const { url } = await serveHttp({
      port,
      allow,
      say: (line) => console.error(line),
      onerror,
    });
    console.error(servingNote(url));
  } catch (error) {
    console.error(
      (error as NodeJS.ErrnoException).code === "EADDRINUSE"
        ? `${SERVER_NAME}: port ${port} is in use. Give ${HTTP_FLAG} another, or 0 for any port that is free.`
        : `${SERVER_NAME}: ${(error as Error).message}`,
    );
    process.exitCode = 1;
  }
} else if (started) {
  const { allow } = started;
  /*
   * Each answer waits here for those before it to be written, listening for its turn. Each
   * view in a conversation asks for six at once, so more wait than the ten that Node says,
   * on standard error, may be a leak.
   */
  process.stdout.setMaxListeners(100);
  serveStdio(() => createCloverServer({ allow, holds: MOST_OVER_STDIO }), {
    onerror,
  });
  // Started by hand, it would wait in silence for an agent that is not there.
  if (process.stdin.isTTY)
    console.error(
      `${SERVER_NAME} is an MCP server: an agent starts it, and speaks to it here. --help says how to add it to one.`,
    );
}
