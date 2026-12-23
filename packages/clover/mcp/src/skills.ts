import {
  type SkillSource,
  SkillsExtension,
  skillEntry,
} from "@modelcontextprotocol/server/ext/skills";

import type { SkillTexts } from "./engine";
import { SKILL_TEXTS } from "./skills.generated";

/**
 * The skills Clover comes with (Mat, 2026-12-22: "this skills should plugin automatically
 * when someone uses clover mcp"): how to compose a layout, give it a site's look, and hand
 * it over as files. Each is a folder of the Agent Skills format,
 * `plugin/skills/<name>/SKILL.md`, and reaches an assistant with nothing to install, two
 * ways:
 *
 * - An app that reads a server's skills (the MCP Skills extension, SEP-2640) is given them
 *   as resources, `skill://<name>/SKILL.md`, listed with what each is for, and reads one
 *   when it is needed.
 * - Any other, as Claude's apps are on 2026-12-22, is told of them as it connects
 *   (`instructions`), and is handed one whole with the answer it bears on: a suggestion of
 *   a layout comes with how to compose one, and a need that asks for a look or for files
 *   with how to give it (`skills.ts` and `suggest.ts`, the docs' engine).
 */
export const SKILLS: SkillTexts = SKILL_TEXTS;

/** Where a skill is, as a server gives it. */
export const skillAddress = (name: string) => `skill://${name}/SKILL.md`;

const MARKDOWN = "text/markdown";

/** Each skill as the extension lists it, with its digest: made once, for every server. */
let entries: ReturnType<typeof entriesOf> | undefined;
const entriesOf = () =>
  Promise.all(
    Object.entries(SKILLS).map(([name, text]) =>
      skillEntry(name, { "SKILL.md": text }),
    ),
  );
const listed = () => (entries ??= entriesOf());

const source: SkillSource = {
  list: async () => ({ skills: await listed() }),
  get: async (uri) => (await listed()).find((skill) => skill.uri === uri),
  read: async (uri) => {
    const found = Object.entries(SKILLS).find(
      ([name]) => skillAddress(name) === uri,
    );
    return found && { text: found[1], mimeType: MARKDOWN };
  },
  // Among a server's resources too, so a person can add one to a conversation by hand.
  listResources: async () =>
    (await listed()).map(({ uri, frontmatter }) => ({
      uri,
      name: String(frontmatter.name),
      description: String(frontmatter.description),
      mimeType: MARKDOWN,
    })),
};

/** The same for everyone, and for as long as this version of Clover runs. */
const cacheHint = { ttlMs: 60 * 60 * 1000, cacheScope: "public" } as const;

/** The extension, which serves any number of servers: `skills.attach(server)`. */
export const skills = new SkillsExtension({ source, cacheHint, strict: true });
