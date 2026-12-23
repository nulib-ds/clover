import React, { useLayoutEffect, useRef } from "react";
import { useUniqueId } from "./useUniqueId";

import { Tip } from "./Tip";
import { useCloverTranslation } from "../i18n/useCloverTranslation";
import { languageProps } from "../i18n/direction";

/**
 * Hides a page of annotations from the picture, or shows it again: a checkbox, checked
 * while the page is hidden, drawn as an eye, struck through while hidden. Its popover
 * says "Hide", as a control's names it. Its name is that word and what it hides, the
 * page's label (`of`), so no two read alike beside several pages (WCAG 2.4.6, 2.5.3);
 * "Hide annotations" for a page without one. As small as a transcript's language codes,
 * and as large a target (WCAG 2.5.8). Styles are `ui/HideToggle.css`.
 *
 * Over several pages some of which are hidden, `mixed`: neither checked nor not, as a
 * native checkbox's `indeterminate` says to assistive technology (WCAG 4.1.2), its eye
 * struck halfway; a press hides them all, as it does from unchecked.
 *
 * Beside the eye, where the page numbers its annotations, one for their numbers alone
 * (`numbers`; Mat, 2026-12-22: "add a control to toggle numbers on/off . it should be
 * wherever the hide annotations are also toggleable"), drawn as a number is on the
 * picture, filled, its figure cut from it ("I like D"); its outline, struck through, while
 * they are hidden.
 */
export function HideToggle({
  hidden,
  mixed = false,
  onChange,
  of,
  numbers = false,
}: {
  hidden: boolean;
  /** Some of what it hides is hidden, and some not. */
  mixed?: boolean;
  onChange: (hidden: boolean) => void;
  /** The id of what holds the label of the page it hides, where the page has one. */
  of?: string;
  /** Hides the annotations' numbers, and not the annotations. */
  numbers?: boolean;
}) {
  const { t, langOf } = useCloverTranslation();
  const id = useUniqueId();
  const key = numbers
    ? "annotationsHideNumbers"
    : of
      ? "annotationsHideTip"
      : "annotationsHide";
  // The numbers' popover says which it hides, as the eye beside it says "Hide".
  const tip = numbers ? key : "annotationsHideTip";
  // A property alone, never an attribute: set as it draws, and again after a press.
  const box = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (box.current) box.current.indeterminate = mixed && !hidden;
  });
  return (
    <label className="clover-hide" data-hides={numbers ? "numbers" : undefined}>
      <input
        ref={box}
        type="checkbox"
        checked={hidden}
        aria-labelledby={of ? `${id} ${of}` : id}
        onChange={(event) => onChange(event.target.checked)}
      />
      <svg
        xmlns="http://www.w3.org/2000/svg"
        // Its own size, so it never fills the row without the stylesheet.
        width={14}
        height={14}
        viewBox="0 0 512 512"
        aria-hidden="true"
        focusable="false"
        fill="none"
        stroke="currentColor"
        // Regular at its small size, as Clover's glyphs at `text-s` are.
        strokeWidth={48}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {!numbers ? (
          <>
            <path d="M32 256s80-144 224-144 224 144 224 144-80 144-224 144S32 256 32 256z" />
            <circle cx={256} cy={256} r={68} />
          </>
        ) : hidden ? (
          <path d="M56 256a200 200 0 1 1 200 200H56zM212 216l48-36v152" />
        ) : (
          <path
            fill="currentColor"
            fillRule="evenodd"
            stroke="none"
            d="M32 256a224 224 0 1 1 224 224H72a40 40 0 0 1-40-40zM290 140h-34l-66 48 28 40 22-16v160h50z"
          />
        )}
        {hidden ? (
          <path d="M80 80l352 352" />
        ) : (
          mixed && <path d="M80 80l176 176" />
        )}
      </svg>
      <span id={id} hidden {...languageProps(langOf(key))}>
        {t(key)}
      </span>
      <Tip label={t(tip)} lang={langOf(tip)} />
    </label>
  );
}
