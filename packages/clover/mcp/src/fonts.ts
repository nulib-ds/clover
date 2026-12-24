/*
 * The open fonts a look may name and a page can load, so a site's own font shows on a
 * page made for it, and in a conversation, whether or not a person's computer has it
 * (Mat, 2026-12-22: "should adopt color, should adopt fonts"). Each is Fontsource's copy,
 * on jsDelivr, where an exported page loads Clover from already, so it asks nothing of
 * another host. A family that is not here (a licensed one, a system's) shows where the
 * computer or the page has it, and else the next in its list does: a look says so.
 *
 * Each is by its name, as its own `@font-face` rules give it, which its package's name is
 * made of. After a colon, the weights it has of its own over 400, where they are not the
 * two Clover asks of a font (`WEIGHTS`). All were asked of the CDN on 2026-12-22.
 */

/** What Clover asks of a font besides 400: a record's labels, and what is chosen. */
const WEIGHTS = [500, 600];

const FAMILIES = new Map(
  "Alegreya|Alegreya Sans:500 700|Archivo|Atkinson Hyperlegible:700|Barlow|Bitter|Bodoni Moda|Cardo:700|Cinzel|Cormorant|Cormorant Garamond|Courier Prime:700|Crimson Pro|Crimson Text:600|DM Sans|DM Serif Display:|DM Serif Text:|EB Garamond|Figtree|Fira Sans|Fraunces|Gelasio|Google Sans Flex|IBM Plex Mono|IBM Plex Sans|IBM Plex Serif|Instrument Sans|Instrument Serif:|Inter|Josefin Sans|Karla|Lato:700|Lexend|Libre Baskerville|Libre Bodoni|Libre Caslon Text:700|Libre Franklin|Literata|Lora|Manrope|Merriweather|Merriweather Sans|Montserrat|Newsreader|Noto Sans|Noto Serif|Nunito|Nunito Sans|Old Standard TT:700|Open Sans|Oswald|Outfit|PT Sans:700|PT Serif:700|Playfair Display|Plus Jakarta Sans|Poppins|Public Sans|Raleway|Red Hat Display|Roboto|Roboto Slab|Rubik|Source Sans 3|Source Serif 4|Space Grotesk|Spectral|Vollkorn|Work Sans|Zilla Slab"
    .split("|")
    .map((entry) => {
      const [name, own] = entry.split(":");
      const weights = own?.split(" ").filter(Boolean).map(Number) ?? WEIGHTS;
      return [name.toLowerCase(), { name, weights }] as const;
    }),
);

/** A font to load: its family, and the weights Clover asks of it. */
export interface WebFont {
  name: string;
  weights: number[];
}

/** A list of families, each without its quotes. */
const familiesOf = (font: string) =>
  font
    .split(",")
    .map((family) => family.trim().replace(/^(["'])(.*)\1$/, "$2"));

/**
 * The fonts a look's text and titles load: for each, the first of its families that is
 * here. Text takes its heavier weights too; titles are of regular weight alone
 * (`sheet.ts`).
 */
export const webFonts = ({
  font,
  titleFont,
}: {
  font?: string;
  titleFont?: string;
}): WebFont[] => {
  const found = new Map<string, WebFont>();
  for (const [list, heavier] of [
    [font, true],
    [titleFont, false],
  ] as const) {
    const family = familiesOf(list ?? "")
      .map((name) => FAMILIES.get(name.toLowerCase()))
      .find(Boolean);
    if (!family || found.has(family.name)) continue;
    found.set(family.name, {
      name: family.name,
      weights: [400, ...(heavier ? family.weights : [])],
    });
  }
  return [...found.values()];
};

/** Whether a list's first family is one a page can load, or a generic one. */
export const fontLoads = (font: string): boolean => {
  const [first] = familiesOf(font);
  return (
    FAMILIES.has(first.toLowerCase()) ||
    /^(ui-)?(serif|sans-serif|monospace|system-ui|cursive|fantasy|rounded)$/i.test(
      first,
    )
  );
};

const packageOf = (name: string) => {
  const slug = name.toLowerCase().replace(/ /g, "-");
  return { slug, at: `https://cdn.jsdelivr.net/npm/@fontsource/${slug}@5` };
};

/** Its stylesheets, one a weight, each with every script the family has. */
export const fontSheets = ({ name, weights }: WebFont): string[] =>
  weights.map((weight) => `${packageOf(name).at}/${weight}.css`);

/**
 * Its files for Latin script, which the viewer app reads itself, two a weight: the letters
 * of English, and the rest (ō, ł, ş), since one from another font would show within a word
 * ("Tōkaidō"). A word in another script is in the list's next font whole.
 */
export const fontFiles = ({ name, weights }: WebFont) => {
  const { slug, at } = packageOf(name);
  return weights.flatMap((weight) =>
    ["latin", "latin-ext"].map((letters) => ({
      weight,
      url: `${at}/files/${slug}-${letters}-${weight}-normal.woff2`,
    })),
  );
};
