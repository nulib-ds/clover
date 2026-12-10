import React, { useCallback, useRef, useSyncExternalStore } from "react";

import { PanelToggleButton } from "../../components/Panel/PanelToggle";
import {
  useFloaterFor,
  useFloaterTold,
} from "../../components/Split/useFloats";
import type { HostedProps } from "../host";

type Props = Readonly<Record<string, unknown>>;

/** What an element of Clover's says it is: its props, as it reads them, kept in step. */
interface Upgraded {
  getProps(): Props;
  subscribe(listener: () => void): () => void;
}

const NONE: Props = {};
const unsubscribed = () => () => undefined;

function useElementProps(element: HTMLElement): Props {
  const upgraded =
    "getProps" in element ? (element as unknown as Upgraded) : null;
  return useSyncExternalStore(
    upgraded?.subscribe ?? unsubscribed,
    upgraded?.getProps ?? (() => NONE),
    upgraded?.getProps ?? (() => NONE),
  );
}

/** Whether what a toggle controls shows: open while it is not `hidden`, whoever hides it. */
function useOpen(doc: Document, id: string | undefined) {
  const subscribe = useCallback(
    (listener: () => void) => {
      const target = id ? doc.getElementById(id) : null;
      if (!target) return () => undefined;
      const observer = new MutationObserver(listener);
      observer.observe(target, {
        attributes: true,
        attributeFilter: ["hidden"],
      });
      return () => observer.disconnect();
    },
    [doc, id],
  );
  const read = () => {
    const target = id ? doc.getElementById(id) : null;
    return Boolean(target && !target.hidden);
  };
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * The `PanelToggle` a `<clover-panel-toggle>` is, wherever it is drawn: what it controls,
 * by its id, shown and hidden as the reader presses it, unless the page cancels its
 * `clover-open-change`. Its state is the target's: a page that hides the panel itself, or
 * writes it `hidden` to start shut, is followed. Where it names a `<clover-split-pane>`,
 * or what one holds, it is that pane's toggle: its split draws none of its own for the
 * pane, and while the split floats the pane over the others, the toggle opens it there
 * and puts it away, as `PanelToggle` does; put away there by anything else (Escape, its
 * close button, a press beside it), the page hears `clover-open-change` too, which then
 * has nothing to cancel. Beside them, the pane's handle dragged past half its narrowest
 * shuts it as a press would, `clover-open-change` and all.
 */
export function Toggle({ element }: { element: HTMLElement }) {
  const props = useElementProps(element);
  const controls = (props.controls as string | undefined) ?? undefined;
  const side = props.side as "start" | "end" | undefined;
  const label = (props.label as string | undefined) || undefined;
  const doc = element.ownerDocument;
  const shown = useOpen(doc, controls);
  // A press, which the pane's handle makes too, to shut it (`useFloaterFor`).
  const pressNow = useRef<(next: boolean) => void>(() => undefined);
  const floater = useFloaterFor(controls, () => pressNow.current(false));
  /*
   * What it names inside a pane is shown and hidden with the pane over the others, as
   * the toggle leaves it beside them; the pane itself, its split hides (`split.tsx`).
   */
  const inside = () => {
    const target = controls ? doc.getElementById(controls) : null;
    return target && !target.matches("clover-split-pane") ? target : null;
  };
  const set = useFloaterTold(floater, (open) => {
    (props.onOpenChange as ((open: boolean) => unknown) | undefined)?.(open);
    const target = inside();
    if (target) target.hidden = !open;
  });
  const press = (next: boolean) => {
    const allowed =
      (props.onOpenChange as ((open: boolean) => boolean) | undefined)?.(
        next,
      ) ?? true;
    const target = controls ? doc.getElementById(controls) : null;
    if (!allowed || !target) return;
    if (!floater) target.hidden = !next;
    else {
      set(next);
      const held = inside();
      if (held) held.hidden = !next;
    }
  };
  pressNow.current = press;
  return (
    <PanelToggleButton
      open={floater ? floater.open : shown}
      // The pane's own name too, which its drawer finds the toggle by.
      controls={
        floater && controls !== floater.id
          ? `${controls} ${floater.id}`
          : controls
      }
      side={side}
      label={label}
      onOpenChange={press}
    />
  );
}

/**
 * `<clover-panel-toggle>` (`specs/containers.ts`): a button where it is; in a
 * `<clover-body>`, one of the Body's controls, which the Body draws (`body.tsx`).
 */
export function PanelToggleElement({ hosted }: HostedProps) {
  if (hosted.element.parentElement?.localName === "clover-body") return null;
  return <Toggle element={hosted.element} />;
}
