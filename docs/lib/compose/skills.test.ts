import { describe, expect, it } from "vitest";
import { runTool } from "./run";
import { SKILLS, type SkillName, type SkillTexts } from "./skills";
import { type Suggested, readNeeds, suggest } from "./suggest";
import { siteUrl } from "../site";

/** The skills of a caller that has them, each no more than its name. */
const texts = Object.fromEntries(
  Object.keys(SKILLS).map((name) => [
    name,
    `---\nname: ${name}\n---\n\n# ${name}\n`,
  ]),
) as SkillTexts;

const found = (need: string) =>
  readNeeds([need]).meant.flatMap(({ meanings }) =>
    meanings.map((each) =>
      "skill" in each ? each.skill : Object.values(each)[0],
    ),
  );
const given = (answer: Suggested) =>
  answer.ok && "skills" in answer
    ? answer.skills?.map(({ name }) => name)
    : undefined;

const [composing, storytelling, styling, exporting] = Object.keys(
  SKILLS,
) as SkillName[];

describe("a need for a skill", () => {
  it("is read as a person says it", () => {
    for (const [need, skill] of [
      ["composing", composing],
      ["how to arrange the page", composing],
      ["layout", composing],
      ["more white space", composing],
      ["storytelling", storytelling],
      ["styling", styling],
      ["our colors", styling],
      ["our library's colours", styling],
      ["our green is #1b5e3f", styling],
      ["show this print in our library's colors", styling],
      ["this map, in the museum's fonts", styling],
      ["the photographs on a page in our school's colours", styling],
      ["a film on a page in our site's font", styling],
      ["the painting beside its record, in our colors", styling],
      ["match our library's website", styling],
      ["make it look like our website", styling],
      ["a page in our museum's fonts", styling],
      ["purple headings", styling],
      ["a cream background", styling],
      ["dark mode", styling],
      ["exporting", exporting],
      ["export the page as html", exporting],
      ["save the files for our website", exporting],
    ] as const)
      expect([need, found(need)]).toEqual([
        need,
        expect.arrayContaining([skill]),
      ]);
  });

  it("is never read in what is said of a work", () => {
    const skills = new Set<unknown>(Object.keys(SKILLS));
    for (const need of [
      "color photographs from our collection",
      "hand-colored lithographs",
      "our library's color photographs",
      "color prints in our museum",
      "the colors in our painting",
      "our museum's baptismal font",
      "photographs in our library, in color",
      "a black and white film",
      "the painter's palette",
      "a baptismal font",
      "the style of the letter",
      "cattle brands",
      "the light in the painting",
      "look closely at the print",
      "a layout for a wall label",
      "the captions as files",
      "the red ink of the title page",
    ])
      expect([need, found(need).filter((each) => skills.has(each))]).toEqual([
        need,
        [],
      ]);
  });

  it("is answered whole where the caller has it, and with the docs that say it", () => {
    const [handled] = (
      suggest({ needs: ["our colors"] }, undefined, undefined, texts) as {
        handled: unknown[];
      }
    ).handled;
    expect(handled).toEqual({
      need: "our colors",
      skill: styling,
      says: SKILLS[styling].says,
      docs: `${siteUrl}/docs/styling`,
      parts: [],
    });
    const answer = suggest({ needs: ["our colors"] }, undefined, 2, texts);
    expect(answer).toMatchObject({
      skills: [{ name: styling, text: `# ${styling}` }],
    });
    // It places nothing: a look is no part.
    expect(answer).not.toHaveProperty("layout");
    // A docs page has none, and says where to read it.
    const page = suggest({ needs: ["our colors"] });
    expect(page).not.toHaveProperty("skills");
    expect(page).toMatchObject({ handled: [handled] });
  });

  it("comes with a layout of parts, unasked, and with nothing else", async () => {
    const ask = (needs: string[]) =>
      suggest({ needs }, undefined, undefined, texts);
    expect(given(ask(["the record beside the picture"]))).toEqual([composing]);
    expect(given(ask(["compare two maps", "our colors"]))).toEqual([
      styling,
      composing,
    ]);
    // Parts named are asked for by one who is composing already.
    expect(given(ask(["Items", "Metadata"]))).toBeUndefined();
    // The Viewer lays itself out, as does what the fitter gives it.
    expect(given(ask(["Gallery"]))).toBeUndefined();
    const collection = {
      type: "Collection",
      id: "https://example.org/prints",
      label: { en: ["Prints"] },
      items: [
        {
          type: "Manifest",
          id: "https://example.org/great-wave",
          label: { en: ["The Great Wave"] },
        },
      ],
    };
    expect(
      given(
        (await runTool(
          "clover_suggest_layout",
          { resource: collection },
          { skills: texts },
        )) as Suggested,
      ),
    ).toBeUndefined();
  });
});
