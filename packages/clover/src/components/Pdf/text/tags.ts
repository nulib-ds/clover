import { visuallyHidden } from "../../../ui/visuallyHidden";
import type { Run } from "./layer";

/** A tag of a PDF, as much of it as one page has, from `getStructTree()`. All the PDF's own. */
export interface Tag {
  role: string;
  children: Kid[];
  /** Its alternative text, else its ActualText. */
  alt?: string;
  lang?: string;
  bbox?: number[];
  summary?: string;
  structId?: string;
  headers?: string[];
  scope?: string;
  short?: string;
  rowSpan?: number;
  colSpan?: number;
}
/** What a tag holds that is no tag: words marked in the page, a link, a picture's object. */
interface Leaf {
  type: string;
  id: string | null;
}
export type Kid = Tag | Leaf;

/** What a tag is in. */
export interface Within {
  /** How many of the document's parts and sections, one in another. */
  depth: number;
  lang?: string;
}

/** What the elements of a page's tags are made with. */
export interface Making {
  /** What `kids` make, in order, with what a heading past h6 heads in a group. */
  all(kids: Kid[], within: Within): HTMLElement[];
  /** An element round `kids`, for a tag. */
  wrap(kids: HTMLElement[], role?: string, lang?: string): HTMLElement;
  /** A caption's element, and its id, for what it names. With no words, its blanks alone. */
  caption(
    tag: Tag | undefined,
    within: Within,
  ): { nodes: HTMLElement[]; id?: string };
  /** What elements say as they are read: nothing hidden, and a picture by its name. */
  said(elements: HTMLElement[]): string;
  /** The language given to all their words, where it is one. */
  languageIn(elements: HTMLElement[]): string | undefined;
  /** Hidden words that describe or name an element, by their id. */
  note(words: string, lang?: string): HTMLElement;
  newId(): string;
}

export const isTag = (kid: Kid): kid is Tag => "role" in kid;

/** The words the tags name, while they still have their ids. */
export const NAMED = ".markedContent[id]";

/** What is not read. Words hidden beside the link they name (`data-named`) are, as its name. */
export const UNREAD = '[aria-hidden="true"]:not([data-named])';

/** Some of it is on this page. PDF.js gives each page all of a list or a table on it. */
export const here = (kid: Kid): boolean =>
  !isTag(kid) || kid.children.some(here);

export const clean = (text?: string): string | undefined =>
  text?.replace(/\0/g, "").trim();

/**
 * The language a PDF gives itself, a tag its words, or a mark those in it, where it is one a
 * browser reads: "en-US", never "English". An empty one, or one that is no tag for a language,
 * would take away what is round it (WCAG 3.1.1, 3.1.2).
 */
export const languageOf = ({ lang }: { lang?: unknown }): string | undefined =>
  /^[a-z]{2,3}(-[a-z\d]{1,8})*$/i.exec(String(lang ?? ""))?.[0];

/**
 * What a list, a table, a row or a figure holds, seen through any division put round its parts,
 * which would come between them.
 */
export function partsOf(tag: Tag, is: RegExp): Kid[] {
  const holds = (kid: Kid): boolean =>
    isTag(kid) &&
    (is.test(kid.role) ||
      (!/^(L|TOC|Table|Figure)$/.test(kid.role) && kid.children.some(holds)));
  return tag.children.flatMap((kid) =>
    isTag(kid) && !is.test(kid.role) && holds(kid) ? partsOf(kid, is) : kid,
  );
}

export const describe = (one: Element, ids: string[]): void => {
  if (ids.length) one.setAttribute("aria-describedby", ids.join(" "));
};

/** Words for a screen reader alone, over `run` where there is one: never selected or copied. */
export function unseen(words: string, lang?: string, run?: Run): HTMLElement {
  const element = document.createElement("span");
  element.dataset.unseen = "";
  element.textContent = words;
  if (lang) element.lang = lang;
  Object.assign(element.style, visuallyHidden, {
    width: "1px",
    height: "1px",
    margin: "-1px",
    fontSize: "1px",
    userSelect: "none",
    webkitUserSelect: "none",
    left: run ? `${run.from[0]}px` : "",
    top: run ? `${run.from[1]}px` : "",
  });
  return element;
}
