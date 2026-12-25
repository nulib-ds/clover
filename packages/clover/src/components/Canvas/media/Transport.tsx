import React, {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { TransportButton } from "./TransportButton";
import { useBarHeight } from "./useBarHeight";
import { type MediaController, formatTime } from "./useMediaController";
import { alongBar, gapMask, gapsOf, lengthOnBar, seekShare } from "./seekGaps";
import { placeMenu } from "./placeMenu";
import type { SeekMark } from "./SeekMarks";
import type { CloverRequest } from "../../../core/request";
import { imageSource } from "../../../core/thumbnail";
import { useLoaded } from "../../../hooks/useLoaded";
import { languageCode } from "../../../i18n/languageCode";
import { SHORTCUTS, Tip } from "../../../ui/Tip";
import { noTabStop } from "../../../ui/noTabStop";
import { chooseByArrow } from "../../../ui/radioKeys";
import { useOneOpen } from "../../../ui/useOneOpen";
import {
  CaptionsIcon,
  ExitFullScreenIcon,
  FillIcon,
  FitIcon,
  FullScreenIcon,
  PauseIcon,
  PlayIcon,
  VolumeHighIcon,
  VolumeMutedIcon,
} from "../../../ui/mediaIcons";
import { useContainerName } from "../../../i18n/useContainerName";
import { useCloverTranslation } from "../../../i18n/useCloverTranslation";
import { visuallyHidden } from "../../../ui/visuallyHidden";
import { toggleFullscreen } from "../../../lib/fullscreen";
import { enterNativeFullscreen } from "../../../lib/videoFullscreen";
import useFullscreenSupported from "../../../hooks/useFullscreenSupported";
import { languageProps } from "../../../i18n/direction";

interface TransportProps {
  instance: string;
  controller: MediaController;
  kind: "video" | "audio";
  /**
   * The caption tracks: each one's name, the language it is written in, and the language
   * of its cues.
   */
  captions: Array<{ label: string; lang?: string; language?: string }>;
  /** The caption track showing, or -1 for none. */
  activeCaption: number;
  onCaptionChange: (index: number) => void;
  /** Offer full screen at the end of the bar (a lone media Canvas has no other controls). */
  fullscreen?: boolean;
  isFullscreen?: boolean;
  /** The video, which goes full screen in the system player where the root cannot. */
  video?: HTMLVideoElement | null;
  /** Chapters, from the Manifest's Ranges: marked on the seek bar and listed in a menu. */
  chapters?: TransportChapter[];
  /** A chapter (its `id`) marked from outside, as hovering it in `Contents` does. */
  highlightedChapter?: string | null;
  /** The chapter under the pointer on the seek bar, by its `id`; null as it leaves. */
  onChapterHighlight?: (id: string | null) => void;
  /** How the chapters' pictures are fetched: the host's credentials and headers. */
  request?: CloverRequest;
  /**
   * A lone video's fit, fitted (the default) or filling the Body, centered either way:
   * one control, left of full screen, named for what a press does (Mat, 2026-11-01).
   */
  fill?: { filled: boolean; onToggle: () => void };
  /** Annotations on the recording's time, each a point over the seek bar (`SeekMarks`). */
  marks?: SeekMark[];
  /** The annotation picked, by its `id`. */
  selectedMark?: string | null;
  onMarkSelect?: (id: string) => void;
  onMarkActivate?: (id: string | null) => void;
}

/*
 * The annotations' points over the seek bar, loaded only for a recording with any, so
 * one without carries none of their code (`SeekMarks.tsx`).
 */
const SeekMarks = lazy(() =>
  import("./SeekMarks").then((module) => ({ default: module.SeekMarks })),
);
/** What the seek area's pointer passes over, without loading them to know it. */
const SEEK_MARKS = ".clover-canvas-transport-marks";

export interface TransportChapter {
  /** Its Range's id, by which a list beside the Canvas names it. */
  id?: string;
  label: string;
  /** The language the label is written in (WCAG 3.1.2). */
  lang?: string;
  start: number;
  end?: number;
  /**
   * A picture of it (its Range's `thumbnail`, Cookbook 0229): a URL, shown as it is, or a
   * IIIF image, asked of its service as its `info.json` allows.
   */
  thumbnail?: string | Record<string, unknown>;
}

/** A chapter's picture as a source, a URL given as it is. */
export const chapterPicture = (chapter?: TransportChapter) =>
  typeof chapter?.thumbnail === "string"
    ? { src: chapter.thumbnail }
    : imageSource(chapter?.thumbnail as Record<string, any> | undefined);

/**
 * The chapter playing at `time`: the last to start at or before it, or -1; none past its
 * end where no other has begun since (a film's last Range ending before the film does).
 */
export function chapterAt(chapters: TransportChapter[], time: number): number {
  let found = -1;
  chapters.forEach((candidate, index) => {
    if (candidate.start <= time) found = index;
  });
  const end = chapters[found]?.end;
  return end !== undefined && time >= end ? -1 : found;
}

/** An option of a transport menu: its name and its language. */
interface TransportOption {
  label: string;
  lang?: string;
  /** The language of what it chooses (a caption track's cues), shown as its code. */
  language?: string;
}

/**
 * Whether a page may set the volume. iOS leaves it to the device's buttons, and reads
 * back 1 whatever it is set to, so a slider there would move and do nothing.
 */
let volumeSettable: boolean | undefined;
function canSetVolume(): boolean {
  if (volumeSettable === undefined) {
    if (typeof document === "undefined") return true;
    const probe = document.createElement("video");
    probe.volume = 0.5;
    volumeSettable = probe.volume === 0.5;
  }
  return volumeSettable;
}

/**
 * A menu button over a set of radio options, the captions': open on press, closed by
 * Escape, an outside press, a second press, picking an option with a pointer or Enter, or
 * keyboard focus moving on past it. The arrow keys move through the options, each chosen
 * as it is reached, and leave it open, as a Choice's menu does. Closing from inside hands
 * focus back to the button. A choice with nowhere to go, so every change chooses: its
 * arrow keys are `ui/radioKeys`', and `ui/radioPick`, which tells a move from a pick for
 * the lists that lead somewhere, stays out of a recording's first view.
 */
function TransportMenu({
  id,
  label,
  labelLang,
  button,
  icon,
  active,
  current,
  options,
  selected,
  onSelect,
}: {
  id: string;
  label: string;
  /** The language of `label`, where it is not the page's. */
  labelLang?: string;
  button: string;
  icon: React.ReactNode;
  active?: boolean;
  /** The option in use, given to assistive technology as the button's description. */
  current?: TransportOption;
  options: TransportOption[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLFieldSetElement>(null);
  // Whether the last press in the menu was a pointer's, whose pick closes it. `detail`
  // cannot tell: Chrome and Safari pass a label's click on to its radio with `detail` 0,
  // as they send an arrow key's.
  const pointer = useRef(false);
  const name = useContainerName(label, labelLang);
  const coded = options.some((option) => languageCode(option.language));
  useOneOpen(open, () => setOpen(false));
  const dismiss = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    // A press that closed it last time says nothing of what comes into it now.
    pointer.current = false;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        // Escape from inside the menu hands focus back to its button, not to the page,
        // and closes nothing else: not a modal `<dialog>` around it, nor a floating
        // Panel. Heard in the capture phase, before the page's handlers.
        if (menu.current?.contains(document.activeElement)) {
          event.preventDefault();
          trigger.current?.focus();
        }
      } else if (menu.current?.contains(event.target as Node)) {
        // A press inside the menu: its options and its button handle it.
        return;
      }
      setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close, true);
    };
  }, [open]);
  // Placed before it paints, and again as the Body, the bar or its options (a track
  // the media adds) change size.
  useLayoutEffect(() => {
    const options = list.current;
    const wrapper = menu.current;
    const transport = wrapper?.closest<HTMLElement>(".clover-canvas-transport");
    const bodyBox = wrapper?.closest<HTMLElement>(".clover-canvas-media");
    if (!open || !options || !wrapper || !transport || !bodyBox) return;
    const place = () => placeMenu(options, wrapper, transport, bodyBox);
    place();
    const observer = new ResizeObserver(place);
    observer.observe(bodyBox);
    observer.observe(transport);
    observer.observe(options);
    return () => observer.disconnect();
  }, [open]);
  return (
    <div
      className="clover-canvas-transport-menu"
      ref={menu}
      // Open over the Body, it would cover the control focus moves on to (WCAG
      // 2.4.11), so it closes, leaving focus there. Focus that goes nowhere (a press on
      // the menu's own text, another window) leaves it open.
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (open && next instanceof Node && !menu.current?.contains(next)) {
          setOpen(false);
        }
      }}
    >
      <button
        // Named only while it is drawn, open (WCAG 4.1.2), as every menu's control is.
        aria-controls={open ? id : undefined}
        aria-describedby={current ? `${id}-current` : undefined}
        aria-expanded={open}
        aria-label={label}
        {...languageProps(labelLang)}
        className="clover-canvas-transport-button"
        data-active={active ? "" : undefined}
        data-button={button}
        onClick={() => setOpen((value) => !value)}
        ref={trigger}
        type="button"
      >
        {icon}
        <Tip label={label} />
      </button>
      {current && (
        // Hidden, yet still read as the description: the name stays the Tip's.
        <span hidden id={`${id}-current`} {...languageProps(current.lang)}>
          {current.label}
        </span>
      )}
      {open && name.node}
      {open && (
        <fieldset
          {...name.props}
          {...noTabStop}
          className="clover-canvas-transport-options"
          id={id}
          ref={list}
        >
          {options.map((option, index) => {
            const code = languageCode(option.language);
            return (
              <label
                className="clover-canvas-transport-option"
                key={index}
                // The one showing, drawn by it with no `:has()` (`Transport.css`).
                data-selected={selected === index || undefined}
                onPointerDown={() => {
                  pointer.current = true;
                }}
              >
                <input
                  checked={selected === index}
                  name={id}
                  onChange={() => onSelect(index)}
                  onClick={() => {
                    if (pointer.current) dismiss();
                  }}
                  // A key's focus comes to rest whole in sight, as `keepRowClear` has
                  // a list's: the radio lies over its row (`Transport.css`).
                  onFocus={(event) => {
                    if (!pointer.current)
                      event.target.scrollIntoView?.({ block: "nearest" });
                  }}
                  onKeyDown={(event) => {
                    pointer.current = false;
                    chooseByArrow(event);
                    if (event.key === "Enter") {
                      event.preventDefault();
                      onSelect(index);
                      dismiss();
                    }
                  }}
                  type="radio"
                />
                {/*
                 * The code of its cues' language ("EN", "IT"), where any option has one: so a
                 * reader who cannot read a name can still tell its language. An option
                 * without one (Off) keeps the column, its cell empty and unread.
                 */}
                {coded &&
                  (code ? (
                    <>
                      <span className="clover-canvas-transport-code">
                        {code}
                      </span>{" "}
                    </>
                  ) : (
                    <span
                      className="clover-canvas-transport-code"
                      aria-hidden="true"
                    />
                  ))}
                <span
                  className="clover-cue-text"
                  {...languageProps(option.lang)}
                >
                  {option.label}
                </span>
              </label>
            );
          })}
        </fieldset>
      )}
    </div>
  );
}

/** The popover an element holds itself, if it holds one. */
const tipIn = (element: Element) =>
  element.querySelector<HTMLElement>(":scope > .clover-tip");

/** Whether keyboard focus is on an element: where `:focus-visible` is unknown, not. */
const focusVisible = (element: Element) => {
  try {
    return element.matches(":focus-visible");
  } catch {
    return false;
  }
};

/**
 * Clover's own transport for a Canvas's video or sound, styled as the Player's bar:
 * the seek bar across the top, play, volume and time below, captions to the right.
 *
 * Native controls throughout — a range input is the seek bar and the volume — so every
 * control is reachable and named without a widget library, and drives the element only
 * through the headless controller.
 */
const Transport: React.FC<TransportProps> = ({
  instance,
  controller,
  kind,
  captions,
  activeCaption,
  onCaptionChange,
  fullscreen = false,
  isFullscreen = false,
  video,
  chapters = [],
  highlightedChapter = null,
  onChapterHighlight,
  request,
  fill,
  marks = [],
  selectedMark,
  onMarkSelect,
  onMarkActivate,
}) => {
  const { t, langOf } = useCloverTranslation();
  // Where the root cannot go full screen (iPhone), a video still can, in the system player.
  const canFullscreen = useFullscreenSupported() || kind === "video";
  const bar = useRef<HTMLDivElement>(null);
  useBarHeight(bar);
  const { paused, currentTime, duration, buffered, muted, volume } = controller;
  // The chapter playing.
  const chapter = chapterAt(chapters, currentTime);
  /*
   * The chapter under the pointer on the seek bar: its stretch of the bar drawn out, the
   * time under the pointer and the chapter's title in a popover over it, and the host
   * told (`onChapterHighlight`), for a list beside the Canvas to mark. Keyboard focus on
   * the bar shows the playing chapter's, at the time playing. Set only as the pointer
   * crosses from one chapter to the next, and its time from one second to the next, so a
   * move along the bar renders little. One marked from outside (`highlightedChapter`) has
   * its stretch drawn out only: a popover away from the pointer could not be hovered
   * (WCAG 1.4.13).
   */
  const [pointed, setPointed] = useState(-1);
  // The second under the pointer, as the popover writes it (Mat, 2026-10-28: "show where
  // the cursor is within the range").
  const [pointedAt, setPointedAt] = useState(0);
  const pointedRef = useRef(-1);
  const point = (index: number) => {
    if (pointedRef.current === index) return;
    pointedRef.current = index;
    setPointed(index);
    onChapterHighlight?.(chapters[index]?.id ?? null);
  };
  const [seekFocused, setSeekFocused] = useState(false);
  // Over the bar, or keyboard focus on it: its popover shows, a chapter's or the time alone.
  const [pointing, setPointing] = useState(false);
  const previewed = pointing ? pointed : seekFocused ? chapter : -1;
  const tipShown = (pointing || seekFocused) && duration > 0;
  /*
   * A chapter with captured thumbnails among them, as Contents and the chapters menu list
   * it (`ChapterEntry`, #441): its thumbnail at its start, its title over the time under
   * the pointer, one row, the thumbnail the one those load, at one size, kept as the time
   * moves. Its code only for such chapters, so a recording's first view weighs no more;
   * without them, the title under the time, as ever.
   */
  const chapterRow = useLoaded(loadChapterEntry, chapters.some(chapterPicture));
  // The time under the pointer, else where it plays; in the chapter's row where it has one.
  const time = pointing ? pointedAt : currentTime;
  const row = chapterRow && previewed >= 0;
  const marked =
    pointed >= 0
      ? pointed
      : chapters.findIndex(
          (each) => each.id !== undefined && each.id === highlightedChapter,
        );
  /*
   * While the popover shows, the caption cues stay above it: how far its top is from the
   * figure's foot, `--clover-transport-preview-top`, which the captions keep their foot
   * over (`MediaBody.css`). Taken from the popover alone, so a cue's own glide never
   * skews it; measured as it shows, and again if it wraps.
   */
  const seekArea = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = seekArea.current;
    const figure = area?.closest<HTMLElement>(".clover-canvas");
    const tip = area && previewed >= 0 ? tipIn(area) : null;
    if (!figure || !tip) return;
    const top = "--clover-transport-preview-top";
    const place = () =>
      figure.style.setProperty(
        top,
        `${figure.getBoundingClientRect().bottom - tip.getBoundingClientRect().top}px`,
      );
    place();
    const observer = new ResizeObserver(place);
    observer.observe(tip);
    return () => {
      observer.disconnect();
      figure.style.removeProperty(top);
    };
  }, [previewed]);
  // Where a chapter lies along the bar, in percent of the thumb's travel (`alongBar`).
  const along = (index: number) => {
    const { start, end = duration } = chapters[index];
    return {
      left: (start / duration) * 100,
      width: ((end - start) / duration) * 100,
    };
  };

  const playKey = paused ? "playerPlay" : "playerPause";
  const captionsOff = {
    label: t("playerCaptionsOff"),
    lang: langOf("playerCaptionsOff"),
  };
  const muteKey = muted ? "playerUnmute" : "playerMute";
  const fullscreenKey = isFullscreen
    ? "imageExitFullScreen"
    : "imageFullScreen";
  const progress = duration ? (currentTime / duration) * 100 : 0;
  // A gap in the seek bar where a chapter begins or ends (Mat, 2026-10-28), and none
  // follows: past the last one's end, a film runs on outside any (Mat, 2026-10-29).
  const gaps = useMemo(() => {
    const at = gapsOf(chapters, duration);
    return at.length ? gapMask(at) : undefined;
  }, [chapters, duration]);
  const loaded = duration ? (buffered / duration) * 100 : 0;
  const hasFullscreen = fullscreen && canFullscreen;

  /*
   * The control keyboard focus is on. One the next recording does not have (it has no
   * captions, or no chapters) goes with focus on it, which would drop focus to the page:
   * Play takes it instead (WCAG 2.4.3). Focus that left for somewhere else forgets it.
   */
  const focused = useRef<HTMLElement | null>(null);
  const play = useRef<HTMLButtonElement>(null);
  // After every render: any control may go (Fill, the annotations' points, a menu).
  useLayoutEffect(() => {
    const control = focused.current;
    if (!control || control.isConnected) return;
    focused.current = null;
    const active = document.activeElement;
    if (!active || active === document.body) play.current?.focus();
  });

  return (
    <div
      className="clover-canvas-transport"
      data-kind={kind}
      data-testid="clover-canvas-transport"
      onFocus={(event) => {
        focused.current = event.target;
      }}
      onBlur={(event) => {
        const control = event.target;
        const next = event.relatedTarget;
        if (next instanceof Node) {
          if (!event.currentTarget.contains(next)) focused.current = null;
          return;
        }
        // To nowhere: a press beside the bar, another window, or the control removed.
        // Only a removed one is kept, for the effect above.
        queueMicrotask(() => {
          if (focused.current === control && control.isConnected) {
            focused.current = null;
          }
        });
      }}
    >
      <div
        ref={seekArea}
        className="clover-canvas-transport-seek-area"
        onPointerMove={(event) => {
          const over = event.target as Element;
          // Over an annotation's point, its own popover, not the chapter's.
          if (over.closest(SEEK_MARKS)) {
            setPointing(false);
            point(-1);
            return;
          }
          // Over its popover, the chapter it shows stays.
          if (!duration || over.closest(".clover-tip")) return;
          const at = seekShare(event.currentTarget, event.clientX) * duration;
          setPointing(true);
          setPointedAt(Math.floor(at));
          point(chapterAt(chapters, at));
        }}
        onPointerLeave={() => {
          setPointing(false);
          point(-1);
        }}
        style={
          tipShown
            ? ({
                // Over a chapter's middle; with none there, over the time it shows.
                "--clover-transport-preview": alongBar(
                  previewed >= 0
                    ? along(previewed).left + along(previewed).width / 2
                    : (time / duration) * 100,
                ),
              } as React.CSSProperties)
            : undefined
        }
      >
        {onMarkSelect && marks.length > 0 && (
          <Suspense fallback={null}>
            <SeekMarks
              marks={marks}
              duration={duration}
              selected={selectedMark}
              onSelect={onMarkSelect}
              onActivate={onMarkActivate}
            />
          </Suspense>
        )}
        <input
          aria-label={t("playerSeek")}
          lang={langOf("playerSeek")}
          // Where it is, and in which chapter, as the popover shows it to the eye.
          aria-valuetext={`${formatTime(currentTime)} / ${formatTime(duration)}${
            chapter >= 0 ? `, ${chapters[chapter].label}` : ""
          }`}
          className="clover-canvas-transport-seek"
          onFocus={(event) => setSeekFocused(focusVisible(event.currentTarget))}
          onBlur={() => setSeekFocused(false)}
          max={duration || 0}
          min={0}
          onChange={(event) => controller.seek(Number(event.target.value))}
          step="any"
          data-gaps={gaps ? "" : undefined}
          style={
            {
              "--clover-transport-progress": `${progress}%`,
              "--clover-transport-loaded": `${loaded}%`,
              // The mask, and where the thumb is along it, which it never cuts.
              ...(gaps && {
                "--clover-transport-gaps": gaps,
                "--clover-transport-at": progress / 100,
              }),
            } as React.CSSProperties
          }
          type="range"
          value={currentTime}
        />
        {marked >= 0 && duration > 0 && (
          <span
            aria-hidden="true"
            className="clover-canvas-transport-chapter-span"
            style={{
              left: alongBar(along(marked).left),
              width: lengthOnBar(along(marked).width),
            }}
          />
        )}
        {tipShown && (
          // Made anew for each chapter, so it measures itself into the Body each time.
          <Tip
            key={previewed}
            lead={row ? undefined : formatTime(time)}
            label={
              row ? (
                <chapterRow.ChapterEntry
                  label={chapters[previewed].label}
                  lang={chapters[previewed].lang}
                  start={time}
                  picture={chapterPicture(chapters[previewed])}
                  request={request}
                />
              ) : (
                (chapters[previewed]?.label ?? "")
              )
            }
            lang={chapters[previewed]?.lang}
          />
        )}
      </div>

      {/*
       * One row while it fits. On a narrow Body, two: the time and chapter over the
       * buttons (`Transport.css`), so none is cut off (WCAG 1.4.10).
       */}
      <div className="clover-canvas-transport-bar" ref={bar}>
        <TransportButton
          words={playKey}
          button={paused ? "play" : "pause"}
          shortcut={SHORTCUTS.play}
          onClick={controller.toggle}
          buttonRef={play}
        >
          {paused ? <PlayIcon /> : <PauseIcon />}
        </TransportButton>

        <TransportButton
          words={muteKey}
          button="mute"
          shortcut={SHORTCUTS.mute}
          onClick={controller.toggleMute}
        >
          {muted || volume === 0 ? <VolumeMutedIcon /> : <VolumeHighIcon />}
        </TransportButton>
        {canSetVolume() && (
          <input
            aria-label={t("playerVolume")}
            lang={langOf("playerVolume")}
            className="clover-canvas-transport-volume"
            max={1}
            min={0}
            onChange={(event) =>
              controller.setVolume(Number(event.target.value))
            }
            step={0.05}
            style={
              {
                "--clover-transport-progress": `${(muted ? 0 : volume) * 100}%`,
              } as React.CSSProperties
            }
            type="range"
            value={muted ? 0 : volume}
            // Heard as a share, "50%", never "0.5" (WCAG 4.1.2).
            aria-valuetext={`${Math.round((muted ? 0 : volume) * 100)}%`}
          />
        )}

        {/* Where it is: the time, and the chapter playing. It takes the room between. */}
        <span className="clover-canvas-transport-status">
          <span className="clover-canvas-transport-time">
            {/*
             * Each figure's name before it, out of sight: a plain span takes no name of
             * its own (WAI-ARIA's generic role), and the seek bar's value says the same.
             */}
            <span>
              <span
                style={visuallyHidden}
                {...languageProps(langOf("playerCurrentTime"))}
              >
                {t("playerCurrentTime")}{" "}
              </span>
              {formatTime(currentTime)}
            </span>
            <span aria-hidden="true"> / </span>
            <span>
              <span
                style={visuallyHidden}
                {...languageProps(langOf("playerDuration"))}
              >
                {t("playerDuration")}{" "}
              </span>
              {formatTime(duration)}
            </span>
          </span>
          {chapter >= 0 && (
            <span
              className="clover-canvas-transport-chapter"
              {...languageProps(chapters[chapter].lang)}
            >
              {chapters[chapter].label}
            </span>
          )}
        </span>

        {/*
         * The controls at the end keep together, at the end of their row, and wrap onto
         * a row of their own, the bar's last, where they would not fit beside the rest.
         */}
        {(captions.length > 0 || hasFullscreen || fill) && (
          <div className="clover-canvas-transport-end">
            {captions.length > 0 && (
              <TransportMenu
                id={`${instance}-captions`}
                label={t("playerCaptions")}
                labelLang={langOf("playerCaptions")}
                button="captions"
                icon={<CaptionsIcon on={activeCaption >= 0} />}
                active={activeCaption >= 0}
                current={captions[activeCaption] ?? captionsOff}
                options={[captionsOff, ...captions]}
                selected={activeCaption + 1}
                onSelect={(index) => onCaptionChange(index - 1)}
              />
            )}
            {fill && (
              <TransportButton
                words={fill.filled ? "playerFit" : "playerFill"}
                button="fill"
                onClick={fill.onToggle}
              >
                {fill.filled ? <FitIcon /> : <FillIcon />}
              </TransportButton>
            )}
            {hasFullscreen && (
              <TransportButton
                words={fullscreenKey}
                button="fullscreen"
                // Straight from the click: the Fullscreen API only honors a
                // user gesture.
                onClick={(event) =>
                  void toggleFullscreen(
                    event.currentTarget,
                    video
                      ? (from) => enterNativeFullscreen(video, from)
                      : undefined,
                  )
                }
              >
                {isFullscreen ? <ExitFullScreenIcon /> : <FullScreenIcon />}
              </TransportButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Transport;

// A chapter's row in the seek bar's popover, where the chapters have pictures (#441).
const loadChapterEntry = () => import("../../../ui/ChapterEntry");
