import { afterEach, describe, expect, it } from "vitest";

import { boundsOf, type MapFeature, type Position } from "../../core/geo";
import { placesIn, roomFor } from "./room";

const feature = (type: string, coordinates: unknown) =>
  ({
    type: "Feature",
    geometry: { type, coordinates },
    properties: {},
  }) as unknown as MapFeature;

const points = (...at: Position[]) =>
  at.map((place) => feature("Point", place));

type Rect = [left: number, top: number, right: number, bottom: number];

const placed = (element: HTMLElement, [left, top, right, bottom]: Rect) => {
  element.getBoundingClientRect = () =>
    new DOMRect(left, top, right - left, bottom - top);
  return element;
};

/** A map 400 by 256, and the controls laid over it. */
function mapWith(...controls: Rect[]) {
  const box = document.body.appendChild(document.createElement("div"));
  const map = placed(document.createElement("div"), [0, 0, 400, 256]);
  Object.defineProperty(map, "clientWidth", {
    value: 400,
    configurable: true,
  });
  Object.defineProperty(map, "clientHeight", { value: 256 });
  const group = document.createElement("div");
  group.className = "maplibregl-ctrl-group";
  group.append(
    ...controls.map((rect) => placed(document.createElement("button"), rect)),
  );
  map.append(group);
  box.append(map);
  return map;
}

/** Two zoom buttons in the top right corner, and in the top left. */
const RIGHT: Rect[] = [
  [306, 16, 342, 52],
  [348, 16, 384, 52],
];
const LEFT: Rect[] = [
  [16, 16, 52, 52],
  [58, 16, 94, 52],
];

/** The corners of a box 4° across, some of them. */
const [NW, NE, SW, SE]: Position[] = [
  [0, 2],
  [4, 2],
  [0, 0],
  [4, 0],
];

const fit = (map: Element, features: MapFeature[], most = 12) =>
  roomFor(map, boundsOf(features)!, most, features, 32);

describe("roomFor", () => {
  afterEach(() => document.body.replaceChildren());

  it("is the same on every side where no place is under a control", () => {
    expect(fit(mapWith(), points(SW, NE))).toBe(32);
    expect(fit(mapWith(...RIGHT), points(NW, SE))).toBe(32);
    expect(fit(mapWith(...LEFT), points(SW, NE))).toBe(32);
  });

  it("is more only at the sides where a control is", () => {
    for (const [controls, places, far, near] of [
      [RIGHT, points(SW, NE), "left", "right"],
      [LEFT, points(SE, NW), "right", "left"],
    ] as const) {
      const room = fit(mapWith(...controls), places);
      if (typeof room === "number")
        throw new Error("a place is under a control");
      expect(room[far]).toBe(32);
      expect(room.bottom).toBe(32);
      expect(Math.max(room.top, room[near])).toBeGreaterThan(32);
    }
  });

  it("follows the controls' own boxes", () => {
    const top = (rect: Rect) => {
      const room = fit(mapWith(rect), points(SW, NE));
      return typeof room === "number" ? room : room.top;
    };
    // As wide as the map, so passed beneath: by more, where it is taller.
    expect(top([16, 16, 384, 60])).toBeGreaterThan(top([16, 16, 384, 40]));
  });

  it("clears a line through a corner none of its positions is in", () => {
    const line = [
      [3, 2],
      [4, 1.2],
    ];
    const bounds: [Position, Position] = [SW, NE];
    const map = mapWith([330, 0, 400, 70]);
    const ends = points(SW, line[0] as Position, line[1] as Position);
    expect(roomFor(map, bounds, 12, ends, 32)).toBe(32);
    expect(
      roomFor(map, bounds, 12, [...ends, feature("LineString", line)], 32),
    ).not.toBe(32);
  });

  it("minds each point of a MultiPoint, and no line between them", () => {
    const map = mapWith(...RIGHT);
    expect(fit(map, [feature("MultiPoint", [SW, NE])])).not.toBe(32);
    expect(fit(map, [feature("MultiPoint", [NW, SE])])).toBe(32);
  });

  it("leaves a lone point in the middle, but where a control is there", () => {
    expect(fit(mapWith(...RIGHT), points(NE), 8)).toBe(32);
    expect(fit(mapWith([180, 0, 400, 140]), points(NE), 8)).not.toBe(32);
  });

  it("is the usual where nothing clears them, or the map has no size", () => {
    expect(fit(mapWith([0, 0, 400, 256]), points(SW, NE))).toBe(32);
    const map = mapWith(...RIGHT);
    Object.defineProperty(map, "clientWidth", { value: 40 });
    expect(fit(map, points(SW, NE))).toBe(32);
  });

  it("passes over geometry written wrong", () => {
    const wrong = [
      feature("LineString", null),
      feature("Polygon", [null, "a"]),
      feature("Point", ["east", "north"]),
      feature("GeometryCollection", undefined),
    ];
    const map = mapWith(...RIGHT);
    const bounds: [Position, Position] = [SW, NE];
    expect(roomFor(map, bounds, 12, wrong, 32)).toBe(32);
    expect(
      roomFor(map, bounds, 12, [...wrong, ...points(SW, NE)], 32),
    ).not.toBe(32);
  });
});

it("placesIn keeps the places wholly in a box", () => {
  const inside = feature("Point", [1, 1]);
  const partly = feature("LineString", [
    [1, 1],
    [9, 9],
  ]);
  expect(placesIn([SW, NE], [inside, partly])).toEqual([inside]);
});
