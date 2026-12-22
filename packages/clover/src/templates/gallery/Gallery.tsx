import React, { useCallback, useState } from "react";

import * as Clover from "../../parts";
import type {
  CanvasControlsConfig,
  CloverCanvasOptions,
  ItemsLayout,
  ItemsProps,
  PanelLayout,
  PanelSection,
  PanelSectionLabels,
  RootProps,
} from "../../parts";
import { useGivenAnnotations } from "../shared/givenAnnotations";
import { Lightbox, preloadLightbox } from "../shared/Lightbox";

export type GalleryProps = Omit<RootProps, "children"> & {
  /** The size of a grid cell. Default `10rem`, through `--clover-items-size`. */
  size?: string;
  /**
   * The Gallery's height: `"auto"` (the default) grows with its grid; a number (pixels)
   * or any CSS length fixes it, its padding inside, and the grid scrolls under the header.
   * At `"auto"` it grows, where its grid is shorter, to at least 85% of the window's height
   * (56rem at the most) while its lightbox is open; a height given holds.
   */
  height?: number | string;
  /**
   * The space between the grid's cells: a number (pixels) or any CSS length. Default the
   * Gallery's inset, `--clover-inset`.
   */
  gap?: number | string;
  /**
   * The grid, as its Items' layout: `grid`, square cells, or `masonry`, each picture at
   * its own proportions. Default `grid`.
   */
  items?: Extract<ItemsLayout, "grid" | "masonry">;
  /**
   * The line under each cell's label, where it has one (a Collection's members do): its
   * `summary`, its `navDate`, or `none`. Default `summary`.
   */
  secondary?: ItemsProps["secondary"];
  /**
   * The resource's summary under the title, cut to two lines with Read more under it where
   * it runs longer. Default `true`; `false` leaves it out, the title alone over the grid.
   */
  summary?: boolean;
  /**
   * How the lightbox moves on from the view it shows: a short strip of thumbnails
   * (Items' `slider`), or `pager`, Previous, the position and Next. Default `slider`.
   */
  lightboxItems?: "slider" | "pager";
  /**
   * The lightbox's background, any CSS color (`"#fff"`,
   * `"var(--clover-color-secondary)"`). Default none: the page shows through it, and the
   * grid and its header are out of sight while it is open. Given a color, it paints it,
   * and the grid stays in sight around it, dimmed where `--clover-template-lightbox-inset`
   * and `-backdrop` give it room and a backdrop.
   */
  lightboxBackgroundColor?: string;
  /**
   * The information panel beside the lightbox's view, as Default's and Document's is
   * beside theirs, and its toggle. Default `true`.
   */
  panel?: boolean;
  /**
   * Whether the panel starts open beside the lightbox's view. Default `true`. Where it has
   * no room there and would slide over the view, it starts closed.
   */
  defaultPanelOpen?: boolean;
  /** How the panel lays out its sections: `"accordion"` (the default) or `"tabs"`. */
  panelLayout?: PanelLayout;
  /**
   * The panel's sections, from Clover's own: with
   * `["contents", "search", "transcript", "annotations"]` it has those four, each still
   * only where the resource has data for it, and no panel at all where it has none of
   * them. Default: every section but the Map, as a Panel's.
   */
  panelSections?: readonly PanelSection[];
  /**
   * Default, Document and Gallery: the panel's Collection section for the Collection the
   * Manifest is `partOf`, fetched as it opens, listing its members (the Panel's
   * `partOfCollection`). Default `false`: only a Collection the Viewer was reached through
   * has the section, and About names the one it is part of either way.
   */
  partOfCollection?: boolean;
  /**
   * What a panel section's tab or heading says, in place of its word in Clover's interface language:
   * `{ annotations: "Chapters" }`, or a word by language tag to say it in several (the
   * Panel's `labels`).
   */
  panelLabels?: PanelSectionLabels;
  /** The downloads in the panel's About, where there is a `rendering`. Default `true`. */
  download?: boolean;
  /**
   * The languages to read the resource in, beside the panel's About heading, where what
   * it says of itself comes in several (the Panel's `languages`). Default `true`.
   */
  languages?: boolean;
  /**
   * Default, Document and Gallery: whether the panel's language toggle, beside its About
   * heading, also offers Clover's interface languages (its control labels, section
   * titles and announcements) that the resource has none of, the visitor's and the
   * site's, where they differ (the Panel's `interfaceLanguages`). Default `true`.
   */
  interfaceLanguages?: boolean;
  /**
   * Where the panel's width is remembered once the reader drags its bar
   * (`localStorage`). Default `"clover-template-gallery"`; `false` forgets it.
   */
  storageKey?: string | false;
  /**
   * Default, Document and Gallery: slide the lightbox's panel in and out beside its view
   * as its toggle opens and shuts it, as a drag on past its narrowest slides it out (the
   * Split's `animatePanes`); `false` shows and hides it at once. Where the page asks for
   * less motion, it always does. Default `true`.
   */
  animatePanes?: boolean;
  /**
   * The title's heading level, to fit the outline of the page around the layout (under
   * an `h2`, 3). The lightbox's title is a level below it. Default 2.
   */
  headingLevel?: number;
  /**
   * When the Body's view controls (zoom, the turns, reset, full screen) wait behind
   * More: `"auto"` (the default), only where its row cannot hold them all; `"always"`.
   * Its lightbox's Body's `collapseControls`.
   */
  collapseControls?: "auto" | "always";
  /**
   * Which of its lightbox's Body's controls it shows, as the Body's `controls` takes
   * them: `false` for none of them, or some (`{ fullPage: false }`). It leaves controls
   * out; the panel's toggle stays. Default `true`.
   */
  controls?: boolean | CanvasControlsConfig;
  /** Its lightbox's Body's Canvas `options`: its gestures, zoom limits and motion. */
  canvasOptions?: CloverCanvasOptions;
};

/** The heading level under another. Past 6, the parts' titles name what they head. */
const below = (level: number) => level + 1;

const length = (value: number | string) =>
  typeof value === "number" ? `${value}px` : value;

/**
 * A grid framed by what it opens, that opens a cell in a lightbox with the Body and the
 * pager. A Manifest: its title and summary, and a cell for each view (a spread is one
 * cell). A Collection: its own title and summary, and a cell for each member, which
 * shows that Manifest in the lightbox. Escape, the close button, or a press outside
 * closes it, and focus returns to the cell.
 */
export function Gallery({
  className,
  size,
  height = "auto",
  gap,
  items = "grid",
  secondary,
  summary = true,
  lightboxItems = "slider",
  lightboxBackgroundColor,
  panel = true,
  defaultPanelOpen = true,
  panelLayout = "accordion",
  panelSections,
  partOfCollection,
  panelLabels,
  download = true,
  languages = true,
  interfaceLanguages = true,
  storageKey = "clover-template-gallery",
  animatePanes,
  headingLevel = 2,
  collapseControls,
  controls,
  canvasOptions,
  style,
  ...root
}: GalleryProps) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  // Past h6 the title is no heading, and names the Viewer instead (`Clover.titled`).
  const title = Clover.titled(
    headingLevel,
    `${Clover.useUniqueId().replace(/:/g, "")}-title`,
  );
  const fixed = height !== "auto";
  const vars = {
    ...(size && { "--clover-items-size": size }),
    ...(fixed && { "--clover-template-gallery-height": length(height) }),
    ...(gap != null && { "--clover-template-gallery-gap": length(gap) }),
  } as React.CSSProperties;
  return (
    <Clover.Root
      className={["clover-template-gallery", className]
        .filter(Boolean)
        .join(" ")}
      style={{ ...style, ...vars }}
      data-height={fixed ? "fixed" : "auto"}
      // The lightbox's Body loads as the reader reaches for the gallery, not with the page.
      onPointerOver={preloadLightbox}
      onFocus={preloadLightbox}
      {...title.group}
      {...root}
      // The Body's gestures for every view inside, its maps' too (`Root`'s `gestures`).
      gestures={canvasOptions?.gestures ?? root.gestures}
    >
      <GalleryGrid
        title={title}
        // Its grid is a grid or masonry; anything else (an element's attribute) a grid.
        layout={items === "masonry" ? "masonry" : "grid"}
        secondary={secondary}
        summary={summary}
        onOpen={() => setOpen(true)}
      />
      <Lightbox
        open={open}
        onClose={close}
        headingLevel={below(headingLevel)}
        items={lightboxItems}
        backgroundColor={lightboxBackgroundColor}
        panel={panel}
        defaultPanelOpen={defaultPanelOpen}
        panelLayout={panelLayout}
        panelSections={panelSections}
        partOfCollection={partOfCollection}
        panelLabels={panelLabels}
        download={download}
        languages={languages}
        interfaceLanguages={interfaceLanguages}
        storageKey={storageKey}
        animatePanes={animatePanes}
        collapseControls={collapseControls}
        controls={controls}
        canvasOptions={canvasOptions}
      />
    </Clover.Root>
  );
}

function GalleryGrid({
  title,
  layout,
  secondary,
  summary,
  onOpen,
}: {
  title: ReturnType<typeof Clover.titled>;
  layout: NonNullable<GalleryProps["items"]>;
  secondary: GalleryProps["secondary"];
  summary: boolean;
  onOpen: () => void;
}) {
  // Opened as a Collection, the Root shows a member at a time: the grid is the
  // Collection's, its title and summary too.
  const collection = Clover.useCloverSelector((state) =>
    state.throughCollection ? state.collection : null,
  );
  /*
   * Opened on annotations (an AnnotationPage of tags across Manifests, as James Turner's;
   * Mat, 2026-11-01), the Root shows the Manifest of the one picked: the grid is the
   * annotations, a cell for each, titled by their page. Not an AnnotationCollection a
   * Manifest's pages are part of (Cookbook 0309): that Manifest's views are its grid.
   */
  const set = useGivenAnnotations();
  return (
    <>
      <header className="clover-template-gallery-header">
        <Clover.Label
          as={title.as}
          className="clover-template-gallery-title clover-template-title clover-title"
          label={
            (set ? set.label : collection?.label) as Clover.LabelProps["label"]
          }
          {...title.title}
        />
        {/*
         * Annotations have no summary of their own: the Manifest's is not theirs. Nor has
         * a Collection without one: the member the Root shows is not the Collection.
         */}
        {summary && !set && (!collection || collection.summary) && (
          <Clover.Summary
            className="clover-template-gallery-summary"
            value={collection?.summary}
          />
        )}
      </header>
      {/*
       * Choosing a member loads it, which the lightbox's Body shows. A "Loading…" here
       * would push the grid down and back up as it came and went: once the Collection
       * is in, the Status only announces.
       */}
      <Clover.Status loading={collection || set ? false : undefined} />
      {/* A grid even of one view: the gallery is its items, and one still opens. */}
      <Clover.Items
        layout={layout}
        secondary={secondary}
        of={set ? "annotations" : collection ? "members" : "views"}
        singleItem
        onSelect={onOpen}
        // Given a height, it scrolls (`Gallery.css`), its items the stops.
        {...Clover.noTabStop}
      />
    </>
  );
}
