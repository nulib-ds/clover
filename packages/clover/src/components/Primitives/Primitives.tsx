import type { MetadataItem } from "@iiif/presentation-3";
import React, { useEffect, useState } from "react";

import {
  pictureShape,
  resolveThumbnail,
  thumbnailFallback,
  thumbnailSource,
} from "../../core/thumbnail";
import { followable } from "../../core/followable";
import { markdownToPlainText } from "../../core/markdown-text";
import { textLines, toPlainText } from "../../core/text";
import { rightsOf } from "../../core/rights";
import { type LanguageMapLike, hrefLangOf, localize } from "../../core/value";
import { join } from "../../lib/classnames";
import {
  useOptionalClover,
  useOptionalCloverSelector,
} from "../../react/context";
import { MetadataList, Markup } from "../../ui/Markup";
import { ReadMore } from "../../ui/ReadMore";
import {
  type Json,
  type Of,
  asArray,
  resourceOf,
  useProvider,
} from "./resource";
import { languageProps } from "../../i18n/direction";

export type { Of } from "./resource";

/**
 * The IIIF descriptive properties, one part each. Inside a `Root` each reads the
 * Manifest, or the current Canvas with `of="canvas"`; inside a `Provider`, the provider
 * it is drawn for (`useProvider`); anywhere, a value passed as a prop wins. Text is in the
 * Root's language and marked with the language it is in; HTML is sanitized. A part with
 * nothing to show renders nothing.
 */

/**
 * A property of the Root's Manifest or current Canvas, or inside a `Provider` of the
 * provider it is drawn for, unless one is given.
 */
function useProperty<T>(
  of: Of,
  key: string,
  given: T | undefined,
): T | undefined {
  const provider = useProvider();
  const fromRoot = useOptionalCloverSelector(
    (state) => resourceOf(state, of)?.[key] as T | undefined,
    undefined,
  );
  if (given !== undefined) return given;
  return provider ? (provider[key] as T | undefined) : fromRoot;
}

const useLanguage = () => useOptionalClover()?.language;

interface PartProps<Value>
  extends Omit<React.HTMLAttributes<HTMLElement>, "lang"> {
  /** Whose property: the Manifest's (default) or the current Canvas's. */
  of?: Of;
  /** The element to render. */
  as?: React.ElementType;
  /** Show this value instead of the Root's. */
  value?: Value;
}

/**
 * `summary`, as sanitized HTML, cut to five lines, with "Read more" under it when it runs
 * longer (`ReadMore`). Every summary Clover shows is this part: About's, a Collection's, a
 * Canvas's in its information box.
 *
 * The number of lines is a CSS custom property, `--clover-summary-lines` (default `5`),
 * set on `.clover-summary` or on any element around it; `none` shows it whole.
 *
 * ```css
 * .my-layout .clover-summary {
 *   --clover-summary-lines: 3;
 * }
 * ```
 */
export function Summary({
  of = "manifest",
  as = "p",
  value,
  className,
  ...rest
}: PartProps<LanguageMapLike>) {
  const summary = useProperty<LanguageMapLike>(of, "summary", value);
  const language = useLanguage();
  // Nothing at all without a summary: no button, and no empty box around it.
  if (!localize(summary, language).text) return null;
  return (
    <ReadMore>
      <Markup
        as={as}
        markup={summary}
        language={language}
        className={join("clover-summary", className)}
        {...rest}
      />
    </ReadMore>
  );
}

/**
 * Any IIIF language map — an annotation's text, a label you hold — in the reader's
 * language, read strictly by `format` (`readAs`): `text/html` as sanitized HTML,
 * `text/plain` as written, and none by IIIF's rule (HTML only from `<` to `>`).
 * `format="text/markdown"` reads Markdown, its lists as lists and its headings as
 * headings, the first at `headingLevel` (default 3).
 */
export function Value({
  value,
  format,
  headingLevel,
  as = "span",
  className,
  ...rest
}: Omit<PartProps<LanguageMapLike>, "of"> & {
  format?: string;
  /** With Markdown, the level of its first heading; the rest follow under it. Default 3. */
  headingLevel?: number;
}) {
  const language = useLanguage();
  return (
    <Markup
      as={as}
      markup={value}
      format={format}
      markdownText={markdownToPlainText}
      headingLevel={headingLevel}
      language={language}
      className={join("clover-value", className)}
      {...rest}
    />
  );
}

/** `metadata`, as a description list of label and value pairs. */
export function Metadata({
  of = "manifest",
  value,
  className,
  renderValue,
  ...rest
}: Omit<PartProps<MetadataItem[]>, "as"> & {
  /** Your own rendering of a value; Clover's when it returns undefined. */
  renderValue?: (item: MetadataItem) => React.ReactNode;
}) {
  const metadata = useProperty<MetadataItem[]>(of, "metadata", value);
  const language = useLanguage();
  return (
    <MetadataList
      metadata={metadata}
      language={language}
      renderValue={renderValue}
      className={join("clover-metadata", className)}
      {...(rest as React.HTMLAttributes<HTMLDListElement>)}
    />
  );
}

/** `requiredStatement`: the attribution that must be shown, as a label and value. */
export function RequiredStatement({
  of = "manifest",
  value,
  className,
  ...rest
}: Omit<PartProps<MetadataItem>, "as">) {
  const statement = useProperty<MetadataItem>(of, "requiredStatement", value);
  const language = useLanguage();
  return (
    <MetadataList
      metadata={statement ? [statement] : null}
      language={language}
      className={join("clover-required-statement", className)}
      {...(rest as React.HTMLAttributes<HTMLDListElement>)}
    />
  );
}

/**
 * `rights`: a link to the license or rights statement, as `rightsOf` reads it, so an
 * object that names one, as Europeana writes it, links to its `id`.
 */
export function Rights({
  of = "manifest",
  value,
  className,
  ...rest
}: Omit<PartProps<string>, "as">) {
  const rights = rightsOf(useProperty<unknown>(of, "rights", value));
  if (!rights) return null;
  return (
    <Linked
      href={rights}
      className={join("clover-rights", className)}
      {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}
    >
      {rights}
    </Linked>
  );
}

/** The resource's `id`: a link to its IIIF JSON. */
export function Id({
  of = "manifest",
  value,
  className,
  ...rest
}: Omit<PartProps<string>, "as">) {
  const id = useProperty<string>(of, "id", value);
  if (!id) return null;
  return (
    <Linked
      href={id}
      // Its IIIF JSON, in a tab of its own, as every link away from the viewer opens.
      target="_blank"
      rel="noopener noreferrer"
      className={join("clover-id", className)}
      {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}
    >
      {id}
    </Linked>
  );
}

/**
 * A link to an address the resource gives, where Clover may follow it (`followable`);
 * else its words alone (Mat, 2026-12-19), in a `span` with the same class and language
 * but none of the attributes Clover gives a link, which reads as text and not as a link,
 * so what the resource says still shows: a rights statement by `urn:`, a rendering's
 * label and format.
 */
function Linked({
  href,
  hrefLang,
  rel,
  target,
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const address = followable(href);
  return address ? (
    <a href={address} hrefLang={hrefLang} rel={rel} target={target} {...rest} />
  ) : (
    <span {...rest} />
  );
}

interface LinkedResource {
  id?: string;
  label?: LanguageMapLike;
  format?: string;
  type?: string;
}

/** A list of linked resources: each by its label (else its id), with its format. */
function Links({
  property,
  className,
  of = "manifest",
  value,
  ...rest
}: Omit<PartProps<LinkedResource[]>, "as"> & { property: string }) {
  const resources = asArray(useProperty<LinkedResource[]>(of, property, value));
  const language = useLanguage();
  const links = resources.filter((resource) => resource?.id);
  if (!links.length) return null;
  return (
    <ul
      className={className}
      {...(rest as React.HTMLAttributes<HTMLUListElement>)}
    >
      {links.map((resource) => {
        const label = localize(resource.label, language);
        return (
          <li key={resource.id}>
            <Linked
              href={resource.id}
              // Away from the viewer: in a tab of its own, as Download's files open (Mat,
              // 2026-10-29), told nothing of this page.
              target="_blank"
              rel="noopener noreferrer"
              // The page's own language, where it gives one; the label's marks the words.
              hrefLang={hrefLangOf(resource)}
              {...languageProps(label.text ? label.lang : undefined)}
            >
              {label.text ? textLines(label.text) : resource.id}
            </Linked>
            {resource.format && (
              <span className="clover-link-format"> ({resource.format})</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type LinksProps = Omit<PartProps<LinkedResource[]>, "as">;

/** `homepage`: the resource's own web page. */
export const Homepage = ({ className, ...props }: LinksProps) => (
  <Links
    property="homepage"
    className={join("clover-homepage", className)}
    {...props}
  />
);

/** `rendering`: alternate formats, such as a PDF of the whole object. */
export const Rendering = ({ className, ...props }: LinksProps) => (
  <Links
    property="rendering"
    className={join("clover-rendering", className)}
    {...props}
  />
);

/** `seeAlso`: machine-readable descriptions elsewhere. */
export const SeeAlso = ({ className, ...props }: LinksProps) => (
  <Links
    property="seeAlso"
    className={join("clover-see-also", className)}
    {...props}
  />
);

/** `partOf`: the Collections the resource belongs to. */
export const PartOf = ({ className, ...props }: LinksProps) => (
  <Links
    property="partOf"
    className={join("clover-part-of", className)}
    {...props}
  />
);

/**
 * The resource's `thumbnail` (or, for a Canvas, its first image), at `size` pixels on
 * the longer side. Its `alt` is the resource's label.
 */
export function Thumbnail({
  of = "manifest",
  value,
  size = 400,
  className,
  onError,
  ...rest
}: Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  of?: Of;
  /** A resource to picture instead of the Root's: a Manifest, Canvas or Collection. */
  value?: unknown;
  size?: number;
}) {
  const fromRoot = useOptionalCloverSelector(
    (state) => resourceOf(state, of),
    null,
  );
  const resource = (value as Json | undefined) ?? fromRoot;
  const language = useLanguage();
  const source = resource ? thumbnailSource(resource) : null;
  const key = source?.src ?? source?.service ?? source?.fallback;
  const [src, setSrc] = useState(source?.src);
  const request = useOptionalClover()?.clover.request;
  // Its own, not `ui/EntryThumbnail.tsx`'s `useEntryThumbnail`, which as elements was a
  // chunk of its own every primitive's page loaded, 171 B more (2026-10-29).
  useEffect(() => {
    if (!source) return setSrc(undefined);
    if (source.src) return setSrc(source.src);
    let live = true;
    resolveThumbnail(source, size, request).then((url) => live && setSrc(url));
    return () => {
      live = false;
    };
    // `key` stands in for `source`, a new object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size]);
  /*
   * Its shape before its image is in (`pictureShape`), as the image's width and height:
   * the room it takes from the first, so nothing beside it moves as the image comes.
   */
  const shape = resource ? pictureShape(resource) : undefined;
  const width = shape && shape < 1 ? Math.round(size * shape) : size;
  const height = shape ? Math.round(width / shape) : undefined;
  if (!src) {
    /*
     * While its image is found (a service's `info.json` read first), that room, empty:
     * sized as the image will be, by the same attributes and classes, and out of the
     * accessibility tree. Nothing where its shape is not known.
     */
    return source && height ? (
      <svg
        className={join("clover-thumbnail", className)}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden="true"
        focusable="false"
        data-empty=""
        style={rest.style}
      />
    ) : null;
  }
  const label = localize(resource?.label, language);
  return (
    <img
      src={src}
      alt={toPlainText(label.text)}
      // The label's language, while the alt is the label.
      {...languageProps(
        (rest as { alt?: string }).alt === undefined && label.text
          ? label.lang
          : undefined,
      )}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      className={join("clover-thumbnail", className)}
      {...(rest as React.ImgHTMLAttributes<HTMLImageElement>)}
      // The resource's own picture in place of one that did not load (`thumbnailFallback`).
      onError={(event) => {
        const next = thumbnailFallback(source, src);
        if (next) setSrc(next);
        onError?.(event);
      }}
    />
  );
}
