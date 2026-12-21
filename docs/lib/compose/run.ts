import { exportLayout } from "docs/lib/compose/export";
import { readResource } from "docs/lib/compose/read-resource";
import { suggest } from "docs/lib/compose/suggest";
import { compose } from "docs/lib/compose/write";

/**
 * The agent tools the engine answers by itself, with no page to draw on (AGENTS.md,
 * "Agent tools (WebMCP)"): the parts for needs or for a resource, a layout checked and
 * written as code, and the same layout written as files to save, download or commit
 * (Mat, 2026-12-21). A docs page runs them through this (`docs/lib/webmcp/run.ts`), and
 * so does Clover for MCP servers (`packages/clover/mcp/src/server.ts`), which offers them
 * to an agent with no browser: one piece of code, so the two answer alike. A preview is
 * drawn on a page, so the page keeps it.
 */
export const ENGINE_TOOLS = [
  "clover_suggest_layout",
  "clover_compose_layout",
  "clover_export_layout",
] as const;

export type EngineTool = (typeof ENGINE_TOOLS)[number];

export const isEngineTool = (name: string): name is EngineTool =>
  (ENGINE_TOOLS as readonly string[]).includes(name);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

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
 * What a tool that takes a layout was given, the layout read where it is: by itself, as
 * the tool's schema has it, or by its name, `{ layout: { … } }`, as a preview takes one
 * and answers with one (`packages/clover/mcp/src/preview.ts`), so an agent hands on the
 * layout of what is shown as it came. What is given beside it stands before its own.
 */
export function layoutGiven(input: unknown): Record<string, unknown> {
  const given = isRecord(input) ? input : {};
  const { layout, ...beside } = given;
  return isRecord(layout) ? { ...layout, ...beside } : given;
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
  switch (name) {
    case "clover_suggest_layout": {
      const given = isRecord(input) ? input : {};
      if (given.resource === undefined) return suggest(given);
      // An address, a content state, or the resource itself, given whole as JSON.
      const read = await readResource(given.resource, { signal, fetch });
      return read.ok ? suggest(given, read) : read;
    }
    case "clover_compose_layout": {
      const { flavor, ...layout } = layoutGiven(input);
      return compose(layout, flavor === "html" ? "html" : "react");
    }
    case "clover_export_layout":
      return exportLayout(layoutGiven(input));
  }
}
