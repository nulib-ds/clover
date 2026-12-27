/**
 * Writes a PDF, object by object, with nothing in it that changes from one run to the
 * next: no date, no random id, and no Flate stream, whose bytes depend on Node's zlib.
 */

/** A number as a PDF gives it: at most three decimals, and no exponent. */
export const num = (n) => String(Math.round(n * 1000) / 1000 || 0);

/** A text string: ASCII as it is, anything else as UTF-16 with its byte order mark. */
export function str(text) {
  if (/^[\x20-\x7e]*$/.test(text))
    return `(${text.replace(/[\\()]/g, "\\$&")})`;
  const units = Array.from({ length: text.length }, (_, i) =>
    text.charCodeAt(i).toString(16).padStart(4, "0"),
  );
  return `<feff${units.join("")}>`;
}

/** A dictionary, its entries on one line. An entry with no value is left out. */
export const dict = (entries) =>
  `<< ${Object.entries(entries)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `/${key} ${value}`)
    .join(" ")} >>`;

/** An indirect object, known by its number before it is written. */
class Ref {
  constructor(number) {
    this.number = number;
  }
  toString() {
    return `${this.number} 0 R`;
  }
}

export class PdfFile {
  objects = [];

  /** An object to fill in later. */
  ref() {
    this.objects.push(undefined);
    return new Ref(this.objects.length);
  }

  set(ref, body) {
    this.objects[ref.number - 1] = Buffer.from(body, "latin1");
    return ref;
  }

  add(body) {
    return this.set(this.ref(), body);
  }

  /** A stream: `data` as a string of Latin-1, or bytes, already encoded by its filter. */
  stream(entries, data) {
    const bytes = Buffer.from(data, "latin1");
    const ref = this.ref();
    this.objects[ref.number - 1] = Buffer.concat([
      Buffer.from(
        `${dict({ ...entries, Length: bytes.length })}\nstream\n`,
        "latin1",
      ),
      bytes,
      Buffer.from("\nendstream", "latin1"),
    ]);
    return ref;
  }

  /** The file, with a cross-reference table. */
  bytes({ root, info }) {
    const parts = [Buffer.from("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n", "latin1")];
    let at = parts[0].length;
    const offsets = this.objects.map((body, index) => {
      if (!body) throw new Error(`Object ${index + 1} was never written`);
      const object = Buffer.concat([
        Buffer.from(`${index + 1} 0 obj\n`, "latin1"),
        body,
        Buffer.from("\nendobj\n", "latin1"),
      ]);
      const offset = at;
      parts.push(object);
      at += object.length;
      return `${String(offset).padStart(10, "0")} 00000 n \n`;
    });
    const size = offsets.length + 1;
    parts.push(
      Buffer.from(
        `xref\n0 ${size}\n0000000000 65535 f \n${offsets.join("")}` +
          `trailer\n${dict({ Size: size, Root: root, Info: info })}\n` +
          `startxref\n${at}\n%%EOF\n`,
        "latin1",
      ),
    );
    return Buffer.concat(parts);
  }
}

/** RunLengthDecode's encoding: runs of a byte, and the bytes between them. */
export function runLength(bytes) {
  const out = [];
  const runAt = (i) => {
    let n = 1;
    while (n < 128 && bytes[i + n] === bytes[i]) n++;
    return n;
  };
  for (let i = 0; i < bytes.length; ) {
    const run = runAt(i);
    if (run > 1) {
      out.push(257 - run, bytes[i]);
      i += run;
      continue;
    }
    const start = i;
    while (i < bytes.length && i - start < 128 && runAt(i) < 3) i++;
    out.push(i - start - 1, ...bytes.subarray(start, i));
  }
  out.push(128);
  return Uint8Array.from(out);
}
