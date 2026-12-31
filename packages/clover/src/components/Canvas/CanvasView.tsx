import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { Guarded } from "./AccessGate";
import type { CanvasAnnotation } from "./Annotations";
import type { AnnotationModel } from "./AnnotationState";
import Caption, { captionLabelId, hasInformation } from "../Body/Caption";
import type {
  CanvasControlSet,
  CanvasHandle,
  CloverCanvasOptions,
  CloverCanvasProps,
} from "./Canvas.types";
import Controls, { type LogOutControl, NO_LIMITS } from "./Controls";
import type { PlaceholderStill } from "./Placeholder";
import {
  type AnimationFrame,
  type ChoiceSelections,
  animationFrames,
  frameKey,
  canvasRectToWorld,
  canvasScene,
  canvasSize,
  findChoices,
  startingChoices,
  placeholderStill,
  resolveDirection,
  paintedType,
} from "./layout";
import type { PdfViewProps } from "../Pdf/PdfView";
import ExitFullscreen from "../../ui/ExitFullscreen";
import { useNearViewport } from "../Body/useNearViewport";
import useFullscreen from "../../hooks/useFullscreen";
import useWithinFullscreen from "../../hooks/useWithinFullscreen";
import useFullscreenExit from "../../hooks/useFullscreenExit";
import {
  hasFocus,
  useKeptFocus,
  useKeptView,
  type ViewHost,
} from "../../hooks/useKeptFocus";
import { useLoaded } from "../../hooks/useLoaded";
import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import {
  highContrastProps,
  useHighContrast,
} from "../../hooks/useHighContrast";
import { ErrorBoundary } from "../../ui/ErrorBoundary";
import { Loading } from "../../ui/Loading";
import { SHORTCUTS, forwardShortcut } from "../../ui/Tip";
import { useUniqueId } from "../../ui/useUniqueId";
import { visuallyHidden } from "../../ui/visuallyHidden";
import { join } from "../../lib/classnames";
import { type LanguageMapLike, localize } from "../../core/value";
import { pdfOfView } from "../../core/pdf";
import {
  accessTo,
  isAccessError,
  subscribeAccess,
} from "../../core/auth/access";
import { isGeoreferenced } from "../../core/geo-detect";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { BodyNote, BodyUnloadable } from "../../ui/BodyUnloadable";
import {
  GestureHint,
  type GestureHintKind,
  useGestureHint,
} from "../../ui/GestureHint";
import { HostLanguageContext } from "../../i18n/hostLanguage";
import { useRootLanguage } from "../../i18n/useRootLanguage";
import { useContainerName } from "../../i18n/useContainerName";
import type { CanvasRenderer, SceneImage } from "../../lib/renderer";
import { type Rect, union } from "../../lib/renderer/math/rect";
import {
  fetchInfo,
  findImageServiceId,
} from "../../lib/renderer/sources/imageService";
import { type CanvasSurface, type MakeSurface, hasCamera } from "./surface";
import { languageProps } from "../../i18n/direction";
import type { buildContentState } from "../../core/content-state";
import {
  useContentStateOutput,
  watchMedia,
} from "../../react/useContentStateOutput";

type CanvasStatus = "loading" | "ready" | "error";

/** Video and sound: only fetched when a Canvas paints them. */
/*
 * Content state's writer (`onContentStateChange`), loaded only for a page that asks for
 * one: a Canvas that reports nothing never carries it. Once here, it stays.
 */
let writeContentState: typeof buildContentState | undefined;
const loadContentState = () =>
  import("../../core/content-state").then((module) => {
    writeContentState = module.buildContentState;
  });

const MediaBody = lazy(() => import("./media/MediaBody"));
/**
 * The hotspots, and the annotations' state (`AnnotationState`), loaded for a Canvas with
 * annotations.
 */
const loadHotspots = () => import("./AnnotationState");
const NO_COMMENTS: Map<string, CanvasAnnotation["annotation"][]> = new Map();
/** A Canvas's annotations' state until its controller loads: nothing listed or picked. */
const NO_MODEL: AnnotationModel = {
  menu: [],
  placed: [],
  timed: [],
  hiddenPages: [],
  setPagesVisible: () => undefined,
  listedCount: 0,
  comments: NO_COMMENTS,
  selected: null,
  select: () => undefined,
  activate: () => undefined,
  release: () => false,
  quietlyOpened: null,
  hasText: false,
  zoomTo: () => false,
};
// Few Canvases are animations: their clock and bar load when one is shown.
const FrameAnimation = lazy(() => import("./FrameAnimation"));
/** A place's features: a GeoJSON `FeatureCollection`'s, or a `Feature` alone. */
const featuresIn = (place: any): any[] =>
  place?.type === "FeatureCollection"
    ? (place.features ?? [])
    : place?.type === "Feature"
      ? [place]
      : [];

/** No place, while the next Manifest loads: the box's map kept, with nothing on it. */
const NO_PLACES = {
  feature: { type: "FeatureCollection", features: [] },
  canvases: undefined,
  name: undefined,
};

// A picked annotation's place, on its map (Cookbook 0139): MapLibre with it, on demand.
const PlaceBox = lazy(() => import("./PlaceBox"));
/*
 * A placeholder Canvas's still, and its toggle: only a Canvas that has one draws it, so a
 * page of images never carries it (Mat, 2026-10-30: the Default template's first view
 * under 95 kB). Until it arrives the Canvas stays held back, as the placeholder holds it.
 */
const Placeholder = lazy(() => import("./Placeholder"));
// Its toggle, one of the row's controls, from the same chunk.
// A video's controls coming and going, loaded only for a Canvas that shows one.
const ControlsFade = lazy(() => import("./ControlsFade"));
// Where controls stay in sight: a picture's.
const inSight = () => true;
const PlaceholderToggle = lazy(() =>
  import("./Placeholder").then((module) => ({
    default: module.PlaceholderToggle,
  })),
);
/*
 * What waits for access to a resource under a probe (IIIF Authorization Flow 2.0), and
 * the flow that grants it: only a Canvas that shows such a resource loads them.
 */
const AccessGate = lazy(() => import("./AccessGate"));
/** A resource found under a probe, by the image of the scene it is. */
type Found = Guarded & { image?: string };
const NO_FOUND: Found[] = [];
const NO_LOG_OUTS: LogOutControl[] = [];

const ALL_CONTROLS: CanvasControlSet = {
  zoom: true,
  fullPage: true,
  rotation: true,
  reset: true,
  annotations: true,
  information: true,
  map: true,
};

/** None of Clover's own: the row holds a placeholder's toggle alone. */
const NO_CONTROLS: CanvasControlSet = {
  zoom: false,
  fullPage: false,
  rotation: false,
  reset: false,
  annotations: false,
  information: false,
  map: false,
};

/**
 * The keys the viewport answers to while focused, as `aria-keyshortcuts` spells them,
 * and the string that says them in words: the camera's (`GestureController`) and
 * media's (`MediaBody`).
 */
const CAMERA_KEYS = {
  description: "canvasKeysImage",
  keys: [
    "ArrowLeft ArrowRight ArrowUp ArrowDown",
    SHORTCUTS.zoomIn.keys,
    SHORTCUTS.zoomOut.keys,
    SHORTCUTS.reset.keys,
    SHORTCUTS.rotateRight.keys,
    SHORTCUTS.rotateLeft.keys,
  ].join(" "),
};
const MEDIA_KEYS = {
  description: "canvasKeysMedia",
  keys: [SHORTCUTS.play.keys, "J L", SHORTCUTS.mute.keys].join(" "),
};
/** With annotations, Escape lets go of the picked one, as a click off it does. */
const ANNOTATION_KEYS = {
  description: "canvasKeysAnnotations",
  keys: "Escape",
};
/** With text read from the picture, Control or Command with A selects it (`TextLayer`). */
const TEXT_KEYS = {
  description: "canvasKeysText",
  keys: "Control+A Meta+A",
};

/** A Canvas's controls, always shown. */

export type CanvasViewProps = CloverCanvasProps & {
  /** What it draws on: Canvas's renderer, or a Timeline's surface (`surface.ts`). */
  surface: MakeSurface;
  /**
   * It shows its Root's view (`Connected.tsx`): its annotations' numbers are the Root's
   * Annotations list's, with one toggle for both (`AnnotationState`).
   */
  rooted?: boolean;
  /** Where a link leads in a PDF, for its own view (`PdfView`). */
  at?: PdfViewProps["at"];
  /**
   * The annotation selected, while it is still to be gone to (the Root's `asked`): null
   * once its page has been left, when it is only marked. Without it (a Canvas alone), the
   * Canvas goes to each annotation selected once.
   */
  askedAnnotation?: string | null;
  /**
   * Counts the asks for the annotation selected already (its entry in the Annotations
   * list picked again, the Root's `found`): each one frames it again (`AnnotationState`).
   */
  refind?: number;
  /**
   * The view after this one (`Connected.tsx`, from the Root's sequence), read ahead once
   * this one is drawn: its images' `info.json` and their coarsest and middle levels.
   */
  ahead?: CloverCanvasProps["canvases"];
  /**
   * A place asked for from Annotations (the Root's `place`, `Connected.tsx`), keyed as a
   * map's list keys it: the Root's map fills the Body, framed on it, each time `n`
   * changes; null to put it away.
   */
  askedPlace?: { key: string; n: number } | null;
  /** The map asked for is put away: its Close, Escape, or another popup opening. */
  onAskedPlaceClose?: () => void;
  /**
   * The Manifest's `services` (Presentation 3), where a probe's access service may be
   * described once for every resource that uses it (IIIF Authorization Flow 2.0).
   */
  services?: unknown;
  /** What shows in the view's place: why there is none (`NoView`). */
  instead?: (host: ViewHost) => React.ReactNode;
  /** What takes focus where it shows, as whatever a part shows there does (`useKeptPart`). */
  host?: ViewHost;
};

/** What takes focus while a PDF's view is on its way: named by what it is, as that is. */
const PdfPending = ({
  className,
  host,
}: Pick<PdfViewProps, "className" | "host">) => (
  <div
    className={join("clover-canvas", className)}
    data-status="loading"
    data-navigable="false"
  >
    <div
      ref={host}
      className="clover-canvas-viewport"
      role="group"
      aria-label="PDF"
      aria-busy="true"
      tabIndex={0}
      style={{ position: "absolute", inset: 0 }}
    />
    <Loading overlay />
  </div>
);
/*
 * A painted PDF's view, loaded for a Canvas that shows one (`pdfOfView`). Where its code
 * can't be loaded, what stands for it throws why, for the boundary below to say in its
 * place, and waits while the next resource loads.
 */
const loadPdfView = () =>
  import("../Pdf/PdfView").catch((error: Error) => ({
    default: ({ canvas, host }: PdfViewProps) => {
      if (canvas) throw error;
      return <PdfPending host={host} />;
    },
  }));

/**
 * `Canvas` drawing exactly what it is handed — IIIF Canvases, or plain images — knowing
 * nothing of the Manifest around them. Standalone use renders this directly; inside a
 * `Root`, `Connected.tsx` hands it the current view. One Canvas that paints a PDF and
 * nothing else is shown by the PDF's own view.
 */
const CanvasView: React.FC<CanvasViewProps> = (props) => {
  const { instead, canvases } = props;
  /*
   * One thing shows here at a time, and focus on it goes to what takes its place, never to
   * the page (WCAG 2.4.3, N85): the next view, or the alert that says why there is none.
   */
  const own: ViewHost = useRef(null);
  const host = props.host ?? own;
  const shown = canvases?.[0] ?? toSceneImages(props.body, props.src)[0]?.id;
  /*
   * Nothing to show renders nothing, as `Image` does. But what is up stays, empty, while the
   * next Manifest loads (`manifestId="loading"`, its Root's put away at once): focus on it
   * keeps its place, and its surface is kept for the next.
   */
  const isUp = useRef(false);
  isUp.current = Boolean(
    shown || instead || (isUp.current && props.manifestId === "loading"),
  );
  // By a PDF's own view, or its renderer: the one that is up, while the next loads.
  const paintsPdf = useRef(false);
  if (shown) paintsPdf.current = Boolean(pdfOfView(canvases));
  const PdfView =
    useLoaded(loadPdfView, paintsPdf.current)?.default ?? PdfPending;
  const View: React.ElementType = paintsPdf.current ? PdfView : CanvasBody;
  // A still's toggle goes too where a link opens past it, to a region (`Connected`).
  useKeptView([instead, shown, View, props.placeholder], host);
  return (
    instead?.(host) ??
    (isUp.current ? (
      <ErrorBoundary shown={shown} host={host}>
        <View {...props} canvas={canvases?.[0]} host={host} />
      </ErrorBoundary>
    ) : null)
  );
};

const CanvasBody: React.FC<CanvasViewProps & { host: ViewHost }> = (props) => {
  const {
    surface: makeSurface,
    manifestId,
    canvases,
    viewingDirection,
    body,
    src,
    isTiledImage = false,
    label,
    partOf,
    language,
    highContrast,
    instanceId,
    className,
    options,
    navigator = false,
    controls = true,
    collapseControls = "auto",
    controlButtons,
    annotations: allAnnotations,
    onReady,
    onViewportChange,
    onContentStateChange,
    onMediaElement,
    onCaptionChange,
    caption,
    onEnded,
    chapters,
    highlightedChapter,
    viewportKeys: layoutKeys,
    onChapterHighlight,
    placeholder = true,
    ahead,
    services,
    host: hostRef,
    children,
  } = props;
  const { t } = useCloverTranslation();
  const [hint, showHint] = useGestureHint();
  const [wrapperElement, setWrapperElement] = useState<HTMLElement | null>(
    null,
  );
  const isFullscreen = useFullscreen(wrapperElement);
  // Inside whatever is full screen: the Canvas itself, or a host's element around it.
  const withinFullscreen = useWithinFullscreen(wrapperElement);
  // The way out shown at its top left: full screen itself, or first in its Root that is.
  const exitShown = useFullscreenExit(wrapperElement);
  // Standalone, the Canvas reads the page's language itself, for its strings to mark.
  const root = useRootLanguage(
    setWrapperElement as React.RefCallback<HTMLElement>,
  );
  // Standalone, the higher-contrast mode is the Canvas's own: the page's, or the reader's.
  const contrast = useHighContrast(highContrast);
  /*
   * A Canvas's controls on one row, the view's behind a button where they do not all fit
   * (`fit`); a Timeline's wrap onto rows, as they did: its surface says so (`surface.ts`).
   */
  const surfaceFades = Boolean(makeSurface.controlsVisibility);
  const useVisibility = makeSurface.controlsVisibility ?? inSight;
  const surfaceVisible = useVisibility(
    surfaceFades ? wrapperElement : null,
    options?.hideDelay,
    hostRef,
  );
  // A video's, reported by its own part, loaded for one (`ControlsFade`).
  const [videoVisible, setVideoVisible] = useState(false);
  /*
   * Nothing is fetched until the Canvas comes within half a screen of view: no
   * `info.json` or tiles, and no video, sound or captions (nor the media code itself).
   */
  const nearViewport = useNearViewport(wrapperElement);
  /*
   * A stable id per mounted instance, for control ids; never a new one per render. One of
   * Clover's (`useUniqueId`), never a count of this module's: a page with two copies of
   * Clover (React's and the elements', or both of the elements' entries) counted twice
   * from 1, and their controls' ids met (WCAG 4.1.2).
   */
  const made = useUniqueId();
  const [instance] = useState(() => instanceId ?? `clover-canvas-${made}`);
  const surfaceRef = useRef<CanvasSurface | null>(null);
  const [surface, setSurface] = useState<CanvasSurface | null>(null);
  // The surface's camera, where it has one: Canvas's renderer, never a Timeline's.
  const renderer = hasCamera(surface) ? surface : null;
  const [navigatorElement, setNavigatorElement] =
    useState<HTMLDivElement | null>(null);
  const controlsConfig: CanvasControlSet | null =
    controls === false
      ? null
      : controls === true
        ? ALL_CONTROLS
        : { ...ALL_CONTROLS, ...controls };
  const [status, setStatus] = useState<CanvasStatus>("loading");
  // Nothing it paints could be loaded (an image's address answers with an error).
  const [unloadable, setUnloadable] = useState(false);
  /*
   * The resources the renderer found under a probe (IIIF Authorization Flow 2.0), by the
   * image of the scene each is: nothing more of one is asked for until access to it is
   * granted (`core/auth/access.ts`), and the gate says what that takes (`AccessGate`).
   */
  const [found, setFound] = useState<Found[]>(NO_FOUND);
  // The gate shows its words, in place of the loading mark.
  const [gateShown, setGateShown] = useState(false);
  // What the controls' Log out offers: the access services that let the view show.
  const [logOuts, setLogOuts] = useState<LogOutControl[]>(NO_LOG_OUTS);
  const reportLogOuts = useCallback(
    (next: LogOutControl[]) =>
      setLogOuts((last) => (!last.length && !next.length ? last : next)),
    [],
  );
  /** Bumped whenever the scene is laid out, so world-pinned overlays re-place. */
  const [sceneVersion, setSceneVersion] = useState(0);
  /*
   * Which of zoom in, zoom out and reset would do nothing, read as the view moves or is
   * resized (the renderer says so on `viewport`) and as the image changes, and kept only
   * when one flips, so a gesture does not render the Canvas every frame.
   */
  const [viewLimits, setViewLimits] = useState(NO_LIMITS);

  // Callbacks and options are read through refs so new identities don't remount.
  const onReadyRef = useRef(onReady);
  const onViewportChangeRef = useRef(onViewportChange);
  const optionsRef = useRef<CloverCanvasOptions | undefined>(options);
  onReadyRef.current = onReady;
  onViewportChangeRef.current = onViewportChange;
  optionsRef.current = options;

  /*
   * IIIF Canvases — one, or the few a host shows together, such as a spread — with each
   * Canvas's painted images composed at their targets and the Canvases laid out by
   * `viewingDirection`. Plain `body`/`src` images otherwise.
   */
  const direction = resolveDirection(viewingDirection);
  /*
   * A Canvas's `Choice`s, and which item of each to paint: the one in the visitor's
   * language where its items are in several, else the first, or the next not disabled
   * where the first is (`startingChoices`), until the reader picks another
   * from the control. A new set of Canvases starts from the first again.
   */
  const choices = useMemo(() => findChoices(canvases ?? []), [canvases]);
  const starting = useMemo(
    () => startingChoices(choices, language),
    [choices, language],
  );
  const [picked, setSelections] = useState<ChoiceSelections>({});
  const selections = useMemo(
    () => ({ ...starting, ...picked }),
    [starting, picked],
  );
  const selectChoice = (key: string, index: number) =>
    setSelections((current) => ({ ...current, [key]: index }));
  /*
   * An annotation of one image of a `Choice` (Cookbook 0326: the X-ray's tag) is drawn
   * while that image is the one chosen (`AnnotationState`, from `selections`); one chosen
   * elsewhere (the Annotations list) chooses its image, so it is drawn and framed.
   */
  const pickedLayer = allAnnotations?.find(
    (each) => each.layer && each.annotation.id === props.selectedAnnotation,
  )?.layer;
  useEffect(() => {
    if (pickedLayer && (selections[pickedLayer.key] ?? 0) !== pickedLayer.item)
      selectChoice(pickedLayer.key, pickedLayer.item);
    // Only as another is picked: the reader may choose another image meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedLayer?.key, pickedLayer?.item, props.selectedAnnotation]);
  /*
   * The shown Canvases with a `summary` or `metadata`, for the caption the information
   * control slides out. It stays open as the host moves between Canvases, wherever there
   * is something to show.
   */
  const showInformation = Boolean(controlsConfig?.information);
  // The hotspots, and the reading of annotations, loaded for a Canvas with any, hidden too.
  const hasAnnotations = Boolean(allAnnotations?.length);
  const hotspots = useLoaded(loadHotspots, hasAnnotations);
  // Their state lasts from the first the Canvas has, a page with none between or not.
  const annotated = useRef(false);
  if (hasAnnotations) annotated.current = true;
  /*
   * The annotations' state, from its controller once loaded (`AnnotationState`), read
   * through a ref by what outlives a render: the surface's dismiss, the handle.
   */
  const [annotationModel, setAnnotationModel] =
    useState<AnnotationModel | null>(null);
  const model = (hasAnnotations && annotationModel) || NO_MODEL;
  /*
   * The picked annotation's place, where its body is a GeoJSON `Feature` (Cookbook 0139):
   * shown on a map in a box, as the information is, while it is picked.
   */
  const placeOfPick = (id: string | null | undefined) => {
    const picked = allAnnotations?.find((each) => each.annotation.id === id)
      ?.annotation as Record<string, any> | undefined;
    const body = (
      Array.isArray(picked?.body) ? picked?.body : [picked?.body]
    ).find((each: any) => each?.type === "Feature");
    return picked && body
      ? {
          id: String(picked.id),
          name: (body.properties?.label ?? picked.label) as
            | LanguageMapLike
            | undefined,
        }
      : null;
  };
  const pickedPlace = useMemo(
    () => placeOfPick(model.selected),
    // What it reads, by what changes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allAnnotations, model.selected],
  );
  // Its box open while it is picked, until closed; open again as it is picked again.
  const pickKey = pickedPlace ? `${pickedPlace.id}:${props.refind ?? 0}` : null;
  const [closedPick, setClosedPick] = useState<string | null>(null);
  const pickOpen = pickKey !== null && closedPick !== pickKey;
  /*
   * Where the shown Canvases are, else their Manifest (`navPlace`, Cookbook 0154 and 0240),
   * and the shown Canvases that are georeferenced maps: a map control opens a box of them,
   * as the information control does, the maps warped onto it. Its box is made the first
   * time it opens, MapLibre and the georeferences' reader with it; here, only a look.
   */
  const places = useMemo(() => {
    const own = (canvases ?? [])
      .map((canvas) => (canvas as { navPlace?: any }).navPlace)
      .filter(Boolean);
    const source = own.length ? own : props.navPlace ? [props.navPlace] : [];
    const features = source.flatMap(featuresIn);
    const georeferenced = (canvases ?? []).filter(isGeoreferenced);
    if (!features.length && !georeferenced.length) return null;
    const named =
      features.length === 1 ? features[0]?.properties?.label : undefined;
    return {
      feature: { type: "FeatureCollection", features },
      canvases: georeferenced.length ? georeferenced : undefined,
      name: (named ?? props.label) as LanguageMapLike | undefined,
    };
  }, [canvases, props.navPlace, props.label]);
  /*
   * The view's annotations, whose places (a GeoJSON body, Cookbook 0139) every place box
   * shows with its own, the one picked marked as chosen, wherever it was picked.
   */
  const viewAnnotations = useMemo(
    () => allAnnotations?.map(({ annotation }) => annotation),
    [allAnnotations],
  );
  const placeId = `place-box-${instance}`;
  const [placeOpen, setPlaceOpen] = useState(false);
  const [placeShown, setPlaceShown] = useState(false);
  /*
   * While the next Manifest loads (a Collection's member, Cookbook 0318), its box stays
   * open, as the Canvas does (`manifestId="loading"`), with the old place put away and its
   * map kept, so the map is not made again and glides to the next place (Mat, 2026-11-08:
   * "the map shakes/rerenders abruptly"); its control stays, focus with it.
   */
  const shownPlaces =
    places ?? (placeOpen && props.manifestId === "loading" ? NO_PLACES : null);
  /*
   * The box whose map has taken the Canvas's place (Mat, 2026-11-08: "a toggle … that can
   * flip the map and the canvas"; "this should close on swap in. come back on swap out"):
   * its map fills the Body, and the Canvas is put away, kept as it was, out of sight and
   * of the tab order, with its view's controls. Only while that box is open; closing it
   * brings the Canvas back.
   */
  const [swappedBox, setSwappedBox] = useState<string | null>(null);
  /*
   * A place asked for from Annotations: the Root's map, framed on all the view's places
   * and images with the one asked for chosen. In its box over the Canvas, where the Canvas
   * is shown (Mat, 2026-11-26: "if the person is looking at the image, the inset should
   * open"); filling the Body, as each ask comes, before it paints, where a map fills it
   * already ("if the map is open already, it should frame the view"; 2026-11-13: "opens the
   * map over the body as expanded"). Not where its map control is off (`controls.map:
   * false`): the layout around it shows the map then, as Document shows it over its pages.
   */
  const asked = controlsConfig && controlsConfig.map ? props.askedPlace : null;
  const askedId = `place-asked-${instance}`;
  useIsomorphicLayoutEffect(() => {
    if (asked) setSwappedBox((swapped) => (swapped ? askedId : null));
    // Each ask, as it comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked?.n]);
  const pickId = `place-of-${instance}`;
  // The one box for both (below): the ask's, else the pick's.
  const placedId = asked ? askedId : pickId;
  const placeSwapped =
    (swappedBox === placeId && placeOpen) ||
    (swappedBox === pickId && pickOpen) ||
    (swappedBox === askedId && Boolean(asked));
  const swapPlace = (box: string) =>
    setSwappedBox((swapped) => (swapped === box ? null : box));
  // The asked box's map drawn: until then the Canvas, and its controls, stay (`Map.css`).
  const [askedReady, setAskedReady] = useState(false);
  const modelRef = useRef(model);
  modelRef.current = model;
  const releaseAnnotation = useCallback(() => modelRef.current.release(), []);
  // The map control's box closed, and the box of a place asked for.
  // Focus goes back to its control, where it asks (`PlaceBox`'s `returnFocus`).
  const closePlace = () => {
    setSwappedBox(null);
    setPlaceOpen(false);
  };
  const closeAsked = () => {
    setSwappedBox(null);
    props.onAskedPlaceClose?.();
  };
  const closePick = () => {
    setSwappedBox(null);
    setClosedPick(pickKey);
  };
  /*
   * An annotation picked while a map fills the Body brings the Canvas back, framed on it
   * (Mat, 2026-11-19: "Bring it back"): in the annotations menu over the map, in the
   * Annotations section or Search. The map closes, as its Close closes it, rather than
   * going back to its box, a popup, which would close the menu the pick came from, focus
   * with it (`useOneOpen`). A picked annotation's own place, filling the Body, goes as
   * another is picked, and stays for it.
   */
  const bringBack = () => {
    if (swappedBox === placeId) closePlace();
    else if (swappedBox === askedId) closeAsked();
  };
  // Picked beside it, each pick, the one selected already too (`refind`); never as it mounts.
  const picking = props.selectedAnnotation
    ? `${props.selectedAnnotation} ${props.refind}`
    : null;
  const lastPicking = useRef(picking);
  useEffect(() => {
    if (lastPicking.current === picking) return;
    lastPicking.current = picking;
    if (!picking) return;
    bringBack();
    // A place picked takes the place of one asked for, in the one box: the one picked alone
    // chosen (Mat, 2026-11-26: "whichever annotation is clicked should appear active").
    if (asked && placeOfPick(props.selectedAnnotation)) closeAsked();
    // Each pick as it comes, with the render that made it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking]);
  // Comments on a whole Canvas (Cookbook 0266, 0019), for the caption.
  const { comments, listedCount } = model;
  const captioned = useMemo(
    () =>
      showInformation
        ? (canvases ?? []).filter(
            (canvas) => hasInformation(canvas) || comments.has(canvas.id),
          )
        : [],
    [canvases, showInformation, comments],
  );
  const captionId = `caption-${instance}`;
  const [captionOpen, setCaptionOpen] = useState(false);
  const isCaptionOpen = captionOpen && captioned.length > 0;
  const closeCaption = useCallback(
    (restoreFocus: boolean) => {
      setCaptionOpen(false);
      if (restoreFocus)
        document.getElementById(`information-${instance}`)?.focus();
    },
    [instance],
  );
  /*
   * An animation Canvas (painting annotations at `#t=` times) shows one frame at a time.
   * Every frame is in the scene, loading, all but the first hidden — so the first shows
   * alone before anything else loads. `FrameAnimation` (lazy) then plays them by showing
   * one and hiding the rest (`setHidden`): instant, the camera kept, nothing re-placed.
   */
  const animated = useMemo(
    () =>
      (canvases ?? []).find((canvas) => animationFrames(canvas).length) ?? null,
    [canvases],
  );
  const frames = animated ? animationFrames(animated) : NO_FRAMES;
  /*
   * A lone recording plays as a player (`media/Player.tsx`), its accompanying or
   * placeholder images its artwork: none of them is drawn in the scene.
   */
  const scene = useMemo(
    () =>
      canvases?.length
        ? canvasScene(canvases, direction, selections, {
            standIns: canvases.length > 1,
          })
        : null,
    [canvases, direction, selections],
  );
  const bodyImages = useMemo(
    () => toSceneImages(body, src, isTiledImage),
    [body, src, isTiledImage],
  );
  /*
   * The first painted video or sound, if any. Its element is made by the (lazy)
   * `MediaBody`; a video is then placed in the scene like any image, while sound has no
   * picture of its own and is never placed.
   */
  const media = scene?.media[0] ?? null;
  /*
   * Whether its controls come and go, on a mouse's activity and after a pause, or a tap
   * on the picture under a finger, held by focus no press brought: a Timeline's, and a
   * video's (Mat, 2026-11-01: "the controls for video on canvas should fade back after a
   * bit of time"); a picture's stay in sight. A paused video holds them all, and they go
   * once it plays (Mat, 2026-11-02; `Canvas.css`).
   */
  const videoFades = !surfaceFades && media?.kind === "video";
  const fades = surfaceFades || videoFades;
  const controlsVisible = surfaceFades ? surfaceVisible : videoVisible;
  // What it paints, by its body's own `type`; what `src` names is images.
  const painted = useMemo(() => {
    if (canvases?.length) return paintedType(canvases, selections);
    const handed = (Array.isArray(body) ? body : body ? [body] : [])[0] as
      | { type?: unknown }
      | undefined;
    if (typeof handed?.type === "string") return handed.type.toLowerCase();
    return src ? "image" : undefined;
  }, [canvases, selections, body, src]);
  const [mediaElement, setMediaElement] = useState<HTMLVideoElement | null>(
    null,
  );
  const onMediaElementRef = useRef(onMediaElement);
  onMediaElementRef.current = onMediaElement;
  const handleMediaElement = useCallback((element: HTMLVideoElement | null) => {
    setMediaElement(element);
    onMediaElementRef.current?.(element);
  }, []);
  const baseImages = scene ? scene.images : bodyImages;
  // Those of the images shown now: another view's, or another image of a Choice, are not.
  const guarded = useMemo(
    () =>
      found.filter(({ image }) => baseImages.some((each) => each.id === image)),
    [found, baseImages],
  );
  /*
   * Held behind the gate while access to any of them is not granted, as behind a
   * placeholder: nothing of the view is drawn or asked for, and none of its controls but
   * its information is offered. Read from where each stands, as the flow grants access or
   * lets it go (a logout, a token's life over).
   */
  const held = useSyncExternalStore(
    subscribeAccess,
    () => guarded.some(({ address }) => !accessTo(address)?.granted),
    () => false,
  );
  // Granted, focus the gate had goes to the view it opened (WCAG 2.4.3).
  const focusView = useCallback(() => hostRef.current?.focus(), [hostRef]);
  /*
   * A lone video or sound Canvas is a player, not a picture to explore: it is always
   * fitted to the Body, the camera stays put, and only full screen is offered from the
   * control cluster.
   */
  const mediaOnly = Boolean(media) && canvases?.length === 1;
  /*
   * A lone recording of sound is a player, as a music app's (Mat, 2026-10-24: Apple
   * Music's and Spotify's): its artwork and its title in the middle, the transport and its
   * captions along the foot, drawn by `MediaBody` (`media/Player.tsx`), never a picture.
   */
  const player = mediaOnly && media?.kind === "audio";
  // A lone video, which may fill its Body (`MediaBody`; Mat, 2026-11-01).
  const fillable = mediaOnly && media?.kind === "video";
  /*
   * A lone Canvas that paints nothing (Cookbook 0283: a page missing from a book, its
   * `items` empty) is not a picture to explore either: the camera stays put, no zoom,
   * rotation, reset or full screen is offered, and its name shows in its Body (Mat,
   * 2026-10-29).
   */
  const empty =
    canvases?.length === 1 && !media && !animated && baseImages.length === 0;
  /**
   * The reader can move the camera: not a lone recording, nor a Canvas that paints
   * nothing, nor one held still by the host.
   */
  const navigable =
    !mediaOnly && !empty && options?.gestures?.navigable !== false;
  /*
   * The Canvases last drawn: when the host hands over others, frame them afresh. Told
   * apart by their Manifest too, as two Manifests may give their Canvases one id (Cookbook
   * 0230's maps are each `…/canvas/p1`, one 1286 wide, the other 5212): the second would
   * open in the first's view, zoomed in four times (Mat, 2026-10-29).
   */
  const canvasKey = canvases
    ? `${manifestId ?? ""}\n${canvases.map((canvas) => canvas.id).join("|")}`
    : null;
  /*
   * The shown Canvases' `placeholderContainer`s, as the Viewer shows them: a still fitted
   * in place of the Canvas, with a toggle to open it. Until then the Canvas is held back
   * entirely — no tiles, no pan or zoom, no annotations or `Choice`, no video or sound —
   * and only its information stays to hand. Once open, a video's placeholder is still
   * its poster frame.
   */
  const stills = useMemo<PlaceholderStill[]>(() => {
    if (!canvases || !placeholder) return [];
    const found = canvases.flatMap((canvas) => {
      const still = placeholderStill(canvas);
      const alt = localize(canvas.label as any, language);
      return still ? [{ ...still, alt: alt.text, lang: alt.lang }] : [];
    });
    return direction === "right-to-left" || direction === "bottom-to-top"
      ? found.reverse()
      : found;
  }, [canvases, direction, placeholder, language]);
  /*
   * Open or closed is the reader's choice, and it holds as they move from view to view:
   * open one page, and the next opens too, with its still in view until it draws. Video
   * and sound are the exception, since opening one plays it: each starts at its poster.
   */
  const [imagesOpen, setImagesOpen] = useState(false);
  const [mediaOpenedFor, setMediaOpenedFor] = useState<string | null>(null);
  /*
   * A player shows its placeholder as its artwork until it plays, its Play in reach: the
   * placeholder never holds it back.
   */
  const showPlaceholder =
    !player &&
    stills.length > 0 &&
    (media ? mediaOpenedFor !== canvasKey : !imagesOpen);
  /*
   * Asked now, beside the placeholder's chunk, not after it: a still's `info.json` and the
   * resolver that reads it would otherwise wait for `Placeholder` to arrive and mount.
   * `fetchInfo` shares one request per service, so `resolveThumbnail` finds it under way.
   * The Canvas itself stays held back: its own `info.json` is asked when it opens.
   */
  const stillsRequest = options?.request;
  useEffect(() => {
    if (!showPlaceholder) return;
    void import("../../core/thumbnail");
    for (const { source } of stills)
      if (source.service)
        fetchInfo(source.service, { request: stillsRequest }).catch(() => {});
  }, [showPlaceholder, stills, stillsRequest]);
  /*
   * The view after this one, read ahead once this one is drawn, so turning to it draws at
   * once: its images' `info.json`, then their coarsest and middle levels, which the
   * renderer asks for only when every tile of this view is in (`prefetch`). Only where its
   * tiles would load as it is shown: never behind a placeholder still not yet opened (the
   * reader's choice, `imagesOpen`), nor for a recording, nor over this view's own still.
   */
  const aheadScene = useMemo(() => {
    if (!ahead?.length) return null;
    if (
      placeholder &&
      !imagesOpen &&
      ahead.some((canvas) => placeholderStill(canvas))
    )
      return null;
    const scene = canvasScene(ahead, direction, selections, {
      standIns: false,
    });
    if (scene.media.length) return null;
    const images = scene.images.filter(
      (image) => image.service && !image.hidden,
    );
    return images.length
      ? { images, world: union(scene.placements) ?? undefined }
      : null;
  }, [ahead, direction, selections, placeholder, imagesOpen]);
  useEffect(() => {
    if (status !== "ready" || showPlaceholder || held || !aheadScene) return;
    surface?.prefetch?.(aheadScene.images, { world: aheadScene.world });
  }, [surface, status, showPlaceholder, held, aheadScene]);
  /*
   * A lone media Canvas carries all its controls in the transport at the bottom: full
   * screen moves there, and the top cluster (and the scrim behind it) is shown only for a
   * `Choice` to pick from or information to read. Over a placeholder, only information.
   * A Canvas that paints nothing likewise, with nothing to zoom, turn or see full screen
   * (Mat, 2026-10-29).
   */
  const onlyInformation = (
    config: CanvasControlSet,
    { annotations = false, fullPage = false } = {},
  ): CanvasControlSet => ({
    ...config,
    zoom: false,
    rotation: false,
    reset: false,
    fullPage: fullPage && config.fullPage,
    annotations: annotations && config.annotations,
  });
  /*
   * Reached in full screen, a Canvas that paints nothing keeps full screen, and its way
   * out among its controls: it offers no way in, but never puts a reader out of it
   * (Mat, 2026-10-29).
   */
  const fullscreenExit = empty && withinFullscreen;
  /*
   * A host's own controls (the information panel's toggle) are kept wherever the cluster
   * would otherwise go: over a placeholder and over a lone video or sound, where Clover's
   * own image controls have no place, the cluster stays for them.
   */
  // Controls of the host's, as given: none for `{shown && <Control />}` while not shown.
  const hostControls = React.Children.toArray(children).length > 0;
  /*
   * Over a placeholder, the annotations menu stays too: a pick from it opens the Canvas
   * and frames the annotation there, as a pick from a list beside it does. Over a lone
   * video or sound, it lists those on the recording's time (Cookbook 0103). Map stays
   * as well, a place being information about the item as its annotations are: it opens
   * the place box over the placeholder or the recording, never the image (#438).
   */
  /*
   * The placeholder's toggle in the row, as the `i` and annotations are (Mat, 2026-11-01):
   * an image's, always. A video's is Play in the middle of its still, and once open, none
   * (Mat, 2026-11-01: "remove this", of its "Close player"): it plays on, its transport
   * its controls. The row is drawn for an image's alone where nothing else shows,
   * `controls={false}` too: it is the way in.
   */
  const cornerToggle = stills.length > 0 && !player && !media;
  // Behind the gate, the controls a placeholder leaves: there is nothing to move.
  const shownControls = !controlsConfig
    ? null
    : showPlaceholder || held
      ? captioned.length ||
        hostControls ||
        listedCount ||
        shownPlaces ||
        // A recording's chapters, offered over its still too.
        (media && chapters?.length)
        ? onlyInformation(controlsConfig, { annotations: true })
        : null
      : mediaOnly || empty
        ? choices.length ||
          captioned.length ||
          hostControls ||
          listedCount ||
          shownPlaces ||
          // A recording's chapters, listed by a control of its own (`ChaptersMenu`).
          (media && chapters?.length) ||
          (fullscreenExit && controlsConfig.fullPage)
          ? onlyInformation(controlsConfig, {
              annotations: true,
              fullPage: fullscreenExit,
            })
          : null
        : controlsConfig;
  /*
   * No overview of a video, which the navigator cannot draw playing. Sound keeps it for
   * an accompanying image it can be moved around, and has none otherwise.
   */
  const showNavigator =
    navigator &&
    !showPlaceholder &&
    !held &&
    (media
      ? media.kind === "audio" && !mediaOnly && baseImages.length > 0
      : true);
  /*
   * Where the video sits: fitted inside its target at its own aspect once `MediaBody`
   * knows its frame size (`onFit`), and its target until then.
   */
  const [fitted, setFitted] = useState<Rect | null>(null);
  const videoPlacement = media ? (fitted ?? media.placement) : null;
  /*
   * An animation's frames that are not images (Cookbook 0489: a video in a region, and
   * text), made by `FrameAnimation` and drawn in the scene as itself, shown with its frame.
   */
  const [frameItems, setFrameItems] = useState<SceneImage[]>(NO_ITEMS);
  const images = useMemo<SceneImage[]>(() => {
    const withVideo =
      media?.kind === "video" && mediaElement && videoPlacement
        ? [
            ...baseImages,
            {
              id: media.id,
              placement: videoPlacement,
              width: videoPlacement.width,
              height: videoPlacement.height,
              media: { element: mediaElement },
            },
          ]
        : baseImages;
    return frameItems.length ? [...withVideo, ...frameItems] : withVideo;
  }, [baseImages, media, mediaElement, videoPlacement, frameItems]);
  // A lone video is framed by the video itself, so it fills the Body.
  const world =
    mediaOnly && media?.kind === "video" && fitted
      ? fitted
      : scene
        ? union(scene.placements)
        : null;
  // Every field matters (a new region is a new picture), so compare them all. An element
  // does not serialize, so the media item's presence stands in for it.
  const imagesKey = JSON.stringify([
    baseImages,
    world,
    images.length !== baseImages.length && [media?.id, videoPlacement],
    frameItems.map((item) => item.id),
  ]);
  const shownCanvases = useRef<string | null>(null);
  /** Back at the placeholder since last drawn: reopening frames the Canvas afresh. */
  const placeholderShown = useRef(false);
  /** A move's scene, asked to be framed, is not placed yet. */
  const framing = useRef(false);
  const togglePlaceholder = () => {
    if (media) setMediaOpenedFor(showPlaceholder ? canvasKey : null);
    else setImagesOpen(showPlaceholder);
    // Closed, the pick is let go: nothing of it shows, and pressing it again reopens.
    if (!showPlaceholder) releaseAnnotation();
  };
  /*
   * A chapter picked (`ChaptersMenu`): there at once, or, over the placeholder's still,
   * the recording opened and taken there as its element arrives.
   */
  const pendingChapter = useRef<number | null>(null);
  const goToChapter = (start: number) => {
    if (mediaElement && !showPlaceholder) {
      mediaElement.currentTime = start;
      return;
    }
    pendingChapter.current = start;
    if (showPlaceholder) togglePlaceholder();
  };
  useEffect(() => {
    if (!mediaElement || pendingChapter.current === null) return;
    mediaElement.currentTime = pendingChapter.current;
    pendingChapter.current = null;
  }, [mediaElement]);
  /*
   * The viewport always has a name: the given label, else the first Canvas's or body's,
   * else a generic one, each with its language. Not as a `lang` on the viewport, which
   * holds the hotspots: a name in another language is a hidden element's.
   */
  const firstBody = Array.isArray(body) ? body[0] : body;
  const ownName = [label, canvases?.[0]?.label, firstBody?.label]
    .map((value) => localize(value as any, language))
    .find((value) => value.text);
  // A player's second line: what it is part of, where that is not its own name again.
  const partOfName = useMemo(() => {
    const name = localize(partOf as any, language);
    return name.text && name.text !== ownName?.text ? name : undefined;
  }, [partOf, language, ownName?.text]);
  const viewportName = useContainerName(
    ownName?.text || t("canvasImage"),
    ownName ? ownName.lang : root.langOf("canvasImage"),
    false,
    root.hostLanguage,
  );
  /*
   * The viewport says that it can be operated, and how (WCAG 4.1.2): a role description
   * over its `img` or `group` role, and its keys, in `aria-keyshortcuts` and in words in
   * its description. The camera's keys where the reader can move it, and media's where
   * there is media; none behind a placeholder, where no key does anything. An attribute
   * cannot carry a language, so the role keeps its own name where Clover's interface strings are
   * not in the page's language (WCAG 3.1.2).
   */
  const said = ({ description, keys }: typeof CAMERA_KEYS) => ({
    keys,
    text: t(description),
    lang: root.langOf(description),
  });
  const viewportKeys =
    showPlaceholder || held
      ? []
      : [
          // A layout's own keys in place of the camera's (`viewportKeys`).
          ...(layoutKeys
            ? [
                {
                  keys: layoutKeys.shortcuts,
                  text: layoutKeys.description,
                  lang: layoutKeys.lang,
                },
              ]
            : navigable
              ? [said(CAMERA_KEYS)]
              : []),
          ...(media ? [said(MEDIA_KEYS)] : []),
          ...(hasAnnotations ? [said(ANNOTATION_KEYS)] : []),
          ...(model.hasText ? [said(TEXT_KEYS)] : []),
        ];
  const keysId = `keys-${instance}`;
  const roleDescription =
    navigable &&
    !showPlaceholder &&
    !held &&
    !root.langOf("canvasRoleDescription")
      ? t("canvasRoleDescription")
      : undefined;
  const hasCaption = Boolean(shownControls) && captioned.length > 0;
  // The captioned Canvases' labels name the figure, whether or not the caption is open.
  const figureLabel = hasCaption
    ? captioned
        .map((canvas, index) =>
          localize(canvas.label as any, language).text
            ? captionLabelId(captionId, index)
            : null,
        )
        .filter(Boolean)
        .join(" ") || undefined
    : undefined;

  /*
   * The Canvases the renderer has laid out, with their placements: set when it reports a
   * new layout (`open`, `change`), so the handle's Canvas-coordinate methods never use the
   * placements of Canvases that are still loading.
   */
  const latestScene = useRef({ canvases, scene, canvasKey });
  latestScene.current = { canvases, scene, canvasKey };
  const drawnScene = useRef<{
    key: string | null;
    canvases: NonNullable<CloverCanvasProps["canvases"]>;
    placements: Rect[];
  } | null>(null);
  const markDrawn = useCallback(() => {
    framing.current = false;
    const { canvases, scene, canvasKey } = latestScene.current;
    drawnScene.current =
      canvases && scene && shownCanvases.current === canvasKey
        ? { key: canvasKey, canvases, placements: scene.placements }
        : null;
  }, []);
  /*
   * Whether the Canvases handed over are the ones drawn. On a move, the last view goes at
   * once (`flushed`, below) and the next one's hotspots and a pick's framing wait for its
   * first tiles, so none is laid over an empty Body, and the camera moves in the scene it
   * will end in: the spread fitted first, then the annotation (`sceneVersion` is bumped
   * as the new scene is drawn).
   */
  const drawn = !canvases || drawnScene.current?.key === canvasKey;

  /*
   * Where it is, as a content state (`onContentStateChange`), read as it settles: the
   * Canvas filling most of the view within its Manifest, and the region in view or its
   * media's time. Only for Canvases it is handed (loaded, or its Root's): what `src` and
   * `body` paint has no Canvas to name. Nothing while the next Manifest loads.
   */
  const contentStateChanged = useContentStateOutput(() => {
    const shown = drawnScene.current;
    const surface = surfaceRef.current;
    if (!shown || manifestId === "loading") return null;
    const time =
      mediaElement && mediaElement.currentTime > 0
        ? mediaElement.currentTime
        : null;
    const region =
      !time && surface && hasCamera(surface)
        ? canvasRegion(surface.getBounds(), shown.canvases, shown.placements)
        : null;
    const canvas =
      shown.canvases.find((each) => each.id === region?.canvasId) ??
      shown.canvases[0];
    if (!canvas) return null;
    // The writer as the page first asks, and the place reported once it is here.
    if (!writeContentState) {
      void loadContentState().then(() => contentStateChanged());
      return null;
    }
    return writeContentState({
      manifestId,
      canvasId: canvas.id,
      type: canvas.type,
      region: region && {
        x: region.rect.x,
        y: region.rect.y,
        w: region.rect.width,
        h: region.rect.height,
      },
      time,
    });
  }, onContentStateChange);
  useEffect(
    () => watchMedia(mediaElement, contentStateChanged),
    [mediaElement, contentStateChanged],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const surface = makeSurface(host, optionsRef.current);
    const renderer = hasCamera(surface) ? surface : null;
    surfaceRef.current = surface;
    setSurface(surface);
    surface.setDismiss(releaseAnnotation);
    const readLimits = () => {
      if (!renderer) return;
      const next = renderer.viewLimits();
      setViewLimits((last) =>
        last.atMax === next.atMax &&
        last.atMin === next.atMin &&
        last.atHome === next.atHome
          ? last
          : next,
      );
    };

    const offOpen = surface.on("open", () => {
      readLimits();
      setCleared(false);
      markDrawn();
      contentStateChanged();
      setStatus("ready");
      setSceneVersion((v) => v + 1);
      if (!renderer) return;
      onReadyRef.current?.(
        canvasHandle(
          renderer,
          () => drawnScene.current,
          (id) => modelRef.current.zoomTo(id),
        ),
      );
    });
    const offChange = surface.on("change", () => {
      readLimits();
      setCleared(false);
      markDrawn();
      contentStateChanged();
      setStatus("ready");
      setSceneVersion((v) => v + 1);
    });
    /*
     * An image under a probe waits for access (`AccessError`, which carries what the gate
     * reads), which is no failure: the gate says what it takes. Any other error is one.
     */
    const offError = surface.on("error", (errors) => {
      const reasons: unknown[] = Array.isArray(errors) ? errors : [errors];
      const waiting = reasons.filter(isAccessError);
      if (waiting.length)
        setFound((last) => {
          const added = waiting.filter(
            ({ address, image }) =>
              !last.some(
                (each) => each.address === address && each.image === image,
              ),
          );
          return added.length ? [...last, ...added] : last;
        });
      if (waiting.length < reasons.length && !surface.isOpen)
        setStatus("error");
    });
    const offUnloadable = surface.on("unloadable", (failed) =>
      setUnloadable(Boolean(failed)),
    );
    const offHint = surface.on("hint", (kind) =>
      showHint(kind as GestureHintKind),
    );
    const offViewport = surface.on("viewport", () => {
      readLimits();
      if (renderer) onViewportChangeRef.current?.(renderer.getBounds());
      contentStateChanged();
    });

    return () => {
      offOpen();
      offChange();
      offError();
      offUnloadable();
      offViewport();
      offHint();
      surface.dispose();
      surfaceRef.current = null;
      // The handle a host keeps says no more of it, nor takes a region for the next view.
      drawnScene.current = null;
      setSurface(null);
    };
    // A new instanceId is a new viewer; nothing else remounts the surface
    // (`makeSurface` is a module's, and `hostRef`, `releaseAnnotation`, `markDrawn`,
    // `showHint` and `contentStateChanged` are stable).
  }, [
    hostRef,
    instanceId,
    makeSurface,
    releaseAnnotation,
    markDrawn,
    showHint,
    contentStateChanged,
  ]);

  useEffect(() => {
    if (!renderer || !navigatorElement) return;
    return renderer.attachNavigator(navigatorElement);
  }, [renderer, navigatorElement]);

  // Held still over nothing: no drag, wheel, pinch or key moves the camera.
  useEffect(() => {
    if (!surface || !empty) return;
    surface.setGestures({ navigable: false });
    return () => surface.setGestures({});
  }, [surface, empty]);

  /*
   * Its way out goes with full screen: focus on it goes to the viewport, never to the page
   * (WCAG 2.4.3).
   */
  useKeptFocus(
    [fullscreenExit],
    !fullscreenExit &&
      hasFocus(
        hostRef.current?.ownerDocument.getElementById(`fullPage-${instance}`),
      ),
    () => hostRef.current,
  );
  /*
   * A recording's Chapters go with them, or with the whole row where the next has nothing
   * else it would show: focus on its control goes to Play, as the transport's own controls
   * hand it on (WCAG 2.4.3).
   */
  useKeptFocus(
    [media && chapters?.length],
    hasFocus(
      hostRef.current?.ownerDocument.getElementById(`chapters-${instance}`),
    ),
    () =>
      hostRef.current?.parentElement?.querySelector<HTMLElement>(
        '.clover-canvas-transport :is([data-button="play"], [data-button="pause"])',
      ),
  );

  /*
   * Another view: the last one's pictures go at once, before the next one's are asked for
   * (Mat, 2026-11-06: "the same should happen between canvases too"). From the frame the
   * view moves on, nothing of the Canvas left shows: the Body's background and the
   * loading mark, the next Canvas's placeholder still where it has one, then its own
   * pictures as they arrive. A Choice picked, or an animation's frame, is the same Canvas
   * and stays a swap (`setImages`), the last picture up until the next is in.
   */
  const flushed = useRef(false);
  useIsomorphicLayoutEffect(() => {
    if (shownCanvases.current === null || shownCanvases.current === canvasKey)
      return;
    surfaceRef.current?.clear();
    drawnScene.current = null;
    flushed.current = true;
    setFound(NO_FOUND);
    setStatus("loading");
  }, [canvasKey]);

  /*
   * Access let go (a logout, a token's life over): what was drawn goes at once, as for
   * another view, and nothing more is asked for until it is granted again.
   */
  const wasHeld = useRef(held);
  useIsomorphicLayoutEffect(() => {
    if (held === wasHeld.current) return;
    wasHeld.current = held;
    if (!held) return;
    surfaceRef.current?.clear();
    drawnScene.current = null;
    flushed.current = true;
    setStatus("loading");
  }, [held]);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (showPlaceholder) placeholderShown.current = true;
    if (!surface || !nearViewport || showPlaceholder || held) return;
    const moved =
      flushed.current ||
      (shownCanvases.current !== null && shownCanvases.current !== canvasKey);
    // Loading until it is drawn: at first, and again whenever the view moves on.
    if (!surface.isOpen || moved) setStatus("loading");
    /*
     * Framed afresh until the move's scene is placed (`markDrawn`): a call before then
     * (the last view's media element let go, a Choice picked) supersedes the one that
     * framed it, and would otherwise keep the last view's camera, a video's zoom over a
     * picture of another size (Document's first picture after its videos).
     */
    if (moved) framing.current = true;
    const fit =
      mediaOnly ||
      (placeholderShown.current && surface.isOpen) ||
      framing.current;
    shownCanvases.current = canvasKey;
    placeholderShown.current = false;
    flushed.current = false;
    surface.setImages(images, { world: world ?? undefined, fit });
    // `imagesKey` stands in for `images`, whose identity changes on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    imagesKey,
    instanceId,
    mediaElement,
    nearViewport,
    showPlaceholder,
    held,
  ]);

  // Another Manifest: the last one's images go at once, before the next is drawn.
  const shownManifest = useRef(manifestId);
  /* Cleared for another Manifest: nothing of the last one shows, its placeholder included. */
  const [cleared, setCleared] = useState(false);
  useIsomorphicLayoutEffect(() => {
    if (manifestId === shownManifest.current) return;
    shownManifest.current = manifestId;
    surfaceRef.current?.clear();
    setCleared(true);
    setFound(NO_FOUND);
    setStatus("loading");
  }, [manifestId]);

  /*
   * Loading, shown: images on their way to a Body in view, not behind a still, or the
   * next Manifest on its way, nothing yet to draw. A Canvas that paints none (sound
   * alone) has nothing to wait for, so never says so.
   */
  const loading =
    status === "loading" &&
    (images.length > 0 || manifestId === "loading") &&
    nearViewport &&
    !showPlaceholder &&
    !(held && gateShown);

  return (
    <HostLanguageContext.Provider value={root.hostLanguage}>
      <figure
        aria-labelledby={figureLabel}
        className={join("clover-canvas", className)}
        data-testid="clover-canvas"
        data-status={status}
        {...highContrastProps(contrast)}
        data-unloadable={unloadable || undefined}
        data-has-navigator={showNavigator}
        data-fullscreen={isFullscreen}
        data-exit={exitShown || undefined}
        data-controls={
          fades ? (controlsVisible ? "visible" : "hidden") : undefined
        }
        data-media={painted}
        data-recording={media ? "" : undefined}
        data-player={player ? "" : undefined}
        data-animated={animated ? "" : undefined}
        data-navigable={navigable}
        data-place={placeSwapped ? "swapped" : undefined}
        data-placeholder={
          stills.length && !player ? showPlaceholder : undefined
        }
        ref={root.ref}
        onKeyDown={(event) => {
          /*
           * Escape closes the open caption from anywhere in the figure, leaving focus
           * where it is, so a hotspot or control it covers comes back into sight without
           * moving focus (WCAG 2.4.11). Inside the caption, its own handler takes it.
           */
          if (
            event.key === "Escape" &&
            isCaptionOpen &&
            !event.defaultPrevented
          ) {
            // It closes, and nothing around it: not the Gallery's Lightbox, which heeds it.
            event.preventDefault();
            closeCaption(false);
            return;
          }
          /*
           * Escape lets go of the picked annotation, as a click off it does, unless a menu
           * is open (Escape closes that first), and nothing around it closes as well.
           */
          if (
            event.key === "Escape" &&
            !event.defaultPrevented &&
            !event.currentTarget.querySelector(".clover-canvas-menu") &&
            releaseAnnotation()
          ) {
            event.preventDefault();
            return;
          }
          /*
           * The Canvas's keys work from its own controls too, as their popovers say; not
           * while a map fills the Body, the view then, whose keys are its own (its + and -
           * would zoom the Canvas put away under it too).
           */
          if (!placeSwapped) forwardShortcut(event, hostRef.current);
        }}
        /*
         * Geometry inline: the Body fills its box with or without the stylesheet. Its
         * own stacking context, so the viewport can lie beneath everything else in it.
         */
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          margin: 0,
          overflow: "hidden",
          isolation: "isolate",
        }}
      >
        {/*
          A dark wash behind the controls over a video or a recording, so they read over a
          bright frame; none over an image (Mat, 2026-11-01: "remove the shadow/scrim on
          canvas for images. keep it still for video"), its controls on their own fill.
        */}
        {(shownControls || showNavigator) && media && (
          <div className="clover-canvas-scrim" aria-hidden="true" />
        )}
        {videoFades && (
          <Suspense fallback={null}>
            <ControlsFade
              element={wrapperElement}
              hideDelay={options?.hideDelay}
              picture={hostRef}
              onChange={setVideoVisible}
            />
          </Suspense>
        )}
        {/* Revealed while this Canvas is full screen, or first in its Root that is. */}
        <ExitFullscreen hidden={!exitShown} />
        {surface && (shownControls || cornerToggle) && (
          <Controls
            renderer={renderer}
            instance={instance}
            config={shownControls ?? NO_CONTROLS}
            controlButtons={controlButtons}
            limits={viewLimits}
            placeholderIsMore={cornerToggle && !media}
            chapters={media ? chapters : undefined}
            mediaElement={mediaElement}
            onChapter={goToChapter}
            overStill={Boolean(media) && showPlaceholder}
            request={options?.request}
            placeholder={
              cornerToggle && (
                <Suspense fallback={null}>
                  <PlaceholderToggle
                    instance={instance}
                    media={Boolean(media)}
                    active={showPlaceholder}
                    onToggle={togglePlaceholder}
                    more={
                      !!controlsConfig &&
                      (controlsConfig.zoom ||
                        controlsConfig.rotation ||
                        controlsConfig.reset ||
                        controlsConfig.fullPage)
                    }
                  />
                </Suspense>
              )
            }
            fit={!surfaceFades}
            more={collapseControls}
            choices={showPlaceholder || held ? [] : choices}
            selections={selections}
            onSelect={selectChoice}
            annotations={model.menu}
            annotationNumbers={model.numbers}
            hiddenPages={model.hiddenPages}
            onPageVisibilityChange={model.setPagesVisible}
            selectedAnnotation={model.selected}
            onAnnotationSelect={(annotation, play) => {
              bringBack();
              model.select(annotation, play);
            }}
            onAnnotationActivate={model.activate}
            canvases={canvases}
            mapped={Boolean(controlsConfig?.map && shownPlaces?.canvases)}
            captionId={hasCaption ? captionId : undefined}
            captionOpen={isCaptionOpen}
            onCaptionToggle={() => setCaptionOpen((open) => !open)}
            placeId={shownPlaces ? placeId : undefined}
            placeOpen={placeOpen}
            away={placeSwapped && (swappedBox !== askedId || askedReady)}
            onPlaceToggle={() => {
              setPlaceShown(true);
              setPlaceOpen((open) => !open);
            }}
            language={language}
            logOuts={showPlaceholder || held ? undefined : logOuts}
          >
            {shownControls && children}
          </Controls>
        )}
        {showNavigator && (
          <div
            ref={setNavigatorElement}
            className="clover-canvas-navigator"
            data-testid="clover-canvas-navigator"
            aria-hidden="true"
          />
        )}
        <div
          ref={hostRef}
          className="clover-canvas-viewport"
          /*
           * Geometry inline, so the Body holds its size without the stylesheet. Beneath
           * the rest of the figure, so without it the controls, laid out in the flow
           * over the picture, still take their presses (WCAG 2.5.8). Nor does the figure
           * cut off the browser's own focus ring there (WCAG 2.4.7): `--clover-ring-room`,
           * nothing with any of Clover's stylesheets (`scale.css`), whose ring lies inside.
           */
          style={{
            position: "absolute",
            inset: "var(--clover-ring-room, 6px)",
            overflow: "hidden",
            zIndex: -1,
          }}
          data-testid="clover-canvas-viewport"
          /*
           * An `img` role makes its children presentational, which would hide annotation
           * buttons from assistive technology. With hotspots it is a named group instead.
           */
          role={hasAnnotations ? "group" : "img"}
          aria-roledescription={roleDescription}
          {...viewportName.props}
          aria-describedby={viewportKeys.length ? keysId : undefined}
          aria-keyshortcuts={
            viewportKeys.map(({ keys }) => keys).join(" ") || undefined
          }
          aria-busy={loading}
          tabIndex={0}
        />
        {viewportName.node}
        {viewportKeys.length > 0 && (
          <span id={keysId} style={visuallyHidden}>
            {viewportKeys.map(({ text, lang }, index) => (
              <React.Fragment key={index}>
                {index > 0 && " "}
                <span {...languageProps(lang)}>{text}</span>
              </React.Fragment>
            ))}
          </span>
        )}
        {/* Nothing it paints could be loaded: said in the middle of the Body. */}
        <BodyUnloadable
          kind="image"
          shown={unloadable && !showPlaceholder && !held}
        />
        <GestureHint kind={hint} />
        {/*
         * A Canvas that paints nothing shows its name in the middle of its Body, as a Body
         * that could not load says so: its label, else its Manifest's, and nothing where
         * neither has one. For the eye alone: the viewport carries the same name.
         */}
        {empty && !showPlaceholder && ownName?.text && (
          <BodyNote text={ownName.text} lang={ownName.lang || undefined} />
        )}
        {/*
         * Sound with no picture of its own, nor one shown for it, names itself in its
         * empty Body (Mat, 2026-10-23: "label these"), for the eye alone: the viewport
         * already carries the name.
         */}
        {media?.kind === "audio" &&
          !player &&
          baseImages.length === 0 &&
          !showPlaceholder &&
          ownName?.text && (
            <p
              className="clover-canvas-sound-label"
              aria-hidden="true"
              {...languageProps(ownName.lang || undefined)}
            >
              {ownName.text}
            </p>
          )}
        {stills.length > 0 && !player && (
          <Suspense fallback={null}>
            <Placeholder
              instance={instance}
              stills={stills}
              vertical={
                direction === "top-to-bottom" || direction === "bottom-to-top"
              }
              media={Boolean(media)}
              active={showPlaceholder}
              lingering={status === "loading" && !cleared}
              onToggle={togglePlaceholder}
              request={options?.request}
            />
          </Suspense>
        )}
        {surface && media && nearViewport && !showPlaceholder && !held && (
          <Suspense fallback={null}>
            {/*
             * Not keyed by the media: from one recording to the next (auto-advance), the
             * transport stays, and so does the keyboard focus on it (WCAG 2.4.3).
             */}
            <MediaBody
              media={media}
              request={options?.request}
              fillable={fillable}
              surface={surface}
              instance={instance}
              onElement={handleMediaElement}
              onFit={setFitted}
              onCaptionChange={onCaptionChange}
              caption={caption}
              navigable={navigable}
              fullscreen={mediaOnly && Boolean(controlsConfig?.fullPage)}
              // Inside full screen, the Canvas's or its Root's: the way out to name.
              isFullscreen={withinFullscreen}
              onEnded={onEnded}
              chapters={chapters}
              highlightedChapter={highlightedChapter}
              onChapterHighlight={onChapterHighlight}
              autoPlay={
                !player &&
                stills.length > 0 &&
                model.quietlyOpened !== canvasKey
              }
              language={language}
              timed={model.timed}
              marked={model.placed}
              selectedAnnotation={model.selected}
              onAnnotationSelect={hasAnnotations ? model.select : undefined}
              onAnnotationActivate={model.activate}
              player={
                player && canvases
                  ? {
                      canvas: canvases[0],
                      title: ownName,
                      partOf: partOfName,
                    }
                  : undefined
              }
            />
          </Suspense>
        )}
        {renderer &&
          animated &&
          scene?.frames[frameKey(animated)] &&
          !showPlaceholder &&
          !held && (
            <Suspense fallback={null}>
              <FrameAnimation
                key={animated.id}
                renderer={renderer}
                frames={frames}
                byFrame={scene.frames[frameKey(animated)]}
                animationKey={animated.id}
                sceneVersion={sceneVersion}
                autoplay={options?.animation?.autoplay}
                loop={options?.animation?.loop}
                onEnded={onEnded}
                language={language}
                duration={Number((animated as { duration?: number }).duration)}
                canvas={animated}
                place={scene.placements[canvases!.indexOf(animated)]}
                onItems={setFrameItems}
              />
            </Suspense>
          )}
        {/* The annotations' state, and the hotspots it draws (`AnnotationState`). */}
        {hotspots && annotated.current && (
          <hotspots.AnnotationState
            given={props}
            selections={selections}
            scene={scene}
            renderer={renderer}
            sceneVersion={sceneVersion}
            drawn={drawn}
            media={media}
            mediaElement={mediaElement}
            showPlaceholder={showPlaceholder || held}
            canvasKey={canvasKey}
            openImages={setImagesOpen}
            openMedia={setMediaOpenedFor}
            host={hostRef}
            onModel={setAnnotationModel}
            asked={props.askedAnnotation}
            refind={props.refind ?? 0}
          />
        )}
        {loading && <Loading overlay />}
        {/*
         * What access to its images takes, over the Body, while it is held for it (IIIF
         * Authorization Flow 2.0): loaded with the first image found under a probe.
         */}
        {guarded.length > 0 && (
          <Suspense fallback={null}>
            <AccessGate
              guarded={guarded}
              services={services}
              request={options?.request}
              shown={!showPlaceholder && held}
              language={language}
              onShown={setGateShown}
              onGranted={focusView}
              onLogOuts={reportLogOuts}
            />
          </Suspense>
        )}
        {/*
         * A place asked for from Annotations, else the picked annotation's place: one box,
         * so its map stays as one gives way to the other, only what is chosen changing (Mat,
         * 2026-11-26). Inside a Root, the Root's map (`asked`, null for a pick).
         */}
        {(asked || pickedPlace) && (
          <Suspense fallback={null}>
            <PlaceBox
              cooperative={options?.gestures?.cooperative}
              id={placedId}
              open={asked ? true : pickOpen}
              swapped={placeSwapped && swappedBox === placedId}
              onSwap={() => swapPlace(placedId)}
              onClose={asked ? closeAsked : closePick}
              // A pick's, once it has gone, the Canvas back in sight.
              returnFocus={asked ? undefined : pickedPlace!.id}
              // Its place among the view's, with the view's georeferenced images under them.
              feature={null}
              annotations={viewAnnotations}
              picked={model.selected}
              canvases={places?.canvases}
              owner={canvases?.[0]}
              name={asked ? undefined : pickedPlace!.name}
              asked={asked ?? null}
              onReady={setAskedReady}
              language={language}
              request={options?.request}
            />
          </Suspense>
        )}
        {shownPlaces && placeShown && (
          <Suspense fallback={null}>
            <PlaceBox
              cooperative={options?.gestures?.cooperative}
              id={placeId}
              open={placeOpen}
              swapped={placeSwapped && swappedBox === placeId}
              onSwap={() => swapPlace(placeId)}
              onClose={closePlace}
              returnFocus={`place-${instance}`}
              feature={shownPlaces.feature}
              annotations={viewAnnotations}
              picked={model.selected}
              canvases={shownPlaces.canvases}
              owner={canvases?.[0]}
              name={shownPlaces.name}
              language={language}
              request={options?.request}
            />
          </Suspense>
        )}
        {/* Last, as a `<figcaption>` must be first or last in its `<figure>`. */}
        {hasCaption && (
          <Caption
            id={captionId}
            canvases={captioned}
            comments={comments}
            open={isCaptionOpen}
            onClose={closeCaption}
            language={language}
          />
        )}
      </figure>
    </HostLanguageContext.Provider>
  );
};

/** Whether a rectangle in a Canvas's own coordinates is all of it. */
const isAllOf = (
  { width = 0, height = 0 }: { width?: number; height?: number },
  rect: Rect,
) =>
  rect.x <= 0 &&
  rect.y <= 0 &&
  rect.x + rect.width >= width &&
  rect.y + rect.height >= height;

/**
 * The handle `onReady` hands a host: the renderer's camera and coordinate methods, plus
 * what only the component knows, such as which annotation has which hotspot. Delegates
 * rather than exposing the renderer itself.
 */
function canvasHandle(
  renderer: CanvasRenderer,
  drawn: () => {
    canvases: NonNullable<CloverCanvasProps["canvases"]>;
    placements: Rect[];
  } | null,
  zoomToAnnotation: (id: string) => boolean,
): CanvasHandle {
  return {
    fitCanvasRect(canvasId, rect, immediate) {
      const scene = drawn();
      const index = scene?.canvases.findIndex((c) => c.id === canvasId) ?? -1;
      if (!scene || index === -1) return false;
      const canvas = scene.canvases[index];
      // All of one shown alone is home, with none of a region's room around it.
      if (scene.canvases.length === 1 && isAllOf(canvas, rect)) {
        renderer.home(immediate);
        return true;
      }
      // Whole as the view changes size, until it is moved: a phone turned, or full screen.
      renderer.fitBounds(
        canvasRectToWorld(canvas, scene.placements[index], rect),
        immediate,
        undefined,
        true,
      );
      return true;
    },
    getCanvasRegion() {
      const scene = drawn();
      if (!scene) return null;
      return canvasRegion(
        renderer.getBounds(),
        scene.canvases,
        scene.placements,
      );
    },
    get backendKind() {
      return renderer.backendKind;
    },
    get atHome() {
      return renderer.isAtHome;
    },
    fitBounds: (bounds, immediate) => renderer.fitBounds(bounds, immediate),
    fitItemRect: (index, rect, immediate) =>
      renderer.fitItemRect(index, rect, immediate),
    itemRectToWorld: (index, rect) => renderer.itemRectToWorld(index, rect),
    getBounds: () => renderer.getBounds(),
    getHomeBounds: () => renderer.getHomeBounds(),
    getCamera: () => renderer.getCamera(),
    home: (immediate) => renderer.home(immediate),
    zoomBy: (factor, at, animate) => renderer.zoomBy(factor, at, animate),
    panBy: (dx, dy, animate) => renderer.panBy(dx, dy, animate),
    setRotation: (degrees, immediate) =>
      renderer.setRotation(degrees, immediate),
    getRotation: () => renderer.getRotation(),
    rotateBy: (degrees) => renderer.rotateBy(degrees),
    worldToScreenPoint: (point) => renderer.worldToScreenPoint(point),
    screenToWorldPoint: (point) => renderer.screenToWorldPoint(point),
    on: (event, listener) => renderer.on(event, listener),
    zoomToAnnotation,
  };
}

const NO_FRAMES: AnimationFrame[] = [];
const NO_ITEMS: SceneImage[] = [];

/**
 * Painting bodies (or plain sources) as scene images. A body with an image service is
 * tiled from that service, with `body.id` as the fallback should the service fail; one
 * without is drawn as the static image it is.
 */
export function toSceneImages(
  body: CloverCanvasProps["body"],
  src: CloverCanvasProps["src"],
  isTiledImage = false,
): SceneImage[] {
  const bodies = Array.isArray(body) ? body : body ? [body] : [];
  if (bodies.length) {
    return bodies
      .map((resource, index): SceneImage | null => {
        const service = findImageServiceId(resource.service);
        if (!service && !resource.id) return null;
        return {
          id: `${index}:${resource.id ?? service}|${resource.region ?? ""}`,
          service,
          url: resource.id,
          width: resource.width,
          height: resource.height,
          region: resource.region,
        };
      })
      .filter((image): image is SceneImage => image !== null);
  }

  const sources = Array.isArray(src) ? src : src ? [src] : [];
  return sources.filter(Boolean).map((uri, index) => ({
    id: `${index}:${uri}`,
    ...(isTiledImage ? { service: uri } : { url: uri }),
  }));
}

/**
 * The visible part of whichever Canvas fills most of `bounds`, in that Canvas's own
 * coordinates and clipped to it: a region ready for `xywh=`.
 */
export function canvasRegion(
  bounds: Rect,
  canvases: NonNullable<CloverCanvasProps["canvases"]>,
  placements: Rect[],
): { canvasId: string; rect: Rect } | null {
  let best: { index: number; area: number; clip: Rect } | null = null;
  placements.forEach((place, index) => {
    const x = Math.max(bounds.x, place.x);
    const y = Math.max(bounds.y, place.y);
    const width = Math.min(bounds.x + bounds.width, place.x + place.width) - x;
    const height =
      Math.min(bounds.y + bounds.height, place.y + place.height) - y;
    if (width <= 0 || height <= 0) return;
    const area = width * height;
    if (!best || area > best.area) {
      best = { index, area, clip: { x, y, width, height } };
    }
  });
  if (!best) return null;
  const { index, clip } = best as { index: number; clip: Rect };
  const canvas = canvases[index];
  const place = placements[index];
  const size = canvasSize(canvas);
  const kx = size.width / place.width;
  const ky = size.height / place.height;
  return {
    canvasId: canvas.id,
    rect: {
      x: Math.round((clip.x - place.x) * kx),
      y: Math.round((clip.y - place.y) * ky),
      width: Math.round(clip.width * kx),
      height: Math.round(clip.height * ky),
    },
  };
}

export default CanvasView;
