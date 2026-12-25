import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { followable } from "../../core/followable";
import { toPlainText } from "../../core/text";
import { type LanguageMapLike, hrefLangOf, localize } from "../../core/value";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { join } from "../../lib/classnames";
import {
  useOptionalClover,
  useOptionalCloverSelector,
} from "../../react/context";
import { Label } from "../Label/Label";
import {
  type Json,
  type Of,
  ProviderContext,
  asArray,
  resourceOf,
  useProvider,
} from "../Primitives/resource";
import { languageProps } from "../../i18n/direction";
import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import { useUniqueId } from "../../ui/useUniqueId";
import { type Blend, READ_WAIT, blendCode, loadBlend } from "./loadBlend";

/**
 * `provider` and the `logo` on each: who provided the resource, IIIF's Agents, each with
 * its name, its logo and its homepage (Mat, 2026-10-24: "Provider and Logo components to
 * match the iiif properties").
 */

/**
 * Told where a provider has no logo to draw, and once one drawn for it has failed to load,
 * so `Provider` can see whether it shows anything.
 */
const NoLogo = createContext<((lacks: true) => void) | null>(null);

/** Whether an element shows anything: words, or a picture of some kind. */
const showsAnything = (element: Element) =>
  Boolean(element.textContent?.trim()) ||
  element.querySelector("img, svg, picture, video, canvas, object") !== null;

/** An Agent worth drawing: one with a name, a logo or a homepage to show. */
const isAgent = (value: unknown): value is Json =>
  Boolean(value) &&
  typeof value === "object" &&
  ["label", "logo", "homepage"].some(
    (key) => asArray((value as Json)[key]).length > 0,
  );

/**
 * A logo worth drawing: an image with an address, never a script's or an empty one, which
 * React warns of and no browser loads.
 */
const isImage = (value: unknown): value is Json => {
  const id = (value as Json | null)?.id;
  return typeof id === "string" && !/^\s*((java|vb)script:|$)/i.test(id);
};

/**
 * An Agent's homepage: the first by an address Clover follows (`followable`), and its
 * page's language. With none, the provider shows unlinked, its name and logo as they are.
 */
const homepageOf = (
  agent: Json,
): { id: string; hrefLang?: string } | undefined => {
  const page = asArray<Json>(agent.homepage).find((each) =>
    followable(each?.id),
  );
  return page ? { id: page.id, hrefLang: hrefLangOf(page) } : undefined;
};

/** What names an Agent: its label, else its homepage's. */
const nameOf = (agent: Json | null, language?: string) => {
  if (!agent) return null;
  for (const label of [
    agent.label,
    asArray<Json>(agent.homepage).find((page) => page?.label)?.label,
  ]) {
    const name = localize(label as LanguageMapLike, language);
    if (name.text) return { text: toPlainText(name.text), lang: name.lang };
  }
  return null;
};

export interface ProviderProps
  extends Omit<React.HTMLAttributes<HTMLUListElement>, "lang" | "children"> {
  /** Whose providers: the Manifest's (default) or the current Canvas's. */
  of?: Of;
  /** Providers to show instead of the Root's: an Agent, or a list of them. */
  value?: unknown;
  /** Link each provider to its homepage, when it has one. Default `true`. */
  link?: boolean;
  /**
   * What to draw for each provider, inside its link: `Logo`, `Label` and the link parts,
   * which read that provider, and anything of your own (`useProvider`). Default: its logo
   * and its name.
   */
  children?: React.ReactNode;
}

/**
 * `provider`: who provided the resource, each as a list item, its logo and its name
 * linked to its homepage. A compound part: what it holds is drawn once for each provider,
 * so `<Provider><Logo /></Provider>` shows each one's logo alone, linked, named for
 * assistive technology by the provider's name. Renders nothing without a provider.
 */
export function Provider({
  of = "manifest",
  value,
  link = true,
  children,
  className,
  ...rest
}: ProviderProps) {
  const fromRoot = useOptionalCloverSelector(
    (state) => resourceOf(state, of)?.provider as unknown,
    undefined,
  );
  const language = useOptionalClover()?.language;
  const list = useRef<HTMLUListElement>(null);
  // Whether a logo is missing. From then on a provider that shows nothing is hidden, never
  // an empty link, a tab stop with no name (WCAG 2.4.4, 4.1.2), and so is a list of none
  // (`Provider.css`); judged again as what it holds changes, or comes late.
  const [lacks, setLacks] = useState(false);
  useIsomorphicLayoutEffect(() => {
    const element = lacks && list.current;
    if (!element) return;
    const look = () => {
      for (const item of element.children as HTMLCollectionOf<HTMLElement>)
        item.style.display = showsAnything(item) ? "" : "none";
      element.toggleAttribute("data-empty", !showsAnything(element));
    };
    look();
    const watching = new MutationObserver(look);
    watching.observe(element, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => watching.disconnect();
  });
  const agents = asArray(value !== undefined ? value : fromRoot).filter(
    isAgent,
  );
  if (!agents.length) return null;
  return (
    <ul ref={list} className={join("clover-provider", className)} {...rest}>
      {agents.map((agent, index) => {
        const homepage = link ? homepageOf(agent) : undefined;
        // Its name beside its logo names it, so the logo is then drawn only.
        const named = Boolean(localize(agent.label, language).text);
        const drawn = children ?? (
          <>
            <Logo alt={named ? "" : undefined} />
            <Label className="clover-provider-label" />
          </>
        );
        return (
          <li key={agent.id ?? index} className="clover-provider-agent">
            <ProviderContext.Provider value={agent}>
              <NoLogo.Provider value={setLacks}>
                {homepage ? (
                  <a
                    href={homepage.id}
                    // In a tab of its own, as the other links away from the viewer open.
                    target="_blank"
                    rel="noopener noreferrer"
                    hrefLang={homepage.hrefLang}
                    className="clover-provider-link"
                  >
                    {drawn}
                  </a>
                ) : (
                  <span className="clover-provider-content">{drawn}</span>
                )}
              </NoLogo.Provider>
            </ProviderContext.Provider>
          </li>
        );
      })}
    </ul>
  );
}

export interface LogoProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> {
  /** Whose providers' logos: the Manifest's (default) or the current Canvas's. */
  of?: Of;
  /** Logos to show instead: an image (`{ id, width?, height? }`), an Agent, or a list. */
  value?: unknown;
  /**
   * Blend each logo into the page: the ground it is printed on taken out, a box of any
   * color or none, and the rest in Clover's text color (`--clover-color-primary`), dark
   * on a light page and light on a dark one, its own colors let go. `false` shows it as
   * published. Default `true`.
   */
  blend?: boolean;
}

/**
 * `logo`: a provider's logo, the first it gives, at `--clover-logo-height`. Inside a
 * `Provider`, the logo of the provider it is drawn for; elsewhere, each of the resource's
 * providers' in turn. Its `alt` is the provider's name (else its homepage's, else "Logo"),
 * unless one is given; `alt=""` where its name is written beside it. Renders nothing
 * without a logo, and nothing for a logo that fails to load, never the browser's broken
 * picture.
 */
export function Logo({
  of = "manifest",
  value,
  alt,
  blend = true,
  className,
  ...rest
}: LogoProps) {
  const { t, langOf } = useCloverTranslation();
  const provider = useProvider();
  const fromRoot = useOptionalCloverSelector(
    (state) => resourceOf(state, of)?.provider as unknown,
    undefined,
  );
  const language = useOptionalClover()?.language;
  const sources =
    value !== undefined
      ? asArray(value)
      : provider
        ? [provider]
        : asArray(fromRoot);
  const logos = sources.flatMap(
    (source): { image: Json; agent: Json | null }[] => {
      if (!source || typeof source !== "object") return [];
      const agent = source as Json;
      // An image given as it is, or an Agent's first logo with an address.
      if (agent.type !== "Agent" && isImage(agent) && !agent.logo)
        return [{ image: agent, agent: null }];
      const image = asArray<Json>(agent.logo).find(isImage);
      return image ? [{ image, agent }] : [];
    },
  );
  const noLogo = useContext(NoLogo);
  const none = !logos.length;
  useIsomorphicLayoutEffect(() => {
    if (none) noLogo?.(true);
  }, [none, noLogo]);
  if (none) return null;
  return (
    <>
      {logos.map(({ image, agent }, index) => {
        const name = nameOf(agent, language);
        return (
          <LogoImage
            key={`${image.id}-${index}`}
            src={image.id}
            alt={alt ?? name?.text ?? t("logo")}
            // The language its alt is in, while the alt is Clover's or the provider's.
            {...languageProps(
              alt !== undefined ? undefined : name ? name.lang : langOf("logo"),
            )}
            width={image.width}
            height={image.height}
            loading="lazy"
            decoding="async"
            className={join("clover-logo", className)}
            blend={blend}
            {...rest}
          />
        );
      })}
    </>
  );
}

/**
 * A logo blended into the page (`blend.ts`, loaded with the first one): read as it loads,
 * from its own pixels, at once, so it is never seen as published first; or, where the
 * page may not read them, from a copy, and while the code is still coming, once it has
 * come, out of sight meanwhile (`data-blend="reading"`, keeping its room and its name),
 * for `READ_WAIT` at the most. Its filter is written into its `svg` then, and it is drawn
 * through it only once it is there (`--clover-logo-blend`, `Provider.css`): a filter not
 * there yet would hide it in Firefox. One that cannot be read is as published.
 */
function useBlend(blend: boolean) {
  // The Root's request settings, read as a logo is read, so the latest are used.
  const clover = useOptionalClover()?.clover;
  // An id as `url()` reads it.
  const id = `clover-logo-blend${useUniqueId().replace(/[^\w-]/g, "_")}`;
  const image = useRef<HTMLImageElement | null>(null);
  const svg = useRef<SVGSVGElement | null>(null);
  const reading = useRef<AbortController | null>(null);
  // The address read, or being read: a picture loaded before it is drawn is read once.
  const readOf = useRef<string | null>(null);
  const latest = useRef({ blend, clover });
  latest.current = { blend, clover };

  const read = useCallback(
    (img: HTMLImageElement) => {
      const address = img.currentSrc || img.src;
      const box = svg.current;
      if (!latest.current.blend || !box || readOf.current === address) return;
      reading.current?.abort();
      const controller = new AbortController();
      reading.current = controller;
      readOf.current = address;
      const blendWith = (code: Blend) =>
        code.blendLogo(
          img,
          box,
          id,
          latest.current.clover?.request,
          controller.signal,
        );
      const code = blendCode();
      const later = code ? blendWith(code) : loadBlend().then(blendWith);
      if (!later) return;
      img.setAttribute("data-blend", "reading");
      const show = () => {
        clearTimeout(waited);
        if (reading.current === controller) img.removeAttribute("data-blend");
      };
      const waited = setTimeout(show, READ_WAIT);
      void later.then(show, show);
    },
    [id],
  );

  // Turned on, a logo already loaded is read, and the code comes for one still loading;
  // turned off, it is as published again.
  useIsomorphicLayoutEffect(() => {
    const img = image.current;
    if (blend) {
      loadBlend().catch(() => {});
      if (img?.complete && img.naturalWidth) read(img);
      return;
    }
    reading.current?.abort();
    readOf.current = null;
    if (img) blendCode()?.unblend(img);
    img?.removeAttribute("data-blend");
  }, [blend, read]);

  useEffect(() => () => reading.current?.abort(), []);

  return { image, svg, read };
}

const idle = () => () => undefined;
const yes = () => true;
const no = () => false;

/**
 * One logo's picture. One that fails to load draws nothing, as a provider without a logo
 * does, never the browser's broken picture with its alt text in it, and tells the provider
 * it is drawn for (`NoLogo`). Blended, its filter follows it, out of the layout.
 */
function LogoImage({
  alt,
  blend,
  onError,
  onLoad,
  ...rest
}: React.ImgHTMLAttributes<HTMLImageElement> & { blend: boolean }) {
  const failedFor = useContext(NoLogo);
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  const blended = useBlend(blend);
  const { image } = blended;
  // Drawn in the page, or hydrated from a server's markup.
  const fresh = useSyncExternalStore(idle, yes, no);
  const [drawnHere] = useState(fresh);
  // Told once the picture is gone from the page, so the provider sees what is left.
  useIsomorphicLayoutEffect(() => {
    if (failed) failedFor?.(true);
  }, [failed, failedFor]);
  /*
   * One that failed before this script could listen (a page drawn on the server) is told
   * apart from one with no size of its own (an SVG's can have none) by decoding it, which
   * a broken picture refuses. Only there: drawn in the page, a picture always says it has
   * failed, and decoding it can refuse first, as WebKit does for one the page's policy
   * blocks, which took it away before an MCP App's frame could load it another way
   * (`mcp/viewer/src/through-server.ts`).
   */
  const check = useCallback(
    (img: HTMLImageElement | null) => {
      image.current = img;
      if (!drawnHere && img?.complete && !img.naturalWidth)
        img.decode?.().catch(fail);
    },
    [drawnHere, fail, image],
  );
  if (failed) return null;
  return (
    <>
      <img
        ref={check}
        alt={alt}
        onLoad={(event) => {
          blended.read(event.currentTarget);
          onLoad?.(event);
        }}
        onError={(event) => {
          onError?.(event);
          fail();
        }}
        {...rest}
      />
      {blend && (
        // Its filter, written as it is read (`blend.ts`).
        <svg
          ref={blended.svg}
          className="clover-logo-blend"
          aria-hidden="true"
          focusable="false"
          width="0"
          height="0"
        />
      )}
    </>
  );
}
