/*
 * What the MCP server SDK takes from the runtime it is on (`@modelcontextprotocol/server/
 * _shims`), for the ready server's builds alone, the command's and the function's
 * (`buildServer`, `build.mjs`). On Node the SDK's own gives it Node's `process` and, as
 * its default JSON Schema validator, Ajv, which is 290 kB of a file the command would
 * otherwise carry and never run: the server gives the SDK a validator of its own
 * wherever one is taken (`UNCHECKED`, `src/server.ts`), so the default is never made.
 * This one refuses to be, so that code which comes to need a validator fails as the
 * server starts, in the build's test, and never checks nothing in silence.
 */
// Node's own, passed on: the function's build uses none of the SDK's `process`, and an
// import of it there would be one its build warns was never used.
export { default as process } from "node:process";

export class DefaultJsonSchemaValidator {
  constructor() {
    throw new Error(
      "clover-mcp is built without the MCP SDK's default JSON Schema validator: give the SDK one (src/server.ts).",
    );
  }
}
