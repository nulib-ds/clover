import { configure, screen, waitFor } from "@testing-library/react";
import React, { Suspense, lazy, useLayoutEffect, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

import { stubViewport } from "./components/Canvas/testing/viewport";
import bookJson from "./fixtures/iiif-cookbook/0009-book-1.json";
import pdfJson from "./fixtures/mocks/pdf/manifest.json";
import { initCloverI18n } from "./i18n";
import * as Clover from "./index";

/*
 * A page a server drew (`ssr.test.tsx`), taken up in the browser: what each part draws first
 * is what the server drew, whatever has come since, or React throws the page's own away,
 * draws the part again, and says so.
 */

vi.mock("./lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./lib/renderer")>()),
  CanvasRenderer: vi.fn(() => ({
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
    on: () => () => undefined,
  })),
}));

// A PDF that never opens: its view is there, and waits.
vi.mock("./components/Pdf/engine", () => ({
  openPdf: () => new Promise(() => undefined),
}));

// The parts' code is a good deal to read, and a busy machine is slow.
configure({ asyncUtilTimeout: 30_000 });

/** What React says, in the console and to the page, but for its warning below. */
let said: string[];
/*
 * React 18 warns of the layout effects a window selects (`useIsomorphicLayoutEffect`),
 * which no server has: this one draws where jsdom gives a window.
 */
const ON_THE_SERVER = /useLayoutEffect does nothing on the server/;
/*
 * React's own turns, as on a page: in `act` nothing waits, and what a page takes up when it
 * has nothing else to do would be taken up at once.
 */
const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let viewport: ReturnType<typeof stubViewport>;
let roots: ReturnType<typeof hydrateRoot>[];
beforeEach(() => {
  environment.IS_REACT_ACT_ENVIRONMENT = false;
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
  said = [];
  roots = [];
  vi.spyOn(console, "error").mockImplementation((...words) => {
    const message = words.map(String).join(" ");
    if (!ON_THE_SERVER.test(message)) said.push(message);
  });
});
afterEach(() => {
  roots.forEach((root) => root.unmount());
  document.body.replaceChildren();
  viewport.restore();
  vi.restoreAllMocks();
  environment.IS_REACT_ACT_ENVIRONMENT = true;
});

const after = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** What a server whose code has all come sends of it: asked twice, as the first starts it. */
async function served(element: React.ReactElement) {
  renderToString(element);
  await after(50);
  const page = document.createElement("div");
  page.innerHTML = renderToString(element);
  expect(page.innerHTML).not.toContain("<!--$!-->");
  document.body.append(page);
  return page;
}

/** Takes up what the server sent, React saying what it could not. */
const hydrate = (page: HTMLElement, element: React.ReactElement) =>
  roots.push(
    hydrateRoot(page, element, {
      onRecoverableError: (error) => said.push(String(error)),
    }),
  );

/** A PDF's view, in that page. */
const viewIn = (page: HTMLElement) =>
  waitFor(() => expect(page.querySelector("figure.clover-pdf")).not.toBeNull());

describe("a page from a server, taken up in the browser", () => {
  /*
   * As a framework's page has it, whose server waits for a part's code: the browser's comes
   * once the Root around the part has loaded, and the server drew the part before that.
   */
  it("takes up a part whose code comes late as the server drew it, though its Root has loaded since", async () => {
    // One that asks the Root for its Manifest, as a page's own part does, and one of Clover's.
    const Part = () => (
      <section data-testid="part">
        {Clover.useManifest()?.type ?? "Nothing yet"}
        <Clover.Label as="h2" />
      </section>
    );
    const root = (part: React.ReactNode) => (
      <Clover.Root iiifContent={bookJson} data-testid="root">
        <Clover.Split>
          <Clover.SplitPane min="16rem">
            <Suspense fallback={null}>{part}</Suspense>
          </Clover.SplitPane>
          <Clover.SplitHandle />
          <Clover.SplitPane size="24rem">The Panel</Clover.SplitPane>
        </Clover.Split>
      </Clover.Root>
    );
    const page = await served(root(<Part />));
    const drawn = screen.getByTestId("part");
    let come = () => {};
    const code = new Promise<void>((done) => (come = done));
    const Late = lazy(() => code.then(() => ({ default: Part })));
    hydrate(page, root(<Late />));
    await waitFor(() =>
      expect(screen.getByTestId("root")).toHaveAttribute(
        "data-status",
        "ready",
      ),
    );
    come();
    await screen.findByRole("heading", { name: "Simple Manifest - Book" });
    expect(said).toEqual([]);
    // The server's own, never one made in its place.
    expect(screen.getByTestId("part")).toBe(drawn);
  });

  // A server never has its view's code, which loads as the page asks for it.
  it("takes up a second PDF as the first was, though its view's code has come", async () => {
    const pdf = <Clover.Canvas canvases={pdfJson.items as never} />;
    const [one, two] = [await served(pdf), await served(pdf)];
    hydrate(one, pdf);
    await viewIn(one);
    hydrate(two, pdf);
    await viewIn(two);
    expect(said).toEqual([]);
  }, 60_000);

  /*
   * A server's page is taken up when nothing else is to be done, and what an effect sets
   * then waits as long: each render meanwhile passes it over. The bar's value, a new object
   * each time it was asked for, was then never the last one, and the bar was drawn again,
   * and again, for as long as the page was open.
   */
  it("settles a Split's bar, whatever changes as the page is taken up", async () => {
    function Page() {
      const [name, setName] = useState("Before");
      useLayoutEffect(() => setName("After"), []);
      return (
        <Clover.Split aria-label={name} float={false}>
          <Clover.SplitPane min="16rem">The Body</Clover.SplitPane>
          <Clover.SplitHandle />
          <Clover.SplitPane size="24rem">The Panel</Clover.SplitPane>
        </Clover.Split>
      );
    }
    const page = (
      <Suspense fallback={null}>
        <Page />
      </Suspense>
    );
    const host = await served(page);
    const measured = vi.spyOn(Element.prototype, "getBoundingClientRect");
    hydrate(host, page);
    await after(300);
    expect(screen.getByLabelText("After")).toBeInTheDocument();
    expect(measured.mock.calls.length).toBeGreaterThan(0);
    expect(measured.mock.calls.length).toBeLessThan(100);
    expect(screen.getByRole("separator")).toHaveAttribute("aria-valuenow");
    expect(said).toEqual([]);
  });
});
