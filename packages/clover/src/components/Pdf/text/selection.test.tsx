import {
  createEvent,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";

import { has, kept, made, show, startOf } from "./testing/pdf";
import { str } from "../../../fixtures/pdf/make/file.mjs";

const link = { A: `<< /S /URI /URI ${str("https://example.org/")} >>` };

/** A page of three lines, the second with a link in it, but where it says otherwise. */
async function page(
  options: Parameters<typeof show>[1] = {},
  lines: Parameters<typeof made>[0] = [
    ["P", "The first line"],
    ["P", { text: "See ", gap: 0 }, ["Link", { text: "the second", link }]],
    ["P", "The third"],
  ],
) {
  const { container, unmount } = await show(await made(lines), options);
  return {
    layer: container.querySelector<HTMLElement>(".clover-pdf-text")!,
    unmount,
  };
}

/** Has a page as large as in the PDF, from the window's corner. */
function inCorner(layer: HTMLElement) {
  const width = parseFloat(layer.style.width);
  layer.getBoundingClientRect = () => ({ left: 0, top: 0, width }) as DOMRect;
}

/** Selects from one place to another, as a drag does, and waits for the page to hear of it. */
async function select(from: Node, start: number, to: Node, end: number) {
  const heard = new Promise((resolve) =>
    document.addEventListener("selectionchange", resolve, { once: true }),
  );
  document
    .getSelection()!
    .setBaseAndExtent(from.firstChild!, start, to.firstChild ?? to, end);
  await heard;
}
/** What a page is as it is made in Firefox, by a property only its styles have. */
async function inFirefox<T>(make: () => Promise<T>): Promise<T> {
  const { prototype } = CSSStyleDeclaration;
  const has = { value: "", configurable: true };
  Object.defineProperty(prototype, "MozUserSelect", has);
  const made = await make();
  delete (prototype as any).MozUserSelect;
  return made;
}
/** What takes the pointer between the words: nothing in it can be selected. */
const blankOf = (layer: HTMLElement) =>
  [...layer.querySelectorAll("div")].find(({ style }) => style.zIndex === "-1");

/** jsdom has no PointerEvent: a mouse event of its name carries what one says of itself. */
const point =
  (type: string) =>
  (
    on: Element,
    {
      pointerType = "mouse",
      isPrimary = true,
      ...init
    }: MouseEventInit & { pointerType?: string; isPrimary?: boolean } = {},
  ) =>
    fireEvent(
      on,
      Object.assign(new MouseEvent(type, { bubbles: true, ...init }), {
        pointerType,
        isPrimary,
      }),
    );
const press = point("pointerdown");
/** A move of one that is held, but where it says otherwise. jsdom lays nothing out to say what it is over. */
const move = (
  on: Element,
  { over = on, ...init }: MouseEventInit & { over?: Element } = {},
) => {
  document.elementFromPoint = () => over;
  return point("pointermove")(on, { buttons: 1, ...init });
};
const letGo = () => fireEvent.pointerUp(document.body);
const gone = (layer: HTMLElement) =>
  waitFor(() => expect(blankOf(layer)).toBeUndefined());

afterEach(() => {
  letGo();
  document.getSelection()!.removeAllRanges();
});

describe("a drag over a page's words", () => {
  it("goes over a blank that is there only as long as it is", async () => {
    const { layer } = await page();
    expect(blankOf(layer)).toBeUndefined();
    press(screen.getByText("The first line"));
    expect(blankOf(layer)!.style).toMatchObject({
      position: "absolute",
      inset: "0",
      userSelect: "none",
      webkitUserSelect: "none",
    });
    // The links let it through meanwhile, so it selects their words.
    expect(screen.getByRole("link")).toHaveStyle({ pointerEvents: "none" });
    // Another button's end is not its own.
    point("pointerup")(document.body, { buttons: 1 });
    expect(blankOf(layer)).toBeDefined();
    letGo();
    // Until after its `mouseup`: older Firefoxes give none once what the pointer is over has gone.
    fireEvent.mouseUp(blankOf(layer)!);
    expect(blankOf(layer)).toBeDefined();
    await gone(layer);
    expect(screen.getByRole("link").style.pointerEvents).toBe("");
  });

  it("starts where a browser has it, on the page's words or on those typed there", async () => {
    const note = { Subtype: "/FreeText", Contents: str("A note"), F: "4" };
    const link = { ...note, DA: "(/F1 11 Tf 0 g)", Rect: "[50 600 90 620]" };
    const { container } = await show(
      await made(["The first line", { text: "Here", link }]),
    );
    inCorner(container.querySelector(".clover-pdf-text")!);
    for (const words of ["The first line", "A note"]) {
      const run = screen.getByText(words);
      press(run);
      await select(run, 2, run, 5);
      expect(String(document.getSelection())).toBe(words.slice(2, 5));
      letGo();
    }
  });

  it("stops at the last words it has passed, whichever way it goes", async () => {
    const { layer } = await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    // Two presses are the browser's to go on from, by whole words.
    for (const detail of [1, 2]) {
      press(first);
      fireEvent.mouseDown(first, { detail });
      await select(first, 4, first, 9);
      expect(blankOf(layer)!.previousSibling).toBe(first);
      // So a browser ends the selection in it.
      expect(blankOf(layer)!.style).toMatchObject({
        userSelect: "text",
        webkitUserSelect: "text",
      });
      await select(first, 4, third, 4);
      expect(blankOf(layer)!.previousSibling).toBe(third);
      // Back past where it began: the end that moves is now the start.
      letGo();
      document.getSelection()!.removeAllRanges();
      press(third);
      fireEvent.mouseDown(third, { detail });
      await select(third, 9, third, 4);
      await select(third, 9, first, 4);
      expect(blankOf(layer)!.nextSibling).toBe(first);
      letGo();
    }
  });

  it("stops there by whole words too, for which a browser moves the end it began at", async () => {
    const { layer } = await page({}, [
      ["P", "The first line"],
      ["P", "The second line"],
    ]);
    const [first, second] = [
      screen.getByText("The first line"),
      screen.getByText("The second line"),
    ];
    press(second);
    fireEvent.mouseDown(second, { detail: 2 });
    await select(second, 4, second, 10);
    // Up onto the blank between the two lines, and then onto the first.
    await select(second, 4, second, 15);
    await select(second, 10, first, 4);
    expect(blankOf(layer)!.nextSibling).toBe(first);
  });

  it("goes on after a caret that is where the last one started", async () => {
    const { layer } = await page();
    const first = screen.getByText("The first line");
    for (const end of [9, 4]) {
      press(first);
      await select(first, 4, first, end);
      expect(blankOf(layer)!.previousSibling).toBe(first);
    }
  });

  it("ends with the words before those it has only come to the start of", async () => {
    const { layer } = await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    press(first);
    await select(first, 4, third, 0);
    expect(blankOf(layer)!.nextSibling).toContainElement(third);
  });

  it("may end on the space at a line's end, within its paragraph", async () => {
    const { container } = await show(await kept("tagged"));
    const line = screen.getByText(/^How a sheet of paper/);
    const space = line.nextSibling!;
    expect(space.nodeValue).toBe(" ");
    press(line);
    await select(line, 4, space, 1);
    expect(
      blankOf(container.querySelector(".clover-pdf-text")!)!.previousSibling,
    ).toBe(space);
  });

  it("goes on from where it began by a press with Shift, where a browser lets it go", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    const selected = () => String(document.getSelection());
    for (const [shiftKey, words] of [
      [true, /^first line.*The$/s],
      [false, /^$/],
    ] as const) {
      press(first);
      await select(first, 4, first, 9);
      letGo();
      press(third, { shiftKey });
      // As Safari has it once focus goes to another page: a caret where the press is.
      await select(third, 3, third, 3);
      letGo();
      expect(selected()).toMatch(words);
    }
  });

  it("goes on by a press with Shift on a Mac from the farther end, where a browser lets it go", async () => {
    const on = vi.spyOn(navigator, "platform", "get");
    on.mockReturnValue("MacIntel");
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    const at = { offsetNode: third.firstChild!, offset: 3 };
    Object.assign(document, { caretPositionFromPoint: () => at });
    await select(first, 9, first, 4);
    press(third, { shiftKey: true });
    await select(third, 3, third, 3);
    delete (document as any).caretPositionFromPoint;
    expect(String(document.getSelection())).toMatch(/^first line.*The$/s);
    on.mockRestore();
  });

  it("may go on to the web page's own words", async () => {
    const { layer } = await page();
    const more = document.createElement("p");
    more.textContent = "Under the PDF";
    document.body.append(more);
    const failed = vi.fn();
    window.addEventListener("error", failed);
    const first = screen.getByText("The first line");
    press(first);
    await select(first, 4, more, 5);
    window.removeEventListener("error", failed);
    more.remove();
    expect(failed).not.toHaveBeenCalled();
    expect(blankOf(layer)).toBeDefined();
  });

  it("goes over the same blank all along in Firefox", async () => {
    const { layer } = await inFirefox(page);
    const first = screen.getByText("The first line");
    press(first);
    await select(first, 4, first, 9);
    expect(blankOf(layer)).toBe(layer.lastChild);
    expect(blankOf(layer)).toHaveStyle({ userSelect: "none" });
  });

  it.each([
    ["the pointer is let go of", letGo],
    ["the browser takes it", () => fireEvent.pointerCancel(document.body)],
    ["the web page is left", () => fireEvent.blur(window)],
  ])("goes on until %s, whatever key is", async (_, end) => {
    const { layer } = await page();
    press(screen.getByText("The first line"));
    fireEvent.keyUp(document.body);
    expect(blankOf(layer)).toBeDefined();
    end();
    await gone(layer);
  });

  it("ends where it is let go of over something that keeps that to itself", async () => {
    const { layer } = await page();
    const other = document.body.appendChild(document.createElement("div"));
    other.addEventListener("pointerup", (event) => event.stopPropagation());
    press(screen.getByText("The first line"));
    expect(blankOf(layer)).toBeDefined();
    fireEvent.pointerUp(other);
    await gone(layer);
    other.remove();
  });

  it("starts after a run it has come back to the end of, so it has none of it", async () => {
    const { layer } = await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    press(third);
    await select(third, 9, third, 9);
    await select(third, 9, first, 14);
    expect(blankOf(layer)!.previousSibling).toBe(first);
    await select(third, 9, first, 13);
    expect(blankOf(layer)!.nextSibling).toBe(first);
  });

  it("is let go of with the key where one makes the selection", async () => {
    const { layer } = await page();
    const first = screen.getByText("The first line");
    press(first);
    letGo();
    await gone(layer);
    // Where the caret is, nothing is selected yet.
    await select(first, 4, first, 4);
    expect(blankOf(layer)).toBeUndefined();
    await select(first, 4, first, 9);
    expect(blankOf(layer)).toBeDefined();
    fireEvent.keyUp(document.body);
    expect(blankOf(layer)).toBeUndefined();
  });

  it.each(["mouse", "touch"])(
    "is out of a key's way as that takes the selection on, after one by a %s",
    async (pointerType) => {
      const { layer } = await page();
      const first = screen.getByText("The first line");
      press(first, { pointerType });
      letGo();
      const key = (type: "keyDown" | "keyUp", key: string) =>
        fireEvent[type](first, { key, shiftKey: true });
      await select(first, 4, first, 9);
      expect(blankOf(layer)!.previousSibling).toBe(first);
      // Held down, it takes the selection on again and again before it is let go of.
      for (const to of [10, 11]) {
        key("keyDown", "ArrowRight");
        await select(first, 4, first, to);
        expect(blankOf(layer)).toBeUndefined();
      }
      // A drag while it is down goes by the blank all the same.
      press(first, { pointerType, shiftKey: true });
      await select(first, 4, first, 12);
      expect(blankOf(layer)!.previousSibling).toBe(first);
      letGo();
      key("keyDown", "ArrowRight");
      await select(first, 4, first, 13);
      // What a finger selected has handles, whose the blank is again, and links to be pressed.
      key("keyUp", "ArrowRight");
      if (pointerType === "mouse")
        return expect(blankOf(layer)).toBeUndefined();
      expect(blankOf(layer)!.previousSibling).toBe(first);
      expect(screen.getByRole("link").style.pointerEvents).toBe("");
    },
  );

  it("is out of the way of a key with Shift alone, between two presses, until it is heard of no more", async () => {
    const { layer } = await page();
    const first = screen.getByText("The first line");
    const down = (shiftKey: boolean) => fireEvent.keyDown(first, { shiftKey });
    press(first, { pointerType: "touch" });
    letGo();
    await select(first, 4, first, 9);
    const blank = blankOf(layer);
    expect(blank).toBeDefined();
    down(false);
    expect(blankOf(layer)).toBe(blank);
    press(first);
    await select(first, 4, first, 10);
    const other = blankOf(layer);
    down(true);
    expect(blankOf(layer)).toBe(other);
    letGo();
    await gone(layer);
    // Let go of where the web page doesn't hear of it.
    down(true);
    fireEvent.blur(window);
    await select(first, 4, first, 11);
    expect(blankOf(layer)).toBeDefined();
  });

  it.each<[string, (on: Element) => void]>([
    ["from the browser's menu, or by its handles", () => {}],
    [
      "by a press its menu then takes",
      (on) => {
        press(on);
        fireEvent.contextMenu(on);
      },
    ],
  ])("leaves a link to be pressed once it is made %s", async (_, start) => {
    await page();
    const first = screen.getByText("The first line");
    // A browser says that the selection has changed, and never that it is done.
    start(first);
    await select(first, 4, first, 9);
    const { style } = screen.getByRole("link");
    expect(style.pointerEvents).toBe("none");
    await waitFor(() => expect(style.pointerEvents).toBe(""));
    // And so again, from its last change.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    for (const to of [9, 12]) {
      await select(first, 0, first, to);
      vi.advanceTimersByTime(300);
    }
    vi.useRealTimers();
    expect(style.pointerEvents).toBe("none");
    document.getSelection()!.removeAllRanges();
    await waitFor(() => expect(style.pointerEvents).toBe(""), { timeout: 100 });
  });

  it("stays for a finger's handles, by the one it holds, however long it rests there", async () => {
    const { layer } = await page();
    const first = screen.getByText("The first line");
    // Whatever a mouse did last.
    press(first);
    fireEvent.mouseDown(first, { detail: 1 });
    letGo();
    press(first, { pointerType: "touch" });
    // Which the browser takes, to select a word.
    fireEvent.contextMenu(first);
    await select(first, 4, first, 9);
    const { style } = screen.getByRole("link");
    await waitFor(() => expect(style.pointerEvents).toBe(""));
    expect(blankOf(layer)!.previousSibling).toBe(first);
    // Android turns the selection round as a finger takes the handle at its start, and back.
    const turned = (from: number, to: number) => {
      const words = first.firstChild!;
      document.getSelection()!.setBaseAndExtent(words, from, words, to);
      fireEvent(document, new Event("selectionchange"));
    };
    turned(9, 4);
    expect(style.pointerEvents).toBe("none");
    expect(blankOf(layer)!.nextSibling).toBe(first);
    turned(4, 9);
    expect(blankOf(layer)!.previousSibling).toBe(first);
    // Safari turns none round: it is the end that has moved, however often it says so.
    for (const from of [2, 2]) {
      turned(from, 9);
      expect(blankOf(layer)!.nextSibling).toBe(first);
    }
    // Either may cross over the other.
    turned(9, 12);
    expect(blankOf(layer)!.previousSibling).toBe(first);
    turned(9, 3);
    expect(blankOf(layer)!.nextSibling).toBe(first);
    // No key ends it.
    fireEvent.keyUp(document.body);
    expect(blankOf(layer)).toBeDefined();
    // A mouse's press has it anew, and a tap leaves nothing selected.
    press(first);
    expect(blankOf(layer)!.style.userSelect).toBe("none");
    press(first, { pointerType: "touch" });
    await select(first, 9, first, 9);
    letGo();
    await gone(layer);
  });

  describe("by a handle, whose end a browser has on the blank once a finger is off the words", () => {
    /** Selects a word as one on this platform does, and says what is then as a handle moves. */
    const byHandles = async (
      platform = "iPhone",
      pointerType = "touch",
      maxTouchPoints = 5,
      ...lines: Parameters<typeof page>[1][]
    ) => {
      const on = vi
        .spyOn(navigator, "platform", "get")
        .mockReturnValue(platform);
      Object.defineProperty(navigator, "maxTouchPoints", {
        value: maxTouchPoints,
        configurable: true,
      });
      // jsdom lays out no words: a letter is 10px wide here, and a line 10px tall. What is no letter
      // has no box, so it is at the window's corner, as the place after a line's last may be.
      const { prototype } = Range;
      prototype.getBoundingClientRect = function (this: Range) {
        const [left, right] = [this.startOffset, this.endOffset].map(
          (letter) => 200 + 10 * letter,
        );
        const box = String(this).trim()
          ? { left, right, top: 200, bottom: 210 }
          : { left: 0, right: 0, top: 0, bottom: 0 };
        return box as DOMRect;
      };
      onTestFinished(() => {
        on.mockRestore();
        Reflect.deleteProperty(navigator, "maxTouchPoints");
        delete (prototype as Partial<Range>).getBoundingClientRect;
      });
      const { layer } = await page({}, ...lines);
      const first = screen.getByText("The first line");
      const words = first.firstChild!;
      const selection = document.getSelection()!;
      press(first, { pointerType });
      if (pointerType === "touch") fireEvent.contextMenu(first);
      await select(first, 4, first, 9);
      return {
        first,
        words,
        blank: blankOf(layer)!,
        /** Presses a letter's side, by the knob under it, which is the end's, or by the one over it. */
        hold: (letter: number, isEnd: boolean, init = {}) =>
          press(first, {
            pointerType,
            clientX: 203 + 10 * letter,
            clientY: isEnd ? 214 : 196,
            ...init,
          }),
        /** What is selected after a browser has it go from there to there. */
        moved: (...ends: Parameters<Selection["setBaseAndExtent"]>) => {
          selection.setBaseAndExtent(...ends);
          fireEvent(document, new Event("selectionchange"));
          const { anchorNode, anchorOffset, focusNode, focusOffset } =
            selection;
          return [anchorNode, anchorOffset, focusNode, focusOffset];
        },
      };
    };

    it("keeps to the words it is by, on an iPhone", async () => {
      const { first, words, blank, hold, moved } = await byHandles();
      hold(9, true);
      expect(moved(words, 4, blank, 0)).toEqual([words, 4, words, 14]);
      // However often it is there.
      expect(moved(words, 4, blank, 0)).toEqual([words, 4, words, 14]);
      // The blank goes to the one it takes hold of, or that would cross over all there is.
      hold(4, false);
      expect(blank.nextSibling).toBe(first);
      expect(moved(blank, 0, words, 14)).toEqual([words, 0, words, 14]);
      expect(moved(words, 2, words, 14)).toEqual([words, 2, words, 14]);
      hold(14, true);
      expect(blank.previousSibling).toBe(first);
      expect(moved(words, 2, blank, 0)).toEqual([words, 2, words, 14]);
    });

    it("is the one whose knob is nearer, as under a short word its end's is", async () => {
      const { first, words, blank, hold, moved } = await byHandles();
      moved(words, 4, words, 6);
      hold(4, false);
      expect(blank.nextSibling).toBe(first);
      hold(4, true);
      expect(blank.previousSibling).toBe(first);
    });

    it("is by the last letter there is, where a browser has it by a space or a link", async () => {
      const { words, blank, hold, moved } = await byHandles();
      const see = screen.getByText("See").firstChild!;
      const space = blank.nextSibling!;
      expect(space.nodeValue).toBe(" ");
      for (const [by, offset, ...last] of [
        [space, 1, words, 14],
        [screen.getByRole("link"), 0, see, 3],
      ] as const) {
        moved(words, 4, words, 9);
        hold(9, true);
        moved(words, 4, by, offset);
        expect(moved(words, 4, blank, 0)).toEqual([words, 4, ...last]);
        // And from there it is taken up again.
        moved(words, 4, by, offset);
        letGo();
        hold(last[1], true);
        expect(moved(words, 4, blank, 0)).toEqual([words, 4, ...last]);
      }
    });

    it("is by the last letter there is, where it was let go of between two pages", async () => {
      const { first, words, blank, hold, moved } = await byHandles();
      const next = (await page()).layer.parentElement!;
      const last = screen.getAllByText("The third")[0];
      hold(4, false);
      expect(blank.nextSibling).toBe(first);
      moved(words, 4, next, 0);
      letGo();
      hold(9, true);
      expect(blank.previousSibling).toBe(last);
      expect(moved(words, 4, blank, 0)).toEqual([words, 4, last.firstChild, 9]);
    });

    it("is by no words there for a screen reader alone", async () => {
      const { words, blank, hold, moved } = await byHandles(
        "iPhone",
        "touch",
        5,
        [
          ["P", "The first line"],
          ["P", ["Span", has({ ActualText: "Doctor" }), "Dr."]],
        ],
      );
      hold(9, true);
      moved(words, 4, screen.getByText("Dr.").firstChild!, 0);
      expect(blank.previousSibling).toHaveTextContent("Doctor");
      expect(moved(words, 4, blank, 0)).toEqual([words, 4, words, 14]);
    });

    it("goes back to the words however often it is by the start of the next line", async () => {
      const { words, blank, hold, moved } = await byHandles();
      const see = screen.getByText("See").firstChild!;
      hold(9, true);
      for (let n = 0; n < 3; n++) {
        moved(words, 4, see, 0);
        expect(moved(words, 4, blank, 0)).toEqual([words, 4, words, 14]);
      }
    });

    it("is the start's however keys had the selection go", async () => {
      const { first, words, blank, hold, moved } = await byHandles();
      moved(words, 9, words, 0);
      hold(0, false);
      for (let n = 0; n < 3; n++) {
        expect(moved(blank, 0, words, 9)).toEqual([words, 0, words, 9]);
        fireEvent(document, new Event("selectionchange"));
        expect(blank.nextSibling).toBe(first);
      }
    });

    it("is the one the first finger has, whatever a second one presses", async () => {
      const { first, words, blank, hold, moved } = await byHandles();
      hold(9, true);
      hold(4, false, { isPrimary: false });
      expect(blank.previousSibling).toBe(first);
      vi.useFakeTimers({ shouldAdvanceTime: true });
      point("pointerup")(first, { pointerType: "touch", isPrimary: false });
      vi.advanceTimersByTime(1000);
      expect(moved(words, 4, blank, 0)).toEqual([words, 4, words, 14]);
      point("pointercancel")(first, { pointerType: "touch", isPrimary: false });
      vi.advanceTimersByTime(1000);
      expect(moved(words, 4, blank, 0)).toEqual([words, 4, words, 14]);
      vi.useRealTimers();
      expect(blank).toBeInTheDocument();
    });

    it("goes back there just after the finger is off it too, but by nothing else", async () => {
      const { first, words, blank, hold, moved } = await byHandles();
      hold(9, true);
      vi.useFakeTimers({ shouldAdvanceTime: true });
      letGo();
      expect(moved(words, 4, blank, 0)).toEqual([words, 4, words, 14]);
      vi.advanceTimersByTime(1000);
      // As a screen reader takes it on, letter by letter, which would never get past the line.
      const { parentNode } = first;
      expect(moved(words, 4, blank, 0)).toEqual([words, 4, parentNode, 1]);
      vi.useRealTimers();
      expect(blank).not.toBeInTheDocument();
    });

    it("leaves a caret there where it is", async () => {
      const { blank, hold, moved } = await byHandles();
      hold(9, true);
      expect(moved(blank, 0, blank, 0)).toEqual([blank, 0, blank, 0]);
    });

    it("is an iPad's pencil's as it is a finger's", async () => {
      const { first, words, blank, hold, moved } = await byHandles(
        "MacIntel",
        "pen",
      );
      hold(4, false);
      expect(blank.nextSibling).toBe(first);
      hold(9, true);
      expect(blank.previousSibling).toBe(first);
      expect(moved(words, 4, blank, 0)).toEqual([words, 4, words, 14]);
    });

    it.each([
      ["Android's", "Linux armv81", "touch", 5],
      ["a mouse's, or an iPad's trackpad's", "MacIntel", "mouse", 5],
      ["a Mac's pen's", "MacIntel", "pen", 0],
    ])(
      "is as the browser has it by %s",
      async (_, platform, pointerType, points) => {
        const { first, words, blank, hold, moved } = await byHandles(
          platform,
          pointerType,
          points,
        );
        expect(moved(words, 4, blank, 0)).toEqual([words, 4, blank, 0]);
        if (pointerType !== "touch") return;
        hold(4, false);
        expect(blank.previousSibling).toBe(first);
      },
    );
  });

  it("is one with Shift too, where nothing is selected for it to extend", async () => {
    const { layer } = await page();
    const failed = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener("error", failed);
    press(screen.getByText("The first line"), { shiftKey: true });
    window.removeEventListener("error", failed);
    expect(failed).not.toHaveBeenCalled();
    expect(blankOf(layer)).toBeDefined();
  });

  it("holds a link back all through a drag, however long it rests", async () => {
    await page();
    const first = screen.getByText("The first line");
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { style } = screen.getByRole("link");
    await select(first, 4, first, 9);
    press(first);
    vi.advanceTimersByTime(10_000);
    expect(style.pointerEvents).toBe("none");
    // As long after it has selected more, too.
    await select(first, 4, first, 14);
    vi.advanceTimersByTime(10_000);
    vi.useRealTimers();
    expect(style.pointerEvents).toBe("none");
  });

  it("holds the words of a PDF opened just after another closes, and lets go of none of them", async () => {
    const other = await page();
    const first = screen.getByText("The first line");
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await select(first, 4, first, 9);
    other.unmount();
    const { layer } = await page();
    press(screen.getByText("The first line"));
    vi.advanceTimersByTime(10_000);
    vi.useRealTimers();
    expect(blankOf(layer)).toBeDefined();
  });

  it("lets go of a page it has left for another", async () => {
    const [one, other] = [await page(), await page()];
    const [from, to] = screen.getAllByText("The first line");
    press(from);
    await select(from, 0, from, 5);
    expect(blankOf(one.layer)).toBeDefined();
    await select(to, 0, to, 5);
    expect(blankOf(one.layer)).toBeUndefined();
    expect(blankOf(other.layer)).toBeDefined();
  });

  it("is not one with a finger, which scrolls, nor on a link, which is pressed", async () => {
    const { layer } = await page();
    press(screen.getByText("The first line"), { pointerType: "touch" });
    expect(blankOf(layer)).toBeUndefined();
    press(screen.getByRole("link"));
    expect(blankOf(layer)).toBeUndefined();
  });

  it("is listened for only while there are pages", async () => {
    const [one, other] = [await page(), await page()];
    one.unmount();
    press(other.layer);
    expect(blankOf(other.layer)).toBeDefined();
    letGo();
    await gone(other.layer);
    other.unmount();
    document.body.append(other.layer);
    press(other.layer);
    expect(blankOf(other.layer)).toBeUndefined();
    other.layer.remove();
  });
});

describe("a press on the blank", () => {
  /** How tall the words of a page made for a test are, each letter 0.6 of it wide. */
  const SIZE = 11;
  /** Of a page as large as in the PDF, by how many letters from the left of a run, and lines down. */
  const pressBy = (
    run: HTMLElement,
    along: number,
    down = 0,
    init: MouseEventInit = {},
    act: (on: Element, init: MouseEventInit) => unknown = press,
  ) => {
    const layer = run.closest<HTMLElement>(".clover-pdf-text")!;
    inCorner(layer);
    const [left, top] = startOf(run);
    const clientX = left + 0.6 * SIZE * along;
    // From the middle of its letters.
    const clientY = top + SIZE * (1 / 3 + 1.5 * down);
    act(layer, { clientX, clientY, ...init });
    return { clientX, clientY };
  };
  const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
  /** Where the selection starts and ends, once the page has heard of it. */
  const ends = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    const { anchorNode, anchorOffset, focusNode, focusOffset } =
      document.getSelection()!;
    return [anchorNode, anchorOffset, focusNode, focusOffset];
  };

  it.each([
    ["ltr", "left", -2, "start"],
    ["ltr", "right", 16, "end"],
    ["rtl", "left", -2, "end"],
    ["rtl", "right", 6, "start"],
  ])(
    "beside a line read %s, on its %s, starts a selection at its nearer end",
    async (dir, _, along, end) => {
      const { container } = await show(
        await made(["The first line", "{|}~", "The third"]),
      );
      const third = screen.getByText("The third");
      const line = container.querySelector<HTMLElement>(`[dir="${dir}"]`)!;
      const words = line.firstChild!;
      pressBy(line, along);
      const place = [words, end === "end" ? words.nodeValue!.length : 0];
      // A browser goes by the order of the page's words: from the last of them.
      await select(third, 9, third, 9);
      expect(await ends()).toEqual([...place, ...place]);
      // And it has none yet as the pointer moves, but where that is.
      move(document.body);
      await select(third, 4, third, 4);
      expect(await ends()).toEqual([...place, third.firstChild, 4]);
      move(document.body);
      await select(third, 7, third, 7);
      expect(await ends()).toEqual([...place, third.firstChild, 7]);
    },
  );

  it("starts none in what a tag has read for its words, though that is nearest", async () => {
    await show(
      await made([
        ["P", ["Span", has({ ActualText: "example" }), "exam-", "ple"]],
      ]),
    );
    const [whole, half] = ["example", "ple"].map((one) =>
      screen.getByText(one),
    );
    // Between its two lines, where one from the first's start to the last's end goes.
    pressBy(half, 1.5, -0.5);
    await select(whole, 0, whole, 0);
    expect((await ends())[0]).toBe(half.firstChild);
  });

  it.each(["caretPositionFromPoint", "caretRangeFromPoint"] as const)(
    "over a line starts at the letter under it, by a browser's %s",
    async (name) => {
      await page();
      const [first, third] = [
        screen.getByText("The first line"),
        screen.getByText("The third"),
      ];
      const words = first.firstChild!;
      let on: Node | null = words;
      const asked = vi.fn(() => ({
        ...{ offsetNode: on, offset: 6 },
        ...{ startContainer: on, startOffset: 6 },
      }));
      Object.assign(document, { [name]: asked });
      const { clientX, clientY } = pressBy(first, 6, -1);
      // On the line's own middle.
      const middle = clientY + 1.5 * SIZE;
      expect(asked.mock.calls).toEqual([
        [expect.closeTo(clientX, 1), expect.closeTo(middle, 0)],
      ]);
      await select(third, 9, third, 9);
      expect(await ends()).toEqual([words, 6, words, 6]);
      // Or at its nearer end, where something else is over it there.
      on = third.firstChild;
      for (const [along, end] of [
        [6, 0],
        [8, 14],
      ]) {
        pressBy(first, along, -1);
        await select(third, 9, third, 9);
        expect(await ends()).toEqual([words, end, words, end]);
      }
      delete (document as any)[name];
    },
  );

  it("is there on a run too, out of its line, but for the second of two", async () => {
    const { layer } = await page();
    const first = screen.getByText("The first line");
    const { clientX, clientY } = pressBy(first, 0);
    const [top, bottom] = [clientY - SIZE / 2, clientY + SIZE / 2];
    first.getBoundingClientRect = () =>
      ({ left: 0, right: 600, top, bottom }) as DOMRect;
    // As Chromium has it on a Mac, just over a line: from its start.
    for (const [on, down, detail, to, ...has] of [
      [first, 0, 1, 3, 0, 3],
      [first, -0.4, 1, 4, 14, 14],
      [first, -0.4, 2, 5, 0, 5],
      [layer, -0.4, 2, 6, 14, 14],
    ] as const) {
      pressBy(first, 13, down, {}, (_, init) => press(on, init));
      fireEvent.mouseDown(on, { detail });
      await select(first, 0, first, to);
      const [, start, , end] = await ends();
      expect([start, end]).toEqual(has);
    }
    // Over one that is turned is at another side of it.
    const [x, y] = [clientX + 13 * 0.6 * SIZE, clientY];
    const around = { left: x - 9, top: y - 9, right: x + 9, bottom: y + 9 };
    for (const [side, at] of [
      ["left", x + 1],
      ["top", y + 1],
      ["right", x - 1],
      ["bottom", y - 1],
    ] as const) {
      first.getBoundingClientRect = () =>
        ({ ...around, [side]: at }) as DOMRect;
      pressBy(first, 13, 0, {}, (_, init) => press(first, init));
      await select(first, 0, first, 0);
      expect((await ends()).slice(2)).toEqual([first.firstChild, 14]);
    }
  });

  it("has the selection go to the words nearest to it, for as long as the pointer is on the blank", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    const [start, end] = [
      [first.firstChild, 0],
      [third.firstChild, 9],
    ];
    pressBy(first, -3);
    await select(third, 9, third, 9);
    // A hand that shakes as it presses takes no words.
    pressBy(first, -2.9, 0, {}, move);
    await select(first, 0, third, 9);
    expect(await ends()).toEqual([...start, ...start]);
    // Beside the third line, which Firefox says nothing of.
    pressBy(third, 12, 0, {}, move);
    expect(await ends()).toEqual([...start, ...end]);
    // And as another says otherwise, however often: Safari asks again while the pointer rests.
    for (const letters of [3, 3, 5]) {
      await select(first, 0, first, letters);
      expect(await ends()).toEqual([...start, ...end]);
    }
    // Over words, it goes where a browser has it.
    move(third);
    await select(first, 0, third, 5);
    expect(await ends()).toEqual([...start, third.firstChild, 5]);
  });

  it("goes to the letter under the pointer on words, where a browser may not have taken it up", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    const letter = { offsetNode: third.firstChild!, offset: 5 };
    Object.assign(document, { caretPositionFromPoint: () => letter });
    onTestFinished(() => {
      delete (document as any).caretPositionFromPoint;
    });
    const from = [first.firstChild, 0];
    for (const isHeard of [true, false]) {
      pressBy(first, -2);
      fireEvent.mouseDown(first, { detail: 1 });
      await select(third, 9, third, 9);
      move(third);
      // As Chromium has the press's place by one move alone.
      document.getSelection()!.collapse(third.firstChild!, 9);
      if (isHeard) {
        expect(await ends()).toEqual([...from, third.firstChild, 5]);
        // And Firefox stays where it was, by one on what is selected.
        letter.offset = 7;
        move(third);
        expect(await ends()).toEqual([...from, third.firstChild, 7]);
        document.getSelection()!.collapse(third.firstChild!, 9);
      }
      // Let go of before the page hears of any, too.
      letGo();
      expect(await ends()).toEqual([...from, third.firstChild, 7]);
    }
    // One begun on words is a browser's there, wherever that has it.
    press(first);
    fireEvent.mouseDown(first, { detail: 1 });
    await select(first, 4, first, 4);
    move(third);
    await select(first, 4, third, 9);
    move(third);
    expect(await ends()).toEqual([first.firstChild, 4, third.firstChild, 9]);
  });

  it("keeps the blank it is on where that is, as Chromium gives focus by it", async () => {
    const { layer } = await page();
    const first = screen.getByText("The first line");
    await select(first, 4, first, 9);
    const blank = blankOf(layer)!;
    expect(blank.previousSibling).toBe(first);
    press(blank);
    expect(blankOf(layer)).toBe(blank);
    expect(blank.previousSibling).toBe(first);
    // One on the words has it anew, after them all.
    press(first);
    expect(blankOf(layer)).not.toBe(blank);
    expect(blankOf(layer)).toBe(layer.lastElementChild);
  });

  it("is given to a browser once, though it then has that in other words", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    pressBy(first, -2);
    await select(first, 0, first, 0);
    const { setBaseAndExtent } = Selection.prototype;
    const given = vi
      .spyOn(Selection.prototype, "setBaseAndExtent")
      .mockImplementation(function (this: Selection, node, at, to) {
        setBaseAndExtent.call(this, node, at, to.parentNode!, 1);
      });
    onTestFinished(() => given.mockRestore());
    pressBy(third, 12, 0, {}, move);
    await pause(50);
    expect(await ends()).toEqual([first.firstChild, 0, third, 1]);
    expect(given).toHaveBeenCalledTimes(1);
    // And never what it has already.
    given.mockClear();
    const has = document.getSelection()!;
    setBaseAndExtent.call(has, first.firstChild!, 0, third.firstChild!, 9);
    pressBy(third, 12, 0, {}, move);
    await pause(50);
    expect(given).not.toHaveBeenCalled();
  });

  it("has the selection go on as the pages scroll under a pointer that rests", async () => {
    const { layer } = await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    const start = [first.firstChild, 0];
    pressBy(first, -2);
    pressBy(first, -2.1, 0, {}, move);
    await select(third, 9, first, 3);
    expect(await ends()).toEqual([...start, ...start]);
    // As a browser does while one is held by the edge of the view, and by a wheel.
    const width = parseFloat(layer.style.width);
    const top = startOf(first)[1] - startOf(third)[1];
    layer.getBoundingClientRect = () => ({ left: 0, top, width }) as DOMRect;
    fireEvent.scroll(layer.parentElement!);
    expect(await ends()).toEqual([...start, third.firstChild, 0]);
    // With no move, what is let go of is that.
    letGo();
    expect(await ends()).toEqual([...start, third.firstChild, 0]);
  });

  it.each([
    ["it is held", () => letGo],
    ["its pages are there", (unmount: () => void) => unmount],
  ])(
    "has it there by each frame too, as a browser may say it has changed it only after, for as long as %s",
    async (_, by) => {
      const { unmount } = await page();
      const [first, third] = [
        screen.getByText("The first line"),
        screen.getByText("The third"),
      ];
      const asked = vi.spyOn(window, "requestAnimationFrame");
      onTestFinished(() => asked.mockRestore());
      /** Whether it still asks for frames. */
      const isOn = async () => {
        await pause(50);
        asked.mockClear();
        await pause(50);
        return asked.mock.calls.length > 0;
      };
      pressBy(first, -2);
      await select(third, 9, third, 9);
      const unsaid = (event: Event) => event.stopImmediatePropagation();
      window.addEventListener("selectionchange", unsaid, true);
      onTestFinished(() =>
        window.removeEventListener("selectionchange", unsaid, true),
      );
      for (const letters of [3, 5]) {
        pressBy(third, 12, 0, {}, move);
        document
          .getSelection()!
          .setBaseAndExtent(first.firstChild!, 0, first.firstChild!, letters);
        expect(await isOn()).toBe(true);
        expect(await ends()).toEqual([
          ...[first.firstChild, 0],
          ...[third.firstChild, 9],
        ]);
        // On words that is a browser's to say.
        move(first);
        expect(await isOn()).toBe(false);
      }
      pressBy(third, 12, 0, {}, move);
      by(unmount)();
      expect(await isOn()).toBe(false);
    },
  );

  it("goes to the words of what the pointer is over, though Firefox says it is where it began", async () => {
    await inFirefox(page);
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    pressBy(first, -2);
    await select(third, 9, third, 9);
    pressBy(third, 12, 0, {}, (over, init) =>
      move(document.body, { ...init, over }),
    );
    expect(await ends()).toEqual([first.firstChild, 0, third.firstChild, 9]);
  });

  it("starts a selection there right after one by a double click too", async () => {
    const { layer } = await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    press(first);
    letGo();
    // A web page hears of that only once it is let go of, so its blank is still there.
    await select(first, 4, first, 9);
    pressBy(third, -2, 0, {}, (_, init) => press(blankOf(layer)!, init));
    await select(first, 0, first, 0);
    expect(await ends()).toEqual([third.firstChild, 0, third.firstChild, 0]);
  });

  it("begun on words goes to those beside it too, on another page as well, and not to all of that", async () => {
    await page();
    await page();
    const [first] = screen.getAllByText("The first line");
    const [near, second] = screen.getAllByText("See");
    const [, third] = screen.getAllByText("The third");
    press(first);
    fireEvent.mouseDown(first, { detail: 1 });
    await select(first, 4, first, 4);
    move(first);
    // Down the margin, by none of the words between.
    for (const run of [near, second]) {
      pressBy(run, -2, 0, {}, move);
      await select(first, 4, third, 9);
      expect(await ends()).toEqual([first.firstChild, 4, run.firstChild, 0]);
    }
  });

  it.each([
    ["in Firefox, which may take one up only just after its end", inFirefox],
    ["elsewhere", (make: typeof page) => make()],
  ])(
    "that is a mere click on words selects none as the pointer goes on, %s",
    async (_, by) => {
      await by(page);
      const [first, third] = [
        screen.getByText("The first line"),
        screen.getByText("The third"),
      ];
      press(first);
      fireEvent.mouseDown(first, { detail: 1 });
      await select(first, 4, first, 4);
      letGo();
      pressBy(third, 12, 0, { buttons: 0 }, move);
      fireEvent.scroll(document);
      expect(await ends()).toEqual([first.firstChild, 4, first.firstChild, 4]);
    },
  );

  it.each([
    ["its frame", () => {}],
    ["its end", letGo],
  ])(
    "has nothing selected before a browser has its first move, by which it would drag that, but by %s",
    async (_, then) => {
      await page();
      const [first, third] = [
        screen.getByText("The first line"),
        screen.getByText("The third"),
      ];
      // Whatever the last one did.
      press(first);
      move(first);
      letGo();
      press(first);
      fireEvent.mouseDown(first, { detail: 1 });
      await select(first, 4, first, 4);
      const caret = [first.firstChild, 4, first.firstChild, 4];
      // The pages may still scroll as it is pressed.
      pressBy(third, 12, 0, {}, (over) => {
        document.elementFromPoint = () => over;
      });
      fireEvent.scroll(document);
      await pause(50);
      expect(await ends()).toEqual(caret);
      pressBy(third, 12, 0, {}, move);
      const { anchorNode, anchorOffset, isCollapsed } =
        document.getSelection()!;
      expect([anchorNode, anchorOffset, isCollapsed]).toEqual([
        first.firstChild,
        4,
        true,
      ]);
      then();
      await waitFor(async () =>
        expect(await ends()).toEqual([
          ...[first.firstChild, 4],
          ...[third.firstChild, 9],
        ]),
      );
    },
  );

  it("off the pages goes to the nearest words of its own PDF, as past the edge of their view", async () => {
    const box =
      (left: number, top: number, right: number, bottom: number) => () =>
        ({ left, top, right, bottom, width: right - left }) as DOMRect;
    const { layer } = await page({
      wrapper: ({ children }) => (
        <div data-testid="view">
          <div className="clover-pdf-pages">{children}</div>
        </div>
      ),
    });
    // Its next page, and another PDF's.
    const [next, other] = [await page(), await page()];
    layer
      .closest(".clover-pdf-pages")!
      .append(next.layer.closest("body > div")!);
    const [[first], [, second], [third]] = [
      "The first line",
      "See",
      "The third",
    ].map((words) => screen.getAllByText(words));
    const [wide, high] = [layer.style.width, layer.style.height].map(
      parseFloat,
    );
    layer.getBoundingClientRect = box(0, 0, wide, high);
    next.layer.getBoundingClientRect = box(0, high, wide, 2 * high);
    other.layer.getBoundingClientRect = box(wide + 40, 0, 2 * wide, high);
    const view = screen.getByTestId("view");
    view.getBoundingClientRect = box(0, 0, wide + 30, high);
    press(first);
    fireEvent.mouseDown(first, { detail: 1 });
    await select(first, 4, first, 4);
    move(first);
    // The other's is nearer.
    const y = startOf(third)[1] + SIZE / 3;
    move(document.body, { clientX: wide + 35, clientY: y });
    expect(await ends()).toEqual([first.firstChild, 4, third.firstChild, 9]);
    // Past an edge of it, as the browser scrolls it there, the words that are at that.
    const [[x, down], end] = [startOf(second), high + startOf(second)[1]];
    const link = screen.getAllByText("the second")[1];
    for (const [[left, top, right, foot], clientX, clientY, to, at] of [
      [[0, 0, wide, end + SIZE / 3], -30, 5000, second, 0],
      [[0, end - SIZE / 3, wide, 2 * high], -30, -5000, second, 0],
      [[0, 0, x + 1.8 * SIZE, 2 * high], 5000, end, second, 3],
      [[x + 3 * SIZE, 0, wide, 2 * high], -5000, high + down, link, 0],
    ] as const) {
      view.getBoundingClientRect = box(left, top, right, foot);
      move(document.body, { clientX, clientY });
      expect(await ends()).toEqual([first.firstChild, 4, to.firstChild, at]);
    }
  });

  it.each([
    ["two presses, by which it goes by whole words", { detail: 2 }],
    ["Shift", { detail: 1, shiftKey: true }],
    ["Control, which adds to what is selected", { detail: 1, ctrlKey: true }],
    ["Command, which does on a Mac", { detail: 1, metaKey: true }],
  ])("on words is the browser's with %s", async (_, how) => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    press(first, how);
    fireEvent.mouseDown(first, how);
    await select(first, 4, first, how.detail > 1 ? 9 : 4);
    move(first);
    pressBy(third, 12, 0, {}, move);
    await select(first, 4, third, 2);
    letGo();
    expect(await ends()).toEqual([first.firstChild, 4, third.firstChild, 2]);
  });

  it("on what is selected may be to drag it, so it stays as it is, unless a browser starts anew", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    const words = first.firstChild!;
    for (const [to, ...has] of [
      // As one on a Mac does where the press moves at once: from there, and as far as that went.
      [6, words, 6, third.firstChild, 9],
      [8, words, 6, third.firstChild, 9],
      [undefined, words, 4, words, 9],
    ] as const) {
      await select(first, 4, first, 9);
      press(first);
      fireEvent.mouseDown(first, { detail: 1 });
      move(first);
      if (to) document.getSelection()!.setBaseAndExtent(words, 6, words, to);
      pressBy(third, 12, 0, {}, move);
      letGo();
      expect(await ends()).toEqual(has);
    }
    // One where the caret is already leaves it there, and goes from it.
    await select(first, 4, first, 4);
    press(first);
    fireEvent.mouseDown(first, { detail: 1 });
    pressBy(third, 12, 0, {}, move);
    pressBy(third, 12, 0, {}, move);
    letGo();
    expect(await ends()).toEqual([words, 4, third.firstChild, 9]);
  });

  it("within what is selected has none of that left for its first move to drag, but by Shift", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    const [old, end] = [
      [first.firstChild, 4],
      [first.firstChild, 14],
    ];
    for (const [shiftKey, was, has] of [
      [false, [...old, third.firstChild, 9], [...end, ...end]],
      [true, [...old, ...end], [...old, ...end]],
    ] as const) {
      await select(first, 4, third, 9);
      pressBy(first, 16, 0, { shiftKey });
      fireEvent.mouseDown(document.body, { shiftKey, detail: 1 });
      expect(await ends()).toEqual(was);
      // As a browser finds it, which looks as it has the move itself.
      pressBy(first, 16.2, 0, { shiftKey }, move);
      const { anchorNode, anchorOffset, focusNode, focusOffset } =
        document.getSelection()!;
      expect([anchorNode, anchorOffset, focusNode, focusOffset]).toEqual(has);
      letGo();
    }
  });

  it("has what takes the pointer on the side of the words where it is, so it may rest there", async () => {
    const { layer } = await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    /** Where what takes it is, once the page has heard of the selection, and has again. */
    const lies = async () => {
      await select(third, 4, third, 4);
      await ends();
      const { previousSibling, nextSibling } = blankOf(layer)!;
      const isMoved = vi.fn();
      const watch = new MutationObserver(isMoved);
      watch.observe(layer, { childList: true, subtree: true });
      await select(third, 4, third, 4);
      await ends();
      watch.disconnect();
      // A browser asks where the pointer is each time what is under it moves.
      expect(isMoved).not.toHaveBeenCalled();
      return { after: previousSibling, before: nextSibling };
    };
    pressBy(first, -2);
    expect((await lies()).before).toBe(first);
    pressBy(third, 12, 0, {}, move);
    expect((await lies()).after).toBe(third);
    letGo();
    // Where a selection ended, or started.
    pressBy(third, 12);
    expect((await lies()).after).toBe(third);
    pressBy(first, -2, 0, {}, move);
    expect((await lies()).before).toBe(first);
    // At the end of a line it has none of that.
    pressBy(first, 16, 0, {}, move);
    expect((await lies()).after).toBe(first);
    letGo();
    pressBy(first, -2);
    expect((await lies()).before).toBe(first);
  });

  it("is by those words whatever role a web page gives what they are in", async () => {
    const { layer } = await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    // As a dialog's root often has it, and a table a page is laid out by.
    layer.parentElement!.setAttribute("role", "presentation");
    pressBy(first, -2);
    await select(third, 9, third, 9);
    expect(await ends()).toEqual([first.firstChild, 0, first.firstChild, 0]);
  });

  it("starts one there though it is let go of before the page hears of any", async () => {
    await page();
    const [{ firstChild: words }, { firstChild: third }] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    pressBy(words!.parentElement!, -2);
    move(document.body);
    document.getSelection()!.collapse(third, 4);
    letGo();
    expect(await ends()).toEqual([words, 0, third, 4]);
  });

  it("with Shift goes on to the words beside it, and no further", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    press(first);
    await select(first, 4, first, 9);
    letGo();
    const second = screen.getByText("See");
    pressBy(second, -2, 0, { shiftKey: true });
    await select(first, 4, third, 9);
    expect(await ends()).toEqual([first.firstChild, 4, second.firstChild, 0]);
    pressBy(second, -2.1, 0, { shiftKey: true }, move);
    await select(first, 4, first, 0);
    expect(await ends()).toEqual([first.firstChild, 4, second.firstChild, 0]);
    letGo();
    // Though a browser has it no other way by that.
    pressBy(third, -2, 0, { shiftKey: true });
    fireEvent.mouseDown(document.body, { shiftKey: true, detail: 1 });
    letGo();
    expect(await ends()).toEqual([first.firstChild, 4, third.firstChild, 0]);
  });

  it.each([
    ["on Linux", "the end it went from", "Linux x86_64", [5, 9, 0, 14]],
    ["on a Mac", "the farther end", "MacIntel", [9, 5, 9, 0]],
    ["on an iPad", "the farther end", "iPad", [9, 5, 9, 0]],
    ["in Firefox", "the end it went from", "MacIntel", [5, 9, 0, 14]],
  ] as const)(
    "with Shift %s goes on from %s, before a selection or after it",
    async (where, _, platform, [forward, backward, atStart, atEnd]) => {
      const on = vi.spyOn(navigator, "platform", "get");
      on.mockReturnValue(platform);
      await (where === "in Firefox" ? inFirefox(page) : page());
      const [first, second, third] = ["The first line", "See", "The third"].map(
        (words) => screen.getByText(words),
      );
      /** Where one goes from, and to, by a press beside a line once this is selected. */
      const after = async (
        [run, start, end]: [HTMLElement, number, number],
        [line, along]: [HTMLElement, number],
      ) => {
        await select(run, start, run, end);
        pressBy(line, along, 0, { shiftKey: true });
        await select(run, start, line, 2);
        const [from, at, to, offset] = await ends();
        letGo();
        // In Firefox it ends just after that.
        await ends();
        expect([from, to]).toEqual([run.firstChild, line.firstChild]);
        return [at, offset];
      };
      expect(await after([third, 5, 9], [first, -2])).toEqual([forward, 0]);
      expect(await after([first, 9, 5], [third, 12])).toEqual([backward, 9]);
      // Beside the end it went from too, where it has all of it by the other, or else none.
      expect(await after([third, 0, 9], [third, -2])).toEqual([atStart, 0]);
      expect(await after([first, 14, 0], [first, 16])).toEqual([atEnd, 14]);
      // Within it, everywhere, from the one it went from.
      await select(third, 9, first, 9);
      pressBy(second, -2, 0, { shiftKey: true });
      await select(third, 9, second, 3);
      const within = [third.firstChild, 9, second.firstChild, 0];
      expect(await ends()).toEqual(within);
      on.mockRestore();
    },
  );

  it.each([
    ["the whole of a word one had by two presses", 2, 3, 0],
    ["no more than one had by a drag", 1, 0, 0],
  ])(
    "with Shift has %s, from before it and after it",
    async (_, detail, before, after) => {
      await inFirefox(page);
      const [first, second, third] = ["The first line", "See", "The third"].map(
        (words) => screen.getByText(words),
      );
      press(second);
      fireEvent.mouseDown(second, { detail });
      await select(second, 0, second, 3);
      letGo();
      /** Where one goes from, by a press beside a line that a browser has go from here. */
      const from = async (
        [line, along]: [HTMLElement, number],
        [run, start]: [HTMLElement, number],
      ) => {
        pressBy(line, along, 0, { shiftKey: true });
        fireEvent.mouseDown(document.body, { shiftKey: true, detail: 1 });
        await select(run, start, line, 2);
        const [node, offset] = await ends();
        letGo();
        await ends();
        return [node, offset];
      };
      const word = second.firstChild;
      expect(await from([first, -2], [second, 0])).toEqual([word, before]);
      expect(await from([third, 12], [second, before])).toEqual([word, after]);
      expect(await from([first, -2], [second, after])).toEqual([word, before]);
      // But once it goes from elsewhere, as by the keys, from there.
      await select(first, 2, first, 2);
      expect(await from([third, 12], [first, 2])).toEqual([
        first.firstChild,
        2,
      ]);
      // As from a caret in the word by one press.
      press(second);
      fireEvent.mouseDown(second, { detail: 1 });
      await select(second, 1, second, 1);
      letGo();
      expect(await from([first, -2], [second, 1])).toEqual([word, 1]);
    },
  );

  it("with Shift on a Mac has all that is selected after two, by the end of that which is farther", async () => {
    const on = vi.spyOn(navigator, "platform", "get");
    on.mockReturnValue("MacIntel");
    onTestFinished(() => on.mockRestore());
    await page();
    const [first, second, third] = ["The first line", "See", "The third"].map(
      (words) => screen.getByText(words),
    );
    press(second);
    fireEvent.mouseDown(second, { detail: 2 });
    await select(second, 0, second, 3);
    letGo();
    pressBy(third, 12, 0, { shiftKey: true });
    fireEvent.mouseDown(document.body, { shiftKey: true, detail: 1 });
    await select(second, 0, third, 5);
    letGo();
    pressBy(first, -2, 0, { shiftKey: true });
    await select(second, 0, first, 5);
    expect(await ends()).toEqual([third.firstChild, 9, first.firstChild, 0]);
  });

  it("with Shift on words, where nothing is any more, is a browser's to make", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    press(first);
    fireEvent.mouseDown(first, { detail: 2 });
    await select(first, 4, first, 9);
    letGo();
    document.getSelection()!.removeAllRanges();
    press(third, { shiftKey: true });
    await select(third, 4, third, 4);
    expect(await ends()).toEqual([third.firstChild, 4, third.firstChild, 4]);
  });

  it("with Shift keeps an end that a drag left between two runs, though the blank comes before it", async () => {
    const on = vi.spyOn(navigator, "platform", "get");
    on.mockReturnValue("MacIntel");
    // With no tags, a page's runs are side by side.
    const lines = ["The first line", "The second", "The third"];
    await show(await made(lines, { tagged: false }));
    const [first, second] = lines.map((line) => screen.getByText(line));
    const all = second.parentElement!;
    const after = [...all.childNodes].indexOf(second) + 1;
    document
      .getSelection()!
      .setBaseAndExtent(second.firstChild!, 4, all, after);
    pressBy(first, -2, 0, { shiftKey: true });
    await select(second, 4, first, 3);
    expect((await ends()).slice(2)).toEqual([first.firstChild, 0]);
    expect(String(document.getSelection())).toMatch(/^The first .*second$/s);
    on.mockRestore();
  });

  it("with Shift goes from there where nothing is selected", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    pressBy(first, -2, 0, { shiftKey: true });
    await select(third, 9, third, 9);
    expect(await ends()).toEqual([first.firstChild, 0, first.firstChild, 0]);
  });

  it("goes on to them where Firefox takes it up only once it is let go of, on what is selected", async () => {
    const { layer } = await inFirefox(page);
    const [first, second, third] = [
      screen.getByText("The first line"),
      screen.getByText("See"),
      screen.getByText("The third"),
    ];
    await select(first, 0, third, 9);
    // It may say so only after that.
    const unsaid = (event: Event) => event.stopImmediatePropagation();
    onTestFinished(() =>
      window.removeEventListener("selectionchange", unsaid, true),
    );
    for (const isSaid of [true, false]) {
      pressBy(second, -2, 0, { shiftKey: true });
      if (!isSaid) window.addEventListener("selectionchange", unsaid, true);
      letGo();
      const all = layer.childNodes.length;
      document
        .getSelection()!
        .setBaseAndExtent(first.firstChild!, 0, layer, all);
      expect(await ends()).toEqual([
        ...[first.firstChild, 0],
        ...[second.firstChild, 0],
      ]);
      window.removeEventListener("selectionchange", unsaid, true);
      // What is selected from there on is by another press.
      await select(first, 0, third, 9);
      expect(await ends()).toEqual([first.firstChild, 0, third.firstChild, 9]);
    }
    // And one that starts at once is kept to.
    letGo();
    fireEvent.mouseUp(document.body);
    pressBy(third, -2);
    await ends();
    await select(first, 2, first, 2);
    expect(await ends()).toEqual([third.firstChild, 0, third.firstChild, 0]);
    // Or none is, by one on a link.
    letGo();
    const link = screen.getByRole("link");
    press(link);
    fireEvent.mouseDown(link, { detail: 1 });
    await select(first, 2, first, 2);
    pressBy(third, 12, 0, {}, move);
    expect(await ends()).toEqual([first.firstChild, 2, first.firstChild, 2]);
  });

  it.each([
    ["in Firefox, which may take one up only then", inFirefox, ["words"]],
    ["elsewhere", (make: typeof page) => make(), ["words", "the blank"]],
  ])(
    "leaves what a web page selects at its end, %s",
    async (_, by, overOthers) => {
      await by(page);
      const [first, third] = [
        screen.getByText("The first line"),
        screen.getByText("The third"),
      ];
      for (const from of ["words", "the blank"]) {
        // Though more was selected as it began. By the blank, Firefox may take it for one to drag that.
        if (overOthers.includes(from)) await select(third, 2, third, 5);
        if (from === "words") press(first);
        else pressBy(first, -2);
        fireEvent.mouseDown(first, { detail: 1 });
        await select(first, 4, first, 4);
        for (const letters of [11, 12]) pressBy(third, letters, 0, {}, move);
        expect((await ends()).slice(2)).toEqual([third.firstChild, 9]);
        letGo();
        // As one that has whole words of it.
        await select(first, 2, third, 5);
        expect(await ends()).toEqual([
          ...[first.firstChild, 2],
          ...[third.firstChild, 5],
        ]);
        document.getSelection()!.removeAllRanges();
      }
    },
  );

  it("ends where it is let go of, though the pointer goes on before Firefox has it", async () => {
    await inFirefox(page);
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    pressBy(first, -2);
    fireEvent.mouseDown(document.body, { detail: 1 });
    await select(first, 0, first, 0);
    pressBy(first, 20, 0, {}, move);
    letGo();
    pressBy(third, 12, 0, { buttons: 0 }, move);
    fireEvent.scroll(document);
    const { length } = first.textContent!;
    expect(await ends()).toEqual([
      first.firstChild,
      0,
      first.firstChild,
      length,
    ]);
  });

  it("with Shift on words leaves where it goes from to the browser, which has the whole of a word", async () => {
    await page();
    const first = screen.getByText("The first line");
    await select(first, 4, first, 9);
    press(first, { shiftKey: true });
    await select(first, 9, first, 0);
    expect(String(document.getSelection())).toBe("The first");
  });

  it("with Shift on words goes from where the last was, on the blank, wherever a browser has it", async () => {
    const { layer } = await inFirefox(page);
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    pressBy(first, 16);
    fireEvent.mouseDown(document.body, { detail: 2 });
    await select(first, 14, first, 14);
    letGo();
    await ends();
    press(third, { shiftKey: true });
    fireEvent.mouseDown(third, { shiftKey: true, detail: 1 });
    // After two presses there, Firefox has it go from the end of the page's words.
    document
      .getSelection()!
      .setBaseAndExtent(layer, layer.childNodes.length, third.firstChild!, 4);
    expect(await ends()).toEqual([first.firstChild, 14, third.firstChild, 4]);
  });

  it("with Shift leaves what is selected from outside a PDF to the browser", async () => {
    await page();
    const outside = document.createElement("p");
    outside.textContent = "Before it";
    document.body.prepend(outside);
    await select(outside, 0, outside, 6);
    const third = screen.getByText("The third");
    pressBy(third, -2, 0, { shiftKey: true });
    await select(outside, 0, third, 9);
    expect(await ends()).toEqual([
      ...[outside.firstChild, 0],
      ...[third.firstChild, 9],
    ]);
    // And a caret there, however far a drag goes.
    letGo();
    await select(outside, 3, outside, 3);
    pressBy(third, -2, 0, { shiftKey: true });
    move(document.body);
    expect(await ends()).toEqual([
      ...[outside.firstChild, 3],
      ...[outside.firstChild, 3],
    ]);
    outside.remove();
  });

  it("leaves what is selected as it is while a pen scrolls, and has one that is a mouse's too select", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    const pen: typeof press = (on, init) =>
      press(on, { pointerType: "pen", ...init });
    // Or where nothing is but a caret.
    for (const end of [9, 4]) {
      await select(first, 4, first, end);
      pressBy(third, -2, 0, {}, pen);
      // It moves a little before a browser takes it to scroll.
      pressBy(third, -2, 1, {}, move);
      fireEvent.pointerCancel(document.body);
      expect(await ends()).toEqual([
        first.firstChild,
        4,
        first.firstChild,
        end,
      ]);
    }

    pressBy(third, -2, 0, {}, pen);
    fireEvent.mouseDown(document.body);
    await select(third, 9, third, 5);
    expect(await ends()).toEqual([third.firstChild, 0, third.firstChild, 0]);
  });

  it("is let go of by a mouse's end of a press, where a web page keeps a pointer's to itself", async () => {
    await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    pressBy(first, -2);
    await select(third, 9, third, 9);
    fireEvent.mouseUp(document.body);
    // As all of it is by a key, with no move first.
    await select(first, 2, third, 9);
    expect(await ends()).toEqual([first.firstChild, 2, third.firstChild, 9]);
  });

  it.each([
    ["prevents one", false],
    ["prevents one, and keeps it to itself", true],
  ])(
    "leaves what is selected as it is where a web page %s",
    async (_, isKept) => {
      await page();
      const [first, third] = [
        screen.getByText("The first line"),
        screen.getByText("The third"),
      ];
      const prevent = (event: Event) => {
        event.preventDefault();
        if (isKept) event.stopPropagation();
      };
      document.body.addEventListener("mousedown", prevent);
      onTestFinished(() =>
        document.body.removeEventListener("mousedown", prevent),
      );
      await select(first, 4, first, 9);
      pressBy(third, -2);
      fireEvent.mouseDown(document.body);
      pressBy(third, 12, 0, {}, move);
      // Nor is it looked for, as it is long over a page of thousands.
      const asked = vi.spyOn(document, "elementFromPoint");
      pressBy(third, 11, 0, {}, (on, init) =>
        point("pointermove")(on, { buttons: 1, ...init }),
      );
      expect(asked).not.toHaveBeenCalled();
      letGo();
      expect(await ends()).toEqual([first.firstChild, 4, first.firstChild, 9]);
    },
  );

  it.each([
    ["words", false],
    ["words", true],
    ["the blank", false],
    ["the blank", true],
  ])(
    "is not one the web page keeps to itself, as a slider may, after one on %s",
    async (on, shiftKey) => {
      await page();
      const slider = document.body.appendChild(document.createElement("div"));
      onTestFinished(() => slider.remove());
      slider.addEventListener("pointerdown", (event) =>
        event.stopPropagation(),
      );
      const [first, third] = [
        screen.getByText("The first line"),
        screen.getByText("The third"),
      ];
      if (on === "words") press(first);
      else pressBy(first, -2);
      fireEvent.mouseDown(first, { detail: 1 });
      await select(first, 4, first, 4);
      letGo();
      await ends();
      await select(third, 2, third, 2);
      press(slider);
      fireEvent.mouseDown(slider, { detail: 1, shiftKey });
      pressBy(third, 12, 0, {}, move);
      expect(await ends()).toEqual([third.firstChild, 2, third.firstChild, 2]);
    },
  );

  it("goes no further once it is let go of, though a web page keeps the end of it", async () => {
    const { layer } = await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    pressBy(first, -2);
    await select(third, 9, third, 9);
    pressBy(third, 12, 0, { buttons: 0 }, move);
    await gone(layer);
    // Nor to a caret, as an arrow leaves in caret browsing.
    for (const start of [0, 3]) {
      await select(first, start, first, 3);
      expect(await ends()).toEqual([
        ...[first.firstChild, start],
        ...[first.firstChild, 3],
      ]);
    }
  });

  it("is by the words, or on them, though a browser that translates them has elements of its own there", async () => {
    const { layer } = await page();
    const [first, third] = [
      screen.getByText("The first line"),
      screen.getByText("The third"),
    ];
    const font = (...held: (string | Node)[]) => {
      const one = document.createElement("font");
      one.append(...held);
      return one;
    };
    // One for the run, and one for each of its sentences.
    const [one, other] = [font("La première "), font("ligne")];
    first.replaceChildren(font(one, other));
    inCorner(layer);
    press(other);
    await select(one, 4, other, 2);
    // What takes the pointer is by the run, never within it.
    expect(blankOf(layer)!.previousSibling).toBe(first);
    expect(await ends()).toEqual([one.firstChild, 4, other.firstChild, 2]);
    letGo();
    for (const [along, words, at] of [
      [-2, one, 0],
      [16, other, 5],
    ] as const) {
      pressBy(first, along);
      await select(third, 9, third, 9);
      const place = [words.firstChild, at];
      expect(await ends()).toEqual([...place, ...place]);
      letGo();
    }
    // Over it, at the letter a browser has there.
    const letter = { offsetNode: other.firstChild!, offset: 2 };
    Object.assign(document, { caretPositionFromPoint: () => letter });
    pressBy(first, 13, -1);
    delete (document as any).caretPositionFromPoint;
    await select(third, 9, third, 9);
    expect(await ends()).toEqual([
      ...[other.firstChild, 2],
      ...[other.firstChild, 2],
    ]);
    letGo();
    // Back up to its end, where one was before, it has none of it.
    pressBy(third, 12);
    pressBy(first, 16, 0, {}, move);
    await select(third, 9, third, 4);
    expect(await ends()).toEqual([
      ...[third.firstChild, 9],
      ...[other.firstChild, 5],
    ]);
    expect(blankOf(layer)!.previousSibling).toBe(first);
  });

  it.each([
    ["first", "", "0", [90, 69], [100.7, 75.6]],
    ["last", "", "0", [90, 95], [100.7, 90.45]],
    // Its lines go up the page, from 109 pixels down it.
    ["first", " that is turned", "90", [104, 119], [106.6, 108.3]],
    ["last", " that is turned", "90", [126, 119], [121.45, 108.3]],
  ] as const)(
    "beside the %s line of a note%s, asks a browser for its letter a little into it",
    async (_, __, Rotate, [clientX, clientY], [x, y]) => {
      const note = { Subtype: "/FreeText", Contents: str("A note\nof two") };
      const look = { F: "4", DA: "(/F1 11 Tf 0 g)", Rotate };
      const link = { ...note, ...look, Rect: "[100 600 120 640]" };
      const { container } = await show(await made([{ text: "Here", link }]));
      const layer = container.querySelector<HTMLElement>(".clover-pdf-text")!;
      inCorner(layer);
      const asked = vi.fn<(x: number, y: number) => null>(() => null);
      Object.assign(document, { caretPositionFromPoint: asked });
      press(layer, { clientX, clientY });
      delete (document as any).caretPositionFromPoint;
      expect(asked.mock.calls).toEqual([
        [expect.closeTo(x), expect.closeTo(y)],
      ]);
    },
  );

  it.each([
    ["a Mac opens with Control", { ctrlKey: true }],
    ["the other button opens", { button: 2 }],
  ])("leaves what is selected to the menu %s", async (_, init) => {
    await page();
    const first = screen.getByText("The first line");
    await select(first, 4, first, 9);
    pressBy(screen.getByText("The third"), -2, 0, init);
    fireEvent.contextMenu(document.body);
    expect(String(document.getSelection())).toBe("first");
  });
});

describe("what is copied", () => {
  const copy = (from: Element) => {
    const setData = vi.fn();
    const event = createEvent.copy(from, { clipboardData: { setData } });
    fireEvent(from, event);
    return { copied: setData.mock.calls, isOurs: event.defaultPrevented };
  };

  it("is the words alone, plain, a line for each of the page's", async () => {
    const { layer } = await page();
    document.getSelection()!.selectAllChildren(layer);
    const before = layer.outerHTML;
    // As a browser gives them: what ends a line, and what a link leaves, is its own.
    const words = vi
      .spyOn(document.getSelection()!, "toString")
      .mockImplementation(() => {
        expect(screen.queryByRole("link")).toBeNull();
        return "The first line\n\nSee  the second \n\0\nThe third";
      });
    expect(copy(screen.getByText("The third"))).toEqual({
      copied: [["text/plain", "The first line\nSee the second\nThe third"]],
      isOurs: true,
    });
    words.mockRestore();
    expect(layer.outerHTML).toBe(before);
  });

  it("leaves focus on a link", async () => {
    await page();
    // Chromium takes it from what is given `hidden`, whatever comes of that.
    const hide = vi
      .spyOn(HTMLElement.prototype, "hidden", "set")
      .mockImplementation(function (this: HTMLElement) {
        this.blur();
      });
    screen.getByRole("link").focus();
    document.getSelection()!.selectAllChildren(screen.getByText("The third"));
    copy(screen.getByRole("link"));
    hide.mockRestore();
    expect(screen.getByRole("link")).toHaveFocus();
  });

  it("leaves what was copied before where nothing is selected", async () => {
    await page();
    screen.getByRole("link").focus();
    expect(copy(screen.getByRole("link"))).toEqual({
      copied: [],
      isOurs: false,
    });
  });

  it("is the browser's to make outside a page's words", async () => {
    await page();
    expect(copy(document.body)).toEqual({ copied: [], isOurs: false });
  });
});
