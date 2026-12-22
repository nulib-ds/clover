"use client";

import React, { useId } from "react";
import {
  CODE_FLAVORS,
  setCodeFlavor,
  useCodeFlavor,
} from "docs/lib/code-flavor";
import { chooseByArrow } from "../../packages/clover/src/ui/radioKeys";

/**
 * The docs' switch for their code, React or Web components (Mat, 2026-10-21; React by
 * default; `docs/lib/code-flavor.ts`), under the description of each Clover 4 page with
 * code in both flavors (`PageCodeSwitch`, `mdx-components.tsx`; Mat, 2026-12-13: "maybe
 * move it down by the templare toggle. under the description. can we do this commonly
 * elsewhere?"; the navbar's until then). A pair of radio buttons, named for what they
 * set: one stop in the tab order, the arrow keys moving between them, as in any radio
 * group. Drawn as every example's switch is (`ExampleSwitch`; Mat, 2026-12-02: "make
 * reac/web component toggle look like this"), in the switches' frame and at their size
 * (`.code-switch-frame`, `layout.css`; no frame until then, 2026-11-01), with no legend
 * over it (Mat, the same day: "make it smaller remove key label", of the navbar's): the
 * group is named for assistive technology alone. The chosen one is shown from the page's
 * root (`data-code`, set before the page paints), so a reader who chose Web components
 * never sees React chosen first.
 */
export function CodeSwitch() {
  const name = useId();
  const flavor = useCodeFlavor();
  return (
    <div
      className="code-switch-frame"
      role="radiogroup"
      aria-label="Code examples"
    >
      <div className="code-switch">
        {CODE_FLAVORS.map((option) => (
          <label
            key={option.value}
            className="code-switch-option"
            data-option={option.value}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={flavor === option.value}
              onChange={() => setCodeFlavor(option.value)}
              onKeyDown={chooseByArrow}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
