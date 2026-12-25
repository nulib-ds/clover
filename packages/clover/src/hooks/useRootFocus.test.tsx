/*
 * Focus in a Root as its resource or its view changes (WCAG 2.4.3; N85): what it was on goes,
 * and it was left on the page. Where the resource changes under a Body, `Body.test.tsx`.
 */
import {
  act,
  configure,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React from "react";

import audioJson from "../fixtures/iiif-cookbook/0002-mvm-audio-v4.json";
import bookJson from "../fixtures/iiif-cookbook/0009-book-1.json";
import modelJson from "../fixtures/iiif-cookbook/0608-mvm-3d-v4.json";
import pdfJson from "../fixtures/mocks/pdf/manifest.json";
import * as Clover from "../index";
import { initCloverI18n } from "../i18n";
import { stubViewport } from "../components/Canvas/testing/viewport";
import { fakePdf } from "../components/Pdf/testing/pdf";

vi.mock("../lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/renderer")>()),
  CanvasRenderer: vi.fn().mockImplementation(() => ({
    host: document.createElement("div"),
    setImages: vi.fn().mockResolvedValue(undefined),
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
    overlays: { container: document.createElement("div"), add: vi.fn() },
    on: () => () => undefined,
  })),
}));
/** The Scene's 3D drawing, without WebGL, as the Scene's own tests stand it in. */
vi.mock("../components/Scene/cloverEngine", () => ({
  createEngine: () => ({
    load: vi.fn().mockResolvedValue({ center: [0, 0, 0], radius: 1 }),
    draw: vi.fn(),
    resize: vi.fn(),
    dispose: vi.fn(),
  }),
}));

/** A PDF of one page with no words on it, as its view's own tests stand it in. */
vi.mock("../components/Pdf/engine", () => ({
  openPdf: async () => fakePdf([[595, 842]]).doc,
}));
vi.mock("../components/Pdf/text/PageWords", () => ({
  carry: () => new Map(),
  pageId: () => "page",
  PageWords: () => null,
}));

/** What the Root is given: one of each kind, all of them in one, and one that will not load. */
const mixed = {
  ...modelJson,
  id: "https://example.org/mixed",
  items: [
    bookJson.items[0],
    audioJson.items[0],
    modelJson.items[0],
    pdfJson.items[0],
  ],
};
const missing = "https://example.org/missing.json";
const fetch = async () => new Response("", { status: 404 });

let clover: Clover.Clover;
const Spy = () => {
  clover = Clover.useClover("Spy").clover;
  return null;
};
const page = (iiifContent: unknown, parts: React.ReactNode) => (
  <>
    <Clover.Root iiifContent={iiifContent as never} request={{ fetch }}>
      {parts}
      <Spy />
    </Clover.Root>
    <button type="button">Outside</button>
  </>
);
const root = () => document.querySelector(".clover-root")!;
const view = () =>
  document.querySelector<HTMLElement>(".clover-canvas-viewport");
const option = () => screen.getAllByRole("option")[0];
const status = (is: string) =>
  waitFor(() => expect(clover.store.get().status).toBe(is));

/** Each time something changed on the page and left focus on the page itself. */
const lost = vi.fn();
const watch = new MutationObserver(() => {
  if (document.activeElement === document.body) lost();
});
/** From here, focus on the page itself counts as lost. */
const focus = (element: HTMLElement) => {
  act(() => element.focus());
  watch.takeRecords();
  lost.mockClear();
  watch.observe(document.body, { childList: true, subtree: true });
};

// The first of a kind loads its code, slowly on a busy machine.
configure({ asyncUtilTimeout: 20_000 });
vi.setConfig({ testTimeout: 30_000 });

let viewport: ReturnType<typeof stubViewport>;
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
});
afterEach(() => {
  watch.disconnect();
  viewport.restore();
});

/** A Body only while there is a Manifest to show, as a page may have it. */
const LateBody = () => (Clover.useManifest() ? <Clover.Body /> : null);

describe("Focus in a Root with no Body", () => {
  it.each([
    ["Canvas", <Clover.Canvas key="part" />, bookJson],
    ["Timeline", <Clover.Timeline key="part" />, audioJson],
    ["Scene", <Clover.Scene key="part" />, modelJson],
    ["Body", <LateBody key="part" />, bookJson],
  ] as const)(
    "waits on the Root where a %s by itself goes, for its next view",
    async (_, part, resource) => {
      const { rerender } = render(page(resource, part));
      await waitFor(() => expect(view()).toBeInTheDocument());
      expect(root()).not.toHaveAttribute("tabindex");
      focus(view()!);

      rerender(page(missing, part));
      await status("error");
      expect(view()).toBeNull();
      expect(root()).toHaveFocus();

      rerender(page(resource, part));
      await status("ready");
      await waitFor(() => expect(view()).toHaveFocus());
      expect(lost).not.toHaveBeenCalled();
      // It is no stop, nor what a press takes focus to, once focus has gone on.
      expect(root()).not.toHaveAttribute("tabindex");
    },
  );

  it("goes to the part that shows the next view, of another kind", async () => {
    const parts = (
      <>
        <Clover.Timeline />
        <Clover.Scene />
      </>
    );
    render(page(mixed, parts));
    await status("ready");
    act(() => clover.goTo(mixed.items[1].id));
    await waitFor(() => expect(view()).toBeInTheDocument());
    focus(view()!);
    // The Scene's code is on its way, and it shows nothing yet.
    act(() => clover.goTo(mixed.items[0].id));
    expect(view()).toBeNull();
    expect(root()).toHaveFocus();
    act(() => clover.goTo(mixed.items[2].id));
    await waitFor(() => expect(view()).toHaveFocus());
    expect(view()).toHaveAccessibleName("A Scene");
    expect(lost).not.toHaveBeenCalled();
  });

  it("goes from a list to the next one's stop", async () => {
    const list = <Clover.Items layout="grid" />;
    const { rerender } = render(page(bookJson, list));
    await status("ready");
    const last = screen.getAllByRole("option").at(-1)!;
    focus(last);
    rerender(page({ ...bookJson, id: "https://example.org/next" }, list));
    expect(last).not.toBeInTheDocument();
    expect(root()).toHaveFocus();
    await status("ready");
    expect(option()).toHaveFocus();
    expect(lost).not.toHaveBeenCalled();
  });

  it("stays where it was put meanwhile, and on the page where nothing in the Root had it", async () => {
    const list = <Clover.Items layout="grid" />;
    const { rerender } = render(page(bookJson, list));
    await status("ready");
    focus(option());
    rerender(page(missing, list));
    await status("error");
    const outside = screen.getByRole("button", { name: "Outside" });
    act(() => outside.focus());
    rerender(page(bookJson, list));
    await status("ready");
    expect(option()).toBeInTheDocument();
    expect(outside).toHaveFocus();
    act(() => outside.blur());
    rerender(page({ ...bookJson, id: "https://example.org/next" }, list));
    await status("loading");
    await status("ready");
    expect(option()).toBeInTheDocument();
    expect(document.body).toHaveFocus();
  });

  const related = { ...mixed, id: "https://example.org/related" };
  it.each([
    [
      "Root inside it",
      <Clover.Root key="its" iiifContent={related as never}>
        <Clover.Body />
      </Clover.Root>,
    ],
    ["Canvas's", <Clover.Canvas key="its" iiifContent={related as never} />],
    ["Timeline's", <Clover.Timeline key="its" iiifContent={related} />],
    ["Scene's", <Clover.Scene key="its" iiifContent={related} />],
    ["Pdf's", <Clover.Pdf key="its" iiifContent={related} />],
  ])(
    "waits for its own next part, never going into a %s own resource",
    async (_, its) => {
      const parts = (
        <>
          {its}
          <Clover.Items layout="grid" />
        </>
      );
      const { rerender } = render(page(bookJson, parts));
      const first = () =>
        document.querySelector<HTMLElement>("[role=option][tabindex='0']")!;
      await waitFor(() => expect(view()).toBeInTheDocument());
      await waitFor(() => expect(first()).toBeInTheDocument());
      focus(first());
      rerender(page({ ...bookJson, id: "https://example.org/next" }, parts));
      expect(root()).toHaveFocus();
      await status("ready");
      await waitFor(() => expect(first()).toHaveFocus());
      expect(lost).not.toHaveBeenCalled();
    },
  );

  it("goes to a Body that came too late to hear of the change", async () => {
    /*
     * As a Gallery's lightbox may open: its strip takes focus as it comes, and in the same
     * moment the page gives another resource, before the Body beside it hears the store.
     */
    const Opened = () => {
      React.useLayoutEffect(() => {
        option().focus();
        void clover.load(missing);
      }, []);
      return (
        <>
          <Clover.Items layout="grid" />
          <Clover.Body />
        </>
      );
    };
    const { rerender } = render(page(bookJson, null));
    await status("ready");
    rerender(page(bookJson, <Opened />));
    await status("error");
    expect(await screen.findByRole("alert")).toHaveFocus();
  });
});

describe("Focus on a part in a Root that is given another thing to show than its Root's view", () => {
  const own = { ...mixed, id: "https://example.org/own" };
  const withStatus = (json: object) => async () =>
    new Response(JSON.stringify(json), { status: 200 });
  it.each([
    ["Canvas", Clover.Canvas, 0, { canvases: [mixed.items[0]] }],
    ["Timeline", Clover.Timeline, 1, { timeline: mixed.items[1] }],
    ["Scene", Clover.Scene, 2, { scene: mixed.items[2] }],
    ["Pdf", Clover.Pdf, 3, { canvas: mixed.items[3] }],
  ] as [string, React.ElementType, number, object][])(
    "goes from a %s's to its next, whatever that is",
    async (_, Part, at, handed) => {
      const { rerender } = render(page(mixed, <Part />));
      await status("ready");
      act(() => clover.goTo(mixed.items[at].id));
      await waitFor(() => expect(view()).toBeInTheDocument());
      focus(view()!);
      const give = async (props: object) => {
        const last = document.activeElement;
        rerender(page(mixed, <Part {...props} />));
        expect(last).not.toBeInTheDocument();
        // On its box, while what it is to show is on its way.
        expect(document.querySelector(".clover-canvas")).toContainElement(
          document.activeElement as HTMLElement,
        );
      };
      await give({
        iiifContent: "https://example.org/own",
        options: { request: { fetch: withStatus(own) } },
      });
      await waitFor(() => expect(view()).toHaveFocus());
      // Back to its Root's view, then to what it is handed, and back again.
      for (const props of [{}, handed, {}]) {
        await give(props);
        await waitFor(() => expect(view()).toHaveFocus());
      }
      await give({ iiifContent: missing, options: { request: { fetch } } });
      await waitFor(() => expect(screen.getByRole("alert")).toHaveFocus());
      expect(lost).not.toHaveBeenCalled();
    },
  );
});

describe("Focus in a Root with a Body, as its view alone changes", () => {
  it.each([
    ["Timeline", <Clover.Timeline key="part" />, 1],
    ["Scene", <Clover.Scene key="part" />, 2],
    ["Pdf", <Clover.Pdf key="part" />, 3],
  ] as const)(
    "goes to the Body's view from a %s beside it, which shows none of another kind",
    async (_, part, at) => {
      render(
        page(
          mixed,
          <>
            <Clover.Body />
            <div data-testid="beside">{part}</div>
          </>,
        ),
      );
      await status("ready");
      act(() => clover.goTo(mixed.items[at].id));
      const beside = () =>
        screen
          .getByTestId("beside")
          .querySelector<HTMLElement>(".clover-canvas-viewport");
      await waitFor(() => expect(beside()).toBeInTheDocument());
      focus(beside()!);
      act(() => clover.goTo(mixed.items[0].id));
      expect(beside()).toBeNull();
      // The one left, the Body's.
      await waitFor(() => expect(view()).toHaveFocus());
      expect(lost).not.toHaveBeenCalled();
    },
  );

  /** The first Canvas has a PDF of its own to download; the second has none. */
  const linked = {
    ...bookJson,
    items: [
      {
        ...bookJson.items[0],
        rendering: [
          {
            id: "https://example.org/page-1.pdf",
            type: "Text",
            format: "application/pdf",
            label: { en: ["Page 1 as a PDF"] },
          },
        ],
      },
      bookJson.items[1],
    ],
  };

  it("goes to the view from a link of the last one's own", async () => {
    render(
      page(
        linked,
        <>
          <Clover.Body />
          <Clover.Rendering of="canvas" />
        </>,
      ),
    );
    await status("ready");
    await waitFor(() => expect(view()).toBeInTheDocument());
    focus(screen.getByRole("link", { name: /Page 1 as a PDF/ }));
    act(() => clover.goTo(linked.items[1].id));
    expect(screen.queryByRole("link", { name: /Page 1/ })).toBeNull();
    expect(view()).toHaveFocus();
    expect(lost).not.toHaveBeenCalled();
  });

  it("stays on what is still there, and on the page where nothing in the Root had it", async () => {
    render(
      page(
        linked,
        <>
          <Clover.Body />
          <Clover.Items />
        </>,
      ),
    );
    await status("ready");
    await waitFor(() => expect(view()).toBeInTheDocument());
    focus(option());
    act(() => clover.goTo(linked.items[1].id));
    expect(option()).toHaveFocus();
    act(() => option().blur());
    act(() => clover.goTo(linked.items[0].id));
    expect(document.body).toHaveFocus();
  });
});
