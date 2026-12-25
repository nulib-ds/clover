import type { AnnotationSet } from "./annotation-sets";
import { parseAnnotationTarget } from "./annotations";
import { GEOREFERENCED_CONTENT, isGeoreferencing } from "./geo-detect";
import { bodiesOf, isContainer, isPainting } from "./painting";
import type { Presentation4Collection, Manifest } from "./presentation";
import { selectSequence } from "./selectors";
import { toPlainText } from "./text";
import { type LanguageMapLike, localize } from "./value";
import { asArray } from "../lib/asArray";
import type { Json } from "./json";

/**
 * Where a IIIF resource is, read for a map: navPlace (on a Collection, Manifest, Canvas
 * or Annotation, and annotation bodies that are GeoJSON), and Georeference Extension
 * annotations, reduced to what a basic overlay needs. Framework-free and small: the map
 * itself, and MapLibre, load only when a `Map` is shown.
 *
 * - navPlace: https://iiif.io/api/extension/navplace/
 * - Georeference: https://iiif.io/api/extension/georef/
 */

export type Position = [number, number];

export interface GeoGeometry {
  type: string;
  coordinates?: unknown;
  geometries?: GeoGeometry[];
}

export interface MapFeature {
  type: "Feature";
  id?: string | number;
  geometry: GeoGeometry;
  /**
   * Flat, for MapLibre (which turns nested objects into strings): the text to show and
   * its language, the Canvas it belongs to, and any simplestyle keys it carried (`fill`,
   * `stroke`, …).
   */
  properties: Record<string, string | number | boolean> & {
    title?: string;
    titleLang?: string;
    canvasId?: string;
    /** The annotation it is a body of (Cookbook 0139), which a press on it selects. */
    annotationId?: string;
    /** The Collection's member it locates (Cookbook 0318), which a press on it opens. */
    manifestId?: string;
    /** Its owner's `navDate`, as written, shown with its name (Cookbook 0318). */
    navDate?: string;
    /**
     * What its owner's picture is made from (`pictureOf`, as JSON, MapLibre's properties
     * being flat), shown over its name: the Manifest's, Canvas's or Collection member's
     * own `thumbnail`, else its first image (Mat, 2026-11-08).
     */
    thumbnail?: string;
  };
}

export interface MapFeatureCollection {
  type: "FeatureCollection";
  features: MapFeature[];
}

/** A georeferenced image, reduced to an affine overlay. */
export interface Georeference {
  id: string;
  /** The Canvas it georeferences, when it targets one. */
  canvasId?: string;
  /** Ground control points: image pixel [x, y] ↔ [longitude, latitude]. */
  points: Array<{ resource: Position; geo: Position }>;
  /**
   * How the points are fitted: `helmert` (scale, rotation and shift, from two points or
   * more), as the annotation's `transformation` asks; else `polynomial`, a first-order
   * polynomial (affine) from three or more, which also stands in for the transformations
   * a basic overlay cannot warp (higher orders, thin plate spline). Left out, `polynomial`.
   */
  transformation?: "helmert" | "polynomial";
  /** The extent the points are measured in: the Canvas, or the image service. */
  width: number;
  height: number;
  /** The part of the image that is map (an SvgSelector polygon), in the same units. */
  mask?: Position[];
  /** Its name: the annotation's label, or the Canvas's. */
  label?: LanguageMapLike;
  /** What to draw: an image body (or a bare image service), sized by `overlayImageUrl`. */
  image: Record<string, unknown>;
}

const GEOMETRIES = new Set([
  "Point",
  "MultiPoint",
  "LineString",
  "MultiLineString",
  "Polygon",
  "MultiPolygon",
  "GeometryCollection",
]);

/** simplestyle keys a feature may carry for its own look. */
const STYLE_KEYS = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "marker-color",
];

/** Any GeoJSON value (collection, feature or bare geometry) as features. */
function featuresOf(geo: unknown): Json[] {
  const value = geo as Json | null;
  if (!value || typeof value !== "object") return [];
  if (value.type === "FeatureCollection") {
    return (asArray(value.features) as Json[]).filter(
      (feature) => feature?.geometry,
    );
  }
  if (value.type === "Feature") return value.geometry ? [value] : [];
  if (GEOMETRIES.has(value.type)) return [{ type: "Feature", geometry: value }];
  return [];
}

/** How many places a `navPlace` names: what `navPlaceOf` reads of it, counted. */
export const countPlaces = (geo: unknown): number => featuresOf(geo).length;

/**
 * A polygon's rings, each ending where it began, as GeoJSON asks: one written open (Cookbook
 * 0139 lists four corners) is closed, so its edge is drawn all the way round, as its fill
 * already is. Other geometries as they are, a collection's each so.
 */
function closed(geometry: GeoGeometry): GeoGeometry {
  const ring = (points: unknown) => {
    if (!Array.isArray(points) || points.length < 3) return points;
    const [first, last] = [points[0], points[points.length - 1]];
    const same =
      Array.isArray(first) &&
      Array.isArray(last) &&
      first[0] === last[0] &&
      first[1] === last[1];
    return same ? points : [...points, first];
  };
  const rings = (polygon: unknown) =>
    Array.isArray(polygon) ? polygon.map(ring) : polygon;
  if (geometry?.type === "Polygon")
    return { ...geometry, coordinates: rings(geometry.coordinates) };
  if (geometry?.type === "MultiPolygon" && Array.isArray(geometry.coordinates))
    return { ...geometry, coordinates: geometry.coordinates.map(rings) };
  if (geometry?.type === "GeometryCollection" && geometry.geometries)
    return { ...geometry, geometries: geometry.geometries.map(closed) };
  return geometry;
}

/** What a place belongs to, for its name, its date, what a press opens, and its picture. */
interface Owner {
  label?: unknown;
  canvasId?: string;
  annotationId?: string;
  manifestId?: string;
  navDate?: unknown;
  /** The Manifest, Canvas, Collection or member whose picture it shows. */
  resource?: unknown;
}

/**
 * What a place's picture is made from, as little of its owner as that needs, read only as
 * the place is named (`components/Map/placePicture.ts`), so a map carries nothing of it
 * up front: its `thumbnail`; else, for a Canvas, what it paints (and its placeholder's or
 * accompanying Canvas's, all that a Timeline or a Scene has to show); for a loaded
 * Manifest, its first Canvas's; for a member not yet
 * loaded, its id, to be loaded then. None for an annotation's place, which names a part
 * of its Canvas.
 */
export function pictureOf(resource: unknown): Json | null {
  const value = resource as Json | undefined;
  if (!value) return null;
  if (asArray(value.thumbnail).length) return { thumbnail: value.thumbnail };
  if (isContainer(value)) {
    const { items, placeholderContainer, accompanyingContainer } = value;
    return {
      type: "Canvas",
      items,
      placeholderContainer,
      accompanyingContainer,
    };
  }
  if (value.type === "Manifest") {
    const first = asArray(value.items)[0];
    if (first) return pictureOf(first);
    // Only an address it can be loaded from, never a made-up id.
    if (typeof value.id === "string" && /^https?:\/\//.test(value.id))
      return { type: "Manifest", id: value.id };
  }
  return null;
}

function flatten(
  feature: Json,
  owner: Owner,
  language: string | undefined,
): MapFeature {
  const own = (feature.properties ?? {}) as Json;
  const properties: MapFeature["properties"] = {};
  for (const key of STYLE_KEYS) {
    const value = own[key];
    if (typeof value === "string" || typeof value === "number") {
      properties[key] = value;
    }
  }
  // The feature's own label, or else its owner's, with the language it is in.
  const ownTitle = localize(own.label as LanguageMapLike, language);
  const title = ownTitle.text
    ? ownTitle
    : localize(owner.label as LanguageMapLike, language);
  if (title.text) {
    // Plain text, its entities decoded: the map shows it as text, never as markup.
    properties.title = toPlainText(title.text);
    if (title.lang) properties.titleLang = title.lang;
  }
  if (owner.canvasId) properties.canvasId = owner.canvasId;
  if (owner.annotationId) properties.annotationId = owner.annotationId;
  if (owner.manifestId) properties.manifestId = owner.manifestId;
  if (typeof owner.navDate === "string") properties.navDate = owner.navDate;
  const picture = pictureOf(owner.resource);
  if (picture) properties.thumbnail = JSON.stringify(picture);
  return {
    type: "Feature",
    ...(feature.id != null ? { id: feature.id } : {}),
    geometry: closed(feature.geometry),
    properties,
  };
}

/** The annotations on a Canvas's pages that are loaded. */
function annotationsOf(canvas: Json): Json[] {
  return (asArray(canvas.annotations) as Json[])
    .flatMap((page) => asArray(page?.items) as Json[])
    .filter(Boolean);
}

const navPlaces = new WeakMap<object, Map<string, MapFeatureCollection>>();

/**
 * Every navPlace feature of the Root's resource: the Collection's, each of its members'
 * (Cookbook 0318: a Collection of Manifests, each where it is), the Manifest's, each
 * Canvas's, and each loaded annotation's (its `navPlace`, or a GeoJSON body as Cookbook
 * 0139 has). A feature from a member names that member, the open one's place its own
 * Manifest's where it gives one, in the member's place in the Collection's order; one
 * from a Canvas or annotation names that Canvas. Memoized on the Manifest (and the
 * Collection), so the same collection comes back while nothing changes. While a member
 * loads, its Manifest put away, the Collection's places stay, each its member's own.
 */
export function navPlaceOf(
  manifest: Manifest | null,
  collection: Presentation4Collection | null = null,
  language?: string,
): MapFeatureCollection {
  const held = manifest ?? collection;
  if (!held) return NO_FEATURES;
  const key = `${language ?? ""}|${(collection as Json | null)?.id ?? ""}`;
  let byKey = navPlaces.get(held);
  if (!byKey) navPlaces.set(held, (byKey = new Map()));
  const cached = byKey.get(key);
  if (cached) return cached;

  const features: MapFeature[] = [];
  const add = (geo: unknown, owner: Owner) =>
    features.push(...featuresOf(geo).map((f) => flatten(f, owner, language)));

  const c = collection as Json | null;
  if (c?.navPlace)
    add(c.navPlace, { label: c.label, navDate: c.navDate, resource: c });
  const m = (manifest ?? {}) as Json;
  let own = false;
  for (const member of asArray(c?.items) as Json[]) {
    if (typeof member?.id !== "string") continue;
    const open = member.id === m.id;
    const place = open && m.navPlace ? m.navPlace : member.navPlace;
    if (!place) continue;
    own ||= open && place === m.navPlace;
    add(place, {
      label: open ? m.label : member.label,
      manifestId: member.id,
      navDate: open ? (m.navDate ?? member.navDate) : member.navDate,
      // The open member's own Manifest, unless its entry has a thumbnail it lacks;
      // another member's entry, its Manifest loaded once its place is named.
      resource: open && (m.thumbnail || !member.thumbnail) ? m : member,
    });
  }
  if (m.navPlace && !own)
    add(m.navPlace, { label: m.label, navDate: m.navDate, resource: m });
  for (const canvas of selectSequence(manifest).canvases as Json[]) {
    if (canvas.navPlace) {
      add(canvas.navPlace, {
        label: canvas.label,
        canvasId: canvas.id,
        navDate: canvas.navDate,
        resource: canvas,
      });
    }
    for (const annotation of annotationsOf(canvas))
      features.push(...annotationPlaces(annotation, canvas, language));
  }
  const result: MapFeatureCollection = features.length
    ? { type: "FeatureCollection", features }
    : NO_FEATURES;
  byKey.set(key, result);
  return result;
}

/**
 * One annotation's places (its `navPlace`, or a GeoJSON body as Cookbook 0139 has), each
 * naming the annotation and the Canvas it targets, else the Canvas it is read from. None
 * for a georeference, which a map lays as an overlay.
 */
export function annotationPlaces(
  annotation: Json,
  canvas: Json = {},
  language?: string,
): MapFeature[] {
  if (isGeoreferencing(annotation)) return [];
  const owner = {
    label: annotation.label ?? canvas.label,
    canvasId:
      parseAnnotationTarget(asArray(annotation.target)[0] as never).id ||
      canvas.id,
    ...(typeof annotation.id === "string"
      ? { annotationId: annotation.id }
      : {}),
  };
  return [
    annotation.navPlace,
    ...bodiesOf(annotation).filter(
      (body) => body?.type === "Feature" || body?.type === "FeatureCollection",
    ),
  ].flatMap((geo) =>
    geo ? featuresOf(geo).map((f) => flatten(f, owner, language)) : [],
  );
}

const addedPlaces = new WeakMap<object, Map<string, MapFeatureCollection>>();

/**
 * The places of the annotations a Root holds beside its Manifest's own (its
 * `addedSets`: the host's `annotations`, the content's, a content state's), as
 * `navPlaceOf` reads the Manifest's, so a map of the Root shows them too. Memoized on
 * the sets.
 */
export function addedPlacesOf(
  sets: readonly AnnotationSet[],
  language?: string,
): MapFeatureCollection {
  const key = language ?? "";
  let byKey = addedPlaces.get(sets);
  if (!byKey) addedPlaces.set(sets, (byKey = new Map()));
  const cached = byKey.get(key);
  if (cached) return cached;
  const features = sets.flatMap((set) =>
    set.entries.flatMap((entry) =>
      annotationPlaces(entry.annotation, { id: entry.canvasId }, language),
    ),
  );
  const result: MapFeatureCollection = features.length
    ? { type: "FeatureCollection", features }
    : NO_FEATURES;
  byKey.set(key, result);
  return result;
}

const NO_FEATURES: MapFeatureCollection = {
  type: "FeatureCollection",
  features: [],
};
const NO_GEOREFERENCES: Georeference[] = [];

/** The points of the first polygon in an SvgSelector, or undefined. */
function readMask(svg: unknown): Position[] | undefined {
  if (typeof svg !== "string") return undefined;
  const points = /points\s*=\s*["']([^"']+)["']/i.exec(svg)?.[1];
  if (!points) return undefined;
  const numbers = points
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const mask: Position[] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    mask.push([numbers[i], numbers[i + 1]]);
  }
  return mask.length >= 3 && mask.every((p) => p.every(Number.isFinite))
    ? mask
    : undefined;
}

/** The painting image of a Canvas: its first image body. */
function paintedImage(canvas: Json | undefined): Json | undefined {
  for (const page of asArray(canvas?.items) as Json[]) {
    for (const annotation of asArray(page?.items) as Json[]) {
      if (!isPainting(annotation)) continue;
      const body = bodiesOf(annotation).find(
        (item) => item?.type === "Image" || item?.service,
      );
      if (body) return body;
    }
  }
  return undefined;
}

/**
 * One Georeference Extension annotation as an overlay: its control points, the extent
 * they are measured in, its mask, and the image to draw (the Canvas's painted image, or
 * the image service it targets directly). Null when it cannot be drawn: too few points
 * for its transformation (two for `helmert`, else three), no extent, or nothing to draw.
 */
export function readGeoreference(
  annotation: Json,
  canvas?: Json,
): Georeference | null {
  if (!isGeoreferencing(annotation)) return null;
  const body = bodiesOf(annotation).find(
    (item) => item?.type === "FeatureCollection",
  );
  const transformation =
    (body?.transformation as Json | undefined)?.type === "helmert"
      ? "helmert"
      : "polynomial";
  const points: Georeference["points"] = [];
  for (const feature of featuresOf(body)) {
    const resource = (feature.properties as Json | undefined)?.resourceCoords;
    const geo =
      feature.geometry?.type === "Point" && feature.geometry.coordinates;
    if (!Array.isArray(resource) || !Array.isArray(geo)) continue;
    const point = {
      resource: [Number(resource[0]), Number(resource[1])] as Position,
      geo: [Number(geo[0]), Number(geo[1])] as Position,
    };
    if ([...point.resource, ...point.geo].every(Number.isFinite)) {
      points.push(point);
    }
  }
  if (points.length < (transformation === "helmert" ? 2 : 3)) return null;

  const target = asArray(annotation.target)[0] as Json | string | undefined;
  const source = (
    typeof target === "string"
      ? { id: target }
      : typeof target?.source === "string"
        ? { id: target.source }
        : (target?.source ?? target ?? {})
  ) as Json;
  const sourceId = String(source.id ?? source["@id"] ?? "").split("#")[0];
  const sourceType = String(source.type ?? source["@type"] ?? "");
  const isService = /ImageService/.test(sourceType);
  const width = Number(source.width ?? canvas?.width);
  const height = Number(source.height ?? canvas?.height);
  if (!(width > 0 && height > 0)) return null;

  const image = isService
    ? { service: [{ id: sourceId, type: sourceType, profile: source.profile }] }
    : paintedImage(canvas);
  if (!image) return null;

  const selector = asArray((target as Json | undefined)?.selector).find(
    (item) => (item as Json)?.type === "SvgSelector",
  ) as Json | undefined;
  const mask = readMask(selector?.value);
  const whole =
    mask?.length === 4 &&
    mask.every(
      ([x, y]) => (x === 0 || x === width) && (y === 0 || y === height),
    );
  const label = (annotation.label ?? canvas?.label) as LanguageMapLike;
  return {
    id: String(annotation.id ?? sourceId),
    // The Canvas it was read from, even where it targets that Canvas's image service (as
    // Allmaps writes them); else the Canvas it targets; none for a bare image service.
    ...(canvas?.id
      ? { canvasId: canvas.id }
      : isService || !sourceId
        ? {}
        : { canvasId: sourceId }),
    points,
    transformation,
    width,
    height,
    ...(mask && !whole ? { mask } : {}),
    ...(label ? { label } : {}),
    image,
  };
}

const georeferences = new WeakMap<object, Georeference[]>();

/**
 * The georeferenced images of one Canvas, from its loaded annotation pages: what the
 * Canvas's place box warps onto its map (`Canvas/PlaceBox`). Memoized on the Canvas.
 */
export function canvasGeoreferences(canvas: Json | undefined): Georeference[] {
  if (!canvas) return NO_GEOREFERENCES;
  const cached = georeferences.get(canvas);
  if (cached) return cached;
  const found = annotationsOf(canvas)
    .map((annotation) => readGeoreference(annotation, canvas))
    .filter((georeference): georeference is Georeference =>
      Boolean(georeference),
    );
  const result = found.length ? found : NO_GEOREFERENCES;
  georeferences.set(canvas, result);
  return result;
}

/**
 * The georeferenced images of the Manifest's Canvases, from their loaded annotation pages.
 * Memoized on the Manifest: embedding a fetched page makes a new one.
 */
export function georeferencesOf(manifest: Manifest | null): Georeference[] {
  if (!manifest) return NO_GEOREFERENCES;
  const cached = georeferences.get(manifest);
  if (cached) return cached;
  const found = (selectSequence(manifest).canvases as Json[]).flatMap(
    canvasGeoreferences,
  );
  const result = found.length ? found : NO_GEOREFERENCES;
  georeferences.set(manifest, result);
  return result;
}

export { canvasHasMapData, hasMapData } from "./geo-detect";

// ── The affine overlay ────────────────────────────────────────────────────────

/** [longitude, latitude] in Web Mercator, as MapLibre lays an image by its corners. */
export const toMercator = ([lng, lat]: Position): Position => [
  (lng * Math.PI) / 180,
  Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
];

const fromMercator = ([x, y]: Position): Position => [
  (x * 180) / Math.PI,
  ((2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180) / Math.PI,
];

/** Solve the 3×3 system `m · v = b` (Cramer's rule); null when singular. */
function solve3(m: number[][], b: number[]): number[] | null {
  const det = (a: number[][]) =>
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
    a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
    a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const d = det(m);
  if (Math.abs(d) < 1e-12) return null;
  return [0, 1, 2].map(
    (column) =>
      det(m.map((row, i) => row.map((v, j) => (j === column ? b[i] : v)))) / d,
  );
}

/**
 * The first-order polynomial (affine) transform that best fits the control points, image
 * pixels to [longitude, latitude], by least squares in Web Mercator. Exact for three
 * points. Null when the points are collinear.
 */
export function affineTransform(
  points: Georeference["points"],
): ((pixel: Position) => Position) | null {
  if (points.length < 3) return null;
  const ata = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const atx = [0, 0, 0];
  const aty = [0, 0, 0];
  for (const { resource, geo } of points) {
    const row = [resource[0], resource[1], 1];
    const [mx, my] = toMercator(geo);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) ata[i][j] += row[i] * row[j];
      atx[i] += row[i] * mx;
      aty[i] += row[i] * my;
    }
  }
  const fx = solve3(ata, atx);
  const fy = solve3(ata, aty);
  if (!fx || !fy) return null;
  return ([x, y]) =>
    fromMercator([
      fx[0] * x + fx[1] * y + fx[2],
      fy[0] * x + fy[1] * y + fy[2],
    ]);
}

/**
 * The Helmert transform (scale, rotation and shift) that best fits the control points,
 * image pixels to [longitude, latitude], by least squares in Web Mercator, which keeps
 * angles, so a map drawn north up stays square. Exact for two points. The image's y runs
 * down and northing up, so it is read mirrored, as a map scanned face up is. Null when
 * the points are all one.
 */
export function helmertTransform(
  points: Georeference["points"],
): ((pixel: Position) => Position) | null {
  if (points.length < 2) return null;
  const from = points.map(({ resource: [x, y] }) => [x, -y]);
  const to = points.map(({ geo }) => toMercator(geo));
  const mean = (values: number[][], i: number) =>
    values.reduce((sum, value) => sum + value[i], 0) / values.length;
  const [u0, v0, x0, y0] = [
    mean(from, 0),
    mean(from, 1),
    mean(to, 0),
    mean(to, 1),
  ];
  let [ac, bc, spread] = [0, 0, 0];
  for (let i = 0; i < points.length; i++) {
    const [du, dv] = [from[i][0] - u0, from[i][1] - v0];
    const [dx, dy] = [to[i][0] - x0, to[i][1] - y0];
    ac += du * dx + dv * dy;
    bc += du * dy - dv * dx;
    spread += du * du + dv * dv;
  }
  if (spread < 1e-12) return null;
  const [a, b] = [ac / spread, bc / spread];
  return ([x, y]) => {
    const [du, dv] = [x - u0, -y - v0];
    return fromMercator([x0 + a * du - b * dv, y0 + b * du + a * dv]);
  };
}

/** The transform a georeference's `transformation` asks for, fitted to its points. */
const transformOf = (georeference: Georeference) =>
  georeference.transformation === "helmert"
    ? helmertTransform(georeference.points)
    : affineTransform(georeference.points);

/**
 * Where the image's corners land, in the order MapLibre's image and canvas sources take
 * them: top left, top right, bottom right, bottom left. Null when the points do not fix
 * a transform.
 */
export function cornersOf(
  georeference: Georeference,
): [Position, Position, Position, Position] | null {
  const transform = transformOf(georeference);
  if (!transform) return null;
  const { width: w, height: h } = georeference;
  return [
    transform([0, 0]),
    transform([w, 0]),
    transform([w, h]),
    transform([0, h]),
  ];
}

// ── Bounds ────────────────────────────────────────────────────────────────────

function positionsOf(geometry: GeoGeometry | undefined): Position[] {
  if (!geometry) return [];
  if (geometry.type === "GeometryCollection") {
    return (geometry.geometries ?? []).flatMap(positionsOf);
  }
  const flat: Position[] = [];
  const walk = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number" && typeof value[1] === "number") {
      flat.push([value[0], value[1]]);
    } else value.forEach(walk);
  };
  walk(geometry.coordinates);
  return flat;
}

/**
 * Where an overlay shows on the ground: its mask, the part of the image that is map,
 * where it has one, else its corners. A sheet of several maps is fitted map by map, so
 * the whole sheet by one map's fit can land far from where that map is.
 */
export function groundOf(overlay: Georeference): Position[] {
  if (!overlay.mask) return cornersOf(overlay) ?? [];
  const transform = transformOf(overlay);
  return transform ? overlay.mask.map(transform) : [];
}

/** The [[west, south], [east, north]] that holds the positions, or null for none. */
function extentOf(all: Position[]): [Position, Position] | null {
  const positions = all.filter(
    ([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat),
  );
  if (!positions.length) return null;
  const lngs = positions.map(([lng]) => lng);
  const lats = positions.map(([, lat]) => lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

/** The [[west, south], [east, north]] that holds the features and the overlays. */
export function boundsOf(
  features: MapFeature[],
  overlays: Georeference[] = [],
): [Position, Position] | null {
  return extentOf([
    ...features.flatMap((feature) => positionsOf(feature.geometry)),
    ...overlays.flatMap(groundOf),
  ]);
}

/**
 * Where a place is, as one position, [longitude, latitude]: a point's own, else the middle
 * of what holds the shape (an area, a line, several points). Null for no position.
 */
export function middleOf(geometry: GeoGeometry | undefined): Position | null {
  const extent = extentOf(positionsOf(geometry));
  return (
    extent && [
      (extent[0][0] + extent[1][0]) / 2,
      (extent[0][1] + extent[1][1]) / 2,
    ]
  );
}

/**
 * The address the georeferences given as the content were read from, where one document
 * holds them: an Annotation or an AnnotationPage, which another viewer of georeferences
 * can open by it (the Map's `allmaps`). None for an AnnotationCollection, whose pages are
 * several, nor for an address that is not the web's.
 */
export function georeferencedContentAddress(
  manifest: unknown,
): string | undefined {
  const mark =
    manifest && (manifest as Record<symbol, unknown>)[GEOREFERENCED_CONTENT];
  return typeof mark === "string" && /^https?:\/\//.test(mark)
    ? mark
    : undefined;
}
