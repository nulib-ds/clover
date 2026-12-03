import React from "react";

import { Flavored, PartName } from "docs/components/Flavored";
import {
  aloneParts,
  elementLoads,
  partLoads,
  templateElementLoads,
  templateLoads,
  translatorLoads,
} from "docs/lib/sizes";

/**
 * A size set as the homepage's figures are (`Home.module.css`'s `.figure`): the number,
 * its unit smaller. What was measured is in words for assistive technology, not shown
 * (Mat, 2026-10-22).
 */
function Figure({ value, caption }: { value: string; caption: string }) {
  return (
    <>
      <span className="docs-part-head-value">
        {value}
        <span className="docs-part-head-unit"> kB</span>
      </span>
      <span className="docs-part-head-caption"> {caption}</span>
    </>
  );
}

/**
 * A component page's head, opposite its title (`docs-title-row`, `layout.css`; Mat,
 * 2026-10-22): the part's name as the reader's code writes it, as the homepage's tiles
 * name it, and beside it, on a badge, what the part adds to a page, as that technology
 * measures it (`sizes.json`): React's with a `Root`, the element's with a `<clover-root>`,
 * its styles with it; or, for a part its page shows alone, what a page with it alone loads.
 *
 * ```mdx
 * <div className="docs-title-row">
 *
 * # Items
 *
 * <PartHead part="Items" />
 *
 * </div>
 * ```
 */
export function PartHead({ part }: { part: keyof typeof partLoads }) {
  // A part its page shows with no `Root` around it, measured on a page by itself.
  const alone = aloneParts.has(part);
  return (
    <p className="docs-part-head">
      <span className="docs-part-head-name">
        <PartName name={part} />
      </span>
      <span className="docs-part-badge">
        <Flavored
          react={
            <Figure
              value={partLoads[part]}
              caption={
                alone
                  ? "loaded by a page with it alone to first view, gzipped"
                  : "added to a page with a Root, gzipped"
              }
            />
          }
          webComponents={
            <Figure
              value={elementLoads[part]}
              caption={
                alone
                  ? "loaded by a page with it alone to first view, styles included, gzipped"
                  : "added to a page with a <clover-root>, styles included, gzipped"
              }
            />
          }
        />
      </span>
    </p>
  );
}

/**
 * A template's page's head, as a component's (`PartHead`; Mat, 2026-11-01: "like with
 * components, include the size of the template in the top right. style it the same"):
 * the Viewer in that template as the reader's code writes it, and on the badge what a
 * page with it loads to its first view, its styles with it, as that technology measures
 * it (`templateLoads`, `templateElementLoads`). Default's has no `template`, as the
 * Viewer needs none for it (Mat, 2026-12-02: "we do not need to say template prop
 * here").
 *
 * ```mdx
 * <div className="docs-title-row">
 *
 * # Gallery
 *
 * <TemplateHead template="Gallery" />
 *
 * </div>
 * ```
 */
export function TemplateHead({
  template,
}: {
  template: keyof typeof templateLoads;
}) {
  // The Viewer's default template is written with no `template` at all.
  const isDefault = template === "Default";
  return (
    <p className="docs-part-head">
      <span className="docs-part-head-name">
        <Flavored
          react={isDefault ? "<Viewer />" : `<Viewer template={${template}} />`}
          webComponents={
            isDefault
              ? "<clover-viewer>"
              : `<clover-viewer template="${template.toLowerCase()}">`
          }
        />
      </span>
      <span className="docs-part-badge">
        <Flavored
          react={
            <Figure
              value={templateLoads[template]}
              caption={`loaded by a page with the Viewer in ${template} to first view, styles included, gzipped`}
            />
          }
          webComponents={
            <Figure
              value={templateElementLoads[template]}
              caption={`loaded by a page with a <clover-viewer> in ${template} to first view, styles included, gzipped`}
            />
          }
        />
      </span>
    </p>
  );
}

/**
 * The i18n page's head, as a component's (`PartHead`; Mat, 2026-11-05: "add a little tag
 * in top right for size"): `initCloverI18n()`, the call that configures it in either
 * flavor, and on the badge what Clover's translator weighs with the English it bundles
 * (`translatorGzip`). Every other language is a file of its own, loaded the first time
 * Clover is to speak it.
 *
 * ```mdx
 * <div className="docs-title-row">
 *
 * # Internationalization (i18n)
 *
 * <TranslatorHead />
 *
 * </div>
 * ```
 */
export function TranslatorHead() {
  return (
    <p className="docs-part-head">
      <span className="docs-part-head-name">initCloverI18n()</span>
      <span className="docs-part-badge">
        <Figure
          value={translatorLoads}
          caption="Clover's translator, with its English, gzipped"
        />
      </span>
    </p>
  );
}
