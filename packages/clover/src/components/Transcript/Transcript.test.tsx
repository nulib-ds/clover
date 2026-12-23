import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";

import languagesJson from "../../fixtures/iiif-cookbook/0074-multiple-language-captions.json";
import captionsJson from "../../fixtures/iiif-cookbook/0219-using-caption-file.json";
import renderingJson from "../../fixtures/iiif-cookbook/0017-transcription-av.json";
import bothJson from "../../fixtures/mocks/transcripts/manifest.json";
import pagesJson from "../../fixtures/mocks/page-transcript/manifest.json";
import { readPage, selectRegionText } from "../../core/annotation-sets";
import { clearVttCache } from "../../core/vtt";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";
import { useClover } from "../../react/context";
import { SectionShownContext } from "../../ui/sectionContext";
import { loadedVideo } from "../../ui/testing/media";
import { arrowTo } from "../../ui/testing/radios";

/*
 * Cookbook 0074 with its label in one language: with the label in two, the Root offers
 * the languages, and the Transcript follows it with no row of its own.
 */
const oneLanguage = {
  ...languagesJson,
  label: { en: (languagesJson as any).label.en },
};

const VTT = `WEBVTT

00:00:01.000 --> 00:00:03.000
Good manners

00:00:04.000 --> 00:00:06.000
<v Narrator>at lunch
`;

let fetch: ReturnType<typeof vi.fn>;
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  clearVttCache();
  fetch = vi.fn(async () => new Response(VTT));
});

/** Hands the test the Root's Clover, to stand in a media element as the Canvas would. */
let clover: ReturnType<typeof useClover>["clover"];
function Spy() {
  clover = useClover().clover;
  return null;
}

async function renderTranscript() {
  render(
    <Clover.Root iiifContent={captionsJson} request={{ fetch }}>
      <Spy />
      <Clover.Transcript />
    </Clover.Root>,
  );
  // Each cue a radio, as a chapter is in Contents: named by its time, voice and words.
  return screen.findAllByRole("radio", { name: /Good manners|at lunch/ });
}

describe("Transcript", () => {
  it("lists the view's caption cues, with their times and speakers", async () => {
    const cues = await renderTranscript();
    expect(cues).toHaveLength(2);
    expect(cues[1].closest("label")).toHaveTextContent(
      "0:04Narrator: at lunch",
    );
    // One group, so one tab stop for the whole transcript.
    expect(cues[0]).toHaveAttribute("name", cues[1].getAttribute("name"));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("marks the cue playing, re-rendering only as it changes, writing nothing", async () => {
    await renderTranscript();
    const video = document.createElement("video");
    act(() => clover.media.emit(video));
    const writes = vi.fn();
    clover.store.subscribe(writes);

    const at = (time: number) =>
      act(() => {
        Object.defineProperty(video, "currentTime", {
          configurable: true,
          value: time,
        });
        video.dispatchEvent(new Event("timeupdate"));
      });
    at(1.5);
    // The cue playing is the one checked, and its row marked.
    const items = screen.getAllByRole("listitem");
    const radios = screen.getAllByRole("radio");
    expect(radios[0]).toBeChecked();
    expect(items[0]).toHaveAttribute("data-selected", "true");
    at(4.5);
    expect(radios[1]).toBeChecked();
    expect(radios[0]).not.toBeChecked();
    expect(items[0]).not.toHaveAttribute("data-selected");
    at(3.5);
    expect(radios.some((radio) => (radio as HTMLInputElement).checked)).toBe(
      false,
    );
    expect(writes).not.toHaveBeenCalled();
  });

  it("seeks the media to a cue when pressed", async () => {
    const cues = await renderTranscript();
    const video = loadedVideo();
    act(() => clover.media.emit(video));
    fireEvent.click(cues[1]);
    expect(video.currentTime).toBe(4);
  });

  /*
   * Its keys are Contents' and the Annotations list's (`ui/radioPick`): an arrow key's
   * move goes to the cue it reaches and starts nothing (WCAG 3.2.2); Space, Enter or a
   * press plays from there.
   */
  it("only goes to the cue an arrow key reaches, and plays the one picked", async () => {
    const cues = await renderTranscript();
    const video = loadedVideo();
    const play = vi.fn(() => Promise.resolve());
    Object.defineProperty(video, "play", { value: play });
    Object.defineProperty(video, "currentTime", { value: 0, writable: true });
    act(() => clover.media.emit(video));
    arrowTo(cues[1]);
    expect(cues[1]).toHaveFocus();
    expect(video.currentTime).toBe(4);
    expect(play).not.toHaveBeenCalled();
    fireEvent.keyDown(cues[1], { key: " " });
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(cues[0], { key: "Enter" });
    expect(video.currentTime).toBeLessThan(4);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("goes to the cue's time when nothing is playing yet", async () => {
    const cues = await renderTranscript();
    fireEvent.click(cues[1]);
    expect(clover.store.get().target).toMatchObject({
      canvasId: captionsJson.items[0].id,
      time: 4,
    });
  });

  /*
   * A recording still loading (opened from its still by the first key) takes no time yet:
   * one set on it is lost to the time it opens at. So each cue reached meanwhile is asked
   * of the Root, which opens the recording at the last. One picked is asked to play in
   * the press as well: a browser may refuse a play that comes later, by itself (Safari).
   */
  it("asks the Root for a cue's time while its recording is still loading, and the recording to play within the press", async () => {
    const cues = await renderTranscript();
    const video = document.createElement("video");
    const play = vi.fn(() => Promise.resolve());
    Object.defineProperty(video, "play", { value: play });
    act(() => clover.media.emit(video));
    expect(video.readyState).toBe(0);
    arrowTo(cues[1]);
    expect(video.currentTime).toBe(0);
    expect(clover.store.get().target).toEqual({
      canvasId: captionsJson.items[0].id,
      time: 4,
    });
    expect(play).not.toHaveBeenCalled();
    // Picked: the Root plays from there once it can, and the recording is asked now.
    fireEvent.keyDown(cues[0], { key: "Enter" });
    expect(clover.store.get().target).toMatchObject({
      time: 1,
      autoplay: true,
    });
    expect(play).toHaveBeenCalledTimes(1);
  });

  // As a seek begins the time is the one sought: marked then, not as its frames arrive.
  it("marks the cue a seek is going to as the seek begins", async () => {
    await renderTranscript();
    const video = loadedVideo();
    act(() => clover.media.emit(video));
    act(() => {
      Object.defineProperty(video, "currentTime", {
        configurable: true,
        value: 4.5,
      });
      video.dispatchEvent(new Event("seeking"));
    });
    expect(screen.getAllByRole("radio")[1]).toBeChecked();
  });

  it("offers its caption files by their language codes, each named by its label in that label's language", async () => {
    render(
      <Clover.Root iiifContent={oneLanguage} request={{ fetch }}>
        <Clover.Transcript />
      </Clover.Root>,
    );
    const english = await screen.findByRole("radio", {
      name: "EN Captions in WebVTT format",
    });
    const italian = screen.getByRole("radio", {
      name: "IT Sottotitoli in formato WebVTT",
    });
    expect(english).toBeChecked();
    expect(screen.getByRole("group", { name: "Captions" })).toContainElement(
      italian,
    );
    // The label, hidden behind its code, carries its language; its popover shows it.
    const label = italian.parentElement!;
    expect(label.querySelector('span[lang="it"]')).toHaveTextContent(
      "Sottotitoli in formato WebVTT",
    );
    expect(label.querySelector(".clover-tip")).toHaveTextContent(
      "Sottotitoli in formato WebVTT",
    );
    // Not in an accordion: the row is the transcript's own, over its cues.
    expect(
      italian.closest(".clover-transcript")?.querySelector("ol"),
    ).toBeInTheDocument();
    fireEvent.click(italian);
    await waitFor(() =>
      expect(document.querySelector(".clover-transcript-cues")).toHaveAttribute(
        "lang",
        "it",
      ),
    );
  });

  // Leaning to the visitor's language, as IIIF text does (Mat, 2026-11-05).
  it("starts on the caption file in the visitor's language, where the Root names none", async () => {
    const visitor = vi
      .spyOn(navigator, "languages", "get")
      .mockReturnValue(["it-IT"]);
    onTestFinished(() => visitor.mockRestore());
    render(
      <Clover.Root iiifContent={oneLanguage} request={{ fetch }}>
        <Clover.Transcript />
      </Clover.Root>,
    );
    const italian = await screen.findByRole("radio", {
      name: "IT Sottotitoli in formato WebVTT",
    });
    await waitFor(() => expect(italian).toBeChecked());
  });

  it("sits beside its heading in the information panel's accordion", async () => {
    render(
      <Clover.Root iiifContent={oneLanguage} request={{ fetch }}>
        <Clover.Panel layout="accordion" />
      </Clover.Root>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Transcript" }));
    const languages = await screen.findByRole("group", { name: "Captions" });
    const heading = screen
      .getByRole("button", { name: "Transcript" })
      .closest(".clover-sections-heading")!;
    // Right after the heading, before its region: read, and reached, in that order.
    expect(languages.parentElement).toHaveClass("clover-sections-actions");
    expect(heading.nextElementSibling).toBe(languages.parentElement);
    expect(
      screen.getByRole("region", { name: "Transcript" }),
    ).not.toContainElement(languages);
  });

  it("follows the caption file chosen in the Canvas's menu, and leads it; Off leaves it as it is", async () => {
    render(
      <Clover.Root iiifContent={oneLanguage} request={{ fetch }}>
        <Spy />
        <Clover.Transcript />
      </Clover.Root>,
    );
    const italian = await screen.findByRole("radio", { name: /^IT / });
    const [, it] = (languagesJson as any).items[0].annotations[0].items[0].body
      .items;
    act(() => clover.captions.emit(it.id));
    expect(italian).toBeChecked();
    act(() => clover.captions.emit(null));
    expect(italian).toBeChecked();

    // Chosen here, it is the Root's choice too, for the Canvas to show.
    const [en] = (languagesJson as any).items[0].annotations[0].items[0].body
      .items;
    fireEvent.click(screen.getByRole("radio", { name: /^EN / }));
    expect(clover.captions.get()).toBe(en.id);
    // Its cues, read from the English file.
    await screen.findAllByRole("radio", { name: /Good manners|at lunch/ });
  });

  // Mat, 2026-10-28: "there should be one language toggle. always let root win".
  it("offers no languages of its own where About draws the Root's, and reads in the Root's", async () => {
    const files = (languagesJson as any).items[0].annotations[0].items[0].body
      .items;
    const { container } = render(
      <Clover.Root
        iiifContent={languagesJson}
        language="it"
        request={{ fetch }}
      >
        <Spy />
        <Clover.About />
        <Clover.Transcript />
      </Clover.Root>,
    );
    // The Italian file, the Canvas's captions too.
    await waitFor(() => expect(clover.captions.get()).toBe(files[1].id));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(files[1].id, expect.anything()),
    );
    // About's toggle is the one choice: the Transcript offers none of its own.
    expect(
      await screen.findByRole("group", { name: "Language" }),
    ).toBeInTheDocument();
    const transcript =
      container.querySelector<HTMLElement>(".clover-transcript")!;
    // Its cues are radios; its files' languages, a group of their own, are not offered.
    expect(within(transcript).queryByRole("group")).toBeNull();
    expect(transcript.querySelector(".clover-transcript-languages")).toBeNull();
  });

  it("shows a transcript as plain text in its paragraphs, read as the file is encoded (Cookbook 0017)", async () => {
    // The published file: CRLF line endings, a blank line, and Windows-1252's apostrophe.
    const bytes = new Uint8Array([
      ...new TextEncoder().encode(
        "[DISCLAIMER: machine-generated transcript]\r\n\r\nThe ball falls within the opponent",
      ),
      0x92,
      ...new TextEncoder().encode("s court."),
    ]);
    const text = vi.fn(async () => new Response(bytes));
    render(
      <Clover.Root iiifContent={renderingJson} request={{ fetch: text }}>
        <Clover.Transcript />
      </Clover.Root>,
    );
    await waitFor(() =>
      expect(
        document.querySelectorAll(".clover-transcript-body > p"),
      ).toHaveLength(2),
    );
    const [disclaimer, words] = document.querySelectorAll(
      ".clover-transcript-body > p",
    );
    expect(disclaimer).toHaveTextContent(
      "[DISCLAIMER: machine-generated transcript]",
    );
    expect(words).toHaveTextContent(
      "The ball falls within the opponent’s court.",
    );
    // Untimed: nothing to press, and no choice where there is one file.
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("says a transcript it could not read, never an empty box", async () => {
    // As a browser fails a file served without CORS (Figgy's page text, 2026-11-06).
    const refused = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    render(
      <Clover.Root iiifContent={pagesJson} request={{ fetch: refused }}>
        <Clover.Transcript />
      </Clover.Root>,
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Error loading resource.");
    expect(alert).toHaveTextContent("Failed to fetch");
    expect(document.querySelector(".clover-transcript-body")).toBeNull();
  });

  it("reads a WebVTT file that provides a transcript alone, never as the captions (Presentation 4)", async () => {
    // Cookbook 0219, its file a transcript: what is said, without the sounds captions give.
    const provided = (provides: string[]) => {
      const manifest = structuredClone(captionsJson) as any;
      manifest.items[0].annotations[0].items[0].provides = provides;
      return manifest;
    };
    const { unmount } = render(
      <Clover.Root
        iiifContent={provided(["transcript"])}
        language="en"
        request={{ fetch }}
      >
        <Spy />
        <Clover.Transcript />
      </Clover.Root>,
    );
    expect(
      await screen.findAllByRole("radio", { name: /Good manners|at lunch/ }),
    ).toHaveLength(2);
    // Not a caption track: the Root's language does not choose it for the captions.
    expect(clover.captions.get()).toBeNull();
    unmount();

    render(
      <Clover.Root
        iiifContent={provided(["closedCaptions"])}
        language="en"
        request={{ fetch }}
      >
        <Spy />
        <Clover.Transcript />
      </Clover.Root>,
    );
    await screen.findAllByRole("radio", { name: /Good manners|at lunch/ });
    await waitFor(() =>
      expect(clover.captions.get()).toBe(
        captionsJson.items[0].annotations[0].items[0].body.id,
      ),
    );
  });

  it("offers a plain-text transcript after the captions, as TXT; choosing it leaves the captions as they are", async () => {
    // The docs' `transcripts` mock: English captions, and the film's transcript.
    const files = vi.fn(
      async (url: string) =>
        new Response(
          String(url).endsWith(".txt")
            ? "Just before lunch.\n\nIt was fun."
            : VTT,
        ),
    );
    render(
      <Clover.Root iiifContent={bothJson} request={{ fetch: files }}>
        <Spy />
        <Clover.Transcript />
      </Clover.Root>,
    );
    const english = await screen.findByRole("radio", {
      name: "EN Captions in WebVTT format",
    });
    const text = screen.getByRole("radio", {
      name: "TXT Transcript in plain text format",
    });
    // The row picks among transcripts of both kinds, so it is named for them.
    expect(screen.getByRole("group", { name: "Transcript" })).toContainElement(
      text,
    );
    expect(english).toBeChecked();
    act(() => clover.captions.emit(null));
    fireEvent.click(text);
    await waitFor(() =>
      expect(
        document.querySelectorAll(".clover-transcript-body > p"),
      ).toHaveLength(2),
    );
    expect(document.querySelector(".clover-transcript-body")).toHaveAttribute(
      "lang",
      "en",
    );
    // Plain text is not a caption file: the captions' choice is untouched.
    expect(clover.captions.get()).toBeNull();
  });

  it("shows an image's transcript, the page in view's, in its language", async () => {
    // The docs' `page-transcript` mock: a newspaper's two pages, each with its OCR as text.
    const pages = vi.fn(
      async (url: string) =>
        new Response(
          String(url).endsWith("p1.txt")
            ? "I. 54. Jahrgang\n\nNr. 29"
            : "Zweite Seite",
        ),
    );
    render(
      <Clover.Root iiifContent={pagesJson} request={{ fetch: pages }}>
        <Spy />
        <Clover.Transcript />
      </Clover.Root>,
    );
    await waitFor(() =>
      expect(
        document.querySelectorAll(".clover-transcript-body > p"),
      ).toHaveLength(2),
    );
    const body = () => document.querySelector(".clover-transcript-body");
    expect(body()).toHaveAttribute("lang", "de");
    expect(body()).toHaveTextContent("I. 54. Jahrgang");
    // The next page in view: its own text.
    act(() => clover.next());
    await waitFor(() => expect(body()).toHaveTextContent("Zweite Seite"));
  });

  it("joins the information panel when the view has a plain-text transcript", async () => {
    render(
      <Clover.Root
        iiifContent={renderingJson}
        request={{ fetch: vi.fn(async () => new Response("The words.")) }}
      >
        <Clover.Panel />
      </Clover.Root>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Transcript" }));
    await waitFor(() =>
      expect(
        screen.getByRole("tabpanel", { name: "Transcript" }),
      ).toHaveTextContent("The words."),
    );
  });

  it("leaves the Panel alone while closed, and opens again at the current cue", async () => {
    render(
      <div data-testid="box" style={{ overflowY: "auto" }}>
        <Clover.Root iiifContent={captionsJson} request={{ fetch }}>
          <Spy />
          <Clover.Panel layout="accordion" />
        </Clover.Root>
      </div>,
    );
    const box = screen.getByTestId("box");
    box.scrollBy = vi.fn();
    vi.spyOn(box, "getBoundingClientRect").mockReturnValue({
      top: 0,
      bottom: 100,
    } as DOMRect);
    // Holding more than it shows, as a box that scrolls does (jsdom measures nothing).
    Object.defineProperty(box, "scrollHeight", { value: 1000 });
    Object.defineProperty(box, "clientHeight", { value: 100 });
    fireEvent.click(await screen.findByRole("button", { name: "Transcript" }));
    // The cue's label is what is brought into view: its radio is out of sight within it.
    const cue = (
      await screen.findByRole("radio", { name: /at lunch/ })
    ).closest("label")!;
    vi.spyOn(cue, "getBoundingClientRect").mockReturnValue({
      top: 300,
      bottom: 320,
    } as DOMRect);
    const video = document.createElement("video");
    Object.defineProperty(video, "paused", { value: false });
    act(() => clover.media.emit(video));
    fireEvent.click(screen.getByRole("button", { name: "About" }));
    vi.mocked(box.scrollBy).mockClear();

    // Closed, the cue it follows changes and nothing scrolls.
    act(() => {
      Object.defineProperty(video, "currentTime", {
        configurable: true,
        value: 4.5,
      });
      video.dispatchEvent(new Event("timeupdate"));
    });
    expect(cue.parentElement).toHaveAttribute("data-selected", "true");
    expect(box.scrollBy).not.toHaveBeenCalled();

    // Opened again, it is at that cue at once.
    fireEvent.click(screen.getByRole("button", { name: "Transcript" }));
    expect(box.scrollBy).toHaveBeenCalledWith({ top: 300, behavior: "auto" });
  });

  it("joins the information panel when the view has captions", async () => {
    render(
      <Clover.Root iiifContent={captionsJson} request={{ fetch }}>
        <Clover.Panel />
      </Clover.Root>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Transcript" }));
    await waitFor(() =>
      expect(
        screen.getByRole("tabpanel", { name: "Transcript" }),
      ).toHaveTextContent("Good manners"),
    );
  });
});

describe("Finding in a transcript", () => {
  // Three cues with "lunch", one without, and enough after them to draw in chunks.
  const LONG = `WEBVTT

${Array.from({ length: 100 }, (_, n) => {
  const start = String(n).padStart(2, "0");
  const words =
    n === 1 || n === 50 || n === 90 ? `Lunch ${n}, at lunch` : `Line ${n}`;
  return `00:${start}:00.000 --> 00:${start}:30.000\n${words}`;
}).join("\n\n")}
`;

  beforeEach(() => {
    fetch = vi.fn(async () => new Response(LONG));
  });

  async function renderFind() {
    render(
      <Clover.Root iiifContent={captionsJson} request={{ fetch }}>
        <Spy />
        <Clover.Transcript />
      </Clover.Root>,
    );
    await screen.findByRole("radio", { name: /Line 0/ });
    return screen.getByRole("searchbox", { name: "Search" });
  }

  it("marks the cues with the words, the first current, and nothing moves", async () => {
    const field = await renderFind();
    const video = document.createElement("video");
    act(() => clover.media.emit(video));
    fireEvent.change(field, { target: { value: "LUNCH" } });
    await screen.findByText("Result 1 of 3");
    expect(screen.getByText("3 results")).toBeInTheDocument();
    // Each place the words are, marked; case aside.
    expect(
      screen
        .getByRole("radio", { name: /Lunch 1, at lunch/ })
        .closest("label")!
        .querySelectorAll("mark"),
    ).toHaveLength(2);
    expect(video.currentTime).toBe(0);
  });

  it("steps through the matches, seeking each, and Enter goes too", async () => {
    const field = await renderFind();
    const video = loadedVideo();
    act(() => clover.media.emit(video));
    fireEvent.change(field, { target: { value: "lunch" } });
    await screen.findByText("Result 1 of 3");

    // Enter goes to the match current, then on.
    fireEvent.submit(field);
    expect(video.currentTime).toBe(60);
    fireEvent.submit(field);
    await screen.findByText("Result 2 of 3");
    expect(video.currentTime).toBe(50 * 60);

    // The third is past the first chunk, and drawn to be gone to.
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Result 3 of 3");
    expect(video.currentTime).toBe(90 * 60);
    expect(
      screen.getByRole("radio", { name: /Lunch 90, at lunch/ }),
    ).toBeInTheDocument();
  });

  it("clears, focus back in the field, and says when nothing is found", async () => {
    const field = await renderFind();
    fireEvent.change(field, { target: { value: "zzzz" } });
    // Said in the status, and shown in the pill.
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((status) => status.textContent === "No results"),
      ).toBe(true),
    );
    expect(
      within(screen.getByRole("search")).getByText("No results"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(field).toHaveValue("");
    expect(document.activeElement).toBe(field);
  });
});

describe("A long transcript", () => {
  const observers: Array<(entries: { isIntersecting: boolean }[]) => void> = [];
  beforeEach(() => {
    observers.length = 0;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(
          callback: (entries: { isIntersecting: boolean }[]) => void,
        ) {
          observers.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    fetch = vi.fn(
      async () =>
        new Response(
          `WEBVTT\n\n${Array.from(
            { length: 100 },
            (_, n) =>
              `00:${String(n).padStart(2, "0")}:00.000 --> 00:${String(n).padStart(2, "0")}:30.000\nLine ${n}`,
          ).join("\n\n")}\n`,
        ),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("draws its cues a chunk at a time, more as the end nears or focus reaches it", async () => {
    render(
      <Clover.Root iiifContent={captionsJson} request={{ fetch }}>
        <Clover.Transcript />
      </Clover.Root>,
    );
    await screen.findByRole("radio", { name: /Line 0/ });
    const drawn = () =>
      document.querySelectorAll(".clover-transcript-cue").length;
    expect(drawn()).toBe(40);
    // The cues can render before the effect starts observing their end.
    await waitFor(() => expect(observers).not.toHaveLength(0));
    act(() => observers.at(-1)!([{ isIntersecting: true }]));
    await waitFor(() => expect(drawn()).toBe(80));
    fireEvent.focus(screen.getByRole("radio", { name: /Line 77/ }));
    await waitFor(() => expect(drawn()).toBe(100));
  });
});

/** The transcript's headings, one for each page named, as they come. */
const pageNames = () =>
  screen.queryAllByRole("heading").map((heading) => heading.textContent);

/** The words of each page in view, as they come. */
const pageWords = () =>
  [...document.querySelectorAll(".clover-transcript-body")].map(
    (body) => body.textContent,
  );

describe("A book's pages, each with a text of its own", () => {
  /*
   * Four pages, from the docs' `page-transcript` mock's two: `paged`, so the first is
   * alone, a cover, and the second and third are a spread.
   */
  const book = (change: (manifest: any) => void = () => {}) => {
    const manifest = structuredClone(pagesJson) as any;
    manifest.behavior = ["paged"];
    manifest.items = [1, 2, 3, 4].map((page) => {
      const canvas = structuredClone(pagesJson.items[(page + 1) % 2]) as any;
      const at = (id: string) => id.replace(/p\d/, `p${page}`);
      canvas.id = at(canvas.id);
      canvas.label = { none: [`p. ${page}`] };
      canvas.rendering[0].id = at(canvas.rendering[0].id);
      return canvas;
    });
    change(manifest);
    return manifest;
  };
  const texts = () =>
    vi.fn(
      async (url: string) =>
        new Response(`Seite ${/p(\d)\.\w+$/.exec(String(url))?.[1]}`),
    );

  /** Opened at a page of it. */
  const open = (
    manifest: any,
    {
      page = 2,
      fetch = texts(),
      ...props
    }: { page?: number; fetch?: any } & Partial<Clover.TranscriptProps> = {},
  ) => {
    render(
      <Clover.Root
        iiifContent={manifest}
        defaultCanvasId={manifest.items[page - 1].id}
        request={{ fetch }}
      >
        <Spy />
        <Clover.Transcript data-testid="transcript" {...props} />
      </Clover.Root>,
    );
    return fetch;
  };

  it("shows the text of every page in view, each under its Canvas's label", async () => {
    open(book());
    const second = await screen.findByRole("group", { name: "p. 2" });
    const third = await screen.findByRole("group", { name: "p. 3" });
    await waitFor(() => expect(second).toHaveTextContent("Seite 2"));
    await waitFor(() => expect(third).toHaveTextContent("Seite 3"));
    expect(
      screen.getByRole("heading", { level: 3, name: "p. 2" }),
    ).toBeInTheDocument();
    // In the order they are read, each in its file's language (WCAG 1.3.2, 3.1.2).
    expect(pageNames()).toEqual(["p. 2", "p. 3"]);
    expect(pageWords()).toEqual(["Seite 2", "Seite 3"]);
    for (const body of document.querySelectorAll(".clover-transcript-body"))
      expect(body).toHaveAttribute("lang", "de");
  });

  it("keeps the order they are read in where pages turn from right to left", async () => {
    open(book((manifest) => (manifest.viewingDirection = "right-to-left")));
    await waitFor(() => expect(pageWords()).toEqual(["Seite 2", "Seite 3"]));
    expect(pageNames()).toEqual(["p. 2", "p. 3"]);
  });

  it("names no page where one alone in view has a text", async () => {
    // A cover, by itself, in the markup a single page's text has always had.
    open(book(), { page: 1 });
    await waitFor(() => expect(pageWords()).toEqual(["Seite 1"]));
    expect(screen.queryByRole("group")).toBeNull();
    expect(pageNames()).toEqual([]);
    expect(
      document.querySelector(
        ".clover-transcript > .clover-transcript-scroll > .clover-transcript-body",
      ),
    ).not.toBeNull();
  });

  it("names no page where the other of a spread has none", async () => {
    open(book((manifest) => delete manifest.items[1].rendering));
    await waitFor(() => expect(pageWords()).toEqual(["Seite 3"]));
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("is the same element from a cover to a spread and back, and fetches each text once", async () => {
    const fetch = open(book(), { page: 1 });
    await waitFor(() => expect(pageWords()).toEqual(["Seite 1"]));
    const root = screen.getByTestId("transcript");
    act(() => clover.next());
    await waitFor(() => expect(pageWords()).toEqual(["Seite 2", "Seite 3"]));
    act(() => clover.previous());
    await waitFor(() => expect(pageWords()).toEqual(["Seite 1"]));
    act(() => clover.next());
    await waitFor(() => expect(pageWords()).toEqual(["Seite 2", "Seite 3"]));
    expect(screen.getByTestId("transcript")).toBe(root);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("starts a page's words at their first line as pages turn, in what scrolls them", async () => {
    const manifest = book();
    // How far above its box's top the part's is, as someone reads down it.
    let above = 0;
    const scrollBy = vi.fn();
    const at = (shown: boolean) => (
      <Clover.Root
        iiifContent={manifest}
        defaultCanvasId={manifest.items[0].id}
        request={{ fetch: texts() }}
      >
        <Spy />
        <div
          ref={(box) => {
            if (!box) return;
            box.scrollBy = scrollBy;
            Object.defineProperties(box, {
              clientHeight: { configurable: true, value: 100 },
              scrollHeight: { configurable: true, value: 900 },
            });
          }}
          style={{ overflowY: "auto" }}
        >
          <SectionShownContext.Provider value={shown}>
            <Clover.Transcript
              ref={(part) => {
                if (part)
                  part.getBoundingClientRect = () =>
                    ({ top: -above, bottom: 900 - above }) as DOMRect;
              }}
            />
          </SectionShownContext.Provider>
        </div>
      </Clover.Root>
    );
    const { rerender } = render(at(true));
    await waitFor(() => expect(pageWords()).toEqual(["Seite 1"]));
    // Its first line in sight: nothing to move.
    act(() => clover.next());
    await waitFor(() => expect(pageWords()).toEqual(["Seite 2", "Seite 3"]));
    expect(scrollBy).not.toHaveBeenCalled();
    above = 300;
    act(() => clover.next());
    expect(scrollBy.mock.calls).toEqual([[{ top: -300, behavior: "auto" }]]);
    await waitFor(() => expect(pageWords()).toEqual(["Seite 4"]));
    // Turned while its section is closed: as it opens again.
    rerender(at(false));
    act(() => clover.previous());
    await waitFor(() => expect(pageWords()).toEqual(["Seite 2", "Seite 3"]));
    expect(scrollBy).toHaveBeenCalledTimes(1);
    rerender(at(true));
    expect(scrollBy).toHaveBeenCalledTimes(2);
    // And never on the same pages.
    rerender(at(false));
    rerender(at(true));
    expect(scrollBy).toHaveBeenCalledTimes(2);
  });

  it("starts them there in its own box too, where its style scrolls it", async () => {
    open(book(), { style: { maxHeight: 100, overflowY: "auto" } });
    await waitFor(() => expect(pageNames()).toEqual(["p. 2", "p. 3"]));
    const part = screen.getByTestId("transcript");
    part.scrollTop = 40;
    act(() => clover.next());
    expect(part.scrollTop).toBe(0);
    await waitFor(() => expect(pageWords()).toEqual(["Seite 4"]));
  });

  it("gives a page's name the level it is told, and past 6 no heading", async () => {
    const manifest = book();
    open(manifest, { headingLevel: 5 });
    expect(
      await screen.findByRole("heading", { level: 5, name: "p. 3" }),
    ).toBeInTheDocument();
    cleanup();
    open(manifest, { headingLevel: 7 });
    expect(
      await screen.findByRole("group", { name: "p. 3" }),
    ).toBeInTheDocument();
    expect(pageNames()).toEqual([]);
  });

  it("marks a page's name and its words with their own languages, Arabic from right to left", async () => {
    open(
      book((manifest) => {
        manifest.items[1].label = { ar: ["صفحة ٢"] };
        manifest.items[1].rendering[0].language = "ar";
        manifest.items[2].label = { fr: ["Page 3"] };
      }),
    );
    const arabic = await screen.findByRole("heading", { name: "صفحة ٢" });
    expect(arabic).toHaveAttribute("lang", "ar");
    expect(arabic).toHaveAttribute("dir", "rtl");
    const [first, second] = document.querySelectorAll(
      ".clover-transcript-body",
    );
    expect(first).toHaveAttribute("lang", "ar");
    expect(first).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("heading", { name: "Page 3" })).toHaveAttribute(
      "lang",
      "fr",
    );
    expect(second).toHaveAttribute("lang", "de");
    expect(second).not.toHaveAttribute("dir");
  });

  it("says a page's text it could not read under that page's name, and shows the other's", async () => {
    open(book(), {
      fetch: vi.fn(async (url: string) => {
        if (String(url).endsWith("p2.txt")) throw new Error("No such page.");
        return new Response("Seite 3");
      }),
    });
    const second = await screen.findByRole("group", { name: "p. 2" });
    expect(await within(second).findByRole("alert")).toHaveTextContent(
      "Error loading resource.No such page.",
    );
    const third = screen.getByRole("group", { name: "p. 3" });
    await waitFor(() => expect(third).toHaveTextContent("Seite 3"));
    expect(within(third).queryByRole("alert")).toBeNull();
  });

  it("offers a page's own files under its name, each page's choice its own", async () => {
    const second = {
      type: "Text",
      format: "text/plain",
      language: "de",
      label: { en: ["Corrected text"] },
    };
    open(
      book((manifest) => {
        for (const [index, canvas] of manifest.items.entries())
          canvas.rendering.push({
            ...second,
            id: `https://example.org/corrected-p${index + 5}.txt`,
          });
      }),
      { sticky: true },
    );
    await waitFor(() => expect(pageWords()).toEqual(["Seite 2", "Seite 3"]));
    const third = screen.getByRole("group", { name: "p. 3" });
    const files = within(third).getByRole("group", { name: "Transcript" });
    fireEvent.click(
      within(files).getByRole("radio", { name: "Corrected text" }),
    );
    await waitFor(() => expect(pageWords()).toEqual(["Seite 2", "Seite 7"]));
    // Several pages' words are never held: they scroll in what holds them.
    expect(screen.getByTestId("transcript")).not.toHaveAttribute("data-sticky");
  });
});

describe("A page's words from its OCR", () => {
  const ORIGIN = "https://example.org/book";
  type Line = {
    text: string;
    at?: string;
    motivation?: string;
    language?: string;
  };
  /** An annotation page of a Canvas's lines. */
  const linesOf = (canvas: string, name: string, lines: Line[]) => ({
    id: `${canvas}/${name}`,
    type: "AnnotationPage",
    items: lines.map(
      ({ text, at = "#xywh=0,0,90,10", motivation, language }, index) => ({
        id: `${canvas}/${name}/${index}`,
        type: "Annotation",
        motivation: motivation ?? "supplementing",
        textGranularity: "line",
        body: {
          type: "TextualBody",
          value: text,
          format: "text/plain",
          language: language ?? "en",
        },
        target: `${canvas}${at}`,
      }),
    ),
  });
  /**
   * A book, its cover alone and then spreads: each page's annotation pages, given in the
   * Canvas or, `referenced`, by address.
   */
  const book = (
    pages: Array<ReturnType<typeof linesOf>[]>,
    referenced = false,
    canvas: object = {},
  ) => ({
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${ORIGIN}/manifest`,
    type: "Manifest",
    label: { en: ["A book"] },
    behavior: ["paged"],
    items: pages.map((annotations, index) => ({
      id: `${ORIGIN}/${index + 1}`,
      type: "Canvas",
      label: { en: [`Page ${index + 1}`] },
      width: 100,
      height: 140,
      items: [],
      annotations: referenced
        ? annotations.map(({ id, type }) => ({ id, type }))
        : annotations,
      ...canvas,
    })),
  });
  const at = (page: number) => `${ORIGIN}/${page}`;
  const lines = (page: number, ...words: string[]) =>
    linesOf(
      at(page),
      "ocr",
      words.map((text) => ({ text })),
    );

  const open = (
    manifest: any,
    { page = 1, fetch = vi.fn(), children = <Clover.Transcript /> }: any = {},
  ) => {
    render(
      <Clover.Root
        iiifContent={manifest}
        defaultCanvasId={at(page)}
        request={{ fetch }}
      >
        <Spy />
        {children}
      </Clover.Root>,
    );
    return waitFor(() => expect(clover.store.get().manifest).not.toBeNull());
  };

  it("shows them as reading text, a line each, in the language they say", async () => {
    await open(book([[lines(1, "Portfolio of", "Illustrations")]]));
    expect(pageWords()).toEqual(["Portfolio of\nIllustrations"]);
    expect(
      document.querySelector(".clover-transcript-body > p"),
    ).toHaveAttribute("lang", "en");
    // Nothing to press, and one page alone unnamed.
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("marks a line in another language within its paragraph", async () => {
    await open(
      book([
        [
          linesOf(at(1), "ocr", [
            { text: "The caption reads" },
            { text: "سلام", language: "ar" },
          ]),
        ],
      ]),
    );
    const runs = document.querySelectorAll(".clover-transcript-body > p > *");
    expect(runs).toHaveLength(2);
    expect(runs[0]).toHaveAttribute("lang", "en");
    expect(runs[1]).toHaveAttribute("lang", "ar");
    expect(runs[1]).toHaveAttribute("dir", "rtl");
  });

  it("shows both pages of a spread, each under its Canvas's label", async () => {
    await open(book([[], [lines(2, "Left")], [lines(3, "Right")]]), {
      page: 2,
    });
    expect(pageNames()).toEqual(["Page 2", "Page 3"]);
    expect(screen.getByRole("group", { name: "Page 3" })).toHaveTextContent(
      "Right",
    );
    expect(pageWords()).toEqual(["Left", "Right"]);
  });

  it("reads a page's file where it has one, never both", async () => {
    const manifest = book([[], [lines(2, "OCR")], [lines(3, "OCR of 3")]]);
    (manifest.items[1] as any).rendering = [
      {
        id: "https://example.org/2.txt",
        type: "Text",
        format: "text/plain",
        label: { en: ["Transcription"] },
      },
    ];
    await open(manifest, {
      page: 2,
      fetch: vi.fn(async () => new Response("As corrected")),
    });
    await waitFor(() =>
      expect(pageWords()).toEqual(["As corrected", "OCR of 3"]),
    );
  });

  it("shows nothing Annotations lists: a whole page's transcription, OCR given with comments, a recording's", async () => {
    const nothing = async (manifest: any) => {
      await open(manifest, {
        children: (
          <>
            <Clover.Transcript data-testid="transcript" />
            <Clover.Annotations data-testid="annotations" />
          </>
        ),
      });
      // Listed there once, so read once.
      expect(screen.getByTestId("annotations")).toHaveTextContent("Words");
      expect(screen.queryByTestId("transcript")).toBeNull();
      cleanup();
    };
    await nothing(
      book([[linesOf(at(1), "whole", [{ text: "Words", at: "" }])]]),
    );
    await nothing(
      book([
        [
          linesOf(at(1), "mixed", [
            { text: "Words" },
            { text: "A comment", motivation: "commenting" },
          ]),
        ],
      ]),
    );
    await nothing(book([[lines(1, "Words")]], false, { duration: 12 }));
  });

  it("shows nothing where a page's OCR is blank, nor a section for it", async () => {
    const blank = [{ text: " " }, { text: "<p> </p>" }];
    await open(
      book([
        [linesOf(at(1), "ocr", blank)],
        [linesOf(at(2), "ocr", [...blank, { text: "Words" }])],
      ]),
      {
        children: (
          <>
            <Clover.Transcript data-testid="transcript" />
            <Clover.Panel />
          </>
        ),
      },
    );
    expect(screen.queryByTestId("transcript")).toBeNull();
    expect(screen.queryByRole("tab", { name: "Transcript" })).toBeNull();
    act(() => clover.next());
    expect(screen.getByRole("tab", { name: "Transcript" })).toBeInTheDocument();
    expect(screen.getByTestId("transcript")).toHaveTextContent("Words");
  });

  it("shows what a host adds, as the Manifest's own", async () => {
    await open(book([[]]));
    expect(pageWords()).toEqual([]);
    act(() =>
      clover.store.set({
        addedSets: [
          {
            id: "https://example.org/added",
            source: "added",
            entries: readPage(
              lines(1, "Added words"),
              "https://example.org/added",
              at(1),
            ),
          },
        ],
      }),
    );
    expect(pageWords()).toEqual(["Added words"]);
  });

  describe("in annotation pages loaded as the pages turn", () => {
    // A cover, a spread, a spread whose second page has none, and a last page with none.
    const pages = [
      [lines(1, "Cover")],
      [lines(2, "Two")],
      [lines(3, "Three")],
      [lines(4, "Four")],
      [lines(5)],
      [],
    ];
    /** Its annotation pages, each answered when the test says. */
    const served = () => {
      const waiting = new Map<string, () => void>();
      const fetch = vi.fn(
        (url: string) =>
          new Promise<Response>((resolve) => {
            const page = pages.flat().find((each) => each.id === url);
            waiting.set(String(url), () =>
              resolve(new Response(JSON.stringify(page))),
            );
          }),
      );
      const answer = async (page: number) => {
        await waitFor(() =>
          expect([...waiting.keys()]).toContain(`${at(page)}/ocr`),
        );
        await act(async () => waiting.get(`${at(page)}/ocr`)!());
      };
      return { fetch, answer };
    };

    it("shows each page's as they come, asking for each page once", async () => {
      const { fetch, answer } = served();
      await open(book(pages, true), {
        fetch,
        children: <Clover.Transcript data-testid="transcript" />,
      });
      expect(screen.queryByTestId("transcript")).toBeNull();
      await answer(1);
      await waitFor(() => expect(pageWords()).toEqual(["Cover"]));
      const root = screen.getByTestId("transcript");

      act(() => clover.next());
      // On their way: the part stays, empty, with no name over nothing.
      expect(screen.getByTestId("transcript")).toBe(root);
      expect(root).toBeEmptyDOMElement();
      await answer(3);
      await waitFor(() => expect(pageWords()).toEqual(["Three"]));
      await answer(2);
      await waitFor(() => expect(pageWords()).toEqual(["Two", "Three"]));
      expect(pageNames()).toEqual(["Page 2", "Page 3"]);

      act(() => clover.next());
      await answer(4);
      await answer(5);
      // Page 5's has no words: one page alone, unnamed.
      await waitFor(() => expect(pageWords()).toEqual(["Four"]));
      expect(pageNames()).toEqual([]);

      act(() => clover.previous());
      await waitFor(() => expect(pageWords()).toEqual(["Two", "Three"]));
      expect(screen.getByTestId("transcript")).toBe(root);
      expect(fetch).toHaveBeenCalledTimes(5);
    });

    it("keeps the information panel's section, open, as they turn, and only while there are words", async () => {
      const { fetch, answer } = served();
      await open(book(pages, true), {
        fetch,
        children: <Clover.Panel />,
      });
      expect(screen.queryByRole("tab", { name: "Transcript" })).toBeNull();
      await answer(1);
      fireEvent.click(await screen.findByRole("tab", { name: "Transcript" }));
      await waitFor(() => expect(pageWords()).toEqual(["Cover"]));

      act(() => clover.next());
      const tab = screen.getByRole("tab", { name: "Transcript" });
      expect(tab).toHaveAttribute("aria-selected", "true");
      await answer(2);
      await answer(3);
      await waitFor(() => expect(pageWords()).toEqual(["Two", "Three"]));
      // Under the panel's own heading level: a tab is no heading, so its level is theirs.
      expect(
        screen.getByRole("heading", { level: 3, name: "Page 2" }),
      ).toBeInTheDocument();

      act(() => clover.next());
      await answer(4);
      await answer(5);
      act(() => clover.next());
      // The last page has none: the section goes, and is back where it was with the words.
      await waitFor(() =>
        expect(screen.queryByRole("tab", { name: "Transcript" })).toBeNull(),
      );
      act(() => clover.previous());
      await waitFor(() => expect(pageWords()).toEqual(["Four"]));
      expect(screen.getByRole("tab", { name: "Transcript" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });

    it("keeps a page's text as its annotations come after it, asked for once", async () => {
      const { fetch, answer } = served();
      const manifest = book(pages, true);
      (manifest.items[0] as any).rendering = [
        {
          id: "https://example.org/1.txt",
          type: "Text",
          format: "text/plain",
          label: { en: ["Transcription"] },
        },
      ];
      const asked = vi.fn((url: string) =>
        String(url).endsWith(".txt")
          ? Promise.resolve(new Response("As corrected"))
          : fetch(url),
      );
      await open(manifest, { fetch: asked });
      await waitFor(() => expect(pageWords()).toEqual(["As corrected"]));
      const words = document.querySelector(".clover-transcript-body > p");
      await answer(1);
      await waitFor(() =>
        expect(
          selectRegionText(clover.store.get().manifest, []).size,
        ).toBeGreaterThan(0),
      );
      expect(document.querySelector(".clover-transcript-body > p")).toBe(words);
      expect(pageWords()).toEqual(["As corrected"]);
    });
  });
});
