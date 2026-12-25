import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { languageProps } from "../../i18n/direction";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { noTabStop } from "../../ui/noTabStop";
import { Tip } from "../../ui/Tip";
import { useUniqueId } from "../../ui/useUniqueId";
import { FloatToggles } from "./FloatToggles";
import { type Floats, type SplitFloat, floatsOf } from "./floats";
import { loadOwnFloating, ownFloating } from "./loadFloating";
import {
  handleGestures,
  type HandleActions,
  type Limits,
  type PaneSpec,
  type SplitLength,
  cssLength,
  floatOf,
  isStill,
  limitsOf,
  nextStop,
  ownLength,
  paneElements,
  NO_SIZES,
  readSizes,
  shutBeside,
  toPixels,
  toggleOf,
  watchToggles,
  writeSizes,
} from "./splitting";
import { preloadDrag } from "./useDragToClose";
import { type Drawer, useDrawer } from "./useDrawer";
import { useFloatsOf } from "./useFloats";
import { following } from "./useFollowFocus";
import { useIsomorphicLayoutEffect } from "./useSlide";

export { toPixels, type SplitFloat, type SplitLength };

interface SplitContextValue {
  /** Each sized pane's width in pixels, once the reader has moved its handle. */
  sizes: Record<string, number>;
  setSize: (key: string, px: number | undefined) => void;
  /** What each pane asked for, by key, for the handle to clamp against. */
  specs: React.MutableRefObject<Record<string, PaneSpec>>;
  element: React.MutableRefObject<HTMLElement | null>;
  /** Held still while the rules that float its panes come: its panes hold no minimum. */
  arranging: boolean;
  /**
   * What shuts a pane beside the others as its toggle shuts it, as its handle is dragged
   * on past its narrowest: `undefined` where no toggle would open it again.
   */
  shutter: (pane: HTMLElement) => (() => void) | undefined;
}

const SplitContext = createContext<SplitContextValue | null>(null);

/** Hands `node` to a forwarded ref of either kind. */
function assign<T>(ref: React.ForwardedRef<T>, node: T | null) {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

type Wash = Exclude<Drawer["scrim"], false>;

/**
 * A drawer a layout hands its Split (`useDrawer`, `usePanelPane`), as much as the Split
 * reads of it. Its wash may carry the layout's own marks (`data-for`). Its pane and
 * `setOpen` let a drag on the pane's handle shut it as its toggle does.
 */
export type SplitDrawer = Pick<Drawer, "over" | "shown" | "onKeyDown"> &
  Partial<Pick<Drawer, "pane" | "setOpen">> & {
    scrim: false | (Wash & Record<`data-${string}`, unknown>);
  };

type GivenDrawer = SplitDrawer | false | null | undefined;

/**
 * Every pane beside the others, as a Split handed a layout's own drawers has them: it
 * floats none of its own, so it needs no rules to say where they lie (`floating.ts`).
 */
function stand(floats: Floats) {
  if (floats.over?.size === 0 && !floats.shares.size) return;
  floats.over = new Map();
  floats.shares = new Map();
  floats.changed();
}

const idle = () => () => undefined;
const yes = () => true;
const no = () => false;

export type SplitProps = React.HTMLAttributes<HTMLElement> & {
  as?: React.ElementType;
  /**
   * Remember the sizes the reader drags to, in `localStorage` under this key, so the
   * same layout opens at them next time.
   */
  storageKey?: string;
  /**
   * A layout's own drawers (`usePanelPane`, `useDrawer`), each floating at the width the
   * layout measures for it, as a template's panel does: the Split washes the rest while
   * one lies over it, and puts each away on Escape. Given them, it floats no pane of its
   * own; the layout sets its panes' minimums as it floats them.
   */
  float?: GivenDrawer | readonly GivenDrawer[];
  /**
   * Slide a pane beside the others in and out as its toggle opens and shuts it, as a
   * drag on past its narrowest slides it out; `false` shows and hides it at once. Where
   * the page asks for less motion, it always does.
   */
  animatePanes?: boolean;
};

/**
 * Panes side by side, divided by handles the reader drags (or moves by keyboard) to share
 * the width between them. One pane beside each handle is given a `size`; the other takes
 * what is left. Dragged on past half its narrowest, a pane with a toggle shuts, as its
 * toggle shuts it; opened or shut by its toggle, it slides in or out the same way
 * (`animatePanes`). Not tied to any part: split the Body from the information panel, or
 * anything from anything.
 *
 * ```jsx
 * <Clover.Split>
 *   <Clover.SplitPane min="16rem"><Clover.Body /></Clover.SplitPane>
 *   <Clover.SplitHandle />
 *   <Clover.SplitPane size="24rem" min="14rem"><Clover.Panel /></Clover.SplitPane>
 * </Clover.Split>
 * ```
 *
 * Where its panes do not fit side by side, measured on the Split's own width (never the
 * window's), its side panes float over the others, each from its own edge (`SplitPane`'s
 * `float`; by default a pane with a `size`, or one that holds the `Panel`), as the
 * templates' panels do: shut to start, opened by a toggle among the Body's controls (on
 * the Split's edge where it holds no Body), sliding in, taking focus, and put away by
 * Escape, its close button, a press beside it or a drag back off its edge. The panes
 * left in the row share its width where they still do not fit. It never stacks its
 * panes, and leaves none without room or without a way to it (`floating.ts`). A template
 * floats its own drawers, at widths of its own (`float`).
 *
 * Without the stylesheet the panes still sit side by side (that much is inline); the
 * sizes, the bar and its grip, and a pane floating over the others, are the stylesheet's.
 */
export const Split = forwardRef<HTMLElement, SplitProps>(function Split(
  {
    as: Tag = "div",
    storageKey,
    float: given,
    animatePanes = true,
    className,
    style,
    children,
    onKeyDown,
    onPointerOver,
    onFocus,
    ...rest
  },
  ref,
) {
  const element = useRef<HTMLElement | null>(null);
  const specs = useRef<Record<string, PaneSpec>>({});
  const [sizes, setSizes] = useState(NO_SIZES);
  /*
   * A layout's own drawers: the Split floats none of its own. So too where the layout
   * says where its drawer is (`data-panel`), as the helpers' drawers did before they were
   * handed to the Split.
   */
  const layoutOwn =
    given !== undefined ||
    (rest as Record<string, unknown>)["data-panel"] !== undefined;
  const drawers = ([] as GivenDrawer[])
    .concat(given ?? [])
    .filter((drawer): drawer is SplitDrawer => Boolean(drawer));

  // Stored sizes arrive after the first render, so the server's markup and the first
  // client render agree. With none before and none stored, nothing changes (`NO_SIZES`): React 18
  // throws away what it has yet to take up of a server's page as a context round it changes.
  useEffect(() => setSizes(readSizes(storageKey)), [storageKey]);

  const setSize = useCallback(
    (key: string, px: number | undefined) =>
      setSizes((current) => {
        const next = { ...current };
        if (px === undefined) delete next[key];
        else next[key] = Math.round(px);
        writeSizes(storageKey, next);
        return next;
      }),
    [storageKey],
  );

  /*
   * Its floating (`floats.ts`), kept by its element, where its panes and the parts in
   * them find it: measured on its own width as it mounts, before paint, and from then on
   * as it resizes or its panes change (`attach`). The rules load the first time a Split
   * floats panes of its own (`ownFloating.ts`). Handed a layout's drawers, it floats none
   * and loads none: its panes stay beside one another, as the layout sets them.
   */
  const floats = useFloatsOf(() => element.current);
  const [failed, setFailed] = useState(false);
  const [, setCame] = useState(false);
  useIsomorphicLayoutEffect(() => {
    const node = element.current;
    if (!node || !floats) return;
    if (layoutOwn) return stand(floats);
    const rules = ownFloating();
    if (rules) return rules.attach(node, floats);
    let live = true;
    let detach: (() => void) | undefined;
    loadOwnFloating().then(
      (loaded) => {
        if (!live) return;
        detach = loaded.attach(node, floats);
        setCame(true);
      },
      // Not come: its panes stay beside one another, as on the server.
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      detach?.();
    };
  }, [floats, layoutOwn]);
  /*
   * Toggled open or shut beside the others, a pane slides in or out, as a drag on past its
   * narrowest slides it (`watchToggles`), while `animatePanes` says so.
   */
  const animates = useRef(animatePanes);
  animates.current = animatePanes;
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    return watchToggles(node, () => animates.current);
  }, []);
  /*
   * Drawn in the page, not hydrated from a server's markup (which is in sight already), it
   * holds still while its rules come, so its panes never show beside one another a moment
   * before they float, and arrives once they lie where they will (`Split.css`).
   */
  const fresh = useSyncExternalStore(idle, yes, no);
  const [drawnHere] = useState(fresh);
  const arranging =
    !layoutOwn && Boolean(floats) && !ownFloating() && drawnHere && !failed;
  const held = useRef(false);
  if (arranging) held.current = true;
  // A pane's size or minimum given anew changes the room they need: measured as it renders.
  useIsomorphicLayoutEffect(() => floats?.arrange?.());

  /*
   * The panes it floats now, each with its drawer, in their order. Each has its toggle,
   * so none is ever out of reach: the page's own (`PanelToggle`, its `controls` naming
   * the pane); else among the controls of the first Body in the row that can draw them
   * (`hosts`); else in a bar along the Split's own top, at the pane's side. While a pane
   * is open the rest is under its wash, every toggle with it, where focus goes back to.
   */
  const rules = ownFloating();
  const floaters = floats?.drawers() ?? [];
  const open = floaters.some(([, floater]) => floater.shown);
  const edges = floats && !floats.hosts.length ? floats.untoggled() : [];
  const edge = (side: "start" | "end") => {
    const here = edges.filter((floater) => floater.side === side);
    return here.length ? (
      <div className="clover-split-edge" data-side={side}>
        <FloatToggles floaters={here} />
      </div>
    ) : null;
  };
  const lying =
    open || drawers.some((each) => each.over && each.shown)
      ? "over"
      : floaters.length || drawers.some((each) => each.over)
        ? "shut"
        : undefined;

  // Reaching for a floating pane's toggle, the drag's code starts to load.
  const reach = (event: React.SyntheticEvent) => {
    const target = event.target as Element;
    if (
      floaters.some(([, floater]) =>
        target.closest?.(`[aria-controls~="${floater.id}"]`),
      )
    )
      preloadDrag();
  };

  /*
   * A pane its handle drags on past its narrowest shuts as its toggle shuts it: a
   * layout's own drawer closes, where its toggle is there to open it again (focus left on
   * what goes follows the toggle, as the drawer has it), and a pane a toggle of the
   * page's names is shut as a press on that toggle shuts it, focus left on what goes
   * following to the toggle. A pane with neither is left open: nothing would open it
   * again (WCAG 2.5.7: a press on a toggle shuts what a drag does).
   */
  const handed = useRef({ drawers, floats });
  handed.current = { drawers, floats };
  const shutter = useCallback((pane: HTMLElement) => {
    const { drawers, floats } = handed.current;
    const drawer = drawers.find((each) => each.pane?.current === pane);
    const close = drawer?.setOpen;
    if (close) return toggleOf(pane) ? () => close(false) : undefined;
    const press = floats?.shutter(pane);
    if (!floats || !press) return undefined;
    return () => {
      press();
      (floats.follow ??= following().to)(() => toggleOf(pane));
    };
  }, []);

  const value = useMemo(
    () => ({ sizes, setSize, specs, element, arranging, shutter }),
    [sizes, setSize, arranging, shutter],
  );

  return (
    <SplitContext.Provider value={value}>
      <Tag
        ref={(node: HTMLElement | null) => {
          element.current = node;
          assign(ref, node);
        }}
        className={["clover-split", className].filter(Boolean).join(" ")}
        /*
         * Whether a pane floats: `shut`, out of sight until its toggle opens it, or
         * `over`, lying over the rest or sliding there, which is held under it.
         */
        data-float={lying}
        // The panes left in the row do not fit: they share its width, and the bars go.
        data-tight={floats?.shares.size ? "" : undefined}
        // Its own toggles, in a bar along its top (`Split.css`).
        data-edges={edges.length ? "" : undefined}
        // Holding still while its rules come, and come since.
        data-arranging={arranging ? "" : undefined}
        data-arrived={held.current && !arranging ? "" : undefined}
        style={{ display: "flex", ...style }}
        {...rest}
        onKeyDown={(event: React.KeyboardEvent<HTMLElement>) => {
          // Escape anywhere puts what floats over the others away, a layout's first.
          for (const each of drawers) each.onKeyDown(event);
          const shown = floaters.find(([, floater]) => floater.open);
          if (shown && event.key === "Escape" && !event.defaultPrevented) {
            event.preventDefault();
            shown[1].close();
          }
          onKeyDown?.(event);
        }}
        onPointerOver={(event: React.PointerEvent<HTMLElement>) => {
          reach(event);
          onPointerOver?.(event);
        }}
        onFocus={(event: React.FocusEvent<HTMLElement>) => {
          reach(event);
          onFocus?.(event);
        }}
      >
        {/* Before the panes, as it is before them on the screen: focus reaches it first. */}
        {edge("start")}
        {children}
        {edge("end")}
        {/*
         * The wash beside what floats over the others: a press on it puts that away, and
         * takes no focus, so focus in the pane is still there to hand back (WCAG 2.4.3).
         */}
        {rules &&
          floaters.map(
            ([, floater]) =>
              floater.shown && (
                <rules.Wash key={floater.id} floater={floater} />
              ),
          )}
        {drawers.map(
          (each, index) =>
            each.scrim && (
              <div key={index} className="clover-split-scrim" {...each.scrim} />
            ),
        )}
      </Tag>
    </SplitContext.Provider>
  );
});

export type SplitPaneProps = React.HTMLAttributes<HTMLElement> & {
  as?: React.ElementType;
  /** Its width to start with. A pane without one takes the width that is left. */
  size?: SplitLength;
  /** The narrowest it may be, beside the others and under a handle. */
  min?: SplitLength;
  /** The widest a handle may make it. */
  max?: SplitLength;
  /**
   * The name its size is remembered under (with the Split's `storageKey`). Default: its
   * place among the Split's panes.
   */
  name?: string;
  /**
   * Whether it floats over the Split's other panes, from its own edge, shut until its
   * toggle opens it: `true` where the panes do not fit side by side; a width (`"48rem"`,
   * `768`) while the Split is narrower than that; `"always"` at every width; `false`
   * never, so it stays in the row. Default: `true` for a pane with a `size`, or one that
   * holds the `Panel`; `false` for any other, and for the pane that holds the `Body`.
   */
  float?: SplitFloat;
  /** What it is, for its toggle's name while it floats ("Pages"). Default: Clover's "More information". */
  label?: string;
};

/** One side of a `Split`. */
export const SplitPane = forwardRef<HTMLElement, SplitPaneProps>(
  function SplitPane(
    {
      as: Tag = "div",
      size,
      min,
      max,
      name,
      float,
      label,
      id,
      hidden,
      className,
      style,
      children,
      onFocus,
      ...rest
    },
    ref,
  ) {
    const split = useContext(SplitContext);
    const self = useRef<HTMLElement | null>(null);
    const [key, setKey] = useState(name ?? "");

    // Its key: the given name, or its place among the panes (known once it is placed).
    useEffect(() => {
      if (name) return setKey(name);
      const panes = paneElements(split?.element.current);
      setKey(String(panes.indexOf(self.current as HTMLElement)));
    }, [name, split]);

    if (split && key) split.specs.current[key] = { min, max, size };
    const dragged = split && key ? split.sizes[key] : undefined;

    /*
     * It tells its Split how it floats, and its size and limits (`floats.ts`), and reads
     * back where it lies: beside the others, or over them, from which edge.
     */
    const asked = floatOf(float);
    const inSplit = Boolean(split);
    useIsomorphicLayoutEffect(() => {
      const node = self.current;
      const parent = node?.parentElement;
      if (!inSplit || !node || !parent) return;
      return floatsOf(parent).ask(node, asked, { size, min, max });
    }, [inSplit, asked, size, min, max]);
    const floats = useFloatsOf(() =>
      inSplit ? self.current?.parentElement : null,
    );
    const mode = floats?.modeOf(self.current);
    const over = mode === "over";
    const side = (self.current && floats?.over?.get(self.current)) || "end";
    const share = self.current ? floats?.shares.get(self.current) : undefined;
    // A Panel of its own in it, whose close button puts the pane away.
    const held = Boolean(
      self.current && floats?.holds.get(self.current)?.closer,
    );
    /*
     * A pane the page hides stays hidden over the others too, with no toggle of the
     * Split's: only a toggle of the page's own for it (`PanelToggle`) opens it there.
     */
    const away =
      Boolean(hidden) && !(self.current && floats?.toggled.has(self.current));

    /*
     * Its drawer, the one every template's panel is (`useDrawer`): beside the others it
     * always shows; over them it starts shut, takes focus as it opens, and keeps the rest
     * of the Split out of reach until it is put away.
     */
    const ownId = useUniqueId().replace(/:/g, "");
    const paneId = id ?? `split-pane-${ownId}`;
    const drawer = useDrawer({
      id: paneId,
      beside: mode === undefined ? undefined : !over,
      defaultOpen: true,
      collapses: false,
      side,
      // Each only while it floats, once the rules that float it have come.
      focus: (pane) => ownFloating()?.into(pane),
      followFocus: (...to) =>
        floats && (floats.follow ??= following().to)(...to),
      cover: () =>
        (self.current && ownFloating()?.coveredBy(self.current)) || [],
    });
    const latest = useRef(drawer);
    latest.current = drawer;
    const [steady] = useState(() => ({
      setOpen: (next: boolean) => latest.current.setOpen(next),
      close: () => latest.current.close(),
      leave: (body: HTMLElement | null) => {
        if (self.current && ownFloating()?.isBare(self.current))
          latest.current.leave(body);
      },
    }));
    // What the Split draws for it, and a Body: its wash, and its toggle.
    useIsomorphicLayoutEffect(() => {
      const node = self.current;
      if (!floats || !node) return;
      floats.report(
        node,
        over && !away
          ? {
              id: paneId,
              side,
              label,
              open: drawer.open,
              shown: drawer.shown,
              opened: drawer.opened,
              panel: held,
              scrim: drawer.wash,
              ...steady,
            }
          : null,
      );
    });
    useEffect(() => {
      const node = self.current;
      return () => {
        if (node) floats?.report(node, null);
      };
    }, [floats]);

    /*
     * Over the others with no Panel in it, whose close button is its own, it has one of
     * its own (below). A Panel drawn in it only now (its resource had still to come)
     * brings its own, and the pane's goes: focus on it is handed to the Panel's, read as
     * the render begins, while the button is still there (`handOver`).
     */
    const rules = ownFloating();
    const barred = over && !held && !away && Boolean(rules);
    const wasBarred = useRef(barred);
    const handing = useRef(false);
    if (wasBarred.current && !barred && over)
      handing.current = Boolean(ownFloating()?.onOwnClose(self.current));
    useIsomorphicLayoutEffect(() => {
      wasBarred.current = barred;
      if (!handing.current) return;
      handing.current = false;
      if (self.current) ownFloating()?.handOver(self.current);
    }, [barred]);

    return (
      <Tag
        ref={(node: HTMLElement | null) => {
          self.current = node;
          drawer.pane.current = node;
          assign(ref, node);
        }}
        // Over the others it is named, for its toggle's `aria-controls`.
        id={id ?? (over ? paneId : undefined)}
        className={["clover-split-pane", className].filter(Boolean).join(" ")}
        data-split-key={key || undefined}
        data-sized={size !== undefined ? "" : undefined}
        style={
          {
            /*
             * Its minimum holds in the layout as well as while dragging: inline, so it
             * holds without the stylesheet, and 0 without one, so a pane can shrink past
             * its content. Beside a sized pane, it is the sized pane that gives way. Over
             * the others, or sharing a row too narrow for them, it has none to hold; nor
             * while its Split holds still for its rules, so the page never scrolls
             * sideways meanwhile.
             */
            minWidth:
              over || share || split?.arranging ? 0 : (cssLength(min) ?? 0),
            "--clover-split-size":
              dragged !== undefined ? `${dragged}px` : cssLength(size),
            "--clover-split-max": cssLength(max),
            // Its share of a row too narrow for its panes (`Split.css`).
            "--clover-split-share": share,
            // Over the others (a layout's own drawer too, which marks it), as wide as
            // its size, where that is a length of its own.
            "--clover-split-over":
              over || (rest as Record<string, unknown>)["data-float"] === "over"
                ? ownLength(size)
                : undefined,
            ...style,
          } as React.CSSProperties
        }
        // Over the others the Split shows and hides it; beside them, the page.
        hidden={over ? !drawer.shown : hidden}
        // What focus moves to under its close button's bar comes out from under it.
        onFocus={(event: React.FocusEvent<HTMLElement>) => {
          if (barred && self.current)
            ownFloating()?.keepClearOfBar(self.current, event.target);
          onFocus?.(event);
        }}
        // Over the others it scrolls (`Split.css`), with a close button in it at least.
        {...(over && noTabStop)}
        {...rest}
        {...(over && {
          "data-float": "over",
          "data-side": side,
          "data-open": drawer.opened,
        })}
      >
        {/*
         * Over the others with no Panel in it, whose close button is its own: a bar along
         * its top holding one, so there is always a control that puts it away.
         */}
        {barred && rules && (
          <div className="clover-split-close">
            <rules.PaneClose onClose={steady.close} />
          </div>
        )}
        {children}
      </Tag>
    );
  },
);

export type SplitHandleProps = React.HTMLAttributes<HTMLDivElement>;

/**
 * The bar between two panes, with a grip at its middle. Drag it: dragged on past half its
 * narrowest, a pane with a toggle (a template's, or a `PanelToggle` that names it) shuts,
 * as its toggle shuts it, and its toggle opens it again at the width it had. Or click or
 * tap it: each click steps the pane on to its next width, from its narrowest to its own
 * size to its widest and around again, so one pointer resizes it without a drag (WCAG
 * 2.5.7). A double click steps it once. Or focus it and use the arrow keys (Shift for
 * bigger steps, Home and End for the limits). It is a focusable `separator` carrying the
 * sized pane's share of the width, and names itself in a popover on hover and focus.
 */
export const SplitHandle = forwardRef<HTMLDivElement, SplitHandleProps>(
  function SplitHandle(
    {
      className,
      children,
      onPointerOver,
      onPointerDown,
      onClick,
      onKeyDown,
      ...rest
    },
    ref,
  ) {
    const split = useContext(SplitContext);
    const { t, langOf } = useCloverTranslation();
    const self = useRef<HTMLDivElement | null>(null);
    const [value, setValue] = useState<{
      now: number;
      min: number;
      max: number;
    }>();

    /** The sized pane's limits, in pixels, given the room the split has. */
    const limits = useCallback(() => {
      const handle = self.current;
      const container = split?.element.current;
      if (!handle || !container || !split) return null;
      return limitsOf(handle, container, split.specs.current);
    }, [split]);

    const resize = useCallback(
      (px: number) => {
        const found = limits();
        if (!found || !split) return;
        const clamped = Math.min(found.max, Math.max(found.min, px));
        split.setSize(found.key, clamped);
        setValue({ now: clamped, min: found.min, max: found.max });
      },
      [limits, split],
    );

    /*
     * The separator's value, for assistive technology. And whether it has anything to
     * move: with no sized pane beside it, or none that has room to give or take, it is
     * not shown (`data-still`). Each is set only as it changes, so it can be read often.
     */
    const [still, setStill] = useState(false);
    const update = useCallback(() => {
      const found = limits();
      setStill(isStill(found));
      if (!found) return;
      const { min, max } = found;
      const next = { now: found.sized.getBoundingClientRect().width, min, max };
      /*
       * Made here, never in the update: React may run that again in each render, over a
       * value it has put off (as a server's page is taken up), and one made there would be
       * new each time, so this, run after each render, would never be done.
       */
      setValue((was) =>
        was?.now === next.now && was.min === min && was.max === max
          ? was
          : next,
      );
    }, [limits]);
    const latest = useRef(update);
    latest.current = update;
    /*
     * Read after each render: the Split's sizes have changed (a drag, a key, a click), or
     * the page has given a pane beside it another size or other limits, so what the
     * handle can move has changed. And as the Split resizes, below.
     */
    useEffect(update);
    const container = split?.element;
    useEffect(() => {
      const node = container?.current;
      if (!node || typeof ResizeObserver === "undefined") return;
      /*
       * A frame after each resize, not as the observer reports: the value is state, and
       * Preact (the elements') renders it at once, which changes the layout mid-report,
       * and the browser tells the page's error handlers "ResizeObserver loop completed
       * with undelivered notifications".
       */
      let frame = 0;
      const observer = new ResizeObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => latest.current());
      });
      observer.observe(node);
      return () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
      };
    }, [container]);

    const percent = (px: number) =>
      Math.round((px / (split?.element.current?.clientWidth || 1)) * 100);

    /** A click's step: on to the next of the pane's narrowest, own and widest sizes. */
    const step = () => {
      const found = limits();
      if (!found || !split) return;
      const across = split.element.current?.clientWidth ?? 0;
      const own = toPixels(split.specs.current[found.key]?.size, across);
      const next = nextStop(found, own, split.sizes[found.key]);
      if (!next.own) return resize(next.to);
      // Its own size: the reader's is forgotten, so the pane takes its `size` again.
      split.setSize(found.key, undefined);
      setValue({ now: own!, min: found.min, max: found.max });
    };

    // The width its handle has given the pane, and given back as a drag shuts it.
    const given = (found: Limits) => split?.sizes[found.key];
    const give = (found: Limits, size: number | undefined) =>
      split?.setSize(found.key, size);

    // Dragged on past its narrowest, a pane its toggle can open again shuts as it does.
    const shuts = (found: Limits) => Boolean(split?.shutter(found.sized));
    const shut = (found: Limits) => {
      const press = split?.shutter(found.sized);
      press?.();
      return Boolean(press);
    };

    // Its presses, clicks and keys, as `<clover-split-handle>`'s are (`splitting.ts`).
    const actions = useRef<HandleActions>({
      limits,
      resize,
      step,
      given,
      give,
      shuts,
      shut,
    });
    actions.current = { limits, resize, step, given, give, shuts, shut };
    const [gestures] = useState(() =>
      handleGestures(
        () => self.current,
        () => actions.current,
      ),
    );
    useEffect(() => () => gestures.dispose(), [gestures]);
    const label = rest["aria-label"] ?? t("splitHandle");

    /*
     * Beside a pane that is shut, or lies over the others, the handle goes too (Mat,
     * 2026-12-04: "we should not see the split if it is closed/not moveable"): a bar that
     * sizes nothing is nothing to see, and no stop for the keyboard. It comes back with
     * the pane, never from a `hidden` of the page's own. The Split is its parent, read
     * from the handle: the Split's own ref is not set again yet as a child's effect runs.
     * A pane that comes or goes, or floats, by its Split's doing renders no handle: what
     * the handle can move is read again here, as `<clover-split-handle>` does.
     */
    const ownHidden = rest.hidden !== undefined;
    const hid = useRef(false);
    useIsomorphicLayoutEffect(() => {
      const handle = self.current;
      const row = handle?.parentElement;
      if (!handle || !row) return;
      const follow = () => {
        if (ownHidden) return;
        const shut = shutBeside(handle);
        if (shut && !handle.hidden) handle.hidden = hid.current = true;
        else if (!shut && hid.current) {
          hid.current = false;
          handle.hidden = false;
        }
      };
      follow();
      const watch = new MutationObserver(() => {
        follow();
        latest.current();
      });
      watch.observe(row, {
        attributes: true,
        subtree: true,
        attributeFilter: ["hidden", "data-sized", "data-float"],
      });
      return () => watch.disconnect();
    }, [ownHidden]);

    return (
      <div
        ref={(node) => {
          self.current = node;
          assign(ref, node);
        }}
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        {...languageProps(
          rest["aria-label"] === undefined ? langOf("splitHandle") : undefined,
        )}
        aria-valuenow={value ? percent(value.now) : undefined}
        aria-valuemin={value ? percent(value.min) : undefined}
        aria-valuemax={value ? percent(value.max) : undefined}
        tabIndex={0}
        className={["clover-split-handle", className].filter(Boolean).join(" ")}
        // Nothing to move: out of sight and out of reach, its place in the row kept.
        data-still={still ? "" : undefined}
        onPointerOver={(event) => {
          onPointerOver?.(event);
          gestures.reach();
        }}
        onPointerDown={(event) => {
          onPointerDown?.(event);
          gestures.down(event);
        }}
        onPointerMove={(event) => gestures.move(event)}
        onPointerUp={(event) => gestures.up(event)}
        onPointerCancel={(event) => gestures.up(event)}
        onClick={(event) => {
          onClick?.(event);
          gestures.click(event);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          gestures.key(event);
        }}
        {...rest}
      >
        {children}
        <Tip label={label} />
      </div>
    );
  },
);
