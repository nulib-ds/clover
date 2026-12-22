import React from "react";

import home from "docs/components/Home/Home.module.css";
import { Swoosh } from "docs/components/Home/Swoosh";

/**
 * Words of a heading on AI + MCP under the hero's stroke, drawn once as they come into
 * view, as the homepage's section titles' are (`SectionIntro.tsx`): the site's one stroke
 * (`--swoosh`), set one way. The heading's text, and so its anchor, are its words alone.
 */
export function Stroke({ children }: { children: React.ReactNode }) {
  return (
    <Swoosh className={`${home.mark} ${home.markOnScroll}`}>{children}</Swoosh>
  );
}
