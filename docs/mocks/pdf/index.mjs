/**
 * A PDF painted on a Canvas: the Wellcome Collection's record of _Science and the public_
 * (the Office of Science and Technology and the Wellcome Trust, 2000; CC BY 4.0), a
 * 137-page report published as one PDF, as its Presentation 3 API gave it on November 19,
 * 2026 (`source.json`, kept as fetched).
 *
 * IIIF defines no PDF content, and publishers write one in more than one way. Wellcome
 * gives it as a `supplementing` annotation of a Canvas that paints nothing and has no
 * size. This mock paints it, as the Universal Viewer reads one, and as Stanford, Villanova
 * and biiif write it. `manifest()` makes five changes to the record:
 *
 * 1. the Manifest, its Canvas, and the Canvas's annotation page and annotation have ids
 *    under the mock's own address;
 * 2. the annotation is `painting`, in the Canvas's `items`, its body the PDF as Wellcome
 *    describes it (`Text`, `application/pdf`);
 * 3. the Canvas has a size, its pages' own: A4, 595 × 842 points;
 * 4. the Canvas gives the same file as its `rendering`, to download;
 * 5. the Canvas has the file's label, since its own, "-", names nothing, and the file's
 *    metadata, its number of pages.
 *
 * The report's own last page, read on December 24, 2026, reserves all rights to the
 * Department of Trade and Industry and the Wellcome Trust. The record, which is later,
 * gives the license, and the mock goes by it. The PDF isn't tagged.
 *
 * Static only: `scripts/build-mocks.mjs` writes it to `public/mocks/pdf/`, published at
 * https://clover.iiif.library.northwestern.edu/mocks/pdf/. The PDF is linked from
 * Wellcome, never copied. Documented at /docs/mocks.
 */
import source from "./source.json";

export const PUBLIC_BASE =
  "https://clover.iiif.library.northwestern.edu/mocks/pdf";

/** The PDF's pages, A4 in points, as its MediaBox gives them. */
export const PAGE = { width: 595, height: 842 };

/** The Manifest, its ids under `base`: its Canvas paints the PDF. */
export function manifest(base = PUBLIC_BASE) {
  // A copy, so the imported source is never changed.
  const { items, ...record } = JSON.parse(JSON.stringify(source));
  const { metadata, ...pdf } = items[0].annotations[0].items[0].body;
  const id = `${base}/canvas/1`;
  return {
    ...record,
    id: `${base}/manifest.json`,
    items: [
      {
        id,
        type: "Canvas",
        label: pdf.label,
        ...PAGE,
        metadata,
        rendering: [pdf],
        items: [
          {
            id: `${id}/page`,
            type: "AnnotationPage",
            items: [
              {
                id: `${id}/page/1`,
                type: "Annotation",
                motivation: "painting",
                body: pdf,
                target: id,
              },
            ],
          },
        ],
      },
    ],
  };
}
