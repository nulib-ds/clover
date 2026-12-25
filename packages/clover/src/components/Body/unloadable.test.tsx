import { act, render, screen, waitFor } from "@testing-library/react";
import React from "react";

import audioJson from "../../fixtures/iiif-cookbook/0002-mvm-audio-v4.json";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import modelJson from "../../fixtures/iiif-cookbook/0608-mvm-3d-v4.json";
import pdfJson from "../../fixtures/mocks/pdf/manifest.json";
import { stubViewport } from "../Canvas/testing/viewport";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";

/*
 * A Timeline's, a Scene's and a PDF's code, which loads as the first of each shows, never
 * comes here: offline, or a file the page's host or its policy keeps back.
 */
vi.mock("../Timeline/Connected", () => {
  throw new Error("It was not loaded.");
});
vi.mock("../Scene/Connected", () => {
  throw new Error("It was not loaded.");
});
vi.mock("../Pdf/PdfView", () => {
  throw new Error("It was not loaded.");
});
vi.mock("../../lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/renderer")>()),
  CanvasRenderer: vi.fn().mockImplementation((host: HTMLElement) => ({
    host,
    setImages: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn(),
    setGestures: vi.fn(),
    setDismiss: vi.fn(),
    dispose: vi.fn(),
    isOpen: false,
    viewLimits: () => ({ atMax: false, atMin: false, atHome: false }),
    invalidate: vi.fn(),
    on: () => () => undefined,
  })),
}));

let viewport: ReturnType<typeof stubViewport>;
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
});
afterEach(() => viewport.restore());

/** One Manifest of a picture, a recording, a model and two PDFs. */
const [pdf] = pdfJson.items;
const mixed = {
  ...modelJson,
  id: "https://example.org/mixed",
  items: [
    bookJson.items[0],
    audioJson.items[0],
    modelJson.items[0],
    pdf,
    { ...pdf, id: "https://example.org/another-pdf" },
  ],
};

describe("Body, whose part for the view could not be loaded", () => {
  let clover: Clover.Clover | undefined;
  const Spy = () => {
    clover = Clover.useClover("Spy").clover;
    return null;
  };
  const body = () => document.querySelector<HTMLElement>(".clover-body")!;
  const view = () =>
    document.querySelector<HTMLElement>(".clover-canvas-viewport");

  it.each([
    ["Timeline", mixed.items[1].id],
    ["Scene", mixed.items[2].id],
  ])(
    "says so in a %s's place, with the focus of the view before it, and gives it to the next",
    async (_, id) => {
      render(
        <Clover.Root iiifContent={mixed as never}>
          <Clover.Body />
          <Spy />
        </Clover.Root>,
      );
      await waitFor(() => expect(view()).not.toBeNull());
      act(() => view()!.focus());
      act(() => clover!.goTo(id));
      expect(body()).toHaveAttribute("aria-busy", "true");
      expect(body()).toHaveFocus();

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("Error loading resource.");
      expect(alert).toHaveFocus();
      expect(alert).toHaveAttribute("tabindex", "-1");
      // It waits no more, so it is no longer busy, and shows no loading mark.
      expect(body()).toHaveAttribute("aria-busy", "false");
      expect(document.querySelector(".clover-loading")).toBeNull();

      act(() => clover!.goTo(mixed.items[0].id));
      expect(view()).toHaveFocus();
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  // A PDF's view is a Canvas's own, whose box waits for it: the Canvas's boundary says so.
  it("says so in a PDF's place, and in the next one's, and gives its focus to the next Canvas's view", async () => {
    // React says each error it catches on the console too.
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Clover.Root iiifContent={mixed as never}>
        <Clover.Body />
        <Spy />
      </Clover.Root>,
    );
    await waitFor(() => expect(view()).not.toBeNull());
    act(() => view()!.focus());
    for (const { id } of mixed.items.slice(3)) {
      act(() => clover!.goTo(id));
      expect(document.body).not.toHaveFocus();
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("Error loading resource.");
      // And why, in the browser's own words.
      expect(alert.querySelector("[lang=en]")).not.toBeEmptyDOMElement();
      expect(alert).toHaveFocus();
      expect(document.querySelector(".clover-loading")).toBeNull();
      expect(body()).toHaveAttribute("aria-busy", "false");
    }
    act(() => clover!.goTo(mixed.items[0].id));
    expect(view()).toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();
    quiet.mockRestore();
  });

  // It would be said of the last one, over the wait for the next.
  it("says no more of it while the next resource loads", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = (iiifContent: unknown) => (
      <Clover.Root iiifContent={iiifContent as never}>
        <Clover.Body />
        <Spy />
      </Clover.Root>
    );
    const { rerender } = render(page(pdfJson));
    const alert = await screen.findByRole("alert");
    act(() => alert.focus());
    rerender(page(bookJson));
    expect(clover!.store.get().status).toBe("loading");
    expect(alert).not.toBeInTheDocument();
    expect(document.body).not.toHaveFocus();
    await waitFor(() =>
      expect(clover!.store.get().manifest?.id).toBe(bookJson.id),
    );
    await waitFor(() =>
      expect(screen.getByTestId("clover-canvas-viewport")).toHaveFocus(),
    );
    quiet.mockRestore();
  });

  // Its code comes, but its resource breaks it as it first renders: the boundary's alert.
  it("says why it broke, too, with the focus that waited on the Body for its code", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.doUnmock("../Timeline/Connected");
    vi.resetModules();
    const { Body, Root, useClover } = await import("../../index");
    const Spy = () => {
      clover = useClover("Spy").clover;
      return null;
    };
    const broken = {
      ...audioJson.items[0],
      get accompanyingContainer() {
        throw new Error("It broke.");
      },
    };
    render(
      <Root
        iiifContent={{ ...mixed, items: [...bookJson.items, broken] } as never}
      >
        <Body />
        <Spy />
      </Root>,
    );
    await waitFor(() => expect(view()).not.toBeNull());
    act(() => view()!.focus());
    act(() => clover!.goTo(broken.id));
    expect(body()).toHaveFocus();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Error loading resource.It broke.");
    expect(alert).toHaveFocus();
    quiet.mockRestore();
  });
});
