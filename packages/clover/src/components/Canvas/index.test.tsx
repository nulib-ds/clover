import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { p4 } from "../../fixtures/presentation4";
import React from "react";

import Canvas from ".";
import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import rtlJson from "../../fixtures/iiif-cookbook/0010-book-2-viewing-direction-rtl.json";
import placeholderVideoJson from "../../fixtures/iiif-cookbook/0013-placeholderCanvas.json";
import metadataAnywhereJson from "../../fixtures/iiif-cookbook/0029-metadata-anywhere.json";
import choiceJson from "../../fixtures/iiif-cookbook/0033-choice.json";
import choiceAvJson from "../../fixtures/iiif-cookbook/0434-choice-av.json";
import audioJson from "../../fixtures/iiif-cookbook/0002-mvm-audio.json";
import hotspotJson from "../../fixtures/iiif-cookbook/0022-linking-with-a-hotspot.json";
import fullCanvasJson from "../../fixtures/iiif-cookbook/0266-full-canvas-annotation.json";
import navPlaceJson from "../../fixtures/iiif-cookbook/0154-geo-extension.json";
import { DC_CANVAS_ID, evanston } from "../../fixtures/georef";
import missingImageJson from "../../fixtures/iiif-cookbook/0283-missing-image.json";
import modelJson from "../../fixtures/iiif-cookbook/0608-mvm-3d-v4.json";
import { initCloverI18n } from "../../i18n";
import { IdPrefixContext } from "../../ui/useUniqueId";
import { CanvasRenderer } from "../../lib/renderer";
import { clearInfoCache } from "../../lib/renderer/sources/imageService";
import { Root } from "../Root/Root";
import { Body } from "../Body/Body";
import { Annotations } from "../Annotations/Annotations";
import { useClover } from "../../react/context";
import { useActiveCanvas } from "../../react/hooks";
import { decodeContentState } from "../../core/content-state-reader";
import { stubViewport } from "./testing/viewport";

// Published fixtures, upgraded to Presentation 4 as Clover holds them.
const book = p4(bookJson);
const rtl = p4(rtlJson);
const placeholderVideo = p4(placeholderVideoJson);
const metadataAnywhere = p4(metadataAnywhereJson);
const choice = p4(choiceJson);
const choiceAv = p4(choiceAvJson);
const missingImage = p4(missingImageJson);

/*
 * No test here reaches the network. An image service's info.json is answered from the
 * fixture that paints with it (`OFFLINE`), at its image's size in 512 px tiles, as IIIF's
 * reference server answers, and any other address is refused: the Choice menu's pictures
 * waited on that server, and one slow answer failed main's run (2026-11-26). A test that
 * answers for itself passes its own `request.fetch`.
 */
const OFFLINE = [bookJson, choiceJson, evanston()];
const imageSizes = new Map<string, { width: number; height: number }>();
const findImages = (node: unknown): void => {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach(findImages);
  const json = node as Record<string, any>;
  if (json.type === "Image" && json.width > 0 && json.height > 0)
    for (const service of [json.service ?? []].flat())
      imageSizes.set(
        String(
          typeof service === "string"
            ? service
            : (service.id ?? service["@id"]),
        ).replace(/\/$/, ""),
        { width: json.width, height: json.height },
      );
  Object.values(json).forEach(findImages);
};
OFFLINE.forEach(findImages);
const answerOffline = async (input: RequestInfo | URL) => {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  const id = url.replace(/\/info\.json$/, "");
  const size = imageSizes.get(id);
  if (!size)
    throw new TypeError(
      `${url}: no test here reaches the network. Answer it with the test's own \`request.fetch\`, or add its fixture to \`OFFLINE\`.`,
    );
  return new Response(
    JSON.stringify({
      "@context": "http://iiif.io/api/image/3/context.json",
      id,
      type: "ImageService3",
      protocol: "http://iiif.io/api/image",
      profile: "level1",
      ...size,
      tiles: [{ width: 512, height: 512, scaleFactors: [1, 2, 4] }],
    }),
  );
};
beforeEach(() => {
  clearInfoCache();
  vi.stubGlobal("fetch", answerOffline);
});
afterEach(() => vi.unstubAllGlobals());

const listeners: Record<string, (detail?: unknown) => void> = {};
let renderer: Record<string, any>;
// Which controls the renderer says would do nothing (`viewLimits`).
let limits = { atMax: false, atMin: false, atHome: false };

vi.mock("../../lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/renderer")>()),
  CanvasRenderer: vi.fn().mockImplementation(() => renderer),
}));

// Each Canvas is on screen, so it loads; see the lazy-loading test for one that is not.
let viewport: ReturnType<typeof stubViewport>;
beforeEach(() => {
  viewport = stubViewport();
});
afterEach(() => viewport.restore());

beforeEach(() => {
  vi.clearAllMocks();
  limits = { atMax: false, atMin: false, atHome: false };
  const overlays = document.createElement("div");
  renderer = {
    host: document.createElement("div"),
    setImages: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn(),
    setGestures: vi.fn(),
    setDismiss: vi.fn(),
    dispose: vi.fn(),
    isOpen: false,
    backendKind: "webgl2",
    getBounds: () => ({ x: 1, y: 2, width: 3, height: 4 }),
    viewLimits: () => ({ ...limits }),
    zoomBy: vi.fn(),
    rotateBy: vi.fn(),
    home: vi.fn(),
    invalidate: vi.fn(),
    fitItemRect: vi.fn(),
    fitBounds: vi.fn(),
    fitAnnotation: vi.fn(),
    attachNavigator: vi.fn(() => vi.fn()),
    itemRectToWorld: vi.fn((_: number, rect: any) => rect),
    overlays: { container: overlays, add: vi.fn(() => vi.fn()) },
    on: (event: string, listener: (detail?: unknown) => void) => {
      listeners[event] = listener;
      return () => delete listeners[event];
    },
  };
  document.body.appendChild(overlays);
});

/**
 * The image opens; the hotspots and the Canvas's menus, which load on demand, arrive.
 * Only once the Canvas has handed the renderer its images: a Canvas that loads itself
 * mounts outside `act`, so on React 18 its effects may run after the test moves on, and
 * the images set after the image opened would mark it loading again, for good, as the
 * mock never opens twice (a busy CI run, 2026-11-09). Behind a placeholder, which holds
 * the images back, it opens at once (`{ images: false }`).
 */
const open = async ({ images = true } = {}) => {
  if (images)
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
  act(() => listeners.open());
  await loaded();
};
/** Let the modules a Canvas loads on demand (hotspots, its menus, More) arrive. */
const loaded = () =>
  act(async () => {
    await Promise.all([
      import("./AnnotationState"),
      import("./AnnotationMenu"),
      import("./ChoiceMenu"),
      import("./ImageControls"),
    ]);
  });
/** Each item's picture in, or none to show, once its image is read (`AnnotationPicture`). */
const pictured = () =>
  waitFor(() =>
    expect(
      document.querySelectorAll("span.clover-entry-thumbnail:empty"),
    ).toHaveLength(0),
  );

/**
 * An annotation's hotspot on the picture, by its name: its radio (`Annotations.tsx`),
 * apart from the radio of the same name the Canvas's menu or a list beside it has.
 */
const hotspot = (name: string | RegExp) =>
  within(renderer.overlays.container).getByRole("radio", { name });
const noHotspot = (name: string | RegExp) =>
  within(renderer.overlays.container).queryByRole("radio", { name });
/** Its box, the radio's label: what is pinned to its region, and shows as active. */
const boxOf = (radio: HTMLElement) =>
  radio.closest<HTMLElement>(".clover-canvas-annotation")!;
/** The radio of that name beside the picture: a list's, or the menu's. */
const beside = (name: string | RegExp) => {
  const [found, ...others] = screen
    .getAllByRole("radio", { name })
    .filter((radio) => !renderer.overlays.container.contains(radio));
  expect(others).toHaveLength(0);
  return found;
};

describe("Canvas", () => {
  // Never an empty box: busy, with the loading mark, as every Body part is meanwhile.
  it("shows its box busy while its part for a Root loads", async () => {
    render(
      <Root iiifContent={bookJson as never}>
        <Canvas />
      </Root>,
    );
    const pending = document.querySelector(".clover-canvas");
    expect(pending).toHaveAttribute("aria-busy", "true");
    expect(await screen.findByTestId("clover-canvas")).toBeInTheDocument();
  });

  it("reads the next view ahead in a Root, once its own is drawn", async () => {
    renderer.prefetch = vi.fn();
    render(
      <Root iiifContent={bookJson as never}>
        <Canvas />
      </Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
    // Nothing of the next view while this one loads.
    expect(renderer.prefetch).not.toHaveBeenCalled();
    await open();
    await waitFor(() => expect(renderer.prefetch).toHaveBeenCalledTimes(1));
    const [images, { world }] = renderer.prefetch.mock.calls[0];
    // The spread after the cover: its two pages, framed together.
    expect(
      images.map((image: { service: string }) =>
        image.service.split("_").pop(),
      ),
    ).toEqual(["f19", "f20"]);
    expect(world).toEqual(expect.objectContaining({ x: 0, y: 0 }));
  });

  it("says in the middle of the Body when its image could not be loaded", async () => {
    render(<Canvas iiifContent={book as never} />);
    const status = await waitFor(() => {
      const region = document.querySelector(
        ".clover-body-unloadable [role=status]",
      );
      expect(region).not.toBeNull();
      return region!;
    });
    // Always there, so its words are announced as they come.
    expect(status).toBeEmptyDOMElement();
    act(() => listeners.unloadable(true));
    expect(status).toHaveTextContent("This image could not be loaded.");
    act(() => listeners.unloadable(false));
    expect(status).toBeEmptyDOMElement();
  });

  it("renders nothing without a source, as Image does", () => {
    const { container } = render(<Canvas src={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  // Outside any Root, it loads what it draws: a Canvas, or a Manifest's first.
  it("loads a Canvas given as iiifContent, or a Manifest's first, and draws it", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify(bookJson), {
          headers: { "Content-Type": "application/json" },
        }),
    );
    const { unmount } = render(
      <Canvas
        iiifContent="https://example.org/book.json"
        options={{ request: { fetch } }}
      />,
    );
    // The Manifest's first Canvas, named by its label.
    // The loading chunk, the content and the upgrader arrive first: slow under load.
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    expect(fetch).toHaveBeenCalledWith(
      "https://example.org/book.json",
      expect.anything(),
    );
    // Its images are set once it knows it is near the window, a step after the viewport is
    // drawn: on a loaded machine, not yet as the viewport appears.
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled(), {
      timeout: 3000,
    });
    unmount();
    render(<Canvas iiifContent={bookJson.items[1] as any} />);
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
  });

  describe("onContentStateChange", () => {
    afterEach(() => vi.useRealTimers());

    /** The camera moves for a while, then settles, and the content state is read. */
    const settle = async () => {
      for (let frame = 0; frame < 10; frame++) act(() => listeners.viewport());
      await act(() => vi.advanceTimersByTimeAsync(400));
    };

    // Loaded alone: the Canvas within the Manifest it loaded, as an object and encoded.
    it("reports where it is, alone, once it settles", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const onContentStateChange = vi.fn();
      render(
        <Canvas
          iiifContent={bookJson as never}
          onContentStateChange={onContentStateChange}
        />,
      );
      await waitFor(() => expect(renderer.setImages).toHaveBeenCalled(), {
        timeout: 3000,
      });
      await open();
      await settle();
      expect(onContentStateChange).toHaveBeenCalledTimes(1);
      const [{ json, encoded }] = onContentStateChange.mock.lastCall!;
      expect(json.target).toMatchObject({
        type: "SpecificResource",
        source: {
          id: bookJson.items[0].id,
          type: "Canvas",
          partOf: [{ id: bookJson.id, type: "Manifest" }],
        },
        selector: { value: expect.stringMatching(/^xywh=/) },
      });
      expect(decodeContentState(encoded)).toEqual(json);
      // Nothing more while it holds still.
      await settle();
      expect(onContentStateChange).toHaveBeenCalledTimes(1);
    });

    it("names a Canvas loaded on its own without a Manifest", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const onContentStateChange = vi.fn();
      render(
        <Canvas
          iiifContent={bookJson.items[1] as never}
          onContentStateChange={onContentStateChange}
        />,
      );
      await waitFor(() => expect(renderer.setImages).toHaveBeenCalled(), {
        timeout: 3000,
      });
      await open();
      await settle();
      const [{ json }] = onContentStateChange.mock.lastCall!;
      expect(json.target.source).toEqual({
        id: bookJson.items[1].id,
        type: "Canvas",
      });
    });

    // In a Root, a Body reports the Root's view, and hands it to no part to report again.
    it("reports the Root's view from a Body, once", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const onContentStateChange = vi.fn();
      render(
        <Root iiifContent={bookJson as never}>
          <Body onContentStateChange={onContentStateChange} />
        </Root>,
      );
      await waitFor(() => expect(renderer.setImages).toHaveBeenCalled(), {
        timeout: 3000,
      });
      await open();
      await settle();
      expect(onContentStateChange).toHaveBeenCalledTimes(1);
      const [{ json }] = onContentStateChange.mock.lastCall!;
      expect(json.target.source).toMatchObject({
        id: bookJson.items[0].id,
        partOf: [{ id: bookJson.id, type: "Manifest" }],
      });
    });
  });

  // Its own annotations, as a Canvas on its own carries them: drawn where they target.
  it("draws the annotations a Canvas loaded as iiifContent carries", async () => {
    const canvas = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      ...bookJson.items[1],
      annotations: [
        {
          id: "https://example.org/tags",
          type: "AnnotationPage",
          items: [
            {
              id: "https://example.org/tags/1",
              type: "Annotation",
              motivation: "tagging",
              body: {
                type: "TextualBody",
                value: "A tag",
                format: "text/plain",
              },
              target: `${bookJson.items[1].id}#xywh=10,20,30,40`,
            },
          ],
        },
      ],
    };
    render(<Canvas iiifContent={canvas as any} />);
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    await open();
    await waitFor(() => expect(hotspot("A tag")).toBeInTheDocument());
  });

  // Presentation 4 is read as it comes: one `null` among the pages lost all of them.
  it("draws them beside what is no page and no annotation", async () => {
    const canvas = book.items[1];
    const tag = {
      id: "https://example.org/tags/1",
      type: "Annotation",
      motivation: ["tagging"],
      body: { type: "TextualBody", value: "A tag", format: "text/plain" },
      target: { id: `${canvas.id}#xywh=10,20,30,40`, type: "Canvas" },
    };
    const page = { id: "https://example.org/tags", type: "AnnotationPage" };
    render(
      <Canvas
        iiifContent={{
          ...book,
          items: [
            { ...canvas, annotations: [null, { ...page, items: [null, tag] }] },
          ],
        }}
      />,
    );
    await screen.findByTestId("clover-canvas-viewport");
    await open();
    await waitFor(() => expect(hotspot("A tag")).toBeInTheDocument());
  });

  it("draws an annotation once where the Canvas names its page twice", async () => {
    const page = {
      id: "https://example.org/tags",
      type: "AnnotationPage",
      items: [
        {
          id: "https://example.org/tags/1",
          type: "Annotation",
          motivation: "tagging",
          body: { type: "TextualBody", value: "A tag", format: "text/plain" },
          target: `${bookJson.items[1].id}#xywh=10,20,30,40`,
        },
      ],
    };
    const canvas = { ...bookJson.items[1], annotations: [page, page] };
    render(<Canvas iiifContent={canvas as any} />);
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    await open();
    // `getBy…` finds one, or throws.
    await waitFor(() => expect(hotspot("A tag")).toBeInTheDocument());
  });

  it("shows its box, busy, with the loading mark until what it loads arrives, and says why it failed", async () => {
    let answer!: (response: Response) => void;
    const fetch = vi.fn(
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
    const { container } = render(
      <Canvas
        iiifContent="https://example.org/missing.json"
        options={{ request: { fetch } }}
      />,
    );
    // Never an empty box: the Canvas's own, busy, its loading mark along the top.
    const box = container.querySelector(".clover-canvas")!;
    expect(box).toHaveAttribute("aria-busy", "true");
    expect(box.querySelector(".clover-loading")).not.toBeNull();
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    answer(new Response("Not found", { status: 404 }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Error loading resource.");
    expect(alert.querySelector(".clover-status-detail")?.textContent).not.toBe(
      "",
    );
    expect(container.querySelector(".clover-canvas")).toHaveAttribute(
      "data-status",
      "error",
    );
  });

  // A new object that says the same asked for it all again, and went back to its first Canvas.
  it("asks for its resource and its annotations once, its request written in place", async () => {
    const [canvas] = bookJson.items;
    const notes = "https://example.org/notes";
    const book = {
      ...bookJson,
      items: [
        { ...canvas, annotations: [{ id: notes, type: "AnnotationPage" }] },
      ],
    };
    const fetch = vi.fn(
      async (url: string) =>
        new Response(
          JSON.stringify(
            url === notes ? { id: notes, type: "AnnotationPage" } : book,
          ),
        ),
    );
    const page = () => (
      <Canvas
        iiifContent={book.id}
        options={{ request: { credentials: "include", fetch } }}
      />
    );
    const { rerender } = render(page());
    rerender(page());
    await screen.findByTestId("clover-canvas-viewport", {}, { timeout: 3000 });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    rerender(page());
    await act(async () => {});
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([book.id, notes]);
  });

  it("goes from one Presentation 2 object to another", async () => {
    const older = (name: string) => ({
      "@context": "http://iiif.io/api/presentation/2/context.json",
      "@id": `https://example.org/${name}`,
      "@type": "sc:Manifest",
      label: name,
      sequences: [
        {
          "@type": "sc:Sequence",
          canvases: [
            {
              "@id": `https://example.org/${name}/canvas`,
              "@type": "sc:Canvas",
              label: name,
              width: 600,
              height: 800,
              images: [],
            },
          ],
        },
      ],
    });
    const { rerender } = render(<Canvas iiifContent={older("Atlas")} />);
    const shows = (name: string) =>
      waitFor(
        () =>
          expect(
            screen.getByTestId("clover-canvas-viewport"),
          ).toHaveAccessibleName(name),
        { timeout: 3000 },
      );
    await shows("Atlas");
    rerender(<Canvas iiifContent={older("Gazetteer")} />);
    await shows("Gazetteer");
  });

  // N85: the alert took the view's place and no focus, which was left on the page.
  describe("given another content", () => {
    const nothing = { ...bookJson, id: "https://example.org/none", items: [] };
    const page = (iiifContent: unknown) => (
      <>
        <Canvas iiifContent={iiifContent as never} />
        <button type="button">Outside</button>
      </>
    );
    const view = () =>
      screen.findByTestId("clover-canvas-viewport", {}, { timeout: 3000 });

    it("gives focus on its view to what says why it has none, and that to the next view", async () => {
      const { rerender } = render(page(bookJson));
      (await view()).focus();
      rerender(page(nothing));
      expect(document.body).not.toHaveFocus();
      expect(await screen.findByRole("alert")).toHaveFocus();
      rerender(page(bookJson));
      expect(document.body).not.toHaveFocus();
      expect(await view()).toHaveFocus();
    });

    it("leaves focus where it was put meanwhile, and on the page where no view had it", async () => {
      const { rerender } = render(page(bookJson));
      (await view()).focus();
      rerender(page(nothing));
      const outside = screen.getByRole("button", { name: "Outside" });
      act(() => outside.focus());
      await screen.findByRole("alert");
      expect(outside).toHaveFocus();
      act(() => outside.blur());
      rerender(page(bookJson));
      await view();
      expect(document.body).toHaveFocus();
      rerender(page(nothing));
      await screen.findByRole("alert");
      expect(document.body).toHaveFocus();
    });
  });

  // It goes with its Canvas: focus on it was left on the page where no Body kept it.
  describe("a hotspot with focus, as another Canvas shows", () => {
    /** The book, a note on each of its first two pages. */
    const noted = {
      ...bookJson,
      id: "https://example.org/noted",
      items: bookJson.items.slice(0, 2).map((canvas, index) => ({
        ...canvas,
        annotations: [
          {
            id: `https://example.org/noted/page/${index}`,
            type: "AnnotationPage",
            items: [
              {
                id: `https://example.org/noted/${index}`,
                type: "Annotation",
                motivation: "commenting",
                body: { type: "TextualBody", value: `Note ${index + 1}` },
                target: `${canvas.id}#xywh=10,10,200,200`,
              },
            ],
          },
        ],
      })),
    };
    const pages = p4(noted).items as any[];
    const focusOnNote = async () => {
      await open();
      // The renderer's own, in the view.
      screen
        .getByTestId("clover-canvas-viewport")
        .append(renderer.overlays.container);
      const note = await within(renderer.overlays.container).findByRole(
        "radio",
        { name: "Note 1" },
      );
      act(() => note.focus());
      expect(note).toHaveFocus();
    };

    it("goes to the view of the Canvas handed to it next", async () => {
      const page = (index: number) => (
        <Canvas
          canvases={[pages[index]]}
          annotations={[
            {
              annotation: pages[index].annotations[0].items[0],
              targetIndex: 0,
            },
          ]}
        />
      );
      const { rerender } = render(page(0));
      await focusOnNote();
      rerender(page(1));
      expect(screen.getByTestId("clover-canvas-viewport")).toHaveFocus();
    });

    it("goes to the view of its Root's next Canvas, with no Body around it", async () => {
      let clover: ReturnType<typeof useClover>["clover"];
      const Spy = () => {
        clover = useClover().clover;
        return null;
      };
      render(
        <Root iiifContent={noted as never}>
          <Canvas />
          <Spy />
        </Root>,
      );
      await screen.findByTestId("clover-canvas-viewport");
      await focusOnNote();
      act(() => clover.next());
      expect(screen.getByTestId("clover-canvas-viewport")).toHaveFocus();
    });

    it("goes to the view of the image shown in place of its own", async () => {
      const [annotation] = pages[0].annotations[0].items;
      const image = (src: string, annotations = [annotation]) => (
        <Canvas
          src={src}
          annotations={annotations.map((annotation) => ({
            annotation,
            targetIndex: 0,
          }))}
        />
      );
      const { rerender } = render(image("https://example.org/1.jpg"));
      await focusOnNote();
      rerender(image("https://example.org/2.jpg", []));
      expect(screen.getByTestId("clover-canvas-viewport")).toHaveFocus();
    });
  });

  // What said so took no focus, and stood in place of every Canvas after it.
  it("gives focus to what says its view broke, and that to the next Canvas's", async () => {
    // React says each error it catches on the console too.
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    let clover: ReturnType<typeof useClover>["clover"];
    /** A page's own control, which breaks on the second Canvas. */
    const Control = () => {
      clover = useClover().clover;
      if (useActiveCanvas()?.id === p4(bookJson).items[1].id)
        throw new Error("It broke");
      return <button type="button">Host control</button>;
    };
    render(
      <Root iiifContent={bookJson as never}>
        <Canvas>
          <Control />
        </Canvas>
      </Root>,
    );
    await open();
    act(() => screen.getByRole("button", { name: "Host control" }).focus());
    act(() => clover.next());
    expect(screen.getByRole("alert")).toHaveTextContent("It broke");
    expect(screen.getByRole("alert")).toHaveFocus();
    act(() => clover.next());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("clover-canvas-viewport")).toHaveFocus();
    said.mockRestore();
  });

  it("loads the Canvas a content state names, its annotation drawn there", async () => {
    const BOOK = "https://example.org/book.json";
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ ...bookJson, id: BOOK }), {
          headers: { "Content-Type": "application/json" },
        }),
    );
    render(
      <Canvas
        iiifContent={{
          "@context": "http://iiif.io/api/presentation/3/context.json",
          id: "https://example.org/state/1",
          type: "Annotation",
          motivation: ["contentState"],
          target: {
            type: "SpecificResource",
            source: {
              id: bookJson.items[2].id,
              type: "Canvas",
              partOf: [{ id: BOOK, type: "Manifest" }],
            },
            selector: { type: "FragmentSelector", value: "xywh=10,20,30,40" },
          },
          body: [
            { type: "TextualBody", value: "A note", format: "text/plain" },
          ],
        }}
        options={{ request: { fetch } }}
      />,
    );
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    expect(fetch).toHaveBeenCalledWith(BOOK, expect.anything());
    await open();
    await waitFor(() => expect(hotspot("A note")).toBeInTheDocument());
    // Its region framed, as a Root frames a deep link's, whole as the view changes size.
    expect(renderer.fitBounds).toHaveBeenCalledWith(
      expect.anything(),
      true,
      undefined,
      true,
    );
  });

  /*
   * In a Root's order, whichever part a page has: what was opened first. Where a link has
   * words of its own too, what it points at was left out (2027-01-01), as a Root leaves it.
   */
  it.each([
    ["annotations given as the content", (mine: { id: string }) => mine],
    [
      "those that a link with words of its own points at",
      ({ id }: { id: string }) => ({
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: "https://example.org/state/1",
        type: "Annotation",
        motivation: ["contentState"],
        body: { type: "TextualBody", value: "Look", format: "text/plain" },
        target: { id, type: "AnnotationPage" },
      }),
    ],
  ])("has %s before the Canvas's own, over it", async (_, opened) => {
    const id = "https://example.org/print/canvas/1";
    const on = (name: string, value: string) => ({
      id: `https://example.org/${name}`,
      type: "Annotation",
      motivation: ["commenting"],
      body: { type: "TextualBody", value, format: "text/plain" },
      target: {
        type: "SpecificResource",
        source: {
          id,
          type: "Canvas",
          partOf: [{ id: "https://example.org/print", type: "Manifest" }],
        },
        selector: { type: "FragmentSelector", value: "xywh=600,600,100,80" },
      },
    });
    const page = (name: string, items: unknown[]) => ({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: `https://example.org/${name}`,
      type: "AnnotationPage",
      items,
    });
    const print = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/print",
      type: "Manifest",
      label: { en: ["Print"] },
      items: [
        {
          id,
          type: "Canvas",
          width: 1000,
          height: 1000,
          items: [
            page("paint", [
              {
                id: "https://example.org/image",
                type: "Annotation",
                motivation: "painting",
                body: {
                  id: "https://example.org/1.jpg",
                  type: "Image",
                  format: "image/jpeg",
                  width: 1000,
                  height: 1000,
                },
                target: id,
              },
            ]),
          ],
          annotations: [page("tags", [on("tag", "Theirs")])],
        },
      ],
    };
    const added = page("mine", [on("mine#1", "Mine")]);
    const fetch = vi.fn(
      async (input: RequestInfo | URL) =>
        new Response(
          JSON.stringify(String(input) === added.id ? added : print),
          { headers: { "Content-Type": "application/json" } },
        ),
    );
    render(
      <Canvas
        iiifContent={opened(added) as never}
        options={{ request: { fetch } }}
      />,
    );
    await screen.findByTestId("clover-canvas-viewport", undefined, {
      timeout: 3000,
    });
    await open();
    await waitFor(() => expect(hotspot("Mine")).toBeInTheDocument());
    const boxes = Array.from<HTMLElement>(
      renderer.overlays.container.querySelectorAll(".clover-canvas-annotation"),
    );
    expect(boxes).toEqual([boxOf(hotspot("Mine")), boxOf(hotspot("Theirs"))]);
    const [mine, theirs] = boxes.map((box) =>
      Number(box.style.getPropertyValue("--clover-annotation-depth")),
    );
    expect(mine).toBeGreaterThan(theirs);
  });

  // Cookbook 0022: its hotspot leads to the Manifest's other Canvas, which it then shows.
  it("follows a linking hotspot to another Canvas of what it loaded, focus kept on its viewport", async () => {
    render(<Canvas iiifContent={hotspotJson as any} />);
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    await open();
    const link = await within(renderer.overlays.container).findByRole("radio", {
      name: "A link to a close up of Gänseliesel-Brunnen fountain.",
    });
    renderer.setImages.mockClear();
    fireEvent.click(link);
    await waitFor(() =>
      expect(renderer.setImages).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            service: expect.stringContaining("fountain"),
          }),
        ],
        expect.anything(),
      ),
    );
    expect(screen.getByTestId("clover-canvas-viewport")).toHaveFocus();
  });

  // A Scene is a Root's to show, by the Body it is in: a Canvas alone has none for it.
  it("keeps its Canvas where a link leads to a Scene of what it loaded", async () => {
    const manifest = p4(hotspotJson);
    const [first, linked] = manifest.items;
    const [{ body: words }] = first.annotations[0].items;
    words.items.find(({ source }: any) => source).source.type = "Scene";
    render(
      <Canvas
        iiifContent={{
          ...manifest,
          items: [first, { ...modelJson.items[0], id: linked.id }],
        }}
      />,
    );
    await screen.findByTestId("clover-canvas-viewport");
    await open();
    const link = await within(renderer.overlays.container).findByRole("radio", {
      name: "A link to a close up of Gänseliesel-Brunnen fountain.",
    });
    renderer.setImages.mockClear();
    fireEvent.click(link);
    await act(async () => undefined);
    expect(screen.getByTestId("clover-canvas-viewport")).toHaveFocus();
    expect(renderer.setImages).not.toHaveBeenCalled();
    expect(link).toBeInTheDocument();
  });

  // Cookbook 0266: a comment on the whole Canvas has no region; the caption shows it.
  it("shows comments on the whole Canvas in its caption", async () => {
    render(<Canvas iiifContent={fullCanvasJson as any} />);
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "About" }));
    const caption = screen.getByTestId("clover-canvas-caption");
    await waitFor(() =>
      expect(caption).toHaveTextContent(
        "Göttinger Marktplatz mit Gänseliesel Brunnen",
      ),
    );
    expect(caption).toHaveTextContent("Annotations");
    expect(caption.querySelector(".clover-annotations-text")).toHaveAttribute(
      "lang",
      "de",
    );
  });

  // Cookbook 0154: a Manifest's navPlace, on a map, from the Canvas's controls.
  it("offers a Map control where the Manifest has a place, opening it on a map", async () => {
    render(<Canvas iiifContent={navPlaceJson as any} />);
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    await open();
    const control = await screen.findByRole("button", { name: "Map" });
    expect(control).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(control);
    await loaded();
    const box = await screen.findByRole("group", {
      name: "The Laocoön Bronze",
    });
    // An Inset, as Document's map box is (Mat, 2026-11-15: "this is the standard for maps").
    expect(box).toHaveClass("clover-inset");
    expect(control).toHaveAttribute("aria-expanded", "true");
    expect(control).toHaveAttribute("aria-controls", box.id);
    // Closed, focus back on the control; and open again from it.
    fireEvent.click(within(box).getByRole("button", { name: "Close" }));
    expect(box).not.toBeInTheDocument();
    await waitFor(() => expect(control).toHaveFocus());
    fireEvent.click(control);
    expect(
      await screen.findByRole("group", { name: "The Laocoön Bronze" }),
    ).toHaveClass("clover-inset");
  });

  // A georeferenced map with no navPlace: its Map control opens the map it is warped onto.
  it("offers a Map control for a georeferenced Canvas, and expands its map in the Canvas's place", async () => {
    const manifest = evanston();
    expect((manifest as any).navPlace).toBeUndefined();
    render(<Canvas iiifContent={manifest as any} />);
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    await open();
    const control = await screen.findByRole("button", { name: "Map" });
    fireEvent.click(control);
    await loaded();
    const figure = screen.getByTestId("clover-canvas");
    const box = await screen.findByTestId("clover-canvas-place");
    expect(box).toHaveClass("clover-inset");
    const expand = () =>
      within(box).getByRole("button", { name: "Expand map" });
    const collapse = () =>
      within(box).getByRole("button", { name: "Collapse map" });
    await waitFor(() => expect(expand()).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeInTheDocument();

    // Expanded: the map takes the Canvas's place, and the view's controls go with it; the
    // page's picture over it trades them back, focus going on to it (WCAG 2.4.3).
    expand().focus();
    fireEvent.click(expand());
    await waitFor(() => expect(collapse()).toHaveFocus());
    expect(box).not.toHaveClass("clover-inset");
    // Its one Close, in the page's picture's box (Mat, 2026-11-16).
    const page = box.querySelector<HTMLElement>(".clover-canvas-place-page")!;
    expect(within(box).getAllByRole("button", { name: "Close" })).toEqual([
      within(page).getByRole("button", { name: "Close" }),
    ]);
    expect(figure).toHaveAttribute("data-place", "swapped");
    expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
    expect(control).toHaveAttribute("aria-expanded", "true");

    // Collapsed: the Canvas and its controls come back, focus on Expand map.
    fireEvent.click(collapse());
    await waitFor(() => expect(expand()).toHaveFocus());
    expect(figure).not.toHaveAttribute("data-place");
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeInTheDocument();

    // Escape, expanded: the first puts its Tip away (WCAG 1.4.13), the next closes the box
    // and brings the Canvas back, focus on the control.
    fireEvent.click(expand());
    await waitFor(() => expect(collapse()).toHaveFocus());
    fireEvent.keyDown(collapse(), { key: "Escape" });
    fireEvent.keyDown(collapse(), { key: "Escape" });
    expect(box).not.toBeInTheDocument();
    expect(figure).not.toHaveAttribute("data-place");
    await waitFor(() => expect(control).toHaveFocus());

    // Expanded, the Close on the page's picture puts the picture away, as the map's Image
    // control does, never the map, which keeps the Body (Mat, 2026-11-19; Image and focus:
    // `Map.test.tsx`).
    fireEvent.click(control);
    const again = await screen.findByTestId("clover-canvas-place");
    await waitFor(() =>
      expect(
        within(again).getByRole("button", { name: "Expand map" }),
      ).toBeInTheDocument(),
    );
    fireEvent.click(within(again).getByRole("button", { name: "Expand map" }));
    const picture = await waitFor(() => {
      const found = again.querySelector<HTMLElement>(
        ".clover-canvas-place-page",
      );
      expect(found).not.toBeNull();
      return found!;
    });
    fireEvent.click(within(picture).getByRole("button", { name: "Close" }));
    expect(again.querySelector(".clover-canvas-place-page")).toBeNull();
    expect(again).toBeInTheDocument();
    expect(figure).toHaveAttribute("data-place", "swapped");
    expect(control).toHaveAttribute("aria-expanded", "true");
  });

  /*
   * A georeferenced image pressed in Annotations opens the Root's map in its box over the
   * Canvas, or, where a map fills the Body already, there (Mat, 2026-11-26: "if the person
   * is looking at the image, the inset should open. if the map is open already, it should
   * frame the view"; 2026-11-13 opened it expanded).
   */
  it("opens the Root's map over the Canvas for a place pressed in Annotations, filling the Body where a map does", async () => {
    render(
      <Root iiifContent={evanston() as never}>
        <Canvas />
        <Annotations />
      </Root>,
    );
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    await open();
    // A radio of the list's group, saying that it opens the map (WCAG 3.2.2).
    const find = await screen.findByRole("radio", {
      description: "Find on the map",
    });
    expect(find).not.toBeChecked();
    act(() => find.focus());
    fireEvent.click(find);
    await loaded();
    const figure = screen.getByTestId("clover-canvas");
    const asked = () =>
      screen
        .queryAllByTestId("clover-canvas-place")
        .find((box) => box.id.startsWith("place-asked-"));
    // Its box loads with MapLibre's map, as it first opens, over the Canvas, which stays.
    await waitFor(() => expect(asked()).toBeDefined());
    const box = asked()!;
    expect(box).toHaveClass("clover-inset");
    expect(box).not.toHaveAttribute("data-swapped");
    expect(figure).not.toHaveAttribute("data-place");
    expect(box).toHaveAccessibleName("Map");
    // Focus stays on what was picked, now checked.
    expect(find).toHaveFocus();
    expect(find).toBeChecked();

    // Expanded, it fills the Body; pressed again, it keeps it.
    fireEvent.click(within(box).getByRole("button", { name: "Expand map" }));
    await waitFor(() =>
      expect(figure).toHaveAttribute("data-place", "swapped"),
    );
    fireEvent.click(find);
    await waitFor(() =>
      expect(asked()).toHaveAttribute("data-swapped", "true"),
    );
    expect(figure).toHaveAttribute("data-place", "swapped");

    // Collapsed, it stays, in its box over the Canvas, which comes back.
    fireEvent.click(within(box).getByRole("button", { name: "Collapse map" }));
    expect(figure).not.toHaveAttribute("data-place");
    expect(box).toHaveClass("clover-inset");

    // Closed: put away, focus back on the place in the list.
    fireEvent.click(within(box).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(asked()).toBeUndefined());
    expect(find).toHaveFocus();
    expect(find).not.toBeChecked();
  });

  // nulib-ds/clover#440: the menu over the Body lists the view's georeferenced images,
  // each pictured with the map's pin as the Annotations section lists it.
  it("lists a georeferenced image in the Canvas's annotations menu, opening the map from it", async () => {
    render(
      <Root iiifContent={evanston() as never}>
        <Canvas />
      </Root>,
    );
    await waitFor(
      () =>
        expect(
          screen.getByTestId("clover-canvas-viewport"),
        ).toBeInTheDocument(),
      { timeout: 3000 },
    );
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Annotations" }));
    const menu = await screen.findByTestId("clover-canvas-annotation-menu");
    const sheet = await waitFor(() => {
      const found = menu.querySelector<HTMLElement>(
        "label.clover-annotations-place",
      );
      expect(found).not.toBeNull();
      return found!;
    });
    expect(
      sheet.querySelector(
        ".clover-annotations-place-picture > .clover-annotations-place-glyph",
      ),
    ).toHaveAttribute("aria-hidden", "true");
    // No page's title over the entries: by the Canvas alone.
    expect(menu.querySelector(".clover-annotations-title")).toBeNull();
    const radio = within(sheet).getByRole("radio");
    expect(radio).not.toBeChecked();
    // An arrow key only moves through the menu, and sends no click (WCAG 3.2.2).
    fireEvent.keyDown(radio, { key: "ArrowDown" });
    expect(screen.getByTestId("clover-canvas")).not.toHaveAttribute(
      "data-place",
    );
    // Pressed: the map opens in its box over the Canvas, and the menu closes, focus on its
    // control, which stays while the map shows (WCAG 2.4.3).
    fireEvent.pointerDown(sheet);
    fireEvent.click(radio);
    const control = screen.getByRole("button", { name: "Annotations" });
    expect(control).toHaveFocus();
    expect(screen.queryByTestId("clover-canvas-annotation-menu")).toBeNull();
    await loaded();
    const figure = screen.getByTestId("clover-canvas");
    const box = await waitFor(() => {
      const found = screen
        .queryAllByTestId("clover-canvas-place")
        .find((each) => each.id.startsWith("place-asked-"));
      expect(found).toBeDefined();
      return found!;
    });
    expect(figure).not.toHaveAttribute("data-place");
    // Expanded, it fills the Body.
    fireEvent.click(
      await within(box).findByRole("button", { name: "Expand map" }),
    );
    await waitFor(() =>
      expect(figure).toHaveAttribute("data-place", "swapped"),
    );
    // Over the map, its control stays, the row's last, and its menu opens over the map,
    // which keeps the Body (Mat, 2026-11-19; their place: `Body/Caption.css`).
    fireEvent.click(control);
    await screen.findByTestId("clover-canvas-annotation-menu");
    expect(figure).toHaveAttribute("data-place", "swapped");
  });

  /*
   * Mat, 2026-11-19: "Bring it back". An annotation targeting the Canvas, a textual one or
   * one whose body is a place, picked while a map fills the Body, brings the Canvas back,
   * framed on it: the map closes.
   */
  describe("an annotation targeting the Canvas, picked over the map", () => {
    const described = () => {
      const manifest = evanston();
      manifest.items[0].annotations.push({
        id: "https://example.org/evanston/described",
        type: "AnnotationPage",
        items: [
          {
            id: "https://example.org/evanston/described/campus",
            type: "Annotation",
            motivation: "describing",
            body: {
              type: "TextualBody",
              value: "Northwestern University",
              format: "text/plain",
            },
            target: `${DC_CANVAS_ID}#xywh=3000,1500,800,600`,
          },
          // Cookbook 0139: a region tagged with the place it shows.
          {
            id: "https://example.org/evanston/described/lake",
            type: "Annotation",
            motivation: "tagging",
            body: {
              type: "Feature",
              properties: { label: { en: ["Lake Michigan"] } },
              geometry: { type: "Point", coordinates: [-87.66, 42.05] },
            },
            target: `${DC_CANVAS_ID}#xywh=5000,4000,900,700`,
          },
        ],
      });
      return manifest;
    };
    const figure = () => screen.getByTestId("clover-canvas");
    const asked = () =>
      screen
        .queryAllByTestId("clover-canvas-place")
        .find((box) => box.id.startsWith("place-asked-"));
    const menu = () => screen.getByTestId("clover-canvas-annotation-menu");
    const menuControl = () =>
      screen.getByRole("button", { name: "Annotations" });
    const openMenu = async () => {
      fireEvent.click(menuControl());
      return screen.findByTestId("clover-canvas-annotation-menu");
    };
    // A georeferenced image pressed in the menu, its map then expanded: it fills the Body.
    const showSheet = async () => {
      const sheet = await waitFor(() => {
        const found = menu().querySelector<HTMLElement>(
          "label.clover-annotations-place",
        );
        expect(found).not.toBeNull();
        return found!;
      });
      fireEvent.pointerDown(sheet);
      fireEvent.click(within(sheet).getByRole("radio"));
      await loaded();
      await waitFor(() => expect(asked()).toBeDefined());
      fireEvent.click(
        await within(asked()!).findByRole("button", { name: "Expand map" }),
      );
      await waitFor(() =>
        expect(figure()).toHaveAttribute("data-place", "swapped"),
      );
    };
    const campus = () =>
      within(menu()).getByRole("radio", { name: "Northwestern University" });
    const press = (radio: HTMLElement) => {
      fireEvent.pointerDown(radio.closest("label")!);
      fireEvent.click(radio);
    };

    it("in the menu over the map: the Canvas comes back, the menu staying, focus with it", async () => {
      render(
        <Root iiifContent={described() as never}>
          <Canvas />
        </Root>,
      );
      await waitFor(
        () =>
          expect(
            screen.getByTestId("clover-canvas-viewport"),
          ).toBeInTheDocument(),
        { timeout: 3000 },
      );
      await open();
      await openMenu();
      await showSheet();
      await openMenu();
      const radio = campus();
      act(() => radio.focus());
      renderer.fitAnnotation.mockClear();
      press(radio);
      await waitFor(() => expect(figure()).not.toHaveAttribute("data-place"));
      expect(asked()).toBeUndefined();
      expect(renderer.fitAnnotation).toHaveBeenCalled();
      expect(
        screen.getByRole("button", { name: "Zoom in" }),
      ).toBeInTheDocument();
      // The menu stays open to move on, focus on what was picked (WCAG 2.4.3).
      expect(campus()).toBeChecked();
      expect(campus()).toHaveFocus();

      // The georeferenced image pressed lets go of it, the one pressed alone chosen (Mat,
      // 2026-11-26: "whichever annotation is clicked should appear active"); picked again
      // over the map: back again.
      fireEvent.keyDown(campus(), { key: "Escape" });
      await openMenu();
      await showSheet();
      await openMenu();
      expect(campus()).not.toBeChecked();
      press(campus());
      await waitFor(() => expect(figure()).not.toHaveAttribute("data-place"));
      expect(asked()).toBeUndefined();
    });

    // Cookbook 0139 over the map: the Canvas back, and the place's own box over it.
    it("one whose body is a place: the Canvas comes back with its box, focus on the menu's control", async () => {
      render(
        <Root iiifContent={described() as never}>
          <Canvas />
        </Root>,
      );
      await waitFor(
        () =>
          expect(
            screen.getByTestId("clover-canvas-viewport"),
          ).toBeInTheDocument(),
        { timeout: 3000 },
      );
      await open();
      await openMenu();
      await showSheet();
      await openMenu();
      const lake = within(menu()).getByRole("radio", {
        name: /Lake Michigan/,
      });
      act(() => lake.focus());
      press(lake);
      // The menu closes first, focus on its control (WCAG 2.4.3).
      expect(screen.queryByTestId("clover-canvas-annotation-menu")).toBeNull();
      expect(menuControl()).toHaveFocus();
      await waitFor(() => expect(figure()).not.toHaveAttribute("data-place"));
      expect(asked()).toBeUndefined();
      await loaded();
      const own = await waitFor(() => {
        const found = screen
          .queryAllByTestId("clover-canvas-place")
          .find((box) => box.id.startsWith("place-of-"));
        expect(found).toBeDefined();
        return found!;
      });
      expect(own).not.toHaveAttribute("data-swapped");
      expect(menuControl()).toHaveFocus();
    });

    /*
     * Mat, 2026-11-26: toggling between a georeferenced image pressed and a place picked
     * keeps the one box and its map, only what is chosen changing ("rerendering when
     * toggling annotations even though the map does not change beyond an active/inactive
     * toggle"); the one pressed or picked alone is active.
     */
    it("keeps one box and its map as a place picked and an image pressed take turns", async () => {
      render(
        <Root iiifContent={described() as never}>
          <Canvas />
          <Annotations />
        </Root>,
      );
      await waitFor(
        () =>
          expect(
            screen.getByTestId("clover-canvas-viewport"),
          ).toBeInTheDocument(),
        { timeout: 3000 },
      );
      await open();
      const sheet = await screen.findByRole("radio", {
        description: "Find on the map",
      });
      fireEvent.click(sheet);
      await loaded();
      const map = await waitFor(() => {
        const found = asked()?.querySelector(".clover-geomap");
        expect(found).toBeTruthy();
        return found!;
      });
      const box = asked()!;
      expect(sheet).toBeChecked();

      // The place picked: the same box and map, the image let go.
      fireEvent.click(beside("Lake Michigan"));
      await waitFor(() => expect(box.id).toMatch(/^place-of-/));
      expect(box).toBeInTheDocument();
      expect(box.querySelector(".clover-geomap")).toBe(map);
      expect(asked()).toBeUndefined();
      expect(sheet).not.toBeChecked();

      // The image pressed again: still the same, the place let go.
      fireEvent.click(sheet);
      await waitFor(() => expect(box.id).toMatch(/^place-asked-/));
      expect(box.querySelector(".clover-geomap")).toBe(map);
      expect(sheet).toBeChecked();
      expect(figure()).not.toHaveAttribute("data-place");

      // Over the map filling the Body, the place picked beside it: the Canvas back, with
      // its box, the pick kept (Mat, 2026-11-26: "the inset for map should render").
      fireEvent.click(within(box).getByRole("button", { name: "Expand map" }));
      await waitFor(() =>
        expect(figure()).toHaveAttribute("data-place", "swapped"),
      );
      const lake = beside("Lake Michigan");
      fireEvent.click(lake);
      await waitFor(() => expect(figure()).not.toHaveAttribute("data-place"));
      await waitFor(() => expect(box.id).toMatch(/^place-of-/));
      expect(box).toBeInTheDocument();
      // One entry is checked: the place picked, in the image's place.
      expect(lake).toBeChecked();
      expect(sheet).not.toBeChecked();
    });

    it("over its Map control's map, and in the Annotations section, as in the menu", async () => {
      render(
        <Root iiifContent={described() as never}>
          <Canvas />
          <Annotations />
        </Root>,
      );
      await waitFor(
        () =>
          expect(
            screen.getByTestId("clover-canvas-viewport"),
          ).toBeInTheDocument(),
        { timeout: 3000 },
      );
      await open();
      // The Map control's box, expanded, closes for it.
      const map = await screen.findByRole("button", { name: "Map" });
      fireEvent.click(map);
      await loaded();
      const box = await screen.findByTestId("clover-canvas-place");
      const expand = await waitFor(() =>
        within(box).getByRole("button", { name: "Expand map" }),
      );
      fireEvent.click(expand);
      await waitFor(() =>
        expect(figure()).toHaveAttribute("data-place", "swapped"),
      );
      await openMenu();
      press(campus());
      await waitFor(() => expect(figure()).not.toHaveAttribute("data-place"));
      expect(box).not.toBeInTheDocument();
      expect(map).toHaveAttribute("aria-expanded", "false");

      // From the section, a place found on the map, its map expanded, then the annotation
      // on the image. The menu, still open, lists the same, as radios too.
      const section = within(
        document.querySelector<HTMLElement>(".clover-annotations")!,
      );
      const find = section.getByRole("radio", {
        description: "Find on the map",
      });
      fireEvent.click(find);
      await loaded();
      await waitFor(() => expect(asked()).toBeDefined());
      fireEvent.click(
        await within(asked()!).findByRole("button", { name: "Expand map" }),
      );
      await waitFor(() =>
        expect(figure()).toHaveAttribute("data-place", "swapped"),
      );
      const show = section.getByRole("radio", {
        name: "Northwestern University",
      });
      act(() => show.focus());
      fireEvent.click(show);
      await waitFor(() => expect(figure()).not.toHaveAttribute("data-place"));
      await waitFor(() => expect(asked()).toBeUndefined());
      expect(show).toHaveFocus();
    });

    // Alone, with no Root, its own menu's pick, the one picked already too.
    it("on a Canvas alone, as in a Root", async () => {
      render(<Canvas iiifContent={described() as never} />);
      await waitFor(
        () =>
          expect(
            screen.getByTestId("clover-canvas-viewport"),
          ).toBeInTheDocument(),
        { timeout: 3000 },
      );
      await open();
      await openMenu();
      press(campus());
      expect(campus()).toBeChecked();
      fireEvent.keyDown(campus(), { key: "Escape" });
      const map = screen.getByRole("button", { name: "Map" });
      fireEvent.click(map);
      await loaded();
      const box = await screen.findByTestId("clover-canvas-place");
      fireEvent.click(
        await waitFor(() =>
          within(box).getByRole("button", { name: "Expand map" }),
        ),
      );
      await waitFor(() =>
        expect(figure()).toHaveAttribute("data-place", "swapped"),
      );
      await openMenu();
      press(campus());
      await waitFor(() => expect(figure()).not.toHaveAttribute("data-place"));
      expect(map).toHaveAttribute("aria-expanded", "false");
      expect(campus()).toHaveFocus();
    });
  });

  it("renders an accessible, focusable viewport", () => {
    render(<Canvas src="https://example.org/a.jpg" label="A letter" />);
    const viewport = screen.getByRole("img", { name: "A letter" });
    expect(viewport).toHaveAttribute("tabindex", "0");
    expect(screen.getByTestId("clover-canvas")).toHaveAttribute(
      "data-status",
      "loading",
    );
  });

  it("says the viewport can be operated, and with which keys (WCAG 4.1.2)", () => {
    render(<Canvas src="https://example.org/a.jpg" label="A letter" />);
    const viewport = screen.getByRole("img", { name: "A letter" });
    expect(viewport).toHaveAttribute("aria-roledescription", "zoomable image");
    expect(viewport).toHaveAttribute(
      "aria-keyshortcuts",
      "ArrowLeft ArrowRight ArrowUp ArrowDown Plus - 0 R Shift+R",
    );
    expect(viewport).toHaveAccessibleDescription(
      "Use the arrow keys to pan, with Shift for larger steps, plus and minus to zoom, 0 to reset the view, and R or Shift+R to rotate.",
    );
  });

  // N44 (2026-11-25): a layout that takes the viewport's keys says its own.
  it("says a layout's own keys in place of the camera's, in their language", () => {
    render(
      <Canvas
        src="https://example.org/a.jpg"
        label="A letter"
        viewportKeys={{
          shortcuts: "ArrowUp ArrowDown Enter",
          description: "Flèches pour les pages.",
          lang: "fr",
        }}
      />,
    );
    const viewport = screen.getByRole("img", { name: "A letter" });
    expect(viewport).toHaveAttribute(
      "aria-keyshortcuts",
      "ArrowUp ArrowDown Enter",
    );
    expect(viewport).toHaveAccessibleDescription("Flèches pour les pages.");
    expect(screen.getByText("Flèches pour les pages.")).toHaveAttribute(
      "lang",
      "fr",
    );
  });

  it("makes its controls' ids as Clover makes every id, so two copies of Clover on a page never share one (WCAG 4.1.2)", () => {
    // An element's prefix, as each of the elements' hosts gives it.
    render(
      <IdPrefixContext.Provider value="clover-7-">
        <Canvas src="https://example.org/a.jpg" label="A letter" />
      </IdPrefixContext.Provider>,
    );
    const viewport = screen.getByRole("img", { name: "A letter" });
    const keys = viewport
      .getAttribute("aria-describedby")!
      .split(" ")
      .find((id) => id.startsWith("keys-"));
    expect(keys).toMatch(/^keys-clover-canvas-clover-7-/);
    expect(document.getElementById(keys!)).not.toBeNull();
    expect(screen.getByRole("button", { name: "Zoom in" }).id).toMatch(
      /^zoomIn-clover-canvas-clover-7-/,
    );
  });

  it("gives a lone recording's viewport media's keys, and no image's role description", () => {
    render(<Canvas canvases={[p4(audioJson).items[0]]} />);
    const viewport = screen.getByTestId("clover-canvas-viewport");
    expect(viewport).not.toHaveAttribute("aria-roledescription");
    expect(viewport).toHaveAttribute("aria-keyshortcuts", "K Space J L M");
    expect(viewport).toHaveAccessibleDescription(/Space or K to play or pause/);
  });

  it("names no camera keys, nor the image as zoomable, when the host holds it still", () => {
    render(
      <Canvas
        src="https://example.org/a.jpg"
        label="A letter"
        options={{ gestures: { navigable: false } }}
      />,
    );
    const viewport = screen.getByRole("img", { name: "A letter" });
    expect(viewport).not.toHaveAttribute("aria-roledescription");
    expect(viewport).not.toHaveAttribute("aria-keyshortcuts");
    expect(viewport).not.toHaveAttribute("aria-describedby");
    // No grab hand, and nothing panned clear of the controls.
    expect(screen.getByTestId("clover-canvas")).toHaveAttribute(
      "data-navigable",
      "false",
    );
  });

  it("holds a Canvas that paints nothing still, its name in its Body (Cookbook 0283)", () => {
    // f. 1v, a page missing from the book: `items` empty, a label saying so.
    render(<Canvas canvases={[missingImage.items[1]]} instanceId="x" />);
    const viewport = screen.getByRole("img", { name: "f. 1v — MISSING" });
    expect(viewport).not.toHaveAttribute("aria-roledescription");
    expect(viewport).not.toHaveAttribute("aria-keyshortcuts");
    expect(screen.getByTestId("clover-canvas")).toHaveAttribute(
      "data-navigable",
      "false",
    );
    expect(renderer.setGestures).toHaveBeenCalledWith({ navigable: false });
    // Nothing to zoom, turn, reset or see full screen: the Canvas's own information alone.
    const buttons = screen
      .getByTestId("clover-canvas-controls")
      .querySelectorAll("button");
    expect([...buttons].map((b) => b.dataset.button)).toEqual(["information"]);
    // Its name in the middle of the Body, for the eye: the viewport says it already.
    const note = document.querySelector(".clover-body-note");
    expect(note).toHaveTextContent("f. 1v — MISSING");
    expect(note).toHaveAttribute("aria-hidden", "true");
    expect(note?.querySelector("p")).toHaveAttribute("lang", "en");
  });

  it("keeps full screen, and its way out, on a Canvas that paints nothing reached in it", () => {
    let shown: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => shown,
    });
    try {
      const { container } = render(
        <div id="viewer">
          <Canvas canvases={[missingImage.items[1]]} instanceId="x" />
        </div>,
      );
      const fullScreen = (element: Element | null) =>
        act(() => {
          shown = element;
          document.dispatchEvent(new Event("fullscreenchange"));
        });
      // Full screen on another page, then on to the missing one: still full screen.
      fullScreen(container.querySelector("#viewer"));
      const exit = screen.getByRole("button", { name: "Exit full screen" });
      expect(exit).toHaveAttribute("data-button", "full-page");
      // Left, by its control: no way back in here, and focus on the Canvas, not lost.
      exit.focus();
      fullScreen(null);
      expect(screen.queryByRole("button", { name: /full screen/i })).toBeNull();
      expect(document.activeElement).toBe(
        screen.getByTestId("clover-canvas-viewport"),
      );
      // Focus that was not on it is left where it was.
      screen.getByTestId("clover-canvas-viewport").blur();
      fullScreen(container.querySelector("#viewer"));
      fullScreen(null);
      expect(document.body).toHaveFocus();
    } finally {
      Object.defineProperty(document, "fullscreenElement", {
        configurable: true,
        get: () => null,
      });
    }
  });

  it("shows nothing in the Body of a Canvas that paints nothing and has no name", () => {
    const unnamed = { ...missingImage.items[1], label: undefined };
    render(<Canvas canvases={[unnamed as any]} />);
    expect(document.querySelector(".clover-body-note")).toBeNull();
    expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
  });

  it("keeps a picture's controls beside a missing page in a spread", () => {
    render(
      <Canvas
        canvases={[missingImage.items[0], missingImage.items[1]]}
        instanceId="x"
      />,
    );
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeVisible();
    expect(document.querySelector(".clover-body-note")).toBeNull();
  });

  // `{shown && <Control />}` while not shown is no control of the host's: Document's Map
  // control, outside its full viewer, took the Canvas's row as given one (2026-11-14).
  it("takes children that are not shown as no controls of the host's", () => {
    const drawn = (children?: React.ReactNode) => {
      const { container, unmount } = render(
        <Canvas canvases={[placeholderVideo.items[0]]} instanceId="x">
          {children}
        </Canvas>,
      );
      const html = container.innerHTML;
      unmount();
      return html;
    };
    const none = drawn();
    const shown = false as boolean;
    expect(drawn(shown && <button type="button">Mine</button>)).toBe(none);
    expect(drawn(null)).toBe(none);
    expect(drawn(<button type="button">Mine</button>)).not.toBe(none);
  });

  it("names no keys behind a placeholder, where none does anything", () => {
    render(<Canvas canvases={[placeholderVideo.items[0]]} />);
    const viewport = screen.getByTestId("clover-canvas-viewport");
    expect(viewport).not.toHaveAttribute("aria-keyshortcuts");
    expect(viewport).not.toHaveAttribute("aria-describedby");
  });

  it("names the viewport from the body's label, or generically, when given none", () => {
    const { unmount } = render(
      <Canvas
        body={{
          id: "https://example.org/a.jpg",
          type: "Image",
          label: { en: ["A map"] },
        }}
      />,
    );
    expect(screen.getByRole("img", { name: "A map" })).toBeInTheDocument();
    unmount();
    render(<Canvas src="https://example.org/a.jpg" />);
    expect(screen.getByRole("img", { name: "Image" })).toBeInTheDocument();
  });

  it("names the viewport in a Root from the Manifest's label when the Canvas has none", async () => {
    const unlabeled = {
      ...bookJson,
      label: { en: ["A book"] },
      items: [{ ...bookJson.items[0], label: undefined }],
    };
    render(
      <Root iiifContent={unlabeled}>
        <Canvas />
      </Root>,
    );
    expect(
      await screen.findByRole("img", { name: "A book" }),
    ).toBeInTheDocument();
  });

  it("tiles a body from its image service, keeping body.id as the fallback", () => {
    render(
      <Canvas
        body={{
          id: "https://example.org/iiif/abc/full/max/0/default.jpg",
          type: "Image",
          width: 8949,
          height: 5709,
          region: "100,200,300,400",
          service: [
            { "@id": "https://example.org/iiif/abc", "@type": "ImageService2" },
          ] as any,
        }}
      />,
    );
    expect(renderer.setImages).toHaveBeenCalledWith(
      [
        {
          id: "0:https://example.org/iiif/abc/full/max/0/default.jpg|100,200,300,400",
          service: "https://example.org/iiif/abc",
          url: "https://example.org/iiif/abc/full/max/0/default.jpg",
          width: 8949,
          height: 5709,
          region: "100,200,300,400",
        },
      ],
      expect.anything(),
    );
  });

  it("treats src as an image service with isTiledImage", () => {
    render(
      <Canvas src="https://example.org/iiif/abc/info.json" isTiledImage />,
    );
    expect(renderer.setImages).toHaveBeenCalledWith(
      [
        {
          id: "0:https://example.org/iiif/abc/info.json",
          service: "https://example.org/iiif/abc/info.json",
        },
      ],
      expect.anything(),
    );
  });

  it("does not reload when the parent re-renders with equal sources", () => {
    const { rerender } = render(<Canvas src={["a.jpg", "b.jpg"]} />);
    rerender(<Canvas src={["a.jpg", "b.jpg"]} />);
    expect(renderer.setImages).toHaveBeenCalledTimes(1);
    expect(CanvasRenderer).toHaveBeenCalledTimes(1);
  });

  it("hands over a handle when the renderer opens, and reports the viewport", () => {
    const onReady = vi.fn();
    const onViewportChange = vi.fn();
    render(
      <Canvas
        src="a.jpg"
        onReady={onReady}
        onViewportChange={onViewportChange}
      />,
    );
    act(() => {
      listeners.open();
      listeners.viewport();
    });
    expect(screen.getByTestId("clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );
    // A handle that delegates to the renderer, not the renderer itself.
    const handle = onReady.mock.calls[0][0];
    expect(handle).not.toBe(renderer);
    expect(handle.backendKind).toBe("webgl2");
    expect(handle.getBounds()).toEqual({ x: 1, y: 2, width: 3, height: 4 });
    handle.zoomBy(2);
    expect(renderer.zoomBy).toHaveBeenCalledWith(2, undefined, undefined);
    expect(onViewportChange).toHaveBeenCalledWith({
      x: 1,
      y: 2,
      width: 3,
      height: 4,
    });
  });

  it("frames no region through a handle whose view has gone", async () => {
    const onReady = vi.fn();
    const page = book.items[0];
    const { rerender } = render(<Canvas canvases={[page]} onReady={onReady} />);
    await open();
    const handle = onReady.mock.calls[0][0];
    const region = { x: 1, y: 2, width: 3, height: 4 };
    expect(handle.fitCanvasRect(page.id, region)).toBe(true);
    // Nothing to show, so its renderer goes: a region waits for the next one's handle.
    rerender(<Canvas canvases={[]} onReady={onReady} />);
    expect(renderer.dispose).toHaveBeenCalled();
    expect(handle.fitCanvasRect(page.id, region)).toBe(false);
    expect(handle.getCanvasRegion()).toBeNull();
  });

  it("renders a host's own controls in the cluster, after Clover's", () => {
    render(
      <Canvas src="a.jpg">
        <button type="button">Plugin</button>
      </Canvas>,
    );
    const cluster = screen.getByTestId("clover-canvas-controls");
    expect(cluster.lastElementChild).toHaveTextContent("Plugin");
  });

  describe("controls", () => {
    it("renders Image's cluster, with the same data-button hooks", () => {
      render(<Canvas src="a.jpg" instanceId="x" />);
      const buttons = screen
        .getByTestId("clover-canvas-controls")
        .querySelectorAll("button");
      // Full screen ends the view's controls (Mat, 2026-10-29).
      expect([...buttons].map((b) => b.dataset.button)).toEqual([
        "zoom-in",
        "zoom-out",
        "rotate-right",
        "rotate-left",
        "reset",
        "full-page",
      ]);
      expect(buttons[0]).toHaveAttribute("id", "zoomIn-x");
    });

    it("fills the window where an element cannot have full screen (iPhone Safari)", async () => {
      Object.defineProperty(document, "fullscreenEnabled", {
        configurable: true,
        value: undefined,
      });
      try {
        const { container } = render(<Canvas src="a.jpg" />);
        const figure = container.querySelector(".clover-canvas");
        fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
        expect(figure).toHaveAttribute("data-fill-screen");
        await waitFor(() =>
          expect(figure).toHaveAttribute("data-fullscreen", "true"),
        );
        fireEvent.click(
          screen.getAllByRole("button", { name: "Exit full screen" })[0],
        );
        expect(figure).not.toHaveAttribute("data-fill-screen");
      } finally {
        Object.defineProperty(document, "fullscreenEnabled", {
          configurable: true,
          value: true,
        });
      }
    });

    it("drives the renderer by click rather than OpenSeadragon's id binding", () => {
      render(<Canvas src="a.jpg" />);
      fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
      fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
      fireEvent.click(screen.getByRole("button", { name: "Rotate right" }));
      fireEvent.click(screen.getByRole("button", { name: "Rotate left" }));
      fireEvent.click(screen.getByRole("button", { name: "Reset zoom" }));
      expect(renderer.zoomBy).toHaveBeenNthCalledWith(1, 2);
      expect(renderer.zoomBy).toHaveBeenNthCalledWith(2, 0.5);
      expect(renderer.rotateBy).toHaveBeenNthCalledWith(1, 90);
      expect(renderer.rotateBy).toHaveBeenNthCalledWith(2, -90);
      expect(renderer.home).toHaveBeenCalled();
    });

    it("shows a subset of controls, or none", () => {
      const { rerender } = render(
        <Canvas src="a.jpg" controls={{ rotation: false }} />,
      );
      expect(
        screen.getByRole("button", { name: "Zoom in" }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Rotate right" })).toBeNull();

      rerender(<Canvas src="a.jpg" controls={false} />);
      expect(screen.queryByTestId("clover-canvas-controls")).toBeNull();
    });

    it("labels them in Clover's language, as Image does", async () => {
      // Inside `act`: what the tests before it load on demand may arrive meanwhile.
      await act(() => initCloverI18n().chooseInterfaceLanguage("fr"));
      try {
        render(<Canvas src="a.jpg" />);
        await loaded();
        expect(
          screen.getByRole("button", { name: "Zoom avant" }),
        ).toBeInTheDocument();
      } finally {
        act(() => {
          void initCloverI18n().chooseInterfaceLanguage();
        });
      }
    });

    describe("at a zoom limit", () => {
      // The view reports its limits as the image opens and as it moves.
      const reach = (next: Partial<typeof limits>) => {
        Object.assign(limits, next);
        act(() => listeners.viewport());
      };

      it("shows zoom in unavailable at the greatest zoom, and presses nothing", () => {
        render(<Canvas src="a.jpg" />);
        reach({ atMax: true });
        const zoomIn = screen.getByRole("button", { name: "Zoom in" });
        expect(zoomIn).toHaveAttribute("aria-disabled", "true");
        // Never `disabled`, which would take it from the keyboard.
        expect(zoomIn).not.toBeDisabled();
        fireEvent.click(zoomIn);
        expect(renderer.zoomBy).not.toHaveBeenCalled();
        const zoomOut = screen.getByRole("button", { name: "Zoom out" });
        expect(zoomOut).not.toHaveAttribute("aria-disabled");
        fireEvent.click(zoomOut);
        expect(renderer.zoomBy).toHaveBeenCalledWith(0.5);
      });

      it("shows zoom out unavailable at the least zoom", () => {
        render(<Canvas src="a.jpg" />);
        reach({ atMin: true });
        const zoomOut = screen.getByRole("button", { name: "Zoom out" });
        expect(zoomOut).toHaveAttribute("aria-disabled", "true");
        fireEvent.click(zoomOut);
        expect(renderer.zoomBy).not.toHaveBeenCalled();
      });

      it("shows reset unavailable at home, and available once the view moves", () => {
        render(<Canvas src="a.jpg" />);
        reach({ atHome: true });
        const reset = screen.getByRole("button", { name: "Reset zoom" });
        expect(reset).toHaveAttribute("aria-disabled", "true");
        fireEvent.click(reset);
        expect(renderer.home).not.toHaveBeenCalled();
        reach({ atHome: false });
        expect(reset).not.toHaveAttribute("aria-disabled");
        fireEvent.click(reset);
        expect(renderer.home).toHaveBeenCalled();
      });

      it("is available again once the view leaves the limit", () => {
        render(<Canvas src="a.jpg" />);
        reach({ atMax: true });
        const zoomIn = screen.getByRole("button", { name: "Zoom in" });
        expect(zoomIn).toHaveAttribute("aria-disabled", "true");
        reach({ atMax: false });
        expect(zoomIn).not.toHaveAttribute("aria-disabled");
        fireEvent.click(zoomIn);
        expect(renderer.zoomBy).toHaveBeenCalledWith(2);
      });

      it("reads the limits again when the image opens or changes", () => {
        render(<Canvas src="a.jpg" />);
        limits.atMax = true;
        act(() => listeners.open());
        const zoomIn = screen.getByRole("button", { name: "Zoom in" });
        expect(zoomIn).toHaveAttribute("aria-disabled", "true");
        limits.atMax = false;
        act(() => listeners.change());
        expect(zoomIn).not.toHaveAttribute("aria-disabled");
      });

      it("hands a replacement the state, and no handler while it holds", () => {
        const ZoomIn = vi.fn(({ buttonProps, label }: any) => (
          <button {...buttonProps}>{label}</button>
        ));
        render(<Canvas src="a.jpg" controlButtons={{ zoomIn: ZoomIn }} />);
        reach({ atMax: true });
        const props = ZoomIn.mock.lastCall![0].buttonProps;
        expect(props["aria-disabled"]).toBe(true);
        expect(props.onClick).toBeUndefined();
        const custom = screen.getByRole("button", { name: "Zoom in" });
        expect(custom).toHaveAttribute("aria-disabled", "true");
        fireEvent.click(custom);
        expect(renderer.zoomBy).not.toHaveBeenCalled();
      });

      it("reaches the controls behind More, where the tray shows them", async () => {
        render(<Canvas src="a.jpg" collapseControls="always" />);
        await loaded();
        reach({ atMax: true });
        fireEvent.click(
          screen.getByRole("button", { name: /^Expand viewer controls$/ }),
        );
        expect(
          within(
            screen.getByRole("group", { name: "Viewer controls" }),
          ).getByRole("button", { name: "Zoom in" }),
        ).toHaveAttribute("aria-disabled", "true");
      });
    });

    it("honors controlButtons replacements", () => {
      const ZoomIn = ({ buttonProps, label }: any) => (
        <button {...buttonProps} data-custom>
          {label}!
        </button>
      );
      render(<Canvas src="a.jpg" controlButtons={{ zoomIn: ZoomIn }} />);
      const custom = screen.getByRole("button", { name: "Zoom in" });
      expect(custom).toHaveAttribute("data-custom");
      fireEvent.click(custom);
      expect(renderer.zoomBy).toHaveBeenCalledWith(2);
    });
  });

  describe("navigator", () => {
    it("is off by default", () => {
      render(<Canvas src="a.jpg" />);
      expect(screen.queryByTestId("clover-canvas-navigator")).toBeNull();
      expect(renderer.attachNavigator).not.toHaveBeenCalled();
    });

    it("attaches an overview when turned on", () => {
      render(<Canvas src="a.jpg" navigator />);
      const navigator = screen.getByTestId("clover-canvas-navigator");
      expect(renderer.attachNavigator).toHaveBeenCalledWith(navigator);
    });
  });

  describe("annotations", () => {
    const annotations = [
      {
        targetIndex: 0,
        annotation: {
          id: "https://example.org/anno/1",
          type: "Annotation",
          body: [
            {
              type: "TextualBody",
              value: "<b>Fountain</b> &amp; square",
              format: "text/html",
            },
          ],
          target: "https://example.org/canvas#xywh=10,20,30,40",
        } as any,
      },
      {
        targetIndex: 0,
        annotation: {
          id: "https://example.org/anno/point",
          type: "Annotation",
          target: {
            source: "https://example.org/canvas",
            selector: { type: "PointSelector", x: 1, y: 2 },
          },
        } as any,
      },
    ];

    it("pins a named radio, in its label, to each rectangular target, once laid out", async () => {
      render(<Canvas src="a.jpg" annotations={annotations} label="Photo" />);
      expect(noHotspot(/Fountain/)).toBeNull();
      await open();

      // Hotspots must stay reachable: an `img` role would hide them.
      expect(screen.getByRole("group", { name: "Photo" })).toBeInTheDocument();
      // HTML bodies are read as text, never injected.
      const pinned = boxOf(hotspot("Fountain & square"));
      expect(pinned.tagName).toBe("LABEL");
      expect(pinned.querySelector("b")).toBeNull();
      expect(pinned.parentElement).toBe(renderer.overlays.container);
      expect(renderer.overlays.add).toHaveBeenCalledWith(pinned, {
        x: 10,
        y: 20,
        width: 30,
        height: 40,
      });
      // Only rect targets get a hotspot.
      expect(renderer.overlays.add).toHaveBeenCalledTimes(1);
    });

    it("marks the hovered or focused hotspot active and reports it", async () => {
      const onAnnotationActive = vi.fn();
      render(
        <Canvas
          src="a.jpg"
          annotations={annotations}
          onAnnotationActive={onAnnotationActive}
        />,
      );
      await open();
      const radio = hotspot("Fountain & square");
      const pinned = boxOf(radio);
      fireEvent.mouseOver(pinned);
      expect(pinned).toHaveAttribute("data-active", "true");
      expect(onAnnotationActive).toHaveBeenLastCalledWith(
        "https://example.org/anno/1",
      );
      fireEvent.mouseOut(pinned);
      expect(pinned).toHaveAttribute("data-active", "false");
      expect(onAnnotationActive).toHaveBeenLastCalledWith(null);
      // Its radio's focus, heard on its box.
      fireEvent.focus(radio);
      expect(pinned).toHaveAttribute("data-active", "true");
    });

    /*
     * A host that holds the highlight (`highlightedAnnotation`, as a Root does) hears of
     * a hotspot let go only while the highlight is that hotspot's. Another's stays: an
     * entry in focus in a list of the host's, as the picture moves a hotspot from under
     * a pointer at rest (Mat, 2026-12-02: "keyboard focusing on annotation should be
     * treated like a hover").
     */
    it("tells a host that holds the highlight of letting go of its own alone", async () => {
      const onAnnotationActive = vi.fn();
      const canvas = (highlighted: string | null) => (
        <Canvas
          src="a.jpg"
          annotations={annotations}
          highlightedAnnotation={highlighted}
          onAnnotationActive={onAnnotationActive}
        />
      );
      const { rerender } = render(canvas(null));
      await open();
      const pinned = boxOf(hotspot("Fountain & square"));
      fireEvent.mouseOver(pinned);
      expect(onAnnotationActive).toHaveBeenLastCalledWith(
        "https://example.org/anno/1",
      );
      // The host's own list takes the highlight, the pointer where it was: its entry is
      // the active one, and the hotspot going from under the pointer says nothing.
      rerender(canvas("https://example.org/anno/elsewhere"));
      expect(pinned).toHaveAttribute("data-active", "false");
      onAnnotationActive.mockClear();
      fireEvent.mouseOut(pinned);
      expect(onAnnotationActive).not.toHaveBeenCalled();
      // The highlight its own, it says so as it lets go.
      fireEvent.mouseOver(pinned);
      rerender(canvas("https://example.org/anno/1"));
      fireEvent.mouseOut(pinned);
      expect(onAnnotationActive).toHaveBeenLastCalledWith(null);
    });

    /*
     * The pick is let go by Escape in the Canvas (WCAG 2.1.1), as by a click or tap off
     * every hotspot (the renderer's `dismiss`, which the gestures ask before a zoom).
     */
    it("lets go of the picked hotspot on Escape or a click off it, and says Escape does", async () => {
      const onAnnotationSelect = vi.fn();
      render(
        <Canvas
          src="a.jpg"
          annotations={annotations}
          onAnnotationSelect={onAnnotationSelect}
        />,
      );
      await open();
      const viewport = screen.getByTestId("clover-canvas-viewport");
      expect(viewport.getAttribute("aria-keyshortcuts")).toMatch(/ Escape$/);
      expect(viewport).toHaveAccessibleDescription(
        /Press Escape to clear the selected annotation\.$/,
      );
      const radio = hotspot("Fountain & square");
      fireEvent.click(radio);
      expect(radio).toBeChecked();
      fireEvent.keyDown(viewport, { key: "Escape" });
      expect(radio).not.toBeChecked();
      expect(boxOf(radio)).toHaveAttribute("data-active", "false");
      expect(onAnnotationSelect).toHaveBeenLastCalledWith(null);

      fireEvent.click(radio);
      const [dismiss] = renderer.setDismiss.mock.calls.at(-1);
      let dismissed: boolean | undefined;
      act(() => {
        dismissed = dismiss();
      });
      expect(dismissed).toBe(true);
      expect(radio).not.toBeChecked();
      // Nothing left to let go: that tap zooms, as ever.
      act(() => {
        dismissed = dismiss();
      });
      expect(dismissed).toBe(false);
    });

    it("lists them in a menu from a comment control; picking one zooms to it", async () => {
      render(<Canvas src="a.jpg" annotations={annotations} />);
      await open();
      const control = screen.getByRole("button", { name: "Annotations" });
      expect(control).toHaveAttribute("data-button", "annotations");
      expect(control).toHaveAttribute("aria-expanded", "false");

      fireEvent.click(control);
      expect(control).toHaveAttribute("aria-expanded", "true");
      // Only the drawable (rectangular) annotation is listed, by its text.
      const menu = screen.getByTestId("clover-canvas-annotation-menu");
      const items = within(menu).getAllByRole("radio");
      expect(items).toHaveLength(1);
      const item = within(menu).getByRole("radio", {
        name: "Fountain & square",
      });
      expect(item).not.toBeChecked();

      fireEvent.click(item);
      expect(item).toBeChecked();
      expect(renderer.fitAnnotation).toHaveBeenCalledWith(
        {
          x: 10,
          y: 20,
          width: 30,
          height: 40,
        },
        true,
      );
      // Its hotspot stays highlighted, its radio the one checked there too.
      expect(hotspot("Fountain & square")).toBeChecked();
      expect(boxOf(hotspot("Fountain & square"))).toHaveAttribute(
        "data-active",
        "true",
      );

      fireEvent.keyDown(document, { key: "Escape" });
      expect(control).toHaveAttribute("aria-expanded", "false");
      expect(control).toHaveFocus();
    });

    // A cut by default; the glide only when the host asks for it.
    it("frames a picked annotation at once, or glides to it with animateAnnotations", async () => {
      const { unmount } = render(
        <Canvas src="a.jpg" annotations={annotations} />,
      );
      await open();
      fireEvent.click(hotspot("Fountain & square"));
      expect(renderer.fitAnnotation).toHaveBeenLastCalledWith(
        expect.any(Object),
        true,
      );
      unmount();
      render(
        <Canvas src="a.jpg" annotations={annotations} animateAnnotations />,
      );
      await open();
      fireEvent.click(hotspot("Fountain & square"));
      expect(renderer.fitAnnotation).toHaveBeenLastCalledWith(
        expect.any(Object),
        false,
      );
    });

    it("offers no annotations control without drawable annotations, or when turned off", async () => {
      const { unmount } = render(<Canvas src="a.jpg" />);
      await open();
      expect(screen.queryByRole("button", { name: "Annotations" })).toBeNull();
      unmount();

      render(
        <Canvas
          src="a.jpg"
          annotations={annotations}
          controls={{ annotations: false }}
        />,
      );
      await open();
      expect(screen.queryByRole("button", { name: "Annotations" })).toBeNull();
    });

    it("zooms to an annotation through the handle, focusing its hotspot", async () => {
      const onReady = vi.fn();
      render(
        <Canvas src="a.jpg" annotations={annotations} onReady={onReady} />,
      );
      await open();
      const handle = onReady.mock.calls[0][0];
      const radio = hotspot("Fountain & square");
      let zoomed = false;
      act(() => {
        zoomed = handle.zoomToAnnotation(boxOf(radio).id);
      });
      expect(zoomed).toBe(true);
      expect(renderer.fitAnnotation).toHaveBeenCalledWith(
        {
          x: 10,
          y: 20,
          width: 30,
          height: 40,
        },
        true,
      );
      // Its radio takes the focus.
      expect(radio).toHaveFocus();
      expect(handle.zoomToAnnotation("https://example.org/none")).toBe(false);
    });

    /*
     * A still page's OCR (Cookbook 0068): `supplementing` text on its lines, hidden from
     * the picture to start. Where no search reaches it, the menu offers it, hidden, so a
     * reader can show it; where a Root's search does, the menu leaves it to the search.
     */
    describe("a still page's OCR", () => {
      const page = "https://example.org/ocr/page";
      const line = (n: number, value: string) => ({
        id: `${page}#line-${n}`,
        type: "Annotation",
        motivation: "supplementing",
        body: { type: "TextualBody", value, language: "de" },
        target: `https://example.org/canvas#xywh=0,${n * 50},400,40`,
      });
      const lines = [line(0, "I. 54. Jahrgang"), line(1, "Berliner Tageblatt")];

      it("is offered by a Canvas alone, hidden to start, and shown from its menu", async () => {
        render(
          <Canvas
            src="a.jpg"
            annotations={lines.map((annotation) => ({
              targetIndex: 0,
              pageId: page,
              annotation: annotation as any,
            }))}
          />,
        );
        await open();
        // Not drawn over the page to start.
        expect(noHotspot("Berliner Tageblatt")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Annotations" }));
        const menu = screen.getByTestId("clover-canvas-annotation-menu");
        expect(within(menu).getAllByRole("radio")).toHaveLength(2);
        const hide = within(menu).getByRole("checkbox", {
          name: "Hide annotations",
        });
        expect(hide).toBeChecked();
        fireEvent.click(hide);
        expect(hide).not.toBeChecked();
        expect(hotspot("Berliner Tageblatt")).toBeInTheDocument();
      });

      /*
       * Its text, where its annotations say their granularity (IIIF's Text Granularity
       * extension), lies over the picture to select and copy, as a PDF's does.
       */
      it("can be selected and copied where it says its granularity", async () => {
        document.body.appendChild(renderer.host);
        renderer.host.tabIndex = 0;
        render(
          <Canvas
            src="a.jpg"
            annotations={lines.map((annotation) => ({
              targetIndex: 0,
              pageId: page,
              annotation: { ...annotation, textGranularity: "line" } as any,
            }))}
          />,
        );
        await open();
        await act(async () => {
          await import("./text/TextLayer");
        });
        const layer = await waitFor(() => {
          const found = renderer.host.querySelector(".clover-canvas-text");
          expect(found).not.toBeNull();
          return found as HTMLElement;
        });
        // Unseen, and out of the accessibility tree: the view keeps its own name.
        expect(layer).toHaveAttribute("aria-hidden", "true");
        const runs = [...layer.querySelectorAll("span")];
        // Each word of it, though the page has a color for every `span`.
        const styles = document.createElement("style");
        styles.textContent = "span { color: red }";
        document.head.append(styles);
        for (const run of [layer, ...runs])
          expect(getComputedStyle(run).color).toBe("rgba(0, 0, 0, 0)");
        styles.remove();
        expect(runs.map((run) => run.textContent)).toEqual([
          "I. 54. Jahrgang",
          "Berliner Tageblatt",
        ]);
        expect(runs[1]).toHaveAttribute("lang", "de");
        expect(runs[1].style.top).toBe("50px");
        // The viewport names the keys that select it.
        expect(screen.getByTestId("clover-canvas-viewport")).toHaveAttribute(
          "aria-keyshortcuts",
          expect.stringContaining("Control+A Meta+A"),
        );
        // Control+A on the viewport selects all of it; a copy writes it, a space between.
        fireEvent.keyDown(renderer.host, { key: "a", ctrlKey: true });
        expect(document.getSelection()?.toString()).toContain(
          "Berliner Tageblatt",
        );
        const setData = vi.fn();
        const copy = new Event("copy", { bubbles: true, cancelable: true });
        Object.defineProperty(copy, "clipboardData", { value: { setData } });
        document.dispatchEvent(copy);
        expect(setData).toHaveBeenCalledWith(
          "text/plain",
          "I. 54. Jahrgang Berliner Tageblatt",
        );
        expect(copy.defaultPrevented).toBe(true);
        // Held still, the selection shows what it copies, in a status, with Copy and Close.
        const popover = renderer.overlays.container.querySelector(
          ".clover-canvas-text-copy",
        ) as HTMLElement;
        const status = within(popover).getAllByRole("status")[0];
        await waitFor(() =>
          expect(status.textContent).toBe("I. 54. Jahrgang Berliner Tageblatt"),
        );
        // In the language its runs are in, not the page's (WCAG 3.1.2).
        expect(status.querySelector("span")).toHaveAttribute("lang", "de");
        // What scrolls says what it is: long, it is a Tab stop (WCAG 4.1.2).
        expect(
          within(popover).getByRole("group", { name: "Selected text" }),
        ).toContainElement(status);
        // Firefox makes the selection a caret at what takes the focus, as jsdom does, and
        // Safari lets it go: focus in the popover puts it back (WCAG 2.1.1).
        await act(async () =>
          within(popover).getByRole("button", { name: "Copy" }).focus(),
        );
        expect(document.getSelection()?.toString()).toContain(
          "Berliner Tageblatt",
        );
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText },
          configurable: true,
        });
        fireEvent.click(within(popover).getByRole("button", { name: "Copy" }));
        expect(writeText).toHaveBeenCalledWith(
          "I. 54. Jahrgang Berliner Tageblatt",
        );
        expect(
          await within(popover).findByRole("button", { name: "Copied" }),
        ).toBeInTheDocument();
        // Close lets the selection go, and the popover with it.
        fireEvent.click(within(popover).getByRole("button", { name: "Close" }));
        expect(document.getSelection()?.isCollapsed).toBe(true);
        await waitFor(() => expect(status.textContent).toBe(""));
        expect(within(popover).queryByRole("button")).toBeNull();
        expect(within(popover).queryByRole("group")).toBeNull();
        // Escape does the same.
        fireEvent.keyDown(renderer.host, { key: "a", ctrlKey: true });
        await waitFor(() => expect(status.textContent).not.toBe(""));
        fireEvent.keyDown(renderer.host, { key: "Escape" });
        await waitFor(() => expect(status.textContent).toBe(""));
        // Put away from under the focus, that goes to the view, never the page (2.4.3).
        fireEvent.keyDown(renderer.host, { key: "a", ctrlKey: true });
        const again = await within(popover).findByRole("button", {
          name: "Copy",
        });
        await act(async () => again.focus());
        expect(again).toHaveFocus();
        document.getSelection()?.removeAllRanges();
        await waitFor(() => expect(renderer.host).toHaveFocus());
        expect(within(popover).queryByRole("button")).toBeNull();
        delete (navigator as { clipboard?: unknown }).clipboard;
        renderer.host.remove();
      });

      // The book's first page, its OCR on it, with or without a search.
      const manifest = (service?: unknown) => {
        const [first] = bookJson.items as any[];
        const retarget = (annotation: any) => ({
          ...annotation,
          target: annotation.target.replace(
            "https://example.org/canvas",
            first.id,
          ),
        });
        return {
          ...bookJson,
          ...(service ? { service: [service] } : {}),
          items: [
            {
              ...first,
              annotations: [
                {
                  id: page,
                  type: "AnnotationPage",
                  items: lines.map(retarget),
                },
              ],
            },
          ],
        };
      };

      it("is offered in a Root whose Manifest has no search", async () => {
        render(
          <Root iiifContent={manifest() as never}>
            <Canvas />
          </Root>,
        );
        await screen.findByTestId("clover-canvas-viewport");
        await open();
        fireEvent.click(
          await screen.findByRole("button", { name: "Annotations" }),
        );
        const menu = screen.getByTestId("clover-canvas-annotation-menu");
        expect(within(menu).getByRole("checkbox")).toBeChecked();
        expect(
          within(menu).getByRole("radio", { name: "I. 54. Jahrgang" }),
        ).toBeInTheDocument();
        await pictured();
      });

      it("is left to the search in a Root whose Manifest has one", async () => {
        render(
          <Root
            iiifContent={
              manifest({
                id: "https://example.org/ocr/search",
                type: "SearchService2",
              }) as never
            }
          >
            <Canvas />
          </Root>,
        );
        await screen.findByTestId("clover-canvas-viewport");
        await open();
        expect(
          screen.queryByRole("button", { name: "Annotations" }),
        ).toBeNull();
      });
    });

    it("zooms to its target on click", async () => {
      render(<Canvas src="a.jpg" annotations={annotations} />);
      await open();
      fireEvent.click(hotspot("Fountain & square"));
      expect(renderer.fitAnnotation).toHaveBeenCalledWith(
        {
          x: 10,
          y: 20,
          width: 30,
          height: 40,
        },
        true,
      );
    });
  });

  it("disposes the renderer on unmount", () => {
    const { unmount } = render(<Canvas src="a.jpg" />);
    unmount();
    expect(renderer.dispose).toHaveBeenCalled();
  });

  describe("IIIF Canvases", () => {
    const lastScene = () => renderer.setImages.mock.lastCall;
    const pages = book.items as any[];

    it("composes a Canvas's painted images, with the Canvas as the world", () => {
      render(<Canvas canvases={[pages[0]]} />);
      const [images, { world }] = lastScene();
      expect(images).toHaveLength(1);
      expect(world).toEqual({ x: 0, y: 0, width: 3204, height: 4613 });
    });

    it("draws the Canvases a host hands over together, in reading order", () => {
      render(
        <Canvas
          canvases={pages.slice(1, 3)}
          viewingDirection="right-to-left"
        />,
      );
      const [images] = lastScene();
      // Right to left: the first page sits to the right of the second.
      expect(images[0].placement.x).toBeGreaterThan(images[1].placement.x);
    });

    it("frames afresh when the host hands over different Canvases", () => {
      const { rerender } = render(<Canvas canvases={[pages[0]]} />);
      expect(lastScene()[1].fit).toBe(false);
      rerender(<Canvas canvases={pages.slice(1, 3)} />);
      expect(lastScene()[1].fit).toBe(true);
    });

    it("shows the loading mark, busy, until it draws, and again for the next view", () => {
      const mark = () => document.querySelector(".clover-loading");
      const viewport = () => screen.getByTestId("clover-canvas-viewport");
      const { rerender } = render(<Canvas canvases={[pages[0]]} />);
      expect(mark()).toHaveAttribute("aria-hidden", "true");
      expect(mark()).toHaveAttribute("data-overlay", "true");
      expect(viewport()).toHaveAttribute("aria-busy", "true");
      act(() => listeners.open());
      expect(mark()).toBeNull();
      expect(viewport()).toHaveAttribute("aria-busy", "false");
      // Moving on: loading again, over the Body as it is, until the next view draws.
      renderer.isOpen = true;
      rerender(<Canvas canvases={[pages[1]]} />);
      expect(mark()).not.toBeNull();
      act(() => listeners.change());
      expect(mark()).toBeNull();
    });

    /*
     * On a move the last view stays up until the next one draws: its hotspots, and the
     * framing of a pick on it, wait for that, so the camera moves in the scene it ends
     * in: the spread fitted first, then the annotation.
     */
    it("waits for the next view to draw before its hotspots and a pick's framing", async () => {
      const textual = (canvas: any) => ({
        targetIndex: 0,
        annotation: {
          id: `${canvas.id}/note`,
          type: "Annotation",
          body: { type: "TextualBody", value: "A note" },
          target: `${canvas.id}#xywh=10,20,30,40`,
        } as any,
      });
      const { rerender } = render(
        <Canvas
          canvases={[pages[0]]}
          annotations={[textual(pages[0])]}
          selectedAnnotation={null}
        />,
      );
      await open();
      expect(hotspot("A note")).toBeInTheDocument();
      renderer.isOpen = true;
      rerender(
        <Canvas
          canvases={[pages[1]]}
          annotations={[textual(pages[1])]}
          selectedAnnotation={`${pages[1].id}/note`}
        />,
      );
      // Still the last view: no hotspot laid over it, and the camera left alone.
      expect(noHotspot("A note")).toBeNull();
      expect(renderer.fitAnnotation).not.toHaveBeenCalled();
      act(() => listeners.change());
      await loaded();
      expect(hotspot("A note")).toBeInTheDocument();
      expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);
    });

    /*
     * An annotation picked is gone to once. Its page left and come back to, it is marked
     * still, and the page shows whole. A page between with no annotations, or drawn by
     * another part, had it taken for a new pick (found on 4.16.6, December 22, 2026).
     */
    describe("an annotation picked, its page left and come back to", () => {
      const [video] = placeholderVideo.items as any[];
      const noteOn = (canvas: any) => ({
        targetIndex: 0,
        annotation: {
          id: `${canvas.id}/note`,
          type: "Annotation",
          motivation: "commenting",
          body: { type: "TextualBody", value: "A note" },
          target: `${canvas.id}#xywh=10,20,30,40`,
        } as any,
      });
      const onPage = [noteOn(pages[0])];
      const onVideo = [noteOn(video)];
      const NOTE = `${pages[0].id}/note`;
      const VIDEO_NOTE = `${video.id}/note`;
      /** The view a move leads to is drawn, and what it loads arrives. */
      const drawn = async () => {
        act(() => listeners.change());
        await loaded();
      };

      it("is gone to once, and marked from then on, past a page with no annotations", async () => {
        const at = (index: number, selected: string | null) => (
          <Canvas
            canvases={[pages[index]]}
            annotations={index === 0 ? onPage : undefined}
            selectedAnnotation={selected}
          />
        );
        const { rerender } = render(at(0, NOTE));
        await open();
        expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);
        renderer.isOpen = true;
        rerender(at(1, NOTE));
        await drawn();
        expect(noHotspot("A note")).toBeNull();
        rerender(at(0, NOTE));
        await drawn();
        expect(hotspot("A note")).toBeChecked();
        expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);
        // Let go, and picked again, it is gone to again.
        rerender(at(0, null));
        rerender(at(0, NOTE));
        expect(renderer.fitAnnotation).toHaveBeenCalledTimes(2);
      });

      it("holds the Canvas's own pick so too, and nothing it had pointed at", async () => {
        const at = (index: number) => (
          <Canvas
            canvases={[pages[index]]}
            annotations={index === 0 ? onPage : undefined}
          />
        );
        const { rerender } = render(at(0));
        await open();
        renderer.isOpen = true;
        const away = async () => {
          rerender(at(1));
          await drawn();
          rerender(at(0));
          await drawn();
        };
        // A page turned by a key, say, the pointer where it was.
        fireEvent.mouseOver(boxOf(hotspot("A note")));
        expect(boxOf(hotspot("A note"))).toHaveAttribute("data-active", "true");
        await away();
        expect(boxOf(hotspot("A note"))).toHaveAttribute(
          "data-active",
          "false",
        );
        fireEvent.click(hotspot("A note"));
        expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);
        await away();
        expect(hotspot("A note")).toBeChecked();
        expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);
      });

      /*
       * Its state outlasts a page with none, so what numbers them is asked about that page
       * too (found as the two were merged, December 23, 2026: it asked for a list there).
       */
      it("keeps its number past a page with no annotations, by itself", async () => {
        // What the numbers ask the view about, for their places.
        Object.assign(renderer, {
          getCamera: () => ({ zoom: 1 }),
          getZoomLimits: () => ({ home: 1 }),
          getHomeBounds: () => ({ x: 0, y: 0, width: 1000, height: 800 }),
        });
        const at = (index: number) => (
          <Canvas
            canvases={[pages[index]]}
            annotations={index === 0 ? onPage : undefined}
            annotationNumbers
          />
        );
        const numbered = () =>
          expect(boxOf(hotspot(/A note/))).toHaveAttribute("data-number", "1");
        const { rerender } = render(at(0));
        await open();
        await waitFor(numbered);
        renderer.isOpen = true;
        rerender(at(1));
        await drawn();
        expect(noHotspot(/A note/)).toBeNull();
        rerender(at(0));
        await drawn();
        numbered();
      });

      it("is only marked, in a Root, by a Canvas that mounts as its page comes back, and gone to by one that mounts on it", async () => {
        const notes = {
          id: "https://example.org/notes",
          type: "AnnotationPage",
          items: [onPage[0].annotation],
        };
        let clover: ReturnType<typeof useClover>["clover"];
        const Spy = () => {
          clover = useClover().clover;
          return null;
        };
        // Its Canvas goes for a page of another kind, as a Body's does for a recording.
        const view = (body: boolean) => (
          <Root iiifContent={bookJson as never} annotations={notes as never}>
            <Spy />
            {body && <Body />}
          </Root>
        );
        const { rerender } = render(view(false));
        await waitFor(() =>
          expect(clover.store.get().addedSets).toHaveLength(1),
        );
        act(() => clover.selectAnnotation(NOTE));
        rerender(view(true));
        await open();
        await waitFor(() => expect(hotspot("A note")).toBeChecked());
        expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);

        act(() => clover.next());
        rerender(view(false));
        act(() => clover.previous());
        renderer.setImages.mockClear();
        rerender(view(true));
        await open();
        await waitFor(() => expect(hotspot("A note")).toBeChecked());
        expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);
        act(() => clover.selectAnnotation(NOTE));
        await waitFor(() =>
          expect(renderer.fitAnnotation).toHaveBeenCalledTimes(2),
        );
      });

      it("does not play a recording that was opened for it, not to play", async () => {
        const play = vi
          .spyOn(HTMLMediaElement.prototype, "play")
          .mockResolvedValue(undefined);
        const at = (canvas: any, selected: string | null) => (
          <Canvas
            canvases={[canvas]}
            annotations={canvas === video ? onVideo : undefined}
            selectedAnnotation={selected}
          />
        );
        const media = () =>
          screen.findByTestId("clover-canvas-media", {}, { timeout: 5000 });
        const { rerender } = render(at(video, null));
        await loaded();
        expect(screen.queryByTestId("clover-canvas-media")).toBeNull();
        rerender(at(video, VIDEO_NOTE));
        await media();
        rerender(at(pages[1], VIDEO_NOTE));
        await loaded();
        expect(screen.queryByTestId("clover-canvas-media")).toBeNull();
        rerender(at(video, VIDEO_NOTE));
        await media();
        await loaded();
        expect(play).not.toHaveBeenCalled();
        play.mockRestore();
      });

      it("leaves a recording at its still, another played since", async () => {
        const play = vi
          .spyOn(HTMLMediaElement.prototype, "play")
          .mockResolvedValue(undefined);
        const other = { ...video, id: `${video.id}/other` };
        const at = (canvas: any) => (
          <Canvas
            canvases={[canvas]}
            annotations={canvas === video ? onVideo : undefined}
            selectedAnnotation={VIDEO_NOTE}
          />
        );
        const canvas = () => screen.getByTestId("clover-canvas");
        const { rerender } = render(at(video));
        // Opened for the pick; the next, with none, at its still until it is played.
        await waitFor(() =>
          expect(canvas()).not.toHaveAttribute("data-placeholder", "true"),
        );
        rerender(at(other));
        expect(canvas()).toHaveAttribute("data-placeholder", "true");
        fireEvent.click(screen.getByRole("button", { name: "Play" }));
        await waitFor(() =>
          expect(canvas()).not.toHaveAttribute("data-placeholder", "true"),
        );
        rerender(at(video));
        await loaded();
        expect(canvas()).toHaveAttribute("data-placeholder", "true");
        play.mockRestore();
      });
    });

    // Mat, 2026-11-06: "the same should happen between canvases too".
    it("clears at once for another of its Canvases, and for another Manifest, before asking for the next", () => {
      const { rerender } = render(
        <Canvas canvases={[pages[0]]} manifestId="https://example.org/a" />,
      );
      expect(renderer.clear).not.toHaveBeenCalled();
      renderer.setImages.mockClear();
      rerender(
        <Canvas canvases={[pages[1]]} manifestId="https://example.org/a" />,
      );
      expect(renderer.clear).toHaveBeenCalled();
      // Put away first, then the next one's pictures asked for, framed afresh.
      expect(renderer.clear.mock.invocationCallOrder[0]).toBeLessThan(
        renderer.setImages.mock.invocationCallOrder[0],
      );
      expect(lastScene()[1].fit).toBe(true);
      renderer.clear.mockClear();
      rerender(
        <Canvas canvases={[pages[1]]} manifestId="https://example.org/b" />,
      );
      expect(renderer.clear).toHaveBeenCalled();
    });

    it("keeps its view for the same Canvases drawn again", () => {
      const { rerender } = render(
        <Canvas canvases={[pages[0]]} manifestId="https://example.org/a" />,
      );
      rerender(
        <Canvas
          canvases={[{ ...pages[0] }]}
          manifestId="https://example.org/a"
        />,
      );
      expect(renderer.clear).not.toHaveBeenCalled();
    });

    // Cookbook 0318 (Mat, 2026-11-08: "the map shakes/rerenders abruptly"): stepping
    // through a Collection's members keeps the open place box, and its map, while the
    // next Manifest loads, rather than making them again.
    it("keeps its open place box, and its map, while the next Manifest loads", async () => {
      const place = (lng: number) => ({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: { type: "Point", coordinates: [lng, 41.9] },
          },
        ],
      });
      const { rerender } = render(
        <Canvas
          canvases={[pages[0]]}
          manifestId="https://example.org/a"
          navPlace={place(12.49)}
        />,
      );
      await open();
      fireEvent.click(await screen.findByRole("button", { name: "Map" }));
      await loaded();
      const box = await screen.findByTestId("clover-canvas-place");
      const map = box.querySelector(".clover-geomap");
      expect(map).not.toBeNull();
      rerender(<Canvas canvases={[]} manifestId="loading" />);
      expect(screen.getByTestId("clover-canvas-place")).toBe(box);
      expect(box.querySelector(".clover-geomap")).toBe(map);
      expect(screen.getByRole("button", { name: "Map" })).toBeInTheDocument();
      rerender(
        <Canvas
          canvases={[pages[1]]}
          manifestId="https://example.org/b"
          navPlace={place(12.48)}
        />,
      );
      expect(screen.getByTestId("clover-canvas-place")).toBe(box);
      expect(box.querySelector(".clover-geomap")).toBe(map);
    });

    // Cookbook 0230: two Manifests whose Canvases share one id, at two sizes.
    it("frames afresh for another Manifest's Canvas, though its id is the same", () => {
      const { rerender } = render(
        <Canvas canvases={[pages[1]]} manifestId="https://example.org/a" />,
      );
      expect(lastScene()[1].fit).toBe(false);
      renderer.isOpen = true;
      const larger = { ...pages[2], id: pages[1].id };
      rerender(
        <Canvas canvases={[larger]} manifestId="https://example.org/b" />,
      );
      expect(lastScene()[1].fit).toBe(true);
    });

    it("never says it is loading for sound alone, which has no image to wait for", () => {
      render(<Canvas canvases={[(p4(audioJson) as any).items[0]]} />);
      expect(document.querySelector(".clover-loading")).toBeNull();
      expect(screen.getByTestId("clover-canvas-viewport")).toHaveAttribute(
        "aria-busy",
        "false",
      );
    });

    it("has no previous/next of its own: stepping is the host's job", () => {
      render(<Canvas canvases={pages.slice(1, 3)} />);
      expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Previous" })).toBeNull();
    });

    it("places an annotation on the Canvas its target names", () => {
      const spread = rtl.items.slice(1, 3) as any[];
      render(
        <Canvas
          canvases={spread}
          viewingDirection="right-to-left"
          annotations={[
            {
              targetIndex: 0,
              annotation: {
                id: "https://example.org/anno/a",
                type: "Annotation",
                body: [{ type: "TextualBody", value: "On the second page" }],
                target: `${spread[1].id}#xywh=0,0,100,100`,
              } as any,
            },
          ]}
        />,
      );
      act(() => listeners.open());
      // The second Canvas is on the left in right-to-left order, so x stays at 0.
      expect(renderer.overlays.add).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        expect.objectContaining({ x: 0, y: 0 }),
      );
    });

    /*
     * Mat, 2026-11-16: "if an annotation is targeting the canvas and not a specific
     * region. draw the line around the whole canvas. think about this for spreads where
     * there are multiple canvases in a visible spread".
     */
    describe("an annotation on a whole Canvas", () => {
      const spread = pages.slice(1, 3);
      const [, right] = spread;
      const whole = "https://example.org/anno/whole";
      const annotations = [
        {
          targetIndex: 1,
          annotation: {
            id: whole,
            type: "Annotation",
            motivation: "commenting",
            body: [{ type: "TextualBody", value: "About this page" }],
            target: right.id,
          } as any,
        },
        // The same page as a region, for where the whole of it lies.
        {
          targetIndex: 1,
          annotation: {
            id: "https://example.org/anno/page",
            type: "Annotation",
            motivation: "commenting",
            body: [{ type: "TextualBody", value: "The page as a region" }],
            target: `${right.id}#xywh=0,0,${right.width},${right.height}`,
          } as any,
        },
      ];
      const pinned = (element: Element | null) =>
        renderer.overlays.add.mock.calls.findLast(
          ([pinnedElement]: [Element]) => pinnedElement === element,
        )?.[1];

      it("has no hotspot, and no line at rest", async () => {
        render(<Canvas canvases={spread} annotations={annotations} />);
        await open();
        expect(noHotspot("About this page")).toBeNull();
        expect(hotspot("The page as a region")).toBeInTheDocument();
        expect(
          document.querySelector(".clover-canvas-annotation-whole"),
        ).toBeNull();
      });

      it("draws a line round its page alone in a spread while picked, taking nothing from the pointer", async () => {
        render(
          <Canvas
            canvases={spread}
            annotations={annotations}
            selectedAnnotation={whole}
          />,
        );
        await open();
        const line = await waitFor(() => {
          const found = document.querySelector<HTMLElement>(
            ".clover-canvas-annotation-whole",
          );
          expect(found).not.toBeNull();
          return found!;
        });
        expect(line).toHaveAttribute("aria-hidden", "true");
        expect(line.style.pointerEvents).toBe("none");
        // Where the right page lies, as the whole of it as a region does: not the spread.
        const page = pinned(boxOf(hotspot("The page as a region")));
        expect(page.x).toBeGreaterThan(0);
        expect(pinned(line)).toEqual(page);
        // Zoomed to its page, the whole of it, as home frames a Canvas: in the viewport's
        // padded area, with none of a region's padding (Mat, 2026-11-16: "Zoom to its page").
        await waitFor(() =>
          expect(renderer.fitBounds).toHaveBeenCalledWith(page, true, {
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
          }),
        );
        expect(renderer.fitAnnotation).not.toHaveBeenCalledWith(
          page,
          expect.anything(),
        );
        expect(renderer.home).not.toHaveBeenCalled();
      });

      it("goes home on a Canvas shown alone, which is the whole of it", async () => {
        const [page] = pages;
        const alone = [
          {
            targetIndex: 0,
            annotation: {
              ...annotations[0].annotation,
              target: page.id,
            },
          },
        ];
        const { rerender } = render(
          <Canvas canvases={[page]} annotations={alone} />,
        );
        await open();
        renderer.home.mockClear();
        rerender(
          <Canvas
            canvases={[page]}
            annotations={alone}
            selectedAnnotation={whole}
          />,
        );
        await waitFor(() => expect(renderer.home).toHaveBeenCalledWith(true));
        expect(renderer.fitAnnotation).not.toHaveBeenCalled();
        expect(
          document.querySelector(".clover-canvas-annotation-whole"),
        ).not.toBeNull();
      });

      it("draws it while pointed at too, from a list beside the Canvas", async () => {
        const { rerender } = render(
          <Canvas canvases={spread} annotations={annotations} />,
        );
        await open();
        expect(
          document.querySelector(".clover-canvas-annotation-whole"),
        ).toBeNull();
        rerender(
          <Canvas
            canvases={spread}
            annotations={annotations}
            highlightedAnnotation={whole}
          />,
        );
        await waitFor(() =>
          expect(
            document.querySelector(".clover-canvas-annotation-whole"),
          ).not.toBeNull(),
        );
        rerender(
          <Canvas
            canvases={spread}
            annotations={annotations}
            highlightedAnnotation={null}
          />,
        );
        await waitFor(() =>
          expect(
            document.querySelector(".clover-canvas-annotation-whole"),
          ).toBeNull(),
        );
      });
    });
  });
  describe("Choice", () => {
    const xrayCanvas = choice.items as any[];
    it("offers a choice control only when the Canvas has a Choice", async () => {
      const { rerender } = render(
        <Canvas canvases={book.items.slice(0, 1) as any} />,
      );
      expect(screen.queryByRole("button", { name: "Views" })).toBeNull();
      rerender(<Canvas canvases={xrayCanvas} />);
      const control = screen.getByRole("button", { name: "Views" });
      expect(control).toHaveAttribute("data-button", "choice");
      expect(control).toHaveAttribute("aria-expanded", "false");
      // Its menu, asked for as the control shows, arrives.
      await loaded();
    });

    it("starts a recording's Choice on a format the browser plays, the rest it cannot play disabled (Cookbook 0434)", async () => {
      // As Chrome answers: no ALAC, MP3 and the rest.
      const canPlay = vi
        .spyOn(HTMLMediaElement.prototype, "canPlayType")
        .mockImplementation((type) => (type === "audio/alac" ? "" : "maybe"));
      try {
        render(<Canvas canvases={[choiceAv.items[0]] as any} />);
        fireEvent.click(screen.getByRole("button", { name: "Views" }));
        const alac = await screen.findByRole("radio", { name: "ALAC" });
        expect(alac).toBeDisabled();
        expect(alac).not.toBeChecked();
        expect(screen.getByRole("radio", { name: "MP3" })).toBeChecked();
        expect(screen.getByRole("radio", { name: "WAV" })).toBeEnabled();
      } finally {
        canPlay.mockRestore();
      }
    });

    it("lists the items, first selected, and paints the one picked", async () => {
      render(<Canvas canvases={xrayCanvas} />);
      expect(renderer.setImages.mock.lastCall[0][0].url).toMatch(/natural/i);

      fireEvent.click(screen.getByRole("button", { name: "Views" }));
      expect(screen.getByRole("button", { name: "Views" })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(
        screen.getByRole("radio", { name: "Natural Light" }),
      ).toBeChecked();

      fireEvent.click(screen.getByRole("radio", { name: "X-Ray" }));
      const [images, { fit }] = renderer.setImages.mock.lastCall;
      expect(images[0].url).toMatch(/xray/i);
      // Same Canvas: the reader's view is kept, and the last picture up until the next is in.
      expect(fit).toBe(false);
      expect(renderer.clear).not.toHaveBeenCalled();
      await pictured();
    });

    /*
     * A move frames the next view afresh until its scene is placed, however often it is
     * asked for meanwhile (a Choice picked, or, from a video, its media element let go):
     * a later ask never keeps the last view's camera (Document's first picture after its
     * videos was drawn half again too large).
     */
    it("frames a move afresh until its scene is placed, a pick before then too", async () => {
      const { rerender } = render(
        <Canvas canvases={book.items.slice(0, 1) as any} />,
      );
      renderer.isOpen = true;
      // The next view's scene still preparing: never placed in this test.
      renderer.setImages.mockImplementation(() => new Promise(() => {}));
      renderer.setImages.mockClear();
      rerender(<Canvas canvases={xrayCanvas} />);
      expect(renderer.setImages.mock.lastCall[1].fit).toBe(true);
      await loaded();
      fireEvent.click(screen.getByRole("button", { name: "Views" }));
      fireEvent.click(await screen.findByRole("radio", { name: "X-Ray" }));
      const [images, { fit }] = renderer.setImages.mock.lastCall;
      expect(images[0].url).toMatch(/xray/i);
      expect(fit).toBe(true);
    });

    it("shows an unlabeled item's number beside its radio button", async () => {
      const unlabeled = JSON.parse(JSON.stringify(xrayCanvas));
      const strip = (node: any): void => {
        if (!node || typeof node !== "object") return;
        if (node.type === "Choice")
          for (const item of node.items) delete item.label;
        Object.values(node).forEach(strip);
      };
      strip(unlabeled);
      render(<Canvas canvases={unlabeled} />);
      fireEvent.click(screen.getByRole("button", { name: "Views" }));
      const menu = screen.getByTestId("clover-canvas-choice");
      expect(within(menu).getByText("1")).toBeVisible();
      expect(within(menu).getByText("2")).toBeVisible();
      expect(screen.getByRole("radio", { name: "1" })).toBeChecked();
      expect(screen.getByRole("radio", { name: "2" })).not.toHaveAttribute(
        "aria-label",
      );
      await pictured();
    });

    it("closes on Escape, returning focus to the control", () => {
      render(<Canvas canvases={xrayCanvas} />);
      const control = screen.getByRole("button", { name: "Views" });
      fireEvent.click(control);
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByTestId("clover-canvas-choice")).toBeNull();
      expect(control).toHaveFocus();
    });

    it("closes on an Escape elsewhere, leaving focus where it is", () => {
      render(
        <>
          <Canvas canvases={xrayCanvas} />
          <input type="search" aria-label="Find" />
        </>,
      );
      const control = screen.getByRole("button", { name: "Views" });
      fireEvent.click(control);
      expect(
        screen.getByRole("radio", { name: "Natural Light" }),
      ).toHaveFocus();
      // Tab on out of the menu, which stays open, and press Escape in a field.
      const field = screen.getByRole("searchbox", { name: "Find" });
      field.focus();
      // Not handled here, so the field, or whatever holds it, still has its Escape.
      expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(true);
      expect(screen.queryByTestId("clover-canvas-choice")).toBeNull();
      expect(control).toHaveAttribute("aria-expanded", "false");
      expect(field).toHaveFocus();
    });

    it("closes only itself on an Escape in it, not a dialog or panel around it", () => {
      // What a modal `<dialog>` or a floating Panel does with Escape: close,
      // unless the key's default was prevented.
      const around = vi.fn();
      render(
        <dialog
          open
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.defaultPrevented) around();
          }}
        >
          <Canvas canvases={xrayCanvas} />
        </dialog>,
      );
      const control = screen.getByRole("button", { name: "Views" });
      fireEvent.click(control);
      const radio = screen.getByRole("radio", { name: "Natural Light" });
      expect(radio).toHaveFocus();
      expect(fireEvent.keyDown(radio, { key: "Escape" })).toBe(false);
      expect(screen.queryByTestId("clover-canvas-choice")).toBeNull();
      expect(control).toHaveFocus();
      expect(around).not.toHaveBeenCalled();
      // With the menu closed, focus is back on its control, whose popover shows: the next
      // Escape puts that away alone (WCAG 1.4.13), and the one after is the dialog's.
      expect(fireEvent.keyDown(control, { key: "Escape" })).toBe(false);
      expect(control).toHaveAttribute("data-tip-hidden");
      expect(around).not.toHaveBeenCalled();
      expect(fireEvent.keyDown(control, { key: "Escape" })).toBe(true);
      expect(around).toHaveBeenCalledTimes(1);
    });
  });

  describe("placeholder", () => {
    const placeholderCanvas = (id: string) => ({
      id: `${id}/placeholder`,
      type: "Canvas",
      width: 400,
      height: 300,
      items: [
        {
          items: [
            {
              motivation: "painting",
              body: {
                id: `${id}/still.jpg`,
                type: "Image",
                width: 400,
                height: 300,
              },
              target: `${id}/placeholder`,
            },
          ],
        },
      ],
    });
    const withPlaceholder = (canvas: any) => ({
      ...canvas,
      placeholderContainer: placeholderCanvas(canvas.id),
    });
    const [first, second] = (book.items as any[]).map(withPlaceholder);
    const openViewer = () =>
      screen.getByRole("button", { name: "Expand viewer controls" });
    const closeViewer = () =>
      screen.getByRole("button", { name: "Collapse viewer controls" });

    it("names an image's toggle for the viewer alone where it offers no view controls", async () => {
      render(
        <Canvas
          canvases={[first]}
          controls={{
            zoom: false,
            rotation: false,
            reset: false,
            fullPage: false,
          }}
        />,
      );
      expect(
        await screen.findByRole("button", { name: "View image" }),
      ).toHaveAttribute("data-button", "placeholder");
    });

    it("asks a still's info.json on mount, beside the placeholder's chunk", async () => {
      clearInfoCache();
      const service = "https://example.org/iiif/still-service";
      const fetch = vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              "@context": "http://iiif.io/api/image/3/context.json",
              id: service,
              type: "ImageService3",
              protocol: "http://iiif.io/api/image",
              profile: "level0",
              width: 400,
              height: 300,
              sizes: [{ width: 400, height: 300 }],
            }),
          ),
      );
      const canvas = {
        ...first,
        placeholderContainer: {
          ...first.placeholderContainer,
          items: [
            {
              items: [
                {
                  motivation: "painting",
                  body: {
                    id: `${service}/full/max/0/default.jpg`,
                    type: "Image",
                    width: 400,
                    height: 300,
                    service: [{ id: service, type: "ImageService3" }],
                  },
                  target: `${first.id}/placeholder`,
                },
              ],
            },
          ],
        },
      };
      render(<Canvas canvases={[canvas]} options={{ request: { fetch } }} />);
      // Straight after mount, not once the lazy Placeholder has arrived to ask for it.
      expect(fetch).toHaveBeenCalledWith(
        `${service}/info.json`,
        expect.anything(),
      );
      await screen.findByTestId("clover-canvas-placeholder");
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(renderer.setImages).not.toHaveBeenCalled();
    });

    // Mat, 2026-11-06: nothing of a Canvas shows once the view has moved on from it.
    it("never shows the last Canvas's still while the next one's is made", async () => {
      clearInfoCache();
      const service = "https://example.org/iiif/next-still";
      // The next still's info.json never answers: its URL is never made.
      const fetch = vi.fn(() => new Promise<Response>(() => {}));
      const next = {
        ...second,
        placeholderContainer: {
          ...second.placeholderContainer,
          items: [
            {
              items: [
                {
                  motivation: "painting",
                  body: {
                    id: `${service}/full/max/0/default.jpg`,
                    type: "Image",
                    width: 400,
                    height: 300,
                    service: [{ id: service, type: "ImageService3" }],
                  },
                  target: `${second.id}/placeholder`,
                },
              ],
            },
          ],
        },
      };
      const { rerender } = render(
        <Canvas canvases={[first]} options={{ request: { fetch } }} />,
      );
      const frame = await screen.findByTestId("clover-canvas-placeholder");
      expect(within(frame).getByRole("img")).toHaveAttribute(
        "src",
        `${first.id}/still.jpg`,
      );
      rerender(<Canvas canvases={[next]} options={{ request: { fetch } }} />);
      expect(
        document.querySelector(`img[src="${first.id}/still.jpg"]`),
      ).toBeNull();
    });

    it("shows the still fitted in place of the Canvas, with only a toggle", async () => {
      render(<Canvas canvases={[first]} />);
      // The viewport shares the Canvas's name, so the still is found in its own frame.
      const still = within(
        await screen.findByTestId("clover-canvas-placeholder"),
      ).getByRole("img", { name: "Blank page" });
      expect(still).toHaveAttribute("src", `${first.id}/still.jpg`);
      expect(screen.getByTestId("clover-canvas")).toHaveAttribute(
        "data-placeholder",
        "true",
      );
      // One of the row's controls, from the placeholder's own chunk, as it arrives.
      const toggle = await screen.findByRole("button", {
        name: "Expand viewer controls",
      });
      expect(toggle).toHaveAttribute("data-button", "placeholder");
      // A disclosure, as More is: collapsed while the still shows, its tray named.
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(toggle.getAttribute("aria-controls")).toMatch(/^more-.+-list$/);
      expect(openViewer().closest(".clover-canvas-controls")).not.toBeNull();
      // Nothing of the Canvas is fetched, and no other control is shown.
      expect(renderer.setImages).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
    });

    // The view is out of sight behind the still, where focus would be left on the page.
    it("gives its toggle the focus the last Canvas's view had (WCAG 2.4.3)", async () => {
      const { rerender } = render(<Canvas canvases={[book.items[1]]} />);
      const view = screen.getByTestId("clover-canvas-viewport");
      act(() => view.focus());
      rerender(<Canvas canvases={[first]} />);
      await waitFor(() => expect(openViewer()).toHaveFocus());
      // Focus that was not on it is left where it is.
      rerender(<Canvas canvases={[book.items[1]]} />);
      await act(async () => {});
      act(() => (document.activeElement as HTMLElement).blur());
      rerender(<Canvas canvases={[first]} />);
      await waitFor(() => expect(openViewer()).toBeInTheDocument());
      expect(document.body).toHaveFocus();
    });

    // As a link to a region of it opens it, with no still to go back to.
    it("hands focus on its toggle to the view, where that goes with the still (WCAG 2.4.3)", async () => {
      const { rerender } = render(<Canvas canvases={[first]} />);
      await loaded();
      act(() => openViewer().focus());
      rerender(<Canvas canvases={[first]} placeholder={false} />);
      await waitFor(() =>
        expect(screen.getByTestId("clover-canvas-viewport")).toHaveFocus(),
      );
      // Focus on something else is left there.
      rerender(<Canvas canvases={[first]} />);
      await loaded();
      act(() => (document.activeElement as HTMLElement).blur());
      rerender(<Canvas canvases={[first]} placeholder={false} />);
      await loaded();
      expect(document.body).toHaveFocus();
    });

    // The reader asked to see it: a list beside the Canvas, or a link, picked it.
    it("opens past the still for a pick made outside it, once its annotation is in view", () => {
      const textual = {
        targetIndex: 0,
        annotation: {
          id: "https://example.org/anno/1",
          type: "Annotation",
          body: { type: "TextualBody", value: "A note" },
          target: `${first.id}#xywh=10,20,30,40`,
        } as any,
      };
      const { rerender } = render(
        <Canvas
          canvases={[first]}
          annotations={[textual]}
          selectedAnnotation={null}
        />,
      );
      // One on no Canvas in view opens nothing.
      rerender(
        <Canvas
          canvases={[first]}
          annotations={[textual]}
          selectedAnnotation="https://example.org/anno/elsewhere"
        />,
      );
      expect(openViewer()).toBeInTheDocument();
      expect(renderer.setImages).not.toHaveBeenCalled();
      rerender(
        <Canvas
          canvases={[first]}
          annotations={[textual]}
          selectedAnnotation="https://example.org/anno/1"
        />,
      );
      expect(renderer.setImages).toHaveBeenCalledTimes(1);
      expect(closeViewer()).toBeInTheDocument();
    });

    // Its annotations are to hand over the still: picking one opens it there.
    it("keeps the annotations menu over the still; a pick from it opens the Canvas and frames it once drawn", async () => {
      const textual = {
        targetIndex: 0,
        annotation: {
          id: "https://example.org/anno/1",
          type: "Annotation",
          body: { type: "TextualBody", value: "A note" },
          target: `${first.id}#xywh=10,20,30,40`,
        } as any,
      };
      render(<Canvas canvases={[first]} annotations={[textual]} />);
      await loaded();
      const control = screen.getByRole("button", { name: "Annotations" });
      expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
      fireEvent.click(control);
      fireEvent.click(screen.getByRole("radio", { name: "A note" }));
      // Opened, but nothing to frame until the Canvas draws.
      expect(renderer.setImages).toHaveBeenCalledTimes(1);
      expect(renderer.fitAnnotation).not.toHaveBeenCalled();
      await open();
      expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);
      expect(renderer.fitAnnotation).toHaveBeenLastCalledWith(
        expect.any(Object),
        true,
      );
      expect(hotspot("A note")).toBeChecked();
    });

    // Closed, nothing of the pick shows: it is let go, so picking it again reopens.
    it("lets go of the pick when the Canvas is closed back to its still", async () => {
      const onAnnotationSelect = vi.fn();
      const textual = {
        targetIndex: 0,
        annotation: {
          id: "https://example.org/anno/1",
          type: "Annotation",
          body: { type: "TextualBody", value: "A note" },
          target: `${first.id}#xywh=10,20,30,40`,
        } as any,
      };
      render(
        <Canvas
          canvases={[first]}
          annotations={[textual]}
          onAnnotationSelect={onAnnotationSelect}
        />,
      );
      await loaded();
      fireEvent.click(screen.getByRole("button", { name: "Annotations" }));
      fireEvent.click(screen.getByRole("radio", { name: "A note" }));
      await open();
      expect(onAnnotationSelect).toHaveBeenLastCalledWith(
        "https://example.org/anno/1",
      );
      fireEvent.click(closeViewer());
      expect(onAnnotationSelect).toHaveBeenLastCalledWith(null);
      expect(openViewer()).toBeInTheDocument();
    });

    it("opens the Canvas from the toggle, and goes back to the still", async () => {
      render(<Canvas canvases={[first]} />);
      fireEvent.click(openViewer());
      expect(renderer.setImages).toHaveBeenCalledTimes(1);
      // The still stays, inert, until the Canvas first draws.
      expect(screen.getByTestId("clover-canvas-placeholder")).toHaveAttribute(
        "data-lingering",
        "true",
      );
      await open();
      expect(screen.getByTestId("clover-canvas-placeholder")).toHaveAttribute(
        "data-hidden",
        "true",
      );
      // One of the row's controls, as the `i` and annotations are.
      expect(closeViewer().closest(".clover-canvas-controls")).toBe(
        screen.getByTestId("clover-canvas-controls"),
      );

      renderer.isOpen = true;
      fireEvent.click(closeViewer());
      expect(screen.getByTestId("clover-canvas-placeholder")).toBeVisible();
      expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();

      // Reopening frames the Canvas afresh.
      fireEvent.click(openViewer());
      expect(renderer.setImages.mock.lastCall[1].fit).toBe(true);
    });

    it("keeps the same toggle as the view opens and closes", async () => {
      render(<Canvas canvases={[first]} />);
      await loaded();
      const toggle = openViewer();
      expect(toggle.closest(".clover-canvas-more")).not.toBeNull();

      fireEvent.click(toggle);
      await open();
      expect(closeViewer()).toBe(toggle);

      renderer.isOpen = true;
      fireEvent.click(closeViewer());
      expect(openViewer()).toBe(toggle);
      expect(
        document.querySelector(".clover-canvas-more[data-open]"),
      ).toBeNull();
    });

    it("keeps the same still mounted across open and close", async () => {
      render(<Canvas canvases={[first]} />);
      const stillImg = () =>
        screen.getByTestId("clover-canvas-placeholder").querySelector("img");
      const still = stillImg();
      expect(still).not.toBeNull();
      fireEvent.click(openViewer());
      await open();
      expect(stillImg()).toBe(still);
      renderer.isOpen = true;
      fireEvent.click(closeViewer());
      expect(stillImg()).toBe(still);
    });

    // nulib-ds/clover#438: a place is information about the item, so Map stays over the
    // placeholder, as annotations do, and opens the place box without opening the image.
    it("offers Map over the placeholder, opening the place box and not the image", async () => {
      render(
        <Canvas
          canvases={[first]}
          navPlace={{
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                properties: {},
                geometry: { type: "Point", coordinates: [12.49, 41.9] },
              },
            ],
          }}
        />,
      );
      const control = await screen.findByRole("button", { name: "Map" });
      // The image's own controls still wait for the image.
      expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Rotate" })).toBeNull();
      fireEvent.click(control);
      expect(control).toHaveAttribute("aria-expanded", "true");
      expect(
        await screen.findByTestId("clover-canvas-place"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("clover-canvas-placeholder"),
      ).not.toHaveAttribute("data-hidden", "true");
      expect(renderer.setImages).not.toHaveBeenCalled();
    });

    it("opens straight away when told to skip the placeholder", () => {
      render(<Canvas canvases={[first]} placeholder={false} />);
      expect(screen.queryByTestId("clover-canvas-placeholder")).toBeNull();
      expect(renderer.setImages).toHaveBeenCalledTimes(1);
    });

    it("opens from a click on the still", async () => {
      render(<Canvas canvases={[first]} />);
      fireEvent.click(
        within(screen.getByTestId("clover-canvas-placeholder")).getByRole(
          "img",
          { name: "Blank page" },
        ),
      );
      await open();
      expect(screen.getByTestId("clover-canvas-placeholder")).toHaveAttribute(
        "data-hidden",
        "true",
      );
      expect(closeViewer()).toBeInTheDocument();
    });

    it("fits a spread's stills together", () => {
      render(<Canvas canvases={[first, second]} />);
      const stills = within(
        screen.getByTestId("clover-canvas-placeholder"),
      ).getAllByRole("img");
      expect(stills.map((still) => still.style.width)).toEqual(["50%", "50%"]);
    });

    it("keeps the reader's choice, open or closed, from view to view", async () => {
      const { rerender } = render(<Canvas canvases={[first]} />);
      fireEvent.click(openViewer());
      await open();

      // The next page opens too, its still in view (inert) until it draws.
      rerender(<Canvas canvases={[second]} />);
      expect(screen.getByTestId("clover-canvas-placeholder")).toHaveAttribute(
        "data-lingering",
        "true",
      );
      expect(renderer.setImages.mock.lastCall[0][0].url).not.toMatch(/still/);
      await open();
      expect(screen.getByTestId("clover-canvas-placeholder")).toHaveAttribute(
        "data-hidden",
        "true",
      );

      renderer.isOpen = true;
      fireEvent.click(closeViewer());
      rerender(<Canvas canvases={[first]} />);
      expect(screen.getByTestId("clover-canvas")).toHaveAttribute(
        "data-placeholder",
        "true",
      );
      expect(openViewer()).toBeInTheDocument();
    });

    it("starts each video at its poster, though images were opened", () => {
      const [video] = placeholderVideo.items as any[];
      const { rerender } = render(<Canvas canvases={[first]} />);
      fireEvent.click(openViewer());
      rerender(<Canvas canvases={[video]} />);
      expect(screen.getByTestId("clover-canvas")).toHaveAttribute(
        "data-placeholder",
        "true",
      );
      expect(screen.queryByTestId("clover-canvas-media")).toBeNull();
    });

    it("holds back video until opened, keeping the information control", async () => {
      const [video] = placeholderVideo.items as any[];
      render(
        <Canvas canvases={[{ ...video, summary: { en: ["An opera"] } }]} />,
      );
      expect(screen.getByTestId("clover-canvas-placeholder")).toBeVisible();
      expect(screen.queryByTestId("clover-canvas-media")).toBeNull();
      // Information is not held back.
      fireEvent.click(screen.getByRole("button", { name: "About" }));
      expect(screen.getByTestId("clover-canvas-caption")).toHaveAttribute(
        "data-open",
        "true",
      );

      // A play button in the middle, as a video player has; opening plays.
      const play = vi
        .spyOn(HTMLMediaElement.prototype, "play")
        .mockResolvedValue(undefined);
      fireEvent.click(screen.getByRole("button", { name: "Play" }));
      expect(
        await screen.findByTestId("clover-canvas-media", {}, { timeout: 5000 }),
      ).toBeInTheDocument();
      // Playback starts in an effect once the element exists, which can trail the Body.
      await vi.waitFor(() => expect(play).toHaveBeenCalled());
      // Open, it plays on: no control takes it back to its still (Mat, 2026-11-01).
      expect(screen.queryByRole("button", { name: "Close player" })).toBeNull();
      expect(document.querySelector('[data-button="placeholder"]')).toBeNull();
      play.mockRestore();
    });

    // It goes as the video opens, and its focus was on the page until the next frame.
    it("gives the focus of a video's Play to its view as it opens (WCAG 2.4.3)", async () => {
      const [video] = placeholderVideo.items as any[];
      const plays = vi
        .spyOn(HTMLMediaElement.prototype, "play")
        .mockResolvedValue(undefined);
      render(<Canvas canvases={[video]} />);
      const play = await screen.findByRole("button", { name: "Play" });
      act(() => play.focus());
      fireEvent.click(play);
      await act(async () => {});
      expect(play).not.toBeInTheDocument();
      expect(screen.getByTestId("clover-canvas")).toContainElement(
        document.activeElement as HTMLElement,
      );
      plays.mockRestore();
    });

    it("holds back Choice and the hotspots, not the annotations menu", async () => {
      const [canvas] = choice.items as any[];
      render(
        <Canvas
          canvases={[withPlaceholder(canvas)]}
          annotations={[
            {
              targetIndex: 0,
              annotation: {
                id: "https://example.org/anno/1",
                type: "Annotation",
                motivation: "commenting",
                body: [{ type: "TextualBody", value: "A note" }],
                target: `${canvas.id}#xywh=0,0,10,10`,
              },
            } as any,
          ]}
        />,
      );
      await open({ images: false });
      expect(screen.queryByRole("button", { name: "Views" })).toBeNull();
      // The menu is to hand; a pick from it opens the Canvas (tested above).
      expect(screen.getByRole("button", { name: "Annotations" })).toBeVisible();
      expect(noHotspot("A note")).toBeNull();

      fireEvent.click(openViewer());
      await open();
      expect(screen.getByRole("button", { name: "Views" })).toBeVisible();
      expect(screen.getByRole("button", { name: "Annotations" })).toBeVisible();
    });
  });

  describe("information", () => {
    const [natural, xray] = metadataAnywhere.items as any[];
    const about = () => screen.getByRole("button", { name: "About" });
    const caption = () => screen.getByTestId("clover-canvas-caption");

    it("offers an information control only when a Canvas has a summary or metadata", () => {
      const { rerender } = render(
        <Canvas canvases={book.items.slice(0, 1) as any} />,
      );
      expect(screen.queryByRole("button", { name: "About" })).toBeNull();
      expect(screen.queryByTestId("clover-canvas-caption")).toBeNull();

      rerender(<Canvas canvases={[natural]} />);
      expect(about()).toHaveAttribute("data-button", "information");
      expect(about()).toHaveAttribute("aria-expanded", "false");
      expect(about()).toHaveAttribute("aria-controls", caption().id);
      expect(caption().tagName).toBe("FIGCAPTION");
      expect(caption()).toHaveAttribute("data-open", "false");

      rerender(
        <Canvas
          canvases={[
            { ...natural, metadata: undefined, summary: { en: ["A note"] } },
          ]}
        />,
      );
      expect(about()).toBeInTheDocument();
    });

    it("is hidden when turned off", () => {
      render(<Canvas canvases={[natural]} controls={{ information: false }} />);
      expect(screen.queryByRole("button", { name: "About" })).toBeNull();
      expect(screen.queryByTestId("clover-canvas-caption")).toBeNull();
    });

    it("slides out the Canvas's label and metadata, naming the figure", async () => {
      render(<Canvas canvases={[natural]} />);
      expect(
        screen.getByRole("figure", { name: "Painting under natural light" }),
      ).toBe(screen.getByTestId("clover-canvas"));

      fireEvent.click(about());
      expect(about()).toHaveAttribute("aria-expanded", "true");
      expect(caption()).toHaveAttribute("data-open", "true");
      expect(caption()).toHaveFocus();
      expect(await screen.findByText("Description")).toBeInTheDocument();
      expect(screen.getByText(/house at Mortlake/)).toBeInTheDocument();

      fireEvent.click(about());
      expect(caption()).toHaveAttribute("data-open", "false");
    });

    it("captions each Canvas of a spread", async () => {
      render(<Canvas canvases={[natural, xray]} />);
      fireEvent.click(about());
      expect(
        screen.getByText("Painting under natural light"),
      ).toBeInTheDocument();
      expect(screen.getByText("X-ray view of painting")).toBeInTheDocument();
      expect(await screen.findAllByText("Description")).toHaveLength(2);
    });

    it("closes from its close button or Escape, returning focus to the control", () => {
      render(<Canvas canvases={[natural]} />);
      fireEvent.click(about());
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(caption()).toHaveAttribute("data-open", "false");
      expect(about()).toHaveFocus();

      fireEvent.click(about());
      // Prevented: a modal `<dialog>` around it stays open.
      expect(fireEvent.keyDown(caption(), { key: "Escape" })).toBe(false);
      expect(caption()).toHaveAttribute("data-open", "false");
      expect(about()).toHaveFocus();
    });

    // WCAG 2.4.11: what it covers, a hotspot say, comes back without moving focus.
    it("closes on an Escape anywhere in the figure, leaving focus where it is", () => {
      render(<Canvas canvases={[natural]} />);
      fireEvent.click(about());
      const viewport = screen.getByTestId("clover-canvas-viewport");
      viewport.focus();
      // Prevented: a modal `<dialog>` around it stays open.
      expect(fireEvent.keyDown(viewport, { key: "Escape" })).toBe(false);
      expect(caption()).toHaveAttribute("data-open", "false");
      expect(viewport).toHaveFocus();
      // Closed, the next Escape is left to what is around the figure.
      expect(fireEvent.keyDown(viewport, { key: "Escape" })).toBe(true);
    });
  });

  describe("controls that stay", () => {
    afterEach(() => vi.useRealTimers());

    it("lie over an image with no wash behind them, their own fill enough (Mat, 2026-11-01)", () => {
      render(<Canvas src="a.jpg" />);
      expect(screen.getByRole("button", { name: "Zoom in" })).toBeVisible();
      expect(document.querySelector(".clover-canvas-scrim")).toBeNull();
    });

    it("never fade, for now: no timer, and no tap on the picture to find them (Mat, 2026-11-01)", () => {
      vi.useFakeTimers();
      render(<Canvas src="a.jpg" options={{ hideDelay: 500 }} />);
      const canvas = screen.getByTestId("clover-canvas");
      fireEvent.pointerMove(canvas);
      act(() => void vi.advanceTimersByTime(60_000));
      // Their state is the stylesheet's alone, which holds a Canvas's shown.
      expect(canvas).not.toHaveAttribute("data-controls");
      expect(screen.getByRole("button", { name: "Zoom in" })).toBeVisible();
    });
  });

  describe("controls on one row", () => {
    /** The cluster's width, as the Body's sets it; each control 36px, none between. */
    let room = 150;
    const resized: Array<() => void> = [];
    const spies: Array<{ mockRestore: () => void }> = [];
    beforeEach(() => {
      room = 150;
      spies.push(
        vi
          .spyOn(HTMLElement.prototype, "offsetWidth", "get")
          .mockImplementation(function (this: HTMLElement) {
            if (this.closest("[hidden]")) return 0;
            return this.matches(".clover-canvas-button") ? 36 : 0;
          }),
        vi
          .spyOn(HTMLElement.prototype, "clientWidth", "get")
          .mockImplementation(function (this: HTMLElement) {
            return this.matches(".clover-canvas-controls") ? room : 0;
          }),
      );
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(callback: () => void) {
            resized.push(callback);
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      );
    });
    afterEach(() => {
      spies.splice(0).forEach((spy) => spy.mockRestore());
      vi.unstubAllGlobals();
      resized.length = 0;
    });
    const resize = (width: number) => {
      room = width;
      act(() => resized.forEach((callback) => callback()));
    };
    const more = () =>
      screen.getByRole("button", {
        name: /^(Expand|Collapse) viewer controls$/,
      });
    const inRow = () =>
      Array.from(
        screen
          .getByTestId("clover-canvas-controls")
          .querySelectorAll(
            ":scope > button, :scope > .clover-canvas-more > button:not(.clover-canvas-more-step)",
          ),
        (button) => (button as HTMLElement).dataset.button,
      );

    it("keeps one row: where all do not fit, the view's controls wait behind More", async () => {
      render(<Canvas src="a.jpg" instanceId="x" />);
      await loaded();
      expect(inRow()).toEqual(["more"]);
      expect(more()).toHaveAccessibleName("Expand viewer controls");
      expect(more()).toHaveAttribute("aria-expanded", "false");
      expect(more()).toHaveAttribute("aria-controls", "more-x-list");
      expect(document.getElementById("more-x-list")).not.toBeVisible();
      expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
    });

    it("ends with the Canvas's own, the view's before them, all on the row or not", async () => {
      const [natural] = metadataAnywhere.items as any[];
      render(<Canvas canvases={[natural]} />);
      await loaded();
      resize(400);
      expect(inRow()).toEqual([
        "zoom-in",
        "zoom-out",
        "rotate-right",
        "rotate-left",
        "reset",
        "full-page",
        "information",
      ]);
    });

    it("puts More where the view's controls are, the Canvas's own after it", async () => {
      const [natural] = metadataAnywhere.items as any[];
      render(<Canvas canvases={[natural]} />);
      await loaded();
      expect(inRow()).toEqual(["more", "information"]);
    });

    it("opens its tray left of More, the others staying, and More, at its end, closes it", async () => {
      const [natural] = metadataAnywhere.items as any[];
      render(<Canvas canvases={[natural]} instanceId="x" />);
      await loaded();
      fireEvent.click(more());
      // Named for what it does now (Mat, 2026-11-01).
      expect(more()).toHaveAccessibleName("Collapse viewer controls");
      expect(more()).toHaveAttribute("aria-expanded", "true");
      const tray = screen.getByRole("group", { name: "Viewer controls" });
      expect(tray).toHaveAttribute("id", "more-x-list");
      expect(
        within(tray)
          .getAllByRole("button")
          .map((button) => button.dataset.button),
      ).toEqual([
        "zoom-in",
        "zoom-out",
        "rotate-right",
        "rotate-left",
        "reset",
        "full-page",
      ]);
      // Its own, then More, the close, at its end; the `i` before it, still in sight.
      expect(inRow()).toEqual(["more", "information"]);
      expect(tray.nextElementSibling).toBe(more());
      expect(screen.getByRole("button", { name: "About" })).toBeVisible();
      fireEvent.click(
        within(tray).getByRole("button", { name: "Rotate right" }),
      );
      expect(renderer.rotateBy).toHaveBeenCalledWith(90);
      // It stays for the next press, and as the picture is moved.
      fireEvent.pointerDown(screen.getByTestId("clover-canvas-viewport"));
      expect(tray).toBeVisible();

      fireEvent.click(more());
      expect(more()).toHaveAttribute("aria-expanded", "false");
      expect(tray).not.toBeVisible();
      expect(screen.getByRole("button", { name: "About" })).toBeVisible();
    });

    it("keeps focus on More as it goes to the tray's end and back", async () => {
      render(<Canvas src="a.jpg" />);
      await loaded();
      more().focus();
      fireEvent.click(more());
      expect(more()).toHaveAttribute("aria-expanded", "true");
      expect(more()).toHaveFocus();
      fireEvent.click(more());
      expect(more()).toHaveAttribute("aria-expanded", "false");
      expect(more()).toHaveFocus();
    });

    it("closes its tray on Escape in it, focus to More, and nothing around it", async () => {
      render(<Canvas src="a.jpg" />);
      await loaded();
      fireEvent.click(more());
      const reset = screen.getByRole("button", { name: "Reset zoom" });
      reset.focus();
      // Its popover first, alone (WCAG 1.4.13): the tray stays open.
      expect(fireEvent.keyDown(reset, { key: "Escape" })).toBe(false);
      expect(reset).toHaveAttribute("data-tip-hidden");
      expect(reset).toHaveFocus();
      expect(fireEvent.keyDown(reset, { key: "Escape" })).toBe(false);
      expect(more()).toHaveFocus();
      // Back on the others' row, More's popover, then Escape is left to what is around it.
      expect(fireEvent.keyDown(more(), { key: "Escape" })).toBe(false);
      expect(fireEvent.keyDown(more(), { key: "Escape" })).toBe(true);
    });

    it("pages its tray by arrows at its ends, out of the tab order, as tabs do", async () => {
      render(<Canvas src="a.jpg" instanceId="x" />);
      await loaded();
      fireEvent.click(more());
      const tray = screen.getByRole("group", { name: "Viewer controls" });
      const [back, forward] = Array.from(
        document.querySelectorAll<HTMLElement>(".clover-canvas-more-step"),
      );
      // The keyboard reaches every control in the tray: the arrows are for a pointer.
      for (const step of [back, forward]) {
        expect(step).toHaveAttribute("aria-hidden", "true");
        expect(step).toHaveAttribute("tabindex", "-1");
      }
      // 100px of tray, its controls 300 long: by most of what shows, never past them.
      const rect = (left: number, right: number) =>
        ({ left, right, width: right - left, top: 0, bottom: 0 }) as DOMRect;
      tray.getBoundingClientRect = () => rect(0, 100);
      (tray.firstElementChild as HTMLElement).getBoundingClientRect = () =>
        rect(0, 36);
      (tray.lastElementChild as HTMLElement).getBoundingClientRect = () =>
        rect(264, 300);
      tray.style.scrollPaddingLeft = "20px";
      tray.scrollBy = vi.fn() as never;
      const zoomIn = within(tray).getByRole("button", { name: "Zoom in" });
      zoomIn.focus();
      fireEvent.mouseDown(forward);
      fireEvent.click(forward);
      expect(tray.scrollBy).toHaveBeenCalledWith(
        expect.objectContaining({ left: 60 }),
      );
      expect(zoomIn).toHaveFocus();
    });

    it("fades a control an end cuts and takes no press there, keeping it for the keyboard", async () => {
      render(<Canvas src="a.jpg" instanceId="x" />);
      await loaded();
      fireEvent.click(more());
      const tray = screen.getByRole("group", { name: "Viewer controls" });
      const rect = (left: number, right: number) =>
        ({ left, right, width: right - left, top: 0, bottom: 0 }) as DOMRect;
      // 100px of tray, its controls 40px apart: past its end from the third on.
      tray.getBoundingClientRect = () => rect(0, 100);
      const controls = Array.from(tray.children) as HTMLElement[];
      controls.forEach((control, index) => {
        control.getBoundingClientRect = () => rect(index * 40, index * 40 + 36);
      });
      tray.style.scrollPaddingLeft = "20px";
      fireEvent.scroll(tray);
      expect(controls[1]).not.toHaveAttribute("data-partial");
      expect(controls[2]).toHaveAttribute("data-partial");
      // Never disabled: Tab reaches it, and brings it clear.
      expect(controls[2]).not.toBeDisabled();
      expect(controls[2]).not.toHaveAttribute("aria-disabled");
    });

    it("says which arrow leads to what lies past each side, the way it runs", async () => {
      render(<Canvas src="a.jpg" instanceId="x" />);
      await loaded();
      fireEvent.click(more());
      const tray = screen.getByRole("group", { name: "Viewer controls" });
      const rect = (left: number, right: number) =>
        ({ left, right, width: right - left, top: 0, bottom: 0 }) as DOMRect;
      tray.getBoundingClientRect = () => rect(0, 100);
      const ends = [tray.firstElementChild, tray.lastElementChild];
      const past = (left: number, right: number) => {
        ends[0]!.getBoundingClientRect = () => rect(left, left + 36);
        ends[1]!.getBoundingClientRect = () => rect(right - 36, right);
        fireEvent.scroll(tray);
        return tray.dataset.past;
      };
      expect(past(0, 100)).toBeUndefined();
      expect(past(0, 300)).toBe("right next");
      expect(past(-60, 240)).toBe("left prev right next");
      // Right to left its first control is at the right, and what follows at the left.
      tray.style.direction = "rtl";
      ends.reverse();
      expect(past(-200, 100)).toBe("left next");
      expect(past(-140, 160)).toBe("left next right prev");
    });

    it("scrolls its tray across only, never up and down", async () => {
      render(<Canvas src="a.jpg" instanceId="x" />);
      await loaded();
      fireEvent.click(more());
      const tray = screen.getByRole("group", { name: "Viewer controls" });
      // A wheel or a swipe, past a Tip wrapped tall, as a browser would scroll it.
      Object.defineProperty(tray, "scrollTop", { value: 13, writable: true });
      fireEvent.scroll(tray);
      expect(tray.scrollTop).toBe(0);
    });

    it("follows the Body's width, More gone once all fit", async () => {
      render(<Canvas src="a.jpg" />);
      await loaded();
      resize(400);
      expect(inRow()).toEqual([
        "zoom-in",
        "zoom-out",
        "rotate-right",
        "rotate-left",
        "reset",
        "full-page",
      ]);
      expect(
        screen.queryByRole("button", { name: /viewer controls$/ }),
      ).toBeNull();
    });

    it("hands focus to More when the control that has it goes behind it (WCAG 2.4.3)", async () => {
      render(<Canvas src="a.jpg" />);
      await loaded();
      resize(400);
      screen.getByRole("button", { name: "Zoom out" }).focus();
      resize(100);
      expect(more()).toHaveFocus();
      // And to it again when there is room for it.
      fireEvent.click(more());
      screen.getByRole("button", { name: "Zoom out" }).focus();
      resize(400);
      expect(screen.getByRole("button", { name: "Zoom out" })).toHaveFocus();
    });

    it("closes what is open as its row opens, as Clover's popups do", async () => {
      const [natural] = metadataAnywhere.items as any[];
      render(<Canvas canvases={[natural]} />);
      await loaded();
      fireEvent.click(screen.getByRole("button", { name: "About" }));
      const caption = screen.getByTestId("clover-canvas-caption");
      await waitFor(() => expect(caption).toHaveAttribute("data-open", "true"));
      fireEvent.click(more());
      await waitFor(() =>
        expect(caption).toHaveAttribute("data-open", "false"),
      );
    });

    it("puts the view's controls behind More always, where asked, room or not", async () => {
      const [natural] = metadataAnywhere.items as any[];
      render(<Canvas canvases={[natural]} collapseControls="always" />);
      await loaded();
      resize(400);
      expect(inRow()).toEqual(["more", "information"]);
      fireEvent.click(more());
      expect(
        within(screen.getByRole("group", { name: "Viewer controls" }))
          .getAllByRole("button")
          .map((button) => button.dataset.button),
      ).toEqual([
        "zoom-in",
        "zoom-out",
        "rotate-right",
        "rotate-left",
        "reset",
        "full-page",
      ]);
    });

    it("offers no More with no view controls to put behind it", async () => {
      const [natural] = metadataAnywhere.items as any[];
      render(
        <Canvas
          canvases={[natural]}
          collapseControls="always"
          controls={{
            zoom: false,
            rotation: false,
            reset: false,
            fullPage: false,
          }}
        />,
      );
      await loaded();
      expect(inRow()).toEqual(["information"]);
    });

    it("makes an image's placeholder toggle More, its tray opening and closing with the view", async () => {
      const [natural] = metadataAnywhere.items as any[];
      const still = `${natural.id}/placeholder`;
      render(
        <Canvas
          canvases={[
            {
              ...natural,
              placeholderContainer: {
                id: still,
                type: "Canvas",
                width: 400,
                height: 300,
                items: [
                  {
                    items: [
                      {
                        motivation: "painting",
                        body: { id: `${still}.jpg`, type: "Image" },
                        target: still,
                      },
                    ],
                  },
                ],
              },
            },
          ]}
        />,
      );
      await loaded();
      expect(inRow()).toEqual(["placeholder", "information"]);
      // Opening the view opens the tray of its controls with it, the toggle at its end.
      fireEvent.click(
        await screen.findByRole("button", { name: "Expand viewer controls" }),
      );
      await open();
      const tray = screen.getByRole("group", { name: "Viewer controls" });
      expect(tray).toBeVisible();
      expect(
        within(tray)
          .getAllByRole("button")
          .map((button) => button.dataset.button),
      ).toEqual([
        "zoom-in",
        "zoom-out",
        "rotate-right",
        "rotate-left",
        "reset",
        "full-page",
      ]);
      expect(inRow()).toEqual(["placeholder", "information"]);
      const close = screen.getByRole("button", {
        name: "Collapse viewer controls",
      });
      expect(tray.nextElementSibling).toBe(close);
      // No More of its own, nor an Escape that closes the tray and not the view.
      expect(document.querySelector('[data-button="more"]')).toBeNull();
      fireEvent.keyDown(
        within(tray).getByRole("button", { name: "Reset zoom" }),
        {
          key: "Escape",
        },
      );
      expect(tray).toBeVisible();
      // Closing the view closes its tray.
      renderer.isOpen = true;
      fireEvent.click(close);
      expect(
        screen.queryByRole("group", { name: "Viewer controls" }),
      ).toBeNull();
      expect(inRow()).toEqual(["placeholder", "information"]);
    });

    it("leaves a host's own controls in the row, after More", async () => {
      render(
        <Canvas src="a.jpg">
          <button type="button" className="clover-canvas-button">
            Plugin
          </button>
        </Canvas>,
      );
      await loaded();
      expect(inRow()).toEqual(["more", undefined]);
      const cluster = screen.getByTestId("clover-canvas-controls");
      expect(cluster.lastElementChild).toHaveTextContent("Plugin");
      fireEvent.click(more());
      expect(cluster.lastElementChild).toHaveTextContent("Plugin");
    });
  });
});
