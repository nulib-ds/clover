import React, { Suspense, lazy } from "react";

import type { CloverCanvasProps } from "./Canvas.types";
import CanvasView from "./CanvasView";
import { rendererSurface } from "./rendererSurface";
import { unloadable } from "../Body/BodyAlert";
import { CanvasPending } from "../Body/Pending";
import { useKeptPart } from "../../hooks/useKeptFocus";
import { useOptionalClover } from "../../react/context";

/*
 * Connected mode is loaded only when a Canvas finds itself in a Root, so a standalone
 * Canvas does not carry it. `Clover.Body` imports it directly, so in a Viewer it is
 * already in the bundle and this resolves at once. Code that cannot be loaded is said in
 * the part's place, as a Body says it (`unloadable`), never thrown through the page.
 */
const ConnectedCanvas = lazy(() => import("./Connected").catch(unloadable));
// What a Canvas loads for itself (`iiifContent`): only for one that is given that.
const LoadedCanvas = lazy(() => import("./LoadedCanvas").catch(unloadable));

/**
 * EXPERIMENTAL. Clover's own 2D renderer for images, video and sound, drawn with WebGL2
 * and falling back to Canvas2D.
 *
 * - **Inside a `Root`**, given no `canvases`, `body` or `src`, it shows the Root's current
 *   view and reports back to it: a deep link's region or time, the media element, the end
 *   of playback for auto-advance.
 * - **Standalone** (or given something to draw), it draws exactly what it is handed and
 *   knows nothing of the Manifest around it; given `iiifContent`, it loads that Canvas
 *   itself.
 */
const Canvas: React.FC<CloverCanvasProps> = (props) => {
  const root = useOptionalClover();
  const loads = props.iiifContent !== undefined && props.canvases === undefined;
  const handed =
    props.canvases !== undefined ||
    props.body !== undefined ||
    props.src !== undefined;
  const host = useKeptPart([loads, handed]);
  if (loads)
    return (
      <Suspense key="loads" fallback={<CanvasPending host={host} />}>
        <LoadedCanvas {...props} surface={rendererSurface} host={host} />
      </Suspense>
    );
  // Its box, busy, while its part loads, as every Body part's: never an empty box.
  return root && !handed ? (
    <Suspense fallback={<CanvasPending host={host} />}>
      <ConnectedCanvas {...props} surface={rendererSurface} host={host} />
    </Suspense>
  ) : (
    <CanvasView {...props} surface={rendererSurface} host={host} />
  );
};

export type { IIIFCanvas, ViewingDirection } from "./layout";
export type {
  CanvasHandle,
  CloverCanvasOptions,
  CloverCanvasProps,
} from "./Canvas.types";

export default Canvas;
