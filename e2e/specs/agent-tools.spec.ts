import { createRequire } from "node:module";

import { expect, test } from "@playwright/test";

import type { Page } from "@playwright/test";

import { call, described, holds, open, standIn } from "./stand-in";

/*
 * The docs' tools for agents (AGENTS.md, "Agent tools (WebMCP)"): registered on every
 * page, each answering as its definition says, and the preview drawn in the page's
 * first example, by keyboard and against the accessibility tree (WCAG 2.2 AA). The
 * resources are the docs' own mocks, served by the dev server; what the checks read
 * of them is their own JSON.
 */

const axePath = createRequire(__filename).resolve("axe-core/axe.min.js");

/**
 * Code with its lines run together, so a tag reads the same whether its attributes
 * share its line or each have their own, as a spaced Root's `style` gives it.
 */
const flat = (code: string) => code.replace(/\s+/g, " ");

/** axe, on the page's first example frame: its serious and critical violations, by rule. */
async function violations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const frame = document.querySelector("article figure");
    const result = await (
      window as unknown as {
        axe: {
          run: (
            context: Element | null,
            options: object,
          ) => Promise<{ violations: { id: string; impact: string }[] }>;
        };
      }
    ).axe.run(frame, { resultTypes: ["violations"] });
    return result.violations
      .filter((each) => each.impact === "serious" || each.impact === "critical")
      .map((each) => each.id);
  });
}

test.beforeEach(async ({ page }) => {
  await standIn(page);
});

test("registers each tool as the draft has it, read-only but the preview", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  const tools = await described(page);
  expect(
    tools.map((tool) => [tool.name, tool.title, tool.annotations]),
  ).toEqual([
    [
      "clover_suggest_layout",
      "Suggest a Clover layout",
      { readOnlyHint: true, untrustedContentHint: true },
    ],
    [
      "clover_compose_layout",
      "Write a Clover layout's code",
      { readOnlyHint: true },
    ],
    ["clover_export_layout", "Export a Clover layout", { readOnlyHint: true }],
    [
      "clover_preview_layout",
      "Preview a Clover layout",
      { readOnlyHint: false },
    ],
  ]);
  for (const tool of tools)
    expect(tool.name).toMatch(/^[A-Za-z0-9_.-]{1,128}$/);
  // The first an agent meets says what Clover shows, and what it has for research.
  expect(tools[0].description).toMatch(
    /^Start here\. Clover shows IIIF images, video, audio, 3D models, PDFs and text, with annotations, comparing/,
  );
  // Kept from an agent until all four were there, the hold let go once (`ready.ts`).
  await expect.poll(() => holds(page)).toEqual([{ settled: true, tools: 4 }]);
});

test("tells agents what Clover handles in llms.txt, ahead of the docs' menu", async ({
  request,
}) => {
  const text = await (await request.get("/llms.txt")).text();
  const sections = [...text.matchAll(/^## (.+)$/gm)].map(([, title]) => title);
  expect(sections.slice(0, 5)).toEqual([
    "At a glance",
    "What Clover handles",
    "Use the Viewer",
    "Compose a layout",
    "Tools for agents",
  ]);
  for (const name of [
    "clover_suggest_layout",
    "clover_compose_layout",
    "clover_export_layout",
    "clover_preview_layout",
  ])
    expect(text).toContain(`- \`${name}\` (`);
});

test("loads what the tools do only when an agent first calls one", async ({
  page,
}) => {
  /*
   * Each by a string of its own, so the check holds in development and in a build
   * alike, whatever the bundler names its chunks: the engine (`suggest.ts`) and the
   * preview's renderer (`AgentPreview.tsx`).
   */
  const MARKS = {
    engine: "Clover has nothing by that name",
    renderer: "Preview from your agent",
  };
  const loaded = new Set<string>();
  page.on("response", async (response) => {
    if (response.request().resourceType() !== "script") return;
    const text = await response.text().catch(() => "");
    for (const [name, mark] of Object.entries(MARKS))
      if (text.includes(mark)) loaded.add(name);
  });
  await open(page, "/docs/primitives/rights");
  await page.waitForLoadState("networkidle");
  expect([...loaded]).toEqual([]);
  await call(page, "clover_compose_layout", { parts: [{ part: "Label" }] });
  await expect.poll(() => [...loaded]).toEqual(["engine"]);
  await call(page, "clover_preview_layout");
  await expect(
    page.getByRole("group", { name: "Preview from your agent" }),
  ).toBeVisible();
  await expect.poll(() => [...loaded].sort()).toEqual(["engine", "renderer"]);
});

test("keeps the tools as the reader moves through the docs", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  // The sidebar's link, a move within the app, not a new page.
  await page
    .locator('a[href$="/docs/items"]')
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/docs\/items$/);
  const registered = await page.evaluate(() => ({
    now: (window as unknown as { __tools: Map<string, unknown> }).__tools.size,
    ever: (window as unknown as { __registered: string[] }).__registered.length,
  }));
  expect(registered).toEqual({ now: 4, ever: 4 });
});

test("exports a layout as files, from the page's own engine, and none with no work named", async ({
  page,
  baseURL,
}) => {
  await open(page, "/docs/composing");
  const layout = {
    parts: [{ part: "Label" }, { part: "Body" }],
    formats: ["react", "html"],
    title: "A page",
  };
  const refused = await call(page, "clover_export_layout", layout);
  expect(refused.ok).toBe(false);
  expect(refused).not.toHaveProperty("files");
  expect((refused.issues as unknown[])[0]).toEqual({
    level: "error",
    at: "resource",
    says: expect.stringMatching(/^No work is named/),
  });
  const exported = (await call(page, "clover_export_layout", {
    ...layout,
    resource: `${baseURL}/mocks/paged/manifest.json`,
  })) as { ok: boolean; files: { path: string; content: string }[] };
  expect(exported.ok).toBe(true);
  expect(exported.files.map(({ path }) => path)).toEqual([
    "index.html",
    "CloverLayout.jsx",
    "clover-layout.css",
  ]);
  expect(exported.files[0].content).toContain("<title>A page</title>");
});

test("writes a layout's code, or says what is wrong and how to put it right", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  const written = await call(page, "clover_compose_layout", {
    flavor: "html",
    parts: [{ part: "Body" }, { part: "Items", props: { layout: "grid" } }],
  });
  expect(written).toMatchObject({
    ok: true,
    flavor: "html",
    install: "npm install @nulib/clover",
  });
  expect(written.code).toContain('<clover-items layout="grid"></clover-items>');
  expect(
    await call(page, "clover_compose_layout", { parts: [{ part: "Itms" }] }),
  ).toEqual({
    ok: false,
    issues: [
      {
        level: "error",
        at: "parts[0].part",
        says: "Clover has no part `Itms`. Did you mean `Items`?",
      },
    ],
  });
});

test("suggests Download, and the Root's Print, to print to PDF", async ({
  page,
}) => {
  await open(page, "/docs/download");
  expect(
    await call(page, "clover_suggest_layout", { needs: ["print to PDF"] }),
  ).toMatchObject({
    ok: true,
    layout: { root: { print: true }, parts: [{ part: "Download" }] },
  });
});

test("suggests the Body for a PDF, names Pdf for one by itself, and previews the sample's", async ({
  page,
}) => {
  await open(page, "/docs/pdf");
  const answer = await call(page, "clover_suggest_layout", {
    needs: ["show a PDF"],
  });
  expect(answer).toMatchObject({
    ok: true,
    handled: [
      { capability: "pdf", parts: ["Body", "Pdf"] },
      { capability: "downloads" },
    ],
    // Never the Document template for a PDF's sake: any of them shows one.
    layout: { parts: [{ part: "Body" }, { part: "Download" }] },
  });
  expect(answer.parts).toContainEqual(
    expect.objectContaining({
      name: "Pdf",
      use: expect.stringMatching(/^Use it by itself or within/),
      docs: expect.stringMatching(/\/docs\/pdf$/),
    }),
  );
  // Given nothing, its page's own: over the sample a Canvas paints as a PDF.
  expect(await call(page, "clover_preview_layout")).toMatchObject({
    ok: true,
    shows: "Body and Download",
    over: expect.stringMatching(/\/mocks\/pdf\/manifest\.json/),
    notes: [
      "Gave Body and Download headingLevel 2: the preview sits under the page's title.",
    ],
  });
  await expect(
    page
      .getByRole("group", { name: "Preview from your agent" })
      .locator('.clover-body[data-renderer="pdf"]'),
  ).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test("suggests for annotations given as the resource, where Clover opens them", async ({
  page,
  baseURL,
}) => {
  await open(page, "/docs/composing");
  const address = `${baseURL}/annotations/james-turner.json`;
  const answer = await call(page, "clover_suggest_layout", {
    resource: address,
  });
  expect(answer).toMatchObject({
    ok: true,
    resource: { address, untrusted: true },
    has: [
      {
        capability: "annotations",
        evidence: "15 annotations (tagging) on 12 views of 12 Manifests",
      },
    ],
    // The layout a preview fits to them: the Gallery, a cell for each.
    layout: { resource: address, viewer: { template: "Gallery" } },
    notes: expect.arrayContaining([
      "Annotations on 12 Manifests: the Viewer in its Gallery template shows a cell for each annotation, each opening in its Manifest, and a Root opens the Manifest the first one is on, at its view.",
    ]),
  });
});

test("suggests from a resource's structure, never its words, marked untrusted", async ({
  page,
  baseURL,
}) => {
  await open(page, "/docs/composing");
  const address = `${baseURL}/mocks/rudolf-hess-nuremberg/manifest.json`;
  const answer = await call(page, "clover_suggest_layout", {
    resource: address,
  });
  expect(answer).toMatchObject({
    ok: true,
    resource: { address, untrusted: true },
    // Its title over a Split: the Body, and beside it the Panel of all it has.
    layout: {
      resource: address,
      parts: [{ part: "Label" }, { part: "Split" }],
    },
  });
  expect(JSON.stringify(answer.layout)).toContain('{"part":"Panel"}');
  expect(
    (answer.has as { capability: string }[]).map((each) => each.capability),
  ).toEqual(
    expect.arrayContaining(["video", "annotations", "transcripts", "contents"]),
  );
  // Each part it places says what it is for, and the Viewer's templates beside them.
  expect(answer).toMatchObject({
    parts: expect.arrayContaining([
      expect.objectContaining({
        name: "Panel",
        use: expect.stringMatching(/information panel/),
      }),
    ]),
    viewer: {
      templates: [
        { name: "Default", use: expect.stringMatching(/^Use it /) },
        { name: "Document", use: expect.stringMatching(/^Use it /) },
        { name: "Gallery", use: expect.stringMatching(/^Use it /) },
      ],
    },
  });
  // Its label and summary are about Rudolf Hess at Nuremberg: none of it comes back.
  const said = JSON.stringify(answer).split(address).join("");
  expect(said).not.toMatch(/Hess|Nuremberg|Sentencing|Defendants/i);
  expect(
    await call(page, "clover_suggest_layout", {
      resource: "javascript:alert(1)",
    }),
  ).toMatchObject({ ok: false, says: expect.stringMatching(/on the web/) });
});

test("lists all Clover handles, given nothing: the formats, then what is for research", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  const all = await call(page, "clover_suggest_layout");
  const names = (list: unknown) =>
    (list as { name: string }[]).map((each) => each.name);
  expect(all).toMatchObject({ ok: true, properties: { label: "Label" } });
  expect(names(all.modalities)).toEqual([
    "image",
    "video",
    "audio",
    "3d",
    "pdf",
    "text",
  ]);
  expect(names(all.research)).toEqual(
    expect.arrayContaining([
      "annotations",
      "compare",
      "transcripts",
      "search",
      "maps",
    ]),
  );
  // Each with what it is and the parts for it; the Viewer's templates beside them.
  expect(all.modalities).toContainEqual(
    expect.objectContaining({
      name: "3d",
      says: expect.stringMatching(/^3D: glTF models/),
      parts: ["Body", "Scene"],
    }),
  );
  expect(names((all.viewer as { templates: unknown }).templates)).toEqual([
    "Default",
    "Document",
    "Gallery",
  ]);
  // A need that is several things names them, each to ask for.
  const group = await call(page, "clover_suggest_layout", {
    needs: ["research"],
  });
  expect(names((group.handled as { covers: unknown }[])[0].covers)).toEqual(
    names(all.research),
  );
});

test("answers a research tool's needs with Clover's parts, what is the page's, and a component to save", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  const answer = await call(page, "clover_suggest_layout", {
    needs: [
      "compare multiple iiif manifests",
      "gallery to select items to compare",
      "faceted controls for metadata across collections",
      "lock zoom",
    ],
  });
  expect(answer).toMatchObject({ ok: true });
  expect(answer).not.toHaveProperty("unknown");
  const handled = answer.handled as {
    capability?: string;
    page?: string;
    parts: string[];
    code?: { part: string; prop: string; event?: string }[];
  }[];
  const of = (name: string) =>
    handled.find((each) => each.capability === name)!;
  // Facets are the page's index, their results what Items lays out.
  expect(of("discovery")).toMatchObject({
    page: expect.stringMatching(/the page's own index/),
    parts: ["Items"],
    code: [
      expect.objectContaining({ part: "Items", prop: "items" }),
      expect.objectContaining({ part: "Items", prop: "renderItem" }),
      expect.objectContaining({ prop: "onSelect", event: "clover-select" }),
    ],
  });
  // Never the Body's controls, for a facet's.
  expect(handled.map((each) => each.capability)).not.toContain("controls");
  expect(of("selection").page).toMatch(/a checkbox on each card/);
  // A callback with its event, and what React's is given: the handle itself.
  expect(of("sync").code).toEqual([
    expect.objectContaining({
      part: "Body",
      prop: "onReady",
      event: "clover-ready",
      react: "onReady(handle)",
    }),
  ]);
  // The layout is the comparison, a Root for each, to write as it is.
  const layout = answer.layout as { resources: string[] };
  expect(layout.resources).toHaveLength(2);
  expect(JSON.stringify(layout)).not.toContain("Split");
  const written = await call(page, "clover_compose_layout", layout);
  expect(written).toMatchObject({ ok: true, flavor: "react" });
  // React's code is a component, its default export, a file as it is.
  const code = written.code as string;
  expect(code).toMatch(/^import \* as Clover from "@nulib\/clover";\n/);
  expect(code).toContain("\nexport default function CloverLayout() {\n");
  expect(code.trimEnd().endsWith("\n}")).toBe(true);
  for (const address of layout.resources)
    expect(flat(code)).toContain(`<Clover.Root iiifContent="${address}"`);
  // The same needs as a user's own clauses, their words inflected or apart.
  const said = await call(page, "clover_suggest_layout", {
    needs: [
      "filter works by collection and subject",
      "tick up to four in a gallery to compare",
      "compare side by side",
      "zoom locked together",
    ],
  });
  expect(said).not.toHaveProperty("unknown");
  const found = (said.handled as { capability?: string }[]).map(
    (each) => each.capability,
  );
  expect(found).toEqual(
    expect.arrayContaining(["discovery", "selection", "compare", "sync"]),
  );
  // A collection there is a field of the index, and a zoom locked no image's.
  expect(found).not.toContain("collections");
  expect(found).not.toContain("image");
  expect(said.layout).toMatchObject({
    resources: layout.resources,
    parts: [
      { part: "Label" },
      { part: "Body", props: { collapseControls: "always" } },
      { part: "RequiredStatement" },
    ],
  });
});

test("compares resources side by side: suggested, written and previewed, each titled", async ({
  page,
  baseURL,
}) => {
  await open(page, "/docs/composing");
  expect(
    await call(page, "clover_suggest_layout", {
      needs: ["compare two manuscripts"],
    }),
  ).toMatchObject({
    ok: true,
    handled: expect.arrayContaining([
      expect.objectContaining({ capability: "compare" }),
    ]),
    notes: expect.arrayContaining([
      expect.stringMatching(/give the layout `resources`, two to four/),
    ]),
  });

  const resources = [
    `${baseURL}/mocks/paged/manifest.json`,
    `${baseURL}/mocks/navplace/manifest.json`,
  ];
  const layout = {
    resources,
    parts: [{ part: "Label" }, { part: "Body" }],
  };
  // Written, a Root for each, its title a heading, with the stylesheet its code loads.
  const written = await call(page, "clover_compose_layout", layout);
  expect(written).toMatchObject({
    ok: true,
    notes: [
      {
        level: "note",
        at: "parts[0]",
        says: "Gave this Label `as` h2, so each work's title is a heading.",
      },
      {
        level: "note",
        at: "css",
        says: expect.stringMatching(/^Save `css` as clover-layout\.css/),
      },
    ],
  });
  for (const address of resources)
    expect(flat(written.code as string)).toContain(
      `<Clover.Root iiifContent="${address}"`,
    );

  // Previewed, the answer says what it is over, and what it gave each for a title.
  expect(await call(page, "clover_preview_layout", { layout })).toEqual({
    ok: true,
    shows: "Label and Body, for 2 resources side by side",
    over: resources,
    where: expect.stringMatching(/^In the page's first example/),
    notes: [
      "Gave Label `as` h3: a heading titles each resource, side by side, under the level 2 heading before its frame.",
      "Gave Body headingLevel 4: under the layout's title.",
    ],
  });
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  const example = preview.getByRole("group", { name: "Example" });
  // It answered once both had loaded: each is there already, with no wait.
  const titles = example.getByRole("heading", { level: 3 });
  expect(await titles.allInnerTexts()).toEqual([
    expect.stringMatching(/White bicycles/),
    expect.stringMatching(/Michigan & Washington/),
  ]);
  const figures = example.getByRole("figure");
  await expect(figures).toHaveCount(2);
  await expect(figures.nth(0).getByRole("img").first()).toBeVisible();
  await expect(figures.nth(1).getByRole("img").first()).toBeVisible();
  // Its code is what was drawn, each address where it is read.
  await expect(preview.locator("code").first()).toContainText(
    '<Clover.Label as="h3" />',
  );

  // By keyboard: into the first resource's Body, then the second's, as they are shown.
  await preview
    .getByRole("button", { name: "Show this page's example" })
    .focus();
  const order: number[] = [];
  for (let tab = 0; tab < 60 && order.length < 2; tab++) {
    await page.keyboard.press("Tab");
    for (const at of [0, 1])
      if (
        order.at(-1) !== at &&
        (await figures
          .nth(at)
          .evaluate((figure) => figure.contains(document.activeElement)))
      )
        order.push(at);
  }
  expect(order).toEqual([0, 1]);

  // Side by side while there is room, one under the other on a narrow page (WCAG 1.4.10).
  const boxes = async () =>
    Promise.all(
      [0, 1].map(async (at) => (await figures.nth(at).boundingBox())!),
    );
  const [first, second] = await boxes();
  expect(second.x).toBeGreaterThan(first.x + first.width - 1);
  await page.setViewportSize({ width: 320, height: 640 });
  await expect
    .poll(async () => {
      const [upper, lower] = await boxes();
      return lower.y >= upper.y + upper.height && lower.x === upper.x;
    })
    .toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });

  expect(await violations(page)).toEqual([]);
});

/*
 * A resource made or reshaped by the agent, given whole, as JSON (Mat, 2026-12-12): shown
 * as it is given, its code declaring it, and never said back in the answer.
 */
test("previews a resource the agent made, as JSON, and writes it into the code", async ({
  page,
  baseURL,
}) => {
  await open(page, "/docs/composing");
  const catalog = await page.evaluate(
    async (address) => (await fetch(address)).json(),
    `${baseURL}/mocks/paged/manifest.json`,
  );
  const title = "Four pages, chosen";
  // Reshaped: four of the catalog's pages, each a view of its own (`individuals`), where
  // the catalog's `paged` would pair them.
  const made = {
    ...catalog,
    id: "https://iiif.example.org/made/manifest",
    label: { en: [title] },
    behavior: ["individuals"],
    items: catalog.items.slice(2, 6),
    structures: undefined,
  };
  const layout = {
    resource: made,
    parts: [
      { part: "Label", props: { as: "h2" } },
      { part: "Body" },
      { part: "Items" },
    ],
  };
  const answer = await call(page, "clover_preview_layout", { layout });
  expect(answer).toMatchObject({
    ok: true,
    shows: "Label, Body and Items",
    over: "the resource given as JSON",
  });
  expect(JSON.stringify(answer)).not.toContain(title);

  const preview = page.getByRole("group", { name: "Preview from your agent" });
  const example = preview.getByRole("group", { name: "Example" });
  await expect(
    example.getByRole("heading", { level: 2, name: title }),
  ).toBeVisible();
  await expect(
    example.getByRole("listbox", { name: "Items" }).getByRole("option"),
  ).toHaveCount(4);
  // Its code declares it, as a constant the module holds, and reads it where it is shown.
  const code = preview.locator("code").first();
  await expect(code).toContainText("const resource = {");
  await expect(code).toContainText("<Clover.Root iiifContent={resource}");

  expect(await violations(page)).toEqual([]);
});

/*
 * A Manifest the agent made for a gallery, its annotations in it (#488): read as it is
 * given, written into the code to keep, and previewed with each annotation opening its
 * region on its own Canvas.
 */
test("previews a gallery the agent made, each of its annotations opening its region", async ({
  page,
  baseURL,
}) => {
  await open(page, "/docs/composing");
  const catalog = await page.evaluate(
    async (address) => (await fetch(address)).json(),
    `${baseURL}/mocks/paged/manifest.json`,
  );
  /*
   * Three of the catalog's pages, each with commenting annotations on regions of it, an
   * annotation's title on its first line, at an address that answers nothing. Each
   * region, as a share of its page, is under the share of the Body it fills once
   * brought into view (below).
   */
  const at = "https://gallery.invalid/iiif/details";
  const pages = [
    {
      at: 3,
      annotations: [
        ["The heading", [0.2, 0.05, 0.3, 0.1]],
        ["The lower plate", [0.35, 0.6, 0.3, 0.25]],
      ],
    },
    {
      at: 4,
      annotations: [["The upper left corner", [0.05, 0.05, 0.25, 0.25]]],
    },
    {
      at: 6,
      annotations: [
        ["The middle", [0.35, 0.35, 0.3, 0.3]],
        ["The foot", [0.4, 0.8, 0.2, 0.15]],
      ],
    },
  ] as const;
  const canvases = pages.map(({ at: index }) => catalog.items[index]);
  const gallery = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${at}/manifest.json`,
    type: "Manifest",
    label: { en: ["Details of a catalog"] },
    behavior: ["individuals"],
    items: pages.map(({ annotations }, index) => {
      const canvas = canvases[index];
      const id = `${at}/canvas/${index + 1}`;
      const [painted] = canvas.items;
      return {
        ...canvas,
        id,
        // As a gallery's Canvas has none here: the Body opens on its image.
        placeholderCanvas: undefined,
        items: [
          {
            ...painted,
            id: `${id}/painting`,
            items: [{ ...painted.items[0], id: `${id}/image`, target: id }],
          },
        ],
        annotations: [
          {
            id: `${id}/annotations`,
            type: "AnnotationPage",
            items: annotations.map(([words, [x, y, w, h]], n) => ({
              id: `${id}/annotation/${n + 1}`,
              type: "Annotation",
              motivation: "commenting",
              body: {
                type: "TextualBody",
                format: "text/plain",
                language: "en",
                value: `${words}\nWhat the annotation says of it.`,
              },
              target: `${id}#xywh=${[
                x * canvas.width,
                y * canvas.height,
                w * canvas.width,
                h * canvas.height,
              ]
                .map(Math.round)
                .join(",")}`,
            })),
          },
        ],
      };
    }),
  };
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("gallery.invalid")) asked.push(request.url());
  });

  // Read as it is given, as an object or its text.
  for (const resource of [gallery, JSON.stringify(gallery)])
    expect(
      await call(page, "clover_suggest_layout", { resource }),
    ).toMatchObject({
      ok: true,
      resource: {
        untrusted: true,
        structure: {
          containers: { Canvas: 3 },
          painting: { image: 3 },
          annotations: { embedded: 5, motivations: ["commenting"] },
        },
      },
    });
  const suggestion = (await call(page, "clover_suggest_layout", {
    resource: gallery,
  })) as { layout: Record<string, unknown> };
  const layout = { ...suggestion.layout, resource: gallery };

  // Written into the code to keep: in React, a constant the module declares; in HTML,
  // its JSON in the Root's `iiif-content`.
  const react = (await call(page, "clover_compose_layout", layout)) as {
    code: string;
  };
  expect(react.code).toContain("const resource = {");
  expect(flat(react.code)).toContain("<Clover.Root iiifContent={resource}");
  const html = (await call(page, "clover_compose_layout", {
    ...layout,
    flavor: "html",
  })) as { code: string };
  const content = /<clover-root\s+iiif-content='([^']*)'/.exec(html.code);
  expect(JSON.parse(content![1].replaceAll("&amp;", "&"))).toEqual(gallery);

  const answer = await call(page, "clover_preview_layout", {
    layout,
    reveal: true,
  });
  expect(answer).toMatchObject({
    ok: true,
    over: "the resource given as JSON",
  });
  const example = page
    .getByRole("group", { name: "Preview from your agent" })
    .getByRole("group", { name: "Example" });
  const figure = example.locator("figure.clover-canvas");
  await expect(figure).toHaveAttribute("data-status", "ready");
  await example
    .locator(".clover-sections-button", { hasText: "Annotations" })
    .click();
  const items = example.getByRole("navigation", { name: "Items" });
  for (const [index, { annotations }] of pages.entries())
    for (const [words] of annotations) {
      const entry = example.locator(".clover-annotations-entry", {
        hasText: words,
      });
      await entry.click();
      await expect(entry).toHaveAttribute("data-selected", "true");
      // Its own Canvas, and its own region on it, picked.
      await expect(items).toContainText(`Item ${index + 1} of 3`);
      const picked = figure.locator(
        ".clover-canvas-overlays input[type=radio]:checked",
      );
      await expect(picked).toHaveAttribute(
        "aria-label",
        new RegExp(`^${words}\\n`),
      );
      // Brought into view: inside the Body, and larger than the whole page shows it.
      await expect
        .poll(async () => {
          const body = (await figure.boundingBox())!;
          const region = (await picked.locator("..").boundingBox())!;
          return (
            region.x >= body.x - 1 &&
            region.y >= body.y - 1 &&
            region.x + region.width <= body.x + body.width + 1 &&
            region.y + region.height <= body.y + body.height + 1 &&
            Math.max(region.width / body.width, region.height / body.height) >
              0.4
          );
        })
        .toBe(true);
    }
  // Its own address answers nothing, and was never asked.
  expect(asked).toEqual([]);
  expect(await violations(page)).toEqual([]);
});

test("says when a preview's resource could not be loaded, or its layout does not hold", async ({
  page,
  baseURL,
}) => {
  await open(page, "/docs/composing");
  const address = `${baseURL}/mocks/none/manifest.json`;
  expect(
    await call(page, "clover_preview_layout", {
      layout: { resource: address, parts: [{ part: "Body" }] },
    }),
  ).toMatchObject({
    ok: true,
    over: address,
    loaded: false,
    notes: [
      expect.stringMatching(/^Gave Body headingLevel 3:/),
      expect.stringMatching(/^A resource could not be loaded/),
    ],
  });
  // The preview is there all the same, saying why, for the user to see.
  await expect(
    page.getByRole("group", { name: "Preview from your agent" }),
  ).toBeVisible();
  expect(
    await call(page, "clover_preview_layout", {
      layout: { parts: [{ part: "Itms" }] },
    }),
  ).toMatchObject({
    ok: false,
    issues: [{ at: "parts[0].part" }],
  });
  // Nor is anything it is given that it does not take passed over, in the layout or beside.
  expect(
    await call(page, "clover_preview_layout", {
      layout: { parts: [{ part: "Body", caption: "A bus" }] },
    }),
  ).toMatchObject({ ok: false, issues: [{ at: "parts[0].caption" }] });
  expect(
    await call(page, "clover_preview_layout", {
      parts: [{ part: "Body" }],
      template: "Gallery",
    }),
  ).toMatchObject({
    ok: false,
    issues: [
      { at: "parts", says: expect.stringMatching(/It goes in `layout`/) },
      { at: "template" },
    ],
  });
  // A need that is several things is asked for by one of them.
  expect(
    await call(page, "clover_preview_layout", { capability: "research" }),
  ).toMatchObject({
    ok: false,
    says: expect.stringMatching(/^"research" is several things\. Give one: /),
  });
});

test("previews a part's page's own part, and gives the page's example back by keyboard", async ({
  page,
}) => {
  await open(page, "/docs/primitives/rights");
  expect(await call(page, "clover_preview_layout")).toMatchObject({
    ok: true,
    shows: "Rights",
    page: "Rights",
    sample: "paged",
  });
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  await expect(preview).toBeVisible();
  await expect(
    preview
      .getByRole("group", { name: "Example" })
      .getByRole("link", { name: /rightsstatements\.org/ }),
  ).toBeVisible();
  await expect(preview.locator("code").first()).toContainText(
    "<Clover.Rights />",
  );
  await expect(page.locator('[role="status"]').last()).toHaveText(
    "Your agent's preview, Rights, is in the page's first example.",
  );

  // By keyboard: to the way back, and back.
  const back = preview.getByRole("button", {
    name: "Show this page's example",
  });
  const box = await back.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(24);
  await page.locator("body").focus();
  for (let tab = 0; tab < 80; tab++) {
    if (await back.evaluate((element) => element === document.activeElement))
      break;
    await page.keyboard.press("Tab");
  }
  await expect(back).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(preview).toHaveCount(0);
  // Focus to the frame, where the example came back.
  await expect
    .poll(() =>
      page.evaluate(() => document.activeElement?.tagName.toLowerCase()),
    )
    .toBe("figure");
  await expect(page.locator('[role="status"]').last()).toHaveText(
    "The page's own example is back.",
  );
});

test("previews an agent's layout, brought into view without moving focus", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  expect(
    await call(page, "clover_preview_layout", {
      reveal: true,
      layout: {
        parts: [
          { part: "Label", props: { as: "h2" } },
          { part: "Body" },
          {
            element: "aside",
            children: [{ part: "Items", props: { layout: "grid" } }],
          },
        ],
      },
    }),
  ).toMatchObject({ ok: true, shows: "Label, Body and Items" });
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  await expect(preview).toBeInViewport();
  const example = preview.getByRole("group", { name: "Example" });
  await expect(
    example.getByRole("heading", { level: 2, name: /White bicycles/ }),
  ).toBeVisible();
  await expect(example.getByRole("listbox", { name: "Items" })).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(
    "BODY",
  );

  // axe, on the preview: no serious or critical violations.
  expect(await violations(page)).toEqual([]);
});

test("previews what sits beside the Body with its toggle, shut by a press or a drag", async ({
  page,
}) => {
  await open(page, "/docs/annotations");
  expect(await call(page, "clover_preview_layout", {})).toMatchObject({
    ok: true,
    shows: "Split, SplitPane, Body, PanelToggle, SplitHandle and Annotations",
  });
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  const example = preview.getByRole("group", { name: "Example" });
  // The pane's toggle is among the Body's controls, naming the pane.
  const toggle = example.getByRole("button", { name: "More information" });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const id = await toggle.getAttribute("aria-controls");
  const pane = page.locator(`[id="${id}"]`);
  await expect(pane.getByRole("list").first()).toBeVisible();

  // A press shuts it, and another opens it again (WCAG 2.5.7: a press does what a drag does).
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(pane).toBeHidden();
  await expect(example.getByRole("separator")).toBeHidden();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(pane).toBeVisible();
  // Opened, it slides in, and its handle with it: wait until it is in place (no
  // `data-shutting`), so the handle is pressed where it rests.
  await expect(pane).not.toHaveAttribute("data-shutting");

  // The handle dragged past half the pane's narrowest shuts it, focus going to the toggle.
  const handle = example.getByRole("separator");
  const box = (await handle.boundingBox())!;
  const width = (await pane.boundingBox())!.width;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + width, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(pane).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();

  // React's code holds whether it is open; HTML's toggle keeps it itself.
  const react = await preview
    .locator('[data-code-flavor="react"]')
    .first()
    .textContent();
  expect(react).toContain("useState(true)");
  expect(react).toContain("hidden={!open}");
  const html = await preview
    .locator('[data-code-flavor="web-components"]')
    .first()
    .textContent();
  expect(html).toContain('<clover-panel-toggle controls="annotations-pane">');
  expect(html).not.toContain("hidden");

  // axe, on the preview: no serious or critical violations.
  expect(await violations(page)).toEqual([]);
});

test("previews a Panel opened on the section a layout names, another shown as it is chosen", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  expect(
    await call(page, "clover_preview_layout", {
      layout: {
        parts: [
          { part: "Body" },
          {
            part: "Panel",
            props: { sections: ["about", "contents"], value: "contents" },
          },
        ],
      },
    }),
  ).toMatchObject({ ok: true });
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  const contents = preview.getByRole("tab", { name: "Contents" });
  const about = preview.getByRole("tab", { name: "About" });
  // Open where the layout says, as its element opens there.
  await expect(contents).toHaveAttribute("aria-selected", "true");
  // And another section as its tab is pressed: drawn with `value`, as the layout names it,
  // the Panel would hold the one it opened on, so it is drawn with `defaultValue`.
  await about.click();
  await expect(about).toHaveAttribute("aria-selected", "true");
  await expect(contents).toHaveAttribute("aria-selected", "false");
  await expect(preview.getByRole("tabpanel", { name: "About" })).toBeVisible();
  // By the keyboard too: the arrow keys move between the tabs.
  await about.focus();
  await page.keyboard.press("ArrowRight");
  await expect(contents).toHaveAttribute("aria-selected", "true");
});

/*
 * What React's code for a layout holds as state (`write.ts`), the preview holds too: a
 * Panel closed by its own button, and an Inset expanded as it is pressed.
 */
test("previews a Panel its own button closes, and an Inset a press expands", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  expect(
    await call(page, "clover_preview_layout", {
      layout: {
        parts: [
          {
            part: "Body",
            children: [{ part: "PanelToggle", props: { controls: "info" } }],
          },
          {
            part: "Panel",
            props: { id: "info", sections: ["about"], closable: true },
          },
        ],
      },
    }),
  ).toMatchObject({ ok: true });
  const toggle = preview.getByRole("button", { name: "More information" });
  const close = preview.getByRole("button", {
    name: "Close information panel",
  });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // Closed, focus goes to the toggle that opens it again (WCAG 2.4.3).
  await close.focus();
  await page.keyboard.press("Enter");
  await expect(close).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(close).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  // With no toggle, the Panel itself goes.
  expect(
    await call(page, "clover_preview_layout", {
      layout: {
        parts: [
          { part: "Body" },
          { part: "Panel", props: { sections: ["about"], closable: true } },
        ],
      },
    }),
  ).toMatchObject({ ok: true });
  await expect(toggle).toHaveCount(0);
  await close.click();
  await expect(close).toBeHidden();

  // An Inset shows what it holds small, in a box, until it is pressed: then as it is.
  expect(
    await call(page, "clover_preview_layout", {
      layout: {
        parts: [
          {
            part: "Inset",
            props: { label: "Expand thumbnail" },
            children: [{ part: "Thumbnail" }],
          },
          { part: "Body" },
        ],
      },
    }),
  ).toMatchObject({ ok: true });
  const expand = preview.getByRole("button", { name: "Expand thumbnail" });
  await expect(preview.locator(".clover-inset")).toHaveCount(1);
  await expand.focus();
  await page.keyboard.press("Enter");
  await expect(expand).toHaveCount(0);
  await expect(preview.locator(".clover-inset")).toHaveCount(0);
  await expect(preview.locator(".clover-thumbnail")).toBeVisible();
});

/* A story scrolls in a window of its own there, as the docs' bar is held over their page's. */
test("previews a story, whose picture stays as its passages are scrolled to by keyboard", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  const told = (words: string, target?: string) => ({
    part: "Passage",
    ...(target && { props: { target } }),
    children: [{ part: "Value", props: { as: "p", value: words } }],
  });
  const answer = (await call(page, "clover_preview_layout", {
    layout: {
      resource: "/mocks/navplace/manifest.json",
      parts: [
        { part: "Label" },
        { part: "Body" },
        told("A bus waits at a corner in Chicago."),
        told("Its number is on its side.", "#xywh=400,400,800,600"),
        told("Then the whole street again."),
      ],
    },
    reveal: true,
  })) as { ok: boolean };
  expect(answer.ok).toBe(true);
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  const story = preview.getByRole("group", { name: "Story" });
  const passages = story.locator(".clover-passage");
  await expect(passages.first()).toHaveAttribute("data-current", "true");
  await story.focus();
  await page.keyboard.press("End");
  await expect(passages.last()).toHaveAttribute("data-current", "true");
  await expect(story).toBeFocused();
  // The picture is in the window still, at its top.
  const [window, picture] = await Promise.all([
    story.boundingBox(),
    story.locator(".clover-body").boundingBox(),
  ]);
  expect(picture!.y).toBeGreaterThanOrEqual(window!.y - 1);
  expect(picture!.y + picture!.height).toBeLessThanOrEqual(
    window!.y + window!.height + 1,
  );
  expect(await violations(page)).toEqual([]);
});

test("previews a ReadMore, whose button opens all it holds", async ({
  page,
}) => {
  await open(page, "/docs/composing");
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  const more = preview.getByRole("button", { name: "Read more" });
  const less = preview.getByRole("button", { name: "Read less" });
  const text = preview.locator(".clover-read-more > :first-child");
  const height = async () => (await text.boundingBox())!.height;
  // Cut short by the layout itself, as the note on several says to write it: it has no
  // CSS of the page's.
  const props = { style: { maxHeight: "3em", overflow: "hidden" } };
  const value = (words: string) => ({ value: words.repeat(40) });
  // One element that holds several, a part by itself, and one that waits for the resource.
  for (const child of [
    {
      element: "div",
      props,
      children: [
        { part: "Value", props: value("In brown ink. ") },
        { part: "Value", props: value("Folded in four. ") },
      ],
    },
    { part: "Value", props: { ...value("In brown ink. "), ...props } },
    { part: "Metadata", props },
  ]) {
    const answer = (await call(page, "clover_preview_layout", {
      layout: {
        parts: [{ part: "Body" }, { part: "ReadMore", children: [child] }],
      },
    })) as { ok: boolean; notes: string[] };
    expect(answer.ok).toBe(true);
    expect(answer.notes.filter((each) => each.includes("ReadMore"))).toEqual(
      [],
    );
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(more).toHaveAttribute(
      "aria-controls",
      (await text.getAttribute("id"))!,
    );
    const cut = await height();
    // Pressed by keyboard, it keeps the focus (WCAG 2.1.1, 2.4.3).
    await more.focus();
    await page.keyboard.press("Enter");
    await expect(less).toHaveAttribute("aria-expanded", "true");
    await expect(less).toBeFocused();
    expect(await height()).toBeGreaterThan(cut);
    expect(await violations(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(more).toBeFocused();
    expect(await height()).toBe(cut);
  }
});

test("previews on AI + MCP, in the page's first example", async ({ page }) => {
  await open(page, "/docs/agents");
  expect(
    await call(page, "clover_preview_layout", { capability: "metadata" }),
  ).toMatchObject({ ok: true, shows: "Metadata" });
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  await expect(preview.locator("dl").first()).toBeVisible();
  await preview
    .getByRole("button", { name: "Show this page's example" })
    .click();
  await expect(preview).toHaveCount(0);
  // Present's example again: Hokusai's Thirty-six Views of Mount Fuji in the Gallery, its
  // title under Present's `h2`.
  await expect(
    page.getByRole("group", { name: "Example" }).getByRole("heading", {
      name: "Thirty-six Views of Mount Fuji",
      level: 3,
    }),
  ).toBeVisible({ timeout: 20_000 });

  // Another of the page's examples chosen, while a preview has the place of Present's:
  // choosing one puts the preview away, so Present shows what was chosen, James Turner's
  // AnnotationPage in the Gallery.
  expect(
    await call(page, "clover_preview_layout", { capability: "metadata" }),
  ).toMatchObject({ ok: true, shows: "Metadata" });
  await expect(preview.locator("dl").first()).toBeVisible();
  const examples = page.getByRole("radiogroup", { name: "Example" });
  await examples.locator("label", { hasText: "James Turner" }).click();
  await expect(
    examples.getByRole("radio", { name: /^James Turner/ }),
  ).toBeChecked();
  await expect(preview).toHaveCount(0);
  await expect(
    page.getByRole("group", { name: "Example" }).getByRole("heading", {
      name: "James Turner",
      exact: true,
      level: 3,
    }),
  ).toBeVisible({ timeout: 20_000 });
});

test("shows the example chosen on AI + MCP in each place Clover is used", async ({
  page,
}) => {
  await open(page, "/docs/agents");
  const examples = page.getByRole("radiogroup", { name: "Example" });
  const pictured = (name: string) =>
    examples.locator("label", { hasText: name }).locator("img");
  // Each of Use Clover MCP's cards has a scene, of a place of its own.
  const scenes = page.locator("[data-scene]");
  await expect(scenes).toHaveCount(4);
  expect(
    await scenes.evaluateAll((all) =>
      all.map((scene) => scene.getAttribute("data-scene")),
    ),
  ).toEqual(["conversation", "page", "docs", "server"]);
  // Hokusai's until another is chosen: the picker's own picture, so it loads once.
  const hokusai = await pictured("Hokusai").getAttribute("src");
  expect(hokusai).toBeTruthy();
  for (const scene of await scenes.all())
    await expect(scene.locator("img")).toHaveAttribute("src", hokusai!);
  await examples.locator("label", { hasText: "James Turner" }).click();
  const turner = await pictured("James Turner").getAttribute("src");
  expect(turner).not.toBe(hokusai);
  for (const scene of await scenes.all())
    await expect(scene.locator("img")).toHaveAttribute("src", turner!);

  // A scene is decoration: no part of what is read, and nothing in it takes focus
  // (WCAG 1.1.1, 2.1.1), so a card reads as its title, its words and its link.
  for (const scene of await scenes.all()) {
    await expect(scene).toHaveAttribute("aria-hidden", "true");
    await expect(scene.locator("img")).toHaveAttribute("alt", "");
    await expect(
      scene.locator("a, button, input, select, textarea, [tabindex]"),
    ).toHaveCount(0);
  }
  const card = page
    .getByRole("heading", { name: /Add Clover to Claude or ChatGPT\./ })
    .locator("xpath=ancestor::article[1]");
  const read = await card.ariaSnapshot();
  expect(read).toContain("Add Clover to Claude or ChatGPT.");
  expect(read).toContain("Add it to Claude or ChatGPT");
  expect(read).not.toContain("Preview a Clover layout");
  // Its action word under the hero's stroke, which is no part of what is read: the
  // heading reads whole, its label first, in whatever case its style sets.
  await expect(
    card.getByRole("heading", {
      name: /^For research\s*: Add Clover to Claude or ChatGPT\.$/i,
    }),
  ).toBeVisible();
  await expect(card.locator("h3 [aria-hidden='true']")).toHaveCount(1);
});

test("shows an example chosen before AI + MCP's scripts have run", async ({
  page,
}) => {
  // A radio works as soon as the page is read, and its scripts may take a while to come.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () =>
      document
        .querySelector<HTMLInputElement>("input[value='turner']")
        ?.click(),
    );
  });
  await open(page, "/docs/agents");
  await expect(
    page
      .getByRole("radiogroup", { name: "Example" })
      .getByRole("radio", { name: /^James Turner/ }),
  ).toBeChecked();
  await expect(
    page.getByText("What do the students' signs say", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("Where's Mount Fuji", { exact: false }),
  ).toBeHidden();
});

test("previews the Viewer on its page, and refuses a page with no example", async ({
  page,
}) => {
  await open(page, "/docs/viewer");
  expect(await call(page, "clover_preview_layout")).toMatchObject({
    ok: true,
    shows: "the Viewer",
    page: "Viewer",
  });
  // The Viewer's title, a level under the page's; About repeats the label further down.
  await expect(
    page
      .getByRole("group", { name: "Preview from your agent" })
      .getByRole("heading", { name: /White bicycles/, level: 2 }),
  ).toBeVisible();

  // A template's own page shows the Viewer in that template.
  await open(page, "/docs/viewer/document");
  expect(await call(page, "clover_preview_layout")).toMatchObject({
    ok: true,
    shows: "the Viewer (Document)",
    page: "Viewer",
  });
  await expect(
    page.getByRole("group", { name: "Preview from your agent" }),
  ).toBeVisible();

  // Root's page shows a Root of the parts every view has.
  await open(page, "/docs/root");
  expect(await call(page, "clover_preview_layout")).toMatchObject({
    ok: true,
    shows: "Label, Body and Items",
    page: "Root",
  });

  await open(page, "/docs/styling");
  expect(
    await call(page, "clover_preview_layout", { capability: "3d" }),
  ).toMatchObject({
    ok: false,
    says: expect.stringMatching(/no example to draw in/),
  });
});

test("previews in the example the page shows, its titles under the heading before it", async ({
  page,
}) => {
  // Composing's first example sits under "A layout of your own", an h2: its titles are h3s.
  await open(page, "/docs/composing");
  expect(
    await call(page, "clover_preview_layout", {
      layout: {
        parts: [{ part: "Label" }, { part: "Body" }, { part: "Panel" }],
      },
    }),
  ).toMatchObject({
    ok: true,
    notes: expect.arrayContaining([
      "Gave Label `as` h3: a heading titles what is shown, under the level 2 heading before its frame.",
      "Gave Body and Panel headingLevel 4: under the layout's title.",
    ]),
  });
  const preview = page.getByRole("group", { name: "Preview from your agent" });
  await expect(preview.getByRole("heading", { level: 3 })).toHaveCount(1);
  await expect(
    preview.getByRole("heading", { level: 4 }).first(),
  ).toBeVisible();
  await expect(preview.getByRole("heading", { level: 2 })).toHaveCount(0);

  // Get started keeps every setup's example, showing the one chosen: the preview goes there.
  await open(page, "/docs");
  await page.getByRole("radio", { name: /Web components \(npm\)/ }).check();
  expect(
    await call(page, "clover_preview_layout", {
      layout: { parts: [{ part: "Label" }, { part: "Body" }] },
    }),
  ).toMatchObject({ ok: true });
  await expect(
    page.getByRole("group", { name: "Preview from your agent" }),
  ).toBeVisible();
});
