import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { OpenLink } from "./OpenLink";
import { type PdfControlSet, PdfControls } from "./PdfControls";
import { PdfPages, useColumn } from "./PdfPages";
import { PdfSeek } from "./PdfSeek";
import type { PdfColumn } from "./column";
import { pdfTitle } from "./title";
import { useDocument } from "./useDocument";
import Caption, { captionLabelId, hasInformation } from "../Body/Caption";
import { useNearViewport } from "../Body/useNearViewport";
import {
  type ChoiceSelections,
  type IIIFCanvas,
  findChoices,
  placeholderStill,
  startingChoices,
} from "../Canvas/layout";
import { asArray } from "../../lib/asArray";
import {
  type ContentStateOutput,
  buildContentState,
} from "../../core/content-state";
import { pdfsOfView } from "../../core/pdf";
import type { CloverRequest } from "../../core/request";
import { localize } from "../../core/value";
import useFullscreen from "../../hooks/useFullscreen";
import useFullscreenExit from "../../hooks/useFullscreenExit";
import {
  highContrastProps,
  useHighContrast,
} from "../../hooks/useHighContrast";
import {
  type ViewHost,
  hasFocus,
  useKeptFocus,
  useKeptView,
} from "../../hooks/useKeptFocus";
import { languageProps } from "../../i18n/direction";
import { HostLanguageContext } from "../../i18n/hostLanguage";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { useContainerName } from "../../i18n/useContainerName";
import { useRootLanguage } from "../../i18n/useRootLanguage";
import { join } from "../../lib/classnames";
import { fetchInfo } from "../../lib/renderer/sources/imageService";
import { useClover, useCloverSelector } from "../../react/context";
import { useContentStateOutput } from "../../react/useContentStateOutput";
import { BodyUnloadable } from "../../ui/BodyUnloadable";
import { ErrorBoundary } from "../../ui/ErrorBoundary";
import ExitFullscreen from "../../ui/ExitFullscreen";
import { Loading } from "../../ui/Loading";
import { SHORTCUTS, forwardShortcut } from "../../ui/Tip";
import type { ControlButtons } from "../../ui/controlButtons";
import { useUniqueId } from "../../ui/useUniqueId";
import { visuallyHidden } from "../../ui/visuallyHidden";

/** Which of a PDF's controls to show. All are on by default. */
export type PdfControlsConfig = Partial<PdfControlSet>;

export interface PdfViewProps {
  /** The Presentation 4 Canvas that paints the PDF, or a `Choice` of them. */
  canvas?: IIIFCanvas;
  /**
   * The Manifest the Canvas is in. `"loading"` while the next one loads: the view stays up,
   * empty, and so does focus on it (WCAG 2.4.3).
   */
  manifestId?: string;
  /** The Manifest's label, for a PDF with no label of its own, nor its Canvas. */
  partOf?: unknown;
  /** The view's accessible name: the PDF's own title by default. */
  label?: unknown;
  /** The language to read IIIF text in. The reader's, by default. */
  language?: string;
  /** Clover's higher-contrast mode, as a Canvas takes it. Default `false`. */
  highContrast?: boolean;
  className?: string;
  /** All of Clover's controls (`true`, the default), none (`false`), or all but those set `false`. */
  controls?: boolean | PdfControlsConfig;
  /** When zoom, reset and full screen wait behind More, as a Canvas's do. */
  collapseControls?: "auto" | "always";
  /** Replace any control with your own component, as a Canvas takes them. */
  controlButtons?: ControlButtons;
  /** Show the Canvas's `placeholderContainer` first (the default), or never (`false`). */
  placeholder?: boolean;
  /**
   * Where a link leads in it: a page of it, from 1, gone to once it is open. A new object
   * leads there again.
   */
  at?: { page?: number } | null;
  /** It is there. */
  onArrive?: () => void;
  /** It shows its Root's view, and goes where the Root is asked to go. */
  rooted?: boolean;
  /** The level the PDF's own first headings sit at: one below what the view is under. */
  headingLevel?: number;
  /**
   * The keys a layout around the view takes while it has focus, in place of its own, as
   * Document's pages step by: the view is then its first page, still.
   */
  viewportKeys?: { shortcuts: string; description: string; lang?: string };
  options?: {
    /** Credentials and headers for the PDF, and for its placeholder's image. */
    request?: CloverRequest;
  };
  /** The Canvas shown, as a IIIF content state, each time it changes. */
  onContentStateChange?: (state: ContentStateOutput) => void;
  /** Rendered after the controls in the cluster: a host's own. */
  children?: React.ReactNode;
  /** What shows in the view's place: why there is none (`NoView`). */
  instead?: (host: ViewHost) => React.ReactNode;
  /** What takes focus where it shows, as views of other kinds do there (`CanvasView`). */
  host?: ViewHost;
}

const loadPlaceholder = () => import("../Canvas/Placeholder");
const Placeholder = lazy(loadPlaceholder);
const PlaceholderToggle = lazy(() =>
  loadPlaceholder().then(({ PlaceholderToggle }) => ({
    default: PlaceholderToggle,
  })),
);

const ALL_CONTROLS: PdfControlSet = {
  zoom: true,
  fullPage: true,
  reset: true,
  information: true,
  open: true,
};
const NO_CONTROLS: PdfControlSet = {
  zoom: false,
  fullPage: false,
  reset: false,
  information: false,
  open: false,
};

/** The keys that zoom, and which way, as a Canvas's do. */
const ZOOMS: Record<string, 1 | 0 | -1> = {
  "+": 1,
  "=": 1,
  "-": -1,
  _: -1,
  0: 0,
};
const KEYS = [SHORTCUTS.zoomIn, SHORTCUTS.zoomOut, SHORTCUTS.reset]
  .map(({ keys }) => keys)
  .join(" ");

/** The view's name until it has a title, and what it is, the same in every language. */
const PDF = "PDF";

/**
 * A painted PDF: its pages in one column that scrolls, on Canvas's Body (its controls,
 * information, placeholder and full screen), given the Canvas that paints it.
 */
export default function PdfView(props: PdfViewProps) {
  const { instead, canvas, manifestId } = props;
  // One thing shows here at a time, and focus on it goes to what takes its place, as a
  // Canvas's does (WCAG 2.4.3, N85).
  const own: ViewHost = useRef(null);
  const host = props.host ?? own;
  // A placeholder's button goes too, where a link opens past it.
  useKeptView([instead, canvas, props.placeholder], host);
  const View = props.rooted ? RootedPdf : PdfBody;
  return (
    instead?.(host) ??
    (canvas || manifestId === "loading" ? (
      <ErrorBoundary shown={canvas} host={host}>
        <View {...props} host={host} />
      </ErrorBoundary>
    ) : null)
  );
}

/**
 * Its Root's: a deep link into it (a content state, a Manifest's `start`), or an annotation
 * picked, is the Root's `target` until it is there, as a Canvas's is. A PDF has no region to
 * frame, and no time: with no page, it is there at once.
 */
function RootedPdf(props: PdfViewProps & { host: ViewHost }) {
  const { clover } = useClover("Pdf");
  const target = useCloverSelector((state) => state.target);
  return (
    <PdfBody
      {...props}
      at={target?.canvasId === props.canvas?.id ? target : null}
      onArrive={clover.consumeTarget}
    />
  );
}

function PdfBody({
  canvas,
  manifestId,
  partOf,
  label,
  language,
  highContrast,
  className,
  controls = true,
  collapseControls = "auto",
  controlButtons,
  placeholder = true,
  headingLevel = 3,
  viewportKeys,
  options,
  at,
  onArrive,
  onContentStateChange,
  children,
  host,
}: PdfViewProps & { host: ViewHost }) {
  const { t } = useCloverTranslation();
  const [wrapper, setWrapper] = useState<HTMLElement | null>(null);
  const root = useRootLanguage(setWrapper as React.RefCallback<HTMLElement>);
  const contrast = useHighContrast(highContrast);
  const isFullscreen = useFullscreen(wrapper);
  const exitShown = useFullscreenExit(wrapper);
  const isNear = useNearViewport(wrapper);
  const instance = `clover-pdf-${useUniqueId()}`;
  const request = options?.request;
  const config =
    controls === false
      ? null
      : { ...ALL_CONTROLS, ...(controls === true ? {} : controls) };
  const isHeld = Boolean(viewportKeys);

  /* Its PDF: the one a `Choice` starts on, or that has been chosen. */
  const bodies = useMemo(() => pdfsOfView(canvas && [canvas]), [canvas]);
  const choices = useMemo(() => {
    const found = canvas ? findChoices([canvas]) : [];
    if (found[0]?.items.length === bodies.length) return found;
    // Several side by side, or beside a Choice, are one to choose from: each can be read.
    if (bodies.length < 2) return [];
    const items = bodies.map(({ id, label, language }) => ({
      id,
      label,
      language: asArray(language)[0] as string | undefined,
    }));
    return [{ key: canvas!.id, canvasId: canvas!.id, items }];
  }, [canvas, bodies]);
  const starting = useMemo(
    () => startingChoices(choices, language, () => true),
    [choices, language],
  );
  const [picked, setPicked] = useState<ChoiceSelections>({});
  const selections = { ...starting, ...picked };
  const body = bodies[selections[choices[0]?.key] ?? 0];
  const title = useMemo(
    () => pdfTitle({ label, body, canvas, partOf, language }),
    [label, body, canvas, partOf, language],
  );

  /*
   * Its placeholder first, where it has one. Opened, the next Canvas's opens too, with its
   * still in view until its first page shows, as an image's does.
   */
  const stills = useMemo(() => {
    const still = placeholder && canvas && placeholderStill(canvas);
    if (!still) return [];
    const alt = localize(canvas.label as never, language);
    return [{ ...still, alt: alt.text, lang: alt.lang }];
  }, [canvas, placeholder, language]);
  const [isOpened, setOpened] = useState(false);
  const isCovered = stills.length > 0 && !isOpened;
  useEffect(() => {
    // Beside the placeholder's code, not after it (`CanvasView`).
    const service = isCovered && stills[0].source.service;
    if (!service) return;
    void import("../../core/thumbnail");
    fetchInfo(service, { request }).catch(() => {});
  }, [isCovered, stills, request]);

  const {
    doc,
    column,
    labels,
    failed,
    language: spoken,
  } = useDocument(body?.id, request, isNear && !isCovered);
  /*
   * To the page a link names, or the last one it has, once: not while a template holds it
   * still on its first. Focus stays where it is, so the status says the page (WCAG 4.1.3).
   */
  const reached = useRef<PdfViewProps["at"]>(null);
  useEffect(() => {
    if (!at || at === reached.current) return;
    if (at.page) {
      if (!column || isHeld) return;
      column.turnTo(Math.min(at.page, column.count) - 1, true);
    }
    reached.current = at;
    onArrive?.();
  }, [at, column, isHeld, onArrive]);

  const isReady = useColumn(column, (state) => state.ready);
  const status = failed ? "error" : isReady ? "ready" : "loading";
  const isLoading =
    status === "loading" &&
    isNear &&
    !isCovered &&
    Boolean(body || manifestId === "loading");

  const contentStateChanged = useContentStateOutput(
    () =>
      manifestId === "loading" || !canvas
        ? null
        : buildContentState({ manifestId, canvasId: canvas.id }),
    onContentStateChange,
  );
  useEffect(
    () => contentStateChanged(),
    [canvas?.id, manifestId, contentStateChanged],
  );

  // Focus on what goes with the last PDF, a link in it or its note's Open, goes to the
  // column (WCAG 2.4.3).
  useKeptFocus([body?.id, doc], hasFocus(wrapper), () => host.current, true);

  /* The Canvas's own words, on the caption About opens. */
  const captionId = `caption-${instance}`;
  const captioned = useMemo(
    () =>
      config?.information && canvas && hasInformation(canvas) ? [canvas] : [],
    [config?.information, canvas],
  );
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
  const figureLabel =
    captioned.length && localize(canvas!.label as never, language).text
      ? captionLabelId(captionId, 0)
      : undefined;

  const name = useContainerName(
    title?.text ?? PDF,
    title?.lang,
    false,
    root.hostLanguage,
  );
  const keysId = `keys-${instance}`;
  // Only once they do something, and a template's in place of its own.
  const keys =
    viewportKeys ??
    (isReady && !isCovered
      ? {
          shortcuts: KEYS,
          description: t("pdfKeys"),
          lang: root.langOf("pdfKeys"),
        }
      : undefined);

  const onColumnKey = (event: React.KeyboardEvent) => {
    if (isHeld) return;
    // They scroll the pages, and turn none of Document's.
    if (event.key === "PageUp" || event.key === "PageDown")
      event.stopPropagation();
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const by = ZOOMS[event.key];
    if (by === undefined || !column) return;
    event.preventDefault();
    column.zoom(by);
  };

  const open = (id: string) =>
    body && (
      <OpenLink
        key={id}
        id={`${id}-${instance}`}
        address={body.id}
        title={title}
      />
    );
  const hasView = Boolean(config?.zoom || config?.reset || config?.fullPage);
  const hasRow = Boolean(config || stills.length);
  // Page 1 starts clear of the controls over the column's top, as does a link that takes
  // focus (WCAG 2.4.11): this view's own row, and what a layout has there beside it
  // (`--clover-canvas-lead-height`, Document's). Held, it has the room round it that a
  // layout gives a Canvas's picture (`--clover-canvas-inset`, `Canvas.css`), so it lies
  // where its still did.
  const top = hasRow
    ? "calc(var(--clover-canvas-controls-inset, 0px) + max(var(--clover-canvas-controls-height, 0px), var(--clover-canvas-lead-height, 0px)) + var(--clover-space-s, 0px))"
    : 0;
  // The last page and a link's foot end clear the same way of what lies over the view's
  // foot: its seek bar, and under that what a layout has there (`--clover-canvas-foot-height`).
  const hasSeek = Boolean(
    config && column && column.count > 1 && !failed && !isCovered && !isHeld,
  );
  const foot =
    "max(var(--clover-canvas-controls-inset, 6px), var(--clover-canvas-foot-height, 0px))";
  const bottom = hasSeek
    ? `calc(${foot} + var(--clover-control, 2.5rem) + var(--clover-space-s, 6px))`
    : "var(--clover-canvas-foot-height, 0px)";
  const room = isHeld
    ? undefined
    : {
        paddingInline: 0,
        paddingBlockStart: top,
        paddingBlockEnd: "var(--clover-pdf-foot)",
        scrollPaddingBlockStart: top,
        scrollPaddingBlockEnd: "var(--clover-pdf-foot)",
      };

  return (
    <HostLanguageContext.Provider value={root.hostLanguage}>
      <figure
        aria-labelledby={figureLabel}
        className={join("clover-canvas", "clover-pdf", className)}
        data-testid="clover-pdf"
        {...highContrastProps(contrast)}
        data-status={status}
        // The type its resource gives the PDF, as a Canvas's figure has it (`paintedType`).
        data-media={
          typeof body?.type === "string" ? body.type.toLowerCase() : undefined
        }
        data-fullscreen={isFullscreen}
        data-exit={exitShown || undefined}
        data-navigable="false"
        data-placeholder={stills.length ? isCovered : undefined}
        ref={root.ref}
        onKeyDown={(event) => {
          // Escape closes the open caption from anywhere in the figure, as a Canvas's does.
          if (
            event.key === "Escape" &&
            isCaptionOpen &&
            !event.defaultPrevented
          ) {
            event.preventDefault();
            closeCaption(false);
            return;
          }
          // Its keys work from its own controls too, as their popovers say.
          forwardShortcut(event, host.current);
        }}
        // Geometry inline: the figure fills its box with or without the stylesheet.
        style={
          {
            position: "relative",
            width: "100%",
            height: "100%",
            margin: 0,
            overflow: "hidden",
            isolation: "isolate",
            "--clover-pdf-foot": bottom,
          } as React.CSSProperties
        }
      >
        <ExitFullscreen hidden={!exitShown} />
        {hasRow && (
          <PdfControls
            instance={instance}
            config={config ?? NO_CONTROLS}
            collapse={collapseControls}
            controlButtons={controlButtons}
            column={column}
            covered={isCovered || isHeld}
            placeholder={
              stills.length > 0 && (
                <Suspense fallback={null}>
                  <PlaceholderToggle
                    instance={instance}
                    media={false}
                    active={isCovered}
                    onToggle={() => setOpened(isCovered)}
                    more={hasView}
                    name={hasView ? undefined : (title ?? { text: PDF })}
                  />
                </Suspense>
              )
            }
            choices={isCovered ? [] : choices}
            selections={selections}
            onSelect={(key, index) =>
              setPicked((current) => ({ ...current, [key]: index }))
            }
            canvas={canvas}
            language={language}
            request={request}
            open={(config?.open && open("pdfOpen")) || undefined}
            captionId={captioned.length ? captionId : undefined}
            captionOpen={isCaptionOpen}
            onCaptionToggle={() => setCaptionOpen((isOpen) => !isOpen)}
          >
            {config && children}
          </PdfControls>
        )}
        {/* Before the pages, so it is met before all of their words. */}
        {hasSeek && (
          <PdfSeek
            key={doc!.id}
            instance={instance}
            column={column!}
            labels={labels}
            foot={foot}
          />
        )}
        <div
          ref={host}
          className="clover-canvas-viewport"
          data-testid="clover-pdf-viewport"
          role={isHeld ? "img" : "group"}
          aria-roledescription={isReady && !isCovered ? PDF : undefined}
          {...name.props}
          aria-describedby={keys && keysId}
          aria-keyshortcuts={keys?.shortcuts}
          aria-busy={isLoading}
          tabIndex={0}
          onKeyDown={onColumnKey}
          // Geometry inline, beneath the rest of the figure, as a Canvas's viewport is.
          style={{
            position: "absolute",
            inset: "var(--clover-ring-room, 6px)",
            zIndex: -1,
            // Held, its first page whole, in the middle.
            display: isHeld ? "grid" : undefined,
            overflow: isHeld ? "hidden" : "auto",
            overflowAnchor: "none",
            direction: "ltr",
            ...room,
          }}
        >
          {doc && column && !failed && (
            <PdfPages
              key={doc.id}
              doc={doc}
              column={column}
              labels={labels}
              language={spoken ?? (asArray(body?.language)[0] as string)}
              headingLevel={headingLevel}
              held={isHeld}
            />
          )}
        </div>
        {/* In place as the pages scroll, where the column's own would go with them. */}
        <div className="clover-pdf-ring" aria-hidden="true" />
        {name.node}
        {keys && (
          <span
            id={keysId}
            style={visuallyHidden}
            {...languageProps(keys.lang)}
          >
            {keys.description}
          </span>
        )}
        <Status isLoading={isLoading} column={column} />
        <BodyUnloadable kind="pdf" shown={Boolean(failed) && !isCovered}>
          <span style={{ display: "flex", pointerEvents: "auto" }}>
            {open("pdfOpen-note")}
          </span>
        </BodyUnloadable>
        {stills.length > 0 && (
          <Suspense fallback={null}>
            <Placeholder
              instance={instance}
              stills={stills}
              vertical={false}
              media={false}
              active={isCovered}
              lingering={!isCovered && status === "loading"}
              onToggle={() => setOpened(isCovered)}
              request={request}
            />
          </Suspense>
        )}
        {isLoading && <Loading overlay />}
        {/* Last, as a `<figcaption>` must be first or last in its `<figure>`. */}
        {captioned.length > 0 && (
          <Caption
            id={captionId}
            canvases={captioned}
            open={isCaptionOpen}
            onClose={closeCaption}
            language={language}
          />
        )}
      </figure>
    </HostLanguageContext.Provider>
  );
}

/** How long a wait is before it is said: a quick one never is. */
const SLOW = 500;

/**
 * The view's one status, always there and outside the busy column (WCAG 4.1.3): that it is
 * loading, then the page a key has gone to, or that a picture can't be read.
 */
function Status({
  isLoading,
  column,
}: {
  isLoading: boolean;
  column?: PdfColumn;
}) {
  const { t, langOf } = useCloverTranslation();
  const said = useColumn(column, (state) => state.said);
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => setSlow(true), SLOW);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [isLoading]);
  const key = isLoading
    ? isSlow && "statusLoading"
    : said === "unread" && "statusError";
  return (
    <div role="status" style={visuallyHidden}>
      {key ? (
        <span {...languageProps(langOf(key))}>{t(key)}</span>
      ) : (
        !isLoading &&
        typeof said === "number" &&
        `${said + 1} / ${column!.count}`
      )}
    </div>
  );
}
