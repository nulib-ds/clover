import React from "react";

import { PanelToggleButton } from "../Panel/PanelToggle";
import type { Floater } from "./floats";

/**
 * The toggles of panes that float: among a Body's controls, or on the Split's own edge.
 * Each is the information panel's (`PanelToggle`), named by its pane's `label`.
 */
export function FloatToggles({ floaters }: { floaters: readonly Floater[] }) {
  return (
    <>
      {floaters.map((floater) => (
        <PanelToggleButton
          key={floater.id}
          open={floater.open}
          onOpenChange={floater.setOpen}
          controls={floater.id}
          side={floater.side}
          label={floater.label}
        />
      ))}
    </>
  );
}
