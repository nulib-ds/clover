/**
 * The homepage playground's templates and resources, described as data, so the pickers
 * and the share link read from one source.
 */

export type TemplateKey = "default" | "document" | "gallery";

export interface PlaygroundResource {
  key: string;
  /** What it is, in a word: the parts' chips name it (`PartsLive.tsx`). */
  name: string;
  /**
   * Its own label, copied from the resource so the picker needs no fetch: the picker
   * names it by this, never by `name`.
   */
  title: string;
  /**
   * A few words under its label in the picker, of IIIF and never of the material (Mat,
   * 2026-11-08): its type, then the features it has, in lowercase but for the first word and
   * proper names (Arabic, Presentation 4, `navPlace` as written), "Manifest with paged
   * canvases, annotations, structures and ranges, and content search". Only what the
   * resource has.
   */
  description: string;
  /** Its address, a content state, or a path under the docs' published `/mocks/`. */
  resource: string;
  mock?: boolean;
  thumbnail: string;
  /** Has places or a georeference, so the docs' MapLibre worker must be set first. */
  map?: boolean;
}

const works = "https://api.dc.library.northwestern.edu/api/v2/works";
const nul = (id: string) => `${works}/${id}?as=iiif`;

/**
 * A IIIF Content State as a link carries it: the JSON, URI-encoded, then base64url,
 * unpadded (as Clover's `encodeContentState`, written out here so the homepage need not
 * load Clover to name a resource).
 */
const contentState = (target: Record<string, unknown>) =>
  btoa(
    encodeURIComponent(
      JSON.stringify({
        "@context": "http://iiif.io/api/presentation/3/context.json",
        type: "Annotation",
        motivation: ["contentState"],
        target,
      }),
    ),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const MASKS =
  "https://api.dc.library.northwestern.edu/api/v2/collections/c373ecd2-2c45-45f2-9f9e-52dc244870bd?as=iiif";

/**
 * One of each kind of thing a page might show, in the select's order (Mat, 2026-10-26):
 * Hokusai's prints first, the templates' default (Mat, 2026-12-21: "make thirty six
 * views the first and default item example"; second from 2026-11-21, after the catalog,
 * which was the default), then the catalog of pages, the footage, the Collection of
 * masks, the model in 3D, etu.wiki's calligraphy in four languages (Mat, 2026-11-08), the
 * recording, a manuscript, then a postcard, a photo, the film after it, a map and an
 * animation. Every template opens each.
 */
export const resources: PlaygroundResource[] = [
  // Katsushika Hokusai's Thirty-six Views of Mount Fuji, as Northwestern's Understory
  // publishes it: a Collection of the series' 46 prints, from the Minneapolis Institute of
  // Art, each a Manifest labeled in English and Japanese (Mat, 2026-11-21: "as the second
  // fixture"), the first and every template's default since 2026-12-21 (Mat: "make thirty
  // six views the first and default item example"), opening on its first print, The Great
  // Wave off Kanagawa. Its server sends CORS headers.
  {
    key: "prints",
    name: "Prints",
    title: "Thirty-six Views of Mount Fuji",
    description: "Collection of manifests with labels in English and Japanese",
    resource:
      "https://iiif-understory.dc.library.northwestern.edu/published/presentation/collection/thirty-six-views-of-mount-fuji/collection.json",
    // The Collection's own thumbnail, as it gives it.
    thumbnail:
      "https://images-understory.dc.library.northwestern.edu/iiif/3/image/12e964fd-532c-4c17-8f09-da8ec9d3bbe1/thumbnail/full/400,/0/default.jpg",
  },
  // The White Sewing Machine Company's 1896 bicycle catalog, from Northwestern's
  // Transportation Library: a cover and its pages, some in color, 31 Canvases in spreads.
  // A mock, its double-page plate (Page 15) `facing-pages`, so it stands alone and the
  // openings after it pair as the book's do.
  {
    key: "catalog",
    name: "Catalog",
    title:
      "Portfolio of illustrations showing the White bicycles : then and now",
    description:
      "Manifest with paged canvases, annotations, structures and ranges, and content search",
    resource: "paged/manifest.json",
    mock: true,
    thumbnail: `${works}/386ff30f-1975-4d9c-9905-ec76381d6992/thumbnail`,
  },
  // The National Archives' footage of the Nuremberg judgment, as Commons publishes it
  // (a mock): Rudolf Hess and the other defendants followed through it, frame by frame
  // (`xywh=…&t=…` annotations), with captions from the trial's record and chapters.
  {
    key: "footage",
    name: "Footage",
    title: "Rudolf Hess at Nuremberg Sentencing",
    description:
      "Manifest with video, annotations in space and time, captions, ranges and a transcript",
    resource: "rudolf-hess-nuremberg/manifest.json",
    mock: true,
    thumbnail:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6f/Sentencing_of_Nazi_Leaders_at_Nuremberg.webm/250px-seek%3D14-Sentencing_of_Nazi_Leaders_at_Nuremberg.webm.jpg",
  },
  {
    key: "collection",
    name: "Collection",
    title: "Commedia dell'Arte: The Masks of Antonio Fava",
    description: "Collection of manifests, opened by a content state",
    // The Collection, opened on Zagna "lunga": a content state naming the Manifest, part
    // of the Collection, so the reader arrives on it among the other masks.
    resource: contentState({
      id: nul("71153379-4283-43be-8b0f-4e7e3bfda275"),
      type: "Manifest",
      partOf: [{ id: MASKS, type: "Collection" }],
    }),
    // The mask it opens on, not the Collection's own.
    thumbnail: `${works}/71153379-4283-43be-8b0f-4e7e3bfda275/thumbnail`,
  },
  // Northwestern's Material History Lab's scan of an Esu shrine (a mock): a Presentation 4
  // Scene painting its glTF model, which the Viewer draws in 3D, turned to the Lab's view.
  {
    key: "model",
    name: "Model",
    title: "Esu Shrine",
    description: "Presentation 4 manifest with a scene and a glTF model",
    resource: "esu-shrine/manifest.json",
    mock: true,
    // The Lab's own square of its first photograph of the shrine, as its page shows it.
    thumbnail:
      "https://sites.northwestern.edu/materialhistorylab/files/2025/10/DSC_4700-265x265.jpg",
  },
  // Wang Xizhi's calligraphy (王羲之), as etu.wiki publishes it (nulib-ds/clover#321),
  // every value in Traditional and Simplified Chinese, English and Japanese. Its server
  // sends CORS headers.
  {
    key: "calligraphy",
    name: "Calligraphy",
    title: "Eastern Jin Dynasty Wang Yizhi Reminiscence Post",
    description:
      "Manifest with language maps in Chinese, both scripts, English and Japanese",
    resource:
      "https://gsh.etu.wiki/3/manifest/9f823420-8966-11e8-bdaa-13fa45aa92ea",
    // Its first Canvas's, as the Manifest gives none of its own.
    thumbnail:
      "https://gsh.etu.wiki/3/image/bafybeifv2i562mhfkqek5c6ic5ocj77ih3xubkonvrxgupi3wdtg5ufxl4/full/!300,300/0/default.jpg",
  },
  {
    key: "recording",
    name: "Recording",
    title: "Hindenburg broadcast",
    description:
      "Manifest with audio, an accompanying canvas, captions, annotations and ranges",
    resource: "hindenburg/manifest.json",
    mock: true,
    thumbnail: `${works}/f184ccf3-4ee6-4b64-bb7b-a87bb9d15254/thumbnail`,
  },
  // An Arabic manuscript of about 1800 in the University of Illinois Archives, as
  // Northwestern's Maktaba publishes it: two pages, `paged` (Mat, 2026-10-25, for the
  // homepage's text format). Its server sends CORS headers.
  {
    key: "manuscript",
    name: "Manuscript",
    title:
      "The Rushd al-Ghāfil / Guide for the Heedless (ʿAbd Allāh b. al-Ḥājj Ibrāhīm al-ʿAlawī, d. 1818)",
    description:
      "Manifest with paged canvases and annotations in Arabic and English",
    resource:
      "https://iiif-maktaba.dc.library.northwestern.edu/dc8ff749-adad-42a7-81e0-0eb473ef88a5.json",
    // The Manifest's own thumbnail, as it gives it.
    thumbnail:
      "https://images.digital.library.illinois.edu/iiif/2/19870760-96bc-013c-4aba-02d0d7bfd6e4-d/full/!256,256/0/default.jpg",
  },
  // A 1951 postcard of Deering Library, as Northwestern publishes it, part of its
  // University Archives' postcards (Mat, 2026-10-26: in place of the Curtis print).
  {
    key: "postcard",
    name: "Postcard",
    title: "Deering Library, Northwestern University, Evanston, Ill.",
    description: "Manifest with one image canvas, part of a collection",
    resource: nul("0e66d6d8-5dc5-4686-b056-d18682c79ebf"),
    thumbnail: `${works}/0e66d6d8-5dc5-4686-b056-d18682c79ebf/thumbnail`,
  },
  // A Sullivan slide of a Chicago bus, as Northwestern publishes it, with a navPlace put
  // at the corner it shows (a mock), so the Viewer adds a Map tab with the photo's place.
  {
    key: "photo",
    name: "Photo",
    title: "516; 151, Michigan & Washington, 1948, GM/TDH5502",
    description: "Manifest with a navPlace",
    resource: "navplace/manifest.json",
    mock: true,
    map: true,
    thumbnail: `${works}/24157482-0c2c-4907-8d25-7905adc3cfd9/thumbnail`,
  },
  {
    key: "film",
    name: "Film",
    title: "Northwestern Football scrimmages, 1959",
    description: "Manifest with video and image canvases",
    resource: nul("d8fb6329-f7fb-48bf-8bb7-70a64ded5a15"),
    thumbnail: `${works}/d8fb6329-f7fb-48bf-8bb7-70a64ded5a15/thumbnail`,
  },
  /*
   * Evanston's Sanborn maps of 1920, georeferenced, so the Viewer adds a Map tab that lays
   * every sheet over the town (Mat, 2026-11-12: "replace the georeference example in
   * playground with the sanborn maps"). Its picture, the campus sheet, at the smallest
   * size its level 0 `info.json` lists.
   */
  {
    key: "map",
    name: "Map",
    title: "Sanborn Fire Insurance Maps of Evanston, Illinois, 1920",
    description: "AnnotationPage of georeference annotations on image services",
    resource: "sanborn/annotation-page.json",
    mock: true,
    map: true,
    thumbnail:
      "https://cdn.chronoscope.io/mapsnap/service:gmd:gmd410m:g4104m:g4104em:g018571920:01857_1920-0115/full/176,258/0/default.jpg",
  },
  {
    key: "animation",
    name: "Animation",
    title: "Plate Number 700. Buffalo galloping",
    description: "Manifest with images in time, auto-advance and repeat",
    resource:
      "https://nulib-ds.github.io/muybridge/iiif/plate-number-700-buffalo-galloping.json",
    // The first frame, not the plate's own animated GIF, which is over a megabyte.
    thumbnail:
      "https://api.nga.gov/iiif/53c83e9d-7a7f-46c7-8701-13fd2d26decc/pct:1.5494,2.0782,24.1071,21.7604/!300,300/0/default.jpg",
  },
  // An album of paintings in the Bodleian Libraries, as Digital Bodleian publishes it: a
  // Presentation 2 Manifest, its 84 leaves `paged` (Mat, 2026-11-10: "add it there").
  // Its server sends CORS headers.
  {
    key: "album",
    name: "Album",
    title: "Bodleian Library MS. Ind. Inst. Misc. 22",
    description:
      "Presentation 2 Manifest with paged canvases, a logo and a rendering",
    resource:
      "https://iiif.bodleian.ox.ac.uk/iiif/manifest/e32a277e-91e2-4a6d-8ba6-cc4bad230410.json",
    // The Manifest's own thumbnail, as it gives it.
    thumbnail:
      "https://iiif.bodleian.ox.ac.uk/iiif/image/e58b8c60-005c-4c41-a22f-07d49cb25ede/full/256,/0/default.jpg",
  },
];

export const resourceByKey = (key: string) =>
  resources.find((entry) => entry.key === key);

export interface TemplateSpec {
  key: TemplateKey;
  /** The layout's label, and the component's name in `@nulib/clover/templates`. */
  name: string;
  /** The key of the resource it opens on, until the reader picks one. */
  defaultResource: string;
}

export const templateSpecs: Record<TemplateKey, TemplateSpec> = {
  default: { key: "default", name: "Default", defaultResource: "prints" },
  document: { key: "document", name: "Document", defaultResource: "prints" },
  gallery: { key: "gallery", name: "Gallery", defaultResource: "prints" },
};

export const templateOrder: TemplateKey[] = ["default", "document", "gallery"];

export interface AccentPreset {
  name: string;
  value: string;
  /**
   * The accent's share of its text step on a dark page (`--accent-text-share`,
   * `tokens.css`), where the usual 62% would keep under 4.5:1 there: a very dark accent
   * mixes more white into its text.
   */
  darkText?: string;
}

/**
 * Accent presets for the page-theme knob.
 *
 * The site's own blue first, then university brand colors, because that is who runs
 * IIIF: a reader can pick their own institution and see Clover wearing it. Every value is
 * the institution's published brand color, and each clears 4.5:1 against the white text
 * Clover puts on a solid accent, and, as its text step, on the page in either mode
 * (`darkText`, for Texas A&M's maroon), but for Princeton's orange, McGill red and
 * Carolina blue (below).
 *
 * They are the choices: the page has no field for a color of the reader's own.
 */
export const accentPresets: AccentPreset[] = [
  /* The site's own accent (`--accent-9` in tokens.css), so choosing it clears the override. */
  { name: "Clover blue", value: "" },
  { name: "Northwestern purple", value: "#4E2A84" },
  /*
   * White on it is 3.0:1 (4.2:1 darkened for hover), short of 4.5:1, so the site takes the
   * higher-contrast mode with it (`page-theme.ts`, `accent-contrast.ts`; Mat, 2026-10-29):
   * the accent kept to rings and lines, 3.0:1 on white. Its text step holds: 4.9:1 light,
   * 9.9:1 dark. Ahead of Texas A&M's (Mat, 2026-10-29).
   */
  { name: "Princeton orange", value: "#E77500" },
  /* Its text step at 62% is 3.7:1 on a dark page; at 50%, 5.4:1 (4.5:1 on `--gray-3`). */
  { name: "Texas A&M maroon", value: "#500000", darkText: "50%" },
  { name: "Tulane green", value: "#006747" },
  /*
   * McGill red (Pantone 185), after Tulane's green (Mat, 2026-11-11: "fit tulane back in
   * there, before the mcgill color. retain mcgill as well"). White on it is 4.4:1, just
   * short of 4.5:1, so the site takes the higher-contrast mode with it, as with
   * Princeton's orange: 4.4:1 on white and 4.3:1 on the dark page as rings and lines.
   */
  { name: "McGill red", value: "#ED1B2F" },
  /*
   * UNC's Carolina Blue (PMS 542 C), in place of UCLA's (Mat, 2026-11-11: "change this to
   * UCLA to UNC tarheel blue"). As Princeton's orange, white on it is 3.0:1, so the site
   * takes the higher-contrast mode with it: the accent kept to rings and lines, 3.0:1 on
   * white and 6.3:1 on the dark page. Its text step holds 4.5:1 in either mode
   * (`accent-presets.test.ts`).
   */
  { name: "Carolina blue", value: "#4B9CD3" },
];

/**
 * Hue and saturation of a hex color, for Nextra's frame.
 *
 * Nextra builds its primary color as
 * `hsl(var(--nextra-primary-hue) var(--nextra-primary-saturation) <L>%)`, taking hue
 * and saturation as variables while baking lightness into each utility. Feeding it
 * H and S therefore shifts the whole primary family while leaving Nextra's own
 * light/dark contrast decisions alone — which is why the accent has to be decomposed
 * rather than handed over as a hex.
 */
export const hexToHueSaturation = (hex: string) => {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;

  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;

  if (delta === 0) return { hue: 0, saturation: 0 };

  const saturation = delta / (1 - Math.abs(2 * lightness - 1));

  let hue: number;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;

  hue = Math.round(hue * 60);
  if (hue < 0) hue += 360;

  return { hue, saturation: Math.round(saturation * 100) };
};
