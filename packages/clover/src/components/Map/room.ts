import {
  boundsOf,
  type GeoGeometry,
  type MapFeature,
  type Position,
  toMercator,
} from "../../core/geo";

/*
 * The room a map leaves round what it frames, so none of its places lies under one of its
 * controls. Loaded with MapLibre, as only a map drawn asks for it.
 */

type Box = [Position, Position];

/** The room at each side, in pixels, as MapLibre's `padding` takes it. */
export interface Room {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * What lies over a corner of the map, `x` in from its `right` side or its left and `y`
 * from its `bottom` or its top, a place's reach past it. Out to the map's edges: a place
 * between a control and the edge is no better off than one under it.
 */
interface Corner {
  right: boolean;
  bottom: boolean;
  x: number;
  y: number;
}

/** Where a room puts what is framed: its scale, the world's width in pixels, and its corner. */
interface View {
  world: number;
  left: number;
  top: number;
}

/**
 * How far a place reaches from its point: the 24px circle a press finds (WCAG 2.5.8), or
 * its dot, `m` across, which grows with the page's text, with its marks round it, 6px, and
 * a pixel more for their smoothed edge.
 */
const reach = () =>
  Math.max(
    12,
    (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) /
      2 +
      7,
  );

/** The controls a press finds over a map, its own and those of the Inset it is in. */
const CONTROLS =
  ".maplibregl-ctrl-group :is(button, a), .maplibregl-ctrl-attrib-button, .clover-inset-actions :is(button, a)";

/** What lies over the map, by its boxes as they are laid out: never a size of our own. */
function cornersOver(container: Element, selector: string): Corner[] {
  const map = container.getBoundingClientRect();
  // In an Inset, whose buttons lie over it, else its own box, with what it holds over it.
  const around = container.closest(".clover-inset") ?? container.parentElement;
  const past = reach();
  return [...(around?.querySelectorAll(selector) ?? [])].flatMap((element) => {
    const box = element.getBoundingClientRect();
    if (
      !box.width ||
      box.right <= map.left ||
      box.left >= map.right ||
      box.bottom <= map.top ||
      box.top >= map.bottom
    )
      return [];
    const right = box.left + box.right > map.left + map.right;
    const bottom = box.top + box.bottom > map.top + map.bottom;
    return {
      right,
      bottom,
      x: past + (right ? map.right - box.left : box.right - map.left),
      y: past + (bottom ? map.bottom - box.top : box.bottom - map.top),
    };
  });
}

/** A geometry's lines, each of the positions it runs through; a point, a line of one. */
function linesOf({ type, coordinates, geometries }: GeoGeometry): unknown[] {
  if (geometries) return geometries.flatMap(linesOf);
  if (!Array.isArray(coordinates)) return [];
  if (type === "Point") return [[coordinates]];
  if (type === "MultiPoint") return coordinates.map((point) => [point]);
  if (type === "LineString") return [coordinates];
  return type === "MultiPolygon" ? coordinates.flat() : coordinates;
}

/** A position on the world, 0 to 1 from its west and its north, as MapLibre lays it. */
const onWorld = (position: Position): Position => {
  const [x, y] = toMercator(position);
  const down = 0.5 - y / (2 * Math.PI);
  return [0.5 + x / (2 * Math.PI), Math.min(Math.max(down, 0), 1)];
};

/** The places wholly in a box: those a view of it shows. */
export const placesIn = (
  [[west, south], [east, north]]: Box,
  all: MapFeature[],
) =>
  all.filter((feature) => {
    const own = boundsOf([feature]);
    return (
      own &&
      own[0][0] >= west &&
      own[0][1] >= south &&
      own[1][0] <= east &&
      own[1][1] <= north
    );
  });

/**
 * The room to frame `bounds` with, no closer than the zoom `most`: `room` on every side,
 * as it always was, unless that puts one of the places framed under a control. Then the
 * room that frames them largest, more of it only at the sides where a control is, and
 * only as much as clears it. What the map holds over it, the page's picture, is kept clear
 * of too, unless that would frame them at under half the size: its own buttons still are.
 * Where nothing would clear them all, `room` again.
 */
export function roomFor(
  container: Element,
  bounds: Box,
  most: number,
  features: MapFeature[],
  room: number,
): number | Room {
  const { clientWidth: width, clientHeight: height } = container;
  const [west, north] = onWorld([bounds[0][0], bounds[1][1]]);
  const [east, south] = onWorld([bounds[1][0], bounds[0][1]]);
  // As MapLibre frames them (`cameraForBounds`): whole in the room left, in its middle,
  // the world never shorter than the map nor moved off its top or foot.
  const viewOf = ({ top, right, bottom, left }: Room): View | null => {
    const across = width - left - right;
    const down = height - top - bottom;
    if (across <= 0 || down <= 0) return null;
    const world = Math.max(
      Math.min(across / (east - west), down / (south - north), 512 * 2 ** most),
      height,
    );
    return {
      world,
      left: ((west + east) / 2) * world - left - across / 2,
      top: Math.min(
        Math.max(((north + south) / 2) * world - top - down / 2, 0),
        world - height,
      ),
    };
  };
  const base = { top: room, right: room, bottom: room, left: room };
  const usual = viewOf(base);
  if (!usual) return room;
  const lines = placesIn(bounds, features)
    .flatMap(({ geometry }) => linesOf(geometry))
    // What is no line of positions, a geometry written wrong, is no place on the map.
    .map((line) =>
      (Array.isArray(line) ? line : [])
        .filter((at) => Number.isFinite(at?.[0]) && Number.isFinite(at[1]))
        .map(onWorld),
    )
    .filter((line) => line.length);
  const clear = ({ world, left, top }: View, corners: Corner[]) =>
    corners.every(({ right, bottom, x, y }) => {
      // How far a position is into the corner, across and down: in it where both are.
      const into = ([px, py]: Position): Position => {
        const [across, down] = [px * world - left, py * world - top];
        // Less what rounding makes of one at its very edge.
        return [
          x - 0.01 - (right ? width - across : across),
          y - 0.01 - (bottom ? height - down : down),
        ];
      };
      return lines.every((line) => {
        let from = into(line[0]);
        return line.every((position) => {
          const to = into(position);
          const crossed = crosses(from, to);
          from = to;
          return !crossed;
        });
      });
    });

  // Everything over it, then the controls alone.
  for (const selector of [`${CONTROLS}, .clover-inset`, CONTROLS]) {
    const corners = cornersOver(container, selector);
    if (clear(usual, corners)) return room;
    let best: { view: View; room: Room; part: number } | undefined;
    for (const full of waysPast(corners, base))
      for (let part = 1; part <= 8; part++) {
        const side = (key: keyof Room) =>
          room + ((full[key] - room) * part) / 8;
        const tried = {
          top: side("top"),
          right: side("right"),
          bottom: side("bottom"),
          left: side("left"),
        };
        const view = viewOf(tried);
        // No larger than one that clears them, and moved no less: nor will the rest be.
        if (
          !view ||
          (best &&
            (view.world < best.view.world ||
              (view.world === best.view.world && part >= best.part)))
        )
          break;
        if (!clear(view, corners)) continue;
        best = { view, room: tried, part };
        break;
      }
    if (best && (selector === CONTROLS || best.view.world * 2 >= usual.world))
      return best.room;
  }
  return room;
}

/** Whether a line from one place to another goes into a corner, each by how far in it is. */
function crosses(from: Position, to: Position) {
  let [start, end] = [0, 1];
  for (const i of [0, 1]) {
    if (from[i] <= 0 && to[i] <= 0) return false;
    const turn = from[i] / (from[i] - to[i]);
    if (from[i] <= 0) start = Math.max(start, turn);
    if (to[i] <= 0) end = Math.min(end, turn);
  }
  return start < end;
}

/**
 * The rooms that clear what is over the corners: at each, some of it passed above or
 * below, and the rest beside, as a row of buttons is passed beneath and a box under it,
 * wider than the row, beside.
 */
function waysPast(corners: Corner[], base: Room): Room[] {
  let ways = [base];
  for (const right of [false, true])
    for (const bottom of [false, true]) {
      const here = corners.filter(
        (corner) => corner.right === right && corner.bottom === bottom,
      );
      if (!here.length) continue;
      const depths = [...new Set([0, ...here.map(({ y }) => y)])];
      ways = ways.flatMap((way) =>
        depths.map((depth) => {
          const across = here.filter(({ y }) => y > depth).map(({ x }) => x);
          const [h, v] = [
            right ? "right" : "left",
            bottom ? "bottom" : "top",
          ] as const;
          return {
            ...way,
            [h]: Math.max(way[h], ...across),
            [v]: Math.max(way[v], depth),
          };
        }),
      );
    }
  return ways;
}
