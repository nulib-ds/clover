import { act, createEvent, fireEvent, screen } from "@testing-library/react";

import { sheetOf, type Run } from "./layer";
import { fitPainted, placeLinks, readLinks, type PdfLink } from "./links";
import { pageId } from "./PageWords";
import { CARD, has, kept, made, show, type Made } from "./testing/pdf";
import { str } from "../../../fixtures/pdf/make/file.mjs";
import type { OpenPdf, PDFPageProxy } from "../engine";

/** What a link says of where it goes: to an address, or to a page of its PDF, from 0. */
const toAddress = (address: string) => ({
  A: `<< /S /URI /URI ${str(address)} >>`,
});
const toPage = (page: number) => ({ Dest: `[${page} /Fit]` });
const HERE = toAddress("https://example.org/here");

const link = (name: string) => screen.getByRole("link", { name });
/** Those of a link that runs over more than one line, but the first, which is its own. */
const boxesIn = (anchor: Element) =>
  anchor.querySelectorAll<HTMLElement>(".clover-pdf-link-box");
/** How far each side of a link's first box is from the page's. */
const insets = ({ style }: HTMLElement) =>
  [style.left, style.top, style.right, style.bottom].map((inset) =>
    Number(/, ([\d.]+)px\)$/.exec(inset)![1]),
  );

describe("an untagged PDF's links", () => {
  it("are read after the last words they cover, and named by them, or by where they go", async () => {
    const { read } = await show(await kept("untagged"));
    expect(read()).toEqual([
      '"Links without tags This file has no tags. The first link goes to an address, iiif.io, and has a"',
      'link "iiif.io" (Opens in a new tab.)',
      '"border of its own. The next is over a picture, and has no words of its own:"',
      'link "https://iiif.io/api/image/3.0/" (Opens in a new tab.)',
      '"The next begins at the end of one line and ends on another: the IIIF Presentation API, version 3.0."',
      'link "the IIIF Presentation API, version 3.0" (Opens in a new tab.)',
      '"One has an address relative to this file’s, notes.html. One goes to the"',
      'link "notes.html" (Opens in a new tab.)',
      '"second page. And one is an action a viewer names, not an address:"',
      'link "the second page"',
      '"Next page."',
    ]);
  });

  it("are where the PDF has them, with a box for each line they run over", async () => {
    await show(await kept("untagged"));
    // The picture is 160 by 100 on a page of 420 by 595.
    expect(insets(link("https://iiif.io/api/image/3.0/"))).toEqual([
      40, 154, 220, 341,
    ]);
    const over = link("the IIIF Presentation API, version 3.0");
    const [second, ...more] = boxesIn(over);
    expect(more).toHaveLength(0);
    // At the start of the next line, measured from the first box, which it is in.
    expect(second.style.left).toMatch(
      /, 39px\) - max\(.*, 333\.8\d*px\) - 0px\)$/,
    );
    expect(boxesIn(link("iiif.io"))).toHaveLength(0);
    for (const one of screen.getAllByRole("link")) {
      expect(one).toHaveClass("clover-pdf-link");
      // Over the words, wherever it is among them.
      expect(one.style.zIndex).toBe("1");
    }
  });

  it("are there on a page that starts elsewhere on its sheet too, as one that is cropped", async () => {
    const tags: Made[] = [["P", ["Link", { text: "Here", link: HERE }]]];
    await show(await made(tags));
    await show(await made(tags, { cut: true }));
    const [whole, cut] = screen.getAllByRole("link").map(insets);
    expect(cut).toEqual(whole.map((inset, n) => inset + [-9, 9, 9, -9][n]));
  });

  it("are where they are on a small page, with their border, whose layer has more pixels", async () => {
    await show(
      await made(
        [
          {
            text: "Here",
            link: { ...HERE, Border: "[4 3 1]", C: "[0 0 1]" },
          },
        ],
        { tagged: false, size: CARD },
      ),
    );
    // From 47, 49 to 75.4, 64, on a page of 240 by 180.
    expect(insets(link("Here"))).toEqual([94, 98, 329.2, 232]);
    const { style } = link("Here");
    expect(style.borderWidth).toBe("2px 2px 2px");
    expect(style.borderRadius).toBe("8px / 6px");
  });

  it("have a ring for each box, out of sight until focus, as large as it shows in the web page", async () => {
    await show(await kept("untagged"));
    const over = link("the IIIF Presentation API, version 3.0");
    for (const box of [over, ...boxesIn(over)]) {
      const [ring, ...more] = [...box.children].filter(
        ({ className }) => className === "clover-pdf-link-ring",
      ) as HTMLElement[];
      expect(more).toHaveLength(0);
      const { display, width, height, pointerEvents } = ring.style;
      expect([display, pointerEvents]).toEqual(["none", "none"]);
      expect([width, height]).toEqual(
        Array(2).fill("calc((100% + 0px) * var(--clover-pdf-shown))"),
      );
    }
  });

  it("have their ring, and any more lines, by the outside of the border the PDF gives them", async () => {
    const inTwo = (more: Record<string, string>): Made => [
      "Link",
      { text: "Broken over", link: { ...HERE, C: "[0 0 1]", ...more } },
      { text: "two lines", link: { ...HERE, C: "[0 0 1]", ...more } },
    ];
    await show(
      await made([
        inTwo({ Border: "[0 0 2]" }),
        inTwo({ BS: "<< /W 2 /S /U >>" }),
      ]),
    );
    const [boxed, underlined] = screen.getAllByRole("link").map((anchor) => {
      const [{ style: more }] = boxesIn(anchor);
      const ring = anchor.querySelector<HTMLElement>(".clover-pdf-link-ring")!;
      const { left, top, width, height } = ring.style;
      return [
        ...[more.left, more.top, more.right, more.bottom].map(
          (inset) => / - (\w+)\)$/.exec(inset)![1],
        ),
        ...[left, top].map((inset) => /^calc\((\S+) - /.exec(inset)![1]),
        ...[width, height].map((size) => /\+ (\w+)\)/.exec(size)![1]),
      ];
    });
    expect(boxed).toEqual(
      ["2px", "2px", "2px", "2px"].concat(["-2px", "-2px", "4px", "4px"]),
    );
    expect(underlined).toEqual(
      ["0px", "0px", "0px", "2px"].concat(["0px", "0px", "0px", "2px"]),
    );
  });

  it("take nothing of the look a web page gives its own links", async () => {
    await show(await kept("untagged"));
    const over = link("the IIIF Presentation API, version 3.0");
    for (const { style } of [over, ...boxesIn(over)]) {
      expect(style.position).toBe("absolute");
      expect(style.margin).toBe("0px");
      expect(style.padding).toBe("0px");
      expect(style.background).toBe("none");
      expect(style.borderWidth).toBe("0px");
    }
  });

  it("have the border the PDF gives them", async () => {
    await show(
      await made(
        [
          { text: "Boxed", link: { ...HERE, Border: "[4 3 2]", C: "[0 0 1]" } },
          {
            text: "Dashed",
            link: { ...HERE, Border: "[0 0 1 [3 2]]", C: "[1 0 0]" },
          },
          {
            text: "Underlined",
            link: { ...HERE, BS: "<< /W 1 /S /U >>", C: "[1 0 0]" },
          },
          { text: "Plain", link: HERE },
          // With no color, as many have it: to be pressed, and not to be seen.
          { text: "Clear", link: { ...HERE, Border: "[0 0 2]", C: "[]" } },
        ],
        { tagged: false },
      ),
    );
    const { style } = link("Boxed");
    expect(style.borderStyle).toBe("solid");
    expect(style.borderWidth).toBe("2px 2px 2px");
    expect(style.borderColor).toBe("rgb(0, 0, 255)");
    expect(style.borderRadius).toBe("4px / 3px");
    expect(link("Dashed").style.borderStyle).toBe("dashed");
    expect(link("Underlined").style.borderWidth).toBe("0px 0px 1px");
    // And none of the web page's own, which many give their links in place of an underline.
    for (const name of ["Plain", "Clear"])
      expect(link(name).style.borderWidth).toBe("0px");
  });
});

describe("where a link goes", () => {
  it("is an address in a new tab, which it says, and which never hears from here", async () => {
    await show(await kept("untagged"));
    expect(link("iiif.io")).toHaveAttribute("href", "https://iiif.io/");
    expect(link("iiif.io")).toHaveAttribute("target", "_blank");
    expect(link("iiif.io")).toHaveAttribute("rel", "noopener noreferrer");
    expect(link("iiif.io")).toHaveAccessibleDescription("Opens in a new tab.");
    // One that is relative is to the PDF's own place, never the web page's.
    expect(link("notes.html")).toHaveAttribute(
      "href",
      "https://example.org/files/notes.html",
    );
  });

  it("is a mail in the visitor's own program", async () => {
    const address = "mailto:someone@example.org";
    await show(
      await made([["P", { text: "Write", link: toAddress(address) }]]),
    );
    expect(link("Write")).toHaveAttribute("href", address);
    expect(link("Write")).not.toHaveAttribute("target");
    expect(link("Write")).not.toHaveAccessibleDescription();
  });

  it("is a page of the PDF, by the id its group has, and through the view", async () => {
    const doc = await kept("tagged");
    const { onPage } = await show(doc, { number: 3 });
    // By a name the PDF has for the place.
    const folding = link("Folding a sheet");
    expect(folding).toHaveAttribute("href", `#${pageId(doc, 1)}`);
    expect(pageId(doc, 1)).toBe(`clover-pdf-${doc.id}-page-2`);
    expect(folding).not.toHaveAttribute("target");
    expect(folding).not.toHaveAccessibleDescription();
    // With a key held it is the browser's: a new tab, or a new window.
    for (const key of ["ctrlKey", "metaKey", "shiftKey", "altKey"]) {
      const held = createEvent.click(folding, { [key]: true });
      // jsdom goes nowhere, and says so.
      document.addEventListener("click", (event) => event.preventDefault(), {
        once: true,
      });
      const stopped = vi.spyOn(held, "preventDefault");
      fireEvent(folding, held);
      expect(stopped).toHaveBeenCalledTimes(1);
    }
    expect(onPage).not.toHaveBeenCalled();
    expect(fireEvent.click(folding)).toBe(false);
    expect(onPage).toHaveBeenCalledTimes(1);
    expect(onPage).toHaveBeenCalledWith(1);
  });

  it("is somewhere Clover follows, or its words are words", async () => {
    const LEFT_OUT = {
      Script: toAddress("javascript:alert(1)"),
      Data: toAddress("data:text/html,hello"),
      File: toAddress("file:///etc/hosts"),
      // Two that PDF.js lets by.
      Transfer: toAddress("ftp://example.org/list.txt"),
      Telephone: toAddress("tel:+15550100"),
      Action: { A: "<< /S /Named /N /NextPage >>" },
      Reset: { A: "<< /S /ResetForm >>" },
      Tip: { Contents: str("A tip alone") },
      Nowhere: { Dest: "(nowhere)" },
      "Past the last page": toPage(98),
    };
    const { container, read } = await show(
      await made(
        Object.entries(LEFT_OUT).map(
          ([text, link]): Made => ["P", ["Link", { text, link }]],
        ),
      ),
    );
    expect(read()).toEqual(
      Object.keys(LEFT_OUT).map((words) => `paragraph: ${words}`),
    );
    expect(container.querySelector("a")).toBeNull();
  });

  it("is nothing where the PDF hides it", async () => {
    await show(
      await made([{ text: "Hidden", link: { ...HERE, F: "2" } }], {
        tagged: false,
      }),
    );
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("is there beside a comment whose window has no size, or no place at all", async () => {
    const window = (Rect: string) => ({ Subtype: "/Popup", Rect });
    const { read } = await show(
      await made([
        ["P", { text: "A site", link: HERE }],
        { loose: "Noted", link: window("[0 0 0 0]") },
        // What is no box at all is none.
        { loose: "And again", link: window("null") },
      ]),
    );
    expect(read()).toEqual([
      "paragraph",
      '  "A site"',
      '  link "A site" (Opens in a new tab.)',
      '"Noted And again"',
    ]);
  });

  it("is there beside another that can't be read", async () => {
    const doc = await made([
      { text: "A site", link: HERE },
      { text: "Broken", link: HERE },
    ]);
    const page = await doc.pdf.getPage(1);
    const [one, other] = await page.getAnnotations();
    vi.spyOn(page, "getAnnotations").mockResolvedValue([
      one,
      { ...other, quadPoints: null },
    ]);
    await show(doc);
    expect(screen.getAllByRole("link")).toEqual([link("A site")]);
  });

  it("is nothing where no part of it is on the page", async () => {
    const off = (words: string, Rect: string): Made => [
      "P",
      ["Link", { text: words, link: { ...HERE, Rect } }],
    ];
    const { read } = await show(
      await made([
        off("Beside it", "[-60 640 -9 660]"),
        off("Under it", "[60 -30 90 -9]"),
      ]),
    );
    expect(read()).toEqual(["paragraph: Beside it", "paragraph: Under it"]);
  });
});

describe("a link to a page PDF.js is slow to find", () => {
  /** A PDF whose links to pages wait: `find` says which page one is, or none where it is none. */
  const slow = async (tags: Made[], options = {}) => {
    const doc = await made(tags, options);
    const asked: [name: string, find: (index?: number) => void][] = [];
    vi.spyOn(doc.pdf, "getDestination").mockImplementation(
      (name) =>
        new Promise((resolve) => {
          asked.push([
            name,
            (index) => resolve(index === undefined ? null : [index]),
          ]);
        }),
    );
    const find = (name: string, index?: number) =>
      act(async () => {
        for (const [one, find] of asked) if (one === name) find(index);
      });
    return { doc, find };
  };
  const toName = (name: string) => ({ Dest: `(${name})` });

  it("never keeps the page's words waiting, and goes there once it can", async () => {
    const { doc, find } = await slow([
      ["P", ["Link", { text: "Chapter one", link: toName("one") }]],
      ["P", ["Link", { text: "Chapter two", link: toName("two") }]],
      ["P", "Plain words"],
      { page: 1 },
      ["P", "Here"],
    ] as Made[]);
    const { read, onPage } = await show(doc);
    expect(read()).toEqual([
      "paragraph",
      '  link "Chapter one"',
      "paragraph",
      '  link "Chapter two"',
      "paragraph: Plain words",
    ]);
    // Pressed before then, and another after it: only the last is still meant.
    for (const name of ["Chapter one", "Chapter two"])
      expect(fireEvent.click(link(name))).toBe(false);
    expect(onPage).not.toHaveBeenCalled();
    await find("two", 1);
    expect(onPage.mock.calls).toEqual([[1]]);
    expect(link("Chapter two")).toHaveAttribute("href", `#${pageId(doc, 1)}`);
    await find("one", 0);
    expect(onPage).toHaveBeenCalledTimes(1);
    fireEvent.click(link("Chapter one"));
    expect(onPage).toHaveBeenLastCalledWith(0);
  });

  it("is words where there is no such page, each a word of its own", async () => {
    const { doc, find } = await slow([
      [
        "P",
        { text: "See" },
        [
          "Link",
          { text: "a chapter", link: toName("old") },
          { text: "that is gone", link: toName("old") },
        ],
        "for more.",
      ],
      [
        "Link",
        has({ Lang: "fr" }),
        { text: "One", link: toName("one"), gap: 9 },
        { text: "two", link: toName("old") },
      ],
    ]);
    const { read, container } = await show(doc);
    expect(read()).toEqual([
      "paragraph",
      '  "See"',
      '  link "a chapter that is gone"',
      '  "for more."',
      'link "One"',
      'link "two"',
    ]);
    await find("old");
    await find("one", 0);
    expect(read()).toEqual([
      "paragraph: See a chapter that is gone for more.",
      'link "One"',
      '"One two"',
    ]);
    expect(container.querySelectorAll("a")).toHaveLength(1);
    expect(screen.getByText("One").closest("[lang]")).toHaveAttribute(
      "lang",
      "fr",
    );
  });

  it("is what its tag says where there is no such page, and nothing to read there", async () => {
    const { doc, find } = await slow([
      ["Link", has({ Alt: "A map" }), { picture: true, link: toName("none") }],
    ]);
    const { read } = await show(doc);
    expect(read()).toEqual(['link "A map"']);
    await find("none");
    expect(read()).toEqual(['img "A map"']);
  });

  it("is there once it has a name, where that is its page's place", async () => {
    const { doc, find } = await slow([
      ["L", ["LI", ["Link", { picture: true, link: toName("one") }]]],
    ]);
    await show(doc);
    const one = screen.getByRole("listitem").querySelector("a")!;
    expect(one).not.toBeVisible();
    expect(one).not.toHaveAccessibleName();
    await find("one", 0);
    expect(one).toBeVisible();
    expect(one).toHaveAccessibleName("1 / 1");
  });

  it("is not taken from under focus where there is no such page", async () => {
    const { doc, find } = await slow([
      ["Link", { text: "Chapter one", link: toName("none") }],
    ]);
    await show(doc);
    const one = link("Chapter one");
    one.focus();
    await find("none");
    expect(one).toHaveFocus();
    act(() => one.blur());
    expect(one).not.toBeInTheDocument();
  });

  it("goes nowhere once its page of words is gone", async () => {
    const { doc, find } = await slow([
      ["Link", { text: "Chapter one", link: toName("one") }],
    ]);
    const { onPage, unmount } = await show(doc);
    fireEvent.click(link("Chapter one"));
    unmount();
    await find("one", 0);
    expect(onPage).not.toHaveBeenCalled();
  });
});

describe("a link's name", () => {
  const Contents = str("Said by the link");

  it("is its words, else its tag's, else its own, else where it goes", async () => {
    await show(
      await made([
        [
          "Link",
          has({ Alt: "Said by its tag" }),
          { text: "Its words", link: { ...HERE, Contents } },
        ],
        [
          "Link",
          has({ Alt: "Said by its tag" }),
          { picture: true, link: { ...HERE, Contents } },
        ],
        ["Link", { picture: true, link: { ...HERE, Contents } }],
        ["Link", { picture: true, link: HERE }],
        ["Link", { picture: true, link: toPage(0) }],
      ]),
    );
    expect(
      screen.getAllByRole("link").map((one) => one.getAttribute("aria-label")),
    ).toEqual([
      "Its words",
      "Said by its tag",
      "Said by the link",
      "https://example.org/here",
      "1 / 1",
    ]);
    for (const one of screen.getAllByRole("link"))
      expect(one).not.toHaveAttribute("title");
  });

  it("is words, whatever is in them", async () => {
    const words = '"><img src=x onerror=alert(1)>';
    const { container } = await show(
      await made([["P", ["Link", { text: words, link: HERE }]]]),
    );
    expect(link(words)).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("is one for a link broken in two, and each one's own where one tag has two", async () => {
    const { read } = await show(
      await made([
        [
          "Link",
          { text: "Broken over", link: HERE },
          { text: "two lines", link: HERE },
        ],
        [
          "Link",
          { text: "One", link: toAddress("https://example.org/1"), gap: 9 },
          { text: "two", link: toAddress("https://example.org/2") },
        ],
      ]),
    );
    expect(read()).toEqual([
      'link "Broken over two lines" (Opens in a new tab.)',
      'link "One" (Opens in a new tab.)',
      'link "two" (Opens in a new tab.)',
    ]);
  });
});

describe("a link's place among the words", () => {
  it("is its own along a line, and after the nearest words above where it covers none", async () => {
    const { read } = await show(
      await made(
        [
          { text: "First", link: toAddress("https://example.org/1"), gap: 30 },
          { text: "second", link: toAddress("https://example.org/2") },
          "Over the picture.",
          { picture: true, link: HERE },
          "Under it.",
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual([
      '"First"',
      'link "First" (Opens in a new tab.)',
      '"second"',
      'link "second" (Opens in a new tab.)',
      '"Over the picture."',
      'link "https://example.org/here" (Opens in a new tab.)',
      '"Under it."',
    ]);
  });

  it("is after the words before it on its line, where it is on an icon there", async () => {
    const { read } = await show(
      await made(
        [
          "A paper",
          { text: "Ada Lovelace", gap: 4 },
          { text: " ", link: HERE, gap: 4 },
          "and others",
          "The next line",
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual([
      '"A paper Ada Lovelace"',
      'link "https://example.org/here" (Opens in a new tab.)',
      '"and others The next line"',
    ]);
  });

  it("is first where the page has no words", async () => {
    const { read } = await show(
      await made([{ picture: true, link: HERE }], { tagged: false }),
    );
    expect(read()).toEqual([
      'link "https://example.org/here" (Opens in a new tab.)',
    ]);
  });

  /** What is read, of runs and of the links over these boxes, each link by its number. */
  const placed = async (
    lines: [text: string, from: Run["from"], to: Run["to"]][],
    boxes: [left: number, top: number, right: number, bottom: number][],
    dir = "ltr",
  ) => {
    const element = document.createElement("div");
    const runs = lines.map(([text, from, to]): Run => {
      const words = document.createElement("span");
      words.dir = dir;
      words.textContent = text;
      element.append(words);
      return { element: words, text, size: 10, from, to };
    });
    const links = boxes.map(([left, top, right, bottom], n) => {
      const box = { left, top, right, bottom };
      const to = `link ${n}`;
      return { id: "", boxes: [box], to, place: to, covers: "", says: "" };
    });
    const makeLink = ([{ place }]: PdfLink[]) => {
      const link = document.createElement("a");
      link.textContent = place;
      return link;
    };
    const { signal } = new AbortController();
    const layer = { element, runs, lies: new Map() };
    await placeLinks(layer, links, makeLink, signal);
    return [...element.children].map((one) => one.textContent);
  };

  it("is after the words to its right on a line read from there", async () => {
    const names = await placed(
      [
        ["עדה לאבלייס", [200, 57], [300, 57]],
        ["ואחרים", [100, 57], [175, 57]],
      ],
      [[180, 50, 195, 62]],
      "rtl",
    );
    expect(names).toEqual(["עדה לאבלייס", "link 0", "ואחרים"]);
  });

  it.each([
    ["ltr", "across", ["link 1", "link 0"]],
    ["rtl", "across", ["link 0", "link 1"]],
    ["ltr", "down", ["link 1", "link 0"]],
    ["rtl", "down", ["link 0", "link 1"]],
  ])("is along its line as that is read: %s, %s", async (dir, way, order) => {
    const line = way === "across";
    const at = (along: number, over: number): [number, number] =>
      line ? [along, over] : [over, along];
    const over = (from: number, to: number) =>
      [...at(from, 50), ...at(to, 62)] as [number, number, number, number];
    expect(
      await placed(
        [["Two links", at(100, 57), at(300, 57)]],
        [over(220, 280), over(110, 170)],
        dir,
      ),
    ).toEqual(["Two links", ...order]);
  });

  it("is after the words over it, not those beside it, where it is taller than a few lines", async () => {
    expect(
      await placed(
        [
          ["Over the picture", [300, 50], [400, 50]],
          ["Beside its head", [100, 90], [295, 90]],
          ["beside its middle", [100, 105], [295, 105]],
          ["and its foot", [100, 120], [295, 120]],
        ],
        [[300, 60, 400, 150]],
      ),
    ).toEqual([
      "Over the picture",
      "link 0",
      "Beside its head",
      "beside its middle",
      "and its foot",
    ]);
  });

  it.each([90, 180, 270])(
    "is after the words before it on a page turned %i degrees too",
    async (rotate) => {
      const { read } = await show(
        await made(
          [
            "A paper",
            { text: "Ada Lovelace", gap: 4 },
            { text: " ", link: HERE, gap: 9 },
            "and others",
            "Over the picture.",
            { picture: true, link: toAddress("https://example.org/picture") },
            "Under it.",
          ],
          { tagged: false, rotate },
        ),
      );
      expect(read()).toEqual([
        '"A paper Ada Lovelace"',
        'link "https://example.org/here" (Opens in a new tab.)',
        '"and others Over the picture."',
        'link "https://example.org/picture" (Opens in a new tab.)',
        '"Under it."',
      ]);
    },
  );

  it("is after all of the line over it, and with others there as the PDF has them", async () => {
    const line = { text: "Over ", size: 14, gap: 0 };
    const { read } = await show(
      await made(
        [
          { ...line },
          { text: "the ", gap: 0 },
          { text: "pictures.", size: 12 },
          { picture: true, link: toAddress("https://example.org/1"), gap: 150 },
          { picture: true, link: toAddress("https://example.org/2") },
          { picture: true, link: toAddress("https://example.org/3") },
          "Under them.",
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual([
      '"Over the pictures."',
      'link "https://example.org/1" (Opens in a new tab.)',
      'link "https://example.org/2" (Opens in a new tab.)',
      'link "https://example.org/3" (Opens in a new tab.)',
      '"Under them."',
    ]);
  });

  it("is along the words it shares with another, whichever the PDF has first", async () => {
    const over = (address: string, from: number, to: number) => ({
      ...toAddress(address),
      Rect: `[${from} 645 ${to} 660]`,
    });
    const { read } = await show(
      await made(
        [
          {
            text: "First and second",
            link: over("https://example.org/2", 113, 154),
          },
          { text: " ", link: over("https://example.org/1", 47, 82) },
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual([
      '"First and second"',
      'link "First" (Opens in a new tab.)',
      'link "second" (Opens in a new tab.)',
    ]);
  });

  it("is never among words that are hidden, since a key reaches it (WCAG 4.1.2)", async () => {
    const { container } = await show(
      await made([
        ["P", { artifact: "A running head", link: HERE }],
        ["Artifact", { text: "Another", link: HERE }],
        ["Figure", has({ Alt: "A map" }), { text: "Here", link: HERE }],
        [
          "Figure",
          has({ Alt: "Another" }),
          { text: "Or ", inside: [["Link", { text: "there", link: HERE }]] },
        ],
        // One that no tag has, on words that are hidden twice over.
        [
          "Figure",
          has({ Alt: "A third" }),
          { text: "And ", inside: [{ artifact: "here too" }] },
        ],
        { loose: " ", link: { ...HERE, Rect: "[80 573 130 588]" } },
      ]),
    );
    expect(screen.getAllByRole("link")).toHaveLength(5);
    expect(container.querySelector('[aria-hidden="true"] a')).toBeNull();
  });
});

describe("words a page paints over its own", () => {
  const typed = (words: string) => ({
    Subtype: "/FreeText",
    Contents: str(words),
    DA: "(/F1 11 Tf 0 g)",
  });

  it("are read after those before them, as a form's are after their label", async () => {
    const { read, container } = await show(
      await made(
        [
          "A form to lend a book.",
          { text: "Name:", gap: 4 },
          { text: "     ", link: typed("Ada Lovelace"), gap: 4 },
          "(in full)",
          "Date:",
          { text: "     ", link: typed("Today,\nor sooner") },
          "Signed:",
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual([
      '"A form to lend a book. Name: Ada Lovelace (in full) Date: Today, or sooner Signed:"',
    ]);
    expect(container.querySelector("[id*=pdfjs]")).toBeNull();
  });

  it.each([
    [0, "[100 600 200 620]"],
    [90, "[100 500 120 620]"],
  ])(
    "have a link on them after them, and are turned by %i degrees",
    async (turn, Rect) => {
      const note = { ...typed("See the list"), Rect, Rotate: String(turn) };
      const { read } = await show(
        await made(
          [
            { text: "Over it", link: note },
            { text: " ", link: { ...HERE, Rect } },
          ],
          { tagged: false },
        ),
      );
      expect(read()).toEqual([
        '"Over it See the list"',
        'link "https://example.org/here" (Opens in a new tab.)',
      ]);
    },
  );

  it("have a link on them and on their label after them both", async () => {
    const { read } = await show(
      await made(
        [
          { text: "See:", gap: 4 },
          { text: "     ", link: typed("the list") },
          { text: " ", link: { ...HERE, Rect: "[47 645 130 660]" } },
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual([
      '"See: the list"',
      'link "See:" (Opens in a new tab.)',
    ]);
  });

  it("are read after the label on their line, or over them, or that they lie on", async () => {
    const blank = (words: string, more = {}) => ({
      text: "     ",
      link: { ...typed(words), ...more },
    });
    const { read } = await show(
      await made(
        [
          "Every line of it is to be filled in by whoever asks for the book.",
          { text: "Name:", gap: 90 },
          blank("Ada Lovelace"),
          { text: "Book:", gap: 90 },
          { ...blank("Sketch"), gap: 9 },
          blank("1843"),
          // Each of these is over the start of its own.
          { text: "Lent", gap: 60 },
          "Due",
          { ...blank("May 1"), gap: 53.4 },
          blank("June 1"),
          // As this is, though the words of another column are beside what is under it.
          { text: "Keep it", gap: 60 },
          "Signed",
          { text: "dry.", gap: 79.8 },
          blank("Ada"),
          {
            text: "Notes",
            link: { ...typed("None"), Rect: "[47 500 400 570]" },
          },
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual([
      `"Every line of it is to be filled in by whoever asks for the book. ${[
        "Name: Ada Lovelace",
        "Book: Sketch 1843",
        "Lent May 1",
        "Due June 1",
        "Keep it Signed Ada dry.",
        "Notes None",
      ].join(" ")}"`,
    ]);
  });

  const field = (words: string, along: number) => ({
    loose: "",
    gap: 0,
    link: { ...typed(words), Rect: `[${48 + along} 645 ${128 + along} 659]` },
  });
  const [first, last] = [field("Ada", 80), field("Lovelace", 275)];
  it.each([
    ["first", [first, last]],
    ["last", [last, first]],
  ])(
    "are in the order of their labels in one mark, with the %s name first in the PDF",
    async (_, fields) => {
      const { read } = await show(
        await made([
          // As Word marks a whole line, in several runs.
          [
            "P",
            {
              text: "First name:",
              inside: [{ loose: "Last name:", out: [200, 0] }],
            },
            "",
          ],
          ["P", "Thank you."],
          ["NonStruct", ...fields],
        ]),
      );
      expect(read()).toEqual([
        "paragraph: First name: Last name:",
        '"Ada Lovelace"',
        "paragraph: Thank you.",
      ]);
    },
  );

  it("are a choice as its list shows it, and never a password, or what a button should not have", async () => {
    const field = (more: Record<string, string>) => ({
      text: " ",
      link: { Subtype: "/Widget", AP: "<< /N 2 0 R >>", ...more },
      gap: 6,
    });
    const { read } = await show(
      await made(
        [
          { text: "Country:", gap: 6 },
          field({
            FT: "/Ch",
            Opt: "[[(mx) (Mexico)] [(pe) (Peru)]]",
            V: "(pe)",
          }),
          { text: "Key:", gap: 6 },
          field({ FT: "/Tx", Ff: "8192", V: "(secret)" }),
          // To be pressed: what it says is in its picture, which PDF.js doesn't read.
          field({ FT: "/Btn", Ff: "65536", V: "(Off)" }),
          "The end",
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual(['"Country: Peru Key: The end"']);
  });

  it("are a box with a tick or with none, where a field is one", async () => {
    const box = (
      value: string,
      more = {},
      states = "/Yes 2 0 R /Off 2 0 R",
    ) => ({
      text: " ",
      link: {
        Subtype: "/Widget",
        FT: "/Btn",
        V: value,
        AS: value,
        // The page's picture stands for the look of each.
        AP: `<< /N << ${states} >> >>`,
        ...more,
      },
      gap: 6,
    });
    const oneOf = (value: string) =>
      box(
        "/Off",
        { Ff: "49152", Parent: "<< /V /B >>" },
        `/${value} 2 0 R /Off 2 0 R`,
      );
    const { read } = await show(
      await made(
        [
          "Lent for",
          box("/Yes"),
          "study",
          box("/Off"),
          "a show",
          // With no look while it has no tick, there is nothing to see.
          box("/Off", {}, "/Yes 2 0 R"),
          "a copy",
          { text: "Member?", gap: 6 },
          oneOf("A"),
          { text: "Yes", gap: 6 },
          oneOf("B"),
          "No",
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual([
      '"Lent for ☑ study ☐ a show a copy Member? ☐ Yes ☑ No"',
    ]);
  });

  it("lie where the picture has them, turned as the PDF says", async () => {
    const { container } = await show(
      await made(
        [
          {
            text: "     ",
            link: { ...typed("Across"), Rect: "[50 600 90 620]" },
          },
          {
            text: "     ",
            link: { ...typed("Up"), Rect: "[100 600 120 640]", Rotate: "90" },
          },
          {
            text: "     ",
            link: { ...typed("On\ntwo lines"), Rect: "[150 600 190 640]" },
          },
          {
            text: "     ",
            link: {
              ...typed("Over"),
              Rect: "[250 560 300 580]",
              Rotate: "180",
            },
          },
          {
            text: "     ",
            link: {
              ...typed("Down"),
              Rect: "[250 500 270 550]",
              Rotate: "270",
            },
          },
          {
            text: "     ",
            link: {
              Subtype: "/Widget",
              FT: "/Tx",
              V: "(A field,\non two)",
              DA: "(/F1 11 Tf 0 g)",
              Rect: "[200 600 240 640]",
              AP: "<< /N 2 0 R >>",
            },
          },
          ...["[300 600 340 620]", "[350 600 390 610]"].map((Rect, n) => ({
            text: "     ",
            link: {
              Subtype: "/Widget",
              FT: "/Ch",
              V: `(Choice ${n})`,
              DA: "(/F1 0 Tf 0 g)",
              Rect,
              AP: "<< /N 2 0 R >>",
            },
          })),
        ],
        { tagged: false },
      ),
    );
    const styleOf = (words: string) =>
      [...container.querySelectorAll("span")].find(
        ({ textContent }) => textContent === words,
      )!.style;
    const [across, up, two, field, over, down] = [
      "Across",
      "Up",
      "On\ntwo lines",
      "A field,\non two",
      "Over",
      "Down",
    ].map((words) => {
      const { left, bottom, transformOrigin, transform } = styleOf(words);
      return { left, bottom, transformOrigin, transform };
    });
    // Unseen, as the picture has them, and as tall as they are there.
    expect(styleOf("Across").color).toBe("transparent");
    expect(styleOf("Across").position).toBe("absolute");
    expect(styleOf("Across").margin).toBe("0px");
    expect(styleOf("Across").font).toBe("11px / 1.2 sans-serif");
    // By the foot of their last line, on a page 709 high, a fifth of its size under its letters'.
    const foot = (y: number) => `calc(100% - ${y}px)`;
    const transformOrigin = "0 100%";
    expect(across).toEqual({
      left: "50px",
      bottom: foot(709 - 620 + 11),
      transformOrigin,
      transform: "rotate(0deg) translateY(2.2px)",
    });
    expect(up).toEqual({
      left: "111px",
      bottom: foot(709 - 600),
      transformOrigin,
      transform: "rotate(-90deg) translateY(2.2px)",
    });
    // From the box's lower right corner, and its upper right one.
    expect(over).toEqual({
      left: "300px",
      bottom: foot(709 - 560 - 11),
      transformOrigin,
      transform: "rotate(-180deg) translateY(2.2px)",
    });
    expect(down).toEqual({
      left: `${270 - 11}px`,
      bottom: foot(709 - 550),
      transformOrigin,
      transform: "rotate(-270deg) translateY(2.2px)",
    });
    // PDF.js says where the first line of a note is that has no look of its own, and
    // sets the next 1.35 times its font's height under it, as its words are, with half of what
    // that adds under them. Of any other it says the last.
    expect({ ...two, transform: "" }).toEqual({
      left: "150px",
      bottom: foot(709 - 640 + 11),
      transformOrigin,
      transform: "",
    });
    const [, under] = two.transform.split("translateY(");
    expect(parseFloat(under)).toBeCloseTo((1.35 + 0.2 + 0.075) * 11);
    expect(styleOf("On\ntwo lines").font).toBe("11px / 1.35 sans-serif");
    expect(field.transform).toBe("rotate(0deg) translateY(2.2px)");
    // PDF.js says neither the size nor the place of a choice whose PDF leaves them to its
    // viewer: in the middle of its box, no taller than that.
    const { fontSize, left, bottom } = styleOf("Choice 0");
    expect([fontSize, left]).toEqual(["12px", "302px"]);
    expect(bottom).toBe("calc(100% - 103.2px)");
    expect(styleOf("Choice 1").fontSize).toBe("10px");
  });

  it("lie where PDF.js says, whichever way they are turned, but where it makes their look itself", async () => {
    const note = (rotation: number, hasAppearance: boolean) => ({
      subtype: "FreeText",
      rect: [100, 600, 150, 640],
      textContent: ["Over"],
      textPosition: [45, 30],
      defaultAppearanceData: { fontSize: 11 },
      rotation,
      hasAppearance,
    });
    const turns = [0, 90, 180, 270];
    const placesOf = async (hasAppearance: boolean) => {
      const page = {
        view: [0, 0, 500, 709],
        userUnit: 1,
        getAnnotations: async () =>
          turns.map((turn) => note(turn, hasAppearance)),
      } as unknown as PDFPageProxy;
      const read = await readLinks({} as OpenPdf, page, sheetOf(page));
      return read.painted.map(({ at }) => at);
    };
    expect(await placesOf(true)).toEqual(turns.map(() => [45, 30]));
    // It has a box's height for a line's, or the other way round.
    expect(await placesOf(false)).toEqual([
      [45, 30],
      [45, 30],
      [50, 11],
      [50 - 11, 40],
    ]);
  });

  it("lie there on a small page too, whose layer has more pixels", async () => {
    await show(
      await made(
        [
          {
            text: "     ",
            link: { ...typed("Across"), Rect: "[50 90 90 110]" },
          },
          ...["[100 90 140 95]", "[150 90 190 110]"].map((Rect, n) => ({
            text: "     ",
            link: {
              Subtype: "/Widget",
              FT: "/Ch",
              V: `(Choice ${n})`,
              DA: "(/F1 0 Tf 0 g)",
              Rect,
              AP: "<< /N 2 0 R >>",
            },
          })),
        ],
        { tagged: false, size: CARD },
      ),
    );
    const [across, low, high] = ["Across", "Choice 0", "Choice 1"].map(
      (words) => {
        const { font, left, bottom, transform } = screen.getByText(words).style;
        return { font, left, bottom, transform };
      },
    );
    expect(across).toEqual({
      font: "22px / 1.2 sans-serif",
      left: "100px",
      bottom: `calc(100% - ${2 * (180 - 110 + 11)}px)`,
      transform: "rotate(0deg) translateY(4.4px)",
    });
    // Of 12 points, or no taller than its box, two points in, and in the middle of it.
    expect(low).toEqual({
      font: "10px / 1.2 sans-serif",
      left: "204px",
      bottom: `calc(100% - ${2 * (180 - 90) - 1.5}px)`,
      transform: "rotate(0deg) translateY(2px)",
    });
    expect(high).toEqual({
      font: "24px / 1.2 sans-serif",
      left: "304px",
      bottom: `calc(100% - ${2 * (180 - 90) - 11.6}px)`,
      transform: `rotate(0deg) translateY(${0.2 * 24}px)`,
    });
  });

  it("are as tall as they show, and as long, whatever size a visitor has letters in", () => {
    const painted = ["One line", "One of two\nlines", "And\ntwo", "None"].map(
      (text): Run => {
        const element = document.createElement("span");
        element.style.transform = "rotate(0deg)";
        // Down the page, a letter along: how long it is is not known yet.
        return { element, text, size: 10, from: [30, 40], to: [36, 48] };
      },
    );
    // Whose lines are farther apart, as PDF.js has them.
    painted[1].tall = 13.5;
    // Those of 20 for one language alone, and one in a box that is not shown.
    const heights = ["24px", "54px", "24px", "auto"];
    const boxes = vi
      .spyOn(window, "getComputedStyle")
      .mockImplementation((one) => {
        const at = painted.findIndex(({ element }) => element === one);
        const [height, width] = [heights[at], at < 3 ? "80px" : "auto"];
        return { width, height } as CSSStyleDeclaration;
      });
    fitPainted(painted);
    boxes.mockRestore();
    expect(
      painted.map(({ element, to }) => [element.style.transform, to]),
    ).toEqual([
      ["rotate(0deg) scale(0.5)", [54, 72]],
      ["rotate(0deg) scale(0.5)", [54, 72]],
      ["rotate(0deg)", [78, 104]],
      ["rotate(0deg)", [36, 48]],
    ]);
  });

  it("are not read where the PDF hides them", async () => {
    const field = (F: string, V: string) => ({
      Subtype: "/Widget",
      FT: "/Tx",
      T: str(V),
      V: str(V),
      F,
      DA: "(/F1 11 Tf 0 g)",
    });
    const { read } = await show(
      await made(
        [
          { text: "One", link: { ...typed("hidden"), F: "2" } },
          { text: "Two", link: field("6", "hidden") },
          { text: "Three", link: field("36", "on paper alone") },
          {
            text: "Four",
            link: { ...typed("off the page"), Rect: "[-60 640 -9 660]" },
          },
        ],
        { tagged: false },
      ),
    );
    expect(read()).toEqual(['"One Two Three Four"']);
  });

  it("leave a scan's picture to be read, as they say nothing of what is in it", async () => {
    const { read, onWords } = await show(
      await made([{ picture: true, link: typed("Lent") }], { tagged: false }),
    );
    expect(read()).toEqual(['"Lent"']);
    expect(onWords).toHaveBeenLastCalledWith(false, expect.any(Number));
  });

  it("are read where a tag has them, or after the paragraph they are in", async () => {
    const { read } = await show(
      await made([
        [
          "P",
          "Name: ",
          ["Form", { text: "     ", link: typed("Ada Lovelace") }],
          "(in full)",
        ],
        ["H1", "Dates"],
        ["P", { text: "Lent on the ", inside: [] }, { text: "first" }],
        { loose: "     ", link: typed("Not yet") },
        ["P", "Last"],
      ]),
    );
    expect(read()).toEqual([
      "paragraph: Name: Ada Lovelace (in full)",
      "heading 2: Dates",
      "paragraph: Lent on the first",
      '"Not yet"',
      "paragraph: Last",
    ]);
  });
});

it("a page's links are Tab stops only while it is in view", async () => {
  const { again } = await show(await kept("untagged"), { inView: false });
  const stops = () =>
    screen.getAllByRole("link").filter((one) => one.tabIndex === 0).length;
  expect(stops()).toBe(0);
  again({ inView: true });
  expect(stops()).toBe(5);
  again({ inView: false });
  expect(stops()).toBe(0);
});

it("are no Tab stop as they are put in, on a page out of view", async () => {
  const stops: string[] = [];
  const watch = new MutationObserver((records) => {
    for (const { addedNodes } of records)
      for (const node of addedNodes)
        if (node instanceof Element)
          for (const link of node.querySelectorAll("a:not([tabindex])"))
            stops.push(link.getAttribute("aria-label")!);
  });
  watch.observe(document.body, { childList: true, subtree: true });
  await show(await kept("untagged"), { inView: false });
  watch.disconnect();
  expect(screen.getAllByRole("link")).toHaveLength(5);
  expect(stops).toEqual([]);
});
