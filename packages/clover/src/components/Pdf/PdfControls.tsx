import React, { useCallback, useEffect, useState } from "react";

import { useColumn } from "./PdfPages";
import type { PdfColumn } from "./column";
import { MOST } from "./place";
import type { ChoiceGroup, ChoiceSelections } from "../Canvas/layout";
import { Fits } from "../Canvas/RowFits";
import type { CloverRequest } from "../../core/request";
import { localize } from "../../core/value";
import { hasFocus, useKeptFocus } from "../../hooks/useKeptFocus";
import { useLoaded } from "../../hooks/useLoaded";
import useWithinFullscreen from "../../hooks/useWithinFullscreen";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { toggleFullscreen } from "../../lib/fullscreen";
import Button from "../../ui/Button";
import ControlCluster, {
  type ControlSpec,
  renderControl,
} from "../../ui/ControlCluster";
import { SHORTCUTS } from "../../ui/Tip";
import type { ControlButtons } from "../../ui/controlButtons";
import { Choice, Reset, ZoomIn, ZoomOut } from "../../ui/controlGlyphs";
import { ExitFullScreenGlyph } from "../../ui/glyphs/ExitFullScreen";
import { FullScreenGlyph } from "../../ui/glyphs/FullScreen";
import { InformationGlyph } from "../../ui/glyphs/Information";

const loadImageControls = () => import("../Canvas/ImageControls");
const loadChoiceMenu = () => import("../Canvas/ChoiceMenu");

/** Which of a PDF's controls to show. */
export interface PdfControlSet {
  zoom: boolean;
  fullPage: boolean;
  reset: boolean;
  information: boolean;
  open: boolean;
}

interface PdfControlsProps {
  instance: string;
  config: PdfControlSet;
  /** Behind More where the row can't hold them, or always. */
  collapse: "auto" | "always";
  controlButtons?: ControlButtons;
  /** The pages, once there are any. */
  column?: PdfColumn;
  /** The pages don't show, behind a placeholder or held still: nothing here moves them. */
  covered: boolean;
  /** A placeholder's toggle, in the row's place for More. */
  placeholder?: React.ReactNode;
  choices: ChoiceGroup[];
  selections: ChoiceSelections;
  onSelect: (key: string, index: number) => void;
  canvas?: { id: string };
  language?: string;
  request?: CloverRequest;
  /** The link that opens the file itself (`OpenLink`), and its id. */
  open?: React.ReactElement<{ id: string }>;
  /** The Canvas's own words (`Caption`), where it has any. */
  captionId?: string;
  captionOpen: boolean;
  onCaptionToggle: () => void;
  /** A host's own controls, after these. */
  children?: React.ReactNode;
}

/**
 * A PDF's controls on one row, laid out and gathered behind More as a Canvas's are
 * (`Canvas/Controls.tsx`), of the same parts: the page's place, then what moves the pages
 * (zoom, reset, full screen), then the Choice, Open and About, then the host's.
 */
export function PdfControls({
  instance,
  config,
  collapse,
  controlButtons,
  column,
  covered,
  placeholder,
  choices,
  selections,
  onSelect,
  canvas,
  language,
  request,
  open,
  captionId,
  captionOpen,
  onCaptionToggle,
  children,
}: PdfControlsProps) {
  const { t, langOf } = useCloverTranslation();
  const [cluster, setCluster] = useState<HTMLDivElement | null>(null);
  const isFullscreen = useWithinFullscreen(cluster);
  const [isMoreOpen, setMoreOpen] = useState(false);
  const [isChoiceOpen, setChoiceOpen] = useState(false);
  const [fits, setFits] = useState(true);
  const zoom = useColumn(column, (state) => state.zoom);
  const least = useColumn(column, (state) => state.least);

  const control = (
    key: "zoomIn" | "zoomOut" | "reset" | "fullPage",
    words: string,
    glyph: React.ReactElement,
    spec: Partial<ControlSpec>,
  ) => {
    const id = `${key}-${instance}`;
    return {
      id,
      node: renderControl(
        { key, id, label: t(words), lang: langOf(words), glyph, ...spec },
        controlButtons,
      ),
    };
  };
  /** One that zooms, unavailable where it would do nothing, as before the pages come. */
  const zoomer = (
    key: "zoomIn" | "zoomOut" | "reset",
    words: string,
    glyph: React.ReactElement,
    by: 1 | 0 | -1,
    isAtEnd: boolean,
  ) =>
    control(key, words, glyph, {
      shortcut: SHORTCUTS[key],
      unavailable: zoom === undefined || isAtEnd,
      onClick: () => column?.zoom(by),
    });
  const view = covered
    ? []
    : [
        config.zoom &&
          zoomer("zoomIn", "imageZoomIn", <ZoomIn />, 1, zoom! >= MOST),
        config.zoom &&
          zoomer("zoomOut", "imageZoomOut", <ZoomOut />, -1, zoom! <= least!),
        config.reset &&
          zoomer("reset", "imageResetZoom", <Reset />, 0, zoom === 1),
        config.fullPage &&
          control(
            "fullPage",
            isFullscreen ? "imageExitFullScreen" : "imageFullScreen",
            isFullscreen ? <ExitFullScreenGlyph /> : <FullScreenGlyph />,
            // Straight from the press, as a browser goes full screen for nothing else.
            { onClick: (event) => void toggleFullscreen(event.currentTarget) },
          ),
      ].filter((item) => item !== false);

  const choiceId = `choice-${instance}`;
  const own =
    choices.length === 1 && localize(choices[0].label as any, language);
  const choiceName =
    own && own.text
      ? own
      : { text: t("canvasChoice"), lang: langOf("canvasChoice") };
  const ChoiceMenu = useLoaded(loadChoiceMenu, choices.length > 0)?.default;
  const closeChoice = useCallback(
    (restoreFocus: boolean) => {
      setChoiceOpen(false);
      if (restoreFocus) document.getElementById(choiceId)?.focus();
    },
    [choiceId],
  );
  const rest = [
    choices.length > 0 && {
      id: choiceId,
      node: renderControl(
        {
          key: "choice",
          id: choiceId,
          label: choiceName.text,
          lang: choiceName.lang,
          glyph: <Choice />,
          onClick: () => setChoiceOpen((isOpen) => !isOpen),
          expanded: isChoiceOpen,
          controls: isChoiceOpen ? `${choiceId}-menu` : undefined,
        },
        controlButtons,
      ),
    },
    open && { id: open.props.id, node: open },
    captionId && {
      id: `information-${instance}`,
      node: (
        <Button
          key="information"
          id={`information-${instance}`}
          label={t("informationPanelTabsAbout")}
          lang={langOf("informationPanelTabsAbout")}
          onClick={onCaptionToggle}
          expanded={captionOpen}
          controls={captionId}
        >
          <InformationGlyph />
        </Button>
      ),
    },
  ].filter((item) => item !== false && item !== undefined && item !== "");

  // More's tray, as a Canvas's: a placeholder's toggle is More, wherever it shows.
  const isAlways = collapse === "always" || Boolean(placeholder);
  const ImageControls = useLoaded(
    loadImageControls,
    Boolean(placeholder) || ((isAlways || !fits) && view.length > 0),
  )?.ImageControls;
  const tucked = (fits && !isAlways) || !ImageControls ? [] : view;
  const isDeck = Boolean(placeholder && ImageControls);
  // What goes into the tray as its code comes takes focus on it there (WCAG 2.4.3).
  useKeptFocus([isDeck, tucked.length > 0], hasFocus(cluster), () =>
    document.getElementById(`${isDeck ? "placeholder" : "more"}-${instance}`),
  );
  useEffect(() => {
    if (!tucked.length) setMoreOpen(false);
  }, [tucked.length]);

  const figures =
    column && !covered && column.count > 1 ? `page-${instance}` : undefined;
  const nodes = (items: typeof rest) => items.map(({ node }) => node);
  return (
    <>
      <ControlCluster fit clusterRef={setCluster}>
        {figures && <Place id={figures} column={column!} />}
        {!tucked.length && nodes(view)}
        {!isDeck && placeholder}
        {ImageControls && (tucked.length > 0 || isDeck) && (
          <ImageControls
            instance={instance}
            open={isDeck ? tucked.length > 0 : isMoreOpen}
            onOpenChange={setMoreOpen}
            toggle={isDeck ? placeholder : undefined}
          >
            {nodes(tucked)}
          </ImageControls>
        )}
        {nodes(rest)}
        {children}
      </ControlCluster>
      {!isAlways && cluster && (
        <Fits
          cluster={cluster}
          ids={[
            ...(figures ? [figures] : []),
            ...[...view, ...rest].map(({ id }) => id),
          ]}
          more={`more-${instance}`}
          fits={fits}
          settled={fits || tucked.length > 0 || !view.length}
          onFits={setFits}
        />
      )}
      {/* The Body's own child, as a Canvas's is, so a control's Tip is over it. */}
      {ChoiceMenu && isChoiceOpen && choices.length > 0 && (
        <ChoiceMenu
          id={`${choiceId}-menu`}
          triggerId={choiceId}
          label={choiceName.text}
          labelLang={choiceName.lang}
          language={language}
          choices={choices}
          canvases={canvas && [canvas]}
          request={request}
          selections={selections}
          onSelect={onSelect}
          onClose={closeChoice}
          offers={() => true}
        />
      )}
    </>
  );
}

/**
 * The page at the column's top, "3 / 137", for the eye alone: a status says it after a key,
 * and each page is named by it (`PdfPages.tsx`). It keeps the room of its widest, so nothing
 * beside it moves, and goes whole where the row has no room for it (`Pdf.css`).
 */
function Place({ id, column }: { id: string; column: PdfColumn }) {
  const top = useColumn(column, (state) => state.top)!;
  const { count } = column;
  return (
    <span className="clover-pdf-place-room" aria-hidden="true">
      <span id={id} className="clover-pdf-place">
        <span>{`${top + 1} / ${count}`}</span>
        <span hidden>{`${count} / ${count}`}</span>
      </span>
    </span>
  );
}
