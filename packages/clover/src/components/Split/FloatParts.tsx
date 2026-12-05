import React from "react";

import { languageProps } from "../../i18n/direction";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { CloseGlyph } from "../../ui/glyphs/Close";
import { Tip } from "../../ui/Tip";
import type { Floater } from "./floats";

/*
 * What a Split draws for the panes it floats over the others, as `Split` and
 * `<clover-split>` both draw it: its wash, and its close button. Each pane's toggle is
 * `FloatToggles`, apart, as a Body draws those among its controls.
 */

/**
 * The wash beside a pane open over the others: a press on it puts the pane away, and
 * takes no focus, so focus in the pane is still there to hand back to its toggle, never
 * left to fall to the page (WCAG 2.4.3).
 */
export function Wash({ floater }: { floater: Floater }) {
  return (
    <div
      ref={floater.scrim as React.RefObject<HTMLDivElement>}
      className="clover-split-scrim"
      data-open={floater.opened}
      aria-hidden="true"
      onMouseDown={(event) => event.preventDefault()}
      onClick={floater.close}
    />
  );
}

/**
 * A floating pane's own close button, where no Panel in it has one: the round control's
 * cross, as the Panel's is, named "Close".
 */
export function PaneClose({ onClose }: { onClose: () => void }) {
  const { t, langOf } = useCloverTranslation();
  return (
    <button
      type="button"
      className="clover-panel-close"
      aria-label={t("commonClose")}
      {...languageProps(langOf("commonClose"))}
      onClick={onClose}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 512 512"
        fill="none"
        stroke="currentColor"
      >
        <CloseGlyph />
      </svg>
      <Tip label={t("commonClose")} />
    </button>
  );
}
