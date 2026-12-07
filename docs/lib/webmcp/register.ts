import type { ToolDefinition, ToolName } from "docs/lib/webmcp/tools";

/**
 * Registering the docs' agent tools with WebMCP (AGENTS.md, "Agent tools (WebMCP)"), as
 * the W3C Web Machine Learning Community Group's draft has it (checked 2026-12-06):
 * `document.modelContext`, whose `registerTool(tool, { signal })` keeps a tool until the
 * signal aborts, and returns a promise that rejects for a name taken, or a signal that
 * aborts first. Earlier drafts, and the polyfills written to them, put it on `navigator`
 * and gave back a handle to unregister: both are met. Where neither is, nothing happens.
 */

export interface ModelContextLike {
  registerTool(
    tool: Record<string, unknown>,
    options?: { signal?: AbortSignal },
  ): unknown;
  /**
   * The draft's, and Chrome's from 160: the document's tools are not ready until the
   * promise settles (`ready.ts`, which calls it from the page's head).
   */
  waitForToolsUntil?(settled: Promise<unknown>): void;
}

/** The page's model context, where the browser (or an extension) gives one. */
export function modelContextOf(
  scope: { document?: Document; navigator?: Navigator } = globalThis,
): ModelContextLike | undefined {
  const own = (target: unknown) => {
    const context = (target as { modelContext?: ModelContextLike } | undefined)
      ?.modelContext;
    return typeof context?.registerTool === "function" ? context : undefined;
  };
  return own(scope.document) ?? own(scope.navigator);
}

/** What a tool does, given its input and the signal that cancels it. */
export type Runner = (
  name: ToolName,
  input: unknown,
  signal?: AbortSignal,
) => Promise<unknown>;

/**
 * Every tool, registered until `signal` aborts, or none of them: the tools are one set,
 * each naming the others, so where the context refuses one (a name an extension took
 * already), the rest are taken back, and the page offers its whole set or nothing, as
 * Chrome's best practices for WebMCP advise ("Register tools all at once", 2026-10-30).
 * The page works the same without them. Resolves with whether they are registered.
 */
export function registerTools(
  context: ModelContextLike,
  tools: readonly ToolDefinition[],
  runner: Runner,
  signal: AbortSignal,
): Promise<boolean> {
  // The set's own signal: the page's, or its own once a tool is refused.
  const set = new AbortController();
  const drop = () => set.abort();
  if (signal.aborted) drop();
  else signal.addEventListener("abort", drop, { once: true });
  const register = async (tool: ToolDefinition) => {
    const handle = await context.registerTool(
      {
        ...tool,
        execute: (input: unknown, options?: { signal?: AbortSignal }) =>
          runner(tool.name, input, options?.signal),
      },
      { signal: set.signal },
    );
    // An earlier draft's polyfill gives back a handle to unregister by.
    const unregister = (handle as { unregister?: unknown } | undefined)
      ?.unregister;
    if (typeof unregister !== "function") return;
    const off = () => unregister.call(handle);
    if (set.signal.aborted) off();
    else set.signal.addEventListener("abort", off, { once: true });
  };
  // A turn on, so a page that goes at once (an effect run twice) registers nothing.
  return Promise.resolve().then(async () => {
    if (set.signal.aborted) return false;
    const registered = await Promise.allSettled(tools.map(register));
    const all =
      !set.signal.aborted &&
      registered.every((each) => each.status === "fulfilled");
    if (!all) drop();
    return all;
  });
}
