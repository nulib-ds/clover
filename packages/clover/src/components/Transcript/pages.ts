import {
  type AnnotationEntry,
  selectRegionText,
} from "../../core/annotation-sets";
import type { CloverState } from "../../core/clover";
import { referencedPages } from "../../core/pages";
import { bodiesOf } from "../../core/painting";
import type { Container } from "../../core/presentation";
import { selectVisibleCanvases } from "../../core/selectors";
import {
  type IIIFCanvas,
  type TextTranscript,
  type TimedText,
  canvasTextTranscripts,
  canvasTimedText,
} from "../Canvas/layout";

/*
 * Which Canvases the Transcript has words for: the one test, for the part and for the
 * Panel's section of it (`Panel/sections.ts`), which asks before the part's code loads, so
 * it is here apart from it.
 */

/**
 * A file the Transcript reads: WebVTT's timed cues (a caption track's, or a transcript's
 * alone, `kind`), or a plain-text transcript.
 */
export type TranscriptFile =
  | (TimedText & { read: "cues" })
  | (TextTranscript & { read: "text" });

const files = new WeakMap<IIIFCanvas, TranscriptFile[]>();

/** A Canvas's files, its captions first: the same array while the Canvas is the same. */
export function transcriptFiles(canvas: IIIFCanvas): TranscriptFile[] {
  let found = files.get(canvas);
  if (!found) {
    found = [
      ...canvasTimedText(canvas).map((each) => ({
        ...each,
        read: "cues" as const,
      })),
      ...canvasTextTranscripts(canvas).map((each) => ({
        ...each,
        read: "text" as const,
      })),
    ];
    files.set(canvas, found);
  }
  return found;
}

/** Whether an annotation has words, its tags aside: a blank page's OCR may have none. */
const says = ({ annotation }: AnnotationEntry) =>
  bodiesOf(annotation).some(
    (body) =>
      typeof body?.value === "string" &&
      body.value.replace(/<[^>]*>/g, "").trim(),
  );

/**
 * The Canvases in view with words to read, in the order they are read: each with a file of
 * them, or with its OCR (`selectRegionText`). Once a book is known to have OCR, a page
 * whose annotations are still on their way counts too, so as the pages turn the section
 * stays, open where it was open, rather than going and coming back with each page's words.
 * Of several recordings in view, the first with cues alone, as only one plays at a time.
 */
export function selectTranscribed(state: CloverState): IIIFCanvas[] {
  const text = selectRegionText(state.manifest, state.addedSets);
  let timed = false;
  return (
    selectVisibleCanvases(state.manifest, state.canvasId) as unknown as Array<
      IIIFCanvas & Container
    >
  ).filter((canvas) => {
    const [file] = transcriptFiles(canvas);
    if (file?.read === "cues") return !timed && (timed = true);
    return (
      file ||
      text.get(canvas.id)?.some(says) ||
      (text.size > 0 && referencedPages([canvas]).length > 0)
    );
  });
}
