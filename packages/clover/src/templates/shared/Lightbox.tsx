import React, {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";

import * as Clover from "../../parts";
import type {
  CanvasControlsConfig,
  CloverCanvasOptions,
  PanelLayout,
  PanelSection,
  PanelSectionLabels,
} from "../../parts";
import { useGivenAnnotations } from "./givenAnnotations";

/*
 * What it shows under its title (the Body, the thumbnails, the information panel and its
 * panes), a chunk of its own (`LightboxView`): a Gallery's page draws only thumbnails
 * until the reader opens one.
 */
const load = () => import("./LightboxView");
const LightboxView = lazy(load);

/**
 * Starts loading the lightbox's view before it is first opened: as the reader's pointer or
 * focus first comes to the layout, so the Body is there, or nearly, by the time they open
 * a view.
 */
export const preloadLightbox = () => void load();

/** Before the page paints, where there is one: none on a server. */
const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface LightboxProps {
  open: boolean;
  onClose: () => void;
  /** The level of its title, a level under the layout's. Default 3. */
  headingLevel?: number;
  /**
   * How the reader moves on from the view shown: a short strip of thumbnails (Items'
   * `slider`), or `pager`, Previous, the position and Next. Default `slider`.
   */
  items?: "slider" | "pager";
  /**
   * The information panel beside the view, as every template's is (`PanelPane`): its
   * toggle among the Body's controls, or on the bar beside it. Default `true`.
   */
  panel?: boolean;
  /** Whether the panel starts open beside the view; over it, closed. Default `true`. */
  defaultPanelOpen?: boolean;
  /** The panel's sections as stacked boxes (`"accordion"`, the default) or tabs. */
  panelLayout?: PanelLayout;
  /**
   * The panel's sections, from Clover's own: with
   * `["contents", "search", "transcript", "annotations"]` it has those four, each still
   * only where the resource has data for it, and no panel at all where it has none of
   * them. Default: every section but the Map, as a Panel's.
   */
  panelSections?: readonly PanelSection[];
  /** The panel's Collection section for the one it is `partOf` (the Panel's `partOfCollection`). */
  partOfCollection?: boolean;
  /**
   * What a panel section's tab or heading says, in place of its word in Clover's interface language:
   * `{ annotations: "Chapters" }`, or a word by language tag to say it in several (the
   * Panel's `labels`).
   */
  panelLabels?: PanelSectionLabels;
  /** The downloads in the panel's About, where there is a `rendering`. Default `true`. */
  download?: boolean;
  /** The languages to read the resource in, beside the panel's About heading. Default `true`. */
  languages?: boolean;
  /** Clover's interface languages in the panel's language toggle. Default `true`. */
  interfaceLanguages?: boolean;
  /** Where the panel's width is remembered once dragged; `false` forgets it. */
  storageKey?: string | false;
  /** The Split's `animatePanes`: the panel slides in and out as its toggle opens and shuts it. */
  animatePanes?: boolean;
  /** The Body's `collapseControls`: when the view's controls collapse behind one button. */
  collapseControls?: "auto" | "always";
  /** Which of the Body's controls it shows: the Viewer's `controls` (`bodyControls`). */
  controls?: boolean | CanvasControlsConfig;
  /** The Body's Canvas `options`: its gestures, zoom limits and motion. */
  canvasOptions?: CloverCanvasOptions;
  /**
   * The Body's `placeholder`: a Canvas's `placeholderContainer` first (the default), or,
   * `false`, the Canvas itself at once.
   */
  placeholder?: boolean;
  /**
   * The current Canvas's label under the Body. Default `true`; `false` leaves it out, as
   * a single image with its caption beside it on the page needs no second one (Mat,
   * 2026-11-04: "remove canvas label"). The dialog is named by the Manifest's label all
   * the same, or the Canvas's where there is none.
   */
  caption?: boolean;
  /**
   * The panel's background, any CSS color (`"#fff"`, `"var(--clover-color-secondary)"`).
   * Default none (Mat, 2026-12-19: "transparency should be default"): the page shows
   * through the panel, and the rest of the layout is out of sight while it is open, so
   * nothing else shows through. Given a color, the panel paints it, and the layout stays
   * in sight around it, dimmed where `--clover-template-lightbox-inset` and `-backdrop`
   * give it room and a backdrop.
   */
  backgroundColor?: string;
  className?: string;
}

/**
 * The current Canvas in a modal layer over the layout, and only the layout (Mat,
 * 2026-10-30: "backdrop should not extend beyond the bounds of the template"): over it,
 * a step back to the level it opened from, the Manifest's label as its title (Mat,
 * 2026-11-01: "the Manifest label stay up here in the title and be more obvious as a
 * heading") and Close; then the Body, the view's label under it (Mat, 2026-11-01: "move
 * the Canvas/Scene/Timeline label below the item"), and a short strip of thumbnails (Mat,
 * 2026-11-01: "carousel by default") or the pager (with the position). A modal
 * `<dialog>`'s backdrop always covers the whole window, so this is a layer in the Root, a
 * `dialog` to assistive technology, named by its title: while it is open the rest of the
 * Root is inert but what speaks, focus is on the view in its strip (on Close with the
 * pager), Tab comes round inside it, and Escape, Close, Back or a press on the layer
 * outside the panel closes it, focus going back to the grid's cell of the view shown.
 * By default it fills the layout's bounds; `--clover-template-lightbox-inset`,
 * `-backdrop` and `-radius` give it room, a backdrop and corners (`Lightbox.css`). The
 * layout positions it and holds its stacking (`position: relative` and `isolation:
 * isolate`, as the Gallery does), so its layer never stacks over the page around it.
 *
 * Its panel paints no ground unless given one (`backgroundColor`; Mat, 2026-12-19:
 * "transparency should be default"), as a template paints none: the page shows through.
 * While it is open, it marks the layout (`data-lightbox`): `open`, the rest of the layout
 * out of sight (`Lightbox.css`), so nothing but the page is behind the view; `over`, with
 * a ground of its own, the layout in sight around it.
 *
 * Beside the view, the information panel, as every template's is (`PanelPane`; Mat,
 * 2026-11-01: "show the pane like we have for document/default"), its every interaction
 * theirs.
 *
 * Its view mounts only while open, so it is sized when drawn, and its code (the Body, the
 * panes and the panel's pane) loads the first time (`preloadLightbox` starts it sooner):
 * until then a busy box holds its place under the title and Close. The Panel's own code
 * loads as it opens, the chunk Document's is (`PanelPart`).
 */
export function Lightbox({
  open,
  onClose,
  headingLevel = 3,
  items = "slider",
  backgroundColor,
  className,
  ...view
}: LightboxProps) {
  const t = Clover.useT();
  const langOf = Clover.useLangOf();
  const layer = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLSpanElement>(null);
  const baseId = Clover.useUniqueId().replace(/:/g, "");
  const titleId = `${baseId}-title`;
  const viewTitleId = `${baseId}-view`;
  // Named by its title, the Manifest's label, else by its view's, so it always has a name.
  const manifestLabel = Clover.useLocalized(Clover.useManifest()?.label);
  const named = manifestLabel.text ? titleId : viewTitleId;
  // The grid's annotations, given as the content: the strip steps through them.
  const given = Boolean(useGivenAnnotations());
  const closing = useRef(onClose);
  closing.current = onClose;
  // A ground of its own, unless it is none: `transparent` is the default said aloud.
  const ground =
    backgroundColor?.trim() &&
    backgroundColor.trim().toLowerCase() !== "transparent"
      ? backgroundColor
      : undefined;
  const grounded = Boolean(ground);

  /*
   * The layout while it is open (`data-lightbox`): `open` with no ground of its own, the
   * rest of the layout then out of sight (`Lightbox.css`), `over` with one. On the layout
   * rather than each thing in it, which may be drawn again while it is open (the Status,
   * as a member chosen loads), and by script rather than `:has()`, which Chrome before
   * 105 and Firefox before 121 do not read. Before the page paints, so the layout never
   * shows through the panel for a frame: Preact's effects run after it. What opened it is
   * read first: Safari 15.4 lets go of focus on what goes out of sight as it paints.
   */
  const opener = useRef<HTMLElement | null>(null);
  useLayout(() => {
    const root = layer.current?.parentElement;
    if (!open || !root) return;
    opener.current ??= root.ownerDocument.activeElement as HTMLElement | null;
    root.setAttribute("data-lightbox", grounded ? "over" : "open");
    return () => root.removeAttribute("data-lightbox");
  }, [open, grounded]);

  useEffect(() => {
    const element = layer.current;
    const root = element?.parentElement;
    if (!open || !element || !root) return;
    /*
     * Modal within the layout: the rest of the Root is out of reach (WCAG 2.4.3), but
     * not what speaks: the Root's announcer, which tells of each move, and the Status,
     * which tells that a member chosen in the lightbox is loading (4.1.3).
     */
    const others = Array.from(root.children).filter(
      (child) =>
        child !== element &&
        !child.classList.contains("clover-announcer") &&
        !child.classList.contains("clover-status"),
    );
    // By its attribute, which a browser with no `inert` of its own keeps too.
    others.forEach((child) => child.setAttribute("inert", ""));
    // The whole panel in the window (it may open partly past its edge), then focus.
    panel.current?.scrollIntoView?.({ block: "nearest" });
    /*
     * On the view shown, in its strip, so the arrow keys go on through the views at once
     * (Mat, 2026-11-01); with the pager, or nothing to choose between, on Close.
     */
    const chosen = panel.current?.querySelector<HTMLElement>(
      '[role="listbox"] [role="option"][aria-selected="true"]',
    );
    (chosen ?? close.current)?.focus({ preventScroll: true });
    return () => {
      others.forEach((child) => child.removeAttribute("inert"));
      /*
       * Back to the view now shown, in the grid that opened it (the strip may have
       * stepped on from the one opened), else to what opened it, brought into sight: the
       * grid may have scrolled its box to keep the shown view's cell in view (2.4.3,
       * 2.4.11).
       */
      const from = opener.current;
      opener.current = null;
      const shown = from
        ?.closest('[role="listbox"]')
        ?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
      const back = shown ?? from;
      if (!back?.isConnected) return;
      back.focus({ preventScroll: true });
      back.scrollIntoView?.({ block: "nearest" });
    };
  }, [open]);

  /*
   * Tab comes round inside it, as a modal dialog keeps focus (`aria-modal`; 4.0.0's
   * `showModal()` did): the rest of the Root is inert, so Tab would go on into the page
   * around it, which a screen reader hides while the dialog is modal. A guard at either
   * end sees to it, a stop that only hands focus on: past the last stop to the first, and
   * back past the first to the last (WCAG 2.4.3). Not the key, which a frame keeps: one
   * that a renderer of the page's own shows may be the last thing here, and a Tab pressed
   * in it is never heard (2.1.1; N71). Focus that comes from the page around the layout,
   * which a pointer still reaches, comes in at the end it came to.
   */
  const passing = useRef(false);
  const guard = (atStart: boolean) => (
    <span
      ref={atStart ? undefined : end}
      tabIndex={0}
      aria-hidden="true"
      className="clover-template-lightbox-guard"
      onFocus={(event) => {
        const dialog = panel.current;
        if (passing.current || !dialog) return;
        const from = event.relatedTarget;
        const stops = stopsOf(dialog);
        (from && dialog.contains(from) === atStart
          ? stops.at(-1)
          : stops[0]
        )?.focus();
      }}
      onBlur={() => (passing.current = false)}
    />
  );

  return (
    <div
      ref={layer}
      className={["clover-template-lightbox", className]
        .filter(Boolean)
        .join(" ")}
      hidden={!open}
      // A press on the layer, outside the panel, closes it.
      onClick={(event) => {
        if (event.target === layer.current) onClose();
      }}
      /*
       * Escape closes it, unless what is inside took it first: a menu, a caption, the
       * information panel over the Body or its pane (each before the layer, as React
       * bubbles), so Escape puts those away first, as in every template.
       */
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
        /*
         * Back from its first stop, by way of the guard at its end: the browser goes back
         * from there itself, so into a frame it comes to the frame's last stop.
         */
        if (
          event.key === "Tab" &&
          event.shiftKey &&
          panel.current &&
          event.target === stopsOf(panel.current)[0]
        ) {
          passing.current = true;
          end.current?.focus();
        }
        if (event.key !== "Escape") return;
        event.preventDefault();
        closing.current();
      }}
    >
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={named}
          className="clover-template-lightbox-content"
          style={ground ? { backgroundColor: ground } : undefined}
          // In a short window it scrolls (`Lightbox.css`), its Close a stop in it.
          {...Clover.noTabStop}
        >
          {guard(true)}
          <header className="clover-template-lightbox-header">
            <Back onOut={onClose} />
            {/* Past h6 no heading; the dialog is named by it either way. */}
            <Clover.Label
              as={Clover.titled(headingLevel, titleId).as}
              id={titleId}
              className="clover-template-lightbox-title clover-template-title clover-title"
            />
            {/* Hidden: a name reads it at once; the view's label under the Body loads later. */}
            {named === viewTitleId && (
              <Clover.Label of="canvas" id={viewTitleId} hidden />
            )}
            <button
              ref={close}
              type="button"
              className="clover-template-lightbox-close"
              aria-label={t("commonClose")}
              lang={langOf("commonClose")}
              onClick={onClose}
            >
              <svg
                aria-hidden="true"
                focusable="false"
                width="16"
                height="16"
                viewBox="0 0 512 512"
              >
                <Clover.CloseGlyph />
              </svg>
              <Clover.Tip label={t("commonClose")} />
            </button>
          </header>
          <Suspense
            fallback={
              <div
                className="clover-template-lightbox-body clover-template-lightbox-pending"
                aria-busy="true"
              />
            }
          >
            <LightboxView
              id={baseId}
              annotations={given}
              items={items}
              headingLevel={headingLevel}
              {...view}
            />
          </Suspense>
          {guard(false)}
        </div>
      )}
    </div>
  );
}

/**
 * What Tab stops on: what takes focus, shown and live (not inert, nor disabled). A frame
 * is one, its own stops inside it, and the guards are none.
 */
const STOPS =
  'a[href], button, input, select, textarea, summary, iframe, [tabindex]:not([tabindex="-1"], [aria-hidden="true"])';

/**
 * The dialog's stops, in their order. A browser with no `checkVisibility` (Chromium before
 * 105, Firefox before 106, Safari before 17.4) goes by the style, or the last would be the
 * Close of an About box that waits out of sight after the view.
 */
const stopsOf = (dialog: HTMLElement) =>
  Array.from(dialog.querySelectorAll<HTMLElement>(STOPS)).filter(
    (stop) =>
      stop.tabIndex >= 0 &&
      !stop.matches(":disabled") &&
      !stop.closest("[inert]") &&
      (stop.checkVisibility?.({ visibilityProperty: true }) ??
        getComputedStyle(stop).visibility === "visible"),
  );

/**
 * A step back out to the level the lightbox opened from (Mat, 2026-11-01: "I do not like
 * the breadcrumb. but we want to retain ability to toggle back obviously to the level
 * above it"): the grid, a Collection's members or a Manifest's views. A round control at
 * the header's start, as Close is at its end, its caret pointing back (mirrored in a
 * language written right to left), named for where it goes, "Back to" the Collection's
 * label, the annotations' page's or the Manifest's; pressed, the lightbox closes, focus
 * going back to the cell.
 */
function Back({ onOut }: { onOut: () => void }) {
  const t = Clover.useT();
  const langOf = Clover.useLangOf();
  const collection = Clover.useCloverSelector((state) =>
    state.throughCollection ? state.collection : null,
  );
  // Opened on annotations given as the content, back to them, by their page's label.
  const set = useGivenAnnotations();
  const manifest = Clover.useManifest();
  const above = Clover.useLocalized(
    (set ? set.label : (collection?.label ?? manifest?.label)) as Parameters<
      typeof Clover.useLocalized
    >[0],
  );
  const key = above.text ? "templateBackTo" : "templateBack";
  const label = t(key, { label: above.text });
  return (
    <button
      type="button"
      className="clover-template-lightbox-back"
      aria-label={label}
      lang={langOf(key)}
      onClick={onOut}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        width="16"
        height="16"
        viewBox="0 0 512 512"
      >
        <Clover.CaretGlyph rotate={180} />
      </svg>
      <Clover.Tip label={label} lang={langOf(key)} />
    </button>
  );
}
