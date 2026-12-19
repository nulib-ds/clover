import React, { Suspense, lazy, useMemo } from "react";

import type { ViewerProps } from "../../components/Viewer/Viewer";
import {
  RootNameContext,
  useGroupWhenNamed,
  useRootName,
} from "../../i18n/rootName";
import { Default } from "../../templates/default/Default";
import type { HostedProps } from "../host";
import { loadRenderers, useLoaded } from "./later";

/*
 * The templates a viewer names: Default with the element, as most pages use it; Document
 * and Gallery each loaded the first time one is shown, its styles beside it (the
 * `templates` run, `index.ts`).
 */
const Document = lazy(() =>
  import("../../templates/document/Document").then((module) => ({
    default: module.Document,
  })),
);
const Gallery = lazy(() =>
  import("../../templates/gallery/Gallery").then((module) => ({
    default: module.Gallery,
  })),
);
const TEMPLATES = { default: Default, document: Document, gallery: Gallery };
type Named = keyof typeof TEMPLATES;

/*
 * The props only some templates take, by the templates that do: each template is handed
 * its own, and none of another's, which it would pass on to its root's element.
 */
const ONLY: Record<string, readonly Named[]> = {
  header: ["default"],
  panel: ["default", "gallery"],
  items: ["default", "gallery"],
  singleItem: ["default", "document"],
  fill: ["default"],
  panelToggle: ["default"],
  defaultPanelOpen: ["default", "document", "gallery"],
  panelLayout: ["default", "document", "gallery"],
  panelSections: ["default", "document", "gallery"],
  partOfCollection: ["default", "document", "gallery"],
  panelLabels: ["default", "document", "gallery"],
  download: ["default", "document", "gallery"],
  languages: ["default", "document", "gallery"],
  storageKey: ["default", "document", "gallery"],
  animatePanes: ["default", "document", "gallery"],
  defaultSidebarOpen: ["document"],
  size: ["gallery"],
  height: ["gallery"],
  gap: ["gallery"],
  secondary: ["gallery"],
  summary: ["gallery"],
  lightboxItems: ["gallery"],
  lightboxBackgroundColor: ["gallery"],
};

/** An attribute's word as an author might write it: any case, spaces around it. */
const wordOf = (value: string) => value.trim().toLowerCase();

/**
 * `<clover-viewer>` (`specs/viewer.ts`): Clover's Viewer in the template it names,
 * Default's by default, with that template's own attributes. `storage-key="false"`
 * forgets the reader's widths, as `storageKey={false}` does. `header` reads as a boolean
 * does (present, its header; `"false"`, none), but for `"collection"`, Default's
 * `header="collection"`.
 */
export function ViewerElement({ hosted, props }: HostedProps) {
  /*
   * Its name for the page, where several sit side by side: its `aria-label` or
   * `aria-labelledby`, which every landmark in its template adds to its own ("Items 1 /
   * 2"), as a named Root's do. The element is the group, where the page gives it no
   * role; its template's Root is not named again, which would say the name twice.
   */
  const name = useRootName(props["aria-label"], props["aria-labelledby"]);
  useGroupWhenNamed(hosted.element, name.named);
  const named: Named =
    typeof props.template === "string" && props.template in TEMPLATES
      ? (props.template as Named)
      : "default";
  const given: Record<string, unknown> = Object.fromEntries(
    Object.entries(props).filter(
      ([prop]) =>
        prop !== "template" &&
        prop !== "aria-label" &&
        prop !== "aria-labelledby" &&
        (ONLY[prop]?.includes(named) ?? true),
    ),
  );
  const rendering = useLoaded(loadRenderers, Boolean(props.renderers));
  const renderers = useMemo(
    () => rendering?.toRenderers(props.renderers),
    [rendering, props.renderers],
  );
  if (props.renderers && !rendering) return null;
  given.renderers = renderers;
  if (typeof given.storageKey === "string")
    given.storageKey =
      wordOf(given.storageKey) === "false" ? false : given.storageKey;
  if (typeof given.header === "string") {
    const word = wordOf(given.header);
    given.header =
      word === "false" ? false : word === "collection" ? word : true;
  }
  // The template itself, as the Viewer draws a template it is given.
  const Template = TEMPLATES[named] as React.ComponentType<
    Partial<ViewerProps>
  >;
  return (
    <RootNameContext.Provider value={name.context}>
      <Suspense fallback={null}>
        <Template
          {...(given as Partial<ViewerProps>)}
          iiifContent={props.iiifContent as ViewerProps["iiifContent"]}
        />
      </Suspense>
      {name.node}
    </RootNameContext.Provider>
  );
}
