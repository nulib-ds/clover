import {
  act,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import React from "react";

import tocJson from "../../fixtures/iiif-cookbook/0024-book-4-toc.json";
import articlesJson from "../../fixtures/iiif-cookbook/0025-newspaper-article-index.json";
import operaJson from "../../fixtures/iiif-cookbook/0026-toc-opera.json";
import behaviorsJson from "../../fixtures/iiif-cookbook/0229-behavior-ranges.json";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";
import { loadedVideo } from "../../ui/testing/media";
import { arrowTo } from "../../ui/testing/radios";

beforeEach(() => initCloverI18n({ lng: "en" }));

describe("Contents", () => {
  it("nests the Ranges, marks where the reader is, and goes to an entry", async () => {
    render(
      <Clover.Root iiifContent={tocJson}>
        <Clover.Label of="canvas" data-testid="canvas" />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const lists = nav.querySelectorAll("ol");
    expect(lists.length).toBe(2);
    // Each entry a radio, the one the reader is in checked.
    const first = within(nav).getAllByRole("radio")[0];
    expect(first.closest("label")).toHaveTextContent("Tabiba Tabiban");
    expect(first).toBeChecked();

    // Monday is under Arede'et, closed until opened.
    fireEvent.click(
      within(nav).getByRole("button", { name: /^Sections in Arede'et/ }),
    );
    fireEvent.click(within(nav).getByRole("radio", { name: "Monday" }));
    expect(within(nav).getByRole("radio", { name: "Monday" })).toBeChecked();
    expect(first).not.toBeChecked();
  });

  /*
   * Nested as the Ranges nest (Mat, 2026-12-02: "chapters can be nested, so they would
   * need to respect this"): one radio group, so one tab stop and the arrow keys through
   * every entry in sight; the entries under one a group named for it; and those of a
   * closed entry out of the group, so no key lands on one out of sight.
   */
  it("is one group of radios, the entries under one a group named for it, a closed one's passed over", async () => {
    render(
      <Clover.Root iiifContent={tocJson}>
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const radios = [...nav.querySelectorAll<HTMLInputElement>("input")];
    expect(radios).toHaveLength(4);
    expect(radios.every((radio) => radio.type === "radio")).toBe(true);
    expect(new Set(radios.map((radio) => radio.name)).size).toBe(1);
    // In sight: the two top entries. Monday and Tuesday wait, closed, out of the group.
    expect(within(nav).getAllByRole("radio")).toHaveLength(2);
    const monday = within(nav).getByRole("radio", {
      name: "Monday",
      hidden: true,
    });
    expect(monday).toBeDisabled();
    fireEvent.click(
      within(nav).getByRole("button", { name: /^Sections in Arede'et/ }),
    );
    expect(monday).toBeEnabled();
    expect(within(nav).getAllByRole("radio")).toHaveLength(4);
    expect(
      within(nav).getByRole("group", { name: /^Arede'et/ }),
    ).toContainElement(monday);
  });

  it("goes to the entry an arrow key reaches, and to the one picked", async () => {
    render(
      <Clover.Root iiifContent={tocJson}>
        <Clover.Label of="canvas" data-testid="canvas" />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const before = screen.getByTestId("canvas").textContent;
    const second = within(nav).getByRole("radio", { name: /^Arede'et/ });
    arrowTo(second);
    // Its first Canvas, Monday's, the deepest entry there: checked in its place.
    expect(screen.getByTestId("canvas").textContent).not.toBe(before);
    expect(within(nav).getByRole("radio", { name: "Monday" })).toBeChecked();
    const first = within(nav).getAllByRole("radio")[0];
    fireEvent.keyDown(first, { key: "Enter" });
    expect(first).toBeChecked();
    expect(screen.getByTestId("canvas")).toHaveTextContent(before!);
  });

  /*
   * The current entry in an entry the reader has closed: out of sight, its radio disabled,
   * and no longer the one checked. Tab passes over a group whose checked radio can take
   * no focus (WebKit), which would put the whole list out of the keyboard's reach (WCAG
   * 2.1.1). The closed entry that holds it, in sight, is the one checked meanwhile, so the
   * list is one stop still, on where the view is.
   */
  it("checks the closed entry that holds the current one, never a radio out of sight", async () => {
    render(
      <Clover.Root iiifContent={tocJson}>
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const holder = within(nav).getByRole("radio", { name: /^Arede'et/ });
    arrowTo(holder);
    const monday = within(nav).getByRole("radio", { name: "Monday" });
    expect(monday).toBeChecked();
    expect(holder).not.toBeChecked();
    const toggle = within(nav).getByRole("button", {
      name: /^Sections in Arede'et/,
    });
    fireEvent.click(toggle);
    expect(monday).toBeDisabled();
    expect(monday).not.toBeChecked();
    expect(holder).toBeChecked();
    expect(nav.querySelectorAll("input:checked")).toHaveLength(1);
    // Its own row keeps its mark for when it shows again; the holder's says the trail.
    expect(monday.closest("label")).toHaveAttribute("data-selected", "true");
    expect(holder.closest("label")).toHaveAttribute("data-trail", "true");
    // Open again: the current entry is the one checked.
    fireEvent.click(toggle);
    expect(monday).toBeChecked();
    expect(holder).not.toBeChecked();
  });

  it("opens and closes an entry's entries, the current one's open from the root", async () => {
    render(
      <Clover.Root iiifContent={tocJson}>
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    // A disclosure, named for its entry, each part in its own language.
    const toggle = within(nav).getByRole("button", {
      name: /^Sections in Arede'et/,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const list = document.getElementById(
      toggle.getAttribute("aria-controls")!,
    )!;
    expect(list).not.toBeVisible();
    expect(within(nav).queryByRole("radio", { name: "Monday" })).toBeNull();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(list).toBeVisible();
    fireEvent.click(toggle);
    expect(list).not.toBeVisible();

    // Going to Tuesday from elsewhere (Items, the arrows) opens the way to it.
    fireEvent.click(toggle);
    fireEvent.click(within(nav).getByRole("radio", { name: "Tuesday" }));
    fireEvent.click(toggle);
    expect(list).not.toBeVisible();
    fireEvent.click(
      within(nav).getByRole("radio", { name: /^Tabiba Tabiban/ }),
    );
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("starts with the way to the current entry open, marked to the root", async () => {
    let clover: any;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={tocJson}>
        <Spy />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const toggle = within(nav).getByRole("button", {
      name: /^Sections in Arede'et/,
    });
    const tuesday = tocJson.structures[0].items[1].items[1] as any;
    act(() => clover.goTo(tuesday.items[0].id));
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(nav).getByRole("radio", { name: "Tuesday" })).toBeChecked();
    expect(
      within(nav)
        .getByRole("radio", { name: /^Arede'et/ })
        .closest("label"),
    ).toHaveAttribute("data-trail", "true");
  });

  it("keeps a branch the reader closed while the current entry moves within it", async () => {
    let clover: any;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={tocJson}>
        <Spy />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const toggle = within(nav).getByRole("button", {
      name: /^Sections in Arede'et/,
    });
    const [monday, tuesday] = (tocJson.structures[0].items[1] as any).items;
    act(() => clover.goTo(monday.items[0].id));
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(toggle);
    act(() => clover.goTo(tuesday.items[0].id));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  // Cookbook 0025: an article's columns, page 2 then page 5, in its Range's order.
  it("steps through an article's parts in its reading order, each region selected", async () => {
    let clover: any;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={articlesJson}>
        <Spy />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const page = (n: number) => (articlesJson.items[n - 1] as any).id;
    const state = () => clover.store.get();
    // The Root reads the regions its Ranges name as it shows the Manifest.
    await vi.waitFor(() => expect(state().regions).not.toBeNull());
    fireEvent.click(
      within(nav).getByRole("radio", { name: "Tagesneuigkeiten" }),
    );
    expect(state().canvasId).toBe(page(2));
    expect(state().annotationId).toMatch(/#region-1$/);
    const next = within(nav).getByRole("button", { name: "Next" });
    expect(nav.querySelector(".clover-steps-position")).toHaveTextContent(
      "1 / 4",
    );
    fireEvent.click(next);
    expect(state().annotationId).toMatch(/#region-2$/);
    expect(state().canvasId).toBe(page(2));
    fireEvent.click(next);
    expect(state().canvasId).toBe(page(5));
    expect(nav.querySelector(".clover-steps-position")).toHaveTextContent(
      "3 / 4",
    );
    // A region picked on the Canvas is the place too.
    act(() => clover.selectAnnotation(state().annotationId.replace(/3$/, "4")));
    expect(nav.querySelector(".clover-steps-position")).toHaveTextContent(
      "4 / 4",
    );
    // The other article has no step while it is not the current one.
    expect(nav.querySelectorAll(".clover-steps")).toHaveLength(1);
    // Its regions are a set a page may hide, as a search's hits are.
    act(() => clover.setSetVisible(Clover.CONTENTS_SET_ID, false));
    expect(state().hiddenSets).toContain(Clover.CONTENTS_SET_ID);
  });

  it("goes to an article's parts by their regions before the Root has read them", async () => {
    let clover: any;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={articlesJson}>
        <Spy />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const page = (n: number) => (articlesJson.items[n - 1] as any).id;
    // Read, then taken away: as a step taken before they arrive finds them.
    await vi.waitFor(() => expect(clover.store.get().regions).not.toBeNull());
    act(() => clover.store.set({ regions: null }));
    fireEvent.click(
      within(nav).getByRole("radio", { name: "Tagesneuigkeiten" }),
    );
    expect(clover.store.get().canvasId).toBe(page(2));
    expect(clover.store.get().target?.region).toEqual({
      x: 553,
      y: 1157,
      w: 470,
      h: 1103,
    });
  });

  it("marks each entry with the language of its label", async () => {
    render(
      <Clover.Root iiifContent={operaJson}>
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    // On the recording's time, each leads with it, its label carrying the language.
    const first = within(nav)
      .getByRole("radio", { name: /^0:\d\d Atto Primo$/ })
      .closest("label")!;
    expect(first.querySelector(".clover-cue-time")).toBeInTheDocument();
    expect(first.querySelector(".clover-cue-text")).toHaveAttribute(
      "lang",
      "it",
    );
    // An entry in a branch still closed carries its language too.
    expect(
      within(nav)
        .getByRole("radio", { name: /Remainder of Atto Primo$/, hidden: true })
        .closest("label")!
        .querySelector(".clover-cue-text"),
    ).toHaveAttribute("lang", "en");
  });

  /*
   * On a recording's time, as the chapters menu over it has it: an arrow key's move only
   * goes to where the entry starts, the recording paused or playing as it was (WCAG
   * 3.2.2); a pick plays from there.
   */
  it("only goes to an entry on a recording's time with an arrow key, and plays the one picked", async () => {
    let clover: any;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={operaJson}>
        <Spy />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const video = loadedVideo();
    const play = vi.fn(() => Promise.resolve());
    Object.defineProperty(video, "play", { value: play });
    Object.defineProperty(video, "currentTime", { value: 0, writable: true });
    act(() => clover.media.emit(video));
    const second = within(nav).getByRole("radio", { name: /Atto Secondo$/ });
    arrowTo(second);
    expect(video.currentTime).toBe(3971.24);
    expect(play).not.toHaveBeenCalled();
    // Checked as the recording gets there.
    fireEvent(video, new Event("seeked"));
    expect(second).toBeChecked();
    fireEvent.keyDown(second, { key: " " });
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(second, { key: "Enter" });
    expect(play).toHaveBeenCalledTimes(2);
  });

  /*
   * A recording still loading (opened from its still by the first key) takes no time yet:
   * one set on it is lost to the time it opens at. So each entry reached meanwhile is
   * asked of the Root, which opens the recording at the last. One picked is asked to play
   * in the press as well: a browser may refuse a play that comes later, by itself (Safari).
   */
  it("asks the Root for an entry's time while its recording is still loading, and the recording to play within the press", async () => {
    let clover: any;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={operaJson}>
        <Spy />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const video = document.createElement("video");
    const play = vi.fn(() => Promise.resolve());
    Object.defineProperty(video, "play", { value: play });
    act(() => clover.media.emit(video));
    expect(video.readyState).toBe(0);
    const second = within(nav).getByRole("radio", { name: /Atto Secondo$/ });
    arrowTo(second);
    expect(video.currentTime).toBe(0);
    expect(clover.store.get().target).toMatchObject({ time: 3971.24 });
    expect(clover.store.get().target.autoplay).toBeUndefined();
    expect(play).not.toHaveBeenCalled();
    // Picked: the Root plays from there once it can, and the recording is asked now.
    fireEvent.keyDown(second, { key: " " });
    expect(clover.store.get().target).toMatchObject({
      time: 3971.24,
      autoplay: true,
    });
    expect(play).toHaveBeenCalledTimes(1);
  });

  /*
   * One highlight with the seek bar, through the Root: hovering or focusing an entry
   * names its Range there, and the chapter under the pointer there marks its entry.
   */
  it("shares the chapter hovered with the seek bar", async () => {
    let clover: any;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={operaJson}>
        <Spy />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const act1 = within(nav)
      .getByRole("radio", { name: /^\d+:\d\d Atto Primo$/ })
      .closest("label")!;
    fireEvent.mouseEnter(act1);
    const id = clover.chapter.get();
    expect(id).toEqual(expect.stringContaining("http"));
    expect(act1).toHaveAttribute("data-highlighted", "true");
    fireEvent.mouseLeave(act1);
    expect(clover.chapter.get()).toBeNull();
    expect(act1).not.toHaveAttribute("data-highlighted");

    // From the seek bar.
    act(() => clover.chapter.emit(id));
    expect(act1).toHaveAttribute("data-highlighted", "true");
  });

  // Cookbook 0229: the current entry's Range thumbnail under its time and label, unnamed;
  // the other entries none.
  // nulib-ds/clover#441: every chapter with its captured thumbnail at its start.
  it("shows every chapter's captured thumbnail, the current one marked as ever", async () => {
    let clover: any;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={behaviorsJson}>
        <Spy />
        <Clover.Contents />
      </Clover.Root>,
    );
    const nav = await screen.findByRole("navigation", { name: "Contents" });
    const rows = [...nav.querySelectorAll(".clover-chapter")];
    // Each its slot, its room set before its picture arrives, at the row's start.
    for (const row of rows)
      expect(row.firstElementChild).toHaveClass("clover-chapter-picture");
    await waitFor(() =>
      expect(nav.querySelectorAll("img").length).toBe(rows.length),
    );
    // Playing at 6:00, in the second chapter: marked, with no picture of its own size.
    const video = document.createElement("video");
    Object.defineProperty(video, "currentTime", { value: 360 });
    act(() => clover.media.emit(video));
    // Named by its label, then its time, as it is laid out (WCAG 1.3.2).
    const second = within(nav).getByRole("radio", {
      name: /^305s – 610s 5:05$/,
    });
    await waitFor(() => expect(second).toBeChecked());
    const picture = second.closest("label")!.querySelector("img")!;
    expect(picture).toHaveAttribute("alt", "");
    expect(picture).toHaveAttribute("loading", "lazy");
    expect(picture).toHaveAttribute(
      "src",
      "https://fixtures.iiif.io/video/indiana/donizetti-elixir/thumbnails/thumb-nav-02.png",
    );
    expect(nav.querySelectorAll("img").length).toBe(rows.length);
  });

  it("renders nothing without structures", async () => {
    render(
      <Clover.Root iiifContent={{ ...tocJson, structures: undefined }}>
        <Clover.Label as="h1" />
        <Clover.Contents />
      </Clover.Root>,
    );
    await screen.findByRole("heading");
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
