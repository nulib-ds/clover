/*
 * An example server: Clover's Viewer for a IIIF resource, whichever kind and version its
 * address answers with, and a second tool that describes one as text. It shows how a
 * server uses `CloverUIResource`, and is the quickest way to try the viewer app in a
 * host (`index.ts` serves it over stdio).
 */
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  CloverUIResource,
  describeWork,
  projectWork,
  type IIIFResource,
} from "@nulib/clover/mcp";

declare const __CLOVER_VERSION__: string;

export const LOCAL_SERVER_NAME = "clover-local";
export const LOCAL_UI_RESOURCE_URI = "ui://clover-local/viewer";
export const LOCAL_TOOL_NAME = "view_iiif_content";
export const DESCRIBE_TOOL_NAME = "describe_iiif_item";

/**
 * The origins the example starts with, so it runs with nothing set: Northwestern's
 * Digital Collections (its API, its images and its streams) and the IIIF Cookbook's
 * recipes with their files. Nothing in this server is particular to them: set
 * `CLOVER_ALLOWED_ORIGINS` to the IIIF endpoints of your own.
 */
export const DEFAULT_ALLOWED_ORIGINS = [
  "https://api.dc.library.northwestern.edu",
  "https://iiif.dc.library.northwestern.edu",
  "https://meadow-streaming.rdc.library.northwestern.edu",
  "https://iiif.io",
  "https://fixtures.iiif.io",
];

/** How long `describe_iiif_item` waits for a resource, and how many redirects it follows. */
const WAIT = 10_000;
const MOST_REDIRECTS = 5;

export const parseOrigins = (value?: string): string[] => {
  if (!value) return [];

  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
};

export const getAllowedOrigins = (env: NodeJS.ProcessEnv): string[] => {
  const configured = parseOrigins(env.CLOVER_ALLOWED_ORIGINS);
  return configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
};

/**
 * `describe_iiif_item` has the server itself fetch an address the model gave it, which
 * no frame's policy stands in front of, as one does for the viewer app. Keeping it to
 * the configured origins keeps the model from pointing the server at any host it likes.
 */
export const assertAllowedOrigin = (
  iiifContentUrl: string,
  allowedOrigins: string[],
): URL => {
  const url = new URL(iiifContentUrl);

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("iiifContentUrl must be an absolute http(s) URL");
  }

  if (!allowedOrigins.includes(url.origin)) {
    throw new Error(
      `${url.origin} is not an allowed origin. ` +
        "Set CLOVER_ALLOWED_ORIGINS to include it.",
    );
  }

  return url;
};

/**
 * Fetches a resource from an allowed origin. A redirect is followed here, one at a time,
 * so each address it leads to is held to the same origins: followed by `fetch` itself, an
 * allowed origin's redirect would reach any host.
 */
const fetchAllowed = async (
  iiifContentUrl: string,
  allowedOrigins: string[],
): Promise<Response> => {
  let address = iiifContentUrl;

  for (let followed = 0; followed <= MOST_REDIRECTS; followed += 1) {
    const url = assertAllowedOrigin(address, allowedOrigins);
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(WAIT),
    });
    const location =
      response.status >= 300 && response.status < 400
        ? response.headers.get("location")
        : null;

    if (!location) return response;
    address = new URL(location, url).href;
  }

  throw new Error(`${iiifContentUrl} redirected too many times`);
};

export const createLocalServer = (env: NodeJS.ProcessEnv = process.env) => {
  const server = new McpServer({
    name: LOCAL_SERVER_NAME,
    version: __CLOVER_VERSION__,
  });
  const allowedOrigins = getAllowedOrigins(env);

  // The same origins for what the app loads (images, media, models) and for what it
  // fetches: Clover fetches a resource, and an image's sizes and tiles too.
  const uiResource = new CloverUIResource({
    resourceUri: LOCAL_UI_RESOURCE_URI,
    description: "Clover's Viewer, for IIIF content",
    resourceDomains: allowedOrigins,
    connectDomains: allowedOrigins,
  });

  uiResource.registerResource(server);

  // Server to viewer. Registered through `CloverUIResource`, so the tool and its result
  // carry `_meta.ui.resourceUri`, and a host draws the result in the viewer app.
  uiResource.registerTool(
    server,
    LOCAL_TOOL_NAME,
    {
      description:
        "Show a IIIF resource in Clover's Viewer: a Manifest or a Collection " +
        "in version 2, 3 or 4 of the Presentation API, or a Canvas, " +
        "annotations or an image service given by itself.",
      inputSchema: z.object({
        iiifContentUrl: z
          .url()
          .describe("Absolute http(s) URL of the IIIF resource to show"),
      }),
    },
    async ({ iiifContentUrl }: { iiifContentUrl: string }) => {
      const url = new URL(iiifContentUrl);

      if (!["http:", "https:"].includes(url.protocol)) {
        throw new Error("iiifContentUrl must be an absolute http(s) URL");
      }

      const structuredContent = { iiifContentUrl };

      return {
        content: [
          {
            type: "text" as const,
            text: `Opening Clover's Viewer for ${iiifContentUrl}`,
          },
          // Some hosts pass on only the text: the app reads the same key from a text
          // block of JSON.
          { type: "text" as const, text: JSON.stringify(structuredContent) },
        ],
        structuredContent,
      };
    },
  );

  // Viewer to server, the other half of the round trip: the app says what is displayed
  // (its `get_displayed_work` tool, and the conversation's context), and the model hands
  // that ID here.
  //
  // Registered on the server itself, not through `CloverUIResource`, so it carries no
  // `_meta.ui.resourceUri`: it reports on a resource and draws nothing.
  server.registerTool(
    DESCRIBE_TOOL_NAME,
    {
      // It does not tell the model to call `get_displayed_work` first: the app registers
      // that tool, and a host that offers no app's tools would send the model after a
      // call it cannot make. The app also gives the displayed work to the conversation's
      // context (`ui/update-model-context`), which needs no call.
      description:
        "Fetch a IIIF resource, a Manifest, a Collection or another the " +
        "Viewer shows, and report its descriptive metadata as text, without " +
        "changing what the Viewer shows. Pass the URL of the resource to " +
        "describe. To describe what the user is " +
        "looking at, take the ID from the Viewer's reported context; if a " +
        "`get_displayed_work` tool is available, it returns the same ID on " +
        "demand.",
      inputSchema: z.object({
        iiifContentUrl: z
          .url()
          .describe("Absolute http(s) URL of the IIIF resource to describe"),
      }),
    },
    async ({ iiifContentUrl }) => {
      const response = await fetchAllowed(iiifContentUrl, allowedOrigins);

      if (!response.ok) {
        throw new Error(
          `Could not fetch ${iiifContentUrl} (HTTP ${response.status})`,
        );
      }

      const summary = projectWork((await response.json()) as IIIFResource);

      if (!summary) {
        throw new Error(
          `${iiifContentUrl} did not return a IIIF resource with an id`,
        );
      }

      return {
        content: [{ type: "text" as const, text: describeWork(summary) }],
        structuredContent: summary as unknown as Record<string, unknown>,
      };
    },
  );

  return server;
};
