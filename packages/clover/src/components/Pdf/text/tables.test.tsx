import { within } from "@testing-library/react";

import { carry } from "./PageWords";
import { cell, has, kept, made, show, speak, type Made } from "./testing/pdf";

/** What a page of these tags reads as. */
const read = async (...tags: Made[]) => (await show(await made(tags))).read();

/** A cell or a header by its words, on its own line. */
const td = (words: string, ...held: any[]): Made => ["TD", ...held, words];
const th = (words: string, ...held: any[]): Made => ["TH", ...held, words];

describe("a table that runs over two pages", () => {
  const CAPTION = "Table 1. Sheets of paper.";
  const ABOUT = "(Each size’s width and height, by series.)";
  const COLUMNS = [
    "  rowgroup",
    "    row",
    "      columnheader down 2: Series",
    "      columnheader down 2: Size",
    "      columnheader across 2: Millimeters",
    "    row",
    "      columnheader: Width",
    "      columnheader: Height",
    "  rowgroup",
  ];
  const ofTable = (lines: string[]) => {
    const from = lines.findIndex((line) => line.startsWith("table"));
    const to = lines.findIndex((line, at) => at > from && !/^ /.test(line));
    return lines.slice(from, to < 0 ? undefined : to);
  };

  it.each([
    ["the first", [2, 3]],
    ["the second", [3, 2]],
  ])(
    "has its columns, its headers and its name on each, whichever is made first (%s)",
    async (_, order) => {
      const doc = await kept("tagged");
      const carried = carry();
      const pages: Record<number, Awaited<ReturnType<typeof show>>> = {};
      for (const number of order)
        pages[number] = await show(doc, { number, carried });

      const series = "A series: each sheet is half the";
      expect(ofTable(pages[2].read())).toEqual([
        `table "${CAPTION}" ${ABOUT}`,
        `  caption: ${CAPTION}`,
        ...COLUMNS,
        "    row",
        `      rowheader down 2: ${series}`,
        "      rowheader: A3",
        `      cell (Millimeters Width ${series} A3): 297`,
        `      cell (Millimeters Height ${series} A3): 420`,
        "    row",
        "      rowheader: A4",
        `      cell (Millimeters Width ${series} A4): 210`,
        `      cell (Millimeters Height ${series} A4): 297`,
      ]);

      const next = ofTable(pages[3].read());
      expect(next.slice(0, 20)).toEqual([
        `table "${CAPTION}" ${ABOUT}`,
        ...COLUMNS,
        "    row",
        // The series' cell goes on here, with the rest of its words.
        "      rowheader down 2: one before it",
        "      rowheader: A5",
        "      cell (Millimeters Width one before it A5): 148",
        "      cell (Millimeters Height one before it A5): 210",
        "    row",
        "      rowheader: A6",
        "      cell (Millimeters Width one before it A6): 105",
        "      cell (Millimeters Height one before it A6): 148",
        "    row",
      ]);
      expect(next[20]).toBe(
        "      rowheader down 3: B series: sizes between those of the A series",
      );
    },
  );

  it("goes on over a third, and hears its headers through the page between", async () => {
    const doc = await made([
      [
        "Table",
        ["TR", th("Name"), th("Year")],
        ["TR", td("One"), td("1901")],
        ["TR", { page: 1 }, td("Two"), td("1902")],
        ["TR", { page: 2 }, td("Three"), td("1903")],
      ],
    ]);
    const carried = carry();
    const third = await show(doc, { number: 3, carried });
    const second = await show(doc, { number: 2, carried });
    // Not known yet, so not there.
    expect(third.read()).toEqual([
      "table",
      "  row",
      "    cell: Three",
      "    cell: 1903",
    ]);
    await show(doc, { number: 1, carried });
    for (const [page, name, year] of [
      [second, "Two", "1902"],
      [third, "Three", "1903"],
    ] as const)
      expect(page.read()).toEqual([
        "table",
        "  row",
        "    columnheader: Name",
        "    columnheader: Year",
        "  row",
        `    cell: ${name}`,
        `    cell: ${year}`,
      ]);
  });

  it("keeps each cell in its column, past those that come down from the page before", async () => {
    const down = cell("/RowSpan 2");
    const doc = await made([
      [
        "Table",
        // One that is over by then has no place there.
        ["TR", td("Before", down), td("1", cell("/ColSpan 4"))],
        ["TR", td("2", cell("/ColSpan 4"))],
        [
          "TR",
          td("Both", cell("/ColSpan 2")),
          td("Toledo", down),
          td("1896", down),
          td("One"),
        ],
        ["TR", { page: 1 }, td("a"), td("b"), td("Two")],
      ],
    ]);
    const carried = carry();
    const { read } = await show(doc, { number: 2, carried });
    // Whose words are read there, as they are seen there, and not again here.
    await show(doc, { number: 1, carried });
    expect(read()).toEqual([
      "table",
      "  row",
      "    cell: a",
      "    cell: b",
      "    cell",
      "    cell",
      "    cell: Two",
    ]);
  });

  const column = cell("/Scope /Column");
  const COLUMNS_NEXT = [
    "table",
    "  row",
    "    cell",
    "    columnheader: Year",
    "    columnheader: Size",
    "  row",
    "    rowheader: Rome",
    "    cell: 1902",
    "    cell: 30",
  ];
  const HEAD = ["TR", ["TD"], th("Year"), th("Size")] as Made;
  it.each<[string, Made[], string[]]>([
    [
      "nothing in its corner",
      [["TR", ["TD"], th("Year", column), th("Size", column)]],
      COLUMNS_NEXT,
    ],
    ["headers that say no scope", [HEAD], COLUMNS_NEXT],
    [
      "two rows of headers, a corner in each",
      [["TR", ["TD"], th("Both", cell("/ColSpan 2"))], HEAD],
      [
        "table",
        "  row",
        "    cell",
        "    columnheader across 2: Both",
        ...COLUMNS_NEXT.slice(1),
      ],
    ],
  ])(
    "has its columns' headers on the next, with %s",
    async (_, heads, expected) => {
      const doc = await made([
        [
          "Table",
          ...heads,
          ["TR", th("Paris"), td("1901"), td("20")],
          ["TR", { page: 1 }, th("Rome"), td("1902"), td("30")],
        ],
      ]);
      const carried = carry();
      await show(doc, { number: 1, carried });
      const { read } = await show(doc, { number: 2, carried });
      expect(read()).toEqual(expected);
    },
  );

  it("has no more than its first row for a header's where each begins with a number", async () => {
    const row = (number: string, name: string): Made => [
      "TR",
      td(number),
      th(name),
    ];
    const doc = await made([
      [
        "Table",
        row("1", "Paris"),
        row("2", "Lyon"),
        row("3", "Nice"),
        ["TR", { page: 1 }, td("4"), th("Rome")],
      ],
    ]);
    const carried = carry();
    await show(doc, { number: 1, carried });
    const { read } = await show(doc, { number: 2, carried });
    expect(read().join()).not.toMatch(/Lyon|Nice/);
  });

  it("is not taken for another at the top of the next page", async () => {
    const doc = await made([
      ["Table", ["TR", th("Name"), th("Year")], ["TR", td("One"), td("1901")]],
      { page: 1 },
      ["Table", ["TR", th("Place"), th("Size")], ["TR", td("Two"), td("20")]],
    ]);
    const carried = carry();
    await show(doc, { number: 1, carried });
    const { read } = await show(doc, { number: 2, carried });
    expect(read().slice(0, 4)).toEqual([
      "table",
      "  row",
      "    columnheader: Place",
      "    columnheader: Size",
    ]);
  });

  it.each<[string, Made[]]>([
    ["of other columns", [["TR", th("Place"), th("Size"), th("Cost")]]],
    [
      "just like it",
      [
        ["TR", th("Place"), th("Size")],
        ["TR", td("Paris"), td("20")],
        ["TR", td("Rome"), td("30")],
      ],
    ],
  ])(
    "has no headers but its own, where another %s comes after it on the page before",
    async (_, rows) => {
      const doc = await made([
        [
          "Table",
          ["TR", th("Name"), th("Year")],
          ["TR", { page: 1 }, td("Two"), td("1902")],
          ["TR", td("Three"), td("1903")],
        ],
        { page: 0 },
        ["Table", ...rows],
      ]);
      const carried = carry();
      await show(doc, { number: 1, carried });
      const { read } = await show(doc, { number: 2, carried });
      expect(read()).toEqual([
        "table",
        "  row",
        "    cell: Two",
        "    cell: 1902",
        "  row",
        "    cell: Three",
        "    cell: 1903",
      ]);
    },
  );

  it("says of a cell a header it names on the page before, once that page is read", async () => {
    const { entries } = cell("/Scope /Row", "series");
    const inFrench = {
      entries: { ...entries, ...has({ Lang: "fr" }).entries },
    };
    const doc = await made([
      [
        "Table",
        ["TR", th("Petits formats", inFrench), td("A3")],
        ["TR", { page: 1 }, td("A4", cell("/Headers [(series)]"))],
      ],
    ]);
    const carried = carry();
    const { container, read } = await show(doc, { number: 2, carried });
    expect(read()).toEqual(["table", "  row", "    cell: A4"]);
    await show(doc, { number: 1, carried });
    expect(read()).toEqual(["table", "  row", "    cell (Petits formats): A4"]);
    // In its own language (WCAG 3.1.2).
    expect(within(container).getByText("Petits formats")).toHaveAttribute(
      "lang",
      "fr",
    );
  });

  it("says what it hears of the page before in its own language, which its marks may name", async () => {
    const doc = await made([
      [
        "Table",
        ["Caption", "Liczby"],
        ["TR", th("Miasto"), th("Rok", cell("/Scope /Column", "rok"))],
        [
          "TR",
          { page: 1 },
          td("Rzym"),
          ["TD", cell("/Headers [(rok)]"), "1902"],
        ],
      ],
    ]);
    await speak(doc, ["pl", "pl", "pl"]);
    const carried = carry();
    const { container, read } = await show(doc, { number: 2, carried });
    await show(doc, { carried });
    expect(read()).toEqual([
      'table "Liczby"',
      "  row",
      "    columnheader: Miasto",
      "    columnheader: Rok",
      "  row",
      "    cell: Rzym",
      "    cell (Rok): 1902",
    ]);
    for (const words of ["Liczby", "Miasto", "Rok"])
      expect(
        within(container).getByText(words).closest("[lang]"),
      ).toHaveAttribute("lang", "pl");
  });

  it("is named by a caption its page left at the foot of the one before, which is words there", async () => {
    const doc = await made([
      ["Table", ["Caption", "Table 1."], ["TR", { page: 1 }, td("One")]],
    ]);
    const carried = carry();
    const next = await show(doc, { number: 2, carried });
    const foot = await show(doc, { number: 1, carried });
    expect(foot.read()).toEqual(['"Table 1."']);
    expect(next.read()).toEqual(['table "Table 1."', "  row", "    cell: One"]);
  });

  it("asks nothing more once its page is gone, and keeps nothing of it", async () => {
    const doc = await kept("tagged");
    const carried = carry();
    const { unmount } = await show(doc, { number: 3, carried });
    expect(carried.waiting.size).toBe(1);
    unmount();
    expect(carried.waiting.size).toBe(0);
    // What the page after it may ask for is words and numbers, and no element or function.
    expect(structuredClone(carried.told)).toEqual(carried.told);
  });
});

describe("a table's headers", () => {
  it("are a row's before its first value, and a column's anywhere else, but where they say", async () => {
    expect(
      await read([
        "Table",
        ["TR", th(" "), th("Wide"), th("Tall")],
        ["TR", th("Quarto"), td("24"), td("30")],
        ["TR", th("Octavo"), th("small"), td("15"), th("later")],
        ["TR", th("Folio", cell("/Scope /Column")), td("30"), td("38")],
      ]),
    ).toEqual([
      "table",
      "  row",
      "    columnheader",
      "    columnheader: Wide",
      "    columnheader: Tall",
      "  row",
      "    rowheader: Quarto",
      "    cell: 24",
      "    cell: 30",
      "  row",
      "    rowheader: Octavo",
      "    rowheader: small",
      "    cell: 15",
      "    columnheader: later",
      "  row",
      "    columnheader: Folio",
      "    cell: 30",
      "    cell: 38",
    ]);
  });

  it("describe the cells that name them, and what they name in turn, each once", async () => {
    expect(
      await read([
        "Table",
        [
          "TR",
          th("A long name", cell("/Headers [(b)] /Short (Short)", "a")),
          th("Bee", cell("/Headers [(a) (__proto__) (nobody)]", "b")),
        ],
        [
          "TR",
          td("1", cell("/Headers [(a)]", "c")),
          td("2", cell("/Headers [(constructor)]")),
          // One that is no header.
          td("3", cell("/Headers [(c)]")),
        ],
      ]),
    ).toEqual([
      "table",
      "  row",
      "    columnheader (Bee Short): A long name",
      "    columnheader (Short Bee): Bee",
      "  row",
      "    cell (Short Bee): 1",
      "    cell: 2",
      "    cell: 3",
    ]);
  });
});

it("a table's cells go as far as the PDF has them, and never past what HTML lets one", async () => {
  expect(
    await read([
      "Table",
      [
        "THead",
        [
          "TR",
          th("Corner", cell("/RowSpan 2")),
          th("Both", cell("/ColSpan 2")),
        ],
        ["TR", th("One"), th("Two")],
      ],
      ["TBody", ["TR", th("Row"), td("All", cell("/ColSpan 1000000000"))]],
    ]),
  ).toEqual([
    "table",
    "  rowgroup",
    "    row",
    "      columnheader down 2: Corner",
    "      columnheader across 2: Both",
    "    row",
    "      columnheader: One",
    "      columnheader: Two",
    "  rowgroup",
    "    row",
    "      rowheader: Row",
    "      cell across 1000: All",
  ]);
});

it("a table is read through the divisions in it, named by its caption, wherever that is", async () => {
  expect(
    await read([
      "Table",
      has({ Alt: "Said of it" }),
      ["Div", ["THead", ["TR", th("Name")]]],
      ["NonStruct", ["TBody", ["NonStruct", ["TR", ["Div", td("One")]]]]],
      ["TFoot", ["TR", td("Sum")]],
      ["Caption", "Last"],
    ]),
  ).toEqual([
    'table "Last" (Said of it)',
    "  rowgroup",
    "    row",
    "      columnheader: Name",
    "  rowgroup",
    "    row",
    "      cell: One",
    "  rowgroup",
    "    row",
    "      cell: Sum",
    "  caption: Last",
  ]);
});

it("what no table can hold is read before it or after it", async () => {
  expect(
    await read(
      [
        "Table",
        ["P", "Before its rows"],
        ["TR", td("a"), ["P", "In no cell"]],
        ["P", "After a row"],
        ["TBody", ["TR", td("b")], ["P", "In no row"]],
        ["TR", ["TD", ["Table", ["TR", td("One in it")]]]],
      ],
      ["TR", td("In no table")],
    ),
  ).toEqual([
    "paragraph: Before its rows",
    "table",
    "  row",
    "    cell: a",
    "  rowgroup",
    "    row",
    "      cell: b",
    "  row",
    "    cell",
    "      table",
    "        row",
    "          cell: One in it",
    "paragraph: After a row",
    "paragraph: In no row",
    "paragraph: In no cell",
    '"In no table"',
  ]);
});
