import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React, { useEffect, useState } from "react";

import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import { stubViewport } from "../Canvas/testing/viewport";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";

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
