import { act, render, screen, waitFor } from "@testing-library/react";
import React from "react";

import Canvas from ".";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import placeholderJson from "../../fixtures/iiif-cookbook/0013-placeholderCanvas.json";
import pdfJson from "../../fixtures/mocks/pdf/manifest.json";
import { p4 } from "../../fixtures/presentation4";
import { decodeContentState } from "../../core/content-state-reader";
import { initCloverI18n } from "../../i18n";
import { useClover } from "../../react/context";
import { Root } from "../Root/Root";
import { fakePdf, stubColumn } from "../Pdf/testing/pdf";
import { stubViewport } from "./testing/viewport";

/*
 * A Canvas that paints a PDF and nothing else is shown by the PDF's own view, in the
 * Canvas's place: by itself, loading its own, and in a Root with no Body around it. What
 * the view does is its own tests' (`Pdf/PdfView.test.tsx`), and which view shows what, the
 * Body's.
 */

/** Each renderer made, in turn, and how it says that its images are drawn. */
let renderers: Record<string, any>[];
vi.mock("../../lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/renderer")>()),
  CanvasRenderer: vi.fn().mockImplementation(() => {
    const listeners: Record<string, () => void> = {};
    const renderer = {
      host: document.createElement("div"),
      setImages: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn(),
      setGestures: vi.fn(),
      setDismiss: vi.fn(),
      dispose: vi.fn(),
      isOpen: false,
      backendKind: "webgl2",
      getBounds: () => ({ x: 0, y: 0, width: 100, height: 100 }),
      fitBounds: vi.fn(),
      viewLimits: () => ({ atMax: false, atMin: false, atHome: false }),
      invalidate: vi.fn(),
      attachNavigator: vi.fn(() => vi.fn()),
      overlays: { container: document.createElement("div"), add: vi.fn() },
      on: (event: string, listener: () => void) => {
        listeners[event] = listener;
        return () => delete listeners[event];
      },
      open: () => act(() => listeners.open()),
    };
    renderers.push(renderer);
    return renderer;
  }),
}));
const engine = vi.hoisted(() => ({ openPdf: vi.fn() }));
vi.mock("../Pdf/engine", () => engine);
/** A page's words are a heading here, at the level its view gives them. */
vi.mock("../Pdf/text/PageWords", async () => {
  const { createElement, useEffect } = await import("react");
  return {
    carry: () => new Map(),
    pageId: ({ id }: { id: string }, index: number) =>
      `${id}-page-${index + 1}`,
    PageWords: ({ page, headingLevel, onWords }: any) => {
      useEffect(() => onWords(true), [onWords]);
      return createElement(`h${headingLevel}`, null, `On ${page.pageNumber}`);
    },
  };
});

let viewport: ReturnType<typeof stubViewport>;
/** What each PDF opened, in turn, is asked by: aborted, the PDF is let go. */
const asked = () =>
  engine.openPdf.mock.calls.map(([{ signal }]) => signal as AbortSignal);
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
  renderers = [];
  engine.openPdf.mockReset();
  engine.openPdf.mockImplementation(async () => fakePdf([[595, 842]]).doc);
});
afterEach(() => viewport.restore());

const picture = p4(bookJson).items[0];
const report = p4(pdfJson).items[0];
/** Another PDF, on a Canvas and at an address of its own. */
const appendix = {
  ...report,
  id: "https://example.org/appendix",
  label: { en: ["The appendix"] },
  items: [
    {
      ...report.items[0],
      items: [
        {
          ...report.items[0].items[0],
          body: [
            {
              id: "https://example.org/appendix.pdf",
              type: "Text",
              format: "application/pdf",
            },
          ],
        },
      ],
    },
  ],
};
const outside = () => screen.getByRole("button", { name: "Outside" });
/** A picture's view, and a PDF's, each once its code is here. */
const image = () => screen.findByTestId("clover-canvas-viewport");
const pages = () => screen.findByTestId("clover-pdf-viewport");
const figures = () => document.querySelectorAll("figure");

describe("Canvas, handed a Canvas that paints a PDF", () => {
  const page = (
    canvas: object,
    props?: React.ComponentProps<typeof Canvas>,
  ) => (
    <>
      <Canvas canvases={[canvas as never]} {...props} />
      <button type="button">Outside</button>
    </>
  );

  it("shows it by the PDF's view, and a picture after it by its renderer, focus going from each to the next", async () => {
    const { rerender } = render(page(picture));
    (await image()).focus();
    rerender(page(report));
    expect(document.body).not.toHaveFocus();
    expect(await pages()).toHaveFocus();
    expect(figures()).toHaveLength(1);
    // Its renderer let go, with the surface it drew on.
    expect(renderers).toHaveLength(1);
    expect(renderers[0].dispose).toHaveBeenCalled();
    await waitFor(() => expect(asked()).toHaveLength(1));

    rerender(page(picture));
    expect(await image()).toHaveFocus();
    expect(figures()).toHaveLength(1);
    expect(renderers).toHaveLength(2);
    expect(asked()[0].aborted).toBe(true);
  });

  it("goes from one PDF to another in the same view, focus staying on it", async () => {
    const { rerender } = render(page(report));
    const column = await pages();
    act(() => column.focus());
    await waitFor(() => expect(asked()).toHaveLength(1));
    rerender(page(appendix));
    expect(await pages()).toBe(column);
    expect(column).toHaveFocus();
    expect(column).toHaveAccessibleName("The appendix");
    await waitFor(() => expect(asked()).toHaveLength(2));
    expect(asked()[0].aborted).toBe(true);
    expect(renderers).toHaveLength(0);
  });

  it("leaves focus where it was put, or on the page, where no view had it", async () => {
    const { rerender } = render(page(picture));
    await image();
    act(() => outside().focus());
    rerender(page(report));
    await pages();
    expect(outside()).toHaveFocus();
    act(() => outside().blur());
    rerender(page(picture));
    await image();
    expect(document.body).toHaveFocus();
  });

  it("names it by the page's own label, else the PDF's, before its Canvas's", async () => {
    const titled = structuredClone(report);
    titled.label = { en: ["The Canvas"] };
    titled.items[0].items[0].body.label = { en: ["The PDF"] };
    const { rerender } = render(page(titled));
    expect(await pages()).toHaveAccessibleName("The PDF");
    rerender(page(titled, { label: "The page's" }));
    expect(await pages()).toHaveAccessibleName("The page's");
  });

  it("hands it the level of its headings, which of its controls to show, and the page's own", async () => {
    const layout = stubColumn();
    try {
      render(
        page(report, {
          headingLevel: 5,
          controls: { open: false },
          children: <button type="button">Mine</button>,
        }),
      );
      expect(
        await screen.findByRole("heading", { name: "On 1", level: 5 }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("link")).toBeNull();
      expect(screen.getByRole("button", { name: "Zoom in" })).toBeVisible();
      expect(screen.getByRole("button", { name: "Mine" })).toBeVisible();
    } finally {
      layout.restore();
    }
  });

  it("reports it as a content state, and the picture after it", async () => {
    const onContentStateChange = vi.fn();
    const props = { manifestId: pdfJson.id, onContentStateChange };
    const { rerender } = render(page(report, props));
    await waitFor(() => expect(onContentStateChange).toHaveBeenCalledTimes(1));
    const [{ encoded }] = onContentStateChange.mock.lastCall!;
    expect(decodeContentState(encoded)).toMatchObject({
      target: { id: report.id, partOf: [{ id: pdfJson.id }] },
    });
    rerender(page(picture, { ...props, manifestId: bookJson.id }));
    await image();
    renderers[0].open();
    await waitFor(() => expect(onContentStateChange).toHaveBeenCalledTimes(2));
  });
});

describe("Canvas, loading a resource that paints a PDF", () => {
  const nothing = { ...bookJson, id: "https://example.org/none", items: [] };
  const page = (iiifContent: unknown) => (
    <Canvas iiifContent={iiifContent as never} />
  );
  const next = {
    ...pdfJson,
    id: "https://example.org/next",
    items: [{ ...pdfJson.items[0], id: "https://example.org/next/canvas" }],
  };

  it("keeps focus on its view from a picture to a PDF, the next one's, what has none, and back", async () => {
    const { rerender } = render(page(bookJson));
    (await image()).focus();
    rerender(page(pdfJson));
    expect(document.body).not.toHaveFocus();
    const column = await pages();
    expect(column).toHaveFocus();
    // Kept up, empty, while the next loads: no renderer is made for the wait.
    rerender(page(next));
    expect(column).toBeInTheDocument();
    expect(column).toHaveAttribute("aria-busy", "true");
    expect(column).toHaveFocus();
    expect(renderers).toHaveLength(1);
    await waitFor(() => expect(asked()).toHaveLength(2));
    expect(await pages()).toBe(column);
    expect(column).toHaveFocus();

    rerender(page(nothing));
    expect(document.body).not.toHaveFocus();
    expect(await screen.findByRole("alert")).toHaveFocus();
    rerender(page(pdfJson));
    expect(document.body).not.toHaveFocus();
    expect(await pages()).toHaveFocus();
    rerender(page(bookJson));
    expect(document.body).not.toHaveFocus();
    expect(await image()).toHaveFocus();
  });

  it("opens at the page a content state names, past its placeholder", async () => {
    const layout = stubColumn();
    const fetched = vi.fn(async () => Response.json(covered));
    const covered = {
      ...pdfJson,
      items: [
        {
          ...pdfJson.items[0],
          placeholderCanvas: placeholderJson.items[0].placeholderCanvas,
        },
      ],
    };
    engine.openPdf.mockImplementation(
      async () =>
        fakePdf([
          [595, 842],
          [595, 842],
          [595, 842],
        ]).doc,
    );
    const source = {
      id: pdfJson.items[0].id,
      type: "Canvas",
      partOf: [{ id: pdfJson.id, type: "Manifest" }],
    };
    try {
      render(
        <Canvas
          iiifContent={
            {
              type: "Annotation",
              motivation: ["contentState"],
              target: { ...source, id: `${source.id}#page=2` },
            } as never
          }
          options={{ request: { fetch: fetched as never } }}
        />,
      );
      await pages();
      expect(screen.getByTestId("clover-pdf")).not.toHaveAttribute(
        "data-placeholder",
      );
      await waitFor(() => expect(screen.getByRole("slider")).toHaveValue("2"));
    } finally {
      layout.restore();
    }
  });

  it("is named by the PDF, before its Canvas and its Manifest", async () => {
    const titled = structuredClone(pdfJson);
    titled.items[0].label = { en: ["The Canvas"] };
    titled.items[0].items[0].items[0].body.label = { en: ["The PDF"] };
    render(page(titled));
    expect(await pages()).toHaveAccessibleName("The PDF");
  });
});

describe("Canvas, in a Root that shows a PDF", () => {
  let clover: ReturnType<typeof useClover>["clover"];
  const Spy = () => {
    clover = useClover().clover;
    return null;
  };
  const region = { x: 10, y: 20, w: 30, h: 40 };
  /** One Manifest of a picture, then a PDF with a placeholder. */
  const mixed = {
    ...bookJson,
    id: "https://example.org/mixed",
    items: [
      bookJson.items[0],
      {
        ...pdfJson.items[0],
        placeholderCanvas: placeholderJson.items[0].placeholderCanvas,
      },
    ],
  };
  const [first, second] = mixed.items;
  const show = () =>
    render(
      <Root iiifContent={mixed as never}>
        <Canvas />
        <Spy />
      </Root>,
    );

  it("keeps focus on its view from a picture to a PDF and back, with no Body around it", async () => {
    show();
    (await image()).focus();
    act(() => clover.goTo(second.id));
    expect(document.body).not.toHaveFocus();
    // Its placeholder first, whose toggle takes the focus its view would.
    await waitFor(() =>
      expect(screen.getByTestId("clover-pdf")).toHaveAttribute(
        "data-placeholder",
        "true",
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId("clover-pdf")).toContainElement(
        document.activeElement as HTMLElement,
      ),
    );
    act(() => clover.goTo(first.id));
    expect(await image()).toHaveFocus();
  });

  it("lets go at once of a link that names it, its region too, and opens past its placeholder", async () => {
    show();
    await image();
    act(() => clover.goTo(second.id));
    const figure = await screen.findByTestId("clover-pdf");
    expect(figure).toHaveAttribute("data-placeholder", "true");
    act(() => clover.goTo(second.id, { region }));
    expect(clover.store.get().target).toBeNull();
    expect(figure).not.toHaveAttribute("data-placeholder");
    // And from another view, it never shows.
    act(() => clover.goTo(first.id));
    act(() => clover.goTo(second.id, { region }));
    expect(clover.store.get().target).toBeNull();
    expect(await screen.findByTestId("clover-pdf")).not.toHaveAttribute(
      "data-placeholder",
    );
  });

  it("holds a link to a page of it until it is there, past its placeholder", async () => {
    const layout = stubColumn();
    try {
      let open!: () => void;
      const opening = new Promise<void>((resolve) => (open = resolve));
      engine.openPdf.mockImplementation(async () => {
        await opening;
        return fakePdf([
          [595, 842],
          [595, 842],
          [595, 842],
        ]).doc;
      });
      show();
      await image();
      act(() => clover.goTo(second.id, { page: 3 }));
      const figure = await screen.findByTestId("clover-pdf");
      expect(figure).not.toHaveAttribute("data-placeholder");
      await waitFor(() => expect(asked()).toHaveLength(1));
      expect(clover.store.get().target).toEqual({
        canvasId: second.id,
        page: 3,
      });
      await act(async () => open());
      await waitFor(() => expect(screen.getByRole("slider")).toHaveValue("3"));
      expect(clover.store.get().target).toBeNull();
    } finally {
      layout.restore();
    }
  });

  it("hands focus on its placeholder's toggle to its view, as a link opens past it", async () => {
    show();
    await image();
    act(() => clover.goTo(second.id));
    const toggle = await screen.findByRole("button", {
      name: "Expand viewer controls",
    });
    act(() => toggle.focus());
    act(() => clover.goTo(second.id, { region }));
    expect(toggle).not.toBeInTheDocument();
    await waitFor(async () => expect(await pages()).toHaveFocus());
  });

  it("frames a link's region in the picture gone to from it, once that is drawn", async () => {
    show();
    await image();
    renderers[0].open();
    act(() => clover.goTo(second.id));
    await screen.findByTestId("clover-pdf");
    act(() => clover.goTo(first.id, { region }));
    await image();
    // The last picture's renderer has gone: it waits for the next one's.
    expect(clover.store.get().target).not.toBeNull();
    expect(renderers).toHaveLength(2);
    renderers[1].open();
    expect(renderers[0].fitBounds).not.toHaveBeenCalled();
    expect(renderers[1].fitBounds).toHaveBeenCalledTimes(1);
    expect(clover.store.get().target).toBeNull();
  });
});
