/**
 * What each component and template is for: the use case its docs page's lede ends on
 * (AGENTS.md, the component pages; Mat, 2026-12-02: "make sure we incoprorate this into
 * meta description and webmcp"), so an agent's answer says when to reach for one in the
 * words its page does.
 *
 * Kept by hand, as the ledes are, and held to them by `use-cases.test.ts`, which fails,
 * saying which, where a component with a page of its own, a template, the Viewer or the
 * Root has none here, or where one here is no longer the sentence its page's lede ends
 * on. Change a page's use case, and change it here.
 *
 * A use case never limits a component to one setting: one that works by itself works
 * within a wider interface too, and says so (Mat, 2026-12-02: "components can be used by
 * themself OR in wider interfaces. do not limit this.").
 */
export const USE_CASES: Record<string, string> = {
  Viewer: "Use it when a page needs a complete viewer without composing one.",
  Default:
    "Use it for item pages in a digital collection, where one layout has to handle images, video, audio, and 3D models.",
  Document:
    "Use it to read books, utility applications, and anything else that requires comprehensive viewing.",
  Gallery:
    "Use it for exhibits and Collection landing pages, where people browse images before opening one.",
  Root: "Use it to start any layout you compose.",
  Body: "Use it as the main view of a layout, so each item shows in the component made for it.",
  Canvas:
    "Use it by itself or within a wider interface, for photographs, maps, and films.",
  Timeline:
    "Use it by itself or within a wider interface, for oral histories, radio broadcasts, and other recordings.",
  Scene:
    "Use it by itself or within a wider interface, for scanned sculptures, artifacts, and other objects in 3D.",
  Pdf: "Use it by itself or within a wider interface, for reports, finding aids, theses, and other documents.",
  Items:
    "Use it by itself or within a wider interface, to move between views or to link to a Collection's members.",
  Panel: "Use it as a viewer's information panel or anywhere else on a page.",
  Annotations:
    "Use it so tags, comments, and transcriptions can be read as a list.",
  Collection:
    "Use it to move between the volumes of a series or the items of a set.",
  Contents:
    "Use it for the chapters of a book, the articles of a newspaper, or the segments of a recording.",
  Search:
    "Use it for newspapers, books, and other Manifests with searchable text.",
  Transcript:
    "Use it for interviews, lectures, and other recordings worth reading along with.",
  Download: "Use it in a viewer or anywhere else a page offers those files.",
  Map: "Use it by itself or within a wider interface, for photographs, historic maps, and other items tied to a place.",
  Label:
    "Use it for a title above a viewer, a caption under an image, or a heading on a page.",
  Thumbnail:
    "Use it beside a title, in a list of search results, or on a card that links to the full item.",
  Summary: "Use it under a title to introduce an item.",
  Metadata:
    "Use it for an item's catalog record, such as its creator, date, and subject.",
  RequiredStatement:
    "Use it wherever the resource appears, so its terms are always in view.",
  Rights:
    "Use it near an image or a download link, where people decide how to reuse it.",
  Homepage:
    "Use it in an exhibit or a blog post to send people back to the source.",
  SeeAlso:
    "Use it for researchers and developers who want the data behind an item.",
  Rendering: "Use it when a layout needs a plain list of them.",
  PartOf: "Use it to show where an item comes from.",
  Id: "Use it to give people the address that opens the item in another IIIF viewer.",
  Provider:
    "Use it to credit the library, archive, or museum that holds an item.",
  Logo: "Use it to brand a viewer's header or to mark the source of an item in a list.",
  Value:
    "Use it by itself or within a wider interface, for labels and values from your own data.",
};
