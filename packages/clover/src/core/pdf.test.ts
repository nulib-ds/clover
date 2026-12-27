import { describe, expect, it } from "vitest";

import { isPdf, pdfOfView, pdfsOfView } from "./pdf";

const FILE = "https://example.org/report.pdf";
const pdf = (id: string = FILE, rest: object = {}) => ({
  id,
  type: "Text",
  format: "application/pdf",
  ...rest,
});
const image = { id: "https://example.org/1.jpg", type: "Image" };

/** A Canvas painting each body by an annotation of its own. */
const canvas = (...bodies: unknown[]) => ({
  id: "https://example.org/canvas/1",
  type: "Canvas",
  items: [
    {
      type: "AnnotationPage",
      items: bodies.map((body) => ({
        type: "Annotation",
        motivation: "painting",
        body,
      })),
    },
  ],
});

describe("isPdf", () => {
  it.each([
    "application/pdf",
    "Application/PDF",
    "application/pdf;version=1.7",
    "application/pdf ; charset=binary",
    " application/pdf ",
  ])("reads the format as a media type: %j", (format) => {
    expect(isPdf({ format })).toBe(true);
  });

  it.each([
    "application/pdfx",
    "application/x-pdf",
    "image/pdf",
    "text/plain; name=application/pdf",
    "pdf",
    "",
  ])("takes no other for one: %j", (format) => {
    expect(isPdf({ format })).toBe(false);
  });

  // Publishers write several, and IIIF defines none for a PDF.
  it.each(["Text", "Dataset", "foaf:Document", "PDF", "Image", undefined])(
    "goes by no type: %s",
    (type) => {
      expect(isPdf({ type, format: "application/pdf" })).toBe(true);
    },
  );

  // A server that reads PDFs gives their pages as images, some under the file's own format.
  it("takes no image that its image service draws for one", () => {
    const drawn = { ...image, format: "application/pdf" };
    const service = {
      id: "https://example.org/iiif/1",
      type: "ImageService3",
      profile: "level2",
    };
    expect(isPdf({ ...drawn, service: [service] })).toBe(false);
    expect(pdfOfView([canvas({ ...drawn, service })])).toBeUndefined();
    // Its own file, whatever else is offered with it.
    expect(isPdf({ ...drawn, service: [] })).toBe(true);
    expect(isPdf(pdf(FILE, { service: [service] }))).toBe(true);
  });

  it("does not guess from an address, and takes anything it is given", () => {
    expect(isPdf({ id: FILE, type: "Text" })).toBe(false);
    for (const odd of [undefined, null, "application/pdf", 7, { format: 7 }])
      expect(isPdf(odd as any)).toBe(false);
  });
});

describe("pdfOfView", () => {
  it("is the PDF of a view of one Canvas that paints one", () => {
    const body = pdf();
    expect(pdfOfView([canvas(body)])).toBe(body);
    // Its body as a list, its motivation unsaid, a group of one, a SpecificResource.
    expect(pdfOfView([canvas([body])])).toBe(body);
    expect(
      pdfOfView([{ items: [{ items: [{ type: "Annotation", body }] }] }]),
    ).toBe(body);
    expect(pdfOfView([canvas({ type: "List", items: [body] })])).toBe(body);
    expect(
      pdfOfView([canvas({ type: "SpecificResource", source: body })]),
    ).toBe(body);
  });

  it("is the first of a Choice, and only where every item is a PDF", () => {
    const [one, two] = [pdf(), pdf("https://example.org/rapport.pdf")];
    const choice = (...items: unknown[]) => canvas({ type: "Choice", items });
    expect(pdfOfView([choice(one, two)])).toBe(one);
    // With an image, it is a Canvas's (D20), whichever is first.
    expect(pdfOfView([choice(one, image)])).toBeUndefined();
    expect(pdfOfView([choice(image, one)])).toBeUndefined();
    expect(pdfOfView([choice(one, FILE)])).toBeUndefined();
    expect(pdfOfView([choice()])).toBeUndefined();
  });

  it("gives them all, in the Choice's order, for its menu", () => {
    const [first, second] = [pdf(), pdf("https://example.org/second.pdf")];
    const items = [first, { type: "SpecificResource", source: second }];
    expect(pdfsOfView([canvas({ type: "Choice", items })])).toEqual([
      first,
      second,
    ]);
    expect(
      pdfsOfView([canvas({ type: "Choice", items: [first, image] })]),
    ).toEqual([]);
  });

  it("is none for a view of several, or a Canvas that paints anything else", () => {
    expect(pdfOfView([canvas(pdf()), canvas(pdf())])).toBeUndefined();
    expect(pdfOfView([canvas(pdf(), image)])).toBeUndefined();
    expect(pdfOfView([canvas(image)])).toBeUndefined();
  });

  it("is none for a Canvas that paints nothing, as one still to come", () => {
    expect(pdfOfView(undefined)).toBeUndefined();
    expect(pdfOfView([])).toBeUndefined();
    expect(pdfOfView([undefined])).toBeUndefined();
    expect(pdfOfView([{ id: "https://example.org/canvas/1" }])).toBeUndefined();
    expect(pdfOfView([canvas()])).toBeUndefined();
    expect(pdfOfView([canvas(null)])).toBeUndefined();
  });

  it("leaves out what does not paint", () => {
    const linked = canvas(pdf());
    linked.items[0].items[0].motivation = "supplementing";
    expect(pdfOfView([linked])).toBeUndefined();
  });

  it.each([
    "javascript:alert(1)//report.pdf",
    "data:application/pdf;base64,JVBERi0=",
    "blob:https://example.org/1f",
    "file:///report.pdf",
    "report.pdf",
    "/report.pdf",
    "//example.org/report.pdf",
    undefined,
  ])("is none at an address no browser fetches a file from: %s", (id) => {
    expect(pdfOfView([canvas({ ...pdf(), id })])).toBeUndefined();
  });

  it("is one over http: too", () => {
    const body = pdf("HTTP://example.org/report.pdf");
    expect(pdfOfView([canvas(body)])).toBe(body);
  });
});
