import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";

import audioJson from "../../fixtures/iiif-cookbook/0002-mvm-audio.json";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import rtlJson from "../../fixtures/iiif-cookbook/0010-book-2-viewing-direction-rtl.json";
import ttbJson from "../../fixtures/iiif-cookbook/0010-book-2-viewing-direction-ttb.json";
import romeJson from "../../fixtures/iiif-cookbook/0318-navPlace-navDate-collection.json";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";
import { stubViewport } from "../Canvas/testing/viewport";

const canvasIds = bookJson.items.map((canvas) => canvas.id);

const collection = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: "https://example.org/collection",
  type: "Collection",
  label: { en: ["Shelf"] },
  summary: { en: ["<b>Two</b> books"] },
  homepage: [{ id: "https://example.org/shelf", type: "Text" }],
  items: [
    {
      id: "https://example.org/m1",
      type: "Manifest",
      label: { en: ["First book"] },
      homepage: [{ id: "https://example.org/first", type: "Text" }],
      thumbnail: [{ id: "https://example.org/first.jpg", type: "Image" }],
    },
    {
      id: "https://example.org/m2",
      type: "Manifest",
      label: { en: ["Second book"] },
      thumbnail: [{ id: "https://example.org/second.jpg", type: "Image" }],
    },
  ],
};

beforeEach(() => initCloverI18n({ lng: "en" }));

describe("Items in a Root", () => {
  const renderInRoot = (props: Partial<Clover.ItemsProps> = {}) =>
    render(
      <Clover.Root iiifContent={bookJson}>
        <Clover.Label of="canvas" data-testid="active" />
        <Clover.Items {...props} />
      </Clover.Root>,
    );

  it("draws nothing for a single view, unless singleItem asks", async () => {
    const plain = render(
      <Clover.Root iiifContent={audioJson}>
        <Clover.Items />
      </Clover.Root>,
    );
    await waitFor(() =>
      expect(document.querySelector(".clover-root")).toHaveAttribute(
        "data-status",
        "ready",
      ),
    );
    expect(screen.queryByRole("listbox")).toBeNull();
    plain.unmount();
    render(
      <Clover.Root iiifContent={audioJson}>
        <Clover.Items singleItem />
        {/* The pager, with nothing to step to, still draws nothing. */}
        <Clover.Items singleItem layout="pager" />
      </Clover.Root>,
    );
    const listbox = await screen.findByRole("listbox", { name: "Items" });
    const options = within(listbox).getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(document.querySelector(".clover-pager")).toBeNull();
    // Never an attribute on the list.
    expect(document.querySelector("[singleitem], [singleItem]")).toBeNull();
  });

  it("is a listbox of views, a spread as one option, the current one selected", async () => {
    renderInRoot();
    const listbox = await screen.findByRole("listbox", { name: "Items" });
    const options = within(listbox).getAllByRole("option");
    expect(options).toHaveLength(3);
    // A spread is one item, a card per page, each page's own label under it.
    const labels = within(options[1]).getAllByText(/Frontispiece|Title page/);
    expect(labels.map((label) => label.textContent?.trim())).toEqual([
      "Frontispiece",
      "Title page",
    ]);
    expect(options[1]).toHaveTextContent("Frontispiece Title page");
    // Named by its labels. The figure has no role: Chromium and Firefox would leave a
    // figure's caption out of the option's name.
    expect(options[1]).toHaveAccessibleName("Frontispiece Title page");
    expect(within(options[1]).queryByRole("figure")).toBeNull();
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options.map((option) => option.tabIndex)).toEqual([0, -1, -1]);
  });

  it("selects as focus moves, like a radio group, one tab stop throughout", async () => {
    const onSelect = vi.fn();
    renderInRoot({ onSelect });
    const options = await screen.findAllByRole("option");
    act(() => options[0].focus());
    fireEvent.keyDown(options[0], { key: "ArrowRight" });
    expect(options[1]).toHaveFocus();
    // The option in focus is the one shown.
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("active")).toHaveTextContent("Frontispiece");
    fireEvent.keyDown(options[1], { key: "End" });
    expect(options[2]).toHaveFocus();
    expect(options[2]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("active")).toHaveTextContent(
      bookJson.items[3].label.en[0],
    );
    expect(options.map((option) => option.tabIndex)).toEqual([-1, -1, 0]);
    // Moving is selecting; choosing, which a host may act on, is still Enter or a click.
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.keyDown(options[2], { key: "Enter" });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("selects where a held arrow stops, not each option it passes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderInRoot();
      const options = await screen.findAllByRole("option");
      act(() => options[0].focus());
      fireEvent.keyDown(options[0], { key: "ArrowRight", repeat: true });
      expect(options[1]).toHaveFocus();
      expect(screen.getByTestId("active")).toHaveTextContent("Blank page");
      act(() => vi.advanceTimersByTime(200));
      expect(options[1]).toHaveAttribute("aria-selected", "true");
    } finally {
      vi.useRealTimers();
    }
  });

  it("has Previous and Next for arrows, stepping the selection", async () => {
    renderInRoot();
    const options = await screen.findAllByRole("option");
    const previous = screen.getByRole("button", { name: "Previous" });
    const next = screen.getByRole("button", { name: "Next" });
    // At an end, `aria-disabled` and out of the tab order, as a disabled button is.
    expect(previous).toHaveAttribute("aria-disabled", "true");
    expect(previous).toHaveAttribute("tabindex", "-1");
    next.focus();
    fireEvent.click(next);
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("active")).toHaveTextContent("Frontispiece");
    expect(previous).not.toHaveAttribute("aria-disabled");
    fireEvent.click(next);
    // The press that reaches the end leaves focus where it was (WCAG 2.4.3)…
    expect(next).toBeEnabled();
    expect(next).toHaveAttribute("aria-disabled", "true");
    expect(next).toHaveFocus();
    // …and another does nothing.
    fireEvent.click(next);
    expect(options[2]).toHaveAttribute("aria-selected", "true");
    expect(next).toHaveFocus();
    fireEvent.click(previous);
    expect(options[1]).toHaveAttribute("aria-selected", "true");
  });

  it("draws the page's own arrows from controlButtons", async () => {
    const arrow = (className: string) =>
      function Arrow({ buttonProps, tip }: Clover.ControlButtonProps) {
        return (
          <button {...buttonProps} className={className}>
            <span>arrow</span>
            {tip}
          </button>
        );
      };
    renderInRoot({
      controlButtons: {
        itemsPrev: arrow("clover-items-scroll-prev"),
        itemsNext: arrow("clover-items-scroll-next"),
      },
    });
    const options = await screen.findAllByRole("option");
    const previous = screen.getByRole("button", { name: "Previous" });
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).toHaveTextContent("arrow");
    expect(previous).toHaveAttribute("aria-disabled", "true");
    expect(previous).toHaveAttribute("tabindex", "-1");
    fireEvent.click(next);
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(previous).not.toHaveAttribute("aria-disabled");
    expect(previous).not.toHaveAttribute("tabindex");
  });

  it("hands onSelect the key's own event, which it may prevent", async () => {
    const seen: Array<{ key?: string; target: unknown; prevented: boolean }> =
      [];
    const onSelect = vi.fn(
      (_item: Clover.ItemModel, event: React.SyntheticEvent) => {
        seen.push({
          key: (event as React.KeyboardEvent).key,
          target: event.currentTarget,
          // Untouched, as a click arrives: a host's `if (event.defaultPrevented)` guard
          // treats a key as it does a press.
          prevented: event.defaultPrevented,
        });
        // A real event: a host may stop it, as it would a click.
        event.preventDefault();
        event.stopPropagation();
      },
    );
    renderInRoot({ onSelect });
    const options = await screen.findAllByRole("option");
    // Focus moved without an arrow, so nothing is selected until Enter.
    act(() => options[2].focus());
    fireEvent.keyDown(options[2], { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: canvasIds[3] }),
      expect.objectContaining({ type: "keydown" }),
    );
    expect(seen).toEqual([
      { key: "Enter", target: options[2], prevented: false },
    ]);
    expect(options[2]).toHaveAttribute("aria-selected", "true");
    // Space too, and Clover still keeps it from scrolling the page.
    onSelect.mockImplementation(() => {});
    act(() => options[1].focus());
    const space = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      options[1].dispatchEvent(space);
    });
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: canvasIds[1] }),
      expect.objectContaining({ type: "keydown", key: " " }),
    );
    expect(space.defaultPrevented).toBe(true);
    expect(options[1]).toHaveAttribute("aria-selected", "true");
  });

  it("selects on click, and follows a selection made elsewhere", async () => {
    const onSelect = vi.fn();
    render(
      <Clover.Root iiifContent={bookJson}>
        <Clover.Items onSelect={onSelect} />
        <Clover.Next />
      </Clover.Root>,
    );
    const options = await screen.findAllByRole("option");
    fireEvent.click(options[1]);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: canvasIds[1] }),
      expect.anything(),
    );
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    // The Pager's Next, beside the strip's own.
    fireEvent.click(document.querySelector("button.clover-pager-next")!);
    expect(options[2]).toHaveAttribute("aria-selected", "true");
    expect(options[2].tabIndex).toBe(0);
  });

  it("brings its selection into view in a box that scrolls it, but in one a story is read in", async () => {
    const place = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        const [top, bottom] = this.matches("section") ? [0, 100] : [1000, 1100];
        return { top, bottom } as DOMRect;
      });
    for (const story of [false, true]) {
      const scrollBy = vi.fn();
      const { unmount } = render(
        <Clover.Root iiifContent={bookJson}>
          <section
            data-testid="scrolls"
            style={{ overflowY: "auto" }}
            ref={(box) => {
              if (!box) return;
              for (const [name, value] of [
                ["scrollHeight", 2000],
                ["clientHeight", 100],
                ["scrollBy", scrollBy],
              ] as const)
                Object.defineProperty(box, name, { configurable: true, value });
            }}
          >
            {story && <Clover.Passage>Some of the story.</Clover.Passage>}
            <Clover.Items layout="grid" />
          </section>
        </Clover.Root>,
      );
      await screen.findByRole("listbox", { name: "Items" });
      if (story) expect(scrollBy).not.toHaveBeenCalled();
      else expect(scrollBy).toHaveBeenCalled();
      unmount();
    }
    place.mockRestore();
  });

  it("names a view with no label by its place", async () => {
    const [first, ...rest] = bookJson.items;
    const unlabeled = {
      ...bookJson,
      id: `${bookJson.id}/unlabeled`,
      items: [
        { ...first, id: `${first.id}/unlabeled`, label: undefined },
        ...rest,
      ],
    };
    render(
      <Clover.Root iiifContent={unlabeled}>
        <Clover.Items />
      </Clover.Root>,
    );
    const options = await screen.findAllByRole("option");
    expect(options[0]).toHaveAccessibleName("Item 1 of 3");
    // A labeled view keeps its own name.
    expect(options[1]).not.toHaveAttribute("aria-label");
  });

  it("reads right to left: the left arrow goes forward", async () => {
    render(
      <Clover.Root iiifContent={rtlJson}>
        <Clover.Items />
      </Clover.Root>,
    );
    const options = await screen.findAllByRole("option");
    act(() => options[0].focus());
    fireEvent.keyDown(options[0], { key: "ArrowLeft" });
    expect(options[1]).toHaveFocus();
  });

  it("hides its labels from sight with labels={false}, each still its item's name", async () => {
    renderInRoot({ labels: false });
    const options = await screen.findAllByRole("option");
    // The pictures alone: each caption is out of sight, inline, so it holds without the
    // stylesheet, and still names its option (WCAG 4.1.2).
    const caption = options[1].querySelector("figcaption") as HTMLElement;
    expect(caption.style.position).toBe("absolute");
    expect(caption.style.width).toBe("1px");
    expect(caption.style.overflow).toBe("hidden");
    expect(options[1]).toHaveAccessibleName("Frontispiece Title page");
  });

  it("shows its labels by default", async () => {
    renderInRoot();
    const options = await screen.findAllByRole("option");
    expect(options[1].querySelector("figcaption")).not.toHaveAttribute("style");
  });

  // WCAG 2.4.7: Firefox makes a stop of a box that scrolls and has no `tabindex`.
  it("keeps the box its slider scrolls in out of the Tab order", async () => {
    const { container, unmount } = renderInRoot({ layout: "slider" });
    await screen.findAllByRole("option");
    const viewport = () => container.querySelector(".clover-items-viewport");
    expect(viewport()).toHaveAttribute("tabindex", "-1");
    unmount();
    // A grid scrolls nothing itself: a page's own box around it does.
    const grid = renderInRoot({ layout: "grid" });
    await screen.findAllByRole("option");
    expect(
      grid.container.querySelector(".clover-items-viewport"),
    ).not.toHaveAttribute("tabindex");
  });

  it("runs a slider down a column with orientation vertical, its arrows Up and Down", async () => {
    const { container } = renderInRoot({ orientation: "vertical" });
    const options = await screen.findAllByRole("option");
    expect(container.querySelector(".clover-items")).toHaveAttribute(
      "data-orientation",
      "vertical",
    );
    expect(screen.getByRole("listbox")).toHaveAttribute(
      "aria-orientation",
      "vertical",
    );
    act(() => options[0].focus());
    fireEvent.keyDown(options[0], { key: "ArrowDown" });
    expect(options[1]).toHaveFocus();
    expect(options[1]).toHaveAttribute("aria-selected", "true");
  });

  // The Cookbook has no book read bottom to top: 0010's top-to-bottom diary, turned.
  it("runs a bottom-to-top Manifest's column up from its foot, Up stepping forward", async () => {
    const upward = {
      ...ttbJson,
      id: `${ttbJson.id}#bottom-to-top`,
      viewingDirection: "bottom-to-top",
    };
    const { container } = render(
      <Clover.Root iiifContent={upward}>
        <Clover.Items orientation="vertical" />
      </Clover.Root>,
    );
    const options = await screen.findAllByRole("option");
    expect(container.querySelector(".clover-items")).toHaveAttribute(
      "data-upward",
    );
    expect(screen.getByRole("listbox")).toHaveStyle({
      flexDirection: "column-reverse",
    });
    act(() => options[0].focus());
    fireEvent.keyDown(options[0], { key: "ArrowUp" });
    expect(options[1]).toHaveFocus();
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(options[1], { key: "ArrowDown" });
    expect(options[0]).toHaveFocus();
  });

  it("runs a top-to-bottom Manifest's column down, as any column", async () => {
    const { container } = render(
      <Clover.Root iiifContent={ttbJson}>
        <Clover.Items orientation="vertical" />
      </Clover.Root>,
    );
    await screen.findAllByRole("option");
    expect(container.querySelector(".clover-items")).not.toHaveAttribute(
      "data-upward",
    );
    expect(screen.getByRole("listbox")).toHaveStyle({
      flexDirection: "column",
    });
  });

  it("takes orientation for a slider only", async () => {
    const { container } = renderInRoot({
      layout: "grid",
      orientation: "vertical",
    });
    await screen.findAllByRole("option");
    expect(container.querySelector(".clover-items")).not.toHaveAttribute(
      "data-orientation",
    );
  });

  it("fits so many items to a horizontal slider's view with perView", async () => {
    const { container } = renderInRoot({
      perView: 3,
      style: { color: "red" },
    });
    await screen.findAllByRole("option");
    const items = container.querySelector(".clover-items") as HTMLElement;
    expect(items).toHaveAttribute("data-per-view", "3");
    expect(items.style.getPropertyValue("--clover-items-per-view")).toBe("3");
    // The host's own style stays.
    expect(items.style.color).toBe("red");
  });

  it("takes perView for a horizontal slider only", async () => {
    for (const props of [
      { layout: "grid", perView: 3 },
      { orientation: "vertical", perView: 3 },
      { perView: 0 },
      { perView: 0.5 },
    ] as Partial<Clover.ItemsProps>[]) {
      const { container, unmount } = renderInRoot(props);
      await screen.findAllByRole("option");
      const items = container.querySelector(".clover-items") as HTMLElement;
      expect(items).not.toHaveAttribute("data-per-view");
      expect(items.style.getPropertyValue("--clover-items-per-view")).toBe("");
      unmount();
    }
  });

  it("lays out as a list or a grid", async () => {
    const { container } = renderInRoot({ layout: "grid" });
    await screen.findAllByRole("option");
    expect(container.querySelector(".clover-items")).toHaveAttribute(
      "data-layout",
      "grid",
    );
    // A grid's arrows move both ways, so it claims no orientation (a list is vertical).
    expect(screen.getByRole("listbox")).not.toHaveAttribute("aria-orientation");
  });
});

describe("Items standalone", () => {
  // A Collection read right to left runs leftward, as a Manifest's views do (Cookbook 0010).
  it("runs a Collection's members right to left where it is read so", async () => {
    const shelf = { ...collection, viewingDirection: "right-to-left" };
    const fetch = vi.fn(async () => new Response(JSON.stringify(shelf)));
    const { container } = render(
      <Clover.Items iiifContent={shelf.id} request={{ fetch }} />,
    );
    await screen.findByRole("link", { name: /First book/ });
    expect(container.querySelector(".clover-items-frame")).toHaveAttribute(
      "dir",
      "rtl",
    );
  });

  /*
   * Another content flushes the last one's items (Mat, 2026-11-06); focus among them comes
   * back to the next ones, never left on the page (WCAG 2.4.3).
   */
  it("keeps focus among its items as another content replaces them", async () => {
    const fetch = vi.fn(
      async (url: string) =>
        new Response(JSON.stringify(url.includes("rtl") ? rtlJson : bookJson)),
    );
    const { rerender } = render(
      <Clover.Items iiifContent={bookJson.id} request={{ fetch }} />,
    );
    const first = (await screen.findAllByRole("option"))[0];
    act(() => first.focus());
    expect(first).toHaveFocus();
    rerender(<Clover.Items iiifContent={rtlJson.id} request={{ fetch }} />);
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute("data-track-index", "0"),
    );
    expect(document.activeElement).not.toBe(first);
    expect(screen.getAllByRole("option")[0]).toHaveFocus();
  });

  it("goes from one Presentation 2 object to another", async () => {
    const older = (name: string) => ({
      "@context": "http://iiif.io/api/presentation/2/context.json",
      "@id": `https://example.org/${name}`,
      "@type": "sc:Manifest",
      label: name,
      sequences: [
        {
          "@type": "sc:Sequence",
          canvases: [
            {
              "@id": `https://example.org/${name}/canvas`,
              "@type": "sc:Canvas",
              label: `${name}, page 1`,
              width: 600,
              height: 800,
              images: [],
            },
          ],
        },
      ],
    });
    const { rerender } = render(<Clover.Items iiifContent={older("Atlas")} />);
    await screen.findByRole("option", { name: /Atlas/ });
    rerender(<Clover.Items iiifContent={older("Gazetteer")} />);
    await screen.findByRole("option", { name: /Gazetteer/ });
  });

  // Clover's own strings in a language written right to left, as a page may give it one.
  it("writes Clover's strings right to left in a language written so", async () => {
    void initCloverI18n({
      resources: { ar: { clover: { commonViewAll: "عرض الكل" } } },
    }).chooseInterfaceLanguage("ar");
    const fetch = vi.fn(async () => new Response(JSON.stringify(collection)));
    render(<Clover.Items iiifContent={collection.id} request={{ fetch }} />);
    const all = await screen.findByRole("link", { name: "عرض الكل" });
    // Once the page's own language is read, after the first render.
    await waitFor(() => expect(all).toHaveAttribute("lang", "ar"));
    expect(all).toHaveAttribute("dir", "rtl");
  });

  // As an element's `iiif-content` holds one, as a Root reads it: nothing is asked for.
  it("lists a resource given whole, as JSON's text, asking for nothing", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 404 }));
    render(
      <Clover.Items
        iiifContent={` ${JSON.stringify(collection)}\n`}
        request={{ fetch }}
      />,
    );
    await screen.findByRole("link", { name: /First book/ });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("offers View all, and links each member, only by an address Clover follows", async () => {
    const script = "javascript:alert(document.domain)";
    const scripted = {
      ...collection,
      homepage: [{ id: script, type: "Text" }],
      items: [
        { ...collection.items[0], homepage: [{ id: script, type: "Text" }] },
        collection.items[1],
      ],
    };
    render(<Clover.Items iiifContent={JSON.stringify(scripted)} />);
    expect(
      await screen.findByRole("link", { name: /First book/ }),
    ).toHaveAttribute("href", "https://example.org/m1");
    expect(screen.getByRole("heading", { name: "Shelf" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View all" })).toBeNull();
    expect(document.querySelector(`[href^="javascript"]`)).toBeNull();
  });

  it("lists a Collection's members as links, with its header", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(collection)));
    render(
      <Clover.Items
        iiifContent={collection.id}
        request={{ fetch, credentials: "include" }}
      />,
    );
    const first = await screen.findByRole("link", { name: /First book/ });
    expect(first).toHaveAttribute("href", "https://example.org/first");
    expect(within(first).queryByRole("figure")).toBeNull();
    expect(screen.getByRole("link", { name: /Second book/ })).toHaveAttribute(
      "href",
      "https://example.org/m2",
    );
    expect(screen.getByRole("heading", { name: "Shelf" })).toBeInTheDocument();
    expect(screen.getByText("Two books")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
      "href",
      "https://example.org/shelf",
    );
    expect((fetch.mock.calls[0] as unknown[])[1]).toMatchObject({
      credentials: "include",
    });
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("fits so many members to a view with perView, as in a Root", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(collection)));
    const { container } = render(
      <Clover.Items
        iiifContent={collection.id}
        request={{ fetch }}
        perView={2}
      />,
    );
    await screen.findByRole("link", { name: /First book/ });
    expect(container.querySelector(".clover-items")).toHaveAttribute(
      "data-per-view",
      "2",
    );
  });

  it("titles its header at headingLevel, to fit the page's outline", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(collection)));
    const { unmount } = render(
      <Clover.Items iiifContent={collection.id} request={{ fetch }} />,
    );
    expect(
      await screen.findByRole("heading", { level: 2, name: "Shelf" }),
    ).toBeInTheDocument();
    unmount();
    render(
      <Clover.Items
        iiifContent={collection.id}
        request={{ fetch }}
        headingLevel={4}
      />,
    );
    const title = await screen.findByRole("heading", { name: "Shelf" });
    expect(title.tagName).toBe("H4");
    // Not passed on to the list's element.
    expect(title.closest(".clover-items")).not.toHaveAttribute("headingLevel");
  });

  // Cookbook 0318: a Collection's members, each with a date for navigation.
  it('shows a member\'s date under its label, with `secondary="navDate"`', async () => {
    const [castel, colosseum] = romeJson.items;
    render(
      <Clover.Items
        secondary="navDate"
        items={[
          castel,
          { ...colosseum, summary: { en: ["Rome's great amphitheater."] } },
        ]}
      />,
    );
    const [first, second] = screen.getAllByRole("link");
    // Written as it arrives: the dates' writing loads where there is a date.
    const date = await waitFor(() => {
      const found = first.querySelector("time");
      expect(found).toBeTruthy();
      return found!;
    });
    // Written as its year's first moment, it is that year.
    expect(date).toHaveTextContent(/^1776$/);
    expect(date).toHaveAttribute("datetime", "1776");
    // Under the label, in place of the summary, and part of the member's name.
    const caption = second.querySelector("figcaption")!;
    expect([...caption.children].map((child) => child.className)).toEqual([
      "clover-items-label",
      "clover-items-date",
    ]);
    expect(second).toHaveAccessibleName("The Colosseum 1776");
  });

  // Plain text keeps its own lines (`Items.css` shows each), as an annotation's name
  // does, its title over its sentence; a summary's HTML is laid out as a browser lays it
  // out, its source's line breaks spaces and each paragraph a line.
  it("keeps a label's and a summary's lines", () => {
    const [castel, colosseum] = romeJson.items;
    render(
      <Clover.Items
        items={[
          castel,
          {
            ...colosseum,
            label: { en: ["The Colosseum\nFlavian Amphitheater"] },
            summary: {
              en: [
                "<p>Rome's great\namphitheater.</p><p>Built 70&#8211;80.</p>",
              ],
            },
          },
        ]}
      />,
    );
    const second = screen.getAllByRole("link")[1];
    expect(second.querySelector(".clover-items-label-text")!.textContent).toBe(
      "The Colosseum\nFlavian Amphitheater",
    );
    expect(second.querySelector(".clover-items-summary")!.textContent).toBe(
      "Rome's great amphitheater.\nBuilt 70–80.",
    );
  });

  it("shows a member's summary under its label by default, and neither with `none`", () => {
    const [castel, colosseum] = romeJson.items;
    const members = [
      castel,
      { ...colosseum, summary: { en: ["Rome's great amphitheater."] } },
    ];
    const { rerender } = render(<Clover.Items items={members} />);
    let second = screen.getAllByRole("link")[1];
    expect(
      [...second.querySelector("figcaption")!.children].map((c) => c.className),
    ).toEqual(["clover-items-label", "clover-items-summary"]);
    expect(second).toHaveAccessibleName(
      "The Colosseum Rome's great amphitheater.",
    );
    expect(second.querySelector("time")).toBeNull();
    rerender(<Clover.Items items={members} secondary="none" />);
    second = screen.getAllByRole("link")[1];
    expect(
      [...second.querySelector("figcaption")!.children].map((c) => c.className),
    ).toEqual(["clover-items-label"]);
    expect(second).toHaveAccessibleName("The Colosseum");
  });

  it("hands a link's click to onSelect, which may keep the reader on the page", async () => {
    const onSelect = vi.fn((_, event) => event.preventDefault());
    render(<Clover.Items items={collection.items} onSelect={onSelect} />);
    const link = screen.getByRole("link", { name: /First book/ });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "https://example.org/m1" }),
      expect.anything(),
    );
    expect(click.defaultPrevented).toBe(true);
  });

  it("names an item with no label by its place", () => {
    const [first, second] = collection.items;
    render(
      <Clover.Items items={[first, { ...second, label: undefined as any }]} />,
    );
    expect(screen.getByRole("link", { name: "First book" })).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Item 2 of 2" }),
    ).toBeInTheDocument();
  });

  it("renders an item of your own", () => {
    const { container, rerender } = render(
      <Clover.Items
        items={collection.items}
        renderItem={(item) => <span>custom {item.id}</span>}
      />,
    );
    expect(
      screen.getByText("custom https://example.org/m2"),
    ).toBeInTheDocument();
    // What its focus ring goes by (`Items.css`; WCAG 2.4.7): it has no pictures to ring.
    const list = container.querySelector(".clover-items");
    expect(list).toHaveAttribute("data-own", "");
    rerender(<Clover.Items items={collection.items} />);
    expect(list).not.toHaveAttribute("data-own");
  });

  // Wellcome's `thumbs` services give the protected image service as their `@id`, which
  // answers their full size with 401 (2026-12-07).
  it("falls back to a thumbnail's own URL where the one made from its service fails", async () => {
    const thumbs = "https://example.org/thumbs/advisory";
    const own = `${thumbs}/full/67,100/0/default.jpg`;
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            "@context": "http://iiif.io/api/image/2/context.json",
            "@id": "https://example.org/image/advisory",
            protocol: "http://iiif.io/api/image",
            profile: ["http://iiif.io/api/image/2/level0.json"],
            width: 133,
            height: 200,
            sizes: [
              { width: 67, height: 100 },
              { width: 133, height: 200 },
            ],
          }),
        ),
    );
    const item = {
      id: "https://example.org/advisory",
      type: "Manifest",
      label: { en: ["Advisory"] },
      thumbnail: [
        {
          id: own,
          type: "Image",
          width: 67,
          height: 100,
          service: [
            {
              "@id": thumbs,
              "@type": "ImageService2",
              profile: "http://iiif.io/api/image/2/level0.json",
            },
          ],
        },
      ],
    };
    const viewport = stubViewport();
    try {
      render(
        <Clover.Items items={[item]} thumbnailSize={200} request={{ fetch }} />,
      );
      const image = await waitFor(() => {
        const found = document.querySelector<HTMLImageElement>(
          ".clover-items-picture img",
        );
        expect(found?.getAttribute("src")).toMatch(
          /^https:\/\/example\.org\/image\/advisory\//,
        );
        return found!;
      });
      fireEvent.error(image);
      expect(image).toHaveAttribute("src", own);
      // Its own failing too, it is left as it is, never asked for again.
      fireEvent.error(image);
      expect(image).toHaveAttribute("src", own);
    } finally {
      viewport.restore();
    }
  });

  it("lazy-loads each thumbnail at the size asked, alt left to the label", () => {
    render(<Clover.Items items={collection.items} thumbnailSize={120} />);
    const image = screen
      .getByRole("link", { name: /First book/ })
      .querySelector("img")!;
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).toHaveAttribute("width", "120");
    expect(image).toHaveAttribute("alt", "");
  });
});

describe("Items' languages", () => {
  afterEach(() => {
    document.documentElement.lang = "";
  });

  it("names the list by its heading, which carries the label's language", async () => {
    const spanish = { ...collection, label: { es: ["Estante"] } };
    const fetch = vi.fn(async () => new Response(JSON.stringify(spanish)));
    render(<Clover.Items iiifContent={spanish.id} request={{ fetch }} />);
    const heading = await screen.findByRole("heading", { name: "Estante" });
    expect(heading).toHaveAttribute("lang", "es");
    const list = screen.getByRole("list", { name: "Estante" });
    expect(list).toHaveAttribute("aria-labelledby", heading.id);
    expect(list).not.toHaveAttribute("aria-label");
  });

  it("keeps the host's own name for the list", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(collection)));
    render(
      <Clover.Items
        iiifContent={collection.id}
        request={{ fetch }}
        aria-label="Related"
      />,
    );
    await screen.findByRole("heading", { name: "Shelf" });
    expect(screen.getByRole("list", { name: "Related" })).not.toHaveAttribute(
      "aria-labelledby",
    );
  });

  it("marks its own strings, standalone, where the page's language is not Clover's, and keeps the page's for labels in none", async () => {
    document.documentElement.lang = "fr";
    const { container } = render(
      <Clover.Items
        items={[
          { ...collection.items[0], label: { none: ["Premier livre"] } },
          collection.items[1],
        ]}
      />,
    );
    // The list's name is English: a hidden element's, which says so.
    const list = screen.getByRole("list", { name: "Items" });
    await vi.waitFor(() =>
      expect(
        document.getElementById(list.getAttribute("aria-labelledby") ?? ""),
      ).toHaveAttribute("lang", "en"),
    );
    // Not the section: it holds the items, in their own languages or the page's.
    expect(container.querySelector(".clover-items")).not.toHaveAttribute(
      "lang",
    );
    expect(screen.getByText("Premier livre").closest("[lang]")).toBe(
      document.documentElement,
    );
    expect(screen.getByText("Second book")).toHaveAttribute("lang", "en");
  });
});

describe("Items with nothing to picture", () => {
  // Cookbook 0002's sound Canvas, twice: no thumbnail, no image, no size.
  const track = audioJson.items[0];
  const tracks = {
    ...audioJson,
    items: [
      { ...track, label: { en: ["First track"] } },
      { ...track, id: `${track.id}-2`, label: { en: ["Second track"] } },
    ],
  };

  it("keeps each sound's picture a box, square, with a speaker in it", async () => {
    render(
      <Clover.Root iiifContent={tracks}>
        <Clover.Items />
      </Clover.Root>,
    );
    await screen.findByRole("option", { name: /Second track/ });
    const pictures = document.querySelectorAll<HTMLElement>(
      ".clover-items-picture",
    );
    expect(pictures).toHaveLength(2);
    for (const picture of pictures) {
      expect(picture).toHaveAttribute("data-empty", "true");
      expect(picture.style.getPropertyValue("--clover-items-ratio")).toBe("1");
      expect(picture.querySelector("img")).toBeNull();
      expect(picture.querySelector("svg")).not.toBeNull();
      expect(picture.querySelector(".clover-items-duration")).toHaveTextContent(
        "33:05",
      );
    }
  });

  it("keeps the box, without the speaker, for a member with no thumbnail", () => {
    render(
      <Clover.Items
        items={[{ id: "https://example.org/m3", type: "Manifest" }]}
      />,
    );
    const picture = document.querySelector(".clover-items-picture")!;
    expect(picture).toHaveAttribute("data-empty", "true");
    expect(picture.querySelector("svg")).toBeNull();
  });
});

describe("Items' long titles", () => {
  const LONG = "A title long enough to run past three lines under its picture";
  // jsdom lays nothing out: a title's text is taller than its box when it is the long one.
  const sizes = (element: HTMLElement) =>
    element.classList.contains("clover-items-label-text")
      ? { scroll: element.textContent === LONG ? 90 : 30, client: 60 }
      : { scroll: 0, client: 0 };
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(
      function (this: HTMLElement) {
        return sizes(this).scroll;
      },
    );
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
      function (this: HTMLElement) {
        return sizes(this).client;
      },
    );
  });
  afterEach(() => vi.restoreAllMocks());

  const render2 = () => {
    const [first, second] = collection.items;
    return render(
      <Clover.Items items={[{ ...first, label: { en: [LONG] } }, second]} />,
    );
  };

  it("keeps a full copy of a title cut short, hidden and out of the name", () => {
    const { container } = render2();
    const [long, short] = container.querySelectorAll(".clover-items-label");
    expect(long).toHaveAttribute("data-clamped");
    const full = long.querySelector(".clover-items-label-full")!;
    expect(full).toHaveTextContent(LONG);
    expect(full).toHaveAttribute("hidden");
    expect(full).toHaveAttribute("aria-hidden", "true");
    // The name reads the title once.
    expect(screen.getByRole("link", { name: LONG })).toBeInTheDocument();
    expect(short).not.toHaveAttribute("data-clamped");
    expect(short.querySelector(".clover-items-label-full")).toBeNull();
  });

  it("never cuts a title that has no box of its own, as Firefox measures an inline one", () => {
    // Inline, as a list's titles are: no client height, and the text's own scroll height.
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(0);
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(
      function (this: HTMLElement) {
        return this.classList.contains("clover-items-label-text") ? 20 : 0;
      },
    );
    const { container } = render2();
    for (const label of container.querySelectorAll(".clover-items-label")) {
      expect(label).not.toHaveAttribute("data-clamped");
      expect(label.querySelector(".clover-items-label-full")).toBeNull();
    }
  });

  it("hides the full title on Escape until focus leaves, and takes the Escape", () => {
    render2();
    const link = screen.getByRole("link", { name: LONG });
    link.focus();
    const escape = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    link.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(link).toHaveAttribute("data-full-hidden");
    fireEvent.blur(link);
    expect(link).not.toHaveAttribute("data-full-hidden");
  });

  it("leaves an Escape alone where no full title shows", () => {
    render2();
    screen.getByRole("link", { name: "Second book" }).focus();
    const escape = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    document.activeElement!.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);
  });
});
