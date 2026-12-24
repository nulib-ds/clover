import { describe, expect, it } from "vitest";

import { planPreview } from "docs/lib/compose/preview";
import { publishedAddress } from "docs/lib/live-code";
import { RESOURCES } from "docs/lib/part-demo-resources";

import { preview } from "../../packages/clover/mcp/src/preview";
import { viewOf } from "../../packages/clover/mcp/src/view";
import type { Issue } from "docs/lib/compose/layout";

import { CALLS, type Call } from "./agents-calls";
import { local } from "./agents-read";
import { madeOf, pagedOf, shownOf, toldOf } from "./agents-shown";

/*
 * AI + MCP draws what Clover's MCP server shows for each of its calls
 * (`agents-shown.ts`): the same layout, made the same way, held here to the server's own
 * preview (`packages/clover/mcp/src/preview.ts`) where the host shows MCP Apps. Every
 * call the page makes is held (`CALLS`), over the copies of its examples' resources the
 * build reads (`agents-read.ts`), and each way a call can go besides, over this site's
 * mocks, read from their files: a resource alone, what is asked of one, words to search,
 * several side by side, one made for the conversation, a look asked for, annotations
 * that lead, at a region and at a time, a story told across resources, a Manifest made
 * of them with its parts as their annotations, beside each, and the same story as one
 * page across their own Manifests, in a layout given.
 */

const SITE = publishedAddress("").replace(/\/mocks\/$/, "");
const mock = (name: keyof typeof RESOURCES) =>
  publishedAddress(RESOURCES[name]);

/** The call as the server takes it: one made for the conversation, given whole. */
async function asServerTakes(call: Call) {
  if (call.page) {
    const { page, ...rest } = call;
    const issues: Issue[] = [];
    const manifests = await Promise.all(
      page.of.map(async (address) => (await local(address)).json()),
    );
    const story = pagedOf(page, manifests, issues);
    if (issues.length) throw new Error(issues[0].says);
    return { ...rest, resource: story };
  }
  if (call.told) {
    const { told, ...rest } = call;
    const issues: Issue[] = [];
    const manifests = await Promise.all(
      told.of.map(async (address) => (await local(address)).json()),
    );
    const story = toldOf(told, manifests, issues);
    if (issues.length) throw new Error(issues[0].says);
    return { ...rest, resource: story };
  }
  if (!call.made) return call;
  const { made, ...rest } = call;
  const manifests = await Promise.all(
    made.of.map(async (address) => (await local(address)).json()),
  );
  return { ...rest, resource: madeOf(made, manifests) };
}

/** What the page draws, as the server's app would show it: the view of its plan. */
async function drawn(call: Call) {
  const shown = await shownOf(call, { fetch: local, base: SITE, level: 2 });
  if (!shown.ok) throw new Error(shown.says);
  // The page wears the look on the layout, where the server gives it to the app's page.
  const layout = { ...shown.layout };
  delete layout.styling;
  const planned = planPreview({ layout }, "", 2, "own");
  if (!planned.ok) throw new Error(planned.says);
  // The page draws the layout as it is given, spaced as it is drawn: its title is made a
  // heading here, as the server makes it one.
  expect(planned.plan.layout).toEqual(layout);
  const view = viewOf(planned.plan.tree);
  // Of several side by side, each is named and numbered as the page has it (`Beside`,
  // `DrawnLayout.tsx`).
  shown.names?.forEach((name, at) => {
    const box = view.elements[0].children![at];
    box.attrs = { ...box.attrs, "data-number": name };
    const [root] = box.children!;
    root.attrs = { ...root.attrs, "aria-label": name };
  });
  return { view, look: shown.look };
}

async function served(call: Call) {
  const previewed = await preview(await asServerTakes(call), {
    fetch: local,
    apps: true,
  });
  if (!previewed.ok) throw new Error(previewed.says);
  return { view: previewed.view, look: previewed.styling };
}

/** A story as one page across two Manifests, walked part by part in a layout given. */
const WALKING: Call = {
  page: {
    label: "A story",
    of: [mock("tagging"), mock("navplace")],
    annotations: [
      {
        canvas: 1,
        region: [100, 100, 400, 300],
        text: "A region.",
        language: "en",
      },
      {
        canvas: 2,
        region: [600, 400, 300, 200],
        text: "Another, in the next.",
        language: "en",
      },
    ],
  },
  layout: {
    parts: [
      {
        element: "header",
        props: { style: { display: "flex", gap: "1rem" } },
        children: [
          {
            element: "div",
            children: [
              {
                part: "Label",
                props: { as: "h2", label: { en: ["A story"] } },
              },
              { part: "Label", props: { as: "h3", keep: true } },
            ],
          },
          { part: "Items", props: { of: "annotations", layout: "pager" } },
        ],
      },
      { part: "Body", props: { animateAnnotations: true } },
      { part: "Annotations", props: { headingLevel: 3 } },
    ],
  },
};

/** What is asked of a recording, and an annotation at a time in it. */
const TIMED: Call = {
  resource: mock("audio"),
  needs: ["captions"],
  annotations: [
    {
      canvas: 1,
      time: [181, 194.58],
      text: "A moment.",
      language: "en",
    },
  ],
};

const CASES: Record<string, Call> = {
  "a resource alone": { resource: mock("paged") },
  "what is asked of one": {
    resource: mock("transcripts"),
    needs: ["captions"],
  },
  "words to search": { resource: mock("paged"), search: "bicycle" },
  "several side by side": { resources: [mock("paged"), mock("tagging")] },
  "one made for the conversation": {
    made: { label: "Two views", of: [mock("tagging"), mock("navplace")] },
  },
  "a look asked for": {
    made: { label: "Two views", of: [mock("tagging"), mock("navplace")] },
    styling: { accent: "#4e2a84" },
  },
  "annotations that lead": {
    resource: mock("tagging"),
    annotations: [
      {
        canvas: 1,
        region: [100, 100, 400, 300],
        text: "A region.",
        language: "en",
      },
    ],
  },
  "a story told across resources, its parts beside each": {
    told: {
      label: "A story",
      of: [mock("tagging"), mock("navplace")],
      annotations: [
        {
          canvas: 1,
          region: [100, 100, 400, 300],
          text: "A region.",
          language: "en",
        },
        {
          canvas: 2,
          region: [600, 400, 300, 200],
          text: "Another, in the next.",
          language: "en",
        },
      ],
    },
    needs: ["annotations"],
  },
  "a story across resources' own Manifests, in a layout given": WALKING,
  "what is asked, and an annotation at a time": TIMED,
  ...Object.fromEntries(
    Object.entries(CALLS).map(([key, call]) => [
      `the page's own, ${key}`,
      call,
    ]),
  ),
};

describe("AI + MCP's results", () => {
  for (const [name, call] of Object.entries(CASES))
    it(`draws what the server shows: ${name}`, async () => {
      expect(await drawn(call)).toEqual(await served(call));
    });

  it("levels the titles under the heading a result sits under", async () => {
    const shown = await shownOf(CALLS.story, {
      fetch: local,
      base: SITE,
      level: 3,
    });
    if (!shown.ok) throw new Error(shown.says);
    expect(JSON.stringify(shown.layout)).toContain('"as":"h3"');
    const alone = await shownOf(
      { resource: mock("paged") },
      { fetch: local, base: SITE, level: 4 },
    );
    if (!alone.ok) throw new Error(alone.says);
    expect(alone.layout).toMatchObject({
      viewer: { props: { headingLevel: 4 } },
    });
    // A layout given titles at 2, as a conversation's frame does: each a level lower here.
    const walked = await shownOf(WALKING, {
      fetch: local,
      base: SITE,
      level: 3,
    });
    if (!walked.ok) throw new Error(walked.says);
    expect(walked.layout).toMatchObject({
      parts: [
        {
          element: "header",
          children: [
            {
              children: [
                { part: "Label", props: { as: "h3" } },
                { part: "Label", props: { as: "h4" } },
              ],
            },
            { part: "Items" },
          ],
        },
        { part: "Body" },
        { part: "Annotations", props: { headingLevel: 4 } },
      ],
    });
  });

  it("tells a story across Manifests, each part naming its own", async () => {
    const shown = await shownOf(WALKING, {
      fetch: local,
      base: SITE,
      level: 2,
    });
    if (!shown.ok) throw new Error(shown.says);
    const page = JSON.parse(shown.layout.resource ?? "{}");
    expect(page).toMatchObject({
      type: "AnnotationPage",
      label: { en: ["A story"] },
    });
    expect(
      page.items.map(
        (item: { target: { source: { partOf: { id: string }[] } } }) =>
          item.target.source.partOf[0].id,
      ),
    ).toEqual([mock("tagging"), mock("navplace")]);
  });

  it("reads this site's mocks from the site it is on", async () => {
    const asked: string[] = [];
    const recorded: typeof globalThis.fetch = async (input, init) => {
      const url = String(input);
      asked.push(url);
      return local(url.replace("http://localhost:3000", SITE), init);
    };
    const shown = await shownOf(TIMED, {
      fetch: recorded,
      base: "http://localhost:3000",
      level: 3,
    });
    expect(shown.ok).toBe(true);
    expect(asked).toEqual(
      expect.arrayContaining([
        "http://localhost:3000/mocks/hindenburg/manifest.json",
      ]),
    );
  });
});
