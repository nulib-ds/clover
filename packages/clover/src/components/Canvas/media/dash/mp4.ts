/**
 * Reading MP4 (the ISO base media file format) as a DASH stream's segments carry it, for
 * Clover's DASH player: the tracks an initialization segment describes, the samples of a
 * media segment (`moof`, `mdat`), its boxes put in the order WebKit takes (`tfdtFirst`),
 * and in a video's samples the CEA-608 captions that ATSC A/53 puts in H.264 and HEVC
 * (`captionPairs`), which no browser reads from Media Source Extensions. Text in its own
 * samples (`wvtt`, `stpp`) is read by `text.ts`.
 */

/** A box: its type, and where it begins, its body begins and it ends in the bytes. */
export interface Box {
  type: string;
  start: number;
  body: number;
  end: number;
}

/** A track as an initialization segment describes it. */
export interface InitTrack {
  id: number;
  /** Units a second on its media's timeline. */
  timescale: number;
  /** Its sample entry's four letters: `avc1`, `hvc1`, `wvtt`, `stpp`… */
  codec: string;
  /** In H.264 and HEVC, how many bytes give each NAL unit's length. */
  nalLength: number;
  /** What its fragments' samples last and weigh where they do not say (`trex`). */
  duration: number;
  size: number;
}

/** A sample of a track, its time in seconds on its media's timeline. */
export interface Sample {
  track: InitTrack;
  start: number;
  end: number;
  data: Uint8Array;
}

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const fourcc = (bytes: Uint8Array, at: number) =>
  String.fromCharCode(...bytes.subarray(at, at + 4));

/** The boxes from `from` to `to`, as far as they are whole. */
export function boxesIn(
  bytes: Uint8Array,
  from = 0,
  to = bytes.byteLength,
): Box[] {
  const view = viewOf(bytes);
  const found: Box[] = [];
  for (let at = from; at + 8 <= to; ) {
    let size = view.getUint32(at);
    let body = at + 8;
    if (size === 1) {
      if (at + 16 > to) break;
      size = view.getUint32(at + 8) * 2 ** 32 + view.getUint32(at + 12);
      body += 8;
    } else if (!size) size = to - at;
    if (size < body - at || at + size > to) break;
    found.push({
      type: fourcc(bytes, at + 4),
      start: at,
      body,
      end: at + size,
    });
    at += size;
  }
  return found;
}

/** The boxes of a type inside a box, or at the top where it is none. */
const all = (bytes: Uint8Array, type: string, inside?: Box) =>
  boxesIn(bytes, inside?.body, inside?.end).filter((box) => box.type === type);

/** The box a path of types leads to: `["moov", "mvex"]`. */
const at = (bytes: Uint8Array, path: string[], inside?: Box) =>
  path.reduce<Box | undefined>(
    (box, type) => box && all(bytes, type, box)[0],
    inside ?? { type: "", start: 0, body: 0, end: bytes.byteLength },
  );

/** The tracks an initialization segment describes (`moov`). */
export function readInit(bytes: Uint8Array): InitTrack[] {
  const view = viewOf(bytes);
  const moov = at(bytes, ["moov"]);
  if (!moov) return [];
  // A full box's fields begin after its version and flags; a version 1's times are long.
  const field = (box: Box, short: number, long: number) =>
    view.getUint32(box.body + 4 + (bytes[box.body] === 1 ? long : short));
  const defaults = new Map<number, [number, number]>();
  for (const trex of all(bytes, "trex", at(bytes, ["mvex"], moov)))
    defaults.set(view.getUint32(trex.body + 4), [
      view.getUint32(trex.body + 12),
      view.getUint32(trex.body + 16),
    ]);
  const tracks: InitTrack[] = [];
  for (const trak of all(bytes, "trak", moov)) {
    const tkhd = at(bytes, ["tkhd"], trak);
    const mdhd = at(bytes, ["mdia", "mdhd"], trak);
    const stsd = at(bytes, ["mdia", "minf", "stbl", "stsd"], trak);
    if (!tkhd || !mdhd || !stsd) continue;
    const id = field(tkhd, 8, 16);
    // The sample entry, after the count; a visual one's boxes after its 78 bytes of fields.
    const entry = boxesIn(bytes, stsd.body + 8, stsd.end)[0];
    const config =
      entry &&
      boxesIn(bytes, entry.body + 78, entry.end).find(
        (box) => box.type === "avcC" || box.type === "hvcC",
      );
    const [duration, size] = defaults.get(id) ?? [0, 0];
    tracks.push({
      id,
      timescale: field(mdhd, 8, 16) || 1,
      codec: entry?.type ?? "",
      nalLength: config
        ? (bytes[config.body + (config.type === "avcC" ? 4 : 21)] & 3) + 1
        : 4,
      duration,
      size,
    });
  }
  return tracks;
}

/**
 * A media segment with each fragment's `tfdt` moved ahead of the `trun`s just before it,
 * in place, as some older packagers write it after them: WebKit's Media Source
 * Extensions refuse such a fragment, where other browsers play it either way. Only
 * `trun`s move, by the `tfdt`'s size inside their `traf`, so no offset changes.
 */
export function tfdtFirst(bytes: Uint8Array): void {
  for (const moof of all(bytes, "moof"))
    for (const traf of all(bytes, "traf", moof)) {
      const boxes = boxesIn(bytes, traf.body, traf.end);
      const k = boxes.findIndex((box) => box.type === "tfdt");
      let j = k;
      while (boxes[j - 1]?.type === "trun") j--;
      if (j < k) {
        const { start, end } = boxes[k];
        const tfdt = bytes.slice(start, end);
        bytes.copyWithin(boxes[j].start + tfdt.length, boxes[j].start, start);
        bytes.set(tfdt, boxes[j].start);
      }
    }
}

/**
 * A media segment's samples, in the order they are decoded, each with the track it is of
 * and its presentation time. `from` is where the segment begins in its file, which a
 * fragment may count its data from (`base-data-offset`).
 */
export function samplesOf(
  bytes: Uint8Array,
  tracks: InitTrack[],
  from = 0,
): Sample[] {
  const view = viewOf(bytes);
  const samples: Sample[] = [];
  const long = (p: number) =>
    view.getUint32(p) * 2 ** 32 + view.getUint32(p + 4);
  for (const moof of all(bytes, "moof")) {
    for (const traf of all(bytes, "traf", moof)) {
      const tfhd = at(bytes, ["tfhd"], traf);
      if (!tfhd) continue;
      const flags = view.getUint32(tfhd.body) & 0xffffff;
      const id = view.getUint32(tfhd.body + 4);
      const track =
        tracks.find((each) => each.id === id) ??
        (tracks.length === 1 ? tracks[0] : undefined);
      if (!track) continue;
      let p = tfhd.body + 8;
      // Its data counts from the start of its `moof` (`default-base-is-moof`), or as it says.
      let base = moof.start;
      if (flags & 0x1) {
        base = long(p) - from;
        p += 8;
      }
      if (flags & 0x2) p += 4;
      let { duration, size } = track;
      if (flags & 0x8) duration = view.getUint32((p += 4) - 4);
      if (flags & 0x10) size = view.getUint32((p += 4) - 4);
      const tfdt = at(bytes, ["tfdt"], traf);
      let time = tfdt
        ? bytes[tfdt.body] === 1
          ? long(tfdt.body + 4)
          : view.getUint32(tfdt.body + 4)
        : 0;
      let offset = base;
      for (const trun of all(bytes, "trun", traf)) {
        const version = bytes[trun.body];
        const runFlags = view.getUint32(trun.body) & 0xffffff;
        const count = view.getUint32(trun.body + 4);
        let q = trun.body + 8;
        if (runFlags & 0x1) offset = base + view.getInt32((q += 4) - 4);
        if (runFlags & 0x4) q += 4;
        // Each sample's fields, as its flags say it has them: a run that overruns its box is not read.
        const fields = [0x100, 0x200, 0x400, 0x800].filter(
          (bit) => runFlags & bit,
        ).length;
        if (q + count * fields * 4 > trun.end) continue;
        for (let k = 0; k < count; k++) {
          let length = duration;
          let weight = size;
          let shift = 0;
          if (runFlags & 0x100) length = view.getUint32((q += 4) - 4);
          if (runFlags & 0x200) weight = view.getUint32((q += 4) - 4);
          if (runFlags & 0x400) q += 4;
          if (runFlags & 0x800)
            shift = version
              ? view.getInt32((q += 4) - 4)
              : view.getUint32((q += 4) - 4);
          if (offset >= 0 && offset + weight <= bytes.byteLength)
            samples.push({
              track,
              start: (time + shift) / track.timescale,
              end: (time + shift + length) / track.timescale,
              data: bytes.subarray(offset, offset + weight),
            });
          offset += weight;
          time += length;
        }
      }
    }
  }
  return samples;
}

/** HEVC and Dolby Vision over it, whose NAL units' headers are two bytes long. */
const HEVC = /^(hvc1|hev1|dvh1|dvhe)$/;

/** A track whose samples may carry CEA-608 captions: H.264 or HEVC. */
export const carriesCaptions = (track: InitTrack) =>
  HEVC.test(track.codec) || /^avc[13]$/.test(track.codec);

/**
 * The CEA-608 pairs of bytes a video sample carries, as ATSC A/53 has H.264 and HEVC carry
 * them (`cc_data` in an SEI, as `user_data_registered_itu_t_t35`): each as three numbers,
 * its field (0 or 1) and its two bytes, padding left out. None for any other video.
 */
export function captionPairs(data: Uint8Array, track: InitTrack): number[] {
  if (!carriesCaptions(track)) return [];
  const hevc = HEVC.test(track.codec);
  const pairs: number[] = [];
  for (let p = 0; p + track.nalLength < data.byteLength; ) {
    let length = 0;
    for (let k = 0; k < track.nalLength; k++)
      length = length * 256 + data[p + k];
    const nal = p + track.nalLength;
    const end = nal + length;
    if (!length || end > data.byteLength) break;
    const type = hevc ? (data[nal] >> 1) & 0x3f : data[nal] & 0x1f;
    if (hevc ? type === 39 || type === 40 : type === 6)
      seiPairs(unescaped(data.subarray(nal + (hevc ? 2 : 1), end)), pairs);
    p = end;
  }
  return pairs;
}

/** A NAL unit's payload with its emulation prevention bytes taken out (`00 00 03`). */
function unescaped(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.byteLength);
  let n = 0;
  let zeros = 0;
  for (const byte of bytes) {
    if (zeros >= 2 && byte === 3) {
      zeros = 0;
      continue;
    }
    out[n++] = byte;
    zeros = byte ? 0 : zeros + 1;
  }
  return out.subarray(0, n);
}

/** The caption pairs in an SEI's messages, each added to `pairs`. */
function seiPairs(sei: Uint8Array, pairs: number[]) {
  for (let p = 0; p < sei.byteLength && sei[p] !== 0x80; ) {
    let type = 0;
    let size = 0;
    while (sei[p] === 0xff) type += sei[p++];
    type += sei[p++] ?? 0;
    while (sei[p] === 0xff) size += sei[p++];
    size += sei[p++] ?? 0;
    const end = p + size;
    if (end > sei.byteLength) return;
    if (type === 4) ccData(sei.subarray(p, end), pairs);
    p = end;
  }
}

/** ATSC's `cc_data` in a registered user data message: the USA's, ATSC's, `GA94`, type 3. */
function ccData(t35: Uint8Array, pairs: number[]) {
  if (
    t35.byteLength < 10 ||
    t35[0] !== 0xb5 ||
    t35[1] !== 0 ||
    t35[2] !== 0x31 ||
    fourcc(t35, 3) !== "GA94" ||
    t35[7] !== 3 ||
    !(t35[8] & 0x40)
  )
    return;
  const count = t35[8] & 0x1f;
  for (let k = 0, p = 10; k < count && p + 3 <= t35.byteLength; k++, p += 3) {
    const head = t35[p];
    const field = head & 3;
    // Valid, and for a field of 608 (not a DTVCC packet's, CEA-708's): padding left out.
    if (head & 4 && field < 2 && (t35[p + 1] & 0x7f || t35[p + 2] & 0x7f))
      pairs.push(field, t35[p + 1], t35[p + 2]);
  }
}
