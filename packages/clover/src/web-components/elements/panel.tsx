import React, { useEffect, useRef, useState } from "react";

import {
  Panel,
  type PanelMoved,
  type PanelProps,
  Tab,
} from "../../components/Panel/Panel";
import { floaterAround } from "../../components/Split/floats";
import type { HostedProps } from "../host";
import { Copy, Moved, slotOf, useWatched } from "./nodes";

interface TabRead {
  element: Element;
  value: string;
  label: string;
  /** Its `slot="label"` child, markup for what it says. */
  labelSlot: Element | null;
}

/** A panel's `<clover-tab>`s, in their order: each one's value, label and label slot. */
const tabsOf = (panel: Element): TabRead[] =>
  [...panel.children]
    .filter((child) => child.localName === "clover-tab")
    .map((tab, index) => {
      const value = tab.getAttribute("value") || String(index);
      return {
        element: tab,
        value,
        // A tab with no words of its own is called by its value, never left unnamed.
        label: tab.getAttribute("label") || value,
        labelSlot: slotOf(tab, "label"),
      };
    });

const sameTabs = (a: TabRead[], b: TabRead[]) =>
  a.length === b.length &&
  a.every(
    (tab, index) =>
      tab.element === b[index].element &&
      tab.value === b[index].value &&
      tab.label === b[index].label &&
      tab.labelSlot === b[index].labelSlot,
  );

/** A tab's label stays in it; the rest of what it holds is its section's. */
const isLabel = (node: Node) =>
  node instanceof Element && node.getAttribute("slot") === "label";

/** A key for each tab, for as long as the tab is on the page. */
const keys = new WeakMap<Element, number>();
let made = 0;
const keyOf = (tab: Element) => {
  if (!keys.has(tab)) keys.set(tab, ++made);
  return keys.get(tab)!;
};

/**
 * What a closed panel hides: what its toggle shows (the nearest element around it, or
 * itself, that a control's `aria-controls` names), else the panel itself.
 */
function hideClosed(panel: HTMLElement) {
  const doc = panel.ownerDocument;
  for (
    let node: HTMLElement | null = panel;
    node && node !== doc.body;
    node = node.parentElement
  ) {
    if (!node.id) continue;
    const named = node.id.replace(/["\\]/g, "\\$&");
    if (doc.querySelector(`[aria-controls~="${named}"]`)) {
      node.hidden = true;
      return;
    }
  }
  panel.hidden = true;
}

/**
 * `<clover-panel>` (`specs/containers.ts`): `Panel`, with the sections Clover has data
 * for, or a `Tab` for each `<clover-tab>` in it, in their order. A tab's own content is
 * moved into its section when the section first opens, and its label is its `label`, or a
 * copy of its `slot="label"` child. `value` is where it opens, as React's `defaultValue`
 * is, and moves it to another tab when it changes; the reader's choice is told by
 * `clover-value-change`. Closable, it closes as
 * `clover-close` lets it: what its toggle shows, or itself, hidden. In a
 * `<clover-split-pane>` its split floats over the others, it has its close button
 * without `closable`, and closing puts the pane away, as the split does.
 */
export function PanelElement({ hosted, props }: HostedProps) {
  const element = hosted.element;
  const tabs = useWatched(element, () => tabsOf(element), sameTabs);
  const { value, closable, onValueChange, onClose, ...rest } =
    props as unknown as {
      value?: string;
      closable?: boolean;
      onValueChange: (value: string) => void;
      onClose: () => boolean;
    } & PanelProps;

  /*
   * The Panel holds its own section, as React's does given `defaultValue` (Mat,
   * 2026-12-19: "Match React"): so a search started outside its Search section opens it,
   * and a Range's region picked opens Contents, ahead of `value` and after any tab was
   * chosen. Held here, as it was until then, the section stayed where `value` or the last
   * press put it. Changed later, the attribute moves the Panel to that tab, as the
   * reader's choice would (`PanelMoved`), and tells the page of no choice.
   */
  const [moved, setMoved] = useState<string>();
  const given = useRef(value);
  useEffect(() => {
    if (value === given.current) return;
    given.current = value;
    setMoved(value);
  }, [value]);
  const moving: PanelMoved = { moved };

  return (
    <Panel
      {...rest}
      {...moving}
      defaultValue={value}
      onValueChange={onValueChange}
      onClose={
        closable
          ? () => {
              // Canceled, it stays: `Panel` leaves a pane its split floats open too.
              if (!onClose()) return false;
              // In a pane its split floats over the others, the split puts it away.
              if (!floaterAround(element)) hideClosed(element);
            }
          : undefined
      }
    >
      {tabs.length
        ? tabs.map((tab) => (
            <Tab
              key={keyOf(tab.element)}
              value={tab.value}
              label={tab.labelSlot ? <Copy of={tab.labelSlot} /> : tab.label}
            >
              <Moved from={tab.element} stays={isLabel} />
            </Tab>
          ))
        : null}
    </Panel>
  );
}
