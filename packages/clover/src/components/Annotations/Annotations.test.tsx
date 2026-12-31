import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";

import audioJson from "../../fixtures/iiif-cookbook/0002-mvm-audio-v4.json";
import imageJson from "../../fixtures/iiif-cookbook/0377-image-in-annotation.json";
import hotspotJson from "../../fixtures/iiif-cookbook/0022-linking-with-a-hotspot.json";
import modelJson from "../../fixtures/iiif-cookbook/0608-mvm-3d-v4.json";
import { p4 } from "../../fixtures/presentation4";
import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";
import { stubViewport } from "../Canvas/testing/viewport";
import { resolveContentState } from "../../core/content-state-reader";

/** A renderer stand-in: several listeners per event, and the overlay layer hotspots use. */
const listeners = new Map<string, Set<(detail?: unknown) => void>>();
const emit = (event: string) =>
  act(() => listeners.get(event)?.forEach((listener) => listener()));
let renderer: Record<string, any>;

vi.mock("../../lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/renderer")>()),
  CanvasRenderer: vi.fn().mockImplementation(() => renderer),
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

import layersJson from "../../fixtures/iiif-cookbook/0326-annotating-image-layer.json";
import languagesJson from "../../fixtures/iiif-cookbook/0346-multilingual-annotation-body.json";
import collectionJson from "../../fixtures/iiif-cookbook/0309-annotation-collection.json";
import collectionPage1 from "../../fixtures/iiif-cookbook/0309-annotation-collection-anno_p1.json";
import collectionPage2 from "../../fixtures/iiif-cookbook/0309-annotation-collection-anno_p2.json";
import sanbornJson from "../../fixtures/mocks/sanborn/manifest.json";
import poetryJson from "../../fixtures/iiif-cookbook/0103-poetry-reading-annotations.json";
import { loadedVideo } from "../../ui/testing/media";
import { arrowTo } from "../../ui/testing/radios";

const canvasId = imageJson.items[0].id;
const annotationId = imageJson.items[0].annotations[0].items[0].id;

let viewport: ReturnType<typeof stubViewport>;
beforeEach(() => {
  initCloverI18n({ lng: "en" });
  viewport = stubViewport();
  listeners.clear();
  const overlays = document.createElement("div");
  document.body.appendChild(overlays);
  renderer = {
    host: document.createElement("div"),
    setImages: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn(),
    setGestures: vi.fn(),
    setDismiss: vi.fn(),
    dispose: vi.fn(),
    isOpen: false,
    backendKind: "webgl2",
    getBounds: () => ({ x: 0, y: 0, width: 4032, height: 3024 }),
    viewLimits: () => ({ atMax: false, atMin: false, atHome: false }),
    fitBounds: vi.fn(),
    fitAnnotation: vi.fn(),
    home: vi.fn(),
    invalidate: vi.fn(),
    attachNavigator: vi.fn(() => vi.fn()),
    itemRectToWorld: vi.fn(),
    overlays: { container: overlays, add: vi.fn(() => vi.fn()) },
    on: (event: string, listener: (detail?: unknown) => void) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(listener);
      return () => listeners.get(event)?.delete(listener);
    },
  };
});
afterEach(() => viewport.restore());

async function renderWithBody(
  children: React.ReactNode = <Clover.Annotations scope="view" />,
) {
  render(
    <Clover.Root iiifContent={imageJson}>
      <Clover.Body />
      {children}
    </Clover.Root>,
  );
  await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
  emit("open");
  // The hotspots and the annotations' state, which a Canvas loads on demand, arrive.
  await act(async () => {
    await import("../Canvas/AnnotationState");
  });
}

/** An entry's radio in the list, apart from its hotspot's on the Canvas, named alike. */
const listed = (name: RegExp) =>
  within(document.querySelector<HTMLElement>(".clover-annotations")!).getByRole(
    "radio",
    { name },
  );

describe("Annotations", () => {
  it("lists the view's annotations by set, image and text bodies alike", async () => {
    await renderWithBody();
    const list = screen.getByRole("list");
    const [entry] = within(list).getAllByRole("listitem");
    expect(entry.querySelector("img")).toHaveAttribute(
      "src",
      expect.stringMatching(/fountain/),
    );
    // The text beside it describes it, so the image says nothing more.
    expect(entry.querySelector("img")).toHaveAttribute("alt", "");
    expect(entry).toHaveTextContent("Gänseliesel fountain");
    // A radio, as the Canvas's annotations menu lists it: named by what it says.
    expect(
      within(entry).getByRole("radio", { name: /^Night picture/ }),
    ).not.toBeChecked();
  });

  it("lists an annotation once, and draws it once, where two Canvases name its page", async () => {
    const [first] = imageJson.items;
    const second = { ...first, id: `${first.id}-again` };
    render(
      <Clover.Root
        iiifContent={{ ...imageJson, items: [first, second] } as never}
      >
        <Clover.Body />
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
    emit("open");
    // One in the list and one on the picture, each the one annotation there is.
    await waitFor(() =>
      expect(
        screen.getAllByRole("radio", { name: /^Night picture/ }),
      ).toHaveLength(2),
    );
    expect(within(screen.getByRole("list")).getAllByRole("radio")).toHaveLength(
      1,
    );
  });

  // Cookbook 0022: where a linking annotation leads, followed from the list too.
  it("follows a linking annotation to its Canvas, focus going to the Canvas", async () => {
    let clover: Clover.Clover | undefined;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={hotspotJson}>
        <Clover.Body />
        <Clover.Annotations scope="view" />
        <Spy />
      </Clover.Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
    emit("open");
    const follow = await screen.findByRole("button", { name: "Open" });
    // It stays in the viewer, so no glyph says it leaves.
    expect(follow.querySelector("svg")).toBeNull();
    fireEvent.click(follow);
    expect(clover!.store.get().canvasId).toBe(hotspotJson.items[1].id);
    expect(screen.getByTestId("clover-canvas-viewport")).toHaveFocus();
  });

  // N71: a renderer's view has no viewport of Clover's, and focus was lost with the last.
  it("follows a linking annotation to a Canvas a renderer of the page's shows, focus going to it", async () => {
    const [, linked] = hotspotJson.items;
    render(
      <Clover.Root
        iiifContent={hotspotJson}
        renderers={[
          {
            canvasId: [linked.id],
            component: () => <iframe title="A view of its own" />,
          },
        ]}
      >
        <Clover.Body />
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
    emit("open");
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    const frame = await screen.findByTitle("A view of its own");
    expect(frame.closest(".clover-body")).toHaveFocus();
  });

  // N85: focus went to the Canvas about to go, and was left on the page with it.
  it.each([
    ["Timeline", audioJson.items[0]],
    ["Scene", modelJson.items[0]],
  ])(
    "follows a linking annotation to a %s, focus going to its view",
    async (kind, container) => {
      const linking = p4(hotspotJson);
      const [first, linked] = linking.items;
      // Named by its own type, as Presentation 4 types what a link leads to.
      const [{ body: words }] = first.annotations[0].items;
      words.items.find(({ source }: any) => source).source.type = kind;
      render(
        <Clover.Root
          iiifContent={{
            ...linking,
            items: [first, { ...container, id: linked.id }],
          }}
        >
          <Clover.Body />
          <Clover.Annotations scope="view" />
        </Clover.Root>,
      );
      await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
      emit("open");
      const follow = await screen.findByRole("button", { name: "Open" });
      act(() => follow.focus());
      fireEvent.click(follow);
      expect(document.body).not.toHaveFocus();
      const body = document.querySelector(".clover-body")!;
      expect(body).toHaveAttribute("data-renderer", kind.toLowerCase());
      await waitFor(() =>
        expect(body.querySelector(".clover-canvas-viewport")).toHaveFocus(),
      );
    },
  );

  // The view is out of sight behind its still, where nothing can take focus.
  it("follows a linking annotation from behind a still, focus going to the still's toggle", async () => {
    const linking = p4(hotspotJson);
    const still = (canvas: any) => ({
      ...canvas,
      placeholderContainer: { ...canvas, id: `${canvas.id}/still` },
    });
    render(
      <Clover.Root
        iiifContent={{ ...linking, items: linking.items.map(still) }}
      >
        <Clover.Body />
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    const toggle = { name: "Expand viewer controls" };
    await screen.findByRole("button", toggle);
    const follow = await screen.findByRole("button", { name: "Open" });
    act(() => follow.focus());
    fireEvent.click(follow);
    expect(screen.getByRole("button", toggle)).toHaveFocus();
  });

  it("opens a page on the web in a tab of its own, its glyph saying so", async () => {
    const page = "https://example.org/fountain";
    const json = structuredClone(hotspotJson) as any;
    json.items[0].annotations[0].items[0].body[1] = {
      type: "SpecificResource",
      source: { id: page, type: "Text" },
    };
    render(
      <Clover.Root iiifContent={json}>
        <Clover.Body />
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
    emit("open");
    const link = await screen.findByRole("link", { name: "Open" });
    expect(link).toHaveAttribute("href", page);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("frames a picked annotation on the Canvas, and marks it picked", async () => {
    await renderWithBody();
    fireEvent.click(listed(/Night picture/));
    expect(renderer.fitAnnotation).toHaveBeenCalledWith(
      {
        x: 138,
        y: 550,
        width: 1477,
        height: 1710,
      },
      true,
    );
    expect(listed(/Night picture/)).toBeChecked();
    // Its hotspot is the active one, and its radio the one checked too (WCAG 4.1.2).
    const hotspot = document.getElementById(annotationId)!;
    expect(hotspot).toHaveAttribute("data-active", "true");
    expect(hotspot).toHaveAttribute("data-selected", "true");
    expect(hotspot.querySelector("input")).toBeChecked();
  });

  // Cookbook 0021: the view moved away, picking the one checked finds it again.
  it("frames the picked annotation again when it is asked for again", async () => {
    await renderWithBody();
    const find = listed(/Night picture/);
    fireEvent.click(find);
    expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);
    act(() => find.focus());
    fireEvent.click(find);
    expect(renderer.fitAnnotation).toHaveBeenCalledTimes(2);
    expect(find).toBeChecked();
    // Focus stays where the reader asked.
    expect(find).toHaveFocus();
  });

  /*
   * The list's keys are the Canvas's annotations menu's (`ui/radioPick`): one group, so one
   * tab stop; Space and Enter pick an entry, and a press anywhere on it does the same.
   * (An arrow key's move: among several, below, with its georeferenced images.)
   */
  it("picks on Enter, Space or a press anywhere on the entry", async () => {
    await renderWithBody();
    const radio = listed(/Night picture/);
    expect(radio).toHaveAttribute("type", "radio");
    fireEvent.keyDown(radio, { key: "Enter" });
    expect(renderer.fitAnnotation).toHaveBeenCalledTimes(1);
    expect(radio).toBeChecked();
    fireEvent.keyDown(radio, { key: " " });
    expect(renderer.fitAnnotation).toHaveBeenCalledTimes(2);
    // A press on its words, as on any of it.
    fireEvent.click(
      screen.getByText(/Gänseliesel fountain/, {
        selector: ".clover-annotations-text *, .clover-annotations-text",
      }),
    );
    expect(renderer.fitAnnotation).toHaveBeenCalledTimes(3);
  });

  /*
   * On a recording's time (Cookbook 0103). Its element, once it has loaded, is sought at
   * once, a pick playing from the annotation's start. Still loading (opened from its
   * still by the first key), it takes no time yet, one set on it being lost to the time
   * it opens at: the Root is asked, and of several asked for the last holds. A pick asks
   * it to play in the press as well: a browser may refuse a play that comes later, by
   * itself (Safari).
   */
  it("goes to an annotation on a recording's time through the Root while the recording loads, and at once when it has", async () => {
    let clover: any;
    const Spy = () => {
      clover = Clover.useClover("Spy").clover;
      return null;
    };
    render(
      <Clover.Root iiifContent={poetryJson}>
        <Spy />
        <Clover.Annotations />
      </Clover.Root>,
    );
    const radio = await screen.findByRole("radio", { name: /Soft laughter/ });
    // Loading: the Root holds the time to play from, and it is asked to play, in the press.
    const loading = document.createElement("video");
    const early = vi.fn(() => Promise.resolve());
    Object.defineProperty(loading, "play", { value: early });
    act(() => clover.media.emit(loading));
    fireEvent.click(radio);
    expect(clover.store.get().target).toMatchObject({
      time: 702,
      autoplay: true,
    });
    expect(early).toHaveBeenCalledTimes(1);
    // Loaded: played from there at once.
    const video = loadedVideo();
    const play = vi.fn(() => Promise.resolve());
    Object.defineProperty(video, "play", { value: play });
    act(() => clover.media.emit(video));
    fireEvent.click(radio);
    expect(video.currentTime).toBe(702);
    expect(play).toHaveBeenCalledTimes(1);
  });

  // Cookbook 0346: a comment as a Choice of English and Japanese follows the Root's language.
  it("shows the item of a Choice of languages in the Root's", async () => {
    const { rerender } = render(
      <Clover.Root iiifContent={languagesJson} language="en">
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    expect(
      await screen.findByText("Koto with a cover being carried"),
    ).toBeInTheDocument();
    expect(screen.queryByText("袋に収められた琴")).toBeNull();
    rerender(
      <Clover.Root iiifContent={languagesJson} language="ja">
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    // Its text, and the name of its Find button, both in Japanese.
    const ja = await screen.findAllByText("袋に収められた琴");
    for (const each of ja)
      expect(each.closest("[lang]")).toHaveAttribute("lang", "ja");
    expect(screen.queryByText("Koto with a cover being carried")).toBeNull();
  });

  /*
   * Cookbook 0326: the X-ray of a Choice carries its own tag. Listed under its image, it is
   * drawn while the X-ray is the image chosen; chosen in the list, the X-ray is chosen and
   * the tag framed there.
   */
  it("draws a layer's annotation while its layer is chosen, and chooses it when picked", async () => {
    render(
      <Clover.Root iiifContent={layersJson}>
        <Clover.Body />
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
    emit("open");
    await act(async () => {
      await import("../Canvas/AnnotationState");
    });
    const tag = (layersJson as any).items[0].items[0].items[0].body.items[1]
      .annotations[0].items[0].id;
    expect(await screen.findByText("A group of skulls.")).toBeInTheDocument();
    // By sheet (Mat, 2026-11-16): the X-ray's page is no heading in the list; the
    // Canvas's annotations menu names it.
    expect(screen.queryByRole("heading", { name: "X-ray" })).toBeNull();
    // Natural Light first: the X-ray's tag is not drawn.
    expect(document.getElementById(tag)).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "A group of skulls." }));
    // The X-ray is drawn, and its tag over it, framed where it is on the Canvas.
    await waitFor(() =>
      expect(
        JSON.stringify(renderer.setImages.mock.calls.at(-1)?.[0]),
      ).toContain("dee-xray"),
    );
    emit("open");
    await waitFor(() => expect(document.getElementById(tag)).not.toBeNull());
    expect(renderer.fitAnnotation).toHaveBeenCalledWith(
      { x: 810, y: 900, width: 260, height: 370 },
      expect.anything(),
    );
  });

  it("shares one highlight between the list and the hotspots, with no timers", async () => {
    await renderWithBody();
    const entry = screen.getByRole("listitem");
    fireEvent.mouseEnter(entry);
    expect(document.getElementById(annotationId)).toHaveAttribute(
      "data-active",
      "true",
    );
    fireEvent.mouseLeave(entry);
    expect(document.getElementById(annotationId)).toHaveAttribute(
      "data-active",
      "false",
    );
    fireEvent.mouseOver(document.getElementById(annotationId)!);
    expect(entry).toHaveAttribute("data-highlighted", "true");
  });

  /*
   * Mat, 2026-12-02: "keyboard focusing on annotation should be treated like a hover.
   * where it highlights annotation in canvas and draws the popover." The entry in focus
   * is the one highlighted on the Canvas, with the pointer at rest on another's hotspot:
   * that hotspot was pointed at first, and stayed the active one over the Root's.
   */
  it("makes the entry in focus the active one on the Canvas, over a hotspot the pointer rests on", async () => {
    const [first] = imageJson.items[0].annotations[0].items;
    const second = `${first.id}-second`;
    const two = structuredClone(imageJson);
    two.items[0].annotations[0].items.push({
      ...first,
      id: second,
      body: [{ language: "en", type: "TextualBody", value: "The square" }],
      target: `${canvasId}#xywh=2000,550,900,900`,
    } as never);
    render(
      <Clover.Root iiifContent={two}>
        <Clover.Body />
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
    emit("open");
    await act(async () => {
      await import("../Canvas/AnnotationState");
    });
    const hotspot = (id: string) => document.getElementById(id)!;
    // The pointer comes to rest on the first one's hotspot.
    fireEvent.mouseOver(hotspot(first.id), { clientX: 30, clientY: 30 });
    expect(hotspot(first.id)).toHaveAttribute("data-active", "true");
    // Focus goes to the second in the list, the pointer where it was.
    fireEvent.focus(listed(/The square/));
    expect(hotspot(second)).toHaveAttribute("data-active", "true");
    expect(hotspot(first.id)).toHaveAttribute("data-active", "false");
    // The first one's hotspot goes from under the pointer (the picture moving to frame
    // what a key reached): it lets go of its own alone, and the entry in focus stays.
    fireEvent.mouseOut(hotspot(first.id));
    expect(hotspot(second)).toHaveAttribute("data-active", "true");
    expect(listed(/The square/).closest("li")).toHaveAttribute(
      "data-highlighted",
      "true",
    );
    // Focus gone, nothing is pointed at.
    fireEvent.blur(listed(/The square/));
    expect(hotspot(second)).toHaveAttribute("data-active", "false");
  });

  it("hides a set's annotations from the Canvas with its eye", async () => {
    await renderWithBody();
    expect(document.getElementById(annotationId)).not.toBeNull();
    // A checkbox drawn as an eye, its popover the one word.
    const hide = screen.getByRole("checkbox", { name: "Hide annotations" });
    expect(hide).not.toBeChecked();
    expect(hide.closest("label")).toHaveClass("clover-hide");
    expect(
      hide.closest("label")!.querySelector(".clover-tip"),
    ).toHaveTextContent("Hide");
    // Its AnnotationPage has no label, so the set has no heading of its own.
    expect(screen.queryByRole("heading")).toBeNull();
    fireEvent.click(hide);
    expect(hide).toBeChecked();
    expect(document.getElementById(annotationId)).toBeNull();
    // The list keeps it, to switch back.
    expect(screen.getByRole("listitem")).toBeInTheDocument();
  });

  it("joins the information panel as a tab when there are annotations", async () => {
    render(
      <Clover.Root iiifContent={imageJson}>
        <Clover.Panel />
      </Clover.Root>,
    );
    expect(
      await screen.findByRole("tab", { name: "Annotations" }),
    ).toBeInTheDocument();
  });

  it("shows annotations a host adds", async () => {
    const page = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/added",
      type: "AnnotationPage",
      label: { en: ["Added notes"] },
      items: [
        {
          id: "https://example.org/added/1",
          type: "Annotation",
          motivation: "commenting",
          body: { type: "TextualBody", value: "A note of mine" },
          target: `${canvasId}#xywh=0,0,10,10`,
        },
      ],
    };
    render(
      <Clover.Root iiifContent={imageJson} annotations={page}>
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    expect(
      await screen.findByText("A note of mine", {
        selector: ".clover-annotations-text",
      }),
    ).toBeInTheDocument();
    // By sheet, whatever page it came on (Mat, 2026-11-16): its page's label no heading.
    expect(screen.queryByRole("heading", { name: "Added notes" })).toBeNull();
  });

  /*
   * WCAG 1.3.1: a Markdown body's lists are lists, and its headings headings, at the list's
   * level where no Canvas is named (its page's label names nothing in the list).
   */
  // Known by its `id` alone, the first page stayed as the second was given.
  it("goes from one page with no id that a Root is given to another", async () => {
    const page = (value: string) => (
      <Clover.Root
        iiifContent={imageJson}
        annotations={{
          type: "AnnotationPage",
          items: [
            {
              id: "https://example.org/added/1",
              type: "Annotation",
              motivation: "commenting",
              body: { type: "TextualBody", format: "text/plain", value },
              target: `${canvasId}#xywh=0,0,10,10`,
            },
          ],
        }}
      >
        <Clover.Annotations scope="view" />
      </Clover.Root>
    );
    const { rerender } = render(page("A crack"));
    await screen.findByRole("radio", { name: "A crack" });
    rerender(page("A repair"));
    await screen.findByRole("radio", { name: "A repair" });
    expect(screen.queryByRole("radio", { name: "A crack" })).toBeNull();
  });

  it("reads a Markdown body's lists and headings, at the list's level", async () => {
    const pageOf = (label?: Record<string, string[]>) => ({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/added",
      type: "AnnotationPage",
      ...(label ? { label } : {}),
      items: [
        {
          id: "https://example.org/added/1",
          type: "Annotation",
          motivation: "commenting",
          body: {
            type: "TextualBody",
            format: "text/markdown",
            value: "## Sources\n\n- One\n- Two\n\n1. First\n2. Second",
          },
          target: `${canvasId}#xywh=0,0,10,10`,
        },
      ],
    });
    render(
      <Clover.Root
        iiifContent={imageJson}
        annotations={pageOf({ en: ["Notes"] })}
      >
        <Clover.Annotations scope="view" headingLevel={4} />
      </Clover.Root>,
    );
    const sources = await screen.findByRole("heading", {
      level: 4,
      name: "Sources",
    });
    expect(screen.queryByRole("heading", { name: "Notes" })).toBeNull();
    const body = sources.closest(".clover-annotations-text") as HTMLElement;
    const [bullets, numbers] = within(body).getAllByRole("list");
    expect(bullets.tagName).toBe("UL");
    expect(within(bullets).getAllByRole("listitem")).toHaveLength(2);
    expect(numbers.tagName).toBe("OL");
    expect(within(numbers).getByText("First")).toBeInTheDocument();
    // Its radio is named by its text, without Markdown's syntax to read out (a name's
    // line breaks read as spaces).
    expect(
      screen.getByRole("radio", {
        name: (name) =>
          name.replace(/\s+/g, " ") === "Sources One Two First Second",
      }),
    ).toBeInTheDocument();
  });

  /*
   * WCAG 1.1.1: an image with no text beside it is described by its label, or its
   * annotation's, or said to be an image.
   */
  describe("an image with no text beside it", () => {
    const pageOf = (annotation: Record<string, unknown>) => ({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/added",
      type: "AnnotationPage",
      items: [
        {
          id: "https://example.org/added/1",
          type: "Annotation",
          motivation: "commenting",
          target: `${canvasId}#xywh=0,0,10,10`,
          ...annotation,
        },
      ],
    });
    const image = {
      id: "https://example.org/fountain.jpg",
      type: "Image",
      format: "image/jpeg",
    };
    const added = async (annotation: Record<string, unknown>) => {
      const { container } = render(
        <Clover.Root iiifContent={imageJson} annotations={pageOf(annotation)}>
          <Clover.Annotations scope="view" />
        </Clover.Root>,
      );
      await waitFor(() =>
        expect(
          container.querySelector('[src="https://example.org/fountain.jpg"]'),
        ).not.toBeNull(),
      );
      return container.querySelector<HTMLImageElement>(
        '[src="https://example.org/fountain.jpg"]',
      )!;
    };

    it("is described by its own label, in its language, which names its radio too", async () => {
      const img = await added({
        body: { ...image, label: { de: ["Der Gänseliesel-Brunnen"] } },
      });
      expect(img).toHaveAttribute("alt", "Der Gänseliesel-Brunnen");
      expect(img).toHaveAttribute("lang", "de");
      const radio = screen.getByRole("radio", {
        name: "Der Gänseliesel-Brunnen",
      });
      // In another language than the page's: named by an element that carries it.
      expect(
        document.getElementById(radio.getAttribute("aria-labelledby")!),
      ).toHaveAttribute("lang", "de");
    });

    it("is described by its annotation's label when it has none of its own", async () => {
      const img = await added({
        label: { en: ["The fountain at night"] },
        body: image,
      });
      expect(img).toHaveAttribute("alt", "The fountain at night");
    });

    it("is said to be an image when nothing describes it", async () => {
      const img = await added({ body: image });
      expect(img).toHaveAttribute("alt", "Image");
      expect(img).not.toHaveAttribute("lang");
    });

    it("is named by its number when nothing describes it, as its hotspot is, so no two read alike", async () => {
      const page = {
        ...pageOf({ body: image }),
        items: [1, 2].map((n) => ({
          id: `https://example.org/added/${n}`,
          type: "Annotation",
          motivation: "commenting",
          target: `${canvasId}#xywh=0,0,10,10`,
          body: { ...image, id: `https://example.org/fountain-${n}.jpg` },
        })),
      };
      render(
        <Clover.Root iiifContent={imageJson} annotations={page}>
          <Clover.Annotations scope="view" />
        </Clover.Root>,
      );
      // By its place among the Canvas's annotations, as its hotspot and the Canvas's menu
      // count it, whatever page it came on: what the page adds is first, then the
      // Manifest's own one.
      expect(
        await screen.findByRole("radio", { name: "1" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("radio", { name: "2" })).toBeInTheDocument();
      expect(screen.getAllByRole("radio")).toHaveLength(3);
    });
  });

  describe("on a page in another language than Clover's", () => {
    afterEach(() => {
      document.documentElement.lang = "";
    });

    it("keeps the page's language for an annotation in none, its radio's name too", async () => {
      document.documentElement.lang = "fr";
      const page = {
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: "https://example.org/added",
        type: "AnnotationPage",
        items: [
          {
            id: "https://example.org/added/1",
            type: "Annotation",
            motivation: "commenting",
            body: { type: "TextualBody", value: "Une note" },
            target: `${canvasId}#xywh=0,0,10,10`,
          },
        ],
      };
      const { container } = render(
        <Clover.Root iiifContent={imageJson} annotations={page}>
          <Clover.Annotations scope="view" />
        </Clover.Root>,
      );
      const radio = await screen.findByRole("radio", { name: "Une note" });
      // The annotation, in none, keeps the page's French: none of Clover's words is in
      // its name, so nothing between it and the page says another language.
      expect(container.querySelector(".clover-root")).not.toHaveAttribute(
        "lang",
      );
      const words = screen.getByText("Une note", {
        selector: ".clover-annotations-text",
      });
      expect(words.closest("[lang]")).toBe(document.documentElement);
      expect(radio).toHaveAttribute("aria-label", "Une note");
      expect(radio.closest("[lang]")).toBe(document.documentElement);
    });
  });
});

describe("content state", () => {
  it("reports where the reader is once it settles", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onContentStateChange = vi.fn();
    render(
      <Clover.Root
        iiifContent={imageJson}
        onContentStateChange={onContentStateChange}
      >
        <Clover.Body />
      </Clover.Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
    emit("open");
    for (let frame = 0; frame < 10; frame++) emit("viewport");
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(onContentStateChange).toHaveBeenCalledTimes(1);
    const [{ json }] = onContentStateChange.mock.lastCall!;
    expect(resolveContentState(json)?.target).toMatchObject({ canvasId });
    vi.useRealTimers();
  });
});

describe("Annotations, every Canvas's (scope all)", () => {
  const base = "https://example.org/all";
  const textual = (canvas: number, id: string, value: string) => ({
    id: `${base}/annotation/${id}`,
    type: "Annotation",
    motivation: "commenting",
    body: { type: "TextualBody", value, format: "text/plain" },
    target: `${base}/canvas/${canvas}`,
  });
  const page = (
    canvas: number,
    id: string,
    items: unknown[],
    label?: string,
  ) => ({
    id: `${base}/page/${id}`,
    type: "AnnotationPage",
    ...(label ? { label: { en: [label] } } : {}),
    items,
  });
  // Three pages: tags on pages 1 and 3, one page each and unlabeled, as most Manifests
  // publish them; Comments on pages 2 and 3, page 3's only referenced.
  const manifest = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${base}/manifest.json`,
    type: "Manifest",
    label: { en: ["Three pages"] },
    items: [1, 2, 3].map((n) => ({
      id: `${base}/canvas/${n}`,
      type: "Canvas",
      label: { en: [`Page ${n}`] },
      width: 100,
      height: 100,
      items: [],
      annotations: [
        ...(n !== 2
          ? [page(n, `tags-${n}`, [textual(n, `tag-${n}`, `Tag ${n}`)])]
          : []),
        ...(n === 2
          ? [
              page(
                n,
                "comments-2",
                [textual(n, "comment-2", "Comment 2")],
                "Comments",
              ),
            ]
          : []),
        ...(n === 3
          ? [{ id: `${base}/page/comments-3`, type: "AnnotationPage" }]
          : []),
      ],
    })),
  };
  const referenced = page(
    3,
    "comments-3",
    [textual(3, "comment-3", "Comment 3")],
    "Comments",
  );

  let clover: any;
  function Spy() {
    clover = Clover.useClover().clover;
    return null;
  }

  it("lists an AnnotationCollection's pages by Canvas, as every page is, under one toggle (Cookbook 0309)", async () => {
    // The Collection's label is in the Manifest's references alone, not the pages fetched.
    const pages: Record<string, unknown> = {
      [collectionPage1.id]: collectionPage1,
      [collectionPage2.id]: collectionPage2,
    };
    const fetch = vi.fn(
      async (url: string) => new Response(JSON.stringify(pages[url])),
    );
    render(
      <Clover.Root iiifContent={collectionJson} request={{ fetch }}>
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    await screen.findByText("text-4");
    // By sheet (Mat, 2026-11-16): each page under its Canvas, the Collection naming none,
    // and one toggle for both.
    expect(
      screen.getByRole("checkbox", { name: "Hide annotations" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Newspaper layout markup" }),
    ).toBeNull();
    expect(
      screen.getAllByRole("heading").map((heading) => heading.textContent),
    ).toEqual(["p. 1", "p. 2"]);
    // Every entry a radio of the list's one group, across both Canvases.
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(8);
    expect(
      new Set(radios.map((radio) => radio.getAttribute("name"))).size,
    ).toBe(1);
    expect(
      document.querySelectorAll(".clover-annotations button"),
    ).toHaveLength(0);
  });

  it("fetches the pages up to the one in view, and the next only as the list's end comes into view", async () => {
    viewport.restore();
    const away = stubViewport({ onScreen: false });
    try {
      const fetch = vi.fn(async () => new Response(JSON.stringify(referenced)));
      const { container } = render(
        <Clover.Root iiifContent={manifest} request={{ fetch }}>
          <Clover.Annotations scope="all" />
        </Clover.Root>,
      );
      await screen.findByText("Comment 2");
      // Page 3's page is only referenced, past the view and the list's end: not fetched.
      expect(fetch).not.toHaveBeenCalled();
      expect(screen.queryByText("Comment 3")).toBeNull();
      act(() =>
        away.scrollIntoView(container.querySelector(".clover-list-end")!),
      );
      await screen.findByText("Comment 3");
      expect(fetch).toHaveBeenCalledWith(
        `${base}/page/comments-3`,
        expect.anything(),
      );
    } finally {
      away.restore();
    }
  });

  it("lists them by Canvas under its label, whatever page each is on, one hide toggle for all, those in view current", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(referenced)));
    render(
      <Clover.Root iiifContent={manifest} request={{ fetch }}>
        <Spy />
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    // Its end in view (the stub shows everything): page 3's Comments, only referenced.
    await screen.findByText("Comment 3");
    expect(fetch).toHaveBeenCalledWith(
      `${base}/page/comments-3`,
      expect.anything(),
    );
    /*
     * By sheet (Mat, 2026-11-16: "don't organize by motivation. always just organize by
     * sheet"): no layer of Comments apart from the tags, and one toggle for all of them.
     */
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    const hide = screen.getByRole("checkbox", { name: "Hide annotations" });
    expect(screen.queryByRole("group", { name: "Comments" })).toBeNull();
    expect(
      screen.getAllByRole("heading").map((heading) => heading.textContent),
    ).toEqual(["Page 1", "Page 2", "Page 3"]);
    // Each Canvas's a group named by it, never a landmark (Mat, 2026-12-18).
    expect(screen.queryByRole("region")).toBeNull();
    // Page 3's in its pages' order: its tag, then its comment.
    expect(
      within(screen.getByRole("group", { name: "Page 3" }))
        .getAllByRole("listitem")
        .map((entry) => entry.textContent),
    ).toEqual([
      expect.stringContaining("Tag 3"),
      expect.stringContaining("Comment 3"),
    ]);
    // Page 1 is in view, so its group is current.
    const groups = () =>
      [...document.querySelectorAll(".clover-annotations-canvas")].map(
        (group) => [
          group.querySelector(".clover-annotations-canvas-label")?.textContent,
          group.getAttribute("aria-current"),
        ],
      );
    expect(groups()).toEqual([
      ["Page 1", "true"],
      ["Page 2", null],
      ["Page 3", null],
    ]);
    act(() => clover.goTo(`${base}/canvas/3`));
    expect(groups()).toEqual([
      ["Page 1", null],
      ["Page 2", null],
      ["Page 3", "true"],
    ]);

    // The one toggle hides every page it lists.
    fireEvent.click(hide);
    expect([...clover.store.get().hiddenSets].sort()).toEqual(
      [
        `${base}/page/comments-2`,
        `${base}/page/comments-3`,
        `${base}/page/tags-1`,
        `${base}/page/tags-3`,
      ].sort(),
    );
    expect(hide).toBeChecked();
  });

  // What each marks, beside what it says: its region, cut small by the image server.
  it("shows each entry's region, cut small by its image's server", async () => {
    const service = "https://example.org/iiif/one";
    const pictured = {
      ...manifest,
      items: [
        {
          ...manifest.items[0],
          width: 100,
          height: 100,
          items: [
            {
              id: `${base}/canvas/1/page`,
              type: "AnnotationPage",
              items: [
                {
                  id: `${base}/canvas/1/paint`,
                  type: "Annotation",
                  motivation: "painting",
                  target: `${base}/canvas/1`,
                  body: {
                    id: `${service}/full/max/0/default.jpg`,
                    type: "Image",
                    width: 1000,
                    height: 1000,
                    service: [
                      { id: service, type: "ImageService3", profile: "level1" },
                    ],
                  },
                },
              ],
            },
          ],
          annotations: [
            page(1, "notes-1", [
              {
                ...textual(1, "boxed", "Boxed"),
                target: `${base}/canvas/1#xywh=10,20,30,40`,
              },
            ]),
          ],
        },
      ],
    };
    // Asked as the server's own info.json says it can answer, never larger than the region.
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            "@context": "http://iiif.io/api/image/3/context.json",
            id: service,
            type: "ImageService3",
            protocol: "http://iiif.io/api/image",
            profile: "level1",
            width: 1000,
            height: 1000,
          }),
        ),
    );
    const { container } = render(
      <Clover.Root iiifContent={pictured} request={{ fetch }}>
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    await screen.findByText("Boxed");
    await waitFor(() =>
      expect(
        container.querySelector("img.clover-annotations-thumbnail"),
      ).toHaveAttribute(
        "src",
        `${service}/100,200,300,400/39,52/0/default.jpg`,
      ),
    );
    expect(fetch).toHaveBeenCalledWith(
      `${service}/info.json`,
      expect.anything(),
    );
    // Decorative: the entry's text names it.
    expect(
      container.querySelector("img.clover-annotations-thumbnail"),
    ).toHaveAttribute("alt", "");
  });

  /*
   * Mat, 2026-11-16: "they do relate to a targeted canvas and or region, yes?", then
   * "Those and regions": an annotation on the whole Canvas pictured by all of it, and a region its
   * server cannot cut (level 0) cut here from the whole image at a size the server lists.
   */
  describe("pictures where the server lists sizes alone, or for the whole Canvas", () => {
    const service = "https://example.org/iiif/zero";
    const pictured = (target: string) => ({
      ...manifest,
      items: [
        {
          ...manifest.items[0],
          width: 100,
          height: 100,
          items: [
            {
              id: `${base}/canvas/1/page`,
              type: "AnnotationPage",
              items: [
                {
                  id: `${base}/canvas/1/paint`,
                  type: "Annotation",
                  motivation: "painting",
                  target: `${base}/canvas/1`,
                  body: {
                    id: `${service}/full/max/0/default.jpg`,
                    type: "Image",
                    width: 1000,
                    height: 1000,
                    service: [
                      { id: service, type: "ImageService3", profile: "level0" },
                    ],
                  },
                },
              ],
            },
          ],
          annotations: [
            page(1, "notes-1", [{ ...textual(1, "noted", "Noted"), target }]),
          ],
        },
      ],
    });
    // A level 0 service: two sizes of the whole image, and no region cut.
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            "@context": "http://iiif.io/api/image/3/context.json",
            id: service,
            type: "ImageService3",
            protocol: "http://iiif.io/api/image",
            profile: "level0",
            width: 1000,
            height: 1000,
            sizes: [
              { width: 250, height: 250 },
              { width: 500, height: 500 },
            ],
          }),
        ),
    );

    it("pictures an annotation on the whole Canvas by all of it, at a size the server lists", async () => {
      const { container } = render(
        <Clover.Root
          iiifContent={pictured(`${base}/canvas/1`)}
          request={{ fetch }}
        >
          <Clover.Annotations scope="all" />
        </Clover.Root>,
      );
      await screen.findByText("Noted");
      await waitFor(() =>
        expect(
          container.querySelector("img.clover-annotations-thumbnail"),
        ).toHaveAttribute("src", `${service}/full/250,250/0/default.jpg`),
      );
    });

    it("cuts a region the server cannot, from the smallest listed size that holds it", async () => {
      const { container } = render(
        <Clover.Root
          iiifContent={pictured(`${base}/canvas/1#xywh=10,20,30,40`)}
          request={{ fetch }}
        >
          <Clover.Annotations scope="all" />
        </Clover.Root>,
      );
      await screen.findByText("Noted");
      // The region's shorter side, 300 of the image's 1000, at 52: 250 wide is enough.
      const cut = await waitFor(() => {
        const found = container.querySelector<HTMLElement>(
          ".clover-annotations-thumbnail[data-cut]",
        );
        expect(found).not.toBeNull();
        return found!;
      });
      const image = cut.querySelector("img")!;
      expect(image).toHaveAttribute(
        "src",
        `${service}/full/250,250/0/default.jpg`,
      );
      expect(image).toHaveAttribute("alt", "");
      // The region filling the square as `cover` fills it with a server's cut.
      expect(parseFloat(image.style.width)).toBeCloseTo(333.333, 2);
      expect(parseFloat(image.style.height)).toBeCloseTo(333.333, 2);
      expect(parseFloat(image.style.left)).toBeCloseTo(-33.333, 2);
      expect(parseFloat(image.style.top)).toBeCloseTo(-83.333, 2);
    });
  });

  // Cookbook 0261: a shape's picture is the box it fills.
  it("pictures a shape's annotation by the box the shape fills", async () => {
    const service = "https://iiif.example/image/shape";
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            "@context": "http://iiif.io/api/image/3/context.json",
            id: service,
            type: "ImageService3",
            protocol: "http://iiif.io/api/image",
            profile: "level1",
            width: 1000,
            height: 1000,
          }),
        ),
    );
    const shaped = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: `${service}/manifest`,
      type: "Manifest",
      label: { en: ["A shape"] },
      items: [
        {
          id: `${service}/canvas/1`,
          type: "Canvas",
          width: 1000,
          height: 1000,
          items: [
            {
              id: `${service}/canvas/1/page`,
              type: "AnnotationPage",
              items: [
                {
                  id: `${service}/canvas/1/page/1`,
                  type: "Annotation",
                  motivation: "painting",
                  target: `${service}/canvas/1`,
                  body: {
                    id: `${service}/full/max/0/default.jpg`,
                    type: "Image",
                    width: 1000,
                    height: 1000,
                    service: [
                      { id: service, type: "ImageService3", profile: "level1" },
                    ],
                  },
                },
              ],
            },
          ],
          annotations: [
            {
              id: `${service}/canvas/1/notes`,
              type: "AnnotationPage",
              items: [
                {
                  id: `${service}/canvas/1/notes/1`,
                  type: "Annotation",
                  motivation: "tagging",
                  body: { type: "TextualBody", value: "Shaped" },
                  target: {
                    type: "SpecificResource",
                    source: `${service}/canvas/1`,
                    selector: {
                      type: "SvgSelector",
                      value:
                        "<svg xmlns='http://www.w3.org/2000/svg'><path d='M100,200 L400,200 L250,600 Z'/></svg>",
                    },
                  },
                },
              ],
            },
          ],
        },
      ],
    };
    const { container } = render(
      <Clover.Root iiifContent={shaped} request={{ fetch }}>
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    await screen.findByText("Shaped");
    await waitFor(() =>
      expect(
        container.querySelector("img.clover-annotations-thumbnail"),
      ).toHaveAttribute(
        "src",
        expect.stringContaining(`${service}/100,200,300,400/`),
      ),
    );
  });

  it("lists a Manifest of one Canvas with no Canvas to name, and no page's", async () => {
    const one = {
      ...manifest,
      items: [
        {
          ...manifest.items[0],
          annotations: [
            page(
              1,
              "comments-1",
              [textual(1, "comment-1", "Comment 1")],
              "Comments",
            ),
          ],
        },
      ],
    };
    render(
      <Clover.Root iiifContent={one}>
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    await screen.findByText("Comment 1");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("region")).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: "Hide annotations" }),
    ).toBeInTheDocument();
    expect(document.querySelector("[aria-current]")).toBeNull();
  });

  it("joins the information panel listing every Canvas's, not only the view's", async () => {
    render(
      <Clover.Root
        iiifContent={manifest}
        request={{
          fetch: vi.fn(async () => new Response(JSON.stringify(referenced))),
        }}
      >
        <Clover.Panel />
      </Clover.Root>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Annotations" }));
    const panel = screen.getByRole("tabpanel", { name: "Annotations" });
    await waitFor(() => expect(panel).toHaveTextContent("Comment 3"));
    expect(panel).toHaveTextContent("Tag 1");
    expect(panel).toHaveTextContent("Comment 2");
  });
});

/*
 * Mat, 2026-11-16: "make it so georeferencing annotations are handled by Page on other
 * items. don't categorize these annotations differently. do leave the map … map icon",
 * then "don't organize by motivation. always just organize by sheet". The Sanborn sheets:
 * on each Canvas a page of georeferences ("Georeferences") and one of other annotations ("Notes").
 */
describe("Annotations, with georeferenced images", () => {
  const sheet = (n: number) =>
    `https://clover.iiif.library.northwestern.edu/mocks/sanborn/canvas/${n}`;
  let clover: any;
  function Spy() {
    clover = Clover.useClover().clover;
    return null;
  }

  it("lists each under its sheet with the sheet's annotations, the map's pin on its picture", async () => {
    render(
      <Clover.Root iiifContent={sanbornJson}>
        <Spy />
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    // Its georeferenced images arrive with their reader, after its other annotations.
    await screen.findByRole("radio", {
      name: "Evanston, Illinois | 1920 | sanborn01857_004 p17",
    });
    const two = screen.getByRole("group", { name: "Sheet 28" });
    // By sheet alone: no heading of a page's label, whatever each is for.
    expect(
      screen.getAllByRole("heading").map((heading) => heading.textContent),
    ).toEqual(["Sheet 17", "Sheet 24", "Sheet 28", "Sheet 115"]);
    expect(screen.queryByRole("group", { name: "Georeferences" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Notes" })).toBeNull();
    expect(document.querySelector(".clover-annotations-places")).toBeNull();
    // Sheet 28's two maps first, each its picture with the map's pin over its corner,
    // then its annotation.
    const rows = within(two).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    for (const row of rows.slice(0, 2))
      expect(
        row.querySelector(
          ".clover-annotations-place-picture > .clover-annotations-place-glyph",
        ),
      ).toHaveAttribute("aria-hidden", "true");
    expect(rows[2].querySelector(".clover-annotations-place-glyph")).toBeNull();
    expect(rows[2]).toHaveTextContent("Two maps on one sheet");
    // One toggle for the annotations the Canvas shows; the georeferenced images the map lays.
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(
      screen.getByRole("checkbox", { name: "Hide annotations" }),
    ).toBeInTheDocument();

    /*
     * A radio of the list's group, as its annotations are, named by the image's name and
     * saying, before it is chosen, that it opens the map (WCAG 3.2.2).
     */
    const find = within(
      screen.getByRole("group", { name: "Sheet 24" }),
    ).getByRole("radio", {
      name: "Evanston, Illinois | 1920 | sanborn01857_004 p24",
    });
    expect(find).toHaveAccessibleDescription("Find on the map");
    expect(find).toHaveAttribute(
      "name",
      screen
        .getByRole("radio", { name: /^Downtown Evanston/ })
        .getAttribute("name"),
    );
    expect(find).not.toBeChecked();
    // An arrow key's move only moves to it: the map is not asked for.
    arrowTo(find);
    expect(find).toHaveFocus();
    expect(clover.place.get()).toBeNull();
    expect(find).not.toBeChecked();
    // On to the annotation after it, which a move goes to: picked, on its Canvas.
    const downtown = screen.getByRole("radio", { name: /^Downtown Evanston/ });
    arrowTo(downtown);
    expect(downtown).toHaveFocus();
    expect(downtown).toBeChecked();
    expect(clover.store.get().canvasId).toBe(sheet(24));
    expect(clover.place.get()).toBeNull();
    // Picked: its Canvas, and the map asked for it, checked as a picked annotation is.
    fireEvent.click(find);
    expect(clover.store.get().canvasId).toBe(sheet(24));
    expect(clover.place.get()).toBe(`overlay-${sheet(24)}/georeferences/1`);
    expect(find).toBeChecked();
    expect(find.closest("li")).toHaveAttribute("data-selected", "true");
    // Its sheet is the Canvas in view now.
    expect(screen.getByRole("group", { name: "Sheet 24" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  /*
   * Mat, 2026-11-16: "this should be a rule for annotations as they relate to body. not a
   * template specific thing." Sheet 24's `commenting` annotation is on the whole sheet: picked in the list,
   * the Body goes to its Canvas, draws the line round it and frames it, as in any layout.
   */
  it("has the Body draw the line round a whole Canvas picked in the list, and frame it", async () => {
    render(
      <Clover.Root iiifContent={sanbornJson}>
        <Clover.Body />
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalled());
    emit("open");
    await act(async () => {
      await import("../Canvas/AnnotationState");
    });
    expect(
      document.querySelector(".clover-canvas-annotation-whole"),
    ).toBeNull();
    const calls = renderer.setImages.mock.calls.length;
    fireEvent.click(
      await screen.findByRole("radio", { name: /^Downtown Evanston/ }),
    );
    // Its Canvas, laid out in the Body and opened.
    await waitFor(() =>
      expect(renderer.setImages.mock.calls.length).toBeGreaterThan(calls),
    );
    renderer.home.mockClear();
    emit("open");
    await waitFor(() =>
      expect(
        document.querySelector(".clover-canvas-annotation-whole"),
      ).not.toBeNull(),
    );
    // A Canvas shown alone: home, the whole of it.
    await waitFor(() => expect(renderer.home).toHaveBeenCalled());
    expect(
      document.querySelector(".clover-canvas-annotation-whole"),
    ).toHaveAttribute("aria-hidden", "true");
  });

  it("lists the view's together, with no sheet to name", async () => {
    render(
      <Clover.Root iiifContent={sanbornJson}>
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    const find = await screen.findByRole("radio", {
      name: "Evanston, Illinois | 1920 | sanborn01857_004 p17",
    });
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toBe(find.closest("li"));
    expect(rows).toHaveLength(3);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
  });
});

describe("Annotations in several languages", () => {
  const base = "https://example.org/languages";
  const text = (
    canvas: number,
    id: string,
    value: string,
    language?: string,
  ) => ({
    id: `${base}/annotation/${id}`,
    type: "Annotation",
    motivation: "supplementing",
    body: {
      type: "TextualBody",
      value,
      format: "text/plain",
      ...(language ? { language } : {}),
    },
    target: `${base}/canvas/${canvas}`,
  });
  // A transcription and its translation, one annotation each, as Maktaba publishes them,
  // and an annotation in no language on the first page.
  const manifest = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${base}/manifest.json`,
    type: "Manifest",
    label: { none: ["A manuscript"] },
    items: [1, 2].map((n) => ({
      id: `${base}/canvas/${n}`,
      type: "Canvas",
      label: { none: [`Folio ${n}`] },
      width: 100,
      height: 100,
      items: [],
      annotations: [
        {
          id: `${base}/page/${n}`,
          type: "AnnotationPage",
          items: [
            text(n, `en-${n}`, `In the name of God ${n}`, "en"),
            text(n, `ar-${n}`, `بسم الله ${n}`, "ar"),
            ...(n === 1 ? [text(n, "note", "Folio stamped")] : []),
          ],
        },
      ],
    })),
  };

  it("offers their languages by code, each named in its own language, and lists the reader's", async () => {
    render(
      <Clover.Root iiifContent={manifest}>
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    await screen.findByText("In the name of God 1");
    const languages = screen.getByRole("group", { name: "Language" });
    expect(
      within(languages)
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")?.textContent?.split(/\s/)[0]),
    ).toEqual(["EN", "AR"]);
    expect(
      within(languages).getByRole("radio", { name: /^EN English/ }),
    ).toBeChecked();
    expect(
      within(languages).getByRole("radio", { name: /^AR العربية/ }),
    ).not.toBeChecked();
    expect(screen.getByText("In the name of God 2")).toBeInTheDocument();
    expect(screen.queryByText("بسم الله 1")).toBeNull();
    // In no language: shown whichever is chosen.
    expect(screen.getByText("Folio stamped")).toBeInTheDocument();
  });

  it("starts on the Root's language, its text written right to left, and changes as chosen", async () => {
    render(
      <Clover.Root iiifContent={manifest} language="ar">
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    const shown = { selector: ".clover-annotations-text" };
    const arabic = await screen.findByText("بسم الله 1", shown);
    expect(arabic.closest("[lang]")).toHaveAttribute("lang", "ar");
    expect(arabic.closest("[lang]")).toHaveAttribute("dir", "rtl");
    expect(screen.queryByText("In the name of God 1", shown)).toBeNull();
    expect(screen.getByText("Folio stamped", shown)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /^EN/ }));
    const english = await screen.findByText("In the name of God 1", shown);
    expect(screen.queryByText("بسم الله 1", shown)).toBeNull();
    expect(english).not.toHaveAttribute("dir");
  });

  it("does the same for the view's alone", async () => {
    render(
      <Clover.Root iiifContent={manifest} language="ar">
        <Clover.Annotations scope="view" />
      </Clover.Root>,
    );
    const shown = { selector: ".clover-annotations-text" };
    await screen.findByText("بسم الله 1", shown);
    fireEvent.click(screen.getByRole("radio", { name: /^EN/ }));
    expect(
      await screen.findByText("In the name of God 1", shown),
    ).toBeInTheDocument();
    expect(screen.queryByText("بسم الله 1", shown)).toBeNull();
  });

  it("offers no choice where each annotation holds every language, or there is one", async () => {
    const both = {
      ...manifest,
      items: manifest.items.map((canvas, index) => ({
        ...canvas,
        annotations: [
          {
            id: `${base}/page/both-${index}`,
            type: "AnnotationPage",
            items: [
              {
                ...text(index + 1, `both-${index}`, ""),
                body: [
                  text(index + 1, "x", `Words ${index}`, "en").body,
                  text(index + 1, "y", `كلمات ${index}`, "ar").body,
                ],
              },
            ],
          },
        ],
      })),
    };
    const { unmount } = render(
      <Clover.Root iiifContent={both}>
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    await screen.findByText("Words 1", {
      selector: ".clover-annotations-text",
    });
    expect(screen.queryByRole("group", { name: "Language" })).toBeNull();
    unmount();

    const english = {
      ...manifest,
      items: manifest.items.map((canvas, index) => ({
        ...canvas,
        annotations: [
          {
            id: `${base}/page/en-${index}`,
            type: "AnnotationPage",
            items: [text(index + 1, `only-${index}`, `English ${index}`, "en")],
          },
        ],
      })),
    };
    render(
      <Clover.Root iiifContent={english}>
        <Clover.Annotations scope="all" />
      </Clover.Root>,
    );
    await screen.findByText("English 1", {
      selector: ".clover-annotations-text",
    });
    expect(screen.queryByRole("group", { name: "Language" })).toBeNull();
  });
});
