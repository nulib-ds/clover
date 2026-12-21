/**
 * MP4 as DASH packagers write it, for tests of Clover's DASH player (`dash/mp4.ts`,
 * `dash/text.ts`, `dash/cea608.ts`): an initialization segment of tracks, a media segment
 * of their samples, WebVTT and TTML samples, and H.264 and HEVC samples whose SEI carries
 * CEA-608 captions as ATSC A/53 puts them there.
 */

const encoder = new TextEncoder();

/** Bytes, joined. */
export function bytes(...parts: Array<Uint8Array | number[]>): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
export const u32 = (n: number) => [
  (n >>> 24) & 255,
  (n >>> 16) & 255,
  (n >>> 8) & 255,
  n & 255,
];
export const u64 = (n: number) => [
  ...u32(Math.floor(n / 2 ** 32)),
  ...u32(n >>> 0),
];
export const ascii = (text: string) => encoder.encode(text);

/** A box of its type around its parts. */
export const box = (type: string, ...parts: Array<Uint8Array | number[]>) => {
  const body = bytes(...parts);
  return bytes(u32(8 + body.length), ascii(type), body);
};

/** A full box: its version and flags, then its parts. */
export const full = (
  type: string,
  version: number,
  flags: number,
  ...parts: Array<Uint8Array | number[]>
) => box(type, [version, ...u32(flags).slice(1)], ...parts);

/** A track an initialization segment describes. */
export interface TrackSpec {
  id: number;
  timescale: number;
  /** Its sample entry: `avc1`, `hvc1`, `wvtt`, `stpp`. */
  codec: string;
  /** In H.264 and HEVC, how many bytes give each NAL unit's length; 4 where not given. */
  nalLength?: number;
  /** What its samples last and weigh where a fragment does not say (`trex`). */
  duration?: number;
  size?: number;
  /** Its headers in version 1, their times long. */
  long?: boolean;
}

/** A sample entry: a visual one's 78 bytes of fields, then its configuration. */
function entryOf(track: TrackSpec): Uint8Array {
  const length = (track.nalLength ?? 4) - 1;
  if (/^avc/.test(track.codec))
    return box(
      track.codec,
      new Uint8Array(78),
      box("avcC", [1, 0x42, 0, 0x1e, 0xfc | length, 0xe0, 0]),
    );
  if (/^(hvc|hev|dvh)/.test(track.codec))
    return box(
      track.codec,
      new Uint8Array(78),
      box("hvcC", new Uint8Array(21), [0xfc | length, 0]),
    );
  return box(track.codec, new Uint8Array(8));
}

/** An initialization segment (`ftyp`, `moov`) of its tracks. */
export function initSegment(tracks: TrackSpec[]): Uint8Array {
  return bytes(
    box("ftyp", ascii("iso6"), u32(0), ascii("iso6dash")),
    box(
      "moov",
      ...tracks.map((track) => {
        const v = track.long ? 1 : 0;
        const time = track.long ? u64(0) : u32(0);
        return box(
          "trak",
          full("tkhd", v, 3, time, time, u32(track.id), u32(0), time),
          box(
            "mdia",
            full("mdhd", v, 0, time, time, u32(track.timescale), time, u32(0)),
            box(
              "minf",
              box("stbl", full("stsd", 0, 0, u32(1), entryOf(track))),
            ),
          ),
        );
      }),
      box(
        "mvex",
        ...tracks.map((track) =>
          full(
            "trex",
            0,
            0,
            u32(track.id),
            u32(1),
            u32(track.duration ?? 0),
            u32(track.size ?? 0),
            // Each sample after a fragment's first depends on others.
            u32(0x01010000),
          ),
        ),
      ),
    ),
  );
}

/** A sample of a fragment: its bytes, how long it lasts, and its composition offset. */
export interface SampleSpec {
  data: Uint8Array;
  duration: number;
  shift?: number;
}

/** A track's run of samples, from its decode time (`tfdt`). */
export interface FragmentSpec {
  track: number;
  time: number;
  samples: SampleSpec[];
}

/**
 * A media segment (`moof`, `mdat`) of its fragments, as CMAF writes one: each sample's
 * time, size and offset in its run, the first a sync sample and the others depending on
 * it (`default-sample-flags`, so a browser can play it whatever the `trex` says), their
 * data counted from the `moof`. With `tfdtLast`, each `tfdt` follows its `trun`, as some
 * older packagers write them.
 */
export function mediaSegment(
  fragments: FragmentSpec[],
  {
    long = false,
    tfdtLast = false,
  }: { long?: boolean; tfdtLast?: boolean } = {},
): Uint8Array {
  const moof = (offsets: number[]) =>
    box(
      "moof",
      full("mfhd", 0, 0, u32(1)),
      ...fragments.map((fragment, k) => {
        const tfdt = full(
          "tfdt",
          long ? 1 : 0,
          0,
          long ? u64(fragment.time) : u32(fragment.time),
        );
        const trun = full(
          "trun",
          1,
          0x1 | 0x4 | 0x100 | 0x200 | 0x800,
          u32(fragment.samples.length),
          u32(offsets[k]),
          u32(0x02000000),
          fragment.samples.flatMap((sample) => [
            ...u32(sample.duration),
            ...u32(sample.data.length),
            ...u32(sample.shift ?? 0),
          ]),
        );
        return box(
          "traf",
          full(
            "tfhd",
            0,
            0x020000 | 0x20,
            u32(fragment.track),
            u32(0x01010000),
          ),
          ...(tfdtLast ? [trun, tfdt] : [tfdt, trun]),
        );
      }),
    );
  // Its data offsets take no more room for their values, so its size is known first.
  const length = moof(fragments.map(() => 0)).length;
  const sizes = fragments.map((fragment) =>
    fragment.samples.reduce((sum, sample) => sum + sample.data.length, 0),
  );
  const offsets = sizes.map(
    (_, k) => length + 8 + sizes.slice(0, k).reduce((sum, n) => sum + n, 0),
  );
  return bytes(
    moof(offsets),
    box(
      "mdat",
      ...fragments.flatMap(({ samples }) => samples.map(({ data }) => data)),
    ),
  );
}

/** A WebVTT sample: its cues (`vttc`), or none (`vtte`). */
export function wvttSample(
  cues: Array<{ payload: string; settings?: string; id?: string }>,
): Uint8Array {
  if (!cues.length) return box("vtte");
  return bytes(
    ...cues.map(({ payload, settings, id }) =>
      box(
        "vttc",
        ...(id ? [box("iden", ascii(id))] : []),
        ...(settings ? [box("sttg", ascii(settings))] : []),
        box("payl", ascii(payload)),
      ),
    ),
  );
}

/** A byte with odd parity, as CEA-608 sends each. */
export function odd(byte: number): number {
  let ones = 0;
  for (let b = byte & 0x7f; b; b >>= 1) ones += b & 1;
  return (byte & 0x7f) | (ones % 2 ? 0 : 0x80);
}

/** A NAL unit's payload with its emulation prevention bytes put in (`00 00 03`). */
function escaped(payload: number[]): number[] {
  const out: number[] = [];
  let zeros = 0;
  for (const byte of payload) {
    if (zeros >= 2 && byte <= 3) {
      out.push(3);
      zeros = 0;
    }
    out.push(byte);
    zeros = byte ? 0 : zeros + 1;
  }
  return out;
}

/** An SEI message: its type and payload. */
export type SeiMessage = [type: number, payload: number[]];

/**
 * CEA-608 pairs, each its field (0 or 1) and its two bytes, as ATSC A/53's `cc_data` in a
 * registered user data message (type 4), parity added.
 */
export function ccData(pairs: Array<[number, number, number]>): SeiMessage {
  return [
    4,
    [
      0xb5,
      ...u16(0x31),
      ...ascii("GA94"),
      3,
      0x40 | pairs.length,
      0xff,
      ...pairs.flatMap(([field, a, b]) => [0xfc | field, odd(a), odd(b)]),
      0xff,
    ],
  ];
}

/** An SEI NAL unit of its messages, H.264's or HEVC's (a prefix SEI). */
export function sei(messages: SeiMessage[], { hevc = false } = {}): Uint8Array {
  const payload = messages.flatMap(([type, data]) => [
    type,
    data.length,
    ...data,
  ]);
  return bytes(hevc ? [39 << 1, 1] : [6], escaped([...payload, 0x80]));
}

/** An H.264 or HEVC sample of its NAL units, each after its length. */
export function nalSample(nals: Uint8Array[], length = 4): Uint8Array {
  return bytes(
    ...nals.flatMap((nal) => [u32(nal.length).slice(4 - length), nal]),
  );
}
