import { describe, expect, it } from "vitest";

import {
  type AnnotationsInput,
  loadAnnotationSets,
} from "../../../packages/clover/src/core/annotation-collection";
import {
  annotationRead,
  annotationsRead,
  isAnnotations,
} from "docs/lib/compose/annotations";

const CANVAS = "https://iiif.harbor-museum.org/boats/canvas/1";
const FILE = "https://nulib.github.io/boats/annotations.json";

const annotation = (id?: string, more: object = {}) => ({
  ...(id && { id }),
  type: "Annotation",
  motivation: "commenting",
  body: { type: "TextualBody", value: "A sail, furled." },
  target: `${CANVAS}#xywh=10,20,300,400`,
  ...more,
});
const page = (...items: object[]) => pageAt(FILE, ...items);
const pageAt = (id: string, ...items: object[]) => ({
  id,
  type: "AnnotationPage",
  items,
});
const SECOND = {
  "@id": "https://iiif.harbor-museum.org/boats/list/1",
  "@type": "sc:AnnotationList",
  resources: [
    {
      "@id": "https://iiif.harbor-museum.org/boats/list/1/a",
      "@type": "oa:Annotation",
      motivation: "oa:commenting",
      resource: { "@type": "cnt:ContentAsText", chars: "A sail, furled." },
      on: `${CANVAS}#xywh=10,20,300,400`,
    },
  ],
};

const read = (given: unknown) => {
  const answer = annotationsRead(given);
  if ("error" in answer) throw new Error(answer.error);
  return answer.value as any;
};
const wrong = (given: unknown) => {
  const answer = annotationsRead(given);
  return "error" in answer ? answer.error : undefined;
};
/** How many annotations Clover lists of what it is given, with nothing to fetch. */
const listed = async (given: unknown) =>
  (await loadAnnotationSets(given as AnnotationsInput)).flatMap(
    ({ entries }) => entries,
  ).length;

describe("annotationsRead", () => {
  it("gives what Clover reads already as it was given", () => {
    for (const given of [
      FILE,
      "/annotations/james-turner.json",
      page(annotation(`${FILE}#1`)),
      [page(annotation(`${FILE}#1`)), FILE],
      { id: FILE, type: "AnnotationPage", label: { en: ["Sails"] } },
      { id: FILE, type: "AnnotationCollection", first: FILE },
      page(),
      [],
    ])
      expect(read(given)).toEqual(given);
  });

  /*
   * Each of these was answered as if it held, and Clover showed none of it: what is missing
   * says no more than what a thing is, and is put in.
   */
  it("puts in what Clover needs to list them, and only that", async () => {
    const untyped = { id: FILE, items: [annotation(`${FILE}#1`)] };
    for (const [given, count] of [
      [JSON.stringify(page(annotation("a"))), 1],
      [[JSON.stringify(page(annotation("a"))), SECOND], 2],
      [JSON.stringify([page(annotation("a"))]), 1],
      [untyped, 1],
      [{ ...untyped, type: "annotationpage" }, 1],
      [page(annotation(undefined), annotation(undefined)), 2],
      [page(annotation("a", { type: undefined })), 1],
      [{ type: "AnnotationCollection", first: page(annotation()) }, 1],
      [SECOND, 1],
    ] as const)
      expect([given, await listed(read(given))]).toEqual([given, count]);
    expect(read(untyped)).toEqual({ ...untyped, type: "AnnotationPage" });
    expect(read(page(annotation("a", { type: undefined }))).items[0].type).toBe(
      "Annotation",
    );
    expect(read(SECOND)).toEqual({
      "@context": "http://iiif.io/api/presentation/2/context.json",
      ...SECOND,
    });
    // One with a context of its own keeps it.
    const own = { "@context": "https://iiif.io/p2", ...SECOND };
    expect(read(own)).toEqual(own);
  });

  /*
   * A model that had just given a preview its `text` wrote one so in a page, on a `target`,
   * or a `body` that was only text: each had its number, its address and a link said to
   * open it, and Clover listed nothing (2027-01-01).
   */
  it("puts an annotation's words in a body, where Clover reads them", async () => {
    const words = { type: "TextualBody", value: "Three boats" };
    const plain = { ...words, format: "text/plain" };
    const english = { ...plain, language: "en" };
    const bare = annotation("a", { body: undefined });
    const image = "https://iiif.harbor-museum.org/boats/detail.jpg";
    for (const [given, body] of [
      [{ ...bare, text: "Three boats" }, plain],
      [
        { ...bare, text: "Trois barques", language: "fr" },
        { ...plain, value: "Trois barques", language: "fr" },
      ],
      // An address is words too, where it is given as an annotation's text.
      [
        { ...bare, text: FILE },
        { ...plain, value: FILE },
      ],
      [{ ...bare, body: "Three boats" }, plain],
      [{ ...bare, body: ["Three boats", words] }, [plain, words]],
      // Whatever else is where they go, and however they are said (2027-01-01).
      [{ ...bare, text: "Three boats", body: {} }, plain],
      [{ ...bare, text: "Three boats", body: null }, plain],
      [{ ...bare, text: "Three boats", body: "" }, plain],
      [{ ...bare, value: "Three boats" }, plain],
      [{ ...bare, body: { type: "TextualBody", text: "Three boats" } }, words],
      [{ ...bare, body: { chars: "Three boats" } }, words],
      [
        { ...bare, body: "Trois barques", language: "fr" },
        { ...plain, value: "Trois barques", language: "fr" },
      ],
      [
        { ...bare, body: `${FILE} has three boats` },
        { ...plain, value: `${FILE} has three boats` },
      ],
      [
        { ...bare, text: { en: ["Three boats", "and a wave"] } },
        { ...plain, value: "Three boats\nand a wave", language: "en" },
      ],
      [{ ...bare, body: { none: ["Three boats"] } }, plain],
      [{ ...bare, label: { en: ["Three boats"] } }, english],
      // By language, each a text, as JSON has it as often; and in a body that is one.
      [{ ...bare, text: { en: "Three boats" } }, english],
      [{ ...bare, body: { none: "Three boats" } }, plain],
      [
        {
          ...bare,
          body: { type: "TextualBody", value: { en: ["Three boats"] } },
        },
        { ...words, language: "en" },
      ],
      [{ ...bare, body: { value: ["Three boats"] } }, words],
      // In one language of two, and in Indonesian, whose tag is `id` (2027-01-01).
      [{ ...bare, text: { en: ["Three boats"], ja: [] } }, english],
      ...["Tiga perahu", "Perahu", "Catatan: tiga perahu"].map(
        (value) =>
          [
            { ...bare, text: { id: value } },
            { ...plain, value, language: "id" },
          ] as const,
      ),
      [
        { ...bare, body: { id: "Tiga perahu" } },
        { ...plain, value: "Tiga perahu", language: "id" },
      ],
      // A word of a person's own before a colon is no scheme (2027-01-01).
      ...["artist:Hokusai", "Signature:北斎改為一筆", "Boats:3"].map(
        (value) =>
          [
            { ...bare, body: value },
            { ...plain, value },
          ] as const,
      ),
    ] as const) {
      expect([given, await listed(read(page(given)))]).toEqual([given, 1]);
      const [one] = read(page(given)).items;
      const { label } = given as { label?: unknown };
      expect(one).toEqual({ ...bare, ...(label ? { label } : {}), body });
      expect(read(page(one)).items[0]).toBe(one);
    }
    // Each of several, and those beside a body that says something else.
    const tag = { ...words, purpose: "tagging", value: "Boat" };
    for (const [given, body] of [
      [
        { ...bare, text: ["Three boats", "A wave"] },
        [plain, { ...plain, value: "A wave" }],
      ],
      [{ ...bare, text: "Three boats", body: tag }, [plain, tag]],
      [
        { ...bare, body: { en: ["Three boats"], fr: ["Trois barques"] } },
        {
          type: "Choice",
          items: [
            english,
            { ...plain, value: "Trois barques", language: "fr" },
          ],
        },
      ],
      // Each of a Choice as a body by itself is: none of these was listed (2027-01-01).
      ...[
        [
          { type: "TextualBody", text: "Three boats", language: "en" },
          { type: "TextualBody", text: "Tiga perahu", language: "id" },
        ],
        [{ en: "Three boats" }, { id: "Tiga perahu" }],
      ].map((items, at) => [
        { ...bare, body: { type: "Choice", items } },
        {
          type: "Choice",
          items: [
            { ...(at ? plain : words), language: "en" },
            { ...(at ? plain : words), value: "Tiga perahu", language: "id" },
          ],
        },
      ]),
      // Two words of a person's own, both: the longer was in no file (2027-01-01).
      [
        { ...bare, value: "Hull", text: "Three boats" },
        [{ ...plain, value: "Hull" }, plain],
      ],
      [{ ...bare, value: "Three boats", text: "Three boats" }, plain],
      // In two languages beside a picture, which says neither.
      ...[
        { en: ["Three boats"], id: ["Tiga perahu"] },
        { en: "Three boats", id: "Tiga perahu" },
        { en: "Three boats", id: "Tiga perahu", fr: "" },
      ].map((text) => [
        { ...bare, text, body: { id: image, type: "Image" } },
        [
          {
            type: "Choice",
            items: [
              english,
              { ...plain, value: "Tiga perahu", language: "id" },
            ],
          },
          { id: image, type: "Image" },
        ],
      ]),
    ] as [Record<string, unknown>, unknown][]) {
      const [one] = read(page(given)).items;
      expect([given, one]).toEqual([given, { ...bare, body }]);
      expect([given, await listed(read(page(given)))]).toEqual([given, 1]);
    }
    // What has a body keeps all it says, and one with no words is left with none.
    for (const given of [
      { ...bare, body: words, text: words.value },
      { ...bare, body: words, label: { en: ["The boats"] } },
      { ...bare, bodyValue: "Three boats" },
      { ...bare, body: image },
      { ...bare, body: [image] },
      // An address of any kind, as the Web Annotation model has one (2027-01-01).
      { ...bare, body: "ark:/12148/btv1b8490076p" },
      { ...bare, body: ["doi:10.1000/182", "urn:uuid:7"] },
      { ...bare, body: "info:lccn/2009630200" },
      { ...bare, body: { type: "Choice", items: [words, { id: image }] } },
      // A resource that is only named, and no words in Indonesian.
      { ...bare, body: { id: image } },
      { ...bare, body: { id: "urn:uuid:7" } },
      { ...bare, body: { id: "detail" } },
      { ...bare, body: { id: image, en: "Three boats" } },
      { ...bare, text: "  " },
      bare,
    ])
      expect(read(page(given)).items[0]).toBe(given);
  });

  it("reads thousands of words of one annotation as soon as they are given", () => {
    const each = Array.from({ length: 10_000 }, (_, at) => `Word ${at}`);
    const before = performance.now();
    const [one] = read(
      page(
        annotation("a", {
          text: each,
          body: each.map((word) => `Body ${word}`),
        }),
      ),
    ).items;
    expect(one.body).toHaveLength(20_000);
    expect(performance.now() - before).toBeLessThan(1_000);
  });

  it("reads an annotation's type whatever its case, as it does its page's", () => {
    const [one] = read(page(annotation("a", { type: "annotation" }))).items;
    expect(one.type).toBe("Annotation");
  });

  /*
   * A page put right was given beside the one it was to replace, both at one address, and
   * each of its annotations went online twice (2027-01-01).
   */
  it("refuses two pages with one address that are not the same", () => {
    const put = page(annotation("a", { body: { type: "TextualBody" } }));
    for (const given of [
      [page(annotation("a")), put],
      [page(annotation("a")), FILE, JSON.stringify(put)],
      [SECOND, { ...SECOND, label: "Sails" }],
    ])
      expect(wrong(given)).toMatch(
        /^has the page at https:\S+ twice, and the two are not the same\. Give that page once, as it is to be\.$/,
      );
    // The same page twice is once; its address, no copy; and two that conversations made, two.
    const made = (words: string) =>
      pageAt("urn:clover-mcp:conversation", annotation("a", { label: words }));
    for (const given of [
      [page(annotation("a")), page(annotation("a"))],
      [page(annotation("a")), FILE, { id: FILE, type: "AnnotationPage" }],
      [made("A"), made("B")],
    ])
      expect(read(given)).toEqual(given);
  });

  /*
   * Told to give the annotations it had left out, an assistant added them to those an export
   * had numbered since: two had one number, and the one cited by it lost it (2027-01-01).
   */
  it("refuses one page's number given to two of its annotations", () => {
    const third = `${FILE}#3`;
    const list = {
      ...SECOND,
      resources: [1, 2].map(() => ({ ...SECOND.resources[0], "@id": third })),
    };
    for (const given of [
      page(annotation(third), annotation(`${FILE}#4`), annotation(third)),
      [FILE, pageAt("urn:x", annotation(third), annotation(third))],
      list,
    ])
      expect(wrong(given)).toBe(
        `has two annotations with the \`id\` ${third}. The one that is online keeps it: leave it out of the other, and that one gets a number of its own.`,
      );
    // In two sets, each has a number of its own; and a library's own ids are left to it.
    const theirs = "https://iiif.harbor-museum.org/boats/annotation/3";
    for (const given of [
      [page(annotation(third)), pageAt("urn:x", annotation(third))],
      page(annotation(theirs), annotation(theirs)),
    ])
      expect(read(given)).toEqual(given);
  });

  it("gives each with no id one that no other of them has", () => {
    const made = (count: number) => `urn:clover-mcp:annotation:${count}`;
    const given = [
      page(annotation(), annotation(made(2))),
      pageAt(`${FILE}?2`, annotation()),
    ];
    const ids = read(given).flatMap(({ items }: any) =>
      items.map(({ id }: any) => id),
    );
    expect(ids).toEqual([made(1), made(2), made(3)]);
    // Read again, they are as they were: a layout goes back and forth.
    expect(read(read(given))).toEqual(read(given));
  });

  it("gives the address of one that is only named, where Clover reads only a page so", () => {
    expect(read({ id: FILE, type: "AnnotationCollection" })).toBe(FILE);
    expect(read({ "@id": FILE, "@type": "sc:AnnotationList" })).toBe(FILE);
  });

  it("refuses what is no page of annotations, and says what is", () => {
    for (const given of [
      undefined,
      null,
      7,
      "",
      "  ",
      "{ not JSON",
      "[ nor this",
      {},
      { text: "A sail" },
      [{ text: "A sail", xywh: "1,2,3,4" }],
      annotation("a"),
      // None of these is shown: lists in a list, a Layer, and a Collection of no page.
      [[page(annotation("a"))]],
      { "@type": "sc:Layer", otherContent: [FILE] },
      { type: "AnnotationCollection", items: [page(annotation("a"))] },
      { id: FILE, type: "AnnotationCollection", items: [annotation("a")] },
      { type: "AnnotationCollection", first: FILE, items: [annotation("a")] },
      { type: "AnnotationCollection" },
      { "@type": "sc:AnnotationList" },
    ])
      expect([given, wrong(given)]).toEqual([
        given,
        expect.stringMatching(
          /^is the address of an AnnotationPage .* clover_preview_layout makes one/,
        ),
      ]);
  });

  /*
   * 4.18.3 took a Layer, Presentation 2's collection of lists, as a page's annotations, and
   * the page showed none of them: here, Clover reads a page or an AnnotationCollection.
   */
  it("refuses a Layer, whose lists Clover reads one by one and never from it", async () => {
    const list = {
      "@context": "http://iiif.io/api/presentation/2/context.json",
      ...SECOND,
    };
    const layer = {
      "@context": list["@context"],
      "@id": "https://iiif.harbor-museum.org/boats/layer/1",
      "@type": "sc:Layer",
      label: "Sails",
    };
    for (const given of [
      { ...layer, otherContent: [list] },
      { ...layer, first: list },
    ]) {
      expect(await listed(given)).toBe(0);
      expect(wrong(given)).toMatch(/^is the address of an AnnotationPage /);
    }
    expect(await listed(read([list]))).toBe(1);
  });

  /*
   * A page of annotations in a preview's few words was published, and there was nothing in
   * it: no word said so (2027-01-01).
   */
  it("refuses a page of them in a preview's own words, and shows IIIF's", () => {
    const few = { text: "A sail", canvas: 1, region: [1, 2, 3, 4] };
    for (const given of [
      page(few),
      page(annotation("a"), few),
      [FILE, page(few)],
      { type: "AnnotationPage", items: few },
      page("https://iiif.harbor-museum.org/boats/annotation/1" as any),
      { type: "AnnotationCollection", first: page(few) },
      { ...SECOND, resources: [{ "@type": "oa:Annotation", chars: "A sail" }] },
    ])
      expect([given, wrong(given)]).toEqual([
        given,
        expect.stringMatching(
          /^has a page where not every item says what it is on\. .*"target": .* clover_preview_layout makes one/,
        ),
      ]);
  });

  it("takes no longer for many, or for one made to be slow", () => {
    const many = Array.from({ length: 20_000 }, () => annotation());
    const before = performance.now();
    expect(read(page(...many)).items.at(-1).id).toBe(
      "urn:clover-mcp:annotation:20000",
    );
    expect(wrong(`[${"[".repeat(50_000)}`)).toBeDefined();
    expect(wrong(`${" ".repeat(200_000)}{`)).toBeDefined();
    expect(performance.now() - before).toBeLessThan(2_000);
  });
});

describe("isAnnotations", () => {
  it("knows a page by its type, however that is written, or else by what is in it", () => {
    for (const given of [
      page(),
      { ...page(), type: "annotationpage" },
      { type: "AnnotationCollection", first: FILE },
      SECOND,
      { items: [annotation("a"), annotation("b", { type: undefined })] },
    ])
      expect([given, isAnnotations(given)]).toEqual([given, true]);
    for (const given of [
      undefined,
      {},
      annotation("a"),
      { items: [] },
      // A Manifest's Canvases, its type left out, are on nothing.
      { items: [{ id: CANVAS, type: "Canvas", items: [page()] }] },
      { type: "Manifest", items: [annotation("a")] },
    ])
      expect([given, isAnnotations(given)]).toEqual([given, false]);
  });
});

describe("annotationRead", () => {
  it("reads one by itself, and never a content state, which only says where to look", () => {
    const one = annotation("a");
    expect(annotationRead(one)).toEqual(one);
    expect(
      annotationRead({ type: "annotation", text: "A sail", target: CANVAS }),
    ).toEqual({
      type: "Annotation",
      body: { type: "TextualBody", value: "A sail", format: "text/plain" },
      target: CANVAS,
    });
    for (const given of [
      undefined,
      page(one),
      { ...one, motivation: ["contentState"] },
      { type: "Annotation", target: CANVAS },
    ])
      expect(annotationRead(given)).toBeUndefined();
  });
});
