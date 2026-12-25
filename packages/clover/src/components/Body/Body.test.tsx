import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React, { useEffect, useState } from "react";

import audioJson from "../../fixtures/iiif-cookbook/0002-mvm-audio-v4.json";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import modelJson from "../../fixtures/iiif-cookbook/0608-mvm-3d-v4.json";
import pdfJson from "../../fixtures/mocks/pdf/manifest.json";
import { stubViewport } from "../Canvas/testing/viewport";
import { fakePdf } from "../Pdf/testing/pdf";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";
import { CanvasRenderer } from "../../lib/renderer";

vi.mock("../../lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/renderer")>()),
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
/** A Scene's 3D drawing, without WebGL, as the Scene's own tests stand it in. */
vi.mock("../Scene/cloverEngine", () => ({
  createEngine: () => ({
    load: vi.fn().mockResolvedValue({ center: [0, 1, 0], radius: 1 }),
    draw: vi.fn(),
    resize: vi.fn(),
    dispose: vi.fn(),
  }),
}));
/** A PDF, opened without PDF.js, as its view's own tests stand it in. */
const engine = vi.hoisted(() => ({ openPdf: vi.fn() }));
vi.mock("../Pdf/engine", () => engine);
/*
 * A Timeline's, a Scene's and a PDF's code, which loads as the first of each shows, held
 * back until a test lets it come.
 */
const code = vi.hoisted(() => {
  const held = () => {
    let come!: () => void;
    const here = new Promise<void>((resolve) => (come = resolve));
    return { here, come };
  };
  return { Timeline: held(), Scene: held(), Pdf: held() };
});
vi.mock("../Timeline/Connected", async (importOriginal) => {
  await code.Timeline.here;
  return importOriginal();
});
vi.mock("../Scene/Connected", async (importOriginal) => {
  await code.Scene.here;
  return importOriginal();
});
vi.mock("../Pdf/PdfView", async (importOriginal) => {
  await code.Pdf.here;
  return importOriginal();
});

/** A Manifest of a 3D model and a picture, as a host might want them drawn. */
const model = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: "https://example.org/things",
  type: "Manifest",
  label: { en: ["Things"] },
  items: [
    {
      id: "https://example.org/things/canvas/model",
      type: "Canvas",
      label: { en: ["A teapot"] },
      width: 1000,
      height: 1000,
      items: [
        {
          id: "https://example.org/things/canvas/model/page",
          type: "AnnotationPage",
          items: [
            {
              id: "https://example.org/things/canvas/model/page/1",
              type: "Annotation",
              motivation: "painting",
              body: {
                id: "https://example.org/teapot.glb",
                type: "Model",
                format: "model/gltf-binary",
              },
              target: "https://example.org/things/canvas/model",
            },
          ],
        },
      ],
    },
  ],
};

function ModelViewer({ bodies, children }: Clover.BodyRendererProps) {
  const { total } = Clover.useNavigation();
  return (
    <div data-testid="model" data-total={total}>
      {bodies.map((body) => body.id).join(" ")}
      {children}
    </div>
  );
}

let viewport: ReturnType<typeof stubViewport>;
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
  engine.openPdf.mockReset();
  engine.openPdf.mockImplementation(async () => fakePdf([[595, 842]]).doc);
});
afterEach(() => viewport.restore());

describe("Body renderers", () => {
  it("draw a view by its painting format, with its bodies, children and Clover's hooks", async () => {
    render(
      <Clover.Root
        iiifContent={model}
        renderers={[{ format: ["model/gltf-binary"], component: ModelViewer }]}
      >
        <Clover.Body>
          <button type="button">A control</button>
        </Clover.Body>
      </Clover.Root>,
    );
    const drawn = await screen.findByTestId("model");
    expect(drawn).toHaveTextContent("https://example.org/teapot.glb");
    expect(drawn).toHaveAttribute("data-total", "1");
    expect(
      screen.getByRole("button", { name: "A control" }),
    ).toBeInTheDocument();
    expect(document.querySelector(".clover-body")).toHaveAttribute(
      "data-renderer",
      "custom",
    );
  });

  // A format's case and parameters say nothing about what it is (RFC 9110, 8.3.1).
  it.each([
    ["application/pdf", "Application/PDF", "custom"],
    ["application/pdf", "application/pdf; charset=binary", "custom"],
    ["Application/PDF ;version=1.7", "application/pdf", "custom"],
    ["application/pdf", "application/pdfx", "canvas"],
  ])("ask for %s and are given %s: %s", async (asked, painted, drawn) => {
    const manifest = structuredClone(model);
    manifest.items[0].items[0].items[0].body.format = painted;
    render(
      <Clover.Root
        iiifContent={manifest}
        renderers={[{ format: [asked], component: ModelViewer }]}
      >
        <Clover.Body />
      </Clover.Root>,
    );
    await waitFor(() =>
      expect(document.querySelector(".clover-body")).toHaveAttribute(
        "data-renderer",
        drawn,
      ),
    );
  });

  it("match by Canvas id, or by a test of their own", async () => {
    const byId = render(
      <Clover.Root
        iiifContent={bookJson}
        renderers={[
          { canvasId: [bookJson.items[0].id], component: ModelViewer },
        ]}
      >
        <Clover.Body />
      </Clover.Root>,
    );
    expect(await screen.findByTestId("model")).toBeInTheDocument();
    byId.unmount();

    render(
      <Clover.Root
        iiifContent={bookJson}
        renderers={[
          {
            match: ({ canvases }) => canvases.length === 1,
            component: ModelViewer,
          },
        ]}
      >
        <Clover.Body />
      </Clover.Root>,
    );
    expect(await screen.findByTestId("model")).toBeInTheDocument();
  });

  it("leave every other view to the Canvas; a Body's own list wins", async () => {
    render(
      <Clover.Root
        iiifContent={bookJson}
        renderers={[
          { canvasId: [bookJson.items[0].id], component: ModelViewer },
        ]}
      >
        <Clover.Body renderers={[]} />
      </Clover.Root>,
    );
    await waitFor(() =>
      expect(document.querySelector(".clover-body")).toHaveAttribute(
        "data-renderer",
        "canvas",
      ),
    );
    expect(screen.queryByTestId("model")).toBeNull();
  });

  it("are not remounted when a host passes an equal list inline on each render", async () => {
    const mounts = vi.fn();
    function Counted(props: Clover.BodyRendererProps) {
      useEffect(() => mounts(), []);
      return <ModelViewer {...props} />;
    }
    function Host({ tick }: { tick: number }) {
      return (
        <Clover.Root
          iiifContent={model}
          data-tick={tick}
          renderers={[{ format: ["model/gltf-binary"], component: Counted }]}
        >
          <Clover.Body />
        </Clover.Root>
      );
    }
    const { rerender } = render(<Host tick={0} />);
    await screen.findByTestId("model");
    act(() => rerender(<Host tick={1} />));
    act(() => rerender(<Host tick={2} />));
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  // N71: what a renderer shows may have no stop, or be a frame, which keeps its keys.
  it("show a view in a group named as a Canvas's is, which takes focus but is no stop of Tab's", async () => {
    const { rerender } = render(
      <Clover.Root
        iiifContent={model}
        renderers={[{ format: ["model/gltf-binary"], component: ModelViewer }]}
      >
        <Clover.Body />
      </Clover.Root>,
    );
    const view = await screen.findByRole("group", { name: "A teapot" });
    expect(view).toBe(document.querySelector(".clover-body"));
    expect(view).toHaveAttribute("tabindex", "-1");
    rerender(
      <Clover.Root iiifContent={model} renderers={[]}>
        <Clover.Body />
      </Clover.Root>,
    );
    await waitFor(() => expect(view).not.toHaveAttribute("tabindex"));
    expect(view).not.toHaveAttribute("role");
    expect(view).not.toHaveAttribute("aria-label");
  });

  it("keep focus in the view as one of theirs follows a Canvas's, and back", async () => {
    let clover: Clover.Clover | undefined;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    const [first, second] = bookJson.items;
    render(
      <Clover.Root
        iiifContent={bookJson}
        renderers={[{ canvasId: [second.id], component: ModelViewer }]}
      >
        <Clover.Body />
        <button type="button">Outside</button>
        <Spy />
      </Clover.Root>,
    );
    const viewport = () => screen.findByTestId("clover-canvas-viewport");
    (await viewport()).focus();
    act(() => clover!.goTo(second.id));
    expect(await screen.findByTestId("model")).toBeInTheDocument();
    expect(document.querySelector(".clover-body")).toHaveFocus();
    act(() => clover!.goTo(first.id));
    expect(await viewport()).toHaveFocus();
    // Focus outside the view stays where it is.
    const outside = screen.getByRole("button", { name: "Outside" });
    act(() => outside.focus());
    act(() => clover!.goTo(second.id));
    expect(await screen.findByTestId("model")).toBeInTheDocument();
    expect(outside).toHaveFocus();
  });

  // N78: a Body's controls went with a renderer that did not place them, the panel's toggle too.
  describe("given the Body's controls", () => {
    const cluster = () =>
      document.querySelector<HTMLElement>(
        ".clover-body > .clover-canvas-controls",
      );
    const names = (box: HTMLElement) =>
      within(box)
        .queryAllByRole("button")
        .map((button) => button.textContent);
    /** The model, shown by `component`, in a Body given two controls. */
    const shown = (
      component: Clover.BodyRenderer["component"],
      props?: Clover.BodyProps,
    ) => (
      <Clover.Root
        iiifContent={model}
        renderers={[{ format: ["model/gltf-binary"], component }]}
      >
        <Clover.Body {...props}>
          <button type="button">One</button>
          <button type="button">Two</button>
        </Clover.Body>
      </Clover.Root>
    );

    it("may leave them out: the Body shows them, before the view, over it", async () => {
      render(shown(() => <p data-testid="model">A teapot</p>));
      const view = await screen.findByTestId("model");
      expect(names(cluster()!)).toEqual(["One", "Two"]);
      expect(cluster()!.nextElementSibling).toBe(view);
      expect(cluster()).toHaveStyle({ position: "absolute" });
    });

    it("may place them, or some: each shows once, where it is placed or over the view", async () => {
      const all = render(shown(ModelViewer));
      expect(names(await screen.findByTestId("model"))).toEqual(["One", "Two"]);
      expect(cluster()).toBeNull();
      all.unmount();

      render(
        shown(({ children }) => (
          <div data-testid="model">{React.Children.toArray(children)[1]}</div>
        )),
      );
      expect(names(await screen.findByTestId("model"))).toEqual(["Two"]);
      expect(names(cluster()!)).toEqual(["One"]);
    });

    it("has them at once where it places them as it follows a Canvas, never over it first", async () => {
      const came = vi.fn();
      const Counted = () => {
        useEffect(() => came(), []);
        return <button type="button">One</button>;
      };
      let clover: Clover.Clover | undefined;
      const Spy = () => {
        clover = Clover.useClover("Spy").clover;
        return null;
      };
      const [, second] = bookJson.items;
      render(
        <Clover.Root
          iiifContent={bookJson}
          renderers={[{ canvasId: [second.id], component: ModelViewer }]}
        >
          <Clover.Body>
            <Counted />
          </Clover.Body>
          <Spy />
        </Clover.Root>,
      );
      await screen.findByRole("button", { name: "One" });
      came.mockClear();
      act(() => clover!.goTo(second.id));
      expect(names(await screen.findByTestId("model"))).toEqual(["One"]);
      expect(came).toHaveBeenCalledTimes(1);
    });

    it("may place them for a time: focus on one goes with it, and stays put elsewhere", async () => {
      render(
        shown(({ children }) => {
          const [bar, setBar] = useState(false);
          return (
            <div data-testid="model">
              <button type="button" onClick={() => setBar(!bar)}>
                Bar
              </button>
              {bar && children}
            </div>
          );
        }),
      );
      const view = await screen.findByTestId("model");
      const bar = screen.getByRole("button", { name: "Bar" });
      const two = () => screen.getByRole("button", { name: "Two" });
      act(() => two().focus());
      fireEvent.click(bar);
      expect(names(view)).toEqual(["Bar", "One", "Two"]);
      expect(cluster()).toBeNull();
      expect(two()).toHaveFocus();
      fireEvent.click(bar);
      expect(names(view)).toEqual(["Bar"]);
      expect(names(cluster()!)).toEqual(["One", "Two"]);
      expect(two()).toHaveFocus();
      act(() => bar.focus());
      fireEvent.click(bar);
      expect(names(view)).toEqual(["Bar", "One", "Two"]);
      expect(bar).toHaveFocus();
    });

    it("leave them out where the Body shows none, as over a Canvas", async () => {
      render(
        shown(() => <p data-testid="model">A teapot</p>, { controls: false }),
      );
      expect(await screen.findByTestId("model")).toBeInTheDocument();
      expect(cluster()).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
    });
  });

  it("says in its middle what the Root could not load, and why, with no panel beside it", async () => {
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.mode === "no-cors") return new Response(null);
      throw new TypeError("Failed to fetch");
    });
    render(
      <Clover.Root
        iiifContent="https://example.org/blocked.json"
        request={{ fetch }}
      >
        <Clover.Status loading={false} error={false} />
        <Clover.Body />
        <Clover.Panel />
      </Clover.Root>,
    );
    const alert = await screen.findByRole("alert");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(alert.closest(".clover-body")).not.toBeNull();
    expect(alert).toHaveAttribute("data-center");
    expect(alert).toHaveTextContent("Error loading resource.");
    expect(alert.querySelector('[lang="en"]')).toHaveTextContent(
      "There was an issue with the provider's CORS headers.",
    );
    // Nothing to tell of the resource: no About, so the Panel draws nothing.
    expect(document.querySelector(".clover-panel")).toBeNull();
  });
});

/*
 * N85: a Timeline's and a Scene's code comes on demand, and while a Root loads its next
 * resource it has no view to show, so focus on the last one was left on the page itself.
 */
describe("Body, focus on its view as another kind or another resource shows", () => {
  let clover: Clover.Clover | undefined;
  const Spy = () => {
    clover = Clover.useClover("Spy").clover;
    return null;
  };
  const page = (
    iiifContent: unknown,
    props?: Partial<Clover.RootProps>,
    around?: React.ReactNode,
  ): React.ReactElement => (
    <Clover.Root iiifContent={iiifContent as never} {...props}>
      <Clover.Body />
      <button type="button">Outside</button>
      <Spy />
      {around}
    </Clover.Root>
  );
  const body = () => document.querySelector<HTMLElement>(".clover-body")!;
  const view = () =>
    document.querySelector<HTMLElement>(".clover-canvas-viewport");
  const outside = () => screen.getByRole("button", { name: "Outside" });
  /** The resource named shows, as its kind, with a view that takes focus. */
  const shows = (id: string, kind: string) =>
    waitFor(() => {
      expect(clover!.store.get().manifest?.id).toBe(id);
      expect(body()).toHaveAttribute("data-renderer", kind);
      expect(view()).not.toBeNull();
    });

  /** One Manifest of a picture, a recording, a model and a PDF. */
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

  // First, while neither's code has come: once here, it stays.
  it.each([
    ["Timeline", mixed.items[1].id],
    ["Scene", mixed.items[2].id],
  ] as const)(
    "waits on the Body while a %s's code loads, and goes to its view as it comes",
    async (kind, id) => {
      render(page(mixed));
      await shows(mixed.id, "canvas");
      act(() => view()!.focus());
      act(() => clover!.goTo(id));
      expect(body()).toHaveAttribute("data-renderer", kind.toLowerCase());
      expect(view()).toBeNull();
      expect(body()).toHaveFocus();
      code[kind].come();
      await waitFor(() => expect(view()).toHaveFocus());
      // The Body itself takes focus no more.
      expect(body()).not.toHaveAttribute("tabindex");
    },
  );

  // A PDF's view is a Canvas's own, so its wait is the Canvas's box, which takes the focus.
  it("waits on a PDF's box, named, while its code loads, and goes to its pages as they come", async () => {
    render(page(mixed));
    await shows(mixed.id, "canvas");
    act(() => view()!.focus());
    act(() => clover!.goTo(mixed.items[3].id));
    expect(body()).toHaveAttribute("data-renderer", "pdf");
    const box = screen.getByRole("group", { name: "PDF", busy: true });
    expect(box).toHaveFocus();
    expect(document.querySelector(".clover-loading")).not.toBeNull();
    code.Pdf.come();
    expect(await screen.findByTestId("clover-pdf-viewport")).toHaveFocus();
    expect(box).not.toBeInTheDocument();
    expect(body()).not.toHaveAttribute("tabindex");
  });

  describe("once their code is here", () => {
    beforeEach(() => {
      code.Timeline.come();
      code.Scene.come();
      code.Pdf.come();
    });
    const resources = {
      picture: [bookJson, "canvas"],
      recording: [audioJson, "timeline"],
      model: [modelJson, "scene"],
      PDF: [pdfJson, "pdf"],
    } as const;
    type Kind = keyof typeof resources;
    const every = (Object.keys(resources) as Kind[]).flatMap((from) =>
      (Object.keys(resources) as Kind[]).map((to) => [from, to] as const),
    );
    /** The next one of its kind: another resource, by its id. */
    const next = (kind: Kind) => ({
      ...resources[kind][0],
      id: `https://example.org/next/${kind}`,
    });

    it.each(every)(
      "goes from a %s to a %s, another resource, never to the page",
      async (from, to) => {
        const { rerender } = render(page(resources[from][0]));
        await shows(resources[from][0].id, resources[from][1]);
        act(() => view()!.focus());
        rerender(page(next(to)));
        expect(clover!.store.get().status).toBe("loading");
        expect(document.body).not.toHaveFocus();
        await shows(next(to).id, resources[to][1]);
        await waitFor(() => expect(view()).toHaveFocus());
        expect(body()).not.toHaveAttribute("tabindex");
      },
    );

    it.each(every)(
      "stays where it was put meanwhile, from a %s to a %s, or on the page where no view had it",
      async (from, to) => {
        const { rerender } = render(page(resources[from][0]));
        await shows(resources[from][0].id, resources[from][1]);
        act(() => view()!.focus());
        rerender(page(next(to)));
        act(() => outside().focus());
        await shows(next(to).id, resources[to][1]);
        expect(outside()).toHaveFocus();

        act(() => outside().blur());
        rerender(page(resources[from][0]));
        await shows(resources[from][0].id, resources[from][1]);
        expect(document.body).toHaveFocus();
      },
    );

    /*
     * Not on the view, but on what its resource gives another part: that goes with it, and
     * may not come back.
     */
    it.each([
      ["a thumbnail", "option", /./],
      ["a link", "link", "Home page"],
    ] as const)(
      "goes from %s that goes with its resource to the next one's view, or to why there is none",
      async (_, role, name) => {
        const around = (
          <>
            <Clover.Items />
            <Clover.Homepage />
          </>
        );
        const homepage = [
          {
            id: "https://example.org/",
            type: "Text",
            label: { en: ["Home page"] },
            format: "text/html",
          },
        ];
        const fetch = vi.fn(async () => new Response("", { status: 404 }));
        const props = { request: { fetch } };
        const book = { ...bookJson, homepage };
        const { rerender } = render(page(book, props, around));
        const stop = () => screen.findAllByRole(role, { name });
        await shows(book.id, "canvas");
        const [first] = await stop();
        act(() => first.focus());
        rerender(page(next("recording"), props, around));
        expect(first).not.toBeInTheDocument();
        expect(body()).toHaveFocus();
        await shows(next("recording").id, "timeline");
        await waitFor(() => expect(view()).toHaveFocus());

        rerender(page(book, props, around));
        await shows(book.id, "canvas");
        const [again] = await stop();
        act(() => again.focus());
        rerender(page("https://example.org/missing.json", props, around));
        expect(body()).toHaveFocus();
        expect(await screen.findByRole("alert")).toHaveFocus();
      },
    );

    it("goes to what the Root could not load, and from it to what it loads next", async () => {
      const fetch = vi.fn(async () => new Response("", { status: 404 }));
      const { rerender } = render(page(audioJson, { request: { fetch } }));
      await shows(audioJson.id, "timeline");
      act(() => view()!.focus());
      rerender(
        page("https://example.org/missing.json", { request: { fetch } }),
      );
      expect(document.body).not.toHaveFocus();
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveFocus();
      rerender(page(modelJson, { request: { fetch } }));
      expect(document.body).not.toHaveFocus();
      await shows(modelJson.id, "scene");
      await waitFor(() => expect(view()).toHaveFocus());
    });

    it("stays on the Body where the next Manifest has nothing to show, and goes on from it", async () => {
      const empty = {
        ...bookJson,
        id: "https://example.org/empty",
        label: { en: ["Nothing yet"] },
        items: [],
      };
      const { rerender } = render(page(bookJson));
      await shows(bookJson.id, "canvas");
      act(() => view()!.focus());
      rerender(page(empty));
      expect(document.body).not.toHaveFocus();
      await waitFor(() =>
        expect(clover!.store.get().manifest?.id).toBe(empty.id),
      );
      expect(view()).toBeNull();
      expect(body()).toHaveFocus();
      expect(body()).toHaveAccessibleName("Nothing yet");
      rerender(page(next("recording")));
      expect(body()).toHaveFocus();
      await shows(next("recording").id, "timeline");
      await waitFor(() => expect(view()).toHaveFocus());
      expect(body()).not.toHaveAttribute("tabindex");
    });

    // A renderer's view is the Body's own box, which takes focus only for it (N71).
    it("goes from a view a renderer of the page's shows to the next resource's", async () => {
      const renderers = [
        { format: ["model/gltf-binary"], component: ModelViewer },
      ];
      const { rerender } = render(page(model, { renderers }));
      await screen.findByTestId("model");
      act(() => body().focus());
      rerender(page(audioJson, { renderers }));
      expect(screen.queryByTestId("model")).toBeNull();
      expect(body()).toHaveFocus();
      expect(body()).toHaveAttribute("tabindex", "-1");
      await shows(audioJson.id, "timeline");
      await waitFor(() => expect(view()).toHaveFocus());
    });
  });
});

/*
 * Which view shows a painted PDF: its own, where one Canvas paints PDFs and nothing else,
 * and the Canvas's in every other case (`core/pdf.ts`).
 */
describe("Body, over a Canvas that paints a PDF", () => {
  beforeEach(() => code.Pdf.come());
  const pdf = (name: string, over?: object) => ({
    id: `https://example.org/${name}.pdf`,
    type: "Text",
    format: "application/pdf",
    label: { en: [`The ${name}`] },
    ...over,
  });
  const picture = {
    id: "https://example.org/cover.jpg",
    type: "Image",
    format: "image/jpeg",
    label: { en: ["The cover"] },
    width: 600,
    height: 800,
  };
  const choice = (...items: object[]) => ({ type: "Choice", items });
  /** A Canvas that paints each body in an annotation of its own. */
  const canvas = (name: string, ...bodies: object[]) => {
    const id = `https://example.org/${name}`;
    return {
      id,
      type: "Canvas",
      width: 600,
      height: 800,
      items: [
        {
          id: `${id}/page`,
          type: "AnnotationPage",
          items: bodies.map((body, index) => ({
            id: `${id}/page/${index}`,
            type: "Annotation",
            motivation: "painting",
            body,
            target: id,
          })),
        },
      ],
    };
  };
  const manifest = (items: object[], over?: object) => ({
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: "https://example.org/reports",
    type: "Manifest",
    label: { en: ["Reports"] },
    items,
    ...over,
  });
  const show = (resource: object, props?: Partial<Clover.RootProps>) =>
    render(
      <Clover.Root iiifContent={resource as never} {...props}>
        <Clover.Body />
      </Clover.Root>,
    );
  const pages = [canvas("1", pdf("report")), canvas("2", pdf("appendix"))];

  it.each([
    ["one Canvas, its own view", manifest(pages), "pdf"],
    [
      "one Canvas, a Choice of PDFs, its own view",
      manifest([canvas("1", choice(pdf("report"), pdf("rapport")))]),
      "pdf",
    ],
    [
      "a continuous run, the Canvas's",
      manifest(pages, { behavior: ["continuous"] }),
      "canvas",
    ],
    [
      "a pair of pages, the Canvas's",
      manifest([canvas("0", pdf("cover")), ...pages], {
        behavior: ["paged"],
        start: { id: pages[0].id, type: "Canvas" },
      }),
      "canvas",
    ],
    [
      "an image that its service draws, under its file's format, the Canvas's",
      manifest([
        canvas("1", {
          ...picture,
          format: "application/pdf",
          service: [
            {
              id: "https://example.org/iiif/1",
              type: "ImageService3",
              profile: "level2",
            },
          ],
        }),
      ]),
      "canvas",
    ],
    [
      "a picture beside it, the Canvas's",
      manifest([canvas("1", pdf("report"), picture)]),
      "canvas",
    ],
  ])("shows %s", async (_, resource, view) => {
    show(resource);
    expect(
      await screen.findByTestId(
        view === "pdf" ? "clover-pdf" : "clover-canvas",
      ),
    ).toBeInTheDocument();
    expect(document.querySelectorAll("figure")).toHaveLength(1);
    expect(document.querySelector(".clover-body")).toHaveAttribute(
      "data-renderer",
      view,
    );
  });

  it.each([
    ["first of the two", undefined],
    ["the one in the visitor's language", "de"],
  ])(
    "starts a Choice of a PDF and a picture on the picture, the PDF %s, and offers it alone",
    async (_, language) => {
      show(
        manifest([
          canvas(
            "1",
            choice(pdf("report", { language }), { ...picture, language: "en" }),
          ),
        ]),
        { language },
      );
      await screen.findByTestId("clover-canvas");
      const { setImages } = vi
        .mocked(CanvasRenderer)
        .mock.results.at(-1)!.value;
      await waitFor(() => expect(setImages).toHaveBeenCalled());
      const [painted] = setImages.mock.lastCall;
      expect(painted.map((image: { url: string }) => image.url)).toEqual([
        picture.id,
      ]);
      fireEvent.click(screen.getByRole("button", { name: "Views" }));
      expect(
        await screen.findByRole("radio", { name: "The report" }),
      ).toBeDisabled();
      expect(screen.getByRole("radio", { name: "The cover" })).toBeChecked();
    },
  );

  it("offers an image that its service draws, under its file's format, beside another", async () => {
    const drawn = {
      ...picture,
      label: { en: ["The page"] },
      format: "application/pdf",
      service: [
        {
          id: "https://example.org/iiif/1",
          type: "ImageService3",
          profile: "level2",
        },
      ],
    };
    show(manifest([canvas("1", choice(drawn, picture))]));
    await screen.findByTestId("clover-canvas");
    fireEvent.click(await screen.findByRole("button", { name: "Views" }));
    const page = await screen.findByRole("radio", { name: "The page" });
    expect(page).toBeChecked();
    expect(page).toBeEnabled();
  });

  // Its format went unread there, so the Canvas started on it, with nothing to paint.
  it("starts so too where the PDF is in a SpecificResource", async () => {
    const wrapped = { type: "SpecificResource", source: pdf("report") };
    show(manifest([canvas("1", choice(wrapped, picture))]));
    await screen.findByTestId("clover-canvas");
    fireEvent.click(await screen.findByRole("button", { name: "Views" }));
    expect(
      await screen.findByRole("radio", { name: "The report" }),
    ).toBeDisabled();
    expect(screen.getByRole("radio", { name: "The cover" })).toBeChecked();
  });

  it("leaves it to a renderer of the page's own that asks for PDFs", async () => {
    show(manifest(pages), {
      renderers: [{ format: ["application/pdf"], component: ModelViewer }],
    });
    expect(await screen.findByTestId("model")).toHaveTextContent(
      "https://example.org/report.pdf",
    );
    expect(document.querySelector(".clover-body")).toHaveAttribute(
      "data-renderer",
      "custom",
    );
    expect(document.querySelector("figure")).toBeNull();
    expect(engine.openPdf).not.toHaveBeenCalled();
  });
});
