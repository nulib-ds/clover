// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runTool } from "../../src/engine";
import {
  buildFiles,
  COPIED,
  COPY_THE_TEXT,
  FILE_NOT_COPIED,
  filesIn,
  filesTitle,
  LINK_NOT_COPIED,
  type ListedFile,
  type ListedOnline,
  notShown,
  ONLINE_GUIDE,
  ONLINE_STEPS,
  onlineIn,
  placeAsked,
  type Sentence,
  SIGN_UP,
  savedAs,
  sizeOf,
  TO_SEND,
} from "./files";

const FILE = {
  path: "index.html",
  format: "html",
  type: "text/html",
  about: "A whole page that works by itself.",
  content: "<!doctype html>\n",
};

const answered = (files: unknown, ok: unknown = true) => ({
  structuredContent: { ok, files, notes: [] },
});

describe("filesIn", () => {
  it("lists an export's files, each its name, its type, what it is and its text", () => {
    expect(filesIn(answered([FILE]))).toEqual([
      {
        path: "index.html",
        type: "text/html",
        about: "A whole page that works by itself.",
        content: "<!doctype html>\n",
      },
    ]);
  });

  it("finds none in another result, or in a failed export", () => {
    expect(filesIn({ structuredContent: { iiifContentUrl: "x" } })).toBeNull();
    expect(filesIn({})).toBeNull();
    expect(filesIn(answered([FILE], false))).toBeNull();
    expect(filesIn(answered([]))).toBeNull();
  });

  it("lists only what the engine writes: plain names, types it knows, text", () => {
    for (const file of [
      { ...FILE, path: "../index.html" },
      { ...FILE, path: "/etc/index.html" },
      { ...FILE, path: "index.js" },
      { ...FILE, path: "index.html.exe" },
      { ...FILE, type: "application/octet-stream" },
      { ...FILE, content: { text: "<p>" } },
      { ...FILE, about: 3 },
    ])
      expect(filesIn(answered([file])), JSON.stringify(file)).toBeNull();
  });

  /*
   * A book with a set of annotations for each page was answered `ok`, with a file each: none
   * was listed, the app said there was nothing to show, and the assistant was told that the
   * person had them all (2026-12-31).
   */
  it("lists every file an export's answer holds, however many", async () => {
    const BOOK = "https://iiif.example.org/letter/manifest.json";
    const set = (page: number) => ({
      id: `urn:clover-mcp:page-${page}`,
      type: "AnnotationPage",
      label: { en: [`Page ${page}`] },
      items: [
        {
          id: `urn:clover-mcp:page-${page}:1`,
          type: "Annotation",
          motivation: "commenting",
          body: { type: "TextualBody", value: "The hand changes here." },
          target: {
            id: `https://iiif.example.org/letter/canvas/${page}#xywh=1,2,30,40`,
            type: "Canvas",
            partOf: [{ id: BOOK, type: "Manifest" }],
          },
        },
      ],
    });
    interface Exported {
      ok: boolean;
      online?: ListedOnline;
      files: { path: string; about: string }[];
    }
    const exported = async (sets: number, more: object = {}) =>
      (await runTool(
        "clover_export_layout",
        {
          title: "A letter, page by page",
          resource: BOOK,
          root: {
            annotations: Array.from({ length: sets }, (_, at) => set(at + 1)),
          },
          parts: [{ part: "Body" }, { part: "Annotations" }],
          ...more,
        },
        { fetch: async () => new Response("", { status: 404 }) },
      )) as Exported;
    // As many as the answer holds, for a place and with none.
    for (const more of [
      { site: "nulib/letter" },
      { formats: ["html", "json"] },
    ]) {
      let most = 0;
      for (const sets of [1, 16, 40, 80, 160, 320]) {
        const answer = await exported(sets, more);
        if (!answer.ok) break;
        const files = filesIn({ structuredContent: answer });
        expect(files, `${sets} sets`).toHaveLength(answer.files.length);
        most = Math.max(most, answer.files.length);
        // Nor is what a file is, or how it all goes online, cut in the middle of a word.
        for (const [at, { about }] of files!.entries())
          expect(about).toBe(answer.files[at].about);
        const online = onlineIn({ structuredContent: answer });
        expect((online || {}).steps).toEqual(answer.online?.steps);
      }
      expect(most).toBeGreaterThan(16);
    }
    // And a set by the name it has already, however that ends.
    const named = await exported(1, {
      site: "https://library.example.edu/letter/Details.JSON",
    });
    // Nor at the longest address there may be, which an address of its own was cut in.
    const long = `https://library.example.edu/${"letters/".repeat(33)}`;
    expect(long.length).toBeGreaterThan(290);
    const far = await exported(1, { site: long });
    expect(filesIn({ structuredContent: far })).toEqual(
      far.files.map((each) => expect.objectContaining({ about: each.about })),
    );
    expect(named.files.map(({ path }) => path)).toContain("Details.JSON");
    expect(filesIn({ structuredContent: named })).toHaveLength(3);
  });

  it("lists none where a link is all that was asked for, and nothing without one", () => {
    const link = (online: unknown) =>
      filesIn({ structuredContent: { ok: true, files: [], online } });
    expect(
      link({ open: "https://clover.example.org/?iiif-content=x" }),
    ).toEqual([]);
    for (const online of [undefined, false, {}, { open: "javascript:1" }])
      expect(link(online), JSON.stringify(online)).toBeNull();
  });

  it("holds to the most files, and the most text, an answer gives", () => {
    expect(filesIn(answered(Array(501).fill(FILE)))).toBeNull();
    expect(
      filesIn(answered([{ ...FILE, content: "x".repeat(200_001) }])),
    ).toBeNull();
    // What a file is, kept to what a line or two says.
    const [file] = filesIn(answered([{ ...FILE, about: "a".repeat(2_000) }]))!;
    expect(file.about).toHaveLength(1_000);
  });
});

describe("sizeOf", () => {
  it("says kilobytes of the text in UTF-8, as the docs give a size", () => {
    expect(sizeOf("")).toBe("0.1 kB");
    expect(sizeOf("x".repeat(640))).toBe("0.6 kB");
    expect(sizeOf("x".repeat(1_400))).toBe("1 kB");
    expect(sizeOf("x".repeat(12_600))).toBe("13 kB");
    // Each character by its bytes: 神 is three.
    expect(sizeOf("神".repeat(300))).toBe("0.9 kB");
  });
});

describe("savedAs", () => {
  it("gives each file's text whole, named by its address's last segment", () => {
    expect(savedAs(filesIn(answered([FILE]))!)).toEqual({
      contents: [
        {
          type: "resource",
          resource: {
            uri: "file:///index.html",
            mimeType: "text/html",
            text: "<!doctype html>\n",
          },
        },
      ],
    });
  });
});

describe("filesTitle", () => {
  it("counts in figures", () => {
    expect(filesTitle(1)).toBe("1 file");
    expect(filesTitle(6)).toBe("6 files");
  });

  it("says what a link by itself is, where it is all that was asked for", () => {
    expect(filesTitle(0)).toBe("A link to send");
  });
});

const STEPS = [
  {
    do: "Upload the files",
    at: "https://github.com/nulib/nulib.github.io/upload/main/van-gogh",
    says: "Add index.html and annotations.json, then press Commit changes.",
  },
  { do: "Tell your library", says: "They may want to link to it." },
];

describe("onlineIn", () => {
  const said = (online: unknown) =>
    onlineIn({ structuredContent: { ok: true, files: [FILE], online } });

  it("reads each step as the engine writes it, and a link for now", () => {
    expect(said({ addresses: { "index.html": "x" }, steps: STEPS })).toEqual({
      steps: STEPS,
      goes: 1,
    });
    expect(
      said({ open: "https://clover.example.org/?iiif-content=x" }),
    ).toEqual({ open: "https://clover.example.org/?iiif-content=x" });
  });

  it("links web addresses alone, and says nothing where there is nothing to do", () => {
    for (const at of [
      "javascript:alert(1)",
      "data:text/html,x",
      "/upload",
      "https://nulib:secret@github.com/",
      "https://nulib@github.com/",
      7,
      `https://example.org/${"x".repeat(2_200)}`,
    ]) {
      expect(said({ steps: [{ ...STEPS[0], at }] })).toEqual({
        steps: [{ do: STEPS[0].do, says: STEPS[0].says }],
      });
      expect(said({ open: at })).toBeNull();
    }
    for (const online of [
      undefined,
      null,
      "x",
      {},
      { steps: [] },
      { steps: [{ do: 3, says: "x" }] },
      { steps: Array(9).fill(STEPS[1]) },
    ])
      expect(said(online), JSON.stringify(online)).toBeNull();
    expect(onlineIn({})).toBeNull();
  });

  /*
   * The last step names each set's address: of twelve sets, it was cut in the seventh, at
   * 600 characters (2026-12-31).
   */
  it("keeps what each step says whole, with as many addresses as there are files", () => {
    const says = Array.from(
      { length: 12 },
      (_, at) =>
        `https://jane-halloran-kalighat.github.io/reading-the-paintings/annotations-${at + 1}.json`,
    ).join(", ");
    const steps = (words: string) => {
      const online = said({ steps: [{ do: "x", says: words }] });
      return (online && online.steps) || [];
    };
    expect(steps(says)[0].says).toBe(says);
    expect(steps("y".repeat(9_000))[0].says).toHaveLength(6_000);
  });

  it("reads that nothing would show online, which is not the same as saying nothing", () => {
    expect(said(false)).toBe(false);
  });
});

/** A sentence's words, its links' among them. */
const wordsOf = (sentence: Sentence | null) =>
  sentence
    ?.map((each) => (typeof each === "string" ? each : each.text))
    .join("");

/** Files by their names, each holding what an export's by that name does. */
const filesOf = (...paths: string[]): ListedFile[] =>
  paths.map((path) => {
    const file = { ...FILE, path };
    if (!path.endsWith(".json")) return file;
    const type = path === "clover-layout.json" ? undefined : "AnnotationPage";
    return {
      ...file,
      type: "application/json",
      content: JSON.stringify({ type, items: [] }, null, 2),
    };
  });

describe("placeAsked", () => {
  it("says what a person needs and what to tell the assistant, of a page or of annotations", () => {
    expect(wordsOf(placeAsked(filesOf("index.html", "annotations.json")))).toBe(
      "To put this page online for free, make an account on GitHub, then tell your assistant your username there. If you have web space where you can add files, tell it that address instead. Clover's guide goes through each step.",
    );
    // Annotations by what the file holds: a person's keep the name they are online under.
    for (const path of ["annotations.json", "annotations-2.json", "boats.json"])
      expect(wordsOf(placeAsked(filesOf("CloverLayout.jsx", path)))).toMatch(
        /^To put these annotations online for free, /,
      );
  });

  it("says nothing of code alone, nor of a file it cannot tell", () => {
    const code = filesOf("CloverLayout.jsx", "clover-layout.json");
    for (const files of [
      code,
      ...["", "[", "null", "[]", '{"type": 7}', '{"type": "Manifest"}'].map(
        (content) => [
          { ...FILE, path: "x.json", type: "application/json", content },
        ],
      ),
    ]) {
      expect(placeAsked(files)).toBeNull();
      expect(notShown(files)).toBeNull();
    }
  });
});

describe("buildFiles", () => {
  const listed = (
    paths: string[],
    online: ListedOnline | false | null = null,
  ) => buildFiles(document, filesOf(...paths), () => {}, online);

  it("says how to have an address under its heading, its links opening apart from the frame", () => {
    const section = listed(["index.html", "clover-layout.json"]);
    const online = section.querySelector(".clover-files-online");
    const links = [...online!.querySelectorAll("a")];
    expect(links.map(({ textContent, href }) => [textContent, href])).toEqual([
      ["GitHub", SIGN_UP],
      ["Clover's guide", ONLINE_STEPS],
    ]);
    for (const link of links) {
      expect(link.target).toBe("_blank");
      expect(link.rel).toBe("noopener noreferrer");
    }
    // Under the heading, before the list.
    expect(online?.previousElementSibling?.className).toBe("clover-files-head");
  });

  const open = "https://clover.example.org/?iiif-content=x";
  const linesOf = (section: Element) =>
    [...section.querySelectorAll(".clover-files-online > p")].map(
      ({ textContent }) => textContent,
    );

  it("opens a few annotations as they are first, to send now", () => {
    const section = listed(["annotations.json"], { open });
    expect(linesOf(section)).toEqual([
      "Open the annotations in CloverCopy link",
      TO_SEND,
      wordsOf(placeAsked(filesOf("annotations.json"))),
    ]);
    const link = section.querySelector("a")!;
    expect([link.href, link.target]).toEqual([open, "_blank"]);
    // With none of theirs, it opens the work, and says so.
    const work = listed(["index.html", "clover-layout.json"], { open });
    expect(work.querySelector("a")!.textContent).toBe(
      "Open the work in Clover",
    );
    // Beside the steps to a place, where both were asked for, it is first.
    const both = listed(["index.html"], { open, steps: STEPS });
    expect(linesOf(both).slice(0, 2)).toEqual([
      "Open the work in CloverCopy link",
      TO_SEND,
    ]);
    expect(both.querySelectorAll("ol > li")).toHaveLength(STEPS.length);
  });

  it("is a link by itself, where that is all that was asked for", () => {
    for (const save of [() => {}, null]) {
      const section = buildFiles(document, [], save, { open });
      expect(section.querySelector("h2")!.textContent).toBe("A link to send");
      expect(linesOf(section)).toEqual(["Open in CloverCopy link", TO_SEND]);
      // No file to keep, no list of none, and no place to ask for.
      expect(
        section.querySelector("ul, .clover-files-note, h3, ol"),
      ).toBeNull();
      expect(section.querySelectorAll("button, a")).toHaveLength(2);
    }
  });

  describe("copies the link, and a file's text where the host saves none", () => {
    /** One press of the button so named, once the list is on the page. */
    const pressed = async (
      name = "Copy link",
      section = listed([], { open }),
    ) => {
      document.body.replaceChildren(section);
      const copy = [...section.querySelectorAll("button")].find(
        (button) =>
          (button.getAttribute("aria-label") ?? button.textContent) === name,
      )!;
      const said = copy.nextElementSibling!;
      expect(said.getAttribute("role")).toBe("status");
      expect(said.textContent).toBe("");
      copy.focus();
      copy.click();
      await vi.waitFor(() => expect(said.textContent).not.toBe(""));
      // What was pressed keeps the focus, and nothing is left selected.
      expect(document.activeElement).toBe(copy);
      expect(document.getSelection()!.toString()).toBe("");
      return said.textContent;
    };
    /** The browser's own copy, which takes what a listener writes, and what it took. */
    const copiedOf = (selected: string) => {
      const copies: string[] = [];
      document.execCommand = (command) => {
        expect(command).toBe("copy");
        expect(document.getSelection()!.toString()).toBe(selected);
        const event = Object.assign(new Event("copy", { cancelable: true }), {
          clipboardData: {
            setData: (type: string, text: string) =>
              copies.push(`${type} ${text}`),
          },
        });
        document.body.dispatchEvent(event);
        return event.defaultPrevented;
      };
      return copies;
    };
    const writeText = vi.fn<(text: string) => Promise<void>>();
    beforeEach(() => {
      writeText.mockReset();
      vi.stubGlobal("navigator", { clipboard: { writeText } });
    });
    afterEach(() => {
      document.body.replaceChildren();
      vi.unstubAllGlobals();
      delete (document as { execCommand?: unknown }).execCommand;
    });

    it("by the browser's own copy, which a host's frame allows, with the link's words selected", async () => {
      const copies = copiedOf("Open in Clover");
      expect(await pressed()).toBe(COPIED);
      expect(copies).toEqual([`text/plain ${open}`]);
      expect(writeText).not.toHaveBeenCalled();
    });

    it("by the newer call where that copies nothing, and says so where neither does", async () => {
      document.execCommand = () => false;
      writeText.mockResolvedValueOnce();
      expect(await pressed()).toBe(COPIED);
      expect(writeText.mock.calls).toEqual([[open]]);
      writeText.mockRejectedValueOnce(new Error("Not allowed"));
      document.execCommand = () => {
        throw new Error("Not supported");
      };
      expect(await pressed()).toBe(LINK_NOT_COPIED);
    });

    /*
     * Each was to be selected whole in its box, and the keys for that took the whole list,
     * so that no file could be had by the keyboard alone (WCAG 2.1.1; 2026-12-31).
     */
    it("a press beside each file's name, whose text it takes whole", async () => {
      const files = filesOf("index.html", "clover-layout.json");
      const kept = () => buildFiles(document, files, null);
      expect(kept().querySelector(".clover-files-note")!.textContent).toBe(
        COPY_THE_TEXT,
      );
      for (const { path, content } of files) {
        const copies = copiedOf(path);
        expect(await pressed(`Copy ${path}`, kept())).toBe(COPIED);
        expect(copies).toEqual([`text/plain ${content}`]);
      }
      document.execCommand = () => false;
      writeText.mockRejectedValueOnce(new Error("Not allowed"));
      expect(await pressed("Copy index.html", kept())).toBe(FILE_NOT_COPIED);
      // Its name says what shows, and after it what it copies (WCAG 2.5.3).
      const shown = [...kept().querySelectorAll("button")];
      expect(shown.map(({ textContent }) => textContent)).toEqual([
        "Copy",
        "Copy",
      ]);
      // Where the host saves files, a press of the name is enough.
      expect(listed(["index.html"]).textContent).not.toContain("Copy");
    });

    it("says so of the last one pressed, and of no other", async () => {
      const files = filesOf("index.html", "clover-layout.json");
      const section = buildFiles(document, files, null, { open });
      document.body.replaceChildren(section);
      document.execCommand = () => false;
      writeText.mockResolvedValue();
      const said = [...section.querySelectorAll("[role=status]")];
      const buttons = [...section.querySelectorAll("button")];
      expect(buttons).toHaveLength(3);
      for (const [at, button] of buttons.entries()) {
        button.click();
        await vi.waitFor(() =>
          expect(said.map(({ textContent }) => textContent)).toEqual(
            said.map((_, index) => (index === at ? COPIED : "")),
          ),
        );
      }
    });

    it("leaves the keys that select all to take a file's text, in its box, and no more", () => {
      const section = listed(["index.html", "clover-layout.json"]);
      document.body.replaceChildren(section);
      const [, box] = section.querySelectorAll("pre");
      const press = (init: KeyboardEventInit) => {
        document.getSelection()!.removeAllRanges();
        const event = new KeyboardEvent("keydown", {
          bubbles: true,
          cancelable: true,
          ...init,
        });
        box.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(
          document.getSelection()!.toString() !== "",
        );
        return document.getSelection()!.toString();
      };
      for (const held of [{ metaKey: true }, { ctrlKey: true }])
        for (const key of [
          { key: "a" },
          { key: "a", code: "KeyQ" },
          // Where the letters are Russian, Greek or Hebrew, where it is.
          { key: "ф", code: "KeyA" },
          { key: "α", code: "KeyA" },
          { key: "ש", code: "KeyA" },
        ])
          expect(press({ ...key, ...held })).toBe(box.textContent);
      // Any other is the browser's, as typed by a screen reader's user, say.
      for (const other of [
        { key: "a" },
        { key: "c", metaKey: true },
        { key: "A", metaKey: true, shiftKey: true },
        { key: "a", ctrlKey: true, altKey: true },
        // Quit, where it is the first letter's key on a French keyboard.
        { key: "q", code: "KeyA", metaKey: true },
      ])
        expect(press(other)).toBe("");
    });
  });

  it("lists each step to its place in order, its name the link to where it is done", () => {
    const online = listed(["index.html", "annotations.json"], {
      steps: STEPS,
    }).querySelector(".clover-files-online")!;
    expect(online.querySelector("h3")?.textContent).toBe("Put them online");
    expect(
      listed(["annotations.json"], { steps: STEPS }).querySelector("h3")
        ?.textContent,
    ).toBe("Put it online");
    // Of code, and the annotations it reads at their address, only those go there.
    expect(
      listed(["CloverLayout.jsx", "clover-layout.css", "annotations.json"], {
        steps: STEPS,
        goes: 1,
      }).querySelector("h3")?.textContent,
    ).toBe("Put it online");
    const steps = [...online.querySelectorAll("ol > li")];
    expect(steps.map(({ textContent }) => textContent)).toEqual([
      "Upload the files. Add index.html and annotations.json, then press Commit changes.",
      "Tell your library. They may want to link to it.",
    ]);
    const link = steps[0].querySelector<HTMLAnchorElement>("strong > a");
    expect(link?.href).toBe(STEPS[0].at);
    expect(link?.target).toBe("_blank");
    expect(link?.rel).toBe("noopener noreferrer");
    expect(steps[1].querySelector("a")).toBeNull();
  });

  // The step for a site of one's own has what to send to whoever runs it, in code.
  it("sets what is between backticks as code, and every other word as it is", () => {
    const says = "Ask for `Allow-Origin: *`, <b>then</b> wait.";
    const step = listed(["annotations.json"], {
      steps: [{ do: "Let other sites read it", says }],
    }).querySelector("ol > li")!;
    expect(step.textContent).toBe(
      "Let other sites read it. Ask for Allow-Origin: *, <b>then</b> wait.",
    );
    expect([...step.querySelectorAll("code, b")]).toHaveLength(1);
    expect(step.querySelector("code")!.textContent).toBe("Allow-Origin: *");
  });

  it("ends on the docs' own account of it: GitHub's steps, or every way there is", () => {
    const last = (steps: typeof STEPS) => {
      const way = listed(["index.html"], { steps }).querySelector(
        ".clover-files-online",
      )!;
      expect(way.lastElementChild?.textContent).toBe(
        "Clover's guide goes through each step.",
      );
      return way.lastElementChild!.querySelector("a")!.href;
    };
    expect(last(STEPS)).toBe(ONLINE_STEPS);
    expect(
      last([{ ...STEPS[0], at: "https://library.example.edu/van-gogh/" }]),
    ).toBe(ONLINE_GUIDE);
  });

  /*
   * It asked for a username, and the page it led to opened on an error: the work's own
   * site lets no other show it (2026-12-31).
   */
  it("asks for no place where nothing would show there, and says why", () => {
    const said = listed(["index.html", "clover-layout.json"], false);
    const [line, ...more] = said.querySelectorAll(".clover-files-online > p");
    expect(more).toEqual([]);
    expect(line.textContent).toBe(
      "Online, this page would open on an error: the site the work is on lets no other page show it. Your assistant can say what to do instead.",
    );
    for (const path of ["annotations.json", "details.json"])
      expect(wordsOf(notShown(filesOf(path)))).toMatch(
        /^Online, these annotations would open on an error: /,
      );
  });

  it("says nothing of a place where the files are code alone", () => {
    expect(
      listed(["CloverLayout.jsx"]).querySelector(".clover-files-online"),
    ).toBeNull();
  });
});
