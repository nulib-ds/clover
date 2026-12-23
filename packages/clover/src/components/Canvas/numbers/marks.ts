/*
 * Where the annotations' numbers stand on the picture, where the page numbers them
 * (`annotationNumbers`; Mat, 2026-12-10: "I want to play around with this styling idea. I
 * want to consider it for annotations numbering").
 *
 * Each hotspot the Annotations list would show has its number there, counted from 1 again
 * in each view, a spread's Canvases together (`core/annotation-numbers.ts`, which the list
 * reads too; alone, `numberAnnotations`); a search's results, and the OCR they point into,
 * have none. A number stands outside what it numbers, however small that is (Mat,
 * 2026-12-21: "the NUMBER circle should never overlap the annotation bounds"), and is round
 * but for the corner by it, squared as a comment's is (Mat, 2026-12-22: "give this a box
 * bottom left corner, almost like a comment"): over its box, from its left, or on whichever
 * side of it is clearer of the other annotations and the Body's edge (`placeNumbers`). A
 * point has no box: its number is its marker, pinned to it by that corner, or by another
 * where the edge would cut it off.
 *
 * No two overlap: those that would are one control, which opens them as a select does
 * (`JoinedNumbers.tsx`; Mat, 2026-12-21: "numbers should not overlap eachother. if they do,
 * they should compound to a select like interface"), and which parts into them again as
 * the view zooms in and gives each its room (`joinNumbers`, `useNumberMarks`).
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import {
  type CanvasAnnotation,
  type PlacedAnnotation,
  within,
} from "../Annotations";
import type { IIIFCanvas } from "../layout";
import { numberEntries } from "../../../core/annotation-numbers";
import { isRegionText, parseAnnotationTarget } from "../../../core/annotations";
import type { CanvasRenderer, Rect } from "../../../lib/renderer";

/**
 * Alone, outside a Root, each annotation's number, as the Annotations list would count its
 * entries (Mat, 2026-12-10: "only items that would be in the "Annotations" component would
 * be numbered"): the Canvases it shows are one view, counted on together by Canvas, in the
 * order its pages give them (`numberEntries`), those with no hotspot (on a whole Canvas,
 * or on a recording's time) counted too, as the list shows them. None for what the list
 * leaves out: the pages the Canvas's menu never offers (`unlisted`) and a still Canvas's
 * OCR, whose pages start hidden (`startsHidden` in `core/annotation-sets.ts`,
 * `ownQuietPages` in `AnnotationState`), shown or not. In a Root the numbers are the
 * list's own (`selectAnnotationNumbers`). In both, a set the list shows in one language at
 * a time (`inLanguage`) is counted whole.
 */
export function numberAnnotations(
  annotations: readonly CanvasAnnotation[],
  canvases: readonly IIIFCanvas[] = [],
  unlisted: readonly string[] = [],
): Map<string, number> {
  const targets = annotations.map((each) =>
    parseAnnotationTarget(each.annotation?.target as never),
  );
  // A page every annotation of which is text on a region of a still Canvas: OCR.
  const ocr = new Map<string, boolean>();
  annotations.forEach((each, index) => {
    if (!each.pageId) return;
    const text =
      !(Number(canvases[each.targetIndex]?.duration) > 0) &&
      isRegionText(each.annotation?.motivation, targets[index]);
    ocr.set(each.pageId, (ocr.get(each.pageId) ?? true) && text);
  });
  const entries: { id: string; canvasId: string }[] = [];
  annotations.forEach((each, index) => {
    const id = each.annotation?.id;
    if (!id) return;
    if (each.pageId && (unlisted.includes(each.pageId) || ocr.get(each.pageId)))
      return;
    // Its Canvas, as the menu finds it: the one its target names, else its place.
    const named = targets[index].id;
    const canvasId =
      canvases.find((one) => one.id === named)?.id ??
      canvases[each.targetIndex]?.id ??
      canvases[0]?.id ??
      "";
    entries.push({ id, canvasId });
  });
  return numberEntries(entries, {
    canvases,
    views: [canvases.map((_, index) => index)],
  });
}

/**
 * Each number where it shows, by its annotation as it is placed and not by its id alone:
 * none for one of a page the list leaves out (`unlisted`), though a search gives its
 * results the ids of the Manifest's own; and one given twice, as by a page that two
 * Canvases name, has it once, or its number would be joined to itself.
 */
export function numberPlaced(
  placed: readonly PlacedAnnotation[],
  numbers: ReadonlyMap<string, number>,
  unlisted: readonly string[] = [],
): Map<PlacedAnnotation, number> {
  const shown = new Map<PlacedAnnotation, number>();
  const given = new Set<string>();
  for (const entry of placed) {
    const { id, pageId = "" } = entry;
    const number = numbers.get(id);
    if (number === undefined || given.has(id) || unlisted.includes(pageId))
      continue;
    given.add(id);
    shown.set(entry, number);
  }
  return shown;
}

/*
 * The geometry of the numbers is here, not with the renderer's own (`math/rect.ts`): what
 * this file read of that, every Canvas and Timeline would load first.
 */

/** How a mark lies on a box: clear of it (0), inside it (1) or across its outline (2). */
function liesOn(mark: Rect, box: Rect): number {
  if (within(mark, box)) return 1;
  const clear =
    mark.x >= box.x + box.width ||
    box.x >= mark.x + mark.width ||
    mark.y >= box.y + box.height ||
    box.y >= mark.y + mark.height;
  return clear ? 0 : 2;
}

/** A rectangle, and `by` more all round it. */
const grown = ({ x, y, width, height }: Rect, by: number): Rect => ({
  x: x - by,
  y: y - by,
  width: width + 2 * by,
  height: height + 2 * by,
});

/** What the numbers measure, in world units at the view's zoom. */
export interface NumberSizes {
  /** How wide and tall a number is. */
  size: number;
  /** How far one stands from its box, and at the least from another. */
  gap: number;
  /** How wide one figure of it is: a longer number, or several joined, is wider by them. */
  figure: number;
}

/** The sides of a box a number may stand on, in turn: of two as good, the first. */
const SIDES = ["left", "over", "right", "under"] as const;

/** The corners of its own number a point may be pinned by, in turn. */
const PINS = ["bottom left", "bottom right", "top left", "top right"] as const;
type Pin = (typeof PINS)[number];

/**
 * Where a number stands: `at` which side of its box, by the part of that side its
 * annotation reaches, `from` where and how much of it (`side`), as shares of it.
 */
export interface NumberPlace {
  at: (typeof SIDES)[number];
  from: number;
  side: number;
  /** A point's own, its marker: the corner of it on the point, but for the first of them. */
  pin?: Pin;
  /** The other annotations it lies on as the view opens, and so at any zoom from there. */
  on?: readonly PlacedAnnotation[];
}

/** A shape's point this near a side of its box, for the box's size, is on that side. */
const ON_SIDE = 0.01;

/**
 * Where a number may stand by an annotation, a place on each side, `first` the first of
 * them: by the whole of it, but for a shape, whose number would be nowhere near it by an
 * empty corner of its box.
 */
function sidesOf(
  { shape }: PlacedAnnotation,
  first: NumberPlace["at"],
): NumberPlace[] {
  const svg = shape?.kind === "svg" ? shape.svg : null;
  return SIDES.map((at, index) => {
    if (shape?.kind === "point") return { at, from: 0.5, side: 0 };
    if (!svg) return { at, from: 0, side: 1 };
    const { box, points } = svg;
    const start = [box.x, box.y];
    const length = [box.width, box.height];
    const axis = index % 2;
    const other = 1 - axis;
    const edge = start[axis] + (index > 1 ? length[axis] : 0);
    const met = points
      .filter((point) => Math.abs(point[axis] - edge) <= length[axis] * ON_SIDE)
      .map((point) => (point[other] - start[other]) / (length[other] || 1));
    const from = Math.min(...met);
    return { at, from, side: Math.max(...met) - from };
  }).sort((a, b) => Number(b.at === first) - Number(a.at === first));
}

/**
 * What a number stands clear of: an annotation's box; or by a point, which has none, the
 * round mark it has where its own number is joined to others, and does not show.
 */
const boxOf = ({ shape }: PlacedAnnotation, world: Rect, size: number): Rect =>
  shape?.kind === "point"
    ? {
        x: world.x + (world.width - size) / 2,
        y: world.y + (world.height - size) / 2,
        width: size,
        height: size,
      }
    : world;

/**
 * A number on the picture, or several joined: round at both ends, one circle where it is no
 * wider than tall, but for the corner by what it numbers, which is squared.
 */
interface Outline extends Rect {
  corner: Readonly<{ x: number; y: number }>;
}

/** A point's own number, its marker, that corner of it on the point. */
function pinnedAt(
  world: Rect,
  width: number,
  height: number,
  pin: Pin = PINS[0],
): Outline {
  const x = world.x + world.width / 2;
  const y = world.y + world.height / 2;
  return {
    x: pin.endsWith("right") ? x - width : x,
    y: pin.startsWith("bottom") ? y - height : y,
    width,
    height,
    corner: { x, y },
  };
}

/** The same where a point's own shows: that, as wide as it is tall. */
const markOf = (
  { id, shape }: PlacedAnnotation,
  world: Rect,
  size: number,
  places: ReadonlyMap<string, NumberPlace>,
): Rect =>
  shape?.kind === "point"
    ? pinnedAt(world, size, size, places.get(id)?.pin)
    : world;

/** How wide a number is: a circle, or past two figures as wide as they need. */
const widthOf = (number: number, { size, figure }: NumberSizes) =>
  Math.max(size, String(number).length * figure + size / 4);

/**
 * Where a mark `width` wide stands by a box (`Numbers.css`), from where its annotation
 * reaches that side of it, so its squared corner is by the annotation; beside a reach
 * shorter than the mark is tall, a line of text's, halfway down it.
 */
function standAt(
  box: Rect,
  { at, from, side }: NumberPlace,
  width: number,
  { size, gap }: NumberSizes,
): Outline {
  const x =
    at === "left"
      ? box.x - gap - width
      : at === "right"
        ? box.x + box.width + gap
        : box.x + box.width * from;
  const y =
    at === "over"
      ? box.y - gap - size
      : at === "under"
        ? box.y + box.height + gap
        : box.y +
          box.height * from +
          Math.min(0, (box.height * side - size) / 2);
  return {
    x,
    y,
    width,
    height: size,
    corner: {
      x: at === "left" ? x + width : x,
      y: at === "over" ? y + size : y,
    },
  };
}

/** Whether one box is over the other, as lines of text are, and as few as touch. */
const inColumn = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  Math.abs(a.y + a.height / 2 - b.y - b.height / 2) >=
    Math.max(a.height, b.height) / 2;

/** The first of them that costs least. */
function leastOf<T>(all: readonly T[], cost: (one: T) => number): T {
  let least = Infinity;
  let best = all[0];
  for (const one of all) {
    const own = cost(one);
    if (own >= least) continue;
    least = own;
    best = one;
  }
  return best;
}

/** Cut off by the Body's edge: worse than lying across every box around. */
const CUT = 100;

/** The view as it opens: what the Body shows, and how large a number is there. */
export interface HomeView extends NumberSizes {
  body: Rect;
}

/**
 * Which side of its box each number stands on: over it, as a comment is pinned to what it is
 * about, or one of a column's, lines of text say, at its left, as a number in a margin is;
 * or the next in turn (its left, over it, its right, under it) that lies on fewer of the
 * other annotations and is not cut off by the Body's edge. Lying across a box's outline
 * counts for more than lying inside it, as the number of a box inside another's has to.
 * Judged once, as the view opens, so a number stays with its box as the view moves; zoomed
 * into, each is clear of more, never less, as the boxes grow and the numbers do not. One
 * that follows a recording is judged by the Body's edge alone, all the way along: what it
 * passes comes and goes. A point has no box: its number is its marker, up from it and to its
 * right, and has a place here only where the Body's edge would cut it off there, by another
 * corner (`pin`): a lone recording's view cannot be moved to show the rest of it.
 */
export function placeNumbers(
  placed: readonly PlacedAnnotation[],
  numbers: ReadonlyMap<PlacedAnnotation, number>,
  home: HomeView | null,
): Map<string, NumberPlace> {
  const places = new Map<string, NumberPlace>();
  if (home)
    for (const [{ id, shape, world }, number] of numbers) {
      if (shape?.kind !== "point") continue;
      const width = widthOf(number, home);
      const pin = PINS.find((each) =>
        within(pinnedAt(world, width, home.size, each), home.body),
      );
      if (pin && pin !== PINS[0])
        places.set(id, {
          at: pin.startsWith("bottom") ? "over" : "under",
          from: 0.5,
          side: 0,
          pin,
        });
    }
  const boxes = home
    ? placed
        .filter(({ track }) => !track)
        .map((entry) => ({
          entry,
          box: markOf(entry, entry.world, home.size, places),
        }))
    : [];
  for (const entry of placed) {
    const number = numbers.get(entry);
    if (number === undefined || entry.shape?.kind === "point") continue;
    if (!home) {
      places.set(entry.id, sidesOf(entry, "over")[0]);
      continue;
    }
    const width = widthOf(number, home);
    // Only what is as near as a number reaches can be in its way.
    const around = grown(entry.world, width + home.gap);
    const near = entry.track
      ? []
      : boxes.filter(
          (other) => other.entry !== entry && liesOn(around, other.box),
        );
    const stands = entry.track ?? [entry];
    const column = near.some(({ box }) => inColumn(box, entry.world));
    const place = leastOf(sidesOf(entry, column ? "left" : "over"), (side) => {
      const cut = stands.some(
        ({ world }) => !within(standAt(world, side, width, home), home.body),
      );
      const mark = standAt(entry.world, side, width, home);
      return near.reduce(
        (sum, { box }) => sum + liesOn(mark, box),
        cut ? CUT : 0,
      );
    });
    // And the gap round it, as it comes that much nearer its box, zoomed into.
    const mark = grown(standAt(entry.world, place, width, home), home.gap);
    const on = near.flatMap(({ entry: other, box }) =>
      liesOn(mark, box) ? [other] : [],
    );
    places.set(entry.id, on.length ? { ...place, on } : place);
  }
  return places;
}

/**
 * The order the hotspots stack in, the lowest first, from their order by size: that, each
 * smaller over larger, so one inside another stays within reach, but for one whose number
 * lies on another's box, which goes over that one, unless its own box would cover the
 * middle of it. So no other's outline crosses a number, and a press on it is its own
 * annotation's. Those `joined` show no number of their own.
 */
export function stackNumbers(
  bySize: readonly PlacedAnnotation[],
  places: ReadonlyMap<string, NumberPlace>,
  joined: ReadonlySet<PlacedAnnotation>,
): PlacedAnnotation[] {
  const stacked: PlacedAnnotation[] = [];
  const seen = new Set<PlacedAnnotation>();
  const numberOver = (one: PlacedAnnotation, other: PlacedAnnotation) => {
    const { x, y, width, height } = other.world;
    const middle = { x: x + width / 2, y: y + height / 2, width: 0, height: 0 };
    return (
      !joined.has(one) &&
      places.get(one.id)?.on?.includes(other) &&
      !within(middle, one.world)
    );
  };
  // Each after all that go beneath it; of two whose numbers lie on each other, as they come.
  const put = (entry: PlacedAnnotation, index: number) => {
    if (seen.has(entry)) return;
    seen.add(entry);
    bySize.forEach((other, at) => {
      if (
        numberOver(entry, other) ||
        (at < index &&
          liesOn(other.world, entry.world) &&
          !numberOver(other, entry))
      )
        put(other, at);
    });
    stacked.push(entry);
  };
  bySize.forEach(put);
  return stacked;
}

/**
 * Whether two marks overlap, or stand nearer each other than a number does to its box: by
 * their round ends, each a circle as tall as they are, or by the squared corner of either.
 */
function meet(a: Outline, b: Outline, gap: number): boolean {
  const radius = a.height / 2;
  /** Whether a point is that near one of them, by the line from end to end of its middle. */
  const near = ({ x, y }: Outline["corner"], mark: Outline, reach: number) =>
    Math.hypot(
      Math.max(0, mark.x + radius - x, x - mark.x - mark.width + radius),
      y - mark.y - radius,
    ) < reach;
  return (
    Math.hypot(
      Math.max(
        0,
        Math.max(a.x - b.x - b.width, b.x - a.x - a.width) + a.height,
      ),
      a.y - b.y,
    ) <
      a.height + gap ||
    near(a.corner, b, radius + gap) ||
    near(b.corner, a, radius + gap) ||
    Math.hypot(a.corner.x - b.corner.x, a.corner.y - b.corner.y) < gap
  );
}

/** Whether any two of them do: down the picture, each with those within its reach. */
function anyMeet(marks: readonly Outline[], gap: number): boolean {
  const down = [...marks].sort((a, b) => a.y - b.y);
  return down.some((mark, index) => {
    for (let next = index + 1; next < down.length; next += 1) {
      if (down[next].y - mark.y >= mark.height + gap) return false;
      if (meet(mark, down[next], gap)) return true;
    }
    return false;
  });
}

/** Numbers that would overlap, as one mark. */
export interface NumbersJoined {
  /** Whose they are, in their order. */
  members: readonly PlacedAnnotation[];
  /** The one of them it stands by, and where. */
  by: PlacedAnnotation;
  place: NumberPlace;
  /** What it shows, each run of them by its ends: "4–11", and of more than two, the first. */
  label: string;
  /** All of those runs, which it is named by: "4–11, 36, 40–41". */
  figures: string;
  /** How wide it is, in CSS pixels. */
  width: number;
  /** The annotations whose boxes it lies on, but for one it would hide whole. */
  on: ReadonlySet<string>;
}

/** Numbers in order, each run of them by its ends. */
function runsOf(numbers: readonly number[]): string[] {
  const runs: [number, number][] = [];
  for (const number of numbers) {
    const last = runs[runs.length - 1];
    if (last && number === last[1] + 1) last[1] = number;
    else runs.push([number, number]);
  }
  return runs.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`));
}

/** How many of its members a mark tries to stand by: those further on are as crowded. */
const STANDS = 8;

/** Where an annotation is now: null for one that follows a recording, away from its moment. */
export type WorldOf = (entry: PlacedAnnotation) => Rect | null;

/** Each number there now, by number: whose, by what box, and where it stands by itself. */
function standing(
  placed: readonly PlacedAnnotation[],
  numbers: ReadonlyMap<PlacedAnnotation, number>,
  places: ReadonlyMap<string, NumberPlace>,
  sizes: NumberSizes,
  worldOf: WorldOf,
) {
  return placed
    .flatMap((entry) => {
      const number = numbers.get(entry);
      const world = number === undefined ? null : worldOf(entry);
      if (number === undefined || !world) return [];
      const box = boxOf(entry, world, sizes.size);
      const place = places.get(entry.id);
      const width = widthOf(number, sizes);
      const alone =
        place && !place.pin
          ? standAt(box, place, width, sizes)
          : pinnedAt(world, width, sizes.size, place?.pin);
      return [{ entry, number, box, alone }];
    })
    .sort((a, b) => a.number - b.number);
}
type Standing = ReturnType<typeof standing>[number];

/**
 * The numbers that would overlap at this zoom, joined: in order, each with every later one
 * that where it stands would overlap it. A number by itself stays where it stands; several
 * joined, wider, stand by whichever of their annotations leaves them clear, first of their
 * own boxes, which no number overlaps, then of the Body's edge (`body`, where the whole
 * view shows), of the marks there already and of the other annotations; and where they
 * still overlap a mark, they take it in and are placed again. So no two marks ever overlap.
 */
export function joinNumbers(
  placed: readonly PlacedAnnotation[],
  numbers: ReadonlyMap<PlacedAnnotation, number>,
  places: ReadonlyMap<string, NumberPlace>,
  sizes: NumberSizes,
  body: Rect | null = null,
  worldOf: WorldOf = ({ world }) => world,
): NumbersJoined[] {
  const { size, gap, figure } = sizes;
  const all = standing(placed, numbers, places, sizes, worldOf);
  if (
    !anyMeet(
      all.map(({ alone }) => alone),
      gap,
    )
  )
    return [];
  const boxes = placed
    .filter(({ track }) => !track)
    .map((entry) => ({ entry, box: markOf(entry, entry.world, size, places) }));

  interface Mark {
    members: Standing[];
    rect: Outline;
    by: Standing;
    place?: NumberPlace;
  }
  const marks: Mark[] = [];
  const groups: Standing[][] = [];
  for (let left = all; left.length; ) {
    const [lead] = left;
    const members: Standing[] = [];
    const rest: Standing[] = [];
    for (const each of left)
      (each === lead || meet(each.alone, lead.alone, gap)
        ? members
        : rest
      ).push(each);
    left = rest;
    if (members.length > 1) groups.push(members);
    else marks.push({ members, rect: lead.alone, by: lead });
  }

  const join = (members: Standing[]): Mark => {
    members.sort((a, b) => a.number - b.number);
    const width = size + labelOf(members).length * figure;
    const own = new Set(members.map(({ entry }) => entry));
    const stands = members.slice(0, STANDS).flatMap((by) =>
      sidesOf(by.entry, places.get(by.entry.id)?.at ?? "over").map((place) => ({
        members,
        by,
        place,
        rect: standAt(by.box, place, width, sizes),
      })),
    );
    return leastOf(stands, ({ rect }) => {
      let cost = body && !within(rect, body) ? CUT : 0;
      for (const { box } of members) if (liesOn(rect, box)) cost += 10 * CUT;
      for (const mark of marks) if (meet(mark.rect, rect, gap)) cost += CUT / 3;
      for (const { entry, box } of boxes)
        if (!own.has(entry)) cost += liesOn(rect, box);
      return cost;
    });
  };
  for (const members of groups) {
    let mark = join(members);
    for (;;) {
      const met = marks.findIndex(({ rect }) => meet(rect, mark.rect, gap));
      if (met < 0) break;
      const [taken] = marks.splice(met, 1);
      mark = join([...taken.members, ...mark.members]);
    }
    marks.push(mark);
  }

  return marks
    .flatMap(({ members, rect, by, place }) =>
      members.length > 1 && place
        ? [
            {
              members: members.map(({ entry }) => entry),
              by: by.entry,
              place,
              label: labelOf(members),
              figures: runsOf(members.map(({ number }) => number)).join(", "),
              width: rect.width,
              on: new Set(
                boxes.flatMap(({ entry, box }) =>
                  liesOn(rect, box) && !within(box, rect) ? [entry.id] : [],
                ),
              ),
            },
          ]
        : [],
    )
    .sort((a, b) => numbers.get(a.members[0])! - numbers.get(b.members[0])!);
}

/** What joined numbers show: their runs, and of more than two the first, as one is long. */
function labelOf(members: readonly Standing[]): string {
  const runs = runsOf(members.map(({ number }) => number));
  return runs.length > 2 ? `${runs[0]}, …` : runs.join(", ");
}

/**
 * What of a numbered hotspot shows beneath the active one, a rectangle: all of it but where
 * that one lies, as `maskUnder` has it of its lines, and of its number too, so none crosses
 * the box picked. A `clip-path` in shares of its own box, so it holds at any zoom, and with
 * room round it for the number, which stands outside. Null under a point or a shape.
 */
export function clipUnder(
  { world: a }: PlacedAnnotation,
  { shape, world: b }: PlacedAnnotation,
): string | null {
  if (shape) return null;
  const share = (at: number, from: number, length: number) =>
    `${((100 * (at - from)) / length).toFixed(3)}%`;
  const left = share(b.x, a.x, a.width);
  const right = share(b.x + b.width, a.x, a.width);
  const top = share(b.y, a.y, a.height);
  const bottom = share(b.y + b.height, a.y, a.height);
  const [near, far] = ["-99px", "calc(100% + 99px)"];
  const all = `${near} ${near}, ${far} ${near}, ${far} ${far}, ${near} ${far}, ${near} ${near}`;
  return `polygon(evenodd, ${all}, ${left} ${top}, ${right} ${top}, ${right} ${bottom}, ${left} ${bottom}, ${left} ${top})`;
}

const NONE_JOINED: readonly NumbersJoined[] = [];

/** Whether two joinings are drawn alike, so a view that moves draws nothing again. */
const alike = (a: readonly NumbersJoined[], b: readonly NumbersJoined[]) =>
  a.length === b.length &&
  a.every((one, index) => {
    const other = b[index];
    return (
      one.by === other.by &&
      one.place.at === other.place.at &&
      one.figures === other.figures &&
      Math.abs(one.width - other.width) < 0.5 &&
      one.members.every((member, at) => member === other.members[at]) &&
      one.on.size === other.on.size &&
      [...one.on].every((id) => other.on.has(id))
    );
  });

/** How long the view's zoom holds before joined numbers part, in milliseconds. */
const REST = 60;
/** A change of zoom too small to tell: a glide's last frames, which wait for nothing. */
const SAME_ZOOM = 0.001;
/** One that is no glide but a jump, as a pick's is: judged at once. */
const JUMP = 0.25;

/**
 * Where each number stands, and which of them are joined (`placeNumbers`, `joinNumbers`).
 * The sides are judged again as the Body changes size or its annotations do; the joining as
 * the view zooms, too: at once where two marks would come to overlap, and once the zoom
 * rests where joined ones could part, so none jumps about as a view glides. Both want how
 * large a number is, which is the page's to set, so it is read from one laid out unseen
 * (`measure`), and again as it changes.
 */
export function useNumberMarks(
  renderer: CanvasRenderer,
  placed: readonly PlacedAnnotation[],
  numbers: ReadonlyMap<PlacedAnnotation, number>,
  /** The recording's annotations wait for it, or follow it; undefined on a Canvas with none. */
  media: HTMLMediaElement | null | undefined,
  /** Where each that follows it is now, or null as it goes, by its id. */
  positions: ReadonlyMap<string, Rect | null>,
): {
  places: ReadonlyMap<string, NumberPlace>;
  joined: readonly NumbersJoined[];
  /** How wide a number is, in CSS pixels, where it is longer than round. */
  longerThanRound: (number: number) => number | undefined;
  /** The one laid out unseen, ten figures long. */
  measure: (element: HTMLElement | null) => void;
  /** Judges the joining again, as one that follows a recording has moved. */
  follow: () => void;
} {
  const [probe, measure] = useState<HTMLElement | null>(null);
  const [laid, setLaid] = useState<
    (NumberSizes & { width: number; height: number }) | null
  >(null);
  useLayoutEffect(() => {
    if (!probe || typeof ResizeObserver === "undefined") return;
    const { host } = renderer;
    const read = () => {
      // Not laid out (in a closed dialog), it says nothing.
      if (!probe.offsetHeight) return;
      const next = {
        width: host.clientWidth,
        height: host.clientHeight,
        size: probe.offsetHeight,
        gap: parseFloat(getComputedStyle(probe).top) || 0,
        figure: probe.offsetWidth / probe.textContent!.length,
      };
      setLaid((was) =>
        was &&
        Object.entries(next).every(
          ([key, value]) => was[key as keyof typeof was] === value,
        )
          ? was
          : next,
      );
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(host);
    observer.observe(probe);
    return () => observer.disconnect();
  }, [probe, renderer]);

  /** The numbers' sizes at a zoom, and the Body there while all of the view shows in it. */
  const viewAt = useCallback(
    (zoom: number): NumberSizes & { body: Rect | null } => {
      const { size, gap, figure, width, height } = laid!;
      const world = renderer.getHomeBounds();
      const whole = zoom <= renderer.getZoomLimits().home * (1 + SAME_ZOOM);
      return {
        size: size / zoom,
        gap: gap / zoom,
        figure: figure / zoom,
        body:
          world && whole
            ? {
                x: world.x + (world.width - width / zoom) / 2,
                y: world.y + (world.height - height / zoom) / 2,
                width: width / zoom,
                height: height / zoom,
              }
            : null,
      };
    },
    [laid, renderer],
  );
  const places = useMemo(() => {
    const home = laid && viewAt(renderer.getZoomLimits().home);
    return placeNumbers(
      placed,
      numbers,
      home?.body ? { ...home, body: home.body } : null,
    );
  }, [laid, numbers, placed, renderer, viewAt]);

  const longerThanRound = useCallback(
    (number: number) => {
      const width = laid ? widthOf(number, laid) : 0;
      return laid && width > laid.size ? width : undefined;
    },
    [laid],
  );

  const [joined, setJoined] = useState(NONE_JOINED);
  const followed = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (!laid) return;
    const worldOf: WorldOf = (entry) =>
      !entry.track || media === undefined
        ? entry.world
        : (positions.get(entry.id) ?? null);
    let current = NONE_JOINED;
    let zoom = 0;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const join = () => {
      clearTimeout(rest);
      rest = undefined;
      zoom = renderer.getCamera().zoom;
      const { body, ...sizes } = viewAt(zoom);
      const next = joinNumbers(
        placed,
        numbers,
        places,
        sizes,
        body,
        worldOf,
      ).map((one) => ({ ...one, width: one.width * zoom }));
      if (alike(next, current)) return;
      current = next;
      setJoined((was) => (alike(next, was) ? was : next));
    };
    /** Whether the marks shown would overlap where they are now, or one stands by nothing. */
    const amiss = () => {
      if (current.some(({ members }) => members.some((one) => !worldOf(one))))
        return true;
      const at = renderer.getCamera().zoom;
      const sizes = viewAt(at);
      const held = new Set(current.flatMap(({ members }) => members));
      const alone = standing(
        placed.filter((entry) => !held.has(entry)),
        numbers,
        places,
        sizes,
        worldOf,
      ).map((each) => each.alone);
      const together = current.map(({ by, place, width }) =>
        standAt(boxOf(by, worldOf(by)!, sizes.size), place, width / at, sizes),
      );
      return anyMeet([...alone, ...together], sizes.gap);
    };
    join();
    setJoined((was) => (alike(current, was) ? was : current));
    const unsubscribe = renderer.on("viewport", () => {
      const change = Math.abs(renderer.getCamera().zoom / zoom - 1);
      if (change < SAME_ZOOM) return;
      if (change > JUMP || amiss()) return join();
      zoom = renderer.getCamera().zoom;
      clearTimeout(rest);
      rest = setTimeout(join, REST);
    });
    // As a recording plays, each frame moves what follows it: looked at as often as that
    // changes something, and at the least so often.
    followed.current = () => {
      if (amiss()) join();
      else rest ??= setTimeout(join, REST);
    };
    return () => {
      unsubscribe();
      clearTimeout(rest);
      followed.current = null;
    };
  }, [laid, media, numbers, placed, places, positions, renderer, viewAt]);

  const follow = useCallback(() => followed.current?.(), []);
  return { places, joined, longerThanRound, measure, follow };
}
