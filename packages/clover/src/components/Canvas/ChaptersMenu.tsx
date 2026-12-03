import React, { useEffect, useState } from "react";

import ControlMenu from "./ControlMenu";
import {
  type TransportChapter,
  chapterAt,
  chapterPicture,
} from "./media/Transport";
import { formatTime } from "./media/useMediaController";
import type { CloverRequest } from "../../core/request";
import { languageProps } from "../../i18n/direction";
import { ChapterEntry } from "../../ui/ChapterEntry";
import { radioPick } from "../../ui/radioPick";

interface ChaptersMenuProps {
  id: string;
  /** The control that opens the menu, which toggles it itself. */
  triggerId: string;
  label: string;
  labelLang?: string;
  chapters: TransportChapter[];
  /** The recording's element, where it is: none yet over the placeholder's still. */
  element: HTMLMediaElement | null;
  /** Go to a chapter's start, opening the recording first where it is not yet. */
  onChapter: (start: number) => void;
  /** Over the recording's still: the arrow keys only move the check (below). */
  overStill?: boolean;
  /** How the chapters' pictures are fetched. */
  request?: CloverRequest;
  /** Close, returning focus to the control that opened it when `restoreFocus`. */
  onClose: (restoreFocus: boolean) => void;
}

/**
 * A recording's chapters, from the controls at the top, beside its annotations (Mat,
 * 2026-11-01: "to the left of it place the chapters toggle … should no longer be below";
 * the transport's menu until then): each with where it starts, as radio buttons, the one
 * playing checked and its picture under it, as Contents shows the current entry's. Its
 * keys are Contents' and the annotations menu's (`ui/radioPick`): a press, Space or Enter
 * picks one, which goes there and closes the menu; the arrow keys go from one to the next
 * and leave it open. Where they have captured
 * thumbnails, each is listed as Contents lists it (`ChapterEntry`, #441): its thumbnail at
 * its start, its title over its time; the one playing marked as ever. Over the recording's still
 * (`overStill`), where going there opens the recording and plays it, the arrow keys only
 * move the check, so looking through the names never starts the sound (WCAG 3.2.2):
 * a pick goes. Each label carries its language (WCAG 3.1.2). Titled at its top,
 * as the annotations menu is, in Clover's interface language ("Chapters"), the title its
 * group's name.
 */
const ChaptersMenu: React.FC<ChaptersMenuProps> = ({
  id,
  triggerId,
  label,
  labelLang,
  chapters,
  element,
  onChapter,
  overStill = false,
  request,
  onClose,
}) => {
  const [time, setTime] = useState(() => element?.currentTime ?? 0);
  useEffect(() => {
    if (!element) return;
    const update = () => setTime(element.currentTime);
    update();
    element.addEventListener("timeupdate", update);
    element.addEventListener("seeked", update);
    return () => {
      element.removeEventListener("timeupdate", update);
      element.removeEventListener("seeked", update);
    };
  }, [element]);
  const current = chapterAt(chapters, time);
  // Captured thumbnails, each chapter's beside it, where any has one (#441).
  const pictured = chapters.some(chapterPicture);
  const go = (index: number) => {
    onChapter(chapters[index].start);
    setTime(chapters[index].start);
  };
  return (
    <ControlMenu
      data-testid="clover-canvas-chapters"
      id={id}
      onClose={onClose}
      triggerId={triggerId}
    >
      <fieldset className="clover-canvas-menu-group">
        {/* Titled as the annotations menu is, in Clover's interface language. */}
        <legend
          className="clover-canvas-menu-legend"
          {...languageProps(labelLang)}
        >
          {label}
        </legend>
        {chapters.map((chapter, index) => (
          <label
            className="clover-canvas-menu-item clover-canvas-chapters-item"
            key={chapter.id ?? index}
            // The one playing, drawn by it with no `:has()` (`ChaptersMenu.css`).
            data-selected={index === current || undefined}
          >
            <input
              type="radio"
              name={id}
              {...radioPick({
                checked: index === current,
                // Over the still, an arrow key's move only marks it: a pick goes.
                onMove: () =>
                  overStill ? setTime(chapters[index].start) : go(index),
                onPick: () => {
                  go(index);
                  onClose(true);
                },
              })}
            />
            {pictured ? (
              <ChapterEntry
                label={chapter.label}
                lang={chapter.lang || undefined}
                start={chapter.start}
                picture={chapterPicture(chapter)}
                request={request}
              />
            ) : (
              <>
                <span className="clover-cue-time">
                  {formatTime(chapter.start)}
                </span>{" "}
                {/* Only the name carries its language: the time is in digits. */}
                <span
                  className="clover-cue-text"
                  {...languageProps(chapter.lang || undefined)}
                >
                  {chapter.label}
                </span>
              </>
            )}
          </label>
        ))}
      </fieldset>
    </ControlMenu>
  );
};

export default ChaptersMenu;
