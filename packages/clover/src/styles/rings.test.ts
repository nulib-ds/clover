import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/*
 * A view's focus ring lies over what it shows: bands of shadow inside its edge, on an
 * `::after` (`Canvas.css`). Forced colors draw no shadow, so there the same `::after` has an
 * outline (WCAG 2.4.7; `ACCESSIBILITY.md`, N70). Until 2026-12-22 the Canvas's was on the
 * viewport itself, under its picture, so a picture that reached the Body's edge covered
 * it. The sheets are read as written; `focus.spec.ts` reads the pixels.
 */
const SRC = resolve(__dirname, "..");
const FORCED = "@media (forced-colors: active)";

function stylesheets(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return stylesheets(path);
    return name.endsWith(".css") ? [path] : [];
  });
}

/** A selector list's selectors, its commas outside brackets. */
const split = (list: string) =>
  list
    .split(/,(?![^()]*\))/)
    .map((selector) => selector.trim().replace(/\s+/g, " "));

/** Each rule as written: its selectors, its declarations, and whether for forced colors. */
function rules(path: string) {
  const css = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const found: { selectors: string[]; body: string; forced: boolean }[] = [];
  const around: string[] = [];
  let text = "";
  for (const each of css) {
    if (each !== "{" && each !== "}") {
      text += each;
      continue;
    }
    if (each === "{") around.push(text.trim());
    else {
      const selector = around.pop()!;
      if (!selector.startsWith("@") && text.trim())
        found.push({
          selectors: split(selector),
          body: text.trim(),
          forced: around.includes(FORCED),
        });
    }
    text = "";
  }
  return found;
}

const RINGS = stylesheets(SRC).flatMap((path) => {
  const all = rules(path);
  return all
    .filter(
      ({ body, forced }) => !forced && /box-shadow:\s*inset 0 0 0/.test(body),
    )
    .flatMap(({ selectors }) => selectors)
    .filter((selector) => /:focus-visible.*::after$/.test(selector))
    .map((selector) => ({
      sheet: relative(SRC, path),
      selector,
      /** All it is given in forced colors, its own rules and those for them alone. */
      body: all
        .filter((rule) => rule.selectors.includes(selector))
        .map(({ body }) => body)
        .join(" "),
    }));
});

it("finds the rings that lie over a view", () => {
  expect(RINGS.map(({ sheet }) => sheet)).toEqual(
    expect.arrayContaining([
      "components/Canvas/Canvas.css",
      "components/Canvas/media/Player.css",
      "components/Items/Items.css",
      "components/Map/Map.css",
      "components/Pdf/Pdf.css",
    ]),
  );
});

it.each(RINGS)(
  "has an outline over it, for forced colors: $selector ($sheet)",
  ({ body }) => {
    expect(body).toMatch(/outline: [23]px solid/);
  },
);
