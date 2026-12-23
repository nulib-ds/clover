import React, { useMemo, useRef } from "react";

import { AnnotationItem, type EntryActions, canvasOf } from "../AnnotationMenu";
import type { PlacedAnnotation } from "../Annotations";
import ControlMenu from "../ControlMenu";
import type { IIIFCanvas } from "../layout";
import type { CloverRequest } from "../../../core/request";
import { languageProps } from "../../../i18n/direction";
import { useCloverTranslation } from "../../../i18n/useCloverTranslation";
import { useContainerName } from "../../../i18n/useContainerName";

/**
 * What joined numbers open (`JoinedNumbers`): each of their annotations, as the Canvas's
 * annotations menu lists it (`AnnotationItem`), its number first. The menu's keyboard, too,
 * but for one thing: an arrow key only points at an annotation, marked on the picture (its
 * words are here, so no popover says them again), as the view that went to it would close
 * this list. A press, Space or Enter picks it.
 */
export default function NumberMenu({
  id,
  triggerId,
  name,
  lang,
  members,
  numbers,
  selected,
  canvases = [],
  language,
  request,
  onActivate,
  onPick,
  onClose,
}: {
  id: string;
  /** The control that opened it, which toggles it itself. */
  triggerId: string;
  name: string;
  /** The language of `name`, where it is not the page's. */
  lang?: string;
  members: readonly PlacedAnnotation[];
  numbers: ReadonlyMap<string, number>;
  selected: string | null;
  canvases?: readonly IIIFCanvas[];
  language?: string;
  request?: CloverRequest;
  onActivate: (id: string | null) => void;
  onPick: (entry: PlacedAnnotation) => void;
  onClose: (restoreFocus: boolean) => void;
}) {
  const { t, langOf } = useCloverTranslation();
  const named = useContainerName(name, lang);
  const handlers = useRef({ onActivate, onPick, onClose });
  handlers.current = { onActivate, onPick, onClose };
  const actions = useMemo<EntryActions>(
    () => ({
      select: (entry, play) => {
        if (play !== false) handlers.current.onPick(entry as PlacedAnnotation);
      },
      activate: (id) => handlers.current.onActivate(id),
      close: () => handlers.current.onClose(true),
      place: () => {},
    }),
    [],
  );
  // What one whose body is a place says it does, before it is chosen (WCAG 3.2.2).
  const onMap = `${id}-on-map`;
  return (
    <ControlMenu
      // Its entries drawn as the Canvas's annotations menu's, the same parts and rules.
      className="clover-canvas-annotation-menu"
      data-testid="clover-canvas-annotation-joined-menu"
      id={id}
      triggerId={triggerId}
      onClose={onClose}
      inside
    >
      <span
        hidden
        id={onMap}
        {...languageProps(langOf("annotationsShowPlace"))}
      >
        {t("annotationsShowPlace")}
      </span>
      <fieldset {...named.props}>
        {named.node}
        <div className="clover-annotations-list">
          {members.map((entry, index) => (
            <AnnotationItem
              key={entry.id}
              name={id}
              onMap={onMap}
              annotation={entry}
              canvas={canvasOf(entry, canvases)}
              number={index + 1}
              numberShown={numbers.get(entry.id)}
              checked={selected === entry.id}
              language={language}
              request={request}
              actions={actions}
            />
          ))}
        </div>
      </fieldset>
    </ControlMenu>
  );
}
