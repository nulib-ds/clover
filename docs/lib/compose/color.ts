import { type Rgb, fromLinear, fromOklab, mix } from "docs/lib/accent-contrast";

/**
 * A color as CSS writes one, read into numbers: by its name, in hex, or by a function. What
 * a page alone can tell, a variable no one set, a picture or a system's color, is not read,
 * and whoever asks says so.
 */

/** A color's red, green and blue, 0 to 1, and how opaque it is. */
export type Color = [red: number, green: number, blue: number, alpha: number];

/** The variables around a style, each by its name, as CSS writes it: `--brand`. */
export type Variables = Readonly<Record<string, string>>;

/** Every color CSS has a name for. */
const NAMED: Readonly<Record<string, string>> = Object.fromEntries(
  (
    "aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff " +
    "beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff " +
    "blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 " +
    "chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c " +
    "cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 " +
    "darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b " +
    "darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 " +
    "darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f " +
    "darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 " +
    "deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 " +
    "floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc " +
    "ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 " +
    "greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c " +
    "indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 " +
    "lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 " +
    "lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 " +
    "lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa " +
    "lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 " +
    "lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 " +
    "magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd " +
    "mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 " +
    "mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc " +
    "mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 " +
    "moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 " +
    "olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa " +
    "palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 " +
    "peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 " +
    "purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 " +
    "saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee " +
    "sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 " +
    "slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c " +
    "teal 008080 thistle d8bfd8 tomato ff6347 transparent 00000000 turquoise 40e0d0 " +
    "violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 " +
    "yellowgreen 9acd32"
  )
    .match(/\S+ \S+/g)!
    .map((pair) => pair.split(" ")),
);

/** A number as a color's function takes one; `none` is nought. */
const NUMBER =
  /^(none|[-+]?(\d+\.?|\d*\.\d+)(e[-+]?\d+)?(%|deg|grad|rad|turn)?)$/;

/** It, a share of what 100% of it is. */
const amount = (text: string, whole: number) =>
  text === "none"
    ? 0
    : text.endsWith("%")
      ? (parseFloat(text) / 100) * whole
      : parseFloat(text);

const within = (value: number, most = 1) => Math.min(most, Math.max(0, value));

/** A hue in degrees, whatever it is written in. */
const degrees = (text: string) =>
  amount(text, 360) *
  (/turn$/.test(text)
    ? 360
    : /grad$/.test(text)
      ? 0.9
      : /rad$/.test(text)
        ? 180 / Math.PI
        : 1);

/** A hue and how strong it is, as the two axes `lab()` and `oklab()` have. */
const axes = (chroma: number, hue: string): [number, number] => {
  const angle = (degrees(hue) * Math.PI) / 180;
  return [chroma * Math.cos(angle), chroma * Math.sin(angle)];
};

const fromHsl = (hue: number, saturation: number, lightness: number): Rgb => {
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  return [0, 8, 4].map((n) => {
    const at = (n + (((hue % 360) + 360) % 360) / 30) % 12;
    return lightness - chroma * Math.max(-1, Math.min(at - 3, 9 - at, 1));
  });
};

/** CIE Lab, whose white is D50's, as the screen's. */
const fromLab = (lightness: number, a: number, b: number): Rgb => {
  const y = (lightness + 16) / 116;
  const [X, Y, Z] = [y + a / 500, y, y - b / 200].map((each) =>
    each > 6 / 29 ? each ** 3 : ((each - 4 / 29) * 108) / 841,
  );
  const [x, z] = [X * 0.9642956764, Z * 0.8251046025];
  return fromLinear([
    3.1341358529 * x - 1.6173863322 * Y - 0.490661946 * z,
    -0.9787955029 * x + 1.9162545673 * Y + 0.0334427312 * z,
    0.0719553799 * x - 0.2289768264 * Y + 1.4053860583 * z,
  ]);
};

/** What each function's three numbers are. */
const MODELS: Readonly<
  Record<string, (one: string, two: string, three: string) => Rgb>
> = {
  rgb: (...channels) => channels.map((each) => amount(each, 255) / 255),
  hsl: (hue, saturation, lightness) =>
    fromHsl(
      degrees(hue),
      within(amount(saturation, 100) / 100),
      within(amount(lightness, 100) / 100),
    ),
  hwb: (hue, whiteness, blackness) => {
    const [white, black] = [whiteness, blackness].map((each) =>
      within(amount(each, 100) / 100),
    );
    const both = Math.max(1, white + black);
    return fromHsl(degrees(hue), 1, 0.5).map(
      (each) => (each * (both - white - black) + white) / both,
    );
  },
  lab: (lightness, a, b) =>
    fromLab(
      within(amount(lightness, 100), 100),
      amount(a, 125),
      amount(b, 125),
    ),
  lch: (lightness, chroma, hue) =>
    fromLab(
      within(amount(lightness, 100), 100),
      ...axes(Math.max(0, amount(chroma, 150)), hue),
    ),
  oklab: (lightness, a, b) =>
    fromOklab([within(amount(lightness, 1)), amount(a, 0.4), amount(b, 0.4)]),
  oklch: (lightness, chroma, hue) =>
    fromOklab([
      within(amount(lightness, 1)),
      ...axes(Math.max(0, amount(chroma, 0.4)), hue),
    ]),
};

/** A value's words, apart at its spaces, commas and slashes, a function's own kept whole. */
export const wordsIn = (value: string): string[] =>
  value.match(/(?:[^\s,/()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+/g) ?? [];

/** What a function is given, without its name: `rgb(0 0 0)`'s `0 0 0`. */
const insideOf = (text: string) => text.slice(text.indexOf("(") + 1, -1);

/** `color-mix()` in the two spaces it is asked for in most, each color by its share. */
const mixed = (text: string): Color | undefined => {
  const [, space, ...rest] = wordsIn(insideOf(text));
  if (space !== "srgb" && space !== "oklab") return undefined;
  const shares = rest.filter((each) => each.endsWith("%")).map(parseFloat);
  const colors = rest.filter((each) => !each.endsWith("%")).map(readColor);
  const [one, two] = colors;
  if (colors.length !== 2 || !one || !two) return undefined;
  // One share given is its own color's, which it may come before or after.
  const first = /^\S*%|%\s*,/.test(insideOf(text).replace(/^[^,]*,\s*/, ""));
  const [a, b] =
    shares.length === 2
      ? shares
      : shares.length
        ? first
          ? [shares[0], 100 - shares[0]]
          : [100 - shares[0], shares[0]]
        : [50, 50];
  if (!(a + b > 0)) return undefined;
  const share = a / (a + b);
  const alpha = one[3] * share + two[3] * (1 - share);
  if (!alpha) return [0, 0, 0, 0];
  // Each by what it lets show too, as a browser mixes them.
  const part = (one[3] * share) / alpha;
  const [from, to] = [one, two].map((each) => each.slice(0, 3));
  return [
    ...(space === "oklab"
      ? mix(from, part, to)
      : from.map((each, at) => each * part + to[at] * (1 - part))),
    alpha * Math.min(1, (a + b) / 100),
  ] as Color;
};

/** A color written out, or nothing where it is not one, or cannot be told. */
export function readColor(value: string): Color | undefined {
  const text = value.trim().toLowerCase();
  const hex = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(
    NAMED[text] ?? (text.startsWith("#") ? text : ""),
  )?.[1];
  if (hex) {
    const digits = hex.length < 6 ? [...hex].map((d) => d + d).join("") : hex;
    const [red, green, blue, alpha = 1] = digits
      .match(/../g)!
      .map((pair) => parseInt(pair, 16) / 255);
    return [red, green, blue, alpha];
  }
  if (/^color-mix\(.*\)$/.test(text)) return mixed(text);
  const model = /^(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(([^()]*)\)$/.exec(
    text,
  )?.[1];
  if (!model) return undefined;
  const numbers = wordsIn(insideOf(text));
  if (numbers.length < 3 || numbers.length > 4) return undefined;
  if (!numbers.every((each) => NUMBER.test(each))) return undefined;
  const [one, two, three, alpha = "1"] = numbers;
  return [
    ...MODELS[model](one, two, three).map((each) => within(each)),
    within(amount(alpha, 1)),
  ] as Color;
}

/** How long a value may be and still be read, in characters: far past any a page has. */
const LONGEST = 4000;

/**
 * A value with its variables written out: each by what it is set to around it, else by what
 * it falls back on. One with neither is left as it is written, and then is not read; nor is
 * one past `LONGEST`, as each variable that has the one around it twice is twice as long,
 * and some thirty of them, box in box, would be all the memory there is.
 */
export function written(value: unknown, variables: Variables): string {
  let text = String(value ?? "").trim();
  for (let turns = 0; turns < 16 && text.length <= LONGEST; turns++) {
    const next = text.replace(
      /var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\((?:[^()]|\([^()]*\))*\))*))?\)/,
      (whole, name: string, other?: string) =>
        variables[name] ?? other ?? whole,
    );
    if (next === text) break;
    text = next;
  }
  return text;
}

/** A color as six hex digits, over what is behind it where it lets that through. */
export const over = ([red, green, blue, alpha]: Color, behind: string) => {
  const under = readColor(behind)!;
  return `#${[red, green, blue]
    .map((each, at) =>
      Math.round(255 * (each * alpha + under[at] * (1 - alpha)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};

/** What a ground is written with that is no color, nor hides one. */
const PLACED =
  /^(none|transparent|initial|unset|revert|inherit|auto|top|right|bottom|left|center|cover|contain|(no-)?repeat(-[xy])?|round|space|fixed|scroll|local|(border|padding|content)-box|text|[-+]?[\d.]+[a-z%]*|calc\(.*\))$/i;

/** How many colors a ground may be of and still be told, each checked against its words. */
const MOST_GROUNDS = 64;

/**
 * What is behind a style's words: the one color its ground is, or each a gradient goes
 * through, over what is around it. Nothing where that cannot be told, as of a picture, or
 * of gradients that each let through the many colors of the one around it.
 */
export function groundsIn(
  style: Readonly<Record<string, unknown>>,
  behind: string[] | undefined,
  variables: Variables,
): string[] | undefined {
  const words = [
    style.background ?? style.backgroundColor,
    style.backgroundImage,
  ].flatMap((each) =>
    each === undefined ? [] : wordsIn(written(each, variables)),
  );
  const plain: Color[] = [];
  const stops: Color[] = [];
  for (const word of words) {
    const color = readColor(word);
    if (color) plain.push(color);
    else if (/^(repeating-)?(linear|radial|conic)-gradient\(/i.test(word)) {
      for (const each of wordsIn(insideOf(word))) {
        const stop = readColor(each);
        if (stop) stops.push(stop);
        // Where it goes, how it is shaped, and in what space it is mixed, are no color.
        else if (/\(|^currentcolor$/i.test(each) && !PLACED.test(each))
          return undefined;
      }
    } else if (!PLACED.test(word)) return undefined;
  }
  const base = plain.at(-1);
  // One that lets nothing through is told whatever is behind it.
  const through = (color: Color, under: string[] | undefined) =>
    color[3] === 1
      ? [over(color, "#000")]
      : under?.map((each) => over(color, each));
  const under = base ? through(base, behind) : behind;
  if (!stops.length) return under;
  if (stops.length * (under?.length ?? 1) > MOST_GROUNDS) return undefined;
  const each = stops.map((stop) => through(stop, under));
  return each.every((one) => one !== undefined)
    ? [...new Set(each.flat() as string[])]
    : undefined;
}
