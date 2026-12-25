import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { StrictMode } from "react";

import { PageWords, carry } from "./PageWords";
import { has, kept, made, outline, show } from "./testing/pdf";
import { cloverI18n } from "../../../i18n/config";

const link = { A: "<< /S /URI /URI (https://example.org/) >>" };

describe("the words of a page", () => {
  it("are told of once they are there, their pictures named and their links stops or not", async () => {
    const read: string[][] = [];
    const doc = await made([
      ["P", "Some words"],
      ["Figure", { picture: true }],
      ["Link", { text: "A link", link }],
    ]);
    const { onWords } = await show(doc, {
      inView: false,
      onWords: () => {
        read.push(outline(document.body));
        expect(screen.getByRole("link")).toHaveAttribute("tabindex", "-1");
      },
    });
    // And how many elements they take, its tags' too, which are more than its four runs.
    const all = document.querySelectorAll(".clover-pdf-text *").length;
    expect(all).toBeGreaterThan(8);
    expect(onWords.mock.calls).toEqual([[true, all]]);
    expect(read).toEqual([
      [
        "paragraph: Some words",
        "figure",
        '  img "Image"',
        'link "A link" (Opens in a new tab.)',
      ],
    ]);
  });

  it.each([
    ["none", [], false],
    ["blanks", [["P", " "]], false],
    ["a running head alone", [["P", { artifact: "Page 1" }]], false],
    ["a scan, tagged as a figure", [["Figure", { picture: true }]], false],
    [
      "a picture the PDF describes",
      [["Figure", has({ Alt: "A map" }), { picture: true }]],
      true,
    ],
    // As a contents page is, whose links are named by its words and read in their place.
    [
      "links alone",
      [["TOC", ["TOCI", ["Link", { text: "One", link }]]], { artifact: "4" }],
      true,
    ],
    ["a link on a scan", [["Link", { picture: true, link }]], false],
    [
      "a link on a scan with a running head",
      [["Link", { picture: true, link }], { artifact: "4" }],
      false,
    ],
  ] as const)(
    "are what tells the view to hide its picture, or not: %s",
    async (_, tags, hasWords) => {
      const { onWords } = await show(await made(tags as any));
      expect(onWords.mock.calls).toEqual([[hasWords, expect.any(Number)]]);
    },
  );

  it("are what tells it so on a web page that hides the view meanwhile, as a dialog does", async () => {
    const { onWords } = await show(await made([["P", "Some words"]]), {
      wrapper: ({ children }) => <div aria-hidden="true">{children}</div>,
    });
    expect(onWords.mock.calls).toEqual([[true, expect.any(Number)]]);
  });

  it("are there where the page's tags or its links can't be read", async () => {
    const doc = await kept("tagged");
    const page = await doc.pdf.getPage(1);
    vi.spyOn(page, "getStructTree").mockRejectedValue(new Error("No tags"));
    vi.spyOn(page, "getAnnotations").mockRejectedValue(new Error("No links"));
    const { onWords, read } = await show(doc);
    expect(onWords.mock.calls).toEqual([[true, expect.any(Number)]]);
    expect(read()).toEqual([expect.stringMatching(/^"Paper and pages How a/)]);
  });

  it("are none where they can't be read", async () => {
    const doc = await kept("untagged");
    const page = await doc.pdf.getPage(1);
    vi.spyOn(page, "streamTextContent").mockImplementation(() => {
      throw new Error("No words");
    });
    const { onWords, container } = await show(doc);
    expect(onWords.mock.calls).toEqual([[false, 0]]);
    expect(outline(container)).toEqual([]);
  });

  it("fail to no one where the PDF is closed as they are asked for", async () => {
    const doc = await kept("untagged");
    const page = await doc.pdf.getPage(1);
    await doc.close();
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    const onWords = vi.fn();
    render(
      <PageWords
        doc={doc}
        page={page}
        headingLevel={3}
        inView
        isNear
        onWords={onWords}
        onPage={() => {}}
        carried={carry()}
      />,
    );
    await waitFor(() => expect(onWords.mock.calls).toEqual([[false, 0]]));
    // Node says so once what is queued has run.
    await new Promise((resolve) => setTimeout(resolve));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("are never told of once their page is gone", async () => {
    const doc = await kept("tagged");
    const page = await doc.pdf.getPage(1);
    const onWords = vi.fn();
    const { unmount } = render(
      <PageWords
        doc={doc}
        page={page}
        headingLevel={2}
        inView
        isNear
        onWords={onWords}
        onPage={() => {}}
        carried={carry()}
      />,
    );
    unmount();
    // Another page, asked for after, is there.
    await show(doc, { number: 2 });
    expect(onWords).not.toHaveBeenCalled();
  });

  it("leave nothing for the next page where theirs goes before its tags come", async () => {
    const doc = await kept("tagged");
    const page = await doc.pdf.getPage(3);
    const tags = await page.getStructTree();
    let come = () => {};
    vi.spyOn(page, "getStructTree").mockReturnValue(
      new Promise((resolve) => (come = () => resolve(tags))),
    );
    const laid = vi.fn();
    class TextLayer extends doc.TextLayer {
      async render() {
        await super.render();
        laid();
      }
    }
    const carried = carry();
    const { unmount } = render(
      <PageWords
        doc={{ ...doc, TextLayer }}
        page={page}
        headingLevel={2}
        inView
        isNear
        onWords={() => {}}
        onPage={() => {}}
        carried={carried}
      />,
    );
    await waitFor(() => expect(laid).toHaveBeenCalled());
    unmount();
    come();
    // Another page, asked for after, is there.
    await show(doc);
    expect(carried).toEqual(carry());
  });

  it("are made once, and stay as the page comes into view and goes", async () => {
    const { container, again, onWords } = await show(await kept("untagged"));
    const layer = container.querySelector(".clover-pdf-text")!;
    const [first] = layer.querySelectorAll<HTMLElement>("[role=presentation]");
    const lies = (position: string) =>
      waitFor(() => expect(first.style.position).toBe(position));
    await lies("absolute");
    again({ inView: false });
    again({ inView: false, isNear: false });
    await lies("static");
    again({ onPage: () => {} });
    await lies("absolute");
    expect(container.querySelector(".clover-pdf-text")).toBe(layer);
    expect(layer).toContainElement(first);
    expect(onWords).toHaveBeenCalledTimes(1);
  });

  // Laid there after, some thousands of them on a page would hold Safari for a second and more.
  it("go in over their glyphs where the page is near view, and in flow where it is not", async () => {
    const wentIn: string[] = [];
    const watch = new MutationObserver((changes) => {
      for (const { addedNodes } of changes)
        for (const node of addedNodes)
          if (node instanceof HTMLElement && node.matches(".clover-pdf-text"))
            for (const { style } of node.querySelectorAll<HTMLElement>(
              "span[role=presentation]",
            ))
              wentIn.push(`${style.position} ${style.transform.split("(")[0]}`);
    });
    watch.observe(document.body, { childList: true, subtree: true });
    await show(await kept("untagged"));
    expect(new Set(wentIn)).toEqual(new Set(["absolute translate"]));
    wentIn.length = 0;
    await show(await kept("untagged"), { isNear: false });
    watch.disconnect();
    expect(new Set(wentIn)).toEqual(new Set(["static none"]));
  });

  it("are told of once where they are made again as they load, and never as none", async () => {
    const doc = await kept("untagged");
    const onWords = vi.fn();
    const props = {
      doc,
      page: await doc.pdf.getPage(1),
      inView: true,
      isNear: true,
      onWords,
      onPage: () => {},
      carried: carry(),
    };
    const { rerender } = render(<PageWords {...props} headingLevel={2} />);
    rerender(<PageWords {...props} headingLevel={3} />);
    await waitFor(() => expect(onWords).toHaveBeenCalled());
    expect(onWords.mock.calls).toEqual([[true, expect.any(Number)]]);
  });

  it("are as long as their glyphs, whatever the web page makes of them", async () => {
    document.head.insertAdjacentHTML(
      "beforeend",
      "<style>span { width: 22px }</style>",
    );
    await show(await made([["P", "Some words"]]));
    document.head.lastElementChild!.remove();
    // Ten letters, each 6.6 wide.
    const { transform } = screen.getByText("Some words").style;
    expect(parseFloat(transform.split("scale(")[1])).toBeCloseTo(66 / 22);
  });

  it("are scaled by the box they are in, so a zoom ends there, in a page of any unit and turn", async () => {
    const { container } = await show(await kept("turned"), { number: 2 });
    const layer = container.querySelector<HTMLElement>(".clover-pdf-text")!;
    expect(layer.parentElement!.style).toMatchObject({
      transform: "scale(calc(var(--clover-pdf-scale, 1) * 1))",
      transformOrigin: "0 0",
    });
    expect(layer.style.transform).toBe(
      "rotate(180deg) translate(-100%, -100%)",
    );
  });

  it("name a link as the page has them, where PDF.js gives those under it as painted", async () => {
    const doc = await made([{ loose: "A link", link }], { tagged: false });
    const page = await doc.pdf.getPage(1);
    const [one] = await page.getAnnotations();
    const [here] = [{ ...one, overlaidText: "リ ン ク" }];
    vi.spyOn(page, "getAnnotations").mockResolvedValue([here]);
    await show(doc);
    expect(screen.getByRole("link")).toHaveAccessibleName("リンク");
  });

  it("go where the view says, as it says so last", async () => {
    const doc = await made([
      ["Link", { text: "The next page", link: { Dest: "[1 /Fit]" } }],
      { page: 1 },
      ["P", "Here"],
    ]);
    const { again, onPage } = await show(doc);
    const later = vi.fn();
    again({ onPage: later });
    fireEvent.click(screen.getByRole("link"));
    expect(later.mock.calls).toEqual([[1]]);
    expect(onPage).not.toHaveBeenCalled();
  });

  it("are there once where React mounts them twice", async () => {
    const { container, onWords } = await show(await kept("untagged"), {
      wrapper: StrictMode,
    });
    expect(container.querySelectorAll(".clover-pdf-text")).toHaveLength(1);
    // Told twice, as React runs each effect again: of the same words.
    const told = onWords.mock.calls.map(([has]) => has);
    expect(new Set(told)).toEqual(new Set([true]));
  });
});

it("a picture with nothing said of it is named in Clover's interface language, as it changes", async () => {
  await show(
    await made([
      ["Figure", { picture: true }],
      ["Sect", has({ Lang: "fr" }), ["Figure", { picture: true }]],
    ]),
    // Nothing says what the web page is in, or the PDF.
    { language: "" },
  );
  const pictures = screen.getAllByRole("img", { name: "Image" });
  // In the PDF's French too, it is a word of Clover's (WCAG 3.1.2).
  expect(pictures.map((one) => one.lang)).toEqual(["en", "en"]);
  await act(() => cloverI18n.chooseInterfaceLanguage("es"));
  await waitFor(() => {
    for (const one of pictures) expect(one).toHaveAccessibleName("Imagen");
  });
  expect(pictures.map((one) => one.lang)).toEqual(["es", "es"]);
});
