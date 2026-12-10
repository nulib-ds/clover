import { SLIDE_MS, exitMs, speedAt } from "./motion";

describe("speedAt", () => {
  it("measures the moves of the last 100ms, first to last", () => {
    const moves: Array<[number, number]> = [
      [0, 0],
      [100, 10],
      [150, 60],
      [190, 140],
    ];
    expect(speedAt(moves, 200)).toBeCloseTo(130 / 90);
  });

  it("is still where nothing moved in the last 100ms, however fast it went before", () => {
    expect(
      speedAt(
        [
          [0, 0],
          [16, 80],
        ],
        420,
      ),
    ).toBe(0);
  });

  it("measures one move alone in that time from the move before it", () => {
    expect(
      speedAt(
        [
          [10, 0],
          [110, 200],
        ],
        112,
      ),
    ).toBe(2);
    // A pause, then a twitch: no flick.
    expect(
      speedAt(
        [
          [0, 100],
          [395, 101],
        ],
        400,
      ),
    ).toBeLessThan(0.01);
  });

  it("is still with fewer than two moves", () => {
    expect(speedAt([], 0)).toBe(0);
    expect(speedAt([[0, 50]], 10)).toBe(0);
  });
});

describe("exitMs", () => {
  it("takes twice the rest of the way over the speed, from 120ms to the slide's", () => {
    expect(exitMs(300, 2)).toBe(300 > SLIDE_MS ? SLIDE_MS : 300);
    expect(exitMs(150, 2)).toBe(150);
    expect(exitMs(20, 2)).toBe(120);
    expect(exitMs(100, 0)).toBe(SLIDE_MS);
  });
});
