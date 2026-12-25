# Test PDFs

Small PDFs whose contents are known, for the package's tests and for checking PDF.js in
old browsers. Each is Clover's own, written by `make/make.mjs`:

```shell
node packages/clover/src/fixtures/pdf/make/make.mjs
```

It writes the same bytes each time: no file has a date or a random id. Every file but
`jpeg2000.pdf` comes out the same on any machine, and `fixtures.test.ts` makes them again
to say so. `jpeg2000.pdf` needs macOS, whose `sips` encodes its picture, and the script
leaves it as it is anywhere else. To change a file, change the script, run it, look at each
page, and commit both.

The files are written by hand, object by object, not printed by a browser. A browser gives
no page labels, contents tags or marked running heads, and Chromium embeds the docs'
variable font as outlines (Type 3), not as a font.

## What each file has

Sizes are in points.

### `tagged.pdf`

Three pages of 499 × 709 (B5), labeled iii, 1 and 2, titled "Paper and pages", in US
English (`/Lang`), with tags:

- headings at three levels: an H1, three H2s and two H3s;
- a contents page: a TOC of two entries, with a TOC of two more between them, each entry a
  link to its heading. The dots are artifacts;
- a list of three items, with a numbered list of two inside the second;
- a paragraph in French, its tag's `/Lang`;
- a table with a caption and a summary: two rows of column headers, in which two cells span
  both rows and one spans two columns, then seven rows of sizes, each with a header of its
  own, under two series' headers, which span four rows and three. It begins at the foot of
  page 1 and ends on page 2, and the first series' cell has words on both. Each number's
  cell names its headers (`/Headers`). The column headers are repeated on page 2 as an
  artifact;
- a figure with alternative text and a caption;
- six links: one out, to `https://iiif.io/`, four from the contents, by explicit
  destinations, and one from page 2 to page 1, by a named destination, `folding`;
- a running head on pages 1 and 2, "Paper and pages: running head", and a number at each
  page's foot, marked as artifacts.

### `untagged.pdf`

Two pages of 420 × 595 (A5), with no tags, and six links on the first:

1. to `https://iiif.io/`, over its words, with a border of its own, one point of red;
2. to `https://iiif.io/api/image/3.0/`, over a picture, with no words and no `/Contents`;
3. to `https://iiif.io/api/presentation/3.0/`, over two lines, a quadrilateral for each;
4. to `notes.html`, an address relative to the file's own;
5. to the second page, over two lines;
6. the action NextPage, which is no address.

### `turned.pdf`

Three pages, turned 90, 180 and 270 degrees by `/Rotate`. Their sheets are 420 × 595, so the
first and the last are 595 × 420 once turned. Each stands upright once turned, and has a
link.

### `mixed-sizes.pdf`

Five pages: 595 × 842, 595 × 420, 612 × 792, 1191 × 842 and 200 × 600. Each names its size,
in a frame 12 points in from its edges.

### `jbig2.pdf`

One page of 595 × 842, all of it a scan in black and white, 1240 × 1754 dots, packed as
JBIG2 (`/JBIG2Decode`): one lossless generic region, by arithmetic coding. It has no words
of its own, only a picture of some.

### `jpeg2000.pdf`

One page of 420 × 595, all of it a picture in color, 600 × 850 pixels, packed as JPEG 2000
(`/JPXDecode`). It has no words of its own.

### `japanese.pdf`

One page of 420 × 595, in Japanese (`/Lang`): a title and four lines in Shift JIS, by
Adobe's predefined map `90ms-RKSJ-H`, and a line in Latin letters. Its font, HeiseiMin-W3,
is named and not embedded, so a viewer needs the map to read the words, and a font of its
own to show them.

## Sources and licenses

| What                           | Source                                                                                                       | License                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| The files, words and pictures  | Clover's own, from `make/`. The pictures are computed, not photographs or anyone's work                      | Clover's, MIT                                                |
| The font embedded in four      | Google Sans Flex, © 2015 Google LLC, a subset of `docs/styles/fonts/google-sans-flex-latin.woff2`           | [SIL Open Font License 1.1](https://openfontlicense.org)     |
| The letters in the two scans   | The same font, as dots                                                                                       | The same. A document made with the font is not under the OFL |
| The Japanese in `japanese.pdf` | The opening of _I Am a Cat_ (吾輩は猫である), Natsume Sōseki, 1905. The font named for it is not in the file | Public domain                                                |
