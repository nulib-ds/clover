import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import type { NumbersProps } from "./Numbers";
import type { NumbersJoined } from "./marks";
import { type PlacedAnnotation, bringClear } from "../Annotations";
import { languageProps } from "../../../i18n/direction";
import { useCloverTranslation } from "../../../i18n/useCloverTranslation";
import { useContainerName } from "../../../i18n/useContainerName";
import type { CanvasRenderer, Rect } from "../../../lib/renderer";
import { overlaysOf } from "../../../lib/renderer/overlays/OverlayLayer";
import { Caret } from "../../../ui/Caret";
import { pointerCame, pointerRests } from "../../../ui/radioPick";
import { useRovingFocus } from "../../../ui/useRovingFocus";
import { IdPrefixContext, useUniqueId } from "../../../ui/useUniqueId";

// Its entries are the Canvas's annotations menu's: loaded as one first opens.
const NumberMenu = lazy(() => import("./NumberMenu"));

/** What they are together: the Annotations list's name, in Clover's interface language. */
const NAME = "informationPanelTabsAnnotations";

interface JoinedNumbersProps extends Omit<NumbersProps, "id" | "onMarks"> {
  joined: readonly NumbersJoined[];
  /** Takes the number laid out unseen, which says how large one is (`useNumberMarks`). */
  measure: (element: HTMLElement | null) => void;
  /** What each is pinned with, by the annotation it stands by, which may move it. */
  pins: Map<string, HTMLElement>;
}

/**
 * Marks the hotspots of all of these; or, with one of them active in the list that is
 * open, says they are in it, so that one's popover does not say again what the list does;
 * or lets them go (`Annotations.css`, `Numbers.css`).
 */
type Mark = (
  entries: readonly PlacedAnnotation[],
  as: "all" | "listed" | null,
) => void;

/**
 * The numbers that would overlap on the picture (`joinNumbers`), each lot of them one
 * control that works as a select does (Mat, 2026-12-21: "numbers should not overlap
 * eachother. if they do, they should compound to a select like interface").
 *
 * - It stands where a number would, by one of its annotations, and shows which they are,
 *   "4–11", before a caret. While one of them is pointed at, focused or picked it shows
 *   that one's number, as a select shows its value. Its name has both (WCAG 2.5.3).
 * - Pointed at, focused or open, it marks the hotspots of all of them.
 * - Pressed, it lists them as the Canvas's annotations menu does (`NumberMenu`): the
 *   arrows point at one after another, and a pick is a press on its hotspot, which takes
 *   the focus, as the numbers may part as the view goes to it.
 * - They are one stop for the keyboard, after the hotspots: a toolbar, as the points on a
 *   seek bar are (`media/SeekMarks.tsx`), the arrows from one to the next, each brought
 *   clear of the Canvas's controls (2.1.1, 2.4.11). One that parts with the focus on it
 *   hands that to the viewport, which holds them all (2.4.3).
 *
 * Its list lies over the picture rather than in it, so it does not turn with the view, and
 * closes as the view moves from under it.
 */
export function JoinedNumbers({
  joined,
  measure,
  numbers,
  renderer,
  placed,
  active,
  selected,
  hotspots,
  positions,
  pins,
  onActivate,
  onSelect,
  canvases,
  language,
  request,
}: JoinedNumbersProps) {
  const { t, langOf } = useCloverTranslation();
  const word = t(NAME);
  const lang = langOf(NAME);
  const name = useContainerName(word, lang);
  const id = useUniqueId();
  const idOf = ({ members }: NumbersJoined) =>
    `${id}-${numbers.get(members[0].id)}`;

  // The one open, by its button's id, and where in the figure that is.
  const [open, setOpen] = useState<
    ({ id: string; figure: HTMLElement } & Rect) | null
  >(null);
  const opened = open && joined.find((one) => idOf(one) === open.id);
  const button = open?.id;
  const close = useCallback(
    (restoreFocus: boolean) => {
      if (restoreFocus && button)
        document.getElementById(button)?.focus({ preventScroll: true });
      setOpen(null);
      // And what it pointed at let go, as the annotations menu does: gone with the focus in
      // it, its entry never says so.
      onActivate(null);
    },
    [button, onActivate],
  );
  // Parted while it is open, they take it with them: joined again, they open as pressed.
  const gone = open !== null && !opened;
  useEffect(() => {
    if (gone) close(false);
  }, [close, gone]);
  const toggle = (one: NumbersJoined, element: HTMLElement) => {
    if (one === opened) return close(true);
    const figure = element.closest<HTMLElement>(".clover-canvas");
    if (!figure) return;
    const { x, y, width, height } = element.getBoundingClientRect();
    const body = figure.getBoundingClientRect();
    setOpen({
      id: idOf(one),
      figure,
      x: x - body.x,
      y: y - body.y,
      width,
      height,
    });
  };
  /*
   * One chosen from the list, picked as a press on its hotspot would, and its hotspot given
   * focus, as the numbers it was chosen from may part, and go.
   */
  const pick = (entry: PlacedAnnotation) => {
    onSelect(entry);
    const hotspot = hotspots.get(entry.id);
    (hotspot?.querySelector("input") ?? hotspot)?.focus({
      preventScroll: true,
    });
  };
  const mark = useCallback<Mark>(
    (entries, as) => {
      for (const { id } of entries) {
        const hotspot = hotspots.get(id);
        if (as) hotspot?.setAttribute("data-marked", as);
        else hotspot?.removeAttribute("data-marked");
      }
    },
    [hotspots],
  );
  // The hotspots stack from 0 up, and the active one at this.
  const count = placed.length;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!button) return;
    return renderer.on("viewport", () =>
      close(Boolean(list.current?.contains(document.activeElement))),
    );
  }, [button, close, renderer]);

  const memberOf = ({ members }: NumbersJoined, held: string | null) =>
    members.find((entry) => entry.id === held);
  const { itemProps } = useRovingFocus(
    joined.length,
    joined.findIndex((one) => memberOf(one, selected)),
    {
      onActivate: (index, event) =>
        toggle(joined[index], event.currentTarget as HTMLElement),
    },
  );

  return (
    <div
      className="clover-canvas-annotation-joined"
      {...(joined.length ? { role: "toolbar", ...name.props } : {})}
    >
      {joined.length > 0 && name.node}
      <span
        ref={measure}
        className="clover-canvas-annotation-measure"
        aria-hidden="true"
      >
        0000000000
      </span>
      {joined.map((one, index) => {
        const held = memberOf(one, active);
        return (
          <JoinedNumber
            key={one.members[0].id}
            id={idOf(one)}
            one={one}
            shown={held && numbers.get(held.id)}
            word={word}
            lang={lang}
            renderer={renderer}
            // Beneath the active one, as its own number would be; but over one it lies on,
            // where it is to be found, and over the hotspots that one leaves over itself.
            depth={active && one.on.has(active) ? count * 2 + 1 : count - 1}
            open={one === opened}
            pins={pins}
            // Where one that follows a recording is now, as it is first pinned.
            world={positions.get(one.by.id) ?? one.by.world}
            item={itemProps(index)}
            onPress={(element) => toggle(one, element)}
            onMark={mark}
          />
        );
      })}
      {opened &&
        createPortal(
          <JoinedList
            list={list}
            at={open}
            // Away from what it stands by, at that one's left as elsewhere.
            end={opened.place.at === "left"}
            renderer={renderer}
            onLeave={() => close(true)}
          >
            {/* In a portal of its own: ids of its own, too (`useUniqueId`). */}
            <IdPrefixContext.Provider value={`${open.id}-`}>
              <Suspense fallback={null}>
                <NumberMenu
                  id={`${open.id}-list`}
                  triggerId={open.id}
                  name={`${opened.figures} ${word}`}
                  lang={lang}
                  members={opened.members}
                  numbers={numbers}
                  selected={selected}
                  canvases={canvases}
                  language={language}
                  request={request}
                  onActivate={onActivate}
                  onPick={pick}
                  onClose={close}
                />
              </Suspense>
            </IdPrefixContext.Provider>
          </JoinedList>,
          open.figure,
        )}
    </div>
  );
}

/**
 * An element gone while the focus is in it hands that to the viewport (WCAG 2.4.3): once it
 * is, as React's strict mode undoes an effect, and does it again, with the element there.
 */
function useHandOver(
  element: React.RefObject<HTMLElement | null>,
  renderer: CanvasRenderer,
) {
  useLayoutEffect(() => {
    const going = element.current;
    const { host } = renderer;
    return () => {
      if (!going?.contains(document.activeElement)) return;
      queueMicrotask(() => {
        if (!going.isConnected) host.focus({ preventScroll: true });
      });
    };
  }, [element, renderer]);
}

/** One of them: a button that opens its list, pinned by the annotation it stands by. */
function JoinedNumber({
  id,
  one,
  shown,
  word,
  lang,
  renderer,
  depth,
  open,
  pins,
  world,
  item,
  onPress,
  onMark,
}: {
  id: string;
  one: NumbersJoined;
  /** The number of the one of them that is active. */
  shown?: number;
  word: string;
  lang?: string;
  depth: number;
  open: boolean;
  world: Rect;
  /** Its place in the toolbar (`useRovingFocus`). */
  item: ReturnType<ReturnType<typeof useRovingFocus>["itemProps"]>;
  onPress: (element: HTMLElement) => void;
  onMark: Mark;
} & Pick<JoinedNumbersProps, "renderer" | "pins">) {
  const { by, place, members, figures, label, width } = one;
  const pinned = useRef<HTMLSpanElement>(null);
  const now = useRef(world);
  now.current = world;
  useLayoutEffect(() => {
    const element = pinned.current!;
    const overlays = overlaysOf(renderer);
    const world = now.current;
    const unpin = overlays.add(element, world);
    // Its button takes the pointer, never the box it is pinned with.
    element.style.pointerEvents = "none";
    // In its place in the view as it is, rather than from the next frame drawn.
    overlays.move(element, world);
    pins.set(by.id, element);
    return () => {
      unpin();
      if (pins.get(by.id) === element) pins.delete(by.id);
    };
  }, [by, pins, renderer]);

  const button = useRef<HTMLButtonElement | null>(null);
  useHandOver(button, renderer);

  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  // One of them active, that one alone is marked, as any hotspot is.
  const marked =
    shown === undefined
      ? pointed || focused || open
        ? "all"
        : null
      : open
        ? "listed"
        : null;
  useLayoutEffect(() => {
    if (!marked) return;
    onMark(members, marked);
    return () => onMark(members, null);
  }, [marked, members, onMark]);

  return (
    <span
      ref={pinned}
      className="clover-canvas-annotation-joined-place"
      data-number-at={place.at}
      data-shape={by.shape?.kind}
      style={
        {
          zIndex: depth,
          "--clover-number-from": place.from,
          "--clover-number-side": place.side,
        } as React.CSSProperties
      }
    >
      <button
        type="button"
        id={id}
        className="clover-canvas-annotation-number clover-canvas-annotation-joined-number"
        aria-label={`${shown === undefined ? "" : `${shown}, `}${figures} ${word}`}
        {...languageProps(lang)}
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        data-active={shown === undefined ? undefined : ""}
        // As wide as it was found room for, whatever it shows.
        style={{ minWidth: width }}
        tabIndex={item.tabIndex}
        ref={(element) => {
          button.current = element;
          item.ref(element);
        }}
        onPointerEnter={(event) => {
          if (pointerCame(event)) setPointed(true);
        }}
        onPointerLeave={() => setPointed(false)}
        onFocus={() => {
          item.onFocus();
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        // The focus stays in its list, which its own press closes: taken by the press, it
        // would close that, and the click open it again.
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          // Not the picture's, where a click lets go of the pick.
          event.stopPropagation();
          onPress(event.currentTarget);
        }}
        onKeyDown={item.onKeyDown}
        onKeyUp={(event) => {
          // Space pressed it as it went down (`useRovingFocus`): no click as it comes up.
          if (event.key === " ") event.preventDefault();
          // One a key reached is brought clear of the Canvas's controls.
          if (/^(Tab|Arrow|Home|End)/.test(event.key))
            bringClear(renderer, event.currentTarget);
        }}
      >
        <span>{shown ?? label}</span>
        <Caret rotate={open ? 270 : 90} size={12} />
      </button>
    </span>
  );
}

/**
 * Where one's list lies: by its button, within what the Canvas's controls leave of the Body
 * (`Numbers.css`). Tab goes on from the button, in whose place the list is.
 */
function JoinedList({
  list,
  at: { x, y, width, height },
  end,
  renderer,
  onLeave,
  children,
}: {
  list: React.RefObject<HTMLDivElement | null>;
  at: Rect;
  /** Lined up with the button's right edge, not its left. */
  end: boolean;
  renderer: CanvasRenderer;
  /** Closes it, the focus back on the button. */
  onLeave: () => void;
  children: React.ReactNode;
}) {
  useHandOver(list, renderer);
  return (
    <div className="clover-canvas-annotation-joined-room">
      <div
        ref={list as React.RefObject<HTMLDivElement>}
        className="clover-canvas-annotation-joined-list"
        data-end={end || undefined}
        style={
          {
            "--clover-joined-x": `${x}px`,
            "--clover-joined-y": `${y}px`,
            "--clover-joined-height": `${height}px`,
            width,
          } as React.CSSProperties
        }
        // A press here is its own, as one on a hotspot is: among Document's pages, one into
        // the page opens it. One that picks closes it: a hotspot it lay over is not pointed
        // at for that, which would take the popover from the one picked. A key's click
        // counts none.
        onClick={(event) => {
          event.stopPropagation();
          if (event.detail) pointerRests(event);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          onLeave();
          // Gone at once: Tab's own move, from the button, may come before it is.
          event.currentTarget.style.display = "none";
        }}
      >
        {children}
      </div>
    </div>
  );
}
