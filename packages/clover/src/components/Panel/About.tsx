import React, { Suspense, lazy, useContext, useRef } from "react";
import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import { useUniqueId } from "../../ui/useUniqueId";

import { isLoneCanvas } from "../../core/load";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { join } from "../../lib/classnames";
import { useCloverSelector } from "../../react/context";
import { LanguageToggle } from "./LanguageToggle";
import { InPanelContext } from "./ReadingLanguages";
import {
  Homepage,
  Id,
  Metadata,
  PartOf,
  RequiredStatement,
  Rights,
  SeeAlso,
  Summary,
  Thumbnail,
} from "../Primitives/Primitives";
import { useHasDownloads } from "../Download/hasDownloads";
import { Provider } from "../Provider/Provider";
import { titleTag, titled } from "../../ui/heading";
import { Label } from "../Label/Label";
import { languageProps } from "../../i18n/direction";
import { readDate } from "../../core/dates";
import { rightsOf } from "../../core/rights";
import { partOfCollection, selectVisibleCanvases } from "../../core/selectors";
// Alone, outside a Panel, its downloads' links in a section of their own, drawn then.
const DownloadGroups = lazy(() =>
  import("../Download/Download").then((module) => ({
    default: module.DownloadGroups,
  })),
);
// Its date, written only where it has one (Cookbook 0318): About carries no writing else.
const NavDate = lazy(() => import("../../ui/NavDate"));
// Its places, with their reader, only where it has one (Mat, 2026-11-13).
const NavPlaces = lazy(() => import("./NavPlaces"));

export interface AboutProps extends React.HTMLAttributes<HTMLElement> {
  /** Also show the current Canvas's summary, for Manifests that describe each image. */
  canvasSummary?: boolean;
  /**
   * The heading level for each section's title. Default 3. Past 6 a title is not a
   * heading, and names its section instead (`ui/heading.ts`).
   */
  headingLevel?: number;
  /**
   * Alone, outside a Panel: list the downloads, Download's links, in a section of their
   * own. In a Panel, its heading's Download button lists them (the Panel's `download`).
   * Default `true`.
   */
  download?: boolean;
  /**
   * The Manifest's thumbnail first, small, at its own shape, floated at the end of the
   * label's lines, over the summary (Mat, 2026-10-26: "float it right to the side of the
   * label. and above summary"). Named by the label where there is none beside it, and
   * decorative where there is. Default `true`.
   */
  thumbnail?: boolean;
  /**
   * The resource's label again, as a heading at `headingLevel`, over what About says of
   * it (Mat, 2026-10-26: "repeat label as a heading"). Default `true`.
   */
  label?: boolean;
  /**
   * Alone, outside a Panel: where what the resource says of itself comes in several
   * languages, offer them over what About says, the whole Root reading in the one chosen.
   * In a Panel, its heading offers them (the Panel's `languages`). Default `true`.
   */
  languages?: boolean;
  /**
   * Alone, outside a Panel: whether its language toggle also offers Clover's interface
   * languages (its control labels, section titles and announcements) that the resource
   * has none of, the visitor's and the site's, where they differ. In a Panel, the Panel's
   * `interfaceLanguages`. Default `true`.
   */
  interfaceLanguages?: boolean;
}

/*
 * What a Canvas shown on its own is part of, and the button that opens it: only for such
 * a Canvas, so loaded only for one.
 */
const PartOfManifest = lazy(() => import("./PartOfManifest"));

/**
 * Everything the Manifest says about itself, in the order 3.x's About tab shows it:
 * what a Canvas shown on its own is part of, then summary, its places (`navPlace`, the
 * Manifest's and the view's Canvases', each shown on the map over the Body as it is
 * pressed), metadata, required statement, its date (`navDate`), provider (its logo and
 * name, linked to its homepage), rights, homepage, see also, downloads, and the
 * Manifest's own address, its thumbnail over them all (`thumbnail`).
 * Each part renders only if the Manifest has
 * it. The downloads are Download's: the `rendering` of the page in view ("This page")
 * and of the Manifest ("All pages").
 *
 * Where what it says comes in several languages, or the visitor's language differs from
 * the site's, the languages to read in, as one toggle (`LanguageToggle`): over what About
 * says, or, in a Panel's `about` section, beside its heading, where it shows whichever
 * section is open.
 */
export function About({
  languages = true,
  interfaceLanguages = true,
  ...props
}: AboutProps) {
  // Outside a Panel, About holds the languages itself; in one, its section's heading does.
  const inPanel = useContext(InPanelContext);
  // Its downloads too: in a Panel, its heading's Download button lists them.
  return (
    <AboutContent
      {...props}
      download={!inPanel && props.download !== false}
      choice={
        inPanel ? null : (
          <LanguageToggle
            values={languages}
            interfaceLanguages={interfaceLanguages}
          />
        )
      }
    />
  );
}

/**
 * About's head: the Manifest's thumbnail, floated at the end of the label's lines. It
 * writes the label's height and the thumbnail's width to About, so the words after the
 * label make room for the thumbnail where it hangs past it (`Panel.css`). Before the
 * first paint, and as a part of its own, so before what follows it measures itself (a
 * summary's Read more counting its lines, `ReadMore`): layout effects run in the tree's
 * order, and About's own, after the summary's, wrapped the summary a frame late, so its
 * Read more came then and moved what follows.
 */
function AboutHead({
  thumbnail,
  label,
  headingLevel,
  manifest,
}: {
  thumbnail: boolean;
  label: boolean;
  headingLevel: number;
  manifest: unknown;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useIsomorphicLayoutEffect(() => {
    const head = ref.current;
    const about = head?.parentElement;
    if (!about || !head || typeof ResizeObserver === "undefined") return;
    const watched = new Set<Element>();
    const write = () => {
      /*
       * Found again at each measure, never kept from the first: the label is drawn
       * again as a new element (its heading level settling), and the thumbnail may
       * arrive after About does. One let go measures 0, which wrote the label's height
       * as 0 and slid the label under the thumbnail.
       */
      const image = head.querySelector<HTMLElement>(".clover-about-thumbnail");
      const heading = head.querySelector<HTMLElement>(".clover-about-label");
      for (const element of [image, heading])
        if (element && !watched.has(element)) {
          watched.add(element);
          observer.observe(element);
        }
      const style = about.style;
      // For what the words after it leave clear (`Panel.css`).
      head.toggleAttribute("data-thumbnail", Boolean(image));
      if (!image) {
        style.removeProperty("--clover-about-label-height");
        style.removeProperty("--clover-about-thumbnail-width");
        return;
      }
      const height = `${heading?.offsetHeight ?? 0}px`;
      const width = `${image.getBoundingClientRect().width}px`;
      if (style.getPropertyValue("--clover-about-label-height") !== height)
        style.setProperty("--clover-about-label-height", height);
      if (style.getPropertyValue("--clover-about-thumbnail-width") !== width)
        style.setProperty("--clover-about-thumbnail-width", width);
    };
    /*
     * Measured now, then a frame after each resize: what is written wraps the label
     * again, so writing as the observer reports would resize what it watches in the
     * same frame, and the browser reports "ResizeObserver loop completed with
     * undelivered notifications" to the page's error handlers. The head is watched
     * too, so a label or thumbnail drawn anew is found.
     */
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(write);
    });
    observer.observe(head);
    write();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      about.style.removeProperty("--clover-about-label-height");
      about.style.removeProperty("--clover-about-thumbnail-width");
    };
  }, [label, thumbnail, manifest]);
  return (
    <div ref={ref} className="clover-about-head">
      {thumbnail && (
        <Thumbnail
          className="clover-about-thumbnail"
          size={256}
          alt={label ? "" : undefined}
        />
      )}
      {label && (
        <Label
          as={titleTag(headingLevel)}
          className="clover-about-label clover-title"
        />
      )}
    </div>
  );
}

/** What About shows; its language row first, where it holds it. */
function AboutContent({
  choice,
  canvasSummary = false,
  headingLevel = 3,
  download = true,
  thumbnail = true,
  label = true,
  className,
  ...rest
}: AboutProps & { choice: React.ReactNode }) {
  const { t, langOf } = useCloverTranslation();
  const downloads = useHasDownloads();
  const manifest = useCloverSelector(
    (state) => state.manifest as Record<string, any> | null,
    Object.is,
    "About",
  );
  // Whether it, or a Canvas in view, names where it is (`navPlace`): only a look.
  const placed = useCloverSelector(
    (state) =>
      Boolean((state.manifest as { navPlace?: unknown } | null)?.navPlace) ||
      selectVisibleCanvases(state.manifest, state.canvasId).some((canvas) =>
        Boolean((canvas as { navPlace?: unknown }).navPlace),
      ),
  );
  /*
   * The full Manifest opened from "Part of": the button goes with the Canvas, so focus
   * goes to the section it was in (its heading's button, in an Panel), or to
   * About itself, never lost to the page (WCAG 2.4.3).
   */
  const root = useRef<HTMLDivElement>(null);
  const id = useUniqueId();
  const onOpened = () => {
    const about = root.current;
    const heading = about
      ?.closest(".clover-sections-item")
      ?.querySelector<HTMLElement>(".clover-sections-button");
    (heading ?? about)?.focus({ preventScroll: true });
  };
  if (!manifest) return null;
  const section = (titleKey: string, has: unknown, part: React.ReactNode) => {
    if (!has) return null;
    const {
      as: Title,
      title,
      group,
    } = titled(headingLevel, `${id}-${titleKey}`);
    return (
      <section className="clover-about-section" {...group}>
        <Title
          className="clover-about-heading"
          {...languageProps(langOf(titleKey))}
          {...title}
        >
          {t(titleKey)}
        </Title>
        {part}
      </section>
    );
  };
  const hasAny = (key: string) =>
    Array.isArray(manifest[key])
      ? manifest[key].length > 0
      : Boolean(manifest[key]);

  return (
    <div
      ref={root}
      className={join("clover-about", className)}
      tabIndex={-1}
      {...rest}
    >
      {choice}
      {(thumbnail || label) && (
        <AboutHead
          thumbnail={thumbnail}
          label={label}
          headingLevel={headingLevel}
          manifest={manifest}
        />
      )}
      {canvasSummary && (
        <Summary of="canvas" className="clover-about-summary" />
      )}
      {isLoneCanvas(manifest) && manifest.partOf && (
        <Suspense fallback={null}>
          <PartOfManifest
            manifest={manifest}
            headingLevel={headingLevel}
            onOpened={onOpened}
          />
        </Suspense>
      )}
      <Summary className="clover-about-summary" />
      {/*
       * Where it is, each place shown on the map, after the summary and before the
       * metadata (Mat, 2026-11-13: "put this after the summary. before metadata"): a label
       * and its value, as the metadata's are, so no heading claims the metadata after it.
       */}
      {placed && (
        <dl className="clover-about-place-of">
          <div>
            <dt {...languageProps(langOf("aboutPlace"))}>{t("aboutPlace")}</dt>
            <dd>
              <Suspense fallback={null}>
                <NavPlaces />
              </Suspense>
            </dd>
          </div>
        </dl>
      )}
      <Metadata className="clover-about-metadata" />
      <RequiredStatement className="clover-about-metadata" />
      {/* Its date for navigation, as its metadata says its others (Cookbook 0318). */}
      {section(
        "aboutDate",
        readDate(manifest.navDate),
        <Suspense fallback={null}>
          <NavDate value={manifest.navDate} className="clover-about-date" />
        </Suspense>,
      )}
      {section("aboutProvider", hasAny("provider"), <Provider />)}
      {section("aboutRights", rightsOf(manifest.rights), <Rights />)}
      {section("aboutHomepage", hasAny("homepage"), <Homepage />)}
      {section("aboutSeeAlso", hasAny("seeAlso"), <SeeAlso />)}
      {/*
       * The Collection it is part of, a link and nothing more (nulib-ds/clover#439): it
       * never fetches the Collection, which the Collection section lists where a page asks
       * for it (`partOfCollection`). A lone Canvas names its Manifest above, at its top.
       */}
      {section(
        "aboutPartOf",
        !isLoneCanvas(manifest) && partOfCollection(manifest),
        <PartOf />,
      )}
      {section(
        "download",
        download && downloads,
        <Suspense fallback={null}>
          <DownloadGroups headingLevel={headingLevel + 1} />
        </Suspense>,
      )}
      {/* Its address, named "IIIF" whatever it is: a Manifest, a Canvas, an image
          service, or the annotations Clover made a Manifest of (Mat, 2026-11-12). */}
      {section("aboutIiif", manifest.id, <Id />)}
    </div>
  );
}
