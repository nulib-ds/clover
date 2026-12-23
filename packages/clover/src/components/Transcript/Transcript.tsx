import React, {
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useUniqueId } from "../../ui/useUniqueId";
import { createPortal } from "react-dom";

import type { IIIFCanvas } from "../Canvas/layout";
import { selectRegionText } from "../../core/annotation-sets";
import { selectVisibleCanvases } from "../../core/selectors";
import { type LanguageMapLike, localize } from "../../core/value";
import {
  type Cue,
  cueAt,
  loadText,
  loadVtt,
  paragraphsOf,
  parseVtt,
} from "../../core/vtt";
import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { join } from "../../lib/classnames";
import { playFrom } from "../../lib/time";
import { sameLanguage, startingLanguage } from "../../i18n/languages";
import { languageProps } from "../../i18n/direction";
import { useClover, useCloverSelector } from "../../react/context";
import { covers, useReadingLanguages } from "../../react/readingLanguages";
import { LanguagesGlyph } from "../../ui/LanguagesGlyph";
import {
  bringIntoView,
  keepRowClear,
  scrollerOf,
} from "../../ui/bringIntoView";
import { CueTime } from "../../ui/Cue";
import { FieldPill } from "../../ui/FieldPill";
import { noTabStop } from "../../ui/noTabStop";
import { chooseByArrow } from "../../ui/radioKeys";
import { radioPick } from "../../ui/radioPick";
import { titleTag } from "../../ui/heading";
import { languageCode } from "../../i18n/languageCode";
import { useSectionActions, useSectionShown } from "../../ui/sectionContext";
import type { StepsModel } from "../../ui/Steps";
import { Tip } from "../../ui/Tip";
import { useContainerName } from "../../i18n/useContainerName";
import { visuallyHidden } from "../../ui/visuallyHidden";
import {
  type TranscriptFile,
  selectTranscribed,
  transcriptFiles,
} from "./pages";
import { type Run, regionWords } from "./regionWords";

export interface TranscriptProps extends React.HTMLAttributes<HTMLElement> {
  as?: React.ElementType;
  /** Keep the current cue in view as it plays, and open at it as its section opens. Default true. */
  follow?: boolean;
  /**
   * A field over the captions' cues to find words in, and steps through the cues that
   * have them, as Search steps through hits. Default true; captions only.
   */
  find?: boolean;
  /**
   * The find field held in view, the cues scrolling in a box of their own under it, as
   * Search's results do, inside whatever holds the part to a height (a Panel's open
   * section, Document's aside, a box of the page's own); where nothing does, they run on
   * with it. A plain-text transcript, which has no field, scrolls with what holds it.
   * Default `false`.
   */
  sticky?: boolean;
  /**
   * The find field's size, as Search's: `large` (the default), or `small`, a tad smaller,
   * for a narrow column, as the templates' Panels take it.
   */
  size?: "large" | "small";
  /**
   * The heading level of each page's name, its Canvas's label, where the view has several
   * pages with words (a book's spread). Default 3.
   */
  headingLevel?: number;
}

/** Cues drawn at a time, in a long transcript. */
const CHUNK = 40;

/** Case aside, how a cue's words and what is typed are compared. */
const fold = (text: string) => text.toLocaleLowerCase();

/** A cue's text with each place `query` is found in it marked. */
function marked(text: string, query: string): React.ReactNode {
  if (!query) return text;
  const folded = fold(text);
  const parts: React.ReactNode[] = [];
  let from = 0;
  for (
    let at = folded.indexOf(query);
    at >= 0;
    at = folded.indexOf(query, at + query.length)
  ) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(<mark key={at}>{text.slice(at, at + query.length)}</mark>);
    from = at + query.length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

/** A caption track the Canvas shows, whose choice the Transcript and the Canvas share. */
const isCaptionTrack = (file: TranscriptFile) =>
  file.read === "cues" && file.kind !== "transcript";

/** The same Canvases, in the same order. */
const same = (a: IIIFCanvas[], b: IIIFCanvas[]) =>
  a.length === b.length && a.every((canvas, index) => canvas === b[index]);

const NONE_CHOSEN: number[] = [];

/**
 * The words of the video, sound or pages in view. From its WebVTT captions: one entry per
 * cue, the current one marked as it plays, and a press on any entry seeking there. From a
 * transcript as plain text (Cookbook 0017's `rendering`, 0253's `provides: transcript`):
 * its paragraphs, untimed, in the file's language. The captions come first. From a page
 * with neither, its OCR (Cookbook 0068's `supplementing` text on regions, `regionWords`).
 *
 * Where several pages in view have words (a book's spread), each page's are under its
 * Canvas's label, in the order they are read, as Annotations names a Canvas's; one page's
 * alone need no name.
 *
 * Playback re-renders the transcript only when the current cue changes, and writes nothing
 * to the Root's store. A caption file is the one the Canvas loads for its captions,
 * fetched once.
 *
 * With several caption files (one per language), a row of their language codes ("EN",
 * "IT") picks one: native radios, each named by its code and its file's label, in that
 * label's language. In an information panel's accordion the row sits beside the
 * Transcript's heading (`useSectionActions`), where it is not lost in the cues; elsewhere
 * it is over them. The Root's language wins (Mat, 2026-10-28: "there should be one
 * language toggle. always let root win"): the file in it is the one read, and where the
 * Root offers the languages to read the resource in (`useReadingLanguages`), the
 * Transcript offers none of its own.
 */
export const Transcript = forwardRef<HTMLElement, TranscriptProps>(
  function Transcript(
    {
      as: Tag = "div",
      follow = true,
      find = true,
      sticky = false,
      size = "large",
      headingLevel = 3,
      className,
      ...rest
    },
    ref,
  ) {
    const canvases = useCloverSelector(selectTranscribed, same, "Transcript");
    // The file chosen on each page in view, by its place among the page's.
    const [chosen, setChosen] = useState(NONE_CHOSEN);
    const cues = canvases.some(
      (canvas, index) =>
        fileRead(transcriptFiles(canvas), chosen[index])?.read === "cues",
    );

    /*
     * As pages turn, the new words start at their first line, before they are painted,
     * where the last page's had been read down the box that scrolls them: as the part is
     * shown, where they turned while its section was closed, and never the page itself
     * (`scrollerOf`). A recording's words follow where it plays.
     */
    const root = useRef<HTMLElement | null>(null);
    const view = useCloverSelector(
      (state) => selectVisibleCanvases(state.manifest, state.canvasId)[0]?.id,
    );
    const read = useRef(view);
    const inView = useSectionShown();
    useIsomorphicLayoutEffect(() => {
      if (!inView || read.current === view) return;
      read.current = view;
      const node = root.current;
      if (!node || cues) return;
      // Its own box, where its style scrolls it, then the one around it.
      node.scrollTop = 0;
      const box = scrollerOf(node);
      if (
        box &&
        node.getBoundingClientRect().top < box.getBoundingClientRect().top
      )
        bringIntoView(node, "start", true);
    }, [view, inView, cues]);

    if (!canvases.length) return null;
    const several = canvases.length > 1;
    /*
     * Held only over cues, whose rows take focus, so the keyboard reaches and scrolls all
     * of them, in a box that is no stop itself: words alone scroll in the box around the
     * part, which takes focus where it must (a Panel's open section, `ui/Sections.tsx`),
     * as several pages' words do, each under its name.
     */
    const held = sticky && !several && cues;
    return (
      <Tag
        ref={(node: HTMLElement | null) => {
          root.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        className={join("clover-transcript", className)}
        data-sticky={held || undefined}
        {...rest}
      >
        {canvases.map((canvas, index) => (
          <CanvasTranscript
            // By its place in the view: as pages turn, the same place, with new words.
            key={index}
            canvas={canvas}
            place={index}
            chosen={chosen[index]}
            onChoose={setChosen}
            // As Annotations names a Canvas's: a heading, or past 6 a name for its group.
            heading={several ? titleTag(headingLevel) : undefined}
            follow={follow}
            find={find}
            held={held}
            size={size}
          />
        ))}
      </Tag>
    );
  },
);

/** The file read of a page's: the one chosen, where it has as many, else its first. */
const fileRead = (
  files: TranscriptFile[],
  chosen = 0,
): TranscriptFile | undefined => files[chosen] ?? files[0];

/**
 * One Canvas's words: a file's, with a choice where it has several, else its OCR's. With a
 * `heading`, it is one of several in view, and they are under its Canvas's label.
 */
function CanvasTranscript({
  canvas,
  place,
  chosen,
  onChoose,
  heading: Heading,
  follow,
  find,
  held,
  size,
}: {
  canvas: IIIFCanvas;
  /** Its place among the Canvases in view with words. */
  place: number;
  /** The file chosen, by its place among the Canvas's. */
  chosen?: number;
  onChoose: React.Dispatch<React.SetStateAction<number[]>>;
  /** What its Canvas's label is drawn as. */
  heading?: React.ElementType;
  held: boolean;
} & Required<Pick<TranscriptProps, "follow" | "find" | "size">>) {
  const { t, langOf } = useCloverTranslation();
  const { clover, language } = useClover("Transcript");
  const tracks = transcriptFiles(canvas);
  const track = fileRead(tracks, chosen);
  const choice = track ? tracks.indexOf(track) : 0;
  const setChoice = useCallback(
    (file: number) =>
      onChoose((last) =>
        last[place] === file
          ? last
          : Object.assign([...last], { [place]: file }),
      ),
    [onChoose, place],
  );
  // Its OCR, where it has no file, as its annotations come: nothing is fetched for it here.
  const region = useCloverSelector((state) =>
    selectRegionText(state.manifest, state.addedSets).get(canvas.id),
  );
  const words = useMemo(
    () => (track || !region ? [] : regionWords(region)),
    [track, region],
  );
  // The Root's language, as the reader chose it there, else as the Root reads.
  const offered = useReadingLanguages();
  /*
   * Where the Root names none, the files' own languages, by the rule every choice of
   * language starts by (`startingLanguage`: the visitor's, then the interface's, then
   * the page's), else the first (Mat, 2026-11-05: "all language derived properties
   * ... lean to the end user's language").
   */
  const startLanguage = useMemo(() => {
    const chosen = offered?.chosen ?? language;
    if (chosen) return chosen;
    const tags = tracks.flatMap((option) =>
      option.language && option.language !== "none" ? [option.language] : [],
    );
    return tags.length > 1 ? startingLanguage(tags) : undefined;
  }, [offered?.chosen, language, tracks]);
  useEffect(() => {
    if (!startLanguage) return;
    const index = tracks.findIndex(
      (option) =>
        option.language &&
        option.language !== "none" &&
        sameLanguage(option.language, startLanguage),
    );
    if (index < 0) return;
    setChoice(index);
    const file = tracks[index];
    if (isCaptionTrack(file) && clover.captions.get() !== file.id)
      clover.captions.emit(file.id);
  }, [startLanguage, tracks, clover, setChoice]);
  /*
   * One choice of language for the captions and the transcript, through the Root
   * (`clover.captions`): a caption file chosen in the Canvas's own Captions menu is the
   * one read here, chosen before this mounted or after, and one chosen here is the one
   * the Canvas shows while its captions are on. Off leaves the language as it was.
   */
  useEffect(() => {
    const follow = (id: string | null) => {
      const index = tracks.findIndex(
        (option) => isCaptionTrack(option) && option.id === id,
      );
      if (index >= 0) setChoice(index);
    };
    follow(clover.captions.get());
    return clover.captions.subscribe(follow);
  }, [clover, tracks, setChoice]);

  const [cues, setCues] = useState<Cue[]>([]);
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  /*
   * A file that could not be read (a server that refuses it, or sends it without CORS) is
   * said, as a Body says what it could not load, never an empty box.
   */
  const [failed, setFailed] = useState<Error | null>(null);
  // By its address: the Canvas is a new object as its annotations come, its file the same.
  const file = track?.id;
  const timed = track?.read === "cues";
  useEffect(() => {
    setCues([]);
    setParagraphs([]);
    setFailed(null);
    if (!file) return;
    let live = true;
    (timed
      ? loadVtt(file, clover.request).then(
          (text) => live && setCues(parseVtt(text)),
        )
      : loadText(file, clover.request).then(
          (text) => live && setParagraphs(paragraphsOf(text)),
        )
    ).catch((error: unknown) => {
      if (live)
        setFailed(error instanceof Error ? error : new Error(String(error)));
    });
    return () => {
      live = false;
    };
  }, [file, timed, clover]);

  const element = useSyncExternalStore(
    clover.media.subscribe,
    clover.media.get,
    clover.media.get,
  );
  const active = useActiveCue(element, cues);

  /*
   * Keep the current cue in view while playing, within the transcript's own scroll:
   * never the page, which the reader may have scrolled elsewhere.
   */
  const list = useRef<HTMLOListElement>(null);
  /*
   * A cue's label, its row's whole box, as focus brings it into view (`Panel/Rows.css`).
   */
  const cueButton = (index: number) =>
    list.current?.children[index]?.firstElementChild as HTMLElement | null;
  useEffect(() => {
    if (!follow || active < 0 || !element || element.paused) return;
    const item = cueButton(active);
    if (item) bringIntoView(item, "nearest");
  }, [active, follow, element]);

  /*
   * Finding in the cues (Mat, 2026-10-26: "make vtt transcripts searchable"): as the
   * reader types, the cues with the words are marked and counted, the first current, and
   * the steps (or Enter) go through them, each seeking the recording there as a press on
   * it does and bringing it into view in the list. Nothing moves while typing.
   */
  const [draft, setDraft] = useState("");
  const query = fold(draft.trim());
  const matches = useMemo(
    () =>
      query
        ? cues.flatMap((cue, index) =>
            fold(cue.text).includes(query) ? [index] : [],
          )
        : [],
    [cues, query],
  );
  const [match, setMatch] = useState<{ query: string; at: number }>({
    query: "",
    at: 0,
  });
  const at = match.query === query ? match.at : 0;
  const field = useRef<HTMLInputElement>(null);
  const stepped = useRef(false);

  /*
   * A long transcript is drawn a chunk at a time, as Search's results are: the first
   * `CHUNK` cues, then the next as the last cue drawn nears the end of the box that
   * scrolls it, or as focus reaches one of the last few, so the arrow keys never run out
   * before the cues do. The cue playing and the match current are always among them.
   * Where nothing can tell the end is near (no `IntersectionObserver`), all.
   */
  const [more, setMore] = useState<{ cues: Cue[]; count: number }>({
    cues: [],
    count: CHUNK,
  });
  const limit = more.cues === cues ? more.count : CHUNK;
  const extend = () => setMore({ cues, count: limit + CHUNK });
  const extendRef = useRef(extend);
  extendRef.current = extend;
  const lazy = typeof IntersectionObserver !== "undefined";
  const drawn = lazy
    ? Math.min(
        cues.length,
        Math.max(limit, active + 1, (matches[at] ?? -1) + 1),
      )
    : cues.length;
  useEffect(() => {
    const node = list.current?.lastElementChild;
    if (!node || !lazy || drawn >= cues.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) extendRef.current();
      },
      { root: scrollerOf(node), rootMargin: "0px 0px 400px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [lazy, drawn, cues.length]);

  // The match current brought into view in the list: as it is found, and as it is
  // stepped to.
  const currentMatch = matches[at];
  useEffect(() => {
    if (currentMatch === undefined) return;
    const item = cueButton(currentMatch);
    if (item) bringIntoView(item, "nearest");
    stepped.current = false;
  }, [currentMatch, query]);

  /*
   * Shown again (its section opened, its tab chosen), it opens at the current cue, at
   * the top of what scrolls, at once (Mat, 2026-11-09: "jump on open"): hidden, it
   * followed nothing, as a list laid out nowhere has nowhere to scroll to.
   */
  const inView = useSectionShown();
  useEffect(() => {
    if (!inView || !follow || active < 0) return;
    const item = cueButton(active);
    if (item) bringIntoView(item, "start", true);
    // Only as it is shown: while shown, the effect following the cue does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);

  const id = useUniqueId();
  const actions = useSectionActions();
  // The row is named for what it picks among: caption files, or transcripts of any kind.
  const nameKey = tracks.every(isCaptionTrack)
    ? "playerCaptions"
    : "transcriptLabel";
  const name = useContainerName(t(nameKey), langOf(nameKey));
  /*
   * What each file shows: a caption file its language's code ("EN"), a plain-text file
   * "TXT" after them (with its language's, "TXT EN", where there are several). A code
   * shows only where it tells its file apart: two that would show the same show labels.
   */
  const texts = tracks.filter((each) => each.read === "text").length;
  const shown = tracks.map((each) => {
    const code = languageCode(each.language);
    if (each.read === "cues") return code;
    return texts > 1 && code ? `TXT ${code}` : "TXT";
  });
  const codes = shown.map((code) =>
    code && shown.filter((each) => each === code).length === 1
      ? code
      : undefined,
  );
  const lang =
    track?.language && track.language !== "none" ? track.language : undefined;

  /*
   * Its own row where About's toggle does not hold its files' languages (`covers`), with
   * the A and 文 of every choice of languages (`ui/LanguageChoice`); and always where a
   * plain-text transcript
   * is among its files (Mat, 2026-11-05: "the one exception is when we have a TXT
   * transcription along side actual language choices"), a choice of files, not only
   * languages, so it has no glyph and About's toggle cannot stand in for it.
   */
  const files = tracks.some((each) => each.read === "text");
  const follows = covers(
    offered,
    tracks.map((each) => each.language),
  );
  const languages = tracks.length > 1 && (files || !follows) && (
    <>
      {name.node}
      <fieldset {...name.props} className="clover-transcript-languages">
        {!files && (
          <span className="clover-languages-glyph" aria-hidden="true">
            <LanguagesGlyph />
          </span>
        )}
        {tracks.map((option, index) => {
          const label = localize(option.label as any, language);
          const code = codes[index];
          const text = label.text || option.language || String(index + 1);
          return (
            <label
              key={option.id}
              className="clover-transcript-language"
              // The one chosen, drawn by it with no `:has()` (`ui/Codes.css`).
              data-selected={index === choice || undefined}
            >
              <input
                type="radio"
                name={`${id}-language`}
                checked={index === choice}
                onChange={() => {
                  setChoice(index);
                  // A caption track is the captions' choice too; a transcript is not one.
                  if (isCaptionTrack(option)) clover.captions.emit(option.id);
                }}
                onKeyDown={chooseByArrow}
              />
              {/*
               * Named by the code it shows, then its file's own label in that label's
               * language, which the code stands in for on screen and its popover shows
               * (WCAG 2.5.3, 3.1.2).
               */}
              {code && (
                <>
                  <span className="clover-transcript-code">{code}</span>{" "}
                </>
              )}
              <span
                style={code ? visuallyHidden : undefined}
                {...languageProps(label.text ? label.lang : undefined)}
              >
                {text}
              </span>
              {/* Its label on hover and focus, as the controls' names show. */}
              {code && label.text && (
                <Tip label={label.text} lang={label.lang} />
              )}
            </label>
          );
        })}
      </fieldset>
    </>
  );

  /*
   * To its time: playing from there when the reader picked it (`playFrom`), held as it
   * was while they step through what they found or move through the cues with the arrow
   * keys, so finding plays nothing, nor does a key's move (WCAG 3.2.2).
   */
  const seek = (cue: Cue, play = true) => {
    // Its recording, once it can be sought.
    if (element?.readyState) {
      if (play) playFrom(element, cue.start);
      else element.currentTime = cue.start;
      return;
    }
    // Not yet (behind a placeholder, or still loading): go there, opening at that time,
    // and playing from it when pressed. Of several asked for meanwhile (the arrow keys,
    // through the cues), the last holds: a time set on a recording still loading is
    // lost to the one it opens at.
    clover.goTo(canvas.id, {
      time: cue.start,
      ...(play && { autoplay: true }),
    });
    // Picked while it loads: asked to play now too, within the press, as a browser may
    // refuse a play that comes later, by itself (Safari).
    if (play && element) playFrom(element, cue.start);
  };

  const go = (index: number) => {
    const cue = cues[matches[index]];
    if (!cue) return;
    stepped.current = true;
    setMatch({ query, at: index });
    seek(cue, false);
  };
  const steps: StepsModel = {
    position: matches.length ? at : -1,
    total: matches.length,
    step: (by) => go(at + by),
  };
  const count = matches.length;
  const statusKey = !query
    ? null
    : count === 0
      ? "contentSearchResultsNone"
      : count === 1
        ? "contentSearchResult"
        : "contentSearchResults";
  const finding = find && timed && cues.length > 0 && (
    <div className="clover-transcript-find">
      {/* The same field as Search's (Mat, 2026-10-26). */}
      <FieldPill
        ref={field}
        id={`${id}-find`}
        value={draft}
        onChange={setDraft}
        // Enter, or the submit, goes to the match current, then on through them.
        onSubmit={() => {
          if (!count) return;
          const gone = match.query === query && stepped.current;
          go(gone ? (at + 1) % count : at);
        }}
        onClear={() => {
          setDraft("");
          field.current?.focus();
        }}
        results={query ? steps : null}
        size={size}
        classes={{ form: "clover-transcript-find-field" }}
      />
      {/* Read by assistive technology as it changes (WCAG 4.1.3); the pill shows it. */}
      <p
        className="clover-transcript-find-status"
        role="status"
        {...languageProps(statusKey ? langOf(statusKey) : undefined)}
      >
        {statusKey ? t(statusKey, { count }) : ""}
      </p>
    </div>
  );

  const label = localize(canvas.label as LanguageMapLike, language);
  // Nothing yet, nor a name over nothing: its annotations are on their way.
  if (!track && !words.length) return null;
  const content = (
    <>
      {/* Beside its section's heading, or under its page's name where there are several. */}
      {languages &&
        (actions && !Heading ? createPortal(languages, actions) : languages)}
      {finding}
      {failed ? (
        /*
         * As a Body's alert says it (`Body/BodyAlert.tsx`): a copy, as the two load on
         * different pages (AGENTS.md, "Share code only where both copies load on one
         * page"). Clover's interface words, then the error's own, in English.
         */
        <div className="clover-status" data-status="error" role="alert">
          <p {...languageProps(langOf("statusError"))}>{t("statusError")}</p>
          <p className="clover-status-detail" lang="en">
            {failed.message}
          </p>
        </div>
      ) : (
        /*
         * The cues, or the words, in a box of their own: held (`sticky`), it scrolls
         * under the find field, which stays where it is, as Search's results do.
         */
        <div className="clover-transcript-scroll" {...(held && noTabStop)}>
          {!timed ? (
            // Untimed: the words alone, a paragraph each, nothing to press.
            <div className="clover-transcript-body" {...languageProps(lang)}>
              {track
                ? paragraphs.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))
                : words.map(paragraphOf)}
            </div>
          ) : (
            <ol
              ref={list}
              className="clover-transcript-cues"
              id={`${id}-cues`}
              {...languageProps(lang)}
              onFocus={keepRowClear}
            >
              {cues.slice(0, drawn).map((cue, index) => (
                <li
                  key={`${cue.start}-${index}`}
                  className="clover-transcript-cue"
                  data-selected={index === active ? "true" : undefined}
                  data-match={
                    query && matches.includes(index)
                      ? index === currentMatch
                        ? "current"
                        : "true"
                      : undefined
                  }
                >
                  {/*
                   * A radio, as a chapter is in Contents (`ui/radioPick`): the cues one
                   * group, so one tab stop, on the cue playing; the arrow keys go from one
                   * to the next, each gone to with nothing started, and a pick plays.
                   */}
                  <label
                    onFocus={() => {
                      if (drawn < cues.length && index >= drawn - 5) extend();
                    }}
                  >
                    <input
                      type="radio"
                      name={`${id}-cue`}
                      {...radioPick({
                        checked: index === active,
                        onMove: () => seek(cue, false),
                        onPick: () => seek(cue),
                      })}
                    />
                    <CueTime
                      start={cue.start}
                      className="clover-transcript-time"
                    />
                    <span className="clover-transcript-text clover-cue-text">
                      {cue.voice && (
                        <span className="clover-transcript-voice">
                          {cue.voice}:{" "}
                        </span>
                      )}
                      {marked(cue.text, query)}
                    </span>
                  </label>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </>
  );
  if (!Heading) return content;
  const named = Boolean(label.text);
  return (
    <div
      className="clover-transcript-canvas"
      role={named ? "group" : undefined}
      aria-labelledby={named ? `${id}-canvas` : undefined}
    >
      {named && (
        <Heading
          className="clover-transcript-canvas-label"
          id={`${id}-canvas`}
          {...languageProps(label.lang)}
        >
          {label.text}
        </Heading>
      )}
      {content}
    </div>
  );
}

/** A paragraph of a page's OCR, each run of it in its language (WCAG 3.1.2). */
const paragraphOf = (runs: Run[], index: number) =>
  runs.length > 1 ? (
    <p key={index}>
      {runs.map((run, at) => (
        <span key={at} {...languageProps(run.lang)}>
          {run.text}
        </span>
      ))}
    </p>
  ) : (
    <p key={index} {...languageProps(runs[0].lang)}>
      {runs[0].text}
    </p>
  );

/** The cue at the element's time, updated on `timeupdate` and seeks: a number, not a tick. */
function useActiveCue(element: HTMLVideoElement | null, cues: Cue[]) {
  const [active, setActive] = useState(-1);
  useEffect(() => {
    if (!element || !cues.length) {
      setActive(-1);
      return;
    }
    const update = () => setActive(cueAt(cues, element.currentTime));
    update();
    // As a seek begins, when the time is already the one sought: a cue gone to is marked
    // at once, not when its frames arrive (`timeupdate` says so again then).
    element.addEventListener("timeupdate", update);
    element.addEventListener("seeking", update);
    return () => {
      element.removeEventListener("timeupdate", update);
      element.removeEventListener("seeking", update);
    };
  }, [element, cues]);
  return active;
}
