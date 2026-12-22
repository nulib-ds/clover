import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/*
 * The site's switches and cards are native radios, and take their arrow keys from Clover
 * (`chooseByArrow`, the package's `ui/radioKeys`). Left to the browser, the keys lose the
 * focus ring in Safari (WCAG 2.4.7): a focus WebKit's own arrow keys move never matches
 * `:focus-visible`.
 */
it("no radio's arrow keys are left to the browser", () => {
  const left = ["docs/components", "app"].flatMap((folder) => {
    const source = resolve(__dirname, "../..", folder);
    return (readdirSync(source, { recursive: true }) as string[])
      .filter((file) => file.endsWith(".tsx"))
      .filter((file) => {
        const text = readFileSync(resolve(source, file), "utf8");
        const radios = text.match(/(?<!\[)type="radio"/g)?.length ?? 0;
        const keys = text.match(
          /=\{(Clover\.)?chooseByArrow\}|chooseByArrow\(/g,
        );
        return radios > (keys?.length ?? 0);
      })
      .map((file) => `${folder}/${file}`);
  });
  expect(left, "give each chooseByArrow").toEqual([]);
});
