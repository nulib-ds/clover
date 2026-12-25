import React, { useRef } from "react";
import { PanelGlyph } from "../../ui/glyphs/Panel";
import { useUniqueId } from "../../ui/useUniqueId";

import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import Button from "../../ui/Button";
import { useFloaterFor, useFloaterTold } from "../Split/useFloats";

export interface PanelToggleProps {
  /** Whether the panel is showing. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The panel's `id`, for `aria-controls`. */
  controls?: string;
  /**
   * The side of the Body the panel is on: `"end"` (the default) or `"start"`. Among the
   * Body's controls it keeps that side's top corner, and its glyph draws the panel there.
   */
  side?: "start" | "end";
  /**
   * Its name, where it shows something other than the information panel ("Pages"): a
   * `SplitPane`'s `label`, for the toggle its Split draws. Default: Clover's "More
   * information".
   */
  label?: string;
}

/**
 * A button that shows and hides an `Panel`. It is styled as a Canvas control,
 * so it sits in the cluster when given to `Clover.Body` as a child:
 *
 * ```jsx
 * <Clover.Body>
 *   <Clover.PanelToggle open={open} onOpenChange={setOpen} controls="panel" />
 * </Clover.Body>
 * <Clover.Panel id="panel" hidden={!open} />
 * ```
 *
 * Where `controls` names a `SplitPane`, or what one holds, it is that pane's toggle: its
 * `Split` draws none of its own for the pane, and while the Split floats the pane over
 * the others, the toggle opens it there and puts it away, whatever `open` says, and
 * still tells `onOpenChange`. It tells it too as the pane is put away there by anything
 * else (Escape, its close button, a press beside it), so a pane put away over the others
 * is hidden beside them as well, as a template's panel is. Beside them, its handle
 * dragged past half the pane's narrowest tells it as a press would, so the pane shuts.
 */
export function PanelToggle({
  open,
  onOpenChange,
  controls,
  ...rest
}: PanelToggleProps) {
  const floater = useFloaterFor(controls, () => onOpenChange(false));
  const set = useFloaterTold(floater, onOpenChange);
  return (
    <PanelToggleButton
      {...rest}
      open={floater ? floater.open : open}
      // The pane's own name too, which its drawer finds the toggle by.
      controls={
        floater && controls !== floater.id
          ? `${controls} ${floater.id}`
          : controls
      }
      onOpenChange={(next) => {
        if (floater) set(next);
        onOpenChange(next);
      }}
    />
  );
}

/**
 * The button itself, apart from what it opens: `PanelToggle`'s, a Split's own toggles
 * (`FloatToggles.tsx`) and `<clover-panel-toggle>`'s.
 */
export function PanelToggleButton({
  open,
  onOpenChange,
  controls,
  side,
  label,
}: PanelToggleProps) {
  const { t, langOf } = useCloverTranslation();
  const id = useUniqueId().replace(/:/g, "");
  const button = useRef<HTMLButtonElement>(null);
  /*
   * Among a Body's controls it keeps its side's top corner, and its row the room for it
   * (`Canvas.css`), as the row says here: how many toggles it has on that side. Said by
   * the script, as a browser that reads no `:has()` could not tell, and laid the toggle
   * over the control beside it (N86). Before the row is measured (`RowFits`), so it is
   * never laid out twice.
   */
  const corner = `data-corner-${side === "start" ? side : "end"}`;
  useIsomorphicLayoutEffect(() => {
    const row = button.current?.parentElement;
    if (!row || !row.matches(".clover-canvas-controls")) return;
    const count = (by: number) => {
      const toggles = Number(row.getAttribute(corner)) + by;
      if (toggles) row.setAttribute(corner, `${toggles}`);
      else row.removeAttribute(corner);
    };
    count(1);
    return () => count(-1);
  }, [corner]);
  return (
    <Button
      buttonRef={button}
      id={`panel-${id}`}
      label={label ?? t("informationPanelToggle")}
      lang={label ? undefined : langOf("informationPanelToggle")}
      expanded={open}
      controls={controls}
      side={side === "start" ? side : undefined}
      onClick={() => onOpenChange(!open)}
    >
      {/* A page with a side panel: the panel filled while it is open. */}
      <PanelGlyph open={open} />
    </Button>
  );
}
