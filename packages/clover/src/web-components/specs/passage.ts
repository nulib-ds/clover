import type { ElementDocs, ElementSpec } from "../spec";

/**
 * `<clover-passage>`: some of the page's own words, its children, and the place in the
 * work they are about, which the root's view goes to as they are scrolled to, as
 * `<Clover.Passage>` is.
 */
export const passage: ElementSpec = {
  tag: "clover-passage",
  kind: "part",
  needsRoot: true,
  native: true,
  attributes: {
    target: { prop: "target", type: "string" },
    "manifest-id": { prop: "manifestId", type: "string" },
  },
};

export const passageDocs: ElementDocs = {
  name: "CloverPassageElement",
  description:
    "Some of the page's own words, its children, and the place in the work they are about: as it is scrolled to the middle of what is in sight, the page or a box that scrolls, the root's view goes there, so a story moves its picture as it is read. The page lays it out and keeps the Body in sight. The one being read has data-current.",
  attributes: {
    target: {
      description:
        "The place it is about, as an annotation's target names one: a region (#xywh=100,200,300,400) or a time (#t=85) of the first Canvas. For another Canvas, begin with its id. A Canvas's id alone is all of it, and with no target it is all of the first Canvas.",
    },
    "manifest-id": {
      description:
        "The Manifest it is about, by its address, where a story is of several: the root opens it as the passage is scrolled to, and target is in it. With none, it is about the one the passage before it is, and the first about the root's own.",
    },
  },
};
