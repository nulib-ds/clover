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

import {
  CANVAS,
  MANIFEST,
  SEARCH_V1,
  SEARCH_V2,
  manifest,
  v1Page,
  v2Pages,
} from "../../fixtures/search";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";
import { createClover } from "../../core/clover";
import { arrowTo } from "../../ui/testing/radios";

const withSearch = manifest([{ id: SEARCH_V2, type: "SearchService2" }]);
/** An annotation without text, as the Annotations list names its radio: by its number. */
const LISTED = "1";

function mockFetch() {
  return vi.fn(async (url: string) => {
    const body = (v2Pages as Record<string, unknown>)[url];
    return body === undefined
      ? new Response("missing", { status: 404 })
      : new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
  });
}

beforeEach(() => initCloverI18n({ lng: "en" }));

describe("Search", () => {
  it("is a tab when the Manifest has a search service, and not otherwise", async () => {
    const { unmount } = render(
      <Clover.Root iiifContent={manifest([])}>
        <Clover.Panel />
      </Clover.Root>,
    );
    await screen.findByRole("tab", { name: "About" });
    expect(screen.queryByRole("tab", { name: "Search" })).toBeNull();
    unmount();

    render(
      <Clover.Root iiifContent={withSearch}>
        <Clover.Panel />
      </Clover.Root>,
    );
    expect(
      await screen.findByRole("tab", { name: "Search" }),
    ).toBeInTheDocument();
  });

  it("lists the hits by Canvas, words around them, and goes to the one chosen", async () => {
    const fetch = mockFetch();
    render(
      <Clover.Root iiifContent={withSearch} request={{ fetch }}>
        <Clover.Label of="canvas" data-testid="canvas" />
        <Clover.Search />
      </Clover.Root>,
    );
    const field = await screen.findByRole("searchbox", { name: "Search" });
    fireEvent.change(field, { target: { value: "bird" } });
    fireEvent.submit(within(screen.getByRole("search")).getByRole("searchbox"));

    const groups = await screen.findAllByRole("heading", { level: 3 });
    expect(groups.map((group) => group.textContent)).toEqual([
      "Page 1",
      "Page 2",
    ]);
    expect(screen.getByText("3 results")).toBeInTheDocument();
    // Each result a radio, as an annotation is in its list: named by its words.
    const hit = screen.getByRole("radio", { name: "Birdsong" });
    expect(
      within(
        screen
          .getAllByRole("radio", { name: /birds in the bush/ })[0]
          .closest("label")!,
      ).getByText("birds").tagName,
    ).toBe("MARK");

    fireEvent.click(hit);
    await waitFor(() =>
      expect(screen.getByTestId("canvas")).toHaveTextContent("Page 2"),
    );
    expect(hit).toBeChecked();
    // One group, so one tab stop; an arrow key goes to the result before it, on Page 1.
    const before = screen.getAllByRole("radio", { name: /birds in the bush/ });
    expect(hit).toHaveAttribute("name", before[0].getAttribute("name"));
    arrowTo(before[before.length - 1]);
    expect(before[before.length - 1]).toHaveFocus();
    await waitFor(() =>
      expect(screen.getByTestId("canvas")).toHaveTextContent("Page 1"),
    );
    expect(before[before.length - 1]).toBeChecked();
    expect(hit).not.toBeChecked();

    // Emptying the field clears them.
    fireEvent.change(field, { target: { value: "" } });
    await waitFor(() =>
      expect(screen.queryByRole("radio", { name: "Birdsong" })).toBeNull(),
    );
  });

  it("steps through the hits with Previous and Next, saying which is current", async () => {
    const fetch = mockFetch();
    render(
      <Clover.Root iiifContent={withSearch} request={{ fetch }}>
        <Clover.Label of="canvas" data-testid="canvas" />
        <Clover.Search />
      </Clover.Root>,
    );
    const field = await screen.findByRole("searchbox", { name: "Search" });
    fireEvent.change(field, { target: { value: "bird" } });
    fireEvent.submit(field);
    await screen.findByText("3 results");

    // The answer goes to its first hit, as find in a page does: nothing before it.
    await screen.findByText("Result 1 of 3");
    const hits = screen
      .getAllByRole("listitem")
      .map((item) => within(item).getByRole("radio"));
    expect(hits[0]).toBeChecked();
    expect(screen.getByRole("button", { name: "Previous" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    // Focus stays in the field.
    expect(document.activeElement).not.toBe(hits[0]);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Result 2 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Result 3 of 3");
    await waitFor(() =>
      expect(screen.getByTestId("canvas")).toHaveTextContent("Page 2"),
    );
    // The last: Next stays where it is, focus kept on it (WCAG 2.4.3).
    expect(screen.getByRole("button", { name: "Next" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    await screen.findByText("Result 2 of 3");
  });

  it("starts from the Canvas shown when it has hits, as a deep link to a page does", async () => {
    // A host's search result: open on Page 2 with the query. Page 2 has the third hit.
    const fetch = mockFetch();
    render(
      <Clover.Root
        iiifContent={withSearch}
        defaultCanvasId={CANVAS(2)}
        request={{ fetch }}
        searchQuery="bird"
      >
        <Clover.Label of="canvas" data-testid="canvas" />
        <Clover.Search />
      </Clover.Root>,
    );
    await screen.findByText("Result 3 of 3");
    expect(screen.getByTestId("canvas")).toHaveTextContent("Page 2");
  });

  it("goes to the answer's first hit from a Canvas without hits", async () => {
    // Version 1's answer has its one hit on Page 2; the reader is on Page 1.
    const fetch = vi.fn(async (url: string) => {
      const body = (v1Page as Record<string, unknown>)[url];
      return body === undefined
        ? new Response("missing", { status: 404 })
        : new Response(JSON.stringify(body), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
    });
    render(
      <Clover.Root
        iiifContent={manifest([{ id: SEARCH_V1, type: "SearchService1" }])}
        request={{ fetch }}
        searchQuery="bird"
      >
        <Clover.Label of="canvas" data-testid="canvas" />
        <Clover.Search />
      </Clover.Root>,
    );
    await screen.findByText("Result 1 of 1");
    await waitFor(() =>
      expect(screen.getByTestId("canvas")).toHaveTextContent("Page 2"),
    );
  });

  it("clears with its own Clear, focus back in the field", async () => {
    const fetch = mockFetch();
    render(
      <Clover.Root
        iiifContent={withSearch}
        request={{ fetch }}
        searchQuery="bird"
      >
        <Clover.Search />
      </Clover.Root>,
    );
    await screen.findByText("Result 1 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    const field = screen.getByRole("searchbox", { name: "Search" });
    expect(field).toHaveValue("");
    expect(document.activeElement).toBe(field);
    await waitFor(() =>
      expect(screen.queryByRole("radio", { name: "Birdsong" })).toBeNull(),
    );
    // Nothing to clear, no Clear.
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });

  it("is large by default, and small when asked", async () => {
    const { rerender } = render(
      <Clover.Root iiifContent={withSearch}>
        <Clover.Search />
      </Clover.Root>,
    );
    const part = () => screen.getByRole("search");
    await screen.findByRole("search");
    expect(part()).toHaveAttribute("data-size", "large");
    rerender(
      <Clover.Root iiifContent={withSearch}>
        <Clover.Search size="small" />
      </Clover.Root>,
    );
    expect(part()).toHaveAttribute("data-size", "small");
  });

  it("runs the Root's searchQuery once the Manifest is shown", async () => {
    const fetch = mockFetch();
    render(
      <Clover.Root
        iiifContent={withSearch}
        request={{ fetch }}
        searchQuery="bird"
      >
        <Clover.Search />
      </Clover.Root>,
    );
    expect(await screen.findByText("3 results")).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveValue("bird");
    expect(fetch.mock.calls[0][0]).toBe(`${SEARCH_V2}?q=bird`);
  });

  it("tells the Root's onSearchChange each query: searchQuery's, the field's, and none once cleared", async () => {
    const heard = vi.fn();
    render(
      <Clover.Root
        iiifContent={withSearch}
        request={{ fetch: mockFetch() }}
        searchQuery="bird"
        onSearchChange={heard}
      >
        <Clover.Search />
      </Clover.Root>,
    );
    expect(await screen.findByText("3 results")).toBeInTheDocument();
    expect(heard.mock.calls).toEqual([["bird"]]);
    const field = screen.getByRole("searchbox");
    fireEvent.change(field, { target: { value: "" } });
    await waitFor(() => expect(heard).toHaveBeenLastCalledWith(""));
    fireEvent.change(field, { target: { value: "bird" } });
    fireEvent.submit(field);
    await waitFor(() =>
      expect(heard.mock.calls).toEqual([["bird"], [""], ["bird"]]),
    );
  });

  /*
   * Mat, 2026-11-12: a content state that targets one hit, by its annotation's `id`, with
   * the hit's own target inside, and the query beside it.
   */
  it("keeps the hit a content state targets as the Root's search answers, not its Canvas's first", async () => {
    const pages = mockFetch();
    const fetch = vi.fn(async (url: string) =>
      url === MANIFEST
        ? new Response(JSON.stringify(withSearch), { status: 200 })
        : pages(url),
    );
    const state = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      type: "Annotation",
      motivation: ["contentState"],
      target: {
        id: "https://example.org/hit/2",
        type: "Annotation",
        motivation: "highlighting",
        target: {
          type: "SpecificResource",
          source: {
            id: CANVAS(1),
            type: "Canvas",
            partOf: [{ id: MANIFEST, type: "Manifest" }],
          },
          selector: { type: "FragmentSelector", value: "xywh=100,400,250,20" },
        },
      },
    };
    render(
      <Clover.Root iiifContent={state} request={{ fetch }} searchQuery="bird">
        <Clover.Label of="canvas" data-testid="canvas" />
        <Clover.Search />
        <Clover.Annotations />
      </Clover.Root>,
    );
    await screen.findByText("3 results");
    // The second of the first Canvas's two hits, where the first would be chosen alone.
    await screen.findByText("Result 2 of 3");
    const hits = within(
      document.querySelector<HTMLElement>(".clover-content-search")!,
    )
      .getAllByRole("listitem")
      .map((item) => within(item).getByRole("radio"));
    expect(hits[1]).toBeChecked();
    expect(hits[0]).not.toBeChecked();
    expect(screen.getByTestId("canvas")).toHaveTextContent("Page 1");
    // It is the search's result: not listed with the annotations too.
    expect(screen.queryByRole("radio", { name: LISTED })).toBeNull();
  });

  /*
   * What the Search page says of a content state whose annotation no response holds
   * (Mat, 2026-11-12: "it should just relegate to an annotation in the annotation pane").
   */
  it("lists the content state's annotation with the annotations where no response holds it, the search going to its first result as ever", async () => {
    const state = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      type: "Annotation",
      motivation: ["contentState"],
      target: {
        id: "https://example.org/hit/gone",
        type: "Annotation",
        target: {
          type: "SpecificResource",
          source: {
            id: CANVAS(2),
            type: "Canvas",
            partOf: [{ id: MANIFEST, type: "Manifest" }],
          },
          selector: { type: "FragmentSelector", value: "xywh=10,10,200,20" },
        },
      },
    };
    const answer = (items: unknown[]) =>
      new Response(JSON.stringify({ type: "AnnotationPage", items }), {
        status: 200,
      });
    const pages = mockFetch();
    const fetch = vi.fn(async (url: string) =>
      url === MANIFEST
        ? new Response(JSON.stringify(withSearch), { status: 200 })
        : url === `${SEARCH_V2}?q=one`
          ? answer([
              {
                id: "https://example.org/hit/only",
                type: "Annotation",
                motivation: "highlighting",
                body: { type: "TextualBody", value: "one" },
                target: `${CANVAS(1)}#xywh=100,100,250,20`,
              },
            ])
          : url === `${SEARCH_V2}?q=none`
            ? answer([])
            : pages(url),
    );
    const open = (query: string) =>
      render(
        <Clover.Root
          iiifContent={state}
          request={{ fetch }}
          searchQuery={query}
        >
          <Clover.Label of="canvas" data-testid="canvas" />
          <Clover.Search />
          <Clover.Annotations />
        </Clover.Root>,
      );

    // Results on its Canvas: the first of those, the third of three, on Page 2.
    let view = open("bird");
    await screen.findByText("Result 3 of 3");
    expect(screen.getByTestId("canvas")).toHaveTextContent("Page 2");
    // The annotation is listed, an annotation like any other, the result the one chosen.
    expect(
      await screen.findByRole("radio", { name: LISTED }),
    ).not.toBeChecked();
    view.unmount();

    // None on its Canvas: the first result of all, on Page 1.
    view = open("one");
    await screen.findByText("Result 1 of 1");
    expect(screen.getByTestId("canvas")).toHaveTextContent("Page 1");
    view.unmount();

    // No results: the Canvas the content state opened, its annotation listed and chosen.
    view = open("none");
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((status) => status.textContent === "No results"),
      ).toBe(true),
    );
    expect(screen.getByTestId("canvas")).toHaveTextContent("Page 2");
    expect(await screen.findByRole("radio", { name: LISTED })).toBeChecked();
    view.unmount();

    // No query at all: listed and chosen from the start.
    render(
      <Clover.Root iiifContent={state} request={{ fetch }}>
        <Clover.Label of="canvas" data-testid="canvas" />
        <Clover.Annotations />
      </Clover.Root>,
    );
    expect(await screen.findByRole("radio", { name: LISTED })).toBeChecked();
    expect(screen.getByTestId("canvas")).toHaveTextContent("Page 2");
    cleanup();

    // A query, and a Manifest with no service to ask: listed all the same.
    render(
      <Clover.Root
        iiifContent={state}
        request={{
          fetch: vi.fn(
            async () =>
              new Response(JSON.stringify(manifest([])), { status: 200 }),
          ),
        }}
        searchQuery="bird"
      >
        <Clover.Label of="canvas" data-testid="canvas" />
        <Clover.Annotations />
      </Clover.Root>,
    );
    expect(
      await screen.findByRole("radio", { name: LISTED }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("canvas")).toHaveTextContent("Page 2");
  });

  it("says when nothing matched, or the service failed", async () => {
    const fetch = vi.fn(async (url: string) =>
      url.includes("q=none")
        ? new Response(JSON.stringify({ type: "AnnotationPage", items: [] }), {
            status: 200,
          })
        : new Response("down", { status: 500 }),
    );
    render(
      <Clover.Root iiifContent={withSearch} request={{ fetch }}>
        <Clover.Search />
      </Clover.Root>,
    );
    const field = await screen.findByRole("searchbox");
    fireEvent.change(field, { target: { value: "none" } });
    fireEvent.submit(field);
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
    fireEvent.change(field, { target: { value: "boom" } });
    fireEvent.submit(field);
    expect(
      await screen.findByText("The search could not be completed."),
    ).toBeInTheDocument();
  });
});

describe("clover.search", () => {
  it("draws the hits as a set beside the annotations, and forgets them on another Manifest", async () => {
    const clover = createClover({ request: { fetch: mockFetch() } });
    await clover.load(withSearch);
    await clover.search("bird");
    const { search } = clover.store.get();
    expect(search.status).toBe("ready");
    expect(search.set?.id).toBe(Clover.SEARCH_SET_ID);
    expect(search.set?.entries.map((entry) => entry.canvasId)).toEqual([
      CANVAS(1),
      CANVAS(1),
      CANVAS(2),
    ]);

    clover.selectAnnotation(search.hits[2].entryIds[0]);
    expect(clover.store.get().canvasId).toBe(CANVAS(2));

    await clover.load(manifest([]));
    expect(clover.store.get().search.status).toBe("idle");
    expect(clover.store.get().search.set).toBeNull();
  });
});

describe("Search in the Panel", () => {
  let fetch = mockFetch();
  beforeEach(() => (fetch = mockFetch()));
  const panel = (props: Record<string, unknown> | null, query: string) => (
    <Clover.Root
      iiifContent={withSearch}
      request={{ fetch }}
      searchQuery={query}
    >
      {props && <Clover.Panel {...props} />}
    </Clover.Root>
  );
  const searched = () =>
    waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("?q="),
        expect.anything(),
      ),
    );
  const tab = (name: string) => screen.findByRole("tab", { name });

  it("opens on Search for a query it did not start, focus left where it was", async () => {
    render(panel({}, "bird"));
    expect(await tab("Search")).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("3 results")).toBeInTheDocument();
    expect(document.activeElement).toBe(document.body);
  });

  it("lets a query beat defaultValue, and a controlled value beat both", async () => {
    const { unmount } = render(panel({ defaultValue: "about" }, "bird"));
    expect(await tab("Search")).toHaveAttribute("aria-selected", "true");
    unmount();

    render(panel({ value: "about" }, "bird"));
    await searched();
    expect(await tab("About")).toHaveAttribute("aria-selected", "true");
  });

  it("opens on Search when a Panel that was shut shows after the query", async () => {
    const { rerender } = render(panel(null, "bird"));
    await searched();
    rerender(panel({}, "bird"));
    expect(await tab("Search")).toHaveAttribute("aria-selected", "true");
  });

  it("draws its hits only while its section is open", async () => {
    function Hidden() {
      const hidden = Clover.useCloverSelector((state) =>
        state.hiddenSets.includes(Clover.SEARCH_SET_ID),
      );
      return <p data-testid="hits">{hidden ? "hidden" : "drawn"}</p>;
    }
    render(
      <Clover.Root
        iiifContent={withSearch}
        request={{ fetch }}
        searchQuery="bird"
      >
        <Clover.Panel />
        <Hidden />
      </Clover.Root>,
    );
    expect(await tab("Search")).toHaveAttribute("aria-selected", "true");
    await waitFor(() =>
      expect(screen.getByTestId("hits")).toHaveTextContent("drawn"),
    );
    fireEvent.click(await tab("About"));
    await waitFor(() =>
      expect(screen.getByTestId("hits")).toHaveTextContent("hidden"),
    );
    fireEvent.click(await tab("Search"));
    await waitFor(() =>
      expect(screen.getByTestId("hits")).toHaveTextContent("drawn"),
    );
  });

  it("holds the count and steps inside its field, the field held in view", async () => {
    render(panel({ layout: "accordion" }, "bird"));
    await screen.findByText("Result 1 of 3");
    const field = screen.getByRole("search");
    expect(within(field).getByRole("button", { name: "Next" })).toBeVisible();
    expect(within(field).getByText("1 / 3")).toBeInTheDocument();
    // The field is held in view there (`sticky`).
    const search = field.closest(".clover-content-search")!;
    expect(search).toHaveAttribute("data-sticky");
    // So its results scroll in a box of their own, no stop for that: they are (2.4.7).
    expect(
      search.querySelector(".clover-content-search-results"),
    ).toHaveAttribute("tabindex", "-1");
  });

  it("takes focus in its field as the reader opens its section, in an accordion", async () => {
    render(panel({ layout: "accordion" }, ""));
    const heading = await screen.findByRole("button", { name: "Search" });
    fireEvent.click(heading);
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("searchbox", { name: "Search" }),
      ),
    );
  });

  it("stays where the reader went until another query", async () => {
    const { rerender } = render(panel({}, "bird"));
    expect(await tab("Search")).toHaveAttribute("aria-selected", "true");
    fireEvent.click(await tab("About"));
    expect(await tab("About")).toHaveAttribute("aria-selected", "true");

    rerender(panel({}, "birds"));
    await waitFor(async () =>
      expect(await tab("Search")).toHaveAttribute("aria-selected", "true"),
    );
  });
});

describe("A long answer", () => {
  // A hundred hits on page 1, one answer page, no context: each its own match.
  const many = {
    "@context": "http://iiif.io/api/search/2/context.json",
    type: "AnnotationPage",
    items: Array.from({ length: 100 }, (_, n) => ({
      id: `https://example.org/hit/many-${n}`,
      type: "Annotation",
      motivation: "highlighting",
      body: { type: "TextualBody", value: `die ${n}` },
      target: `${CANVAS(1)}#xywh=10,${10 + n * 12},40,10`,
    })),
  };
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
  });
  afterEach(() => vi.unstubAllGlobals());

  it("draws its hits a chunk at a time, the current one always among them", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify(many), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    render(
      <Clover.Root
        iiifContent={withSearch}
        request={{ fetch }}
        searchQuery="die"
      >
        <Clover.Search />
      </Clover.Root>,
    );
    await screen.findByText("Result 1 of 100");
    const drawn = () => screen.getAllByRole("listitem").length;
    expect(drawn()).toBe(40);

    // The end nears the view: the next chunk.
    act(() => observers.at(-1)?.([{ isIntersecting: true }]));
    await waitFor(() => expect(drawn()).toBe(80));

    // Focus on one of the last few drawn: more, so Tab never runs out first.
    fireEvent.focus(screen.getByRole("radio", { name: "die 77" }));
    await waitFor(() => expect(drawn()).toBe(100));
  });
});
