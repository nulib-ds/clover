import { describe, expect, it, vi } from "vitest";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { CloverUIResource } from "./index";

const RESOURCE_URI = "ui://example/viewer";
const ORIGIN = "https://api.example.org";

/** A server that records what is registered on it. */
const recorder = () => {
  const registerResource = vi.fn();
  const registerTool = vi.fn().mockReturnValue({ name: "test-tool" });
  return {
    registerResource,
    registerTool,
    server: { registerResource, registerTool } as unknown as McpServer,
  };
};

describe("CloverUIResource", () => {
  it("registers the UI resource on the MCP server", () => {
    const { server, registerResource } = recorder();

    new CloverUIResource({
      resourceUri: RESOURCE_URI,
      description: "Viewer",
      resourceDomains: ["https://example.org"],
      connectDomains: ["https://api.example.org"],
    }).registerResource(server);

    expect(registerResource).toHaveBeenCalledWith(
      RESOURCE_URI,
      RESOURCE_URI,
      {
        description: "Viewer",
        mimeType: "text/html;profile=mcp-app",
        cacheHint: { ttlMs: 3_600_000, cacheScope: "public" },
      },
      expect.any(Function),
    );
  });

  it("serves the viewer app at the configured URI, with the domains it may reach", async () => {
    const { server, registerResource } = recorder();

    new CloverUIResource({
      resourceUri: RESOURCE_URI,
      description: "Viewer",
      resourceDomains: ["https://example.org"],
      connectDomains: ["https://api.example.org"],
    }).registerResource(server);

    const handler = registerResource.mock.calls[0][3];
    const result = await handler(new URL(RESOURCE_URI), {});

    expect(result.contents).toHaveLength(1);
    expect(result.contents[0].uri).toBe(RESOURCE_URI);
    expect(result.contents[0].mimeType).toBe("text/html;profile=mcp-app");
    expect(result.contents[0].text).toContain("<title>Clover IIIF Viewer");
    expect(result.contents[0]._meta?.ui?.csp).toEqual({
      resourceDomains: ["https://example.org"],
      connectDomains: ["https://api.example.org"],
    });
  });

  it("names no domain where none is given", async () => {
    const { server, registerResource } = recorder();

    new CloverUIResource({
      resourceUri: RESOURCE_URI,
      description: "Viewer",
    }).registerResource(server);

    const handler = registerResource.mock.calls[0][3];
    const result = await handler(new URL(RESOURCE_URI), {});

    expect(result.contents[0]._meta?.ui?.csp).toEqual({
      resourceDomains: [],
      connectDomains: [],
    });
  });

  it("allows overriding the resource cache hint", () => {
    const { server, registerResource } = recorder();

    new CloverUIResource({
      resourceUri: RESOURCE_URI,
      description: "Viewer",
      cacheHint: { ttlMs: 60_000, cacheScope: "private" },
    }).registerResource(server);

    expect(registerResource).toHaveBeenCalledWith(
      RESOURCE_URI,
      RESOURCE_URI,
      expect.objectContaining({
        cacheHint: { ttlMs: 60_000, cacheScope: "private" },
      }),
      expect.any(Function),
    );
  });

  it("registers tools with resource metadata automatically added", () => {
    const { server, registerTool } = recorder();
    const uiResource = new CloverUIResource({
      resourceUri: RESOURCE_URI,
      description: "Viewer",
    });

    const registered = uiResource.registerTool(
      server,
      "test-tool",
      { description: "Test tool", inputSchema: { type: "object" } },
      vi.fn(),
    );

    expect(registered).toEqual({ name: "test-tool" });
    expect(registerTool).toHaveBeenCalledWith(
      "test-tool",
      {
        description: "Test tool",
        inputSchema: { type: "object" },
        _meta: { ui: { resourceUri: RESOURCE_URI } },
      },
      expect.any(Function),
    );
  });

  it("keeps a tool's own metadata beside the resource's, and leaves the tool's config as it was", () => {
    const { server, registerTool } = recorder();
    const config = {
      description: "Test tool",
      _meta: { ui: { visibility: ["model"] }, other: true },
    };

    new CloverUIResource({
      resourceUri: RESOURCE_URI,
      description: "Viewer",
    }).registerTool(server, "test-tool", config, vi.fn());

    expect(registerTool.mock.calls[0][1]._meta).toEqual({
      ui: { visibility: ["model"], resourceUri: RESOURCE_URI },
      other: true,
    });
    expect(config._meta).toEqual({
      ui: { visibility: ["model"] },
      other: true,
    });
  });

  it("wraps tool callbacks to inject resource metadata into results", async () => {
    const { server, registerTool } = recorder();
    const toolCallback = vi.fn().mockResolvedValue({
      content: [{ type: "text", text: "Test result" }],
      structuredContent: {
        iiifContentUrl: "https://example.org/manifest.json",
      },
    });

    new CloverUIResource({
      resourceUri: RESOURCE_URI,
      description: "Viewer",
    }).registerTool(server, "test-tool", {}, toolCallback);

    // The callback the server was handed, with the arguments a call gives it.
    const wrapped = registerTool.mock.calls[0][2];
    const result = await wrapped({ testArg: "value" }, { ctx: true });

    expect(toolCallback).toHaveBeenCalledWith(
      { testArg: "value" },
      { ctx: true },
    );
    expect(result).toEqual({
      content: [{ type: "text", text: "Test result" }],
      structuredContent: {
        iiifContentUrl: "https://example.org/manifest.json",
      },
      _meta: { ui: { resourceUri: RESOURCE_URI } },
    });
  });
});

/**
 * A tool as a server in use registers one: a title, an output schema and annotations
 * beside its description and input, and a result that gives the address twice, as text
 * and as structured content.
 */
const VIEW_WORK = {
  name: "view-work",
  config: {
    title: "View Work",
    description: "View a work in an interactive viewer.",
    inputSchema: z.object({
      work_id: z.string().describe("The ID of the work to view"),
    }),
    outputSchema: z.object({
      iiifContentUrl: z
        .url()
        .describe("A URL to a IIIF manifest or collection"),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  handler: async ({ work_id }: { work_id: string }) => {
    const structuredContent = {
      iiifContentUrl: `${ORIGIN}/works/${work_id}?as=iiif`,
    };
    return {
      content: [
        { type: "text" as const, text: `${work_id} - "A work"` },
        { type: "text" as const, text: JSON.stringify(structuredContent) },
      ],
      structuredContent,
    };
  },
};

/** A server of the SDK's own, the tool and the app registered through Clover's. */
const createServer = () => {
  const server = new McpServer({ name: "test-server", version: "1.0.0" });
  const uiResource = new CloverUIResource({
    resourceUri: RESOURCE_URI,
    description: "Viewer",
    resourceDomains: [ORIGIN],
    connectDomains: [ORIGIN],
  });
  uiResource.registerTool(
    server,
    VIEW_WORK.name,
    VIEW_WORK.config,
    VIEW_WORK.handler,
  );
  uiResource.registerResource(server);
  return server;
};

/**
 * A client on it through the SDK's HTTP handler, which a server on AWS Lambda answers
 * with, at the 2026-07-28 protocol revision.
 */
const connect = async () => {
  const handler = createMcpHandler(createServer);
  const transport = new StreamableHTTPClientTransport(
    new URL("http://mcp.test/mcp"),
    {
      // The handler takes a Request, where the transport calls `fetch(url, init)`.
      fetch: (input, init) =>
        handler.fetch(
          input instanceof Request ? input : new Request(input, init),
        ),
    },
  );
  const client = new Client(
    { name: "test-client", version: "1.0.0" },
    { versionNegotiation: { mode: { pin: "2026-07-28" } } },
  );
  await client.connect(transport);

  return {
    client,
    close: async () => {
      await client.close();
      await handler.close();
    },
  };
};

describe("CloverUIResource, on the SDK's own server over HTTP", () => {
  it("lists a tool as it was configured, and the app to show its result in", async () => {
    const { client, close } = await connect();

    const { tools } = await client.listTools();

    expect(tools).toHaveLength(1);
    expect(tools[0]).toMatchObject({
      name: "view-work",
      title: "View Work",
      description: "View a work in an interactive viewer.",
      annotations: VIEW_WORK.config.annotations,
      _meta: { ui: { resourceUri: RESOURCE_URI } },
    });
    expect(tools[0].inputSchema.properties).toHaveProperty("work_id");
    expect(tools[0].outputSchema?.properties).toHaveProperty("iiifContentUrl");

    await close();
  });

  it("answers a call with the tool's own result, which holds to its output schema, and the app", async () => {
    const { client, close } = await connect();
    // Listed first, so the client knows the output schema and holds the result to it.
    await client.listTools();

    const result = await client.callTool({
      name: "view-work",
      arguments: { work_id: "abc" },
    });

    const structuredContent = { iiifContentUrl: `${ORIGIN}/works/abc?as=iiif` };
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual(structuredContent);
    expect(result.content).toEqual([
      { type: "text", text: 'abc - "A work"' },
      { type: "text", text: JSON.stringify(structuredContent) },
    ]);
    // Beside what the protocol's own revision adds there, the server's name.
    expect(result._meta?.ui).toEqual({ resourceUri: RESOURCE_URI });

    await close();
  });

  it("lists the app by the type a read of it gives", async () => {
    const { client, close } = await connect();

    const { resources } = await client.listResources();

    // As the MCP Apps specification says a resource's declaration should.
    expect(resources.map(({ uri, mimeType }) => [uri, mimeType])).toEqual([
      [RESOURCE_URI, "text/html;profile=mcp-app"],
    ]);

    await close();
  });

  it("gives the app where the tool says it is", async () => {
    const { client, close } = await connect();

    const { tools } = await client.listTools();
    const resource = await client.readResource({
      uri: (tools[0]._meta?.ui as { resourceUri: string }).resourceUri,
    });
    const { contents } = resource;

    // The library's own hint, which the SDK keeps over one a server sets for every
    // read: an hour, for anyone.
    expect(resource).toMatchObject({ ttlMs: 3_600_000, cacheScope: "public" });
    expect(contents).toHaveLength(1);
    expect((contents[0] as { text: string }).text).toContain("<html");
    expect(contents[0]).toMatchObject({
      uri: RESOURCE_URI,
      mimeType: "text/html;profile=mcp-app",
      _meta: {
        ui: { csp: { resourceDomains: [ORIGIN], connectDomains: [ORIGIN] } },
      },
    });

    await close();
  });
});
