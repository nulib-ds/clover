import { asRead, readingOrder } from "./order";

/** Words in Hebrew: hello, world, peace. */
const [HELLO, WORLD, PEACE] = ["הלו", "עולם", "שלום"];

/** A run as PDF.js reads it, each of its letters 5 wide, from `x` along a line. */
const run = (str: string, x: number, more: object = {}) => ({
  str,
  // Arabic's comma goes either way.
  dir: /[\u0590-\u060b\u060d-\u08ff\ufb1d-\ufefc]/.test(str) ? "rtl" : "ltr",
  width: str.length * 5,
  height: 10,
  transform: [10, 0, 0, 10, x, 700],
  fontName: "one",
  hasEOL: false,
  ...more,
});
/** A vowel's mark over a letter, or under it, painted by itself. */
const point = (str: string, x: number, y = 703) =>
  run(str, x, { width: 0, transform: [10, 0, 0, 10, x, y] });
const mark = (tag: string, id?: string) => ({
  type: "beginMarkedContentProps",
  tag,
  id: id ?? null,
});
const END = { type: "endMarkedContent" };

/** What is read of a page that comes in these pieces. */
const read = (...pieces: object[][]) => {
  const inOrder = readingOrder();
  return [...pieces.flatMap((piece) => inOrder(piece)), ...inOrder()];
};
const words = (items: any[]) => items.map(({ str }) => str);
/** What is read of a line that has one of Hebrew over it. */
const underHebrew = (...line: { transform: number[] }[]) => {
  for (const { transform } of line) transform[5] -= 20;
  return read([run(PEACE.repeat(20), 0), ...line]).slice(1);
};

describe("a line painted from the left", () => {
  it("is read from the right where it is Hebrew, its numbers and other words from the left", () => {
    const line = [
      run(WORLD, 0),
      run(" ", 20),
      run("IIIF 3", 25),
      run(" ", 55),
      run(PEACE, 60),
    ];
    const [one, ...more] = read(line);
    expect(more).toEqual([]);
    // One run, as long as the line, so it is selected and found as one.
    expect(one).toMatchObject({
      str: `${PEACE} IIIF 3 ${WORLD}`,
      dir: "rtl",
      width: 80,
      transform: [10, 0, 0, 10, 0, 700],
    });
  });

  it("has its numbers from the left, in Arabic's own digits too", () => {
    // "The year 2026", each digit a run.
    const digits = [..."٢٠٢٦"].map((digit, n) => run(digit, n * 5));
    const line = [...digits, run(" ", 20), run("سنة", 25)];
    expect(words(read(line)).join("")).toBe("سنة ٢٠٢٦");
  });

  it("is read from the left where a word or two of it is Hebrew", () => {
    const line = [
      run("The word for peace is ", 0),
      run(PEACE, 110),
      run(" here", 130),
    ];
    expect(words(read(line)).join("")).toBe(
      `The word for peace is ${PEACE} here`,
    );
  });

  // Each is painted from the left, at the right of a word in Hebrew.
  it.each([
    ["a list's number", " .9", "9. "],
    ["a list's number, before a name", " Clover .6", "6. Clover "],
    ["a number in brackets", " (1)", "(1) "],
    ["a word in brackets", " (IIIF)", "(IIIF) "],
    ["a bracket that opens there", ") Clover", "Clover ("],
    ["a comma after a name", " ,Clover IIIF", "Clover IIIF, "],
    ["a comma after each name", " ,Clover ,IIIF", "IIIF, Clover, "],
    ["a comma between two names", " Clover, IIIF", "Clover, IIIF "],
    ["a hyphen before a name", "Clover-", "-Clover"],
    ["a mark that is a name's", " Yahoo!", "Yahoo! "],
    ["a short name after a long one", ' ("NU") Clover', 'Clover ("NU") '],
    ["a name that ends in brackets", " Mac (2024)", "Mac (2024) "],
    ["a name that ends in quotes", ' The "Mac"', 'The "Mac" '],
    ["an address", " .https://iiif.io/api/", "https://iiif.io/api/. "],
    ["a part of a hundred", " ,25%", "25%, "],
    ["a part of a hundred, as Arabic has it", " %25", "25% "],
    ["a price", " $25", "$25 "],
    ["a number that is a name's", " Windows 10", "Windows 10 "],
    ["numbers in a row", " 30 20 10", "10 20 30 "],
    ["years with a dash", " 1918–1914", "1914–1918 "],
    ["years with a hyphen", " 1914-1918", "1914-1918 "],
    ["a day", " 24.12.2026", "24.12.2026 "],
    ["a mark in two halves", " \u{1f340} Clover", "Clover \u{1f340} "],
    ["a comma of Arabic's own", " \u060cIIIF", "IIIF\u060c "],
  ])("has %s where it is read in Hebrew", (_, painted, said) => {
    const items = underHebrew(run(PEACE, 0), run(painted, 20));
    expect(words(items)).toEqual([`${said}${PEACE}`]);
  });

  it("has a mark by the word it is on, where another font parts them", () => {
    // "Peace to Clover. (NU)", as Word has it.
    const items = underHebrew(
      run("(NU) Clover", 0),
      run(".", 55, { fontName: "two" }),
      run(" ", 60),
      run(PEACE, 65),
    );
    expect(words(items).join("")).toBe(`${PEACE} Clover. (NU)`);
  });

  it("has its brackets the way they are read, by their shape in the PDF or by their name", () => {
    const said = (str: string) => words(read([run(str, 0)])).join("");
    for (const line of [
      `(${PEACE})`,
      `${WORLD} (${PEACE}), ${HELLO}`,
      `א) ${PEACE}`,
      `${WORLD}(${PEACE})${HELLO}`,
      `(${WORLD} (${PEACE}))`,
      `[${PEACE}] {${WORLD}}`,
      "«كتاب» ‹سلام›",
    ]) {
      expect(said(line)).toBe(line);
      const pairs = "()[]{}«»‹›";
      const shapes = line.replace(
        /[()[\]{}«»‹›]/g,
        (one) => pairs[pairs.indexOf(one) ^ 1],
      );
      expect(said(shapes)).toBe(line);
    }
  });

  it("read from the left has a number among its words in Hebrew where they are read", () => {
    const line = [run("It says ", 0), run(WORLD, 40), run(" 5 ", 60)];
    line.push(run(PEACE, 75), run(" here", 95));
    expect(words(read(line)).join("")).toBe(`It says ${PEACE} 5 ${WORLD} here`);
  });

  it("read from the left has the marks beside its words in Hebrew where they are painted", () => {
    // PDF.js turns them round with the words, where they are of one font.
    const line = [run("It says ", 0), run(`.${PEACE}`, 40), run(" So", 65)];
    expect(words(read(line)).join("")).toBe(`It says ${PEACE}. So`);
  });

  it("goes the way its marks tell, where nothing over it does", () => {
    // Mostly names in English, each with a comma that is painted before it.
    const names = [run(",Clover IIIF ,Northwestern", 0), run(" ", 130)];
    expect(words(read([...names, run(PEACE, 135)])).join("")).toBe(
      `${PEACE} Northwestern, Clover IIIF,`,
    );
    const end = [run(".", 0), run(PEACE, 5), run(" Northwestern", 25)];
    expect(words(read(end)).join("")).toBe(`Northwestern ${PEACE}.`);
  });

  it("keeps words of a font of their own a run that goes from the left", () => {
    const name = run("IIIF 3", 25, { fontName: "two" });
    const items = underHebrew(run(PEACE, 0), run(" ", 20), name);
    expect(items).toMatchObject([
      { str: "IIIF 3", dir: "ltr", width: 30, transform: name.transform },
      { str: ` ${PEACE}`, dir: "rtl", width: 25 },
    ]);
  });

  it("with words of both goes the way of the lines over it", () => {
    const under = (str: string, x: number) =>
      run(str, x, { transform: [10, 0, 0, 10, x, 680] });
    const inEnglish = [
      run("The words for a greeting to all:", 0),
      under("it is ", 0),
      under(WORLD, 30),
      under(" ", 50),
      under(PEACE, 55),
    ];
    expect(words(read(inEnglish)).slice(1).join("")).toBe(
      `it is ${PEACE} ${WORLD}`,
    );
    const inHebrew = [
      run(PEACE.repeat(15), 0),
      under("Northwestern", 0),
      under(" ", 60),
      under(PEACE, 65),
    ];
    expect(words(read(inHebrew)).slice(1).join("")).toBe(
      `${PEACE} Northwestern`,
    );
  });

  it("goes by the lines nearest over it, however the page marks them", () => {
    const at = (y: number) => (str: string, x: number) =>
      run(str, x, { transform: [10, 0, 0, 10, x, y] });
    const [first, second, third, last] = [700, 680, 660, 640].map(at);
    const [english, hebrew] = ["English ".repeat(15), PEACE.repeat(15)];
    const mixed = [last("IIIF", 0), last(" ", 20), last(PEACE, 25)];
    const long = [first(english, 0), second(hebrew, 0), third(hebrew, 0)];
    expect(
      words(read([...long, ...mixed]))
        .slice(3)
        .join(""),
    ).toBe(`${PEACE} IIIF`);
    // Each in a mark, which ends a line and is none.
    const items = read([
      mark("P", "one"),
      first("Words in English", 0),
      END,
      mark("P", "two"),
      second("To", 0),
      second(" ", 10),
      second(WORLD, 15),
      second(PEACE, 35),
      END,
    ]);
    expect(
      words(items.filter(({ str }) => str))
        .slice(1)
        .join(""),
    ).toBe(`To ${PEACE}${WORLD}`);
  });

  it("may go up the page, or on a slope", () => {
    // 3 along for each 4 up.
    const at = (str: string, x: number) =>
      run(str, 0, { transform: [6, 8, -8, 6, 0.6 * x, 700 + 0.8 * x] });
    const items = read([at(WORLD, 0), at(" ", 20), at(PEACE, 25)]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ str: `${PEACE} ${WORLD}`, width: 45 });
  });

  it("has each of its words where that lies, on a slope", () => {
    // Up by 3 for each 4 along, with a blank as wide as its letters are, which parts its words.
    const at = (x: number, y: number) => ({ transform: [8, 6, -6, 8, x, y] });
    const items = read([
      run("a b", 0, { ...at(0, 700), width: 60 }),
      run(PEACE, 0, at(48, 736)),
    ]);
    expect(words(items)).toEqual([PEACE, "a", " ", "b"]);
    expect(items.map(({ transform }) => transform.slice(4))).toEqual([
      [48, 736],
      [0, 700],
      [16, 712],
      [32, 724],
    ]);
  });

  it("of Hebrew alone is read from the right, whatever the lines over it are in", () => {
    const items = read([
      run("The words for a greeting to all:", 0),
      run(".", 0, { transform: [10, 0, 0, 10, 0, 680] }),
      run(PEACE, 5, { transform: [10, 0, 0, 10, 5, 680] }),
    ]);
    expect(words(items).slice(1).join("")).toBe(`${PEACE}.`);
  });

  it("has no blank at its end, which would come between its words and a mark after them", () => {
    expect(words(read([run(" ", 0), run(PEACE, 5)]))).toEqual([PEACE]);
  });

  it("may be a blank alone, which PDF.js has go from the right where it is Arabic's", () => {
    // U+FEFF, a space of no width, lies among Arabic's letters.
    const blank = run("\ufeff", 0, { dir: "rtl" });
    expect(read([blank])).toEqual([blank]);
  });

  it("is one run in each of its fonts", () => {
    const line = [
      run(WORLD, 0),
      run(" ", 20),
      run(HELLO, 25, { fontName: "bold" }),
      run(" ", 40),
      run(PEACE, 45),
    ];
    expect(words(read(line))).toEqual([`${PEACE} `, HELLO, ` ${WORLD}`]);
  });

  it("keeps its end at its end, and a wide blank by itself", () => {
    const line = [
      run(WORLD, 0),
      run(" ", 20, { width: 80 }),
      run(PEACE, 100, { hasEOL: true }),
    ];
    const items = read(line);
    expect(words(items)).toEqual([PEACE, " ", WORLD]);
    expect(items.map(({ hasEOL }) => hasEOL)).toEqual([false, false, true]);
  });

  it("is one line however PDF.js hands it over, and ends where the next begins", () => {
    const next = { transform: [10, 0, 0, 10, 0, 680] };
    expect(
      words(
        read(
          [run(WORLD, 0), run(" ", 20)],
          [run(PEACE, 25), run(HELLO, 0, next)],
        ),
      ),
    ).toEqual([`${PEACE} ${WORLD}`, HELLO]);
  });

  it("has each of its vowels' marks on its letter, where they are painted apart from it", () => {
    // "In writing from", as a Mac has it: the mark on a word's last letter comes before the space
    // at its left and the word, with a space of PDF.js's own.
    const space = run(" ", 10, { width: 3 });
    const line = [run("من", 0), point(" \u064b", 15), space, run("كتابة", 13)];
    expect(words(read(line))).toEqual(["كتابة\u064b من"]);
    // Or it has the space before the mark, and again after it.
    line.splice(1, 0, space);
    expect(words(read(line))).toEqual(["كتابة\u064b من"]);
    // Two of them on one letter in the middle of a word, the outer one first.
    const letters = [
      run("س", 0),
      run("ر", 5),
      point("\u064e", 11),
      point("\u0651", 11),
      run("د", 10),
      run("م", 15),
    ];
    expect(words(read(letters))).toEqual(["مد\u0651\u064eرس"]);
  });

  it("has no space after a mark where there is no room for one", () => {
    const line = [
      run(".", 0),
      point("\u064b", 4.5),
      run(" ", 5, { width: 0 }),
      run("كتابة", 5),
    ];
    expect(words(read(line))).toEqual(["كتابة\u064b."]);
  });

  it("has a mark that is painted first of all in it, and no line before it does", () => {
    const next = { transform: [10, 0, 0, 10, 0, 680] };
    // PDF.js knows of the new line only once it has a letter there, so its end is the mark's.
    const mark = { ...point("\u05b8", 1, 683), hasEOL: true };
    expect(words(read([run(WORLD, 0), mark, run(PEACE, 0, next)]))).toEqual([
      WORLD,
      `${PEACE}\u05b8`,
    ]);
    // Or further along the same line, as in a table.
    const cells = [run(WORLD, 0), point("\u05b8", 101), run(PEACE, 100)];
    expect(words(read(cells))).toEqual([WORLD, `${PEACE}\u05b8`]);
  });

  it("is read in order within what one tag names, and never across two", () => {
    const items = read([
      mark("P", "one"),
      run(WORLD, 0),
      END,
      mark("P", "two"),
      run(PEACE, 25),
      END,
    ]);
    expect(words(items.filter(({ str }) => str))).toEqual([WORLD, PEACE]);
  });
});

it("a mark painted after its letter stays after it", () => {
  // From the right, a letter at a time.
  const line = [run("ש", 10), point("\u05b8", 11), run("ל", 5), run("ם", 0)];
  expect(words(read(line))).toEqual(["ש\u05b8", "ל", "ם"]);
});

it("a mark on no letter is by itself", () => {
  const line = [point("\u05b8", 0), run(" = ", 2), run(PEACE, 17)];
  expect(words(read(line)).join("")).toBe(`${PEACE} = \u05b8`);
});

it("a line painted from its own start is left as it comes, and so is any other", () => {
  const lines = [
    run(PEACE, 60),
    run(WORLD, 30),
    run("One line", 0, { transform: [10, 0, 0, 10, 0, 680], hasEOL: true }),
    run("and another", 0, { transform: [10, 0, 0, 10, 0, 660] }),
  ];
  expect(read(lines)).toEqual(lines);
});

it("Arabic is read as words where each letter has a mark, and is spelled plainly", () => {
  // The word for peace as Chrome's PDFs have it: from the left, each letter by its shape.
  const shapes = ["\ufee1", "\ufefc", "\ufeb3"];
  const items = read(
    shapes.flatMap((shape, n) => [mark("Span"), run(shape, n * 5), END]),
  );
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ str: "سلام", dir: "rtl", width: 15 });
});

it("a letter with its mark is spelled as the two, the letter first, where a PDF has them as one", () => {
  const spelled = (...line: object[]) => words(read(line)).join("");
  // "Peace" in Hebrew, its first letter with its point, painted last of the word.
  expect(spelled(run("ום", 0), run("ל", 10), run("\ufb2a", 15))).toBe(
    "ש\u05c1לום",
  );
  // A mark by itself, which Unicode spells with a space to stand on, and has none in a word.
  expect(spelled(run("ا\ufc60ر", 0))).toBe("ا\u064e\u0651ر");
});

it("a glyph the PDF gives no letter for is none", () => {
  // It would end the words there wherever they are pasted, or read by what ends them at it.
  expect(words(read([run("a\0b", 0)]))).toEqual(["ab"]);
});

describe("glyphs the PDF says the words for", () => {
  const standFor = (actualText: string, ...items: object[]) => [
    { ...mark("Span"), actualText },
    ...items,
    END,
  ];

  it("are those words, whatever their font calls them", () => {
    // Pages has "ft" and "fi" a glyph each, and its fonts have no name for the two.
    const items = read([
      run("The so", 0),
      ...standFor("ft", run("1", 30)),
      run("ware is", 35),
      ...standFor("fi", run(" %", 75, { width: 5 })),
      run("ne.", 80),
    ]);
    expect(words(items)).toEqual(["The so", "ft", "ware is", " ", "fi", "ne."]);
    expect(items[1]).toMatchObject({
      width: 5,
      transform: run("", 30).transform,
    });
    expect(items[4]).toMatchObject({
      width: 5,
      transform: run("", 75).transform,
    });
  });

  it("have them once, with the first, as far as they go along its line", () => {
    const items = read([
      run("So ", 0),
      ...standFor(
        "a plus\n  b",
        run("a", 15),
        run(" ", 20),
        run("+", 25, { fontName: "two" }),
        run(" ", 30),
        run("b", 35),
        run("c", 0, { transform: [10, 0, 0, 10, 0, 680] }),
      ),
      run(" is", 40),
    ]);
    expect(words(items)).toEqual(["So ", "a plus b", " is"]);
    expect(items[1]).toMatchObject({
      width: 25,
      transform: run("", 15).transform,
    });
  });

  it("end a line where the last of them does", () => {
    const at = (x: number) => ({ transform: [10, 0, 0, 10, x, 680] });
    const items = read([
      ...standFor("fine", run("fi", 0), run("ne", 10, { hasEOL: true })),
      run("wares", 0, at(0)),
    ]);
    expect(items.map(({ str, hasEOL }) => [str, hasEOL])).toEqual([
      ["fine", true],
      ["wares", false],
    ]);
  });

  it("are a letter and its mark, with the space at their left after them", () => {
    // Chrome paints each letter's marks before it. "To you" is at the left of "welcome".
    const items = read([
      run("بكم", 0),
      ...standFor(
        "\u0644\u0627\u064b",
        // PDF.js has the space with the mark, and has it again before the letters.
        point(" \u064b", 20),
        run(" ", 15, { width: 6 }),
        // Two letters in one glyph, which the font gives no name.
        run("\0", 20, { width: 9 }),
      ),
      run("أه", 29),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      str: "\u0623\u0647\u0644\u0627\u064b \u0628\u0643\u0645",
      dir: "rtl",
      width: 39,
      transform: run("", 0).transform,
    });
  });

  it.each([4, 0])(
    "lie where their letter does, and not where its mark is painted, %i along it",
    (x) => {
      const [one] = read([
        ...standFor("\u05e9\u05c1", point("\u05c1", x, 711), run("\u05e9", 0)),
      ]);
      expect(one).toMatchObject({ width: 5, transform: run("", 0).transform });
    },
  );

  it("go the way those words do, whatever their font calls them", () => {
    const [one] = read([...standFor(PEACE, run("\0", 0))]);
    expect(one).toMatchObject({ str: PEACE, dir: "rtl" });
  });

  it("go by the outer of two that say it, to its end", () => {
    const items = read([
      { ...mark("Span"), actualText: "one" },
      ...standFor("two", run("1", 0)),
      mark("Span"),
      run("2", 5),
      END,
      END,
      run("3", 10),
    ]);
    expect(words(items)).toEqual(["one", "3"]);
    expect(items[0].width).toBe(10);
  });

  it("are none where it says there are none, and a blank is a blank whatever it says", () => {
    const items = read([
      ...standFor("", run("•", 0)),
      ...standFor("\t", run(" ", 5)),
      // A mark for whoever lays the words out.
      ...standFor("®\u200e", run("®", 10)),
    ]);
    expect(words(items)).toEqual(["", " ", "®"]);
  });
});

it("Chinese characters are spelled plainly, where a PDF has the radicals like them", () => {
  // The Kangxi radicals for sun and for tree.
  expect(words(read([run("\u2f47\u2f4a", 0)]))).toEqual(["日木"]);
});

it("a mark that names no words and hides none is left out, and its end with it", () => {
  const items = [
    mark("P", "one"),
    mark("Artifact"),
    run("Hidden", 0),
    END,
    run("Read", 0),
    END,
  ];
  const [open, artifact, hidden, end, words, close] = items;
  expect(
    read([open, artifact, mark("Span"), hidden, END, end, words, close]),
  ).toEqual(items);
});

describe("the language a mark gives its words", () => {
  const says = (lang: string, ...items: object[]) => [
    { ...mark("Span"), lang },
    ...items,
    END,
  ];
  const languages = (items: any[]) =>
    items.flatMap(({ str, lang }) => (str === undefined ? [] : [[str, lang]]));

  it("goes with them, the inner of two's first, and ends with it", () => {
    expect(
      languages(
        read([
          run("Before", 0),
          ...says(
            "pl-PL",
            run("Po polsku", 100),
            ...says("fr", run("Oui", 200)),
            mark("Span"),
            run("i po", 300),
            END,
          ),
          run("after", 400),
        ]),
      ),
    ).toEqual([
      ["Before", undefined],
      ["Po polsku", "pl-PL"],
      ["Oui", "fr"],
      ["i po", "pl-PL"],
      ["after", undefined],
    ]);
  });

  it("never parts a line, which is still read from its right, each word in its own", () => {
    expect(
      languages(
        read([
          ...says("en-US", run("Mac", 0)),
          ...says("he-IL", run(WORLD, 15), run(HELLO, 35)),
        ]),
      ),
    ).toEqual([
      [HELLO + WORLD, "he-IL"],
      ["Mac", "en-US"],
    ]);
  });
});

describe("a link's words", () => {
  const backwards = (one: string) => [...one].reverse().join("");

  it("are in the order the page has them", () => {
    const text = `${PEACE}IIIF${WORLD}`;
    expect(asRead(`${backwards(WORLD)} IIIF`, text)).toBe(`IIIF ${WORLD}`);
    expect(asRead(backwards(PEACE), text)).toBe(PEACE);
    // With its brackets, which are painted by their shape.
    expect(asRead(`(IIIF) ${backwards(PEACE)}`, `${PEACE}(IIIF)`)).toBe(
      `${PEACE} (IIIF)`,
    );
    // Its first letter with its point in one glyph.
    expect(asRead("םול\ufb2a", "ש\u05c1לום")).toBe("ש\u05c1לום");
    // Where the page has them as they come, they stay.
    expect(asRead(PEACE, text)).toBe(PEACE);
    expect(asRead("a link to IIIF", text)).toBe("a link to IIIF");
  });

  it("are in that order on a line from the left too, with more Hebrew in them than not", () => {
    const words = `${PEACE} ${WORLD}`;
    expect(asRead(`is ${backwards(words)}`, `Itis${PEACE}${WORLD}`)).toBe(
      `is ${words}`,
    );
  });

  it("have no space where Chinese and Japanese have none", () => {
    expect(asRead("リ ン ク IIIF", "")).toBe("リンク IIIF");
    expect(asRead("ビ ュ ー ア ・ ペ ー ジ", "")).toBe("ビューア・ページ");
    // Thai has one between phrases.
    expect(asRead("ภาษาไทย ลาว", "")).toBe("ภาษาไทย ลาว");
  });
});
