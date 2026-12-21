import { type TextCue, escaped } from "./cues";

/**
 * CEA-608 captions, read from the pairs of bytes a video carries (`captionPairs`,
 * `mp4.ts`), for Clover's DASH player, which loads this only once a stream's video is
 * found to carry some. It reads each of the four channels (CC1 and CC2 in field 1, CC3
 * and CC4 in field 2) as a caption decoder does: pop-on captions, loaded out of sight and
 * shown whole (`EOC`); roll-up, two to four rows, each carriage return moving them up; and
 * paint-on, written where it is shown. Every character it may show is read: the standard
 * set, where it is not ASCII's, the special characters and the extended ones, which take
 * the place of the character before them. A control code sent twice in a row, as encoders
 * send them, counts once; a field's extended data (XDS) and a channel's text service are
 * passed over; the colors, italics and underlines are not kept.
 *
 * Each channel's cues are what it shows: one from the moment its screen changes, other
 * than by being written to, as a caption shows whole or rolls up, until the next. The
 * words a roll-up or paint-on row will have are its cue's from the start, as the stream is
 * read ahead of its play head. A cue on screen as a segment ends is given then, to its end
 * (`flush`), and again, longer, by its `id`, as later segments go on with it.
 */

/** A cue of a channel's, 1 (CC1) to 4 (CC4). */
export type ChannelCue = [channel: number, cue: TextCue];

const ROWS = 15;
const COLUMNS = 32;

/** The standard characters that are not ASCII's, from 0x2A. */
const STANDARD: Record<number, string> = {
  0x2a: "á",
  0x5c: "é",
  0x5e: "í",
  0x5f: "ó",
  0x60: "ú",
  0x7b: "ç",
  0x7c: "÷",
  0x7d: "Ñ",
  0x7e: "ñ",
  0x7f: "█",
};

/** The special characters, 0x11 0x30 to 0x3F (0x39 a transparent space). */
const SPECIAL = "®°½¿™¢£♪à\u00a0èâêîôû";
/** The extended characters, 0x12 and 0x13, 0x20 to 0x3F. */
const EXTENDED = [
  "ÁÉÓÚÜü‘¡*'—©℠•“”ÀÂÇÈÊËëÎÏïÔÙùÛ«»",
  "ÃãÍÌìÒòÕõ{}\\^_|~ÄäÖöß¥¤¦ÅåØø┌┐└┘",
];

/** The row a preamble address code names, by its first byte from 0x10, for a second byte under 0x60, and from it. */
const ROW_LOW = [11, 1, 3, 12, 14, 5, 7, 9];
const ROW_HIGH = [0, 2, 4, 13, 15, 6, 8, 10];

type Row = string[];
type Memory = Row[];

const blankRow = (): Row => Array<string>(COLUMNS).fill(" ");
const blank = (): Memory => Array.from({ length: ROWS }, blankRow);

interface Channel {
  /** Pop-on, roll-up, paint-on; none until the stream says. */
  mode?: "pop" | "roll" | "paint";
  /** It carries its text service (`TR`, `RTD`), not captions, until a caption mode is named. */
  text: boolean;
  shown: Memory;
  hidden: Memory;
  row: number;
  column: number;
  /** A roll-up's rows, and its base row is `row`. */
  rolls: number;
  /** What it shows, and since when. */
  on?: { id: string; start: number; words: string; line: number };
}

interface Field {
  /** Its data channel, 0 or 1, as its last control code named it; -1 until one does. */
  channel: number;
  /** Its last control code, to pass over the same one sent again right after it. */
  last: number;
  /** Within an XDS packet. */
  xds: boolean;
}

const channel = (): Channel => ({
  text: false,
  shown: blank(),
  hidden: blank(),
  row: ROWS - 1,
  column: 0,
  rolls: 2,
});
const field = (): Field => ({ channel: -1, last: -1, xds: false });

/** What a memory shows: its rows with words, top to bottom, and the first one's row. */
function screenOf(memory: Memory): { words: string; line: number } {
  let line = -1;
  const rows: string[] = [];
  memory.forEach((row, index) => {
    const words = row.join("").trim();
    if (!words) return;
    if (line < 0) line = index;
    rows.push(words);
  });
  return { words: rows.join("\n"), line };
}

/** A CEA-608 decoder for all four channels, given each field's pairs in order of time. */
export class Cea608 {
  private channels = [channel(), channel(), channel(), channel()];
  private fields = [field(), field()];
  private out: ChannelCue[] = [];
  private made = 0;

  /** A pair of a field's (0 or 1) at a time, in seconds; parity bits are dropped. */
  feed(time: number, which: number, first: number, second: number): void {
    const a = first & 0x7f;
    const b = second & 0x7f;
    const own = this.fields[which];
    if (!own || (!a && !b)) return;
    if (a >= 0x10 && a <= 0x1f) {
      own.xds = false;
      const code = (a << 8) | b;
      if (code === own.last) {
        own.last = -1;
        return;
      }
      own.last = code;
      own.channel = a & 0x08 ? 1 : 0;
      this.control(which * 2 + own.channel, a & 0xf7, b, time);
      return;
    }
    own.last = -1;
    // Field 2's extended data services, from a packet's start (0x01 to 0x0E) to its end (0x0F).
    if (a < 0x10) {
      if (which === 1 && a) own.xds = a !== 0x0f;
      return;
    }
    if (own.xds || own.channel < 0) return;
    const index = which * 2 + own.channel;
    this.write(index, STANDARD[a] ?? String.fromCharCode(a), time);
    if (b >= 0x20)
      this.write(index, STANDARD[b] ?? String.fromCharCode(b), time);
  }

  /** The cues on screen now, to `time`, which later ones lengthen by their `id`. */
  flush(time: number): void {
    this.channels.forEach((each, index) => {
      if (each.on && time > each.on.start) this.give(index, each.on, time);
    });
  }

  /** Where the stream breaks off (a seek, a gap): what is on screen ends, and all starts again. */
  reset(time: number): void {
    this.channels.forEach((_, index) => this.end(index, time));
    this.channels = [channel(), channel(), channel(), channel()];
    this.fields = [field(), field()];
  }

  /** The cues given since the last time. */
  take(): ChannelCue[] {
    return this.out.splice(0);
  }

  private give(
    index: number,
    on: NonNullable<Channel["on"]>,
    end: number,
  ): void {
    // Its first row's place in the safe area, as a percentage of the frame's height.
    const line = Math.round(10 + (on.line * 80) / ROWS);
    this.out.push([
      index + 1,
      {
        id: on.id,
        start: on.start,
        end,
        settings: `line:${line}%`,
        raw: escaped(on.words),
      },
    ]);
  }

  private end(index: number, time: number): void {
    const own = this.channels[index];
    if (own.on && time > own.on.start) this.give(index, own.on, time);
    own.on = undefined;
  }

  /**
   * What a channel shows has changed: written to, which its cue takes in (`typed`);
   * shown, erased or taken back, which starts another where its words differ (`shown`);
   * or rolled up, which starts another (`rolled`).
   */
  private changed(
    index: number,
    time: number,
    how: "typed" | "shown" | "rolled",
  ): void {
    const own = this.channels[index];
    const { words, line } = screenOf(own.shown);
    if (
      own.on &&
      (!words ||
        how === "rolled" ||
        (how === "shown" && words !== own.on.words)) &&
      // One begun at this moment was never shown: it takes the new words.
      !(words && time <= own.on.start)
    )
      this.end(index, time);
    if (!words) return;
    if (own.on) Object.assign(own.on, { words, line });
    else own.on = { id: String(++this.made), start: time, words, line };
  }

  private write(index: number, character: string, time: number): void {
    const own = this.channels[index];
    if (!own.mode || own.text) return;
    const memory = own.mode === "pop" ? own.hidden : own.shown;
    memory[own.row][own.column] = character;
    if (own.column < COLUMNS - 1) own.column += 1;
    if (memory === own.shown) this.changed(index, time, "typed");
  }

  private mode(index: number, next: "pop" | "roll" | "paint", time: number) {
    const own = this.channels[index];
    own.text = false;
    if (own.mode === next) return;
    const was = own.mode;
    own.mode = next;
    // Into roll-up, both memories are erased; out of it, what it showed.
    if (next === "roll") {
      own.shown = blank();
      own.hidden = blank();
      own.row = ROWS - 1;
      own.column = 0;
    } else if (was === "roll") own.shown = blank();
    else return;
    this.changed(index, time, "shown");
  }

  private control(index: number, a: number, b: number, time: number): void {
    const own = this.channels[index];
    if (b >= 0x40) {
      // A preamble address code: a row, and an indent or a style.
      const row = (b >= 0x60 ? ROW_HIGH : ROW_LOW)[a - 0x10];
      if (row)
        this.address(index, row - 1, b & 0x10 ? (b & 0x0e) << 1 : 0, time);
      return;
    }
    if ((a === 0x14 || a === 0x15) && b >= 0x20 && b <= 0x2f) {
      this.command(index, b, time);
      return;
    }
    if (own.text || !own.mode) return;
    if (a === 0x17 && b >= 0x21 && b <= 0x23)
      own.column = Math.min(own.column + b - 0x20, COLUMNS - 1);
    // A mid-row code, its style not kept, shows as a space.
    else if (a === 0x11 && b >= 0x20 && b <= 0x2f) this.write(index, " ", time);
    else if (a === 0x11 && b >= 0x30 && b <= 0x3f)
      this.write(index, SPECIAL[b - 0x30], time);
    else if ((a === 0x12 || a === 0x13) && b >= 0x20 && b <= 0x3f) {
      // An extended character takes the place of the standard one sent before it.
      if (own.column > 0) own.column -= 1;
      this.write(index, EXTENDED[a - 0x12][b - 0x20], time);
    }
  }

  private address(index: number, row: number, indent: number, time: number) {
    const own = this.channels[index];
    if (own.mode === "roll" && !own.text) {
      // The base row moves, and the rows rolled up above it with it.
      const base = Math.max(row, own.rolls - 1);
      if (base !== own.row) {
        const moved = blank();
        for (let k = 0; k < own.rolls && own.row - k >= 0; k++)
          moved[base - k] = own.shown[own.row - k];
        own.shown = moved;
        this.changed(index, time, "typed");
      }
      own.row = base;
    } else own.row = row;
    own.column = indent;
  }

  private command(index: number, b: number, time: number): void {
    const own = this.channels[index];
    const writing = own.mode === "pop" ? own.hidden : own.shown;
    const typing = Boolean(own.mode) && !own.text;
    switch (b) {
      case 0x20: // RCL: resume caption loading, pop-on
        return this.mode(index, "pop", time);
      case 0x29: // RDC: resume direct captioning, paint-on
        return this.mode(index, "paint", time);
      case 0x25: // RU2, RU3, RU4: roll-up
      case 0x26:
      case 0x27: {
        this.mode(index, "roll", time);
        own.rolls = b - 0x23;
        // Rows above a smaller window go.
        let gone = false;
        for (let row = 0; row <= own.row - own.rolls; row++)
          if (own.shown[row].join("").trim()) {
            own.shown[row] = blankRow();
            gone = true;
          }
        if (gone) this.changed(index, time, "shown");
        return;
      }
      case 0x2a: // TR, RTD: the text service
      case 0x2b:
        own.text = true;
        return;
      case 0x21: // BS: backspace
        if (!typing || !own.column) return;
        own.column -= 1;
        writing[own.row][own.column] = " ";
        // A word taken back is a change of what was shown, as a caption is.
        if (writing === own.shown) this.changed(index, time, "shown");
        return;
      case 0x24: // DER: delete to the end of the row
        if (!typing) return;
        writing[own.row].fill(" ", own.column);
        if (writing === own.shown) this.changed(index, time, "shown");
        return;
      case 0x2d: {
        // CR: a carriage return, which rolls a roll-up's rows up
        if (!typing || own.mode !== "roll") return;
        const top = Math.max(own.row - own.rolls + 1, 0);
        for (let row = 0; row < own.row; row++)
          own.shown[row] = row >= top ? own.shown[row + 1] : blankRow();
        own.shown[own.row] = blankRow();
        own.column = 0;
        return this.changed(index, time, "rolled");
      }
      case 0x2c: // EDM: erase what is shown
        own.shown = blank();
        return this.changed(index, time, "shown");
      case 0x2e: // ENM: erase what is loaded
        own.hidden = blank();
        return;
      case 0x2f: // EOC: end of caption, what was loaded shown
        if (own.mode === "roll") own.shown = blank();
        own.mode = "pop";
        own.text = false;
        [own.shown, own.hidden] = [own.hidden, own.shown];
        return this.changed(index, time, "shown");
      // AOF, AON and FON (flash) ask nothing of words.
    }
  }
}
