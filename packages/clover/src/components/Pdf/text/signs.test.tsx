import { has, made, show, type Made } from "./testing/pdf";
import type { Run } from "./layer";
import { placeSigns } from "./signs";

/** What a page of these tags reads as, and all of it in the order a selection goes by. */
const page = async (...tags: Made[]) => {
  const { container, read } = await show(await made(tags));
  const runs = container.querySelectorAll("span[role=presentation]");
  const words = Array.from(runs, ({ textContent }) => textContent!.trim());
  return { read: read(), words: words.filter(Boolean) };
};
const read = async (...tags: Made[]) => (await page(...tags)).read;

/**
 * Lines of plain words, in one mark, as Chrome has them: this far along, and this far down where
 * they are out of turn.
 */
const lines = (
  [text, ...more]: string[],
  along = 0,
  down?: number,
): Made[1][] => [
  {
    text,
    ...(down !== undefined && { out: [along, -down] }),
    inside: more.map((loose, n) => ({ loose, out: [along, -1 - n] })),
  },
  ...(down === undefined ? more.map(() => "") : []),
];
const link = { A: "<< /S /URI /URI (https://example.org/) >>" };

describe("what isn't read of a PDF's page", () => {
  it("is where it is painted on a line of a list or a paragraph, and else after it", async () => {
    const { read, words } = await page(
      [
        "TOC",
        // Painted in several pieces, here by the words before it and by the number after it.
        [
          "TOCI",
          { text: "Sheets", gap: 2 },
          { artifact: "....", gap: 2 },
          { artifact: "..", gap: 9 },
          { artifact: ".", gap: 2 },
          "1",
        ],
        // In no mark, as Chrome has those a web page hides, with a mark for the space on each side.
        [
          "TOCI",
          { text: "Pictures", gap: 6 },
          { text: "", gap: 0 },
          { loose: ".....", gap: 6 },
          { text: "", gap: 0 },
          "2",
        ],
        { artifact: "Page 1" },
      ],
      // The number of a line, in its margin, and the foot of the page, before its next column.
      [
        "P",
        { text: "One line", gap: 14 },
        { artifact: "12" },
        { loose: "aside" },
        { artifact: "Page 2" },
        "and more.",
      ],
      // Past a sign that is read, by words on its line all the same.
      ["L", ["LI", { text: "Oars", gap: 2 }], { loose: "-", gap: 8 }],
      ["NonStruct", { artifact: "/" }],
      ["P", "The last."],
    );
    expect(words).toEqual([
      ...["Sheets", "....", "..", ".", "1", "Pictures", ".....", "2", "Page 1"],
      ...["One line", "12", "and more.", "aside", "Page 2"],
      ...["Oars", "-", "/", "The last."],
    ]);
    expect(read).toEqual([
      "list",
      "  listitem: Sheets 1",
      "  listitem: Pictures ..... 2",
      "paragraph: One line and more.",
      '"aside"',
      "list",
      "  listitem: Oars -",
      "paragraph: The last.",
    ]);
  });

  it("is among the words of a link, as in a contents list that has one for each line", async () => {
    const { read, words } = await page(
      [
        "TOC",
        [
          "TOCI",
          [
            "Link",
            { text: "Sheets", link, gap: 2 },
            { artifact: "....", gap: 2 },
            { text: "1", link },
          ],
        ],
      ],
      // Before a link in no other tag, it is never between that and its words.
      ["Link", { artifact: "..", gap: 2 }, { text: "Pictures", link }],
    );
    expect(words).toEqual(["Sheets", "....", "1", "..", "Pictures"]);
    const links = Array.from(document.querySelectorAll("a"));
    expect(
      links.map(({ nextElementSibling: its }) => its!.textContent!.trim()),
    ).toEqual(["Sheets .... 1", "Pictures"]);
    expect(read).toEqual([
      "list",
      "  listitem",
      '    link "Sheets 1" (Opens in a new tab.)',
      'link "Pictures" (Opens in a new tab.)',
    ]);
  });

  it("is where the page has it where it is a number in the margin, and not among the words of its line", async () => {
    // A copy of the paragraph would have it there.
    const { words } = await page(
      ["NonStruct", { artifact: "1", out: [-20, 0] }],
      ["NonStruct", { artifact: "2", out: [-20, -1] }],
      [
        "P",
        ...lines(["The first line,", "its second line,", "and its third."]),
      ],
      // In two pieces, between two marks of its words.
      [
        "P",
        { text: "After it,", gap: 60 },
        { artifact: "-", gap: 3 },
        { artifact: "42" },
        "the last.",
      ],
    );
    expect(words).toEqual([
      ...["1", "2", "The first line,", "its second line,", "and its third."],
      ...["After it,", "the last.", "-", "42"],
    ]);
  });

  it("is after the whole list where it is of several lines", async () => {
    const { words } = await page(
      [
        "L",
        ["LI", { text: "Boats", gap: 20 }],
        { artifact: "|", inside: [{ loose: "+", out: [39, -1] }] },
        ["LI", "Sails"],
        ["LI", "Rope"],
      ],
      ["P", "After it."],
    );
    expect(words).toEqual([
      ...["Boats", "Sails", "Rope", "\u05dc", "+", "After it."],
    ]);
  });
});

describe("a sign no tag names", () => {
  it("is in the item it is beside, or in", async () => {
    expect(
      await read(
        [
          "L",
          { loose: "-", gap: 14 },
          ["LI", "Boats"],
          { loose: "-", gap: 14 },
          ["LI", { text: "Oars", gap: 3 }],
          { loose: "-" },
          ["LI", { text: "Rope", gap: 20 }, { loose: "+", gap: 20 }, "in hemp"],
          // At the end of its line, however far, though the others are before their words.
          ["LI", { text: "Paint", gap: 120 }],
          { loose: ">" },
          // Much larger than its words, as an icon is.
          { loose: "*", size: 24, gap: 14 },
          ["LI", "Tar"],
        ],
        ["P", { text: "See", gap: 40 }, { loose: "+", gap: 40 }, "them."],
      ),
    ).toEqual([
      "list",
      "  listitem: - Boats",
      "  listitem: - Oars -",
      "  listitem: Rope + in hemp",
      "  listitem: Paint >",
      "  listitem: * Tar",
      "paragraph: See + them.",
    ]);
  });

  it("is in the cell it is right beside, or in", async () => {
    const { read, words } = await page(
      [
        "Table",
        [
          "TR",
          ["TH", { text: "Branch", gap: 4 }],
          { loose: "^", gap: 40 },
          ["TH", { text: "2025", gap: 40 }],
          ["TH", "2026"],
        ],
        // Before its number, as an arrow that says which way it went.
        [
          "TR",
          { loose: "*", gap: 4 },
          ["TD", { text: "Main", gap: 40 }],
          { loose: "+", gap: 4 },
          ["TD", { text: "5%", gap: 40 }],
          { loose: "-", gap: 4 },
          ["TD", "3%"],
        ],
        // After it, and past one that is.
        [
          "TR",
          ["TD", { text: "Law", gap: 20 }, { loose: "&", gap: 20 }, "Art"],
          ["TD", { text: "2%", gap: 4 }],
          { loose: "-", gap: 4 },
          { artifact: "/", gap: 4 },
          { loose: "*", gap: 40 },
          ["TD", { text: "9%", gap: 4 }],
          { loose: "+" },
        ],
      ],
      ["P", "After it."],
    );
    expect(read).toEqual([
      "table",
      "  row",
      "    columnheader: Branch ^",
      "    columnheader: 2025",
      "    columnheader: 2026",
      "  row",
      "    cell: * Main",
      "    cell: + 5%",
      "    cell: - 3%",
      "  row",
      "    cell: Law & Art",
      "    cell: 2% -",
      "    cell: 9% +",
      '"*"',
      "paragraph: After it.",
    ]);
    expect(words.join(" ")).toMatch(
      /3% Law & Art 2% - \/ 9% \+ \* After it\.$/,
    );
  });

  it("is in no cell where it may be another's, or one's with no words, which no tag may have", async () => {
    const head: Made = [
      "TR",
      ["TH", { text: "Branch", gap: 40 }],
      ["TH", { text: "Late", gap: 40 }],
      ["TH", "Open"],
    ];
    expect(
      await read(
        [
          "Table",
          head,
          // Farther off, or as near to both.
          [
            "TR",
            ["TD", { text: "Main", gap: 20 }],
            { loose: "=", gap: 30 },
            ["TD", { text: "7%", gap: 4 }],
            { loose: "#", gap: 4 },
            ["TD", "8%"],
          ],
          // By an empty one, on either side.
          [
            "TR",
            ["TD", { text: "Law", gap: 4 }],
            { loose: "$", gap: 40 },
            ["TD", { text: "", gap: 0 }],
            ["TD", "6%"],
          ],
          [
            "TR",
            ["TD", { text: "Art", gap: 0 }],
            ["TD", { text: "", gap: 40 }],
            { loose: "%", gap: 4 },
            ["TD", "1%"],
          ],
          // Under its words. And in a row that has fewer cells than others.
          [
            "TR",
            ["TD", { text: "Maps", gap: 40 }],
            { loose: "&", out: [0, -0.4] },
            ["TD", { text: "5%", gap: 40 }],
            ["TD", "4%"],
          ],
          ["TR", ["TD", { text: "Music", gap: 4 }], { loose: "+" }],
        ],
        ["P", "After it."],
      ),
    ).toEqual([
      "table",
      "  row",
      "    columnheader: Branch",
      "    columnheader: Late",
      "    columnheader: Open",
      "  row",
      "    cell: Main",
      "    cell: 7%",
      "    cell: 8%",
      "  row",
      "    cell: Law",
      "    cell",
      "    cell: 6%",
      "  row",
      "    cell: Art",
      "    cell",
      "    cell: 1%",
      "  row",
      "    cell: Maps",
      "    cell: 5%",
      "    cell: 4%",
      "  row",
      "    cell: Music",
      '"= # $ % & +"',
      "paragraph: After it.",
    ]);
  });

  it("is in the item of several lines it hangs beside, on the side it is", async () => {
    // Painted after its words, as Chrome does with one a web page takes out of their flow.
    const { read, words } = await page(
      [
        "L",
        ["LI", ...lines(["Boats of every size,", "for hire."])],
        { loose: "*", out: [-14, 2] },
        { loose: "+", out: [140, 2] },
        // At the end of a line its next mark goes on past, as what isn't read is too. And between
        // its two marks, on neither's line.
        ["LI", "Sails, mended", "while you wait."],
        { loose: "-", out: [94, 2] },
        { artifact: "/", out: [104, 2] },
        { loose: "%", out: [-14, 1.4] },
        // In the middle of its lines, on none of them, at either side.
        ["LI", ...lines(["Oars,", "both long"])],
        { loose: "=", out: [-14, 1.5] },
        { loose: "&", out: [70, 1.5] },
        // Painted before the words they come after.
        { loose: "@", out: [40, 0] },
        { loose: "^", size: 10, out: [49, 0] },
        ["LI", "Rope."],
      ],
      ["P", "After it."],
      // What a web page moves by a hair is painted after all the rest. The second is nearer to the
      // first than to any words.
      [
        "NonStruct",
        { loose: "#", out: [-14, 2] },
        { loose: "$", out: [-28, 2] },
      ],
    );
    expect(words).toEqual([
      ...["*", "Boats of every size,", "for hire.", "+"],
      ...["%", "Sails, mended", "-", "/", "while you wait."],
      ...["=", "Oars,", "both long", "&"],
      ...["#", "$", "Rope.", "@", "^", "After it."],
    ]);
    expect(read).toEqual([
      "list",
      "  listitem: * Boats of every size, for hire. +",
      "  listitem: % Sails, mended - while you wait.",
      "  listitem: = Oars, both long &",
      "  listitem: # $ Rope. @ ^",
      "paragraph: After it.",
    ]);
  });

  it("is before all the words it hangs beside, whichever of their lines it is on", async () => {
    const { read, words } = await page(
      [
        "L",
        ["LI", "Boats", "of every size", "for hire."],
        { loose: "*", out: [-14, 2] },
      ],
      ["P", "Sails, mended", "while", "you wait."],
      // What isn't read is by its own line, for a selection.
      [
        "NonStruct",
        { loose: "+", out: [-14, 2] },
        { artifact: "/", out: [-14, 1] },
      ],
      // Unless it is painted among them, as a mark before each line of a letter that is quoted is.
      [
        "P",
        { loose: ">", gap: 8 },
        "They said",
        { loose: ">", gap: 8 },
        "it would.",
      ],
    );
    expect(read).toEqual([
      "list",
      "  listitem: * Boats of every size for hire.",
      '"+"',
      "paragraph: Sails, mended while you wait.",
      '">"',
      "paragraph: They said > it would.",
    ]);
    expect(words.slice(4, 9)).toEqual([
      ...["+", "Sails, mended", "while", "/", "you wait."],
    ]);
  });

  it("is so beside words that start at the right, and not where it begins a line of them", async () => {
    expect(
      await read(
        [
          "P",
          { text: "}|{", out: [100, 0] },
          { text: "~}|{", out: [93.4, -1] },
        ],
        ["NonStruct", { loose: "*", out: [127, -1] }],
        [
          "P",
          { text: "Press the", out: [0, -2] },
          { text: "key to call.", out: [14, -3] },
        ],
        ["NonStruct", { loose: "+", out: [0, -3] }],
      ),
    ).toEqual([
      '"*"',
      "paragraph: \u05e9\u05c1\u05dc\u05d5 \u05e9\u05c1\u05dc\u05d5\u05dd",
      "paragraph: Press the + key to call.",
    ]);
  });

  it("is in the item it is painted in though on no line, or in the one whose lines it is level with", async () => {
    // Two lines, in one mark.
    const held = (text: string, loose: string): Made[1][] => [
      { text, inside: [{ loose, out: [0, -1] }] },
      "",
    ];
    expect(
      await read(
        [
          "L",
          ["LI", "Boats", { loose: "***" }, { loose: "aside" }, "By the hour."],
          // On the stars' line, beside them, and on that of those under the next.
          ["LI", { text: "Canoes", out: [120, 3] }],
          ["LI", { text: "Tar", out: [240, -0.9] }],
          // Between two, as the stars under one are, or an icon over the next: nothing tells which.
          ["LI", "Sails"],
          { loose: "**", out: [0, 0.1] },
          ["LI", "", "Oars"],
          { loose: "=", out: [0, -0.9] },
          // As far under one, but not beside it, and too far. Then level with the middle of the next.
          { loose: "#", out: [70, 0] },
          { loose: "$", out: [0, -0.4] },
          { loose: "-", out: [-14, -2.5] },
          { loose: "+", out: [150, -2.5] },
          [
            "LI",
            "",
            "",
            ...held("Rope,", "by the yard"),
            ["L", ["LI", "In hemp"]],
          ],
          // The mark of a card's border, with no words, is painted before all that is in it.
          [
            "LI",
            { text: "", gap: 0, isLast: true },
            { loose: "%", out: [-14, -0.5] },
            ...held("Paint,", "in tins"),
          ],
        ],
        ["P", "One", { loose: "* *" }, "two."],
      ),
    ).toEqual([
      "list",
      "  listitem: Boats *** By the hour.",
      "  listitem: Canoes",
      "  listitem: Tar",
      "  listitem: Sails",
      "  listitem: Oars",
      "  listitem",
      '    "- Rope, by the yard +"',
      "    list",
      "      listitem: In hemp",
      "  listitem: % Paint, in tins",
      '"aside ** = # $"',
      "paragraph: One two.",
      '"* *"',
    ]);
  });

  it("is in the item under it, and not in the one beside that, as an icon over a card's title is", async () => {
    const card = (loose: string, along: number, text: string): Made[1][] => [
      { loose, size: 40, out: [along, 0] },
      ["LI", { text, out: [along, -2.2] }],
    ];
    expect(
      await read(
        [
          "L",
          ...card("*", 0, "Visit"),
          ...card("+", 150, "Borrow"),
          ...card("#", 300, "Study"),
        ],
        ["P", { text: "After them.", out: [0, -4] }],
      ),
    ).toEqual([
      // The first has no other beside it, and may be a divider over the list.
      '"*"',
      "list",
      "  listitem: Visit",
      "  listitem: + Borrow",
      "  listitem: # Study",
      "paragraph: After them.",
    ]);
  });

  it("is on the side its list's others are, between two items side by side", async () => {
    const names = ["Main", "Law", "Art"];
    /** The last has words on one side alone, and so tells where they all are. */
    const after = (signs: string[]) =>
      names.flatMap((text, n): Made[1][] => [
        ["LI", { text, gap: 40 }],
        { loose: signs[n], gap: 40 },
      ]);
    expect(await read(["L", ...after(["+", "+", "+"]), { loose: "" }])).toEqual(
      ["list", "  listitem: Main +", "  listitem: Law +", "  listitem: Art +"],
    );
    // But of those that look like it alone, as it may be of another kind.
    expect(await read(["L", ...after(["+", "=", "-"]), { loose: "" }])).toEqual(
      [
        "list",
        "  listitem: Main",
        "  listitem: Law",
        "  listitem: Art -",
        '"+ ="',
      ],
    );
    // And here the first.
    const before = names.flatMap((text): Made[1][] => [
      { loose: "-", gap: 14 },
      ["LI", { text, gap: 14 }],
    ]);
    expect(await read(["L", ...before, { loose: "" }])).toEqual([
      "list",
      "  listitem: - Main",
      "  listitem: - Law",
      "  listitem: - Art",
    ]);
    // Two across, of two lines each, their bullets nearer to the words before them.
    const hung = [
      ["Boats of", "every size"],
      ["Sails,", "mended"],
      ["Oars,", "for hire"],
      ["Rope", "in hemp"],
    ].flatMap((text, n): Made[1][] => {
      const [along, down] = [(n % 2) * 78, Math.floor(n / 2) * 3];
      return [
        ["LI", ...lines(text, along, down)],
        { loose: "*", out: [along - 18, -down] },
      ];
    });
    expect(await read(["L", ...hung])).toEqual([
      "list",
      "  listitem: * Boats of every size",
      "  listitem: * Sails, mended",
      "  listitem: * Oars, for hire",
      "  listitem: * Rope in hemp",
    ]);
    // At both ends of each, where those that look the same tell.
    const both = ["Main", "Law"].flatMap((text): Made[1][] => [
      { loose: "-", gap: 14 },
      ["LI", { text, gap: 40 }],
      { loose: ">", gap: 40 },
    ]);
    expect(await read(["L", ...both, { loose: "" }])).toEqual([
      "list",
      "  listitem: - Main >",
      "  listitem: - Law >",
    ]);
  });

  it("is in none of two items side by side where nothing tells which", async () => {
    // One between each two. Then others at both ends, where they can be no other's, and one right
    // beside its words.
    const steps = ["Main", "Law", "Art"].flatMap((text): Made[1][] => [
      ["LI", { text, gap: 14 }],
      { loose: ">", gap: 14 },
    ]);
    expect(
      await read(
        ["L", ...steps.slice(0, -1), { loose: "" }],
        [
          "L",
          { loose: "-", gap: 14 },
          ["LI", { text: "Main", gap: 14 }],
          { loose: "+", gap: 40 },
          ["LI", { text: "Law", gap: 4 }],
          { loose: "*", gap: 40 },
          ["LI", { text: "Art", gap: 40 }],
          { loose: "=" },
        ],
      ),
    ).toEqual([
      "list",
      "  listitem: Main",
      "  listitem: Law",
      "  listitem: Art",
      '"> >"',
      "list",
      "  listitem: - Main",
      "  listitem: Law *",
      "  listitem: Art =",
      '"+"',
    ]);
    // In the middle of a card's height, so on the line of the next one's words where its own are
    // fewer. Then the only one there is, on a line of the words of those on both sides of it.
    const card = (text: string[], along: number, down: number): Made[1][] => [
      ["LI", ...lines(text, along, down)],
      { loose: ">", out: [along + 100, -down - 1] },
    ];
    expect(
      await read([
        "L",
        ...card(["Boats of", "every size", "for hire"], 0, 0),
        ...card(["Sails", "are mended", "while"], 130, 0),
        ...card(["Oars."], 0, 4),
        ...card(["Rope", "is sold by", "the yard"], 130, 4),
      ]),
    ).toEqual([
      "list",
      "  listitem: Boats of every size for hire >",
      "  listitem: Sails are mended while >",
      "  listitem: Oars. >",
      "  listitem: Rope is sold by the yard >",
    ]);
    const [boats, oars, , rope] = [
      ...card(["Boats", "for hire"], 0, 0),
      ...card(["Oars."], 130, 0),
      ...card(["Rope", "in hemp"], 260, 0),
    ].filter((_, n) => n !== 1);
    expect(
      await read(["L", boats, oars, { loose: ">", out: [230, -1] }, rope]),
    ).toEqual([
      "list",
      "  listitem: Boats for hire",
      "  listitem: Oars.",
      "  listitem: Rope in hemp",
      '">"',
    ]);
    // Between two lists, painted after both.
    expect(
      await read(
        ["L", ["LI", "Boats"], ["LI", "Sails"]],
        [
          "L",
          ["LI", { text: "Oars", out: [100, 2] }],
          ["LI", { text: "Rope", out: [100, 1] }],
        ],
        [
          "NonStruct",
          { loose: "-", out: [80, 2] },
          { loose: "-", out: [80, 1] },
        ],
      ),
    ).toEqual([
      "list",
      "  listitem: Boats",
      "  listitem: Sails",
      "list",
      "  listitem: Oars",
      "  listitem: Rope",
      '"- -"',
    ]);
    // And painted before the words of both, as those a web page floats are.
    expect(
      await read(
        [
          "L",
          { loose: "-", out: [50, 0] },
          { loose: "-", out: [50, -1] },
          ["LI", "Boats"],
          ["LI", "Sails"],
        ],
        [
          "L",
          ["LI", { text: "Oars", out: [76, 2] }],
          ["LI", { text: "Rope", out: [76, 1] }],
        ],
      ),
    ).toEqual([
      '"- -"',
      "list",
      "  listitem: Boats",
      "  listitem: Sails",
      "list",
      "  listitem: Oars",
      "  listitem: Rope",
    ]);
  });

  it("is by the words it is painted by, though those of another column are nearer", async () => {
    // An arrow at the end of each line of a menu, by a paragraph. Then a list's bullets, by one.
    expect(
      await read(
        [
          "L",
          ["LI", { text: "Visit", gap: 60 }],
          { loose: ">" },
          ["LI", { text: "Join", gap: 66 }],
          { loose: ">" },
        ],
        ["P", ...lines(["Boats for hire.", "Sails, too."], 110, -2)],
        ["P", ...lines(["Boats", "for hire all"], 0, 1)],
        [
          "L",
          { loose: "-", out: [90, -1] },
          ["LI", { text: "Oars", out: [110, -1] }],
          { loose: "-", out: [90, -2] },
          ["LI", { text: "Rope", out: [110, -2] }],
        ],
      ),
    ).toEqual([
      "list",
      "  listitem: Visit >",
      "  listitem: Join >",
      "paragraph: Boats for hire. Sails, too.",
      "paragraph: Boats for hire all",
      "list",
      "  listitem: - Oars",
      "  listitem: - Rope",
    ]);
    // Between a line and a list beside it, it is neither's for sure.
    expect(
      await read(
        ["P", { text: "Boats", gap: 60 }],
        ["NonStruct", { loose: "=", gap: 20 }],
        ["L", ["LI", "Science"], ["LI", "Maps"]],
      ),
    ).toEqual([
      "paragraph: Boats",
      '"="',
      "list",
      "  listitem: Science",
      "  listitem: Maps",
    ]);
  });

  it("is in no item of another column, however near", async () => {
    const card = (text: string, along: number, down: number, loose: string) =>
      [
        ["LI", { text, out: [along, -down] }],
        { loose, out: [along + 130, -down] },
      ] as Made[1][];
    // One list in two columns, with a tick or a cross at the far end of each item, right by the next
    // column's. Then a list in each, the first with an arrow there.
    for (const one of [
      [
        [
          "L",
          ...card("Main", 0, 0, "+"),
          ...card("Law", 144, 0, "="),
          ...card("Art", 0, 1, "="),
          ...card("Maps", 144, 1, "+"),
        ],
      ],
      [
        ["L", ...card("Main", 0, 0, ">")],
        ["L", ["LI", { text: "Law", out: [144, 1] }]],
      ],
    ] as Made[][]) {
      const all = (await read(...one, ["P", "After."])).join("\n");
      expect(all).toMatch(/listitem: Law( =)?\n/);
      expect(all).toMatch(/listitem: Main( [+>])?\n/);
    }
    // A divider between two paragraphs, on the line of an item beside them.
    expect(
      await read(
        ["P", "The first."],
        ["NonStruct", { loose: "* * *", out: [60, -1] }],
        ["P", { text: "The next.", out: [0, -3] }],
        [
          "L",
          ["LI", { text: "Boats", out: [250, 0] }],
          ["LI", { text: "Sails", out: [250, -1] }],
          ["LI", { text: "Oars", out: [250, -2] }],
        ],
      ),
    ).toEqual([
      "paragraph: The first.",
      '"* * *"',
      "paragraph: The next.",
      "list",
      "  listitem: Boats",
      "  listitem: Sails",
      "  listitem: Oars",
    ]);
    // From the right, a sign at each end of items side by side.
    const [long, short] = [
      "\u05e9\u05c1\u05dc\u05d5\u05dd",
      "\u05e9\u05c1\u05dc\u05d5",
    ];
    expect(
      await read(
        [
          "L",
          { loose: "*", out: [300, 0] },
          ["LI", { text: "}|{", out: [262, 0] }],
          { loose: "+", out: [240, 0] },
          { loose: "*", out: [222, 0] },
          ["LI", { text: "~}|{", out: [177, 0] }],
          { loose: "+", out: [155, 0] },
          "",
        ],
        ["P", "After."],
      ),
    ).toEqual([
      "list",
      `  listitem: * ${short} +`,
      `  listitem: * ${long} +`,
      "paragraph: After.",
    ]);
  });

  it("is by the words on one foot with it, as a large icon in their line is, and no others", async () => {
    expect(
      await read(
        [
          "L",
          ["LI", { text: "Home", out: [0, 1.4] }],
          ["LI", { text: "Visit", out: [0, 0.4] }],
        ],
        [
          "P",
          { loose: "*", size: 33, out: [250, 0] },
          { text: "Call us", out: [273, 0] },
        ],
        ["P", { text: "After.", out: [0, -2] }],
      ),
    ).toEqual([
      "list",
      "  listitem: Home",
      "  listitem: Visit",
      '"*"',
      "paragraph: Call us",
      "paragraph: After.",
    ]);
    // In a list within an item, whose own words are over it.
    expect(
      await read(
        [
          "L",
          [
            "LI",
            "Boats",
            "",
            [
              "L",
              { loose: "*", size: 33, out: [20, 0] },
              ["LI", { text: "Oars", out: [43, 0] }],
            ],
          ],
        ],
        ["P", { text: "After.", out: [0, -2] }],
      ),
    ).not.toContain("  listitem: * Boats");
  });

  it("is by the nearest words on its line, wherever they are painted", async () => {
    // Painted after all else, as one is that a web page moves by a hair.
    const { read, words } = await page(
      [
        "H1",
        {
          text: "Boats",
          size: 22,
          inside: [{ loose: "and sails", size: 22, out: [0, -1] }],
        },
        "",
      ],
      [
        "P",
        { text: "See", gap: 30 },
        ["Span", has({ Alt: "them all." }), "them."],
      ],
      ["TOC", ["TOCI", { text: "Sheets", gap: 60 }, "1"]],
      [
        "Table",
        ["TR", ["TH", { text: "Branch", gap: 40 }], ["TH", "2026"]],
        ["TR", ["TD", { text: "Main", gap: 60 }], ["TD", "3%"]],
      ],
      ["P", "}|{"],
      ["L", ["LI", "~}|{", "}|{"], ["LI", "|{"]],
      ["P", "The last."],
      [
        "NonStruct",
        // By a heading, which is not named by them, one much smaller than its words.
        { loose: "#", size: 5, out: [-10, 11] },
        { loose: "!", out: [80, 11] },
        // Between two marks of a paragraph, and after them. The next is nearer to that than to words.
        { loose: "+", out: [26, 9] },
        { loose: "?", out: [90, 9] },
        { loose: ";", out: [106, 9] },
        // The dots of a contents list, and an arrow so far past the end of its line that it may be
        // of another column.
        { loose: ".......", out: [44, 8] },
        { loose: ">", out: [250, 8] },
        // An arrow that says which way a number went.
        { loose: "-", out: [76, 6] },
        // Before words that start at the right, one much larger.
        { loose: "=", out: [28, 5] },
        { loose: "*", size: 22, out: [34, 4] },
        // Too far from any, between two lines, and over words it is no sign of, as a watermark is.
        { loose: "/", out: [130, 9] },
        { loose: "_", out: [0, 8.5] },
        { artifact: "DRAFT", out: [30, 9] },
      ],
    );
    expect(words.slice(-6)).toEqual([
      ...["The last.", ";", ">", "/", "_", "DRAFT"],
    ]);
    expect(read).toEqual([
      '"#"',
      "heading 2: Boats and sails",
      '"!"',
      "paragraph: See + them all.",
      '"?"',
      "list",
      "  listitem: Sheets ....... 1",
      "table",
      "  row",
      "    columnheader: Branch",
      "    columnheader: 2026",
      "  row",
      "    cell: Main",
      "    cell: - 3%",
      '"="',
      "paragraph: \u05e9\u05c1\u05dc\u05d5",
      "list",
      "  listitem: * \u05e9\u05c1\u05dc\u05d5\u05dd \u05e9\u05c1\u05dc\u05d5",
      "  listitem: \u05e9\u05c1\u05dc",
      "paragraph: The last.",
      '"; > / _"',
    ]);
  });

  it("is by words painted before it or late, in the paragraph or the item they are in", async () => {
    // A tick between the two runs of a line that is one mark, after all its words and not before.
    expect(
      await read(
        [
          "P",
          {
            text: "Can you sail?",
            inside: [{ loose: "Yes", out: [180, 0] }],
          },
          "",
        ],
        ["P", "After."],
        ["NonStruct", { loose: "*", out: [166, 3] }],
      ),
    ).toEqual(["paragraph: Can you sail? Yes", '"*"', "paragraph: After."]);
    // As those of a link that a web page moves are, after the rest of its line.
    expect(
      await read(
        [
          "P",
          { text: "See", out: [0, 0] },
          { text: "or ask.", out: [96, 0], isLast: true },
          { text: "the list", out: [26, 0] },
        ],
        ["NonStruct", { loose: ">", out: [82, 0] }],
        ["P", { text: "After it.", out: [0, -1] }],
      ),
    ).toEqual(["paragraph: See the list > or ask.", "paragraph: After it."]);
    // And one that is moved itself, with an item beside the one whose words it is between.
    expect(
      await read([
        "L",
        ["LI", { text: "Press", gap: 40 }, { text: "to call", gap: 30 }],
        ["LI", "Oars"],
        { loose: "+", out: [48, 1] },
      ]),
    ).toEqual(["list", "  listitem: Press + to call", "  listitem: Oars"]);
    // A large mark hung beside a quotation, as low as the words under that.
    expect(
      await read(
        ["P", "They said:"],
        ["P", { text: "After it.", out: [0, -1] }],
        ["P", { text: "The last.", out: [0, -2] }],
        ["P", { text: "A picture.", out: [20, 0] }],
        ["NonStruct", { loose: "*", size: 30, out: [0, -0.95] }],
      ),
    ).toEqual([
      "paragraph: They said:",
      "paragraph: After it.",
      "paragraph: The last.",
      '"*"',
      "paragraph: A picture.",
    ]);
  });

  it("has the blanks before it and after it with what they come after", async () => {
    const { container } = await show(
      await made([
        [
          "L",
          ["LI", { text: "Main", gap: 0 }],
          { loose: " ", gap: 0 },
          { loose: "+", gap: 0 },
          { loose: " ", gap: 60 },
          { loose: "=", gap: 0 },
          ["LI", "Law"],
        ],
      ]),
    );
    const items = container.querySelectorAll('[role="listitem"]');
    const runs = [...items].map((item) =>
      Array.from(
        item.querySelectorAll("span[role=presentation]"),
        ({ textContent }) => textContent,
      ),
    );
    expect(runs).toEqual([
      ["Main", " ", "+", " "],
      ["=", "Law"],
    ]);
  });

  it("is after the word it touches, as a raised star is", async () => {
    const { read, words } = await page(
      [
        "P",
        { text: "Open", gap: 20 },
        { loose: "*", size: 8, out: [26.4, 0.3] },
        "daily.",
      ],
      // After words that others are read for, as the page has them.
      [
        "P",
        ["Span", has({ Alt: "Open" }), { text: "O.", gap: 4 }],
        { loose: "+", gap: 20 },
        "late.",
      ],
    );
    expect(read).toEqual([
      "paragraph: Open * daily.",
      "paragraph: Open + late.",
    ]);
    expect(words).toEqual(["Open", "*", "daily.", "O.", "+", "late."]);
  });

  it("is one with those right by it, as a row of stars is in two colors", async () => {
    const stars = [
      { loose: "***", gap: 2 },
      { loose: "--", size: 10, gap: 30 },
    ];
    expect(
      await read([
        "Table",
        [
          "TR",
          ["TD", { text: "Main", gap: 60 }],
          ["TD", { text: "3%", gap: 4 }],
          ...stars,
          ["TD", "2026"],
        ],
        [
          "TR",
          ["TD", { text: "Law", gap: 60 }],
          { loose: "+++", gap: 2 },
          { loose: "-", size: 10, gap: 4 },
          ["TD", { text: "5%", gap: 40 }],
          ["TD", "2025"],
        ],
      ]),
    ).toEqual([
      "table",
      "  row",
      "    cell: Main",
      "    cell: 3% *** --",
      "    cell: 2026",
      "  row",
      "    cell: Law",
      "    cell: +++ - 5%",
      "    cell: 2025",
    ]);
  });

  it("is after a number in a line that starts at the right, as it is after any word", async () => {
    // Each from the right, a word and a number. The second's number is first, and the cell has no more.
    expect(
      await read(
        [
          "L",
          [
            "LI",
            { text: "|{", out: [180, 0] },
            { text: "45", out: [160, 0] },
            { text: "}|{", out: [120, 0] },
          ],
          { loose: "*", out: [148, 0] },
          [
            "LI",
            { text: "7", out: [186, -1] },
            { text: "|{", out: [165, -1] },
            { text: "30", out: [145, -1] },
          ],
          { loose: "*", out: [133, -1] },
        ],
        [
          "Table",
          [
            "TR",
            ["TD", { text: "|{", out: [180, -2] }],
            ["TD", { text: "45%", out: [120, -2] }],
            { loose: "+", out: [110, -2] },
          ],
        ],
      ),
    ).toEqual([
      "list",
      "  listitem: \u05e9\u05c1\u05dc 45 * \u05e9\u05c1\u05dc\u05d5",
      "  listitem: 7 \u05e9\u05c1\u05dc 30 *",
      "table",
      "  row",
      "    cell: \u05e9\u05c1\u05dc",
      "    cell: 45% +",
    ]);
  });

  it("goes with words no tag names either, where it is nearer to those", async () => {
    // Each a run of its own, as PDF.js has a sign that is in another font.
    const sign = (loose: string, gap: number) => ({ loose, gap, size: 10 });
    expect(
      await read(
        [
          "P",
          { text: "Rated", gap: 20 },
          sign("*", 4),
          { loose: "45", gap: 20 },
          "by nine.",
        ],
        [
          "P",
          { text: "Went", gap: 20 },
          { loose: "45", gap: 4 },
          sign("+", 20),
          "in all.",
        ],
        [
          "P",
          { text: "Boats", gap: 4 },
          sign("*", 20),
          { loose: "45", gap: 20 },
          sign("=", 4),
          "and sails.",
        ],
        // A formula, whose signs go with its letters, and both after the item: y, equal to one
        // over two less x. Its minus is by the bar, not by what is painted just before it.
        [
          "L",
          [
            "LI",
            { text: "Where", gap: 70 },
            { loose: "y", out: [40, 0] },
            { loose: "=", size: 10, out: [50, 0] },
            { loose: "1", size: 8, out: [63, 0.4] },
            { loose: "__", size: 10, out: [60, 0] },
            { loose: "2", size: 8, out: [63, -0.4] },
            { loose: "-", size: 9, out: [78, 0] },
            { loose: "x", out: [87, 0] },
            "holds.",
          ],
          // Its brace is painted after the letter it is before, and is nearest to that all the same.
          [
            "LI",
            { text: "Where", gap: 90 },
            { loose: "x", out: [80, 0] },
            { loose: "(", size: 10, out: [60, 0] },
            "holds.",
          ],
        ],
        ["P", "After it."],
        // Painted after it. And by the letter on its line, not by the number raised after that.
        [
          "L",
          ["LI", { text: "Oars", gap: 40 }],
          sign("+", 15),
          { loose: "45" },
        ],
        [
          "P",
          { text: "The value", gap: 22 },
          { loose: "x", out: [62, 0] },
          { loose: "2", size: 6, out: [69, 0.5] },
          { loose: "-", size: 10, out: [73.4, 0] },
          "is known.",
        ],
      ),
    ).toEqual([
      "paragraph: Rated by nine.",
      '"* 45"',
      "paragraph: Went in all.",
      '"45 +"',
      "paragraph: Boats * = and sails.",
      '"45"',
      "list",
      "  listitem: Where holds.",
      "  listitem: Where holds.",
      '"y = 1 __ 2 - x x ("',
      "paragraph: After it.",
      "list",
      "  listitem: Oars",
      '"+ 45"',
      "paragraph: The value is known.",
      '"x 2 -"',
    ]);
  });

  it("is beside words something else is read for, on its own side of that", async () => {
    expect(
      await read(
        [
          "L",
          { loose: "*", gap: 20 },
          ["LI", ["Link", { text: "Boats", link }]],
          { loose: "*", gap: 20 },
          ["LI", ["Link", { text: "Sails", link }]],
        ],
        ["Sect", ["H2", { text: "Rigging", gap: 4 }], { loose: "#" }],
        [
          "P",
          { text: "See", gap: 6 },
          ["Link", { text: "the list", link, gap: 8 }],
          { loose: "+", gap: 4 },
          "in print,",
        ],
        [
          "P",
          { text: "or an", gap: 16 },
          { loose: "=", gap: 6 },
          ["Span", has({ Alt: "office" }), { text: "of-", gap: 6 }],
          { loose: "*", gap: 16 },
          "of ours.",
        ],
        [
          "P",
          { text: "Rated", gap: 16 },
          { loose: "(", gap: 6 },
          ["Figure", has({ Alt: "Five stars" }), { text: "*****", gap: 6 }],
          { loose: ")", gap: 16 },
          "by all.",
        ],
        // Under all of them, between two that it is painted between.
        [
          "L",
          [
            "LI",
            ["Span", has({ Alt: "Office" }), { text: "Of-", gap: 6 }],
            { loose: "-", out: [30, -1] },
            "hours",
          ],
          ["LI", { text: "Rope", out: [0, -2] }],
        ],
        // A link that is a picture has no words to hide.
        [
          "P",
          { text: "And", gap: 30 },
          [
            "Link",
            ["Figure", has({ Alt: "a star" }), { text: "", link, gap: 6 }],
          ],
          { loose: "+", gap: 6 },
          "by most.",
        ],
      ),
    ).toEqual([
      "list",
      "  listitem",
      '    "*"',
      '    link "Boats" (Opens in a new tab.)',
      "  listitem",
      '    "*"',
      '    link "Sails" (Opens in a new tab.)',
      "heading 3: Rigging",
      '"#"',
      "paragraph",
      '  "See"',
      '  link "the list" (Opens in a new tab.)',
      '  "+ in print,"',
      "paragraph: or an = office * of ours.",
      "paragraph",
      '  "Rated"',
      "  figure",
      '    "("',
      '    img "Five stars"',
      '    ")"',
      '  "by all."',
      "list",
      "  listitem: Office - hours",
      "  listitem: Rope",
      "paragraph",
      '  "And"',
      '  link "a star" (Opens in a new tab.)',
      '  "+ by most."',
    ]);
  });
});

describe("what no tag names, in any PDF", () => {
  /** What each place has of a page made by hand, as the tests' PDFs can't have all there is. */
  const laid = (
    html: string,
    marks: [
      place: string | undefined,
      text: string,
      from: [number, number],
      to?: [number, number],
      size?: number,
    ][],
    places = '[role="listitem"], [role$="header"], [role="cell"]',
  ) => {
    const element = document.createElement("div");
    element.innerHTML = html;
    const runs: Run[] = [];
    const painted = marks.map(([place, text, from, to, size = 10]) => {
      const mark = document.createElement("span");
      mark.className = "markedContent";
      mark.textContent = text;
      (place ? element.querySelector(place)! : element).append(mark);
      to ??= [from[0] + 6 * text.length, from[1]];
      runs.push({ element: mark, text, size, from, to });
      return mark;
    });
    placeSigns(element, {
      painted,
      taken: new Set(painted.filter((_, n) => marks[n][0])),
      sections: new Set(),
      runsIn: (all) =>
        runs.filter((run) => all.some((one) => one.contains(run.element))),
    });
    return [...element.querySelectorAll(places)].map((one) => one.textContent);
  };
  const LIST = `<span role="list"><span role="listitem" id="one"></span><span role="listitem" id="two"></span></span>`;

  it("is by its words where a mark of no width is among them, as a vowel's is", () => {
    expect(
      laid(LIST, [
        ["#one", "\u0e4d", [12, 0], [12, 0]],
        ["#one", "Water", [0, 0]],
        [undefined, "+", [34, 0]],
        ["#two", "Boats", [80, 0]],
        [undefined, "=", [114, 0]],
      ]),
    ).toEqual(["\u0e4dWater+", "Boats="]);
  });

  it("is by no words set another way than it is, nor by an item's it is only level with", () => {
    // A tick under a column's turned head, in a row whose cell no tag names.
    const table = ["row", "row"]
      .map(
        (role, n) =>
          `<span role="${role}">${n ? "" : '<span role="columnheader" id="head"></span><span role="columnheader" id="next"></span>'}</span>`,
      )
      .join("");
    expect(
      laid(`<span role="table">${table}</span>`, [
        ["#head", "Done", [100, 0], [100, 24]],
        ["#next", "Name", [140, 20]],
        [undefined, "+", [97, 34]],
      ]),
    ).toEqual(["Done", "Name"]);
    // Two items set down the page, a run for each letter, the second the longer.
    const down = (item: string, text: string, along: number) =>
      [...text].map((letter, n): Parameters<typeof laid>[1][number] => [
        item,
        letter,
        [along, n * 12],
        [along + 6, n * 12],
      ]);
    expect(
      laid(LIST, [
        ...down("#one", "Boats", 400),
        [undefined, "+", [400, 60]],
        ...down("#two", "Rigging", 376),
      ]),
    ).toEqual(["Boats", "Rigging"]);
  });

  it("is as another of its list is by what is seen alone, not what says how it looks", () => {
    // An emoji's sign and a tick, each with the mark that has them in color.
    const all = laid(LIST, [
      [undefined, "\u260e\ufe0f", [-20, 0], [-8, 0]],
      ["#one", "Boats", [0, 0]],
      [undefined, "\u2714\ufe0f", [64, 0], [76, 0]],
      ["#two", "Sails", [84, 0]],
    ]);
    expect(all).toEqual(["\u260e\ufe0fBoats", "Sails"]);
  });

  it("is in the order it is painted in where it has words, after the whole list before it", async () => {
    // A card's border is in a mark of its item with no words, painted before its label.
    expect(
      await read(
        ["P", "Before them."],
        [
          "L",
          ["LI", { text: "", gap: 0 }, { loose: "New", gap: 8 }, "Boats"],
          ["LI", { text: "", gap: 0 }, { loose: "Old", gap: 8 }, "Sails"],
        ],
        ["P", { text: "After them.", gap: 4 }],
        ["NonStruct", { loose: "One", gap: 4 }],
        ["P", { text: "", gap: 0 }, { loose: "two", gap: 4 }, "The last."],
      ),
    ).toEqual([
      "paragraph: Before them.",
      "list",
      "  listitem: Boats",
      "  listitem: Sails",
      '"New Old"',
      "paragraph: After them.",
      '"One"',
      "paragraph: The last.",
      '"two"',
    ]);
  });

  it("is never straight in a table, or among words that aren't read", async () => {
    expect(
      await read(
        [
          "Table",
          [
            "Caption",
            ["Artifact", { text: "Fig.", gap: 4 }],
            { loose: "*", gap: 4 },
            ["Artifact", "one"],
          ],
          ["TR", ["TD", "3%"]],
        ],
        [
          "P",
          "See",
          [
            "Artifact",
            { loose: "+", inside: [["H7", { text: "sheet", gap: 60 }]] },
          ],
        ],
        ["NonStruct", { loose: "=" }],
      ),
    ).toEqual([
      "table",
      "  row",
      "    cell: 3%",
      '"*"',
      "paragraph: See +",
      '"="',
    ]);
  });

  it("is there wherever a PDF has marks inside others, or one of several lines", async () => {
    // A mark with a tag's in it is no sign, though all in it is.
    expect(
      await read(
        ["P", { text: "Boats", gap: 60 }],
        [
          "P",
          { lost: "", gap: 4, inside: [["Span", { text: "+", gap: 4 }]] },
          { loose: "=", gap: 60 },
          "",
        ],
        ["P", "After."],
      ),
    ).toEqual(["paragraph: Boats", '"+ ="', "paragraph", "paragraph: After."]);
    // A sign is by the words of a tag's, and never by a mark that has no place yet.
    expect(
      await read(
        ["P", "Above it."],
        [
          "P",
          { loose: "*", gap: 14 },
          { lost: "", gap: 4, inside: [["Span", { text: "Boats", gap: 4 }]] },
          "",
        ],
        ["P", "After."],
      ),
    ).toEqual([
      "paragraph: Above it.",
      '"* Boats"',
      "paragraph",
      "paragraph: After.",
    ]);
    // Nor is one with an item in it, which goes in no other.
    expect(
      await read(
        [
          "L",
          ["LI", { text: "Boats", gap: 4 }],
          { lost: "-", gap: 4, inside: [["LI", { text: "==" }]] },
        ],
        ["P", "After."],
      ),
    ).toEqual([
      "list",
      "  listitem: Boats",
      '"-"',
      "listitem: ==",
      "paragraph: After.",
    ]);
    // Words of an item in what the PDF says is no part of its text.
    expect(
      await read(
        ["P", { text: "One.", gap: 60 }],
        [
          "L",
          {
            artifact: "",
            inside: [["LI", { text: "Boats", gap: 4 }]],
            gap: 4,
          },
          { loose: "*", gap: 80 },
        ],
        ["P", "After."],
      ),
    ).toEqual([
      "paragraph: One.",
      '"*"',
      "list",
      "  listitem: Boats",
      "paragraph: After.",
    ]);
    // A heading past h6 in one, whose group takes the words before it: those come first in the tags.
    expect(
      await read(
        [
          "Sect",
          { text: "Painted first.", isLast: true },
          { lost: "", inside: [["H6", "Boats"]] },
        ],
        ["P", "After."],
      ),
    ).toEqual(['group "Boats": Boats Painted first.', "paragraph: After."]);
    // Two lines not read, the second beside a sign that isn't either.
    const { read: lines, words } = await page(
      ["P", "Above it."],
      [
        "P",
        { text: "Boats", gap: 4 },
        { artifact: "+", gap: 4 },
        {
          artifact: "7",
          out: [70, 1],
          inside: [{ loose: "-", out: [50, -1] }],
        },
        "",
      ],
      ["P", "After."],
    );
    expect(lines).toEqual([
      "paragraph: Above it.",
      "paragraph: Boats",
      "paragraph: After.",
    ]);
    expect(words).toEqual(["Above it.", "Boats", "+", "7", "-", "After."]);
  });

  it("is measured against so many words and no more, and the rest is after the whole", () => {
    /** 480 words of a paragraph, 24 to a line, a sign after each, painted then or after all of them. */
    const placed = (isLate: boolean) => {
      const element = document.createElement("div");
      const paragraph = document.createElement("span");
      const runs = new Map<HTMLElement, Run>();
      const add = (text: string, along: number, line: number) => {
        const mark = document.createElement("span");
        mark.textContent = text;
        const [from, to]: Run["from"][] = [0, 6].map((n) => [
          along + n,
          line * 20,
        ]);
        runs.set(mark, { element: mark, text, size: 10, from, to });
        (text === "w" ? paragraph : element).append(mark);
        return mark;
      };
      const [words, signs] = ["w", "*"].map((text, n) =>
        Array.from({ length: 480 }, (_, i) =>
          add(text, (i % 24) * 20 + n * 9, Math.floor(i / 24)),
        ),
      );
      element.append(paragraph);
      placeSigns(element, {
        painted: isLate
          ? [...words, ...signs]
          : words.flatMap((word, n) => [word, signs[n]]),
        taken: new Set(words),
        sections: new Set(),
        runsIn: (all) =>
          all.flatMap((one) =>
            one === element ? [...runs.values()] : (runs.get(one) ?? []),
          ),
      });
      return [paragraph, element].map(({ textContent }) => textContent);
    };
    // The last, which nothing in the paragraph follows, is outside it.
    expect(placed(false)[0]).toBe(`${"w*".repeat(479)}w`);
    // Each measured against all the words there are: 200,000 in all, and what is measured by then.
    const [paragraph, all] = placed(true);
    expect(paragraph).toMatch(/^(w\*){400,420}w{60,80}$/);
    expect(all).toMatch(/w\*{60,80}$/);
    expect(all).toHaveLength(960);
  });

  it("is after the whole where it has been measured against some of the words alone", () => {
    // Rows of two cells, a sign in each between them, right by the second. So many that it is
    // between the two of one row that no more is measured.
    const rows = 367;
    const marks = Array.from({ length: rows }, (_, n) => n).flatMap(
      (n): Parameters<typeof laid>[1] => [
        [`#a${n}`, "Main", [0, n * 20]],
        [undefined, "^", [31, n * 20]],
        [`#b${n}`, "2026", [39, n * 20]],
      ],
    );
    const html = marks
      .filter(([place]) => place?.startsWith("#a"))
      .map(
        ([place]) =>
          `<span role="row">${["a", "b"].map((one) => `<span role="cell" id="${one}${place!.slice(2)}"></span>`).join("")}</span>`,
      )
      .join("");
    const all = laid(`<span role="table">${html}</span>`, marks);
    expect(new Set(all.filter((_, n) => !(n % 2)))).toEqual(new Set(["Main"]));
    expect(all).toContain("^2026");
    expect(all.at(-1)).toBe("2026");
  });
});
