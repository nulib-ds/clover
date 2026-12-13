import { afterEach, describe, expect, it, vi } from "vitest";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import {
  assertAllowedOrigin,
  createLocalServer,
  DEFAULT_ALLOWED_ORIGINS,
  DESCRIBE_TOOL_NAME,
  getAllowedOrigins,
  LOCAL_TOOL_NAME,
  LOCAL_UI_RESOURCE_URI,
} from "./server";

const TEST_ORIGIN = "https://iiif.example.org";
const MANIFEST_URL = `${TEST_ORIGIN}/works/abc/manifest`;

const MANIFEST = {
  id: MANIFEST_URL,
  type: "Manifest",
  label: { none: ["Correspondence from Steve and Eileen Eliot to John Cage"] },
  metadata: [
    { label: { none: ["Date"] }, value: { none: ["1975"] } },
    {
      label: { none: ["Genre"] },
      value: { none: ["personal correspondence"] },
    },
  ],
};

const env = (origins: string): NodeJS.ProcessEnv => ({
  CLOVER_ALLOWED_ORIGINS: origins,
});

/** A client on the example server. The tests set their own origins, never the defaults. */
const connect = async (origins = TEST_ORIGIN) => {
  const server = createLocalServer(env(origins));
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();

  await server.connect(serverTransport);

  const client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(clientTransport);

  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
};

type Called = Awaited<ReturnType<Client["callTool"]>>;

/** The text of a result's block, which a tool's content need not be. */
const textOf = (result: Called, at = 0): string => {
  const block = (result.content as Array<{ type: string; text?: string }>)[at];
  if (block?.type !== "text" || typeof block.text !== "string") {
    throw new Error(`Block ${at} of the result is not text`);
  }
  return block.text;
};

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const redirect = (location: string) =>
  new Response(null, { status: 302, headers: { location } });

/** `fetch`, answering each address asked for in turn. */
const fetching = (...answers: Response[]) => {
  const fetchSpy = vi.fn<(url: URL, init?: RequestInit) => Promise<Response>>();
  for (const next of answers) fetchSpy.mockResolvedValueOnce(next);
  vi.stubGlobal("fetch", fetchSpy);
  return fetchSpy;
};

const asked = (fetchSpy: ReturnType<typeof fetching>) =>
  fetchSpy.mock.calls.map(([url]) => String(url));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the example server", () => {
  it("gives a client its tools and the viewer app", async () => {
    const { client, close } = await connect();

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(
      [DESCRIBE_TOOL_NAME, LOCAL_TOOL_NAME].sort(),
    );

    const { resources } = await client.listResources();
    expect(resources).toHaveLength(1);
    expect(resources[0].uri).toBe(LOCAL_UI_RESOURCE_URI);
    expect(resources[0].mimeType).toBe("text/html;profile=mcp-app");

    const { contents } = await client.readResource({
      uri: LOCAL_UI_RESOURCE_URI,
    });
    expect(contents).toHaveLength(1);
    expect(contents[0].uri).toBe(LOCAL_UI_RESOURCE_URI);
    expect(contents[0].mimeType).toBe("text/html;profile=mcp-app");
    expect(contents[0]._meta?.ui).toEqual({
      csp: { resourceDomains: [TEST_ORIGIN], connectDomains: [TEST_ORIGIN] },
    });

    await close();
  });

  it("answers the viewing tool with the address to show, twice over, and the app to show it in", async () => {
    const { client, close } = await connect();
    const iiifContentUrl = `${TEST_ORIGIN}/manifest.json`;

    const result = await client.callTool({
      name: LOCAL_TOOL_NAME,
      arguments: { iiifContentUrl },
    });

    expect(result.content).toHaveLength(2);
    expect(textOf(result)).toBe(
      `Opening Clover's Viewer for ${iiifContentUrl}`,
    );
    expect(JSON.parse(textOf(result, 1))).toEqual(result.structuredContent);
    expect(result.structuredContent).toEqual({ iiifContentUrl });
    expect(result._meta?.ui).toEqual({ resourceUri: LOCAL_UI_RESOURCE_URI });

    await close();
  });

  it("refuses to show an address that is not http(s)", async () => {
    const { client, close } = await connect();

    const result = await client.callTool({
      name: LOCAL_TOOL_NAME,
      arguments: { iiifContentUrl: "file:///etc/passwd" },
    });

    expect(result.isError).toBe(true);
    expect(result.structuredContent).toBeUndefined();

    await close();
  });

  it("names the viewer app on the viewing tool alone", async () => {
    const { client, close } = await connect();

    const { tools } = await client.listTools();
    const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));

    expect(byName[LOCAL_TOOL_NAME]._meta?.ui).toEqual({
      resourceUri: LOCAL_UI_RESOURCE_URI,
    });
    // The describing tool reports and draws nothing, so it claims no app.
    expect(byName[DESCRIBE_TOOL_NAME]._meta?.ui).toBeUndefined();

    await close();
  });

  it("points the model at the app's own get_displayed_work tool", async () => {
    const { client, close } = await connect();

    const { tools } = await client.listTools();
    const describing = tools.find((tool) => tool.name === DESCRIBE_TOOL_NAME);

    expect(describing?.description).toContain("get_displayed_work");

    await close();
  });

  it("describes a resource it fetches, and shows nothing", async () => {
    const fetchSpy = fetching(answer(MANIFEST));
    const { client, close } = await connect();

    const result = await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { iiifContentUrl: MANIFEST_URL },
    });

    expect(asked(fetchSpy)).toEqual([MANIFEST_URL]);
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({
      headers: { Accept: "application/json" },
      redirect: "manual",
    });
    expect(result.structuredContent).toMatchObject({
      id: MANIFEST_URL,
      type: "Manifest",
      metadata: [
        { label: "Date", value: "1975" },
        { label: "Genre", value: "personal correspondence" },
      ],
    });
    expect(textOf(result)).toContain("- Date: 1975");
    expect(result.structuredContent).not.toHaveProperty("iiifContentUrl");
    expect(result._meta?.ui).toBeUndefined();

    await close();
  });

  it("describes a Presentation 2 resource by its own names", async () => {
    fetching(
      answer({
        "@context": "http://iiif.io/api/presentation/2/context.json",
        "@id": MANIFEST_URL,
        "@type": "sc:Manifest",
        label: "A book of hours",
        description: "Written in France, about 1400.",
        attribution: "Provided by Example Library",
        related: { "@id": `${TEST_ORIGIN}/catalog/abc`, format: "text/html" },
        within: `${TEST_ORIGIN}/collections/books`,
        metadata: [
          { label: "Date", value: "about 1400" },
          { label: [{ "@value": "Place", "@language": "en" }], value: "Paris" },
        ],
        sequences: [
          {
            canvases: [
              { "@id": `${MANIFEST_URL}/canvas/1`, "@type": "sc:Canvas" },
              { "@id": `${MANIFEST_URL}/canvas/2`, "@type": "sc:Canvas" },
            ],
          },
        ],
      }),
    );
    const { client, close } = await connect();

    const result = await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { iiifContentUrl: MANIFEST_URL },
    });

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({
      id: MANIFEST_URL,
      type: "Manifest",
      label: "A book of hours",
      summary: "Written in France, about 1400.",
      attribution: "Provided by Example Library",
      homepage: `${TEST_ORIGIN}/catalog/abc`,
      itemCount: 2,
      metadata: [
        { label: "Date", value: "about 1400" },
        { label: "Place", value: "Paris" },
      ],
      partOf: [{ id: `${TEST_ORIGIN}/collections/books`, label: "" }],
    });
    expect(textOf(result).split("\n").slice(0, 4)).toEqual([
      "Descriptive metadata for this IIIF Manifest.",
      `ID: ${MANIFEST_URL}`,
      "Label: A book of hours",
      "Summary: Written in France, about 1400.",
    ]);

    await close();
  });

  it("describes an image service, from the address its own leads to", async () => {
    const service = `${TEST_ORIGIN}/iiif/3/page-1`;
    // As the Image API recommends a server answer for a service's own address.
    const fetchSpy = fetching(
      redirect(`${service}/info.json`),
      answer({
        "@context": "http://iiif.io/api/image/3/context.json",
        id: service,
        type: "ImageService3",
        protocol: "http://iiif.io/api/image",
        profile: "level1",
        width: 6000,
        height: 4000,
      }),
    );
    const { client, close } = await connect();

    const result = await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { iiifContentUrl: service },
    });

    expect(asked(fetchSpy)).toEqual([service, `${service}/info.json`]);
    expect(result.structuredContent).toEqual({
      id: service,
      type: "ImageService3",
      label: "",
      metadata: [],
      partOf: [],
    });
    expect(textOf(result)).toContain(
      "Descriptive metadata for this IIIF ImageService3.",
    );

    await close();
  });

  it("refuses to fetch from an origin that is not allowed", async () => {
    const fetchSpy = fetching();
    const { client, close } = await connect();

    const result = await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { iiifContentUrl: "https://elsewhere.example.org/manifest" },
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("not an allowed origin");
    expect(fetchSpy).not.toHaveBeenCalled();

    await close();
  });

  it("follows a redirect to an allowed origin", async () => {
    const moved = "https://api.example.org/works/abc?as=iiif";
    const fetchSpy = fetching(
      redirect("https://api.example.org/works/abc?as=iiif"),
      answer({ ...MANIFEST, id: moved }),
    );
    const { client, close } = await connect(
      `${TEST_ORIGIN}, https://api.example.org`,
    );

    const result = await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { iiifContentUrl: MANIFEST_URL },
    });

    expect(asked(fetchSpy)).toEqual([MANIFEST_URL, moved]);
    expect(result.structuredContent).toMatchObject({ id: moved });

    await close();
  });

  it("refuses a redirect that leaves the allowed origins", async () => {
    const fetchSpy = fetching(redirect("http://169.254.169.254/latest/"));
    const { client, close } = await connect();

    const result = await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { iiifContentUrl: MANIFEST_URL },
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("not an allowed origin");
    expect(asked(fetchSpy)).toEqual([MANIFEST_URL]);

    await close();
  });

  it("gives up on redirects that do not end", async () => {
    const fetchSpy = fetching(
      ...Array.from({ length: 8 }, () => redirect(MANIFEST_URL)),
    );
    const { client, close } = await connect();

    const result = await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { iiifContentUrl: MANIFEST_URL },
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("redirected too many times");
    expect(fetchSpy).toHaveBeenCalledTimes(6);

    await close();
  });

  it("says a resource could not be fetched, and describes nothing", async () => {
    fetching(answer({}, 404));
    const { client, close } = await connect();

    const result = await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { iiifContentUrl: MANIFEST_URL },
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("HTTP 404");
    expect(result.structuredContent).toBeUndefined();

    await close();
  });

  it("says so where what it fetched is no IIIF resource with an id", async () => {
    fetching(
      answer({ "@type": "sc:Manifest", label: "No address of its own" }),
    );
    const { client, close } = await connect();

    const result = await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { iiifContentUrl: MANIFEST_URL },
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("did not return a IIIF resource");

    await close();
  });
});

describe("getAllowedOrigins", () => {
  it("takes the origins configured", () => {
    expect(
      getAllowedOrigins(env("https://a.example.org, https://b.example.org")),
    ).toEqual(["https://a.example.org", "https://b.example.org"]);
  });

  it("falls back to the defaults where none is configured", () => {
    expect(getAllowedOrigins({})).toEqual(DEFAULT_ALLOWED_ORIGINS);
    expect(getAllowedOrigins(env(" , "))).toEqual(DEFAULT_ALLOWED_ORIGINS);
  });
});

describe("assertAllowedOrigin", () => {
  const allowed = [TEST_ORIGIN];

  it("accepts an address on an allowed origin", () => {
    expect(assertAllowedOrigin(`${TEST_ORIGIN}/manifest`, allowed).origin).toBe(
      TEST_ORIGIN,
    );
  });

  it("refuses other origins, and addresses that are not http(s)", () => {
    expect(() =>
      assertAllowedOrigin("https://elsewhere.example.org/manifest", allowed),
    ).toThrow(/not an allowed origin/);
    expect(() => assertAllowedOrigin("file:///etc/passwd", allowed)).toThrow(
      /absolute http\(s\) URL/,
    );
    // An origin is its scheme, host and port: another port is another origin.
    expect(() =>
      assertAllowedOrigin(`${TEST_ORIGIN}:8443/manifest`, allowed),
    ).toThrow(/not an allowed origin/);
  });
});
