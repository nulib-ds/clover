import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type PlaygroundResource,
  type TemplateKey,
  resourceByKey,
  resources,
  templateOrder,
  templateSpecs,
} from "docs/components/Playground/playground-config";
import ResourceField, { OWN } from "docs/components/Playground/ResourceField";
import { publisherRule, publisherTemplate } from "docs/lib/link-template";
import { loadMapWorker, useMapWorker } from "docs/lib/map-worker";
import {
  normalizeHex,
  onPageThemeChoice,
  readStoredPageTheme,
  setPageTheme,
} from "docs/lib/page-theme";

import Link from "next/link";
import dynamic from "next/dynamic";
import styles from "docs/components/Playground/Playground.module.css";
import home from "docs/components/Home/Home.module.css";
import intro from "docs/components/Home/SectionIntro.module.css";
import { Swoosh } from "docs/components/Home/Swoosh";
import { partCount } from "docs/components/Home/counts";
import { useRouter } from "docs/lib/router";
import { EXAMPLE, example } from "docs/lib/example";
import { MOCK_SEARCH } from "docs/lib/mock-search";
import { chooseByArrow } from "../../../packages/clover/src/ui/radioKeys";

/**
 * The Viewer in a template, as a page would write it: `<Viewer template={Document} />`.
 * Loaded on the client, since the renderer needs a browser.
 */
const TemplateViewer = dynamic(
  () =>
    Promise.all([
      import("@nulib/clover"),
      import("@nulib/clover/templates"),
    ]).then(([clover, templates]) => {
      const Viewer = clover.default as React.ComponentType<any>;
      function TemplateViewer({
        template,
        ...props
      }: { template: "Default" | "Document" | "Gallery" } & Record<
        string,
        unknown
      >) {
        return <Viewer {...props} template={templates[template]} />;
      }
      return TemplateViewer;
    }),
  { ssr: false },
);

/** Calls `onOutside` on a press outside `ref`'s element, while `active`. */
function usePressOutside(
  ref: React.RefObject<HTMLElement | null>,
  active: boolean,
  onOutside: () => void,
) {
  useEffect(() => {
    if (!active) return;
    const press = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onOutside();
    };
    document.addEventListener("pointerdown", press);
    return () => document.removeEventListener("pointerdown", press);
  }, [ref, active, onOutside]);
}

/**
 * Marks the bar `data-stuck` while it is held under the navbar with the Viewer, and then
 * the parts, passing beneath it: from when the Viewer's top goes under the bar's foot
 * until the bar, let go where the stories begin (`[data-bar-until]`), has gone up under
 * the navbar. It is held that far as its box reaches there (`.reach`), from the
 * Viewer's foot to the story's top, read each frame with the rest, as the parts above
 * the story change height while they load and fold. Its stylesheet holds the bar only
 * where the screen has room for it; elsewhere the Viewer never reaches under it.
 *
 * Read from the two boxes once a frame while the page scrolls, and written to the bar
 * itself rather than to state, so holding and letting go never re-render the Viewer.
 *
 * While the bar can be held, the page's scroll padding reserves it as well as the navbar,
 * measured, so a control in the Viewer that takes focus, by Tab or from a script, is
 * brought into view below the bar rather than under it (WCAG 2.4.11). Its height is
 * measured again whenever it changes (a message under the field).
 */
function useStuck(
  bar: React.RefObject<HTMLElement | null>,
  viewer: React.RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const node = bar.current;
    const under = viewer.current;
    if (!node || !under) return;
    let frame = 0;
    // The line the bar is held at, the navbar's foot: 0 where the bar is not sticky.
    let line = 0;
    const hold = node.parentElement;
    /*
     * How far its box reaches: from the Viewer's foot to the first story's top. Read with
     * the rest each frame (the parts above the stories change height as they load and
     * fold, while the page's own height may be held), written only when it changes.
     */
    const until = document.querySelector("[data-bar-until]");
    const spacer = hold?.querySelector<HTMLElement>("[data-reach]");
    const stretch = () => {
      if (!hold || !spacer || !until) return;
      const reach = `${Math.round(
        Math.max(
          0,
          until.getBoundingClientRect().top -
            under.getBoundingClientRect().bottom,
        ),
      )}px`;
      if (spacer.style.height === reach) return;
      spacer.style.height = reach;
      hold.style.marginBottom = `-${reach}`;
    };
    const root = document.documentElement;
    const read = () => {
      frame = 0;
      stretch();
      const { top, bottom } = node.getBoundingClientRect();
      /*
       * Gone up past the line it is held at, sliding under the navbar and then past it:
       * the navbar takes its edge, over it and what follows (Mat, 2026-10-30).
       */
      const gone = line > 0 && top < line - 0.5;
      if (gone !== root.hasAttribute("data-bar-under"))
        root.toggleAttribute("data-bar-under", gone);
      const stuck =
        bottom > line + 1 && under.getBoundingClientRect().top < bottom;
      if (stuck === node.hasAttribute("data-stuck")) return;
      node.toggleAttribute("data-stuck", stuck);
      root.toggleAttribute("data-bar-stuck", stuck);
    };
    const measure = () => {
      line = parseFloat(getComputedStyle(node).top) || 0;
      root.style.scrollPaddingTop = line ? `${line + node.offsetHeight}px` : "";
      /*
       * Its height, for the example viewer held beside the parts, under it (`Parts`):
       * written only when it changes. The reach is written to the spacer and the box
       * themselves, never as a custom property on a box the Viewer is in, which all of it
       * would inherit.
       */
      const height = `${node.offsetHeight}px`;
      if (root.style.getPropertyValue("--bar-height") !== height)
        root.style.setProperty("--bar-height", height);
      read();
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    const resized = new ResizeObserver(measure);
    resized.observe(node);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      root.style.scrollPaddingTop = "";
      root.style.removeProperty("--bar-height");
      if (hold) hold.style.marginBottom = "";
      hold
        ?.querySelector<HTMLElement>("[data-reach]")
        ?.style.removeProperty("height");
      root.removeAttribute("data-bar-stuck");
      root.removeAttribute("data-bar-under");
    };
  }, [bar, viewer]);
}

/**
 * The homepage's hero: any template beside any resource, live.
 *
 * Two pickers, one either side of the Viewer, each changing it and leaving the other as
 * it was, so the same resource can be seen in each layout, and each layout with every
 * kind of resource. Over the Viewer, the resource: one field for the address of the
 * reader's own, with ours listed under it by thumbnail (`ResourceField`). Under it, the
 * template, by name, in a dropdown of native radios (arrow keys and one tab stop), beside
 * the way to a layout of one's own: the item above in another template, or built from
 * the parts below.
 *
 * The Viewer keeps one height for every template, scrolling within when a template is
 * taller, so switching never moves the page. Each template is shown with its own
 * defaults: the point is the range, not the knobs.
 */
export interface PlaygroundProps {
  /**
   * The resource in the Viewer, whenever it changes: its address (or content state) and
   * its key (`"own"` for the reader's own). The parts below the playground follow it.
   */
  onResourceChange?: (resource: string, key: string) => void;
}

/** For the page around the playground: open a resource in its Viewer. */
export interface PlaygroundHandle {
  /** One of its resources, by key. */
  pickResource: (key: string) => void;
  /** Any address or content state: one of its resources if it is one, else the reader's own. */
  openContent: (content: string) => void;
}

const Playground = forwardRef<PlaygroundHandle, PlaygroundProps>(
  function Playground({ onResourceChange }, ref) {
    const router = useRouter();

    const [active, setActive] = useState<TemplateKey>("default");
    /*
     * The resource the reader picked: a resource's key, or `OWN`. Until they pick one, each
     * template opens on its own (`templateSpecs`), Hokusai's prints for all three since
     * 2026-12-21 (Mat: "make thirty six views the first and default item example"; the
     * catalog for Default and Document and the masks for Gallery until then).
     */
    const [picked, setPicked] = useState<string | null>(null);
    const [own, setOwn] = useState("");
    /*
     * The page's accent, chosen in the homepage's "Why Clover" (`BrandPicker.tsx`), rides
     * in the share link, and a link that names one sets it. The link reads the chosen
     * accent, as stored, when it is written, and is rewritten when a choice is made, not
     * re-rendering the playground: a preview of a color, shown as "Why Clover" passes,
     * never reaches the link, and never redraws the Viewer.
     */

    const spec = templateSpecs[active];
    const current = picked ?? spec.defaultResource;
    const entry = current === OWN ? undefined : resourceByKey(current);

    /* Mocks are served by the docs, so their address is known only in the browser. */
    const [origin, setOrigin] = useState<string | null>(null);
    useEffect(() => setOrigin(location.origin), []);
    const addressOf = useCallback(
      (resource: PlaygroundResource) =>
        !resource.mock
          ? resource.resource
          : origin
            ? new URL(`${router.basePath}/mocks/${resource.resource}`, origin)
                .href
            : null,
      [origin, router.basePath],
    );
    const resource = current === OWN ? own : entry ? addressOf(entry) : null;
    const addressOfKey = (key: string) => {
      const found = resourceByKey(key);
      return found ? addressOf(found) : null;
    };

    /*
     * The search's query, `?q=` in the link (Mat, 2026-11-12: "helpful for sharing link
     * examples"), with the resource it was made on. Each search the Viewer reports
     * (`onSearchChange`) is held here and written to the link, never to state, so a search
     * never renders the Viewer again, let alone reloads it. The Viewer is given it as it
     * opens (`opening`): a link's, then the last search as a template switch opens it
     * again. Another resource starts with none.
     */
    const search = useRef<{ query: string; on: string | null }>({
      query: "",
      on: null,
    });
    const [opening, setOpening] = useState<string>();
    const moveTo = (shown: string | null) => {
      if (search.current.on !== shown)
        search.current = { query: "", on: shown };
    };

    /*
     * A link that names no template opens its publisher's, where it has one
     * (`publisherTemplate`): GlamScribe's Manifests in Document. Where the link does not
     * say what it opens, the Viewer waits while its type is read, so it opens once, in
     * that template. A choice made meanwhile wins (`chosen`).
     */
    const [deciding, setDeciding] = useState(false);
    const chosen = useRef(0);
    const choose = () => {
      chosen.current++;
      setDeciding(false);
    };

    /* A map's worker is set before its resource opens, and only for one that has places. */
    const mapReady = useMapWorker(Boolean(entry?.map));
    const ready = Boolean(resource) && (!entry?.map || mapReady) && !deciding;

    // The page hears of each resource once it can open, as the Viewer opens it.
    const heard = useRef(onResourceChange);
    heard.current = onResourceChange;
    useEffect(() => {
      if (ready && resource) heard.current?.(resource, current);
    }, [ready, resource, current]);

    /*
     * Read state out of the URL once the router and the origin are known, so a shared link
     * restores it. The resource travels as `iiif-content`, the parameter Clover has always
     * read for a resource handed to the docs; one of ours is matched back to its key. A
     * query (`q`) is searched for in what the link opens.
     */
    useEffect(() => {
      if (!router.isReady || !origin) return;
      const q = router.query;
      const named =
        typeof q.t === "string" && templateOrder.includes(q.t as TemplateKey)
          ? (q.t as TemplateKey)
          : undefined;
      const next = named ?? "default";
      setActive(next);
      const shared = q["iiif-content"];
      const content =
        typeof shared === "string" && shared.trim() ? shared.trim() : undefined;
      if (content && !named && publisherRule(content)) {
        const round = chosen.current;
        setDeciding(true);
        publisherTemplate(content)
          .then((template) => {
            if (template && chosen.current === round) setActive(template);
          })
          .finally(() => setDeciding(false));
      }
      if (content) {
        const match = resources.find((r) => addressOf(r) === content);
        if (match) {
          setPicked(match.key);
        } else {
          setOwn(content);
          setPicked(OWN);
          loadMapWorker();
        }
      }
      const asked = typeof q.q === "string" ? q.q.trim() : "";
      if (asked) {
        search.current = {
          query: asked,
          on: content ?? addressOfKey(templateSpecs[next].defaultResource),
        };
        setOpening(asked);
      }
      // A shared link's accent wins over the reader's stored one.
      if (typeof q.accent === "string") {
        setPageTheme({ accent: normalizeHex(q.accent) });
      }
      // Only once both are known; later changes are pushed by the handlers below.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router.isReady, origin]);

    /**
     * Mirror the shareable parts of the state into the URL, without a navigation. Only what
     * differs from a first visit is named: the template, unless it is Default, the
     * resource, once the reader has picked one, and the search on what is shown. A
     * resource whose publisher has a template of its own names Default too, as a link
     * without it opens theirs.
     */
    const syncUrl = useCallback(
      (t: TemplateKey, content: string | null, shown: string | null) => {
        const query: Record<string, string> = {};
        if (t !== "default" || (content && publisherRule(content))) query.t = t;
        if (content) query["iiif-content"] = content;
        if (search.current.on === shown && search.current.query)
          query.q = search.current.query;
        const { accent } = readStoredPageTheme();
        if (accent) query.accent = accent;
        router.replace({ query }, undefined, { shallow: true, scroll: false });
      },
      [router],
    );

    /*
     * Keep the link's accent in step with the reader's choice. Debounced, because a choice
     * can come quickly after another, and each would otherwise be a history entry.
     */
    const syncLatest = useRef(() => {});
    syncLatest.current = () =>
      syncUrl(active, picked ? resource : null, resource);

    /* A search in the Viewer, or one cleared: into the link, if it changed. */
    const shownRef = useRef(resource);
    shownRef.current = resource;
    const heardSearch = useCallback((query: string) => {
      const on = shownRef.current;
      if (search.current.on === on && search.current.query === query) return;
      search.current = { query, on };
      syncLatest.current();
    }, []);
    useEffect(() => {
      if (!router.isReady) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const off = onPageThemeChoice(() => {
        clearTimeout(timer);
        timer = setTimeout(() => syncLatest.current(), 300);
      });
      return () => {
        off();
        clearTimeout(timer);
      };
    }, [router.isReady]);

    /* A template opens the Viewer again: on the same resource, with its last search. */
    const selectTemplate = (key: TemplateKey) => {
      choose();
      const shown = picked
        ? resource
        : addressOfKey(templateSpecs[key].defaultResource);
      moveTo(shown);
      setOpening(search.current.query || undefined);
      setActive(key);
      syncUrl(key, picked ? resource : null, shown);
    };

    const selectResource = (key: string) => {
      choose();
      const found = resourceByKey(key);
      const shown = found ? addressOf(found) : null;
      if (shown !== resource) {
        moveTo(shown);
        setOpening(undefined);
      }
      setPicked(key);
      syncUrl(active, shown, shown);
    };

    /* The reader's own: an address or a content state, which may have places. */
    const openOwn = (content: string) => {
      choose();
      if (content !== resource) {
        moveTo(content);
        setOpening(undefined);
      }
      loadMapWorker();
      setOwn(content);
      setPicked(OWN);
      syncUrl(active, content, content);
    };

    /*
     * A resource opened below, by the parts' Collection (Mat, 2026-10-25: "clicking a
     * collection item … should adjust the Viewing select"): ours where it is ours, so the
     * field shows it as listed, else the reader's own, which joins the list.
     */
    const openContent = (content: string) => {
      const match = resources.find((r) => addressOf(r) === content);
      if (match) selectResource(match.key);
      else openOwn(content);
    };

    useImperativeHandle(ref, () => ({
      pickResource: selectResource,
      openContent,
    }));

    /*
     * The templates: a button naming the Viewer's, opening a list of the four. Arrow
     * keys move through them and the Viewer follows; a press on one, Enter or Escape
     * closes them, and so does a press outside or focus moving away.
     */
    const [layoutOpen, setLayoutOpen] = useState(false);
    const layoutRef = useRef<HTMLSpanElement>(null);
    const barRef = useRef<HTMLDivElement>(null);
    const viewerRef = useRef<HTMLDivElement>(null);
    const layoutTriggerRef = useRef<HTMLButtonElement>(null);
    const layoutMenuRef = useRef<HTMLSpanElement>(null);
    /* Whether the menu's last input was a press rather than a key. */
    const pressed = useRef(false);
    const closeLayout = useCallback((focusTrigger = true) => {
      setLayoutOpen(false);
      if (focusTrigger) layoutTriggerRef.current?.focus();
    }, []);
    const dismissLayout = useCallback(() => closeLayout(false), [closeLayout]);
    usePressOutside(layoutRef, layoutOpen, dismissLayout);
    useStuck(barRef, viewerRef);
    useEffect(() => {
      if (layoutOpen)
        layoutMenuRef.current
          ?.querySelector<HTMLInputElement>("input:checked")
          ?.focus();
    }, [layoutOpen]);

    /*
     * The Viewer, made again only when what it shows does: the link's changes (a search
     * written to it, an accent) render the playground, and pass it by.
     */
    const viewer = useMemo(
      () =>
        ready ? (
          <TemplateViewer
            key={`${active}-${resource}`}
            template={spec.name as "Default"}
            iiifContent={resource}
            headingLevel={3}
            // The catalog's search, answered here: the static site cannot read `?q=`.
            request={MOCK_SEARCH}
            searchQuery={opening}
            onSearchChange={heardSearch}
            /*
             * Gallery held to the frame, as its own `height` holds it (Mat, 2026-11-01:
             * "max-height this container"): its header stays and its grid scrolls under
             * it, rather than all of it scrolling in the frame.
             */
            {...(spec.name === "Gallery" ? { height: "100%" } : undefined)}
          />
        ) : null,
      [ready, active, resource, spec.name, opening, heardSearch],
    );

    return (
      <>
        <section
          aria-labelledby="playground-title"
          className={styles.section}
          id="playground"
        >
          {/*
           * Its heading, for the page's outline and for finding it by headings, hidden, as
           * the playground's Viewer needs no title over it (the parts' is too, `Parts.tsx`);
           * the Viewer's own title one below it.
           */}
          <h2 className={styles.visuallyHidden} id="playground-title">
            Try the templates
          </h2>
          {/*
           * The bar is held past the Viewer, through the parts, as far as the stories'
           * first (Mat, 2026-10-25), and leaves with it: this box reaches that far
           * (`.reach`, measured by `useStuck`), and gives the room back after it.
           */}
          <div className={styles.hold}>
            <div className={styles.bar} ref={barRef}>
              <ResourceField
                current={current}
                onOwn={openOwn}
                onPick={selectResource}
                own={own}
              />
            </div>

            {/* No font and no color here: Clover takes both from the page. */}
            <div
              className={styles.viewer}
              data-template={active}
              ref={viewerRef}
              {...example(EXAMPLE)}
            >
              {viewer}
            </div>
            <div aria-hidden="true" className={styles.reach} data-reach="" />
          </div>
        </section>

        {/*
         * Under the playground's Viewer, the two ways to use Clover, as the two halves of
         * one sentence (Mat, 2026-10-23: "it needs to be two. but they need to
         * communicate"), on one black card (Mat, 2026-10-25), a hairline between them, their
         * titles one sentence across them, "Use a template… …or build your own.", its last
         * words under the hero's stroke. First: a ready-made template, its menu, and Get
         * started. Then: the building blocks, counted, and the way to see them all.
         */}
        <div className={styles.choice}>
          <div className={styles.template}>
            {/* A section intro's title and note, and the room between them (`intro.text`). */}
            <div className={intro.text}>
              <h3 className={intro.title}>Use a template…</h3>
              <p className={intro.note}>Demo each in the Viewer above.</p>
            </div>
            {/*
             * The template's menu beside the way in, drawn as a dropdown is (Mat,
             * 2026-10-23: "next to get started … an obvious dropdown").
             */}
            <div className={styles.templateActions}>
              <span
                className={styles.layoutPicker}
                onBlur={(e) => {
                  if (layoutOpen && !e.currentTarget.contains(e.relatedTarget))
                    closeLayout(false);
                }}
                ref={layoutRef}
              >
                <button
                  aria-controls="pg-layouts"
                  aria-expanded={layoutOpen}
                  className={styles.layoutTrigger}
                  onClick={() =>
                    layoutOpen ? closeLayout() : setLayoutOpen(true)
                  }
                  ref={layoutTriggerRef}
                  type="button"
                >
                  {/* Every name in one place, the others hidden, so the button is as
                    wide as the longest and holds still as it changes. */}
                  <span className={styles.layoutNames}>
                    {templateOrder.map((key) => (
                      <span
                        aria-hidden={key === active ? undefined : true}
                        data-current={key === active || undefined}
                        key={key}
                      >
                        {templateSpecs[key].name}
                      </span>
                    ))}
                  </span>
                  {/* Named "Document template", its visible name first (WCAG 2.5.3). */}
                  <span className={styles.visuallyHidden}> template</span>
                  <svg
                    aria-hidden="true"
                    className={styles.chevron}
                    fill="none"
                    height="16"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="16"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {layoutOpen && (
                  <span
                    aria-label="Template"
                    className={styles.layoutMenu}
                    id="pg-layouts"
                    onKeyDown={(e) => {
                      if (e.key === "Escape" || e.key === "Enter") {
                        e.preventDefault();
                        e.stopPropagation();
                        closeLayout();
                      }
                    }}
                    onPointerDown={() => (pressed.current = true)}
                    ref={layoutMenuRef}
                    role="radiogroup"
                  >
                    {templateOrder.map((key) => (
                      <label
                        className={styles.layoutOption}
                        data-selected={key === active}
                        key={key}
                      >
                        <input
                          checked={key === active}
                          className={styles.choiceInput}
                          name="pg-layout"
                          onChange={() => selectTemplate(key)}
                          // A press chooses and closes; an arrow key only chooses.
                          onClick={() => pressed.current && closeLayout()}
                          onKeyDown={(event) => {
                            pressed.current = false;
                            chooseByArrow(event);
                          }}
                          type="radio"
                          value={key}
                        />
                        {templateSpecs[key].name}
                      </label>
                    ))}
                  </span>
                )}
              </span>
              <Link
                href="/docs"
                className="cta-solid"
                data-cta-section="templates"
              >
                Get started
                <span className="cta-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </div>
          </div>
          <div className={styles.build}>
            {/*
             * The parts' heading (`#parts`), which a chip's resource sends focus to
             * (`Parts.tsx`), in the section intros' type.
             */}
            <div className={intro.text}>
              <h2
                className={`${intro.title} ${styles.buildTitle}`}
                id="parts"
                tabIndex={-1}
              >
                …or build{" "}
                <Swoosh className={`${home.mark} ${home.markOnScroll}`}>
                  your own.
                </Swoosh>
              </h2>
              <p className={intro.note}>
                IIIF building blocks that snap together.
              </p>
            </div>
            <div className={styles.buildActions}>
              <Link
                href="/docs/body"
                className="cta-outline"
                data-cta-section="components"
              >
                {/* The parts counted here, not in the note (Mat, 2026-10-25). */}
                See all {partCount} components
                <span className="cta-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </div>
          </div>
        </div>
      </>
    );
  },
);

export default Playground;
