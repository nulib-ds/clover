/*
 * Which cells are a row's headers, and which a cell names as its own, is PDF.js's, from its
 * viewer's StructTreeLayerBuilder (web/struct_tree_layer_builder.js):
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
 * Changed by Clover: a header that comes before a row's first value is the row's, and any
 * other a column's, where PDF.js takes every one in a table's body for a row's. And a table
 * that runs over pages keeps its columns, its spans and its headers on each.
 */
import {
  clean,
  describe,
  here,
  isTag,
  languageOf,
  partsOf,
  unseen,
  type Kid,
  type Making,
  type Tag,
  type Within,
} from "./tags";

/** Words of a table's, and their language where they have one of their own. */
interface Words {
  text: string;
  lang?: string;
}

/** What a page tells the next of a table: enough to know it again, and its headers' words. */
interface Told {
  /** How many cells each row has. */
  shape: string;
  /** Its first row and its last with anything on the page, where any has. */
  first: number;
  last: number;
  /** Its headers' words on the page, in the tags' order, and its caption's after them. */
  words: (Words | undefined)[];
}

/** A table on a page. */
export interface Table {
  told: Told;
  /** What is on a page before this one, by its place in `told.words`, and what to do once told. */
  missing: { at: number; hear(words: Words): void }[];
}

/** What the pages of a PDF tell each other: the headers of a table that runs over them. */
export interface Carried {
  /** The last table on each page, by the page's place. */
  told: Map<number, Told>;
  /** For each page still to hear some: asks again, and says whether any came. */
  waiting: Set<() => boolean>;
}

/** A cell where it is in its rows: its column, its row, and how many rows down it goes. */
interface Cell {
  tag: Tag;
  x: number;
  y: number;
  down: number;
}

const ROWS = /^(TR|THead|TBody|TFoot)$/;
const CELL = /^T[HD]$/;
/** As many columns as HTML lets a cell go over, and a table here has: a PDF can say a billion. */
const MOST_COLUMNS = 1000;
/** As many headers as are looked for, for one cell: a PDF can have them all name each other. */
const MOST_HEADERS = 20;

/** Where each cell of `rows` is, past those that come down from the rows over it. */
function lay(rows: Tag[][]): Cell[][] {
  /** By column, the first row that is free. */
  const free: number[] = [];
  return rows.map((row, y) => {
    let x = 0;
    return row.map((tag) => {
      while (free[x] > y) x++;
      const down = tag.rowSpan ?? 1;
      const cell = { tag, x, y, down };
      const end = Math.min(x + (tag.colSpan ?? 1), MOST_COLUMNS);
      while (x < end) free[x++] = y + down;
      // Past the last, they are in the order they come in.
      if (x === cell.x) x++;
      return cell;
    });
  });
}

/**
 * A table's elements, with what it holds that no table can before it and after it. PDF.js gives a
 * page all of a table's rows and cells, those on other pages with nothing in them. A row on
 * another page is left out, but for the headers of the columns, which each page's rows need
 * (WCAG 1.3.1), and a cell that comes down from it into the rows here.
 */
export function tableOf(
  tag: Tag,
  within: Within,
  { all, wrap, caption, said, languageIn, note, newId }: Making,
): Table & { nodes: HTMLElement[] } {
  const lang = languageOf(tag);
  let captioned: Tag | undefined;
  /** What no table can hold, which is read before it or after it. */
  const ahead: Kid[] = [];
  const astray: Kid[] = [];
  const groups: { tag?: Tag; rows: Tag[] }[] = [];
  let bare: Tag[] | undefined;
  for (const kid of partsOf(tag, ROWS)) {
    const role = isTag(kid) ? kid.role : "";
    if (role === "TR") {
      if (!bare) groups.push({ rows: (bare = []) });
      bare.push(kid as Tag);
    } else if (ROWS.test(role)) {
      const rows = partsOf(kid as Tag, /^TR$/);
      groups.push({ tag: kid as Tag, rows: rows.filter(isRow) });
      astray.push(...rows.filter((one) => !isRow(one)));
      bare = undefined;
    } else if (role === "Caption" && !captioned) captioned = kid as Tag;
    else (groups.length ? astray : ahead).push(kid);
  }

  const wordsOf = (elements: HTMLElement[]): Words | undefined => {
    const text = said(elements);
    return text ? { text, lang: languageIn(elements) } : undefined;
  };
  /** A note for what is said on a page before, once that is known. */
  const heard = (lang?: string) => {
    const one = note("", lang);
    return {
      id: one.id,
      hear({ text, lang }: Words) {
        one.textContent = text;
        if (lang) one.lang = lang;
      },
    };
  };
  const words: Told["words"] = [];
  const missing: Table["missing"] = [];
  const shape: number[] = [];
  const present: number[] = [];
  /** Its headers by the PDF's ids for them: their place in `words`, and their id here. */
  const headers = new Map<string, { tag: Tag; at: number; id?: string }>();
  const places = new Map<Tag, number>();
  const cells: [cell: HTMLElement, tag: Tag][] = [];
  /** Still in the rows the table opens with. */
  let opening = true;

  const body = groups.flatMap(({ tag: group, rows }) => {
    const grid = lay(
      rows.map((row) => {
        const parts = partsOf(row, CELL);
        astray.push(...parts.filter((kid) => !isCell(kid)));
        return parts.filter(isCell);
      }),
    );
    // The headers of the columns: a head's rows, or those of nothing else the table opens with.
    // The corner over a column of rows' names is often a plain cell. But rows of a cell and a
    // header alone are most likely numbers and names, so only the first can be the columns'.
    const heads = grid.map((row, y) => {
      opening &&=
        group?.role === "THead" ||
        (row.some(({ tag }) => tag.role === "TH") &&
          row.every(({ tag }, n) =>
            tag.role === "TH"
              ? tag.scope !== "Row"
              : !n && (!y || row.length > 2),
          ));
      return opening;
    });
    // From the last row up: a cell here that goes down to a row here is in that row.
    const shown: boolean[] = [];
    let below = Infinity;
    for (let y = rows.length - 1; y >= 0; y--) {
      shown[y] = grid[y].some(
        ({ tag, down }) => here(tag) && below >= y + down,
      );
      if (shown[y]) below = y;
    }
    const kept = shown.map((is, y) => is || heads[y]);
    /** How many rows are kept before each, and before the end. */
    const keptBefore = [0];
    kept.forEach((is, y) => keptBefore.push(keptBefore[y] + Number(is)));

    let over: Cell[] = [];
    const made = grid.flatMap((row, y) => {
      if (shown[y]) present.push(shape.length);
      shape.push(row.length);
      for (const { tag } of row)
        if (tag.role === "TH") {
          const at = words.push(undefined) - 1;
          places.set(tag, at);
          if (tag.structId) headers.set(tag.structId, { tag, at });
        }
      over = over.filter((cell) => cell.y + cell.down > y);
      if (!kept[y]) {
        over.push(...row.filter(({ down }) => down > 1));
        return [];
      }
      const line = [...over, ...row].sort((one, next) => one.x - next.x);
      over = [];
      const values = line.findIndex(({ tag }) => tag.role === "TD");
      const round = wrap([], "row", languageOf(rows[y]));
      // Until a page before says what its headers are.
      if (!shown[y]) round.style.display = "none";
      round.append(
        ...line.map(({ tag, y: top, down }, n) => {
          const isRowHeader =
            tag.scope === "Row" ||
            (tag.scope !== "Column" && !heads[y] && n < values);
          const role = isRowHeader ? "rowheader" : "columnheader";
          const cell = wrap(
            all(tag.children, within),
            tag.role === "TD" ? "cell" : role,
            languageOf(tag),
          );
          const goesDown =
            keptBefore[Math.min(top + down, rows.length)] - keptBefore[y];
          if (goesDown > 1) cell.setAttribute("aria-rowspan", `${goesDown}`);
          if (tag.colSpan)
            cell.setAttribute(
              "aria-colspan",
              `${Math.min(tag.colSpan, MOST_COLUMNS)}`,
            );
          cells.push([cell, tag]);
          if (tag.role === "TD") return cell;

          const at = places.get(tag)!;
          words[at] = wordsOf([cell]);
          if (!here(tag))
            missing.push({
              at,
              hear({ text, lang }) {
                cell.replaceChildren(unseen(text, lang));
                round.style.display = "block";
              },
            });
          const header = headers.get(tag.structId!);
          if (header?.tag === tag) {
            const short = clean(tag.short);
            header.id = short ? note(short, within.lang).id : newId();
            if (!short) cell.id = header.id;
          }
          return cell;
        }),
      );
      return round;
    });
    return group && made.length
      ? wrap(made, "rowgroup", languageOf(group))
      : made;
  });

  for (const [cell, { alt, headers: names }] of cells) {
    // The headers a cell names, and those they name in turn, each once: a Set goes on to what
    // is added while it is read.
    const found = new Set(names?.slice(0, MOST_HEADERS));
    const ids: string[] = [];
    for (const name of found) {
      const header = headers.get(name);
      if (!header) continue;
      for (const more of header.tag.headers?.slice(0, MOST_HEADERS) ?? [])
        if (found.size < MOST_HEADERS) found.add(more);
      if (!header.id) {
        // In a row on a page before.
        const { id, hear } = heard(languageOf(header.tag) ?? within.lang);
        header.id = id;
        missing.push({ at: header.at, hear });
      }
      ids.push(header.id);
    }
    if (clean(alt)) ids.push(note(clean(alt)!, within.lang).id);
    describe(cell, ids);
  }

  const before = all(ahead, within);
  const after = all(astray, within);
  const isHere = present.length > 0;
  // A caption at the foot of a page is read, but is none until its table's rows are with it.
  const { nodes: name, id } = isHere
    ? caption(captioned, within)
    : { nodes: all(captioned?.children ?? [], within), id: undefined };
  const told: Told = {
    shape: String(shape),
    first: present[0],
    last: present[present.length - 1],
    words: [...words, wordsOf(name)],
  };
  if (!isHere) return { nodes: [...before, ...name, ...after], told, missing };

  const last = tag.children[tag.children.length - 1] === captioned;
  const round = wrap(
    last ? [...body, ...name] : [...name, ...body],
    "table",
    lang,
  );
  if (id) round.setAttribute("aria-labelledby", id);
  else if (captioned) {
    const { id, hear } = heard(languageOf(captioned) ?? within.lang);
    missing.push({
      at: words.length,
      hear(told) {
        hear(told);
        round.setAttribute("aria-labelledby", id);
      },
    });
  }
  describe(
    round,
    [tag.summary, tag.alt]
      .map(clean)
      .flatMap((about) => (about ? note(about, within.lang).id : [])),
  );
  return { nodes: [...before, round, ...after], told, missing };
}

const isCell = (kid: Kid): kid is Tag => isTag(kid) && CELL.test(kid.role);
const isRow = (kid: Kid): kid is Tag => isTag(kid) && kid.role === "TR";

/**
 * Hears from the page before what the headers of this page's first table say, where the table
 * began there, as they have no words here, and keeps what the last says for the page after.
 * Whichever of the pages is made first, each hears once the other is.
 */
export function carryHeaders(
  { told, waiting }: Carried,
  index: number,
  tables: Table[],
  signal: AbortSignal,
): void {
  const [first] = tables;
  if (!first) return;
  told.set(index, tables[tables.length - 1].told);
  let { missing } = first;
  if (missing.length) {
    const { shape, first: from, words } = first.told;
    const ask = () => {
      const before = told.get(index - 1);
      // The same table gone on with, and not one that is like it.
      if (before?.shape !== shape || before.last > from) return false;
      const still = missing.filter(({ at, hear }) => {
        const heard = before.words[at];
        if (heard) hear((words[at] = heard));
        return !heard;
      });
      const isMore = still.length < missing.length;
      missing = still;
      return isMore;
    };
    waiting.add(ask);
    signal.addEventListener("abort", () => waiting.delete(ask));
  }
  // What one page hears, the page after it may be waiting for.
  let heard = true;
  while (heard) heard = [...waiting].filter((ask) => ask()).length > 0;
}
