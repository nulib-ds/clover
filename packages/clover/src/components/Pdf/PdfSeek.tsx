import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { useColumn } from "./PdfPages";
import type { PdfColumn } from "./column";
import { pageLabel, pageName } from "./place";
import { alongBar, focusVisible, seekShare } from "../Canvas/media/seekGaps";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import Button from "../../ui/Button";
import { Tip } from "../../ui/Tip";
import { CaretGlyph } from "../../ui/glyphs/Caret";

/**
 * A PDF's seek bar, over its view's foot, as a recording has one (Mat, 2026-12-27): the page
 * at the column's top, "21 / 137", a slider through all of them, whose popover shows the page
 * pointed at, and a page back or on. Items goes from one Canvas to the next, and this from
 * one page to another of the PDF on this one.
 */
export function PdfSeek({
  instance,
  column,
  labels,
  foot,
}: {
  instance: string;
  column: PdfColumn;
  /** The pages' own labels ("iii"), where the PDF has them. */
  labels?: string[] | null;
  /** How far over the view's foot it lies. */
  foot: string;
}) {
  const { t, langOf } = useCloverTranslation();
  const top = useColumn(column, (state) => state.top)!;
  const { count } = column;
  /** The page pointed at or, while the slider is pressed, the column's own, `top`. */
  const [at, setAt] = useState<number | "top">();
  const [isFocused, setFocused] = useState(false);
  const shown = at === undefined && isFocused ? "top" : at;
  const peeked = shown === "top" ? top : shown;
  const share = (index: number) => (100 * index) / (count - 1);
  const label = (index: number) => pageLabel(index, labels?.[index]);
  // On one line, however narrow its page's picture.
  const place = (index: number) => `${index + 1}\u00a0/\u00a0${count}`;

  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = bar.current!;
    // Not by React, whose listeners can't keep the web page from scrolling.
    box.addEventListener("wheel", column.wheel, { passive: false });
    return () => box.removeEventListener("wheel", column.wheel);
  }, [column]);

  const slideTo = (index: number) => {
    column.turnTo(index);
    // Wherever the pointer rests, the popover goes with the thumb.
    setAt((was) => (was === undefined ? was : "top"));
  };
  /** Down and Page Down go on, as the pages run, where a slider's own go back. */
  const onKeyDown = (event: React.KeyboardEvent) => {
    const { key, altKey, ctrlKey, metaKey } = event;
    const far = Math.ceil(count / 10);
    const by = { ArrowDown: 1, ArrowUp: -1, PageDown: far, PageUp: -far }[key];
    if (!by || altKey || ctrlKey || metaKey) return;
    event.preventDefault();
    // Nor do they turn the pages of a layout around it, as Document's.
    event.stopPropagation();
    slideTo(Math.min(count - 1, Math.max(0, top + by)));
  };

  const point = (event: React.PointerEvent<HTMLElement>) => {
    // Over its popover, the page that shows stays (WCAG 1.4.13).
    if ((event.target as Element).closest(".clover-tip")) return;
    const along = seekShare(event.currentTarget, event.clientX);
    setAt(event.buttons ? "top" : Math.round(along * (count - 1)));
  };
  const turn = (by: 1 | -1, key: string, isAtEnd: boolean) => (
    <Button
      id={`${by > 0 ? "next" : "previous"}Page-${instance}`}
      label={t(key)}
      lang={langOf(key)}
      unavailable={isAtEnd}
      onClick={() => column.turnTo(column.now().top + by, true)}
    >
      <CaretGlyph rotate={by > 0 ? 90 : 270} />
    </Button>
  );

  // Geometry inline, so it lies along the foot with or without the stylesheet.
  return (
    <div
      ref={bar}
      className="clover-pdf-seek"
      style={{
        position: "absolute",
        // While a page shows, over the controls, which its picture reaches in a short Body.
        zIndex: peeked === undefined ? 1 : 4,
        insetInline: "var(--clover-canvas-controls-inset, 6px)",
        bottom: foot,
        display: "flex",
        alignItems: "center",
        height: "var(--clover-control, 2.5rem)",
      }}
    >
      {/*
       * For the eye alone: the slider says it, and each page is named by it. In one cell with
       * its widest, unseen, so the rail never moves from under a finger as it grows. That is
       * not `hidden`, which takes no room where Tailwind's reset is.
       */}
      <span className="clover-pdf-place-room" aria-hidden="true">
        <span className="clover-pdf-place" style={{ display: "grid" }}>
          <span style={{ gridArea: "1 / 1" }}>{`${top + 1} / ${count}`}</span>
          <span style={{ gridArea: "1 / 1", visibility: "hidden" }}>
            {`${count} / ${count}`}
          </span>
        </span>
      </span>
      <div
        className="clover-pdf-rail"
        data-active={peeked !== undefined || undefined}
        onPointerDown={point}
        onPointerMove={point}
        onPointerLeave={() => setAt(undefined)}
        style={
          {
            position: "relative",
            flex: "1 1 4rem",
            // Its popover, with no stylesheet to place it, lies under it and moves nothing.
            display: "grid",
            gridTemplate: "100% 0 / minmax(0, 1fr)",
            height: "100%",
            "--clover-pdf-peek":
              peeked === undefined ? undefined : alongBar(share(peeked)),
          } as React.CSSProperties
        }
      >
        <input
          type="range"
          min={1}
          max={count}
          value={top + 1}
          aria-label={t("pdfPage")}
          lang={langOf("pdfPage")}
          aria-valuetext={pageName(top, count, labels?.[top])}
          onChange={(event) => slideTo(Number(event.target.value) - 1)}
          onKeyDown={onKeyDown}
          onFocus={(event) => setFocused(focusVisible(event.currentTarget))}
          onBlur={() => setFocused(false)}
          style={
            {
              width: "100%",
              height: "100%",
              margin: 0,
              // On a page written right to left too, as its fill and its popover lie (N30).
              direction: "ltr",
              "--clover-transport-progress": `${share(top)}%`,
            } as React.CSSProperties
          }
        />
        {peeked !== undefined && (
          // Made anew for each page, so it measures itself into the Body each time.
          <Tip
            key={peeked}
            label={
              <>
                <PagePicture column={column} index={peeked} />
                {label(peeked) ?? place(peeked)}
              </>
            }
            after={label(peeked) && place(peeked)}
          />
        )}
      </div>
      {turn(-1, "pdfPreviousPage", top === 0)}
      {turn(1, "pdfNextPage", top === count - 1)}
    </div>
  );
}

/** A page as it looks, small, on white paper of its own shape until its picture comes. */
function PagePicture({ column, index }: { column: PdfColumn; index: number }) {
  const paper = useRef<HTMLSpanElement>(null);
  const { width, height } = useSyncExternalStore(
    useCallback(
      (listener) => column.subscribe(listener, index),
      [column, index],
    ),
    () => column.page(index),
  );
  // No taller than the room over the bar, as its Body cuts off what is past its top.
  useLayoutEffect(() => {
    const box = paper.current!;
    const popover = box.parentElement!;
    const { top } = box.closest(".clover-pdf")!.getBoundingClientRect();
    const clear = parseFloat(getComputedStyle(popover).paddingTop) || 0;
    // Again where its words, in less room, take another line.
    for (let looks = 3; looks; looks--) {
      const past =
        Math.max(0, top) + clear - popover.getBoundingClientRect().top;
      if (past <= 0) return;
      const tall = box.clientHeight - past;
      if (tall < 24) {
        // Too small to tell anything by, it goes, and its words are no longer held to its width.
        box.style.display = "none";
        popover.style.width = "max-content";
        return;
      }
      box.style.width = `${(tall * width) / height}px`;
    }
  }, [width, height]);
  useEffect(() => {
    const box = paper.current!;
    const gone = new AbortController();
    const wide = Math.round(box.clientWidth * devicePixelRatio);
    if (!wide) return;
    column.picture(index, wide, gone.signal).then(
      (canvas) => gone.signal.aborted || box.replaceChildren(canvas),
      // One that can't be had is its paper and its name.
      () => {},
    );
    return () => gone.abort();
  }, [column, index]);
  return (
    <span
      ref={paper}
      className="clover-pdf-peek"
      style={{
        position: "relative",
        display: "block",
        width: `min(var(--clover-picture, 10rem), ${width / height} * var(--clover-space-3xl, 7rem))`,
        aspectRatio: `${width} / ${height}`,
        background: "#fff",
      }}
    />
  );
}
