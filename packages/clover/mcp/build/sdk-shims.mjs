/*
 * What the MCP server SDK takes from the runtime it is on (`@modelcontextprotocol/server/
 * _shims`), for the command's build alone (`buildBin`, `build.mjs`). On Node the SDK's own
 * gives it Node's `process` and, as its default JSON Schema validator, Ajv, which is
 * 290 kB of a file the command would otherwise carry and never run: the server gives the
 * SDK a validator of its own wherever one is taken (`UNCHECKED`, `src/server.ts`), so the
 * default is never made. This one refuses to be, so that code which comes to need a
 * validator fails as the server starts, in the build's test, and never checks nothing
 * in silence.
 */
import process from "node:process";

export { process };

export class DefaultJsonSchemaValidator {
  constructor() {
    throw new Error(
      "clover-mcp is built without the MCP SDK's default JSON Schema validator: give the SDK one (src/server.ts).",
    );
  }
}
