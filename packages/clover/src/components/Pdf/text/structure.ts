/*
 * The roles of a PDF's tags are PDF.js's, from its viewer's StructTreeLayerBuilder
 * (web/struct_tree_layer_builder.js):
 *
 * Copyright 2021 Mozilla Foundation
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
 * Changed by Clover: the elements go round the text layer's own words, where PDF.js makes a
 * tree beside them that points at them (`aria-owns`), which few browsers follow. A division
 * of the document has no role, a contents list is a list, a heading is under the page's own,
 * and a list, a row or a cell has its role only where it can be one.
 */
import { headingTag } from "../../../ui/heading";
import { joins, type Layer, type Run, type Sheet } from "./layer";
import type { PdfLink } from "./links";
import { carryHeaders, tableOf, type Carried, type Table } from "./tables";
import {
  clean,
  describe,
  here,
  isTag,
  languageOf,
  NAMED,
  partsOf,
  unseen,
  type Kid,
  type Making,
  type Tag,
  type Within,
} from "./tags";

/** The roles of the tags that need no more. A Map, since the names are the PDF's own. */
const ROLES = new Map([
  ["P", "paragraph"],
  ["BlockQuote", "blockquote"],
  ["Aside", "note"],
  ["Note", "note"],
  ["FENote", "note"],
  ["Em", "emphasis"],
  ["Strong", "strong"],
  ["Code", "code"],
]);
const HEADING = /^H(\d*)$/;
const LIST = /^(L|TOC)$/;
const ITEM = /^(LI|TOCI)$/;
const CAPTION = /^Caption$/;
/** What a heading with no level of its own takes its level from. */
const DIVISION = /^(Part|Art|Sect)$/;
/** The roles that go on in a line. */
const IN_LINE = /^(emphasis|strong|code)$/;
/** What a link can hold that its name can't stand for. */
const OUTLINED = '[role="heading"], [role="list"], [role="table"]';

export interface StructureOptions {
  /** The level the PDF's first headings take. */
  headingLevel: number;
  /** The page's place in the PDF, from 0. */
  index: number;
  /** A prefix for ids, its own on the web page. */
  prefix: string;
  /** The page, in its layer. */
  sheet: Sheet;
  /** The page's links by their ids in the tree: each that a tag holds is taken out. */
  links: Map<string, PdfLink>;
  /** The anchor for links that go to one place. */
  makeLink(links: PdfLink[], name: string): HTMLAnchorElement;
  carried: Carried;
  signal: AbortSignal;
}

/**
 * Puts a page's words in the elements its tags stand for, in the tags' order, each with its
 * role, its level, its name and its language, so a screen reader reads the page as the PDF
 * means it (WCAG 1.3.1, 1.3.2, 3.1.2, 4.1.2). An element only goes round its words and has no
 * place of its own, so they stay over their glyphs.
 *
 * What no tag names is still read, after what comes before it on the page, but for what the
 * PDF says is no part of its text (a running head), which is hidden already. It gives back
 * the pictures with no alternative text, for a name in Clover's interface language.
 */
export function addStructure(
  { element, runs }: Layer,
  root: Tag,
  {
    headingLevel,
    index,
    prefix,
    sheet,
    links,
    makeLink,
    carried,
    signal,
  }: StructureOptions,
): HTMLElement[] {
  const runOf = new Map<Node, Run>(runs.map((run) => [run.element, run]));
  const runsIn = (elements: HTMLElement[]): Run[] =>
    elements
      .flatMap((one) => [one, ...one.querySelectorAll("span")])
      .flatMap((one) => runOf.get(one) ?? []);
  const unnamed: HTMLElement[] = [];
  /** What is there to be read and may hold no word: a tag's element, a picture. */
  const made = new Set<Element>();
  /** The headings, by their level, and the groups those past h6 head. */
  const levels = new Map<Element, number>();
  const sections = new Set<Element>();
  const tables: Table[] = [];
  let inTable = 0;
  let count = 0;
  const newId = () => `${prefix}-${count++}`;

  // The words the tags name, by their ids. Two can have one id, as PDF.js numbers a form's
  // words with the page's own, so each tag takes the first that is left.
  const marked = new Map<string, HTMLElement[]>();
  const gather = (kid: Kid) => {
    if (isTag(kid)) kid.children.forEach(gather);
    else if (kid.id) marked.set(kid.id, []);
  };
  gather(root);
  for (const words of element.querySelectorAll<HTMLElement>(NAMED))
    marked.get(words.id)?.push(words);

  /** All the page paints, in its order: words a tag names, and what lies between them. */
  const painted = [...element.children];
  const taken = new Set<Element>();

  /** In another tag's words, as the page paints them, and so left in its place there. */
  const inPlace = (one: Element) => !!one.parentElement?.closest(NAMED);

  const said = (elements: HTMLElement[]): string => {
    let text = "";
    let last: Run | undefined;
    const read = (node: Node) => {
      const run = runOf.get(node);
      if (run) {
        text += (last && joins(last, run) ? "" : " ") + run.text;
        last = run;
      } else if (!(node instanceof Element)) text += node.nodeValue;
      else if (node.getAttribute("aria-hidden") === "true") return;
      else if (node.hasAttribute("aria-label"))
        text += ` ${node.getAttribute("aria-label")} `;
      else node.childNodes.forEach(read);
    };
    for (const one of elements)
      if (
        !inPlace(one) ||
        !elements.some((other) => other !== one && other.contains(one))
      )
        read(one);
    return text.replace(/\s+/g, " ").trim();
  };
  const languageIn = (elements: HTMLElement[]) => {
    const languages = new Set(
      runsIn(elements).map(
        ({ element }) => element.closest<HTMLElement>("[lang]")?.lang,
      ),
    );
    return languages.size === 1 ? [...languages][0] : undefined;
  };
  const reads = (kids: HTMLElement[]) =>
    kids.some((kid) => made.has(kid) || said([kid]));

  const wrap = (kids: HTMLElement[], role?: string, lang?: string) => {
    const round = document.createElement("span");
    if (role) {
      round.setAttribute("role", role);
      // A block moves no word, and without one a screen reader that goes by lines runs a
      // heading on into the paragraph after it.
      if (!IN_LINE.test(role)) round.style.display = "block";
    }
    if (lang !== undefined) round.lang = lang;
    const own = kids.filter((kid) => !inPlace(kid));
    if (kids.length && !own.length) kids[0].before(round);
    round.append(...(own.length ? own : kids));
    made.add(round);
    return round;
  };

  /**
   * Hides words that something else is read for: they are still there to select and to find.
   * A link among them comes out, since a key still reaches it (WCAG 4.1.2).
   */
  const hide = (kids: HTMLElement[]) => {
    const hidden = wrap(kids);
    hidden.setAttribute("aria-hidden", "true");
    made.delete(hidden);
    const out = [...hidden.querySelectorAll("a")];
    for (const link of out) link.remove();
    return [hidden, ...out];
  };

  // Apart from the page's words, so none comes between two of them.
  const notes = document.createElement("div");
  notes.hidden = true;
  const note = (words: string, lang?: string) => {
    const one = document.createElement("span");
    one.id = newId();
    one.textContent = words;
    if (lang !== undefined) one.lang = lang;
    notes.append(one);
    return one;
  };

  /** An image for what has no words, where the PDF says it is, for a finger to find. */
  const picture = (alt?: string, bbox?: number[], lang?: string) => {
    const image = wrap([], "img", lang);
    if (alt) image.setAttribute("aria-label", alt);
    else unnamed.push(image);
    const { left, top, right, bottom } = sheet.box(bbox ?? [0, 0, 1, 1]);
    Object.assign(image.style, {
      position: "absolute",
      left: `${left}px`,
      top: `${top}px`,
      width: `${right - left}px`,
      height: `${bottom - top}px`,
      margin: "0",
      pointerEvents: "none",
    });
    return image;
  };

  /**
   * Past h6 a heading names the group it heads, as Clover's titles do (`ui/heading.ts`): itself
   * and what follows it here, to the next heading of its level or a higher one.
   */
  const headed = (nodes: HTMLElement[]) => {
    const out: HTMLElement[] = [];
    const open: { level: number; group: HTMLElement }[] = [];
    for (const node of nodes) {
      const level = levels.get(node);
      if (level) while (open.length && open[0].level >= level) open.shift();
      const [into] = open;
      let one = node;
      if (level && !headingTag(level)) {
        node.id = newId();
        node.style.display = "block";
        one = wrap([node], "group");
        one.setAttribute("aria-labelledby", node.id);
        sections.add(one);
        open.unshift({ level, group: one });
      }
      if (into && !inPlace(one)) into.group.append(one);
      else out.push(one);
    }
    return out;
  };
  const all = (kids: Kid[], within: Within) =>
    headed(kids.flatMap((kid) => build(kid, within)));

  const caption: Making["caption"] = (tag, within) => {
    const words = tag ? all(tag.children, within) : [];
    if (!reads(words)) return { nodes: words };
    const one = wrap(words, "caption", languageOf(tag!));
    one.id = newId();
    return { nodes: [one], id: one.id };
  };
  const making: Making = {
    all,
    wrap,
    caption,
    said,
    languageIn,
    note,
    newId,
  };

  /** There to be read, though it may have no name yet. */
  const linkTo: typeof makeLink = (these, name) => {
    const link = makeLink(these, name);
    made.add(link);
    return link;
  };
  /** The links a tag holds, which are then its own. */
  const take = (kid: Kid): PdfLink[] => {
    if (isTag(kid)) return kid.children.flatMap(take);
    const link = links.get(kid.id!);
    links.delete(kid.id!);
    return link ? [link] : [];
  };

  const build = (tag: Kid, within: Within, as?: string): HTMLElement[] => {
    if (!isTag(tag)) {
      const words = marked.get(tag.id!)?.shift();
      if (words) taken.add(words);
      // A link in a tag that is no Link has no more of a name than the words under it.
      return words ? [words] : take(tag).map((link) => linkTo([link], ""));
    }
    if (!here(tag)) return [];
    const { role } = tag;
    const alt = clean(tag.alt);
    const lang = languageOf(tag);
    const inner = {
      depth: within.depth + Number(DIVISION.test(role)),
      lang: lang ?? within.lang,
    };

    if (role === "Table") {
      inTable++;
      const { nodes, ...table } = tableOf(tag, inner, making);
      inTable--;
      // One in another's cell doesn't run on to the next page as a table of its own.
      if (!inTable) tables.push(table);
      return nodes;
    }
    if (LIST.test(role)) return list(tag, inner, alt);

    const held = role === "Link" ? take(tag) : [];
    const parts = role === "Figure" ? partsOf(tag, CAPTION) : tag.children;
    const captioned =
      role === "Figure"
        ? parts.find((kid): kid is Tag => isTag(kid) && CAPTION.test(kid.role))
        : undefined;
    const own = parts.filter((kid) => kid !== captioned);
    let kids = all(own, inner);

    if (role === "Figure" || role === "Formula") {
      // With neither alternative text nor words, it is a picture all the same (WCAG 1.1.1). But
      // a figure may have no more than its caption here, its picture on another page.
      const drawn = own.some(here) && (alt || !reads(kids));
      if (drawn) kids = [picture(alt, tag.bbox, lang), ...hide(kids)];
      if (role === "Figure") {
        const { nodes, id } = caption(captioned, inner);
        const first = parts[0] === captioned;
        const figure = wrap(
          first ? [...nodes, ...kids] : [...kids, ...nodes],
          "figure",
          lang,
        );
        if (id) figure.setAttribute("aria-labelledby", id);
        if (alt && !drawn) describe(figure, [note(alt, inner.lang).id]);
        return [figure];
      }
      if (drawn) return kids;
    }
    if (role === "Artifact") return hide(kids);
    if (held.length) return linked(held, kids, tag);
    const under = runsIn(kids);
    if (alt && role === "Span" && under.length) {
      const [first] = under;
      const [last] = under.slice(-1);
      const words = unseen(alt, lang ?? languageIn(kids), first);
      // As a run of its own, as long as those it is read for.
      const run: Run = {
        ...first,
        element: words,
        text: alt,
        to: last.to,
        isUnseen: true,
      };
      runOf.set(words, run);
      runs.splice(runs.indexOf(last) + 1, 0, run);
      return [wrap([words, ...hide(kids)], undefined, lang)];
    }

    let about = alt;
    if (!reads(kids)) {
      // Nothing to read here makes nothing, and its blanks are there to be selected. But
      // alternative text that is all there is stands for a picture (WCAG 1.1.1).
      if (!alt) return kids;
      kids = [picture(alt, tag.bbox, lang), ...kids];
      about = undefined;
    }
    const [heading, n] = HEADING.exec(role) ?? [];
    const level = heading
      ? headingLevel - 1 + (Number(n) || Math.max(1, inner.depth))
      : 0;
    const is =
      as ??
      (heading
        ? headingTag(level) && "heading"
        : (ROLES.get(role) ?? (about && "group")));
    if (!is && !heading) {
      // A division, or a tag that says what its words are for and no more.
      if (lang !== undefined)
        for (const kid of kids) if (!kid.hasAttribute("lang")) kid.lang = lang;
      return kids;
    }
    const round = wrap(kids, is || undefined, lang);
    if (heading) levels.set(round, level);
    if (is === "heading") round.setAttribute("aria-level", String(level));
    if (about) describe(round, [note(about, inner.lang).id]);
    return [round];
  };

  /**
   * A list holds items alone (WCAG 1.3.1), so anything else in it goes in one: a list inside
   * it in one of its own, and a label left outside its item with the words it labels. A
   * caption comes before the list.
   */
  const list = (tag: Tag, within: Within, alt?: string) => {
    const before: HTMLElement[] = [];
    const items: HTMLElement[] = [];
    const after: HTMLElement[] = [];
    let open: HTMLElement | undefined;
    for (const kid of partsOf(tag, ITEM)) {
      const role = isTag(kid) ? kid.role : "";
      const item = ITEM.test(role);
      const kids = build(kid, within, item ? "listitem" : undefined);
      if (role === "Caption") before.push(...kids);
      else if (!reads(kids)) after.push(...kids);
      else if (item) {
        items.push(...kids);
        open = undefined;
      } else {
        if (!open || role === "Lbl") items.push((open = wrap([], "listitem")));
        open.append(...kids);
        if (role !== "Lbl") open = undefined;
      }
    }
    if (!items.length) return [...before, ...after];
    const round = wrap(items, "list", languageOf(tag));
    if (alt) describe(round, [note(alt, within.lang).id]);
    return [...before, round, ...after];
  };

  /**
   * A Link tag's links, where the tag is, so each is read in its sentence. The words are its
   * name, so they are hidden in its favor, unless there is more to them than a name, or it
   * turns out to go nowhere.
   */
  const linked = (held: PdfLink[], kids: HTMLElement[], tag: Tag) => {
    const alt = clean(tag.alt);
    const lang = languageOf(tag);
    const words = said(kids);
    // One broken over lines or columns can be a link in each.
    const places = new Map<string, PdfLink[]>();
    for (const link of held) {
      const these = places.get(link.place);
      if (these) these.push(link);
      else places.set(link.place, [link]);
    }
    const own = languageIn(kids) ?? lang;
    const anchors = [...places.values()].map((these) => {
      const [{ covers }] = these;
      const link = linkTo(
        these,
        (places.size > 1 && covers) || words || covers || alt || "",
      );
      if (own !== undefined) link.lang = own;
      return link;
    });
    const outlined = kids.some(
      (kid) => kid.matches(OUTLINED) || kid.querySelector(OUTLINED),
    );
    const read = outlined ? kids : hide(kids);
    if (!outlined) {
      const [hidden] = read;
      if (words) hidden.dataset.named = "";
      void Promise.all(held.map(({ to }) => to)).then((all) => {
        const known = all.filter((to) => to !== undefined);
        if (known.length === all.length) return;
        if (words) {
          hidden.removeAttribute("aria-hidden");
          if (lang !== undefined) hidden.lang = lang;
        } else if (alt && !known.length)
          hidden.after(picture(alt, tag.bbox, lang));
      });
    }
    if (read[0] && inPlace(read[0])) read[0].before(...anchors);
    return [...anchors, ...read];
  };

  const read = all(root.children, { depth: 0 });
  element.append(...read.filter((one) => !inPlace(one)));

  // What no tag names goes after what the page paints before it: after the whole paragraph or
  // table that is in, never inside, and after what has already gone there.
  let before: Element | undefined;
  const last = new Map<Element | undefined, Element>();
  for (const one of painted) {
    if (taken.has(one)) {
      before = one;
      for (
        let up = one.parentElement!;
        up !== element && !sections.has(up);
        up = up.parentElement!
      )
        before = up;
    } else {
      // With nothing before it, it is there already: what the tags name went to the end.
      (last.get(before) ?? before)?.after(one);
      last.set(before, one);
    }
  }
  if (notes.firstChild) element.append(notes);

  carryHeaders(carried, index, tables, signal);
  return unnamed;
}
