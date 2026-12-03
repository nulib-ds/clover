import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { GERMAN, LANGUAGE_EXAMPLES } from "./i18n-examples";

/*
 * The i18n page's live examples run what their code says (AGENTS.md, "i18n"): each
 * frame's page makes the call its example gives for web components, line for line. These
 * fail, saying which example, when the page's code or `i18n-examples.ts` changes and the
 * other does not.
 */

const page = readFileSync(
  path.resolve(__dirname, "../../content/docs/i18n.mdx"),
  "utf8",
);

/** Each example on the page, by its frame's page: the code it gives, by its fence's language. */
const examples = Object.fromEntries(
  [
    ...page.matchAll(
      /<LanguageExample page="([\w-]+)">([\s\S]*?)<\/LanguageExample>/g,
    ),
  ].map(([, key, body]) => [
    key,
    Object.fromEntries(
      [...body.matchAll(/```(\w+)[^\n]*\n([\s\S]*?)```/g)].map(
        ([, language, code]) => [
          language,
          code.split("\n").map((line) => line.trim()),
        ],
      ),
    ),
  ]),
);

/** Whether `lines` holds `call`'s lines, in a row. */
const holds = (lines: string[], call: string) => {
  const wanted = call.split("\n").map((line) => line.trim());
  return lines.some((_, at) =>
    wanted.every((line, offset) => lines[at + offset] === line),
  );
};

describe("the i18n page's live examples", () => {
  it("has a frame for every example on the page, and no other", () => {
    // A new example on the page: add its call to `LANGUAGE_EXAMPLES`.
    expect(Object.keys(examples).sort()).toEqual(
      Object.keys(LANGUAGE_EXAMPLES).sort(),
    );
  });

  it("runs the call each example's web components code gives", () => {
    for (const [key, { call }] of Object.entries(LANGUAGE_EXAMPLES)) {
      const html = examples[key]?.html ?? [];
      expect(
        holds(html, call),
        `${key}: the page's html code does not make this call:\n${call}`,
      ).toBe(true);
      expect(
        html,
        `${key}: the page's html code imports the elements`,
      ).toContain(
        'import { initCloverI18n } from "@nulib/clover/web-components";',
      );
    }
  });

  it("gives React the same German strings", () => {
    const react = examples.strings?.jsx ?? [];
    for (const [name, value] of Object.entries(GERMAN))
      expect(react, `strings: React's code lacks ${name}`).toContain(
        `${name}: ${JSON.stringify(value)},`,
      );
  });
});
