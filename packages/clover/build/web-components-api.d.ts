/*
 * The types the elements' API is written in, for a page without React: `root.clover`, a
 * renderer of the page's, its control buttons, a Canvas's options, and the geometry its
 * handle uses.
 * `build/custom-elements.mjs` puts them at the head of `index.d.mts`, beside the handle it
 * writes from the methods' docs. Structural, and in no way React's: a page of elements
 * needs no React types. Keep them in step with what they describe (`src/core/clover.ts`,
 * `src/web-components/elements/api.ts`, `renderers.tsx`, `controls.tsx`,
 * `src/components/Canvas/Canvas.types.ts`).
 */

export interface CloverRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CloverPoint {
  x: number;
  y: number;
}

/** Where the camera looks, its zoom and its turn (degrees, clockwise). */
export interface CloverCamera {
  x: number;
  y: number;
  zoom: number;
  rotation: number;
}

/** A IIIF resource as Clover holds it: Presentation 4, upgraded as it loaded. */
export type CloverResource = Record<string, unknown> & {
  id: string;
  type: string;
};

export type CloverStatus = "idle" | "loading" | "ready" | "error";

/** What every part draws from (`CloverState` in React). */
export interface CloverState {
  status: CloverStatus;
  error: Error | null;
  /** The Manifest shown. */
  manifest: CloverResource | null;
  /** The Collection it was reached through, if any. */
  collection: CloverResource | null;
  /** The Canvas the reader is on: the first of the view that shows it. */
  canvasId: string | null;
  /** The annotation picked, from a list or its hotspot. */
  annotationId: string | null;
  /** Annotation sets switched off. */
  hiddenSets: string[];
  /**
   * Sets beside the Manifest's own pages: its images' own, the host's (`annotations`),
   * and a content state's note.
   */
  addedSets: CloverAnnotationSet[];
  /** The regions the Manifest's Ranges name, drawn as annotations ("contents"). */
  regions: CloverAnnotationSet | null;
  search: {
    query: string;
    status: CloverStatus;
    hits: Array<{
      id: string;
      canvasId: string;
      match: string;
      before?: string;
      after?: string;
    }>;
  };
}

/** The Canvases Clover can show, in order, grouped into views (each a list of indexes). */
export interface CloverSequence {
  canvases: CloverResource[];
  views: number[][];
  direction:
    | "left-to-right"
    | "right-to-left"
    | "top-to-bottom"
    | "bottom-to-top";
}

/** Moving between views (`useNavigation()`): a spread moves two pages at a time. */
export interface CloverNavigation {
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

export interface CloverAnnotationSet {
  id: string;
  label?: CloverLanguageMap;
  source: "manifest" | "added" | "search" | "contents";
  entries: Array<{
    id: string;
    setId: string;
    canvasId: string;
    motivation: string[];
    /**
     * The annotation as published; an image's own (Cookbook 0326) with its `target`
     * restated on the Canvas.
     */
    annotation: Record<string, unknown>;
    /** An annotation of one image of a `Choice`: drawn while that image is chosen. */
    layer?: { key: string; item: number; image: string };
  }>;
}

/**
 * Annotations walked as one whole, as React's `useAnnotationCollection()` gives them: the
 * AnnotationPage or AnnotationCollection given as the content, all in hand, else an
 * AnnotationCollection the Manifest's annotation pages are part of (Cookbook 0309), whose
 * pages load as the reader reaches them.
 */
export interface CloverAnnotationCollection {
  id: string;
  type: "AnnotationPage" | "AnnotationCollection";
  label?: CloverLanguageMap;
  /** The number of its annotations, where it says. */
  total?: number;
  /**
   * The Manifest's pages of it, in the Canvases' order, each by its Canvas and whether it
   * is fetched; none for the content's.
   */
  pages: Array<{ id: string; canvasId: string; fetched: boolean }>;
  /** Its annotations on the Manifest's Canvases, in their order, as far as fetched. */
  entries: CloverAnnotationSet["entries"];
}

/** An entry of the Manifest's table of contents: a Range, as `Contents` draws it. */
export interface CloverContentsEntry {
  id: string;
  label?: CloverLanguageMap;
  /** The first Canvas the Range (or its first descendant) names; none for an empty Range. */
  canvasId?: string;
  /** Every Canvas the Range covers, its own and its descendants'. */
  canvasIds: string[];
  /** The span on that Canvas, for time-based media. */
  time?: { start: number; end?: number };
  /** The region on that Canvas, when the Range names one. */
  region?: { x: number; y: number; w: number; h: number };
  /**
   * Its own Canvases and their regions, in the order the Range reads them, where a
   * region is among them or its pages are out of the Manifest's order (an article's
   * columns, page 2 then page 5); none otherwise.
   */
  parts?: Array<{
    canvasId: string;
    region?: { x: number; y: number; w: number; h: number };
  }>;
  /** A Range of `behavior` `sequence`: an order of its own Canvases, the first the default. */
  sequence?: true;
  /** Its Range's `thumbnail`, the first it gives, as the Manifest writes it. */
  thumbnail?: Record<string, unknown>;
  children: CloverContentsEntry[];
}

/** A IIIF language map, or a plain string. */
export type CloverLanguageMap =
  | string
  | Record<string, string[] | string | undefined>
  | null
  | undefined;

/** A value that changes too often for the state: the viewport, the media element… */
export interface CloverChannel<Value> {
  get(): Value;
  emit(value: Value): void;
  subscribe(listener: (value: Value) => void): () => void;
}

/**
 * An image to picture, as `thumbnailSource`, `stillSource`, `paintedSources` or
 * `regionSource` of `@nulib/clover/helpers` find it.
 */
export interface CloverThumbnailSource {
  /** Ready to use: an image with no service. */
  src?: string;
  /** An image service: its `info.json` is read before a URL is made. */
  service?: string;
  /** Only part of the image: shares of it, or a region in Image API syntax. */
  region?: { x: number; y: number; width: number; height: number } | string;
  /** Where the server cannot cut `region`, the whole image instead. */
  orWhole?: boolean;
  /** Used where the service cannot answer, or access to it is not granted. */
  fallback?: string;
  /** The pixels `fallback` is. */
  fallbackSize?: { width: number; height: number };
}

/**
 * `root.clover`: a root's Clover, for a part of your own. What React's hooks read, each a
 * method of the same name (`useNavigation()` is `navigation()`), the state and a way to
 * hear of it, the root's language, and the Clover `useClover()` hands a React part: its
 * store, its actions and its channels.
 */
export interface CloverRootApi {
  /** The state, now. */
  readonly state: CloverState;
  /** Hear of every change of the state; returns the way to stop. */
  subscribe(listener: (state: CloverState) => void): () => void;
  /** The language the root reads IIIF text in, where it is given one. */
  readonly language: string | undefined;
  status(): { status: CloverStatus; error: Error | null };
  manifest(): CloverResource | null;
  sequence(): CloverSequence;
  visibleCanvases(): CloverResource[];
  activeCanvas(): CloverResource | null;
  navigation(): CloverNavigation;
  /** Each AnnotationPage, the Manifest's and those added, with its annotations. */
  annotationPages(): CloverAnnotationSet[];
  /** @deprecated `annotationPages()`, the same method named for what it reads. */
  annotationSets(): CloverAnnotationSet[];
  /** Annotations walked as one whole (an AnnotationCollection); null where there is none. */
  annotationCollection(): CloverAnnotationCollection | null;
  /** The Manifest's table of contents, as `Contents` draws it; none before it loads. */
  contents(): CloverContentsEntry[];
  /** A language map as text in the root's language, with the tag it is in. */
  localize(value: CloverLanguageMap): { text: string; lang?: string };
  /** One of Clover's own strings, in its language now: `t("commonClose")`. */
  t(key: string, values?: Record<string, unknown>): string;
  /** That string's language where it is not the page's, for the `lang` of what shows it. */
  langOf(key: string): string | undefined;
  /**
   * A popup of yours joined to Clover's, which open one at a time (`useOneOpen`): call it as
   * yours opens, with the way to close it; call what it returns as yours closes.
   */
  oneOpen(close: () => void): () => void;
  /**
   * A picture of yours that stays on the page (`useThumbnail`): `source`'s URL at about
   * `size` pixels on its longer side, handed to `onPicture`, and handed again as access to
   * the image is granted or let go (IIIF Authorization Flow 2.0). Returns the way to stop.
   */
  thumbnail(
    source: CloverThumbnailSource,
    size: number,
    onPicture: (url: string | undefined) => void,
  ): () => void;
  readonly store: {
    get(): CloverState;
    set(patch: Partial<CloverState>): void;
    subscribe(listener: () => void): () => void;
  };
  goTo(
    canvasId: string,
    target?: {
      region?: { x: number; y: number; w: number; h: number };
      time?: number;
    },
  ): void;
  goToManifest(id: string, canvasId?: string): Promise<void>;
  openCollection(id: string): Promise<void>;
  next(options?: { autoplay?: boolean; wrap?: boolean }): void;
  previous(): void;
  first(): void;
  last(): void;
  selectAnnotation(id: string | null): void;
  search(query: string): Promise<void>;
  setSetVisible(setId: string, visible: boolean): void;
  loadAnnotations(input: unknown): Promise<void>;
  /** Where the reader is, as a content state. */
  getContentState(): { json: Record<string, unknown>; encoded: string } | null;
  readonly viewport: CloverChannel<{
    canvasId: string;
    region: { x: number; y: number; w: number; h: number };
  } | null>;
  readonly media: CloverChannel<HTMLVideoElement | null>;
  readonly captions: CloverChannel<string | null>;
  readonly highlight: CloverChannel<string | null>;
  readonly chapter: CloverChannel<string | null>;
  /** The annotation asked to be found, each time it is asked for, the selected one again among them. */
  readonly found: CloverChannel<string | null>;
}

/**
 * A renderer of yours, without React: the views it claims, and `render`, which draws one
 * into a box filling the Body and returns what undoes it.
 */
export interface CloverRenderer {
  /** Views showing one of these Canvases… */
  canvasId?: string[];
  /** …or painting a body of one of these formats (`model/gltf-binary`)… */
  format?: string[];
  /** …or any view this says yes to. */
  match?: (view: {
    canvases: CloverResource[];
    bodies: Array<Record<string, unknown>>;
  }) => boolean;
  render(
    container: HTMLElement,
    view: {
      canvases: CloverResource[];
      bodies: Array<Record<string, unknown>>;
      clover: CloverRootApi | null;
    },
  ): void | (() => void);
}

/** What the function for one of the Body's controls, or Items' arrows, is told. */
export interface CloverControl {
  name: keyof CloverControlButtons;
  /** Its name, as its `aria-label` says it. */
  label: string;
  /** Clover's icon for it, to put in your button, kept current. */
  icon: HTMLElement;
}

/** A Canvas's options (`canvasOptions`), each of which can be left out. */
export interface CloverCanvasOptions {
  /** How images are painted: `auto`, the default, tries WebGL2, then Canvas2D. */
  backend?: "auto" | "webgl2" | "canvas2d" | "none";
  /** What a mouse, a pen, a finger and a wheel do. */
  gestures?: {
    /** A click zooms in; with Shift, out. On by default. */
    clickToZoom?: boolean;
    /** A double click zooms in, while `clickToZoom` is off. On by default. */
    dblClickToZoom?: boolean;
    /** Two fingers zoom. On by default. */
    pinchToZoom?: boolean;
    /** A plain wheel zooms, in place of scrolling the page. Off by default. */
    scrollToZoom?: boolean;
    /** One finger's drag scrolls the page, and two move the view. On by default. */
    cooperative?: boolean;
    /** The view can be moved at all. On by default. */
    navigable?: boolean;
    /** A drag glides on after a fast release. On by default. */
    flickEnabled?: boolean;
    /** The slowest release that glides, in pixels a second: 200 by default. */
    flickMinSpeed?: number;
    /** How far it glides, in seconds of its speed: 0.25 by default. */
    flickMomentum?: number;
  };
  /** Largest zoom, in CSS pixels per image pixel: 1.1 by default. */
  maxZoomPixelRatio?: number;
  /** Smallest zoom, as a fraction of the whole image's: 0.9 by default. */
  minZoomImageRatio?: number;
  /** Whether the whole image may be enlarged past `maxZoomPixelRatio` to fill the box. */
  upscale?: boolean;
  /** Seconds for a move to close most of its distance; 0 for none. */
  animationTime?: number;
  /** Seconds each move takes, in place of `animationTime`. */
  animationDuration?: number;
  /** With `animationDuration`, how much of the move comes early: 6.5 by default. */
  springStiffness?: number;
  /** Hold the image inside its edges while it is dragged. On by default. */
  constrainDuringPan?: boolean;
  /** Milliseconds a recording's controls stay after a mouse stops: 3000 by default. */
  hideDelay?: number;
  /** A Canvas of frames painted at times: played as it opens, and played again. */
  animation?: { autoplay?: boolean; loop?: boolean };
  /** Credentials, headers and a fetch of your own, for every request the Canvas makes. */
  request?: {
    credentials?: RequestCredentials;
    headers?: Record<string, string>;
    fetch?: typeof fetch;
  };
}

/** The Body's controls and Items' arrows, each replaced by a button you make. */
export interface CloverControlButtons {
  zoomIn?: (control: CloverControl) => Element;
  zoomOut?: (control: CloverControl) => Element;
  fullPage?: (control: CloverControl) => Element;
  rotateRight?: (control: CloverControl) => Element;
  rotateLeft?: (control: CloverControl) => Element;
  /** A Scene's: its models turned up, or down, about the horizontal axis. */
  rotateUp?: (control: CloverControl) => Element;
  rotateDown?: (control: CloverControl) => Element;
  reset?: (control: CloverControl) => Element;
  choice?: (control: CloverControl) => Element;
  /** clover-items' slider arrows. */
  itemsPrev?: (control: CloverControl) => Element;
  itemsNext?: (control: CloverControl) => Element;
}
