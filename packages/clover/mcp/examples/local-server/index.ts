/*
 * The example server over stdio, as a host starts it (Claude Desktop, MCP Inspector). The
 * build writes it as `dist/mcp/local-server.mjs`; standard output is the protocol's, so
 * anything said to a person goes to standard error.
 */
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createLocalServer, LOCAL_SERVER_NAME } from "./server";

try {
  serveStdio(() => createLocalServer());
  console.error(`${LOCAL_SERVER_NAME} ready`);
} catch (error) {
  console.error(`${LOCAL_SERVER_NAME} failed to start`, error);
  process.exit(1);
}
