/*
 * Every part of @nulib/clover, and its hooks and data helpers: the whole package but the
 * Viewer. `src/index.ts` re-exports all of it. The templates import from here rather than
 * from the index, which imports the Default template for the Viewer: one way, no cycle.
 */

// Parts
export { Root } from "./components/Root/Root";
export type { RootProps } from "./components/Root/Root";
export { Body } from "./components/Body/Body";
export type { BodyProps } from "./components/Body/Body";
export type {
  BodyRenderer,
  BodyRendererProps,
} from "./components/Body/renderers";
export { Label } from "./components/Label/Label";
export type { LabelProps } from "./components/Label/Label";
export { Items } from "./components/Items/Items";
export type { ItemsLayout, ItemsProps } from "./components/Items/Items";
export { Next, Previous } from "./components/Items/Pager";
export { Position } from "./components/Items/Position";
export type { StepProps } from "./components/Items/Pager";
export type { PositionProps, StepsOf } from "./components/Items/Position";
export { Status } from "./components/Status/Status";
export {
  Homepage,
  Id,
  Metadata,
  PartOf,
  Rendering,
  RequiredStatement,
  Rights,
  SeeAlso,
  Summary,
  Thumbnail,
  Value,
} from "./components/Primitives/Primitives";
export { Logo, Provider } from "./components/Provider/Provider";
export type { LogoProps, ProviderProps } from "./components/Provider/Provider";
export { Panel, Tab } from "./components/Panel/Panel";
export type {
  PanelLayout,
  PanelProps,
  PanelSection,
  PanelSectionLabel,
  PanelSectionLabels,
  TabProps,
} from "./components/Panel/Panel";
export { usePanelSections } from "./components/Panel/sections";
export { About } from "./components/Panel/About";
export { Language } from "./components/Panel/Language";
export { Annotations } from "./components/Annotations/Annotations";
export type { AnnotationsProps } from "./components/Annotations/Annotations";
export { Transcript } from "./components/Transcript/Transcript";
export { Contents } from "./components/Contents/Contents";
export type { ContentsProps } from "./components/Contents/Contents";
export { Download } from "./components/Download/Download";
export { Split, SplitHandle, SplitPane } from "./components/Split/Split";
export type {
  SplitHandleProps,
  SplitLength,
  SplitPaneProps,
  SplitProps,
} from "./components/Split/Split";
export type { DownloadProps } from "./components/Download/Download";
export { Search } from "./components/Search/Search";
export type { SearchProps } from "./components/Search/Search";
export { search } from "./core/search";
export { SEARCH_SET_ID, searchServiceOf } from "./core/search-service";
/**
 * Where IIIF resources are, on a map (`<Clover.Map />`), and its helpers: the same as
 * `@nulib/clover/map`'s. MapLibre loads only as a map is first shown, and a page that
 * draws no map ships none of it (`build/bundle.test.mjs`): a template's build drops it.
 * Here, with the parts: exported by the main entry instead, it moved modules up front as
 * an app's bundler splits a template, about 130 B gzip on the Viewer's first view.
 */
export { CloverMap as Map, useMapPutAway } from "./components/Map/Map";
export type { MapProps } from "./components/Map/Map";
export {
  affineTransform,
  boundsOf,
  canvasHasMapData,
  cornersOf,
  georeferencesOf,
  hasMapData,
  navPlaceOf,
  readGeoreference,
} from "./core/geo";
export type {
  Georeference,
  MapFeature,
  MapFeatureCollection,
} from "./core/geo";
/** Where MapLibre's worker is served from, for every map (a Viewer's Map tab included). */
export { setMapWorkerUrl } from "./core/map-config";
/** Where PDF.js's worker is served from, for every PDF (a Viewer's included). */
export { setPdfWorkerUrl } from "./core/pdf-config";
export type {
  SearchHit,
  SearchResults,
  SearchService,
} from "./core/search-service";
export { Collection } from "./components/Collection/Collection";
export type { CollectionProps } from "./components/Collection/Collection";
export { CollectionSelect } from "./components/CollectionSelect/CollectionSelect";
export type { CollectionSelectProps } from "./components/CollectionSelect/CollectionSelect";
export type { TranscriptProps } from "./components/Transcript/Transcript";
export type { AboutProps } from "./components/Panel/About";
export type { LanguageProps } from "./components/Panel/Language";
export { PanelToggle } from "./components/Panel/PanelToggle";
export type { PanelToggleProps } from "./components/Panel/PanelToggle";
export type { StatusProps } from "./components/Status/Status";
export { default as Canvas } from "./components/Canvas";
export { Timeline } from "./components/Timeline/Timeline";
export type { TimelineProps } from "./components/Timeline/Timeline";
export { Scene } from "./components/Scene/Scene";
export type { SceneControlsConfig, SceneProps } from "./components/Scene/Scene";
export { Pdf } from "./components/Pdf/Pdf";
export type { PdfControlsConfig, PdfProps } from "./components/Pdf/Pdf";
export type {
  CanvasHandle,
  CloverCanvasOptions,
  CloverCanvasProps,
  IIIFCanvas,
} from "./components/Canvas";
export type {
  CanvasControlsConfig,
  LabeledIIIFExternalWebResource,
} from "./components/Canvas/Canvas.types";
export type { ControlButtonProps, ControlButtons } from "./ui/controlButtons";

// Hooks, for parts of your own
export {
  useActiveCanvas,
  useAnnotationCollection,
  useAnnotationPages,
  useAnnotationSets,
  useLocalized,
  useManifest,
  useNavigation,
  useSequence,
  useStatus,
  useT,
  useLangOf,
  useVisibleCanvases,
} from "./react/hooks";
/** A picture's URL, given again as access to the image changes (IIIF Authorization). */
export { useThumbnail } from "./react/useThumbnail";
/** The provider a part is drawn for, inside `Provider`: for parts of your own there. */
export { useProvider } from "./components/Primitives/resource";
/** Whether `Download` has anything to list, without loading what lists it. */
export { useHasDownloads } from "./components/Download/hasDownloads";
/** Inline styles that hide text from sight but not from assistive technology. */
export { visuallyHidden } from "./ui/visuallyHidden";
/** For a box of your own that scrolls and holds stops of its own: never one itself. */
export { noTabStop } from "./ui/noTabStop";
/** The popover Clover's own controls show: a name, and a key when there is one. */
export { Tip } from "./ui/Tip";
export type { Shortcut } from "./ui/Tip";
/** Joins a popup of your own to Clover's, which open one at a time. */
export { useOneOpen } from "./ui/useOneOpen";
/** The arrow keys of Clover's radios, for a choice of your own: Safari shows their focus. */
export { chooseByArrow } from "./ui/radioKeys";
/** An id unique on the page, across Clover's roots: `useId` for a part of your own. */
export { useUniqueId } from "./ui/useUniqueId";
/** Where the page names its Root, the id of what holds that name, for a landmark of yours. */
export { useRootNameId } from "./i18n/rootName";
/** "Read more" for text of your own that its CSS cuts short, as `Summary` is. */
export { ReadMore } from "./ui/ReadMore";
export { Inset } from "./ui/Inset";
export type { InsetProps } from "./ui/Inset";
/** Words of the page's own, and the place in the work the view goes to as they are read. */
export { Passage } from "./components/Passage/Passage";
export type { PassageProps } from "./components/Passage/Passage";
/** A title at a heading level, and past h6, where headings end, the group it names. */
export { titled } from "./ui/heading";
export type { Titled } from "./ui/heading";
/**
 * Clover's glyphs, for controls of your own: shapes on a 512 grid for an svg of yours
 * (`viewBox="0 0 512 512"`), in its color. One drawing each, the parts' own.
 */
export { CaretGlyph } from "./ui/glyphs/Caret";
export { ChaptersGlyph } from "./ui/glyphs/Chapters";
export { CloseGlyph } from "./ui/glyphs/Close";
export { CommentGlyph } from "./ui/glyphs/Comment";
export { DownloadGlyph } from "./ui/glyphs/Download";
export { ExitFullScreenGlyph } from "./ui/glyphs/ExitFullScreen";
export { ExpandGlyph } from "./ui/glyphs/Expand";
export { FullScreenGlyph } from "./ui/glyphs/FullScreen";
export { InformationGlyph } from "./ui/glyphs/Information";
export { PanelGlyph } from "./ui/glyphs/Panel";
export { PlaceGlyph } from "./ui/glyphs/Place";
export { PlayGlyph } from "./ui/glyphs/Play";
export { SearchGlyph } from "./ui/glyphs/Search";
export type { Navigation } from "./react/hooks";
export { useClover, useCloverSelector } from "./react/context";

// Data
export type {
  Clover,
  CloverOptions,
  CloverState,
  CloverStatus,
  PageLayout,
  ViewportState,
} from "./core/clover";
export { toPresentation4 } from "./core/presentation";
export type {
  Container,
  Manifest,
  Presentation4Canvas,
  Presentation4Collection,
  Presentation4Scene,
  Presentation4Timeline,
} from "./core/presentation";
export type { IIIFContent } from "./core/load";
export type { CloverRequest } from "./core/request";
export type { ContentStateOutput, Target } from "./core/content-state";
export { buildContentState, encodeContentState } from "./core/content-state";
export { decodeContentState } from "./core/content-state-reader";
export type {
  AnnotationBodyEntry,
  AnnotationCollection,
  AnnotationEntry,
  AnnotationSet,
} from "./core/annotation-sets";
export type { AnnotationsInput } from "./core/annotation-collection";
export { cueAt, parseVtt } from "./core/vtt";
export type { Cue } from "./core/vtt";
export { chaptersOf } from "./core/ranges";
export { currentContents, tableOfContents } from "./core/contents";
export { CONTENTS_SET_ID } from "./core/annotation-sets";
export type { Chapter } from "./core/ranges";
export type { ContentsNode, ContentsPart } from "./core/contents";
export { localize } from "./core/value";
export { readAs, toPlainText } from "./core/text";
export type { ItemModel, ItemPart } from "./core/items";
export {
  resolveThumbnail,
  stillSource,
  thumbnailSource,
} from "./core/thumbnail";
export { regionSource } from "./core/region";
export { paintedSources } from "./core/painted-sources";
export type { PaintedSource } from "./core/painted-sources";
export type { LocalizedValue } from "./core/value";
export { groupViews, resolveBehavior, resolveDirection } from "./core/sequence";
export type { SequenceBehavior, View, ViewingDirection } from "./core/sequence";

export {
  CLOVER_I18N_NAMESPACE,
  initCloverI18n,
  type CloverI18n,
  type CloverI18nOptions,
  type CloverI18nResources,
} from "./i18n";
