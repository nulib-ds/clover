import { odd } from "../../../../fixtures/mp4";
import { Cea608 } from "./cea608";

/** CC1's control codes, as field 1 sends them. */
const RCL = [0x14, 0x20];
const BS = [0x14, 0x21];
const DER = [0x14, 0x24];
const RU2 = [0x14, 0x25];
const RU3 = [0x14, 0x26];
const RDC = [0x14, 0x29];
const TR = [0x14, 0x2a];
const EDM = [0x14, 0x2c];
const CR = [0x14, 0x2d];
const ENM = [0x14, 0x2e];
const EOC = [0x14, 0x2f];
/** Preamble address codes: rows 1, 14 and 15, at the row's start, and row 1 four columns in. */
const ROW1 = [0x11, 0x50];
const ROW1_INDENT4 = [0x11, 0x52];
const ROW14 = [0x14, 0x50];
const ROW15 = [0x14, 0x70];

/** Bytes, at a time, in a field: control codes as pairs, text as ASCII two characters a pair. */
function feed(
  cea: Cea608,
  time: number,
  field: number,
  ...steps: Array<number[] | string>
) {
  for (const step of steps) {
    const pairs =
      typeof step === "string"
        ? Array.from({ length: Math.ceil(step.length / 2) }, (_, k) => [
            step.charCodeAt(k * 2),
            step.charCodeAt(k * 2 + 1) || 0,
          ])
        : [step];
    for (const [a, b] of pairs) cea.feed(time, field, odd(a), odd(b));
  }
}

const cue = (
  id: number,
  start: number,
  end: number,
  line: number,
  raw: string,
  channel = 1,
) => [channel, { id: String(id), start, end, settings: `line:${line}%`, raw }];

describe("Cea608", () => {
  it("shows a pop-on caption whole once it ends, until another or an erasure, each control code once though sent twice", () => {
    const cea = new Cea608();
    feed(cea, 1, 0, RCL, RCL, ENM, ENM, ROW14, ROW14, "HELLO,");
    feed(cea, 1, 0, ROW15, ROW15, "WORLD");
    feed(cea, 2, 0, EOC, EOC);
    expect(cea.take()).toEqual([]);
    feed(cea, 3, 0, ENM, ENM, ROW15, ROW15, "AGAIN");
    feed(cea, 4, 0, EOC, EOC);
    feed(cea, 6, 0, EDM, EDM);
    expect(cea.take()).toEqual([
      cue(1, 2, 4, 79, "HELLO,\nWORLD"),
      cue(2, 4, 6, 85, "AGAIN"),
    ]);
  });

  it("gives what is shown as far as it is read, then again, longer, by its id", () => {
    const cea = new Cea608();
    feed(cea, 1, 0, RCL, ROW15, "HI", EOC);
    cea.flush(2);
    expect(cea.take()).toEqual([cue(1, 1, 2, 85, "HI")]);
    cea.flush(4);
    expect(cea.take()).toEqual([cue(1, 1, 4, 85, "HI")]);
    feed(cea, 5, 0, EDM);
    expect(cea.take()).toEqual([cue(1, 1, 5, 85, "HI")]);
  });

  it("rolls roll-up captions up a row at each carriage return, a cue for each", () => {
    const cea = new Cea608();
    feed(cea, 1, 0, RU2, RU2, CR, CR, ROW15, ROW15, "LINE ONE");
    feed(cea, 2, 0, CR, CR);
    feed(cea, 2.5, 0, "LINE TWO");
    feed(cea, 3, 0, CR, CR);
    feed(cea, 3.5, 0, "LINE THREE");
    // Leaving roll-up erases what it showed.
    feed(cea, 4, 0, RCL, RCL);
    expect(cea.take()).toEqual([
      cue(1, 1, 2, 85, "LINE ONE"),
      cue(2, 2, 3, 79, "LINE ONE\nLINE TWO"),
      cue(3, 3, 4, 79, "LINE TWO\nLINE THREE"),
    ]);
  });

  it("keeps roll-up's rows within its window, and moves them with its base row", () => {
    const cea = new Cea608();
    feed(cea, 1, 0, RU3, ROW15, "A");
    feed(cea, 2, 0, CR, "B");
    feed(cea, 3, 0, CR, "C");
    // Two rows: the top one goes.
    feed(cea, 4, 0, RU2);
    // Its base row a row up, its rows with it.
    feed(cea, 5, 0, ROW14);
    feed(cea, 6, 0, EDM);
    expect(cea.take()).toEqual([
      cue(1, 1, 2, 85, "A"),
      cue(2, 2, 3, 79, "A\nB"),
      cue(3, 3, 4, 74, "A\nB\nC"),
      cue(4, 4, 6, 74, "B\nC"),
    ]);
  });

  it("writes paint-on captions where they are shown, a word taken back a change of what is shown", () => {
    const cea = new Cea608();
    feed(cea, 1, 0, RDC, RDC, ROW1, ROW1, "PAINTED");
    // Two backspaces, each sent twice.
    feed(cea, 1.5, 0, BS, BS, BS, BS);
    // A mid-row code shows as a space, and a tab offset moves two columns on.
    feed(cea, 2, 0, [0x11, 0x2e], "ON", [0x17, 0x22], "X");
    feed(cea, 2.5, 0, ROW1_INDENT4, DER);
    feed(cea, 3, 0, EDM);
    expect(cea.take()).toEqual([
      cue(1, 1, 1.5, 10, "PAINTED"),
      cue(2, 1.5, 2.5, 10, "PAINT ON  X"),
      cue(3, 2.5, 3, 10, "PAIN"),
    ]);
  });

  it("shows each character in CEA-608's sets, escaped for WebVTT", () => {
    const cea = new Cea608();
    feed(cea, 1, 0, RCL, ROW15, [0x2a, 0x7e], [0x11, 0x37], " <&");
    // An extended character takes the place of the one before it.
    feed(cea, 1, 0, "E", [0x12, 0x21], "+", [0x13, 0x3f], EOC);
    feed(cea, 2, 0, EDM);
    expect(cea.take()).toEqual([cue(1, 1, 2, 85, "áñ♪ &lt;&amp;É┘")]);
  });

  it("reads each of the four channels apart, and passes over field 2's extended data", () => {
    const cea = new Cea608();
    feed(cea, 1, 0, [0x1c, 0x20], [0x1c, 0x70], "TWO", [0x1c, 0x2f]);
    feed(cea, 1, 1, [0x15, 0x20], [0x14, 0x70], "THR", [0x01, 0x03], "XY");
    feed(cea, 1, 1, [0x0f, 0x1d], "EE", [0x15, 0x2f]);
    feed(cea, 1, 1, [0x1d, 0x20], [0x1c, 0x70], "FOUR", [0x1d, 0x2f]);
    cea.flush(2);
    expect(cea.take()).toEqual([
      cue(1, 1, 2, 85, "TWO", 2),
      cue(2, 1, 2, 85, "THREE", 3),
      cue(3, 1, 2, 85, "FOUR", 4),
    ]);
  });

  it("passes over a channel's text service and padding", () => {
    const cea = new Cea608();
    feed(cea, 1, 0, TR, "IGNORED", RCL, ROW15, "SHOWN", EOC);
    feed(cea, 2, 0, [0, 0], EDM);
    expect(cea.take()).toEqual([cue(1, 1, 2, 85, "SHOWN")]);
  });

  it("ends what is shown where the stream breaks off, and reads afresh from the next control code", () => {
    const cea = new Cea608();
    feed(cea, 1, 0, RCL, ROW15, "BEFORE", EOC);
    cea.reset(3);
    feed(cea, 10, 0, "LOST");
    feed(cea, 10, 0, RCL, ROW15, "AFTER", EOC);
    feed(cea, 11, 0, EDM);
    expect(cea.take()).toEqual([
      cue(1, 1, 3, 85, "BEFORE"),
      cue(2, 10, 11, 85, "AFTER"),
    ]);
  });
});
