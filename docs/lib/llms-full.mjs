/*
 * What `llms-full.txt` takes from `llms.txt` (`scripts/build-agent-docs.mjs`): its head,
 * the sections that say something (what Clover is, what it handles, the Viewer, composing,
 * the tools), so an agent that reads that file alone knows them too (2026-11-22); and the
 * pages its menu's sections list, before "Optional", each once, in their order.
 *
 * A section lists pages when every line under its title is a link. One that links pages
 * as it goes (a part where it is first named, a template with what it is for) says
 * something: it is head, and its links add no page, which the menu lists once already
 * (2026-12-06). Every page linked anywhere has to have its Markdown, an anchor aside.
 */

const LINK = /\]\((https?:\/\/[^)\s#]+\.md)(?:#[^)\s]*)?\)/g;
const ITEM = /^- \[[^\]]*\]\((https?:\/\/[^)\s#]+\.md)\)/;

/** `llms.txt`'s sections: what precedes its first `##`, then each from its title. */
const sectionsOf = (llms) => llms.split(/^(?=## )/m);

/** Whether a section only lists pages: every line under its title is a link. */
export function listsPages(section) {
  const lines = section
    .split("\n")
    .slice(1)
    .filter((line) => line.trim());
  return lines.length > 0 && lines.every((line) => line.startsWith("- ["));
}

/** Every page's Markdown `llms.txt` links to, anywhere in it, each once. */
export const linkedPages = (llms) => [
  ...new Set([...llms.matchAll(LINK)].map((match) => match[1])),
];

/** `llms-full.txt`'s head, and the pages after it, by their Markdown's address. */
export function fullParts(llms) {
  const [main] = llms.split(/^## Optional$/m);
  const head = sectionsOf(llms)
    .filter((section) => !listsPages(section))
    .join("")
    .trim();
  const pages = [
    ...new Set(
      sectionsOf(main)
        .filter(listsPages)
        .flatMap((section) =>
          section
            .split("\n")
            .map((line) => line.match(ITEM)?.[1])
            .filter(Boolean),
        ),
    ),
  ];
  return { head, pages };
}
