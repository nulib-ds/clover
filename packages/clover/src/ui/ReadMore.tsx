import React, { useEffect, useRef, useState } from "react";
import { useUniqueId } from "./useUniqueId";

import { useCloverTranslation } from "../i18n/useCloverTranslation";
import { useRootLanguage } from "../i18n/useRootLanguage";
import { languageProps } from "../i18n/direction";
import { useIsomorphicLayoutEffect } from "../hooks/useIsomorphicLayoutEffect";

/**
 * "Read more" for text cut short. Its one child is cut by its own CSS (a
 * `-webkit-line-clamp`, as `Summary` is: `components/Primitives/Primitives.css`, or a
 * height); a button under it, shown only once the text runs past that, opens it in full
 * ("Read more", `aria-expanded`) and cuts it short again ("Read less"). While open, the
 * child carries `data-read-more="open"`, and the stylesheet lifts what cuts it
 * (`ReadMore.css`).
 *
 * For text of your own: wrap one element, or a component that shows one, and cut it short
 * in its `style` or in your CSS.
 *
 * ```tsx
 * <Clover.ReadMore>
 *   <p className="my-note">{text}</p>
 * </Clover.ReadMore>
 * ```
 */
export function ReadMore({ children }: { children: React.ReactElement }) {
  const box = useRef<HTMLDivElement>(null);
  const button = useReadMore(box);
  return (
    <div ref={box} className="clover-read-more">
      {React.Children.only(children)}
      {button}
    </div>
  );
}

/** The text in a ReadMore's box: the first element there, never its own button. */
export const textIn = (box: Element | null) =>
  box?.querySelector<HTMLElement>(":scope > :not(.clover-read-more-button)") ??
  null;

/**
 * ReadMore's working, for `ReadMore` and `<clover-read-more>` alike: the button for the
 * text in its box, or null while the text fits.
 *
 * The text is found in the page, not asked for by a `ref`: a part may show it late (a
 * Label, once its Manifest is in) or take no `ref` (a Value, in React 18), and the page's
 * own `ref` on it stays the page's. It is marked there too, with an id where it has none,
 * for the button to name. Measured after every render, and whenever the box is resized,
 * the text changes, or the page's styles or fonts do: a reader's text spacing, or a web
 * font arriving, can lengthen text whose cut box stays the same size.
 */
export function useReadMore(box: React.RefObject<HTMLElement | null>) {
  const { t } = useCloverTranslation();
  // Outside a Root (a Summary on its own), the button reads the page's language itself.
  const own = useRootLanguage();
  const id = useUniqueId();
  const [open, setOpen] = useState(false);
  // The id of the text the button opens; empty while the text fits.
  const [cut, setCut] = useState("");

  const measure = () => {
    const text = textIn(box.current);
    if (!text) {
      // Gone, and the button with it: what comes in its place starts cut short.
      setOpen(false);
      setCut("");
      return;
    }
    text.id ||= id;
    text.dataset.readMore = open ? "open" : "";
    // Cut short when what it holds is taller than the box its CSS leaves it.
    setCut(open || text.scrollHeight > text.clientHeight + 1 ? text.id : "");
  };
  const latest = useRef(measure);
  useIsomorphicLayoutEffect(() => {
    latest.current = measure;
    measure();
  });
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    // Resized or restyled, measured a frame later: a measure sets state, which Preact (the
    // elements') renders at once, mid-report (`components/Split/useSlide.ts`). By the
    // latest render's measure, as a press may have opened the text meanwhile.
    let frame = 0;
    const again = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => latest.current());
    };
    const resized =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(again);
    resized?.observe(node);
    // ReadMore's marks on the text are neither of these, so they never set it off.
    const styles = { attributes: true, attributeFilter: ["style", "class"] };
    const within = {
      ...styles,
      childList: true,
      subtree: true,
      characterData: true,
    };
    // The text itself, measured at once, so its button comes in the frame it does.
    const changed = new MutationObserver(() => latest.current());
    changed.observe(node, within);
    const restyled = new MutationObserver(again);
    restyled.observe(document.head, within);
    restyled.observe(document.documentElement, styles);
    document.fonts?.addEventListener?.("loadingdone", again);
    return () => {
      cancelAnimationFrame(frame);
      resized?.disconnect();
      changed.disconnect();
      restyled.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", again);
    };
  }, [box]);

  const says = open ? "readLess" : "readMore";
  return cut ? (
    <button
      type="button"
      className="clover-read-more-button"
      aria-expanded={open}
      aria-controls={cut}
      onClick={() => setOpen(!open)}
      ref={own.ref}
      {...languageProps(own.langOf(says))}
    >
      {t(says)}
    </button>
  ) : null;
}
