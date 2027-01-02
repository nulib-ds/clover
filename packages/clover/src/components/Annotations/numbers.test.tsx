import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";
import type { AnnotationNumbers } from "../../core/annotation-numbers";
import AnnotationMenu from "../Canvas/AnnotationMenu";

/*
 * Where the page numbers its annotations (`annotationNumbers`; Mat, 2026-12-10: "each
 * spread should have numbers in the view, and also in the annotations list", "Head by
 * spread"), each entry's number before it, heard first in its name, counted from 1 in each
 * view (`core/annotation-numbers.ts`), a spread's pages under one heading; in the Canvas's
 * annotations menu alike; and beside the eye, one toggle that hides them everywhere.
 */

const BASE = "https://example.org/numbers";

const canvas = (n: number, notes: string[]) => {
  const id = `${BASE}/canvas/${n}`;
  return {
    id,
    type: "Canvas",
    label: { en: [`Page ${n}`] },
    width: 1000,
    height: 1000,
    items: [
      {
        id: `${id}/paint`,
        type: "AnnotationPage",
        items: [
          {
            id: `${id}/paint/image`,
            type: "Annotation",
            motivation: "painting",
            body: {
              id: `${BASE}/${n}.jpg`,
              type: "Image",
              format: "image/jpeg",
              width: 1000,
              height: 1000,
            },
            target: id,
          },
        ],
      },
    ],
    annotations: [
      {
        id: `${BASE}/notes/${n}`,
        type: "AnnotationPage",
        items: notes.map((note, index) => ({
          id: `${BASE}/note/${n}-${index}`,
          type: "Annotation",
          motivation: "commenting",
          body: { type: "TextualBody", value: note, format: "text/plain" },
          target: `${id}#xywh=10,10,100,100`,
        })),
      },
    ],
  };
};

// A cover alone, then Pages 2 and 3, one spread, and Pages 4 and 5, Page 5 with none.
const manifest = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: `${BASE}/manifest`,
  type: "Manifest",
  label: { en: ["Numbers"] },
  behavior: ["paged"],
  items: [
    canvas(1, ["Cover", "Cover again"]),
    canvas(2, ["Left", "Left again"]),
    canvas(3, ["Right"]),
    canvas(4, ["Alone"]),
    canvas(5, []),
  ],
};

beforeEach(() => initCloverI18n({ lng: "en" }));

const numbersIn = (page: string | RegExp) =>
  within(screen.getByRole("group", { name: page }))
    .getAllByRole("listitem")
    .map(
      (item) => item.querySelector(".clover-annotations-number")?.textContent,
    );

describe("Annotations numbered", () => {
  it("numbers each entry as its hotspot, a spread's Canvases on together under one heading", async () => {
    render(
      <Clover.Root iiifContent={manifest} annotationNumbers>
        <Clover.Annotations />
      </Clover.Root>,
    );
    expect(
      await screen.findByRole("radio", { name: "3 Right" }),
    ).toBeInTheDocument();
    expect(numbersIn("Page 1")).toEqual(["1", "2"]);
    // The spread's pages' labels, a dot between them that is seen, not heard.
    expect(numbersIn("Page 2 Page 3")).toEqual(["1", "2", "3"]);
    expect(
      screen.getByRole("heading", { name: "Page 2 Page 3" }).textContent,
    ).toBe("Page 2 · Page 3");
    expect(screen.queryByRole("group", { name: "Page 3" })).toBeNull();
    // Named as the view is, Page 5 too, though nothing on it is listed.
    expect(numbersIn("Page 4 Page 5")).toEqual(["1"]);
    // Heard first, as it is seen (WCAG 2.5.3); the figure itself is not read twice.
    expect(screen.getByRole("radio", { name: "2 Left again" })).toBeTruthy();
    expect(
      document
        .querySelector(".clover-annotations-number")
        ?.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  /*
   * Annotations opened by their address, on this book and on another: theirs is the order
   * the list keeps, so the spread's right page comes first and its left after the other's.
   */
  it("heads a spread once where its pages are apart, its numbers one count", async () => {
    const OTHER = "https://example.org/other";
    const mine = (n: number, base: string) => ({
      id: `https://example.org/mine#${n}`,
      type: "Annotation",
      motivation: "commenting",
      body: { type: "TextualBody", value: `Mine ${n}`, format: "text/plain" },
      target: {
        type: "SpecificResource",
        source: {
          id: `${base}/canvas/3`,
          type: "Canvas",
          partOf: [{ id: `${base}/manifest`, type: "Manifest" }],
        },
        selector: { type: "FragmentSelector", value: "xywh=500,500,100,100" },
      },
    });
    const other = JSON.parse(
      JSON.stringify({
        ...manifest,
        label: { en: ["Other"] },
        items: [canvas(3, [])],
      }).replaceAll(BASE, OTHER),
    );
    render(
      <Clover.Root
        iiifContent={
          {
            "@context": "http://iiif.io/api/presentation/3/context.json",
            id: "https://example.org/mine",
            type: "AnnotationPage",
            items: [mine(1, BASE), mine(2, OTHER)],
          } as never
        }
        annotationNumbers
        request={{
          fetch: (async (input: Request | string) =>
            new Response(
              JSON.stringify(
                String((input as Request).url ?? input).startsWith(OTHER)
                  ? other
                  : manifest,
              ),
            )) as never,
        }}
      >
        <Clover.Annotations />
      </Clover.Root>,
    );
    expect(
      await screen.findByRole("radio", { name: "1 Mine 1" }),
    ).toBeInTheDocument();
    // Each headed by its Manifest too, as there are two.
    const spread = /^Numbers.*Page 2 Page 3$/;
    expect(screen.getAllByRole("heading", { name: spread })).toHaveLength(1);
    expect(numbersIn(spread)).toEqual(["1", "2", "3", "4"]);
    expect(numbersIn("Other")).toEqual(["1"]);
  });

  it("numbers nothing where the page does not ask, and heads each page", async () => {
    render(
      <Clover.Root iiifContent={manifest}>
        <Clover.Annotations />
      </Clover.Root>,
    );
    expect(
      await screen.findByRole("radio", { name: "Right" }),
    ).toBeInTheDocument();
    expect(document.querySelector(".clover-annotations-number")).toBeNull();
    expect(screen.getByRole("group", { name: "Page 2" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Page 3" })).toBeTruthy();
    expect(screen.getByRole("checkbox").closest("label")).not.toHaveAttribute(
      "data-hides",
    );
  });

  it("hides its numbers, and only those, with the toggle before its eye", async () => {
    render(
      <Clover.Root iiifContent={manifest} annotationNumbers>
        <Clover.Annotations />
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    await screen.findByRole("radio", { name: "3 Right" });
    const [hide, eye] = screen.getAllByRole("checkbox");
    expect(hide).toHaveAccessibleName("Hide numbers");
    expect(eye).toHaveAccessibleName("Hide annotations");
    // Its popover says which it hides, as its name does (WCAG 2.5.3).
    expect(
      hide.closest("label")!.querySelector(".clover-tip"),
    ).toHaveTextContent("Hide numbers");
    fireEvent.click(hide);
    expect(document.querySelector(".clover-annotations-number")).toBeNull();
    expect(screen.getByRole("radio", { name: "Right" })).toBeTruthy();
    // Still headed by spread, and its annotations still on the picture.
    expect(screen.getByRole("group", { name: "Page 2 Page 3" })).toBeTruthy();
    expect(eye).not.toBeChecked();
    // One choice for every list of the Root's, each saying so.
    const both = screen.getAllByRole("checkbox", { name: "Hide numbers" });
    expect(both).toHaveLength(2);
    for (const each of both) expect(each).toBeChecked();
    fireEvent.click(both[1]);
    expect(hide).not.toBeChecked();
    expect(numbersIn("Page 2 Page 3")).toEqual(["1", "2", "3"]);
  });
});

/** The numbers a Canvas gives its menu, and what hides them. */
const given = (
  of: Record<string, number>,
  more: Partial<AnnotationNumbers> = {},
): AnnotationNumbers => ({
  of: new Map(Object.entries(of)),
  hidden: false,
  onHide: () => {},
  ...more,
});

/** The Canvas's annotations menu, as the Canvas opens it, with the numbers it is given. */
function menu(
  numbers?: AnnotationNumbers,
  onPageVisibilityChange?: (pages: string[], visible: boolean) => void,
) {
  render(
    <>
      <button id="annotations-trigger" type="button">
        Annotations
      </button>
      <AnnotationMenu
        id="annotations"
        triggerId="annotations-trigger"
        label="Annotations"
        annotations={[
          { id: "then", label: "Then", start: 0, pageId: "notes" },
          { id: "now", label: "Now", start: 30 },
          // One that says nothing of its own.
          { id: "quiet", start: 60 },
        ]}
        numbers={numbers}
        onPageVisibilityChange={onPageVisibilityChange}
        selected={null}
        onSelect={() => {}}
        onActivate={() => {}}
        onClose={() => {}}
      />
    </>,
  );
}

describe("AnnotationMenu numbered", () => {
  it("sets each entry's number before it, heard first in its name, as the list does", () => {
    menu(given({ then: 4, now: 5, quiet: 6 }));
    expect(screen.getByRole("radio", { name: /^4 0:00 Then$/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /^5 0:30 Now$/ })).toBeTruthy();
    // Named by its number alone, never twice.
    expect(screen.getByRole("radio", { name: /^6 1:00$/ })).toBeTruthy();
    expect(
      [...document.querySelectorAll(".clover-annotations-number")].map(
        (number) => number.textContent,
      ),
    ).toEqual(["4", "5", "6"]);
  });

  it("numbers nothing without them, one that says nothing named by its place", () => {
    menu();
    expect(screen.getByRole("radio", { name: /^0:00 Then$/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /^1:00 3$/ })).toBeTruthy();
    expect(document.querySelector(".clover-annotations-number")).toBeNull();
  });

  it("has their toggle before its eye, wherever it has that", () => {
    const onHide = vi.fn();
    menu(given({ then: 4, now: 5, quiet: 6 }, { onHide }), () => {});
    expect(
      screen
        .getAllByRole("checkbox")
        .map((each) => each.closest("label")!.dataset.hides ?? "annotations"),
    ).toEqual(["numbers", "annotations"]);
    const hide = screen.getByRole("checkbox", { name: "Hide numbers" });
    expect(hide).not.toBeChecked();
    fireEvent.click(hide);
    expect(onHide).toHaveBeenCalledWith(true);
  });

  it("shows none while they are hidden, and is still headed as it was", () => {
    menu(given({ then: 4, now: 5, quiet: 6 }, { hidden: true }), () => {});
    expect(
      screen.getByRole("checkbox", { name: "Hide numbers" }),
    ).toBeChecked();
    expect(document.querySelector(".clover-annotations-number")).toBeNull();
    // One that says nothing goes by its place, as without them.
    expect(screen.getByRole("radio", { name: /^1:00 3$/ })).toBeTruthy();
  });
});

/*
 * Numbered, the menu lists the view's entries under one heading where it shows several
 * Canvases, all of their labels, as the list heads a spread (Mat, 2026-12-11: "Head by
 * spread"); by page where nothing is numbered.
 */
describe("AnnotationMenu numbered, by spread", () => {
  const page = (n: number) => ({
    id: `https://example.org/page/${n}`,
    type: "Canvas",
    label: { en: [`Page ${n}`] },
    width: 1000,
    height: 1000,
    items: [],
  });
  const left = page(3);
  const right = page(4);
  const on = (id: string, canvas: { id: string }, value: string) => ({
    id,
    label: value,
    world: { x: 0, y: 0, width: 10, height: 10 },
    source: {
      targetIndex: 0,
      annotation: {
        id,
        type: "Annotation",
        motivation: "commenting",
        target: `${canvas.id}#xywh=100,100,200,200`,
        body: { type: "TextualBody", value, format: "text/plain" },
      },
    },
  });
  function spread(
    annotations: ReturnType<typeof on>[],
    canvases: ReturnType<typeof page>[],
    numbers?: AnnotationNumbers,
  ) {
    render(
      <>
        <button id="annotations-trigger" type="button">
          Annotations
        </button>
        <AnnotationMenu
          id="annotations"
          triggerId="annotations-trigger"
          label="Annotations"
          annotations={annotations as any}
          canvases={canvases}
          numbers={numbers}
          selected={null}
          onSelect={() => {}}
          onActivate={() => {}}
          onClose={() => {}}
        />
      </>,
    );
  }
  const numbered = given({ then: 1, now: 2 });

  it("heads a spread's entries once, by both its pages' labels, a dot seen and not heard", () => {
    spread(
      [on("then", left, "Then"), on("now", right, "Now")],
      [left, right],
      numbered,
    );
    const view = screen.getByRole("group", { name: "Page 3 Page 4" });
    expect(view.querySelector(":scope > legend")!.textContent).toBe(
      "Page 3 · Page 4",
    );
    expect(within(view).getByRole("radio", { name: "1 Then" })).toBeTruthy();
    expect(within(view).getByRole("radio", { name: "2 Now" })).toBeTruthy();
    // One list, no page of its own.
    expect(view.querySelectorAll(".clover-annotations-list")).toHaveLength(1);
    expect(screen.queryByRole("group", { name: "Page 3" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Page 4" })).toBeNull();
  });

  it("names the whole spread where only one of its pages has any", () => {
    spread(
      [on("then", left, "Then"), on("now", left, "Now")],
      [left, right],
      numbered,
    );
    expect(screen.getByRole("group", { name: "Page 3 Page 4" })).toBeTruthy();
  });

  it("heads one Canvas by nothing, as before", () => {
    spread(
      [on("then", left, "Then"), on("now", left, "Now")],
      [left],
      numbered,
    );
    expect(
      screen
        .getAllByRole("group")
        .map((group) => group.getAttribute("aria-labelledby")),
    ).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "1 Then" })).toBeTruthy();
  });

  it("keeps a page each where nothing is numbered", () => {
    spread([on("then", left, "Then"), on("now", right, "Now")], [left, right]);
    expect(screen.getByRole("group", { name: "Page 3" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Page 4" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Page 3 Page 4" })).toBeNull();
  });
});
