import sanbornPage from "../../fixtures/mocks/sanborn/annotation-page.json";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";

import {
  DC_CANVAS_ID,
  DC_GEOREF_ANNOTATION_CANVAS,
  DC_IMAGE_SERVICE_V3_ID,
  evanston,
} from "../../fixtures/georef";
import canvasesJson from "../../fixtures/iiif-cookbook/0240-navPlace-on-canvases.json";
import placeJson from "../../fixtures/iiif-cookbook/0139-geolocate-canvas-fragment.json";
import romeJson from "../../fixtures/iiif-cookbook/0318-navPlace-navDate-collection.json";
import castelJson from "../../fixtures/iiif-cookbook/0318-navPlace-navDate-manifest-1.json";
import colosseumJson from "../../fixtures/iiif-cookbook/0318-navPlace-navDate-manifest-2.json";
import { initCloverI18n } from "../../i18n";
import { clearInfoCache } from "../../lib/renderer/sources/imageService";
import * as Clover from "../../index";
import {
  Map as CloverMap,
  boundsOf,
  georeferencesOf,
  navPlaceOf,
  readGeoreference,
  useMapPutAway,
} from "../../map";
import { MapView } from "./MapView";
import { drawOverlay } from "./overlayImage";
import type { Georeference } from "../../core/geo";
import { Document } from "../../templates/document/Document";
import PlaceBox from "../Canvas/PlaceBox";
import { stubViewport } from "../Canvas/testing/viewport";

/** A MapLibre that records what is asked of it, and loads at once. */
const maps: FakeMap[] = [];
let failNext = false;
// The next map's basemap never loads, until a test fires its `load` (or its style fails).
let holdNext = false;

function toggled() {
  const handler = {
    on: false,
    enable: () => void (handler.on = true),
    disable: () => void (handler.on = false),
  };
  return handler;
}

class FakeMap {
  options: any;
  sources: Record<string, any> = {};
  layers: Array<{ id: string; type: string; source?: string }> = [];
  handlers: Array<{ event: string; layer?: string; fn: (e: any) => void }> = [];
  canvas = document.createElement("canvas");
  fitBounds = vi.fn();
  jumpTo = vi.fn();
  easeTo = vi.fn();
  /** The places under the pointer, as `queryRenderedFeatures` reports them. */
  under: any[] = [];
  queryRenderedFeatures = vi.fn(() => this.under);
  setPaintProperty = vi.fn();
  setFeatureState = vi.fn();
  removeFeatureState = vi.fn();
  constructor(options: any) {
    if (failNext) {
      failNext = false;
      throw new Error("WebGL is not available");
    }
    this.options = options;
    maps.push(this);
    // The canvas as MapLibre makes it: a focusable region, named from its locale.
    this.canvas.className = "maplibregl-canvas";
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute("role", "region");
    this.canvas.setAttribute("aria-label", options.locale["Map.Title"]);
    // The compact credits as MapLibre opens them: open, and shown, named from its locale.
    const attrib = document.createElement("details");
    attrib.className =
      "maplibregl-ctrl maplibregl-ctrl-attrib maplibregl-compact maplibregl-compact-show";
    attrib.open = true;
    const credits = document.createElement("summary");
    credits.className = "maplibregl-ctrl-attrib-button";
    const label = options.locale["AttributionControl.ToggleAttribution"];
    credits.title = label;
    credits.setAttribute("aria-label", label);
    const words = document.createElement("div");
    words.className = "maplibregl-ctrl-attrib-inner";
    attrib.append(credits, words);
    options.container?.append?.(this.canvas, attrib);
    if (holdNext) holdNext = false;
    else queueMicrotask(() => this.fire("load", {}));
  }
  on(event: string, layer: any, fn?: any) {
    if (typeof layer === "function") this.handlers.push({ event, fn: layer });
    else this.handlers.push({ event, layer, fn });
  }
  fire(event: string, payload: any, layer?: string) {
    this.handlers
      .filter((h) => h.event === event && h.layer === layer)
      .forEach((h) => h.fn(payload));
  }
  getStyle() {
    return { layers: [{ id: "road-primary", type: "line" }] };
  }
  addSource(id: string, spec: any) {
    this.sources[id] = { ...spec, setData: vi.fn() };
  }
  getSource(id: string) {
    return this.sources[id];
  }
  removeSource(id: string) {
    delete this.sources[id];
  }
  // Laid before the layer named, as MapLibre lays it, else over the rest.
  addLayer(layer: any, before?: string) {
    const at = before
      ? this.layers.findIndex((each) => each.id === before)
      : -1;
    if (at >= 0) this.layers.splice(at, 0, layer);
    else this.layers.push(layer);
  }
  getLayer(id: string) {
    return this.layers.find((layer) => layer.id === id);
  }
  removeLayer(id: string) {
    this.layers = this.layers.filter((layer) => layer.id !== id);
  }
  // A control of Clover's own (Outlines) is laid in the map's box, as MapLibre lays it.
  addControl(control: any) {
    const element = control?.onAdd?.(this);
    if (element) this.options.container?.append?.(element);
  }
  removeControl(control: any) {
    control?.onRemove?.(this);
  }
  // The handlers whose rotation Clover turns off (WCAG 2.5.1).
  touchZoomRotate = { disableRotation: vi.fn() };
  keyboard = { disableRotation: vi.fn() };
  scrollZoom = toggled();
  cooperativeGestures = toggled();
  getCanvas() {
    return this.canvas;
  }
  getContainer() {
    return this.options.container;
  }
  getZoom() {
    return 1;
  }
  resize() {}
  remove() {}
}

const popups: FakePopup[] = [];
class FakePopup {
  text?: string | null;
  node?: HTMLElement;
  at?: unknown;
  removed = false;
  setLngLat(at: unknown) {
    this.at = at;
    return this;
  }
  setDOMContent(node: HTMLElement) {
    this.node = node;
    this.text = node.textContent;
    return this;
  }
  addTo() {
    popups.push(this);
    return this;
  }
  remove() {
    this.removed = true;
    return this;
  }
}

/** The loaders MapLibre is given for a scheme, and those let go (`mapRequests.ts`). */
const protocols = { add: vi.fn(), remove: vi.fn() };

vi.mock("maplibre-gl", () => ({
  Map: FakeMap,
  Popup: FakePopup,
  NavigationControl: class {},
  setWorkerUrl: vi.fn(),
  getVersion: () => "6.11.1",
  addProtocol: (...given: unknown[]) => protocols.add(...given),
  removeProtocol: (...given: unknown[]) => protocols.remove(...given),
  AJAXError: class extends Error {},
}));

// jsdom has no 2D canvas, and loads no images: give the overlay both, and the Canvas's
// 2D drawing what it calls (Document's pages).
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = (() => ({
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    clip() {},
    fill() {},
    drawImage() {},
    setTransform() {},
    clearRect() {},
  })) as never;
  const sources = new WeakMap<HTMLImageElement, string>();
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    configurable: true,
    get(this: HTMLImageElement) {
      return sources.get(this) ?? "";
    },
    set(this: HTMLImageElement, value: string) {
      sources.set(this, value);
      Object.defineProperty(this, "naturalWidth", {
        value: 1528,
        configurable: true,
      });
      Object.defineProperty(this, "naturalHeight", {
        value: 2048,
        configurable: true,
      });
      queueMicrotask(() => this.onload?.(new Event("load")));
    },
  });
});

// Every map on screen, as the suite's own observer reports none: MapLibre loads near view.
let viewport: ReturnType<typeof stubViewport>;
beforeEach(() => {
  clearInfoCache();
  // The overlay reads its service's capabilities; the unit suite never needs the network.
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    expect(url).toBe(`${DC_IMAGE_SERVICE_V3_ID}/info.json`);
    return new Response(
      JSON.stringify({
        "@context": "http://iiif.io/api/image/3/context.json",
        id: DC_IMAGE_SERVICE_V3_ID,
        type: "ImageService3",
        profile: "level2",
        width: 7337,
        height: 9833,
      }),
    );
  });
  initCloverI18n({ lng: "en" });
  maps.length = 0;
  popups.length = 0;
  protocols.add.mockClear();
  protocols.remove.mockClear();
  viewport = stubViewport();
});
afterEach(() => {
  viewport.restore();
  vi.mocked(globalThis.fetch).mockRestore();
  clearInfoCache();
});

const placeData = (map: FakeMap) =>
  map.sources["geomap-navplace"].setData.mock.calls.at(-1)?.[0];

/** Every row's picture in, cut once its image's info.json is read. */
const pictured = (list: HTMLElement) =>
  waitFor(() => {
    for (const picture of list.querySelectorAll(".clover-items-picture"))
      expect(picture.querySelector("img")).not.toBeNull();
  });

describe("Map", () => {
  it("starts with its credits collapsed, and cases its lines in white", async () => {
    const { container } = render(
      <CloverMap
        navPlace={{
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: [
              [-87.69, 42.04],
              [-87.68, 42.05],
            ],
          },
        }}
      />,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const attrib = container.querySelector("details")!;
    await waitFor(() => expect(attrib.open).toBe(false));
    expect(attrib).not.toHaveClass("maplibregl-compact-show");
    const ids = maps[0].layers.map((layer) => layer.id);
    expect(ids.indexOf("geomap-navplace-casing")).toBe(
      ids.indexOf("geomap-navplace-line") - 1,
    );
    // A place with no name is listed by its number.
    expect(
      await screen.findByRole("option", { name: "Place 1" }),
    ).toBeInTheDocument();
  });

  // WCAG 2.1.1, 2.4.7: words alone take no focus, so the box they scroll in does.
  it("makes its credits a stop while they scroll, where they hold no link", async () => {
    // jsdom has no ResizeObserver, and lays nothing out: these report when told.
    let holds = 40;
    const measured = new Map<Element, () => void>();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private report: () => void) {}
        observe(node: Element) {
          measured.set(node, this.report);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    try {
      const { container } = render(
        <CloverMap navPlace={{ type: "Point", coordinates: [0, 0] }} />,
      );
      await waitFor(() => expect(maps).toHaveLength(1));
      const words = container.querySelector<HTMLElement>(
        ".maplibregl-ctrl-attrib-inner",
      )!;
      Object.defineProperties(words, {
        scrollHeight: { get: () => holds },
        clientHeight: { value: 60 },
      });
      // All of them show.
      await waitFor(() => expect(words).toHaveAttribute("tabindex", "-1"));
      expect(words).not.toHaveAttribute("role");

      // A long line of words, on a short map.
      holds = 200;
      act(() => measured.get(words)!());
      expect(words).toHaveAttribute("tabindex", "0");
      expect(screen.getByRole("group", { name: "Map credits" })).toBe(words);

      // As MapLibre fills them once a source has loaded: its links are the stops.
      words.innerHTML =
        '<a href="https://example.org">The makers of the map</a>';
      await waitFor(() => expect(words).toHaveAttribute("tabindex", "-1"));
      expect(screen.queryByRole("group", { name: "Map credits" })).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps north up: no two-finger twist or Shift+arrow turns it (WCAG 2.5.1)", async () => {
    render(
      <CloverMap
        navPlace={{
          type: "Feature",
          properties: {},
          geometry: { type: "Point", coordinates: [-87.69, 42.04] },
        }}
      />,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    expect(maps[0].options.dragRotate).toBe(false);
    expect(maps[0].touchZoomRotate.disableRotation).toHaveBeenCalled();
    expect(maps[0].keyboard.disableRotation).toHaveBeenCalled();
  });

  // Mat, 2026-11-16: "add an image icon above that toggles inset like we do for the map
  // inset on and image itself".
  it("offers an Image control that puts away and brings back what it holds over the map, while it can be moved", async () => {
    const place = {
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: [-87.69, 42.04] },
    };
    const held = <p data-testid="held">The page</p>;
    const { rerender } = render(<CloverMap navPlace={place}>{held}</CloverMap>);
    const image = await screen.findByRole("button", { name: "Image" });
    expect(image).toHaveAttribute("aria-expanded", "true");
    // Among the map's controls, after the zoom buttons.
    const row = maps[0].options.container as HTMLElement;
    expect(row).toContainElement(image);
    expect(screen.getByTestId("held")).toBeInTheDocument();
    fireEvent.click(image);
    expect(image).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("held")).toBeNull();
    fireEvent.click(image);
    expect(screen.getByTestId("held")).toBeInTheDocument();
    // Put away, then kept still: no Image control, and what it holds shown again.
    fireEvent.click(image);
    rerender(
      <CloverMap navPlace={place} navigable={false}>
        {held}
      </CloverMap>,
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Image" })).toBeNull(),
    );
    expect(screen.getByTestId("held")).toBeInTheDocument();
    // Holding nothing, none.
    rerender(<CloverMap navPlace={place} />);
    expect(screen.queryByRole("button", { name: "Image" })).toBeNull();
  });

  // Mat, 2026-11-19: Close on what the map holds puts it away, never the map under it.
  it("lets what it holds put itself away, focus going to its Image control", async () => {
    const place = {
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: [-87.69, 42.04] },
    };
    function Held() {
      const putAway = useMapPutAway();
      return (
        <button type="button" onClick={() => putAway?.()}>
          Close the page
        </button>
      );
    }
    render(
      <CloverMap navPlace={place}>
        <Held />
      </CloverMap>,
    );
    const image = await screen.findByRole("button", { name: "Image" });
    fireEvent.click(screen.getByRole("button", { name: "Close the page" }));
    expect(image).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Close the page" })).toBeNull();
    await waitFor(() => expect(image).toHaveFocus());
    // Brought back by Image, as it was put away.
    fireEvent.click(image);
    expect(
      screen.getByRole("button", { name: "Close the page" }),
    ).toBeInTheDocument();
  });

  it("keeps its credits over the map, and none where asked to leave them out", async () => {
    const place = {
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: [-87.69, 42.04] },
    };
    const { container, unmount } = render(<CloverMap navPlace={place} />);
    await waitFor(() => expect(maps).toHaveLength(1));
    expect(maps[0].options.attributionControl).toEqual({ compact: true });
    // In the map's own box, where MapLibre puts it, over the map.
    const attrib = container.querySelector(".maplibregl-ctrl-attrib");
    expect(attrib).not.toBeNull();
    expect(maps[0].options.container).toContainElement(attrib as HTMLElement);
    unmount();
    render(<CloverMap navPlace={place} credits={false} />);
    await waitFor(() => expect(maps).toHaveLength(2));
    expect(maps[1].options.attributionControl).toBe(false);
  });

  it("loads MapLibre only as it comes near the window", async () => {
    viewport.restore();
    viewport = stubViewport({ onScreen: false });
    const { container } = render(
      <CloverMap
        navPlace={{
          type: "Feature",
          properties: {},
          geometry: { type: "Point", coordinates: [-87.69, 42.04] },
        }}
      />,
    );
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(maps).toHaveLength(0);
    expect(container.querySelector(".clover-geomap")).toHaveAttribute(
      "data-status",
      "loading",
    );
    act(() =>
      viewport.scrollIntoView(container.querySelector(".clover-geomap")!),
    );
    await waitFor(() => expect(maps).toHaveLength(1));
  });

  it("draws GeoJSON it is given, framed on its one point", async () => {
    render(
      <CloverMap
        navPlace={{
          type: "Feature",
          properties: { label: { en: ["Evanston"] } },
          geometry: { type: "Point", coordinates: [-87.69, 42.04] },
        }}
      />,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(placeData(map)?.features).toHaveLength(1));
    expect(placeData(map).features[0].properties.title).toBe("Evanston");
    expect(map.jumpTo).toHaveBeenCalledWith({
      center: [-87.69, 42.04],
      zoom: 8,
    });
    // Wheel zoom stays off, and the default basemap loses its roads.
    expect(map.options.scrollZoom).toBe(false);
    expect(map.getLayer("road-primary")).toBeUndefined();
  });

  // As an embedded Google map, the Canvas and the Scene do (Mat, 2026-11-23).
  it("leaves the wheel and a finger's drag to the page, saying to use two fingers", async () => {
    const place = {
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: [-87.69, 42.04] },
    };
    const { rerender } = render(<CloverMap navPlace={place} />);
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    // On by default: one finger the page's, two the map's; the wheel MapLibre's to zoom.
    await waitFor(() => expect(map.cooperativeGestures.on).toBe(true));
    expect(map.scrollZoom.on).toBe(true);

    /*
     * A plain wheel never reaches MapLibre, and says nothing (Mat, 2026-11-23: "scroll to
     * zoom overlay should only show on mobile"); with Ctrl or ⌘ it does.
     */
    const reached = vi.fn();
    map.canvas.addEventListener("wheel", reached);
    const wheel = (init: WheelEventInit) => {
      const event = new WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        ...init,
      });
      act(() => void map.canvas.dispatchEvent(event));
      return event;
    };
    expect(wheel({ deltaY: 100 }).defaultPrevented).toBe(false);
    expect(reached).not.toHaveBeenCalled();
    expect(document.querySelector(".clover-gesture-hint")?.textContent).toBe(
      "",
    );
    wheel({ deltaY: 100, ctrlKey: true });
    expect(reached).toHaveBeenCalledTimes(1);
    wheel({ deltaY: 100, metaKey: true });
    expect(reached).toHaveBeenCalledTimes(2);

    // One finger's drag MapLibre left to the page says to use two.
    act(() =>
      map.fire("cooperativegestureprevented", { gestureType: "touch_pan" }),
    );
    expect(
      await screen.findByText("Use two fingers to move the view"),
    ).toBeInTheDocument();

    // scrollZoom: a plain wheel zooms too; a finger's drag is still the page's.
    rerender(<CloverMap navPlace={place} scrollZoom />);
    await waitFor(() => {
      wheel({ deltaY: 100 });
      expect(reached).toHaveBeenCalledTimes(3);
    });
    expect(map.cooperativeGestures.on).toBe(true);

    // Off, a finger's drag pans, and a plain wheel still goes to the page.
    rerender(<CloverMap navPlace={place} cooperative={false} />);
    await waitFor(() => expect(map.cooperativeGestures.on).toBe(false));
    wheel({ deltaY: 100 });
    expect(reached).toHaveBeenCalledTimes(3);
  });

  // Mat, 2026-11-08: "it's okay to rerender but can we smooth it out?"
  // Mat, 2026-11-13: the glide a prop, named as the Canvas's (`options.animationDuration`).
  it("glides for animationDuration seconds, and at once for 0", async () => {
    const point = (lng: number) => ({
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: [lng, 42.04] },
    });
    const { rerender } = render(
      <CloverMap navPlace={point(-87.69)} animationDuration={1.5} />,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(map.jumpTo).toHaveBeenCalledTimes(1));
    rerender(<CloverMap navPlace={point(-87.6)} animationDuration={1.5} />);
    await waitFor(() =>
      expect(map.easeTo).toHaveBeenLastCalledWith({
        center: [-87.6, 42.04],
        zoom: 8,
        duration: 1500,
      }),
    );
    rerender(<CloverMap navPlace={point(-87.5)} animationDuration={0} />);
    await waitFor(() =>
      expect(map.jumpTo).toHaveBeenLastCalledWith({
        center: [-87.5, 42.04],
        zoom: 8,
      }),
    );
    expect(map.easeTo).toHaveBeenCalledTimes(1);
  });

  // Mat, 2026-11-13: "this map should not be zoomable. it should just expand or be closed".
  it("not navigable, holds still: out of the tab order, its places neither named nor chosen", async () => {
    const places = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { label: { en: ["Evanston"] } },
          geometry: { type: "Point", coordinates: [-87.69, 42.04] },
        },
        {
          type: "Feature",
          properties: { label: { en: ["Chicago"] } },
          geometry: { type: "Point", coordinates: [-87.63, 41.88] },
        },
      ],
    };
    const onSelect = vi.fn();
    const { container, rerender } = render(
      <CloverMap navPlace={places} navigable={false} onSelect={onSelect} />,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() =>
      expect(container.querySelector(".clover-geomap")).toHaveAttribute(
        "data-status",
        "ready",
      ),
    );
    const geomap = container.querySelector(".clover-geomap")!;
    expect(geomap).toHaveAttribute("data-navigable", "false");
    expect(map.canvas.tabIndex).toBe(-1);
    // A press on a place is left to what holds it: no name, no choice.
    const feature = placeData(map).features[0];
    map.under = [feature];
    act(() =>
      map.fire("click", { point: { x: 0, y: 0 }, lngLat: [-87.69, 42.04] }),
    );
    expect(onSelect).not.toHaveBeenCalled();
    expect(popups.filter((popup) => !popup.removed)).toHaveLength(0);
    // Navigable again, as its box expands.
    rerender(<CloverMap navPlace={places} onSelect={onSelect} />);
    await waitFor(() => expect(geomap).not.toHaveAttribute("data-navigable"));
    expect(map.canvas.tabIndex).toBe(0);
  });

  it("eases to another place it is given, and at once where motion is reduced", async () => {
    const point = (lng: number) => ({
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: [lng, 42.04] },
    });
    const { rerender } = render(<CloverMap navPlace={point(-87.69)} />);
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(map.jumpTo).toHaveBeenCalledTimes(1));
    rerender(<CloverMap navPlace={point(-87.6)} />);
    await waitFor(() =>
      expect(map.easeTo).toHaveBeenCalledWith({
        center: [-87.6, 42.04],
        zoom: 8,
        duration: 600,
      }),
    );
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("reduce"),
    })) as never;
    try {
      rerender(<CloverMap navPlace={point(-87.5)} />);
      await waitFor(() =>
        expect(map.jumpTo).toHaveBeenLastCalledWith({
          center: [-87.5, 42.04],
          zoom: 8,
        }),
      );
      expect(map.easeTo).toHaveBeenCalledTimes(1);
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it("maps a Root's places; pressing one names it and opens its Canvas", async () => {
    render(
      <Clover.Root iiifContent={canvasesJson}>
        <Clover.Label of="canvas" data-testid="canvas" />
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(placeData(map)?.features).toHaveLength(2));
    expect(map.fitBounds).toHaveBeenCalled();

    const second = placeData(map).features[1];
    map.under = [second];
    act(() =>
      map.fire("click", { point: { x: 0, y: 0 }, lngLat: { lng: 0, lat: 0 } }),
    );
    expect(popups.at(-1)?.text).toBe("Current Location of Painting");
    expect(popups.at(-1)?.node?.lang).toBe("en");
    await waitFor(() =>
      expect(screen.getByTestId("canvas")).toHaveTextContent(
        canvasesJson.items[1].label.en[0],
      ),
    );
  });

  // A page's dark mode swaps `primary` and `secondary`. A point's ring took `secondary`
  // until 2026-12-08, so its dark dot was lost in a dark ring there (WCAG 1.4.11;
  // `ACCESSIBILITY.md`, N62).
  it("rings a point in the controls' glyph color and edges it in their fill, on a dark page too", async () => {
    const dark = document.createElement("style");
    dark.textContent =
      ".clover-geomap-canvas { --clover-color-primary: #edeef0; --clover-color-secondary: #111113; }";
    document.head.append(dark);
    try {
      render(
        <CloverMap
          navPlace={{
            type: "Feature",
            properties: {},
            geometry: { type: "Point", coordinates: [-87.69, 42.04] },
          }}
        />,
      );
      await waitFor(() => expect(maps).toHaveLength(1));
      const paint = (id: string) =>
        (maps[0].layers.find((layer) => layer.id === id) as any)?.paint;
      await waitFor(() => expect(paint("geomap-navplace-point")).toBeDefined());
      // The page's colors reach the map: an area's or a line's edge is its `primary`.
      expect(paint("geomap-navplace-casing")["line-color"]).toBe("#edeef0");
      // A point reads neither: the controls' fill, in a ring of their glyph color.
      expect(paint("geomap-navplace-point")).toMatchObject({
        "circle-color": [
          "case",
          expect.anything(),
          "#0065c3",
          ["coalesce", ["get", "marker-color"], "#1a1d1e"],
        ],
        "circle-stroke-color": "#ffffff",
      });
      expect(paint("geomap-navplace-point-edge")).toMatchObject({
        "circle-stroke-color": "#1a1d1e",
      });
      // The current and the chosen again, over every point; any other has no size there.
      const ids = maps[0].layers.map(({ id }: any) => id);
      const places = ids.filter((id: string) => id.includes("navplace"));
      expect(places.slice(-2)).toEqual([
        "geomap-navplace-active-edge",
        "geomap-navplace-active",
      ]);
      expect(paint("geomap-navplace-active")["circle-radius"].at(-1)).toBe(0);
      expect(
        paint("geomap-navplace-active")["circle-stroke-width"].at(-1),
      ).toBe(0);
    } finally {
      dark.remove();
    }
  });

  // Cookbook 0318: a Collection of Manifests, each with its place.
  // Mat, 2026-11-08: "for navPlace items, show a thumbnail for the respective item".
  it("shows a place's picture over its name: its Canvas's image, sized from its info.json", async () => {
    const manifest = evanston() as any;
    manifest.items[0].navPlace = {
      type: "Feature",
      properties: { label: { en: ["Evanston"] } },
      geometry: { type: "Point", coordinates: [-87.69, 42.04] },
    };
    render(
      <Clover.Root iiifContent={manifest}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    await waitFor(() => expect(placeData(maps[0])?.features).toHaveLength(1));
    const list = await screen.findByRole("listbox", { name: "On the map" });
    fireEvent.click(
      await within(list).findByRole("option", { name: /Evanston/ }),
    );
    const named = popups.at(-1)!.node!;
    expect(named).toHaveTextContent("Evanston");
    // Decorative, as its name says what it is; shown once it has loaded.
    const picture = await waitFor(() => {
      const image = named.querySelector("img.clover-tip-image");
      expect(image).not.toBeNull();
      return image as HTMLImageElement;
    });
    expect(picture).toHaveAttribute("alt", "");
    expect(picture.src).toMatch(
      new RegExp(`^${DC_IMAGE_SERVICE_V3_ID}/full/\\d+,\\d+/0/default\\.jpg$`),
    );
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${DC_IMAGE_SERVICE_V3_ID}/info.json`,
      expect.anything(),
    );
    await waitFor(() => expect(picture.hidden).toBe(false));
  });

  // Mat, 2026-11-23: "document how to disable this in templates/body/canvas/map/scene".
  it("takes its Root's gestures where it sets none of its own", async () => {
    const { rerender } = render(
      <Clover.Root iiifContent={canvasesJson} gestures={{ cooperative: false }}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(map.scrollZoom.on).toBe(true));
    expect(map.cooperativeGestures.on).toBe(false);
    // Its own wins.
    rerender(
      <Clover.Root iiifContent={canvasesJson} gestures={{ cooperative: false }}>
        <CloverMap cooperative />
      </Clover.Root>,
    );
    await waitFor(() => expect(map.cooperativeGestures.on).toBe(true));
  });

  // Mat, 2026-11-08: "as if hover turns off/on/off/on over and over".
  it("keeps the place it names while it is under the pointer, across layers and places that overlap", async () => {
    render(
      <Clover.Root iiifContent={canvasesJson}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(placeData(map)?.features).toHaveLength(2));
    const [first, second] = placeData(map).features;
    const move = (...under: unknown[]) => {
      map.under = under;
      act(() => map.fire("mousemove", { point: { x: 0, y: 0 } }));
    };
    move(first);
    expect(popups).toHaveLength(1);
    // The other place under it too, first: the one named stays, never named again.
    move(second, first);
    move(first, first);
    expect(popups).toHaveLength(1);
    expect(popups[0].removed).toBe(false);
    // Off every place, the name goes; onto the other, it is named.
    move();
    expect(popups[0].removed).toBe(true);
    move(second);
    expect(popups).toHaveLength(2);
  });

  // Mat, 2026-11-08: "blinking is still regularly occurring", as a Collection's members
  // load beside the map and the same places are handed in again.
  it("keeps a place named under the pointer when the same places are handed in again", async () => {
    const place = (lng: number, name: string) => ({
      type: "Feature",
      properties: { label: { en: [name] } },
      geometry: { type: "Point", coordinates: [lng, 41.89] },
    });
    const collection = () => ({
      type: "FeatureCollection",
      features: [place(12.48, "Arch of Titus"), place(12.49, "Trajan's Forum")],
    });
    const { rerender } = render(<CloverMap navPlace={collection()} />);
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(placeData(map)?.features).toHaveLength(2));
    map.under = [placeData(map).features[0]];
    act(() => map.fire("mousemove", { point: { x: 0, y: 0 } }));
    expect(popups).toHaveLength(1);
    // The same places, as new objects: the name stays, never put away and made again.
    rerender(<CloverMap navPlace={collection()} />);
    await waitFor(() =>
      expect(map.sources["geomap-navplace"].setData).toHaveBeenCalledTimes(2),
    );
    expect(popups).toHaveLength(1);
    expect(popups[0].removed).toBe(false);
    act(() => map.fire("mousemove", { point: { x: 0, y: 0 } }));
    expect(popups).toHaveLength(1);
    // Another set without it: its name goes.
    rerender(
      <CloverMap
        navPlace={{
          type: "FeatureCollection",
          features: [place(12.5, "Elsewhere")],
        }}
      />,
    );
    await waitFor(() => expect(popups[0].removed).toBe(true));
  });

  // Mat, 2026-11-08: "I see image services on the manifest" (Cookbook 0318, whose
  // members carry no thumbnail).
  it("loads a member's Manifest for its picture only as its place is named", async () => {
    const service =
      "https://iiif.io/api/image/3.0/example/reference/71b9228e087f15c75b628214cd9f647d-The_Colosseum";
    const table: Record<string, unknown> = {
      [castelJson.id]: castelJson,
      [colosseumJson.id]: colosseumJson,
      [`${service}/info.json`]: {
        "@context": "http://iiif.io/api/image/3/context.json",
        id: service,
        type: "ImageService3",
        profile: "level1",
        width: 3000,
        height: 2000,
      },
    };
    const fetch = vi.fn(async (url: string) =>
      table[url] === undefined
        ? new Response("missing", { status: 404 })
        : new Response(JSON.stringify(table[url]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
    );
    render(
      <Clover.Root iiifContent={romeJson} request={{ fetch }}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    await waitFor(() => expect(placeData(maps[0])?.features).toHaveLength(5));
    // Not asked for until its place is named.
    expect(fetch).not.toHaveBeenCalledWith(colosseumJson.id, expect.anything());
    const colosseum = placeData(maps[0]).features[1];
    maps[0].under = [colosseum];
    act(() => maps[0].fire("mousemove", { point: { x: 0, y: 0 } }));
    const named = popups.at(-1)!.node!;
    expect(named).toHaveTextContent("The Colosseum");
    const picture = await waitFor(() => {
      const image = named.querySelector("img.clover-tip-image");
      expect(image).not.toBeNull();
      return image as HTMLImageElement;
    });
    expect(picture.src).toMatch(
      new RegExp(`^${service}/full/\\d+,\\d*/0/default\\.jpg$`),
    );
    expect(fetch).toHaveBeenCalledWith(colosseumJson.id, expect.anything());
  });

  it("asks for its basemap through the page's fetch, where the Root's request has one", async () => {
    const style = "https://tiles.openfreemap.org/styles/liberty";
    const table: Record<string, unknown> = {
      [castelJson.id]: castelJson,
      [style]: { version: 8 },
    };
    const fetch = vi.fn(async (url: string) =>
      table[url] === undefined
        ? new Response("missing", { status: 404 })
        : new Response(JSON.stringify(table[url]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
    );
    const { unmount } = render(
      <Clover.Root iiifContent={romeJson} request={{ fetch }}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    // MapLibre asks for its style, tiles, sprites and glyphs itself: each address is
    // given a scheme of this map's own, whose loader asks the page's `fetch`.
    expect(protocols.add).toHaveBeenCalledOnce();
    const [scheme, load] = protocols.add.mock.calls[0];
    const { transformRequest } = maps[0].options;
    expect(transformRequest(style)).toEqual({ url: `${scheme}://${style}` });
    fetch.mockClear();
    await expect(
      load(
        { url: `${scheme}://${style}`, type: "json" },
        new AbortController(),
      ),
    ).resolves.toMatchObject({ data: { version: 8 } });
    expect(fetch).toHaveBeenCalledWith(
      style,
      expect.objectContaining({ headers: { Accept: "application/json" } }),
    );
    // Let go with the map.
    expect(protocols.remove).not.toHaveBeenCalled();
    unmount();
    expect(protocols.remove).toHaveBeenCalledWith(scheme);
  });

  it("leaves its basemap to MapLibre where the request has no fetch", async () => {
    render(
      <Clover.Root iiifContent={romeJson} request={{ credentials: "include" }}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    expect(maps[0].options.transformRequest).toBeUndefined();
    expect(protocols.add).not.toHaveBeenCalled();
  });

  // Every map Clover shows, not only the one that follows a Root (Mat, 2026-12-10, of the
  // Canvas's map box where a page may load nothing itself: "the map inset seems to fail --
  // as well as when expanded. however the map component itself seems fine").
  describe("a map given its places asks through the page's fetch too", () => {
    const style = "https://tiles.openfreemap.org/styles/liberty";
    const [, , arch] = romeJson.items.map((member) => member.navPlace);
    const pageFetch = () =>
      vi.fn(
        async () =>
          new Response(JSON.stringify(castelJson), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      );
    /** The one map made asks for its basemap by a scheme of its own, as a Root's does. */
    const asksThroughThePage = async () => {
      await waitFor(() => expect(maps).toHaveLength(1));
      expect(protocols.add).toHaveBeenCalledOnce();
      const [scheme] = protocols.add.mock.calls[0];
      expect(maps[0].options.transformRequest(style)).toEqual({
        url: `${scheme}://${style}`,
      });
    };

    it("a Map with a navPlace of its own, by its own request", async () => {
      render(<CloverMap navPlace={arch} request={{ fetch: pageFetch() }} />);
      await asksThroughThePage();
    });

    it("a Map with a navPlace of its own inside a Root, by the Root's", async () => {
      render(
        <Clover.Root iiifContent={romeJson} request={{ fetch: pageFetch() }}>
          <CloverMap navPlace={arch} />
        </Clover.Root>,
      );
      await asksThroughThePage();
    });

    it("the Canvas's map box, by the request its Canvas hands it", async () => {
      render(
        <PlaceBox
          id="box"
          open
          onClose={() => {}}
          onSwap={() => {}}
          feature={arch}
          request={{ fetch: pageFetch() }}
        />,
      );
      await asksThroughThePage();
    });

    it("and leaves it to MapLibre where there is none", async () => {
      render(<CloverMap navPlace={arch} request={undefined} />);
      await waitFor(() => expect(maps).toHaveLength(1));
      expect(maps[0].options.transformRequest).toBeUndefined();
      expect(protocols.add).not.toHaveBeenCalled();
    });
  });

  it("maps a Collection's members; pressing another's place opens that member", async () => {
    const table: Record<string, unknown> = {
      [castelJson.id]: castelJson,
      [colosseumJson.id]: colosseumJson,
    };
    const fetch = vi.fn(async (url: string) =>
      table[url] === undefined
        ? new Response("missing", { status: 404 })
        : new Response(JSON.stringify(table[url]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
    );
    render(
      <Clover.Root iiifContent={romeJson} request={{ fetch }}>
        <Clover.Label as="h1" />
        <CloverMap />
      </Clover.Root>,
    );
    await screen.findByRole("heading", { name: "Castel Sant'Angelo, Rome" });
    const list = await screen.findByRole("listbox", { name: "On the map" });
    await waitFor(() =>
      expect(within(list).getAllByRole("option")).toHaveLength(
        romeJson.items.length,
      ),
    );
    const places = within(list).getAllByRole("option");
    // Each named, its member's date under the name.
    for (const [index, member] of romeJson.items.entries()) {
      expect(places[index]).toHaveTextContent(member.label.en[0]);
      expect(places[index]).toHaveTextContent(member.navDate.slice(0, 4));
    }
    expect(places[2].querySelector("time")).toHaveAttribute("datetime", "1725");
    // The member open is the place selected.
    expect(places[0]).toHaveAttribute("aria-selected", "true");
    expect(places[1]).toHaveAttribute("aria-selected", "false");

    act(() => places[1].focus());
    fireEvent.click(places[1]);
    // Named on the map as in the list: its name, and its date under it.
    const named = popups.at(-1)!.node!;
    expect(named).toHaveAttribute("lang", "en");
    expect(named.firstChild).toHaveTextContent("The Colosseum");
    expect(
      named.querySelector("time.clover-geomap-popup-date"),
    ).toHaveTextContent(/^1776$/);
    await screen.findByRole("heading", { name: "The Colosseum" });
    // The same list, so focus stays on the place pressed (WCAG 2.4.3), now selected.
    const after = within(list).getAllByRole("option");
    expect(after[1]).toBe(places[1]);
    expect(after[1]).toHaveFocus();
    expect(after[1]).toHaveAttribute("aria-selected", "true");
    expect(after[0]).toHaveAttribute("aria-selected", "false");
  });

  it("lets go of a name and a pick as its places change, keeping one still there", async () => {
    const [castel, colosseum, arch] = romeJson.items.map(
      (member) => member.navPlace,
    );
    const { rerender } = render(<CloverMap navPlace={arch} />);
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(placeData(map)?.features).toHaveLength(1));
    fireEvent.click(
      await screen.findByRole("option", {
        name: arch.features[0].properties.label.en[0],
      }),
    );
    const named = popups.at(-1)!;
    expect(named.removed).toBe(false);

    // Another Canvas's place (Cookbook 0318, a member opened): the old name goes with it,
    // and every place's state, kept by its place in the data.
    rerender(<CloverMap navPlace={castel} />);
    await waitFor(() => expect(named.removed).toBe(true));
    expect(map.removeFeatureState).toHaveBeenCalledWith({
      source: "geomap-navplace",
    });
    expect(popups.filter((popup) => !popup.removed)).toHaveLength(0);

    // A place the new places still hold stays picked, and named.
    const both = {
      type: "FeatureCollection",
      features: [...castel.features, ...colosseum.features],
    };
    rerender(<CloverMap navPlace={both} />);
    fireEvent.click(
      await screen.findByRole("option", { name: "The Colosseum" }),
    );
    const kept = popups.at(-1)!;
    rerender(
      <CloverMap
        navPlace={{
          ...both,
          features: [colosseum.features[0], arch.features[0]],
        }}
      />,
    );
    await waitFor(() =>
      expect(map.setFeatureState).toHaveBeenLastCalledWith(
        { source: "geomap-navplace", id: 0 },
        { picked: true },
      ),
    );
    expect(kept.removed).toBe(false);
  });

  it("lists its places; pressing one frames and names it, and opens its Canvas", async () => {
    const onSelect = vi.fn();
    render(
      <Clover.Root iiifContent={canvasesJson}>
        <Clover.Label of="canvas" data-testid="canvas" />
        <CloverMap onSelect={onSelect} />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(map.fitBounds).toHaveBeenCalledTimes(1));

    const list = await screen.findByRole("listbox", { name: "On the map" });
    const bronze = await within(list).findByRole("option", {
      name: "Current Location of the Laocoön Bronze",
    });
    const [, painting] = within(list).getAllByRole("option");
    // Named in its own language, marked on its name.
    expect(
      within(bronze).getByText("Current Location of the Laocoön Bronze"),
    ).toHaveAttribute("lang", "en");
    // The first Canvas is in view, so its place is the one selected.
    expect(bronze).toHaveAttribute("aria-selected", "true");
    expect(painting).toHaveAttribute("aria-selected", "false");

    // Once its first view is drawn, it glides to the place pressed (`animationDuration`).
    fireEvent.click(painting);
    expect(map.easeTo).toHaveBeenLastCalledWith({
      center: [-77.0199025, 38.8920717],
      zoom: 8,
      duration: 600,
    });
    expect(popups.at(-1)?.text).toBe("Current Location of Painting");
    expect(popups.at(-1)?.at).toEqual([-77.0199025, 38.8920717]);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        properties: expect.objectContaining({
          canvasId: canvasesJson.items[1].id,
        }),
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("canvas")).toHaveTextContent(
        canvasesJson.items[1].label.en[0],
      ),
    );
    expect(painting).toHaveAttribute("aria-selected", "true");
    expect(bronze).toHaveAttribute("aria-selected", "false");
    // The view it opened draws nothing new, so the place stays framed.
    expect(map.fitBounds).toHaveBeenCalledTimes(1);

    // One popup at a time.
    fireEvent.click(bronze);
    expect(popups.at(-2)?.removed).toBe(true);
  });

  // Cookbook 0139: a map on the page tagged with where it shows.
  it("selects the annotation whose place is pressed, so its region is framed", async () => {
    let root: any;
    const Spy = () => {
      root = Clover.useClover("test");
      return null;
    };
    render(
      <Clover.Root iiifContent={placeJson}>
        <Spy />
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const list = await screen.findByRole("listbox", { name: "On the map" });
    fireEvent.click(
      await within(list).findByRole("option", {
        name: "Targeted Map from Chesapeake and Ohio Canal Pamphlet",
      }),
    );
    expect(root.clover.store.get().annotationId).toBe(
      placeJson.items[0].annotations[0].items[0].id,
    );
  });

  // Mat, 2026-11-16: "the toggle back to image after having an open map retains the
  // active/focus on the annotation. unset these annotations during this toggle back."
  it("lets go of the place it named, and the annotation picked on it, as it goes back in its box", async () => {
    let root: any;
    const Spy = () => {
      root = Clover.useClover("test");
      return null;
    };
    const view = (navigable: boolean) => (
      <Clover.Root iiifContent={placeJson}>
        <Spy />
        <CloverMap navigable={navigable} />
      </Clover.Root>
    );
    const { rerender } = render(view(true));
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    const id = placeJson.items[0].annotations[0].items[0].id;
    await waitFor(() =>
      expect(
        placeData(map)?.features.some(
          (feature: any) => feature.properties.annotationId === id,
        ),
      ).toBe(true),
    );
    const place = placeData(map).features.find(
      (feature: any) => feature.properties.annotationId === id,
    );
    map.under = [place];
    act(() =>
      map.fire("click", { point: { x: 0, y: 0 }, lngLat: { lng: 0, lat: 0 } }),
    );
    const named = popups.at(-1)!;
    expect(named.removed).toBe(false);
    expect(root.clover.store.get().annotationId).toBe(id);
    // Put back in its box, as the page takes its place again.
    rerender(view(false));
    expect(named.removed).toBe(true);
    expect(root.clover.store.get().annotationId).toBe(null);
  });

  // As Items marks an item (Mat, 2026-11-15): pointed at, half strength; chosen, whole.
  it("marks a place pointed at while its annotation is pointed at elsewhere, and chosen while it is picked", async () => {
    let root: any;
    const Spy = () => {
      root = Clover.useClover("test");
      return null;
    };
    render(
      <Clover.Root iiifContent={placeJson}>
        <Spy />
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const list = await screen.findByRole("listbox", { name: "On the map" });
    const [map] = maps;
    const id = placeJson.items[0].annotations[0].items[0].id;
    act(() => root.clover.highlight.emit(id));
    await waitFor(() =>
      expect(map.setFeatureState).toHaveBeenLastCalledWith(
        { source: "geomap-navplace", id: 0 },
        { chosen: false, pointed: true, current: false },
      ),
    );
    // Its item lit too, as the pointer lights one.
    expect((await within(list).findAllByRole("option"))[0]).toHaveAttribute(
      "data-highlighted",
      "true",
    );
    act(() => root.clover.highlight.emit(null));
    await waitFor(() =>
      expect(map.setFeatureState).toHaveBeenLastCalledWith(
        { source: "geomap-navplace", id: 0 },
        { chosen: false, pointed: false, current: false },
      ),
    );
    // Picked, chosen: an annotation's place is never current for its Canvas alone.
    act(() => root.clover.selectAnnotation(id));
    await waitFor(() =>
      expect(map.setFeatureState).toHaveBeenLastCalledWith(
        { source: "geomap-navplace", id: 0 },
        { chosen: true, pointed: false, current: false },
      ),
    );
  });

  // As the map outlines a Canvas's images while it is in view (Mat, 2026-11-15).
  it("marks the place of a Canvas in view chosen, and its row pointed at", async () => {
    let root: any;
    const Spy = () => {
      root = Clover.useClover("test");
      return null;
    };
    render(
      <Clover.Root iiifContent={canvasesJson}>
        <Spy />
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    const state = (id: number) =>
      map.setFeatureState.mock.calls
        .filter(([target]: any[]) => target.id === id)
        .at(-1)?.[1];
    await waitFor(() =>
      expect(state(0)).toEqual({
        chosen: false,
        pointed: false,
        current: true,
      }),
    );
    expect(state(1)).toBeUndefined();
    // Its row pointed at: the other place at half strength.
    const painting = await screen.findByRole("option", {
      name: "Current Location of Painting",
    });
    fireEvent.mouseEnter(painting);
    await waitFor(() =>
      expect(state(1)).toEqual({
        chosen: false,
        pointed: true,
        current: false,
      }),
    );
    fireEvent.mouseLeave(painting);
    await waitFor(() =>
      expect(state(1)).toEqual({
        chosen: false,
        pointed: false,
        current: false,
      }),
    );
    // The other Canvas in view: its place current, the first's let go.
    act(() => root.clover.goTo(canvasesJson.items[1].id));
    await waitFor(() =>
      expect(state(1)).toEqual({
        chosen: false,
        pointed: false,
        current: true,
      }),
    );
    expect(state(0)).toEqual({
      chosen: false,
      pointed: false,
      current: false,
    });
  });

  // Mat, 2026-11-15: one mark for each Canvas, as a sheet's place lies on its image's edge.
  it("leaves the place of a Canvas in view at rest while its image is on the map", async () => {
    const manifest = twoSheets();
    manifest.items.forEach((canvas: any, index: number) => {
      canvas.navPlace = {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: { type: "Point", coordinates: [-87.68 + index, 42.05] },
          },
        ],
      };
    });
    const { rerender } = render(
      <Clover.Root iiifContent={manifest}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    const state = (id: number) =>
      map.setFeatureState.mock.calls
        .filter(([target]: any[]) => target.id === id)
        .at(-1)?.[1];
    await waitFor(() => expect(placeData(map)?.features).toHaveLength(2));
    await waitFor(
      () =>
        expect(
          Object.values(map.sources).some(
            (source: any) => source.type === "canvas",
          ),
        ).toBe(true),
      { timeout: 4000 },
    );
    // Its image laid over the map: the image's outline marks the Canvas.
    expect(state(0)).toBeUndefined();
    // No image laid over it: its place marks it.
    rerender(
      <Clover.Root iiifContent={manifest}>
        <CloverMap overlay={false} />
      </Clover.Root>,
    );
    await waitFor(() =>
      expect(state(0)).toEqual({
        chosen: false,
        pointed: false,
        current: true,
      }),
    );
    expect(state(1)).toBeUndefined();
  });

  it("standalone, marks no place current: nothing shows a Canvas", async () => {
    const onSelect = vi.fn();
    render(<CloverMap iiifContent={canvasesJson} onSelect={onSelect} />);
    const painting = await screen.findByRole("option", {
      name: "Current Location of Painting",
    });
    await waitFor(() => expect(maps[0]?.fitBounds).toHaveBeenCalled());
    const list = screen.getByRole("listbox", { name: "On the map" });
    await pictured(list);
    const options = within(list).getAllByRole("option");
    for (const option of options)
      expect(option).toHaveAttribute("aria-selected", "false");
    // Once one is chosen, it alone: its popup names it, and nothing goes to a view.
    fireEvent.click(painting);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(popups.at(-1)?.text).toBe("Current Location of Painting");
    expect(painting).toHaveAttribute("aria-selected", "true");
  });

  it("names places in their own language, in the list and the popup", async () => {
    render(
      <Clover.Root iiifContent={canvasesJson} language="it">
        <CloverMap />
      </Clover.Root>,
    );
    const bronze = await screen.findByRole("option", {
      name: "Ubicazione attuale del Bronzo Laocoonte e i suoi figli",
    });
    expect(
      within(bronze).getByText(
        "Ubicazione attuale del Bronzo Laocoonte e i suoi figli",
      ),
    ).toHaveAttribute("lang", "it");
    await waitFor(() => expect(maps[0].fitBounds).toHaveBeenCalled());
    fireEvent.click(bronze);
    expect(popups.at(-1)?.node?.lang).toBe("it");
    expect(popups.at(-1)?.node?.textContent).toBe(
      "Ubicazione attuale del Bronzo Laocoonte e i suoi figli",
    );
  });

  it("is one region, named in the reader's language and described by a count of its places", async () => {
    const { container } = render(
      <Clover.Root iiifContent={canvasesJson}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    expect(map.options.locale).toMatchObject({
      "Map.Title": "Map",
      "AttributionControl.ToggleAttribution": "Map credits",
    });
    const region = screen.getByRole("region");
    expect(region).toBe(map.canvas);
    expect(region).toHaveAccessibleName("Map");
    // A count, short whatever the number: the list after it names them.
    await waitFor(() =>
      expect(region).toHaveAccessibleDescription(
        "Places listed after the map: 2",
      ),
    );
    const about = document.getElementById(
      region.getAttribute("aria-describedby")!,
    )!;
    expect(about).not.toBeVisible();
    expect(
      within(
        await screen.findByRole("listbox", { name: "On the map" }),
      ).getAllByRole("option"),
    ).toHaveLength(2);
    // The list is no landmark of its own: the map is the one region.
    expect(screen.getAllByRole("region")).toHaveLength(1);

    // A new language renames MapLibre's own controls, title and all.
    act(() => {
      void initCloverI18n({
        resources: {
          fr: { clover: { mapLabel: "Carte", mapAttribution: "Crédits" } },
        },
      }).chooseInterfaceLanguage("fr");
    });
    await waitFor(() => expect(region).toHaveAccessibleName("Carte"));
    const credits = container.querySelector(".maplibregl-ctrl-attrib-button")!;
    expect(credits).toHaveAttribute("aria-label", "Crédits");
    // Named by Clover's popover, not the browser's tooltip.
    expect(credits).not.toHaveAttribute("title");
    await waitFor(() =>
      expect(credits.querySelector(".clover-tip")).toHaveTextContent("Crédits"),
    );
  });

  // Maps side by side, each in a Root the page names (Mat, 2026-12-18: "Number each view").
  it("adds the name a page gives its Root to its region's, its own words in their language", async () => {
    render(
      <Clover.Root iiifContent={canvasesJson} aria-label="1 / 2">
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const region = screen.getByRole("region");
    expect(region).toBe(maps[0].canvas);
    await waitFor(() => expect(region).toHaveAccessibleName("Map 1 / 2"));
    expect(region).not.toHaveAttribute("aria-label");
    act(() => {
      void initCloverI18n({
        resources: { fr: { clover: { mapLabel: "Carte" } } },
      }).chooseInterfaceLanguage("fr");
    });
    await waitFor(() => expect(region).toHaveAccessibleName("Carte 1 / 2"));
    const [own] = region.getAttribute("aria-labelledby")!.split(" ");
    expect(document.getElementById(own)).toHaveAttribute("lang", "fr");
  });

  it("lists the georeferenced images it draws, by their Canvas's name", async () => {
    const manifest = evanston();
    (manifest.items[0] as any).label = { en: ["Township map"] };
    render(
      <Clover.Root iiifContent={manifest}>
        <CloverMap />
      </Clover.Root>,
    );
    // Listed once its georeference loads, on demand: past a second on CI.
    const button = await screen.findByRole(
      "option",
      { name: "Township map" },
      { timeout: 4000 },
    );
    await pictured(button);
    expect(within(button).getByText("Township map")).toHaveAttribute(
      "lang",
      "en",
    );
    const [map] = maps;
    map.fitBounds.mockClear();
    fireEvent.click(button);
    expect(map.fitBounds).toHaveBeenCalledTimes(1);
    const [[west, south], [east, north]] = map.fitBounds.mock.calls[0][0];
    expect(west).toBeGreaterThan(-88);
    expect(east).toBeLessThan(-87.5);
    expect(south).toBeGreaterThan(41.9);
    expect(north).toBeLessThan(42.2);
  });

  it("tells apart maps of one name by their place among it", async () => {
    // A sheet of three maps, each georeferenced on its own, none named but by the sheet.
    const sheet = { en: ["Sheet 21"] };
    const three = [1, 2, 3].map((n) => ({
      ...georeferenceOnService(),
      id: `https://example.org/sheet-21/map-${n}`,
      label: sheet,
    }));
    render(<CloverMap georeferences={three} />);
    for (const n of [1, 2, 3])
      expect(
        await screen.findByRole(
          "option",
          { name: `Sheet 21 ${n} / 3` },
          { timeout: 4000 },
        ),
      ).toBeInTheDocument();
  });

  it("pictures a georeferenced image's row by the map it is, small, as its info.json allows", async () => {
    const one = {
      ...georeferenceOnService(),
      label: { en: ["Township map"] },
      target: {
        ...georeferenceOnService().target,
        selector: {
          type: "SvgSelector",
          value:
            '<svg><polygon points="1000,2000 5000,2000 5000,8000 1000,8000" /></svg>',
        },
      },
    };
    render(<CloverMap georeferences={[one]} />);
    const row = await screen.findByRole(
      "option",
      { name: "Township map" },
      { timeout: 4000 },
    );
    const picture = await waitFor(() => {
      const found = row.querySelector(".clover-items-picture img");
      expect(found).not.toBeNull();
      return found!;
    });
    // Decorative, as its name says what it is; cut to its mask's box, asked small.
    expect(picture).toHaveAttribute("alt", "");
    const src = picture.getAttribute("src")!;
    expect(
      src.startsWith(`${DC_IMAGE_SERVICE_V3_ID}/1000,2000,4000,6000/`),
    ).toBe(true);
    const [width] = src.split("/").at(-3)!.split(",").map(Number);
    expect(width).toBeLessThanOrEqual(104);
  });

  it("outlines a georeferenced image at half strength while its row is pointed at, whole once chosen", async () => {
    const one = { ...georeferenceOnService(), label: { en: ["Township map"] } };
    render(<CloverMap georeferences={[one]} />);
    const row = await screen.findByRole(
      "option",
      { name: "Township map" },
      { timeout: 4000 },
    );
    const [map] = maps;
    const outline = () =>
      map.sources["geomap-overlay-outline"]?.setData.mock.calls.at(-1)?.[0] ??
      map.sources["geomap-overlay-outline"]?.data;
    fireEvent.mouseEnter(row);
    await waitFor(() =>
      expect(outline().features).toMatchObject([
        { properties: { hover: true } },
      ]),
    );
    fireEvent.mouseLeave(row);
    await waitFor(() => expect(outline().features).toEqual([]));
    fireEvent.click(row);
    await waitFor(() =>
      expect(outline().features).toMatchObject([
        { properties: { hover: false } },
      ]),
    );
  });

  it("lights a georeferenced image's row while the pointer is over it on the map", async () => {
    const one = { ...georeferenceOnService(), label: { en: ["Township map"] } };
    render(<CloverMap georeferences={[one]} />);
    const row = await screen.findByRole(
      "option",
      { name: "Township map" },
      { timeout: 4000 },
    );
    await pictured(row);
    const [map] = maps;
    const [[west, south], [east, north]] = boundsOf(
      [],
      [readGeoreference(one)!],
    )!;
    const point = (lng: number, lat: number) =>
      act(() =>
        map.fire("mousemove", { point: { x: 0, y: 0 }, lngLat: { lng, lat } }),
      );
    map.under = [];
    point((west + east) / 2, (south + north) / 2);
    expect(row).toHaveAttribute("data-highlighted", "true");
    point(east + 1, north + 1);
    expect(row).not.toHaveAttribute("data-highlighted");
  });

  it("lists nothing with items={false}, and is then described by no count", async () => {
    render(
      <CloverMap
        navPlace={{ type: "Point", coordinates: [0, 0] }}
        items={false}
      />,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    await waitFor(() => expect(placeData(maps[0])?.features).toHaveLength(1));
    expect(screen.queryByRole("listbox")).toBeNull();
    // Its text is the page's own list, then: the map points to no count of its own.
    expect(maps[0].canvas).not.toHaveAttribute("aria-describedby");
  });

  it("lays out its list as Items does: list by default, or another of its layouts", async () => {
    const place = { type: "Point", coordinates: [0, 0] };
    const { rerender } = render(<CloverMap navPlace={place} />);
    const list = await screen.findByRole("listbox", { name: "On the map" });
    expect(list.closest(".clover-items")).toHaveAttribute(
      "data-layout",
      "list",
    );
    rerender(<CloverMap navPlace={place} items="grid" />);
    await waitFor(() =>
      expect(
        screen
          .getByRole("listbox", { name: "On the map" })
          .closest(".clover-items"),
      ).toHaveAttribute("data-layout", "grid"),
    );
  });

  it("lays every Canvas's georeferenced images inside a Root with overlays=\"all\", the view's otherwise", async () => {
    const drawn = () =>
      Object.values(maps[0].sources).filter(
        (source: any) => source.type === "canvas",
      ).length;
    const { unmount: gone } = render(
      <Clover.Root iiifContent={twoSheets()}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(drawn()).toBe(1), { timeout: 4000 });
    gone();
    maps.length = 0;
    render(
      <Clover.Root iiifContent={twoSheets()}>
        <CloverMap overlays="all" />
      </Clover.Root>,
    );
    await waitFor(() => expect(drawn()).toBe(2), { timeout: 4000 });
  });

  it("links to Items of georeferences beside it, through the Root: pointing lights both, choosing goes to its Canvas", async () => {
    let root: any;
    const Spy = () => {
      root = Clover.useClover("test");
      return null;
    };
    render(
      <Clover.Root iiifContent={twoSheets()}>
        <Spy />
        <CloverMap overlays="all" items={false} />
        <Clover.Items of="georeferences" layout="list" />
      </Clover.Root>,
    );
    const [first, second] = await waitFor(
      () => {
        const options = screen.getAllByRole("option");
        expect(options).toHaveLength(2);
        return options;
      },
      { timeout: 4000 },
    );
    expect(first).toHaveAccessibleName("First sheet");
    // The sheet on the Canvas in view is the one selected; the map lists none of its own.
    expect(first).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("listbox", { name: "On the map" })).toBeNull();
    const [map] = maps;
    const outline = () =>
      map.sources["geomap-overlay-outline"]?.setData.mock.calls.at(-1)?.[0] ??
      map.sources["geomap-overlay-outline"]?.data;
    await waitFor(
      () =>
        expect(
          Object.values(map.sources).filter(
            (source: any) => source.type === "canvas",
          ),
        ).toHaveLength(2),
      { timeout: 4000 },
    );

    // Pointing at an item: the Root hears of it, and the map outlines it at half strength.
    fireEvent.mouseEnter(second);
    expect(root.clover.highlight.get()).toBe(SECOND_SHEET);
    await waitFor(() =>
      expect(outline().features).toContainEqual(
        expect.objectContaining({ properties: { hover: true } }),
      ),
    );
    fireEvent.mouseLeave(second);
    expect(root.clover.highlight.get()).toBeNull();

    // Pointing at a sheet on the map: its item lights.
    const [[west, south], [east, north]] = boundsOf(
      [],
      georeferencesOf(twoSheets()).slice(0, 1),
    )!;
    map.under = [];
    act(() =>
      map.fire("mousemove", {
        point: { x: 0, y: 0 },
        lngLat: { lng: (west + east) / 2, lat: (south + north) / 2 },
      }),
    );
    await waitFor(() =>
      expect(screen.getAllByRole("option")[0]).toHaveAttribute(
        "data-highlighted",
        "true",
      ),
    );
    act(() => map.fire("mouseout", {}));

    // Choosing one goes to its Canvas, which outlines it whole.
    fireEvent.click(second);
    await waitFor(() =>
      expect(root.clover.store.get().canvasId).toBe(`${DC_CANVAS_ID}/2`),
    );
    await waitFor(() =>
      expect(screen.getAllByRole("option")[1]).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
  });

  it("zooms to a sheet chosen in Items beside it, or pressed on the map, and opens its Canvas", async () => {
    let root: any;
    const Spy = () => {
      root = Clover.useClover("test");
      return null;
    };
    render(
      <Clover.Root iiifContent={twoSheets()}>
        <Spy />
        <CloverMap overlays="all" items={false} />
        <Clover.Items of="georeferences" layout="list" />
      </Clover.Root>,
    );
    const [, second] = await waitFor(
      () => {
        const options = screen.getAllByRole("option");
        expect(options).toHaveLength(2);
        return options;
      },
      { timeout: 4000 },
    );
    const [map] = maps;
    await waitFor(
      () =>
        expect(
          Object.values(map.sources).filter(
            (source: any) => source.type === "canvas",
          ),
        ).toHaveLength(2),
      { timeout: 4000 },
    );
    const [firstSheet, secondSheet] = georeferencesOf(twoSheets()).map(
      (sheet) => boundsOf([], [sheet])!,
    );
    // The box the map last framed, as near as rounding allows.
    const framedOn = (bounds: number[][]) =>
      bounds.every((corner, i) =>
        corner.every(
          (value, j) =>
            Math.abs(map.fitBounds.mock.calls.at(-1)?.[0]?.[i]?.[j] - value) <
            1e-9,
        ),
      );
    // It opens on every sheet, not the one in view.
    expect(framedOn(secondSheet)).toBe(false);

    // Chosen in Items: the view goes to its Canvas, and the map follows it there.
    fireEvent.click(second);
    await waitFor(() =>
      expect(root.clover.store.get().canvasId).toBe(`${DC_CANVAS_ID}/2`),
    );
    await waitFor(() => expect(framedOn(secondSheet)).toBe(true));

    // Pressed on the map: chosen as its row would be, framed, and its Canvas opened.
    const [[west, south], [east, north]] = firstSheet;
    map.under = [];
    act(() =>
      map.fire("click", {
        point: { x: 0, y: 0 },
        lngLat: { lng: (west + east) / 2, lat: (south + north) / 2 },
      }),
    );
    await waitFor(() =>
      expect(root.clover.store.get().canvasId).toBe(DC_CANVAS_ID),
    );
    expect(framedOn(firstSheet)).toBe(true);
    await waitFor(() =>
      expect(screen.getAllByRole("option")[0]).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );

    // The view moved on elsewhere: the sheet pressed on the map gives way to the view's,
    // the one sheet outlined whole.
    fireEvent.click(screen.getAllByRole("option")[1]);
    await waitFor(() =>
      expect(root.clover.store.get().canvasId).toBe(`${DC_CANVAS_ID}/2`),
    );
    const whole = () =>
      (
        map.sources["geomap-overlay-outline"]?.setData.mock.calls.at(-1)?.[0] ??
        map.sources["geomap-overlay-outline"]?.data
      ).features.filter((feature: any) => !feature.properties.hover);
    await waitFor(() => expect(whole()).toHaveLength(1));
    await waitFor(() => expect(framedOn(secondSheet)).toBe(true));
  });

  // Mat, 2026-11-16: offered by default where there are images to outline, on a map that
  // can be moved (the expanded map, never the small box), unless turned off.
  it("offers its outline options behind a gear where it lays georeferenced images and can be moved: Outlines draws every sheet's edge, Selection outline puts the accent's away", async () => {
    const gearless = async (map: React.ReactElement, count: number) => {
      const { unmount } = render(map);
      await waitFor(
        () => expect(screen.getAllByRole("option")).toHaveLength(count),
        { timeout: 4000 },
      );
      await waitFor(() => expect(maps.at(-1)?.fitBounds).toHaveBeenCalled());
      expect(
        screen.queryByRole("button", { name: "Expand map options" }),
      ).toBeNull();
      unmount();
      maps.length = 0;
    };
    // Turned off; on a map that cannot be moved; and with places alone, no edge to draw.
    await gearless(
      <Clover.Root iiifContent={twoSheets()}>
        <CloverMap overlays="all" outlines={false} />
      </Clover.Root>,
      2,
    );
    await gearless(
      <Clover.Root iiifContent={twoSheets()}>
        <CloverMap overlays="all" navigable={false} />
      </Clover.Root>,
      2,
    );
    await gearless(<CloverMap iiifContent={canvasesJson} />, 2);

    render(
      <Clover.Root iiifContent={twoSheets()}>
        <CloverMap overlays="all" />
      </Clover.Root>,
    );
    const gear = await screen.findByRole(
      "button",
      { name: "Expand map options" },
      { timeout: 4000 },
    );
    const [map] = maps;
    const edges = () =>
      map.sources["geomap-overlay-outlines"]?.setData.mock.calls.at(-1)?.[0] ??
      map.sources["geomap-overlay-outlines"]?.data;
    // Closed, its tray is out of sight and reach.
    expect(gear).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Outlines" })).toBeNull();

    // Open: the tray, named, holds Outlines; the gear is its close.
    fireEvent.click(gear);
    expect(gear).toHaveAttribute("aria-expanded", "true");
    expect(gear).toHaveAccessibleName("Collapse map options");
    const tray = screen.getByRole("group", { name: "Map options" });
    expect(gear).toHaveAttribute("aria-controls", tray.id);
    const toggle = within(tray).getByRole("button", { name: "Outlines" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(edges()).toBeUndefined();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(edges().features).toHaveLength(2));
    // Over the images, under the outline of those chosen.
    const order = map.layers.map((layer) => layer.id);
    expect(order.indexOf("geomap-overlay-outlines")).toBeLessThan(
      order.indexOf("geomap-overlay-outline"),
    );

    // Selection outline, on to start: pressed, the accent's ring round the one chosen goes.
    const selection = within(tray).getByRole("button", {
      name: "Selection outline",
    });
    expect(selection).toHaveAttribute("aria-pressed", "true");
    const whole = () =>
      (
        map.sources["geomap-overlay-outline"]?.setData.mock.calls.at(-1)?.[0] ??
        map.sources["geomap-overlay-outline"]?.data
      ).features.filter((feature: any) => !feature.properties.hover);
    await waitFor(() => expect(whole()).toHaveLength(1));
    fireEvent.click(selection);
    expect(selection).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => expect(whole()).toHaveLength(0));
    fireEvent.click(selection);
    await waitFor(() => expect(whole()).toHaveLength(1));

    // Escape in the tray: the first puts the focused option's Tip away, the next closes
    // the tray, focus to the gear; the outlines stay (one Escape closes one thing).
    toggle.focus();
    fireEvent.keyDown(toggle, { key: "Escape" });
    expect(gear).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(toggle, { key: "Escape" });
    expect(gear).toHaveAttribute("aria-expanded", "false");
    expect(gear).toHaveFocus();
    expect(edges().features).toHaveLength(2);

    // Pressed again, they are put away.
    fireEvent.click(gear);
    fireEvent.click(screen.getByRole("button", { name: "Outlines" }));
    await waitFor(() => expect(edges().features).toHaveLength(0));
  });

  it("lays every sheet where georeference annotations are the content, the one in view outlined", async () => {
    let root: any;
    const Spy = () => {
      root = Clover.useClover("test");
      return null;
    };
    const { unmount: gone } = render(
      <Clover.Root iiifContent={sanbornPage}>
        <Spy />
        <CloverMap items={false} />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps[0]?.fitBounds).toHaveBeenCalled(), {
      timeout: 4000,
    });
    const sheets = georeferencesOf(root.clover.store.get().manifest);
    expect(sheets).toHaveLength(sanbornPage.items.length);
    const framed = () => maps.at(-1)!.fitBounds.mock.calls[0][0];
    // Framed on them all, not the view's one.
    expect(framed()).toEqual(boundsOf([], sheets));
    const outline = () =>
      maps
        .at(-1)!
        .sources["geomap-overlay-outline"]?.setData.mock.calls.at(-1)?.[0] ??
      maps.at(-1)!.sources["geomap-overlay-outline"]?.data;
    await waitFor(() => expect(outline().features).toHaveLength(1));
    gone();

    // Asked for the view's, the view's.
    render(
      <Clover.Root iiifContent={sanbornPage}>
        <CloverMap items={false} overlays="view" />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps.at(-1)!.fitBounds).toHaveBeenCalled(), {
      timeout: 4000,
    });
    expect(framed()).toEqual(boundsOf([], sheets.slice(0, 1)));
  });

  it("links to Allmaps Viewer where asked, and only by an address Allmaps can open", async () => {
    const link = () => screen.queryByRole("link", { name: "View in Allmaps" });
    // Georeference annotations as the content: not offered unless asked for.
    const { unmount: plain } = render(
      <Clover.Root iiifContent={sanbornPage}>
        <CloverMap items={false} />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps[0]?.fitBounds).toHaveBeenCalled(), {
      timeout: 4000,
    });
    expect(link()).toBeNull();
    plain();

    // Asked for: the page's own address, in a new tab, on a control of the map's.
    const { unmount: asked } = render(
      <Clover.Root iiifContent={sanbornPage}>
        <CloverMap items={false} allmaps />
      </Clover.Root>,
    );
    await waitFor(() => expect(link()).not.toBeNull(), { timeout: 4000 });
    expect(link()).toHaveAttribute(
      "href",
      `https://viewer.allmaps.org/?url=${encodeURIComponent(sanbornPage.id)}`,
    );
    expect(link()).toHaveAttribute("target", "_blank");
    expect(link()).toHaveAttribute("rel", "noopener noreferrer");
    expect(link()!.closest(".maplibregl-ctrl-group")).not.toBeNull();
    // Its mark is Allmaps', drawn, and no part of its name.
    expect(link()!.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    asked();

    // An annotation handed in: its `id` is no address to count on, so no link…
    const one = georeferenceOnService();
    const { unmount: given } = render(
      <CloverMap georeferences={[one]} allmaps />,
    );
    await waitFor(() => expect(maps.at(-1)!.fitBounds).toHaveBeenCalled());
    expect(link()).toBeNull();
    given();

    // …unless Allmaps hosts it.
    const hosted = "https://annotations.allmaps.org/maps/135dfd2d58dc26ec";
    render(<CloverMap georeferences={[{ ...one, id: hosted }]} allmaps />);
    await waitFor(() => expect(link()).not.toBeNull());
    expect(link()).toHaveAttribute(
      "href",
      `https://viewer.allmaps.org/?url=${encodeURIComponent(hosted)}`,
    );
  });

  it("warps a georeferenced image onto the map by its control points", async () => {
    render(<CloverMap georeferences={[georeferenceOnService()]} />);
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    // The overlay's warp loads on demand: past a second on CI and under the whole suite.
    await waitFor(
      () =>
        expect(
          Object.values(map.sources).find((source) => source.type === "canvas"),
        ).toBeTruthy(),
      { timeout: 4000 },
    );
    const overlay = Object.values(map.sources).find(
      (source) => source.type === "canvas",
    );
    expect(overlay.coordinates).toHaveLength(4);
    for (const [lng, lat] of overlay.coordinates) {
      expect(lng).toBeGreaterThan(-88);
      expect(lng).toBeLessThan(-87.5);
      expect(lat).toBeGreaterThan(41.9);
      expect(lat).toBeLessThan(42.2);
    }
    // Drawn as a raster layer, under the places.
    const raster = map.layers.findIndex((l) => l.type === "raster");
    expect(raster).toBeGreaterThanOrEqual(0);
    expect(map.fitBounds).toHaveBeenCalled();
  });

  it("lays an image once where the page writes its request in place, though it renders again as that loads", async () => {
    const answer = vi.mocked(fetch).getMockImplementation()!;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    vi.mocked(fetch).mockImplementation(async (...asked) => {
      await held;
      return answer(...asked);
    });
    const one = [georeferenceOnService()];
    const shown = (at: number) => (
      <CloverMap
        georeferences={one}
        request={{ headers: { "X-Token": "one" } }}
        data-render={at}
      />
    );
    const { rerender } = render(shown(0));
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    rerender(shown(1));
    release();
    await waitFor(
      () =>
        expect(
          Object.values(maps[0].sources).filter(
            ({ type }) => type === "canvas",
          ),
        ).toHaveLength(1),
      { timeout: 4000 },
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("overlays the view's georeferenced Canvas inside a Root", async () => {
    render(
      <Clover.Root iiifContent={evanston()}>
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    await waitFor(() =>
      expect(
        Object.values(maps[0].sources).some((s) => s.type === "canvas"),
      ).toBe(true),
    );
  });

  it("says so when MapLibre cannot start (no WebGL), and still lists its places", async () => {
    failNext = true;
    render(<CloverMap navPlace={{ type: "Point", coordinates: [0, 0] }} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The map could not be shown.",
    );
    expect(
      await screen.findByRole("option", { name: "Place 1" }),
    ).toBeInTheDocument();
  });

  it("names its controls in Clover's words, and says so, where its basemap's style never loads", async () => {
    holdNext = true;
    const printed = vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(
      <CloverMap navPlace={{ type: "Point", coordinates: [0, 0] }} />,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    // Clover's names and popovers before the style is in, never MapLibre's tooltips.
    const credits = container.querySelector(".maplibregl-ctrl-attrib-button")!;
    await waitFor(() => expect(credits).not.toHaveAttribute("title"));
    expect(credits).toHaveAttribute("aria-label", "Map credits");
    // As MapLibre fails a style it cannot read: an error with its address, and no load.
    act(() =>
      maps[0].fire("error", {
        error: Object.assign(new Error("Not Found"), {
          status: 404,
          url: maps[0].options.style,
        }),
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The map could not be shown.",
    );
    // Printed, as MapLibre prints an error nothing listens for.
    expect(printed).toHaveBeenCalledTimes(1);
  });

  it("keeps the map where a tile or a sprite fails before its style loads", async () => {
    holdNext = true;
    const printed = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<CloverMap navPlace={{ type: "Point", coordinates: [0, 0] }} />);
    await waitFor(() => expect(maps).toHaveLength(1));
    const failure = (url: string) =>
      Object.assign(new Error("Not Found"), { status: 404, url });
    act(() => {
      maps[0].fire("error", {
        sourceId: "openmaptiles",
        error: failure(maps[0].options.style),
      });
      maps[0].fire("error", {
        error: failure("https://tiles.openfreemap.org/sprites/liberty.json"),
      });
      maps[0].fire("load", {});
    });
    expect(
      await screen.findByRole("option", { name: "Place 1" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(printed).toHaveBeenCalledTimes(2);
  });

  // Mat, 2026-11-13: a place asked for from Annotations is framed in the Body's map, and
  // marked, its row naming it: no popup and picture over what is framed.
  it("frames a place asked for beside it and marks it picked, naming it in no popup", async () => {
    const features = navPlaceOf(
      {
        id: "https://example.org/places",
        type: "Manifest",
        items: [],
        navPlace: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { label: { en: ["Evanston"] } },
              geometry: { type: "Point", coordinates: [-87.69, 42.04] },
            },
            {
              type: "Feature",
              properties: { label: { en: ["Chicago"] } },
              geometry: { type: "Point", coordinates: [-87.63, 41.88] },
            },
          ],
        },
      } as never,
      null,
    );
    const view = (focus?: { key: string; n: number }) => (
      <MapView
        features={features}
        overlays={[]}
        forwardedRef={null}
        items={false}
        focus={focus}
      />
    );
    const { rerender } = render(view());
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    await waitFor(() => expect(map.fitBounds).toHaveBeenCalled());
    rerender(view({ key: "place-1", n: 1 }));
    await waitFor(() =>
      expect(map.setFeatureState).toHaveBeenLastCalledWith(
        { source: "geomap-navplace", id: 1 },
        { picked: true },
      ),
    );
    // Asked once its first view is drawn, it glides there (`animationDuration`).
    expect(map.easeTo).toHaveBeenLastCalledWith({
      center: [-87.63, 41.88],
      zoom: 8,
      duration: 600,
    });
    expect(popups.filter((popup) => !popup.removed)).toHaveLength(0);
  });

  // Mat, 2026-11-13: Expand map and Collapse map keep what the map showed, never every sheet.
  it("fits what it showed to its new size as it is asked to frame again", async () => {
    // jsdom has no ResizeObserver: one that reports when told, of the map, not its credits.
    const reports: Array<() => void> = [];
    const Observer = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(private report: () => void) {}
      observe(box: Element) {
        if (!box.matches(".maplibregl-ctrl-attrib-inner"))
          reports.push(this.report);
      }
      unobserve() {}
      disconnect() {}
    } as never;
    try {
      const features = navPlaceOf(
        {
          id: "https://example.org/place",
          type: "Manifest",
          items: [],
          navPlace: {
            type: "Feature",
            properties: { label: { en: ["Evanston"] } },
            geometry: { type: "Point", coordinates: [-87.69, 42.04] },
          },
        } as never,
        null,
      );
      const view = (reframe: boolean) => (
        <MapView
          features={features}
          overlays={[]}
          forwardedRef={null}
          items={false}
          reframe={reframe}
        />
      );
      const { rerender } = render(view(false));
      await waitFor(() => expect(maps).toHaveLength(1));
      const [map] = maps;
      await waitFor(() => expect(map.jumpTo).toHaveBeenCalled());
      await waitFor(() => expect(reports).toHaveLength(1));
      const shown = [
        [-87.7, 42.03],
        [-87.68, 42.05],
      ];
      Object.assign(map, { getBounds: () => shown });
      rerender(view(true));
      act(() => reports.forEach((report) => report()));
      expect(map.fitBounds).toHaveBeenLastCalledWith(shown, {
        padding: 0,
        duration: 0,
      });
    } finally {
      globalThis.ResizeObserver = Observer;
    }
  });

  /*
   * Mat, 2026-11-26: "whichever annotation is clicked should appear active. the other
   * relative canvas annotations should be inactive but in view": the view's image is
   * outlined at rest, and an annotation's place picked is marked alone.
   */
  it("marks the place picked alone, the view's image at rest beside it", async () => {
    const manifest = JSON.parse(JSON.stringify(evanston())) as any;
    const [canvas] = manifest.items;
    const PLACE = "https://example.org/evanston/notes/lake";
    canvas.annotations.push({
      id: "https://example.org/evanston/notes",
      type: "AnnotationPage",
      items: [
        {
          id: PLACE,
          type: "Annotation",
          motivation: "tagging",
          body: {
            type: "Feature",
            properties: { label: { en: ["Lake Michigan"] } },
            geometry: { type: "Point", coordinates: [-87.66, 42.05] },
          },
          target: `${canvas.id}#xywh=10,20,30,40`,
        },
      ],
    });
    let root: any;
    const Spy = () => {
      root = Clover.useClover("test");
      return null;
    };
    render(
      <Clover.Root iiifContent={manifest}>
        <Spy />
        <CloverMap />
      </Clover.Root>,
    );
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    const outline = () =>
      map.sources["geomap-overlay-outline"]?.setData.mock.calls.at(-1)?.[0] ??
      map.sources["geomap-overlay-outline"]?.data;
    // At rest, the view's image outlined.
    await waitFor(() => expect(outline()?.features).toHaveLength(1), {
      timeout: 4000,
    });
    const place = await waitFor(() => {
      const index = placeData(map)?.features.findIndex(
        (feature: any) => feature.properties.annotationId === PLACE,
      );
      expect(index).toBeGreaterThanOrEqual(0);
      return index;
    });
    const state = () =>
      map.setFeatureState.mock.calls
        .filter(([target]: any[]) => target.id === place)
        .at(-1)?.[1];
    // Picked: its place alone marked, the image at rest.
    act(() => root.clover.selectAnnotation(PLACE));
    await waitFor(() =>
      expect(state()).toMatchObject({ chosen: true, current: false }),
    );
    await waitFor(() => expect(outline().features).toEqual([]));
    // Let go: the view's image outlined again.
    act(() => root.clover.selectAnnotation(null));
    await waitFor(() => expect(outline().features).toHaveLength(1));
    expect(state()).toMatchObject({ chosen: false });
  });

  /*
   * Mat, 2026-11-16: "for georeferenced images. show the full image. draw the line. but
   * then partially obscure the part outside the line, make it semi transparent."
   */
  it("lays a georeferenced image whole, what lies outside its mask faded", async () => {
    const manifest = JSON.parse(JSON.stringify(evanston())) as any;
    const [canvas] = manifest.items;
    const [annotation] = canvas.annotations[0].items;
    // The map, a sheet's part: within its edges, its margins outside.
    const [w, h] = [canvas.width, canvas.height];
    annotation.target.selector.value = `<svg width="${w}" height="${h}"><polygon points="${w / 10},${h / 10} ${w * 0.9},${h / 10} ${w * 0.9},${h * 0.9} ${w / 10},${h * 0.9}" /></svg>`;
    const steps: string[] = [];
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => ({
      set globalAlpha(value: number) {
        steps.push(`alpha ${value}`);
      },
      beginPath: () => steps.push("mask"),
      moveTo() {},
      lineTo() {},
      closePath() {},
      clip: () => steps.push("clip"),
      drawImage: () => steps.push("draw"),
      setTransform() {},
      clearRect() {},
    })) as never;
    try {
      render(
        <Clover.Root iiifContent={manifest}>
          <CloverMap />
        </Clover.Root>,
      );
      await waitFor(() => expect(steps).toContain("clip"), { timeout: 4000 });
      // All of it faded, then the map inside its mask over it, whole.
      const from = steps.indexOf("alpha 0.382");
      expect(steps.slice(from, from + 6)).toEqual([
        "alpha 0.382",
        "draw",
        "alpha 1",
        "mask",
        "clip",
        "draw",
      ]);
    } finally {
      HTMLCanvasElement.prototype.getContext = original;
    }
  });

  // Two maps on one sheet (Sanborn's Sheet 28): each laid where it is by its own overlay.
  it("leaves another map on the same image out of an overlay's faded part", async () => {
    const manifest = JSON.parse(JSON.stringify(evanston())) as any;
    const [canvas] = manifest.items;
    const [w, h] = [canvas.width, canvas.height];
    const polygon = (top: number, bottom: number) =>
      `<svg width="${w}" height="${h}"><polygon points="0,${top} ${w},${top} ${w},${bottom} 0,${bottom}" /></svg>`;
    const [first] = canvas.annotations[0].items;
    first.target.selector.value = polygon(0, h / 2);
    const second = JSON.parse(JSON.stringify(first));
    second.id = `${first.id}/2`;
    second.target.selector.value = polygon(h / 2, h);
    canvas.annotations[0].items.push(second);
    const steps: string[] = [];
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => ({
      set globalAlpha(value: number) {
        steps.push(`alpha ${value}`);
      },
      set globalCompositeOperation(value: string) {
        steps.push(value);
      },
      beginPath: () => steps.push("mask"),
      moveTo() {},
      lineTo() {},
      closePath() {},
      fill: () => steps.push("fill"),
      clip: () => steps.push("clip"),
      drawImage: () => steps.push("draw"),
      setTransform() {},
      clearRect() {},
    })) as never;
    try {
      render(
        <Clover.Root iiifContent={manifest}>
          <CloverMap />
        </Clover.Root>,
      );
      await waitFor(
        () => expect(steps.filter((step) => step === "clip")).toHaveLength(2),
        { timeout: 4000 },
      );
      // Each: faded, the other map cut out of that where it lies and where it is printed
      // (one fit, so the same place twice), then its own map, whole.
      const from = steps.indexOf("alpha 0.382");
      expect(steps.slice(from, from + 12)).toEqual([
        "alpha 0.382",
        "draw",
        "alpha 1",
        "destination-out",
        "mask",
        "fill",
        "mask",
        "fill",
        "source-over",
        "mask",
        "clip",
        "draw",
      ]);
    } finally {
      HTMLCanvasElement.prototype.getContext = original;
    }
  });

  // Mat, 2026-11-16: "if the semi transparent part intersects another georeference point,
  // just mask it entirely."
  it("leaves where another map lies out of an overlay's faded part", async () => {
    // Two sheets side by side, the second's map lying on the first's margin.
    const sheet = (id: string, west: number): Georeference => ({
      id,
      canvasId: `https://example.org/${id}`,
      points: [
        { resource: [0, 0], geo: [west, 42.06] },
        { resource: [1000, 0], geo: [west + 0.01, 42.06] },
      ],
      transformation: "helmert",
      width: 1000,
      height: 1000,
      mask: [
        [100, 100],
        [900, 100],
        [900, 900],
        [100, 900],
      ],
      image: { id: `https://example.org/${id}.jpg` },
    });
    const [first, second] = [sheet("first", -87.7), sheet("second", -87.692)];
    const paths: Array<{ as: string; points: number[][] }> = [];
    let path: number[][] = [];
    let operation = "source-over";
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => ({
      set globalAlpha(_: number) {},
      set globalCompositeOperation(value: string) {
        operation = value;
      },
      beginPath: () => (path = []),
      moveTo: (x: number, y: number) => path.push([x, y]),
      lineTo: (x: number, y: number) => path.push([x, y]),
      closePath() {},
      fill: () => paths.push({ as: operation, points: path }),
      clip: () => paths.push({ as: "clip", points: path }),
      drawImage() {},
    })) as never;
    try {
      await drawOverlay(first, [first, second], undefined, 2048, "anonymous");
      // In the canvas's pixels (its image 1528 × 2048, the sheet 1000 × 1000), to a tenth.
      const tenths = ({ as, points }: (typeof paths)[number]) => ({
        as,
        points: points.map((point) =>
          point.map((v) => Math.round(v * 10) / 10),
        ),
      });
      expect(paths.map(tenths)).toEqual([
        // Where the second map lies, from the first's mask's edge on: out of the fade.
        {
          as: "destination-out",
          points: [
            [1375.2, 204.8],
            [2597.6, 204.8],
            [2597.6, 1843.2],
            [1375.2, 1843.2],
          ],
        },
        // Its own map, whole.
        {
          as: "clip",
          points: [
            [152.8, 204.8],
            [1375.2, 204.8],
            [1375.2, 1843.2],
            [152.8, 1843.2],
          ],
        },
      ]);
    } finally {
      HTMLCanvasElement.prototype.getContext = original;
    }
  });

  it("draws a popup as Clover's popover, over MapLibre's unlayered white", () => {
    // Layered (`dist`), only `!important` beats MapLibre's own `background: #fff`.
    const css = readFileSync(resolve(__dirname, "Map.css"), "utf8");
    expect(css).toMatch(
      /\.clover-geomap-popup \.maplibregl-popup-content \{[^}]*background-color: var\(--clover-color-primary, #1a1d1e\) !important;[^}]*color: var\(--clover-color-secondary, #fff\);/,
    );
    // No arrow, as a hotspot's popover has none.
    expect(css).toMatch(
      /\.clover-geomap-popup \.maplibregl-popup-tip \{[^}]*display: none !important;/,
    );
    // The page's type, over MapLibre's own on the map.
    expect(css).toMatch(
      /\.clover-geomap \.maplibregl-map \{[^}]*font: inherit !important;/,
    );
  });
});

describe("the Map tab", () => {
  it("is offered only where `sections` names it: by default About names the places, and Annotations lists the georeferences", async () => {
    const { unmount } = render(
      <Clover.Root
        iiifContent={{
          ...canvasesJson,
          // The same Canvases, their navPlace taken away.
          items: canvasesJson.items.map((canvas) => ({
            ...canvas,
            navPlace: undefined,
          })),
        }}
      >
        <Clover.Panel />
      </Clover.Root>,
    );
    await screen.findByRole("tab", { name: "About" });
    expect(screen.queryByRole("tab", { name: "Map" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Annotations" })).toBeNull();
    unmount();

    // Places, and no Map asked for: About names the view's, as it gives the date (Mat,
    // 2026-11-13), each shown on the map over the Body as it is pressed; no map in the
    // panel, and no Annotations, which lists georeferences and annotations alone.
    const { unmount: gone } = render(
      <Clover.Root iiifContent={canvasesJson}>
        <Clover.Panel />
      </Clover.Root>,
    );
    await screen.findByRole("tab", { name: "About" });
    expect(screen.queryByRole("tab", { name: "Map" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Annotations" })).toBeNull();
    // A label and its value, as the metadata's are, after the summary and before the
    // metadata (Mat, 2026-11-13: "put this after the summary. before metadata"): no
    // heading claims the metadata after it.
    const term = await screen.findByText("Place", { selector: "dt" });
    expect(screen.queryByRole("heading", { name: "Place" })).toBeNull();
    const place = await within(term.parentElement!).findByRole("button", {
      name: "Find on the map: Current Location of the Laocoön Bronze",
    });
    expect(place).not.toHaveAttribute("aria-current");
    // Its coordinates under it, latitude then longitude, read left to right.
    const at = place.nextElementSibling!;
    expect(at).toHaveClass("clover-about-place-at");
    expect(at.querySelector('bdi[dir="ltr"]')).toHaveTextContent(
      "34.0776, -118.4746",
    );
    fireEvent.click(place);
    expect(place).toHaveAttribute("aria-current", "true");
    expect(maps).toHaveLength(0);
    gone();

    // Georeferences: in Annotations, each under its Canvas as every annotation is (Mat,
    // 2026-11-16: "handled by Page"), its page unnamed, so under no title, and no list apart
    // (2026-11-13: "remove these type of titles").
    const { unmount: away } = render(
      <Clover.Root iiifContent={twoSheets()}>
        <Clover.Panel />
      </Clover.Root>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Annotations" }));
    const first = await screen.findByRole("group", { name: "First sheet" });
    // Each a radio of the list's group, saying that it opens the map.
    expect(
      within(first).getByRole("radio", { name: "First sheet" }),
    ).toHaveAccessibleDescription("Find on the map");
    expect(
      within(screen.getByRole("group", { name: "Second sheet" })).getByRole(
        "radio",
        { name: "Second sheet" },
      ),
    ).toHaveAccessibleDescription("Find on the map");
    expect(screen.queryByRole("list", { name: "On the map" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "On the map" })).toBeNull();
    // Nothing of theirs on the Canvas to hide.
    expect(screen.queryByRole("checkbox")).toBeNull();
    away();

    // Asked for: the Map's own tab, its places listed under its map, and none in Annotations.
    render(
      <Clover.Root iiifContent={canvasesJson}>
        <Clover.Panel sections={["about", "map", "annotations"]} />
      </Clover.Root>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Map" }));
    expect(
      await screen.findByRole("option", {
        name: "Current Location of Painting",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Annotations" })).toBeNull();
  });

  it("is no second region named Map inside the accordion's Map section", async () => {
    render(
      <Clover.Root iiifContent={canvasesJson}>
        <Clover.Panel layout="accordion" sections={["about", "map"]} />
      </Clover.Root>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Map" }));
    await waitFor(() => expect(maps).toHaveLength(1));
    const [map] = maps;
    // A group, so the section is the one landmark named Map.
    expect(map.canvas).toHaveAttribute("role", "group");
    await waitFor(() =>
      expect(map.canvas).toHaveAccessibleDescription(
        "Places listed after the map: 2",
      ),
    );
    const section = screen.getByRole("region", { name: "Map" });
    expect(section).toHaveClass("clover-sections-panel");
    expect(within(section).queryByRole("region")).toBeNull();
    expect(within(section).getByRole("group", { name: "Map" })).toBe(
      map.canvas,
    );
  });
});

const SECOND_SHEET = "https://example.org/evanston/georef/2";

/**
 * The township map twice over, as two sheets: two Canvases, each with its own
 * georeference on the same image, named apart, the second laid a degree east.
 */
function twoSheets() {
  const manifest = JSON.parse(JSON.stringify(evanston())) as any;
  const [canvas] = manifest.items;
  canvas.label = { en: ["First sheet"] };
  const second = JSON.parse(JSON.stringify(canvas));
  second.id = `${DC_CANVAS_ID}/2`;
  second.label = { en: ["Second sheet"] };
  for (const page of second.annotations ?? [])
    for (const annotation of page.items ?? []) {
      annotation.id = SECOND_SHEET;
      delete annotation.label;
      // A degree east, so the two sheets lie apart.
      for (const body of [annotation.body].flat())
        for (const feature of body?.features ?? [])
          feature.geometry.coordinates[0] += 1;
    }
  for (const page of second.items ?? [])
    for (const annotation of page.items ?? []) {
      annotation.id = `${annotation.id}/2`;
      annotation.target = second.id;
    }
  manifest.items = [canvas, second];
  return manifest;
}

function georeferenceOnService() {
  return {
    ...DC_GEOREF_ANNOTATION_CANVAS,
    target: {
      ...DC_GEOREF_ANNOTATION_CANVAS.target,
      source: {
        id: DC_IMAGE_SERVICE_V3_ID,
        type: "ImageService3",
        profile: "level2",
        width: 7337,
        height: 9833,
      },
    },
  };
}

describe("Document's map", () => {
  // Mat, 2026-11-13: Document, as a Panel, offers no Map section unasked: a place pressed
  // in About shows the Root's map over the pages, framed on it, and its Canvas shows none.
  it("shows a place pressed in About on the map over the pages, and gives focus back", async () => {
    const { container } = render(
      <Document iiifContent={canvasesJson as never} defaultPanelOpen />,
    );
    await screen.findByRole("button", { name: "About" });
    expect(container.querySelector('button[data-section="map"]')).toBeNull();
    const find = await screen.findByRole(
      "button",
      { name: "Find on the map: Current Location of the Laocoön Bronze" },
      { timeout: 3000 },
    );
    find.focus();
    fireEvent.click(find);
    const over = await waitFor(() => {
      const element = container.querySelector<HTMLElement>(
        ".clover-template-document-map",
      );
      expect(element).not.toBeNull();
      return element!;
    });
    expect(over).toHaveAttribute("data-asked");
    // No Close of its own over the pages: the page's picture in a box, which trades the two
    // (Mat, 2026-11-13: "remove this. in the top right corner, show the image inset into a
    // box"), its Close after its Collapse map (2026-11-16: "include close button here").
    const page = over.querySelector<HTMLElement>(
      ".clover-template-document-map-page",
    )!;
    expect(within(over).getAllByRole("button", { name: "Close" })).toEqual([
      within(page).getByRole("button", { name: "Close" }),
    ]);
    const swap = within(over).getByRole("button", { name: "Collapse map" });
    // The Canvas opens no map of its own.
    expect(container.querySelector('[id^="place-asked-"]')).toBeNull();
    // Framed on the place, focus kept on what was pressed, now pressed.
    await waitFor(() => expect(maps.length).toBeGreaterThan(0));
    const map = maps.at(-1)!;
    const count = maps.length;
    await waitFor(() =>
      expect(map.jumpTo).toHaveBeenLastCalledWith(
        expect.objectContaining({
          center: [expect.closeTo(-118.4746, 3), expect.closeTo(34.0776, 3)],
        }),
      ),
    );
    expect(find).toHaveFocus();
    expect(find).toHaveAttribute("aria-current", "true");

    // Traded: the map in a box over the pages, the same map, focus on its Expand map.
    swap.focus();
    fireEvent.click(swap);
    await waitFor(() => expect(over).toHaveAttribute("data-inset"));
    const expand = within(over).getByRole("button", { name: "Expand map" });
    await waitFor(() => expect(expand).toHaveFocus());
    expect(maps).toHaveLength(count);
    // And back: the map over the pages again, focus on the page's box.
    fireEvent.click(expand);
    await waitFor(() => expect(over).not.toHaveAttribute("data-inset"));
    await waitFor(() =>
      expect(
        within(over).getByRole("button", { name: "Collapse map" }),
      ).toHaveFocus(),
    );

    // Closed from its box: put away, focus back on the place.
    fireEvent.click(within(over).getByRole("button", { name: "Collapse map" }));
    const close = await within(over).findByRole("button", { name: "Close" });
    close.focus();
    fireEvent.click(close);
    await waitFor(() =>
      expect(
        container.querySelector(".clover-template-document-map"),
      ).toBeNull(),
    );
    await waitFor(() => expect(find).toHaveFocus());
    expect(find).not.toHaveAttribute("aria-current");
  });

  // Mat, 2026-11-16: the outline options on the map over the pages, never in its box; and
  // the gear opens its tray without putting away the map that holds it.
  it("offers the outline options on the map over the pages, never in its box, and keeps the map as the gear opens", async () => {
    const { container } = render(
      <Document iiifContent={twoSheets() as never} defaultPanelOpen />,
    );
    const over = () =>
      container.querySelector<HTMLElement>(".clover-template-document-map");
    const gear = (name: string) => screen.queryByRole("button", { name });
    fireEvent.click(await screen.findByRole("button", { name: "Annotations" }));
    const find = await screen.findByRole(
      "radio",
      { name: "First sheet" },
      { timeout: 4000 },
    );
    fireEvent.click(find);
    await waitFor(() => expect(over()).not.toBeNull());
    expect(over()).not.toHaveAttribute("data-inset");
    const options = await screen.findByRole(
      "button",
      { name: "Expand map options" },
      { timeout: 4000 },
    );
    fireEvent.click(options);
    expect(gear("Collapse map options")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(
      screen.getByRole("group", { name: "Map options" }),
    ).toBeInTheDocument();
    // The map over the pages stays.
    expect(over()).not.toBeNull();
    expect(over()).not.toHaveAttribute("data-inset");
    // In its box over the pages, no gear.
    fireEvent.click(
      within(over()!).getByRole("button", { name: "Collapse map" }),
    );
    await waitFor(() => expect(over()).toHaveAttribute("data-inset"));
    await waitFor(() => expect(gear("Expand map options")).toBeNull());
    expect(gear("Collapse map options")).toBeNull();
  });

  // Mat, 2026-11-14: "add the map icon back if canvas has geo data (navplace/georeferencing
  // annotation) this should toggle the inset on/off".
  it("offers the full viewer a Map control where the page has a place, showing the map in its box and putting it away", async () => {
    const { container } = render(
      <Document iiifContent={canvasesJson as never} />,
    );
    const mapBox = () =>
      container.querySelector<HTMLElement>(".clover-template-document-map");
    await waitFor(() =>
      expect(
        container.querySelector(".clover-template-document-sheet"),
      ).not.toBeNull(),
    );
    // Among the pages, none (Mat, 2026-11-09: "remove this from over here").
    expect(screen.queryByRole("button", { name: "Map" })).toBeNull();
    fireEvent.click(
      container.querySelector(".clover-template-document-sheet")!,
    );
    const control = await screen.findByRole("button", { name: "Map" });
    expect(control).toHaveAttribute("aria-expanded", "false");
    // Shown: in its box over the pages, which the control names, focus kept on it.
    control.focus();
    fireEvent.click(control);
    const box = await waitFor(() => {
      expect(mapBox()).not.toBeNull();
      return mapBox()!;
    });
    expect(box).toHaveAttribute("data-inset");
    expect(control).toHaveAttribute("aria-expanded", "true");
    expect(control).toHaveAttribute("aria-controls", box.id);
    expect(
      within(box).getByRole("button", { name: "Expand map" }),
    ).toBeInTheDocument();
    expect(control).toHaveFocus();
    // Pressed again, put away.
    fireEvent.click(control);
    await waitFor(() => expect(mapBox()).toBeNull());
    expect(control).toHaveAttribute("aria-expanded", "false");
    expect(control).toHaveFocus();
    // Shown again and closed from its box: focus back on the control.
    fireEvent.click(control);
    const close = await waitFor(() =>
      within(mapBox()!).getByRole("button", { name: "Close" }),
    );
    close.focus();
    fireEvent.click(close);
    await waitFor(() => expect(mapBox()).toBeNull());
    await waitFor(() => expect(control).toHaveFocus());
  });
});
