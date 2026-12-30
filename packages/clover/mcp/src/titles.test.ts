/*
 * Every title Clover MCP gives says what it holds, and none is generic (Mat, 2026-12-30:
 * "label things more clearly what they actually are", then "make this a rule for clover
 * mcp. no generic titling."; `AGENTS.md`, "Titles"). A new thing it titles, or lets an
 * assistant title, gets its case here.
 */
import { readFileSync, readdirSync } from "node:fs";
import { exportLayout } from "docs/lib/compose/export";
import { describe, expect, it } from "vitest";
import { TITLED_BY_ITEMS, TITLE_LEFT, preview } from "./preview";
import { instructions } from "./server";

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
