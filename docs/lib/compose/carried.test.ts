import { describe, expect, it } from "vitest";

import { decodeContentState } from "../../../packages/clover/src/core/content-state-reader";
import { LINK_MOST, linkCarrying, linkTo, openIn } from "./carried";

const PRINT = "https://iiif.example.museum/print/manifest.json";
const BOOK = "https://iiif.example.museum/book/manifest.json";

/** An annotation as the server writes one in a conversation, on a region of a Canvas. */
const annotation = (
  number: number,
  value: string,
  { manifest, more }: { manifest?: string; more?: object } = {},
) => ({
  id: `urn:clover-mcp:conversation:${number}`,
  type: "Annotation",
  motivation: "commenting",
  body: { type: "TextualBody", value, format: "text/plain", ...more },
  target: {
    type: "SpecificResource",
    source: {
      id: `${(manifest ?? PRINT).replace("manifest.json", "")}canvas/${number}`,
      type: "Canvas",
      ...(manifest && { partOf: [{ id: manifest, type: "Manifest" }] }),
    },
    selector: { type: "FragmentSelector", value: `xywh=${number},2,30,40` },
  },
});

const pageOf = (items: object[], label: object = { en: ["What to see"] }) => ({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: "urn:clover-mcp:conversation",
  type: "AnnotationPage",
  label,
  items,
});

/** What a link carries, as Clover reads it where the link opens. */
const carriedBy = (link: string): any =>
  decodeContentState(new URL(link).searchParams.get("iiif-content")!);

describe("linkCarrying", () => {
  it("carries a few annotations whole, and names their one Manifest once", () => {
    const link = linkCarrying(
      pageOf([
        annotation(1, "The crest of the wave.", { manifest: PRINT }),
        annotation(2, "Mount Fuji, far off.", { manifest: PRINT }),
      ]),
    )!;
    expect(link).toMatch(
      /^https:\/\/clover\.iiif\.library\.northwestern\.edu\/\?iiif-content=[\w-]+$/,
    );
    const page = carriedBy(link);
    expect(page.type).toBe("AnnotationPage");
    expect(page.label).toEqual({ en: ["What to see"] });
    // The first as a Canvas with its region in its `id`, IIIF's own shortest.
    expect(page.items[0].target).toEqual({
      id: "https://iiif.example.museum/print/canvas/1#xywh=1,2,30,40",
      type: "Canvas",
      partOf: [{ id: PRINT, type: "Manifest" }],
    });
    expect(page.items[1].target).toBe(
      "https://iiif.example.museum/print/canvas/2#xywh=2,2,30,40",
    );
    expect(page.items.map(({ body }: { body: object }) => body)).toEqual([
      { type: "TextualBody", value: "The crest of the wave." },
      { type: "TextualBody", value: "Mount Fuji, far off." },
    ]);
  });

  it("names each annotation's Manifest where they are on several", () => {
    const page = carriedBy(
      linkCarrying(
        pageOf([
          annotation(1, "In the print.", { manifest: PRINT }),
          annotation(2, "In the book.", { manifest: BOOK }),
        ]),
      )!,
    );
    expect(
      page.items.map(
        ({ target }: { target: { partOf: { id: string }[] } }) =>
          target.partOf[0].id,
      ),
    ).toEqual([PRINT, BOOK]);
  });

  it("carries an annotation on two places, each still in its own Manifest", () => {
    const [here, there, other] = [
      annotation(1, "", { manifest: PRINT }),
      annotation(2, "", { manifest: PRINT }),
      annotation(3, "", { manifest: BOOK }),
    ].map(({ target }) => target);
    const carried = (...targets: object[]) =>
      carriedBy(
        linkCarrying(
          pageOf([{ ...annotation(1, "The same hand."), target: targets }]),
        )!,
      ).items[0].target;
    // One Manifest is named once, by the first of the two.
    expect(carried(here, there)).toEqual([
      {
        id: "https://iiif.example.museum/print/canvas/1#xywh=1,2,30,40",
        type: "Canvas",
        partOf: [{ id: PRINT, type: "Manifest" }],
      },
      "https://iiif.example.museum/print/canvas/2#xywh=2,2,30,40",
    ]);
    expect(
      carried(here, other).map(
        ({ partOf }: { partOf: { id: string }[] }) => partOf[0].id,
      ),
    ).toEqual([PRINT, BOOK]);
  });

  it("carries a georeference, which opens the image it is on with no Manifest named", () => {
    const georeference = {
      ...annotation(1, ""),
      motivation: "georeferencing",
      body: { type: "FeatureCollection", features: [] },
      target: {
        type: "SpecificResource",
        source: {
          id: "https://iiif.example.museum/image/map",
          type: "ImageService3",
          height: 100,
          width: 100,
        },
      },
    };
    expect(
      carriedBy(linkCarrying(pageOf([georeference]))!).items[0],
    ).toMatchObject({
      motivation: "georeferencing",
      target: georeference.target,
    });
  });

  it("follows a reply to the annotation it is to, and keeps a shape no fragment says", () => {
    const shaped = annotation(3, "The mountain's slope.", { manifest: PRINT });
    const selector = {
      type: "SvgSelector",
      value: '<svg><path d="M1 2L3 4z"/></svg>',
    };
    const page = carriedBy(
      linkCarrying(
        pageOf([
          annotation(1, "Is this a boat?", { manifest: PRINT }),
          {
            ...annotation(2, "It is: one of three."),
            motivation: "replying",
            target: "urn:clover-mcp:conversation:1",
          },
          { ...shaped, target: { ...shaped.target, selector } },
        ]),
      )!,
    );
    expect(page.items.map(({ id }: { id: string }) => id)).toEqual([
      "#1",
      "#2",
      "#3",
    ]);
    expect(page.items[0].target.partOf[0].id).toBe(PRINT);
    expect(page.items[1].target).toBe("#1");
    expect(page.items[2].target).toEqual({
      type: "SpecificResource",
      source: "https://iiif.example.museum/print/canvas/3",
      selector,
    });
  });

  // Browsers, and what a link is pasted into, hold about 2,000 (Mat, 2026-12-31).
  it("is no link past 2,000 characters, however close", () => {
    expect(LINK_MOST).toBe(2000);
    const long = (words: number) =>
      linkCarrying(
        pageOf([annotation(1, "a ".repeat(words), { manifest: PRINT })]),
      );
    const most = Array.from({ length: 800 }, (_, words) => long(words)).filter(
      Boolean,
    );
    expect(most.length).toBeGreaterThan(100);
    expect(most.length).toBeLessThan(800);
    for (const link of most) expect(link!.length).toBeLessThanOrEqual(2000);
    expect(most.at(-1)!.length).toBeGreaterThan(1990);
  });

  it("carries any language's words, a percent sign, and markup shown as it is written", () => {
    const words = "神奈川沖浪裏: 80% água";
    const markup = "The word <em>wave</em> & its spelling";
    const page = carriedBy(
      linkCarrying(
        pageOf(
          [
            annotation(1, words, {
              manifest: PRINT,
              more: { language: "ja" },
            }),
            annotation(2, markup, { manifest: PRINT }),
          ],
          { ja: ["冨嶽三十六景"] },
        ),
      )!,
    );
    expect(page.label).toEqual({ ja: ["冨嶽三十六景"] });
    expect(page.items[0].body).toEqual({
      type: "TextualBody",
      value: words,
      language: "ja",
    });
    // Plain text that could be read as markup still says that it is plain.
    expect(page.items[1].body).toEqual({
      type: "TextualBody",
      value: markup,
      format: "text/plain",
    });
  });

  it("is no link where nothing would open from it", () => {
    // None says which Manifest it is in.
    expect(linkCarrying(pageOf([annotation(1, "Where?")]))).toBeUndefined();
    expect(linkCarrying(pageOf([]))).toBeUndefined();
    expect(
      linkCarrying({ id: PRINT, type: "Manifest", items: [{}] }),
    ).toBeUndefined();
  });
});

describe("openIn", () => {
  it("opens an address in Clover on its own site, as short as the address is", () => {
    const address = "https://nulib.github.io/van-gogh/annotations.json";
    expect(openIn(address)).toBe(
      `https://clover.iiif.library.northwestern.edu/?iiif-content=${encodeURIComponent(address)}`,
    );
    expect(openIn(address).length).toBeLessThan(200);
  });
});

describe("linkTo", () => {
  const CANVAS = PRINT.replace("manifest.json", "canvas/1");
  const state = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${CANVAS}#state`,
    type: "Annotation",
    motivation: ["contentState"],
    target: {
      type: "SpecificResource",
      source: {
        id: CANVAS,
        type: "Canvas",
        partOf: [{ id: PRINT, type: "Manifest" }],
      },
      selector: { type: "FragmentSelector", value: "xywh=10,20,30,40" },
    },
  };

  it("opens a published work by its address, and where in it a content state says", () => {
    expect(linkTo(PRINT)).toBe(openIn(PRINT));
    expect(linkTo(` ${PRINT}\n`)).toBe(openIn(PRINT));
    const link = linkTo(JSON.stringify(state))!;
    expect(link).toMatch(/\?iiif-content=[\w-]+$/);
    expect(carriedBy(link)).toEqual(state);
    // One encoded already, as Clover writes it, is carried as it is.
    const encoded = new URL(link).searchParams.get("iiif-content")!;
    expect(carriedBy(linkTo(encoded)!)).toEqual(state);
  });

  it("gives none for a work given whole, for none, or past what a browser keeps", () => {
    expect(linkTo(undefined)).toBeUndefined();
    expect(linkTo("")).toBeUndefined();
    expect(linkTo("not an address")).toBeUndefined();
    expect(
      linkTo(JSON.stringify({ id: PRINT, type: "Manifest", items: [] })),
    ).toBeUndefined();
    expect(linkTo(`${PRINT}?${"q".repeat(LINK_MOST)}`)).toBeUndefined();
  });
});
