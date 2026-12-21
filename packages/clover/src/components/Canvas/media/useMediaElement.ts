import { useEffect, useRef, useState } from "react";

import { type MediaPlacement, STILL_SIZE } from "../layout";
import { resolveThumbnail } from "../../../core/thumbnail";
import { type LanguageMapLike, localize } from "../../../core/value";
import {
  type CloverRequest,
  requestKey,
  sendsCredentials,
} from "../../../core/request";
import { type VttBlock, loadVtt, vttBlocks } from "../../../core/vtt";
import { isDash } from "../../../lib/dash";
import { isHls } from "../../../lib/hls";

/**
 * A caption track's name, as the transport's menu and the system player's both name it:
 * its label in the reader's language, else its language, else its number.
 */
export function captionName(
  caption: MediaPlacement["captions"][number],
  index: number,
  language?: string,
): { text: string; lang?: string } {
  const name = localize(caption.label as LanguageMapLike, language);
  return name.text
    ? { text: name.text, lang: name.lang }
    : { text: caption.language || String(index + 1) };
}

export interface MediaElementOptions {
  /**
   * Captions and streams (HLS, DASH) get its credentials and headers, and are asked for
   * through its `fetch`, where it has one; the element only its credentials.
   */
  request?: CloverRequest;
  /** The language to name caption tracks in, for the system player's menu. */
  language?: string;
}

/**
 * Sent at the element when its stream's player gives up on it (a playlist, an MPD or a
 * segment that answers 401, 403 or 404, or that CORS refuses, with no other to try; a
 * DASH stream with nothing this browser plays), as the element itself says nothing:
 * hls.js and Clover's DASH player feed it through Media Source Extensions, so no `error`
 * of its own comes. `streamFailed` says so from then on.
 */
export const STREAM_FAILED = "clover-stream-failed";

const failedStreams = new WeakSet<HTMLMediaElement>();

/** Whether its player gave up on the element's stream, for as long as the element lasts. */
export const streamFailed = (element: HTMLMediaElement): boolean =>
  failedStreams.has(element);

/** Says at the element that its stream's player gave up on it. */
const streamGaveUp = (element: HTMLMediaElement) => {
  failedStreams.add(element);
  element.dispatchEvent(new Event(STREAM_FAILED));
};

/**
 * The media element for a Canvas's video or sound, made imperatively.
 *
 * Not JSX: the renderer moves the element into its DOM layer, and React must not try to
 * own or reconcile a node that has been moved. Sound plays
 * through a `<video>` too, as the Player plays it — one element type, one transport.
 *
 * - HLS plays through `hls.js` wherever Media Source Extensions let it run, imported only
 *   for an HLS source. Native HLS is the fallback where they cannot (older iOS). A native
 *   `canPlayType` no longer means Safari: Chromium plays HLS natively too, and there a
 *   video can stall at its first frame. A stream hls.js gives up on is said at the
 *   element (`STREAM_FAILED`), as the element says nothing of it. Where the page gives
 *   Clover a `fetch` (`request.fetch`), hls.js asks for its playlists, segments and keys
 *   through it (`streamLoader`, loaded only then), as Clover asks for everything else;
 *   native HLS is the browser's own to ask for.
 * - DASH plays through Clover's own player (`dash/player.ts`), imported only for a DASH
 *   source, as no browser plays one itself. It asks for its MPD and segments as Clover
 *   asks for everything (`cloverFetch`), through the page's `fetch` where it gives one,
 *   and gives up as hls.js does (`STREAM_FAILED`). The WebVTT files its MPD names are
 *   tracks after the Manifest's, their cues read as the Manifest's are.
 * - Each WebVTT caption file becomes a `<track>`, `hidden`: Clover draws the cues itself,
 *   so they stay readable at any zoom. Which track shows, and how, is
 *   `useCaptionTracks`' to keep, with those the media carries itself.
 * - It asks for no CORS: the browser shows the element itself (the renderer's DOM layer),
 *   reading none of its pixels.
 * - A Canvas's files painted one after another on its time play through it as one, in
 *   the Canvas's time (`playInSequence`; Cookbook 0064), its code loaded only for such
 *   a Canvas, the element handed out once it is set, so its listener is the first. A
 *   stream keeps to its first file.
 */
export function useMediaElement(
  media: MediaPlacement,
  { request, language }: MediaElementOptions,
): HTMLVideoElement | null {
  const [element, setElement] = useState<HTMLVideoElement | null>(null);
  const captionsKey = JSON.stringify(media.captions);
  const segmentsKey = JSON.stringify(media.segments ?? null);
  const posterKey = media.poster
    ? (media.poster.src ?? media.poster.service ?? "")
    : "";
  const requestSettings = requestKey(request);
  const withCredentials = sendsCredentials(request);
  // Read through a ref, so a new object with the same settings does not remake the element.
  const requestRef = useRef(request);
  requestRef.current = request;
  const languageRef = useRef(language);
  languageRef.current = language;

  useEffect(() => {
    let canceled = false;
    const video = document.createElement("video");
    video.playsInline = true;
    video.preload = "metadata";
    video.className = "clover-canvas-media-element";
    /*
     * No stop of its own: the Body's viewport is the recording's, named, ringed and
     * keyed. Firefox puts every `<video>` in the tab order, controls or none, which was a
     * stop with no name and no ring after the viewport's (WCAG 2.4.3, 2.4.7, 4.1.2).
     */
    video.tabIndex = -1;
    // The poster once its service's `info.json` is read, as every image is asked.
    const poster = media.poster;
    if (poster?.src) video.poster = poster.src;
    else if (poster)
      void resolveThumbnail(poster, STILL_SIZE, requestRef.current).then(
        (url) => {
          if (!canceled && url) video.poster = url;
        },
      );

    let hls: { destroy: () => void } | null = null;
    let dash: { destroy: () => void } | null = null;
    /*
     * hls.js empties every text track on the element as it attaches (its captions'
     * `_cleanTracks`), the Manifest's too: their cues wait for it (`attached`).
     */
    let attached: Promise<unknown> = Promise.resolve();
    if (isHls(media.src, media.format)) {
      attached = Promise.all([
        import("hls.js"),
        // The page's own `fetch` asks for a stream too: its loader, only for such a page.
        requestRef.current?.fetch ? import("./streamLoader") : undefined,
      ])
        .then(([{ default: Hls }, through]) => {
          if (canceled) return;
          if (!Hls.isSupported()) {
            video.src = media.src;
            return;
          }
          const instance = new Hls(
            through
              ? { loader: through.streamLoader(() => requestRef.current) }
              : {
                  xhrSetup: (xhr: XMLHttpRequest) => {
                    xhr.withCredentials = withCredentials;
                    for (const [name, value] of Object.entries(
                      requestRef.current?.headers ?? {},
                    )) {
                      xhr.setRequestHeader(name, value);
                    }
                  },
                },
          );
          /*
           * A fatal error is hls.js giving up, its own recovery spent: it loads no more.
           * One it recovers from is left to it. hls.js settles `fatal` before any listener
           * added after the instance is made, and this one listens before the playlist is
           * asked for.
           */
          instance.on(Hls.Events.ERROR, (_event, { fatal }) => {
            if (fatal) streamGaveUp(video);
          });
          instance.loadSource(media.src);
          instance.attachMedia(video);
          hls = instance;
        })
        // hls.js itself failed to load: the browser's own player, if it has one.
        .catch(() => {
          if (!canceled) video.src = media.src;
        });
    } else if (isDash(media.src, media.format)) {
      // No browser plays DASH itself: where its player cannot load, nothing plays.
      void import("./dash/player").then(
        ({ playDash }) => {
          if (canceled) return;
          dash = playDash(video, media.src, {
            request: () => requestRef.current,
            language: languageRef.current,
            captions: (track, url) =>
              loadVtt(url, requestRef.current)
                .then((text) => {
                  if (!canceled) addCues(track, text);
                })
                .catch(() => undefined),
            cues: (track, cues) => (canceled ? [] : addBlocks(track, cues)),
            failed: () => {
              if (!canceled) streamGaveUp(video);
            },
          });
        },
        () => {
          if (!canceled) streamGaveUp(video);
        },
      );
    } else {
      video.src = media.src;
    }

    /*
     * A cross-origin `<track>` loads only when the video itself asks for CORS, which a
     * `dom` video does not. So each file is fetched here (CORS, as Clover fetches all
     * WebVTT) and its cues handed to its track, never as an address: a `blob:` track is
     * refused where a page's Content Security Policy keeps `media-src` to its own hosts.
     */
    media.captions.forEach((caption, index) => {
      const track = document.createElement("track");
      // Captions or subtitles, as its annotation `provides` it.
      track.kind = caption.kind;
      if (caption.language) track.srclang = caption.language;
      // Named as Clover's menu names it, for the system player's own menu.
      track.label = captionName(caption, index, languageRef.current).text;
      video.appendChild(track);
      // Shared with `Transcript`: one fetch per file.
      Promise.all([loadVtt(caption.id, requestRef.current), attached])
        .then(([text]) => {
          if (canceled) return;
          addCues(track.track, text);
          whenSettled(track, () => {
            if (!canceled && !track.track?.cues?.length)
              addCues(track.track, text);
          });
        })
        .catch(() => undefined);
    });

    // Hidden from the start: their cues are live, and Clover draws them.
    for (const track of Array.from(video.textTracks ?? [])) {
      track.mode = "hidden";
    }

    const segments = media.segments;
    let undoSequence: (() => void) | undefined;
    if (
      segments &&
      segments.length > 1 &&
      !segments.some(
        (segment) =>
          isHls(segment.src, segment.format) ||
          isDash(segment.src, segment.format),
      )
    ) {
      void import("./sequence").then(({ playInSequence }) => {
        if (canceled) return;
        undoSequence = playInSequence(video, segments, media.duration);
        setElement(video);
      });
    } else {
      setElement(video);
    }

    return () => {
      canceled = true;
      video.pause();
      undoSequence?.();
      hls?.destroy();
      dash?.destroy();
      video.removeAttribute("src");
      video.load();
      video.remove();
      setElement(null);
    };
    // `captionsKey` and `segmentsKey` stand in for `media.captions` and `media.segments`,
    // whose identity changes every render; `media.duration` goes with the segments.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    media.src,
    media.format,
    posterKey,
    captionsKey,
    segmentsKey,
    requestSettings,
  ]);

  return element;
}

/**
 * Once a `<track>` has settled, if it has yet to. With no address, in Chrome and Firefox,
 * it fails to load as its mode leaves `disabled`, a moment later, and empties its cues as
 * it does, so cues handed to it before then are lost (Mat, 2026-11-04: "I am not seeing
 * the vtt captions"; a file already fetched, by `Transcript` or a Body drawn before, came
 * back that soon): they are handed to it again then, if it has none. WebKit neither
 * settles such a track nor empties it, so it keeps the first (`e2e/check-csp.mjs`).
 */
function whenSettled(element: HTMLTrackElement, then: () => void): void {
  if (element.readyState >= HTMLTrackElement.LOADED) return;
  element.addEventListener("load", then, { once: true });
  element.addEventListener("error", then, { once: true });
}

/**
 * A file's cues on its track, as the browser would read them from the file: their text
 * with its tags and their settings, which the system's player draws (an iPhone's full
 * screen, picture in picture); Clover draws the words alone. Nothing where the browser
 * has no cues to make (a test's DOM).
 */
export function addCues(track: TextTrack | undefined, text: string): void {
  addBlocks(track, vttBlocks(text));
}

/**
 * Cues on a track, each written as a WebVTT file writes one (its settings, and its text
 * with its tags), as the DASH player gives a stream's own: the cues made, in order.
 */
export function addBlocks(
  track: TextTrack | undefined,
  blocks: Array<Omit<VttBlock, "id"> & { id?: string }>,
): VTTCue[] {
  if (!track || typeof VTTCue === "undefined") return [];
  return blocks.map(({ id, start, end, settings, raw }) => {
    const cue = new VTTCue(start, end, raw);
    if (id) cue.id = id;
    settle(cue, settings);
    track.addCue(cue);
    return cue;
  });
}

/** A cue's settings, each as far as the browser takes it, else its default. */
function settle(cue: VTTCue, settings: string): void {
  for (const setting of settings.split(" ")) {
    const [name, value = ""] = setting.split(":");
    const [first, second] = value.split(",");
    try {
      if (name === "vertical") cue.vertical = first as DirectionSetting;
      else if (name === "align") cue.align = first as AlignSetting;
      else if (name === "size") cue.size = parseFloat(first);
      else if (name === "position") {
        cue.position = parseFloat(first);
        if (second) cue.positionAlign = second as PositionAlignSetting;
      } else if (name === "line") {
        cue.snapToLines = !first.endsWith("%");
        cue.line = parseFloat(first);
        if (second) cue.lineAlign = second as LineAlignSetting;
      }
    } catch {
      // A value out of range: the setting's default.
    }
  }
}
