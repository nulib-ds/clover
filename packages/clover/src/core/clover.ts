import {
  type AnnotationEntry,
  type AnnotationSet,
  findEntry,
  manifestOfAnnotation,
  paintsLayers,
  selectDrawnSets,
  selectHiddenSets,
  readPage,
} from "./annotation-sets";
import type { AnnotationsInput } from "./annotation-collection";
import {
  type ContentStateOutput,
  type ContentTargets,
  type Target,
  buildContentState,
} from "./content-state";
import {
  type IIIFContent,
  fetchResource,
  loadContent,
  loadManifest,
} from "./load";
import { embedPage, fetchPage, referencedPages } from "./pages";
import type { Presentation4Collection, Manifest } from "./presentation";
import type { CloverRequest } from "./request";
import {
  canvasOfView,
  isInView,
  selectPosition,
  selectCanvas,
  selectSequence,
  selectStart,
  selectVisibleCanvases,
} from "./selectors";
import {
  SEARCH_SET_ID,
  type SearchHit,
  searchServiceOf,
} from "./search-service";
import { type Channel, type Store, createChannel, createStore } from "./store";
import { type SequenceBehavior, resolveBehavior } from "./sequence";
import { asArray } from "../lib/asArray";

/**
 * One Clover: what a `Root` owns. Framework-free, so it can be tested — and driven —
 * without React.
 *
 * The store holds only what parts render from. Everything that changes per frame (the
 * viewport) or per tick (media time) goes through channels, so panning or playback
 * re-renders nothing that has not asked to hear about it.
 */

export type CloverStatus = "idle" | "loading" | "ready" | "error";

export interface CloverState {
  status: CloverStatus;
  error: Error | null;
  /**
   * The Manifest shown, in Presentation 4. Null from the moment another is asked for
   * (`load`, a Collection's member, a content state's target) until it arrives: nothing
   * of the last one shows while the next loads (Mat, 2026-11-06).
   */
  manifest: Manifest | null;
  /**
   * What was asked for while it loads, by the id it was asked by: a Collection's member,
   * a target's Manifest. What marks the current member (`selectShownId`) reads it until
   * the Manifest arrives, so the choice holds, and a step from it steps from there; and
   * after it fails, so the member the error is for is the one to try again.
   */
  opening: string | null;
  /** The Collection it was reached through, if any. */
  collection: Presentation4Collection | null;
  /**
   * Whether the content was that Collection (or a content state opening it): the Manifest
   * shown is one of its members, which the reader moves between. False for a Collection
   * read only from the Manifest's `partOf` (`openCollection`), and for no Collection.
   */
  throughCollection: boolean;
  /** The Canvas the reader is on: the first of the view that shows it. */
  canvasId: string | null;
  /**
   * Where to go once the view is drawn: a region, a time, a page of a PDF. Consumed once
   * applied.
   */
  target: Target | null;
  /** The annotation picked, from a list or its hotspot; the Canvas frames it. */
  annotationId: string | null;
  /**
   * That annotation while a Canvas is still to go to it: from when it is picked until the
   * view leaves its Canvas, or is told to `stay`. After that it is only marked, picked
   * still, so a page come back to shows whole.
   */
  asked: AnnotationEntry | null;
  /** Annotation sets switched off: their hotspots are not drawn. */
  hiddenSets: string[];
  /**
   * Sets that start hidden (a still Canvas's OCR, `startsHidden`) switched on. What is
   * drawn is `selectHiddenSets`'s.
   */
  shownSets: string[];
  /**
   * Whether annotation sets start shown (a Root's `defaultAnnotationsShown`): while
   * `false`, every set but a search's results and a content state's own starts hidden,
   * the Ranges' regions too, as a still Canvas's OCR does, until its toggle shows it.
   */
  annotationsShown: boolean;
  /**
   * Whether the annotations' numbers are switched off, where the page numbers them (a
   * Root's `annotationNumbers`; Mat, 2026-12-22: "add a control to toggle numbers
   * on/off"): one choice for the picture and every list of them, kept from one Manifest to
   * the next.
   */
  numbersHidden: boolean;
  /**
   * How the pages are laid out, the reader's choice over the Manifest's `behavior`, as a
   * PDF reader's page display is: `"auto"`, as the Manifest says; `"individuals"`, a page
   * at a time; `"paged"`, two at a time, the first alone. The Manifest in `manifest` is
   * a copy saying so, so every view reads it alike.
   */
  pageLayout: PageLayout;
  /** The layout the Manifest itself declares, whatever `pageLayout` says. */
  declaredLayout: SequenceBehavior;
  /**
   * Sets beside the Manifest's own pages: its images' own (Cookbook 0326, read once it is
   * shown, their module loaded then), the host's through `annotations`, and a content
   * state's own annotation, or those given as the content. Of a page that comes twice the
   * first is kept, so an image's stays the image's (`selectAnnotationSets`, which orders
   * them).
   */
  addedSets: AnnotationSet[];
  /** A Content Search of the Manifest: its query, progress and hits. */
  search: SearchState;
  /**
   * The regions the Manifest's Ranges name, as a set the Canvas draws (Cookbook 0025),
   * read once a Manifest whose Ranges name one is shown, its module loaded then; null
   * until then and for one without (`range-regions.ts`).
   */
  regions: AnnotationSet | null;
  /**
   * A content state's several targets (Cookbook 0540: two Canvases from two Manifests),
   * opened on the first, each to be gone to in turn (`goToTarget`); null for one target,
   * and for any other content. They stay through moves among them, until the next content.
   */
  targets: ContentTargets | null;
  /** The target last gone to: which one is current where two are on the same view. */
  targetIndex: number | null;
}

export interface SearchState {
  query: string;
  status: "idle" | "loading" | "ready" | "error";
  hits: SearchHit[];
  /** The hits as a set the Canvas draws; null until there are any. */
  set: AnnotationSet | null;
}

export interface ViewportState {
  /** The visible region, in the coordinates of the Canvas holding most of the view. */
  canvasId: string;
  region: { x: number; y: number; w: number; h: number };
}

export interface CloverOptions {
  request?: CloverRequest;
  /**
   * Called with the Canvas the reader moves to. When `isControlled()` is true the store
   * is not changed: the host decides, and hands the id back through `syncCanvas`.
   */
  onCanvasChange?: (canvasId: string) => void;
  isControlled?: () => boolean;
  /**
   * Called with the Manifest the reader moves to within a Collection. When
   * `isManifestControlled()` is true nothing moves: the host decides, and hands the id
   * back through `syncManifest`.
   */
  onManifestChange?: (manifestId: string) => void;
  isManifestControlled?: () => boolean;
}

export interface Clover {
  store: Store<CloverState>;
  viewport: Channel<ViewportState | null>;
  media: Channel<HTMLVideoElement | null>;
  /**
   * The caption file the reader chose in a Canvas's own Captions menu, by its `id` (the
   * WebVTT's address): `null` until they choose, or for Off. A transcript follows it.
   */
  captions: Channel<string | null>;
  /** The annotation hovered or focused, in a list or on the Canvas. */
  highlight: Channel<string | null>;
  /** The chapter (its Range's id) under the pointer on a seek bar, or in `Contents`. */
  chapter: Channel<string | null>;
  /**
   * The annotation the reader asked to find (`selectAnnotation`), each time they ask, the
   * one selected already among them: the Canvas frames it again, after the reader has
   * moved the view away (Cookbook 0021).
   */
  found: Channel<string | null>;
  /**
   * A place asked for from a list (Annotations' places): shown on the map over the Body,
   * filling it, and framed there. Keyed as a map's list keys its items, `overlay-<id>` for
   * a georeferenced image and `place-<index>` for a place among the Root's (`navPlaceOf`);
   * null as that map is put away, and as another Manifest loads.
   */
  place: Channel<string | null>;
  /**
   * The Body's box (`.clover-body`): what lies over its view, under its controls, goes in
   * it, in the box its Canvas, Timeline or Scene draws in (an `Inset` whose `container` is
   * `"body"`). The last to come, where a Root has several; null while there is none.
   */
  body: Channel<HTMLElement | null>;
  readonly request: CloverRequest | undefined;
  setRequest(request: CloverRequest | undefined): void;
  /** Load content. `canvasId` wins over everything; `defaultCanvasId` over `start`. */
  load(content: IIIFContent, initial?: Initial): Promise<void>;
  goTo(canvasId: string, target?: Omit<Target, "canvasId">): void;
  /**
   * Show another member of the Collection: a Manifest (fetched if only referenced), or a
   * nested Collection, which is entered as `load` would.
   */
  goToManifest(id: string, canvasId?: string): Promise<void>;
  /** A controlled host's Manifest, shown without asking it again. */
  syncManifest(id: string | null): Promise<void>;
  /**
   * Go to one of a content state's targets (`state.targets`), by its place among them:
   * its Manifest opened where it is not the one shown (or the host asked, when it holds
   * the Manifest), then its Canvas, and its region, its time or its PDF's page.
   */
  goToTarget(index: number): void;
  /**
   * Show a Collection the Manifest is part of (its `partOf`) beside it: the Collection's
   * members become a choice, while the Manifest and the reader's place stay as they are.
   * Nothing changes if it will not load, or the reader has moved on meanwhile. The
   * information panel calls it when its Collection section first opens.
   */
  openCollection(id: string): Promise<void>;
  next(options?: { autoplay?: boolean; wrap?: boolean }): void;
  previous(): void;
  first(): void;
  last(): void;
  /** Mark the pending target applied, so it is not applied again. */
  consumeTarget(): void;
  /**
   * Stay where the view is. What it is still to go to, a target or an annotation picked on
   * a page not drawn yet or in content still loading, is not gone to: the page opens as it
   * is, and the annotation stays picked.
   */
  stay(): void;
  /** A controlled host's Canvas, applied without asking it again. */
  syncCanvas(canvasId: string | null): void;
  /**
   * Pick an annotation (null to clear). On another Canvas, go there first; in a hidden
   * set, show the set.
   */
  selectAnnotation(id: string | null): void;
  /**
   * Search the Manifest through its Content Search service (1 or 2). The hits are listed
   * in `state.search` and drawn on the Canvas; an empty query clears them.
   */
  search(query: string): Promise<void>;
  /** Show or hide a set's hotspots. */
  setSetVisible(setId: string, visible: boolean): void;
  /** Hide or show the annotations' numbers, where the page numbers them. */
  setNumbersHidden(hidden: boolean): void;
  /** Add annotations beside the Manifest's: pages, collections, or a list of either. */
  loadAnnotations(input: AnnotationsInput | null): Promise<void>;
  /** Where the reader is, as a content state: the Canvas and its region or time. */
  getContentState(): ContentStateOutput | null;
  /**
   * Whose referenced annotation pages to fetch: the view's (default, as the reader moves)
   * or every Canvas's (a page listing all of them).
   */
  setAnnotationPages(scope: "view" | "all"): void;
  /**
   * Whether annotation sets start shown (`annotationsShown`); a set the reader has
   * shown or hidden keeps that choice.
   */
  setAnnotationsShown(shown: boolean): void;
  /** Lay the pages out one or two at a time, or as the Manifest says (`pageLayout`). */
  setPageLayout(layout: PageLayout): void;
  /**
   * Fetch every Canvas's referenced annotation pages while held, whatever
   * `setAnnotationPages` says: for a listing of all of them (`Annotations`'
   * `scope="all"`). Returns the release.
   */
  holdAllAnnotationPages(): () => void;
  /**
   * Fetch these referenced annotation pages, each once, wherever the Manifest's Canvases
   * name them: a listing that loads its pages as the reader reaches them (an
   * AnnotationCollection's, Cookbook 0309), rather than all at once.
   */
  fetchAnnotationPages(pageIds: string[]): void;
  /** Abandon any load in flight. The instance stays usable. */
  dispose(): void;
}

export interface Navigation {
  /** Zero-based index of the current view. */
  position: number;
  total: number;
  hasPrevious: boolean;
  hasNext: boolean;
  previous(): void;
  next(): void;
  first(): void;
  last(): void;
  goTo(canvasId: string): void;
}

/**
 * Moving between views from where the reader is: `useNavigation()`'s, and a root
 * element's `navigation()`. Steps by view, so a spread moves two pages at a time.
 */
export function navigationOf(
  clover: Clover,
  position: number,
  total: number,
): Navigation {
  return {
    position,
    total,
    hasPrevious: position > 0,
    hasNext: position + 1 < total,
    previous: () => clover.previous(),
    next: () => clover.next(),
    first: () => clover.first(),
    last: () => clover.last(),
    goTo: (canvasId: string) => clover.goTo(canvasId),
  };
}

/** Where to open: the host's Canvas, its default, and in a Collection its Manifest. */
export interface Initial {
  canvasId?: string | null;
  defaultCanvasId?: string | null;
  manifestId?: string | null;
  /** Whether the host has a query to search for once the Manifest shows (`searchQuery`). */
  searching?: boolean;
}

const NO_SEARCH: SearchState = {
  query: "",
  status: "idle",
  hits: [],
  set: null,
};

const INITIAL: CloverState = {
  status: "idle",
  error: null,
  manifest: null,
  opening: null,
  collection: null,
  throughCollection: false,
  canvasId: null,
  target: null,
  annotationId: null,
  asked: null,
  hiddenSets: [],
  shownSets: [],
  annotationsShown: true,
  numbersHidden: false,
  pageLayout: "auto",
  declaredLayout: "individuals",
  addedSets: [],
  search: NO_SEARCH,
  regions: null,
  targets: null,
  targetIndex: null,
};

const noop = () => {};
const never = () => false;

export function createClover({
  request: given,
  // Plain calls, not `?.()`: the build lowers each optional call to a temporary.
  onCanvasChange = noop,
  onManifestChange = noop,
  isControlled = never,
  isManifestControlled = never,
}: CloverOptions = {}): Clover {
  const store = createStore<CloverState>(INITIAL);
  const viewport = createChannel<ViewportState | null>(null);
  const media = createChannel<HTMLVideoElement | null>(null);
  const captions = createChannel<string | null>(null);
  const highlight = createChannel<string | null>(null);
  const chapter = createChannel<string | null>(null);
  const found = createChannel<string | null>(null);
  const place = createChannel<string | null>(null);
  const body = createChannel<HTMLElement | null>(null);
  let annotating: AbortController | null = null;
  let searching: AbortController | null = null;
  /*
   * The added sets: the Manifest's images' own (Cookbook 0326, `image-layers.ts`), the
   * host's (`annotations`), and a content state's own annotation. Each changes without the others,
   * so the store holds them together.
   */
  let layerSets: AnnotationSet[] = [];
  let hostSets: AnnotationSet[] = [];
  let stateSets: AnnotationSet[] = [];
  /*
   * The host's georeferences (`georeferencing` annotations among its `annotations`), laid
   * on their Canvases in each Manifest shown, as the content's are, and the module that
   * lays them, read only once there are some.
   */
  let hostGeoreferences: Record<string, unknown>[] = [];
  let georeferencer: typeof import("./georeference-content") | null = null;
  const withHostGeoreferences = (manifest: Manifest) =>
    georeferencer
      ? georeferencer.laySideloaded(manifest, hostGeoreferences)
      : manifest;
  /**
   * The annotation a content state targets (a search's result, by its `id`), held while
   * a search is to answer: where the answer has it, it is the search's; where it has not,
   * it is listed with the content's own, as one of them (Mat, 2026-11-12: "it should just
   * relegate to an annotation in the annotation pane"). Which, the search's own code
   * decides (`searchInto`), and with no query to search for, the content state's lists it
   * from the start (`follow`): here, only what must outlive both, and the search with
   * nothing to ask, which lists it.
   */
  let sought: AnnotationSet | null = null;
  /** Manifests shown so far, so a module that arrives late reads the one still shown. */
  let arrivals = 0;
  /** One of those to pick once a host that holds the Manifest moves to it. */
  let pending: string | null = null;
  /** Told to `stay` since the content was asked for: what it opens at is only marked. */
  let staying = false;
  /** A content state's several targets, kept through moves among them (`goToTarget`). */
  let contentTargets: ContentTargets | null = null;
  /** A target's place, to go to once a host that holds the Manifest moves to it. */
  let pendingPlace: Target | null = null;
  /**
   * The content's own Manifest, as it came: gone back to, it is shown from here, with no
   * request, as its `id` may be no address that answers (one made in the page has none).
   */
  let own: Manifest | null = null;
  /** The id the Manifest loaded from `address` gives itself, kept on its targets. */
  const shownAs = (address: string, id: string) => {
    if (!contentTargets || address === id) return;
    contentTargets = {
      ...contentTargets,
      items: contentTargets.items.map((target) =>
        target.manifestId === address && target.manifestAs !== id
          ? { ...target, manifestAs: id }
          : target,
      ),
    };
  };
  /** Whether a target's Manifest is the one shown, by its address or its own id. */
  const isTargetShown = (target: {
    manifestId: string;
    manifestAs?: string;
  }) => {
    const shown = store.get().manifest?.id;
    return (
      Boolean(shown) &&
      (shown === target.manifestId || shown === target.manifestAs)
    );
  };
  const added = () =>
    layerSets.length || hostSets.length || stateSets.length
      ? [...layerSets, ...hostSets, ...stateSets]
      : INITIAL.addedSets;
  /** The sought annotation, settled: listed with the content's own where given. */
  const settle = (listed?: AnnotationSet | null) => {
    sought = null;
    if (!listed) return;
    stateSets = [...stateSets, listed];
    store.set({ addedSets: added() });
  };
  let request = given;
  let loading: AbortController | null = null;
  /** Referenced pages already asked for, so each is fetched once. */
  const requested = new Set<string>();
  let pageScope: "view" | "all" = "view";
  /** Listings of every annotation shown now, each holding every page wanted. */
  let allHeld = 0;

  /** Fetch one referenced page, once, and embed it where its Canvas names it. */
  const embedReferenced = (
    canvas: string,
    list: Parameters<typeof embedPage>[2],
    pageId: string,
  ) => {
    if (requested.has(pageId)) return;
    requested.add(pageId);
    const signal = loading?.signal;
    fetchPage(pageId, canvas, request, signal)
      .then((page) => {
        if (signal?.aborted) return;
        store.set((state) =>
          state.manifest
            ? { manifest: embedPage(state.manifest, canvas, list, page) }
            : {},
        );
      })
      // A page that will not load leaves its Canvas as it is; it may be asked again.
      .catch(() => requested.delete(pageId));
  };

  /** Fetch the referenced annotation pages of the Canvases now shown. */
  const embedVisiblePages = () => {
    const { manifest, canvasId } = store.get();
    if (!manifest) return;
    for (const [canvas, list, pageId] of referencedPages(
      pageScope === "all" || allHeld > 0
        ? selectSequence(manifest).canvases
        : selectVisibleCanvases(manifest, canvasId),
    ))
      embedReferenced(canvas, list, pageId);
  };
  // Lives as long as the store; never unsubscribed, so a remount (React's StrictMode)
  // keeps it.
  store.subscribe(embedVisiblePages);

  /**
   * Show a Manifest, at the Canvas these choose, in this order: the host's Canvas, a
   * content state's, the default, the Manifest's `start`, its first.
   */
  /** The shown Manifest's own `behavior`, which `pageLayout`'s copy stands in for. */
  let declared: unknown;
  const arrive = (
    manifest: Manifest,
    collection: Presentation4Collection | null,
    deepLink: Target | undefined,
    initial: Initial,
    /** An annotation of the content's own (`stateSets`) to pick, on the Canvas opened. */
    pick?: string | null,
  ) => {
    declared = (manifest as { behavior?: unknown }).behavior;
    manifest = withHostGeoreferences(
      withLayout(manifest, store.get().pageLayout, declared),
    );
    const { canvases } = selectSequence(manifest);
    const has = (id?: string | null) =>
      Boolean(id) && canvases.some((canvas) => canvas.id === id);
    const start = selectStart(manifest);
    const target = has(deepLink?.canvasId)
      ? deepLink!
      : has(start?.canvasId)
        ? start
        : null;
    const canvasId = has(initial.canvasId)
      ? initial.canvasId!
      : (target?.canvasId ??
        (has(initial.defaultCanvasId) ? initial.defaultCanvasId! : null) ??
        canvases[0]?.id ??
        null);
    /*
     * The content's own annotation to pick (a content state's own, the first of the
     * annotations given as the content), on the Canvas it opens on, so it names itself
     * there and in the list. The link then opens its Canvas (past any placeholder) and
     * the pick frames it once the spread is drawn, as a pick from the list does: one move
     * into it, not a cut to its region and a second move to the annotation.
     */
    const entry = findEntry(stateSets, pick ?? null);
    const picked = entry?.canvasId === canvasId ? entry : null;
    const arrival =
      target && picked ? { ...target, region: undefined } : target;
    const at = ++arrivals;
    layerSets = [];
    store.set({
      status: "ready",
      search: NO_SEARCH,
      regions: null,
      manifest,
      declaredLayout: resolveBehavior(declared),
      opening: null,
      collection,
      canvasId,
      target: !staying && arrival?.canvasId === canvasId ? arrival : null,
      addedSets: added(),
      annotationId: picked ? picked.id : null,
      asked: staying ? null : picked,
      targets: contentTargets,
    });
    /*
     * The regions its Ranges name, read only where they name one (an `xywh=`, in a
     * fragment or a selector): a book's table of contents never loads their code.
     */
    const structures = (manifest as { structures?: unknown } | null)
      ?.structures;
    if (
      Array.isArray(structures) &&
      JSON.stringify(structures).includes("xywh=")
    )
      void import("./range-regions").then((module) => {
        if (arrivals === at)
          store.set({ regions: module.contentsSet(manifest) });
      });
    // Its images' own annotations, read only where an image carries some.
    if (paintsLayers(manifest))
      void import("./image-layers").then((module) => {
        if (arrivals !== at) return;
        layerSets = module.imageLayers(manifest);
        store.set({ addedSets: added() });
      });
    if (canvasId && canvasId !== initial.canvasId) {
      onCanvasChange(canvasId);
    }
  };

  /** Show or hide a set: the reader's choice, over where it starts. */
  const setVisible = (setId: string, visible: boolean) =>
    store.set((state) => {
      const hidden = state.hiddenSets.filter((id) => id !== setId);
      const shown = state.shownSets.filter((id) => id !== setId);
      return visible
        ? { hiddenSets: hidden, shownSets: [...shown, setId] }
        : { hiddenSets: [...hidden, setId], shownSets: shown };
    });

  /** The view at a Canvas: an annotation still to be gone to on one it leaves is not. */
  const viewAt = (canvasId: string) => {
    const { manifest, asked } = store.get();
    return {
      canvasId,
      asked:
        asked && isInView(manifest, canvasId, asked.canvasId) ? asked : null,
    };
  };

  /** Move to a Canvas, or ask a controlled host to. */
  const navigate = (canvasId: string | null, target: Target | null) => {
    if (!canvasId) return;
    const { canvasId: shown } = store.get();
    if (!isControlled()) store.set({ ...viewAt(canvasId), target });
    else if (target) store.set({ target });
    if (shown !== canvasId) onCanvasChange(canvasId);
  };

  const stepTo = (view: number, autoplay = false) => {
    const { manifest } = store.get();
    const canvasId = canvasOfView(manifest, view);
    navigate(canvasId, canvasId && autoplay ? { canvasId, autoplay } : null);
  };
  const position = () => {
    const { manifest, canvasId } = store.get();
    return {
      at: selectPosition(manifest, canvasId),
      total: selectSequence(manifest).views.length,
    };
  };

  /**
   * Begin a load, abandoning any in flight, and first put away what it replaces (Mat,
   * 2026-11-06: "flush the old … the first thing. even before the load of the new
   * resource"): the Manifest, its Canvas, a target, a pick, a search and the regions its
   * Ranges name, so no part draws the last one while the next loads. A move within the
   * content (`within`: a Collection's member, a content state's target) keeps what it
   * moves among, the Collection, the targets and the content's own annotations; new
   * content puts those away too.
   */
  const begin = (opening: string | null, within: boolean) => {
    loading?.abort();
    // A search belongs to the Manifest it searched.
    searching?.abort();
    const controller = new AbortController();
    loading = controller;
    requested.clear();
    // A module still on its way for the last Manifest (its regions, its images' sets) drops.
    arrivals++;
    layerSets = [];
    if (!within) {
      stateSets = [];
      contentTargets = null;
      own = null;
    }
    staying = false;
    // The last Manifest's place, asked for from its list, goes with it.
    place.emit(null);
    store.set({
      status: "loading",
      error: null,
      manifest: null,
      opening,
      canvasId: null,
      target: null,
      annotationId: null,
      asked: null,
      search: NO_SEARCH,
      regions: null,
      addedSets: added(),
      ...(!within && {
        collection: null,
        throughCollection: false,
        targets: null,
        targetIndex: null,
      }),
    });
    return controller.signal;
  };
  // What was asked for stays the choice, its error shown for it; choosing it again asks again.
  const fail = (error: unknown) =>
    store.set({
      status: "error",
      error: error instanceof Error ? error : new Error(String(error)),
    });

  /**
   * Load content: new (the Root's, `load`), or a Collection entered from its parent
   * (`within`).
   */
  async function open(
    content: IIIFContent,
    initial: Initial = {},
    within = false,
  ) {
    const signal = begin(
      within && typeof content === "string" ? content : null,
      within,
    );
    try {
      const loaded = await loadContent(content, {
        request,
        signal,
        manifestId: initial.manifestId ?? undefined,
        searching: initial.searching,
      });
      if (signal.aborted) return;
      /*
       * The content's own annotations: a content state's own, as a set of its own, or the
       * annotations given as the content. They stay through moves to the other Manifests
       * they name, until the next content.
       */
      const stated = loaded.annotation;
      const entries = stated
        ? readPage({ items: [stated] }, `${stated.id}#content-state`)
        : [];
      stateSets = entries.length
        ? [{ id: `${stated!.id}#content-state`, source: "added", entries }]
        : (loaded.annotationSets ?? []);
      sought = loaded.sought ?? null;
      const pick = pending ?? entries[0]?.id ?? loaded.pick;
      pending = null;
      own = loaded.manifest;
      store.set({ throughCollection: Boolean(loaded.collection) });
      contentTargets = loaded.targets ?? null;
      if (contentTargets)
        shownAs(contentTargets.items[0].manifestId, loaded.manifest.id);
      store.set({ targetIndex: contentTargets ? 0 : null });
      arrive(
        loaded.manifest,
        loaded.collection ?? null,
        loaded.target,
        initial,
        pick,
      );
    } catch (error) {
      if (!signal.aborted) fail(error);
    }
  }

  /**
   * Whether `id` is what is shown, or on its way: the Manifest, the Collection just
   * entered, or what was asked for while it loads (not once it has failed).
   */
  const isShown = (id: string) => {
    const { manifest, collection, opening, status } = store.get();
    return (
      manifest?.id === id ||
      collection?.id === id ||
      (opening === id && status === "loading")
    );
  };
  const memberOf = (id: string): Record<string, any> =>
    own?.id === id
      ? own
      : ((
          (store.get().collection?.items ?? []) as Array<Record<string, any>>
        ).find((item) => item.id === id) ?? { id, type: "Manifest" });

  /**
   * Open another Manifest, to pick one of the content's own annotations there (`show`
   * picks it, at its Canvas), or ask a host that holds the Manifest to.
   */
  const openAnnotation = (manifestId: string, id: string) => {
    pending = id;
    if (isManifestControlled()) {
      onManifestChange(manifestId);
      return;
    }
    void show({ id: manifestId, type: "Manifest" }).then(
      (shown) => shown && onManifestChange(manifestId),
    );
  };

  /**
   * Show a Collection member (at `place`, a Canvas id or a target, where it has it), or a
   * content state's target's Manifest; true once it is shown.
   */
  const show = async (
    member: Record<string, any>,
    place?: string | Target,
  ): Promise<boolean> => {
    if (member.type === "Collection") {
      await open(member.id, {}, true);
      return store.get().status === "ready";
    }
    const { collection } = store.get();
    const signal = begin(member.id, true);
    // A pick waiting on this move (a host that holds the Manifest made it): its Canvas.
    const pick = pending;
    pending = null;
    const waiting = pick ? findEntry(stateSets, pick) : null;
    // A target's place, waiting on a host that holds the Manifest.
    const placed =
      typeof place === "string" ? { canvasId: place } : (place ?? pendingPlace);
    pendingPlace = null;
    try {
      const next = await loadManifest(member, { request, signal });
      if (signal.aborted) return false;
      shownAs(member.id, next.id);
      arrive(
        next,
        collection,
        waiting ? { canvasId: waiting.canvasId } : (placed ?? undefined),
        {},
        pick,
      );
      return true;
    } catch (error) {
      if (!signal.aborted) fail(error);
      return false;
    }
  };

  return {
    store,
    viewport,
    media,
    captions,
    highlight,
    chapter,
    found,
    place,
    body,
    get request() {
      return request;
    },
    setRequest(next) {
      request = next;
    },

    load: open,
    async openCollection(id) {
      const shown = store.get().manifest;
      if (!shown || store.get().collection?.id === id) return;
      try {
        const collection = await fetchResource(id, { request });
        if (collection.type !== "Collection") return;
        if (store.get().manifest !== shown) return;
        store.set({ collection: collection as Presentation4Collection });
      } catch {
        // A Collection that will not load leaves the Manifest as it was.
      }
    },
    async goToManifest(id, canvasId) {
      if (isShown(id)) return;
      const member = memberOf(id);
      // Entering a nested Collection is not a choice of Manifest to ask the host about.
      if (member.type !== "Collection" && isManifestControlled()) {
        onManifestChange(id);
        return;
      }
      if (await show(member, canvasId)) {
        // None where another has been asked for since, by what hears of this one.
        const shown = store.get().manifest;
        if (shown) onManifestChange(shown.id);
      }
    },
    goToTarget(index) {
      const target = store.get().targets?.items[index];
      if (!target) return;
      store.set({ targetIndex: index });
      const { canvasId, region, time, page } = target;
      const place: Target | null = canvasId
        ? { canvasId, region, time, page }
        : null;
      if (isTargetShown(target)) {
        if (place) navigate(place.canvasId, place);
        return;
      }
      if (isManifestControlled()) {
        pendingPlace = place;
        onManifestChange(target.manifestId);
        return;
      }
      void show(memberOf(target.manifestId), place ?? undefined).then(
        (shown) => shown && onManifestChange(target.manifestId),
      );
    },
    async syncManifest(id) {
      if (!id || isShown(id) || store.get().status !== "ready") return;
      await show(memberOf(id));
    },
    goTo(canvasId, target) {
      navigate(canvasId, target ? { ...target, canvasId } : null);
    },
    next({ autoplay = false, wrap = false } = {}) {
      const { at, total } = position();
      if (at + 1 < total) stepTo(at + 1, autoplay);
      else if (wrap && total > 1) stepTo(0, autoplay);
    },
    previous() {
      const { at } = position();
      if (at > 0) stepTo(at - 1);
    },
    first() {
      stepTo(0);
    },
    last() {
      stepTo(position().total - 1);
    },
    consumeTarget() {
      store.set({ target: null });
    },
    stay() {
      staying = true;
      store.set({ target: null, asked: null });
    },
    syncCanvas(canvasId) {
      if (canvasId) store.set(viewAt(canvasId));
    },
    selectAnnotation(id) {
      const { manifest, addedSets, canvasId, search, regions } = store.get();
      const entry = findEntry(
        selectDrawnSets(manifest, addedSets, search.set, regions),
        id,
      );
      store.set({ annotationId: entry ? id : null, asked: entry });
      if (!entry) return;
      found.emit(id);
      /*
       * One of a hidden page, chosen, shows its page again, so what was chosen is drawn
       * (Mat, 2026-10-26: "clicking a hidden annotation should unhide the annotation
       * page"). Search's hits are the Panel's to show.
       */
      const { hiddenSets, shownSets } = store.get();
      if (
        entry.setId !== SEARCH_SET_ID &&
        selectHiddenSets(
          manifest,
          addedSets,
          hiddenSets,
          shownSets,
          !store.get().annotationsShown,
        ).includes(entry.setId)
      )
        setVisible(entry.setId, true);
      // On a Canvas not in view: go there; the Canvas frames it once laid out. On a page of
      // a PDF: there, as a link to that page goes. One this Manifest does not have stays
      // picked, with nowhere to go.
      const exists = selectCanvas(manifest, entry.canvasId) !== null;
      const { page } = entry.target;
      if (exists && (page || !isInView(manifest, canvasId, entry.canvasId)))
        navigate(
          entry.canvasId,
          page ? { canvasId: entry.canvasId, page } : null,
        );
      // On a Canvas of another Manifest it names (`partOf`): open that one there.
      const elsewhere = exists
        ? undefined
        : manifestOfAnnotation(entry.annotation);
      if (elsewhere) openAnnotation(elsewhere, entry.id);
    },
    async search(query) {
      searching?.abort();
      const service = searchServiceOf(store.get().manifest);
      const q = query.trim();
      if (!q || !service) {
        searching = null;
        // No search to answer with a content state's annotation: it is listed.
        settle(sought);
        store.set({ search: NO_SEARCH, annotationId: null, asked: null });
        return;
      }
      const controller = new AbortController();
      searching = controller;
      store.set((state) => ({
        search: { ...state.search, query: q, status: "loading" },
      }));
      try {
        // Asking and reading a service, and the rest of this, load with the first search.
        const search = await import("./search");
        await search.searchInto(
          store,
          service,
          q,
          request,
          controller.signal,
          sought,
          settle,
          () => staying,
        );
      } catch {
        // The search's own code would not load.
        store.set({
          search: { query: q, status: "error", hits: [], set: null },
        });
      }
    },
    setSetVisible(setId, visible) {
      setVisible(setId, visible);
    },
    setNumbersHidden(numbersHidden) {
      store.set({ numbersHidden });
    },
    async loadAnnotations(input) {
      annotating?.abort();
      // The host's sets and georeferences shown, the Manifest laid again where either has some.
      const show = (
        sets: AnnotationSet[],
        georeferences: typeof hostGeoreferences,
      ) => {
        const relay = georeferences.length > 0 || hostGeoreferences.length > 0;
        hostSets = sets;
        hostGeoreferences = georeferences;
        store.set((state) => ({
          addedSets: added(),
          ...(relay && state.manifest
            ? { manifest: withHostGeoreferences(state.manifest) }
            : {}),
        }));
      };
      if (!input) {
        show([], []);
        return;
      }
      const controller = new AbortController();
      annotating = controller;
      try {
        // Read only for a Root given annotations of the host's own, as few are.
        const collection = await import("./annotation-collection");
        const pages = await collection.loadAnnotationPages(input, {
          request,
          signal: controller.signal,
        });
        const georeferences = collection.georeferencesIn(pages);
        if (georeferences.length)
          georeferencer ??= await import("./georeference-content");
        if (controller.signal.aborted) return;
        show(collection.setsOf(pages), georeferences);
      } catch {
        // Annotations that will not load leave the Manifest's own in place.
      }
    },
    getContentState() {
      const { manifest, canvasId } = store.get();
      if (!manifest || !canvasId) return null;
      const view = viewport.get();
      const element = media.get();
      const time =
        element && element.currentTime > 0 ? element.currentTime : null;
      // The visible region names the Canvas filling most of a spread. One left over from
      // the previous view, before the new one reports, is ignored.
      const visible = selectVisibleCanvases(manifest, canvasId);
      const current =
        view && visible.some((canvas) => canvas.id === view.canvasId);
      const onView = current && !time ? view : null;
      const shown = onView?.canvasId ?? canvasId;
      return buildContentState({
        manifestId: manifest.id,
        canvasId: shown,
        // A Timeline or a Scene by its own type: a Canvas's is the default.
        type: visible.find((canvas) => canvas.id === shown)?.type,
        region: onView?.region,
        time,
      });
    },
    setPageLayout(layout) {
      store.set((state) =>
        state.pageLayout === layout
          ? {}
          : {
              pageLayout: layout,
              ...(state.manifest
                ? { manifest: withLayout(state.manifest, layout, declared) }
                : {}),
            },
      );
    },
    setAnnotationsShown(shown) {
      if (store.get().annotationsShown !== shown)
        store.set({ annotationsShown: shown });
    },
    setAnnotationPages(scope) {
      if (scope === pageScope) return;
      pageScope = scope;
      embedVisiblePages();
    },
    fetchAnnotationPages(pageIds) {
      const { manifest } = store.get();
      if (!manifest || !pageIds.length) return;
      const wanted = new Set(pageIds);
      for (const [canvas, list, pageId] of referencedPages(
        selectSequence(manifest).canvases,
      ))
        if (wanted.has(pageId)) embedReferenced(canvas, list, pageId);
    },
    holdAllAnnotationPages() {
      allHeld++;
      embedVisiblePages();
      let held = true;
      return () => {
        if (held) allHeld--;
        held = false;
      };
    },
    dispose() {
      loading?.abort();
      annotating?.abort();
      searching?.abort();
    },
  };
}

/** How the pages are laid out: as the Manifest says, or one or two at a time. */
export type PageLayout = "auto" | "individuals" | "paged";

/**
 * The Manifest with its layout `behavior` as `layout` asks, its other behaviors kept
 * (`auto-advance`, `hidden`): itself where nothing changes, else a copy, as an arriving
 * annotation page replaces it, so every selector reads it anew.
 */
function withLayout(
  manifest: Manifest,
  layout: PageLayout,
  declared: unknown,
): Manifest {
  const others = asArray(declared).filter(
    (value) => value !== "individuals" && value !== "paged",
  );
  const behavior =
    layout === "auto"
      ? declared
      : resolveBehavior(declared) === "continuous" ||
          resolveBehavior(declared) === "unordered"
        ? declared
        : [layout, ...others];
  const now = (manifest as { behavior?: unknown }).behavior;
  if (JSON.stringify(now) === JSON.stringify(behavior)) return manifest;
  const copy: Record<string, unknown> = { ...manifest };
  if (behavior === undefined) delete copy.behavior;
  else copy.behavior = behavior;
  return copy as unknown as Manifest;
}
