import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { BodyAlert } from "./BodyAlert";
import { type BodyRenderer, paintingBodies, pickRenderer } from "./renderers";
import ConnectedCanvas from "../Canvas/Connected";
import type { CloverCanvasProps } from "../Canvas/Canvas.types";
import { rendererSurface } from "../Canvas/rendererSurface";
import { useContainerName } from "../../i18n/useContainerName";
import { join } from "../../lib/classnames";
import { useClover, useCloverSelector } from "../../react/context";
import {
  useLangOf,
  useLocalized,
  useManifest,
  useT,
  useVisibleCanvases,
} from "../../react/hooks";
import { useRootContentState } from "../../react/useContentStateOutput";
import { Loading } from "../../ui/Loading";
import { CanvasPending } from "./Pending";
import { useHostControls } from "./useHostControls";
import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import { FloatToggles } from "../Split/FloatToggles";
import { useFloatsChain } from "../Split/useFloats";

/*
 * Presentation 4's other containers, each drawn by its own part, loaded the first time a
 * view of one shows: a page that never shows a Timeline or a Scene carries neither. Until
 * it arrives, the box shows the loading mark along its top, never nothing.
 */
const ConnectedTimeline = lazy(() => import("../Timeline/Connected"));
/** Each Root's Bodies in sight, by its `body` channel, the last told as its box. */
const boxesOf = new WeakMap<object, HTMLElement[]>();
const ConnectedScene = lazy(() => import("../Scene/Connected"));
/** What a control is called: its name, else its words. */
const nameOf = (control: Element) =>
  control.getAttribute("aria-label") ?? control.textContent;

export type BodyProps = Omit<
  CloverCanvasProps,
  "canvases" | "body" | "src" | "isTiledImage" | "viewingDirection"
> & {
  /** Props for the wrapping element, which gives the Body its size. */
  style?: React.CSSProperties;
  /** Renderers for this Body only; the Root's (`renderers` on `Root`) otherwise. */
  renderers?: BodyRenderer[];
};

/**
 * The current view of the Root, drawn by the part for its container: `Canvas` (images,
 * video), `Timeline` (sound) or `Scene` (3D), as Presentation 4 names them; or by a
 * renderer of your own that claims the view (by Canvas id, painting format or a test,
 * from `renderers` here or on the `Root`), which goes first. Children become controls in
 * the cluster. A renderer is handed them to place, and those it does not, the Body shows
 * over its view, where a Canvas's are.
 *
 * The Body needs a height to draw into. It is set inline, so it holds without the
 * stylesheet, through `--clover-body-height` (default `60vh`): set that property to
 * size it, `100%` to fill a sized parent.
 *
 * While the Root loads (the first Manifest, or the next one chosen) the Body is busy and
 * shows Clover's loading mark, a line along its top edge, over what it still shows; it
 * keeps its size and its background, so nothing moves. Where the Root could not load its
 * resource, the Body says so in its middle: the template's `Status` leaves the alert to
 * it (`error={false}`).
 */
export function Body({
  className,
  style,
  renderers,
  collapseControls,
  onContentStateChange,
  children,
  ...canvas
}: BodyProps) {
  const root = useClover("Body");
  // The Root's view, whatever draws it: Canvas, Timeline, Scene or a renderer of yours.
  useRootContentState(root.clover, onContentStateChange);
  const canvases = useVisibleCanvases();
  const bodies = useMemo(() => paintingBodies(canvases), [canvases]);
  const renderer = pickRenderer(renderers ?? root.renderers, {
    canvases,
    bodies,
  });
  const Renderer = renderer?.component;
  // The view's container: a Scene or a Timeline is drawn by its own part.
  const kind =
    canvases.find(({ type }) => type === "Scene" || type === "Timeline")
      ?.type ?? "Canvas";
  const busy = useCloverSelector((state) => state.status === "loading");
  /*
   * Its box, told to its Root (`clover.body`): what lies over its view goes in it, in the
   * box its renderer draws in (an `Inset` whose `container` is `"body"`).
   */
  const box = useRef<HTMLDivElement>(null);
  const failed = useCloverSelector((state) =>
    state.status === "error" && !state.manifest ? state.error : null,
  );
  /*
   * A view that a renderer of the page's shows is a group named as a Canvas names its own,
   * by its label, and takes focus where a Canvas's would (below, and from a link, the
   * Panel or Document's pages). What it shows may have no stop, or be a frame, which keeps
   * every key pressed in it (WCAG 2.1.1, N71). Never a stop of its own.
   */
  const t = useT();
  const langOf = useLangOf();
  const manifest = useManifest();
  const label = useLocalized(
    (canvas.label ?? canvases[0]?.label ?? manifest?.label) as Parameters<
      typeof useLocalized
    >[0],
  );
  const name = useContainerName(
    label.text || t("canvasImage"),
    label.text ? label.lang : langOf("canvasImage"),
  );
  /*
   * What the Root could not load, said in the Body, its code always there: loaded only
   * as loading fails, it would fail too where the network has gone, the very failure it
   * says, and take the Root with it (WCAG 4.1.3). As it comes, focus anywhere in the Root
   * on what goes with the failure (the view, a hotspot, a Panel with nothing left to show)
   * goes to it, so it is never left on the page (2.4.3). So too as one view follows
   * another, for focus in the Body on what goes with the last (a Canvas's view, where a
   * renderer of the page's shows the next): it goes to the next one's. Where focus was is
   * read as the render that brings either begins, while all of that is still there.
   */
  const view = failed ?? canvases;
  const shown = useRef(view);
  const refocus = useRef<Element | boolean | null>(false);
  if (shown.current !== view) {
    shown.current = view;
    const own = box.current;
    refocus.current = Boolean(
      (failed ? own?.closest(".clover-root") : own)?.contains(
        own!.ownerDocument.activeElement,
      ),
    );
  }
  /*
   * Over a view that a renderer of the page's shows, the controls it does not place are the
   * Body's to show. Focus on one goes with it, from one place to the other: which had it is
   * read as they change (`moving`), and its twin found, by its name or its words. One the
   * host gives no more has none, and is the host's to follow (a template's toggle, to its
   * Panel's edge).
   */
  const moving = useCallback(() => {
    const own = box.current;
    const active = own?.ownerDocument.activeElement ?? null;
    if (active !== own && own?.contains(active)) refocus.current ||= active;
  }, []);
  const { given, placed, unplaced } = useHostControls(
    Renderer && children,
    moving,
  );
  useEffect(() => {
    const was = refocus.current;
    if (!was) return;
    refocus.current = false;
    const own = box.current;
    const { activeElement, body } = own?.ownerDocument ?? document;
    // Focus the reader put somewhere of their own meanwhile stays there.
    if (
      activeElement &&
      activeElement !== body &&
      activeElement !== own &&
      activeElement.isConnected
    )
      return;
    const next =
      was === true
        ? (own?.querySelector<HTMLElement>(
            ".clover-body-alert, .clover-canvas-viewport",
          ) ?? own)
        : Array.from(
            own?.querySelectorAll<HTMLElement>("a, button") ?? [],
          ).find((control) => nameOf(control) === nameOf(was));
    next?.focus({ preventScroll: true });
  }, [view, placed]);
  useEffect(() => {
    const own = box.current;
    if (!own) return;
    const { body } = root.clover;
    const boxes = boxesOf.get(body) ?? [];
    boxesOf.set(body, boxes);
    boxes.push(own);
    body.emit(own);
    // Gone, the last still there is the Root's, where it has another.
    return () => {
      boxes.splice(boxes.indexOf(own), 1);
      if (body.get() === own) body.emit(boxes[boxes.length - 1] ?? null);
    };
  }, [root.clover]);
  /*
   * In a Split (`Split`), its pane stays in the row unless told otherwise, and the first
   * Body there draws, among its controls, the toggle of each pane the Split floats over
   * the others that has none of the page's own. So too for a Split around that one, a
   * Split in a pane of a Split: each Split it is in, out to the first that floats the
   * pane it is in, the Body with it. Not where it draws no controls of its host's
   * (`controls={false}`, a resource that failed), nor where a renderer of the page's
   * draws the view, which is given its host's own to place and no more: the Split then
   * draws them itself, along its top.
   */
  const chain = useFloatsChain(box);
  const [self] = useState(() => ({}));
  useIsomorphicLayoutEffect(() => {
    const stops = chain.map(({ floats, pane }) => floats.hold(pane, "body"));
    return () => stops.forEach((stop) => stop());
  }, [chain]);
  const away = chain.findIndex(
    ({ floats, pane }) => floats.modeOf(pane) === "over",
  );
  const reach =
    failed || Renderer || canvas.controls === false
      ? 0
      : away < 0
        ? chain.length
        : away;
  useIsomorphicLayoutEffect(() => {
    const stops = chain.slice(0, reach).map(({ floats }) => floats.claim(self));
    return () => stops.forEach((stop) => stop());
  }, [chain, reach, self]);
  /*
   * In the order they lie, from the start: each start pane's, the outermost first, then
   * each end pane's, the outermost last. The first on a side keeps the Body's corner
   * there, and the rest are in the row beside it (`Canvas.css`), so the outermost end
   * pane's goes before the others'.
   */
  const hosted = chain
    .slice(0, reach)
    .filter(({ floats }) => floats.hosts[0] === self);
  const from = (side: "start" | "end", levels: typeof hosted) =>
    levels.flatMap(({ floats }) =>
      floats.untoggled().filter((floater) => floater.side === side),
    );
  const ends = from("end", hosted);
  const toggles = [
    ...from("start", [...hosted].reverse()),
    ...ends.slice(-1),
    ...ends.slice(0, -1),
  ];
  const own = React.Children.toArray(children);
  const controls =
    toggles.length || own.length
      ? [
          toggles.length > 0 && (
            <FloatToggles key="clover-float-toggles" floaters={toggles} />
          ),
          ...own,
        ]
      : undefined;
  /*
   * Those a renderer leaves out show where a Canvas has its own, but for a Body told to show
   * none (`controls={false}`), as over a Canvas. A view may raise what it shows (a map
   * library's layers), so they are raised over all of it, and the Body is a layer of its own
   * while they are there, so they rise over nothing else. Inline, so it holds without the
   * stylesheet.
   */
  const over = canvas.controls !== false && unplaced.length > 0;

  return (
    <div
      ref={box}
      aria-busy={busy}
      {...(Renderer && { role: "group", tabIndex: -1, ...name.props })}
      className={join("clover-body", className)}
      data-renderer={Renderer ? "custom" : kind.toLowerCase()}
      style={{
        position: "relative",
        height: "var(--clover-body-height, 60vh)",
        isolation: over ? "isolate" : undefined,
        ...style,
      }}
    >
      {failed ? (
        <CanvasPending>
          <BodyAlert error={failed} focusable />
        </CanvasPending>
      ) : Renderer ? (
        <>
          {over && (
            <div
              className="clover-canvas-controls"
              style={{ position: "absolute", zIndex: 2147483647 }}
            >
              {unplaced}
            </div>
          )}
          <Renderer canvases={canvases} bodies={bodies}>
            {given}
          </Renderer>
          {name.node}
        </>
      ) : kind === "Scene" ? (
        <Suspense fallback={<Loading overlay />}>
          <ConnectedScene {...canvas}>{controls}</ConnectedScene>
        </Suspense>
      ) : kind === "Timeline" ? (
        <Suspense fallback={<Loading overlay />}>
          <ConnectedTimeline {...canvas}>{controls}</ConnectedTimeline>
        </Suspense>
      ) : (
        // Canvas's alone: a Timeline's and a Scene's controls are their own (as yet).
        <ConnectedCanvas
          {...canvas}
          collapseControls={collapseControls}
          surface={rendererSurface}
        >
          {controls}
        </ConnectedCanvas>
      )}
      {busy && <Loading overlay />}
    </div>
  );
}
