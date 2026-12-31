/*
 * Every title Clover MCP gives says what it holds, and none is generic (Mat, 2026-12-30:
 * "label things more clearly what they actually are", then "make this a rule for clover
 * mcp. no generic titling."; `AGENTS.md`, "Titles"). A new thing it titles, or lets an
 * assistant title, gets its case here.
 */
import { readFileSync, readdirSync } from "node:fs";
import { exportLayout } from "docs/lib/compose/export";
import { describe, expect, it } from "vitest";
import {
  CONTEXT_LEFT,
  NO_CONTEXT,
  TITLED_BY_ITEMS,
  TITLED_BY_WORK,
  TITLE_LEFT,
  preview,
} from "./preview";
import { instructions } from "./server";
import type { ViewElement } from "./wire";

const SEA = [
  "The Gulf Stream",
  "The Water Fan",
  "Stowing Sail",
  "Breaking Storm, Coast of Maine",
  "After the Hurricane, Bahamas",
];
const WOODS = [
  "Casting",
  "The Rise",
  "A Good Pool",
  "The End of the Day",
  "Netting",
];
const addressOf = (label: string) =>
  `https://iiif.example.org/${encodeURIComponent(label)}/manifest.json`;

/** Each work by its address: a Manifest of one Canvas, under its own label. */
const fetch = (async (input: RequestInfo | URL) => {
  const address = input instanceof Request ? input.url : String(input);
  const label = [...SEA, ...WOODS].find((each) => addressOf(each) === address);
  return label
    ? new Response(
        JSON.stringify({
          "@context": "http://iiif.io/api/presentation/3/context.json",
          id: address,
          type: "Manifest",
          label: { en: [label] },
          items: [
            { id: `${address}/1`, type: "Canvas", width: 800, height: 600 },
          ],
        }),
        { headers: { "content-type": "application/json" } },
      )
    : new Response("", { status: 404 });
}) as typeof globalThis.fetch;

const shown = async (input: Record<string, unknown>) => {
  const previewed = await preview(input, { fetch, apps: true });
  if (!previewed.ok) throw new Error(JSON.stringify(previewed));
  const [{ attrs }] = previewed.view!.elements;
  return {
    answer: previewed.answer as {
      annotations?: { titled?: string; listedUnder?: string };
      layout?: { title?: string };
      notes: string[];
    },
    content: attrs!["iiif-content"],
  };
};
const gallery = async (labels: string[], more = {}) => {
  const { answer, content } = await shown({
    resources: labels.map(addressOf),
    ...more,
  });
  return { answer, label: JSON.parse(content).label };
};
const noted = async (more = {}) => {
  const { answer, content } = await shown({
    resource: addressOf(SEA[0]),
    annotations: [
      { text: "Sharks circle the boat.", region: [80, 300, 200, 100] },
      { text: "A ship on the horizon.", region: [20, 20, 90, 60] },
    ],
    ...more,
  });
  return { answer, label: JSON.parse(content).label };
};

describe("a gallery made of resources", () => {
  it("is titled by the call", async () => {
    const title = "Winslow Homer's watercolors";
    const { answer, label } = await gallery(SEA, { title });
    expect(label).toEqual({ none: [title] });
    expect(answer.notes).not.toContain(TITLED_BY_ITEMS);
    // And so is a page exported from the layout the answer gives back.
    expect(answer.layout?.title).toBe(title);
    const french = { fr: ["Les aquarelles de Winslow Homer"] };
    expect((await gallery(SEA, { title: french })).label).toEqual(french);
  });

  it("is titled by its own items where the call gives none, and says so", async () => {
    const sea = await gallery(SEA);
    expect(sea.label).toEqual({ en: ["The Gulf Stream; The Water Fan +3"] });
    expect(sea.answer.notes).toContain(TITLED_BY_ITEMS);
    expect(sea.answer.layout).not.toHaveProperty("title");
    expect((await gallery(WOODS)).label).toEqual({
      en: ["Casting; The Rise +3"],
    });
  });
});

/** The headings and the words of the page's own in a view, as it says them, in order. */
const saysOf = (elements: ViewElement[]): string[] =>
  elements.flatMap(({ tag, attrs, children }) => [
    ...(tag === "clover-label"
      ? [`${attrs?.as}: ${attrs?.label ?? `the ${attrs?.of ?? "work"}'s own`}`]
      : tag === "clover-value"
        ? [`${attrs?.as}: ${attrs?.value}`]
        : []),
    ...saysOf(children ?? []),
  ]);
const together = async (input: Record<string, unknown>) => {
  const previewed = await preview(input, { fetch, apps: true });
  if (!previewed.ok) throw new Error(JSON.stringify(previewed));
  return {
    answer: previewed.answer as { layout: object; notes: string[] },
    says: saysOf(previewed.view!.elements),
  };
};

describe("works side by side", () => {
  const two = { resources: SEA.slice(0, 2).map(addressOf) };
  const title = "Winslow Homer in the Bahamas";
  const context = [
    "Painted in 1899, of a man adrift.",
    "From a summer in 1898.",
  ];

  it("are titled together by the call, each under that with a line that says why it is there", async () => {
    const { answer, says } = await together({ ...two, title, context });
    expect(says).toEqual([
      `h2: ${title}`,
      "h3: the work's own",
      `p: ${context[0]}`,
      "h3: the work's own",
      `p: ${context[1]}`,
    ]);
    expect(answer.notes).not.toContain(NO_CONTEXT);
    // And so is a page of it: its own title an `h1`, and each work's under it.
    expect(answer.layout).toMatchObject({ title, context });
    const page = exportLayout({ ...answer.layout, title, formats: ["html"] });
    const [{ content }] = page.ok ? page.files : [];
    const main = content.slice(content.indexOf("<main"));
    expect(main.match(/as="h\d"|(?<=<clover-value[^>]*value=")[^"]+/g)).toEqual(
      ['as="h1"', 'as="h2"', context[0], 'as="h2"', context[1]],
    );
  });

  it("are said to have nothing that says why they are there, where they do not", async () => {
    const { answer, says } = await together(two);
    expect(says).toEqual(["h2: the work's own", "h2: the work's own"]);
    expect(answer.notes).toContain(NO_CONTEXT);
  });

  it("are told of in the Collection made of them, where they are more than four", async () => {
    const lines = SEA.map((each, at) => `Why ${each} is here, ${at + 1}.`);
    const { content } = await shown({
      resources: SEA.map(addressOf),
      title,
      context: lines,
    });
    const { items } = JSON.parse(content) as { items: { summary: unknown }[] };
    expect(items.map(({ summary }) => summary)).toEqual(
      lines.map((line) => ({ none: [line] })),
    );
  });
});

describe("places in one work, side by side", () => {
  const places = {
    resource: addressOf(SEA[0]),
    compare: [
      { canvas: 1, region: [0, 0, 200, 200] },
      { canvas: 1, region: [400, 300, 200, 200] },
    ],
  };

  it("are titled by the call, with a line about each", async () => {
    const context = [
      "The boat, its mast gone.",
      "The ship, too far to see it.",
    ];
    const { answer, says } = await together({
      ...places,
      title: "What the sailor cannot see",
      context,
    });
    // Both are on one Canvas, whose name would tell neither from the other.
    expect(says).toEqual([
      "h2: What the sailor cannot see",
      `p: ${context[0]}`,
      `p: ${context[1]}`,
    ]);
    expect(answer.notes).not.toContain(TITLED_BY_WORK);
  });

  it("are under their work's own label where it gives none, and says so without its words", async () => {
    const { answer, says } = await together(places);
    expect(says[0]).toBe(`h2: ${JSON.stringify({ en: [SEA[0]] })}`);
    expect(answer.notes).toEqual(
      expect.arrayContaining([TITLED_BY_WORK, NO_CONTEXT]),
    );
    // Its publisher's words go to the view alone, never to the assistant.
    expect(JSON.stringify(answer)).not.toContain(SEA[0]);
  });
});

describe("a line about a work by itself", () => {
  it("is left out, and says where to put it", async () => {
    const { answer } = await together({
      resource: addressOf(SEA[0]),
      context: ["Painted in 1899."],
    });
    expect(answer.notes).toContain(CONTEXT_LEFT);
    expect(JSON.stringify(answer)).not.toContain("1899");
  });
});

describe("annotations made in the conversation", () => {
  it("are titled by the call", async () => {
    const title = "What threatens the boat";
    const { answer, label } = await noted({ title });
    expect(label).toEqual({ none: [title] });
    expect(answer.annotations).toEqual({ added: 2, titled: title });
    expect(answer.layout?.title).toBe(title);
  });

  it("are said to be listed under it only in the Viewer, which shows it", async () => {
    const title = "What threatens the boat";
    const { answer, label } = await noted({ title, needs: ["the viewer"] });
    expect(label).toEqual({ none: [title] });
    expect(answer.annotations).toEqual({ added: 2, listedUnder: title });
  });

  it("are titled by their own words where the call gives none", async () => {
    const { answer, label } = await noted();
    expect(label).toEqual({ none: ["Sharks circle the boat +1"] });
    expect(answer.annotations?.titled).toBe("Sharks circle the boat +1");
    // Never by the resource's label, a publisher's words, which the answer would hold.
    expect(JSON.stringify(answer)).not.toContain(SEA[0]);
  });
});

describe("a resource by itself", () => {
  it("keeps its own label, and says a title given with it is left out", async () => {
    const { answer, content } = await shown({
      resource: addressOf(SEA[0]),
      title: "A painting",
    });
    expect(content).toBe(addressOf(SEA[0]));
    expect(answer.notes).toContain(TITLE_LEFT);
  });
});

describe("a title that is none", () => {
  it("is refused, saying what one is", async () => {
    for (const title of ["", "  ", 5, {}, []])
      expect(
        await preview(
          { resources: SEA.map(addressOf), title },
          { fetch, apps: true },
        ),
      ).toMatchObject({
        ok: false,
        issues: [
          {
            at: "title",
            says: expect.stringMatching(/says what you show together/),
          },
        ],
      });
  });
});

describe("an exported page", () => {
  it("is not written with nothing to title it by", () => {
    const layout = { resource: addressOf(SEA[0]), viewer: {} };
    expect(exportLayout({ ...layout, formats: ["html"] })).toMatchObject({
      ok: false,
      issues: [{ level: "error", at: "title" }],
    });
    expect(
      exportLayout({ ...layout, title: SEA[0], formats: ["html"] }).ok,
    ).toBe(true);
  });
});

describe("the rule", () => {
  it("is told to an assistant as it connects, and by the skills that make a page", () => {
    expect(instructions()).toMatch(
      /Title whatever you put together for what it holds, .* never with a stock title/,
    );
    for (const skill of ["composing-clover-layouts", "exporting-clover-pages"])
      expect(
        readFileSync(
          new URL(`../plugin/skills/${skill}/SKILL.md`, import.meta.url),
          "utf8",
        ),
        skill,
      ).toMatch(/never (with )?a stock (title|one)/);
  });

  it("holds in the source: no label there is a stock one, its words written out", () => {
    // A label as IIIF writes one, `{ en: ["Results"] }`, with no word made of what it holds.
    const stock =
      /\{\s*"?(?:none|[a-z]{2}(?:-\w+)?)"?: \[\s*(["'`])[^"'`$]+\1|From this conversation/;
    const found = ["./", "../../../../docs/lib/compose/"].flatMap((folder) => {
      const at = new URL(folder, import.meta.url);
      return readdirSync(at)
        .filter((file) => /^(?!.*(\.test\.|\.generated\.)).*\.ts$/.test(file))
        .flatMap((file) =>
          readFileSync(new URL(file, at), "utf8")
            // Comments may quote one, to say why it went.
            .replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, "")
            .split("\n")
            .filter((line) => stock.test(line))
            .map((line) => `${file}: ${line.trim()}`),
        );
    });
    expect(found).toEqual([]);
  });
});
