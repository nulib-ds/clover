import React from "react";

import type * as CloverParts from "../src/index";
import {
  type LayoutDef,
  type PaneDef,
  type RowItem,
  panesOf,
  wordsOf,
} from "./split-layouts";

/**
 * A layout of `split-layouts.ts` drawn with React, from the Clover it is handed: the
 * harness's (`app/main.tsx`, over the source) and the docs' (`/test/split`), which each
 * import their own. What it draws is what `splitHtml` writes as elements, pane for pane.
 */
export function splitScene(Clover: typeof CloverParts) {
  function Row({
    row,
    shown,
    toggle,
    prefix,
  }: {
    row: RowItem[];
    /** The panes the page hides, by `id`, as its own toggles leave them. */
    shown: Record<string, boolean>;
    toggle: (id: string, open: boolean) => void;
    prefix: string;
  }) {
    const holds = (pane: PaneDef) => {
      if (typeof pane.holds === "object")
        return (
          <Row
            row={pane.holds.split}
            shown={shown}
            toggle={toggle}
            prefix={prefix}
          />
        );
      switch (pane.holds) {
        case "body":
          return (
            <Clover.Body style={{ height: "100%" }}>
              {pane.toggles && (
                <Clover.PanelToggle
                  open={shown[pane.toggles] !== false}
                  onOpenChange={(open) => toggle(pane.toggles!, open)}
                  controls={prefix + pane.toggles}
                />
              )}
            </Clover.Body>
          );
        case "panel":
          return <Clover.Panel />;
        case "items":
          return <Clover.Items layout="list" />;
        default: {
          const words = wordsOf(pane);
          return (
            <div className="words">
              <h3>{words.heading}</h3>
              <p>{words.text}</p>
              <button type="button">{words.button}</button>
            </div>
          );
        }
      }
    };
    return (
      <Clover.Split style={{ height: "100%" }}>
        {row.map((item, index) =>
          item === "handle" ? (
            <Clover.SplitHandle key={index} />
          ) : (
            <Clover.SplitPane
              key={item.id}
              id={prefix + item.id}
              size={item.size}
              min={item.min}
              max={item.max}
              float={item.float}
              label={item.label}
              hidden={shown[item.id] === false || undefined}
              style={
                item.holds === "body" || typeof item.holds === "object"
                  ? undefined
                  : { overflowY: "auto" }
              }
            >
              {holds(item)}
            </Clover.SplitPane>
          ),
        )}
      </Clover.Split>
    );
  }

  return function SplitScene({
    layout,
    content,
    prefix = "",
  }: {
    layout: LayoutDef;
    content: string | Record<string, unknown>;
    /** Before each pane's `id`, where a page shows several layouts, so each `id` is one pane's. */
    prefix?: string;
  }) {
    // What the page hides: the panes that start hidden, then as its own toggles say.
    const [shown, setShown] = React.useState<Record<string, boolean>>(() =>
      Object.fromEntries(
        panesOf(layout.row)
          .filter((pane) => pane.hidden)
          .map((pane) => [pane.id, false]),
      ),
    );
    const toggle = (id: string, open: boolean) =>
      setShown((was) => ({ ...was, [id]: open }));
    const named =
      layout.toggle &&
      panesOf(layout.row).find((pane) => pane.id === layout.toggle);
    return (
      <Clover.Root iiifContent={content} dir={layout.dir}>
        {named && (
          <p className="above">
            <Clover.PanelToggle
              open={shown[named.id] !== false}
              onOpenChange={(open) => toggle(named.id, open)}
              controls={prefix + named.id}
              label={wordsOf(named).heading}
            />
          </p>
        )}
        <div className="split-box">
          <Row row={layout.row} shown={shown} toggle={toggle} prefix={prefix} />
        </div>
      </Clover.Root>
    );
  };
}
