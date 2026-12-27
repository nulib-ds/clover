import React from "react";

import { followable } from "../../core/followable";
import type { LocalizedValue } from "../../core/value";
import { languageProps } from "../../i18n/direction";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { Tip } from "../../ui/Tip";
import { ExternalGlyph } from "../../ui/glyphs/External";

/**
 * Open: the PDF itself in a tab of its own, where the browser's viewer saves it, prints it
 * and fills its forms. A link that looks as the controls beside it do, named with the PDF's
 * title, each word of its name in its own language (WCAG 2.4.4, 3.1.2).
 */
export function OpenLink({
  id,
  address,
  title,
}: {
  /** Its own, which the elements that name it begin with. */
  id: string;
  address: unknown;
  title?: LocalizedValue;
}) {
  const { t, langOf } = useCloverTranslation();
  const open = {
    text: t("annotationsOpenLink"),
    lang: langOf("annotationsOpenLink"),
  };
  const tab = { text: t("accessNewTab"), lang: langOf("accessNewTab") };
  return (
    <a
      id={id}
      className="clover-canvas-button clover-pdf-open"
      data-button="pdf-open"
      href={followable(address)}
      target="_blank"
      rel="noopener noreferrer"
      aria-labelledby={title ? `${id}-open ${id}-title` : `${id}-open`}
      aria-describedby={`${id}-tab`}
    >
      {Object.entries({ open, title, tab }).map(
        ([part, words]) =>
          words && (
            <span
              key={part}
              id={`${id}-${part}`}
              hidden
              {...languageProps(words.lang)}
            >
              {words.text}
            </span>
          ),
      )}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
        width="16"
        height="16"
        viewBox="0 0 512 512"
      >
        <ExternalGlyph />
      </svg>
      <Tip label={open.text} lang={open.lang} />
    </a>
  );
}
