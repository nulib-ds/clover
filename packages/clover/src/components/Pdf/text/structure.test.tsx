import { screen, within } from "@testing-library/react";

import {
  CARD,
  has,
  kept,
  made,
  show,
  speak,
  startOf,
  type Made,
} from "./testing/pdf";

/** What a page of these tags reads as. */
const read = async (...tags: Made[]) => (await show(await made(tags))).read();

describe("a tagged PDF's page", () => {
  it("is read as its tags say, a contents page as lists of links", async () => {
    const { read } = await show(await kept("tagged"));
    expect(read()).toEqual([
      "heading 2: Paper and pages",
      "paragraph",
      '  "How a sheet of paper becomes the pages of a book, in two short pages. A viewer such as Clover shows a book’s pages as"',
      '  link "IIIF resources" (Opens in a new tab.)',
      '  ", and this file is one of its own, made to test how it reads a PDF."',
      "heading 3: Contents",
      "list",
      "  listitem",
      '    link "Sheets 1"',
      "  listitem",
      "    list",
      "      listitem",
      '        link "Folding a sheet 1"',
      "      listitem",
      '        link "Sizes of paper 1"',
      "  listitem",
      '    link "Pictures 2"',
    ]);
  });

  it("is read without what the PDF says is no part of its text, still there to select", async () => {
    const { container, read } = await show(await kept("tagged"), { number: 2 });
    expect(read().slice(0, 13)).toEqual([
      "heading 3: Sheets",
      "paragraph: A book is printed on large sheets, several pages to a side. Each sheet is folded, and its folds are cut, so that its pages follow one another.",
      "heading 4: Folding a sheet",
      "paragraph: A format is named for how often its sheet is folded:",
      "list",
      "  listitem: • Folio: once, for two leaves.",
      "  listitem",
      '    "• Quarto: twice, for four leaves."',
      "    list",
      "      listitem: 1. The first fold is across the long side.",
      "      listitem: 2. The second is across the first.",
      "  listitem: • Octavo: three times, for eight leaves.",
      "paragraph: En français, une feuille pliée une fois donne un in-folio, deux fois un in-quarto, trois fois un in-octavo.",
    ]);
    expect(container).toHaveTextContent("Paper and pages: running head");
  });

  it("puts what no tag names after what the page has before it, never inside it", async () => {
    expect(
      await read(
        ["NonStruct", { loose: "First." }],
        [
          "P",
          { text: "One", gap: 4 },
          { loose: "aside", gap: 4 },
          "paragraph.",
        ],
        ["NonStruct", { artifact: "Not read." }, { loose: "Between." }],
        ["P", "Another."],
        ["Div", "In a division."],
        ["NonStruct", { loose: "After it," }, { loose: "in two lines." }],
        ["P", "The last."],
      ),
    ).toEqual([
      '"First."',
      "paragraph: One paragraph.",
      '"aside Between."',
      "paragraph: Another.",
      '"In a division. After it, in two lines."',
      "paragraph: The last.",
    ]);
  });

  it("reads words marked for a tag the PDF hasn't, and finds those of its tags among them", async () => {
    expect(
      await read(
        ["P", "One."],
        ["NonStruct", { lost: "Two is ", inside: [["Strong", "lost"]] }],
        ["P", "Three."],
      ),
    ).toEqual([
      "paragraph: One.",
      '"Two is"',
      "strong: lost",
      "paragraph: Three.",
    ]);
  });

  it("leaves a tag's words where the page paints them, though that is among another's", async () => {
    const { container, read } = await show(
      await made([
        [
          "P",
          {
            text: "A word is ",
            // The last of these are the paragraph's own, round the tag's.
            inside: [
              ["Strong", { text: "strong", gap: 6 }],
              { loose: "in it." },
            ],
          },
        ],
        ["P", "The next"],
      ]),
    );
    expect(read()).toEqual([
      "paragraph",
      '  "A word is"',
      "  strong: strong",
      '  "in it."',
      "paragraph: The next",
    ]);
    expect(container.querySelector(".clover-pdf-text")).toHaveTextContent(
      "A word is strong in it. The next",
    );
  });

  it("has the role each tag stands for, a block but for those that go on in a line", async () => {
    const { container, read } = await show(
      await made([
        ["BlockQuote", "Quoted"],
        ["Aside", "Beside it"],
        ["Note", "A note"],
        ["FENote", "At its foot"],
        [
          "P",
          ["Em", { text: "stressed", gap: 6 }],
          ["Strong", { text: "strong", gap: 6 }],
          ["Code", "code"],
        ],
      ]),
    );
    expect(read()).toEqual([
      "blockquote: Quoted",
      "note: Beside it",
      "note: A note",
      "note: At its foot",
      "paragraph",
      "  emphasis: stressed",
      "  strong: strong",
      "  code: code",
    ]);
    const inLine = [
      ...container.querySelectorAll<HTMLElement>(
        '[role]:not([role="presentation"])',
      ),
    ].filter(({ style }) => style.display !== "block");
    expect(inLine.map((one) => one.getAttribute("role"))).toEqual([
      "emphasis",
      "strong",
      "code",
    ]);
  });

  it("takes nothing from a tag nobody knows but its words, whatever it is called", async () => {
    expect(
      await read(
        ["Chapter", ["constructor", "One"], ["__proto__", "Two"]],
        ["toString", ["P", "Three"]],
      ),
    ).toEqual(['"One Two"', "paragraph: Three"]);
  });

  it("makes nothing of tags with nothing in them to read", async () => {
    expect(
      await read(
        ["P"],
        ["H1", " "],
        ["L", ["LI", ["LBody"]]],
        ["L", ["LI", " "]],
        ["Table", ["TR", ["TD"], ["TD"]]],
        ["P", ["Artifact", "A running head"]],
        ["P", ["Artifact", ["Span", "Page 1"]]],
        ["P", "Words."],
      ),
    ).toEqual(["paragraph: Words."]);
  });

  it("keeps none of the PDF's own ids, which another on the web page can have too", async () => {
    const doc = await kept("tagged");
    const pages = [
      await show(doc),
      await show(doc),
      await show(await kept("tagged")),
    ];
    const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
    expect(ids.filter((id) => /_mc\d|pdfjs/.test(id))).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { container } of pages)
      for (const one of container.querySelectorAll("[aria-describedby]"))
        for (const id of one.getAttribute("aria-describedby")!.split(" "))
          expect(container).toContainElement(document.getElementById(id));
  });
});

describe("headings", () => {
  const levels = () =>
    screen
      .getAllByRole("heading")
      .map((one) => [one.textContent!.trim(), one.getAttribute("aria-level")]);

  it("take their levels from the view's, whichever page is made first", async () => {
    const doc = await kept("tagged");
    const { unmount } = await show(doc, { number: 2, headingLevel: 4 });
    expect(levels()).toEqual([
      ["Sheets", "5"],
      ["Folding a sheet", "6"],
      ["Sizes of paper", "6"],
    ]);
    unmount();
    await show(doc, { headingLevel: 4 });
    expect(levels()).toEqual([
      ["Paper and pages", "4"],
      ["Contents", "5"],
    ]);
  });

  it("keep the PDF's own levels, one it leaves out too", async () => {
    expect(await read(["H1", "One"], ["H4", "Four"], ["H2", "Two"])).toEqual([
      "heading 2: One",
      "heading 5: Four",
      "heading 3: Two",
    ]);
  });

  it("with no level take it from the sections they are in", async () => {
    expect(
      await read(
        ["H", "The title"],
        ["Sect", ["H", "A section"], ["Div", ["Sect", ["H", "One in it"]]]],
      ),
    ).toEqual([
      "heading 2: The title",
      "heading 2: A section",
      "heading 3: One in it",
    ]);
  });

  it("past h6 name the group they head, as Clover's own do", async () => {
    const { read } = await show(
      await made([
        ["H5", "Sixth"],
        ["H6", "Seventh"],
        ["P", "Under it."],
        { loose: "In no tag." },
        ["H7", "Eighth"],
        ["P", "Under that."],
        ["H6", "Seventh again"],
        ["H5", "Sixth again"],
        ["P", "Under neither."],
      ]),
    );
    expect(read()).toEqual([
      "heading 6: Sixth",
      'group "Seventh"',
      '  "Seventh"',
      "  paragraph: Under it.",
      '  "In no tag."',
      '  group "Eighth"',
      '    "Eighth"',
      "    paragraph: Under that.",
      'group "Seventh again": Seventh again',
      "heading 6: Sixth again",
      "paragraph: Under neither.",
    ]);
    // On a line of its own, as a heading is.
    const [seventh] = screen.getAllByRole("group");
    expect(seventh.firstElementChild).toHaveStyle({ display: "block" });
  });

  it("past h6 leave out of their group the words they are painted within", async () => {
    // The tags have the heading first, and then the mark it is in.
    expect(
      await read(
        [
          "Sect",
          { text: "Round it.", isLast: true, inside: [["H6", "Boats"]] },
        ],
        ["P", "After."],
      ),
    ).toEqual(['"Round it."', 'group "Boats": Boats', "paragraph: After."]);
  });
});

describe("marks inside marks", () => {
  it("keep their words, though a tag has the inner one of its two first", async () => {
    expect(
      await read(
        [
          "P",
          {
            text: "The ",
            inside: [["P", { text: "wooden ", inside: ["old"], isLast: true }]],
          },
        ],
        ["P", "Thank you."],
      ),
    ).toEqual([
      "paragraph",
      '  "The"',
      "  paragraph: wooden old",
      "paragraph: Thank you.",
    ]);
  });
});

describe("lists", () => {
  it("hold items alone, whatever the PDF puts in one", async () => {
    expect(
      await read([
        "L",
        ["Caption", "Its caption"],
        ["LI", ["Lbl", { text: "1.", gap: 4 }], ["LBody", "In order"]],
        ["Lbl", { text: "2.", gap: 4 }],
        ["LBody", "Label and body bare"],
        ["Lbl", "3."],
        ["Lbl", { text: "4.", gap: 4 }],
        ["LBody", "After a label alone"],
        ["LBody", "A body alone"],
        ["Lbl", "5."],
        ["LI", "An item after a label alone"],
        ["LBody", "A body after an item"],
        ["L", ["LI", "A list in the list"]],
        ["P", "A paragraph"],
        ["Div", ["LI", "An item in a division"]],
      ]),
    ).toEqual([
      '"Its caption"',
      "list",
      "  listitem: 1. In order",
      "  listitem: 2. Label and body bare",
      "  listitem: 3.",
      "  listitem: 4. After a label alone",
      "  listitem: A body alone",
      "  listitem: 5.",
      "  listitem: An item after a label alone",
      "  listitem: A body after an item",
      "  listitem",
      "    list",
      "      listitem: A list in the list",
      "  listitem",
      "    paragraph: A paragraph",
      "  listitem: An item in a division",
    ]);
  });

  it("have only what is on the page of them, as a list goes on over the next", async () => {
    const doc = await made([
      [
        "L",
        ["LI", "One"],
        { page: 1 },
        ["LI", ["P", has({ Alt: "Said in a low voice" }), "Two"]],
      ],
    ]);
    expect((await show(doc)).read()).toEqual(["list", "  listitem: One"]);
    expect((await show(doc, { number: 2 })).read()).toEqual([
      "list",
      "  listitem",
      "    paragraph (Said in a low voice): Two",
    ]);
  });

  it("can be of pictures, though nothing is said of one", async () => {
    expect(
      await read(["L", ["LI", ["Figure", { picture: true }]], ["LI", "Words"]]),
    ).toEqual([
      "list",
      "  listitem",
      "    figure",
      '      img "Image"',
      "  listitem: Words",
    ]);
  });

  it("are what makes an item one", async () => {
    expect(await read(["LI", "By itself"])).toEqual(['"By itself"']);
  });
});

describe("figures", () => {
  it("are named by their captions, and hold a picture named by what the PDF says it shows", async () => {
    await show(await kept("tagged"), { number: 3 });
    const figure = screen.getByRole("figure", {
      name: "Figure 1. A landscape in five colors.",
    });
    expect(
      within(figure).getByRole("img", {
        name: "A low sun over two green hills and a yellow field",
      }),
    ).toBeInTheDocument();
    expect(within(figure).getByRole("caption")).toBeInTheDocument();
  });

  it("have their captions in a division too, and never one of a figure in them", async () => {
    expect(
      await read(
        [
          "Figure",
          has({ Alt: "A chart of rain" }),
          ["Div", "Jan Feb Mar", ["Caption", ["P", "Rain by month"]]],
        ],
        [
          "Figure",
          ["Figure", { picture: true }, ["Caption", "The first of two"]],
          "Both, in words",
        ],
      ),
    ).toEqual([
      'figure "Rain by month"',
      '  img "A chart of rain"',
      "  caption",
      "    paragraph: Rain by month",
      "figure",
      '  figure "The first of two"',
      '    img "Image"',
      "    caption: The first of two",
      '  "Both, in words"',
    ]);
  });

  it("with nothing said of them are pictures all the same, but for one of words", async () => {
    expect(
      await read(
        ["Figure", { picture: true }],
        ["Figure", "A figure of words"],
        ["Figure", ["Caption", "Its caption, first"], { picture: true }],
      ),
    ).toEqual([
      "figure",
      '  img "Image"',
      "figure: A figure of words",
      'figure "Its caption, first"',
      "  caption: Its caption, first",
      '  img "Image"',
    ]);
  });

  it("have what the PDF says of them read in place of the words in them", async () => {
    const { container, read } = await show(
      await made([
        ["Figure", has({ Alt: "A chart of rain" }), "Jan Feb Mar"],
        ["Formula", has({ Alt: "E equals m c squared" }), "E = mc2"],
        ["Formula", "a + b"],
      ]),
    );
    expect(read()).toEqual([
      "figure",
      '  img "A chart of rain"',
      'img "E equals m c squared"',
      '"a + b"',
    ]);
    // Still there to select, and to find.
    for (const words of ["Jan Feb Mar", "E = mc2"])
      expect(container).toHaveTextContent(words);
  });

  it("have their pictures where the PDF says they are, for a finger to find", async () => {
    const box = "<< /O /Layout /BBox [48 600 108 630] >>";
    const tags: Made[] = [
      ["Figure", { entries: { A: box } }, { picture: true }],
    ];
    await show(await made(tags));
    // On a page that starts elsewhere on its sheet too.
    await show(await made(tags, { cut: true }));
    const [whole, cut] = screen.getAllByRole("img").map(({ style }) => {
      const { position, left, top, width, height, margin } = style;
      return { position, left, top, width, height, margin };
    });
    expect(whole).toEqual({
      position: "absolute",
      left: "48px",
      top: "79px",
      width: "60px",
      height: "30px",
      // Whatever a web page gives its own.
      margin: "0px",
    });
    expect(cut).toEqual({ ...whole, left: "39px", top: "88px" });
    // And on a small one, whose layer has two pixels to each of its units.
    const { container } = await show(
      await made(
        [
          [
            "Figure",
            { entries: { A: "<< /O /Layout /BBox [48 71 108 101] >>" } },
            { picture: true },
          ],
        ],
        { size: CARD },
      ),
    );
    const { left, top, width, height } =
      within(container).getByRole("img").style;
    expect([left, top, width, height]).toEqual([
      "96px",
      "158px",
      "120px",
      "60px",
    ]);
    // A press goes through one, to the words it stands for.
    for (const { style } of screen.getAllByRole("img"))
      expect(style.pointerEvents).toBe("none");
  });

  it("with only their caption on a page have no picture there", async () => {
    const doc = await made([
      [
        "Figure",
        has({ Alt: "A long picture" }),
        { picture: true },
        { page: 1 },
        ["Caption", "Its caption"],
      ],
    ]);
    const { read } = await show(doc, { number: 2 });
    expect(read()).toEqual([
      'figure "Its caption" (A long picture)',
      "  caption: Its caption",
    ]);
  });
});

describe("what a tag says of its words", () => {
  it("is read in their place on a span, in its line", async () => {
    const { container, read } = await show(
      await made([
        [
          "P",
          { text: "An of", gap: 0 },
          ["Span", has({ ActualText: "fice" }), { text: "fi-ce", gap: 0 }],
          { text: ", spelled whole.", gap: 0 },
        ],
      ]),
    );
    expect(read()).toEqual(["paragraph: An office, spelled whole."]);
    expect(container).toHaveTextContent("fi-ce");
    // Where they are, for a finger to find, and never selected with them.
    const [words, own] = ["fice", "fi-ce"].map((one) => screen.getByText(one));
    expect(words.style).toMatchObject({
      width: "1px",
      height: "1px",
      fontSize: "1px",
      margin: "-1px",
      userSelect: "none",
      webkitUserSelect: "none",
    });
    const { left, top } = words.style;
    const [x, y] = startOf(own);
    // Where they start, and in the middle of their line.
    expect([left, top].map(parseFloat)).toEqual([
      expect.closeTo(x, 1),
      expect.closeTo(y + 11 / 3, 0),
    ]);
    expect(words).toHaveAttribute("data-unseen");
  });

  it("is in a name in their place too, and no word of its own there", async () => {
    expect(
      await read([
        "Figure",
        { picture: true },
        [
          "Caption",
          { text: "An of", gap: 0 },
          ["Span", has({ ActualText: "fice" }), "fi-ce"],
        ],
      ]),
    ).toContain('figure "An office"');
    const link = { A: "<< /S /URI /URI (https://example.org/) >>" };
    expect(
      await read([
        "Link",
        { text: "An of", gap: 0, link },
        ["Span", has({ ActualText: "fice" }), { text: "fi-ce", gap: 0 }],
        "rs",
      ]),
    ).toEqual(['link "An officers" (Opens in a new tab.)']);
  });

  it("describes any other, and is a picture where that is all there is", async () => {
    expect(
      await read(
        ["P", has({ Alt: "Said in a low voice" }), "Words of its own"],
        ["Div", has({ Alt: "Three verses" }), ["P", "A verse"]],
        ["L", has({ Alt: "One thing" }), ["LI", "A thing"]],
        ["Table", ["TR", ["TD", has({ Alt: "Not counted" }), "n/a"]]],
        ["P", has({ Alt: "A flourish" }), { picture: true }],
      ),
    ).toEqual([
      "paragraph (Said in a low voice): Words of its own",
      "group (Three verses)",
      "  paragraph: A verse",
      "list (One thing)",
      "  listitem: A thing",
      "table",
      "  row",
      "    cell (Not counted): n/a",
      "paragraph",
      '  img "A flourish"',
    ]);
  });
});

describe("languages (WCAG 3.1.2)", () => {
  const languageOf = (words: RegExp) =>
    screen.getByText(words).closest("[lang]")?.getAttribute("lang");

  it("mark what is in each", async () => {
    await show(await kept("tagged"), { number: 2 });
    expect(languageOf(/^En français/)).toBe("fr");
    expect(languageOf(/^Sheets$/)).toBe("en");
  });

  it("go to all a division holds, and stay inside a tag of their own", async () => {
    await show(
      await made([
        [
          "Div",
          has({ Lang: "de" }),
          ["P", has({ Alt: "Leise gesagt" }), "Ein Satz."],
          ["P", has({ Lang: "en" }), "A sentence."],
          [
            "P",
            ["Span", has({ Lang: "es" }), { text: "Una palabra", gap: 6 }],
            "allein.",
          ],
        ],
      ]),
    );
    expect(languageOf(/Satz/)).toBe("de");
    // And what describes one.
    expect(languageOf(/Leise/)).toBe("de");
    expect(languageOf(/sentence/)).toBe("en");
    expect(languageOf(/palabra/)).toBe("es");
    expect(languageOf(/allein/)).toBe("de");
  });

  it("are their words' own where the marks round those name them, whatever the tag says", async () => {
    const doc = await made([
      ["P", "Szybki"],
      ["P", has({ Lang: "fr" }), "Auf Deutsch", { text: "En" }],
      ["P", "Nobody's"],
      ["P", ["Span", has({ Alt: "Tak" }), "T."]],
    ]);
    await speak(doc, ["pl-PL", "de", undefined, "not one", "pl"]);
    await show(doc);
    expect(languageOf(/Szybki/)).toBe("pl-PL");
    expect(languageOf(/Deutsch/)).toBe("de");
    expect(languageOf(/En/)).toBe("fr");
    expect(languageOf(/Nobody/)).toBe("en");
    // And what is read in their place.
    expect(languageOf(/Tak/)).toBe("pl");
  });

  it("are a link's that its words name, where the marks round those name them", async () => {
    const link = { A: "<< /S /URI /URI (https://example.org/) >>" };
    const doc = await made([["P", ["Link", { text: "Tak", link }]]]);
    // With no tags: one on words, and one on none, which its address names.
    const bare = await made(
      [
        { lost: "Dobrze", link },
        { picture: true, link },
      ],
      { tagged: false },
    );
    await speak(doc, ["pl"]);
    await speak(bare, ["pl"]);
    await show(doc);
    await show(bare);
    expect(
      screen
        .getAllByRole("link")
        .map((one) => [one.getAttribute("aria-label"), one.lang]),
    ).toEqual([
      ["Tak", "pl"],
      ["Dobrze", "pl"],
      ["https://example.org/", ""],
    ]);
  });

  it("are what is round the page where a tag's is none", async () => {
    await show(
      await made([
        ["P", has({ Lang: '"><img src=x>' }), "Not one."],
        ["P", has({ Lang: "" }), "Empty."],
        // Typed by hand, as some are.
        ["P", has({ Lang: "French" }), "Bonjour."],
      ]),
    );
    expect(languageOf(/^Not/)).toBe("en");
    expect(languageOf(/^Bonjour/)).toBe("en");
    expect(languageOf(/^Empty/)).toBe("en");
  });
});

describe("a Link tag", () => {
  const link = { A: "<< /S /URI /URI (https://example.org/) >>" };

  it("has its link where it is, named by its words", async () => {
    const { container, read } = await show(
      await made([
        [
          "P",
          { text: "See ", gap: 0 },
          ["Link", { text: "the list", link, gap: 0 }],
          { text: ", in print.", gap: 0 },
        ],
      ]),
    );
    expect(read()).toEqual([
      "paragraph",
      '  "See"',
      '  link "the list" (Opens in a new tab.)',
      '  ", in print."',
    ]);
    // The words are still there to select, and to find.
    expect(container).toHaveTextContent("See the list, in print.");
  });

  it("is named by all it holds: a word of two runs whole, and a picture by its name", async () => {
    await show(
      await made([
        [
          "P",
          [
            "Link",
            { text: "S", size: 14, gap: 0, link },
            { text: "MALL", size: 11, gap: 12 },
            ["Figure", has({ Alt: "a cap" }), { picture: true }],
          ],
        ],
      ]),
    );
    expect(screen.getByRole("link", { name: "SMALL a cap" })).toBeVisible();
  });

  it("is in the language of its words, where that is one", async () => {
    const said = (Lang: string, text: string): Made => [
      "Span",
      has({ Lang }),
      { text, link, gap: 6 },
    ];
    await show(
      await made([
        ["P", ["Link", said("fr", "Voir"), said("fr", "la liste")]],
        ["P", ["Link", said("fr", "Oui"), said("es", "Si")]],
      ]),
    );
    const languageOf = (name: string) =>
      screen.getByRole("link", { name }).getAttribute("lang");
    expect(languageOf("Voir la liste")).toBe("fr");
    expect(languageOf("Oui Si")).toBeNull();
  });

  it("has its link where its words are, though the page paints them among another's", async () => {
    expect(
      await read([
        "P",
        {
          text: "See ",
          inside: [
            ["Link", { text: "the list", link, gap: 6 }],
            { loose: "in print." },
          ],
        },
      ]),
    ).toEqual([
      "paragraph",
      '  "See"',
      '  link "the list" (Opens in a new tab.)',
      '  "in print."',
    ]);
  });

  it("has its link where it holds no words of its own, only what the PDF says are none", async () => {
    expect(
      await read([
        "P",
        "Before.",
        ["Link", { artifact: "Here", link }],
        "After.",
      ]),
    ).toEqual([
      "paragraph",
      '  "Before."',
      '  link "Here" (Opens in a new tab.)',
      '  "After."',
    ]);
  });

  it("is no more than its words where the link goes nowhere Clover follows", async () => {
    expect(
      await read([
        "P",
        [
          "Link",
          {
            text: "Run",
            link: { A: "<< /S /URI /URI (javascript:alert(1)) >>" },
          },
        ],
      ]),
    ).toEqual(["paragraph: Run"]);
  });

  it("round a heading keeps it, with its link before it", async () => {
    expect(
      await read(
        ["Link", ["H1", { text: "A heading", link }]],
        ["H1", ["Link", { text: "Another", link }]],
      ),
    ).toEqual([
      'link "A heading" (Opens in a new tab.)',
      "heading 2: A heading",
      "heading 2",
      '  link "Another" (Opens in a new tab.)',
    ]);
  });
});

it("leaves an untagged page as PDF.js makes it, in the order it is painted, with its links", async () => {
  const { container, read } = await show(await kept("untagged"), { number: 2 });
  expect(read()).toEqual([
    '"The second page A link on the first page comes here."',
  ]);
  expect(
    container.querySelector('[role]:not([role="presentation"])'),
  ).toBeNull();
});

describe("words a PDF paints twice in one place, for a bolder look or a shadow", () => {
  const link = { A: "<< /S /URI /URI (https://example.org/) >>" };
  /** The words, and over them the same again, a little to their right. */
  const twice = (text: string, more: object = {}, off = 0.4) => [
    { text, gap: off - text.length * 11 * 0.6, ...more },
    { text },
  ];
  const [first, second] = twice("My heading");

  it.each<[string, Made[1][], string[]]>([
    ["in one tag", [["H1", first, second]], ["heading 2: My heading"]],
    [
      "in a tag each",
      [
        ["H1", first],
        ["H1", second],
        ["P", "And more."],
      ],
      ["heading 2: My heading", "paragraph: And more."],
    ],
    [
      "in no tag first",
      [{ loose: "My heading", gap: -65.6 }, ["H1", "My heading"]],
      ["heading 2: My heading"],
    ],
    [
      "in a link",
      [["P", ["Link", ...twice("A site", { link })]]],
      ["paragraph", '  link "A site" (Opens in a new tab.)'],
    ],
    [
      "read from the right",
      [["P", ...twice("~}|{")]],
      ["paragraph: ש\u05c1לום"],
    ],
    // No more than a tenth of their height away.
    ["in a shadow", [["P", ...twice("Shadow", {}, 1)]], ["paragraph: Shadow"]],
  ])("are read once: %s", async (_, tags, is) => {
    const { read } = await show(await made(tags as Made[]));
    expect(read()).toEqual(is);
  });

  it("are read once with no tags, and name a link once", async () => {
    const { read } = await show(
      await made(
        [...twice("A site", { link }), ...twice("My heading"), "And more."],
        { tagged: false },
      ),
    );
    expect(read()).toEqual([
      '"A site"',
      'link "A site" (Opens in a new tab.)',
      '"My heading And more."',
    ]);
  });

  it("are read once where the second is a word of the first", async () => {
    const { read } = await show(
      await made([
        ["P", { text: "One word of them", gap: -8 * 6.6 }, "of"],
        ["P", { text: "}|{", gap: -2 * 6.6 }, "|"],
      ]),
    );
    expect(read()).toEqual([
      "paragraph: One word of them",
      "paragraph: ש\u05c1לו",
    ]);
  });

  // As the vowels of Hindi are, each painted on its own in the room its word leaves for it.
  it("are none where a letter lies on a word that has it somewhere else", async () => {
    const { read } = await show(
      await made([
        ["P", { text: "abcdef", gap: -2 * 6.6 }, "a"],
        ["P", { text: "}|{", gap: -6.6 }, "}"],
      ]),
    );
    expect(read()[0]).toMatch(/^paragraph: abcdef ?a$/);
    expect(read()[1].match(/ו/g)).toHaveLength(2);
  });

  it("are both read where one comes after the other", async () => {
    const { read } = await show(
      await made([
        ["P", { text: "bye", gap: 6.6 }, "bye"],
        ["P", { text: "l", gap: 0 }, "l"],
        ["P", { text: "l", gap: -0.3 }, "l"],
        ["P", "Again"],
        ["P", "Again"],
      ]),
    );
    expect(read()).toEqual([
      "paragraph: bye bye",
      "paragraph: ll",
      "paragraph: ll",
      "paragraph: Again",
      "paragraph: Again",
    ]);
  });
});
