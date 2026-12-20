/**
 * Cues as Clover's DASH player gives them to the element's text tracks, through Clover's
 * own reader of WebVTT's (`addBlocks`, `useMediaElement`): their times in seconds, the
 * settings WebVTT writes after a cue's times, and the cue's text as WebVTT writes it, its
 * tags and character references read as the browser reads a cue's. Text that is not
 * WebVTT's (TTML's, CEA-608's) is escaped first, so nothing in it is read as a tag.
 */
export interface TextCue {
  /**
   * A cue its reader may give again, longer or with more words, as CEA-608's grow while
   * they are on screen: the same cue, changed, never another.
   */
  id?: string;
  start: number;
  end: number;
  settings: string;
  raw: string;
}

/** How near two times are to be one, in seconds: a sample's end and the next one's start. */
export const NEAR = 0.002;

/** Plain text as a WebVTT cue's: `&`, `<` and `>` written as references. */
export const escaped = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** What tells a cue from another at the same time: its settings and its words. */
export const wordsOf = (cue: TextCue): string => `${cue.settings}\n${cue.raw}`;

/**
 * One cue for each run of the same words: a cue that goes on where one with the same
 * words ends, as a stream's samples cut a cue that lasts across them, lengthens it. A cue
 * with an `id` is its reader's to change, and is left as it is.
 */
export function joined(cues: TextCue[]): TextCue[] {
  const kept: TextCue[] = [];
  const last = new Map<string, TextCue>();
  for (const cue of [...cues].sort((a, b) => a.start - b.start)) {
    const before = cue.id ? undefined : last.get(wordsOf(cue));
    if (before && cue.start <= before.end + NEAR) {
      before.end = Math.max(before.end, cue.end);
      continue;
    }
    const own = { ...cue };
    if (!cue.id) last.set(wordsOf(cue), own);
    kept.push(own);
  }
  return kept;
}
