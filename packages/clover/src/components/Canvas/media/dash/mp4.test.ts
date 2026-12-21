import {
  box,
  bytes,
  ccData,
  full,
  initSegment,
  mediaSegment,
  nalSample,
  sei,
  u32,
  u64,
} from "../../../../fixtures/mp4";
import { boxesIn, captionPairs, readInit, samplesOf, tfdtFirst } from "./mp4";

const types = (data: Uint8Array, from?: number, to?: number) =>
  boxesIn(data, from, to).map(({ type }) => type);

describe("boxesIn", () => {
  it("reads boxes as far as they are whole, a long size and one to the end too", () => {
    const long = bytes(
      u32(1),
      [..."wide"].map((c) => c.charCodeAt(0)),
      u64(20),
      [1, 2, 3, 4],
    );
    const data = bytes(
      box("free", [0]),
      long,
      u32(0),
      [..."mdat"].map((c) => c.charCodeAt(0)),
      [9, 9],
    );
    expect(boxesIn(data)).toEqual([
      { type: "free", start: 0, body: 8, end: 9 },
      { type: "wide", start: 9, body: 25, end: 29 },
      { type: "mdat", start: 29, body: 37, end: 39 },
    ]);
    // A box cut short ends the reading.
    expect(
      types(bytes(box("free"), box("skip", [1, 2, 3]).subarray(0, 9))),
    ).toEqual(["free"]);
    expect(types(box("moov", box("trak")), 8)).toEqual(["trak"]);
  });
});

describe("readInit", () => {
  it("reads each track's id, timescale, sample entry, NAL length and defaults", () => {
    const tracks = readInit(
      initSegment([
        { id: 1, timescale: 90000, codec: "avc1" },
        { id: 2, timescale: 1000, codec: "hvc1", nalLength: 2, long: true },
        { id: 3, timescale: 1000, codec: "wvtt", duration: 2000, size: 12 },
      ]),
    );
    expect(tracks).toEqual([
      {
        id: 1,
        timescale: 90000,
        codec: "avc1",
        nalLength: 4,
        duration: 0,
        size: 0,
      },
      {
        id: 2,
        timescale: 1000,
        codec: "hvc1",
        nalLength: 2,
        duration: 0,
        size: 0,
      },
      {
        id: 3,
        timescale: 1000,
        codec: "wvtt",
        nalLength: 4,
        duration: 2000,
        size: 12,
      },
    ]);
    expect(readInit(box("free"))).toEqual([]);
  });
});

describe("samplesOf", () => {
  const tracks = readInit(
    initSegment([
      { id: 1, timescale: 1000, codec: "avc1" },
      { id: 2, timescale: 10, codec: "wvtt" },
    ]),
  );

  it("reads each run's samples: their tracks, times and bytes", () => {
    const data = mediaSegment(
      [
        {
          track: 1,
          time: 4000,
          samples: [
            { data: Uint8Array.of(1, 1), duration: 500 },
            { data: Uint8Array.of(2), duration: 500, shift: -250 },
          ],
        },
        {
          track: 2,
          time: 40,
          samples: [{ data: Uint8Array.of(3, 3, 3), duration: 20 }],
        },
      ],
      { long: true },
    );
    expect(
      samplesOf(data, tracks).map(({ track, start, end, data }) => [
        track.id,
        start,
        end,
        [...data],
      ]),
    ).toEqual([
      [1, 4, 4.5, [1, 1]],
      [1, 4.25, 4.75, [2]],
      [2, 4, 6, [3, 3, 3]],
    ]);
  });

  it("takes a fragment's defaults, and its data from where its file says, counted from the segment's start", () => {
    // A segment 100 bytes into its file: its data at 100 plus where `mdat`'s body begins.
    const moof = (base: number) =>
      box(
        "moof",
        box(
          "traf",
          full("tfhd", 0, 0x1 | 0x8 | 0x10, u32(2), u64(base), u32(5), u32(2)),
          full("tfdt", 0, 0, u32(10)),
          full("trun", 0, 0, u32(2)),
        ),
      );
    const length = moof(0).length;
    const data = bytes(moof(100 + length + 8), box("mdat", [7, 7, 8, 8]));
    expect(
      samplesOf(data, tracks, 100).map(({ start, end, data }) => [
        start,
        end,
        [...data],
      ]),
    ).toEqual([
      [1, 1.5, [7, 7]],
      [1.5, 2, [8, 8]],
    ]);
  });

  it("passes over a run that overruns its box, a track it does not know and data past the segment", () => {
    const run = full("trun", 0, 0x100, u32(4), u32(1));
    const data = bytes(
      box(
        "moof",
        box("traf", full("tfhd", 0, 0x20000, u32(1)), run),
        box(
          "traf",
          full("tfhd", 0, 0x20000, u32(9)),
          full("trun", 0, 0x200, u32(1), u32(4)),
        ),
        box(
          "traf",
          full("tfhd", 0, 0x20000 | 0x10, u32(2), u32(400)),
          full("trun", 0, 0, u32(1)),
        ),
      ),
    );
    expect(samplesOf(data, tracks)).toEqual([]);
    // A segment of one track is read whatever id its fragments give.
    const [only] = readInit(
      initSegment([{ id: 7, timescale: 1, codec: "wvtt" }]),
    );
    expect(
      samplesOf(
        mediaSegment([
          {
            track: 3,
            time: 0,
            samples: [{ data: Uint8Array.of(1), duration: 1 }],
          },
        ]),
        [only],
      ),
    ).toHaveLength(1);
  });
});

describe("tfdtFirst", () => {
  const fragments = [
    {
      track: 1,
      time: 4000,
      samples: [
        { data: Uint8Array.of(1, 1), duration: 500 },
        { data: Uint8Array.of(2), duration: 500 },
      ],
    },
    {
      track: 2,
      time: 40,
      samples: [{ data: Uint8Array.of(3, 3, 3), duration: 20 }],
    },
  ];
  const trafs = (data: Uint8Array) => {
    const moof = boxesIn(data)[0];
    return boxesIn(data, moof.body, moof.end)
      .filter(({ type }) => type === "traf")
      .map((traf) => types(data, traf.body, traf.end));
  };

  it("moves each fragment's tfdt ahead of its trun, as CMAF writes it, in place", () => {
    const data = mediaSegment(fragments, { tfdtLast: true });
    expect(trafs(data)).toEqual([
      ["tfhd", "trun", "tfdt"],
      ["tfhd", "trun", "tfdt"],
    ]);
    tfdtFirst(data);
    // The same bytes as a segment written in that order: no offset moved.
    expect(data).toEqual(mediaSegment(fragments));
    expect(trafs(data)).toEqual([
      ["tfhd", "tfdt", "trun"],
      ["tfhd", "tfdt", "trun"],
    ]);
  });

  it("leaves a segment in that order, and a tfdt that another box keeps from its trun", () => {
    const data = mediaSegment(fragments, { long: true });
    const written = data.slice();
    tfdtFirst(data);
    expect(data).toEqual(written);
    // A box between them may be counted from (`saio` names where `senc` is), so none moves.
    const kept = bytes(
      box(
        "moof",
        box(
          "traf",
          full("tfhd", 0, 0, u32(1)),
          box("trun"),
          box("senc"),
          full("tfdt", 0, 0, u32(0)),
        ),
      ),
    );
    const before = kept.slice();
    tfdtFirst(kept);
    expect(kept).toEqual(before);
    // A segment with none is left as it is.
    const none = box("moof", box("traf", full("tfhd", 0, 0, u32(1))));
    tfdtFirst(none);
    expect(types(none, 8)).toEqual(["traf"]);
  });
});

describe("captionPairs", () => {
  const avc = readInit(
    initSegment([{ id: 1, timescale: 1, codec: "avc1" }]),
  )[0];
  const hevc = readInit(
    initSegment([{ id: 1, timescale: 1, codec: "hvc1", nalLength: 2 }]),
  )[0];

  it("reads the CEA-608 pairs in an H.264 sample's SEI, its parity kept and its padding left out", () => {
    const sample = nalSample([
      Uint8Array.of(0x09, 0xf0),
      sei([
        // An unregistered message of zeros first, which takes emulation prevention bytes.
        [5, new Array<number>(18).fill(0)],
        ccData([
          [0, 0x14, 0x20],
          [1, 0x15, 0x2c],
          [0, 0, 0],
        ]),
      ]),
      Uint8Array.of(0x65, 0x88, 0x84),
    ]);
    expect(captionPairs(sample, avc)).toEqual([0, 0x94, 0x20, 1, 0x15, 0x2c]);
  });

  it("reads them in HEVC too, and leaves out CEA-708's packets and what is not valid", () => {
    const [, payload] = ccData([
      [0, 0x48, 0x49],
      [0, 0x20, 0x20],
    ]);
    // A DTVCC packet's start (3), and a field 1 pair that is not valid.
    payload.splice(13, 0, 0xff, 0x12, 0x34, 0xf8, 0x41, 0x42);
    payload[8] = 0x40 | 4;
    expect(
      captionPairs(nalSample([sei([[4, payload]], { hevc: true })], 2), hevc),
    ).toEqual([0, 0xc8, 0x49, 0, 0x20, 0x20]);
    expect(
      captionPairs(nalSample([sei([ccData([[0, 0x48, 0x49]])])]), {
        ...avc,
        codec: "vp09",
      }),
    ).toEqual([]);
  });
});
