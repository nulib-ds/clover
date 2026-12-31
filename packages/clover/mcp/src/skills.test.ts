/*
 * The skills Clover comes with (`plugin/skills`): held to the Agent Skills format, to what
 * the engine, the tools and Clover's own source take, so that a skill never names what is
 * not there, and to how each reaches an assistant: as a server's skill, in an app that
 * reads them, and with a suggestion's answer, in one that does not.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import {
  SKILLS_EXTENSION_ID,
  SkillsClient,
} from "@modelcontextprotocol/client/ext/skills";
import { catalog } from "docs/lib/compose/catalog";
import {
  type Layout,
  NO_WAY_ON,
  STYLING_SCHEMA,
  checkLayout,
} from "docs/lib/compose/layout";
import { SKILLS as ASKED, passedOn } from "docs/lib/compose/skills";
import { TAKES } from "docs/lib/compose/run";
import { exportLayout } from "docs/lib/compose/export";
import { describe, expect, it } from "vitest";
import { EXPORT_FORMATS, SKILL_WORDS, placeOf } from "./engine";
import { fontLoads } from "./fonts";
import { previewTool } from "./preview";
import { createCloverServer, instructions, serverTools } from "./server";
import { SKILLS, skillAddress } from "./skills";

const FOLDER = new URL("../plugin/skills/", import.meta.url);
const NAMES = Object.keys(SKILLS) as (keyof typeof SKILLS)[];
const fileOf = (name: string) =>
  readFileSync(new URL(`${name}/SKILL.md`, FOLDER), "utf8");

/** A skill's front matter, its lines by their names, and what it says under them. */
const partsOf = (text: string) => {
  const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)!;
  return {
    front: Object.fromEntries(
      front.split("\n").map((line) => {
        const at = line.indexOf(":");
        return [line.slice(0, at), line.slice(at + 1).trim()];
      }),
    ),
    body,
  };
};

/** The layouts a skill gives, each as it is written. */
const blocksOf = (body: string): Record<string, unknown>[] =>
  [...body.matchAll(/```json\n([\s\S]*?)```/g)].map(([, json]) =>
    JSON.parse(json),
  );

const RESOURCE = "https://example.org/great-wave/manifest.json";

/** One of them as a layout to check: a part by itself goes where it is spoken of. */
const layoutOf = (block: Record<string, unknown>): Record<string, unknown> => {
  const layout =
    "part" in block
      ? {
          parts: [
            { part: "Label", props: { as: "h1" } },
            { part: "Body" },
            block,
          ],
        }
      : block;
  return "resources" in layout || layout.root === false
    ? layout
    : { resource: RESOURCE, ...layout };
};

describe("the skills", () => {
  it("are each a folder of the Agent Skills format, which the server carries", () => {
    // Change a skill, then run `npm run build:skills -w @nulib/clover`.
    expect(
      Object.fromEntries(
        readdirSync(FOLDER)
          .filter((name) => !name.startsWith("."))
          .map((name) => [name, fileOf(name)]),
      ),
    ).toEqual(SKILLS);
    // Each is one a need can ask for, and the other way about.
    expect(NAMES.sort()).toEqual(Object.keys(ASKED).sort());
    for (const name of NAMES) {
      const { front, body } = partsOf(SKILLS[name]);
      expect(Object.keys(front)).toEqual(["name", "description"]);
      expect(front.name).toBe(name);
      expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(name.length).toBeLessThanOrEqual(64);
      expect(name).not.toMatch(/claude|anthropic/);
      // What it is, then when to read it: what an app chooses a skill by.
      expect(front.description).toMatch(/^[A-Z].*\. Use it (when|before) /);
      expect(front.description.length).toBeLessThanOrEqual(1_024);
      expect(front.description).not.toContain(": ");
      expect(body).toMatch(/^\n# [A-Z]/);
      // Handed on whole with an answer, as often as one is needed: a few pages at the most.
      expect(passedOn(SKILLS[name]).length).toBeLessThan(7_000);
    }
  });

  it("give layouts that hold as they are, each with nothing to put right", () => {
    const given = NAMES.flatMap((name) => blocksOf(partsOf(SKILLS[name]).body));
    expect(given.length).toBeGreaterThan(5);
    for (const block of given) {
      const layout = layoutOf(block);
      expect([block, checkLayout(layout).issues]).toEqual([block, []]);
      // And as a page, which has a heading and nothing said against it, but of a work with
      // more pages than one: these are prints.
      const page = exportLayout({
        ...layout,
        title: "Prints",
        formats: ["html"],
      });
      expect([
        block,
        page.ok &&
          page.notes.filter(
            // Nor against it: a link to send now, and what to ask for to put it online.
            ({ at, says }) => says !== NO_WAY_ON && at !== "site",
          ),
      ]).toEqual([block, []]);
    }
  });

  it("name nothing that is not there", () => {
    const { parts, root, viewer, templates } = catalog();
    const shows = previewTool();
    const known = new Set<string>([
      ...parts.flatMap((part) => [
        part.name,
        ...part.props.map(({ prop }) => prop),
      ]),
      ...[...root, ...viewer, ...templates.flatMap(({ props }) => props)].map(
        ({ prop }) => prop,
      ),
      ...templates.map(({ name }) => name),
      ...Object.keys(STYLING_SCHEMA),
      ...STYLING_SCHEMA.theme.enum,
      ...[...serverTools(), shows].map(({ name }) => name),
      ...Object.values(TAKES).flatMap((takes) => Object.keys(takes)),
      ...Object.keys(
        (shows.inputSchema as { properties: Record<string, unknown> })
          .properties,
      ),
      ...EXPORT_FORMATS,
      // The files an export writes, a layout's own words, and a IIIF property.
      ...["index.html", "clover-layout.json", "annotations.json"],
      // Where an export goes, one annotation at its address, and what its answer says.
      ...["nulib/van-gogh", "annotations.json#2"],
      // The branch GitHub gives a new website.
      "main",
      ...["online.open", "online.steps", "online: false", "about"],
      ...["iframe", "height"],
      // Who made an annotation and when, as the Web Annotation model says it.
      ...["creator", "Person", "name", "created"],
      ...["layout", "notes", "section", "pager", "style", "gap", "summary"],
      ...["id", "h3"],
      // What a `style` takes, by React's names.
      ...["color", "fontSize", "marginBlockStart", "padding"],
      // How a target begins, and a Value's format, as IIIF writes each.
      ...["#xywh=", "text/markdown"],
    ]);
    /** The sizes and shapes Clover's own stylesheets declare. */
    const variables = new Set(
      readFileSync(
        new URL("../../src/styles/scale.css", import.meta.url),
        "utf8",
      ).match(/--clover-[\w-]+/g),
    );
    const unknown: [string, string][] = [];
    for (const name of NAMES) {
      const { body } = partsOf(SKILLS[name]);
      const prose = body.replace(/```[\s\S]*?```/g, "");
      for (const [, code] of prose.matchAll(/`([^`]+)`/g)) {
        // A layout in a line, a list of fonts, and one of Clover's sizes: each as it is.
        if (code.startsWith("{")) {
          expect([code, checkLayout(JSON.parse(code)).issues]).toEqual([
            code,
            [],
          ]);
          continue;
        }
        if (code.startsWith('"')) continue;
        // A place a passage goes to, as the check reads one, and a link in Markdown.
        if (/#(xywh|t)=./.test(code)) {
          const passage = {
            part: "Passage",
            props: { target: code },
            children: [{ part: "Value", props: { value: "A place." } }],
          };
          const { issues } = checkLayout({
            resource: RESOURCE,
            parts: [{ part: "Body" }, passage],
          });
          expect([code, issues]).toEqual([code, []]);
          continue;
        }
        if (/^\[[^\]]+\]\(https:\/\/example\.org\/[\w-]+\)$/.test(code))
          continue;
        // A folder on another branch, as `site` takes it, and as a layout keeps it.
        if (code.startsWith("https://github.com/")) {
          const read = placeOf(code);
          expect([code, read.ok && read.place.kept]).toEqual([code, code]);
          continue;
        }
        const variable = /^(?:var\()?(--[\w-]+)\)?$/.exec(code)?.[1];
        if (variable) {
          expect([variable, variables.has(variable)]).toEqual([variable, true]);
          continue;
        }
        if (/^-(xs|s|m|l|xl|2xl)$/.test(code)) {
          expect([code, variables.has(`--clover-space${code}`)]).toEqual([
            code,
            true,
          ]);
          continue;
        }
        if (!known.has(code)) unknown.push([name, code]);
      }
    }
    expect(unknown).toEqual([]);
  });

  it("name fonts a page can load, some seventy of them", () => {
    const { body } = partsOf(SKILLS["styling-clover-layouts"]);
    const [, section] = /## Choose a font\n([\s\S]*?)\n## /.exec(body)!;
    const fonts = [...section.matchAll(/^- \*\*[^*]+:\*\* (.+)\.$/gm)].flatMap(
      ([, list]) => list.split(", "),
    );
    expect(fonts.length).toBeGreaterThan(20);
    for (const font of fonts)
      expect([font, fontLoads(font)]).toEqual([font, true]);
    // The one that shows only where a computer has it is one a page cannot load.
    expect(section).toContain('`"Akkurat, Inter, sans-serif"`');
    expect(fontLoads("Akkurat")).toBe(false);
    const all = readFileSync(new URL("./fonts.ts", import.meta.url), "utf8");
    const [, families] = /new Map\(\s*"([^"]+)"/.exec(all)!;
    expect(Math.floor(families.split("|").length / 10)).toBe(7);
  });

  it("read as the docs do", () => {
    for (const name of NAMES) {
      const { body } = partsOf(SKILLS[name]);
      expect(body).not.toMatch(
        /\bships?\b|\bshipped\b|\bdraws?\b|\bdrawn\b|\bthe reader\b|\bchrome\b|\bstage\b|\bcolour/i,
      );
    }
  });
});

const connect = async () => {
  const server = createCloverServer();
  const client = new Client({ name: "test", version: "1.0.0" });
  const [here, there] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(there), client.connect(here)]);
  return client;
};

describe("an assistant", () => {
  it("is given them by the server, in an app that reads a server's skills", async () => {
    const client = await connect();
    expect(client.getServerCapabilities()?.extensions).toEqual({
      [SKILLS_EXTENSION_ID]: {},
    });
    const reads = new SkillsClient(client);
    expect(reads.supported).toBe(true);
    const { skills, invalid } = await reads.list();
    expect(invalid).toEqual([]);
    expect(skills.map(({ uri }) => uri).sort()).toEqual(
      NAMES.map(skillAddress).sort(),
    );
    for (const skill of skills) {
      const name = String(skill.frontmatter.name) as keyof typeof SKILLS;
      const text = SKILLS[name];
      expect(skill.frontmatter).toEqual(partsOf(text).front);
      expect(await reads.get(skill.uri)).toMatchObject({ skill });
      // Read, it is what it was listed as, to the byte.
      const file = await reads.read(skill);
      expect([file.text, file.verified]).toEqual([text, true]);
      expect(JSON.stringify(skill)).toContain(
        createHash("sha256").update(text).digest("hex"),
      );
    }
    await expect(reads.get(skillAddress("no-such-skill"))).rejects.toThrow();
    // And among its resources, for a person to add by hand.
    const { resources } = await client.listResources();
    expect(
      resources
        .filter(({ uri }) => uri.startsWith("skill:"))
        .map(({ uri, name }) => [uri, name])
        .sort(),
    ).toEqual(NAMES.map((name) => [skillAddress(name), name]).sort());
    await client.close();
  });

  it("is told of them as it connects, and how to read one", () => {
    const said = instructions();
    for (const name of NAMES) expect(said).toContain(name);
    for (const word of SKILL_WORDS) expect(said).toContain(`"${word}"`);
    expect(said).toContain(
      'ask clover_suggest_layout for "composing", "storytelling", "styling" or "exporting" in `needs`',
    );
  });

  it("is handed one with the answer it bears on, in an app that does not", async () => {
    const client = await connect();
    const ask = async (args: Record<string, unknown>) => {
      const { content } = await client.callTool({
        name: "clover_suggest_layout",
        arguments: args,
      });
      const [{ text }] = content as { text: string }[];
      return JSON.parse(text) as {
        layout?: Layout;
        skills?: { name: keyof typeof SKILLS; text: string }[];
      };
    };
    const named = async (args: Record<string, unknown>) =>
      (await ask(args)).skills?.map(({ name }) => name);
    // Each by the word the server gives for it, and by its name, whole.
    for (const [word, name] of [
      ["composing", "composing-clover-layouts"],
      ["storytelling", "storytelling-with-clover"],
      ["styling", "styling-clover-layouts"],
      ["exporting", "exporting-clover-pages"],
    ] as const) {
      const { skills } = await ask({ needs: [word] });
      expect(skills).toEqual([{ name, text: passedOn(SKILLS[name]) }]);
      expect(await named({ needs: [name] })).toEqual([name]);
    }
    // A layout of parts comes with how to compose one, unasked.
    expect(await named({ needs: ["the record beside the picture"] })).toEqual([
      "composing-clover-layouts",
    ]);
    // A story that moves its picture comes with how to tell one in its place.
    for (const need of ["a blog post about this print", "scrollytelling"])
      expect(await named({ needs: [need] }), need).toEqual([
        "storytelling-with-clover",
      ]);
    // Parts asked for by name are asked for by one who is composing already.
    expect(await named({ needs: ["Label", "Metadata"] })).toBeUndefined();
    // And the Viewer lays itself out.
    expect(await named({ needs: ["Document"] })).toBeUndefined();
    await client.close();
  });

  it("is handed the whole of one, each layout on a line", () => {
    for (const name of NAMES) {
      const { body } = partsOf(SKILLS[name]);
      const text = passedOn(SKILLS[name]);
      expect(text).toMatch(/^# /);
      expect(blocksOf(text)).toEqual(blocksOf(body));
      for (const [, json] of text.matchAll(/```json\n([\s\S]*?)\n```/g))
        expect(json).not.toContain("\n");
      const prose = (said: string) =>
        said.replace(/```[\s\S]*?```/g, "").trim();
      expect(prose(text)).toBe(prose(body));
      expect(text.length).toBeLessThan(7_000);
    }
  });
});
