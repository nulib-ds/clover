import { pathExtent, readSvgShape } from "./svg-shape";

describe("readSvgShape", () => {
  it("reads a polygon's points and the box they fill", () => {
    const shape = readSvgShape(
      '<svg xmlns="http://www.w3.org/2000/svg"><polygon points="100,50 300,60 250,400 90,380" /></svg>',
    );
    expect(shape?.box).toEqual({ x: 90, y: 50, width: 210, height: 350 });
    expect(shape?.shapes).toEqual([
      {
        tag: "polygon",
        attributes: { points: "100,50 300,60 250,400 90,380" },
      },
    ]);
  });

  it("follows a path's commands, relative ones included", () => {
    // Annotorious draws freehand shapes as relative paths.
    const shape = readSvgShape(
      '<svg><path d="M10 10 l 20 0 v 30 h -20 z m 100 100 c 10 0 20 10 20 20" /></svg>',
    );
    expect(shape?.box).toEqual({ x: 10, y: 10, width: 120, height: 120 });
  });

  it("reads circles, ellipses, rects and lines", () => {
    const shape = readSvgShape(
      '<svg><circle cx="50" cy="50" r="10" /><ellipse cx="200" cy="50" rx="20" ry="5" /><rect x="0" y="100" width="10" height="10" /><line x1="300" y1="0" x2="310" y2="200" /></svg>',
    );
    expect(shape?.shapes.map((s) => s.tag)).toEqual([
      "circle",
      "ellipse",
      "rect",
      "line",
    ]);
    expect(shape?.box).toEqual({ x: 0, y: 0, width: 310, height: 200 });
  });

  it("keeps geometry only: no scripts, foreign objects, handlers or styles", () => {
    const shape = readSvgShape(
      `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">
        <script>alert(1)</script>
        <foreignObject><div>x</div></foreignObject>
        <polygon points="0,0 10,0 10,10" onclick="alert(1)" style="fill:url(javascript:alert(1))" class="x" />
        <path d="M0 0 L10 10 javascript:alert(1)" />
      </svg>`,
    );
    expect(shape?.shapes).toEqual([
      { tag: "polygon", attributes: { points: "0,0 10,0 10,10" } },
    ]);
  });

  it("keeps the points its shapes reach the sides of their box by", () => {
    const points = (markup: string) =>
      readSvgShape(`<svg>${markup}</svg>`)?.points;
    expect(points('<rect x="10" y="20" width="30" height="40"/>')).toEqual([
      [10, 20],
      [40, 20],
      [40, 60],
      [10, 60],
    ]);
    // Round, by one point of each side, and never by a corner of the box.
    const round = [
      [70, 100],
      [100, 70],
      [130, 100],
      [100, 130],
    ];
    expect(points('<circle cx="100" cy="100" r="30"/>')).toEqual(round);
    expect(points('<ellipse cx="100" cy="100" rx="30" ry="30"/>')).toEqual(
      round,
    );
  });

  /*
   * By an inside, a shape's outline has lines on one side of its edge and on the other, as
   * a rectangle's has; one with none has them all around it (`ShapeOutline`).
   */
  describe("tells those with an inside from those with none", () => {
    const read = (markup: string) => {
      const { areas, lines } = readSvgShape(`<svg>${markup}</svg>`)!;
      return { areas, lines };
    };

    it.each([
      ["a closed path", '<path d="M0 0L10 0L10 10Z"/>', "M0 0M0 0L10 0L10 10Z"],
      [
        "a path that ends where it began",
        '<path d="M0 0L10 0L10 10L0 0"/>',
        "M0 0M0 0L10 0L10 10L0 0",
      ],
      ["a polygon", '<polygon points="0,0 10,0 10,10"/>', "M0,0 10,0 10,10Z"],
      [
        "a polyline that ends where it began",
        '<polyline points="0,0 10,0 10,10 0,0"/>',
        "M0,0 10,0 10,10 0,0",
      ],
      [
        "a rectangle",
        '<rect x="1" y="2" width="30" height="40"/>',
        "M1 2h30a0 0 0 0 1 0 0v40a0 0 0 0 1 0 0h-30a0 0 0 0 1 0 0v-40a0 0 0 0 1 0 0Z",
      ],
      [
        "a round-cornered one, no rounder than it has room for",
        '<rect x="0" y="0" width="30" height="40" rx="99" ry="5"/>',
        "M15 0h0a15 5 0 0 1 15 5v30a15 5 0 0 1 -15 5h0a15 5 0 0 1 -15 -5v-30a15 5 0 0 1 15 -5Z",
      ],
      [
        "a circle",
        '<circle cx="10" cy="10" r="5"/>',
        "M10 5h0a5 5 0 0 1 5 5v0a5 5 0 0 1 -5 5h0a5 5 0 0 1 -5 -5v0a5 5 0 0 1 5 -5Z",
      ],
    ])("%s has one", (_, markup, areas) =>
      expect(read(markup)).toEqual({ areas, lines: "" }),
    );

    it.each([
      ["an open path", '<path d="M0 0L10 0L10 10"/>', "M0 0M0 0L10 0L10 10"],
      [
        "an open polyline",
        '<polyline points="0,0 10,0 10,10"/>',
        "M0,0 10,0 10,10",
      ],
      ["a line", '<line x1="1" y1="2" x2="30" y2="40"/>', "M1 2 30 40"],
      // Closed, and flat: it goes there and back.
      ["a flat one", '<path d="M0 0L10 10Z"/>', "M0 0M0 0L10 10Z"],
    ])("%s has none", (_, markup, lines) =>
      expect(read(markup)).toEqual({ areas: "", lines }),
    );

    it("keeps each where it is, one path after another, and its own kind", () => {
      // On a relative `m`, a path starts from the origin, whatever is before it.
      expect(
        read(
          '<polygon points="5,5 9,5 9,9"/><path d="m1 1l3 0l0 3z"/><line x2="8" y2="8"/>',
        ),
      ).toEqual({
        areas: "M5,5 9,5 9,9ZM0 0m1 1l3 0l0 3z",
        lines: "M0 0 8 8",
      });
    });
  });

  it("is null for markup with nothing to draw, or not SVG at all", () => {
    expect(readSvgShape("<svg><g /></svg>")).toBeNull();
    expect(readSvgShape("<svg><polygon points=")).toBeNull();
    expect(readSvgShape("")).toBeNull();
  });
});

describe("pathExtent", () => {
  it("takes an arc's ends and radii", () => {
    const points = pathExtent("M 0 0 A 10 10 0 0 1 20 0");
    const xs = points.map(([x]) => x);
    expect(Math.min(...xs)).toBe(-10);
    expect(Math.max(...xs)).toBe(30);
  });
});
