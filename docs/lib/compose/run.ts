import { readResource } from "docs/lib/compose/read-resource";
import { suggest } from "docs/lib/compose/suggest";
import { compose } from "docs/lib/compose/write";

/**
 * The agent tools the engine answers by itself, with no page to draw on (AGENTS.md,
 * "Agent tools (WebMCP)"): the parts for needs or for a resource, and a layout checked
 * and written as code. A docs page runs them through this (`docs/lib/webmcp/run.ts`), and
 * so does Clover for MCP servers (`packages/clover/mcp/src/server.ts`), which offers them
 * to an agent with no browser: one piece of code, so the two answer alike. A preview is
 * drawn on a page, so the page keeps it.
 */
export const ENGINE_TOOLS = [
  "clover_suggest_layout",
  "clover_compose_layout",
] as const;

export type EngineTool = (typeof ENGINE_TOOLS)[number];

export const isEngineTool = (name: string): name is EngineTool =>
  (ENGINE_TOOLS as readonly string[]).includes(name);

export interface RunOptions {
  /** The caller's cancel, which stops a resource being read. */
  signal?: AbortSignal;
  /**
   * What fetches a resource: a page's own `fetch`, by default. A server gives one that
   * keeps to the addresses it may read.
   */
  fetch?: typeof globalThis.fetch;
}

/**
 * What one of those tools answers: plain data, a failure too (`ok: false`, with what is
 * wrong and how to put it right), never a thrown error but the caller's own cancel.
 */
export async function runTool(
  name: EngineTool,
  input: unknown,
  { signal, fetch }: RunOptions = {},
): Promise<unknown> {
  const given =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  switch (name) {
    case "clover_suggest_layout": {
      if (given.resource === undefined) return suggest(given);
      // An address, a content state, or the resource itself, given whole as JSON.
      const read = await readResource(given.resource, { signal, fetch });
      return read.ok ? suggest(given, read) : read;
    }
    case "clover_compose_layout": {
      const { flavor, ...layout } = given;
      return compose(layout, flavor === "html" ? "html" : "react");
    }
  }
}
