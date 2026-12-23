import type { AnnotationEntry } from "../../core/annotation-sets";
import { GRANULARITIES, granularityOf, plainTextOf } from "../Canvas/textUnits";

/** Words in one language, or in none they say. */
export interface Run {
  text: string;
  lang?: string;
}

type Box = AnnotationEntry["target"]["rect"];

/** What stands between two pieces of a page's text: a line of its own, or a space. */
function between(level: number, last: Box, next: Box) {
  if (level === LINE) return "\n";
  // Words, or pieces that say nothing of what they are: as their boxes sit on the page.
  if (last && next) {
    const shared =
      Math.min(last.y + last.h, next.y + next.h) - Math.max(last.y, next.y);
    return shared > Math.min(last.h, next.h) / 2 ? " " : "\n";
  }
  return level === WORD ? " " : "\n";
}

const WORD = GRANULARITIES.indexOf("word");
const LINE = GRANULARITIES.indexOf("line");
const PARAGRAPH = GRANULARITIES.indexOf("paragraph");

/**
 * A page's OCR as reading text: its paragraphs, each the runs of one language in it (one,
 * most often). Of paragraphs, lines and words it gives the coarsest the page has, never
 * two of them at once, in the annotations' own order; what says no granularity is read
 * where nothing on the page says one, as the Canvas's selectable text is
 * (`readTextUnits`, which takes the finest). Each line is on a line of its own, as in a
 * text file. Words run on along the line they are printed on, and an annotation page's
 * text stands apart from the next's, a page's translation from its transcription.
 */
export function regionWords(entries: AnnotationEntry[]): Run[][] {
  const pieces = entries.flatMap(({ annotation, setId, target }) => {
    const read = plainTextOf(annotation);
    // Finest first, so the coarsest is the greatest; -1 where it says none.
    const level = GRANULARITIES.indexOf(granularityOf(annotation)!);
    return read ? [{ ...read, level, setId, box: target.rect }] : [];
  });
  const coarsest = pieces.reduce(
    (most, { level }) => Math.max(most, level),
    -1,
  );
  const paragraphs: Run[][] = [];
  let last: (typeof pieces)[number] | undefined;
  for (const piece of pieces) {
    if (piece.level !== coarsest) continue;
    if (!last || coarsest === PARAGRAPH || last.setId !== piece.setId)
      paragraphs.push([{ text: piece.text, lang: piece.lang }]);
    else {
      const runs = paragraphs[paragraphs.length - 1];
      const run = runs[runs.length - 1];
      const text = between(coarsest, last.box, piece.box) + piece.text;
      if (run.lang === piece.lang) run.text += text;
      else runs.push({ text, lang: piece.lang });
    }
    last = piece;
  }
  return paragraphs;
}
