import {
  georeferencesIn,
  loadAnnotationPages,
  setsOf,
} from "./annotation-collection";
import { manifestOfAnnotation } from "./annotation-sets";
import {
  CloverContentError,
  type LoadContentOptions,
  type Loaded,
  loadContent,
  loadManifest,
} from "./load";

/**
 * Annotations as the content: an AnnotationPage (and the pages its `next` leads to) or
 * an AnnotationCollection, made apart from any Manifest. Each annotation names its
 * Canvas's Manifest (`partOf`): the first one's is opened (or the host's choice among
 * them), at that annotation's Canvas, that annotation to be picked, and all of them come
 * back as sets to show wherever their Canvases are. Georeference Extension annotations
 * among them are not shown as annotations: they are placed on the Canvases or images they georeference
 * (`georeferenceContent`), and the rest, if any, come back as sets as ever. Presentation
 * 2's, an AnnotationList or a Layer of lists, are read as 4's (`annotationsOf2`). Its own
 * module, loaded only for such content, so no other page carries it.
 */
export async function annotationsContent(
  json: Record<string, any>,
  options: LoadContentOptions,
): Promise<Loaded> {
  const { content: named, pages: input } = /^sc:/.test(
    String(json["@type"] ?? ""),
  )
    ? (await import("./upgrade-2")).annotationsOf2(json)
    : { content: json, pages: json };
  // Walked as one whole (`selectAnnotationCollection`), under its own name.
  const content = {
    id: String(named.id ?? ""),
    type: /Collection/.test(String(named.type ?? named["@type"]))
      ? ("AnnotationCollection" as const)
      : ("AnnotationPage" as const),
    ...(named.label ? { label: named.label } : {}),
  };
  const pages = await loadAnnotationPages(input, options);
  // A page with no name of its own takes the content's, as a Layer's lists do.
  const annotationSets = setsOf(pages).map((set) => ({
    ...set,
    label: set.label ?? content.label,
    content,
  }));

  const georeferences = georeferencesIn(pages);
  if (georeferences.length) {
    const { georeferenceContent } = await import("./georeference-content");
    const loaded = await georeferenceContent(
      georeferences,
      options,
      loadContent,
      { ...json, id: content.id },
    );
    return annotationSets.length ? { ...loaded, annotationSets } : loaded;
  }

  const entries = annotationSets.flatMap((set) => set.entries);
  const first =
    entries.find(
      (entry) =>
        options.manifestId &&
        manifestOfAnnotation(entry.annotation) === options.manifestId,
    ) ?? entries.find((entry) => manifestOfAnnotation(entry.annotation));
  if (!first) {
    throw new CloverContentError("The annotations name no Manifest");
  }
  const manifest = await loadManifest(
    { id: manifestOfAnnotation(first.annotation), type: "Manifest" },
    options,
  );
  return {
    manifest,
    // Picked, it frames its region or time; its page of a PDF is gone to as a link's is.
    target: { canvasId: first.canvasId, page: first.target.page },
    annotationSets,
    pick: first.id,
  };
}
