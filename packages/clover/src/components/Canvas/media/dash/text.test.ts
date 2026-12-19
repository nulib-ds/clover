import { ascii, bytes, wvttSample } from "../../../../fixtures/mp4";
import type { InitTrack, Sample } from "./mp4";
import { stppCues, ttmlCues, wvttCues } from "./text";

const track: InitTrack = {
  id: 1,
  timescale: 1000,
  codec: "wvtt",
  nalLength: 4,
  duration: 0,
  size: 0,
};
const sample = (start: number, end: number, data: Uint8Array): Sample => ({
  track,
  start,
  end,
  data,
});

const TT = `xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter"`;
const tt = (body: string, parameters = "") =>
  `<?xml version="1.0" encoding="UTF-8"?><tt ${TT} ${parameters} xml:lang="en"><body><div>${body}</div></body></tt>`;

const times = (cues: Array<{ start: number; end: number; raw: string }>) =>
  cues.map(({ start, end, raw }) => [start, end, raw]);

describe("wvttCues", () => {
  it("reads each sample's cues for as long as it lasts, their settings and text as WebVTT writes them", () => {
    const cues = wvttCues(
      [
        sample(0, 2, wvttSample([])),
        sample(
          2,
          4,
          wvttSample([
            { payload: "<i>Hello</i>\n", settings: "line:10% align:start" },
            { payload: "World", id: "w" },
          ]),
        ),
        sample(4, 6, wvttSample([{ payload: "<i>Hello</i>" }])),
      ],
      1.5,
    );
    expect(cues).toEqual([
      {
        start: 3.5,
        end: 5.5,
        settings: "line:10% align:start",
        raw: "<i>Hello</i>",
      },
      { start: 3.5, end: 5.5, settings: "", raw: "World" },
      { start: 5.5, end: 7.5, settings: "", raw: "<i>Hello</i>" },
    ]);
  });
});

describe("stppCues", () => {
  it("places a sample's TTML on the media timeline, while the sample lasts", () => {
    const document = tt(
      `<p begin="9.5s" end="10.5s">Before and in</p><p begin="11s" end="13s">In and after</p><p begin="14s" end="15s">Later</p>`,
    );
    expect(times(stppCues([sample(10, 12, ascii(document))], 100))).toEqual([
      [110, 110.5, "Before and in"],
      [111, 112, "In and after"],
    ]);
  });

  it("reads times on the sample's own timeline, as some packagers write them, and a document before other data", () => {
    const document = tt(`<p begin="0s" end="1.5s">Own time</p>`);
    expect(
      times(
        stppCues(
          [sample(20, 22, bytes(ascii(document), [0, 0x89, 0x50, 0x4e, 0x47]))],
          0,
        ),
      ),
    ).toEqual([[20, 21.5, "Own time"]]);
    // A prefixed document, in a sample that gives no length.
    const prefixed = `<tt:tt xmlns:tt="http://www.w3.org/ns/ttml"><tt:body><tt:p begin="30s" end="31s">Prefixed</tt:p></tt:body></tt:tt>`;
    expect(times(stppCues([sample(30, 30, ascii(prefixed))], 0))).toEqual([
      [30, 31, "Prefixed"],
    ]);
  });
});

describe("ttmlCues", () => {
  it("reads each paragraph as a cue, its timing inherited, its spans timed apart, its line breaks kept", () => {
    const cues = ttmlCues(
      `<tt ${TT} ttp:frameRate="25" ttp:tickRate="10000000"><body>
        <div begin="10s">
          <metadata><p begin="0s" end="1s">Not shown</p></metadata>
          <p begin="00:00:01.5" end="00:00:03:12">First <br/>  line   two </p>
          <p begin="20000000t" dur="1s">A &lt; B &amp; C</p>
          <p begin="5s" end="8s">Hello <span begin="1s">world</span><span begin="2s" end="2.5s">!</span></p>
        </div>
        <div timeContainer="seq"><p dur="1s">One</p><p dur="2s">Two</p></div>
        <p begin="1.5m" end="90500ms" xml:space="preserve">Two  spaces
and a line</p>
        <p begin="1h" end="1h">Never shown</p>
      </body></tt>`,
    );
    expect(times(cues)).toEqual([
      [11.5, 13.48, "First\nline two"],
      [12, 13, "A &lt; B &amp; C"],
      [15, 16, "Hello"],
      [16, 17, "Hello world"],
      [17, 17.5, "Hello world!"],
      [17.5, 18, "Hello world"],
      [0, 1, "One"],
      [1, 3, "Two"],
      [90, 90.5, "Two  spaces\nand a line"],
    ]);
    expect(cues.every(({ settings }) => settings === "")).toBe(true);
  });

  it("counts frames, sub-frames and ticks by the document's rates", () => {
    const cues = ttmlCues(
      tt(
        `<p begin="30f" end="00:00:01:15.1">Frames</p><p begin="120t" dur="0.5s">Ticks</p>`,
        `ttp:frameRate="30" ttp:frameRateMultiplier="1000 1001" ttp:subFrameRate="2"`,
      ),
    );
    expect(cues.map(({ start }) => start)).toEqual([
      expect.closeTo(1.001, 6),
      expect.closeTo(2.002, 6),
    ]);
    expect(cues.map(({ end }) => end)).toEqual([
      expect.closeTo(1 + 15.5 / (30000 / 1001), 6),
      expect.closeTo(2.502, 6),
    ]);
    // Ticks a second where no rate is given.
    expect(times(ttmlCues(tt(`<p begin="5t" end="6t">Plain</p>`)))).toEqual([
      [5, 6, "Plain"],
    ]);
  });

  it("reads nothing from what is not TTML", () => {
    expect(ttmlCues("WEBVTT\n\n00:00.000 --> 00:01.000\nHello")).toEqual([]);
    expect(
      ttmlCues(`<html><body><p begin="0s" end="1s">Hi</p></body></html>`),
    ).toEqual([]);
    expect(
      ttmlCues(`<tt ${TT}><body><p begin="0s" end="1s">Unclosed</body></tt>`),
    ).toEqual([]);
  });
});
