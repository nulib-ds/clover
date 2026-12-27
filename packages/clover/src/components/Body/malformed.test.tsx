import { act, render, screen, waitFor } from "@testing-library/react";
import React from "react";

import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import { p4 } from "../../fixtures/presentation4";
import { stubViewport } from "../Canvas/testing/viewport";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";

const setImages = vi.hoisted(() => vi.fn());
vi.mock("../../lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/renderer")>()),
  CanvasRenderer: vi.fn().mockImplementation(() => ({
    host: document.createElement("div"),
    setImages: setImages.mockResolvedValue(undefined),
    clear: vi.fn(),
    setGestures: vi.fn(),
    setDismiss: vi.fn(),
    dispose: vi.fn(),
    isOpen: false,
    backendKind: "webgl2",
    getBounds: () => ({ x: 0, y: 0, width: 100, height: 100 }),
    viewLimits: () => ({ atMax: false, atMin: false, atHome: false }),
    invalidate: vi.fn(),
    attachNavigator: vi.fn(() => vi.fn()),
    overlays: {
      container: document.createElement("div"),
      add: vi.fn(() => vi.fn()),
    },
    on: () => () => undefined,
  })),
}));

let viewport: ReturnType<typeof stubViewport>;
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  setImages.mockClear();
  viewport = stubViewport();
});
afterEach(() => viewport.restore());

/*
 * Presentation 4 is read as it comes, whatever its lists hold: what is no page or no
 * annotation once threw as its view was gone to, and took the whole Root.
 */
describe("a Canvas whose pages are not all as IIIF has them", () => {
  const book = p4(bookJson);
  const [first, second] = book.items;
  const [painting] = second.items[0].items;
  const note = {
    id: "https://example.org/note",
    type: "Annotation",
    motivation: ["commenting"],
    body: { type: "TextualBody", value: "A note on the page" },
    target: { id: second.id, type: "Canvas" },
  };
  const page = (items: unknown) => ({
    id: "https://example.org/notes",
    type: "AnnotationPage",
    items,
  });

  it.each<[string, (good: object) => unknown]>([
    ["a null for a page", (good) => [null, page([good])]],
    ["a null for an annotation", (good) => [page([null, good])]],
    ["an annotation for a page's list", (good) => [page(good)]],
    ["a page for the list of them", (good) => page([good])],
  ])("is shown, with what it says, given %s", async (shape, given) => {
    let clover: Clover.Clover | undefined;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return <i data-testid="downloads">{String(Clover.useHasDownloads())}</i>;
    };
    render(
      <Clover.Root
        print
        iiifContent={{
          ...book,
          id: `https://example.org/${shape}`,
          items: [
            first,
            { ...second, items: given(painting), annotations: given(note) },
          ],
        }}
      >
        <Clover.Body />
        <Clover.Items />
        <Clover.Annotations scope="view" />
        <Clover.Transcript />
        <Spy />
      </Clover.Root>,
    );
    await waitFor(() => expect(setImages).toHaveBeenCalled());
    act(() => clover!.goTo(second.id));
    await waitFor(() =>
      expect(setImages).toHaveBeenLastCalledWith(
        [expect.objectContaining({ url: painting.body.id })],
        expect.anything(),
      ),
    );
    expect(await screen.findByText("A note on the page")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("downloads")).toHaveTextContent("true");
  });

  /** The page of the note, as it is fetched. */
  const request = {
    fetch: async () =>
      new Response(
        JSON.stringify({
          "@context": "http://iiif.io/api/presentation/4/context.json",
          ...page([note]),
        }),
      ),
  };
  const named = page(undefined);

  it.each<[string, unknown]>([
    ["beside a null", [null, named]],
    ["for the list of them", named],
  ])("has a page it only names, %s, fetched and read", async (_, pages) => {
    render(
      <Clover.Root
        request={request}
        iiifContent={{ ...book, items: [{ ...second, annotations: pages }] }}
      >
        <Clover.Body />
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    expect(await screen.findByText("A note on the page")).toBeInTheDocument();
  });
});
