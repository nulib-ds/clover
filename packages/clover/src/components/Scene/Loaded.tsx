import React, { useEffect, useState } from "react";

import type { IIIFScene } from "./models";
import { SceneView, type SceneViewProps } from "./SceneView";
import { CanvasPending } from "../Body/Pending";
import { NoView } from "../Body/BodyAlert";
import { contentKey, loadContent } from "../../core/load";
import { requestKey } from "../../core/request";
import { join } from "../../lib/classnames";

type View =
  /** `next` where something was up already: a view stands, empty, until this one comes. */
  | { state: "loading"; next?: boolean }
  | { state: "ready"; scene: IIIFScene; manifest: Record<string, unknown> }
  | { state: "error"; error: Error };

/**
 * A Scene that loads what it draws (`iiifContent`), outside any `Root`, read as a Root
 * reads its content (`loadContent`): a Scene, or a Manifest (the Scene a `start` or
 * content state names, else its first). Until it arrives, the Body's background and the
 * loading mark; if it will not load, an alert with the reason. Loaded on demand, so a
 * Scene handed its Scene never carries it.
 */
export default function LoadedScene({
  iiifContent,
  className,
  ...props
}: SceneViewProps) {
  // By which a Root it is in knows the view for another resource's (`useRootFocus`).
  const classes = join(className, "clover-loaded");
  const [view, setView] = useState<View>({ state: "loading" });
  const request = props.options?.request;
  // As a Root knows its content: a new object alike does not reload.
  const key = contentKey(iiifContent);

  /*
   * Another content: the last one goes in this very render, before the next is asked for
   * (Mat, 2026-11-06). A view stays, empty, while it loads, so focus on the last, or on the
   * alert that said why it had none, keeps its place (WCAG 2.4.3), as a Canvas's does.
   */
  const [loadingFor, setLoadingFor] = useState(key);
  if (loadingFor !== key) {
    setLoadingFor(key);
    setView((current) => ({
      state: "loading",
      next: current.state !== "loading" || current.next,
    }));
  }

  useEffect(() => {
    let live = true;
    (async () => {
      const content = await loadContent(iiifContent!, { request });
      const scenes = (
        (content.manifest.items ?? []) as unknown as IIIFScene[]
      ).filter((item) => item.type === "Scene");
      const wanted = content.target?.canvasId;
      const scene = scenes.find((each) => each.id === wanted) ?? scenes[0];
      if (!scene) throw new Error("It has no Scene to show.");
      if (live)
        setView({
          state: "ready",
          scene,
          manifest: content.manifest as unknown as Record<string, unknown>,
        });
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
  }, [key, requestKey(request)]);

  if (view.state === "ready")
    return (
      <SceneView
        {...props}
        className={classes}
        scene={view.scene}
        manifestId={String(view.manifest.id ?? "")}
        // Named as a Root's Scene is: its own label, else its Manifest's.
        label={props.label ?? view.scene.label ?? view.manifest.label}
      />
    );
  if (view.state === "loading" && !view.next)
    return <CanvasPending host={props.host} />;
  return (
    <SceneView
      {...props}
      className={classes}
      manifestId="loading"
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
