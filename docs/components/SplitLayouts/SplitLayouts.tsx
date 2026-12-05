"use client";

import dynamic from "next/dynamic";
import React, { useRef, useState } from "react";

import { ExampleSwitch } from "docs/components/Clover4/ExampleSwitch";
import { useNear } from "docs/components/Clover4/ViewerDocs";
import { EXAMPLE, example } from "docs/lib/example";
import { useRouter } from "docs/lib/router";
import { useMock } from "docs/lib/useMock";
import {
  type LayoutDef,
  SPLIT_LAYOUTS,
  WIDTHS,
  panesOf,
} from "../../../packages/clover/e2e/split-layouts";
import styles from "./SplitLayouts.module.css";

/**
 * Every layout of a Split the package's end-to-end suite holds to its rules
 * (`packages/clover/e2e/split-layouts.ts`, `specs/split-layouts.spec.ts`), live, for
 * trying them by hand (`/test/split`; Mat, 2026-12-04: "work 20 different possible
 * layouts: right/left/both, splits of different sizes. splits with different
 * minimums/maximums … splits that always float … stacking shold not be a thing. neither
 * should a split that disappears completely").
 *
 * A Split measures its own width, never the window's, so each layout is in a box as wide
 * as the switch says: a phone's, a narrow column's, a desktop's, or whatever its corner
 * is dragged to. The box is the same element at every width, so a layout is never drawn
 * again as it changes: its Split floats its panes, and puts them back, as it is resized. With React each is the scene the suite draws (`SplitScene.tsx`), in the
 * page, its panes' ids its own; as web components each is a page of its own in a frame
 * (`app/examples/split/[page]`), from the elements in the package's build. Each is
 * mounted only near the window, as a browser keeps only so many WebGL contexts.
 */

const MOCK = "paged/manifest.json";
const FLAVORS = [
  { key: "react", label: "React" },
  { key: "elements", label: "Web components" },
];

/** The suite's scene, over the docs' own Clover. */
const Scene = dynamic(
  () =>
    Promise.all([
      import("@nulib/clover"),
      import("../../../packages/clover/e2e/SplitScene"),
    ]).then(([Clover, { splitScene }]) => splitScene(Clover)),
  { ssr: false, loading: () => null },
);

/** A pane as the page names it: its label, or what it holds. */
const nameOf = (layout: LayoutDef, id: string) => {
  const pane = panesOf(layout.row).find((each) => each.id === id);
  return pane?.label ?? (pane?.holds === "panel" ? "Panel" : id);
};

/** How a layout lies at a width, as the suite expects it. */
function liesAt(layout: LayoutDef, width: number) {
  const { over, tight } = layout.lies[width];
  const floats = over.map((id) => nameOf(layout, id));
  const said = floats.length
    ? `${floats.join(" and ")} float${floats.length > 1 ? "" : "s"} over the rest.`
    : "Every pane is in the row.";
  return tight ? `${said} The row is shared, its bars put away.` : said;
}

export function SplitLayouts() {
  const [width, setWidth] = useState(0);
  const [flavor, setFlavor] = useState(0);
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Split layouts</h1>
      <p className={styles.lede}>
        {SPLIT_LAYOUTS.length} layouts of a Split, each in a box as wide as you
        choose. A Split measures its own width, never the window’s: where its
        panes don’t fit side by side, its side panes float over the others, each
        with its toggle. It never stacks its panes, and none is ever left with
        no room or no way to it. Drag a box’s corner for any width between.
      </p>
      <div className={styles.switches}>
        <ExampleSwitch
          id="layouts-width"
          label="Split width"
          options={WIDTHS.map((each) => ({
            key: String(each),
            label: `${each}px`,
          }))}
          chosen={width}
          onChoose={setWidth}
        />
        <ExampleSwitch
          id="layouts-shown-as"
          label="Shown as"
          options={FLAVORS}
          chosen={flavor}
          onChoose={setFlavor}
        />
      </div>
      {SPLIT_LAYOUTS.map((layout) => (
        <Layout
          key={layout.key}
          layout={layout}
          width={WIDTHS[width]}
          elements={FLAVORS[flavor].key === "elements"}
        />
      ))}
    </div>
  );
}

function Layout({
  layout,
  width,
  elements,
}: {
  layout: LayoutDef;
  width: number;
  elements: boolean;
}) {
  const { basePath } = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box);
  const url = useMock(MOCK);
  const id = `split-${layout.key}`;
  return (
    <section className={styles.layout} aria-labelledby={id}>
      <h2 className={styles.heading} id={id}>
        {layout.title}
      </h2>
      <p>{layout.shows}</p>
      <p className={styles.lies}>
        At {width}px: {liesAt(layout, width)}
      </p>
      <div
        ref={box}
        className={styles.box}
        // Another width chosen takes the box back from where its corner was dragged.
        style={{ width }}
        {...example(EXAMPLE)}
      >
        {near &&
          url &&
          (elements ? (
            <iframe
              className={styles.frame}
              // Taller by its page's own toggle, where it has one above its Split.
              data-above={layout.toggle ? "" : undefined}
              title={`${layout.title}, as web components`}
              src={`${basePath}/examples/split/${layout.key}.html`}
            />
          ) : (
            <Scene layout={layout} content={url} prefix={`${layout.key}-`} />
          ))}
      </div>
    </section>
  );
}
