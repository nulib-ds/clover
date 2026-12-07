import { describe, expect, it, vi } from "vitest";

import {
  type ModelContextLike,
  modelContextOf,
  registerTools,
} from "./register";
import type { ToolDefinition } from "./tools";

const TOOLS: ToolDefinition[] = [
  {
    name: "clover_suggest_layout",
    title: "Suggest a Clover layout",
    description: "Suggests.",
    inputSchema: { type: "object" },
    annotations: { readOnlyHint: true },
  },
  {
    name: "clover_compose_layout",
    title: "Write a Clover layout's code",
    description: "Writes.",
    inputSchema: { type: "object" },
    annotations: { readOnlyHint: true },
  },
];

/** Microtasks, run out: registration waits on one. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A model context as the draft has it, keeping what it is given until each signal aborts. */
function draftContext() {
  const tools = new Map<string, Record<string, unknown>>();
  const context: ModelContextLike = {
    registerTool: vi.fn(async (tool, options) => {
      const name = tool.name as string;
      if (tools.has(name)) throw new DOMException("taken", "InvalidStateError");
      tools.set(name, tool);
      options?.signal?.addEventListener("abort", () => tools.delete(name));
    }),
  };
  return { context, tools };
}

describe("modelContextOf", () => {
  it("finds the context on the document, else on the navigator, else none", () => {
    const { context } = draftContext();
    expect(
      modelContextOf({
        document: { modelContext: context } as unknown as Document,
      }),
    ).toBe(context);
    expect(
      modelContextOf({
        document: {} as Document,
        navigator: { modelContext: context } as unknown as Navigator,
      }),
    ).toBe(context);
    expect(
      modelContextOf({
        document: { modelContext: {} } as unknown as Document,
      }),
    ).toBeUndefined();
    expect(modelContextOf({})).toBeUndefined();
  });
});

describe("registerTools", () => {
  it("registers each tool until the signal aborts", async () => {
    const { context, tools } = draftContext();
    const controller = new AbortController();
    const registered = registerTools(
      context,
      TOOLS,
      vi.fn(),
      controller.signal,
    );
    await expect(registered).resolves.toBe(true);
    expect([...tools.keys()]).toEqual([
      "clover_suggest_layout",
      "clover_compose_layout",
    ]);
    expect(context.registerTool).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Suggest a Clover layout" }),
      { signal: expect.any(AbortSignal) },
    );
    controller.abort();
    expect(tools.size).toBe(0);
  });

  it("runs a tool only when it is called, with its name, input and signal", async () => {
    const { context, tools } = draftContext();
    const runner = vi.fn(async () => ({ ok: true }));
    registerTools(context, TOOLS, runner, new AbortController().signal);
    await settled();
    expect(runner).not.toHaveBeenCalled();
    const call = new AbortController();
    const execute = tools.get("clover_compose_layout")!.execute as (
      input: unknown,
      options: { signal: AbortSignal },
    ) => Promise<unknown>;
    await expect(
      execute({ parts: [] }, { signal: call.signal }),
    ).resolves.toEqual({ ok: true });
    expect(runner).toHaveBeenCalledWith(
      "clover_compose_layout",
      { parts: [] },
      call.signal,
    );
  });

  it("registers nothing once the page has gone", async () => {
    const { context, tools } = draftContext();
    const controller = new AbortController();
    const registered = registerTools(
      context,
      TOOLS,
      vi.fn(),
      controller.signal,
    );
    controller.abort();
    await expect(registered).resolves.toBe(false);
    expect(context.registerTool).not.toHaveBeenCalled();
    expect(tools.size).toBe(0);
    // Nor for a page already gone.
    await expect(
      registerTools(context, TOOLS, vi.fn(), controller.signal),
    ).resolves.toBe(false);
    expect(context.registerTool).not.toHaveBeenCalled();
  });

  it("registers every tool or none: one refused takes the rest back", async () => {
    const { context, tools } = draftContext();
    // A name an extension took already.
    const theirs = {};
    tools.set("clover_compose_layout", theirs);
    const controller = new AbortController();
    await expect(
      registerTools(context, TOOLS, vi.fn(), controller.signal),
    ).resolves.toBe(false);
    expect(context.registerTool).toHaveBeenCalledTimes(TOOLS.length);
    // Ours are gone, theirs is as it was, and the page's own signal is untouched.
    expect([...tools]).toEqual([["clover_compose_layout", theirs]]);
    expect(controller.signal.aborted).toBe(false);
  });

  it("takes none where the context throws rather than rejects", async () => {
    const tools = new Set<string>();
    const context: ModelContextLike = {
      registerTool: vi.fn((tool, options) => {
        if (tool.name === "clover_compose_layout") throw new Error("refused");
        tools.add(tool.name as string);
        options?.signal?.addEventListener("abort", () =>
          tools.delete(tool.name as string),
        );
      }),
    };
    await expect(
      registerTools(context, TOOLS, vi.fn(), new AbortController().signal),
    ).resolves.toBe(false);
    expect(tools.size).toBe(0);
  });

  it("unregisters by the handle an earlier draft's polyfill gives back", async () => {
    const unregister = vi.fn();
    const context: ModelContextLike = {
      registerTool: vi.fn(() => ({ unregister })),
    };
    const controller = new AbortController();
    await expect(
      registerTools(context, TOOLS, vi.fn(), controller.signal),
    ).resolves.toBe(true);
    expect(unregister).not.toHaveBeenCalled();
    controller.abort();
    expect(unregister).toHaveBeenCalledTimes(2);
  });

  it("takes back by its handle a tool registered beside one refused", async () => {
    const unregister = vi.fn();
    const context: ModelContextLike = {
      registerTool: vi.fn((tool) => {
        if (tool.name === "clover_compose_layout")
          return Promise.reject(new DOMException("taken", "InvalidStateError"));
        return { unregister };
      }),
    };
    await expect(
      registerTools(context, TOOLS, vi.fn(), new AbortController().signal),
    ).resolves.toBe(false);
    expect(unregister).toHaveBeenCalledTimes(1);
  });
});
