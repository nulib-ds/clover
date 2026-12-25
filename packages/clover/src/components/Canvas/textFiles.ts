import { asArray } from "../../lib/asArray";
import type { IIIFCanvas } from "./layout";

type Json = Record<string, any>;

/*
 * The files of a Canvas's words: WebVTT (captions, subtitles, a transcript) and plain
 * text. Read apart from the rest of its layout (`layout.ts`, which gives them too), as the
 * Panel asks for them up front, to know whether it has a Transcript. In one module with
 * the layout, which Print's view reads on a press (`Download/print.ts`), they took all of
 * it into the first view of a page with a Panel and no Canvas (1.7 kB gzip).
 */

/** A WebVTT file supplementing a Canvas: captions or subtitles. */
export interface CaptionTrack {
  id: string;
  label?: unknown;
  language?: string;
  /** What it is for, as its annotation `provides` it (`timedTextKind`): a track's kind. */
  kind: "captions" | "subtitles";
}

/** A WebVTT file supplementing a Canvas: a caption track, or a transcript alone. */
export interface TimedText extends Omit<CaptionTrack, "kind"> {
  kind: CaptionTrack["kind"] | "transcript";
}

/**
 * What a WebVTT file is for, as its annotation `provides` it (Presentation 4: clients
 * "should process" it): `subtitles` (or `translation`), what is said, in a language, for
 * a reader who hears it; `closedCaptions`, what is heard, for one who does not, speech
 * and the sounds that carry meaning; `transcript` alone, the words without those sounds,
 * read in the Transcript and never offered as captions, which they are not. Where it
 * provides nothing (Presentation 3), or only what timed text is not (`audioDescription`),
 * captions, as before.
 */
function timedTextKind(annotation: Record<string, any>): TimedText["kind"] {
  const provides = asArray(annotation.provides);
  if (provides.includes("closedCaptions")) return "captions";
  if (provides.includes("subtitles") || provides.includes("translation"))
    return "subtitles";
  if (provides.includes("transcript")) return "transcript";
  return "captions";
}

/**
 * The files supplementing a Canvas, from its `annotations` (and, leniently, its `items`),
 * each with its annotation: of a `Choice`, one per language, all of them.
 */
const supplementing = (canvas: IIIFCanvas) =>
  [...asArray(canvas.annotations), ...asArray(canvas.items)]
    .flatMap((page) => asArray(page?.items))
    .filter((annotation) =>
      asArray(annotation?.motivation).includes("supplementing"),
    )
    .flatMap((annotation) =>
      (asArray(annotation.body) as Json[])
        .flatMap((body) =>
          body?.type === "Choice" ? (asArray(body.items) as Json[]) : [body],
        )
        .map((file) => ({ file, annotation })),
    );

/** The WebVTT files supplementing a Canvas, each with what it is for (`timedTextKind`). */
export function canvasTimedText(canvas: IIIFCanvas): TimedText[] {
  return supplementing(canvas).flatMap(({ file, annotation }) => {
    const id = file?.id;
    return typeof id === "string" &&
      (file.format === "text/vtt" || /\.vtt(\?|$)/i.test(id))
      ? {
          id,
          label: file.label,
          language: asArray(file.language)[0] as string | undefined,
          kind: timedTextKind(annotation),
        }
      : [];
  });
}

/** A transcript of a Canvas as plain text, untimed: a file of the words, in a language. */
export interface TextTranscript {
  id: string;
  label?: unknown;
  language?: string;
}

/**
 * A Canvas's transcripts as plain text (`text/plain`), in order: from its `supplementing`
 * annotations (Presentation 4's `provides: transcript`, Cookbook 0253), then its
 * `rendering` (Cookbook 0017). Each file once. Of a recording, what is said; of an
 * image, what is written on it (a page's OCR, a letter's transcription).
 */
export function canvasTextTranscripts(canvas: IIIFCanvas): TextTranscript[] {
  const found: TextTranscript[] = [];
  const add = (raw: unknown) => {
    const candidate = raw as Record<string, any> | undefined;
    const id = candidate?.id;
    if (typeof id !== "string" || found.some((each) => each.id === id)) return;
    const format = candidate?.format;
    if (format ? format !== "text/plain" : !/\.txt(\?|$)/i.test(id)) return;
    found.push({
      id,
      label: candidate?.label,
      language: asArray(candidate?.language)[0] as string | undefined,
    });
  };
  supplementing(canvas).forEach(({ file }) => add(file));
  asArray(canvas.rendering).forEach(add);
  return found;
}
