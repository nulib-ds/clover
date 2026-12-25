/**
 * JBIG2 as a PDF carries it (ITU-T T.88): the segments of one page, with no file header,
 * its picture one lossless generic region, coded by the arithmetic coder every JBIG2
 * decoder has. It codes dot by dot, with no symbol dictionary, as a plain scanner does.
 */

/** The coder's states (T.88, table E.1): Qe, the next state after an MPS, an LPS, a switch. */
const STATES = [
  [0x5601, 1, 1, 1],
  [0x3401, 2, 6, 0],
  [0x1801, 3, 9, 0],
  [0x0ac1, 4, 12, 0],
  [0x0521, 5, 29, 0],
  [0x0221, 38, 33, 0],
  [0x5601, 7, 6, 1],
  [0x5401, 8, 14, 0],
  [0x4801, 9, 14, 0],
  [0x3801, 10, 14, 0],
  [0x3001, 11, 17, 0],
  [0x2401, 12, 18, 0],
  [0x1c01, 13, 20, 0],
  [0x1601, 29, 21, 0],
  [0x5601, 15, 14, 1],
  [0x5401, 16, 14, 0],
  [0x5101, 17, 15, 0],
  [0x4801, 18, 16, 0],
  [0x3801, 19, 17, 0],
  [0x3401, 20, 18, 0],
  [0x3001, 21, 19, 0],
  [0x2801, 22, 19, 0],
  [0x2401, 23, 20, 0],
  [0x2201, 24, 21, 0],
  [0x1c01, 25, 22, 0],
  [0x1801, 26, 23, 0],
  [0x1601, 27, 24, 0],
  [0x1401, 28, 25, 0],
  [0x1201, 29, 26, 0],
  [0x1101, 30, 27, 0],
  [0x0ac1, 31, 28, 0],
  [0x09c1, 32, 29, 0],
  [0x08a1, 33, 30, 0],
  [0x0521, 34, 31, 0],
  [0x0441, 35, 32, 0],
  [0x02a1, 36, 33, 0],
  [0x0221, 37, 34, 0],
  [0x0141, 38, 35, 0],
  [0x0111, 39, 36, 0],
  [0x0085, 40, 37, 0],
  [0x0049, 41, 38, 0],
  [0x0025, 42, 39, 0],
  [0x0015, 43, 40, 0],
  [0x0009, 44, 41, 0],
  [0x0005, 45, 42, 0],
  [0x0001, 45, 43, 0],
  [0x5601, 46, 46, 0],
];

/** The arithmetic encoder (T.88, annex E.2), its names the standard's. */
class Encoder {
  a = 0x8000;
  c = 0;
  ct = 12;
  /** The bytes out, after one that is never sent: a carry may reach back into it. */
  out = [0];
  states = new Uint8Array(1 << 16);
  mps = new Uint8Array(1 << 16);

  encode(context, bit) {
    const [qe, nextMps, nextLps, change] = STATES[this.states[context]];
    this.a -= qe;
    if (bit === this.mps[context]) {
      if (this.a & 0x8000) {
        this.c += qe;
        return;
      }
      if (this.a < qe) this.a = qe;
      else this.c += qe;
      this.states[context] = nextMps;
    } else {
      if (this.a < qe) this.c += qe;
      else this.a = qe;
      if (change) this.mps[context] ^= 1;
      this.states[context] = nextLps;
    }
    do {
      this.a <<= 1;
      this.c *= 2;
      if (--this.ct === 0) this.byteOut();
    } while (!(this.a & 0x8000));
  }

  byteOut() {
    const { out } = this;
    if (out.at(-1) !== 0xff && this.c >= 0x8000000) {
      out[out.length - 1]++;
      this.c -= 0x8000000;
    }
    // After an 0xFF, a byte holds seven bits, its first left for a carry.
    const shift = out.at(-1) === 0xff ? 20 : 19;
    out.push(Math.floor(this.c / 2 ** shift));
    this.c %= 2 ** shift;
    this.ct = shift === 20 ? 7 : 8;
  }

  flush() {
    const top = this.c + this.a;
    this.c = Math.floor(this.c / 0x10000) * 0x10000 + 0xffff;
    if (this.c >= top) this.c -= 0x8000;
    this.c *= 2 ** this.ct;
    this.byteOut();
    this.c *= 2 ** this.ct;
    this.byteOut();
    if (this.out.at(-1) === 0xff) this.out.pop();
    return Uint8Array.from([...this.out.slice(1), 0xff, 0xac]);
  }
}

/** The dots before the one coded that its context reads: T.88's template 0, as [x, y]. */
const CONTEXT = [
  ...[-2, -1, 0, 1, 2].map((x) => [x, -2]),
  ...[-3, -2, -1, 0, 1, 2, 3].map((x) => [x, -1]),
  ...[-4, -3, -2, -1].map((x) => [x, 0]),
];

const u32 = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

/** A segment on page 1: its header (T.88, 7.2) and its data. */
const segment = (number, type, data) => [
  ...u32(number),
  type,
  0,
  1,
  ...u32(data.length),
  ...data,
];

/** A page of dots (one byte each, 1 for ink) as a JBIG2 stream for `/JBIG2Decode`. */
export function jbig2({ width, height, dots }) {
  const encoder = new Encoder();
  const at = (x, y) => (x < 0 || y < 0 || x >= width ? 0 : dots[y * width + x]);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let context = 0;
      for (const [dx, dy] of CONTEXT)
        context = (context << 1) | at(x + dx, y + dy);
      encoder.encode(context, dots[y * width + x]);
    }
  const page = [...u32(width), ...u32(height), ...u32(0), ...u32(0), 1, 0, 0];
  const region = [
    ...u32(width),
    ...u32(height),
    ...u32(0),
    ...u32(0),
    0, // The region is laid over the page by OR.
    0, // Arithmetic coding, template 0, no row marked as like the last.
    ...[3, -1, -3, -1, 2, -2, -2, -2].map((n) => n & 255),
    ...encoder.flush(),
  ];
  return Uint8Array.from([...segment(0, 48, page), ...segment(1, 39, region)]);
}
