import { describe, expect, it } from "vitest";
import { loadAnnotationSets } from "../../src/core/annotation-collection";
import { parseAnnotationTarget } from "../../src/core/annotations";
import { buildContentState } from "../../src/core/content-state";
import {
  DESCRIPTIVE as LONE_CANVAS,
  isLoneCanvas,
  loadContent,
} from "../../src/core/load";
import { selectStart } from "../../src/core/selectors";
import {
  decodeContentState,
  resolveContentState,
} from "../../src/core/content-state-reader";
import { MOST_GATHERED, encodeContentState, type Issue } from "./engine";
import {
  CONVERSATION_PAGE,
  DESCRIPTIVE,
  MOST_TEXT,
  PAGE_GOES,
  addedTo,
  alreadyIn,
  annotationOf,
  firstWords,
  fragmentOf,
  noPlaces,
  noStart,
  pageOf,
  placeAt,
  placeOf,
  placesOf,
  sizedOf,
  startOf,
  startingAt,
  stateOf,
  type Places,
} from "./places";

const ADDRESS = "https://iiif.example.org/works/abc/manifest.json";
const VIDEO = `${ADDRESS}/canvas/1`;
const PAGE = `${ADDRESS}/canvas/2`;

/** A video, 480 by 360 and 572 seconds long, and a page of a book. */
const MANIFEST = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: ADDRESS,
  type: "Manifest",
  label: { en: ["A video and a page"] },
  items: [
    { id: VIDEO, type: "Canvas", width: 480, height: 360, duration: 572.034 },
    { id: PAGE, type: "Canvas", width: 800, height: 1000 },
  ],
};

const PLACES = placesOf(MANIFEST, ADDRESS);

/** What paints a PDF, whole or with something beside it. */
const FILE = { id: `${ADDRESS}/report.pdf`, format: "application/pdf" };
const painting = (...bodies: object[]) => [
  {
    type: "AnnotationPage",
    items: bodies.map((body) => ({
      type: "Annotation",
      motivation: "painting",
      body,
      target: REPORT,
    })),
  },
];
const REPORT = `${ADDRESS}/canvas/report`;
/** A report, its Canvas a PDF's, after a page of a book. */
const WITH_PDF = {
  ...MANIFEST,
  items: [
    MANIFEST.items[1],
    {
      id: REPORT,
      type: "Canvas",
      width: 612,
      height: 792,
      items: painting({ ...FILE, type: "Text" }),
    },
  ],
};
const PDFS = placesOf(WITH_PDF, ADDRESS);

/** A place checked, with what was said of it. */
const placed = (given: unknown, places: Places = PLACES) => {
  const issues: Issue[] = [];
  return { place: placeOf(given, "at", places, issues), issues };
};

describe("what a resource gives a place to be in", () => {
  it("reads a Manifest's Canvases, with the sizes a place is checked against", () => {
    expect(PLACES).toEqual({
      type: "Manifest",
      manifest: ADDRESS,
      containers: [
        {
          id: VIDEO,
          type: "Canvas",
          width: 480,
          height: 360,
          duration: 572.034,
        },
        { id: PAGE, type: "Canvas", width: 800, height: 1000 },
      ],
    });
    expect(noPlaces(PLACES)).toBeUndefined();
  });

  it("reads them from where the Manifest was read, whatever id it gives itself", () => {
    const read = "https://iiif.example.org/works/abc/manifest";
    expect(placesOf(MANIFEST, read).manifest).toBe(read);
  });

  it("reads Presentation 2's by their own names", () => {
    const places = placesOf(
      {
        "@context": "http://iiif.io/api/presentation/2/context.json",
        "@id": ADDRESS,
        "@type": "sc:Manifest",
        sequences: [
          {
            "@type": "sc:Sequence",
            canvases: [
              { "@id": VIDEO, "@type": "sc:Canvas", width: 600, height: 900 },
            ],
          },
        ],
      },
      ADDRESS,
    );
    expect(places.containers).toEqual([
      { id: VIDEO, type: "Canvas", width: 600, height: 900 },
    ]);
  });

  it("reads Presentation 4's Timelines and Scenes with what each has", () => {
    const places = placesOf(
      {
        "@context": "http://iiif.io/api/presentation/4/context.json",
        id: ADDRESS,
        type: "Manifest",
        items: [
          { id: `${ADDRESS}/timeline`, type: "Timeline", duration: 60 },
          { id: `${ADDRESS}/scene`, type: "Scene" },
          // Nothing a place can be in: a Range, a thing with no id.
          { id: `${ADDRESS}/range`, type: "Range" },
          { type: "Canvas", width: 10, height: 10 },
        ],
      },
      ADDRESS,
    );
    expect(places.containers).toEqual([
      { id: `${ADDRESS}/timeline`, type: "Timeline", duration: 60 },
      { id: `${ADDRESS}/scene`, type: "Scene" },
    ]);
  });

  it("knows a Canvas that paints a PDF, as Clover does, in any version", () => {
    const pdf = (json: unknown) =>
      placesOf(json, ADDRESS).containers.map((container) => container.pdf);
    expect(pdf(WITH_PDF)).toEqual([undefined, true]);
    const canvas = WITH_PDF.items[1];
    // One of a Choice; never beside a picture, nor one only to download.
    expect(
      pdf({
        ...MANIFEST,
        items: [
          {
            ...canvas,
            items: painting({ type: "Choice", items: [FILE, FILE] }),
          },
          {
            ...canvas,
            items: painting(FILE, { id: `${ADDRESS}/1.jpg`, type: "Image" }),
          },
          { ...canvas, items: [], rendering: [FILE] },
        ],
      }),
    ).toEqual([true, undefined, undefined]);
    const version2 = (resource: object) => ({
      "@context": "http://iiif.io/api/presentation/2/context.json",
      "@id": ADDRESS,
      "@type": "sc:Manifest",
      sequences: [
        {
          canvases: [
            { "@id": REPORT, "@type": "sc:Canvas", images: [{ resource }] },
          ],
        },
      ],
    });
    expect(
      pdf(
        version2({
          "@id": FILE.id,
          "@type": "dctypes:Text",
          format: "application/pdf",
        }),
      ),
    ).toEqual([true]);
    // A picture an image server makes of a PDF's page, under the file's own format.
    expect(
      pdf(
        version2({
          "@id": `${ADDRESS}/full/full/0/default.jpg`,
          "@type": "dctypes:Image",
          format: "application/pdf",
          service: {
            "@id": ADDRESS,
            profile: "http://iiif.io/api/image/2/level2.json",
          },
        }),
      ),
    ).toEqual([undefined]);
  });

  it("takes a Canvas given by itself as the one place", () => {
    const places = placesOf(MANIFEST.items[1], PAGE);
    expect(places).toEqual({
      type: "Canvas",
      containers: [{ id: PAGE, type: "Canvas", width: 800, height: 1000 }],
    });
  });

  it("says why a resource has no place to name, in figures and IIIF's names alone", () => {
    expect(
      noPlaces(
        placesOf({ id: ADDRESS, type: "Collection", items: [] }, ADDRESS),
      ),
    ).toBe(
      "A place is in a Manifest's Canvases, and this resource is a Collection: give one of its Manifests as the resource.",
    );
    expect(
      noPlaces(placesOf({ id: ADDRESS, type: "Manifest", items: [] }, ADDRESS)),
    ).toBe(
      "This Manifest lists no Canvases, so there is no place in it to name.",
    );
    expect(
      noPlaces(placesOf({ id: ADDRESS, type: "AnnotationPage" }, ADDRESS)),
    ).toBe(
      "A place is in a Manifest's Canvases, and these annotations name no Manifest, or several: give the one it is in as the resource, and them in a layout, as the `annotations` of its `root` or of its Viewer's `props`.",
    );
  });
});

describe("where a resource says to begin", () => {
  const starting = (start: unknown) => ({ ...MANIFEST, start });

  it("is the container its start names, by itself or as a SpecificResource's source", () => {
    for (const start of [
      { id: PAGE, type: "Canvas" },
      { id: `${PAGE}#xywh=0,0,10,10`, type: "Canvas" },
      { type: "SpecificResource", source: { id: PAGE, type: "Canvas" } },
      { type: "SpecificResource", source: PAGE },
    ])
      expect(startOf(starting(start), PLACES)?.container.id).toBe(PAGE);
  });

  it("is told from a part of it, as Clover reads a region, a time or a page in its start", () => {
    const within = (selector?: unknown) => ({
      type: "SpecificResource",
      source: { id: PAGE, type: "Canvas" },
      ...(selector !== undefined && { selector }),
    });
    for (const [start, part] of [
      [{ id: PAGE, type: "Canvas" }, false],
      [within(), false],
      [{ id: `${PAGE}#t=42`, type: "Canvas" }, true],
      [within({ type: "FragmentSelector", value: "xywh=0,0,10,10" }), true],
      [within({ type: "PointSelector", t: 120.5 }), true],
      [within({ type: "FragmentSelector", value: "page=131" }), true],
    ] as const)
      expect(startOf(starting(start), PLACES)?.part).toBe(part);
  });

  it("is Presentation 2's startCanvas, of its first Sequence", () => {
    const version2 = {
      "@type": "sc:Manifest",
      sequences: [{ startCanvas: PAGE }, { startCanvas: VIDEO }],
    };
    expect(startOf(version2, PLACES)?.container.id).toBe(PAGE);
    // A `start` there is not Presentation 2's, and Clover drops it as it upgrades.
    const start = { id: VIDEO, type: "Canvas" };
    expect(startOf({ ...version2, start }, PLACES)?.container.id).toBe(PAGE);
    expect(
      startOf({ "@type": "sc:Manifest", sequences: [{}], start }, PLACES),
    ).toBeUndefined();
  });

  it("is nothing where it names none of the resource's own", () => {
    for (const start of [
      undefined,
      null,
      5,
      {},
      [],
      [null],
      { id: 5 },
      { type: "SpecificResource", source: { id: 5 } },
      { type: "SpecificResource", source: null },
      { id: `${ADDRESS}/range/1` },
    ])
      expect(startOf(starting(start), PLACES)).toBeUndefined();
  });
});

describe("how many Canvases an answer gives the size of", () => {
  it("is shared among the resources it shows, one of each at the least", () => {
    expect([1, 2, 3, 4, 5, 10, MOST_GATHERED].map(sizedOf)).toEqual([
      8, 8, 6, 5, 4, 2, 1,
    ]);
  });
});

describe("a place, checked against the resource", () => {
  it("is the first Canvas, whole, where nothing more is said", () => {
    expect(placed({})).toEqual({
      place: { container: PLACES.containers[0] },
      issues: [],
    });
  });

  it("names a Canvas by its place among them, or by its id", () => {
    for (const canvas of [2, "2", PAGE])
      expect(placed({ canvas }).place?.container.id, String(canvas)).toBe(PAGE);
    expect(placed({ canvas: 1 }).place?.container.id).toBe(VIDEO);
  });

  it("says how many Canvases there are of one that is not among them", () => {
    for (const canvas of [0, 3, 1.5, -1])
      expect(placed({ canvas }).issues, String(canvas)).toEqual([
        {
          level: "error",
          at: "at.canvas",
          says: "The resource has 2 Canvases: `canvas` is one's place among them, 1 to 2, or its id.",
        },
      ]);
    expect(placed({ canvas: `${ADDRESS}/canvas/9` }).issues).toEqual([
      {
        level: "error",
        at: "at.canvas",
        says: "The resource has 2 Canvases, and none has that id: give one's place among them, 1 to 2, or leave `canvas` out for the first.",
      },
    ]);
    const one = placesOf(MANIFEST.items[1], PAGE);
    expect(placed({ canvas: 2 }, one).issues[0].says).toBe(
      "The resource has one Canvas: leave `canvas` out, or give 1.",
    );
  });

  it("reads one as a passage's target writes it, and says at the target what is wrong", () => {
    const told = (target: string) => {
      const issues: Issue[] = [];
      const place = placeAt(target, "parts[2].props.target", PLACES, issues);
      return { place, issues };
    };
    expect(told("#xywh=120,80,200,180")).toEqual({
      place: { container: PLACES.containers[0], region: [120, 80, 200, 180] },
      issues: [],
    });
    expect(told(` ${PAGE}#xywh=pixel:0,0,800,1000 `).place).toEqual({
      container: PLACES.containers[1],
      region: [0, 0, 800, 1000],
    });
    expect(told(PAGE).place).toEqual({ container: PLACES.containers[1] });
    expect(told("#t=10,20&xywh=1,2,3,4").place).toMatchObject({
      region: [1, 2, 3, 4],
      time: [10, 20],
    });
    for (const [target, says] of [
      [
        "#xywh=400,80,200,180",
        "Canvas 1 is 480 by 360, and this region reaches past it.",
      ],
      [
        `${ADDRESS}/canvas/9#xywh=1,2,3,4`,
        `The resource has no Canvas whose \`id\` is ${ADDRESS}/canvas/9: begin the target with one of its Canvases' own, or with # for the first. A Canvas of another work's is found by that work's address, the passage's \`manifestId\`.`,
      ],
    ])
      expect(told(target)).toEqual({
        place: undefined,
        issues: [{ level: "error", at: "parts[2].props.target", says }],
      });
  });

  it("takes a region within the Canvas, as a list or as a fragment writes one", () => {
    for (const region of [
      [120, 80, 200, 180],
      "xywh=120,80,200,180",
      "120,80,200,180",
    ])
      expect(placed({ region }).place, String(region)).toEqual({
        container: PLACES.containers[0],
        region: [120, 80, 200, 180],
      });
    // All of the Canvas, to its edges.
    expect(placed({ canvas: 2, region: [0, 0, 800, 1000] }).issues).toEqual([]);
  });

  it("says what is wrong with a region, by the Canvas's own size", () => {
    expect(placed({ region: [400, 80, 200, 180] }).issues).toEqual([
      {
        level: "error",
        at: "at.region",
        says: "Canvas 1 is 480 by 360, and this region reaches past it.",
      },
    ]);
    expect(
      placed({ canvas: 2, region: [0, 900, 10, 101] }).issues[0].says,
    ).toBe("Canvas 2 is 800 by 1000, and this region reaches past it.");
    for (const region of [
      [-1, 0, 10, 10],
      [0, 0, 0, 10],
      [0, 0, 10, -5],
    ])
      expect(placed({ region }).issues[0].says, String(region)).toBe(
        "A region's x and y are 0 or more, and its width and height more than 0.",
      );
    // As shares of the picture, one was written at `xywh=0,0,0,0` (2026-12-31).
    for (const region of [
      [0.1, 0.2, 0.3, 0.4],
      [0, 0, 1, 1],
      [120, 80, 200, 0.4],
    ])
      expect(placed({ region }).issues[0].says, String(region)).toBe(
        "A region is in the Canvas's own pixels, and this is less than one of them: Canvas 1 is 480 by 360.",
      );
    expect(placed({ region: [0.4, 0, 10.5, 9.6] }).issues).toEqual([]);
    for (const region of [[1, 2, 3], "left half", { x: 1 }, [1, 2, 3, "4"], 5])
      expect(placed({ region }).issues[0].says, JSON.stringify(region)).toBe(
        "`region` is [x, y, width, height]: four numbers, in the Canvas's own pixels.",
      );
    const sound = placesOf(
      {
        id: ADDRESS,
        type: "Manifest",
        items: [{ id: VIDEO, type: "Timeline", duration: 60 }],
      },
      ADDRESS,
    );
    expect(placed({ region: [0, 0, 10, 10] }, sound).issues[0].says).toBe(
      "Timeline 1 has no width and height, so no region of it to show: leave `region` out.",
    );
  });

  it("takes a time within the Canvas, a moment or a stretch", () => {
    expect(placed({ time: 42 }).place?.time).toEqual([42]);
    expect(placed({ time: [42, 50] }).place?.time).toEqual([42, 50]);
    expect(placed({ time: "t=42,50" }).place?.time).toEqual([42, 50]);
    expect(placed({ time: "42.5" }).place?.time).toEqual([42.5]);
    expect(placed({ time: 0 }).place?.time).toEqual([0]);
    expect(placed({ time: [572.034] }).issues).toEqual([]);
  });

  it("says what is wrong with a time, by the Canvas's own duration", () => {
    expect(placed({ time: [560, 600] }).issues).toEqual([
      {
        level: "error",
        at: "at.time",
        says: "Canvas 1 is 572.03 seconds long, and this time reaches past it.",
      },
    ]);
    expect(placed({ time: 573 }).issues).toHaveLength(1);
    expect(placed({ canvas: 2, time: 5 }).issues[0].says).toBe(
      "Canvas 2 has no duration, so no time in it to open at: leave `time` out.",
    );
    for (const time of [-1, [50, 42]])
      expect(placed({ time }).issues[0].says, String(time)).toBe(
        "A time is 0 or more, and where it has an end, the end comes after its start: [from, to].",
      );
    for (const time of ["soon", [1, 2, 3], [], { from: 1 }, true])
      expect(placed({ time }).issues[0].says, JSON.stringify(time)).toBe(
        "`time` is seconds: a number, or [from, to].",
      );
  });

  it("takes a page of the PDF its Canvas paints", () => {
    const report = PDFS.containers[1];
    for (const pdfPage of [131, "131", "page=131"])
      expect(placed({ canvas: 2, pdfPage }, PDFS), String(pdfPage)).toEqual({
        place: { container: report, pdfPage: 131 },
        issues: [],
      });
    // How many it has is in the file, which is not read here: Clover opens at its last.
    expect(placed({ canvas: REPORT, pdfPage: 9000 }, PDFS).issues).toEqual([]);
    expect(placed({ canvas: 2, pdfPage: null }, PDFS)).toEqual({
      place: { container: report },
      issues: [],
    });
  });

  it("says what is wrong with a page, and where a page of a book is", () => {
    expect(placed({ pdfPage: 12 }, PDFS).issues).toEqual([
      {
        level: "error",
        at: "at.pdfPage",
        says: "Canvas 1 paints no PDF, so no page of one to open at: leave `pdfPage` out. A page of a book is a Canvas of its own, which `canvas` names.",
      },
    ]);
    for (const pdfPage of [0, -1, 1.5, "iv", "page=", [1, 2], true])
      expect(
        placed({ canvas: 2, pdfPage }, PDFS).issues,
        JSON.stringify(pdfPage),
      ).toEqual([
        {
          level: "error",
          at: "at.pdfPage",
          says: "`pdfPage` is a page of the PDF by its place in the file, whatever number is printed on it: 1 is the first.",
        },
      ]);
    // A PDF opens at a page of it, never at a region of the Canvas.
    expect(
      placed({ canvas: 2, pdfPage: 3, region: [0, 0, 10, 10] }, PDFS),
    ).toEqual({
      place: undefined,
      issues: [
        {
          level: "error",
          at: "at.region",
          says: "Canvas 2 paints a PDF, which opens at a page of it and not at a region: give `pdfPage` in place of `region`.",
        },
      ],
    });
  });

  it("says everything wrong with a place at once, and gives none", () => {
    const { place, issues } = placed({
      canvas: 2,
      region: [0, 0, 900, 10],
      time: 5,
    });
    expect(place).toBeUndefined();
    expect(issues.map((issue) => issue.at)).toEqual(["at.region", "at.time"]);
  });

  it("asks for an object, saying its shape", () => {
    for (const given of ["canvas 2", 2, [1], null])
      expect(placed(given).issues, JSON.stringify(given)).toEqual([
        {
          level: "error",
          at: "at",
          says: 'A place is an object: { "canvas": 2, "region": [x, y, width, height], "time": [from, to], "pdfPage": 12 }, each where it applies.',
        },
      ]);
  });

  it("refuses a key no place takes, naming those it does, and never ends as the Canvas, whole", () => {
    for (const [key, near] of [
      ["regoin", " Did you mean `region`?"],
      ["canvasId", " Did you mean `canvas`?"],
      ["pdf_page", " Did you mean `pdfPage`?"],
      // Either a book's, which is a Canvas, or a PDF's: never taken for one of them.
      [
        "page",
        " A page of a book is a Canvas, which `canvas` names; a page of a PDF is `pdfPage`.",
      ],
      [
        "pageNumber",
        " A page of a book is a Canvas, which `canvas` names; a page of a PDF is `pdfPage`.",
      ],
      ["xywh", ""],
      ["bbox", ""],
      ["at", ""],
      ["t", ""],
    ]) {
      const { place, issues } = placed({ [key]: [0, 0, 10, 10] });
      expect(place, key).toBeUndefined();
      expect(issues, key).toEqual([
        {
          level: "error",
          at: `at.${key}`,
          says: `A place takes \`canvas\` (1 is the first, or its id), \`region\` ([x, y, width, height]), \`time\` (seconds, or [from, to]) and \`pdfPage\` (1 is the file's first), and nothing else.${near}`,
        },
      ]);
    }
    // Given nothing, it is not given.
    expect(placed({ canvas: 2, xywh: null }).issues).toEqual([]);
  });

  it("repeats none of a resource's own words in what it says", () => {
    const marked = placesOf(
      {
        id: ADDRESS,
        type: "Manifest",
        label: { en: ["MARKED"] },
        items: [
          {
            id: "https://iiif.example.org/MARKED/canvas",
            type: "Canvas",
            label: { en: ["MARKED"] },
            width: 10,
            height: 10,
          },
        ],
      },
      ADDRESS,
    );
    const said = [
      placed({ canvas: 4 }, marked),
      placed({ canvas: "nope" }, marked),
      placed({ region: [0, 0, 20, 20] }, marked),
      placed({ time: 4 }, marked),
    ].flatMap(({ issues }) => issues);
    expect(said).toHaveLength(4);
    expect(JSON.stringify(said)).not.toContain("MARKED");
  });
});

describe("an annotation made in the conversation, checked", () => {
  const annotated = (given: unknown) => {
    const issues: Issue[] = [];
    return {
      annotation: annotationOf(given, "annotations[0]", PLACES, issues),
      issues,
    };
  };

  it("is plain text at a place that holds", () => {
    expect(
      annotated({
        text: "  Hess is led out of the dock.  ",
        region: [120, 80, 200, 180],
        time: [42, 50],
        language: "en",
      }),
    ).toEqual({
      annotation: {
        container: PLACES.containers[0],
        region: [120, 80, 200, 180],
        time: [42, 50],
        text: "Hess is led out of the dock.",
        language: "en",
      },
      issues: [],
    });
    // On the Canvas as a whole, where it names no more.
    expect(annotated({ text: "A video." }).annotation).toEqual({
      container: PLACES.containers[0],
      text: "A video.",
    });
  });

  it("has its place in an `at` of its own as readily as beside its text", () => {
    const region = [120, 80, 200, 180];
    for (const place of [
      { region },
      { canvas: 1, region },
      { canvas: 2, region },
      { time: [42, 50] },
      { canvas: 1, region, time: 42 },
    ]) {
      const beside = annotated({ text: "a", ...place });
      expect(beside.annotation).toBeDefined();
      expect(
        annotated({ text: "a", at: place }),
        JSON.stringify(place),
      ).toEqual(beside);
    }
    // Some of it in each, and one thing written two ways.
    expect(
      annotated({ text: "a", canvas: 2, at: { region } }).annotation,
    ).toMatchObject({ container: PLACES.containers[1], region });
    expect(
      annotated({
        text: "a",
        canvas: VIDEO,
        region: "xywh=120,80,200,180",
        time: 42,
        at: { canvas: 1, region, time: [42] },
      }).issues,
    ).toEqual([]);
  });

  it("is refused where its `at` and what is beside its text differ, or its `at` does not hold", () => {
    const at = (given: unknown) => {
      const { annotation, issues } = annotated(given);
      expect(annotation, JSON.stringify(given)).toBeUndefined();
      return issues.map((issue) => issue.at);
    };
    const { issues } = annotated({
      text: "a",
      region: [0, 0, 10, 10],
      at: { region: [0, 0, 20, 20] },
    });
    expect(issues).toEqual([
      {
        level: "error",
        at: "annotations[0].at.region",
        says: "`region` is given twice, in `at` and beside `text`, and the two differ: give it once.",
      },
    ]);
    expect(at({ text: "a", canvas: 1, at: { canvas: 2 } })).toEqual([
      "annotations[0].at.canvas",
    ]);
    expect(at({ text: "a", at: { region: [0, 0, 900, 10] } })).toEqual([
      "annotations[0].at.region",
    ]);
    expect(at({ text: "a", at: { at: { region: [0, 0, 1, 1] } } })).toEqual([
      "annotations[0].at.at",
    ]);
    expect(at({ text: "a", at: "the mountain" })).toEqual([
      "annotations[0].at",
    ]);
  });

  it("refuses every other key, at its place, and marks nothing", () => {
    for (const [key, goes] of [
      [
        "page",
        " A page of a book is a Canvas, which `canvas` names; a page of a PDF is `pdfPage`.",
      ],
      ...["place", "target", "xywh", "bbox", "start", "end", "t", "body"].map(
        (key) => [key, ""],
      ),
    ]) {
      const { annotation, issues } = annotated({ text: "a", [key]: "0,0,1,1" });
      expect(annotation, key).toBeUndefined();
      expect(issues, key).toEqual([
        {
          level: "error",
          at: `annotations[0].${key}`,
          says: `An annotation takes \`text\`, \`id\` (the one it has online), \`language\`, \`at\` (its place), \`canvas\` (1 is the first, or its id), \`region\` ([x, y, width, height]), \`time\` (seconds, or [from, to]) and \`pdfPage\` (1 is the file's first), and nothing else.${goes}`,
        },
      ]);
    }
    expect(
      annotated({ text: "a", regoin: [0, 0, 1, 1] }).issues[0].says,
    ).toMatch(/Did you mean `region`\?$/);
    // And in an `at` of its own.
    expect(annotated({ text: "a", at: { page: 3 } }).issues).toEqual([
      {
        level: "error",
        at: "annotations[0].at.page",
        says: expect.stringMatching(/; a page of a PDF is `pdfPage`\.$/),
      },
    ]);
  });

  it("needs its text, within what a view takes", () => {
    for (const text of [undefined, "", "   ", 5, ["a"]])
      expect(annotated({ text }).issues, JSON.stringify(text)).toEqual([
        {
          level: "error",
          at: "annotations[0].text",
          says: "An annotation has `text`: what it says, as plain text.",
        },
      ]);
    expect(annotated({ text: "a".repeat(MOST_TEXT) }).issues).toEqual([]);
    expect(annotated({ text: "a".repeat(MOST_TEXT + 1) }).issues).toEqual([
      {
        level: "error",
        at: "annotations[0].text",
        says: "An annotation's text is 1,000 characters at the most: this is 1,001.",
      },
    ]);
  });

  it("takes a language by its tag alone", () => {
    for (const language of ["fr", "pt-BR", "zh-Hant", "es-419"])
      expect(annotated({ text: "a", language }).issues, language).toEqual([]);
    for (const language of ["French", "", "en_US", 5, "<b>"])
      expect(
        annotated({ text: "a", language }).issues[0]?.at,
        String(language),
      ).toBe("annotations[0].language");
  });

  it("is given with everything wrong with it, its place too", () => {
    const { annotation, issues } = annotated({
      text: "",
      canvas: 9,
    });
    expect(annotation).toBeUndefined();
    expect(issues.map((issue) => issue.at)).toEqual([
      "annotations[0].canvas",
      "annotations[0].text",
    ]);
  });

  /*
   * As IIIF writes one: what an export's file holds, and a link's own state, which a model
   * that has read either gives back.
   */
  const body = { type: "TextualBody", value: "Hess is led out of the dock." };
  const iiif = (more: object) => ({ type: "Annotation", body, ...more });
  const selected = (...selector: object[]) => ({
    type: "SpecificResource",
    source: { id: VIDEO, type: "Canvas", partOf: [{ id: ADDRESS }] },
    selector,
  });
  const FRAGMENT = "xywh=120,80,200,180&t=42,50";

  it("is read where it is written as IIIF has it, by the words and the place it has", () => {
    const text = body.value;
    const place = { region: [120, 80, 200, 180], time: [42, 50] };
    const made = annotated({ text, ...place });
    expect(made.annotation).toBeDefined();
    for (const target of [
      `${VIDEO}#${FRAGMENT}`,
      [`${VIDEO}#xywh=pixel:120,80,200,180&t=42,50`],
      { id: `${VIDEO}#${FRAGMENT}`, type: "Canvas", partOf: [{ id: ADDRESS }] },
      selected({ type: "FragmentSelector", value: FRAGMENT }),
      {
        ...selected({ type: "FragmentSelector", value: FRAGMENT }),
        source: VIDEO,
      },
    ])
      expect(annotated(iiif({ target })), JSON.stringify(target)).toEqual(made);
    // Its language, a page of a PDF, and a Canvas as a whole.
    expect(
      annotated(iiif({ body: [{ ...body, language: "en" }], target: PAGE }))
        .annotation,
    ).toEqual({ container: PLACES.containers[1], text, language: "en" });
    const issues: Issue[] = [];
    expect(
      annotationOf(iiif({ target: `${REPORT}#page=12` }), "a", PDFS, issues),
    ).toEqual({ container: PDFS.containers[1], text, pdfPage: 12 });
    expect(issues).toEqual([]);
  });

  it("keeps what it is for, and an id that an export or a preview gave it", () => {
    const target = `${VIDEO}#t=42`;
    const kept = (more: object) => {
      const { annotation } = annotated(iiif({ target, ...more }));
      const { id, motivation } = annotation!;
      return { id, motivation };
    };
    for (const id of [
      "https://nulib.github.io/hess/annotations.json#3",
      `${CONVERSATION_PAGE}:3`,
    ])
      expect(kept({ id, motivation: ["describing"] })).toEqual({
        id,
        motivation: ["describing"],
      });
    // What a link has in place of one is none, as nothing would find it by it.
    for (const id of ["#1", "urn:clover", undefined])
      expect(kept({ id })).toEqual({ id: undefined, motivation: undefined });
  });

  it("keeps that id beside its text too, and says what one is where it is no address", () => {
    // Written again from an annotations.json, two of three lost theirs (2026-12-31).
    const id = "https://nulib.github.io/hess/annotations.json#3";
    const text = "Hess is led out of the dock.";
    expect(annotated({ id, text, canvas: 1, time: 42 })).toEqual({
      annotation: { container: PLACES.containers[0], text, time: [42], id },
      issues: [],
    });
    for (const [at, wrong] of ["#3", "3", 3, "annotations.json#3"].entries())
      expect(annotated({ id: wrong, text }), String(at)).toEqual({
        annotation: undefined,
        issues: [
          {
            level: "error",
            at: "annotations[0].id",
            says: 'An annotation\'s `id` is the address it has online, in an annotations.json, by which it keeps its number: "https://…/annotations.json#3". Leave it out of a new one.',
          },
        ],
      });
  });

  it("is never read in part: one that says more is told where it goes, at what it was", () => {
    const target = `${VIDEO}#t=42`;
    // In a page, as a layout takes no annotation by itself: sent there without one, a model
    // was refused again, and told to come back here (2026-12-31).
    const goes =
      / goes in a layout as it is, with the others of its set: in a page, \{ "type": "AnnotationPage", "items": \[…\] \}, as the `annotations` /;
    const svg = { type: "SvgSelector", value: "<svg/>" };
    const fragment = { type: "FragmentSelector", value: "t=42" };
    for (const [more, at] of [
      [{ target: selected(svg) }, "target"],
      [{ target: selected(fragment, svg) }, "target"],
      [{ target: selected({ ...fragment, refinedBy: svg }) }, "target"],
      [{ target: { ...selected(fragment), styleClass: "red" } }, "target"],
      [{ target: { id: VIDEO, type: "Canvas", selector: svg } }, "target"],
      [{ target: [target, PAGE] }, "target"],
      [{ target: `${VIDEO}#hess` }, "target"],
      [{ target: { type: "Canvas" } }, "target"],
      [{ target, body: [body, body] }, "body"],
      [{ target, body: { ...body, format: "text/html" } }, "body"],
      // With no `format`, HTML by IIIF's rule: read as plain text, its tags showed.
      [
        { target, body: { ...body, value: " <p>He <b>leaves</b>.</p> " } },
        "body",
      ],
      [{ target, body: { type: "Image", id: VIDEO } }, "body"],
      [{ target, body: undefined }, "body"],
      [{ target, body: "Hess" }, "body"],
      [{ target, body: { ...body, purpose: "tagging" } }, "body.purpose"],
      [{ target, creator: "Me" }, "creator"],
    ] as const) {
      const { annotation, issues } = annotated(iiif(more));
      expect(annotation, JSON.stringify(more)).toBeUndefined();
      expect(issues, JSON.stringify(more)).toEqual([
        {
          level: "error",
          at: `annotations[0].${at}`,
          says: expect.stringMatching(goes),
        },
      ]);
    }
  });

  it("is refused where Clover would list none of it, and told what does show it", () => {
    const region = `${PAGE}#xywh=10,10,200,40`;
    const said = (motivation: unknown, target = region) =>
      annotated(iiif({ target, motivation })).issues;
    for (const motivation of ["supplementing", ["supplementing"]])
      expect(said(motivation)).toEqual([
        {
          level: "error",
          at: "annotations[0].motivation",
          says: expect.stringMatching(
            /in its Transcript and doesn't list .* a Transcript among its `parts`, and these in a page, .* leave `motivation` out\.$/,
          ),
        },
      ]);
    expect(said("painting")).toEqual([
      {
        level: "error",
        at: "annotations[0].motivation",
        says: expect.stringMatching(/^`painting` is for what a Canvas shows/),
      },
    ]);
    // A whole page's text is listed, and so is a recording's (`startsHidden`).
    expect(said("supplementing", PAGE)).toEqual([]);
    expect(said("supplementing", `${VIDEO}#xywh=1,1,90,90&t=42`)).toEqual([]);
    for (const motivation of ["describing", ["commenting", "tagging"]])
      expect(said(motivation)).toEqual([]);
  });

  it("is held, written so, to all that one made here is", () => {
    const at = (more: object) =>
      annotated(iiif(more)).issues.map((issue) => [issue.at, issue.says]);
    const target = `${VIDEO}#t=42`;
    for (const [more, where, says] of [
      [{ target: `${VIDEO}#xywh=0,0,900,10` }, "target", /reaches past it/],
      [{ target: `${VIDEO}#t=9999` }, "target", /reaches past it/],
      [{ target: `${PAGE}#t=4` }, "target", /has no duration/],
      [
        { target: `${ADDRESS}/canvas/9#t=4` },
        "target",
        /has no Canvas whose .* shown with that work as the `resource`\.$/,
      ],
      [{ target, body: { ...body, value: " " } }, "body.value", /plain text/],
      [
        { target, body: { ...body, value: "a".repeat(MOST_TEXT + 1) } },
        "body.value",
        /1,000 characters at the most/,
      ],
      [
        { target, body: { ...body, language: "French" } },
        "body.language",
        /is a tag/,
      ],
      [{ target, motivation: { id: "a" } }, "motivation", /is a word/],
    ] as const)
      expect(at(more), JSON.stringify(more).slice(0, 200)).toEqual([
        [`annotations[0].${where}`, expect.stringMatching(says)],
      ]);
  });

  it("is told, given in a page of them, where that goes", () => {
    for (const type of ["AnnotationPage", "AnnotationCollection"])
      expect(annotated({ type, items: [iiif({ target: VIDEO })] })).toEqual({
        annotation: undefined,
        issues: [{ level: "error", at: "annotations[0]", says: PAGE_GOES }],
      });
  });

  it("takes no longer for a target made to be slow", () => {
    const from = performance.now();
    for (const long of [
      "xywh=".repeat(200_000),
      "t=1&".repeat(200_000),
      `xywh=${"1".repeat(1_000_000)}#`,
      "#".repeat(1_000_000),
      `t=${"1,".repeat(500_000)}`,
    ]) {
      annotated(iiif({ target: `${VIDEO}#${long}` }));
      annotated(
        iiif({
          target: selected({ type: "FragmentSelector", value: long }),
        }),
      );
      annotated(iiif({ target: VIDEO, id: `https://a.org/${long}` }));
    }
    expect(performance.now() - from).toBeLessThan(2000);
  });
});

describe("a place as a content state", () => {
  const video = PLACES.containers[0];

  it("is the content state Clover writes of a view there", () => {
    expect(
      stateOf({ container: video, region: [120, 80, 200, 180] }, PLACES),
    ).toEqual(
      buildContentState({
        manifestId: ADDRESS,
        canvasId: VIDEO,
        region: { x: 120, y: 80, w: 200, h: 180 },
      }).json,
    );
    expect(stateOf({ container: video, time: [42] }, PLACES)).toEqual(
      buildContentState({ manifestId: ADDRESS, canvasId: VIDEO, time: 42 })
        .json,
    );
    expect(stateOf({ container: PLACES.containers[1] }, PLACES)).toEqual(
      buildContentState({ manifestId: ADDRESS, canvasId: PAGE }).json,
    );
    // A Canvas shown on its own is named with no Manifest around it.
    const alone = placesOf(MANIFEST.items[1], PAGE);
    expect(stateOf({ container: alone.containers[0] }, alone)).toEqual(
      buildContentState({ canvasId: PAGE }).json,
    );
    // A Timeline is Presentation 4's.
    const sound = { id: VIDEO, type: "Timeline" as const, duration: 60 };
    expect(stateOf({ container: sound, time: [5] }, PLACES)).toEqual(
      buildContentState({
        manifestId: ADDRESS,
        canvasId: VIDEO,
        type: "Timeline",
        time: 5,
      }).json,
    );
  });

  it("gives a region and a time together, as one fragment", () => {
    const place = {
      container: video,
      region: [120.4, 80.5, 200, 180] as [number, number, number, number],
      time: [42, 50.129] as [number, number],
    };
    expect(fragmentOf(place)).toBe("xywh=120,81,200,180&t=42,50.13");
    expect(stateOf(place, PLACES).target).toEqual({
      type: "SpecificResource",
      source: {
        id: VIDEO,
        type: "Canvas",
        partOf: [{ id: ADDRESS, type: "Manifest" }],
      },
      selector: {
        type: "FragmentSelector",
        value: "xywh=120,81,200,180&t=42,50.13",
      },
    });
    expect(fragmentOf({ container: video })).toBeUndefined();
  });

  it("gives a page of a PDF as the PDF's own fragment, and says that it does", () => {
    const place = { container: PDFS.containers[1], pdfPage: 131 };
    expect(fragmentOf(place)).toBe("page=131");
    expect(stateOf(place, PDFS).target).toEqual({
      type: "SpecificResource",
      source: {
        id: REPORT,
        type: "Canvas",
        partOf: [{ id: ADDRESS, type: "Manifest" }],
      },
      selector: {
        type: "FragmentSelector",
        conformsTo: "http://tools.ietf.org/rfc/rfc3778",
        value: "page=131",
      },
    });
    const state = decodeContentState(encodeContentState(stateOf(place, PDFS)));
    expect(resolveContentState(state!)).toMatchObject({
      id: ADDRESS,
      target: { canvasId: REPORT, page: 131 },
    });
  });

  it("opens, read by Clover, the Manifest at the Canvas, the region and the time", () => {
    const encoded = encodeContentState(
      stateOf(
        { container: video, region: [120, 80, 200, 180], time: [42, 50] },
        PLACES,
      ),
    );
    expect(encoded).toMatch(/^[\w-]+$/);
    const state = decodeContentState(encoded);
    expect(state).not.toBeNull();
    expect(resolveContentState(state!)).toMatchObject({
      id: ADDRESS,
      target: {
        canvasId: VIDEO,
        region: { x: 120, y: 80, w: 200, h: 180 },
        time: 42,
      },
    });
  });
});

/** What the call titles its annotations, as IIIF writes a label. */
const TITLE = { en: ["Hess leaves the dock"] };

describe("annotations made in the conversation, as a page of their own", () => {
  const video = PLACES.containers[0];
  // Of a resource in no Manifest that anyone could open: each target is all it can be.
  const unplaced = { ...PLACES, manifest: undefined };
  const page = pageOf(
    [
      {
        container: video,
        region: [120, 80, 200, 180],
        time: [42, 50],
        text: "Hess is led out of the dock.",
        language: "en",
      },
      { container: PLACES.containers[1], text: "<b>Bold</b> & plain" },
    ],
    TITLE,
    unplaced,
  );

  it("is an AnnotationPage under the title it is given, each comment plain text", () => {
    expect(page).toEqual({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: CONVERSATION_PAGE,
      type: "AnnotationPage",
      label: TITLE,
      items: [
        {
          id: `${CONVERSATION_PAGE}:1`,
          type: "Annotation",
          motivation: "commenting",
          body: {
            type: "TextualBody",
            value: "Hess is led out of the dock.",
            format: "text/plain",
            language: "en",
          },
          target: `${VIDEO}#xywh=120,80,200,180&t=42,50`,
        },
        {
          id: `${CONVERSATION_PAGE}:2`,
          type: "Annotation",
          motivation: "commenting",
          body: {
            type: "TextualBody",
            value: "<b>Bold</b> & plain",
            format: "text/plain",
          },
          target: PAGE,
        },
      ],
    });
  });

  it("is the page its annotations are in online, those added waiting for a number there", () => {
    const FILE = "https://nulib.github.io/hess/annotations.json";
    const made = (...ids: (string | undefined)[]) => {
      const { id, items } = pageOf(
        ids.map((id) => ({
          container: PLACES.containers[1],
          text: "Hess",
          ...(id && { id }),
        })),
        TITLE,
        PLACES,
      );
      return [id, (items as { id: string }[]).map((each) => each.id)];
    };
    // Given the next one there, each was said to come from whatever had it (`via`).
    expect(made(undefined, `${FILE}#3`, `${FILE}#1`, undefined)).toEqual([
      FILE,
      [
        `${CONVERSATION_PAGE}:4`,
        `${FILE}#3`,
        `${FILE}#1`,
        `${CONVERSATION_PAGE}:5`,
      ],
    ]);
    // Those of two pages, or with an address that has no number, are in one made here.
    for (const other of [
      "https://nulib.github.io/hess/annotations-2.json#1",
      "https://iiif.harbor-museum.org/annotation/7",
    ])
      expect(made(`${FILE}#3`, other, undefined)).toEqual([
        CONVERSATION_PAGE,
        [`${FILE}#3`, other, `${CONVERSATION_PAGE}:1`],
      ]);
  });

  it("is read by Clover as one set, under its label, each where it was placed", async () => {
    expect(
      parseAnnotationTarget(`${VIDEO}#xywh=120,80,200,180&t=42,50`),
    ).toEqual({
      id: VIDEO,
      rect: { x: 120, y: 80, w: 200, h: 180 },
      t: "42,50",
    });
    const sets = await loadAnnotationSets(page);
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({
      id: CONVERSATION_PAGE,
      label: TITLE,
      source: "added",
    });
    expect(
      sets[0].entries.map(({ id, canvasId, target, motivation }) => ({
        id,
        canvasId,
        target,
        motivation,
      })),
    ).toEqual([
      {
        id: `${CONVERSATION_PAGE}:1`,
        canvasId: VIDEO,
        target: {
          id: VIDEO,
          rect: { x: 120, y: 80, w: 200, h: 180 },
          t: "42,50",
        },
        motivation: ["commenting"],
      },
      {
        id: `${CONVERSATION_PAGE}:2`,
        canvasId: PAGE,
        target: { id: PAGE },
        motivation: ["commenting"],
      },
    ]);
    // Its words are text to Clover, never markup.
    expect(sets[0].entries[1].bodies).toMatchObject([
      { value: "<b>Bold</b> & plain", format: "text/plain" },
    ]);
  });
});

it("places an annotation on a page of a PDF, as Clover reads it", async () => {
  const [report] = PDFS.containers.slice(1);
  const source = {
    id: REPORT,
    type: "Canvas",
    partOf: [{ id: ADDRESS, type: "Manifest" }],
  };
  const selector = {
    type: "FragmentSelector",
    conformsTo: "http://tools.ietf.org/rfc/rfc3778",
    value: "page=131",
  };
  for (const [places, target] of [
    [PDFS, { type: "SpecificResource", source, selector }],
    [{ ...PDFS, manifest: undefined }, `${REPORT}#page=131`],
  ] as const) {
    const page = pageOf(
      [{ container: report, pdfPage: 131, text: "The answer." }],
      TITLE,
      places,
    );
    expect((page.items as object[])[0]).toMatchObject({ target });
    const [set] = await loadAnnotationSets(page);
    expect(set.entries[0]).toMatchObject({
      canvasId: REPORT,
      target: { id: REPORT, page: 131 },
    });
  }
});

describe("the conversation's page, standing by itself as a view's content", () => {
  const video = PLACES.containers[0];
  const content = pageOf(
    [
      {
        container: video,
        region: [120, 80, 200, 180],
        time: [42, 50],
        text: "Hess is led out of the dock.",
      },
      { container: PLACES.containers[1], text: "A page." },
    ],
    TITLE,
    PLACES,
  );
  const inManifest = { partOf: [{ id: ADDRESS, type: "Manifest" }] };

  it("says of each annotation the Manifest its Canvas is part of", () => {
    expect(content).toMatchObject({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: CONVERSATION_PAGE,
      type: "AnnotationPage",
      label: TITLE,
    });
    expect(
      (content.items as { target: unknown }[]).map(({ target }) => target),
    ).toEqual([
      {
        type: "SpecificResource",
        source: { id: VIDEO, type: "Canvas", ...inManifest },
        selector: {
          type: "FragmentSelector",
          value: "xywh=120,80,200,180&t=42,50",
        },
      },
      { id: PAGE, type: "Canvas", ...inManifest },
    ]);
  });

  it("is opened by Clover in that Manifest, at its first annotation, which is picked", async () => {
    const asked: string[] = [];
    const loaded = await loadContent(content, {
      request: {
        fetch: async (input) => {
          asked.push(String(input));
          return new Response(JSON.stringify(MANIFEST), {
            headers: { "content-type": "application/json" },
          });
        },
      },
    });
    // The Manifest, from where it answers: the one request made.
    expect(asked).toEqual([ADDRESS]);
    expect(loaded.target).toEqual({ canvasId: VIDEO });
    expect(loaded.pick).toBe(`${CONVERSATION_PAGE}:1`);
    // Listed as one set, under its title, and walked as one whole.
    expect(loaded.annotationSets).toHaveLength(1);
    expect(loaded.annotationSets![0]).toMatchObject({
      id: CONVERSATION_PAGE,
      label: TITLE,
      content: {
        id: CONVERSATION_PAGE,
        type: "AnnotationPage",
        label: TITLE,
      },
    });
    expect(
      loaded.annotationSets![0].entries.map(({ id, canvasId, target }) => ({
        id,
        canvasId,
        target,
      })),
    ).toEqual([
      {
        id: `${CONVERSATION_PAGE}:1`,
        canvasId: VIDEO,
        target: {
          id: VIDEO,
          rect: { x: 120, y: 80, w: 200, h: 180 },
          t: "42,50",
        },
      },
      { id: `${CONVERSATION_PAGE}:2`, canvasId: PAGE, target: { id: PAGE } },
    ]);
  });

  it("is in Presentation 4's context where an annotation is on a Timeline or a Scene", () => {
    const timeline = { ...video, type: "Timeline" as const };
    expect(
      pageOf(
        [{ container: timeline, time: [42], text: "A voice." }],
        TITLE,
        PLACES,
      )["@context"],
    ).toBe("http://iiif.io/api/presentation/4/context.json");
  });

  it("is read by Clover beside its Manifest too, on a Canvas and on a Timeline", async () => {
    for (const type of ["Canvas", "Timeline"] as const) {
      const [set, ...more] = await loadAnnotationSets(
        pageOf(
          [{ container: { ...video, type }, time: [42], text: "A voice." }],
          TITLE,
          PLACES,
        ),
      );
      expect(more).toEqual([]);
      expect(set.entries).toHaveLength(1);
      expect(set.entries[0]).toMatchObject({
        canvasId: VIDEO,
        target: { id: VIDEO, t: "42" },
      });
    }
  });
});

describe("annotations added to a page a person has already", () => {
  const [video, page] = PLACES.containers;
  const made = pageOf(
    [
      { container: video, time: [42], text: "Hess stands." },
      { container: page, text: "A page." },
    ],
    TITLE,
    PLACES,
  );
  const more = [{ container: page, text: "What it leaves out." }];
  const idsOf = ({ items }: Record<string, unknown>) =>
    (items as { id: string }[]).map(({ id }) => id);

  it("go at its end, in the same page, each numbered on from the last there", () => {
    const added = addedTo(made, more, PLACES);
    expect(added).toEqual({
      ...made,
      items: [
        ...(made.items as unknown[]),
        {
          id: `${CONVERSATION_PAGE}:3`,
          type: "Annotation",
          motivation: "commenting",
          body: {
            type: "TextualBody",
            value: "What it leaves out.",
            format: "text/plain",
          },
          target: {
            id: PAGE,
            type: "Canvas",
            partOf: [{ id: ADDRESS, type: "Manifest" }],
          },
        },
      ],
    });
    // One taken out leaves its number: nobody's address comes to be another's.
    const [first, , third] = added.items as unknown[];
    expect(
      idsOf(addedTo({ ...added, items: [first, third] }, more, PLACES)),
    ).toEqual([1, 3, 4].map((at) => `${CONVERSATION_PAGE}:${at}`));
  });

  it("have no address of their own until an export gives them one, though its page has", () => {
    const id = "https://nulib.github.io/hess/annotations.json";
    const published = {
      ...made,
      id,
      items: (made.items as object[]).map((each, at) => ({
        ...each,
        id: `${id}#${at + 1}`,
      })),
    };
    const added = addedTo(published, more, PLACES);
    expect(idsOf(added)).toEqual([
      `${id}#1`,
      `${id}#2`,
      `${CONVERSATION_PAGE}:3`,
    ]);
    // And one more after it is numbered on from it.
    expect(idsOf(addedTo(added, more, PLACES)).at(-1)).toBe(
      `${CONVERSATION_PAGE}:4`,
    );
  });

  it("are there once where it has them, by their words, their place, and any id given", () => {
    const [stands, whole] = made.items as { id: string }[];
    const given = [
      { container: video, time: [42] as [number], text: "Hess stands." },
      { container: page, text: "A page." },
    ];
    expect(alreadyIn(made, given, PLACES)).toEqual(given);
    // As IIIF writes a place too: a Canvas's address, or a part of one in pixels.
    const region: [number, number, number, number] = [1, 2, 30, 40];
    expect(
      alreadyIn(
        {
          ...made,
          items: [
            {
              ...stands,
              target: `${VIDEO}#xywh=pixel:${region.join(",")}`,
            },
          ],
        },
        [{ container: video, region, text: "Hess stands." }],
        PLACES,
      ),
    ).toHaveLength(1);
    for (const other of [
      { ...given[0], text: "Hess stands up." },
      { ...given[0], time: [43] as [number] },
      { ...given[0], language: "en" },
      { ...given[0], motivation: ["describing"] },
      { ...given[0], id: whole.id },
    ])
      expect(alreadyIn(made, [other], PLACES), JSON.stringify(other)).toEqual(
        [],
      );
    expect(
      alreadyIn(made, [{ ...given[0], id: stands.id }], PLACES),
    ).toHaveLength(1);
  });

  it("leave its title, but one made of its first annotation, which counts them", () => {
    expect(addedTo(made, more, PLACES).label).toEqual(TITLE);
    const counted = {
      ...made,
      label: firstWords([{ text: "Hess stands." }, { text: "A page." }]),
    };
    expect(counted.label).toEqual({ none: ["Hess stands +1"] });
    expect(addedTo(counted, more, PLACES).label).toEqual({
      none: ["Hess stands +2"],
    });
  });

  it("are read in Presentation 4's context where one is on a Timeline", () => {
    const timeline = { ...video, type: "Timeline" as const };
    expect(
      addedTo(made, [{ container: timeline, text: "A voice." }], PLACES)[
        "@context"
      ],
    ).toBe("http://iiif.io/api/presentation/4/context.json");
  });
});

describe("a resource given whole, opened at a place by its own start", () => {
  /** A place in a resource given whole, which a content state has no address to name. */
  const at = (given: unknown, places: Places) => placed(given, places).place!;

  /** What Clover opens a resource given whole at: what it asked for, and its `start`. */
  const opened = async (json: Record<string, unknown>) => {
    const asked: string[] = [];
    const loaded = await loadContent(json, {
      request: {
        fetch: async (input) => {
          asked.push(String(input));
          return new Response("Not found", { status: 404 });
        },
      },
    });
    return { asked, loaded, start: selectStart(loaded.manifest) };
  };

  const PAGE_ALONE = {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: PAGE,
    type: "Canvas",
    label: { en: ["A page"] },
    summary: { en: ["What the page says of itself"] },
    rights: "http://creativecommons.org/publicdomain/zero/1.0/",
    width: 800,
    height: 1000,
    items: [],
  };

  const VERSION_2 = {
    "@context": "http://iiif.io/api/presentation/2/context.json",
    "@id": ADDRESS,
    "@type": "sc:Manifest",
    label: "A book",
    sequences: [
      {
        "@type": "sc:Sequence",
        canvases: [VIDEO, PAGE].map((id) => ({
          "@id": id,
          "@type": "sc:Canvas",
          width: 600,
          height: 900,
          images: [],
        })),
      },
    ],
  };

  it("has places of its own, with no address for a content state to name", () => {
    expect(placesOf(MANIFEST)).toEqual({
      type: "Manifest",
      containers: PLACES.containers,
    });
  });

  it("is a copy of a Manifest, its start at the place, which Clover opens at", async () => {
    const places = placesOf(MANIFEST);
    const copy = startingAt(
      MANIFEST,
      at({ region: [120, 80, 200, 180], time: [42, 50] }, places),
    );
    expect(copy).toEqual({
      ...MANIFEST,
      start: {
        id: `${VIDEO}#xywh=120,80,200,180&t=42,50`,
        type: "SpecificResource",
        source: { id: VIDEO, type: "Canvas" },
        selector: {
          type: "FragmentSelector",
          value: "xywh=120,80,200,180&t=42,50",
        },
      },
    });
    // The JSON given is left as it was.
    expect(MANIFEST).not.toHaveProperty("start");
    const { asked, start } = await opened(copy);
    expect(asked).toEqual([]);
    expect(start).toEqual({
      canvasId: VIDEO,
      region: { x: 120, y: 80, w: 200, h: 180 },
      time: 42,
    });
    // A Canvas, whole: its start names the Canvas alone.
    const page = startingAt(MANIFEST, at({ canvas: 2 }, places));
    expect(page.start).toEqual({ id: PAGE, type: "Canvas" });
    expect((await opened(page)).start).toEqual({ canvasId: PAGE });
  });

  it("opens at a page of its PDF, in Presentation 3 and 4", async () => {
    const places = placesOf(WITH_PDF);
    const copy = startingAt(WITH_PDF, at({ canvas: 2, pdfPage: 131 }, places));
    expect(copy.start).toEqual({
      id: `${REPORT}#page=131`,
      type: "SpecificResource",
      source: { id: REPORT, type: "Canvas" },
      selector: {
        type: "FragmentSelector",
        conformsTo: "http://tools.ietf.org/rfc/rfc3778",
        value: "page=131",
      },
    });
    for (const version of [3, 4])
      expect(
        (
          await opened({
            ...copy,
            "@context": `http://iiif.io/api/presentation/${version}/context.json`,
          })
        ).start,
      ).toEqual({ canvasId: REPORT, page: 131 });
  });

  it("is a Canvas given by itself in a Manifest of one, as Clover makes one, opened there", async () => {
    const copy = startingAt(
      PAGE_ALONE,
      at({ region: [0, 0, 400, 500] }, placesOf(PAGE_ALONE)),
    );
    const { "@context": context, ...alone } = PAGE_ALONE;
    expect(copy).toEqual({
      "@context": context,
      id: PAGE,
      type: "Manifest",
      label: PAGE_ALONE.label,
      summary: PAGE_ALONE.summary,
      rights: PAGE_ALONE.rights,
      items: [alone],
      start: {
        id: `${PAGE}#xywh=0,0,400,500`,
        type: "SpecificResource",
        source: { id: PAGE, type: "Canvas" },
        selector: { type: "FragmentSelector", value: "xywh=0,0,400,500" },
      },
    });
    const { asked, loaded, start } = await opened(copy);
    expect(asked).toEqual([]);
    // Told from a Manifest that holds it, as Clover tells the one it makes.
    expect(isLoneCanvas(loaded.manifest as never)).toBe(true);
    expect(start).toEqual({
      canvasId: PAGE,
      region: { x: 0, y: 0, w: 400, h: 500 },
    });
    // What it says of itself is what Clover carries for one it makes.
    expect(DESCRIPTIVE).toEqual(LONE_CANVAS);
  });

  it("is in Presentation 4's context where it is a Timeline or a Scene with none of its own", () => {
    const timeline = {
      id: `${ADDRESS}/timeline`,
      type: "Timeline",
      duration: 60,
    };
    const copy = startingAt(timeline, at({ time: 30 }, placesOf(timeline)));
    expect(copy).toMatchObject({
      "@context": "http://iiif.io/api/presentation/4/context.json",
      id: timeline.id,
      type: "Manifest",
      label: { none: [""] },
      items: [timeline],
      start: { selector: { value: "t=30" } },
    });
  });

  it("opens Presentation 2 at the Canvas alone, by its first Sequence's startCanvas", async () => {
    const places = placesOf(VERSION_2);
    expect(noStart(VERSION_2, places)).toBeUndefined();
    const copy = startingAt(
      VERSION_2,
      at({ canvas: 2, region: [0, 0, 10, 10] }, places),
    );
    expect(copy).toEqual({
      ...VERSION_2,
      sequences: [{ ...VERSION_2.sequences[0], startCanvas: PAGE }],
    });
    expect(VERSION_2.sequences[0]).not.toHaveProperty("startCanvas");
    const { asked, start } = await opened(copy);
    expect(asked).toEqual([]);
    expect(start).toEqual({ canvasId: PAGE });
    // Its Canvas by itself has nowhere to say where to begin.
    const [canvas] = VERSION_2.sequences[0].canvases;
    const lone = { "@context": VERSION_2["@context"], ...canvas };
    expect(noStart(lone, placesOf(lone))).toBe(
      "A Canvas by itself in Presentation 2 has no place to open at: give it in a Manifest, as JSON.",
    );
  });
});
