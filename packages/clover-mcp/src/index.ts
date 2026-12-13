/*
 * @nulib/clover-mcp: Clover's Viewer as an MCP App. A server registers `CloverUIResource`
 * and its tools through it; a host that shows MCP Apps then draws each tool's result in
 * the viewer app this package carries, one HTML file (`./viewer-html`, built from
 * `viewer/`).
 */
import type {
  CacheHint,
  CallToolResult,
  McpServer,
  ReadResourceCallback,
  RegisteredTool,
  ResourceMetadata,
  ToolCallback,
} from "@modelcontextprotocol/server";
import html from "./viewer-html";
import { APP_MIME_TYPE } from "./wire";

export {
  describeWork,
  flattenLabel,
  labelValues,
  manifestIdFromContentState,
  projectWork,
  type IIIFLabel,
  type IIIFResource,
  type WorkMetadata,
  type WorkSummary,
} from "./iiif";

export type CloverUIResourceOpts = {
  description: string;
  resourceUri: string;
  resourceDomains?: string[];
  connectDomains?: string[];
  cacheHint?: CacheHint;
};

/**
 * Tool callbacks are passed through to `McpServer.registerTool` with UI resource metadata
 * merged into their results; any registerTool-compatible callback shape is accepted.
 */
export type CloverToolCallback = (...args: any[]) => any;

type CloverUIResourceResult = {
  name: string;
  uri: string;
  /**
   * `McpServer.registerResource` takes `ResourceMetadata & { cacheHint? }`: `cacheHint`
   * sits alongside the metadata rather than inside it, so the config type has to be
   * widened the same way or the literal below trips an excess-property check.
   */
  config: ResourceMetadata & { cacheHint?: CacheHint };
  handler: ReadResourceCallback;
};

type ToolConfig = Record<string, unknown>;

/** The viewer's HTML is the same for every read of one build of this package. */
const DEFAULT_CACHE_HINT: CacheHint = {
  ttlMs: 3_600_000,
  cacheScope: "public",
};

export class CloverUIResource {
  constructor(public opts: CloverUIResourceOpts) {
    this.opts = opts;
  }

  #makeResource(): CloverUIResourceResult {
    const {
      description,
      resourceUri,
      resourceDomains = [],
      connectDomains = [],
      cacheHint = DEFAULT_CACHE_HINT,
    } = this.opts;
    return {
      name: resourceUri,
      uri: resourceUri,
      config: {
        description,
        // A read of the resource must give this type, and the list should say it too.
        mimeType: APP_MIME_TYPE,
        cacheHint,
      },
      handler: async () => ({
        contents: [
          {
            uri: resourceUri,
            text: html,
            mimeType: APP_MIME_TYPE,
            _meta: {
              ui: {
                csp: {
                  resourceDomains,
                  connectDomains,
                },
              },
            },
          },
        ],
      }),
    };
  }

  addResourceMeta(content: Record<string, unknown>): any {
    const { resourceUri } = this.opts;
    const result = { ...content };
    const meta = { ...((result._meta as Record<string, unknown>) || {}) };
    meta.ui = { ...((meta.ui as Record<string, unknown>) || {}), resourceUri };
    return { ...result, _meta: meta };
  }

  wrapToolCallback(cb: CloverToolCallback): CloverToolCallback {
    return async (...params: unknown[]) => {
      const toolResult: CallToolResult = await cb(...params);
      return this.addResourceMeta(toolResult);
    };
  }

  registerResource(server: McpServer): void {
    const { name, uri, config, handler } = this.#makeResource();
    server.registerResource(name, uri, config, handler);
  }

  registerTool(
    server: McpServer,
    toolName: string,
    toolConfig: ToolConfig,
    cb: CloverToolCallback,
  ): RegisteredTool {
    return server.registerTool(
      toolName,
      this.addResourceMeta(toolConfig),
      this.wrapToolCallback(cb) as ToolCallback,
    );
  }
}
