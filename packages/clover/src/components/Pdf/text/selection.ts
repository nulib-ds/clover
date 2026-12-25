/*
 * How a selection keeps to the words a drag passes is PDF.js's, from its viewer's
 * TextLayerBuilder (web/text_layer_builder.js):
 *
 * Copyright 2012 Mozilla Foundation
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * Changed by Clover: the blank is in a page only while a selection is over it, it moves in
 * every browser but Firefox, whatever the version, the page's links, which are among its words
 * here, let the pointer through meanwhile, a press with Shift goes on from another page, a drag
 * goes by the words nearest to the pointer wherever that is on none, an end an iPhone has on the
 * blank itself goes back to the words, and there is no blank while a key takes a selection on.
 */

import { nearestTo, type Layer, type Point } from "./layer";

/** The words of every page there is, whatever the PDF. */
const layers = new Map<HTMLElement, Layer>();
/** Those a selection is over, each with the blank that lies under its words. */
const held = new Map<HTMLElement, HTMLElement>();
/** And those whose links let the pointer through, so a drag over one selects its words. */
const through = new Set<HTMLElement>();
let listening: AbortController | undefined;

function setLinks(layer: HTMLElement, isThrough: boolean): void {
  if (isThrough === through.has(layer)) return;
  if (isThrough) through.add(layer);
  else through.delete(layer);
  for (const { style } of layer.querySelectorAll("a"))
    style.pointerEvents = isThrough ? "none" : "";
}

function hold(layer: HTMLElement): void {
  setLinks(layer, true);
  if (held.has(layer)) return;
  const blank = document.createElement("div");
  Object.assign(blank.style, {
    position: "absolute",
    inset: "0",
    zIndex: "-1",
    userSelect: "none",
    webkitUserSelect: "none",
  });
  layer.append(blank);
  held.set(layer, blank);
}

function release(layer: HTMLElement): void {
  held.get(layer)?.remove();
  held.delete(layer);
  setLinks(layer, false);
}

/** Whether it is the blank of its page. */
const isPageBlank = (node: Node) => held.get(layerOf(node)!) === node;

/** How long after a selection's last change it is taken as made, in milliseconds. */
const REST = 500;
/** How far over its line the knob of the handle at a selection's start is, or under it at its end. */
const KNOB = 6;
/** Words no selection shows. */
const UNSEEN = "[data-unseen], [hidden]";

const layerOf = (node: EventTarget | null | undefined) =>
  (node as Element | null)?.closest?.<HTMLElement>(".clover-pdf-text");
/** Whether it is a second finger's, which is no press of its own. */
const isOther = (event: Event) => (event as PointerEvent).isPrimary === false;
/** The element a place is in, or is. */
const elementOf = (node: Node) =>
  node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
/**
 * The run it is in, whose words a browser that translates the page has in elements of its own. Never
 * what the web page has round Clover, as a dialog's root, or a table for layout, has that role too.
 */
const runOf = (node: Node) =>
  elementOf(node)?.closest<HTMLElement>(
    '.clover-pdf-text :is([role="presentation"], [data-typed])',
  );

/** An end of a selection, as a browser has it. */
type Place = [node: Node, offset: number];
/** The one it goes from, and the one it goes to. */
type Ends = [...Place, ...Place];

const endsOf = (selection: Selection) =>
  [
    selection.anchorNode,
    selection.anchorOffset,
    selection.focusNode,
    selection.focusOffset,
  ] as Ends;

/** Where in the words a point of the browser's window is, as each browser says it. */
const placeAt = (x: number, y: number): Place | undefined => {
  const at = document.caretPositionFromPoint?.(x, y);
  if (at) return [at.offsetNode, at.offset];
  const range = document.caretRangeFromPoint?.(x, y);
  return range ? [range.startContainer, range.startOffset] : undefined;
};

/** Where a run's words start, or end. */
function edgeOf(run: Node, isEnd: boolean): Place {
  const next = isEnd ? run.lastChild : run.firstChild;
  if (next) return edgeOf(next, isEnd);
  return [run, isEnd ? (run.nodeValue?.length ?? 0) : 0];
}

const placesOf = (range: Range): [start: Place, end: Place] => [
  [range.startContainer, range.startOffset],
  [range.endContainer, range.endOffset],
];

/**
 * After the last letter there is before a selection's end, or before the first there is after its
 * start, where its handle is: a place on the blank, by a space, by a link or between two pages has
 * none of its own.
 */
function letterBy([node, offset]: Place, isEnd: boolean): Place {
  const next = node.childNodes[offset];
  let [by, from]: [Node | null, number] = [node, offset];
  if (next) [by, from] = edgeOf(next, false);
  else if (node.hasChildNodes()) [by, from] = edgeOf(node, true);
  const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  words.currentNode = by;
  let has = by.nodeValue ?? "";
  has = isEnd ? has.slice(0, from) : has.slice(from);
  while (by && !(has.trim() && !by.parentElement?.closest(UNSEEN))) {
    by = isEnd ? words.previousNode() : words.nextNode();
    has = by?.nodeValue ?? "";
  }
  if (!by) return [node, offset];
  const { length } = by.nodeValue!;
  return [by, isEnd ? has.trimEnd().length : length - has.trimStart().length];
}

/** Where its handle's knob is by then, which goes by the letter: a line's end may have no box. */
function knobBy([by, at]: Place, isEnd: boolean): Point {
  const letter = rangeAt([by, isEnd ? Math.max(at - 1, 0) : at]);
  letter.setEnd(by, isEnd ? at : Math.min(at + 1, by.nodeValue?.length ?? at));
  const { left, right, top, bottom } = letter.getBoundingClientRect();
  return isEnd ? [right, bottom + KNOB] : [left, top - KNOB];
}

/** A place that stays where it is among the words as the blank comes and goes. */
function rangeAt(place: Place): Range {
  const range = document.createRange();
  range.setStart(...place);
  return range;
}

/**
 * The end of a selection that stays where it is as a press with Shift goes on with it: the one it
 * went from, or the farther from a press at this place, where that is outside it, or outside the
 * words it is to keep all of.
 */
function keptOf(
  selection: Selection,
  to?: Place,
  words?: Range,
): Range | undefined {
  if (!selection.rangeCount) return;
  const kept = (words ?? selection.getRangeAt(0)).cloneRange();
  const { anchorNode, anchorOffset } = selection;
  let isStart =
    kept.startContainer === anchorNode && kept.startOffset === anchorOffset;
  if (to) {
    const at = rangeAt(to);
    if (kept.compareBoundaryPoints(Range.END_TO_END, at) <= 0) isStart = true;
    else if (kept.compareBoundaryPoints(Range.START_TO_START, at) >= 0)
      isStart = false;
  }
  kept.collapse(isStart);
  // One from outside a PDF's words is the browser's to go on with.
  return layerOf(elementOf(kept.startContainer)) ? kept : undefined;
}

const within = (least: number, one: number, most: number) =>
  Math.min(Math.max(one, least), most);

/**
 * Where a press on the blank is in the words: at the nearer end of those nearest to it, or at the
 * letter over or under it. A browser goes by the order the page has them in, and would start a
 * selection after the last of them, or none.
 */
function placeNear(layer: Layer, x: number, y: number): Place | undefined {
  const nearest = nearestTo(layer, layer.onPage([x, y]));
  if (!nearest) return;
  const { run, along, under } = nearest;
  const { from, to, tall = 0 } = run;
  const [right, down] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(right, down);
  // Beside a note of several lines, which of them it is by is for the browser to say too: a little
  // into it, as Firefox has the first half pixel outside the words of a line that is turned.
  const into = tall ? within(0.7 / length, along, 1 - 0.7 / length) : along;
  if (into > 0 && into < 1) {
    const off = within(-tall / 2, under, tall / 2) / length;
    const place = placeAt(
      ...layer.inWindow([
        from[0] + into * right - off * down,
        from[1] + into * down + off * right,
      ]),
    );
    if (place && run.element.contains(place[0])) return place;
  }
  return edgeOf(run.element, along > 0.5 !== (run.element.dir === "rtl"));
}

/**
 * Whether a point is on a run's own line. Chromium has what is just over one on its words too, as
 * far as their font goes, and on a Mac a press there is at the line's start.
 */
function isOnLine(target: Element, x: number, y: number): boolean {
  const box = runOf(target)?.getBoundingClientRect();
  if (!box) return false;
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

/** That place, for a pointer on a page's blank: none for one on its words, or on no page. */
function placeOnBlank(target: Element | null, ...[x, y]: Point) {
  const layer = layers.get(layerOf(target)!);
  if (!layer || isOnLine(target!, x, y)) return;
  return placeNear(layer, x, y);
}

/**
 * Where a drag from there goes, but on words, where a browser knows. Off the pages, as past the edge
 * of their view, it keeps to the nearest words of its own PDF, as in a browser's own viewer.
 */
function placeOfDrag(from: Range, ...pointer: Point): Place | undefined {
  const target = document.elementFromPoint(...pointer);
  if (layerOf(target)) return placeOnBlank(target, ...pointer);
  const pages = elementOf(from.startContainer)?.closest(".clover-pdf-pages");
  if (!pages) return;
  const view = pages.parentElement!.getBoundingClientRect();
  const x = within(view.left, pointer[0], view.right);
  const y = within(view.top, pointer[1], view.bottom);
  let [nearest, least]: [Layer | undefined, number] = [undefined, Infinity];
  for (const layer of layers.values()) {
    if (!pages.contains(layer.element)) continue;
    // They are all as wide.
    const { top, bottom } = layer.element.getBoundingClientRect();
    const off = Math.abs(y - within(top, y, bottom));
    if (off < least) [nearest, least] = [layer, off];
  }
  return nearest && placeNear(nearest, x, y);
}

/**
 * Holds a selection steady over a page's words. They lie apart, each run by itself, so where a
 * drag crosses the gap between two, a browser would take the page from there to its end. The
 * blank takes the pointer there instead: in Firefox it is enough that nothing in it can be
 * selected, and in the rest it goes beside the end of the selection that moves, so the
 * selection stops there.
 */
export function holdSelection(layer: Layer, signal: AbortSignal): void {
  layers.set(layer.element, layer);
  if (!listening) listen((listening = new AbortController()).signal);
  signal.addEventListener("abort", () => {
    held.delete(layer.element);
    through.delete(layer.element);
    layers.delete(layer.element);
    if (layers.size) return;
    listening?.abort();
    listening = undefined;
  });
}

function listen(signal: AbortSignal): void {
  const isStill = "MozUserSelect" in document.documentElement.style;
  /** On a Mac, an iPhone or an iPad, but for a Mac's Firefox, */
  const isApple = !isStill && /^(Mac|iP)/.test(navigator.platform);
  /** and on one of the last two, which say where a finger or a pencil is by a selection's handle. */
  const hasHandles = isApple && navigator.maxTouchPoints > 0;
  let isDown = false;
  /** When the last press ended: an iPhone's last change by a handle may come only then. */
  let upAt = 0;
  /** Whether a key is down that may take a selection on, as one with Shift does. */
  let isKeyed = false;
  /** Whether the last press was a mouse's: what a finger or a pen selects has handles. */
  let isMouse = true;
  /** Whether it was one that selects, on a page's words or its blank, */
  let isToSelect = false;
  /** whether it has moved, */
  let isMoved = false;
  /** whether Firefox may take it up only once it is let go of, */
  let isLate = false;
  /** and its `mousedown`, which selects nothing where a web page prevents it. */
  let pressed: MouseEvent | undefined;
  let last: Range | undefined;
  /** Whether the start of a selection is the end of it that moves, */
  let isStart = false;
  /** and whether it was last made to go from its end to there. */
  let isBack = false;
  let rest: ReturnType<typeof setTimeout> | undefined;
  /** Where a selection goes from, whatever a browser says: by the blank, with Shift, or by a drag, */
  let from: Range | undefined;
  /** and, by a drag, where it goes to for as long as the pointer is on no words. */
  let near: Place | undefined;
  /** Whether it goes by these two, from a press on. */
  let isOurs = false;
  /** Whether it goes from the blank: Firefox has it elsewhere, after two presses there. */
  let isPlaced = false;
  /** The word or line that two or three presses selected: one with Shift keeps all of it. */
  let whole: Range | undefined;
  let pointer: Point;
  /**
   * What a browser made of those it was last given, as it may have them in other words, or what is
   * selected as a press on words begins.
   */
  let given: Ends | undefined;
  /**
   * Has the selection go from there, and there, each time a browser has it otherwise: Safari asks
   * where the pointer is again and again while it rests.
   */
  const setEnds = () => {
    const selection = document.getSelection();
    if (!from || pressed?.defaultPrevented || !selection?.focusNode) return;
    const has = endsOf(selection);
    // On words that is where a browser has it, but by a press on the blank, which one may not have
    // taken up: Firefox never does where that was on what is selected, nor Chromium by one move alone.
    const to = near ?? ((isPlaced && placeAt(...pointer)) || has.slice(2));
    const ends = [from.startContainer, from.startOffset, ...to] as Ends;
    const isThere = [ends, given].some((one) =>
      one?.every((part, at) => part === has[at]),
    );
    // Safari lets the selection go as a press with Shift takes focus to another page's group.
    if (isThere || !(isOurs || selection.isCollapsed)) return;
    selection.setBaseAndExtent(...ends);
    given = endsOf(selection);
  };
  const releaseAll = () => [...held.keys()].forEach(release);
  /**
   * Once a selection is as it is to be. Android tells a web page nothing of its handles until they
   * have changed it, so the blank stays for them, however long a finger rests on one.
   */
  const settle = () => {
    if (isMouse || document.getSelection()?.isCollapsed) return releaseAll();
    for (const layer of held.keys()) setLinks(layer, false);
  };
  let ending: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    // A page that is held up may have the press, its moves and its end before their selection.
    setEnds();
    from = near = undefined;
  };
  const up = () => {
    isDown = isKeyed = false;
    upAt = Date.now();
    clearTimeout(ending);
    if (!isLate) end();
    const selection = document.getSelection();
    // Those with Shift after it leave it as it is.
    if (pressed && !pressed.shiftKey)
      whole =
        pressed.detail > 1 && selection?.rangeCount
          ? selection.getRangeAt(0).cloneRange()
          : undefined;
    // Only after its `mouseup`: an older Firefox gives none once what the pointer is over has gone,
    // and its own drag would go on with no button held.
    ending = setTimeout(() => {
      end();
      settle();
    });
  };
  signal.addEventListener("abort", () => {
    clearTimeout(rest);
    clearTimeout(ending);
  });

  /** Puts the blank beside the end of a selection that moves, which stops there on it. */
  const putBlank = (range: Range) => {
    let by: Node | null = isStart ? range.startContainer : range.endContainer;
    // An end that is on it goes on from there. Were it put back by the words before a line's break,
    // one that goes letter by letter would never get past that.
    if (isPageBlank(by)) return;
    // Words are all there is in what holds them, and a space between two runs is by itself.
    if (by.nodeType === Node.TEXT_NODE && !by.nextSibling) by = by.parentNode!;
    by = runOf(by) ?? by;
    // At the end of a run the selection has none of it, so it starts after that.
    const [words, length] = edgeOf(by, true);
    const isBefore =
      isStart &&
      !(range.startContainer === words && range.startOffset === length);
    // And at the start of one it ends with the one before.
    if (!isStart && !range.endOffset)
      do {
        while (by && !by.previousSibling) by = by.parentNode;
        by = by && by.previousSibling;
      } while (by && !by.hasChildNodes());
    const blank = held.get(layerOf(by?.parentElement)!);
    if (!blank) return;
    blank.style.userSelect = blank.style.webkitUserSelect = "text";
    // Once there it stays, as a browser asks where the pointer is each time it is put there.
    if (blank !== (isBefore ? by!.previousSibling : by!.nextSibling))
      by!.parentElement!.insertBefore(blank, isBefore ? by : by!.nextSibling);
  };

  let frame = 0;
  /** Once more before each frame, as Chromium and Safari look where a pointer that rests is. */
  const keep = () => {
    frame = 0;
    if (!near || signal.aborted) return;
    setEnds();
    frame = requestAnimationFrame(keep);
  };
  const follow = () => {
    const selection = document.getSelection();
    if (!isDown || !isOurs || !selection || pressed?.defaultPrevented) return;
    // One begun on words goes from where a browser had it before any move. On what is selected that
    // may be to drag it, or a browser has it start anew.
    const isAnew = endsOf(selection).some((part, at) => part !== given?.[at]);
    if (!from && isAnew) from = keptOf(selection);
    if (!from) return;
    given = undefined;
    near = placeOfDrag(from, ...pointer);
    // Again as a browser changes it, which Firefox doesn't there. Never before one has had the first
    // move: it takes a press for one to drag what is selected, if that is under it then, as what was
    // before may be too, round a press on the blank. With Shift it never does.
    if (isMoved) setEnds();
    else if (!pressed?.shiftKey)
      selection.collapse(from.startContainer, from.startOffset);
    frame ||= requestAnimationFrame(keep);
  };
  document.addEventListener(
    "pointermove",
    ({ buttons, clientX, clientY }) => {
      pointer = [clientX, clientY];
      // A web page may keep the end of a press to itself.
      if (isDown && !buttons) up();
      follow();
      isMoved = true;
    },
    { signal, passive: true },
  );
  // Under one that rests: by its wheel, or by a browser as a drag is held at the view's edge.
  document.addEventListener("scroll", () => isMoved && follow(), {
    signal,
    capture: true,
    passive: true,
  });
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (isOther(event)) return;
      const { pointerType, button, shiftKey, ctrlKey } = event;
      const target = event.target as Element;
      const selection = document.getSelection();
      pointer = [event.clientX, event.clientY];
      isDown = true;
      isMouse = pointerType === "mouse";
      isToSelect = isMoved = isOurs = false;
      pressed = from = near = given = undefined;
      clearTimeout(rest);
      clearTimeout(ending);
      const isFinger = pointerType === "touch" || (hasHandles && !isMouse);
      if (hasHandles && isFinger && held.size && !selection?.isCollapsed) {
        // It may take hold of a handle: the one whose knob is nearer, as an iPhone has it. Were the
        // blank still by the other, the first move onto it would cross over all that is selected.
        const range = document.createRange();
        const [toStart, toEnd] = placesOf(selection!.getRangeAt(0)).map(
          (place, n) => {
            const by = letterBy(place, n > 0);
            if (n) range.setEnd(...by);
            else range.setStart(...by);
            const [x, y] = knobBy(by, n > 0);
            return Math.hypot(pointer[0] - x, pointer[1] - y);
          },
        );
        isStart = toStart < toEnd;
        putBlank(range);
      }
      const layer = layers.get(layerOf(target)!);
      // A finger scrolls the pages, as an iPad's pencil does, and a press on a link is the link's.
      if (!layer || isFinger || button || target.closest("a")) return;
      isToSelect = true;
      // With Control, a Mac's opens a menu for what is selected. Asked before the blank of the last
      // selection goes, which it may be on.
      if (!ctrlKey) near = placeOnBlank(target, ...pointer);
      const isSelected = !selection?.isCollapsed;
      // The one it is on stays, as Chromium gives focus by that, and by none that has gone.
      for (const [one, blank] of held) if (blank !== target) release(one);
      hold(layer.element);
      isOurs = !!near && pointerType !== "pen";
      if (!shiftKey) from = near && rangeAt(near);
      else if (selection) {
        // With nothing selected it goes from there too, where Chromium has it go from nowhere.
        if (near && !selection.rangeCount) selection.collapse(...near);
        const { anchorNode, anchorOffset } = selection;
        // On a Mac it goes by the farther end of all there is, however that was selected.
        const words =
          !isApple &&
          anchorNode &&
          whole?.isPointInRange(anchorNode, anchorOffset)
            ? whole
            : undefined;
        const at = () => near ?? placeAt(...pointer);
        from = keptOf(selection, isApple || words ? at() : undefined, words);
      }
      if (!from && selection && isSelected) given = endsOf(selection);
      // One on what is selected may be to drag it, so Firefox has it select only just after its end.
      isLate = isStill && isSelected && !!from;
    },
    { signal },
  );
  document.addEventListener(
    "mousedown",
    (event) => {
      pressed = event;
      const { detail, shiftKey, ctrlKey, metaKey, target } = event;
      // The second just over a line is the browser's, which selects a word by it.
      const isBlank = !!near && !(detail > 1 && runOf(target as Element));
      if (!shiftKey) isPlaced = isBlank;
      // On words, those of two or three are the browser's too, which goes on by whole words or lines.
      const isOne = detail < 2 && !(shiftKey || ctrlKey || metaKey);
      // A pen's is to scroll, unless a browser gives this for it too, before it moves. One whose
      // `pointerdown` a web page kept to itself, as a slider may, is no press of ours.
      isOurs = isToSelect && (isBlank || isPlaced || isOne);
    },
    { signal, capture: true },
  );
  // Before a web page can keep it to itself, and by the mouse's own where one has.
  for (const type of ["pointerup", "mouseup"] as const)
    document.addEventListener(
      type,
      (event) => event.buttons || isOther(event) || up(),
      { signal, capture: true },
    );
  document.addEventListener(
    "pointercancel",
    (event) => {
      if (isOther(event)) return;
      // It was to scroll, as a pen's may be, or to drag what is selected.
      from = near = undefined;
      up();
    },
    { signal },
  );
  // Whose press a Mac's browsers never say the end of.
  document.addEventListener("contextmenu", up, { signal });
  window.addEventListener("blur", up, { signal });
  // A key takes the end of a selection on from letter to letter, so there is no blank while it is
  // down: on that the end would stop once more at the end of each line.
  document.addEventListener(
    "keydown",
    ({ shiftKey }) => {
      if (!shiftKey || isDown) return;
      isKeyed = true;
      releaseAll();
    },
    { signal, capture: true },
  );
  document.addEventListener(
    "keyup",
    () => {
      if (isDown) return;
      const isForHandles = isKeyed && !isMouse;
      isKeyed = false;
      if (isForHandles) change();
      settle();
    },
    { signal, capture: true },
  );

  const change = () => {
    if (isKeyed && !isDown) return;
    const selection = document.getSelection();
    if (!selection?.rangeCount) return releaseAll();
    setEnds();
    const ranges = Array.from({ length: selection.rangeCount }, (_, n) =>
      selection.getRangeAt(n),
    ).filter(({ collapsed }) => isDown || !collapsed);
    for (const layer of layers.keys())
      if (ranges.some((range) => range.intersectsNode(layer))) hold(layer);
      else release(layer);
    // One made from a browser's menu, or by a finger on its handles, has no press or key of the
    // web page's to end with, and the next press on a link would go to the words under it.
    clearTimeout(rest);
    if (!isDown) rest = setTimeout(settle, REST);
    if (isStill) return;

    const range = selection.getRangeAt(0);
    const isAsBefore = (which: number) =>
      !!last && range.compareBoundaryPoints(which, last) === 0;
    // By its handle, an iPhone has the end a finger holds on the blank itself, and would highlight
    // all of that, with the handle in the page's corner. One that is there by no finger is on its way
    // past it, letter by letter, as a screen reader may take it with no key.
    const [start, end] = placesOf(range);
    const [isStartOff, isEndOff] = [isPageBlank(start[0]), isPageBlank(end[0])];
    if (
      hasHandles &&
      !isMouse &&
      !range.collapsed &&
      (isStartOff || isEndOff)
    ) {
      if (!isDown && Date.now() - upAt > REST) return releaseAll();
      return selection.setBaseAndExtent(
        ...(isStartOff ? letterBy(start, false) : start),
        ...(isEndOff ? letterBy(end, true) : end),
      );
    }
    const isEndAsBefore = isAsBefore(Range.END_TO_END);
    const wasBack = isBack;
    isBack =
      range.startContainer === selection.focusNode &&
      range.startOffset === selection.focusOffset;
    // With no words in it yet, both its ends are to stay where they are. By a drag, the one it
    // goes to is the one that moves, and else the one that is not where it was, or the one a
    // finger has taken hold of: Android turns a selection round for that, and nothing more, while
    // an iPhone's press has said which. A browser's own drag by whole words moves both.
    if (range.collapsed) isStart = !range.startOffset;
    else if (isOurs || (isDown && isMouse)) isStart = isBack;
    else if (!isEndAsBefore || !isAsBefore(Range.START_TO_START))
      isStart = isEndAsBefore || isAsBefore(Range.START_TO_END);
    else if (isBack !== wasBack && !hasHandles) isStart = isBack;
    last = range.cloneRange();
    putBlank(range);
  };
  document.addEventListener("selectionchange", change, { signal });

  // The words alone, since what a browser copies with them would have them unseen wherever
  // they are pasted.
  document.addEventListener(
    "copy",
    (event) => {
      if (event.defaultPrevented || !layerOf(event.target)) return;
      // Left out meanwhile: Chromium had what can't be selected in a selection's text until
      // lately, and Firefox breaks the line at a link. Never by `hidden`, for which Chromium
      // takes focus from a link at once (WCAG 2.4.3).
      const others = document.querySelectorAll<HTMLElement>(
        ".clover-pdf-text :is([data-unseen], a)",
      );
      for (const { style } of others)
        style.setProperty("display", "none", "important");
      const words = String(document.getSelection());
      for (const { style } of others) style.removeProperty("display");
      // A line for each of the page's, as browsers don't agree on what else ends one.
      const lines = words
        .replace(/\0/g, "")
        .split("\n")
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean);
      // With nothing selected, as on a link that has focus, what was copied before stays.
      if (!lines.length) return;
      event.clipboardData?.setData("text/plain", lines.join("\n"));
      event.preventDefault();
    },
    { signal },
  );
}
