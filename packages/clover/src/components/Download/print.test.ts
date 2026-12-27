import choiceJson from "../../fixtures/iiif-cookbook/0033-choice.json";
import compositionJson from "../../fixtures/iiif-cookbook/0036-composition-from-multiple-images.json";
import missingJson from "../../fixtures/iiif-cookbook/0283-missing-image.json";
import { p4 } from "../../fixtures/presentation4";
import { resetAccess, setAccess } from "../../core/auth/access";
import { askAwaiting, resetAwaiting } from "../../core/auth/awaiting";
import { readPage } from "../../core/annotation-sets";
import type { Manifest } from "../../core/presentation";
import { initCloverI18n } from "../../i18n/config";
import { clearInfoCache } from "../../lib/renderer/sources/imageService";
import documentStills from "../../templates/document/Sheets.tsx?raw";
import { printable } from "./printable";
import { type PrintJob, print } from "./print";

/** Every resource of the Cookbook's the package keeps. */
const cookbook = import.meta.glob<Record<string, unknown>>(
  "../../fixtures/iiif-cookbook/*.json",
  { eager: true, import: "default" },
);

type Json = Record<string, any>;
type View = Window & typeof globalThis;

/** The pictures a view has asked for, in order. */
let asked: string[] = [];
/** Whether a picture fails to load. */
let refused: (src: string) => boolean;
/** When a picture comes: at once, unless a test holds it. */
let come: (src: string) => Promise<void>;
/** A picture's own size, as the browser reads it from the file. */
let sizeOf: (src: string) => { width: number; height: number };

/**
 * A tab as the press opens it: an empty document in a window of its own, whose `print`
 * and `close` are only counted, as no test opens a print dialog, and whose pictures come
 * as the test says, as jsdom loads none. As in a tab behind another (Chrome 128), a
 * picture says that it has loaded, and its `decode()` nothing at all.
 */
function openView(): View {
  const frame = document.body.appendChild(document.createElement("iframe"));
  const view = frame.contentWindow as View;
  view.print = vi.fn();
  view.close = vi.fn();
  const image = view.HTMLImageElement.prototype;
  image.decode = () => new Promise(() => {});
  const { get, set } = Object.getOwnPropertyDescriptor(image, "src")!;
  Object.defineProperty(image, "src", {
    get,
    set(this: HTMLImageElement, address: string) {
      set!.call(this, address);
      asked.push(this.src);
      void come(this.src).then(() =>
        this.dispatchEvent(
          new view.Event(refused(this.src) ? "error" : "load"),
        ),
      );
    },
  });
  for (const side of ["naturalWidth", "naturalHeight"] as const)
    Object.defineProperty(image, side, {
      get(this: HTMLImageElement) {
        const size = sizeOf(this.src);
        return side === "naturalWidth" ? size.width : size.height;
      },
    });
  return view;
}

const HOST = "https://example.org";
const MANIFEST = {
  id: `${HOST}/manifest`,
  type: "Manifest",
  label: { en: ["A book of hours"] },
  items: [] as Json[],
};

/** An image with a service, `width` by `height`. */
const image = (name: string, width = 3000, height = 4000): Json => ({
  id: `${HOST}/${name}/full/max/0/default.jpg`,
  type: "Image",
  format: "image/jpeg",
  width,
  height,
  service: [{ id: `${HOST}/${name}`, type: "ImageService3" }],
});

/** A Canvas that paints `bodies`, each `[body, target?]`, one filling it by default. */
const canvas = (
  n: number,
  bodies: Array<Json | [Json, string]> = [image(`p${n}`)],
  rest: Json = {},
): Json => {
  const id = `${HOST}/canvas/${n}`;
  return {
    id,
    type: "Canvas",
    label: { none: [`Page ${n}`] },
    width: 3000,
    height: 4000,
    items: [
      {
        id: `${id}/page`,
        type: "AnnotationPage",
        items: bodies.map((each, at) => {
          const [body, fragment = ""] = Array.isArray(each) ? each : [each];
          return {
            id: `${id}/painting/${at}`,
            type: "Annotation",
            motivation: ["painting"],
            body,
            target: `${id}${fragment}`,
          };
        }),
      },
    ],
    ...rest,
  };
};

const pages = (count: number, from = 1) =>
  Array.from({ length: count }, (_, at) => canvas(at + from));

/** An Image API 3 service's info.json. */
const info = (id: string, width = 3000, height = 4000, rest: Json = {}) => ({
  "@context": "http://iiif.io/api/image/3/context.json",
  id,
  type: "ImageService3",
  protocol: "http://iiif.io/api/image",
  profile: "level2",
  width,
  height,
  ...rest,
});

/**
 * A server: what each address answers. Every other `info.json` is a level 2 service's,
 * 3000 by 4000, and anything else is not found.
 */
const server = (answers: Record<string, unknown> = {}) =>
  vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    init?.signal?.throwIfAborted();
    const answer =
      url in answers
        ? answers[url]
        : url.endsWith("/info.json")
          ? info(url.slice(0, -"/info.json".length))
          : 404;
    if (answer instanceof Error) throw answer;
    return typeof answer === "number"
      ? new Response("", { status: answer })
      : new Response(JSON.stringify(answer));
  });

/** Prints a Manifest, all its Canvases unless told otherwise. */
function start(json: Json = {}, job: Partial<PrintJob> = {}) {
  const manifest = { ...MANIFEST, ...json } as unknown as Manifest;
  const view = openView();
  const done = print(view, {
    manifest,
    canvases: manifest.items as never,
    addedSets: [],
    request: { fetch: server() as never },
    ...job,
  });
  return { view, doc: view.document, done };
}

/** The same, once it is ready to print. */
async function printed(json?: Json, job?: Partial<PrintJob>) {
  const started = start(json, job);
  await started.done;
  return started;
}

const button = (doc: Document, name: string) =>
  [...doc.querySelectorAll("button")].find(
    ({ textContent }) => textContent === name,
  )!;
const texts = (doc: ParentNode, selector: string) =>
  [...doc.querySelectorAll(selector)].map(({ textContent }) => textContent);
const sheets = (doc: Document) => [
  ...doc.querySelectorAll<HTMLElement>(".sheet"),
];
const pictures = (within: ParentNode) => [
  ...within.querySelectorAll<HTMLImageElement>(".box img"),
];
/** Where each picture lies: in a box of its own, never beside the words (see `print.ts`). */
const places = (within: ParentNode) =>
  pictures(within).map(({ parentElement }) => parentElement!);
const status = (doc: Document) => doc.querySelector('[role="status"]')!;
/** What the cover says is not included, in order: none where it says nothing. */
const leftOut = (doc: Document) => {
  const heading = [...doc.querySelectorAll("h2")].find(
    ({ textContent }) => textContent === "Not included",
  );
  return heading ? texts(heading.nextElementSibling!, "li") : null;
};

describe("print", () => {
  beforeEach(() => {
    initCloverI18n({ lng: "en" });
    asked = [];
    refused = () => false;
    come = async () => {};
    sizeOf = () => ({ width: 0, height: 0 });
  });
  afterEach(() => {
    document.body.replaceChildren();
    clearInfoCache();
    resetAccess();
    resetAwaiting();
    askAwaiting(async () => {});
    vi.useRealTimers();
  });

  describe("the view's document", () => {
    it("is titled and headed by the Manifest's name, in its language", async () => {
      const { doc } = await printed({ label: { ja: ["時祷書"] } });
      expect(doc.title).toBe("時祷書");
      expect(doc.documentElement).toHaveAttribute("lang", "ja");
      expect(doc.documentElement).toHaveAttribute("dir", "ltr");
      expect(texts(doc, "h1")).toEqual(["時祷書"]);
      expect(doc.querySelector("h1")).toHaveAttribute("lang", "ja");
    });

    it("is written right to left where its language is", async () => {
      const { doc } = await printed({
        label: { ar: ["كتاب الساعات"] },
        metadata: [{ label: { ar: ["لغة"] }, value: { en: ["Latin."] } }],
      });
      expect(doc.documentElement).toHaveAttribute("lang", "ar");
      expect(doc.documentElement).toHaveAttribute("dir", "rtl");
      // A value of another language in it runs its own way, as Clover's words do.
      for (const element of [doc.querySelector("td"), button(doc, "Print")]) {
        expect(element).toHaveAttribute("lang", "en");
        expect(element).toHaveAttribute("dir", "ltr");
      }
      expect(doc.querySelector("th")).toHaveAttribute("dir", "rtl");
    });

    it("reads the Root's language of several", async () => {
      const label = { en: ["A book of hours"], fr: ["Un livre d’heures"] };
      const { doc } = await printed({ label }, { language: "fr" });
      expect(doc.title).toBe("Un livre d’heures");
      expect(doc.documentElement).toHaveAttribute("lang", "fr");
    });

    it("takes the page's language for a name in none, else Clover's", async () => {
      const label = { none: ["MS 14"] };
      const inPage = await printed({ label }, { hostLanguage: "de" });
      expect(inPage.doc.documentElement).toHaveAttribute("lang", "de");
      expect(inPage.doc.querySelector("h1")).not.toHaveAttribute("lang");
      const alone = await printed({ label });
      expect(alone.doc.documentElement).toHaveAttribute("lang", "en");
    });

    it.each([
      ["no label", undefined],
      ["an empty one", { en: [""] }],
      ["one that says nothing", { en: ["-"] }],
    ])("is named by its address where it has %s", async (_, label) => {
      const { doc } = await printed({ label }, { hostLanguage: "fr" });
      expect(doc.title).toBe(MANIFEST.id);
      expect(texts(doc, "h1")).toEqual([MANIFEST.id]);
      expect(doc.documentElement).toHaveAttribute("lang", "fr");
    });

    it("is named by Clover's word where it has no address either", async () => {
      const { doc } = await printed({ id: undefined, label: undefined });
      expect(doc.title).toBe("Print");
      expect(texts(doc, "h1")).toEqual(["Print"]);
    });

    it("marks Clover's words against its own language, not the page's", async () => {
      const film = { id: `${HOST}/film.mp4`, type: "Video" };
      const { doc } = await printed(
        {
          label: { ja: ["時祷書"] },
          items: [canvas(1), canvas(2, [film])],
        },
        { hostLanguage: "en" },
      );
      const heading = doc.querySelector("main > :first-child h2");
      expect(heading).toHaveTextContent("Not included");
      for (const words of [
        button(doc, "Print"),
        button(doc, "Close"),
        heading,
        status(doc).querySelector("span"),
      ])
        expect(words).toHaveAttribute("lang", "en");
      const same = await printed({}, { hostLanguage: "ja" });
      expect(button(same.doc, "Print")).not.toHaveAttribute("lang");
    });

    it("lays itself out at a phone's own width", async () => {
      const { doc } = await printed();
      expect(
        doc.querySelector<HTMLMetaElement>('meta[name="viewport"]')?.content,
      ).toBe("width=device-width, initial-scale=1");
    });

    it("gives its `<style>` the page's nonce where it can make no sheet", async () => {
      const script = document.head.appendChild(
        document.createElement("script"),
      );
      script.nonce = "r4nd0m";
      const { doc } = await printed();
      script.remove();
      expect(doc.querySelector("style")?.nonce).toBe("r4nd0m");
    });
  });

  describe("the cover", () => {
    it("carries the resource's own words, its table's rows each headed", async () => {
      const { doc } = await printed({
        summary: { en: ["<p>Made in <b>Paris</b>.</p><p>Bound in 1490.</p>"] },
        metadata: [
          { label: { en: ["Date"] }, value: { none: ["ca. 1460"] } },
          { label: { fr: ["Lieu"] }, value: { fr: ["Paris", "Rouen"] } },
          { label: { en: ["Nothing"] }, value: { en: [""] } },
        ],
        requiredStatement: {
          label: { en: ["Attribution"] },
          value: { en: ["Provided by\nExample Library"] },
        },
      });
      const cover = doc.querySelector("main > section")!;
      // HTML as plain text, a paragraph a line.
      expect(texts(cover, "p")[0]).toBe("Made in Paris.\nBound in 1490.");
      const rows = [...cover.querySelectorAll("tr")].map((row) =>
        [...row.children].map(({ textContent }) => textContent),
      );
      expect(rows).toEqual([
        ["Date", "ca. 1460"],
        ["Lieu", "Paris\nRouen"],
        // Plain text with its own line breaks.
        ["Attribution", "Provided by\nExample Library"],
      ]);
      expect(cover.querySelectorAll("table")).toHaveLength(1);
      for (const header of cover.querySelectorAll("th"))
        expect(header).toHaveAttribute("scope", "row");
      expect(cover.querySelectorAll("th")).toHaveLength(3);
      expect(cover.querySelectorAll("td")[0]).not.toHaveAttribute("lang");
      expect(cover.querySelectorAll("td")[1]).toHaveAttribute("lang", "fr");
    });

    it("reads each of several values on its own, its markup's words with it", async () => {
      const { doc } = await printed({
        metadata: [
          {
            label: { en: ["Places"] },
            value: { en: ["<span>Paris</span>", "<span>Rouen</span>"] },
          },
          {
            label: { en: ["Notes"] },
            value: { en: ["<p>Bound in 1490.</p>", "", "Rebound\nin 1812"] },
          },
        ],
        requiredStatement: {
          label: { en: ["Provided by"] },
          // An image's own words stand in for it (1.1.1).
          value: {
            en: ['<a href="/"><img src="/l.png" alt="Example &amp; Co."></a>'],
          },
        },
      });
      expect(texts(doc, "td")).toEqual([
        "Paris\nRouen",
        "Bound in 1490.\nRebound\nin 1812",
        "Example & Co.",
      ]);
    });

    it("says a value as it is written where it is not HTML, a `<` in it too", async () => {
      const { doc } = await printed({
        summary: { en: ["Letters from <unknown>, his uncle"] },
        metadata: [
          { label: { en: ["Scale"] }, value: { en: ["3 < 4 and 5 > 2"] } },
        ],
      });
      expect(texts(doc, "main > section > p")[0]).toBe(
        "Letters from <unknown>, his uncle",
      );
      expect(texts(doc, "td")).toEqual(["3 < 4 and 5 > 2"]);
    });

    it.each([
      ["a string", "http://creativecommons.org/publicdomain/mark/1.0/"],
      [
        "an object",
        { id: "http://creativecommons.org/publicdomain/mark/1.0/" },
      ],
    ])("links the rights given as %s", async (_, rights) => {
      const { doc } = await printed({ rights });
      const address = "http://creativecommons.org/publicdomain/mark/1.0/";
      const link = doc.querySelector(`a[href="${address}"]`);
      expect(link).toHaveTextContent(address);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });

    it("links only what Clover follows, and says the rest", async () => {
      const { doc } = await printed({
        id: "urn:uuid:14",
        rights: "All rights reserved",
        homepage: [
          {
            id: "javascript:alert(1)",
            type: "Text",
            label: { en: ["Its page"] },
          },
          {
            id: `${HOST}/fr`,
            type: "Text",
            label: { en: ["The catalog’s"] },
            language: ["fr"],
          },
          { id: `${HOST}/unnamed`, type: "Text" },
        ],
        provider: [
          {
            id: "https://example.edu",
            type: "Agent",
            label: { en: ["Example Library"] },
            homepage: [{ id: "data:text/html,1", type: "Text" }],
          },
        ],
      });
      expect(
        [...doc.querySelectorAll("a")].map((link) => [
          link.getAttribute("href"),
          link.textContent,
          link.hreflang,
        ]),
      ).toEqual([
        [`${HOST}/fr`, "The catalog’s", "fr"],
        [`${HOST}/unnamed`, `${HOST}/unnamed`, ""],
      ]);
      expect(texts(doc, "p")).toEqual(
        expect.arrayContaining([
          "All rights reserved",
          "Its page",
          "Example Library",
          "urn:uuid:14",
        ]),
      );
    });

    it("shows each provider by its name and its logo, by the logo's own address", async () => {
      const homepage = {
        id: "https://example.edu/library",
        type: "Text",
        label: { en: ["Library home"] },
      };
      const { doc } = await printed({
        provider: [
          {
            type: "Agent",
            label: { en: ["Example Library"] },
            homepage: [homepage],
            logo: [image("logo", 400, 100)],
          },
          // Named as its homepage is, where it has no name of its own.
          { type: "Agent", homepage: [homepage] },
        ],
      });
      const [first, second] = doc.querySelectorAll<HTMLAnchorElement>(
        `a[href="${homepage.id}"]`,
      );
      const logo = first.querySelector("img")!;
      expect(logo.src).toBe(`${HOST}/logo/full/max/0/default.jpg`);
      // Its name is beside it, so the picture says nothing more, in no language.
      expect(logo.alt).toBe("");
      expect(logo).not.toHaveAttribute("lang");
      expect(first).toHaveTextContent("Example Library");
      expect(first.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
      expect(second).toHaveTextContent("Library home");
    });

    it("keeps a provider's name where its logo does not load", async () => {
      refused = (src) => src.includes("/logo/");
      const { doc, view } = await printed({
        items: pages(1),
        provider: [
          {
            type: "Agent",
            label: { en: ["Example Library"] },
            logo: [image("logo")],
          },
        ],
      });
      expect(texts(doc, "p")).toContain("Example Library");
      expect(doc.querySelector(".logo")).toBeNull();
      expect(view.print).toHaveBeenCalledTimes(1);
    });

    // Presentation 2's `logo`, read as a provider with nothing but it.
    it("names a logo by Clover's word where its provider has no name", async () => {
      refused = (src) => src.includes("/lost/");
      const unnamed = (name: string) => ({
        id: "http://example.org/provider",
        type: "Agent",
        label: { none: [""] },
        logo: [image(name)],
      });
      const { doc } = await printed({
        label: { ja: ["時祷書"] },
        provider: [unnamed("logo"), unnamed("lost")],
      });
      const logos = doc.querySelectorAll<HTMLImageElement>(".logo");
      expect(logos).toHaveLength(1);
      expect(logos[0].alt).toBe("Logo");
      expect(logos[0]).toHaveAttribute("lang", "en");
      // The other, which did not load, leaves no empty line.
      expect(texts(doc, "main > section > p")).toEqual(["", MANIFEST.id]);
    });
  });

  describe("the pages", () => {
    it("are one for each Canvas that paints an image, headed and named by it", async () => {
      const { doc, view } = await printed({
        items: [
          canvas(1),
          canvas(2, undefined, { label: { fr: ["Verso"] } }),
          // Labels that say nothing: named by their place, as figures.
          canvas(3, undefined, { label: { en: ["-"] } }),
          canvas(4, undefined, { label: undefined }),
        ],
      });
      expect(sheets(doc)).toHaveLength(4);
      const names = ["Page 1", "Verso", "3 / 4", "4 / 4"];
      expect(texts(doc, ".sheet h2")).toEqual(names);
      expect(pictures(doc).map(({ alt }) => alt)).toEqual(names);
      expect(doc.querySelectorAll(".sheet h2")[1]).toHaveAttribute(
        "lang",
        "fr",
      );
      expect(pictures(doc)[1]).toHaveAttribute("lang", "fr");
      expect(leftOut(doc)).toBeNull();
      expect(view.print).toHaveBeenCalledTimes(1);
    });

    it("are named by their place in the resource, not in what is printed", async () => {
      const items = [1, 2, 3].map((n) =>
        canvas(n, undefined, { label: undefined }),
      );
      const { doc } = await printed(
        { items },
        { canvases: [items[2]] as never },
      );
      expect(texts(doc, ".sheet h2")).toEqual(["3 / 3"]);
    });

    it("carry the Canvas's own statement and rights", async () => {
      const { doc } = await printed({
        items: [
          canvas(1, undefined, {
            requiredStatement: {
              label: { en: ["Credit"] },
              value: { en: ["Another library"] },
            },
            rights: "http://rightsstatements.org/vocab/InC/1.0/",
          }),
          canvas(2),
        ],
      });
      const [first, second] = sheets(doc);
      expect(first.querySelector("th")).toHaveTextContent("Credit");
      expect(first.querySelector("td")).toHaveTextContent("Another library");
      expect(
        first.querySelector(
          'a[href="http://rightsstatements.org/vocab/InC/1.0/"]',
        ),
      ).not.toBeNull();
      expect(second.querySelector("table, a")).toBeNull();
    });

    it("have a box of the Canvas's shape", async () => {
      const { doc } = await printed({ items: pages(1) });
      const box = doc.querySelector<HTMLElement>(".box")!;
      expect(box.style.aspectRatio).toBe("3000 / 4000");
      expect(box.parentElement!.style.aspectRatio).toBe("3000 / 4000");
    });

    it("list what is not included, by name, else by place, in order", async () => {
      const film = { id: `${HOST}/film.mp4`, type: "Video" };
      const pdf = {
        id: `${HOST}/paper.pdf`,
        type: "Text",
        format: "application/pdf",
      };
      refused = (src) => src.includes("/p5/");
      const { doc, view } = await printed({
        items: [
          canvas(1),
          canvas(2, [film], { label: { en: ["Newsreel"] } }),
          canvas(3, [pdf], { label: undefined }),
          { id: `${HOST}/scene`, type: "Scene", label: { en: ["Statue"] } },
          canvas(5),
          { id: `${HOST}/sound`, type: "Timeline", label: { none: ["-"] } },
        ],
      });
      expect(texts(doc, ".sheet h2")).toEqual(["Page 1"]);
      expect(leftOut(doc)).toEqual([
        "Newsreel",
        "3 / 6",
        "Statue",
        "Page 5",
        "6 / 6",
      ]);
      // Said as well, for one who does not see that list come (WCAG 4.1.3).
      expect(status(doc).textContent).toBe("2 / 2 Not included (5)");
      expect(view.print).toHaveBeenCalledTimes(1);
    });

    it("leave a Canvas with nothing painted to that list (Cookbook 0283)", async () => {
      const { doc } = await printed(p4(missingJson));
      expect(texts(doc, ".sheet h2")).toEqual(["f. 1r", "f. 2r", "f. 2v"]);
      expect(leftOut(doc)).toEqual(["f. 1v — MISSING"]);
    });

    it("leave to that list a Canvas of no size, its image of none either", async () => {
      const unsized = { width: undefined, height: undefined };
      const { doc } = await printed({
        items: [canvas(1, [{ ...image("p1"), ...unsized }], unsized)],
      });
      expect(sheets(doc)).toHaveLength(0);
      expect(leftOut(doc)).toEqual(["Page 1"]);
    });

    /*
     * Print is offered by a look of its own (`hasDownloads.ts`), as this view's reading of
     * a Canvas loads only with a press: held here to what a press makes, so it is offered
     * for no Canvas it can only leave out. Every service answers, and every picture comes.
     */
    it("are of each Canvas Print is offered for, and of no other, across the Cookbook", async () => {
      const seen = { yes: 0, no: 0 };
      const wrong: unknown[] = [];
      for (const [path, json] of Object.entries(cookbook)) {
        if (json.type !== "Manifest") continue;
        const manifest = p4(json) as Json;
        for (const each of (manifest.items ?? []) as Json[]) {
          const { doc } = await printed(manifest, {
            canvases: [each] as never,
          });
          const made = sheets(doc).length === 1;
          if (printable(each) !== made) wrong.push([path, each.id, made]);
          seen[made ? "yes" : "no"] += 1;
          document.body.replaceChildren();
        }
      }
      expect(wrong).toEqual([]);
      expect(seen.yes).toBeGreaterThan(50);
      expect(seen.no).toBeGreaterThan(8);
    }, 60_000);

    // Images with no service, one Print may ask for whole and one it may not (D21).
    const plain: Json = { ...image("plain", 1200, 1600), service: undefined };
    const scan: Json = { ...image("scan", 2400, 3200), service: undefined };
    const film = { id: `${HOST}/film.mp4`, type: "Video" };
    const choice = (...items: Json[]) => ({ type: "Choice", items });
    it.each<[string, Array<Json | [Json, string]>, boolean]>([
      ["an image beside a film", [film, plain], true],
      ["two images, one of them too large", [plain, scan], false],
      ["a Choice that starts on one it may", [choice(plain, scan)], true],
      ["a Choice that starts on one it may not", [choice(scan, plain)], false],
      ["a Choice of a film and an image", [choice(film, plain)], true],
      [
        "a part of an image",
        [{ type: "SpecificResource", source: plain }],
        true,
      ],
      [
        "an image by its address alone",
        [{ type: "SpecificResource", source: plain.id }],
        false,
      ],
      [
        "an animation that opens on words",
        [
          [{ type: "TextualBody", value: "Ready?" }, "#t=0,1"],
          [plain, "#t=1,2"],
          [image("p2"), "#t=2,3"],
        ],
        true,
      ],
    ])("are of what Print is offered for: %s", async (_, bodies, made) => {
      const items = [canvas(1, bodies)];
      expect(printable(items[0])).toBe(made);
      const { doc } = await printed({ items });
      expect(leftOut(doc)).toEqual(made ? null : ["Page 1"]);
      expect(pictures(doc).map(({ src }) => src)).toEqual(
        made ? [plain.id] : [],
      );
    });

    it("never ask to print where no picture came, and say what is missing", async () => {
      refused = () => true;
      const { doc, view } = await printed({ items: pages(2) });
      expect(sheets(doc)).toHaveLength(0);
      expect(leftOut(doc)).toEqual(["Page 1", "Page 2"]);
      expect(status(doc).textContent).toBe("2 / 2 Not included (2)");
      expect(view.print).not.toHaveBeenCalled();
    });
  });

  describe("the pictures", () => {
    it("are asked for as Document asks for its stills", async () => {
      const { doc } = await printed({ items: pages(1) });
      const { width } = /full\/(?<width>\d+),1600\//.exec(
        pictures(doc)[0].src,
      )!.groups!;
      expect(width).toBe("1200");
      expect(documentStills).toContain("const STILL_SIZE = 1600;");
    });

    it.each([
      [
        "no larger than the image",
        info(`${HOST}/p1`, 600, 800),
        `${HOST}/p1/full/max/0/default.jpg`,
      ],
      [
        "within the server's limits",
        info(`${HOST}/p1`, 3000, 4000, { maxWidth: 900 }),
        `${HOST}/p1/full/675,900/0/default.jpg`,
      ],
      [
        "at level 0, a size it lists",
        info(`${HOST}/p1`, 3000, 4000, {
          profile: "level0",
          sizes: [
            { width: 750, height: 1000 },
            { width: 1500, height: 2000 },
          ],
        }),
        `${HOST}/p1/full/1500,2000/0/default.jpg`,
      ],
    ])("are asked for %s", async (_, answer, expected) => {
      const { doc } = await printed(
        { items: pages(1) },
        {
          request: {
            fetch: server({ [`${HOST}/p1/info.json`]: answer }) as never,
          },
        },
      );
      expect(pictures(doc).map(({ src }) => src)).toEqual([expected]);
    });

    it("are each where the Canvas paints them, the first named as the page is (Cookbook 0036)", async () => {
      const composition = p4(compositionJson);
      const [folio, miniature] = composition.items[0].items[0].items.map(
        ({ body }: Json) => [body].flat()[0],
      );
      sizeOf = (src) =>
        src.includes("miniature")
          ? { width: 2138, height: 2414 }
          : { width: 7216, height: 5412 };
      const { doc } = await printed(composition, {
        request: {
          fetch: server(
            Object.fromEntries(
              [folio, miniature].map(({ service, width, height }) => [
                `${service[0].id}/info.json`,
                info(service[0].id, width, height),
              ]),
            ),
          ) as never,
        },
      });
      const [page, inset] = pictures(doc);
      const [pagePlace, insetPlace] = places(doc);
      expect(page.alt).toBe(
        "f. 033v-034r [Chilpéric Ier tue Galswinthe, se remarie et est assassiné]",
      );
      expect(pagePlace.style.cssText).toMatch(/left: 0%; top: 0%; width: 100%/);
      // The miniature, by its own label, in its own language, where it was cut from.
      expect(inset.alt).toBe(
        "Miniature [Chilpéric Ier tue Galswinthe, se remarie et est assassiné]",
      );
      expect(inset).toHaveAttribute("lang", "fr");
      const { left, top, width } = insetPlace.style;
      expect(parseFloat(left)).toBeCloseTo((100 * 3949) / 7216, 0);
      expect(parseFloat(top)).toBeCloseTo((100 * 994) / 5412, 0);
      expect(parseFloat(width)).toBeCloseTo((100 * 1091) / 7216, 0);
      // Asked for at the size it is there, not at a whole page's.
      expect(inset.src).toMatch(/\/full\/24\d,27\d\//);
    });

    it("name no picture twice: another on the page with no label says nothing", async () => {
      const { doc } = await printed({
        items: [canvas(1, [image("a"), [image("b"), "#xywh=0,0,300,400"]])],
      });
      expect(pictures(doc).map(({ alt }) => alt)).toEqual(["Page 1", ""]);
    });

    it("are whole in their place, turned as the Canvas turns them", async () => {
      const turned = (rotation: string) => ({
        type: "SpecificResource",
        source: image("wide", 4000, 1000),
        selector: { type: "ImageApiSelector", rotation },
      });
      sizeOf = () => ({ width: 1600, height: 400 });
      const { doc } = await printed({
        items: [
          canvas(1, [[image("wide", 4000, 1000), "#xywh=0,0,2000,2000"]]),
          canvas(2, [turned("90")]),
          canvas(3, [turned("!180")]),
        ],
      });
      const [plain, onItsSide, mirrored] = places(doc);
      const placed = ({ style }: HTMLElement) =>
        [style.left, style.top, style.width, style.height].map(parseFloat);
      // 4 by 1 in a square of 2000: 2000 by 500, in its middle. The Canvas is 3000 by 4000.
      expect(placed(plain)[0]).toBeCloseTo(0);
      expect(placed(plain)[1]).toBeCloseTo((100 * 750) / 4000);
      expect(placed(plain)[2]).toBeCloseTo((100 * 2000) / 3000);
      expect(placed(plain)[3]).toBeCloseTo((100 * 500) / 4000);
      expect(plain.style.transform).toBe("");
      // On its side, 4000 long down the Canvas: 1000 across, once it is turned.
      expect(placed(onItsSide)[2]).toBeCloseTo((100 * 4000) / 3000);
      expect(placed(onItsSide)[3]).toBeCloseTo((100 * 1000) / 4000);
      expect(placed(onItsSide)[0]).toBeCloseTo((100 * -500) / 3000);
      expect(onItsSide.style.transform).toBe("rotate(90deg) scaleX(1)");
      expect(mirrored.style.transform).toBe("rotate(180deg) scaleX(-1)");
    });

    /*
     * A server that cuts no region (level 0), and an image with none, give all of an image
     * the Canvas shows a part of: the part is cut out of it here, as the Canvas cuts it.
     */
    it("show only the part of an image the Canvas does, whoever cuts it", async () => {
      const part = (source: Json, region: string) => ({
        type: "SpecificResource",
        source,
        selector: { type: "ImageApiSelector", region },
      });
      const unserved: Json = {
        ...image("small", 1200, 1600),
        service: undefined,
      };
      const right = "1500,0,1500,4000";
      const items = [
        part(image("cuts"), right),
        part(image("level0"), right),
        part(unserved, "pct:50,0,50,100"),
        // One that is not to be read: all of it, as the Canvas shows.
        part(unserved, "square"),
      ].map((body, at) => canvas(at + 1, [body]));
      sizeOf = (src) =>
        src.includes("/cuts/")
          ? { width: 600, height: 1600 }
          : { width: 750, height: 1000 };
      const { doc } = await printed(
        { items },
        {
          request: {
            fetch: server({
              [`${HOST}/level0/info.json`]: info(`${HOST}/level0`, 3000, 4000, {
                profile: "level0",
                sizes: [{ width: 750, height: 1000 }],
              }),
            }) as never,
          },
        },
      );
      expect(pictures(doc).map(({ src }) => src)).toEqual([
        `${HOST}/cuts/1500,0,1500,4000/600,1600/0/default.jpg`,
        `${HOST}/level0/full/750,1000/0/default.jpg`,
        unserved.id,
        unserved.id,
      ]);
      const placed = ({ style }: HTMLElement) =>
        [style.left, style.top, style.width, style.height].map(parseFloat);
      // A half as wide as the Canvas and as tall, in its middle.
      expect(places(doc).map(placed)).toEqual([
        [25, 0, 50, 100],
        [25, 0, 50, 100],
        [25, 0, 50, 100],
        [0, 0, 100, 100],
      ]);
      expect(places(doc).map(({ style }) => style.overflow)).toEqual([
        "",
        "hidden",
        "hidden",
        "",
      ]);
      // Of each picture, twice as wide as its place, the right half.
      for (const picture of pictures(doc).slice(1, 3))
        expect(placed(picture)).toEqual([-100, 0, 200, 100]);
      expect(leftOut(doc)).toBeNull();
    });

    it("show one under another with nothing in places, and never the words", async () => {
      const id = `${HOST}/canvas/1`;
      const overlay = {
        id: `${HOST}/overlay.png`,
        type: "Image",
        format: "image/png",
        width: 1200,
        height: 1600,
      };
      const line = {
        id: `${id}/text/1`,
        type: "Annotation",
        motivation: ["supplementing"],
        body: { type: "TextualBody", value: "Dear Anna,", language: "en" },
        target: `${id}#xywh=300,400,900,200`,
      };
      const annotations = [
        { id: `${id}/text`, type: "AnnotationPage", items: [line] },
      ];
      const { doc, view } = await printed({
        items: [canvas(1, [image("p1"), overlay], { annotations })],
      });
      const groundOf = (element: Element) =>
        view.getComputedStyle(element).backgroundColor;
      // From the back: the words, white over all of the page, then each picture, clear.
      const [words, white, ...held] = doc.querySelector(".box")!.children;
      expect(words).toHaveTextContent("Dear Anna,");
      expect(groundOf(white)).toBe("rgb(255, 255, 255)");
      expect((white as HTMLElement).style).toMatchObject({
        left: "0%",
        top: "0%",
        width: "100%",
        height: "100%",
      });
      expect(held).toHaveLength(2);
      for (const each of held) {
        expect(groundOf(each)).toBe("rgba(0, 0, 0, 0)");
        expect(groundOf(each.querySelector("img")!)).toBe("rgba(0, 0, 0, 0)");
      }
    });

    it("are those the Canvas starts on (Cookbook 0033)", async () => {
      const { doc } = await printed(p4(choiceJson));
      expect(pictures(doc).map(({ src }) => src)).toEqual([
        expect.stringContaining("dee-natural"),
      ]);
    });

    it("are a Choice's in the language read, of its images alone", async () => {
      const choice = (...items: Json[]) => ({ type: "Choice", items });
      const pdf = {
        id: `${HOST}/paper.pdf`,
        type: "Text",
        format: "application/pdf",
      };
      const { doc } = await printed(
        {
          items: [
            canvas(1, [
              choice(
                { ...image("english"), language: ["en"] },
                { ...image("french"), language: ["fr"] },
              ),
            ]),
            canvas(2, [choice(pdf, image("scan"))]),
            canvas(3, [
              choice(
                { ...pdf, language: ["fr"] },
                { ...image("anglais"), language: ["en"] },
                { ...image("francais"), language: ["fr"] },
              ),
            ]),
          ],
        },
        { language: "fr" },
      );
      expect(pictures(doc).map(({ src }) => src.split("/")[3])).toEqual([
        "french",
        "scan",
        "francais",
      ]);
      expect(leftOut(doc)).toBeNull();
    });

    /*
     * Where a service cannot say what it can answer, the image's own address gives all of
     * it, however large: taken only where the resource says it is no larger than a page's
     * picture (D21).
     */
    describe("with no service that answers", () => {
      const small = { ...image("p1", 1200, 1600) };
      const large = { ...image("p1", 1201, 1601) };
      const unsized = { ...image("p1"), width: undefined, height: undefined };
      const unserved = (body: Json) => ({ ...body, service: undefined });
      const failing = {
        [`${HOST}/p1/info.json`]: new TypeError("Failed to fetch"),
      };
      const guarded = {
        [`${HOST}/p1/info.json`]: info(`${HOST}/p1`, 1200, 1600, {
          service: [
            {
              id: `${HOST}/p1/probe`,
              type: "AuthProbeService2",
              service: [{ type: "AuthAccessService2", profile: "active" }],
            },
          ],
        }),
      };
      it.each<[string, Json, Record<string, unknown>, boolean]>([
        ["none, small", unserved(small), {}, true],
        ["none, large", unserved(large), {}, false],
        ["none, of no size said", unserved(unsized), {}, false],
        [
          "none, of a side of nothing",
          unserved({ ...small, width: 0 }),
          {},
          false,
        ],
        ["its info.json refused, small", small, failing, true],
        ["its info.json refused, large", large, failing, false],
        ["access not granted, small", small, guarded, true],
        ["access not granted, large", large, guarded, false],
      ])("%s", async (_, body, answers, taken) => {
        const { doc } = await printed(
          { items: [canvas(1, [body])] },
          { request: { fetch: server(answers) as never } },
        );
        expect(pictures(doc).map(({ src }) => src)).toEqual(
          taken ? [body.id] : [],
        );
        expect(leftOut(doc)).toEqual(taken ? null : ["Page 1"]);
        // Offered by the same rule, but where there is a service, which alone can say.
        expect(printable(canvas(1, [body]))).toBe(taken || !!body.service);
      });

      it("asks the service once access to it is granted", async () => {
        setAccess(`${HOST}/p1`, { granted: true } as never);
        const { doc } = await printed(
          { items: [canvas(1, [large])] },
          { request: { fetch: server(guarded) as never } },
        );
        expect(pictures(doc).map(({ src }) => src)).toEqual([
          `${HOST}/p1/full/max/0/default.jpg`,
        ]);
      });

      // Someone let in to a page of a book is let in to the rest, never shown or not.
      it("first asks whether access held for another image opens it", async () => {
        const { doc, done } = start(
          { items: [canvas(1, [large]), canvas(2)] },
          { request: { fetch: server(guarded) as never } },
        );
        askAwaiting(async (address, probes) => {
          expect(probes).toEqual([
            expect.objectContaining({ id: `${HOST}/p1/probe` }),
          ]);
          await new Promise((answered) => setTimeout(answered));
          setAccess(address, { granted: true, credentials: true });
        });
        await done;
        expect(pictures(doc).map(({ src }) => src)).toEqual([
          `${HOST}/p1/full/max/0/default.jpg`,
          `${HOST}/p2/full/1200,1600/0/default.jpg`,
        ]);
      });
    });

    it("ask a static service for what it lists, else for the image whole", async () => {
      const id = `${HOST}/p1`;
      const asks = async (rest: Json) => {
        asked = [];
        clearInfoCache();
        const still = info(id, 12000, 16000, { profile: "level0", ...rest });
        const fetch = server({ [`${id}/info.json`]: still }) as never;
        await printed(
          { items: [canvas(1, [image("p1", 12000, 16000)])] },
          { request: { fetch } },
        );
        return asked;
      };
      expect(await asks({})).toEqual([`${id}/full/max/0/default.jpg`]);
      const sizes = [750, 1500, 3000].map((width) => ({
        width,
        height: (width * 4) / 3,
      }));
      expect(await asks({ sizes })).toEqual([
        `${id}/full/1500,2000/0/default.jpg`,
      ]);
    });

    it("are taken from the image's own address where its service's do not load", async () => {
      const own = `${HOST}/p1.jpg`;
      const body = { ...image("p1", 1200, 1600), id: own };
      refused = (src) => src !== own;
      const whole = await printed({ items: [canvas(1, [body])] });
      expect(asked).toEqual([`${HOST}/p1/full/1200,1600/0/default.jpg`, own]);
      expect(pictures(whole.doc).map(({ src }) => src)).toEqual([own]);
      expect(leftOut(whole.doc)).toBeNull();

      // Of a part, the image is cut here.
      const part = {
        type: "SpecificResource",
        source: body,
        selector: { type: "ImageApiSelector", region: "300,0,600,1600" },
      };
      const cut = await printed({ items: [canvas(1, [part])] });
      const [picture] = pictures(cut.doc);
      expect(picture.src).toBe(own);
      expect(picture.style.left).toBe("-50%");
      expect(picture.style.width).toBe("200%");

      // On the terms any image with no service is: none too large, nor of no size.
      for (const size of [{ height: 1601 }, { width: undefined }]) {
        asked = [];
        const { doc } = await printed({
          items: [canvas(1, [{ ...body, ...size }])],
        });
        expect(asked).not.toContain(own);
        expect(leftOut(doc)).toEqual(["Page 1"]);
      }

      // Nor one that failed there, a second time.
      asked = [];
      refused = () => true;
      await printed({ items: [canvas(1, [{ ...body, service: [] }])] });
      expect(asked).toEqual([own]);
    });

    it("wait, each page of one guarded image, for the one answer", async () => {
      const probe = {
        id: `${HOST}/p1/probe`,
        type: "AuthProbeService2",
        service: [{ type: "AuthAccessService2", profile: "active" }],
      };
      const guarded = {
        [`${HOST}/p1/info.json`]: info(`${HOST}/p1`, 3000, 4000, {
          service: [probe],
        }),
      };
      const { doc, done } = start(
        { items: [canvas(1, [image("p1")]), canvas(2, [image("p1")])] },
        { request: { fetch: server(guarded) as never } },
      );
      const ask = vi.fn(async (address: string) => {
        await new Promise((answered) => setTimeout(answered));
        setAccess(address, { granted: true, credentials: true });
      });
      askAwaiting(ask);
      await done;
      expect(ask).toHaveBeenCalledTimes(1);
      expect(leftOut(doc)).toBeNull();
      expect(sheets(doc)).toHaveLength(2);
    });

    it("of a page all come, or none: its other pictures are not a page", async () => {
      refused = (src) => src.includes("/b/");
      const { doc } = await printed({
        items: [canvas(1, [image("a"), [image("b"), "#xywh=0,0,300,400"]])],
      });
      expect(sheets(doc)).toHaveLength(0);
      expect(leftOut(doc)).toEqual(["Page 1"]);
    });

    it("of a Canvas whose painting is only named are found by fetching it", async () => {
      const whole = canvas(1);
      const named = {
        ...whole,
        items: [{ id: whole.items[0].id, type: "AnnotationPage" }],
      };
      const { doc } = await printed(
        { items: [named] },
        {
          request: {
            fetch: server({
              [whole.items[0].id]: {
                "@context": "http://iiif.io/api/presentation/3/context.json",
                ...whole.items[0],
              },
            }) as never,
          },
        },
      );
      expect(pictures(doc)).toHaveLength(1);
      // The Manifest is as it was.
      expect(named.items[0]).not.toHaveProperty("items");
    });
  });

  describe("the text", () => {
    const line = (
      n: number,
      id: string,
      value: string,
      xywh: string,
      rest: Json = {},
    ) => ({
      id: `${HOST}/text/${id}`,
      type: "Annotation",
      motivation: ["supplementing"],
      body: { type: "TextualBody", value, language: "de", ...rest.body },
      target: `${HOST}/canvas/${n}#xywh=${xywh}`,
      ...(rest.textGranularity
        ? { textGranularity: rest.textGranularity }
        : {}),
    });
    const lines = (doc: ParentNode) => [
      ...doc.querySelectorAll<HTMLElement>(".box > div"),
    ];
    const withText = (...items: Json[]) =>
      canvas(1, undefined, {
        annotations: [{ id: `${HOST}/ocr`, type: "AnnotationPage", items }],
      });

    it("lies under the pictures, a line at a time, each in its own language", async () => {
      const lineOf = { textGranularity: "line" };
      const wordOf = { textGranularity: "word" };
      const { doc } = await printed({
        items: [
          withText(
            line(1, "l1", "Berliner Tageblatt", "300,400,1500,100", lineOf),
            line(1, "w1", "Berliner", "300,400,700,100", wordOf),
            line(1, "w2", "Tageblatt", "1100,400,700,100", wordOf),
            line(1, "l2", "Le Matin", "300,600,600,100", {
              ...lineOf,
              body: { language: "fr" },
            }),
            line(1, "l3", "1925", "300,800,300,100", {
              ...lineOf,
              body: { language: undefined },
            }),
          ),
        ],
      });
      expect(
        lines(doc).map(({ textContent, lang }) => [textContent, lang]),
      ).toEqual([
        ["Berliner Tageblatt", "de"],
        ["Le Matin", "fr"],
        ["1925", ""],
      ]);
      const [first] = lines(doc);
      expect(first.style.cssText).toMatch(
        /left: 10%; top: 10%; width: 50%; height: 2.5%/,
      );
      // Before the white and the picture, which so lie over them.
      const box = doc.querySelector(".box")!;
      expect([...box.children].map(({ tagName }) => tagName)).toEqual([
        "DIV",
        "DIV",
        "DIV",
        "SPAN",
        "SPAN",
      ]);
    });

    /*
     * A letter its place cuts off is not in the file Chrome makes. Laid out here as jsdom
     * does not: a pixel to each of the Canvas's units, and every letter as wide as it is
     * tall, as those of Chinese and Japanese are.
     */
    it("is as large as its line has room for, across the page or down it", async () => {
      const date = "昭和二十年八月十五日";
      const { view, doc, done } = start({
        items: [
          withText(
            line(1, "across", date, "300,400,900,120"),
            line(1, "down", date, "1800,400,120,900"),
            line(1, "roomy", date, "300,800,1500,120"),
          ),
        ],
      });
      const size = ({ style }: HTMLElement) =>
        (4000 * parseFloat(/([\d.]+)cqh/.exec(style.fontSize)![1])) / 100;
      const down = ({ style }: HTMLElement) =>
        /^vertical/.test(style.writingMode);
      const long = (each: HTMLElement) => each.textContent!.length * size(each);
      const across = ({ style }: HTMLElement) =>
        (3000 * parseFloat(style.width)) / 100;
      const tall = ({ style }: HTMLElement) =>
        (4000 * parseFloat(style.height)) / 100;
      const laid = {
        clientWidth: across,
        clientHeight: tall,
        scrollWidth: (each: HTMLElement) =>
          Math.max(across(each), down(each) ? size(each) : long(each)),
        scrollHeight: (each: HTMLElement) =>
          Math.max(tall(each), down(each) ? long(each) : size(each)),
      };
      for (const [name, of] of Object.entries(laid))
        Object.defineProperty(view.HTMLElement.prototype, name, {
          get(this: HTMLElement) {
            return of(this);
          },
        });
      await done;
      expect(
        lines(doc).map((each) => [down(each), Math.round(size(each))]),
      ).toEqual([
        [false, 90],
        [true, 90],
        [false, 120],
      ]);
      // In whole pixels, as Chrome on macOS puts a font in its file for each size.
      for (const { style } of lines(doc))
        expect(style.fontSize).toMatch(
          /^max\(1px, round\(down, [\d.]+cqh, 1px\)\)$/,
        );
    });

    it("keeps the words of a page that says no granularity", async () => {
      const { doc } = await printed({
        items: [
          withText(
            line(1, "a", "To the", "0,0,100,20"),
            line(1, "b", "Lighthouse", "120,0,200,20"),
          ),
        ],
      });
      expect(texts(doc, ".box > div")).toEqual(["To the", "Lighthouse"]);
    });

    it("leaves out a line no picture covers, and keeps one within its picture", async () => {
      const { doc } = await printed({
        items: [
          {
            ...withText(
              line(1, "in", "Covered", "100,100,500,50"),
              line(1, "over", "Over its edge", "1200,100,500,50"),
              line(1, "out", "Beside it", "2000,100,500,50"),
            ),
            items: canvas(1, [[image("half"), "#xywh=0,0,1500,2000"]]).items,
          },
        ],
      });
      expect(texts(doc, ".box > div")).toEqual(["Covered", "Over its edge"]);
      // Cut a hair within the picture's edge, so none of it shows: at 1497 of 3000.
      const [, over] = lines(doc);
      expect(parseFloat(over.style.left)).toBeCloseTo(40);
      expect(parseFloat(over.style.width)).toBeCloseTo(9.9);
    });

    it("leaves out a transcription of the page as a whole", async () => {
      const id = `${HOST}/canvas/1`;
      const words = async (target: string) => {
        const transcription = {
          id: `${id}/text/1`,
          type: "Annotation",
          motivation: ["supplementing"],
          body: { type: "TextualBody", value: "Dear Anna," },
          target,
        };
        const annotations = [
          { id: `${id}/text`, type: "AnnotationPage", items: [transcription] },
        ];
        const { doc } = await printed({
          items: [canvas(1, undefined, { annotations })],
        });
        return texts(doc, ".box > div");
      };
      expect(await words(id)).toEqual([]);
      expect(await words(`${id}#xywh=300,400,900,200`)).toEqual(["Dear Anna,"]);
    });

    it("leaves out comments, and what is beside a picture turned askew", async () => {
      const askew = {
        type: "SpecificResource",
        source: image("askew"),
        selector: { type: "ImageApiSelector", rotation: "22.5" },
      };
      const comment = {
        ...line(1, "comment", "A stain", "100,100,500,50"),
        motivation: ["commenting"],
      };
      const { doc } = await printed({
        items: [
          withText(comment),
          {
            ...canvas(2, [askew]),
            annotations: [
              {
                id: `${HOST}/ocr2`,
                type: "AnnotationPage",
                items: [line(2, "l", "Words", "10,10,500,50")],
              },
            ],
          },
        ],
      });
      expect(lines(doc)).toHaveLength(0);
      expect(pictures(doc)).toHaveLength(2);
    });

    it("comes from pages only named, fetched, and from those the page added", async () => {
      const id = `${HOST}/ocr.json`;
      const added = `${HOST}/added.json`;
      const fetch = server({
        [id]: {
          "@context": "http://iiif.io/api/presentation/3/context.json",
          id,
          type: "AnnotationPage",
          items: [
            {
              ...line(1, "l", "From the page", "0,0,900,50"),
              motivation: "supplementing",
            },
          ],
        },
      });
      // One that does not come costs a page neither its other text nor its picture.
      const gone = { id: `${HOST}/gone.json`, type: "AnnotationPage" };
      const items = [
        canvas(1, undefined, {
          annotations: [gone, { id, type: "AnnotationPage" }],
        }),
        canvas(2, undefined, { annotations: [gone] }),
      ];
      const { doc } = await printed(
        { items },
        {
          request: { fetch: fetch as never },
          addedSets: [
            {
              id: added,
              source: "added",
              entries: readPage(
                { items: [line(1, "x", "Added", "0,100,900,50")] },
                added,
              ),
            },
          ],
        },
      );
      expect(texts(sheets(doc)[0], ".box > div")).toEqual([
        "From the page",
        "Added",
      ]);
      expect(pictures(doc)).toHaveLength(2);
      // The Manifest is as it was.
      expect(items[0].annotations[1]).not.toHaveProperty("items");
    });

    // Twice in the file, a line is said twice by what reads it aloud.
    it("has a line once, though its page is named twice, and added too", async () => {
      const id = `${HOST}/ocr.json`;
      const page = {
        id,
        type: "AnnotationPage",
        items: [
          line(1, "l1", "Berliner", "0,0,900,50"),
          line(1, "l2", "Tageblatt", "0,100,900,50"),
          // The same word, elsewhere on the page.
          line(1, "l3", "Berliner", "0,200,900,50"),
        ],
      };
      const { doc } = await printed(
        { items: [canvas(1, undefined, { annotations: [page, page] })] },
        {
          addedSets: [
            { id, source: "added", entries: readPage(page as never, id) },
          ],
        },
      );
      expect(texts(doc, ".box > div")).toEqual([
        "Berliner",
        "Tageblatt",
        "Berliner",
      ]);
    });
  });

  describe("while it loads", () => {
    /** Pictures that wait, each let go by its turn. */
    const holding = () => {
      const waiting: Array<() => void> = [];
      come = () => new Promise((go) => waiting.push(() => go()));
      return waiting;
    };
    const settle = async () => {
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
      await new Promise((done) => setTimeout(done));
    };

    it("asks for four pages at a time, and prints once each has come", async () => {
      const waiting = holding();
      const { doc, view, done } = start({ items: pages(6) });
      const go = button(doc, "Print");
      expect(go).toHaveAttribute("aria-disabled", "true");
      expect(doc.activeElement).toBe(go);
      expect(status(doc)).toHaveTextContent("0 / 6");
      await settle();
      expect(asked).toHaveLength(4);
      go.click();
      expect(view.print).not.toHaveBeenCalled();
      // No picture is in the view before it is whole.
      expect(pictures(doc)).toHaveLength(0);
      waiting.shift()!();
      await settle();
      expect(asked).toHaveLength(5);
      while (waiting.length) {
        waiting.shift()!();
        await settle();
      }
      await done;
      expect(status(doc)).toHaveTextContent("6 / 6");
      expect(go).not.toHaveAttribute("aria-disabled");
      expect(view.print).toHaveBeenCalledTimes(1);
      // Refused, or put away, it is there to ask again.
      expect(doc.activeElement).toBe(go);
      go.click();
      expect(view.print).toHaveBeenCalledTimes(2);
    });

    it("says how far it is at each quarter, and at most every five seconds between", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const waiting = holding();
      const { doc, done } = start({ items: pages(40) });
      const said: string[] = [];
      new MutationObserver(() => said.push(status(doc).textContent!)).observe(
        status(doc),
        { childList: true },
      );
      for (let n = 1; n <= 40; n += 1) {
        await settle();
        // The 14th comes six seconds after the last was said, and the next at once.
        if (n === 14) vi.advanceTimersByTime(6000);
        waiting.shift()!();
      }
      await done;
      await settle();
      expect(said).toEqual([
        "10 / 40",
        "14 / 40",
        "20 / 40",
        "30 / 40",
        "40 / 40",
      ]);
    });

    it("keeps the status and its buttons off the paper", async () => {
      const { doc } = await printed({ items: pages(1) });
      const css = doc.querySelector("style")!.textContent!;
      expect(css).toMatch(/@media print \{[^@]*header \{ display: none; \}/);
      expect(status(doc).closest("header")).not.toBeNull();
      expect(button(doc, "Print").closest("header")).not.toBeNull();
    });

    it("stops asking once it is closed, by its Close or the browser's", async () => {
      for (const shut of [
        ({ doc }: { doc: Document }) => button(doc, "Close").click(),
        ({ view }: { view: Window }) =>
          view.dispatchEvent(new Event("pagehide")),
      ]) {
        asked = [];
        const waiting = holding();
        const signals: AbortSignal[] = [];
        const fetch = server();
        const ocr = `${HOST}/ocr.json`;
        const { doc, view, done } = start(
          {
            items: pages(9).map((page) => ({
              ...page,
              annotations: [{ id: ocr, type: "AnnotationPage" }],
            })),
          },
          {
            request: {
              fetch: (async (url: string, init?: RequestInit) => {
                if (url !== ocr) return fetch(url, init);
                signals.push(init!.signal!);
                return new Promise((_, refuse) =>
                  init!.signal!.addEventListener("abort", () =>
                    refuse(init!.signal!.reason),
                  ),
                );
              }) as never,
            },
          },
        );
        await settle();
        while (waiting.length) waiting.shift()!();
        await settle();
        // Its pictures have come, and its annotations are on their way.
        expect(signals).toHaveLength(4);
        shut({ doc, view });
        await done;
        expect(signals.every(({ aborted }) => aborted)).toBe(true);
        expect(asked).toHaveLength(4);
        expect(view.print).not.toHaveBeenCalled();
      }
    });

    it("closes by its Close", async () => {
      const { doc, view } = await printed({ items: pages(1) });
      button(doc, "Close").click();
      expect(view.close).toHaveBeenCalledTimes(1);
    });

    it("builds nothing in a view closed before its code came", async () => {
      const view = openView();
      Object.defineProperty(view, "closed", { value: true });
      await print(view, {
        manifest: MANIFEST as never,
        canvases: [],
        addedSets: [],
      });
      expect(view.document.body.childElementCount).toBe(0);
    });
  });
});
