/*
 * Clover's MCP server for everyone, which Northwestern University Libraries runs
 * (`terraform/mcp.tf`; Mat, 2026-12-13: "make sure we keep it simple and bullet
 * proof."), as the docs give it: AI + MCP's close and Connect, which give it to copy from
 * here (`ServerAddress`, `docs/components/Agents/Ways.tsx`), Connect's commands writing it
 * out besides (`content/docs/agents/`), hidden for now, so `llms.txt` does not name it
 * (Mat, 2026-12-21). The same whatever site a build is for, as the service is at this
 * address alone. `mcp-server.test.ts` holds it to the
 * deploy's (`PUBLIC_URL`, `packages/clover/mcp/build/deploy.mjs`) and to the pages.
 */
export const MCP_ADDRESS = "https://clover.iiif.library.northwestern.edu/mcp";

/**
 * Claude's form for a custom connector, opened with Clover's name and address filled in
 * for the person to check and add, as Anthropic documents the link ("Custom connector
 * install link", https://claude.com/docs/connectors/building/directory-vs-custom).
 */
export const ADD_TO_CLAUDE = `https://claude.ai/customize/connectors?${new URLSearchParams(
  {
    modal: "add-custom-connector",
    connectorName: "Clover",
    connectorUrl: MCP_ADDRESS,
  },
)}`;
