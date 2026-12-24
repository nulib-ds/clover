/*
 * Writes the skills Clover for MCP servers comes with into a module
 * (`src/skills.generated.ts`), so the server carries them wherever it runs, one file on a
 * person's computer or one function at an address, with no folder beside it to read. The
 * skills themselves are `plugin/skills/<name>/SKILL.md`, where a Claude plugin keeps its
 * own. Run it after changing one:
 *
 *   npm run build:skills -w @nulib/clover
 *
 * The module is kept in Git, as the docs' mocks are, and `src/skills.test.ts` fails while
 * the two differ.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import * as prettier from "prettier";

const skills = new URL("../plugin/skills/", import.meta.url);
const written = fileURLToPath(
  new URL("../src/skills.generated.ts", import.meta.url),
);

const texts = Object.fromEntries(
  readdirSync(skills, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .sort()
    .map((name) => [
      name,
      readFileSync(new URL(`${name}/SKILL.md`, skills), "utf8"),
    ]),
);

const source = `/*
 * Written by \`npm run build:skills -w @nulib/clover\` (\`build/skills.mjs\`) from
 * \`plugin/skills/<name>/SKILL.md\`: change a skill there, then run it.
 */
export const SKILL_TEXTS = ${JSON.stringify(texts)} as const;
`;

writeFileSync(
  written,
  await prettier.format(source, {
    ...(await prettier.resolveConfig(written)),
    filepath: written,
  }),
);
console.log(`Wrote ${Object.keys(texts).length} skills to ${written}`);
