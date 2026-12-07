import { afterEach, describe, expect, it, vi } from "vitest";

import { TOOLS_READY_KEY, TOOLS_READY_SCRIPT, toolsReady } from "./ready";

/** The page's head runs the script, as a browser would. */
const run = () => new Function(TOOLS_READY_SCRIPT)();

const held = () =>
  (window as unknown as Record<string, unknown>)[TOOLS_READY_KEY];

/** A model context on the document, with what the script may find there. */
function context(value: unknown) {
  Object.defineProperty(document, "modelContext", {
    configurable: true,
    value,
  });
}

afterEach(() => {
  delete (document as unknown as Record<string, unknown>).modelContext;
  delete (window as unknown as Record<string, unknown>)[TOOLS_READY_KEY];
});

describe("the tools' ready script", () => {
  it("asks an agent to wait for the tools until the page lets go, once", async () => {
    const waitForToolsUntil = vi.fn();
    context({ registerTool: vi.fn(), waitForToolsUntil });
    run();
    expect(waitForToolsUntil).toHaveBeenCalledTimes(1);
    const [waited] = waitForToolsUntil.mock.calls[0] as [Promise<unknown>];
    expect(waited).toBeInstanceOf(Promise);
    let settled = false;
    void waited.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    expect(typeof held()).toBe("function");
    toolsReady();
    await Promise.resolve();
    expect(settled).toBe(true);
    // Let go of, it is gone: a second word has nothing to do.
    expect(held()).toBeUndefined();
    expect(() => toolsReady()).not.toThrow();
  });

  it("does nothing where the browser has no WebMCP, or none of the method", () => {
    run();
    expect(held()).toBeUndefined();
    context({ registerTool: vi.fn() });
    run();
    expect(held()).toBeUndefined();
    expect(() => toolsReady()).not.toThrow();
  });

  it("loses nothing where the document may not use tools", () => {
    context({
      waitForToolsUntil: () => {
        throw new DOMException("tools", "NotAllowedError");
      },
    });
    expect(run).not.toThrow();
    expect(() => toolsReady()).not.toThrow();
    expect(held()).toBeUndefined();
  });

  it("leaves no name of its own on the page but its key", () => {
    const before = new Set(Object.keys(window));
    context({ waitForToolsUntil: vi.fn() });
    run();
    expect(Object.keys(window).filter((key) => !before.has(key))).toEqual([
      TOOLS_READY_KEY,
    ]);
  });
});
