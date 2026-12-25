/*
 * What PDF.js calls and the oldest browsers Clover is built for lack
 * (`build/browsers.mjs`), each named for the method it stands in for. In PDF.js's display
 * code the build puts these in the place of the calls, so a page's globals never change;
 * its worker gets them as globals, only where the browser has none (`inWorker.ts`). A
 * method newer than those browsers that is not here fails the build (`build/pdfjs.mjs`).
 */

/** `Promise.withResolvers()`. */
export function withResolvers<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** `Promise.try()`. */
export const promiseTry = <A extends unknown[], T>(
  run: (...args: A) => T | PromiseLike<T>,
  ...args: A
) => new Promise<T>((resolve) => resolve(run(...args)));

/** `URL.parse()`. */
export function parseUrl(url: string | URL, base?: string | URL): URL | null {
  try {
    return new URL(url, base);
  } catch {
    return null;
  }
}

/** A Map or a WeakMap, as `getOrInsertComputed` reads one. */
interface Keeps<K, V> {
  has(key: K): boolean;
  get(key: K): V | undefined;
  set(key: K, value: V): unknown;
}

/** `map.getOrInsertComputed()`, of a Map or a WeakMap. */
export function getOrInsertComputed<K, V>(
  map: Keeps<K, V>,
  key: K,
  compute: (key: K) => V,
): V {
  if (map.has(key)) return map.get(key) as V;
  const value = compute(key);
  map.set(key, value);
  return value;
}

/** `map.getOrInsert()`. */
export const getOrInsert = <K, V>(map: Keeps<K, V>, key: K, value: V): V =>
  getOrInsertComputed(map, key, () => value);

/** `bytes.toHex()`. */
export const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** `buffer.transferToFixedLength()`, which lets the first buffer go. */
export function transferToFixedLength(
  buffer: ArrayBuffer,
  length = buffer.byteLength,
): ArrayBuffer {
  const moved = new ArrayBuffer(length);
  new Uint8Array(moved).set(
    new Uint8Array(buffer, 0, Math.min(length, buffer.byteLength)),
  );
  structuredClone(buffer, { transfer: [buffer] });
  return moved;
}

/**
 * `Math.sumPrecise()`: the exact sum, rounded once, by Shewchuk's partial sums, as Python's
 * `math.fsum` has it. A sum that passes the largest number on its way stays infinite here,
 * where the method's can come back: PDF.js adds up the widths of letters.
 */
export function sumPrecise(values: Iterable<number>): number {
  const partials: number[] = [];
  let plain = 0;
  for (const value of values) {
    plain += value;
    let sum = value;
    let kept = 0;
    for (const partial of partials) {
      const [large, small] =
        Math.abs(sum) < Math.abs(partial) ? [partial, sum] : [sum, partial];
      sum = large + small;
      const lost = small - (sum - large);
      if (lost) partials[kept++] = lost;
    }
    partials.length = kept;
    partials.push(sum);
  }
  // An infinity, or a value that is no number: as adding them says.
  if (!Number.isFinite(plain)) return plain;
  let sum = partials.pop() ?? -0;
  let lost = 0;
  while (partials.length && !lost) {
    const next = partials.pop()!;
    const before = sum;
    sum = before + next;
    lost = next - (sum - before);
  }
  // Halfway between two numbers, what is left says which way it rounds.
  const rest = partials[partials.length - 1];
  if (lost && rest && lost < 0 === rest < 0) {
    const twice = lost * 2;
    const nudged = sum + twice;
    if (nudged - sum === twice) sum = nudged;
  }
  return sum;
}
