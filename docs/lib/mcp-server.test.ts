import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ADD_TO_CLAUDE, MCP_ADDRESS } from "./mcp-server";

const ROOT = resolve(__dirname, "../..");
const read = (file: string) => readFileSync(resolve(ROOT, file), "utf8");

describe("the address of Clover's MCP server for everyone", () => {
  it("is the one the deploy makes live", () => {
    expect(read("packages/clover/mcp/build/deploy.mjs")).toContain(
      `export const PUBLIC_URL = "${MCP_ADDRESS}";`,
    );
  });

  // Anthropic's custom connector install link: `modal` names the form, `connectorName`
  // and `connectorUrl` fill it in, the address percent-encoded.
  it("fills in Claude's form for a custom connector", () => {
    const link = new URL(ADD_TO_CLAUDE);
    expect(link.origin + link.pathname).toBe(
      "https://claude.ai/customize/connectors",
    );
    expect(Object.fromEntries(link.searchParams)).toEqual({
      modal: "add-custom-connector",
      connectorName: "Clover",
      connectorUrl: MCP_ADDRESS,
    });
    expect(link.search).toContain(
      `connectorUrl=${encodeURIComponent(MCP_ADDRESS)}`,
    );
  });

  // Connect's commands write the address out, so a change to it is a change to Connect too.
  // The address to copy, there and in AI + MCP's close, and the link to Claude take theirs
  // from this module (`Ways.tsx`, `AddToClaude.tsx`).
  const connect = read("content/docs/agents/connect.mdx");

  it("is given on AI + MCP, and on Connect with the link to add it to Claude", () => {
    expect(read("docs/components/Agents/Ways.tsx")).toContain(
      "address={MCP_ADDRESS}",
    );
    expect(read("content/docs/agents/index.mdx")).toContain(
      "<ServerAddress />",
    );
    expect(connect).toContain("<ServerAddress />");
    expect(connect).toContain("<AddToClaude />");
    expect(read("docs/components/Agents/AddToClaude.tsx")).toContain(
      "href={ADD_TO_CLAUDE}",
    );
  });

  it("is added to Claude Code and Codex before the server a person runs", () => {
    expect(connect).toContain(
      `claude mcp add --transport http clover ${MCP_ADDRESS}`,
    );
    expect(connect).toContain(`codex mcp add clover --url ${MCP_ADDRESS}`);
    expect(connect.indexOf(MCP_ADDRESS)).toBeLessThan(
      connect.indexOf("npx -y @nulib/clover@latest mcp"),
    );
  });
});
