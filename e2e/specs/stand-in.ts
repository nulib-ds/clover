import type { Page } from "@playwright/test";

/** A hold on the page's tools (`waitForToolsUntil`): whether it is over, and the tools then. */
export interface Hold {
  settled: boolean;
  tools: number;
}

/**
 * A stand-in for the browser's WebMCP, as the W3C draft has it (checked 2026-12-06):
 * `document.modelContext.registerTool(tool, { signal })`, a promise, keeping each tool
 * until its signal aborts, and refusing a name already taken; and
 * `waitForToolsUntil(promise)`, which keeps the page's tools from an agent until the
 * promise settles, here recording how many tools the page had as each hold ended. Set
 * before the page's own scripts, as a browser's would be.
 */
export async function standIn(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, Record<string, unknown>>();
    const registered: string[] = [];
    const held: { settled: boolean; tools: number }[] = [];
    Object.assign(window, {
      __tools: tools,
      __registered: registered,
      __held: held,
    });
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: {
        waitForToolsUntil(settled: Promise<unknown>) {
          const hold = { settled: false, tools: 0 };
          held.push(hold);
          const over = () => {
            hold.settled = true;
            hold.tools = tools.size;
          };
          Promise.resolve(settled).then(over, over);
        },
        async registerTool(
          tool: Record<string, unknown>,
          { signal }: { signal?: AbortSignal } = {},
        ) {
          const name = tool.name as string;
          if (tools.has(name))
            throw new DOMException(`${name} is taken`, "InvalidStateError");
          tools.set(name, tool);
          registered.push(name);
          signal?.addEventListener("abort", () => tools.delete(name));
        },
      },
    });
  });
}

/** The page, once its tools are registered. */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForFunction(
    () =>
      (window as unknown as { __tools?: Map<string, unknown> }).__tools
        ?.size === 4,
    null,
    { timeout: 90_000 },
  );
}

/** The holds the page put on its tools, each as it stands. */
export const holds = (page: Page) =>
  page.evaluate(() => (window as unknown as { __held: Hold[] }).__held);

/** What the tools are, as the page registered them, without what they do. */
export const described = (page: Page) =>
  page.evaluate(() =>
    [
      ...(
        window as unknown as { __tools: Map<string, Record<string, unknown>> }
      ).__tools.values(),
    ].map((tool) =>
      Object.fromEntries(
        Object.entries(tool).filter(([key]) => key !== "execute"),
      ),
    ),
  );

/** A tool called as an agent would, its answer as WebMCP would serialize it. */
export const call = <T = Record<string, unknown>>(
  page: Page,
  name: string,
  input: Record<string, unknown> = {},
) =>
  page.evaluate(
    async ([name, input]) => {
      const tools = (
        window as unknown as {
          __tools: Map<
            string,
            {
              execute: (
                input: unknown,
                options: { signal: AbortSignal },
              ) => Promise<unknown>;
            }
          >;
        }
      ).__tools;
      const answer = await tools
        .get(name)!
        .execute(input, { signal: new AbortController().signal });
      return JSON.parse(JSON.stringify(answer));
    },
    [name, input] as const,
  ) as Promise<T>;
