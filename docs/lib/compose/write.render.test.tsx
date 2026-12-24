// The stand-ins jsdom needs to draw Clover, as the package's own tests have them.
import "../../../packages/clover/src/setupBrowser";

import * as Clover from "@nulib/clover";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DrawnLayout } from "docs/components/Clover4/DrawnLayout";
import { checkLayout } from "./layout";
import { compose } from "./write";

/*
 * The module React's code is, run as it was written and drawn with the package itself:
 * what a person gets who saves `clover_compose_layout`'s answer as a file. `write.test.ts`
 * holds what the code says; this holds that a component saved from it works, where what
 * it says is a part's state: the section a Panel opens on, the Canvas a Root opens on.
 */

/** What a written module imports, as a page that saved it has them. */
const MODULES: Record<string, unknown> = {
  react: React,
  "react/jsx-runtime": jsxRuntime,
  "@nulib/clover": Clover,
  "@nulib/clover/styles.css": {},
  // The layout's own, which a page saves beside it.
  "./clover-layout.css": {},
};

/** The component a layout's React code exports, the module run whole. */
function componentOf(layout: unknown) {
  const written = compose(layout, "react");
  if (!written.ok) throw new Error(JSON.stringify(written.issues));
  const { outputText } = ts.transpileModule(written.code, {
    fileName: "CloverLayout.tsx",
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  });
  // What CommonJS hands a module as it runs: `require`, and its `module` and `exports`.
  const saved = { exports: {} as { default?: React.ComponentType } };
  new Function("require", "module", "exports", outputText)(
    (name: string) => {
      if (!(name in MODULES)) throw new Error(`The module imports ${name}.`);
      return MODULES[name];
    },
    saved,
    saved.exports,
  );
  return { Layout: saved.exports.default!, code: written.code };
}

const canvas = (place: number) => ({
  id: `https://example.org/canvas/${place}`,
  type: "Canvas",
  label: { en: [`Page ${place}`] },
  width: 100,
  height: 100,
  items: [],
});

/*
 * A letter of three pages, with a Range: About and Contents have data. Given whole, as
 * JSON, so the module declares it and nothing is fetched.
 */
const LETTER = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: "https://example.org/manifest",
  type: "Manifest",
  label: { en: ["A letter"] },
  summary: { en: ["Written in 1849."] },
  items: [canvas(1), canvas(2), canvas(3)],
  structures: [
    {
      id: "https://example.org/range/1",
      type: "Range",
      label: { en: ["The first part"] },
      items: [{ id: canvas(1).id, type: "Canvas" }],
    },
  ],
};

/*
 * How long a first load may take: a section's own module loads as it first opens, as the
 * package's tests allow for theirs.
 */
const LOADED = { timeout: 4000 };

beforeEach(() => Clover.initCloverI18n({ lng: "en" }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("React's code, saved and drawn", () => {
  it("opens a Panel on the section a layout names, and shows another as its tab is chosen, by pointer or by key", async () => {
    const { Layout, code } = componentOf({
      resource: LETTER,
      parts: [
        {
          part: "Panel",
          props: { sections: ["about", "contents"], value: "contents" },
        },
      ],
    });
    expect(code).toContain('defaultValue="contents"');
    render(<Layout />);
    const contents = await screen.findByRole(
      "tab",
      { name: "Contents" },
      LOADED,
    );
    const about = screen.getByRole("tab", { name: "About" });
    // Where the layout says, never the first.
    expect(contents).toHaveAttribute("aria-selected", "true");
    expect(about).toHaveAttribute("aria-selected", "false");
    await waitFor(
      () =>
        expect(
          screen.getByRole("tabpanel", { name: "Contents" }),
        ).toHaveTextContent("The first part"),
      LOADED,
    );

    fireEvent.click(about);
    expect(about).toHaveAttribute("aria-selected", "true");
    expect(contents).toHaveAttribute("aria-selected", "false");
    await waitFor(
      () =>
        expect(
          screen.getByRole("tabpanel", { name: "About" }),
        ).toHaveTextContent("Written in 1849."),
      LOADED,
    );

    // By key: an arrow moves to the next tab and shows it (WCAG 2.1.1).
    about.focus();
    fireEvent.keyDown(about, { key: "ArrowRight" });
    expect(contents).toHaveFocus();
    expect(contents).toHaveAttribute("aria-selected", "true");
    expect(about).toHaveAttribute("aria-selected", "false");
  });

  it("opens a Root on the Canvas a layout names, and moves to another as it is chosen", async () => {
    const { Layout, code } = componentOf({
      resource: LETTER,
      root: { canvasId: canvas(2).id },
      parts: [{ part: "Position" }, { part: "Previous" }, { part: "Next" }],
    });
    expect(code).toContain(`defaultCanvasId="${canvas(2).id}"`);
    render(<Layout />);
    const next = await screen.findByRole("button", { name: "Next" }, LOADED);
    const position = document.querySelector(".clover-pager-position");
    expect(position).toHaveTextContent("Item 2 of 3");

    fireEvent.click(next);
    expect(position).toHaveTextContent("Item 3 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(position).toHaveTextContent("Item 1 of 3");
  });

  it("opens on Search where the layout runs a search, as a Panel does for one started outside it", async () => {
    /*
     * React's Panel holds its own section, so a search opens Search ahead of where it was
     * to open, as it says what was come for (Mat, 2026-10-26), and its element does the
     * same (Mat, 2026-12-19: "Match React").
     */
    const SEARCH = "https://example.org/search";
    const fetched = vi.fn(
      async (address: unknown) =>
        new Response(
          JSON.stringify({
            "@context": "http://iiif.io/api/search/2/context.json",
            id: String(address),
            type: "AnnotationPage",
            items: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", fetched);
    const { Layout, code } = componentOf({
      resource: {
        ...LETTER,
        service: [{ id: SEARCH, type: "SearchService2" }],
      },
      root: { searchQuery: "ink" },
      parts: [
        {
          part: "Panel",
          props: { sections: ["about", "search"], value: "about" },
        },
      ],
    });
    expect(code).toContain('searchQuery="ink"');
    expect(code).toContain('defaultValue="about"');
    render(<Layout />);
    const search = await screen.findByRole("tab", { name: "Search" }, LOADED);
    const about = screen.getByRole("tab", { name: "About" });
    await waitFor(
      () => expect(search).toHaveAttribute("aria-selected", "true"),
      LOADED,
    );
    // The search it ran, answered: nothing else was asked of the network.
    const field = await screen.findByRole("search", {}, LOADED);
    expect(
      await within(field).findByText("No results", {}, LOADED),
    ).toBeInTheDocument();
    expect(fetched.mock.calls.map(([address]) => String(address))).toEqual([
      `${SEARCH}?q=ink`,
    ]);

    // And About as it is chosen: the section is the Panel's own to hold.
    fireEvent.click(about);
    expect(about).toHaveAttribute("aria-selected", "true");
    expect(search).toHaveAttribute("aria-selected", "false");
  });

  it("closes a closable Panel by its close button, as its element does", async () => {
    const { Layout, code } = componentOf({
      resource: LETTER,
      parts: [
        { part: "Panel", props: { sections: ["about"], closable: true } },
      ],
    });
    expect(code).not.toContain("closable");
    const { container } = render(<Layout />);
    const close = await screen.findByRole(
      "button",
      { name: "Close information panel" },
      LOADED,
    );
    const panel = container.querySelector(".clover-panel")!;
    expect(panel).not.toHaveAttribute("hidden");
    fireEvent.click(close);
    expect(panel).toHaveAttribute("hidden");
  });

  it("expands an Inset as it is pressed", async () => {
    const { Layout } = componentOf({
      resource: LETTER,
      parts: [
        {
          part: "Inset",
          props: { label: "Expand thumbnail" },
          children: [{ part: "Label" }],
        },
      ],
    });
    const { container } = render(<Layout />);
    const expand = await screen.findByRole(
      "button",
      { name: "Expand thumbnail" },
      LOADED,
    );
    expect(expand).toHaveAttribute("id", "inset-expand");
    expect(container.querySelector(".clover-inset")).toBeInTheDocument();
    fireEvent.click(expand);
    // Expanded: what it holds as it is, with no box and no buttons.
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Expand thumbnail" }),
      ).not.toBeInTheDocument(),
    );
    expect(container.querySelector(".clover-inset")).not.toBeInTheDocument();
  });

  it("opens what a ReadMore holds, however many a layout puts there, as the docs' own drawing does", async () => {
    // jsdom lays nothing out: the text of each element runs past its box, as cut short.
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
    const opens = async (ui: React.ReactElement, words: string) => {
      const { container, unmount } = render(ui);
      const more = await screen.findByRole(
        "button",
        { name: "Read more" },
        LOADED,
      );
      const text = container.querySelector(".clover-read-more > :first-child")!;
      expect(text).toHaveTextContent(words);
      // Its button names the element it opens, and says whether it has (WCAG 4.1.2).
      expect(more).toHaveAttribute("aria-controls", text.id);
      expect(more).toHaveAttribute("aria-expanded", "false");
      fireEvent.click(more);
      expect(text).toHaveAttribute("data-read-more", "open");
      expect(screen.getByRole("button", { name: "Read less" })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      unmount();
    };
    const value = (words: string) => ({
      part: "Value",
      props: { value: words, className: "note" },
    });
    for (const [children, words] of [
      [[value("In brown ink. "), value("Sealed.")], "In brown ink. Sealed."],
      [[value("In brown ink.")], "In brown ink."],
      // One that waits for the resource, so its text comes after the first render.
      [[{ part: "Label" }], "A letter"],
      [[{ element: "div", children: [{ part: "Label" }] }], "A letter"],
    ] as [unknown[], string][]) {
      const layout = {
        resource: LETTER,
        parts: [{ part: "ReadMore", children }],
      };
      const { Layout } = componentOf(layout);
      await opens(<Layout />, words);
      await opens(
        <DrawnLayout
          layout={checkLayout(layout).layout!}
          loaded={{ clover: Clover as unknown as Record<string, unknown> }}
          url={JSON.stringify(LETTER)}
        />,
        words,
      );

      // And HTML's gives its element one too, of several the one with all in it.
      const html = compose(layout, "html");
      if (!html.ok) throw new Error(JSON.stringify(html.issues));
      const page = new DOMParser().parseFromString(html.code, "text/html");
      const [only, ...others] =
        page.querySelector("clover-read-more")!.children;
      expect(others).toEqual([]);
      if (children.length > 1)
        expect(only.children).toHaveLength(children.length);
    }
  });
});
