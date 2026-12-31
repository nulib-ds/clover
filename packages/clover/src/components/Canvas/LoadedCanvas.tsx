import React, { useCallback, useEffect, useRef, useState } from "react";

import type { CanvasAnnotation } from "./Annotations";
import type { CanvasHandle, CloverCanvasProps } from "./Canvas.types";
import CanvasView, { type CanvasViewProps } from "./CanvasView";
import { applyTarget, useRangeChapters } from "./fromManifest";
import { type IIIFCanvas, paintedMedia } from "./layout";
import { CanvasPending } from "../Body/Pending";
import { NoView } from "../Body/BodyAlert";
import { loadAnnotationSets } from "../../core/annotation-collection";
import {
  type AnnotationSet,
  addedFirst,
  pageLabel,
  readPage,
} from "../../core/annotation-sets";
import type { Target } from "../../core/content-state";
import type { AnnotationLink } from "../../core/link";
import { type Loaded, contentKey, loadContent } from "../../core/load";
import { pdfOfView } from "../../core/pdf";
import { type CloverRequest, requestKey } from "../../core/request";
import { useLoaded } from "../../hooks/useLoaded";
import { asArray } from "../../lib/asArray";
import { join } from "../../lib/classnames";

// The Ranges' reader, loaded only for a Canvas that plays: a still image has no chapters.
const loadRanges = () => import("../../core/ranges");

/** No Canvas to draw, the same each render. */
const NONE: IIIFCanvas[] = [];

/** The Manifest's items this can show: those of its type, or any but a Scene. */
const shownOf = ({ manifest }: Loaded, of?: "Canvas" | "Timeline") =>
  ((manifest.items ?? []) as IIIFCanvas[]).filter((each) =>
    of ? each.type === of : each.type !== "Scene",
  );

type View =
  /** `next` where something was up already: a view stands, empty, until this one comes. */
  | { state: "loading"; next?: boolean }
  | { state: "ready"; content: Loaded; canvas: IIIFCanvas }
  | { state: "error"; error: Error };

/**
 * A Canvas that loads what it draws (`iiifContent`), outside any `Root`, read as a Root
 * reads its content (`loadContent`): a Canvas, a Manifest (the Canvas a `start` or content
 * state names, or its first), a Collection (its first Manifest's), a content state, or
 * annotations given as the content. A `Timeline` loads through it too (`of`), taking a
 * Manifest's first Timeline; a Scene is never a Canvas's to draw. It draws the Canvas's own annotations (embedded or
 * referenced, and a content state's own annotation), unless the host gives its own, and follows a
 * linking annotation (Cookbook 0022) to another of the Manifest's Canvases, or to the
 * Manifest its target is `partOf`, unless the host takes `onAnnotationLink`. As a Root's
 * Canvas does, it plays with the chapters the Manifest's Ranges give what it plays, and a
 * content state's region or time opens it there, past its placeholder.
 *
 * Until it is drawn, the Canvas's box shows its background, with the loading mark along
 * the top and `aria-busy` (`CanvasPending`); if it will not load, an alert there says so,
 * with the error's own words. Never an empty or broken box. Loaded on demand, so a Canvas
 * handed its Canvases never carries it.
 */
export default function LoadedCanvas({
  iiifContent,
  className,
  onAnnotationLink,
  onReady,
  onMediaElement,
  placeholder = true,
  of,
  ...props
}: CanvasViewProps & {
  /** Only containers of this type: a `Timeline`'s. Any a Canvas draws, by default. */
  of?: "Canvas" | "Timeline";
}) {
  // By which a Root it is in knows the view for another resource's (`useRootFocus`).
  const classes = join(className, "clover-loaded");
  const [view, setView] = useState<View>({ state: "loading" });
  const request = props.options?.request;
  // As a Root knows its content: a new object alike does not reload.
  const key = contentKey(iiifContent);
  // A link followed to another Manifest, shown in place of the content until it changes.
  const [followed, setFollowed] = useState<
    (AnnotationLink & { key: string; manifestId: string }) | null
  >(null);
  const link = followed?.key === key ? followed : null;

  /*
   * Another content, or a link to another Manifest: the last one goes in this very render
   * (Mat, 2026-11-06: "flush the old … the first thing. even before the load of the new
   * resource"). A view stays, empty, while the next loads, so focus on the last, or on the
   * alert that said why it had none, keeps its place (WCAG 2.4.3).
   */
  const wanted = `${key}\n${link?.manifestId ?? ""}\n${link?.canvasId ?? ""}`;
  const [loadingFor, setLoadingFor] = useState(wanted);
  if (loadingFor !== wanted) {
    setLoadingFor(wanted);
    setView((current) => ({
      state: "loading",
      next: current.state !== "loading" || current.next,
    }));
  }

  useEffect(() => {
    let live = true;
    (async () => {
      const content = await loadContent(link?.manifestId ?? iiifContent!, {
        request,
      });
      const canvases = shownOf(content, of);
      const wanted = link?.canvasId ?? content.target?.canvasId;
      const canvas = canvases.find((each) => each.id === wanted) ?? canvases[0];
      if (!canvas) throw new Error(`It has no ${of ?? "Canvas"} to show.`);
      if (live) setView({ state: "ready", content, canvas });
    })().catch((error) => {
      if (live)
        setView({
          state: "error",
          error: error instanceof Error ? error : new Error(String(error)),
        });
    });
    return () => {
      live = false;
    };
    // Each key stands in for what may be a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, link?.manifestId, link?.canvasId, requestKey(request), of]);

  // The Canvas's own annotations, once it shows: they never hold it back.
  const ready = view.state === "ready" ? view : null;
  const [annotations, setAnnotations] = useState<CanvasAnnotation[]>([]);
  const given = Boolean(props.annotations);
  useEffect(() => {
    setAnnotations((current) => (current.length ? [] : current));
    if (!ready || given) return;
    let live = true;
    annotationsOf(ready.canvas, ready.content, request)
      .then((found) => {
        if (live && found.length) setAnnotations(found);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // The Canvas and what it came with, not the view's other changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready?.canvas, ready?.content, requestKey(request), given]);

  /*
   * A link to another of the Manifest's Canvases shows it at once; to another Manifest,
   * loads that one, there to show the Canvas named.
   */
  const follow = (target: AnnotationLink) => {
    if (!ready) return;
    const { manifest } = ready.content;
    const here = shownOf(ready.content, of).find(
      (canvas) => canvas.id === target.canvasId,
    );
    if (here) setView({ ...ready, canvas: here });
    else if (target.manifestId && target.manifestId !== manifest.id)
      setFollowed({ ...target, key, manifestId: target.manifestId });
  };

  /*
   * A content state's region or time, applied as a Root applies a deep link's
   * (`applyTarget`): once the Canvas is laid out, and once its media can play. Then let
   * go, and the placeholder stays away from the view it opened. A PDF's own view goes to the
   * page it names (`at`).
   */
  const linked =
    ready?.content.target?.canvasId === ready?.canvas.id &&
    Boolean(
      ready?.content.target?.region ||
        ready?.content.target?.time !== undefined ||
        ready?.content.target?.page,
    );
  const pending = useRef<Target | null>(null);
  const handle = useRef<CanvasHandle | null>(null);
  const media = useRef<HTMLVideoElement | null>(null);
  const shown = useRef<IIIFCanvas | null>(null);
  shown.current = ready?.canvas ?? null;
  const apply = useCallback(() => {
    const target = pending.current;
    if (!target || !shown.current) return;
    const hasMedia = paintedMedia(shown.current).length > 0;
    if (applyTarget(target, handle.current, media.current, hasMedia))
      pending.current = null;
  }, []);
  useEffect(() => {
    pending.current = linked ? (ready?.content.target ?? null) : null;
    apply();
  }, [ready?.content, ready?.canvas, linked, apply]);
  const handleReady = useCallback(
    (ready: CanvasHandle) => {
      handle.current = ready;
      ready.on("change", apply);
      apply();
      onReady?.(ready);
    },
    [apply, onReady],
  );
  const handleMediaElement = useCallback(
    (element: HTMLVideoElement | null) => {
      media.current = element;
      if (element) apply();
      onMediaElement?.(element);
    },
    [apply, onMediaElement],
  );
  const playing =
    ready && paintedMedia(ready.canvas).length ? ready.canvas : undefined;
  const ranges = useLoaded(loadRanges, Boolean(playing));
  const chapters = useRangeChapters(
    ready?.content.manifest,
    playing,
    props.language,
    ranges?.chaptersOf ?? null,
  );

  if (view.state === "ready")
    return (
      <CanvasView
        {...props}
        className={classes}
        manifestId={view.content.manifest.id}
        canvases={[view.canvas]}
        // Named as a Root's Canvas is: its own label, else its Manifest's; but a PDF, first
        // by its own title.
        label={
          props.label ??
          (pdfOfView([view.canvas])
            ? undefined
            : ((view.canvas.label as CloverCanvasProps["label"]) ??
              (view.content.manifest.label as CloverCanvasProps["label"])))
        }
        partOf={
          props.partOf ??
          (view.content.manifest.label as CloverCanvasProps["partOf"])
        }
        navPlace={
          props.navPlace ??
          (view.content.manifest as { navPlace?: unknown }).navPlace
        }
        services={(view.content.manifest as { services?: unknown }).services}
        annotations={props.annotations ?? annotations}
        onAnnotationLink={onAnnotationLink ?? follow}
        chapters={props.chapters ?? chapters}
        placeholder={placeholder && !linked}
        at={linked ? view.content.target : undefined}
        onReady={handleReady}
        onMediaElement={handleMediaElement}
      />
    );
  if (view.state === "loading" && !view.next)
    return <CanvasPending host={props.host} />;
  // The next on its way: nothing of the last one, its label and annotations included.
  return (
    <CanvasView
      {...props}
      className={classes}
      manifestId="loading"
      canvases={NONE}
      placeholder={placeholder}
      onReady={handleReady}
      onMediaElement={handleMediaElement}
      instead={
        view.state === "error"
          ? (host) => (
              <NoView error={view.error} className={classes} host={host} />
            )
          : undefined
      }
    />
  );
}

/**
 * The annotations on `canvas`, in the order a Root has them (`addedFirst`): a content
 * state's own, those given as the content or that a content state points at, then its own
 * pages (embedded ones read as they are, since upgrading them again breaks their targets'
 * fragments; referenced ones fetched and upgraded).
 */
async function annotationsOf(
  canvas: IIIFCanvas,
  content: Loaded,
  request: CloverRequest | undefined,
): Promise<CanvasAnnotation[]> {
  const pages = asArray<Record<string, any>>(canvas.annotations).filter(
    Boolean,
  );
  // A page the Canvas names twice is read once, embedded where either is.
  const ids = new Set<string>();
  const once = (page: Record<string, any>) =>
    !page.id || (!ids.has(page.id) && Boolean(ids.add(page.id)));
  const embedded = pages.filter((page) => page.items).filter(once);
  const referenced = pages.filter((page) => !page.items).filter(once);
  // Each with its page's label, which the menu and a recording's cues show, and its id,
  // by which the menu hides it.
  type PageSet = Pick<AnnotationSet, "id" | "label" | "entries">;
  const own: PageSet[] = [
    ...embedded.map((page, index) => ({
      id: page.id ?? `annotations-${index}`,
      label: pageLabel(page),
      entries: readPage(page, page.id ?? `annotations-${index}`, canvas.id),
    })),
    ...(referenced.length
      ? await loadAnnotationSets(referenced, { request })
      : []),
  ];
  const opened: PageSet[] = [
    ...(content.annotation
      ? [
          {
            id: "content-state",
            entries: readPage({ items: [content.annotation] }, "content-state"),
          },
        ]
      : []),
    ...(content.annotationSets ?? []),
  ];
  return addedFirst(own, opened).flatMap((set) =>
    set.entries
      .filter((entry) => entry.canvasId === canvas.id)
      .map((entry) => ({
        annotation: entry.annotation as CanvasAnnotation["annotation"],
        targetIndex: 0,
        pageId: set.id,
        added: opened.includes(set),
        ...(set.label ? { pageLabel: set.label } : {}),
        ...(entry.place ? { place: entry.place } : {}),
      })),
  );
}
