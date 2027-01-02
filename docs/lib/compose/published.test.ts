import { describe, expect, it } from "vitest";

import { selectAnnotationSets } from "../../../packages/clover/src/core/annotation-sets";
import { createClover } from "../../../packages/clover/src/core/clover";
import { selectSequence } from "../../../packages/clover/src/core/selectors";
import { exportLayout } from "./export";
import type { Layout } from "./layout";
import { type Place, placeOf } from "./online";
import {
  filesThere,
  isTheirs,
  leftBefore,
  maybeTheirs,
  published,
  workUnnamed,
} from "./published";

const CONTEXT = "http://iiif.io/api/presentation/3/context.json";
/** A library's own record, by addresses that are its own to give. */
const WORK =
  "https://api.dc.library.northwestern.edu/api/v2/works/3510cac2-1439-49f0-b30a-09ae19a0643d?as=iiif";
const CANVAS = `${WORK}/canvas/access/0`;

const placeAt = (given: string): Place => {
  const placed = placeOf(given);
  if (!placed.ok) throw new Error(placed.says);
  return placed.place;
};
const PLACE = placeAt("nulib/corozal");
const FILE = `${PLACE.folder}annotations.json`;

const canvas = (id: string, manifest = WORK) => ({
  id,
  type: "Canvas",
  partOf: [{ id: manifest, type: "Manifest" }],
});

const annotation = (id: string, value: string, target: unknown = CANVAS) => ({
  id,
  type: "Annotation",
  motivation: "commenting",
  body: { type: "TextualBody", value, format: "text/plain" },
  target,
});

const pageOf = (id: string, ...items: object[]) => ({
  "@context": CONTEXT,
  id,
  type: "AnnotationPage",
  label: { en: ["What to look for"] },
  items,
});

/** As Clover's own server writes one in a conversation (`mcp/src/places.ts`). */
const MADE = "urn:clover-mcp:conversation";
const conversation = (...said: string[]) =>
  pageOf(
    MADE,
    ...said.map((value, at) =>
      annotation(`${MADE}:${at + 1}`, value, `${CANVAS}#xywh=${at},0,100,100`),
    ),
  );

const beside = (...pages: object[]): Layout =>
  ({
    resource: WORK,
    root: { annotations: pages.length > 1 ? pages : pages[0] },
    parts: [{ part: "Label" }, { part: "Body" }, { part: "Annotations" }],
  }) as Layout;

const showing = (whole: object, more: object = {}): Layout =>
  ({
    resource: JSON.stringify(whole),
    parts: [{ part: "Label" }, { part: "Body" }, { part: "Annotations" }],
    ...more,
  }) as Layout;

/** A list as Presentation 2 has one, on a region and on a whole Canvas. */
const LIST = {
  "@context": "http://iiif.io/api/presentation/2/context.json",
  "@id": "https://example.org/list/1",
  "@type": "sc:AnnotationList",
  resources: [`${CANVAS}#xywh=1,2,3,4`, CANVAS].map((on, at) => ({
    "@id": `https://example.org/list/1/${at}`,
    "@type": "oa:Annotation",
    motivation: "oa:commenting",
    resource: { "@type": "dctypes:Text", chars: "The sign" },
    on,
  })),
};

/* IIIF, read as it is written. */
const itemsOf = (json: Record<string, any>): any[] => json.items;

describe("published", () => {
  /** A Manifest made in a conversation of a library's picture and a person's own. */
  const book = {
    "@context": CONTEXT,
    id: "https://example.org/walk/manifest.json",
    type: "Manifest",
    label: {
      en: ["A walk in Corozal, from https://example.org/walk/canvas/1"],
    },
    partOf: [{ id: "https://example.org/walks", type: "Collection" }],
    start: { id: "https://example.org/walk/canvas/1", type: "Canvas" },
    items: [
      {
        id: "https://example.org/walk/canvas/1",
        type: "Canvas",
        height: 1000,
        width: 1000,
        items: [
          pageOf("https://example.org/walk/canvas/1/page", {
            id: "https://example.org/walk/canvas/1/painting",
            type: "Annotation",
            motivation: "painting",
            body: {
              id: "https://iiif.dc.library.northwestern.edu/iiif/3/street/full/max/0/default.jpg",
              type: "Image",
              format: "image/jpeg",
            },
            target: "https://example.org/walk/canvas/1",
          }),
        ],
        annotations: [
          pageOf(
            "https://example.org/walk/canvas/1/details",
            annotation(
              "https://example.org/walk/canvas/1/details/1",
              "The sign",
              "https://example.org/walk/canvas/1#xywh=1,2,3,4",
            ),
          ),
        ],
      },
      { id: CANVAS, type: "Canvas", height: 1000, width: 1000, items: [] },
    ],
    structures: [
      {
        id: "https://example.org/walk/range/1",
        type: "Range",
        label: { en: ["The street"] },
        items: [{ id: "https://example.org/walk/canvas/1", type: "Canvas" }],
      },
    ],
  };

  it("gives a page of annotations its address, and each annotation a number of its own there", () => {
    const { files } = published(
      beside(conversation("The street", "The sign")),
      PLACE,
      WORK,
    );
    expect(files).toHaveLength(1);
    const [{ path, address, annotations, annotated, opens, json }] = files;
    expect({ path, address, annotations, annotated, opens }).toEqual({
      path: "annotations.json",
      address: FILE,
      annotations: true,
      annotated: true,
      opens: true,
    });
    expect(json.id).toBe(FILE);
    expect(itemsOf(json).map(({ id }) => id)).toEqual([
      `${FILE}#1`,
      `${FILE}#2`,
    ]);
    // Each says the Manifest its Canvas is in, as Cookbook 0306 has it, so the file opens.
    expect(itemsOf(json)[0].target).toEqual({
      type: "SpecificResource",
      source: canvas(CANVAS),
      selector: { type: "FragmentSelector", value: "xywh=0,0,100,100" },
    });
    // And the label is as it was given.
    expect(json.label).toEqual({ en: ["What to look for"] });
  });

  it("keeps each annotation's number as others are added, taken out, or put first", () => {
    const first = published(beside(conversation("A", "B", "C")), PLACE, WORK)
      .files[0].json as any;
    const [a, , c] = first.items;
    const changed = {
      ...first,
      items: [annotation("urn:clover-mcp:conversation:1", "New"), c, a],
    };
    const again = published(beside(changed), PLACE).files[0].json as any;
    expect(again.items.map(({ id }: any) => id)).toEqual([
      `${FILE}#4`,
      `${FILE}#3`,
      `${FILE}#1`,
    ]);
    expect(again.items.every(({ via }: any) => via === undefined)).toBe(true);
  });

  /*
   * Somebody may have cited the third by its address, and the next one added took it, as
   * the last there were then was the second (2026-12-31).
   */
  it("gives no annotation the number of one that was taken out", () => {
    const { layout } = published(
      beside(conversation("A", "B", "C")),
      PLACE,
      WORK,
    );
    expect(layout.numbered).toEqual({ [FILE]: 3 });
    const page = (layout as any).root.annotations;
    const next = published(
      {
        ...layout,
        root: {
          annotations: {
            ...page,
            items: [...page.items.slice(0, 2), annotation("new", "D")],
          },
        },
      } as Layout,
      PLACE,
      WORK,
    );
    expect(itemsOf(next.files[0].json).map(({ id }) => id)).toEqual(
      [1, 2, 4].map((each) => `${FILE}#${each}`),
    );
    expect(next.layout.numbered).toEqual({ [FILE]: { last: 4, without: [3] } });
    // Of a page whose annotations are all somebody else's, that it is there, and no more.
    const theirs = "https://iiif.harvardartmuseums.org/annotations/9641482";
    expect(
      published(beside(pageOf(MADE, annotation(theirs, "By a museum"))), PLACE)
        .layout.numbered,
    ).toEqual({ [FILE]: 0 });
  });

  /*
   * A page made in a conversation and changed there has no count of what was given: with
   * the first of three taken out, the second took its address (2026-12-31).
   */
  it("keeps the number one has in the conversation that made it, exported there again and again", () => {
    const made = conversation("A", "B", "C");
    const ids = (page: object, layout: Partial<Layout> = {}) =>
      itemsOf(
        published({ ...beside(page), ...layout }, PLACE, WORK).files[0].json,
      ).map(({ id }) => id);
    const at = (...numbers: number[]) =>
      numbers.map((each) => `${FILE}#${each}`);
    expect(ids(made)).toEqual(at(1, 2, 3));
    const [, second, third] = made.items;
    expect(ids({ ...made, items: [second, third] })).toEqual(at(2, 3));
    // One the model wrote itself takes the next, and so does a second of the same.
    expect(
      ids({ ...made, items: [annotation("mine", "D"), third, third] }),
    ).toEqual(at(4, 3, 5));
    // Only what Clover numbered there: an id that ends in one may be any page's own.
    const other = "https://example.org/annotations/boats";
    expect(
      ids(
        pageOf(
          other,
          annotation(`${other}/7`, "A"),
          annotation(`${other}#5`, "B"),
        ),
      ),
    ).toEqual(at(1, 2));
    expect(
      ids({
        ...made,
        items: ["0", "x7", "7/1", "12345678"].map((each) =>
          annotation(`${MADE}:${each}`, each),
        ),
      }),
    ).toEqual(at(1, 2, 3, 4));
    // Where the place has given some, a page new to it goes on from the last of them.
    expect(ids(made, { numbered: { [FILE]: 5 } })).toEqual(at(6, 7, 8));
    // And what is added to one that is online keeps what it was first given: with the
    // first of two taken out after an export, the second took its number (2027-01-01).
    const online = pageOf(
      FILE,
      annotation(`${FILE}#1`, "A"),
      annotation(`${MADE}:3`, "B"),
    );
    expect(ids(online, { numbered: { [FILE]: 1 } })).toEqual(at(1, 3));
    expect(ids(online, { numbered: { [FILE]: 3 } })).toEqual(at(1, 4));
  });

  it("follows a reply to the annotation it is to, and never calls that a Canvas", () => {
    const reply = (to: string) => ({
      ...annotation("https://example.org/anno/2", "Yes, it is.", to),
      motivation: "replying",
    });
    const targets = (page: object) =>
      itemsOf(published(beside(page), PLACE, WORK).files[0].json).map(
        ({ target }) => target,
      );
    const first = annotation("https://example.org/anno/1", "The sign?");
    expect(
      targets(pageOf(MADE, first, reply("https://example.org/anno/1"))),
    ).toEqual([canvas(CANVAS), `${FILE}#1`]);
    // And one brought back, as it was exported, or after what it is to was taken out.
    const once = published(
      beside(pageOf(MADE, first, reply("https://example.org/anno/1"))),
      PLACE,
      WORK,
    ).files[0].json;
    expect(targets(once)[1]).toBe(`${FILE}#1`);
    expect(targets({ ...once, items: itemsOf(once).slice(1) })).toEqual([
      `${FILE}#1`,
    ]);
    // Each page's own come first: a second page's "1" is its own first.
    const two = (id: string) =>
      pageOf(id, annotation("1", "A"), { ...reply("1"), id: "2" });
    const { files } = published(beside(two("a"), two("b")), PLACE, WORK);
    expect(files.map(({ json }) => itemsOf(json)[1].target)).toEqual([
      `${FILE}#1`,
      `${PLACE.folder}annotations-2.json#1`,
    ]);
  });

  it("leaves another's annotation its own address, and says where a copy came from", () => {
    const theirs = "https://iiif.harvardartmuseums.org/annotations/9641482";
    const { json } = published(
      beside(
        pageOf(
          MADE,
          annotation(theirs, "By a museum"),
          annotation(theirs, "And again, by the same address"),
          annotation("https://example.org/anno/7", "By a stand-in"),
          annotation("a-1", "By no address at all"),
          { ...annotation("", "By none"), id: undefined },
        ),
      ),
      PLACE,
      WORK,
    ).files[0];
    expect(itemsOf(json).map(({ id, via }) => [id, via])).toEqual([
      [theirs, undefined],
      [`${FILE}#1`, theirs],
      [`${FILE}#2`, undefined],
      [`${FILE}#3`, undefined],
      [`${FILE}#4`, undefined],
    ]);
  });

  it("puts a page begun again back where it was, by what its annotations' ids say", () => {
    // As an assistant writes one from an annotations.json, its page made anew.
    const online = (number: number, file = FILE) =>
      annotation(`${file}#${number}`, `Number ${number}`);
    const fresh = annotation(`${MADE}:2`, "One more");
    const filed = (...annotations: unknown[]) =>
      published(
        { ...beside(), root: { annotations } } as unknown as Layout,
        PLACE,
        WORK,
      ).files.map(({ path, anew, json }) => [
        path,
        anew ?? false,
        itemsOf(json).map(({ id }) => String(id).split("/").at(-1)),
      ]);
    const again = pageOf(MADE, online(1), online(3), fresh);
    const others = pageOf("urn:other:page", annotation("1", "Another set"));
    const OTHER_FILE = `${PLACE.folder}annotations-2.json`;
    const as = (...numbers: number[]) =>
      numbers.map((number) => `annotations.json#${number}`);
    expect(filed(again)).toEqual([["annotations.json", false, as(1, 3, 4)]]);
    // Whichever comes first, and with a set of its own beside it.
    for (const both of [
      [again, others],
      [others, again],
    ])
      expect(
        Object.fromEntries(filed(...both).map(([p, ...r]) => [p, r])),
      ).toEqual({
        "annotations.json": [false, as(1, 3, 4)],
        "annotations-2.json": [true, ["annotations-2.json#1"]],
      });
    // Never where its annotations are of two files, or that file is read there or held.
    const mixed = pageOf(MADE, online(1), online(1, OTHER_FILE));
    expect(filed(mixed)[0][0]).toBe("annotations-3.json");
    expect(filed(FILE, again).map(([path]) => path)).toEqual([
      "annotations-2.json",
    ]);
    expect(
      filed(pageOf(FILE, online(1)), pageOf(MADE, online(3))).map(
        ([path]) => path,
      ),
    ).toEqual(["annotations.json", "annotations-2.json"]);
  });

  it("moves a page put somewhere else, each annotation by the number it had", () => {
    const old = placeAt("https://library.northwestern.edu/corozal/");
    const { json } = published(beside(conversation("A", "B")), old, WORK)
      .files[0];
    const moved = published(beside(json), PLACE).files[0].json;
    expect(moved.id).toBe(FILE);
    expect(itemsOf(moved).map(({ id, via }) => [id, via])).toEqual([
      [`${FILE}#1`, `${old.folder}annotations.json#1`],
      [`${FILE}#2`, `${old.folder}annotations.json#2`],
    ]);
    // And back: each says where else it has been, and none that it came from itself.
    const back = published(beside(moved), old).files[0].json;
    expect(itemsOf(back).map(({ id, via }) => [id, via])).toEqual(
      [1, 2].map((each) => [
        `${old.folder}annotations.json#${each}`,
        `${FILE}#${each}`,
      ]),
    );
  });

  /*
   * A name one letter off, or a page moved: with the first of two sets taken out, the
   * second took its name at the new place and its numbers back at the old (2026-12-31).
   */
  it("keeps each file's name as its layout goes to another place and back", () => {
    const sets = ["A", "B"].map((each) => ({
      ...conversation(each),
      id: `${MADE}:${each}`,
    }));
    const { layout } = published(beside(...sets), PLACE, WORK);
    const second = (layout as any).root.annotations[1];
    const idsAt = (place: Place, page: object, from = layout) => {
      const moved = published(
        { ...from, root: { annotations: page } } as Layout,
        place,
      );
      const [{ path, json }] = moved.files;
      return {
        page: json,
        layout: moved.layout,
        said: [path, itemsOf(json)[0].id],
      };
    };
    const NAME = "annotations-2.json";
    const street = placeAt("nulib/street");
    const there = idsAt(street, second);
    expect(there.said).toEqual([NAME, `${street.folder}${NAME}#1`]);
    expect(idsAt(PLACE, there.page, there.layout).said).toEqual([
      NAME,
      `${PLACE.folder}${NAME}#1`,
    ]);
    // A name asked for is the one it has, and its annotations their numbers.
    const named = placeAt(`${street.folder}boats.json`);
    expect(idsAt(named, second).said).toEqual([
      "boats.json",
      `${street.folder}boats.json#1`,
    ]);
  });

  /*
   * A model that wrote a page for a place gave its annotations addresses there that no
   * file has; and one put in another set led to the file it had been in (2026-12-31).
   */
  it("gives each annotation an address that leads to the file it is in", () => {
    const made = published(
      beside(
        pageOf(
          MADE,
          annotation(`${PLACE.folder}annotations/1`, "At no file"),
          annotation(`${PLACE.folder}f2-tilak.json`, "Or called one"),
          annotation(`${FILE}#the-sign`, "In this one, by a word"),
        ),
      ),
      PLACE,
      WORK,
    ).files[0].json;
    expect(itemsOf(made).map(({ id, via }) => [id, via])).toEqual([
      [`${FILE}#1`, undefined],
      [`${FILE}#2`, undefined],
      [`${FILE}#the-sign`, undefined],
    ]);

    // One set of three made two: none of the rest is led to the first's file.
    const OTHER_FILE = `${PLACE.folder}annotations-2.json`;
    const online = (number: number) =>
      annotation(`${FILE}#${number}`, `Number ${number}`);
    const split = published(
      beside(
        pageOf(FILE, online(1), annotation("new", "One more")),
        pageOf(OTHER_FILE, online(2), online(3)),
      ),
      PLACE,
      WORK,
    ).files.map(({ json }) => itemsOf(json).map(({ id, via }) => [id, via]));
    expect(split).toEqual([
      [
        [`${FILE}#1`, undefined],
        // Nor does one that is new take the number that one of those had.
        [`${FILE}#4`, undefined],
      ],
      [
        [`${OTHER_FILE}#1`, `${FILE}#2`],
        [`${OTHER_FILE}#2`, `${FILE}#3`],
      ],
    ]);
  });

  it("names each file by what it is, and never by one the layout already reads there", () => {
    const names = (layout: Layout, place = PLACE) =>
      published(layout, place, WORK).files.map(({ path }) => path);
    const one = conversation("A");
    const two = pageOf("urn:clover-mcp:conversation-2", annotation("1", "B"));
    expect(names(beside(one, two))).toEqual([
      "annotations.json",
      "annotations-2.json",
    ]);
    // One read by its address is online: another takes the next name, not its place.
    expect(
      names({
        ...beside(FILE as unknown as object, one),
        root: { annotations: [FILE, one] },
      } as Layout),
    ).toEqual(["annotations-2.json"]);
    // One that has an address there keeps it, whatever order they come in.
    const kept = { ...two, id: `${PLACE.folder}details.json` };
    expect(names(beside(one, kept))).toEqual([
      "annotations.json",
      "details.json",
    ]);
    // And the address given may be the annotations' own.
    expect(
      names(
        beside(one),
        placeAt("https://nulib.github.io/corozal/street.json"),
      ),
    ).toEqual(["street.json"]);
    // But where it names a Manifest, and there is one here, it is that one's.
    const both = { ...showing(book), root: { annotations: one } } as Layout;
    for (const at of ["manifest.json", ""])
      expect(names(both, placeAt(`nulib/corozal/${at}`))).toEqual([
        "annotations.json",
        "manifest.json",
      ]);
    // The layout's own file is never taken for one.
    expect(
      names(beside({ ...one, id: `${PLACE.folder}clover-layout.json` })),
    ).toEqual(["annotations.json"]);
    // The same page given twice, for two Roots side by side, is one file.
    expect(names(beside(one, one))).toEqual(["annotations.json"]);
  });

  it("gives what a Manifest holds addresses of its own, a Canvas's never a fragment", () => {
    const { files, layout } = published(
      showing(book, {
        root: { canvasId: "https://example.org/walk/canvas/1" },
        parts: [
          {
            part: "Label",
            props: { label: "https://example.org/walk/canvas/1" },
          },
          { part: "Body" },
        ],
      }),
      PLACE,
    );
    const [{ path, type, annotations, annotated, json }] = files as any[];
    expect({ path, type, annotations, annotated }).toEqual({
      path: "manifest.json",
      type: "Manifest",
      annotations: false,
      annotated: true,
    });
    const at = `${PLACE.folder}manifest.json`;
    const first = `${PLACE.folder}canvas/1`;
    expect(json.id).toBe(at);
    expect(json.start.id).toBe(first);
    expect(json.items[0].id).toBe(first);
    expect(json.items[0].id).not.toContain("#");
    const [page] = json.items[0].items;
    expect(page.id).toBe(`${at}#canvas/1/page`);
    expect(page.items[0]).toMatchObject({
      id: `${at}#canvas/1/painting`,
      target: first,
      body: { id: expect.stringContaining("iiif.dc.library.northwestern") },
    });
    expect(json.items[0].annotations[0].items[0]).toMatchObject({
      id: `${at}#canvas/1/details/1`,
      target: `${first}#xywh=1,2,3,4`,
    });
    expect(json.structures[0]).toMatchObject({
      id: `${at}#range/1`,
      items: [{ id: first }],
    });
    // A library's Canvas, what it is only part of, and its words, are as they were.
    expect(json.items[1].id).toBe(CANVAS);
    expect(json.partOf[0].id).toBe("https://example.org/walks");
    expect(json.label).toEqual(book.label);
    // The layout goes to the Canvas by its new address, and says its words as they were.
    expect(layout).toMatchObject({
      root: { canvasId: first },
      parts: [{ props: { label: "https://example.org/walk/canvas/1" } }, {}],
    });
  });

  /*
   * A name one letter off is a stranger's: its Canvases were left there, in a public file,
   * after the site was put right (2026-12-31).
   */
  it("moves what an export wrote with the Manifest, and leaves a library's beside its own", () => {
    const old = placeAt("nulibb/corozal");
    const [{ json }] = published(showing(book), old).files;
    const moved = published(showing(json), PLACE).files[0].json as any;
    expect(JSON.stringify(moved)).not.toContain("nulibb");
    expect(moved).toEqual(published(showing(book), PLACE).files[0].json);
    // A library's Canvas in the same folder as its Manifest has the address it gave it.
    const base = "https://iiif.harvardartmuseums.org/manifests/1/";
    const library = {
      ...book,
      id: `${base}manifest.json`,
      items: [
        {
          ...book.items[0],
          id: `${base}canvas/1`,
          items: [pageOf(`${base}canvas/1/page`)],
          annotations: undefined,
        },
      ],
    };
    const [kept] = published(showing(library), PLACE).files as any[];
    expect(kept.json.items[0].id).toBe(`${base}canvas/1`);
  });

  it("puts an annotation on the Canvas of the Manifest it says it is in, of two alike", () => {
    const one = {
      ...book,
      id: "https://example.org/one",
      items: [{ ...book.items[0], id: "https://example.org/canvas/1" }],
    };
    const { files } = published(
      {
        resources: [one, { ...one, id: "https://example.org/two" }].map(
          (each) => JSON.stringify(each),
        ),
        root: {
          annotations: pageOf(
            MADE,
            annotation(
              "1",
              "On the second",
              canvas("https://example.org/canvas/1", "https://example.org/two"),
            ),
          ),
        },
        parts: [{ part: "Body" }],
      } as unknown as Layout,
      PLACE,
    );
    const [page, , second] = files as any[];
    expect(second.path).toBe("manifest-2.json");
    expect(page.json.items[0].target).toEqual(
      canvas(second.json.items[0].id, second.address),
    );
  });

  it("calls a Timeline one, and a file with one what it is written in", () => {
    const [version3, version4] = [3, 4].map(
      (each) => `http://iiif.io/api/presentation/${each}/context.json`,
    );
    const { "@context": context, ...given } = book;
    expect(context).toBe(version3);
    const sound = "https://example.org/walk/timeline/1";
    const contexts = (layout: Layout) =>
      published(layout, PLACE).files.map(({ json }) => json["@context"]);
    const layout = {
      ...showing({
        ...given,
        items: [{ id: sound, type: "Timeline", duration: 60, items: [] }],
      }),
      root: {
        annotations: {
          ...pageOf(MADE, annotation("1", "A bell", `${sound}#t=1,2`)),
          "@context": undefined,
        },
      },
    } as Layout;
    const [page] = published(layout, PLACE).files as any[];
    expect(page.json.items[0].target.source).toMatchObject({
      id: `${PLACE.folder}timeline/1`,
      type: "Timeline",
    });
    expect(contexts(layout)).toEqual([version4, version4]);
    expect(contexts(showing(given))).toEqual([version3]);
  });

  it("leaves a Collection's members where they are, as it only names them", () => {
    const member = "https://example.org/walks/1/manifest.json";
    const { json } = published(
      showing({
        id: "https://example.org/walks",
        type: "Collection",
        label: { en: ["Walks"] },
        items: [{ id: member, type: "Manifest", label: { en: ["One"] } }],
      }),
      PLACE,
    ).files[0];
    expect(json.id).toBe(`${PLACE.folder}collection.json`);
    expect(itemsOf(json)[0].id).toBe(member);
  });

  it("says which Manifest annotations are in, only where that is known", () => {
    const made = conversation("The street");
    const partOf = (layout: Layout, manifest?: string) => {
      const [{ json, opens }] = published(layout, PLACE, manifest).files;
      const { target } = itemsOf(json)[0];
      return [target.source?.partOf?.[0].id, opens];
    };
    // An address alone may be a Collection's: it is asked to be read.
    expect(partOf(beside(made))).toEqual([undefined, false]);
    expect(workUnnamed(beside(made))).toBe(WORK);
    expect(partOf(beside(made), WORK)).toEqual([WORK, true]);
    // What the layout says without doubt needs nothing read.
    for (const sure of [
      { ...beside(made), root: { annotations: made, manifestId: WORK } },
      {
        ...beside(made),
        resource: JSON.stringify({
          type: "Annotation",
          motivation: "contentState",
          target: canvas(CANVAS),
        }),
      },
    ] as Layout[]) {
      expect(partOf(sure)).toEqual([WORK, true]);
      expect(workUnnamed(sure)).toBeUndefined();
    }
    // One of them names it, and the rest are on the same.
    const [first, ...rest] = made.items as any[];
    const named = pageOf(
      MADE,
      { ...first, target: canvas(CANVAS) },
      ...rest,
      annotation("2", "Another", `${CANVAS}#xywh=1,1,1,1`),
    );
    const { json } = published(beside(named), PLACE).files[0];
    expect(itemsOf(json)[1].target.source.partOf[0].id).toBe(WORK);
    // Where they are on several, nothing says which a bare one is on.
    const other = "https://iiif.harvardartmuseums.org/manifests/object/299843";
    const several = published(
      beside(
        pageOf(
          MADE,
          annotation("1", "One", canvas(CANVAS)),
          annotation("2", "Two", canvas(`${other}/canvas/1`, other)),
          annotation("3", "Three", CANVAS),
        ),
      ),
      PLACE,
      WORK,
    ).files[0];
    expect(itemsOf(several.json)[2].target).toBe(CANVAS);
    expect(several.opens).toBe(true);
    // One that is nowhere to be read is no better than none.
    const nowhere = "https://example.org/manifest.json";
    expect(
      published(
        beside(pageOf(MADE, annotation("1", "One", canvas("c", nowhere)))),
        PLACE,
      ).files[0].opens,
    ).toBe(false);
  });

  it("says it of a list of Presentation 2's, in that version's words", () => {
    const [{ json, opens, unplaced }] = published(beside(LIST), PLACE, WORK)
      .files as any[];
    const within = { "@id": WORK, "@type": "sc:Manifest" };
    expect(json.resources.map((each: any) => [each["@id"], each.on])).toEqual([
      [
        `${FILE}#1`,
        {
          "@type": "oa:SpecificResource",
          full: CANVAS,
          selector: { "@type": "oa:FragmentSelector", value: "xywh=1,2,3,4" },
          within,
        },
      ],
      // One on the whole Canvas is left, as IIIF's reader of 2 fails on any other way.
      [`${FILE}#2`, CANVAS],
    ]);
    expect({ opens, unplaced }).toEqual({ opens: true, unplaced: false });
    // So a list of those alone names no Manifest, and does not open by itself.
    const whole = { ...LIST, resources: LIST.resources.slice(1) };
    expect(published(beside(whole), PLACE, WORK).files[0]).toMatchObject({
      opens: false,
      unplaced: true,
    });
  });

  it("knows which Manifest given whole its annotations need, by its new address", () => {
    const layout = {
      ...showing(book),
      root: {
        annotations: pageOf(
          MADE,
          annotation(
            "1",
            "The sign",
            "https://example.org/walk/canvas/1#xywh=1,2,3,4",
          ),
        ),
      },
    } as Layout;
    const [page, manifest] = published(layout, PLACE).files;
    expect([page.path, manifest.path]).toEqual([
      "annotations.json",
      "manifest.json",
    ]);
    expect(manifest.needed).toBe(true);
    expect(itemsOf(page.json)[0].target.source).toEqual(
      canvas(`${PLACE.folder}canvas/1`, `${PLACE.folder}manifest.json`),
    );
    expect(page.opens).toBe(true);
    // Not online yet, it opens nothing.
    expect(published(layout).files[0].opens).toBe(false);
    expect(published(showing(book), PLACE).files[0].needed).toBe(false);
  });

  /*
   * One call could hold the server for everyone: each of these took from 5 seconds to 30,
   * as each Canvas was counted from the first, a long id was read again from every letter,
   * and each page's ids were gathered with every other's (2026-12-31).
   */
  /*
   * What a layout brought back names by its address, and holds too, is not a file somebody
   * else put there: the Manifest took another name each time it was exported (2026-12-31).
   */
  it("keeps a Manifest's address, however often it is exported, where the layout names it too", () => {
    const id = `${PLACE.folder}manifest.json`;
    for (const more of [
      { root: { manifestId: book.id } },
      {
        parts: [
          { part: "Body" },
          {
            part: "Passage",
            props: { manifestId: book.id, target: "#xywh=1,2,3,4" },
          },
        ],
      },
    ]) {
      let layout = showing(book, more);
      for (let round = 0; round < 3; round += 1) {
        const { files, layout: next } = published(layout, PLACE);
        expect(files.map(({ path }) => path)).toEqual(["manifest.json"]);
        expect(files[0].json.id).toBe(id);
        expect(filesThere(layout, PLACE.folder)).toEqual([]);
        layout = next;
      }
    }
  });

  it("writes no new file over one that a Manifest given whole names there", () => {
    const made = {
      ...book,
      items: [
        {
          ...book.items[1],
          annotations: [{ id: FILE, type: "AnnotationPage" }],
        },
      ],
    };
    expect(
      published(
        showing(made, { root: { annotations: conversation("The street") } }),
        PLACE,
      ).files.map(({ path }) => path),
    ).toEqual(["annotations-2.json", "manifest.json"]);
  });

  /*
   * A page with one annotation on the layout's work and one on another's said that both were
   * in the other, where the first's Canvas is not (2026-12-31).
   */
  it("says nothing of an annotation's Manifest where the layout's and the others' differ", () => {
    const OTHER = "https://iiif.harvardartmuseums.org/manifests/object/299843";
    const mixed = pageOf(
      MADE,
      annotation(`${MADE}:1`, "The street", `${CANVAS}#xywh=1,2,3,4`),
      annotation(`${MADE}:2`, "The other", canvas(`${OTHER}/canvas/1`, OTHER)),
    );
    // The work is read first, as nothing else says which the first is on.
    expect(workUnnamed(beside(mixed))).toBe(WORK);
    const [file] = published(beside(mixed), PLACE, WORK).files;
    expect(itemsOf(file.json).map(({ target }) => target)).toEqual([
      `${CANVAS}#xywh=1,2,3,4`,
      canvas(`${OTHER}/canvas/1`, OTHER),
    ]);
    expect(file).toMatchObject({ opens: true, unplaced: true });
    // Nor where nobody could read the layout's own, which may be another Manifest's.
    const unread = published(beside(mixed), PLACE).files[0];
    expect(itemsOf(unread.json)[0].target).toBe(`${CANVAS}#xywh=1,2,3,4`);
    expect(unread.unplaced).toBe(true);
    const theirs = published({ ...beside(mixed), resource: OTHER }, PLACE)
      .files[0];
    expect(itemsOf(theirs.json)[0].target.source).toEqual(
      canvas(CANVAS, OTHER),
    );
    // Where they agree, it says so.
    const [whole] = published(beside(mixed), PLACE, OTHER).files;
    expect(itemsOf(whole.json)[0].target.source).toEqual(canvas(CANVAS, OTHER));
    expect(whole.unplaced).toBe(false);
  });

  it("knows which name a Manifest that nobody can read, and that a reply names none", () => {
    const unplacedIn = (...targets: unknown[]) =>
      published(
        beside(
          pageOf(
            MADE,
            ...targets.map((target, at) => ({
              ...annotation(
                `${MADE}:${at + 1}`,
                "The street",
                target as object,
              ),
              ...(typeof target === "string" && { motivation: "replying" }),
            })),
          ),
        ),
        PLACE,
        WORK,
      ).files.map(({ opens, unplaced }) => ({ opens, unplaced }))[0];
    const made = canvas(
      "https://example.org/made/canvas/1",
      "https://example.org/made/manifest.json",
    );
    expect(unplacedIn(made)).toEqual({ opens: false, unplaced: true });
    expect(unplacedIn(canvas(CANVAS), made)).toEqual({
      opens: true,
      unplaced: true,
    });
    // Nothing to name, so nothing is said of it.
    expect(
      unplacedIn("https://annotations.library.northwestern.edu/annotation/88"),
    ).toEqual({
      opens: false,
      unplaced: false,
    });
  });

  it("leaves what a reply is to as it was, where that is another's annotation", () => {
    const to = "https://annotations.library.northwestern.edu/annotation/88";
    const replied = pageOf(MADE, annotation(`${MADE}:1`, "The street"), {
      ...annotation(`${MADE}:2`, "I agree", to),
      motivation: "replying",
    });
    const [file] = published(beside(replied), PLACE, WORK).files;
    expect(itemsOf(file.json)[1].target).toBe(to);
    expect(file.unplaced).toBe(false);
  });

  /*
   * What was exported before keeps what it was given, and a page put in its annotations'
   * place, or a Manifest beside it, took the same again (2026-12-31).
   */
  it("gives what is added to a layout brought back no address an earlier export gave", () => {
    const { layout } = published(showing(book), PLACE);
    const second = {
      ...book,
      id: "https://example.org/two/manifest.json",
      items: [{ ...book.items[1], id: "https://example.org/two/canvas/1" }],
      structures: [],
    };
    const { files } = published(
      {
        resources: [layout.resource, JSON.stringify(second)],
        parts: [{ part: "Body" }],
      } as Layout,
      PLACE,
    );
    const canvases = files.flatMap(({ json }) =>
      itemsOf(json).map(({ id }) => id),
    );
    expect(canvases).toEqual([
      `${PLACE.folder}canvas/1`,
      CANVAS,
      `${PLACE.folder}canvas/1-2`,
    ]);

    // A page of the model's own in place of the three there were, by numbers of its own.
    const numbered = { [FILE]: 3 };
    for (const id of [MADE, "https://example.org/notes"])
      expect(
        itemsOf(
          published(
            {
              ...beside(
                pageOf(
                  id,
                  annotation(`${id}#1`, "D"),
                  annotation(`${id}#2`, "E"),
                ),
              ),
              numbered,
            },
            PLACE,
            WORK,
          ).files[0].json,
        ).map((each) => each.id),
      ).toEqual([`${FILE}#4`, `${FILE}#5`]);
  });

  /*
   * An image is known by where its tiles are, and a published Canvas by the id its Manifest
   * and its annotations name it by: each lost its own to its file's address (2026-12-31).
   */
  it("leaves an image's address its own, and a published Canvas's id", () => {
    const image = {
      "@context": "http://iiif.io/api/image/3/context.json",
      id: "https://iiif.dc.library.northwestern.edu/iiif/3/abc",
      type: "ImageService3",
      protocol: "http://iiif.io/api/image",
      profile: "level2",
      width: 4000,
      height: 3000,
    };
    const [plate] = published(showing(image), PLACE).files;
    expect(plate).toMatchObject({
      path: "resource.json",
      address: `${PLACE.folder}resource.json`,
    });
    expect(plate.json).toEqual(image);

    const alone = { ...book.items[1], "@context": CONTEXT };
    const { files } = published(
      showing(alone, {
        root: {
          annotations: pageOf(
            MADE,
            annotation(`${MADE}:1`, "The street", canvas(CANVAS)),
          ),
        },
      }),
      PLACE,
    );
    const [annotations, page] = files;
    expect(page).toMatchObject({
      path: "canvas.json",
      address: `${PLACE.folder}canvas.json`,
      json: { id: CANVAS },
    });
    expect(itemsOf(annotations.json)[0].target).toEqual(canvas(CANVAS));
    // One made in the conversation takes its file's, as nobody has another.
    const made = { ...alone, id: "https://example.org/walk/canvas/1" };
    expect(published(showing(made), PLACE).files[0].json.id).toBe(
      `${PLACE.folder}canvas.json`,
    );
  });

  it("names a Manifest given whole with no id by its file, for the annotations beside it", () => {
    const unnamed: Record<string, unknown> = { ...book };
    delete unnamed.id;
    const { files } = published(
      showing(unnamed, {
        root: {
          annotations: pageOf(
            MADE,
            annotation(
              `${MADE}:1`,
              "The sign",
              "https://example.org/walk/canvas/1#xywh=1,2,3,4",
            ),
          ),
        },
      }),
      PLACE,
    );
    expect(files[0]).toMatchObject({ opens: true, unplaced: false });
    expect(itemsOf(files[0].json)[0].target.source).toEqual(
      canvas(itemsOf(files[1].json)[0].id, `${PLACE.folder}manifest.json`),
    );
  });

  it("knows that georeferences open what they are on, with no Manifest named", () => {
    const [file] = published(
      showing(
        pageOf(MADE, {
          ...annotation(`${MADE}:1`, "Evanston", {
            type: "SpecificResource",
            source: {
              id: "https://tile.loc.gov/image-services/iiif/service:gmd:1",
              type: "ImageService2",
              height: 100,
              width: 100,
            },
          }),
          motivation: "georeferencing",
        }),
      ),
      PLACE,
    ).files;
    expect(file).toMatchObject({ opens: true, unplaced: false });
  });

  it("knows its own files where the layout only names them, annotations by where they are", () => {
    const layout = {
      resource: `${PLACE.folder}manifest.json`,
      root: {
        annotations: [
          `${PLACE.folder}details.json`,
          "https://library.example.edu/annotations.json",
        ],
      },
      parts: [
        { part: "Body" },
        { element: "div", children: [{ part: "Annotations" }] },
        {
          part: "Canvas",
          props: { iiifContent: `${PLACE.folder}annotations-2.json#1` },
        },
      ],
    } as Layout;
    expect(
      filesThere(layout, PLACE.folder).map(({ path, type }) => [path, type]),
    ).toEqual([
      ["manifest.json", "Manifest"],
      ["details.json", "AnnotationPage"],
      ["annotations-2.json", "AnnotationPage"],
    ]);
  });

  it(
    "takes no longer for a resource made to be slow",
    { timeout: 30_000 },
    () => {
      const bookOf = (
        count: number,
        id: string,
        canvasId: (at: number) => string,
      ) =>
        showing({
          "@context": CONTEXT,
          id,
          type: "Manifest",
          label: { en: ["A book"] },
          items: Array.from({ length: count }, (_, at) => ({
            id: canvasId(at),
            type: "Canvas",
            height: 1,
            width: 1,
          })),
        });
      // Well over what each takes, as a machine with other work to do is slower.
      const idsIn = (layout: Layout, most = 3_000) => {
        const from = performance.now();
        const { files } = published(layout, PLACE);
        expect(performance.now() - from).toBeLessThan(most);
        return files.flatMap(({ json }) => itemsOf(json).map(({ id }) => id));
      };
      const MADE_UP = "https://example.org/manifest.json";
      // Each id is a letter of its own that no address has, so all come to one word.
      const alike = idsIn(
        bookOf(10_000, MADE_UP, (at) => String.fromCodePoint(0x4e00 + at)),
      );
      expect(new Set(alike).size).toBe(10_000);
      expect(alike.at(-1)).toBe(`${PLACE.folder}1-10000`);
      expect(
        idsIn(
          bookOf(
            50,
            `https://example.org/${"a".repeat(20_000)}/`,
            (at) => `https://example.org/canvas/${at}`,
          ),
        ).at(-1),
      ).toBe(`${PLACE.folder}canvas/49`);
      const pages = Array.from({ length: 1_000 }, (_, at) =>
        pageOf(`${MADE}:page:${at}`, annotation(`${MADE}:${at}`, "The sign")),
      );
      expect(idsIn(beside(...pages)).at(-1)).toBe(
        `${PLACE.folder}annotations-1000.json#1`,
      );
      // More of them than one function takes arguments.
      const long = {
        ...pageOf(MADE),
        items: Array(150_000).fill({ type: "Annotation" }),
      };
      expect(idsIn(beside(long), 12_000).at(-1)).toBe(`${FILE}#150000`);
    },
  );

  it("leaves a layout with nothing of its own as it is", () => {
    const layout = beside(FILE as unknown as object);
    expect(published(layout, PLACE)).toEqual({
      layout,
      byAddress: layout,
      off: [],
      files: [],
    });
    // A page only named is read where it is.
    const named = beside({ id: FILE, type: "AnnotationPage" });
    expect(published(named, PLACE).files).toEqual([]);
  });
});

/*
 * What a person shares is the file at its own address: opened there by Clover itself, as
 * a link on another site opens it, it shows its annotations on the work's Canvases.
 */
describe("an export, once it is online", () => {
  const MANIFEST = {
    "@context": CONTEXT,
    id: WORK,
    type: "Manifest",
    label: { en: ["A street in Corozal"] },
    items: [CANVAS, `${WORK}/canvas/access/1`].map((id) => ({
      id,
      type: "Canvas",
      height: 1000,
      width: 1000,
      items: [],
    })),
  };

  /** What Clover shows of an address, the web holding the work and these files. */
  async function opened(address: string, online: Record<string, unknown>) {
    const web: Record<string, unknown> = { [WORK]: MANIFEST, ...online };
    const clover = createClover({
      request: {
        fetch: (async (asked: RequestInfo | URL) => {
          const json = web[String(asked).split("#")[0]];
          return new Response(json ? JSON.stringify(json) : "", {
            status: json ? 200 : 404,
          });
        }) as typeof fetch,
      },
    });
    await clover.load(address, {});
    const { status, manifest, addedSets } = clover.store.get();
    if (!manifest) return { status };
    const shown = selectSequence(manifest).canvases.map(({ id }) => id);
    return {
      status,
      shown,
      said: selectAnnotationSets(manifest, addedSets).flatMap(({ entries }) =>
        entries
          .filter(({ canvasId }) => canvasId && shown.includes(canvasId))
          .map(({ id }) => id),
      ),
    };
  }

  /** As the export's runner has it: the work, where the layout shows it by its address. */
  const exported = (layout: Layout, more: object) => {
    const answer = exportLayout(
      {
        ...layout,
        title: "A street in Corozal",
        site: "nulib/corozal",
        ...more,
      },
      layout.resource === WORK ? WORK : undefined,
    );
    if (!answer.ok) throw new Error(JSON.stringify(answer.issues));
    const { addresses = {}, steps = [] } = answer.online ?? {};
    const online = Object.fromEntries(
      answer.files.flatMap(({ path, content }) =>
        path.endsWith(".json") && addresses[path]
          ? [[addresses[path], JSON.parse(content) as unknown]]
          : [],
      ),
    );
    return { answer, addresses, steps, online };
  };

  it("opens its annotations by their own address, whichever files were asked for", async () => {
    const page = conversation("The street", "The sign");
    // Shown by itself, a page says where it is, as Clover's own server writes one.
    const placed = pageOf(
      MADE,
      ...page.items.map((each, at) => ({
        ...each,
        target: {
          type: "SpecificResource",
          source: canvas(CANVAS),
          selector: { type: "FragmentSelector", value: `xywh=${at},0,9,9` },
        },
      })),
    );
    for (const layout of [beside(page), showing(placed)])
      for (const formats of [
        undefined,
        ["html"],
        ["json"],
        ["react"],
        ["html", "json", "react", "web-components", "css", "js"],
      ]) {
        const { addresses, online } = exported(layout, { formats });
        expect(addresses["annotations.json"]).toBe(FILE);
        expect(await opened(FILE, online)).toEqual({
          status: "ready",
          shown: MANIFEST.items.map(({ id }) => id),
          said: [`${FILE}#1`, `${FILE}#2`],
        });
      }
  });

  it("opens a list of Presentation 2's by its own address too", async () => {
    const { online } = exported(beside(LIST), {});
    expect(await opened(FILE, online)).toMatchObject({
      status: "ready",
      said: [`${FILE}#1`, `${FILE}#2`],
    });
  });

  it("opens a few with nothing online, from the link that carries them", async () => {
    const answer = exportLayout(
      {
        ...beside(conversation("The street", "The sign")),
        title: "A street in Corozal",
      },
      WORK,
    );
    if (!answer.ok) throw new Error(JSON.stringify(answer.issues));
    const carried = new URL(answer.online!.open!).searchParams.get(
      "iiif-content",
    )!;
    expect(await opened(carried, {})).toEqual({
      status: "ready",
      shown: MANIFEST.items.map(({ id }) => id),
      said: ["#1", "#2"],
    });
  });

  it("opens one on two places, by its address and from a link that carries it", async () => {
    const both = pageOf(MADE, {
      ...annotation(`${MADE}:1`, "The same hand."),
      target: MANIFEST.items.map(({ id }, at) => ({
        ...canvas(`${id}#xywh=${at},0,10,10`),
      })),
    });
    const layout = { ...beside(both), title: "A street in Corozal" };
    const { answer, online } = exported(layout, {});
    const file = `${PLACE.folder}annotations.json`;
    expect(answer.notes.map(({ at }) => at)).not.toContain("annotations");
    const there = await opened(file, online);
    expect(there).toMatchObject({ status: "ready", said: [`${file}#1`] });
    const { online: now } = exportLayout(layout, WORK) as {
      online: { open: string };
    };
    const carried = new URL(now.open).searchParams.get("iiif-content")!;
    const here = await opened(carried, {});
    expect(here).toEqual({
      status: "ready",
      shown: MANIFEST.items.map(({ id }) => id),
      said: ["#1"],
    });
  });

  it("opens them on a Manifest given whole, which goes online with them", async () => {
    const own = "https://example.org/walk/canvas/1";
    const manifest = {
      ...MANIFEST,
      id: "https://example.org/walk/manifest.json",
      items: [{ ...MANIFEST.items[0], id: own }],
    };
    const { online, answer } = exported(
      {
        ...showing(manifest),
        root: { annotations: pageOf(MADE, annotation("1", "A", own)) },
      } as Layout,
      { formats: ["html"] },
    );
    expect(answer.files.map(({ path }) => path)).toEqual([
      "index.html",
      "annotations.json",
      "manifest.json",
      "clover-layout.json",
    ]);
    expect(await opened(FILE, online)).toMatchObject({
      status: "ready",
      said: [`${FILE}#1`],
    });
  });

  it("shares a Manifest that has the annotations in it, by its own address", async () => {
    const manifest = {
      ...MANIFEST,
      id: "https://example.org/walk/manifest.json",
      items: [
        {
          ...MANIFEST.items[0],
          annotations: [
            pageOf(
              "https://example.org/walk/details",
              annotation("https://example.org/walk/details/1", "The sign"),
            ),
          ],
        },
      ],
    };
    const { online, steps } = exported(showing(manifest), {});
    const at = `${PLACE.folder}manifest.json`;
    expect(steps.at(-1)?.do).toBe("Share the Manifest");
    expect(steps.at(-1)?.says).toContain(`${at}, with the annotations in it,`);
    expect(await opened(at, online)).toMatchObject({
      status: "ready",
      said: [`${at}#details/1`],
    });
  });
});

/** A page whose annotations have their numbers in a file, as an export writes one. */
const numberedIn = (file: string, ...numbers: number[]) =>
  pageOf(
    file,
    ...numbers.map((each) => annotation(`${file}#${each}`, `Number ${each}`)),
  );
/** The same, as an assistant writes it from the file: its annotations, and no `id`. */
const rewritten = (page: object, ...more: object[]) => {
  const { items } = page as { items: object[] };
  return { type: "AnnotationPage", items: [...items, ...more] };
};
const MUSEUM = "https://iiif.harbor-museum.org/works/print/annotations/1";
const COLLEAGUE = "https://jane-doe.github.io/boats/annotations.json";

/*
 * Every export calls its annotations `annotations.json`. Told apart by that name alone, a
 * colleague's page took the numbers that a person's own had been cited by, and a person's
 * own, written again with no `id`, were a second file beside themselves (2027-01-01).
 */
describe("whose a page of annotations is", () => {
  /** An export of these for a place, and the ids in each of its files. */
  const filed = (
    annotations: unknown,
    numbered?: Layout["numbered"],
    place = PLACE,
  ) => {
    const { files, layout, off } = published(
      {
        ...beside(),
        root: { annotations },
        ...(numbered && { numbered }),
      } as unknown as Layout,
      place,
      WORK,
    );
    return {
      layout,
      files,
      off,
      ids: Object.fromEntries(
        files.map(({ path, json }) => [
          path,
          itemsOf(json).map(({ id }) => String(id).replace(place.folder, "")),
        ]),
      ),
    };
  };
  const fresh = annotation("new", "One more");
  /** What is kept of a file that the page has gone without, which is online still. */
  const off = (last: number, more: object = {}) => ({
    last,
    ...more,
    off: true,
  });
  /** And of one that it left where it was, as it went to another place. */
  const away = (last: number, more: object = {}) => ({
    last,
    ...more,
    away: true,
  });
  /** Annotations of a file that say they were in another, each by the same number. */
  const from = (file: string, page: { items: any[] }) => ({
    ...page,
    items: page.items.map((each) => ({
      ...each,
      via: `${file}#${each.id.split("#")[1]}`,
    })),
  });

  it("goes on with a page written again with no id, by the numbers its annotations have", () => {
    const page = rewritten(numberedIn(FILE, 1, 2, 3), fresh);
    const { ids, layout } = filed(page);
    expect(ids).toEqual({
      "annotations.json": [1, 2, 3, 4].map((at) => `annotations.json#${at}`),
    });
    expect(layout.numbered).toEqual({ [FILE]: 4 });
    // And where it was for before: with none, they kept the old one's addresses there.
    const street = placeAt("nulib/street");
    const moved = filed(page, undefined, street);
    expect(moved.ids).toEqual(ids);
    expect(itemsOf(moved.files[0].json).map(({ via }) => via ?? null)).toEqual(
      [1, 2, 3].map((at) => `${FILE}#${at}`).concat(null as never),
    );
  });

  it("copies somebody else's page, says where it came from, and keeps the two apart", () => {
    for (const [theirs, theirIds] of [
      [
        numberedIn(COLLEAGUE, 1, 2),
        ["annotations.json#1", "annotations.json#2"],
      ],
      [
        pageOf(MUSEUM, annotation("urn:uuid:7", "A sail")),
        ["annotations.json#1"],
      ],
    ] as const) {
      const first = filed(theirs);
      expect(first.ids).toEqual({ "annotations.json": theirIds });
      const [{ json, from }] = first.files;
      expect([json.id, json.via, from]).toEqual([FILE, theirs.id, theirs.id]);
      // Brought back, it is theirs still: what a person adds is never put in it.
      expect(isTheirs(json, first.layout)).toBe(false);
      const again = filed([json, conversation("Mine")], first.layout.numbered);
      expect(again.ids).toEqual({
        "annotations.json": theirIds,
        "annotations-2.json": ["annotations-2.json#1"],
      });
      expect(again.files.map((each) => [each.json.via, each.from])).toEqual([
        [theirs.id, undefined],
        [undefined, undefined],
      ]);
      // Until a person says it is their own, by taking that out.
      const { via, ...own } = json;
      expect(via).toBe(theirs.id);
      expect(isTheirs(own, { ...first.layout, site: PLACE.kept })).toBe(true);
    }
  });

  it("gives a colleague's annotations no number that a person's own were cited by", () => {
    const numbered = { [FILE]: 3 };
    const hers = filed(numberedIn(COLLEAGUE, 1, 2), numbered);
    expect(hers.ids).toEqual({
      "annotations-2.json": ["annotations-2.json#1", "annotations-2.json#2"],
    });
    expect(hers.layout.numbered).toEqual({
      [FILE]: off(3),
      [`${PLACE.folder}annotations-2.json`]: 2,
    });
    expect(hers.off).toEqual(["annotations.json"]);
    // Nor is one of theirs in a set of a person's own taken for the whole of their page.
    const mine = pageOf(
      MADE,
      annotation(`${COLLEAGUE}#2`, "As Jane has it"),
      annotation(`${MADE}:2`, "And mine"),
    );
    const [file] = filed(mine).files;
    expect(itemsOf(file.json).map(({ id }) => id)).toEqual([
      `${COLLEAGUE}#2`,
      `${FILE}#2`,
    ]);
    expect(file.from).toBeUndefined();
  });

  /*
   * One put right by its `id`, and given alone in the layout that had it, was the whole of
   * its file, and only a layout with no numbers had a word of that. What a person means to
   * take out is said once: what its file is without is kept (2027-01-01).
   */
  it("says once what a file is without, and never of what it was without before", () => {
    const { layout } = filed(numberedIn(FILE, 1, 2, 3));
    expect(layout.numbered).toEqual({ [FILE]: 3 });
    const one = filed(numberedIn(FILE, 2), layout.numbered);
    expect(one.files[0]).toMatchObject({ missing: [1, 3] });
    expect(one.files[0].after).toBeUndefined();
    expect(one.layout.numbered).toEqual({
      [FILE]: { last: 3, without: [1, 3] },
    });
    // So is it where that one comes in a page with no id of its own, as a preview's does.
    const beside = filed(rewritten(numberedIn(FILE, 2)), layout.numbered);
    expect(beside.files[0]).toMatchObject({
      path: "annotations.json",
      missing: [1, 3],
    });
    // Exported again, here or for another place, there is nothing more to say of it.
    const street = placeAt("nulib/street");
    for (const place of [PLACE, street]) {
      const [again] = published(one.layout, place).files;
      expect(again.missing).toBeUndefined();
    }
    // Another gone since is, and one added goes on from the last.
    const next = filed(
      { ...numberedIn(FILE, 1, 3), items: [fresh] },
      { [FILE]: { last: 3, without: [1] } },
    );
    expect(next.ids).toEqual({ "annotations.json": ["annotations.json#4"] });
    // With none that was there before, the export is refused (`begunAgain`).
    expect(next.files[0]).toMatchObject({ anew: true, missing: [2, 3] });
    const kept = filed(rewritten(numberedIn(FILE, 2), fresh), {
      [FILE]: { last: 3, without: [1] },
    });
    expect(kept.files[0]).toMatchObject({ missing: [3] });
    expect(kept.layout.numbered).toEqual({
      [FILE]: { last: 4, without: [1, 3] },
    });
    // All of them gone, and a number nobody gave so high that it is no count of them.
    expect(filed(pageOf(FILE), layout.numbered).files[0].missing).toEqual([
      [1, 3],
    ]);
    const before = performance.now();
    const far = filed(numberedIn(FILE, 1), { [FILE]: 999_999_999 });
    expect(far.files[0].missing).toEqual([[2, 999_999_999]]);
    expect(performance.now() - before).toBeLessThan(1_000);
  });

  /*
   * No more than 500 numbers were kept of those a file is without. Past that, as with three
   * that an assistant numbered by their years, one lost was no longer said, nor were all of
   * them, and a page begun again was written over them (2027-01-01).
   */
  it("says what a file is without, however many numbers that is", () => {
    const years = filed(numberedIn(FILE, 1906, 1912, 1920)).layout.numbered;
    const gaps = [[1, 1905], [1907, 1911], [1913, 1919]]; // prettier-ignore
    expect(years).toEqual({ [FILE]: { last: 1920, without: gaps } });
    const one = filed(numberedIn(FILE, 1906, 1920), years);
    expect(one.files[0].missing).toEqual([1912]);
    expect(one.layout.numbered).toEqual({
      [FILE]: { last: 1920, without: [[1, 1905], [1907, 1919]] }, // prettier-ignore
    });
    expect(filed([], years).off).toEqual(["annotations.json"]);
    const begun = filed(conversation("A"), years);
    expect(begun.files[0]).toMatchObject({
      anew: true,
      missing: [1906, 1912, 1920],
    });
    // And where it is without every other one, past any number of them.
    const odd = Array.from({ length: 800 }, (_, at) => at * 2 + 1);
    const { numbered } = filed(numberedIn(FILE, ...odd)).layout;
    const less = filed(
      numberedIn(FILE, ...odd.filter((at) => at !== 1501)),
      numbered,
    );
    expect(less.files[0].missing).toEqual([1501]);
  });

  /*
   * A set from another of a person's own pages, in the place of this one's, took its file,
   * and its numbers with it: what had been cited as the first was another (2027-01-01).
   */
  it("gives a set from another of their pages no file that gave numbers here", () => {
    const WAVES = "https://nulib.github.io/waves/annotations.json";
    const numbered = { [FILE]: 3 };
    for (const place of [PLACE, placeAt(FILE)]) {
      const { ids, layout } = filed(numberedIn(WAVES, 1, 2), numbered, place);
      expect(ids).toEqual({
        "annotations-2.json": ["annotations-2.json#1", "annotations-2.json#2"],
      });
      expect(layout.numbered).toEqual({
        [FILE]: off(3),
        [`${PLACE.folder}annotations-2.json`]: 2,
      });
    }
    // Nor beside this page's own, where a second was taken out before.
    const second = `${PLACE.folder}annotations-2.json`;
    const { ids } = filed([numberedIn(FILE, 1), numberedIn(WAVES, 1)], {
      [FILE]: 1,
      [second]: 1,
    });
    expect(Object.keys(ids)).toEqual([
      "annotations.json",
      "annotations-3.json",
    ]);
    // One that says it was here before is this page's own, gone there and back.
    expect(
      filed(from(FILE, numberedIn(WAVES, 1, 2)), {
        ...numbered,
        [WAVES]: 2,
      }).ids,
    ).toEqual({
      "annotations.json": ["annotations.json#1", "annotations.json#2"],
    });
    // And one with no numbers here yet takes the name it had.
    expect(filed(numberedIn(WAVES, 1, 2)).ids).toEqual({
      "annotations.json": ["annotations.json#1", "annotations.json#2"],
    });
  });

  /*
   * A set split in two: the new file was said to be without what it never had, and given
   * that too, as the answer said to, each was online twice (2027-01-01).
   */
  it("gives one put in another set a number there, and its own again as it goes back", () => {
    const second = `${PLACE.folder}annotations-2.json`;
    const [one, two, three] = numberedIn(FILE, 1, 2, 3).items;
    for (const numbered of [{ [FILE]: 3 }, undefined]) {
      const split = filed(
        [pageOf(FILE, one, two), pageOf(MADE, three)],
        numbered,
      );
      expect(split.ids).toEqual({
        "annotations.json": ["annotations.json#1", "annotations.json#2"],
        "annotations-2.json": ["annotations-2.json#1"],
      });
      expect(split.files.map(({ missing }) => missing)).toEqual([
        [3],
        undefined,
      ]);
      expect(itemsOf(split.files[1].json)[0].via).toBe(`${FILE}#3`);
      expect(split.layout.numbered).toEqual({
        [FILE]: { last: 3, without: [3] },
        [second]: 1,
      });
      // What the layout says of the first goes on saying it, and nothing of the second's.
      const [first, other] = (split.layout as any).root.annotations;
      expect([first.id, other.id]).toEqual([FILE, second]);
      const back = filed(
        { ...first, items: [...first.items, ...other.items] },
        split.layout.numbered,
      );
      expect(back.ids).toEqual({
        "annotations.json": [1, 2, 3].map((at) => `annotations.json#${at}`),
      });
      // It says where else it has been, and never that it came from itself.
      expect(itemsOf(back.files[0].json)[2].via).toBe(`${second}#1`);
      expect([back.off, back.files[0].missing]).toEqual([
        ["annotations-2.json"],
        undefined,
      ]);
    }
    // And after a move, it says both the addresses it had, and goes back to either.
    const street = placeAt("nulib/street");
    const THERE = `${street.folder}annotations.json`;
    const moved = filed(numberedIn(FILE, 1, 2), { [FILE]: 2 }, street);
    const [first, other] = itemsOf(moved.files[0].json);
    expect([first.via, other.via]).toEqual([`${FILE}#1`, `${FILE}#2`]);
    const apart = filed(
      [pageOf(THERE, first), pageOf(MADE, other)],
      moved.layout.numbered,
      street,
    );
    const [alone] = itemsOf(apart.files[1].json);
    expect([alone.id, alone.via]).toEqual([
      `${street.folder}annotations-2.json#1`,
      [`${FILE}#2`, `${THERE}#2`],
    ]);
    for (const [place, file, other] of [
      [street, THERE, FILE],
      [PLACE, FILE, THERE],
    ] as const) {
      const together = filed(
        pageOf(file, ...itemsOf(apart.files[0].json), alone),
        apart.layout.numbered,
        place,
      );
      const last = itemsOf(together.files[0].json)[1];
      expect([last.id, last.via]).toEqual([
        `${file}#2`,
        [`${other}#2`, `${street.folder}annotations-2.json#1`],
      ]);
    }
    // One that came back while another has its number there takes the next, as ever.
    const twice = { ...annotation(`${second}#1`, "Again"), via: `${FILE}#3` };
    for (const items of [
      [three, twice],
      [twice, three],
    ])
      expect(
        filed({ ...pageOf(FILE), items }, { [FILE]: 3 }).ids[
          "annotations.json"
        ],
      ).toEqual(
        items.map((each) => `annotations.json#${each === three ? 3 : 4}`),
      );
  });

  /*
   * A cloud's page was taken out, and a mast put in a page of its own took its file, and its
   * number; and so, in a set that went to one place and back, did one added in the other
   * (2027-01-01).
   */
  it("gives no number a file has given to one that is moved into it", () => {
    const second = `${PLACE.folder}annotations-2.json`;
    const third = `${PLACE.folder}annotations-3.json`;
    const [one, two] = numberedIn(FILE, 1, 2).items;
    for (const [kept, said] of [
      [2, ["annotations-2.json"]],
      [off(2), []],
      // Each of them taken out before, there is nothing more to say of it.
      [{ last: 2, without: [1, 2] }, []],
    ] as const) {
      const split = filed([pageOf(FILE, one), pageOf(MADE, two)], {
        [FILE]: 2,
        [second]: kept as any,
      });
      expect(split.ids).toEqual({
        "annotations.json": ["annotations.json#1"],
        "annotations-3.json": ["annotations-3.json#1"],
      });
      expect(split.off).toEqual(said);
      expect(split.layout.numbered).toEqual({
        [FILE]: { last: 2, without: [2] },
        [second]: { ...(typeof kept === "object" && kept), ...off(2) },
        [third]: 1,
      });
    }
  });

  /*
   * A page kept at two addresses, or tried at one and put at the other. The mast was added
   * at the harbor, its fourth; taken out on the street, a flag was the fourth there; and
   * back at the harbor the flag had the address that the mast had been cited by. So had a
   * set that was made on the street, and never at the harbor, its first three (2027-01-01).
   */
  it("gives no number a file has given to one that comes from another place", () => {
    const street = placeAt("nulib/street");
    const THERE = `${street.folder}annotations.json`;
    const idsOf = (page: object) =>
      itemsOf(page as any).map(({ id, body }) => [body.value, id]);
    /** The layout's one set, changed as `change` has it, exported for a place. */
    const then = (
      { layout }: { layout: Layout },
      place: Place,
      change = (items: any[]) => items,
    ) => {
      const page = (layout as any).root.annotations;
      return filed(
        { ...page, items: change(page.items) },
        layout.numbered,
        place,
      );
    };
    const first = filed(conversation("Hull", "Oars", "Sail"));
    const mast = then(first, street, (items) => [
      ...items,
      annotation("new", "Mast"),
    ]);
    const flag = then(mast, PLACE, (items) => [
      ...items.slice(0, 3),
      annotation("new", "Flag"),
    ]);
    const back = then(flag, street);
    expect(idsOf(back.files[0].json)).toEqual([
      ["Hull", `${THERE}#1`],
      ["Oars", `${THERE}#2`],
      ["Sail", `${THERE}#3`],
      ["Flag", `${THERE}#5`],
    ]);
    expect(itemsOf(back.files[0].json)[3].via).toBe(`${FILE}#4`);
    // What was cited there is said to be gone, once, and each is what it was ever after.
    expect(back.files[0].missing).toEqual([4]);
    const again = then(then(back, PLACE), street);
    expect(idsOf(again.files[0].json)).toEqual(idsOf(back.files[0].json));
    expect(again.files[0].missing).toBeUndefined();

    // A set in the place of this one, made for another address first.
    const tried = filed(
      conversation("Flag", "Knot"),
      first.layout.numbered,
      street,
    );
    expect(tried.ids).toEqual({
      "annotations.json": ["annotations.json#1", "annotations.json#2"],
    });
    const put = then(tried, PLACE);
    expect(put.ids).toEqual({
      "annotations-2.json": ["annotations-2.json#1", "annotations-2.json#2"],
    });
    // The page there has gone without the first, and so has the one here.
    expect([tried.off, put.off]).toEqual([[FILE], ["annotations.json"]]);
    expect(then(put, PLACE).off).toEqual([]);
  });

  /*
   * Two pages, each with a set, and each set an `annotations.json` where it was made. Put
   * together at one address, the second is `annotations-2.json` there; and where that page
   * went to the other's, it was so there too, the file that people had cited left as it was,
   * which no change would reach again (2027-01-01).
   */
  it("gives a set its own file again as it goes back, whatever it was called since", () => {
    const street = placeAt("nulib/street");
    const THERE = `${street.folder}annotations.json`;
    const second = `${PLACE.folder}annotations-2.json`;
    const numbered = { [FILE]: 2, [THERE]: 2 };
    const both = filed(
      [numberedIn(FILE, 1, 2), numberedIn(THERE, 1, 2)],
      numbered,
    );
    const pages = (both.layout as any).root.annotations;
    expect(Object.keys(both.ids)).toEqual([
      "annotations.json",
      "annotations-2.json",
    ]);
    const alone = filed(pages[1], both.layout.numbered, street);
    expect(alone.ids).toEqual({
      "annotations.json": ["annotations.json#1", "annotations.json#2"],
    });
    // The other is said to be off it, by where it is, and the page's own file to be on it.
    expect(alone.off).toEqual([FILE]);
    expect(alone.layout.numbered).toEqual({
      [FILE]: away(2),
      [second]: away(2),
      [THERE]: 2,
    });
    // And with both there, each has its own, in either order.
    for (const each of [pages, [...pages].reverse()]) {
      const { files, ids } = filed(each, both.layout.numbered, street);
      expect(ids).toEqual({
        "annotations.json": ["annotations.json#1", "annotations.json#2"],
        "annotations-2.json": ["annotations-2.json#1", "annotations-2.json#2"],
      });
      const [back] = files.filter(({ path }) => path === "annotations.json");
      expect(itemsOf(back.json)[0].via).toBe(`${second}#1`);
    }
  });

  /*
   * One annotation of the set that was online there, put in another: that set took the file,
   * and the rest of the first, which had been cited, went to a second one (2027-01-01).
   */
  it("gives a file back to the set that has the most of what was in it", () => {
    const street = placeAt("nulib/street");
    const [a, b] = [1, 2].map((at) =>
      at > 1
        ? `${street.folder}annotations-2.json`
        : `${street.folder}annotations.json`,
    );
    const was = (id: string, at: number) => ({
      ...annotation(id, `Number ${at}`),
      via: `${FILE}#${at}`,
    });
    const numbered = { [FILE]: away(3), [a]: 3, [b]: 3 };
    for (const [own, came, kept] of [
      [
        pageOf(a, ...numberedIn(a, 1, 2).items, was(`${a}#3`, 3)),
        pageOf(b, was(`${b}#1`, 1), was(`${b}#2`, 2)),
        [1, 2],
      ],
      // Of as many, it is the one that has the least besides.
      [
        pageOf(a, ...numberedIn(a, 1, 2).items, was(`${a}#3`, 3)),
        pageOf(b, was(`${b}#1`, 1)),
        [1],
      ],
    ] as [object, object, number[]][])
      for (const pages of [
        [own, came],
        [came, own],
      ]) {
        const { ids, files } = filed(pages, numbered as Layout["numbered"]);
        expect(ids["annotations.json"]).toEqual(
          kept.map((at) => `annotations.json#${at}`),
        );
        expect(
          files.find(({ path }) => path === "annotations.json")!.missing,
        ).toEqual([1, 2, 3].filter((at) => !kept.includes(at)));
      }
  });

  it("gives a set that comes back the file it had as it left, before one from earlier", () => {
    const street = placeAt("nulib/street");
    const second = `${PLACE.folder}annotations-2.json`;
    // All three were in the first file here, and then in the second, as the page left.
    const page = pageOf(
      `${street.folder}annotations-2.json`,
      ...[1, 2, 3].map((at) => ({
        ...annotation(`${street.folder}annotations-2.json#${at}`, `${at}`),
        via: [`${FILE}#${4 - at}`, `${second}#${at}`],
      })),
    );
    const numbered = { [FILE]: off(3), [second]: away(3) };
    const back = filed(page, numbered as Layout["numbered"]);
    expect(back.ids).toEqual({
      "annotations-2.json": [1, 2, 3].map((at) => `annotations-2.json#${at}`),
    });
    expect(back.off).toEqual([]);
  });

  /*
   * A page went to another address, and its annotations were taken off it there. Put at the
   * first again, where they were online still, it took their place with no word of them: as
   * it had gone from there, they were marked as said (2027-01-01).
   */
  it("says what a page that comes back is without, of what it had there", () => {
    const street = placeAt("nulib/street");
    const first = filed(numberedIn(FILE, 1, 2, 3));
    const there = published(first.layout, street);
    expect(there.off).toEqual([]);
    const bare = (layout: Layout) => {
      const { annotations, ...root } = (layout as any).root;
      expect(annotations).toBeDefined();
      return { ...layout, root } as Layout;
    };
    const without = published(bare(there.layout), street);
    expect(without.off).toEqual(["annotations.json"]);
    const back = published(without.layout, PLACE);
    expect(back.off).toEqual(["annotations.json"]);
    expect(back.layout.numbered).toEqual({
      [FILE]: off(3),
      [`${street.folder}annotations.json`]: off(3),
    });
    // Once in each place, wherever it goes then.
    for (const place of [PLACE, street])
      expect(published(back.layout, place).off).toEqual([]);
    // So is it where another set comes back in their place, which has a file of its own.
    const other = filed(conversation("Mast"), without.layout.numbered);
    expect([other.off, other.ids]).toEqual([
      ["annotations.json"],
      { "annotations-2.json": ["annotations-2.json#1"] },
    ]);
  });

  /*
   * A person's own Manifest, with their annotations on its Canvas: as their page went to
   * another address, they were said to be on it no more, though it still showed them
   * (2027-01-01).
   */
  it("says nothing of what a page that moved has still in its own Manifest", () => {
    const street = placeAt("nulib/street");
    const work = (page?: object) => ({
      id: "https://example.org/walk/manifest.json",
      type: "Manifest",
      items: [
        {
          ...canvas("https://example.org/walk/canvas/1"),
          height: 10,
          width: 10,
          items: [],
          ...(page && { annotations: [page] }),
        },
      ],
    });
    for (const page of [
      { id: FILE, type: "AnnotationPage" },
      numberedIn(FILE, 1, 2),
    ]) {
      const at = (whole: object, layout: object, place: Place) =>
        published({ ...showing(whole), ...layout } as Layout, place);
      const here = at(work(page), { numbered: { [FILE]: 2 } }, PLACE);
      const moved = published(here.layout, street);
      expect([here.off, moved.off]).toEqual([[], []]);
      // Once it has them no more, it is said, by where they are.
      const { numbered } = moved.layout;
      const gone = at(work(), { numbered }, street);
      expect(gone.off).toEqual([FILE]);
      expect(published(gone.layout, street).off).toEqual([]);
    }
  });

  it("makes one file of two sets put together, where the layout has their numbers", () => {
    const second = `${PLACE.folder}annotations-2.json`;
    const both = pageOf(
      MADE,
      ...numberedIn(FILE, 1, 2).items,
      ...numberedIn(second, 1).items,
    );
    const { ids, off, files } = filed(both, { [FILE]: 2, [second]: 1 });
    expect(ids).toEqual({
      "annotations.json": [1, 2, 3].map((at) => `annotations.json#${at}`),
    });
    expect(off).toEqual(["annotations-2.json"]);
    expect(itemsOf(files[0].json)[2].via).toBe(`${second}#1`);
  });

  it("moves a set as one, and takes what is split from it as it goes for another", () => {
    const street = placeAt("nulib/street");
    const [one, two] = numberedIn(FILE, 1, 2).items;
    for (const pages of [
      [pageOf(MADE, two), pageOf(FILE, one)],
      [pageOf(FILE, one), pageOf(MADE, two)],
    ]) {
      const { files, ids, layout } = filed(pages, { [FILE]: 2 }, street);
      expect(ids).toEqual({
        "annotations.json": ["annotations.json#1"],
        "annotations-2.json": ["annotations-2.json#1"],
      });
      expect(
        Object.fromEntries(files.map(({ path, missing }) => [path, missing])),
      ).toEqual({ "annotations.json": [2], "annotations-2.json": undefined });
      // What is online where it was stays so, and no other set is to take its place.
      expect(layout.numbered).toEqual({
        [FILE]: away(2),
        [`${street.folder}annotations.json`]: { last: 2, without: [2] },
        [`${street.folder}annotations-2.json`]: 1,
      });
    }
    // One given back by the address it had before is no reason for the rest to go elsewhere.
    const THERE = `${street.folder}annotations.json`;
    const rest = from(FILE, numberedIn(THERE, 2, 3)).items;
    const again = filed(pageOf(THERE, one, ...rest), {
      [FILE]: 3,
      [THERE]: { last: 3, without: [1] },
    });
    expect(again.ids).toEqual({
      "annotations.json": [1, 2, 3].map((at) => `annotations.json#${at}`),
    });
  });

  /*
   * A long set goes to another address a half at a time, as an answer says to: the second
   * was said to be without the first half, which is in the file before it (2027-01-01).
   */
  it("counts as gone nothing that the other half of a set has, where it moved by halves", () => {
    const street = placeAt("nulib/street");
    const THERE = `${street.folder}annotations.json`;
    const first = filed(numberedIn(FILE, 1, 2), { [FILE]: 5 }, street);
    expect(first.files[0].missing).toEqual([[3, 5]]);
    const { numbered } = first.layout;
    const missing = (page: object, kept = numbered) =>
      filed([THERE, page], kept, street).files.map((each) => [
        each.path,
        each.missing,
      ]);
    const rest = rewritten(numberedIn(FILE, 3, 4, 5));
    expect(missing(rest)).toEqual([["annotations-2.json", undefined]]);
    expect(missing(rewritten(rest, fresh))).toEqual([
      ["annotations-2.json", undefined],
    ]);
    // One that neither has is gone, and so is any where that file is another set's.
    expect(missing(rewritten(numberedIn(FILE, 3, 5)))).toEqual([
      ["annotations-2.json", [4]],
    ]);
    expect(missing(rest, { [FILE]: 5, [THERE]: 9 })).toEqual([
      ["annotations-2.json", [1, 2]],
    ]);
    // Nor is it so of one that had a file there already, whose numbers are its own.
    const SECOND = `${street.folder}annotations-2.json`;
    const [third] = numberedIn(FILE, 3).items;
    expect(
      missing(pageOf(FILE, { ...third, via: `${SECOND}#1` }), {
        [FILE]: 3,
        [THERE]: { last: 3, without: [1, 3] },
        [SECOND]: 2,
      }),
    ).toEqual([["annotations-2.json", [2]]]);
  });

  /*
   * A page went to another address with one of its two sets, and a person who took the old
   * one down then lost the other, which no word had said was not with it (2027-01-01).
   */
  it("says of a page that goes to another place which set did not go with it", () => {
    const street = placeAt("nulib/street");
    const second = `${PLACE.folder}annotations-2.json`;
    const { layout } = filed(
      ["A", "B"].map((each) => ({ ...conversation(each), id: each })),
    );
    const [a, b] = (layout as any).root.annotations;
    const moved = filed(a, layout.numbered, street);
    expect(moved.off).toEqual([second]);
    expect(moved.layout.numbered).toEqual({
      [FILE]: away(1),
      [second]: away(1),
      [`${street.folder}annotations.json`]: 1,
    });
    expect(
      filed(moved.files[0].json, moved.layout.numbered, street).off,
    ).toEqual([]);
    // Not of one that is in another set there, nor of any where all went.
    const both = { ...a, items: [...a.items, ...b.items] };
    for (const pages of [both, [a, b], [pageOf(MADE, b.items[0]), a]])
      expect(filed(pages, layout.numbered, street).off).toEqual([]);
    // Nor of one whose annotations were all taken out before.
    const emptied = { ...layout.numbered, [second]: { last: 1, without: [1] } };
    expect(filed(a, emptied, street).off).toEqual([]);
    /*
     * But it is where one annotation here was in that set once, or is now, and the rest of
     * it are not: one put in the other set had it taken for the set itself (2027-01-01).
     */
    const [one, two] = numberedIn(second, 1, 2).items;
    const kept = { [FILE]: 2, [second]: { last: 2, without: [1] } };
    const once = {
      ...annotation(`${FILE}#2`, "Once there"),
      via: `${second}#1`,
    };
    for (const [page, numbered] of [
      [pageOf(FILE, a.items[0], once), kept],
      [pageOf(FILE, a.items[0], one), { [FILE]: 1, [second]: 2 }],
    ] as const)
      expect(filed(page, numbered, street).off).toEqual([second]);
    expect(
      filed(
        pageOf(FILE, a.items[0], one, two),
        { [FILE]: 1, [second]: 2 },
        street,
      ).off,
    ).toEqual([]);
    // And of a colleague's copy, whose annotations have numbers of no one's here.
    expect(filed(a, { [FILE]: 1, [second]: 0 }, street).off).toEqual([second]);
  });

  it("says a set is off the page though another annotation there answers one of it", () => {
    const second = `${PLACE.folder}annotations-2.json`;
    const reply = {
      ...annotation("r", "Is it?", `${second}#1`),
      motivation: "replying",
    };
    const page = pageOf(FILE, ...numberedIn(FILE, 1).items, reply);
    const numbered = { [FILE]: 1, [second]: 2 };
    expect(filed(page, numbered).off).toEqual(["annotations-2.json"]);
    // Nor is its name another's, as the answer is to what is online there.
    expect(Object.keys(filed([page, conversation("Mine")]).ids)).toEqual([
      "annotations.json",
      "annotations-3.json",
    ]);
    // One that a Manifest given whole names as its own is read there, and is on the page.
    const work = {
      id: "https://example.org/walk/manifest.json",
      type: "Manifest",
      items: [
        {
          id: "https://example.org/walk/canvas/1",
          type: "Canvas",
          height: 10,
          width: 10,
          items: [],
          annotations: [{ id: second, type: "AnnotationPage" }],
        },
      ],
    };
    expect(
      published(
        { ...showing(work), numbered: { [second]: 2 } } as Layout,
        PLACE,
      ).off,
    ).toEqual([]);
  });

  /*
   * A set given back by its address, as the answer said to, was kept as one with nothing
   * left in it: with one of its annotations lost after that, or all of them, no word said so
   * (2027-01-01).
   */
  it("knows again what a set has once it is back on the page", () => {
    const second = `${PLACE.folder}annotations-2.json`;
    const a = numberedIn(FILE, 1);
    const left = filed(a, {
      [FILE]: 1,
      [second]: { last: 3, without: [1] },
    });
    expect([left.off, left.layout.numbered]).toEqual([
      ["annotations-2.json"],
      { [FILE]: 1, [second]: off(3, { without: [1] }) },
    ]);
    const named = filed([a, second], left.layout.numbered);
    expect(named.layout.numbered).toEqual({
      [FILE]: 1,
      [second]: { last: 3, without: [1] },
    });
    expect(filed(a, named.layout.numbered).off).toEqual(["annotations-2.json"]);
    // Given whole, with one lost, whether its address was given back before or not.
    for (const { layout } of [left, named]) {
      const back = filed([a, numberedIn(second, 2)], layout.numbered);
      expect(back.files.map(({ missing }) => missing)).toEqual([
        undefined,
        [3],
      ]);
      // And none of them, it is another set, for the export to refuse.
      const [, others] = filed(
        [a, { ...conversation("New"), id: second }],
        layout.numbered,
      ).files;
      expect(others).toMatchObject({ anew: true, missing: [2, 3] });
    }
  });

  /*
   * With the third taken out, an assistant that added one wrote the next number itself: it
   * had the address the third was cited by, and nothing said so (2027-01-01).
   */
  it("says which number is there again by its `id` alone", () => {
    const numbered = { [FILE]: { last: 3, without: [3] } };
    const again = (page: object, kept: Layout["numbered"] = numbered) => {
      const { files, layout } = filed(page, kept);
      return [files[0].again, layout.numbered?.[FILE]];
    };
    expect(again(numberedIn(FILE, 1, 2, 3))).toEqual([[3], 3]);
    // It is said once, and not of one that says it was there, put in another set and back.
    expect(again(numberedIn(FILE, 1, 2, 3), { [FILE]: 3 })).toEqual([
      undefined,
      3,
    ]);
    const other = `${PLACE.folder}annotations-2.json#1`;
    const back = { ...annotation(other, "Back"), via: `${FILE}#3` };
    expect(again(pageOf(FILE, ...numberedIn(FILE, 1, 2).items, back))).toEqual([
      undefined,
      3,
    ]);
  });

  /*
   * Where a page is from is a colleague's credit, which IIIF lets be said as a resource with
   * an `id`. Two of three said so lost it from what was published (2027-01-01).
   */
  it("keeps what an annotation says of where it came from as it says it", () => {
    const source = (at: number) => ({
      id: `https://iiif.harbor-museum.org/anno/${at}`,
      type: "Annotation",
      creator: "Jane Doe",
    });
    const text = "https://iiif.harbor-museum.org/anno/3";
    const viaOf = (via: unknown, id = "new") =>
      itemsOf(
        filed(pageOf(MADE, { ...annotation(id, "A sail"), via })).files[0].json,
      )[0].via;
    for (const via of [source(1), [text, source(1)], text, [source(1), 7]])
      expect(viaOf(via)).toEqual(via);
    const WAVES = "https://nulib.github.io/waves/annotations.json#1";
    expect(viaOf(source(1), WAVES)).toEqual([source(1), WAVES]);
    // Said already, in either form, it is said once, and never that it came from itself.
    expect(viaOf({ id: WAVES }, WAVES)).toEqual({ id: WAVES });
    expect(viaOf([{ id: `${FILE}#1` }, text])).toEqual(text);
  });

  /*
   * A URN is what a tool writes of a page that is nowhere yet: the person's own was said to
   * be a copy of somebody else's, and the next one went in a second file (2027-01-01).
   */
  it("takes a page whose id is no web address for the person's own", () => {
    const made = {
      ...conversation("A", "B"),
      id: "urn:uuid:1b4e28ba-2fa1-11d2-883f-0016d3cca427",
    };
    expect(isTheirs(made, beside(made))).toBe(true);
    const [file] = filed(made).files;
    expect([file.json.id, file.json.via, file.from]).toEqual([
      FILE,
      undefined,
      undefined,
    ]);
  });

  /*
   * A curator's page, in one place and then in another as a name was put right, said it was
   * a copy of the person's own first try, and named her no more (2027-01-01).
   */
  it("says whose a copy is wherever it goes", () => {
    const theirs = pageOf(MUSEUM, annotation(`${MUSEUM}/a`, "A sail"));
    const first = filed(theirs);
    expect(first.layout.numbered).toEqual({ [FILE]: 0 });
    const moved = published(first.layout, placeAt("nulib/street"));
    expect([moved.files[0].json.via, moved.files[0].from]).toEqual([
      MUSEUM,
      undefined,
    ]);
    // Back again, it is where it was: nobody else's set took its place, nor does it here.
    const back = published(moved.layout, PLACE);
    expect([back.files[0].path, back.files[0].json.via]).toEqual([
      "annotations.json",
      MUSEUM,
    ]);
    const hers = { ...numberedIn(COLLEAGUE, 1), via: MUSEUM };
    expect(Object.keys(filed(hers, { [FILE]: off(0) }).ids)).toEqual([
      "annotations-2.json",
    ]);
  });

  /*
   * A curator's page, off the person's own, was said to stay online as it was, at every
   * export after, and the next set a person made was written over it (2027-01-01).
   */
  it("says once that a copy is off the page, and gives its file to no other set", () => {
    const second = `${PLACE.folder}annotations-2.json`;
    const alone = filed([], { [FILE]: 0 });
    expect([alone.off, alone.layout.numbered]).toEqual([
      ["annotations.json"],
      { [FILE]: off(0) },
    ]);
    expect(filed([], alone.layout.numbered).off).toEqual([]);
    const mine = filed(conversation("Mine"), alone.layout.numbered);
    expect([mine.off, mine.ids]).toEqual([
      [],
      { "annotations-2.json": ["annotations-2.json#1"] },
    ]);
    expect(mine.layout.numbered).toEqual({ [FILE]: off(0), [second]: 1 });
  });

  /*
   * A colleague's page that was itself a copy said where that one came from, so it went
   * online as the person's own, with no word that it was hers (2027-01-01).
   */
  it("says of a copy of a copy where it was taken from", () => {
    const hers = { ...numberedIn(COLLEAGUE, 1), via: MUSEUM };
    const { files, layout } = filed(hers);
    expect([files[0].from, files[0].json.via]).toEqual([COLLEAGUE, COLLEAGUE]);
    // Once, as the file says it from then on.
    const [again] = published(layout, PLACE).files;
    expect([again.from, again.json.via]).toEqual([undefined, COLLEAGUE]);
  });

  /*
   * A layout that had lost the first of two sets, and had another added: that took the
   * first's name, and its file the place of the one online, unsaid (2027-01-01).
   */
  it("gives no new file the name of one before those it knows", () => {
    const second = `${PLACE.folder}annotations-2.json`;
    const filesOf = (each: object, numbered: Record<string, number>) =>
      Object.keys(filed([numberedIn(second, 1), each], numbered).ids).sort();
    for (const each of [conversation("Mine"), numberedIn(COLLEAGUE, 1)])
      expect(filesOf(each, { [second]: 3 })).toEqual([
        "annotations-2.json",
        "annotations-3.json",
      ]);
    // One whose last number it has is there for a person's own to go on in.
    expect(filesOf(conversation("Mine"), { [FILE]: 2, [second]: 3 })).toEqual([
      "annotations-2.json",
      "annotations.json",
    ]);
    // And a name no export would give is none of them, however high it goes.
    const far = { [`${PLACE.folder}annotations-999999999.json`]: 1 };
    expect(filesOf(conversation("Mine"), far)).toEqual([
      "annotations-2.json",
      "annotations.json",
    ]);
  });

  it("keeps each file's last number for good, so a page gone and back has its own", () => {
    const { layout } = filed(numberedIn(FILE, 1, 2), { [FILE]: 5 });
    const street = placeAt("nulib/street");
    const there = published(layout, street);
    const THERE = `${street.folder}annotations.json`;
    const five = { last: 5, without: [[3, 5]] };
    expect(there.layout.numbered).toEqual({
      [FILE]: { ...five, away: true },
      [THERE]: five,
    });
    const page = (there.layout as any).root.annotations;
    const back = published(
      {
        ...there.layout,
        root: { annotations: { ...page, items: [...page.items, fresh] } },
      } as Layout,
      PLACE,
    );
    expect(itemsOf(back.files[0].json).map(({ id }) => id)).toEqual(
      [1, 2, 6].map((at) => `${FILE}#${at}`),
    );
  });

  /*
   * A set in a folder inside another is not in that one: with the page moved up to it, a
   * second set took the name, and the numbers, of the first there was (2027-01-01).
   */
  it("knows a folder inside a page's own for another place", () => {
    const inside = placeAt("nulib/prints/boats");
    const above = placeAt("nulib/prints");
    const names = ["annotations.json", "annotations-2.json"];
    const { layout } = filed(
      ["A", "B"].map((each) => ({ ...conversation(each), id: each })),
      undefined,
      inside,
    );
    const second = (layout as any).root.annotations[1];
    const up = filed(second, layout.numbered, above);
    expect(up.ids).toEqual({ [names[1]]: [`${names[1]}#1`] });
    const down = filed(up.files[0].json, up.layout.numbered, inside);
    expect(down.ids).toEqual({ [names[1]]: [`${names[1]}#1`] });
    // And one only named there is left behind by a page that moves up.
    const only = {
      ...beside(),
      root: { annotations: `${inside.folder}${names[0]}` },
      numbered: layout.numbered,
    } as unknown as Layout;
    expect(leftBefore({ ...only, site: above.kept })).toEqual([
      `${inside.folder}${names[0]}`,
    ]);
    expect(leftBefore({ ...only, site: inside.kept })).toEqual([]);
    // A colleague's, by the same name, is read where it is, wherever the page goes.
    expect(
      leftBefore({
        ...only,
        root: { annotations: COLLEAGUE },
        site: above.kept,
      } as unknown as Layout),
    ).toEqual([]);
  });

  /*
   * One corrected by its `id` alone was the whole of the file, and the last taken out left
   * its number to the next, with no word of either (2027-01-01).
   */
  it("says the highest number there is, where nothing says the last that was given", () => {
    const told = (annotations: object, numbered?: Layout["numbered"]) => {
      const [{ after, missing = [] }] = filed(annotations, numbered).files;
      return after && [after, missing];
    };
    expect(told(numberedIn(FILE, 2))).toEqual([2, [1]]);
    expect(told(rewritten(numberedIn(FILE, 1, 2)))).toEqual([2, []]);
    expect(told(rewritten(numberedIn(FILE, 1, 4), fresh))).toEqual([4, [2, 3]]);
    expect(told(numberedIn(FILE, 1, 999_999_999))).toEqual([
      999_999_999,
      [[2, 999_999_998]],
    ]);
    // Not where its layout's own file says it, nor of a set that has none there yet.
    expect(told(numberedIn(FILE, 2), { [FILE]: 3 })).toBeUndefined();
    expect(told(conversation("A"))).toBeUndefined();
    expect(told(numberedIn(COLLEAGUE, 2))).toBeUndefined();
  });
});

describe("isTheirs", () => {
  const page = conversation("The street");
  const exported = { ...page, id: FILE };
  const at = (site?: string, more: object = {}) =>
    ({ ...beside(exported), site, ...more }) as Layout;

  it("knows a page made in a conversation, and one exported for the layout's site", () => {
    expect(isTheirs(page, at())).toBe(true);
    expect(isTheirs({ ...page, id: undefined }, at())).toBe(true);
    expect(isTheirs(exported, at("nulib/corozal"))).toBe(true);
    expect(isTheirs(exported, at(PLACE.folder))).toBe(true);
    // And one for another page of theirs: at GitHub, the address is their name.
    expect(isTheirs(exported, at("nulib/another-page"))).toBe(true);
    // At an address, whose it is takes the layout's own word for its site.
    expect(isTheirs(exported, at())).toBe(false);
    expect(isTheirs(exported, at("jane-doe/corozal"))).toBe(false);
    expect(isTheirs(exported, at("no place at all"))).toBe(false);
  });

  it("knows one exported for another site, by the numbers its layout keeps", () => {
    const numbered = { [FILE]: 1 };
    for (const site of ["https://library.northwestern.edu/corozal/", undefined])
      expect(isTheirs(exported, at(site, { numbered }))).toBe(true);
    // Never another's of that name, beside the one that is theirs or in its place.
    for (const id of [MUSEUM.replace(/\/1$/, ".json"), COLLEAGUE]) {
      const another = { ...page, id };
      for (const own of [exported, FILE]) {
        const both = {
          ...beside(own as object, another),
          site: "nulib/corozal",
          numbered,
        } as Layout;
        expect(isTheirs(another, both)).toBe(false);
        expect(isTheirs(exported, both)).toBe(true);
      }
      expect(isTheirs(another, at("nulib/street", { numbered }))).toBe(false);
    }
  });

  it("leaves a library's page as it is, and what is no page of annotations", () => {
    const named = { ...page, items: undefined };
    for (const each of [
      { ...page, id: `${CANVAS}/annotations/1` },
      // A copy of one, in a folder of their own.
      { ...exported, via: `${CANVAS}/annotations/1` },
      { ...page, type: "AnnotationCollection" },
      // Only named: what it says is somewhere else.
      named,
      `${PLACE.folder}annotations.json`,
      undefined,
    ])
      expect(isTheirs(each, at("nulib/corozal"))).toBe(false);
  });

  it("says which may be, where the layout does not say whose its site is", () => {
    const online = numberedIn(FILE, 1);
    const second = `${PLACE.folder}annotations-2.json`;
    for (const [each, id] of [
      [online, FILE],
      // One a layout only names is told by its file's name, as an export gives it.
      [FILE, FILE],
      [second, second],
      [{ id: FILE, type: "AnnotationPage" }, FILE],
      // One that says it is a copy, whatever its file is called.
      [{ ...page, via: MUSEUM, id: FILE }, FILE],
      [
        { ...page, via: MUSEUM, id: `${PLACE.folder}sails.json` },
        `${PLACE.folder}sails.json`,
      ],
    ] as const)
      expect(maybeTheirs(each, at())).toBe(id);
    for (const [each, layout] of [
      // Its layout says it, either way.
      [online, at("nulib/corozal")],
      [online, at("jane-doe/boats")],
      // No export wrote these, and one has somebody else's.
      [page, at()],
      [pageOf(MUSEUM, annotation(`${MUSEUM}/a`, "A sail")), at()],
      [`${CANVAS}/annotations/1`, at()],
      [FILE, at("nulib/corozal")],
      // No layout can say that its files go there: a website's own front page.
      ["https://nulib.github.io/annotations.json", at()],
      [
        {
          ...page,
          via: MUSEUM,
          id: "https://nulib.github.io/annotations.json",
        },
        at(),
      ],
      [{ ...page, via: MUSEUM, id: "urn:uuid:7" }, at()],
      [undefined, at()],
    ] as const)
      expect([each, maybeTheirs(each, layout)]).toEqual([each, undefined]);
  });
});
