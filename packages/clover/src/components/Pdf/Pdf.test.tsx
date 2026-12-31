import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PdfProps } from "./Pdf";
import { fakePdf, stubColumn } from "./testing/pdf";
import { stubViewport } from "../Canvas/testing/viewport";
import type { ContentStateOutput } from "../../core/content-state";
import { initCloverI18n } from "../../i18n/config";
import * as Clover from "../../index";
import { useCloverSelector } from "../../react/context";

const engine = vi.hoisted(() => ({ openPdf: vi.fn() }));
vi.mock("./engine", () => engine);
vi.mock("./text/PageWords", () => ({
  carry: () => new Map(),
  pageId: ({ id }: { id: string }, index: number) => `${id}-page-${index + 1}`,
  PageWords: () => null,
}));

const AT = "https://example.org";

/** A Canvas that paints a PDF, or an image. */
const canvasOf = (name: string, body: object = {}, over: object = {}): any => ({
  id: `${AT}/${name}/canvas`,
  type: "Canvas",
  width: 600,
  height: 800,
  label: { en: [`The ${name}`] },
  items: [
    {
      id: `${AT}/${name}/page`,
      type: "AnnotationPage",
      items: [
        {
          id: `${AT}/${name}/painting`,
          type: "Annotation",
          motivation: ["painting"],
          body: [
            {
              id: `${AT}/${name}.pdf`,
              type: "Text",
              format: "application/pdf",
              ...body,
            },
          ],
        },
      ],
    },
  ],
  ...over,
});
const manifestOf = (name: string, ...items: object[]): any => ({
  "@context": "http://iiif.io/api/presentation/4/context.json",
  id: `${AT}/${name}`,
  type: "Manifest",
  label: { en: [`The ${name} Manifest`] },
  items,
});
const STILL = {
  placeholderContainer: {
    ...canvasOf("still", { type: "Image", format: "image/jpeg" }),
    label: undefined,
  },
};

const REPORT = canvasOf("report");
const LETTER = canvasOf("letter");
const PICTURE = canvasOf("picture", {
  id: `${AT}/picture.jpg`,
  type: "Image",
  format: "image/jpeg",
});
const RECORDS = manifestOf("records", PICTURE, REPORT, LETTER);
const PICTURES = manifestOf("pictures", PICTURE);

/** A link to a Canvas, or to a place in it, in the Manifest of the three. */
const linkTo = (canvas: { id: string }, place?: string) => {
  const source = {
    id: canvas.id,
    type: "Canvas",
    partOf: [{ id: RECORDS.id, type: "Manifest" }],
  };
  return {
    id: `${canvas.id}/link`,
    type: "Annotation",
    motivation: ["contentState"],
    target: place
      ? {
          type: "SpecificResource",
          source,
          selector: { type: "FragmentSelector", value: place },
        }
      : source,
  };
};

/** A PDF of five pages. */
const FIVE = Array.from({ length: 5 }, () => [600, 800] as const);

let layout: ReturnType<typeof stubColumn>;
let viewport: ReturnType<typeof stubViewport>;
/** What each address answers with: one that is not here never answers. */
let answers: Record<string, unknown>;
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  layout = stubColumn();
  viewport = stubViewport();
  answers = { [RECORDS.id]: RECORDS };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (address: string) =>
      address in answers
        ? new Response(JSON.stringify(answers[address]))
        : new Promise(() => {}),
    ),
  );
  engine.openPdf.mockReset();
  engine.openPdf.mockImplementation(async () => fakePdf([[600, 800]]).doc);
});
afterEach(() => {
  viewport.restore();
  layout.restore();
  vi.unstubAllGlobals();
});

const figure = () => screen.getByTestId("clover-pdf");
const column = () => screen.getByTestId("clover-pdf-viewport");
/** The page of it in view, of so many. */
const place = () => screen.getByRole("slider").getAttribute("aria-valuetext");
/** Each PDF asked for, in turn. */
const asked = () =>
  engine.openPdf.mock.calls.map(
    ([asked]) => asked as { url: string; signal: AbortSignal; request: object },
  );
/** The PDF shows whose Canvas has this name. */
const shows = async (name: string) => {
  await waitFor(() => expect(column()).toHaveAccessibleName(`The ${name}`));
  await waitFor(() => expect(figure()).toHaveAttribute("data-status", "ready"));
  expect(asked().at(-1)?.url).toBe(`${AT}/${name}.pdf`);
};

describe("Pdf by itself", () => {
  it.each<[string, PdfProps, string]>([
    ["a Canvas", { iiifContent: REPORT }, "report"],
    [
      "a Manifest's first Canvas to paint one",
      { iiifContent: RECORDS },
      "report",
    ],
    ["a Manifest's, by its address", { iiifContent: RECORDS.id }, "report"],
    ["what a content state names", { iiifContent: linkTo(LETTER) }, "letter"],
    [
      "the first, where what a content state names paints none",
      { iiifContent: linkTo(PICTURE) },
      "report",
    ],
    [
      "a Canvas handed to it, before any content",
      { canvas: LETTER, iiifContent: RECORDS },
      "letter",
    ],
  ])("shows %s", async (_, props, name) => {
    render(<Clover.Pdf {...props} />);
    await shows(name);
  });

  it("reads a Presentation 3 Manifest", async () => {
    render(
      <Clover.Pdf
        iiifContent={{
          ...RECORDS,
          "@context": "http://iiif.io/api/presentation/3/context.json",
          items: [
            {
              ...REPORT,
              items: REPORT.items.map((page: any) => ({
                ...page,
                items: page.items.map((each: any) => ({
                  ...each,
                  motivation: "painting",
                  target: REPORT.id,
                  body: each.body[0],
                })),
              })),
            },
          ],
        }}
      />,
    );
    await shows("report");
  });

  it("is named by its Manifest where nothing nearer names it", async () => {
    render(
      <Clover.Pdf
        iiifContent={manifestOf("records", { ...REPORT, label: undefined })}
      />,
    );
    await waitFor(() =>
      expect(column()).toHaveAccessibleName("The records Manifest"),
    );
  });

  it("asks for its resource and its PDF as the page has them asked for", async () => {
    const request = { headers: { "X-Reader": "1" } };
    render(<Clover.Pdf iiifContent={RECORDS.id} options={{ request }} />);
    await shows("report");
    expect(vi.mocked(fetch).mock.calls[0]).toEqual([
      RECORDS.id,
      expect.objectContaining({
        headers: expect.objectContaining(request.headers),
      }),
    ]);
    expect(asked()[0].request).toBe(request);
  });

  // A page that renders often, its request written in place, asked again at each render, and
  // showed nothing while that went on.
  it("asks for its resource once, its request written in place", async () => {
    const page = () => (
      <Clover.Pdf
        iiifContent={RECORDS.id}
        options={{ request: { credentials: "include" } }}
      />
    );
    const { rerender } = render(page());
    rerender(page());
    await shows("report");
    rerender(page());
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  // Presentation 2 names a resource by `@id`: the first stayed as the second was given.
  it("goes from one Presentation 2 object to another", async () => {
    const older = (name: string) => ({
      "@context": "http://iiif.io/api/presentation/2/context.json",
      "@id": `${AT}/${name}`,
      "@type": "sc:Manifest",
      label: name,
      sequences: [
        {
          "@type": "sc:Sequence",
          canvases: [
            {
              "@id": `${AT}/${name}/canvas`,
              "@type": "sc:Canvas",
              label: `The ${name}`,
              width: 600,
              height: 800,
              images: [
                {
                  "@type": "oa:Annotation",
                  motivation: "sc:painting",
                  on: `${AT}/${name}/canvas`,
                  resource: {
                    "@id": `${AT}/${name}.pdf`,
                    "@type": "dctypes:Text",
                    format: "application/pdf",
                  },
                },
              ],
            },
          ],
        },
      ],
    });
    const { rerender } = render(<Clover.Pdf iiifContent={older("report")} />);
    await shows("report");
    rerender(<Clover.Pdf iiifContent={older("letter")} />);
    await shows("letter");
  });

  it("shows nothing where it is given nothing", () => {
    const { container } = render(<Clover.Pdf />);
    expect(container).toBeEmptyDOMElement();
  });

  // Nothing said so while a Manifest loaded: the box stood empty (WCAG 4.1.3).
  it("says that its resource is loading, in the view it will show it in", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<Clover.Pdf iiifContent={`${AT}/slow`} />);
    const view = await screen.findByTestId("clover-pdf-viewport");
    expect(view).toHaveAttribute("aria-busy", "true");
    expect(view).toHaveAccessibleName("PDF");
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(within(figure()).getAllByRole("status")[0]).toHaveTextContent(
      "Loading…",
    );
    vi.useRealTimers();
  });

  it.each<[string, PdfProps]>([
    ["resource with none", { iiifContent: PICTURES }],
    ["Canvas handed to it with none", { canvas: PICTURE }],
  ])("says so of a %s, and gives that the focus", async (_, none) => {
    const { rerender } = render(<Clover.Pdf iiifContent={RECORDS} />);
    await shows("report");
    act(() => column().focus());
    rerender(<Clover.Pdf {...none} />);
    expect(document.body).not.toHaveFocus();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Error loading resource.It has no PDF to show.",
    );
    expect(alert).toHaveFocus();
    expect(asked()[0].signal.aborted).toBe(true);
    expect(screen.queryByTestId("clover-pdf")).toBeNull();
    // And back, to the next one's.
    rerender(<Clover.Pdf iiifContent={LETTER} />);
    expect(column()).toHaveFocus();
    await shows("letter");
    expect(column()).toHaveFocus();
  });

  it("says why its resource could not be loaded", async () => {
    vi.mocked(fetch).mockImplementation(
      async () => new Response("", { status: 404 }),
    );
    render(<Clover.Pdf iiifContent={`${AT}/gone`} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("404");
  });

  it("opens past its placeholder where a content state names a place in it", async () => {
    const covered = manifestOf("records", { ...REPORT, ...STILL }, LETTER);
    answers[RECORDS.id] = covered;
    const { rerender } = render(<Clover.Pdf iiifContent={linkTo(REPORT)} />);
    await waitFor(() => expect(column()).toHaveAccessibleName("The report"));
    expect(figure()).toHaveAttribute("data-placeholder", "true");
    expect(engine.openPdf).not.toHaveBeenCalled();
    rerender(
      <Clover.Pdf
        iiifContent={{
          ...linkTo(REPORT, "xywh=0,0,10,10"),
          id: `${AT}/place`,
        }}
      />,
    );
    await shows("report");
    expect(figure()).not.toHaveAttribute("data-placeholder");
  });

  it("opens at the page a content state names in it, past its placeholder", async () => {
    answers[RECORDS.id] = manifestOf("records", { ...REPORT, ...STILL });
    engine.openPdf.mockImplementation(async () => fakePdf(FIVE).doc);
    const { rerender } = render(
      <Clover.Pdf iiifContent={linkTo(REPORT, "page=4")} />,
    );
    await shows("report");
    expect(figure()).not.toHaveAttribute("data-placeholder");
    expect(place()).toBe("4 / 5");
    rerender(
      <Clover.Pdf
        iiifContent={{ ...linkTo(REPORT, "page=2"), id: `${AT}/second` }}
      />,
    );
    await waitFor(() => expect(place()).toBe("2 / 5"));
  });

  it.each<[string, PdfProps]>([
    ["it loaded", { iiifContent: RECORDS }],
    ["it is handed", { canvas: REPORT, manifestId: RECORDS.id }],
  ])("reports the Canvas %s, within its Manifest", async (_, props) => {
    const heard = vi.fn<(state: ContentStateOutput) => void>();
    render(<Clover.Pdf {...props} onContentStateChange={heard} />);
    await waitFor(() => expect(heard).toHaveBeenCalled());
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard.mock.lastCall![0].json.target).toEqual({
      id: REPORT.id,
      type: "Canvas",
      partOf: [{ id: RECORDS.id, type: "Manifest" }],
    });
  });

  it("goes from a Canvas to another, both handed to it, focus kept", async () => {
    const { rerender } = render(<Clover.Pdf canvas={REPORT} />);
    await shows("report");
    const view = column();
    act(() => view.focus());
    rerender(<Clover.Pdf canvas={LETTER} />);
    expect(asked()[0].signal.aborted).toBe(true);
    expect(view).toHaveFocus();
    await shows("letter");
    expect(column()).toBe(view);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe.each<[string, (iiifContent: object) => React.ReactElement]>([
  [
    "by itself",
    (iiifContent) => <Clover.Pdf iiifContent={iiifContent as any} />,
  ],
  [
    "in a Root",
    (iiifContent) => (
      <Clover.Root iiifContent={iiifContent as any}>
        <Clover.Pdf />
      </Clover.Root>
    ),
  ],
])("Pdf %s, given another resource", (_, page) => {
  const first = manifestOf("first", REPORT);
  const second = manifestOf("second", LETTER);

  it("puts the last away at once, and keeps focus on its view (WCAG 2.4.3)", async () => {
    const { rerender } = render(page(first));
    await waitFor(() => expect(figure()).toBeInTheDocument());
    await shows("report");
    const view = column();
    act(() => view.focus());
    rerender(page(second));
    expect(view).toHaveFocus();
    expect(view).toHaveAttribute("aria-busy", "true");
    expect(view).toHaveAccessibleName("PDF");
    expect(view).toBeEmptyDOMElement();
    expect(asked()[0].signal.aborted).toBe(true);
    await shows("letter");
    expect(column()).toBe(view);
    expect(view).toHaveFocus();
    // From what goes with the last, its Open, to the view; a control stays.
    const open = screen.getByRole("link", { name: "Open The letter" });
    act(() => open.focus());
    rerender(page(first));
    expect(view).toHaveFocus();
    await shows("report");
    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    act(() => zoomIn.focus());
    rerender(page(second));
    expect(zoomIn).toHaveFocus();
    await shows("letter");
    expect(zoomIn).toHaveFocus();
  });
});

describe("Pdf in a Root", () => {
  const Go = ({ to }: { to: { id: string } }) => {
    const { goTo } = Clover.useNavigation();
    return <button onClick={() => goTo(to.id)}>{to.id}</button>;
  };
  const go = (to: { id: string }) =>
    fireEvent.click(screen.getByRole("button", { name: to.id }));

  it("shows the Root's view where that is a PDF, and nothing for any other", async () => {
    render(
      <Clover.Root iiifContent={RECORDS}>
        <Go to={PICTURE} />
        <Go to={LETTER} />
        <div data-testid="box">
          <Clover.Pdf />
        </div>
      </Clover.Root>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("box")).toBeEmptyDOMElement(),
    );
    go(LETTER);
    await shows("letter");
    go(PICTURE);
    expect(screen.getByTestId("box")).toBeEmptyDOMElement();
    expect(asked()[0].signal.aborted).toBe(true);
    go(LETTER);
    await shows("letter");
  });

  it("hands focus on to the Body beside it as the view turns to one that is no PDF (WCAG 2.4.3)", async () => {
    render(
      <Clover.Root iiifContent={RECORDS}>
        <Go to={PICTURE} />
        <Go to={REPORT} />
        <Clover.Body />
        <div data-testid="box">
          <Clover.Pdf />
        </div>
      </Clover.Root>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("box")).toBeEmptyDOMElement(),
    );
    go(REPORT);
    const box = within(screen.getByTestId("box"));
    const view = await box.findByTestId("clover-pdf-viewport");
    act(() => view.focus());
    go(PICTURE);
    expect(view).not.toBeInTheDocument();
    expect(
      document.querySelector(".clover-body .clover-canvas-viewport"),
    ).toHaveFocus();
  });

  it("goes with the Root's request and language, or its own first", async () => {
    const request = { headers: { "X-Reader": "1" } };
    const labeled = manifestOf("records", {
      ...REPORT,
      label: { en: ["The report"], fr: ["Le rapport"] },
    });
    const page = (props: PdfProps) => (
      <Clover.Root iiifContent={labeled} language="fr" request={request}>
        <Clover.Pdf {...props} />
      </Clover.Root>
    );
    const { rerender } = render(page({}));
    await waitFor(() => expect(asked()).toHaveLength(1));
    expect(asked()[0].request).toBe(request);
    expect(column()).toHaveAccessibleName("Le rapport");
    const own = { headers: { "X-Reader": "2" } };
    rerender(page({ language: "en", options: { request: own } }));
    await waitFor(() => expect(asked()).toHaveLength(2));
    expect(asked()[1].request).toBe(own);
    expect(column()).toHaveAccessibleName("The report");
  });

  it("opens past its placeholder where a link names it, and lets the link go", async () => {
    const covered = manifestOf("records", { ...REPORT, ...STILL }, LETTER);
    answers[RECORDS.id] = covered;
    const Target = () => (
      <output>{useCloverSelector((state) => state.target)?.canvasId}</output>
    );
    const page = (iiifContent: object) => (
      <Clover.Root iiifContent={iiifContent as any}>
        <Go to={REPORT} />
        <Go to={LETTER} />
        <Target />
        <Clover.Pdf />
      </Clover.Root>
    );
    const { rerender } = render(page(linkTo(REPORT, "xywh=0,0,10,10")));
    await shows("report");
    expect(figure()).not.toHaveAttribute("data-placeholder");
    expect(document.querySelector("output")).toBeEmptyDOMElement();
    // For good: back at it, it is still open.
    go(LETTER);
    await shows("letter");
    go(REPORT);
    await shows("report");
    // Where no link names it, its placeholder comes first.
    rerender(page({ ...covered, id: `${AT}/other` }));
    await waitFor(() => expect(column()).toHaveAccessibleName("The report"));
    expect(document.querySelector("output")).toBeEmptyDOMElement();
  });

  it("goes to a page that a link names, or an annotation picked, and lets each go once it is there", async () => {
    let clover!: ReturnType<typeof Clover.useClover>["clover"];
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    let open!: () => void;
    const opening = new Promise<void>((resolve) => (open = resolve));
    engine.openPdf.mockImplementation(async () => {
      await opening;
      return fakePdf(FIVE).doc;
    });
    const NOTE = `${AT}/note`;
    render(
      <Clover.Root
        iiifContent={linkTo(REPORT, "page=4") as any}
        annotations={{
          id: `${AT}/notes`,
          type: "AnnotationPage",
          items: [
            {
              id: NOTE,
              type: "Annotation",
              motivation: "commenting",
              body: { type: "TextualBody", value: "A note" },
              target: `${REPORT.id}#page=2`,
            },
          ],
        }}
      >
        <Spy />
        <Clover.Pdf />
      </Clover.Root>,
    );
    await waitFor(() => expect(asked()).toHaveLength(1));
    const target = () => clover.store.get().target;
    // Held until there are pages to go to.
    expect(target()).toEqual({ canvasId: REPORT.id, page: 4 });
    await act(async () => open());
    await shows("report");
    expect(place()).toBe("4 / 5");
    expect(target()).toBeNull();

    act(() => clover.selectAnnotation(NOTE));
    expect(place()).toBe("2 / 5");
    expect(target()).toBeNull();
    // At rest there, it says so; scrolled away from, it is gone to as it is picked again.
    await waitFor(() =>
      expect(screen.getAllByRole("status")[0]).toHaveTextContent("2 / 5"),
    );
    await act(async () => {
      column().scrollTop = 0;
    });
    await waitFor(() => expect(place()).toBe("1 / 5"));
    act(() => clover.selectAnnotation(NOTE));
    expect(place()).toBe("2 / 5");
  });

  it("hands focus on its placeholder's button to its view, as a link opens past it (WCAG 2.4.3)", async () => {
    const Region = () => {
      const { clover } = Clover.useClover("Region");
      const region = { x: 0, y: 0, w: 10, h: 10 };
      return (
        <button onClick={() => clover.goTo(REPORT.id, { region })}>
          A region
        </button>
      );
    };
    render(
      <Clover.Root iiifContent={manifestOf("records", { ...REPORT, ...STILL })}>
        <Region />
        <Clover.Pdf />
      </Clover.Root>,
    );
    const button = await screen.findByRole("button", {
      name: "Expand viewer controls",
    });
    act(() => button.focus());
    fireEvent.click(screen.getByRole("button", { name: "A region" }));
    expect(button).not.toBeInTheDocument();
    expect(column()).toHaveFocus();
    await shows("report");
    expect(column()).toHaveFocus();
  });

  it("shows what it is given in place of the Root's view, once it is", async () => {
    const page = (props: PdfProps) => (
      <Clover.Root iiifContent={manifestOf("first", REPORT)}>
        <Clover.Pdf {...props} />
      </Clover.Root>
    );
    const { rerender } = render(page({}));
    await shows("report");
    rerender(page({ iiifContent: LETTER }));
    await shows("letter");
    rerender(page({}));
    await shows("report");
  });
});
