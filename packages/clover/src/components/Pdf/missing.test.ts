import {
  getOrInsert,
  getOrInsertComputed,
  parseUrl,
  promiseTry,
  sumPrecise,
  toHex,
  transferToFixedLength,
  withResolvers,
} from "./missing";

describe("what the oldest browsers lack, for PDF.js", () => {
  it("gives a promise and what settles it", async () => {
    const kept = withResolvers<number>();
    kept.resolve(3);
    await expect(kept.promise).resolves.toBe(3);
    const refused = withResolvers<number>();
    refused.reject(new Error("no"));
    await expect(refused.promise).rejects.toThrow("no");
  });

  it("gives a function's answer, or what it throws, as a promise", async () => {
    await expect(promiseTry((a, b) => a + b, 1, 2)).resolves.toBe(3);
    await expect(promiseTry(async () => "later")).resolves.toBe("later");
    await expect(
      promiseTry(() => {
        throw new Error("at once");
      }),
    ).rejects.toThrow("at once");
  });

  it("reads an address, or nothing", () => {
    expect(parseUrl("b.pdf", "https://example.org/a/")?.href).toBe(
      "https://example.org/a/b.pdf",
    );
    expect(parseUrl("b.pdf")).toBeNull();
  });

  it("finds a key's value, or makes it once and keeps it", () => {
    const map = new Map<string, number | undefined>([["none", undefined]]);
    const compute = vi.fn((key: string) => key.length);
    expect(getOrInsertComputed(map, "four", compute)).toBe(4);
    expect(getOrInsertComputed(map, "four", compute)).toBe(4);
    expect(compute).toHaveBeenCalledTimes(1);
    expect(compute).toHaveBeenCalledWith("four");
    // Kept as nothing is kept all the same.
    expect(getOrInsertComputed(map, "none", compute)).toBeUndefined();
    expect(getOrInsert(map, "five", 5)).toBe(5);
    expect(getOrInsert(map, "five", 6)).toBe(5);
    const key = {};
    const weak = new WeakMap<object, string>();
    expect(getOrInsertComputed(weak, key, () => "kept")).toBe("kept");
    expect(weak.get(key)).toBe("kept");
  });

  it("writes bytes as hexadecimal", () => {
    expect(toHex(new Uint8Array([0, 9, 171, 255]))).toBe("0009abff");
  });

  it("moves a buffer to another length, and lets the first go", () => {
    const buffer = new Uint8Array([1, 2, 3, 4]).buffer;
    const shorter = transferToFixedLength(buffer, 2);
    expect([...new Uint8Array(shorter)]).toEqual([1, 2]);
    expect(buffer.byteLength).toBe(0);
    expect([...new Uint8Array(transferToFixedLength(shorter, 3))]).toEqual([
      1, 2, 0,
    ]);
    const same = new Uint8Array([7]).buffer;
    expect([...new Uint8Array(transferToFixedLength(same))]).toEqual([7]);
  });

  it("adds without losing what rounding would", () => {
    expect(0.1 + 0.2 + 0.3).not.toBe(0.6);
    expect(sumPrecise([0.1, 0.2, 0.3])).toBe(0.6);
    expect(sumPrecise(Array(10).fill(0.1))).toBe(1);
    expect(sumPrecise([1e16, 1, -1e16])).toBe(1);
    expect(sumPrecise([1, 1e100, 1, -1e100])).toBe(2);
    // A hair past halfway between two numbers, either way from nothing.
    expect(sumPrecise([1, 2 ** -53, 2 ** -106])).toBe(1 + 2 ** -52);
    expect(sumPrecise([-1, -(2 ** -53), -(2 ** -106)])).toBe(-1 - 2 ** -52);
    // Halfway itself goes to the even one.
    expect(sumPrecise([1, 2 ** -53])).toBe(1);
  });

  it("adds nothing, zeros and what is no number as the method does", () => {
    expect(sumPrecise([])).toBe(-0);
    expect(sumPrecise([-0, -0])).toBe(-0);
    expect(sumPrecise([-0, 0])).toBe(0);
    expect(sumPrecise([1, -1])).toBe(0);
    expect(sumPrecise([1, NaN])).toBeNaN();
    expect(sumPrecise([1, Infinity])).toBe(Infinity);
    expect(sumPrecise([Infinity, -Infinity])).toBeNaN();
  });
});
