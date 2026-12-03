import React, {
  forwardRef,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  type ContentsNode,
  type ContentsPart,
  currentContents,
  tableOfContents,
} from "../../core/contents";
import { regionEntryId } from "../../core/annotation-sets";
import { imageSource } from "../../core/thumbnail";
import { localize } from "../../core/value";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { join } from "../../lib/classnames";
import { playFrom } from "../../lib/time";
import { Chevron } from "../../ui/Chevron";
import { EntryThumbnail } from "../../ui/EntryThumbnail";
import { ChapterEntry } from "../../ui/ChapterEntry";
import { pointedAt, radioPick } from "../../ui/radioPick";
import { Steps } from "../../ui/Steps";
import { Tip } from "../../ui/Tip";
import { CueTime } from "../../ui/Cue";
import { useClover, useCloverSelector } from "../../react/context";
import { useContainerName } from "../../i18n/useContainerName";
import { useUniqueId } from "../../ui/useUniqueId";
import { visuallyHidden } from "../../ui/visuallyHidden";
import { languageProps } from "../../i18n/direction";

export interface ContentsProps extends React.HTMLAttributes<HTMLElement> {
  as?: React.ElementType;
}

/**
 * The Manifest's table of contents, from its Ranges: chapters of a book, acts of an opera,
 * nested as they nest. The entry the reader is in is marked, following playback through a
 * time-based Canvas. Each entry is a radio, as the chapters menu over a recording lists
 * them and the Annotations list its annotations (Mat, 2026-12-02: "chapters would function
 * the same way, except chapters can be nested, so they would need to respect this";
 * `ui/radioPick`): one group, so one tab stop, the entry the reader is in checked; the
 * arrow keys go from one entry to the next in sight, nested or not, each gone to as it is
 * reached, and a press, Space or Enter picks one, which plays one on a recording's time.
 * Its radio is out of sight, its focus drawn around the entry. The entries under one are a
 * group named for it, so their place under it is said as the keys move into them, and
 * those of a closed entry are passed over. An entry with entries under it opens and closes
 * them by a button at
 * the end of its row (a disclosure, `aria-expanded`), named for it ("Sections in Act 1").
 * They start closed, but for those holding the current entry: open from the root down
 * to it, and set in the text's weight, so the trail to it shows (Mat, 2026-10-28). The
 * reader's own choices hold, until the current entry comes into a branch it was not in,
 * which opens. An article in parts (its columns, on pages out of order) has, while it is
 * the current entry, a step through them in its row ("2 / 4", `ui/Steps`); its
 * regions are drawn on the Canvas as annotations are (`range-regions.ts`). The current
 * entry of a book shows its Range's `thumbnail` under its words, large, and the others
 * none (`ui/EntryThumbnail`); a recording's chapters each show theirs (Cookbook 0229) at
 * their start, as the chapters menu and the seek bar's popover do (`ui/ChapterEntry`). Choosing an entry goes
 * to its Canvas, and to its region or its moment.
 * Hovering or focusing one marks its chapter on the Canvas's seek bar, and the chapter
 * under the pointer there marks its entry here: one highlight, through the Root
 * (`clover.chapter`), as the annotations share theirs.
 */
export const Contents = forwardRef<HTMLElement, ContentsProps>(
  function Contents({ as: Tag = "nav", className, ...rest }, ref) {
    const { t, langOf } = useCloverTranslation();
    const { clover, language } = useClover("Contents");
    const name = useContainerName(
      t("informationPanelTabsContents"),
      langOf("informationPanelTabsContents"),
      rest["aria-label"] !== undefined || rest["aria-labelledby"] !== undefined,
    );
    const nodes = useCloverSelector((state) => tableOfContents(state.manifest));
    /*
     * A recording's chapters with captured thumbnails (Cookbook 0229, #441): every one on
     * its time listed with its own at its start, its title over its time, as the chapters
     * menu and the seek bar's popover list it (`ChapterEntry`); one without keeps the
     * slot, so their words line up. A book's Ranges keep the current one's picture under
     * its words.
     */
    const pictured = useMemo(() => chaptersPictured(nodes), [nodes]);
    const canvasId = useCloverSelector((state) => state.canvasId);
    const selected = useCloverSelector((state) => state.annotationId);
    const element = useSyncExternalStore(
      clover.media.subscribe,
      clover.media.get,
      clover.media.get,
    );
    // The entry the reader chose, current while it covers what is shown (one sequence of
    // two that cover every page, Cookbook 0027).
    const [chosen, setChosen] = useState<string | null>(null);
    const current = useCurrent(nodes, canvasId, element, chosen);
    const highlighted = useSyncExternalStore(
      clover.chapter.subscribe,
      clover.chapter.get,
      clover.chapter.get,
    );
    const id = useUniqueId();
    // The entries holding the current one, from the root down: open, and marked.
    const trail = useMemo(() => trailTo(nodes, current), [nodes, current]);
    // What the reader opened or closed, by entry; the trail opens again as it moves.
    const [toggled, setToggled] = useState<Map<string, boolean>>(
      () => new Map(),
    );
    // Only the branches it has just come into: a scene to the next in one act keeps the
    // reader's choice for that act.
    const lastTrail = useRef<Set<string>>(new Set());
    useEffect(() => {
      const entered = [...trail].filter(
        (entry) => !lastTrail.current.has(entry),
      );
      lastTrail.current = trail;
      setToggled((before) => {
        if (!entered.some((entry) => before.has(entry))) return before;
        const after = new Map(before);
        entered.forEach((entry) => after.delete(entry));
        return after;
      });
    }, [trail]);
    // The part of an article the reader stepped to, where two share a page.
    const [stepAt, setStepAt] = useState<{ node: string; index: number }>();
    if (!nodes.length) return null;
    const isOpen = (node: ContentsNode) =>
      toggled.get(node.id) ?? trail.has(node.id);

    /*
     * A part: its region's annotation selected, which frames it and marks it on the Canvas
     * as a search's hit is; a whole page, gone to.
     */
    const goToPart = (node: ContentsNode, index: number) => {
      const part = node.parts?.[index];
      if (!part) return;
      setStepAt({ node: node.id, index });
      setChosen(node.id);
      const id = regionEntryId(node.id, index);
      // Its region selected once the Root has read the regions; until then, gone to.
      if (
        part.region &&
        clover.store.get().regions?.entries.some((entry) => entry.id === id)
      )
        clover.selectAnnotation(id);
      else
        clover.goTo(part.canvasId, part.region ? { region: part.region } : {});
    };

    /*
     * An entry picked. An arrow key's move to one (`play` false) only goes there: a
     * recording keeps playing or stays paused as it was, and one arrived at does not start
     * (WCAG 3.2.2).
     */
    const choose = (node: ContentsNode, play = true) => {
      if (!node.canvasId) return;
      setChosen(node.id);
      if (node.parts) {
        goToPart(node, 0);
        return;
      }
      // On the Canvas playing, once its recording can be sought: play from there
      // (`playFrom`). Elsewhere, or while it loads: go, arriving at the moment, and playing
      // from it, as a press on a time does, or at the region. Of several asked for while
      // it loads (the arrow keys, through the entries), the last holds.
      if (node.canvasId === canvasId && node.time && element?.readyState) {
        if (play) playFrom(element, node.time.start);
        else element.currentTime = node.time.start;
        return;
      }
      clover.goTo(node.canvasId, {
        ...(node.time
          ? { time: node.time.start, ...(play ? { autoplay: true } : {}) }
          : {}),
        ...(node.region ? { region: node.region } : {}),
      });
      // Picked while its recording loads: asked to play now too, within the press, as a
      // browser may refuse a play that comes later, by itself (Safari).
      if (play && node.time && node.canvasId === canvasId && element)
        playFrom(element, node.time.start);
    };

    /*
     * Through an article's parts in the order its Range reads them (Cookbook 0025): where
     * the reader is among them, the region selected (stepped to, or picked on the
     * Canvas), else the part stepped to, else the first on the Canvas in view.
     */
    const partSteps = (node: ContentsNode, parts: ContentsPart[]) => {
      const picked = parts.findIndex(
        (part, index) =>
          Boolean(part.region) && regionEntryId(node.id, index) === selected,
      );
      const stepped =
        stepAt?.node === node.id && parts[stepAt.index]?.canvasId === canvasId
          ? stepAt.index
          : -1;
      const position =
        picked >= 0
          ? picked
          : stepped >= 0
            ? stepped
            : parts.findIndex((part) => part.canvasId === canvasId);
      return {
        position,
        total: parts.length,
        step: (by: -1 | 1) => goToPart(node, position + by),
      };
    };

    /*
     * A list of entries; `closed`, in an entry that is closed, or under one: out of sight,
     * its radios taken from the group, so no arrow key lands on one.
     */
    const render = (list: ContentsNode[], path = id, closed = false) => (
      <ol className="clover-contents-list">
        {list.map((node, index) => {
          const label = localize(node.label, language);
          const key = `${path}-${index}`;
          const nested = node.children.length > 0;
          const open = nested && isOpen(node);
          const chapter = pictured && Boolean(node.time);
          const picture =
            node.id === current && !node.time
              ? imageSource(node.thumbnail as Record<string, any> | undefined)
              : null;
          return (
            <li key={node.id} className="clover-contents-item">
              <div
                className="clover-contents-row"
                data-current={node.id === current ? "true" : undefined}
              >
                <label
                  id={`${key}-entry`}
                  className="clover-contents-entry"
                  data-selected={node.id === current ? "true" : undefined}
                  data-trail={trail.has(node.id) ? "true" : undefined}
                  data-highlighted={
                    node.id === highlighted ? "true" : undefined
                  }
                  data-disabled={node.canvasId ? undefined : ""}
                  // Pointed at, or its radio in focus: the Root's, so the seek bar marks
                  // its chapter. On the row, which hears focus come and go.
                  {...pointedAt(node.id === highlighted, (on) =>
                    clover.chapter.emit(on ? node.id : null),
                  )}
                  // A Range on a recording's time leads with it, as a cue does (`CueTime`);
                  // the current one's picture goes under them.
                  data-timed={node.time && !chapter ? "true" : undefined}
                  data-pictured={picture ? "true" : undefined}
                  data-chapter={chapter ? "true" : undefined}
                  {...languageProps(
                    label.text && !node.time && !picture
                      ? label.lang
                      : undefined,
                  )}
                >
                  <input
                    type="radio"
                    name={id}
                    // An empty Range leads nowhere.
                    disabled={!node.canvasId || closed}
                    {...radioPick({
                      /*
                       * The current entry, or, while that is out of sight in an entry
                       * the reader closed, the closed entry in sight that holds it:
                       * never one out of sight. Tab passes over a group whose checked
                       * radio can take no focus (WebKit), which put the whole list out
                       * of the keyboard's reach, and with none checked a group is no
                       * one stop in every browser.
                       */
                      checked:
                        !closed &&
                        (node.id === current ||
                          (nested && !open && trail.has(node.id))),
                      onMove: () => choose(node, false),
                      onPick: () => choose(node),
                    })}
                  />
                  {chapter ? (
                    <ChapterEntry
                      label={label.text || node.id}
                      lang={label.text ? label.lang : undefined}
                      start={node.time!.start}
                      picture={imageSource(
                        node.thumbnail as Record<string, any> | undefined,
                      )}
                      request={clover.request}
                    />
                  ) : node.time || picture ? (
                    <>
                      {node.time && (
                        <CueTime
                          start={node.time.start}
                          className="clover-contents-time"
                        />
                      )}
                      <span
                        className="clover-cue-text"
                        {...languageProps(label.text ? label.lang : undefined)}
                      >
                        {label.text || node.id}
                      </span>
                      <EntryThumbnail
                        source={picture}
                        request={clover.request}
                      />
                    </>
                  ) : (
                    label.text || node.id
                  )}
                </label>
                {node.id === current && node.parts && node.parts.length > 1 && (
                  <Steps
                    className="clover-contents-steps"
                    steps={partSteps(node, node.parts)}
                  />
                )}
                {nested && (
                  <button
                    type="button"
                    className="clover-contents-toggle"
                    aria-expanded={open}
                    aria-controls={`${key}-list`}
                    // "Sections in", then the entry's own label, each in its language.
                    aria-labelledby={`${key}-toggle ${key}-entry`}
                    onClick={() =>
                      setToggled((before) =>
                        new Map(before).set(node.id, !open),
                      )
                    }
                  >
                    <span
                      id={`${key}-toggle`}
                      style={visuallyHidden}
                      {...languageProps(langOf("contentsSectionsIn"))}
                    >
                      {t("contentsSectionsIn")}
                    </span>
                    <Chevron open={open} className="clover-contents-chevron" />
                    {/* Its chevron alone shows, so its popover names it (DESIGN.md §7). */}
                    <Tip
                      label={t("contentsSectionsTip")}
                      lang={langOf("contentsSectionsTip")}
                    />
                  </button>
                )}
              </div>
              {nested && (
                // The entries under it, a group named for it: said as the keys move in.
                <div
                  role="group"
                  id={`${key}-list`}
                  aria-labelledby={`${key}-entry`}
                  hidden={!open}
                >
                  {render(node.children, `${key}-list`, closed || !open)}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    );

    return (
      <Tag
        ref={ref}
        {...name.props}
        className={join("clover-contents", className)}
        {...rest}
      >
        {name.node}
        {render(nodes)}
      </Tag>
    );
  },
);

/** The entries holding `current`, from the root down to its parent: none for a top one. */
function trailTo(nodes: ContentsNode[], current: string | null): Set<string> {
  const found = new Set<string>();
  if (!current) return found;
  const walk = (list: ContentsNode[], above: string[]): boolean =>
    list.some((node) =>
      node.id === current
        ? (above.forEach((entry) => found.add(entry)), true)
        : walk(node.children, [...above, node.id]),
    );
  walk(nodes, []);
  return found;
}

/** The current entry, recomputed as media plays; a re-render only when it changes. */
function useCurrent(
  nodes: ContentsNode[],
  canvasId: string | null,
  element: HTMLVideoElement | null,
  chosen: string | null,
) {
  const [current, setCurrent] = useState<string | null>(() =>
    currentContents(nodes, canvasId, undefined, chosen),
  );
  useEffect(() => {
    const update = () =>
      setCurrent(
        currentContents(nodes, canvasId, element?.currentTime, chosen),
      );
    update();
    if (!element) return;
    element.addEventListener("timeupdate", update);
    element.addEventListener("seeked", update);
    return () => {
      element.removeEventListener("timeupdate", update);
      element.removeEventListener("seeked", update);
    };
  }, [nodes, canvasId, element, chosen]);
  return current;
}

/** Whether any Range on a recording's time has a captured thumbnail (#441). */
function chaptersPictured(nodes: ContentsNode[]): boolean {
  return nodes.some(
    (node) =>
      (Boolean(node.time) &&
        Boolean(
          imageSource(node.thumbnail as Record<string, any> | undefined),
        )) ||
      chaptersPictured(node.children),
  );
}
