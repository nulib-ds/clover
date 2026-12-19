import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";

import { Announcer } from "../../components/Root/Announcer";
import {
  type RootStateOptions,
  useRootState,
} from "../../components/Root/useRootState";
import type { Clover } from "../../core/clover";
import { HostLanguageContext } from "../../i18n/hostLanguage";
import {
  RootNameContext,
  useGroupWhenNamed,
  useRootName,
} from "../../i18n/rootName";
import { CloverContext } from "../../react/context";
import { useHighContrast } from "../../hooks/useHighContrast";
import { useRootLanguage } from "../../i18n/useRootLanguage";
import type { HostedProps } from "../host";
import { CloverApiContext, cloverApi } from "./api";
import { loadRenderers, useLoaded } from "./later";

/**
 * `<clover-root>`: a `Root` whose element is the page's own (`specs/root.ts`). The host
 * draws no element for it: it takes `class="clover-root"` and `data-status` itself, its
 * live region goes last inside it, and the page's markup in it stays as written. Its
 * parts are its descendants, wherever the page puts them.
 *
 *   <clover-root iiif-content="https://example.org/manifest.json">
 *     <clover-body></clover-body>
 *     <clover-label as="h2"></clover-label>
 *   </clover-root>
 */
export function RootElement({ hosted, props, children }: HostedProps) {
  // The page's renderers' adapter, only for a root given them, which waits for it.
  const rendering = useLoaded(loadRenderers, Boolean(props.renderers));
  // Nothing to load yet: its parts wait.
  if (!props.iiifContent || (props.renderers && !rendering)) return null;
  return (
    <LoadedRoot
      element={hosted.element}
      props={props}
      toRenderers={rendering?.toRenderers}
    >
      {children}
    </LoadedRoot>
  );
}

function LoadedRoot({
  element,
  props,
  toRenderers,
  children,
}: {
  element: HTMLElement;
  props: HostedProps["props"];
  toRenderers?: (value: unknown) => RootStateOptions["renderers"];
  children: React.ReactNode;
}) {
  const {
    canvasId,
    manifestId,
    lang,
    highContrast,
    onReady,
    renderers,
    "aria-label": label,
    "aria-labelledby": labelledBy,
    ...rest
  } = props as unknown as RootStateOptions & {
    lang?: string;
    highContrast?: boolean;
    onReady?: (clover: unknown) => void;
    renderers?: unknown;
    "aria-label"?: string;
    "aria-labelledby"?: string;
  };
  // The mode for every part inside, as React's `Root` writes it: the page's, or the reader's.
  const contrast = useHighContrast(highContrast);
  // The page's language, read where the element is, or its own `lang`.
  const root = useRootLanguage(undefined, lang);
  root.ref(element);
  /*
   * `canvas-id` and `manifest-id` are where it opens, and the reader moves on from
   * there. Changed later, they move the reader. Its events are its callbacks.
   */
  const adapted = useMemo(
    () => toRenderers?.(renderers),
    [toRenderers, renderers],
  );
  const [context, status, , shown] = useRootState({
    ...rest,
    defaultCanvasId: canvasId,
    defaultManifestId: manifestId,
    renderers: adapted,
  });
  const { clover, language } = context;
  /*
   * `root.clover`, for a part of the page's: one for the root's Clover, reading its
   * language as it is now. Kept, and sent with `clover-ready`, while the root is drawn.
   */
  const now = useRef({ language, host: root.hostLanguage });
  now.current = { language, host: root.hostLanguage };
  const api = useMemo(
    () =>
      cloverApi(
        clover,
        () => now.current.language,
        () => now.current.host,
      ),
    [clover],
  );
  useLayoutEffect(() => {
    onReady?.(api);
    return () => onReady?.(null);
  }, [api, onReady]);
  useMoveTo(clover, canvasId, (id) => clover.goTo(id));
  useMoveTo(clover, manifestId, (id) => void clover.goToManifest(id));

  useLayoutEffect(() => {
    element.classList.add("clover-root");
    return () => element.classList.remove("clover-root");
  }, [element]);
  useLayoutEffect(() => {
    element.setAttribute("data-status", status);
  }, [element, status]);
  // Until it shows its first content, or why it has none, as React's `Root` marks it.
  useLayoutEffect(() => {
    element.toggleAttribute("data-pending", !shown);
    return () => element.removeAttribute("data-pending");
  }, [element, shown]);
  useLayoutEffect(() => {
    element.toggleAttribute("data-high-contrast", contrast);
    return () => element.removeAttribute("data-high-contrast");
  }, [element, contrast]);
  useLayoutEffect(
    () => () => element.removeAttribute("data-status"),
    [element],
  );
  /*
   * Its name for the page, its `aria-label` or `aria-labelledby`, which every landmark
   * inside adds to its own ("Items 1 / 2"), as React's `Root` reads it. Named, the
   * element is a group where the page gives it no role, as ARIA names no generic element
   * (`rootName.tsx`).
   */
  const name = useRootName(label, labelledBy);
  useGroupWhenNamed(element, name.named);

  return (
    <CloverContext.Provider value={context}>
      <HostLanguageContext.Provider value={root.hostLanguage}>
        <CloverApiContext.Provider value={api}>
          <RootNameContext.Provider value={name.context}>
            {children}
            {createPortal(
              <>
                {name.node}
                <Announcer clover={clover} language={language} />
              </>,
              element,
            )}
          </RootNameContext.Provider>
        </CloverApiContext.Provider>
      </HostLanguageContext.Provider>
    </CloverContext.Provider>
  );
}

/** Move the reader when an attribute changes, not when it is first read. */
function useMoveTo(
  clover: Clover,
  id: string | undefined,
  move: (id: string) => void,
) {
  const shown = useRef(id);
  useEffect(() => {
    if (id && id !== shown.current) move(id);
    shown.current = id;
  }, [clover, id]); // eslint-disable-line react-hooks/exhaustive-deps
}
