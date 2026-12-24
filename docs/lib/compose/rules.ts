import { FILLS, type PartInfo, catalog } from "docs/lib/compose/catalog";
import { LISTS } from "docs/lib/compose/nodes";
import { markdownUrl } from "docs/lib/site";

/**
 * How a layout of Clover's parts fits together, a sentence each, for agents:
 * `llms.txt`'s "Compose a layout" and the package's guide (`docs/lib/agents.ts`). What
 * sits inside what, what works alone and what lists are read from the catalog and the
 * checker, so a part Clover gains is one these name. Composing says the same to a person,
 * in its own words (`content/docs/composing/index.mdx`, "What goes where").
 */

/** Names as a sentence lists them, each as code: "`A`, `B` and `C`". */
const named = (given: readonly string[], last = "and") => {
  const names = given.map((name) => `\`${name}\``);
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} ${last} ${names.at(-1)}`
    : names.join("");
};

const listed = (parts: readonly PartInfo[]) =>
  named(parts.map((part) => part.name));

/** The parts that also work alone, outside a Root, each reading a resource of its own. */
export const partsAlone = () =>
  catalog().parts.filter(
    (part) =>
      !part.needsRoot && part.props.some((prop) => prop.prop === "iiifContent"),
  );

export function composeRules(): string[] {
  const { parts } = catalog();
  const alone = partsAlone();
  // What sits inside what: `Tab` in `Panel`, `SplitPane` and `SplitHandle` in `Split`.
  const holders = new Map<string, PartInfo[]>();
  for (const part of parts)
    for (const holder of part.inside ?? [])
      holders.set(holder, [...(holders.get(holder) ?? []), part]);
  const inside = [...holders].map(
    ([holder, held]) =>
      `${listed(held)} ${held.length > 1 ? "go" : "goes"} inside \`${holder}\``,
  );
  return [
    "`Root` loads the IIIF resource given as `iiifContent` (its address, the resource itself, or a content state) and holds the current view. The other parts of a layout go inside it, at any depth, among the page's own elements (`header`, `aside`, `div`…), which lay them out.",
    // How the engine spaces the code it writes (`space.ts`), so an agent knows why each
    // `style` is there: Composing's own examples, written by hand, need no such line.
    "Space says what belongs together, on Clover's golden-ratio scale: the closer two things are related, the less there is between them, as in the code below. A title and its summary are `--clover-space-s` apart; the view and its strip or its caption, or a title and the facts under it, `--clover-space-m`; one region of the page and the next `--clover-space-l`; and one work and the next `--clover-space-xl`. What sits in a pane beside the `Body` is `--clover-inset` from it.",
    "Title the work with one `Label`, `as` a heading: its size says it is the title, so the rest of a layout is at the page's own size, or smaller.",
    `Set a list (${named(
      [...LISTS].filter((name) => name !== "Panel"),
      "or",
    )}) or the \`Panel\` beside the view in a \`Split\`, in a pane whose \`style\` has \`overflowY: "auto"\` and \`contain: "size"\`: it is as tall as the view's pane, the list scrolls in it, and the view stays in sight. Under the view, or in a row of your own, a long list takes the view out of sight. A pane that scrolls and holds words alone, a work's record, needs a tab stop of its own (\`tabIndex={0}\`, \`role="group"\` and an \`aria-label\`), or the keyboard cannot reach the rest of it in every browser.`,
    // Three of them were said to reach every part (2026-12-22): a page made dark by those
    // had the Panel's quieter words at 1.2:1.
    `Its font is the page's \`font-family\`. Its colors are custom properties set around it, never a color on one part alone, which leaves the rest in their own: \`--clover-color-accent\` does by itself on a white page, where white reads on it, and any other ground is \`--clover-color-secondary\`, set with the text's (\`-primary\`, and \`-primary-muted\` where it is quieter), the rows' and hairlines' (\`-secondary-muted\`, \`-secondary-alt\`) and links' (\`-accent-text\`), each at WCAG's contrast: ${markdownUrl("/docs/styling/colors")}.`,
    "`Body` shows the current view, a Canvas, a Timeline or a Scene, as the resource has it. Its height is `--clover-body-height`, 60vh unless the page sets it, or the Body's own `style`.",
    "`Items` lists the views to move between, and `Panel` shows the resource's sections (About, Contents, Search, Annotations…).",
    `For a story that moves its picture as it is read, put each part of it, in your own words, in a \`Passage\`, whose \`target\` is the place it is about (\`#xywh=x,y,w,h\`, in the Canvas's own pixels): the \`Body\` goes there as the passage is scrolled to. One about another work names its Manifest's address too, as \`manifestId\`. Keep the \`Body\` in sight meanwhile, in a box of your own (\`position: sticky\`), beside the words, or over them where the page is narrow, each \`Passage\` then given the picture's height as its \`scroll-margin-top\`, as it is read in what is left in sight: ${markdownUrl("/docs/composing/customizing")}#a-story-that-follows-the-scroll.`,
    `${inside.join("; ")}. A ${[...holders.keys()].map((name) => `\`${name}\``).join(" or a ")} holds nothing else directly: put what it shows in those.`,
    "A `Split` is its sides, each in a `SplitPane`, with a `SplitHandle` between two: a `size` on one (`38.2%`), and none on the other, the `Body`'s, which takes the width that is left.",
    "Each primitive shows one IIIF property, the Manifest's, or the current Canvas's with `of` set to `canvas`: `Label`, `Summary`, `Metadata`, `RequiredStatement`, `Rights` and the rest.",
    `${listed(alone)} also work alone, outside a \`Root\`, each given an \`iiifContent\` of its own. In React, ${named([...FILLS])} fill the box they are in: give that box a height, or nothing shows.`,
    "In React, import the parts as `* as Clover` from `@nulib/clover`, and the styles once, `@nulib/clover/styles.css`. In HTML, the same layout is `<clover-root>` and its elements (`<clover-label>`, `<clover-body>`…), each prop an attribute in kebab case (`iiif-content`), once the page imports `@nulib/clover/web-components`; the elements bring their own styles.",
  ];
}
