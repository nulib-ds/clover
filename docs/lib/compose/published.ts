import {
  type Layout,
  type LayoutNode,
  type Numbers,
  annotationsGiven,
  isViewer,
} from "docs/lib/compose/layout";
import {
  type Place,
  LAYOUT_FILE,
  placeOf,
  siteOf,
} from "docs/lib/compose/online";
import {
  addressOf,
  isWebAddress,
  manifestOpened,
  wholeOf,
} from "docs/lib/compose/read-resource";
import {
  type Runs,
  type Several,
  isAmong,
  runsOf,
  severalOf,
  without,
} from "docs/lib/compose/runs";
import { imageServiceOf } from "docs/lib/compose/structure";

/**
 * The resources a layout holds whole, as the files they are published as (Mat,
 * 2026-12-31: "in some cases the user may most care about the annotations being exported
 * with clover as a vehicle for displaying them we should always make sure the annotation
 * share is available to them at whatever URI they will host"): each page of annotations,
 * `annotations.json`, and a Manifest or Collection given as JSON. IIIF has a resource's
 * `id` be the address it is published at, so where that is known (`online.ts`) each takes
 * it, and what a conversation wrote stand-in ids for has ones of its own under it:
 *
 *   - a Canvas is at an address of its own in the folder, never a fragment, as a Canvas's
 *     `id` may have none;
 *   - what else a file holds, its annotations above all, is the file's address and a
 *     fragment, `…/annotations.json#3`, as Presentation 3.0 has a resource that is only
 *     inside another be (3.2, "id"), so each leads to the file it is in. An annotation
 *     keeps its number from then on, wherever its page goes, and one taken out leaves its
 *     own to no other (`numbered`), as someone may have cited it. One put in another page
 *     has a number there, and says the one it had (`via`), which it has again if it goes
 *     back;
 *   - a page of somebody else's, shown with a person's own, has a file there too, which
 *     says where it came from (`via`), so nobody takes it for theirs, this module among
 *     them: what they add next goes in a page of their own (`isTheirs`);
 *   - what refers to any of them says the new one, a reply to an annotation too, and so do
 *     the layout's own parts.
 *
 * A library's own ids stay as they were, and so do what a file only names, which is
 * somewhere else, and all a resource says in words. So do an image's, where its tiles are,
 * and a published Canvas's, by which its Manifest and its annotations name it, given whole.
 * And each annotation says which Manifest its Canvas is in, so the file opens by itself,
 * wherever it is opened: only a Manifest known to be one, since a Collection's address
 * called a Manifest opened as no Canvases at all, and only the one it can be in.
 */

type Json = Record<string, unknown>;

export interface PublishedFile {
  path: string;
  /** The IIIF type, as a sentence names it: "AnnotationPage". */
  type?: string;
  /** Whether it is annotations, and not a resource that has some. */
  annotations: boolean;
  /** Whether it has some, a page of them or a Manifest with them on its Canvases. */
  annotated: boolean;
  /**
   * Whether its address opens it by itself: not annotations that name no Manifest, or one
   * that is nowhere to be read, but for georeferences, which open what they are on.
   */
  opens: boolean;
  /** Whether any of its annotations is on a Canvas, and names no Manifest anyone can read. */
  unplaced: boolean;
  /** Whether annotations beside it are on it, so that none of them opens without it. */
  needed: boolean;
  /**
   * Whether it is what the layout shows, and not annotations beside that: Clover says so
   * where it cannot read what it is to show, and shows a work without annotations it cannot.
   */
  shown: boolean;
  /**
   * Whether none of its annotations had a number at its address before: as in a first
   * export, or one begun again from their words. With any `missing` besides, the layout
   * knows better, and the export is refused.
   */
  anew?: boolean;
  /**
   * The numbers that no annotation in it has now, and one may have online: those the layout
   * has nothing to say of (`numbered`), as an export before it knew each that it was
   * without. One annotation put right by its `id`, and given alone, is the whole of its file
   * (2027-01-01).
   */
  missing?: Several[];
  /**
   * The highest number its annotations have there, where nothing says that it is the last
   * given: one taken out may have had a higher.
   */
  after?: number;
  /**
   * The numbers it was without, as the layout has it, that annotations have again by their
   * `id` alone: each the one that was taken out, or another that was given its number.
   */
  again?: Several[];
  /** Where the page goes to another place: the address a person's own set has in the layout. */
  moved?: string;
  /** Where a page is a copy of somebody else's: the address it came from. */
  from?: string;
  /**
   * The address annotations say they have, where no place is given for them: a person's own
   * from before, or somebody else's.
   */
  named?: string;
  /** The resource, as it is published. */
  json: Json;
  /** Its address, once it is online. */
  address?: string;
}

export interface Published {
  /** The layout, what it holds whole as it is published. */
  layout: Layout;
  /** And each of those by its address in place of its JSON, where it has one. */
  byAddress: Layout;
  /** Annotations first, as they are what is a person's own. */
  files: PublishedFile[];
  /**
   * The files of annotations an earlier export wrote that this layout neither holds nor
   * reads now, so the page has none of them: by their names, or, where the page was in
   * another place, by their addresses. Each is said once (`numbered`), as a layout written
   * out again without its longest part lost a person all they had made, and one that went to
   * another place with one of two sets lost the other, and no word said so (2027-01-01).
   */
  off: string[];
}

/** A IIIF type as a file's name: `Manifest`, `manifest.json`. */
const TYPE_FILES: Record<string, string> = {
  Manifest: "manifest",
  Collection: "collection",
  Canvas: "canvas",
  Timeline: "timeline",
  Scene: "scene",
  Range: "range",
  Annotation: "annotation",
  AnnotationPage: "annotations",
  AnnotationCollection: "annotations",
  AnnotationList: "annotations",
  Layer: "annotations",
};

const isRecord = (value: unknown): value is Json =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const listOf = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : value === undefined ? [] : [value];

/** A type as IIIF names it, 2's without its prefix: never another word of the resource's. */
const typeOf = (resource: Json) => {
  const [, type] =
    /^(?:(?:sc|oa):)?(\w+)$/.exec(String(resource.type ?? resource["@type"])) ??
    [];
  return type && Object.hasOwn(TYPE_FILES, type) ? type : undefined;
};

const idOf = (resource: Json) => {
  const id = resource.id ?? resource["@id"];
  return typeof id === "string" && id ? id : undefined;
};

/** A page, a list or a collection of annotations: what it is, not what it shows. */
const isAnnotations = (resource: Json) =>
  /^(?:Annotation(?:Page|Collection|List)|Layer)$/.test(typeOf(resource) ?? "");

/** What of those holds others, or their pages. */
const HOLDS = /^(?:items|resources|first|next|otherContent)$/;

/** A Canvas and what Presentation 4 has beside it. */
const CONTAINER = /^(?:Canvas|Timeline|Scene)$/;
const isContainer = (resource: Json) => CONTAINER.test(typeOf(resource) ?? "");

/**
 * A resource given whole: not one only named, `{ "id": …, "type": "AnnotationPage" }`,
 * which is read from its address.
 */
const givenWhole = (value: unknown) => {
  const whole = wholeOf(value);
  return whole &&
    (!isAnnotations(whole) || Object.keys(whole).some((key) => HOLDS.test(key)))
    ? whole
    : undefined;
};

/**
 * The layout with each resource it holds whole changed, wherever it takes one: `beside`
 * where that is annotations beside what it shows.
 */
function withWholes(
  layout: Layout,
  change: (whole: Json, beside: boolean) => unknown,
): Layout {
  const each = (value: unknown, beside = false) => {
    const whole = givenWhole(value);
    return whole ? change(whole, beside) : value;
  };
  // What is shown is text in a layout, an address or JSON.
  const shown = (value: string) => {
    const changed = each(value);
    return typeof changed === "string" ? changed : JSON.stringify(changed);
  };
  /** A Root's, a Viewer's or a part's own: what it shows, and annotations beside it. */
  const given = <P extends Json | false | undefined>(props: P): P =>
    props && (props.annotations !== undefined || "iiifContent" in props)
      ? {
          ...props,
          ...(typeof props.iiifContent === "string" && {
            iiifContent: shown(props.iiifContent),
          }),
          ...(props.annotations !== undefined && {
            annotations: Array.isArray(props.annotations)
              ? props.annotations.map((one) => each(one, true))
              : each(props.annotations, true),
          }),
        }
      : props;
  const parts = (nodes: LayoutNode[]): LayoutNode[] =>
    nodes.map((node) => ({
      ...node,
      ...(node.props && { props: given(node.props) }),
      ...(node.children && { children: parts(node.children) }),
    }));
  const all = {
    ...layout,
    ...(layout.resource !== undefined && { resource: shown(layout.resource) }),
    ...(layout.resources && { resources: layout.resources.map(shown) }),
  };
  return isViewer(all)
    ? {
        ...all,
        viewer: {
          ...all.viewer,
          ...(all.viewer.props && { props: given(all.viewer.props) }),
        },
      }
    : {
        ...all,
        ...(all.root !== undefined && { root: given(all.root) }),
        parts: parts(all.parts),
      };
}

/** Hosts kept for examples, which nothing is published at (RFC 2606, and IANA's own). */
const STAND_IN =
  /(?:^|\.)(?:example(?:\.(?:com|edu|net|org))?|invalid|test|localhost)$/;

/**
 * Whether an id stands in for one not known yet: what Clover's own server and a model
 * write as they make a resource, and one that is no address at all ("canvas-1"). Every
 * other is somebody's, a library's URN too, but an annotation's in a page published here,
 * which IIIF has be a web address (Presentation 3.0, 5.6).
 */
function standsIn(id: string, folder?: string) {
  if (folder && id.startsWith(folder)) return false;
  if (/^urn:clover-mcp:/i.test(id) || !/^[a-z][a-z\d+.-]*:/i.test(id))
    return true;
  return isWebAddress(id) && STAND_IN.test(new URL(id).hostname);
}

/** The keys whose text is an id: a resource's own, and what points to one. */
const REFERS =
  /^(?:@?id|target|source|scope|on|full|start(?:Canvas)?|canvases|ranges|members|manifests|collections|within|partOf|first|last|next|prev)$/;

type Follow = (id: string) => string;

/**
 * Each id's new one: its own, or its resource's with the fragment that was after it, as
 * the first of `moves` that has it says. They are looked through in turn, and never made
 * one for each file, which took a layout of many pages seconds.
 */
function followed(...moves: readonly ReadonlyMap<string, string>[]): Follow {
  const move = (id: string) => moves.find((each) => each.has(id))?.get(id);
  return (id) => {
    const hash = id.indexOf("#");
    const moved = hash > 0 && move(id.slice(0, hash));
    return move(id) ?? (moved ? moved + id.slice(hash) : id);
  };
}

/**
 * A resource with each id it has, and each it refers to, followed: no other word of it, nor
 * where it came from (`via`), which is where it was. `within` is what an annotation in it
 * follows in place of the rest, where it has its own.
 */
function referring<T>(
  value: T,
  follow: Follow,
  within?: (annotation: Json) => Follow,
  key = "",
): T {
  if (typeof value === "string")
    return REFERS.test(key) ? (follow(value) as T) : value;
  if (Array.isArray(value))
    return value.map((each) => referring(each, follow, within, key)) as T;
  if (!isRecord(value)) return value;
  const own = within && typeOf(value) === "Annotation" ? within(value) : follow;
  return Object.fromEntries(
    Object.entries(value).map(([name, each]) => [
      name,
      name === "via" ? each : referring(each, own, within, name),
    ]),
  ) as T;
}

/** Annotations with each one changed, those of the pages they hold too, in order. */
function withAnnotations(page: Json, change: (annotation: Json) => Json): Json {
  const each = (value: unknown) =>
    !isRecord(value)
      ? value
      : typeOf(value) === "Annotation"
        ? change(value)
        : isAnnotations(value)
          ? withAnnotations(value, change)
          : value;
  return Object.fromEntries(
    Object.entries(page).map(([name, value]) => [
      name,
      !HOLDS.test(name)
        ? value
        : Array.isArray(value)
          ? value.map(each)
          : each(value),
    ]),
  );
}

const annotationsIn = (page: Json) => {
  const found: Json[] = [];
  withAnnotations(page, (annotation) => {
    found.push(annotation);
    return annotation;
  });
  return found;
};

/** What a resource has where it is given, and not only named, as one somewhere else is. */
const HELD =
  /^(?:annotations|body|duration|height|images|items|on|otherContent|resources?|target|width)$/;

/** What only names a resource, however much of it is said there. */
const NAMED =
  /^(?:services?|partOf|within|target|on|source|start|startCanvas)$/;

/** What of a file is its own: inside it, a Manifest or a Collection is one of its members. */
const OWN =
  /^(?:Annotation(?:Page|Collection|List)?|Canvas|Layer|Range|Scene|Timeline)$/;

/** Every resource a file holds inside it, but for its services, and what it only names. */
function* structuresIn(value: unknown, key = ""): Generator<Json> {
  if (NAMED.test(key)) return;
  if (Array.isArray(value)) {
    for (const each of value) yield* structuresIn(each, key);
    return;
  }
  if (!isRecord(value)) return;
  if (
    key &&
    OWN.test(typeOf(value) ?? "") &&
    Object.keys(value).some((name) => HELD.test(name))
  )
    yield value;
  for (const [name, each] of Object.entries(value))
    yield* structuresIn(each, name);
}

/** Whether a resource has annotations in it: any that are not what a Canvas is painted with. */
const hasAnnotations = (whole: Json) =>
  isAnnotations(whole)
    ? annotationsIn(whole).length > 0
    : [...structuresIn(whole)].some(
        (each) =>
          typeOf(each) === "Annotation" &&
          !listOf(each.motivation).some((why) => /painting/i.test(String(why))),
      );

/** Where what is beside an address is: all of it to its last slash. */
const besides = (address: string) =>
  address.slice(0, address.lastIndexOf("/") + 1);

/**
 * Whether an earlier export gave a Canvas its id, in a Manifest that was at `at` then: what
 * is inside it has the Manifest's address and a fragment, as only an export writes them. A
 * library's own Canvas beside its Manifest has none.
 */
const givenBefore = (each: Json, at = "") =>
  isContainer(each) &&
  Boolean(idOf(each)?.startsWith(besides(at))) &&
  [...structuresIn(each)].some((inside) => idOf(inside)?.startsWith(`${at}#`));

/** What a stand-in says of itself, without where: `canvas/1`. `within` had it in. */
function wordsOf(id: string, within = "") {
  const near = [`${within}/`, `${within}#`, besides(within)].find(
    (start) => start.length > 1 && id.startsWith(start),
  );
  const said = near
    ? id.slice(near.length)
    : id.replace(/^(?:urn:clover-mcp:|https?:\/\/[^/]+)/i, "");
  return (
    said
      .replace(/[^\w.~/-]+/g, "/")
      .replace(/\/{2,}/g, "/")
      .replace(/^\/|\/$/g, "") || "1"
  );
}

/** The Manifest an annotation says its Canvas is in, where it says one. */
const manifestNamed = ({ target, on }: Json) =>
  listOf(target ?? on)
    .flatMap((each) => (isRecord(each) ? [each, each.source ?? each.full] : []))
    .flatMap((each) =>
      isRecord(each) ? listOf(each.partOf ?? each.within) : [],
    )
    .map((part) =>
      isRecord(part)
        ? typeOf(part) === "Manifest"
          ? idOf(part)
          : undefined
        : typeof part === "string"
          ? part
          : undefined,
    )
    .find(Boolean);

/** Whether an annotation is made for one of the reasons `why` finds. */
export const isFor = (annotation: Json, why: RegExp) =>
  listOf(annotation.motivation).some((each) => why.test(String(each)));

/** Every Manifest a page's annotations say they are in, once each. */
export const manifestsNamed = (page: Json) => [
  ...new Set(annotationsIn(page).flatMap((each) => manifestNamed(each) ?? [])),
];

/** Where a person's files are online, or are to be, as their layout says it (`site`). */
const placeGiven = ({ site }: Layout) => {
  const placed = site === undefined ? undefined : placeOf(site);
  return placed?.ok ? placed.place : undefined;
};

/** Whether a file is in a folder itself, and not in one inside that. */
const isIn = (address: string, folder = "") =>
  folder !== "" &&
  address.length > folder.length &&
  address.startsWith(folder) &&
  !address.includes("/", folder.length);

/** A number as an export writes one after an address, and nothing else a fragment says. */
const numberOf = (fragment = "") =>
  /^[1-9]\d{0,8}$/.test(fragment) ? Number(fragment) : 0;

/** The number an id has in the file at an address, or none. */
const numberAt = (address: string, id: string) =>
  id.startsWith(`${address}#`) ? numberOf(id.slice(address.length + 1)) : 0;

/**
 * The file an annotation is in, by an id as an export writes one: the file's address and a
 * number, or, in the folder itself, whatever it says after that.
 */
const fileNumbered = (id: string | undefined, folder?: string) => {
  const [file, fragment] = (id ?? "").split("#", 2);
  return /\.json$/i.test(file) &&
    (isIn(file, folder) ? fragment : numberOf(fragment)) &&
    isWebAddress(file)
    ? file
    : undefined;
};

/** Each file a page's annotations are in, by their ids, once. */
const filesNumbered = (page: Json, folder?: string) => [
  ...new Set(
    annotationsIn(page).flatMap(
      (each) => fileNumbered(idOf(each), folder) ?? [],
    ),
  ),
];

/**
 * Whether the file at an address is a person's own, by what their layout says: in the
 * folder it is for, one that an export gave numbers in (`numbered`), or another of the same
 * person's at GitHub, where the address is their name. Any other is somebody else's: every
 * export's annotations are called `annotations.json`, a colleague's too, and by that name
 * alone a colleague's took the numbers a person's own had been cited by (2027-01-01).
 */
type IsOwn = (address: string | undefined) => boolean;
function ownFiles({ numbered }: Layout, place: Place | undefined): IsOwn {
  const website = place?.github && `https://${siteOf(place.github.name)}/`;
  return (address) =>
    address !== undefined &&
    (isIn(address, place?.folder) ||
      Object.hasOwn(numbered ?? {}, address) ||
      Boolean(website && address.startsWith(website)));
}

/**
 * The address a page of annotations is at, or came from: its `id`; or, where that stands in
 * for one, as a URN does that a tool gave what is not online, or a model made it up, the one
 * file of a person's own that its annotations have their numbers in, of those in the folder
 * first. An assistant that writes a page again
 * from what was online gives it no `id` as often as not, and was told to: an annotation
 * more went in a file apart (2027-01-01). One made in a conversation around somebody else's
 * annotation is still a person's own, and has no address yet.
 */
function addressHad(
  page: Json,
  folder: string | undefined,
  isOwn: IsOwn,
): string | undefined {
  const id = idOf(page);
  const isMadeUp = folder && id?.startsWith(folder) && !fileIn(id, folder);
  if (isPublished(id, folder) && !isMadeUp) return id;
  const files = filesNumbered(page, folder).filter(isOwn);
  const here = files.filter((each) => isIn(each, folder));
  const [file, ...others] = here.length ? here : files;
  return others.length ? undefined : file;
}

/** A page of annotations given whole, and no collection or list of them. */
const isPage = (page: unknown): page is Json =>
  isRecord(page) &&
  typeOf(page) === "AnnotationPage" &&
  Array.isArray(page.items);

/**
 * Whether a page of annotations is a person's own, to add to: made in a conversation, or
 * theirs online (`ownFiles`). A copy of somebody else's is not, though it has a file in
 * their folder (`via`): the next annotation a person made was published among a curator's,
 * under the curator's title (2027-01-01).
 */
export function isTheirs(page: unknown, layout: Layout): page is Json {
  if (!isPage(page) || page.via !== undefined) return false;
  const place = placeGiven(layout);
  const isOwn = ownFiles(layout, place);
  const had = addressHad(page, place?.folder, isOwn);
  return had === undefined || isOwn(had);
}

/**
 * The address of a page that may be theirs, where the layout does not say whose site is
 * whose (`site`): one an export wrote, as its annotations' numbers say, or, of one that is
 * only named, its file's name; or any that says it is a copy (`via`), as what is said of one
 * is what to do if it is theirs. Only in a folder that a layout can name as its `site`.
 */
export const maybeTheirs = (
  page: unknown,
  { site }: Layout,
): string | undefined => {
  if (site !== undefined) return undefined;
  const named = onlyNamed(page);
  const whole = wholeOf(page);
  const id = named ?? (isPage(whole) ? idOf(whole) : undefined);
  const wrote =
    id &&
    (named
      ? /\/annotations(?:-\d+)?\.json$/i.test(id)
      : whole!.via !== undefined || filesNumbered(whole!).includes(id));
  return wrote && placeOf(id!.slice(0, id!.lastIndexOf("/") + 1)).ok
    ? id
    : undefined;
};

/**
 * The address of annotations that a layout only names, as `clover-layout.json` names a set
 * too long to hold twice: none is added to it there, nor changed.
 */
export const onlyNamed = (each: unknown): string | undefined =>
  typeof each === "string" && !wholeOf(each)
    ? each.trim()
    : isRecord(each) && !givenWhole(each)
      ? idOf(each)
      : undefined;

/** Whether an address is of a person's own file, which may not be online yet. */
export const isOwnFile = (address: string, layout: Layout) =>
  ownFiles(layout, placeGiven(layout))(address);

/**
 * The annotations of a person's own that a layout only names, by their address in a folder
 * it was for before: a page for its new `site` would read them from the old one, and they
 * would go nowhere with it. Only those an export gave numbers in: any other is read where
 * it is, a colleague's of the same name among them.
 */
export function leftBefore(layout: Layout): string[] {
  const folder = placeGiven(layout)?.folder;
  const left = [
    layout.resource,
    ...(layout.resources ?? []),
    ...annotationsGiven(layout),
  ].flatMap((each) => {
    const named = onlyNamed(each);
    return named &&
      Object.hasOwn(layout.numbered ?? {}, named) &&
      !isIn(named, folder)
      ? [named]
      : [];
  });
  return [...new Set(left)];
}

/**
 * The file of a person's own that a layout only names, and has some of too: an annotation
 * put right, given in a page beside its file's address. The page showed that one alone, of
 * 150, and the answer said that it still read them all (2027-01-01). One of somebody else's
 * may be in a person's own set beside all of theirs: told to give their file's JSON, a
 * person was to publish a copy of it.
 */
export function namedAndHeld(layout: Layout): string | undefined {
  const isOwn = ownFiles(layout, placeGiven(layout));
  const named = new Set(
    [
      layout.resource,
      ...(layout.resources ?? []),
      ...annotationsGiven(layout),
    ].flatMap((each) => {
      const address = onlyNamed(each);
      return isOwn(address) ? [address] : [];
    }),
  );
  return named.size
    ? wholesOf(layout)
        .wholes.filter(isAnnotations)
        .flatMap((page) => [page, ...annotationsIn(page)])
        .map((each) => idOf(each)?.split("#", 1)[0] ?? "")
        .find((file) => named.has(file))
    : undefined;
}

/** What a layout holds, each one's type by its id there: what a target that is only an id is. */
type Known = ReadonlyMap<string, string>;
const NONE: Known = new Map();

/**
 * A target that is only an id, as the Canvas it is of and the fragment after that. Nothing
 * where it is the Manifest itself, or another annotation, as a reply's is.
 */
function onCanvas(target: string, manifest: string, known: Known) {
  const hash = target.indexOf("#");
  const id = hash < 0 ? target : target.slice(0, hash);
  const type = known.get(target) ?? known.get(id) ?? "Canvas";
  return id !== manifest && CONTAINER.test(type)
    ? { id, type, value: hash < 0 ? undefined : target.slice(hash + 1) }
    : undefined;
}

/**
 * Whether an annotation is on a Canvas, and says nothing of the Manifest it is in: not a
 * reply, which is to another annotation, nor a georeference, which opens without one.
 */
const isUnplaced = (annotation: Json, known: Known, manifest = "") =>
  !isFor(annotation, /replying|georeferencing/) &&
  !manifestNamed(annotation) &&
  listOf(annotation.target ?? annotation.on).some((each) => {
    const on = isRecord(each) ? (each.source ?? each.full ?? each) : each;
    return typeof on === "string"
      ? Boolean(onCanvas(on, manifest, known))
      : isRecord(on) && isContainer(on);
  });

/**
 * A target that says the Manifest its Canvas is part of, as Cookbook 0306's do, so that a
 * page of annotations opens by itself: a Canvas and its fragment, written out. What says
 * it already, or is no Canvas, is left.
 */
function placedIn(target: unknown, manifest: string, known: Known): unknown {
  const partOf = [{ id: manifest, type: "Manifest" }];
  if (Array.isArray(target))
    return target.map((each) => placedIn(each, manifest, known));
  if (typeof target === "string") {
    const on = onCanvas(target, manifest, known);
    if (!on) return target;
    const source = { id: on.id, type: on.type, partOf };
    return on.value === undefined
      ? source
      : {
          type: "SpecificResource",
          source,
          selector: { type: "FragmentSelector", value: on.value },
        };
  }
  if (!isRecord(target)) return target;
  if (target.type === "SpecificResource") {
    const placed = placedIn(target.source, manifest, known);
    // One that names its place twice, in its source and its selector, is left as it is.
    return isRecord(placed) && placed.type !== "SpecificResource"
      ? { ...target, source: placed }
      : target;
  }
  return isContainer(target) && !target.partOf ? { ...target, partOf } : target;
}

/**
 * The same of what a Presentation 2 annotation is `on`, in that version's own words, where
 * that is part of a Canvas. One on the whole of it is left: IIIF's reader of that version,
 * which Clover reads it with, fails on what has no `selector`, and one that names the
 * Manifest is enough for the list to open.
 */
function placedOn(on: unknown, manifest: string, known: Known): unknown {
  const within = { "@id": manifest, "@type": "sc:Manifest" };
  if (Array.isArray(on))
    return on.map((each) => placedOn(each, manifest, known));
  if (typeof on === "string") {
    const { id, value } = onCanvas(on, manifest, known) ?? {};
    return id && value !== undefined
      ? {
          "@type": "oa:SpecificResource",
          full: id,
          selector: { "@type": "oa:FragmentSelector", value },
          within,
        }
      : on;
  }
  return isRecord(on) && on.full && on.selector && !on.within
    ? { ...on, within }
    : on;
}

/**
 * Annotations that open by themselves, each saying the Manifest it is in: the one the
 * others name and the layout is of. Where those are several, or the layout shows an address
 * nobody could read (`unread`), one that names none is left, as nothing says which it is on;
 * and so is a reply, which is to another annotation.
 */
function placedAll(
  page: Json,
  manifest: string | undefined,
  known: Known,
  unread: readonly string[],
): Json {
  const named = manifestsNamed(page);
  const [within, ...others] = new Set([
    ...named,
    ...(manifest ? [manifest] : named.length ? unread : []),
  ]);
  return within && !others.length
    ? withAnnotations(page, (annotation) => {
        if (isFor(annotation, /replying/)) return annotation;
        const { target, on } = annotation;
        if (target !== undefined)
          return { ...annotation, target: placedIn(target, within, known) };
        return on === undefined
          ? annotation
          : { ...annotation, on: placedOn(on, within, known) };
      })
    : page;
}

/** The version of the Presentation API a resource is of: 4 alone has a Timeline and a Scene. */
const versionOf = (resource: Json) =>
  "@type" in resource
    ? 2
    : /"type":"(?:Timeline|Scene)"/.test(JSON.stringify(resource))
      ? 4
      : 3;

/**
 * A resource as a file of its own: the context it is read by first, then its `id`, and
 * where it came from (`via`), where it is a copy. An image's description is another
 * specification's, and is left as its server wrote it.
 */
function asFile(resource: Json, address?: string, source?: string): Json {
  if (imageServiceOf(resource)) return resource;
  const second = "@type" in resource;
  const {
    "@context":
      context = `http://iiif.io/api/presentation/${versionOf(resource)}/context.json`,
    via,
    ...rest
  } = resource;
  // A copy of a copy is from where it was taken: that page says where it came from.
  const from = source ?? via;
  const at = second ? "@id" : "id";
  return {
    "@context": context,
    ...(address && { [at]: address }),
    // Gone there and back, it came from nowhere but itself.
    ...(from !== undefined && from !== address && { via: from }),
    ...rest,
    ...(address && { [at]: address }),
  };
}

/** A layout's props and keys that name a resource, by its address or its `id`. */
const NAMES =
  /^(?:annotations|canvasId|defaultCanvasId|defaultManifestId|iiifContent|manifestId|resources?|target)$/;

/** A layout with each id it names changed, but in the resources it holds, and in its words. */
function following<T>(value: T, follow: Follow, key = ""): T {
  if (typeof value === "string")
    return NAMES.test(key) && !/^\s*\{/.test(value)
      ? (follow(value) as T)
      : value;
  if (Array.isArray(value))
    return value.map((each) => following(each, follow, key)) as T;
  if (!isRecord(value) || typeOf(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, each]) => [
      name,
      following(each, follow, name),
    ]),
  ) as T;
}

/**
 * The files a layout reads in a folder by their addresses, so already there, or to be: not
 * one it holds whole too, as a Root that names its Manifest does. `inside`, those that what
 * it holds whole `reads` there as well, as a Manifest does its annotations; or `all` it
 * names: what a reply is to, which reads nothing, but not the file an annotation has its own
 * number in, which is its page's, or was before it was put in this one.
 */
export const namedIn = (
  layout: Layout,
  folder: string,
  inside?: "reads" | "all",
): string[] =>
  [...namedBy(layout, (address) => isIn(address, folder), inside)].map(
    (address) => address.slice(folder.length),
  );

/** And of any files, wherever they are, those that `isOne` finds, by their addresses. */
function namedBy(
  layout: Layout,
  isOne: (address: string) => boolean,
  inside?: "reads" | "all",
): Set<string> {
  const { wholes } = wholesOf(layout);
  const held = new Set(wholes.map(idOf));
  const found = new Set<string>();
  const note = (id: string) => {
    const [address] = id.split(/[?#]/, 1);
    if (isOne(address) && !held.has(address)) found.add(address);
    return id;
  };
  following(layout, note);
  if (inside)
    for (const whole of wholes)
      referring(whole, note, (annotation) => {
        const own = idOf(annotation);
        return (id) => (inside === "reads" || id === own ? id : note(id));
      });
  return found;
}

/** A file there already, which the layout reads and holds no copy of. */
export type FileThere = Pick<
  PublishedFile,
  "path" | "type" | "annotations" | "annotated" | "opens"
> & { address: string };

/**
 * The files of a person's own that their layout only reads, as one brought back reads a set
 * too long to be held twice. Nothing is asked of them, as they may not be online yet: each
 * is annotations where the layout names it beside what it shows, and else what its name
 * says, as an export names one.
 */
export function filesThere(layout: Layout, folder: string): FileThere[] {
  const beside = new Set(
    annotationsGiven(layout).flatMap((each) =>
      typeof each === "string" ? [each.trim()] : [],
    ),
  );
  return namedIn(layout, folder)
    .filter((path) => /\.json$/i.test(path))
    .map((path) => {
      const address = folder + path;
      const [, stem] = /^([a-z]+)(?:-\d+)?\.json$/.exec(path) ?? [];
      const type = beside.has(address)
        ? "AnnotationPage"
        : Object.keys(TYPE_FILES).find((each) => TYPE_FILES[each] === stem);
      const annotations = type === "AnnotationPage";
      return {
        path,
        ...(type && { type }),
        annotations,
        annotated: annotations,
        opens: true,
        address,
      };
    });
}

/** The file in a folder that an id is of, or is in: `annotations.json` of `…/annotations.json#3`. */
const fileIn = (id: string | undefined, folder: string) => {
  const [address] = (id ?? "").split(/[?#]/, 1);
  const name = address.startsWith(folder) ? address.slice(folder.length) : "";
  return /^[a-z\d][\w.-]{0,58}\.json$/i.test(name) && name !== LAYOUT_FILE
    ? name
    : undefined;
};

/** The file an annotation is in, and each it says it was in before (`via`). */
const filesOf = (annotation: Json) =>
  [idOf(annotation), ...cameFrom(annotation)].flatMap(
    (id) => id?.split("#", 1) ?? [],
  );

/** A page of annotations, and whose it is: what its file's name and its numbers go by. */
interface Had {
  /** The address it is at, or came from (`addressHad`). */
  had?: string;
  /** Whether that is a file of a person's own, or it has none yet. */
  own: boolean;
  /**
   * And where that is not in the folder, the same, as the set moved: its numbers come with
   * it. Not for a second page of what was one set, which is split off from it.
   */
  from?: string;
  /** Each file its annotations are in, or say they were (`via`). */
  been: ReadonlySet<string>;
}

/** Each page of annotations a layout holds, with whose it is and where it was. */
function hadsOf(
  wholes: readonly Json[],
  folder: string | undefined,
  isOwn: IsOwn,
): Map<Json, Had> {
  const pages = wholes.filter(isAnnotations).map((whole) => ({
    whole,
    had: addressHad(whole, folder, isOwn),
  }));
  // The one at an address is that set, before another with some of what was in it.
  const sets = new Map<string, Json>();
  for (const { whole, had } of pages)
    if (had && (!sets.has(had) || idOf(whole) === had)) sets.set(had, whole);
  return new Map(
    pages.map(({ whole, had }) => {
      const from =
        had && !isIn(had, folder) && sets.get(had) === whole ? had : undefined;
      return [
        whole,
        {
          had,
          own: had === undefined || isOwn(had),
          from,
          been: new Set(annotationsIn(whole).flatMap(filesOf)),
        },
      ];
    }),
  );
}

/**
 * Each file's name: the one its address has already, the one asked for, or its type's,
 * the first of a type with no number, so one added later leaves its address as it was.
 * None takes the name of a file the layout reads there (`read`), which it would replace
 * online: annotations kept at their address, and one more made beside them (2026-12-31).
 * Nor of one that is only named there, but by a page's own annotations: a page begun again,
 * its annotations each with the `id` it has online, is the page they are in. A person's own
 * from another place has its own file here again, where it was here before, and else keeps
 * the name it had there. None but that one, which says it was there before, takes the name
 * of a file that gave numbers here (`numbered`), each of which someone may have cited: tried
 * at another address, a set that had never been here took the file of the one there was, and
 * its numbers (2027-01-01). One begun again, with no address of its own, is taken for the
 * set it was, for the export to say so (`begunAgain`), but where the page has gone without
 * that file since, or to another place (`isPast`), as it stays online. Nor is a name before
 * one of those given to any: where there is an `annotations-2.json`, there was an
 * `annotations.json`, which may be online still, though the layout says nothing of it
 * (2027-01-01).
 */
function namesOf(
  wholes: readonly Json[],
  place: Place | undefined,
  there: readonly string[],
  read: readonly string[],
  hads: ReadonlyMap<Json, Had>,
  numbered: ReadonlyMap<string, Numbers>,
) {
  const names = new Map<Json, string>();
  // Of a page whose annotations are of two files here, neither where no more is known of it.
  const mixed = [...hads].flatMap(([whole, { had }]) =>
    had || !place
      ? []
      : filesNumbered(whole, place.folder).flatMap((each) => {
          const name = fileIn(each, place.folder);
          return name && !numbered.has(name) ? [name] : [];
        }),
  );
  const taken = new Set<string>([LAYOUT_FILE, ...there, ...mixed]);
  const mayTake = (whole: Json, name: string) => {
    const kept = numbered.get(name);
    if (kept === undefined || !place) return true;
    const address = place.folder + name;
    const { had, own, been } = hads.get(whole) ?? {};
    if (had === undefined) return !isPast(kept) && leftIn(kept).length > 0;
    if (isIn(had, place.folder)) return had === address;
    // A copy's annotations keep addresses of their own, and say nothing of the file's.
    return (
      own &&
      (lastOf(kept)
        ? been?.has(address)
        : whole.via !== undefined && isPast(kept))
    );
  };
  const take = (whole: Json, name: string | undefined, not = taken) => {
    if (!name || not.has(name) || names.has(whole)) return;
    if (!mayTake(whole, name)) return;
    names.set(whole, name);
    taken.add(name);
    not.add(name);
  };
  if (place) {
    for (const whole of wholes) {
      const id = idOf(whole);
      const name = fileIn(id, place.folder);
      if (id === place.folder + name) take(whole, name);
    }
    const held = new Set([...read, ...names.values()]);
    for (const [whole, { had }] of hads)
      take(whole, fileIn(had, place.folder), held);
    /*
     * One that was here before, as its annotations say (`via`), has its file again, whatever
     * that was called since: under the name it had elsewhere, it left the address that people
     * had to a file no change would reach. Of several with some of what was in one, it goes
     * to the one with the most, or, of as many, with the least besides: one mark put in
     * another set brought that set over two that were cited (2027-01-01).
     */
    const back = [...hads].flatMap(([whole, { had }]) => {
      if (had === undefined || isIn(had, place.folder)) return [];
      const annotations = annotationsIn(whole);
      const counts = new Map<string, number>();
      for (const each of annotations) {
        // Each says where it was in the order it was there, so the last is where it left.
        const name = [...cameFrom(each), idOf(each)]
          .flatMap((id) => fileIn(id, place.folder) ?? [])
          .at(-1);
        if (name && numbered.has(name))
          counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      return [...counts].map(([name, count]) => ({
        whole,
        name,
        count,
        besides: annotations.length - count,
      }));
    });
    back.sort((a, b) => b.count - a.count || a.besides - b.besides);
    for (const { whole, name } of back) take(whole, name);
  }
  const stemOf = (whole: Json) => TYPE_FILES[typeOf(whole) ?? ""] ?? "resource";
  const first = wholes.find((each) => isAnnotations(each) && !names.has(each));
  // `…/manifest.json` names the Manifest's own file, where there is one, and not theirs.
  if (
    first &&
    !wholes.some(
      (each) => !isAnnotations(each) && `${stemOf(each)}.json` === place?.file,
    )
  )
    take(first, place?.file);
  if (place)
    for (const [whole, { from, own }] of hads)
      if (from && own) take(whole, fileIn(from, besides(from)));
  // Each type's count goes on from one file to the next, as there may be many of it.
  const counts = new Map<string, number>();
  const last = new Map<string, number>();
  for (const each of numbered.keys()) {
    const [, stem, count = "1"] =
      /^([a-z-]+?)(?:-([1-9]\d?))?\.json$/.exec(each) ?? [];
    if (stem) last.set(stem, Math.max(last.get(stem) ?? 0, Number(count)));
  }
  for (const whole of wholes)
    while (!names.has(whole)) {
      const stem = stemOf(whole);
      const count = (counts.get(stem) ?? 0) + 1;
      counts.set(stem, count);
      const name = `${stem}${count > 1 ? `-${count}` : ""}.json`;
      if (numbered.has(name) || count > (last.get(stem) ?? 0))
        take(whole, name);
    }
  return names;
}

/** The props a Root's or a Viewer's Manifest is named by, over what is shown. */
const MANIFEST_IDS = ["manifestId", "defaultManifestId"] as const;

/**
 * The Manifest a layout is of, where what it says leaves no doubt: what its Root or its
 * Viewer names, one it holds whole, or what a content state opens. An address alone may
 * be a Collection's.
 */
function manifestOf(layout: Layout) {
  const own = isViewer(layout) ? layout.viewer.props : layout.root;
  for (const name of MANIFEST_IDS) {
    const id = own && own[name];
    if (typeof id === "string" && id) return id;
  }
  const whole = wholeOf(layout.resource);
  return whole
    ? typeOf(whole) === "Manifest"
      ? idOf(whole)
      : undefined
    : manifestOpened(layout.resource);
}

/** Each resource a layout holds whole, once: annotations first. */
function wholesOf(layout: Layout) {
  // The same one given twice, in two Roots side by side say, is one file.
  const keys = new Map<string, Json>();
  const shown = new Set<Json>();
  withWholes(layout, (whole, beside) => {
    const key = JSON.stringify(whole);
    if (!keys.has(key)) keys.set(key, whole);
    if (!beside) shown.add(keys.get(key)!);
    return whole;
  });
  return {
    keys,
    shown,
    wholes: [...keys.values()].sort(
      (a, b) => Number(isAnnotations(b)) - Number(isAnnotations(a)),
    ),
  };
}

/**
 * The address to read before a layout's annotations can say where they are: the work's,
 * where one of them names no Manifest, nor does the layout, and it may be a Manifest's
 * or a Collection's. Nothing, for nearly every layout: a preview's annotations say it.
 */
export function workUnnamed(layout: Layout): string | undefined {
  if (manifestOf(layout)) return undefined;
  const unplaced = wholesOf(layout).wholes.some(
    (whole) =>
      isAnnotations(whole) &&
      annotationsIn(whole).some((each) => isUnplaced(each, NONE)),
  );
  return unplaced ? addressOf(layout.resource) : undefined;
}

/**
 * The files a layout's own resources are published as, and the layout with what they are
 * once they are. With no place, each is as it was given. `manifest` is the layout's work,
 * where it was read and found to be one (`workUnnamed`).
 */
export function published(
  layout: Layout,
  place?: Place,
  manifest = manifestOf(layout),
): Published {
  const { keys, shown, wholes } = wholesOf(layout);
  const isOwn = ownFiles(layout, place);
  const hads = hadsOf(wholes, place?.folder, isOwn);
  // What the layout keeps of the files of theirs that are there, by their names.
  const numberedHere = new Map(
    Object.entries(layout.numbered ?? {}).flatMap(([address, kept]) => {
      const name = place && fileIn(address, place.folder);
      return name && address === place.folder + name ? [[name, kept]] : [];
    }),
  );
  const there = place ? namedIn(layout, place.folder, "all") : [];
  const names = namesOf(
    wholes,
    place,
    there,
    place ? namedIn(layout, place.folder) : [],
    hads,
    numberedHere,
  );
  /*
   * The Manifest the layout is of: one it holds whole with no id is named by where its file
   * will be, or its annotations said nothing of it until it was exported again (2026-12-31).
   */
  const work = keys.get(JSON.stringify(wholeOf(layout.resource)));
  const within =
    manifest ??
    (place && work && typeOf(work) === "Manifest" && !idOf(work)
      ? place.folder + names.get(work)!
      : undefined);
  const held = wholes.flatMap((whole) => [whole, ...structuresIn(whole)]);
  const known = new Map(
    // Canvases last, so an id one shares with an annotation is the Canvas's.
    [
      ...held.filter((each) => !isContainer(each)),
      ...held.filter(isContainer),
    ].flatMap((each) => {
      const [id, type] = [idOf(each), typeOf(each)];
      return id && type ? [[id, type] as const] : [];
    }),
  );
  // What it shows by an address nobody read, which may be another Manifest's.
  const unread = [layout.resource, ...(layout.resources ?? [])].flatMap(
    (each) => addressOf(each) ?? [],
  );
  const placed = (whole: Json) =>
    isAnnotations(whole) ? placedAll(whole, within, known, unread) : whole;
  // The Manifests its annotations are on, by the ids they have in the layout.
  const on = new Set(
    wholes
      .filter(isAnnotations)
      .flatMap((each) => manifestsNamed(placed(each))),
  );
  /** Whether a Manifest named is anywhere to be read: none here is, with no place. */
  const here = new Set(wholes.map(idOf));
  const readable = (id: string) =>
    isWebAddress(id) &&
    !standsIn(id, place?.folder) &&
    (Boolean(place) || !here.has(id));
  const fileOf = (whole: Json, json: Json, address?: string) => {
    const annotations = isAnnotations(whole);
    const each = annotations ? annotationsIn(json) : [];
    const opens =
      !annotations ||
      manifestsNamed(json).some(readable) ||
      each.some((one) => isFor(one, /georeferencing/));
    return {
      path: names.get(whole)!,
      type: typeOf(whole),
      annotations,
      annotated: hasAnnotations(whole),
      opens,
      unplaced: each.some((one) => {
        // One on a whole Canvas can't say it in Presentation 2, and needn't where others do.
        if (opens && typeof one.on === "string" && !one.on.includes("#"))
          return false;
        const named = manifestNamed(one);
        return named ? !readable(named) : isUnplaced(one, known, within);
      }),
      needed: !annotations && on.has(idOf(whole) ?? ""),
      shown: shown.has(whole),
      ...(annotations &&
        !address &&
        isPublished(idOf(whole)) && { named: idOf(whole) }),
      json,
      ...(address && { address }),
    };
  };
  if (!place || (!wholes.length && !layout.numbered))
    return {
      layout,
      byAddress: layout,
      files: wholes.map((whole) => fileOf(whole, asFile(placed(whole)))),
      off: [],
    };

  const { folder } = place;
  const addressAt = (whole: Json) => folder + names.get(whole)!;
  /** Whether one given whole is known by an id its file's address cannot take the place of. */
  const keepsId = (whole: Json) =>
    imageServiceOf(whole) !== undefined ||
    (isContainer(whole) && isPublished(idOf(whole), folder));
  /*
   * Each file's own moves: its address, the ids of what it holds, and the numbers of its
   * annotations, which two pages may each have begun at 1. All of them together are the
   * layout's, and every file's where it has none of its own.
   */
  const every = new Map<string, string>();
  const together = (own: Map<string, string>) => {
    for (const [from, to] of own) if (!every.has(from)) every.set(from, to);
  };
  // Each address taken, and what an earlier export gave: one added since takes neither.
  const used = new Set<string>([
    ...wholes.map(addressAt),
    ...held.flatMap((each) => {
      const id = idOf(each);
      return id?.startsWith(folder) ? [id] : [];
    }),
  ]);
  // How many have come to the same words, so that the next is not counted from the first.
  const alike = new Map<string, number>();
  const moves = new Map(
    wholes.map((whole) => {
      const address = addressAt(whole);
      const own = new Map<string, string>();
      const id = idOf(whole);
      if (id && !keepsId(whole)) own.set(id, address);
      // One that moved takes its numbers with it, though it was begun again with no id.
      const { from } = hads.get(whole) ?? {};
      if (from) own.set(from, address);
      for (const each of structuresIn(whole)) {
        const from = idOf(each);
        if (!from || own.has(from) || from.startsWith(folder)) continue;
        if (!standsIn(from) && !givenBefore(each, id)) continue;
        // An annotation of a page's own is numbered below, in the order it is in.
        if (isAnnotations(whole) && typeOf(each) === "Annotation") continue;
        const words = wordsOf(from, id);
        const to = isContainer(each) ? folder + words : `${address}#${words}`;
        let next = to;
        while (used.has(next)) {
          const count = (alike.get(to) ?? 1) + 1;
          alike.set(to, count);
          next = `${to}-${count}`;
        }
        used.add(next);
        own.set(from, next);
      }
      together(own);
      return [whole, own] as const;
    }),
  );
  /*
   * Then each annotation's number, once its page's address is known, which a reply to it
   * says too. The last given is kept with the layout, for the next export to go on from, by
   * the address of the file, as a person's pages each have an `annotations.json`.
   */
  const last: Record<string, Numbers> = { ...layout.numbered };
  const addresses = new Map(every);
  const sets = [...hads].map(([whole, { from }]) => {
    const follow = followed(moves.get(whole)!, addresses);
    const each = annotationsIn(whole).map((one) => {
      const id = idOf(one);
      const now = isPublished(id, folder) ? follow(id) : undefined;
      return { id, now: isPublished(now, folder) ? now : undefined, one };
    });
    return { whole, from, each };
  });
  /**
   * The numbers left in the file of a set that is two here, for the one of them that came
   * after it (`from`), and had no file here before: that one is without all that this one
   * `has` of what the set was given. Moved as it was told to be, a long set a half at a
   * time, the second was said to be without the first half (2027-01-01).
   */
  const apartFrom = (has: Runs, from: string | undefined, given: number) => {
    const first =
      from && layout.numbered?.[folder + fileIn(from, besides(from))];
    const before = without(allTo(given), without(allTo(given), has));
    return first && before.length && !without(before, goneOf(first)).length
      ? leftIn(first)
      : [];
  };
  // The highest number of each file there is, in another set of these since or not.
  const reached = new Map<string, number>();
  for (const { now } of sets.flatMap(({ each }) => each)) {
    const [at, fragment] = (now ?? "").split("#");
    reached.set(at, Math.max(reached.get(at) ?? 0, numberOf(fragment)));
  }
  const numbers = new Map(
    sets.map(({ whole, from, each }) => {
      const own = moves.get(whole)!;
      const address = addressAt(whole);
      const given = last[address];
      const kept = given ?? (from === undefined ? from : last[from]);
      const { ids, highest, anew } = numbersIn(
        whole,
        keptIds(each, address, kept, lastOf(given), (id) =>
          Boolean(id.startsWith(folder) || isOwn(fileNumbered(id))),
        ),
        address,
        Math.max(lastOf(kept), reached.get(address) ?? 0),
      );
      const has = runsOf(ids.flatMap((id) => numberAt(address, id) || []));
      last[address] = keptAs(highest, without(allTo(highest), has));
      each.forEach(({ id }, at) => {
        if (id && !own.has(id) && known.get(id) === "Annotation")
          own.set(id, ids[at]);
      });
      together(own);
      // Said of it where nothing says the last that was given there.
      const after =
        kept === undefined &&
        each.some(({ id }) => id?.startsWith(`${address}#`))
          ? reached.get(address)
          : undefined;
      // And what it is without now, that nothing says it was without before.
      const gone = goneOf(kept);
      const missing = without(
        without(without(allTo(after ?? lastOf(kept)), has), gone),
        given === undefined ? apartFrom(has, from, lastOf(kept)) : [],
      );
      // One put back from another set says that it was here, and any other only has the number.
      const again = ids.flatMap((id, at) => {
        const number = numberAt(address, id);
        return isAmong(gone, number) && !cameFrom(each[at].one).includes(id)
          ? [number]
          : [];
      });
      return [
        whole,
        {
          ids,
          anew,
          after,
          missing: severalOf(missing),
          again: severalOf(runsOf(again)),
        },
      ] as const;
    }),
  );
  /*
   * And each file the page has gone without since, which stays online as it was: of this
   * folder, one it neither holds nor reads; of another, where the page was before, one that
   * did not come with it, nor all that was left in it, in another set here. It is said once
   * of the page in each place: a page that went to another address, and was without its
   * annotations there, had them still at the first, and when it came back, no word said that
   * they were to go (2027-01-01).
   */
  const still = new Set([
    ...wholes.map(addressAt),
    ...namedBy(layout, (address) => Object.hasOwn(last, address), "reads"),
  ]);
  const came = new Set([...hads.values()].map(({ had }) => had));
  /** The numbers of each file that annotations here have. */
  const numbersHere = new Map<string, number[]>();
  for (const { id } of sets.flatMap(({ each }) => each)) {
    const [address, fragment] = (id ?? "").split("#");
    const number = numberOf(fragment);
    if (!number) continue;
    const others = numbersHere.get(address);
    if (others) others.push(number);
    else numbersHere.set(address, [number]);
  }
  const isHere = (address: string, kept: Numbers) =>
    came.has(address) ||
    (lastOf(kept) > 0 &&
      !without(leftIn(kept), runsOf(numbersHere.get(address) ?? [])).length);
  const off: string[] = [];
  for (const [address, kept] of Object.entries(last)) {
    const named = fileIn(address, folder) ?? "";
    const name = address === folder + named ? named : undefined;
    const since = sinceOf(kept);
    if (still.has(address)) {
      // One it reads here again is on the page again, with all it had.
      if (name) last[address] = keptAs(lastOf(kept), goneOf(kept));
      continue;
    }
    const isLost = name ? since !== "off" : !since && !isHere(address, kept);
    if (isLost && (leftIn(kept).length || !lastOf(kept)))
      off.push(name ?? address);
    last[address] = keptAs(
      lastOf(kept),
      goneOf(kept),
      name ? "off" : (since ?? "away"),
    );
  }

  /*
   * On one of several Manifests here, an annotation's Canvas goes where that Manifest's
   * did, as two made in a conversation may each have a "canvas/1".
   */
  const movesOf = new Map(
    wholes
      .filter((each) => !isAnnotations(each))
      .map((each) => [idOf(each), moves.get(each)!]),
  );
  const written = new Map<Json, PublishedFile>();
  for (const whole of wholes) {
    const address = addressAt(whole);
    const own = moves.get(whole)!;
    const follow = followed(own, every);
    const moved = referring(placed(whole), follow, (annotation) => {
      const within =
        isAnnotations(whole) && movesOf.get(manifestNamed(annotation));
      return within ? followed(own, within, every) : follow;
    });
    const given = numbers.get(whole);
    const json = given ? numbered(whole, moved, given.ids, folder) : moved;
    const at = keepsId(whole) ? undefined : address;
    const set = hads.get(whole);
    const from = set?.own ? undefined : set?.had;
    written.set(whole, {
      ...fileOf(whole, asFile(json, at, from), address),
      ...(given?.anew && { anew: true }),
      ...(given?.missing.length && { missing: given.missing }),
      ...(given?.after && { after: given.after }),
      ...(given?.again.length && { again: given.again }),
      ...(from && { from }),
      ...(set?.own && set.from && { moved: set.from }),
    });
  }

  // The layout's own words for a Canvas or a place go where their ids went.
  const followedLayout = {
    ...following(layout, followed(every)),
    ...(Object.keys(last).length > 0 && { numbered: last }),
  };
  const fileFor = (whole: Json) =>
    written.get(keys.get(JSON.stringify(whole)) ?? whole);
  return {
    layout: withWholes(
      followedLayout,
      (whole) => fileFor(whole)?.json ?? whole,
    ),
    byAddress: withWholes(
      followedLayout,
      (whole) => fileFor(whole)?.address ?? whole,
    ),
    files: [...written.values()],
    off,
  };
}

/** Whether an id is an address somebody published something at, a person's own among them. */
const isPublished = (id: string | undefined, folder?: string): id is string =>
  id !== undefined && isWebAddress(id) && !standsIn(id, folder);

/**
 * Whether an id in a person's own folder is at nothing there: every annotation an export
 * puts there is in a file, and its id says where in it. A model that writes a page for a
 * place makes up others (`…/corozal/annotations/1`), which nothing answers, and nothing
 * came from.
 */
const isNowhere = (id: string, folder: string) =>
  id.startsWith(folder) && !/\.json#./i.test(id.slice(folder.length));

/**
 * The number Clover gave an annotation in a page made in a conversation, or in one brought
 * to it from online (`mcp/src/places.ts`).
 */
function numberThere(page: string | undefined, id = "") {
  const made = page?.startsWith("urn:clover-mcp:")
    ? page
    : "urn:clover-mcp:conversation";
  if (!id.startsWith(made)) return 0;
  return Number(/^:([1-9]\d{0,5})$/.exec(id.slice(made.length))?.[1] ?? 0);
}

/** The last number given in a file, of what a layout keeps of it. */
const lastOf = (kept: Numbers | undefined) =>
  (typeof kept === "object" ? kept.last : kept) ?? 0;

/** And those it is without. */
const goneOf = (kept: Numbers | undefined) =>
  runsOf((typeof kept === "object" && kept.without) || []);

/** And whether the page has gone without it since (`off`), or to another place (`away`). */
type Since = "off" | "away";
const sinceOf = (kept: Numbers | undefined): Since | undefined =>
  typeof kept === "object"
    ? kept.off
      ? "off"
      : kept.away
        ? "away"
        : undefined
    : undefined;

/** Whether the page has it no more, for either reason, and it is online still. */
const isPast = (kept: Numbers | undefined) => sinceOf(kept) !== undefined;

/** What a layout keeps of a file, in as few words as say it. */
function keptAs(last: number, gone: Runs, since?: Since): Numbers {
  return gone.length || since
    ? {
        last,
        ...(gone.length > 0 && { without: severalOf(gone) }),
        ...(since && { [since]: true }),
      }
    : last;
}

/** Every number to the last given. */
const allTo = (last: number): Runs => (last > 0 ? [[1, last]] : []);

/** Those a file has left, of all it gave: what the layout has not said are gone. */
const leftIn = (kept: Numbers | undefined) =>
  without(allTo(lastOf(kept)), goneOf(kept));

/** The address something an annotation came from is at, as its `via` says it: by itself, or as an `id`. */
const addressIn = (source: unknown) =>
  typeof source === "string"
    ? source
    : isRecord(source)
      ? idOf(source)
      : undefined;

/** Each address an annotation says it has had before (`via`). */
const cameFrom = ({ via }: Json) =>
  listOf(via).flatMap((each) => addressIn(each) ?? []);

/**
 * The id each of a page's annotations has already, and keeps, in the order they are in: its
 * number at the page's own address, or its address somewhere else, where that is nobody's
 * here to change. Nothing for one that is to have the next number. `now` is its id with the
 * page's own address followed to where it goes, `kept` what the layout has of its numbers,
 * and `given` the last that was given at this address itself.
 *
 * A number there is its own where its `id` says so; or where it says it came from there
 * (`via`), put in another set, or taken to another place, and back; or where its whole set
 * came from another place, and brought the number with it, which no other has had here. One
 * added in that place has a number that another had here: the mast was cited by it, and then
 * it was the flag's (2027-01-01).
 */
function keptIds(
  each: readonly { id?: string; now?: string; one: Json }[],
  address: string,
  kept: Numbers | undefined,
  given: number,
  isTheirs: (id: string) => boolean,
): (string | undefined)[] {
  const here = `${address}#`;
  const numberHere = (id: string) => numberAt(address, id);
  const taken = new Set<string>();
  const ids = each.map(({ id }) => {
    if (!id?.startsWith(here) || taken.has(id)) return undefined;
    taken.add(id);
    return id;
  });
  return each.map(({ now = "", one }, at) => {
    const said = [
      ...cameFrom(one).filter((id) => numberHere(id) <= lastOf(kept)),
      ...(numberHere(now) > given ? [now] : []),
    ].find((id) => numberHere(id) && !taken.has(id));
    if (ids[at] || !said)
      return ids[at] ?? (now && !isTheirs(now) ? now : undefined);
    taken.add(said);
    return said;
  });
}

/**
 * The id of each of a page's annotations, in the order they are in: the one it keeps
 * (`kept`), else the page's own address and the next number after the last there has been
 * (`before`), which may be one that has been taken out since. One published somewhere else
 * keeps the id it has, but a second of the same. One made in a conversation keeps the number
 * it has there, past those given: with the first of three taken out and the rest exported
 * again, the second took its address, which had been cited (2026-12-31), and so did the
 * second of two added to a page that was online (2027-01-01).
 */
function numbersIn(
  whole: Json,
  kept: readonly (string | undefined)[],
  address: string,
  before: number,
) {
  const own = `${address}#`;
  let highest = before;
  const page = idOf(whole);
  const made = annotationsIn(whole).map((each) =>
    numberThere(page, idOf(each)),
  );
  const numbered = kept.map((id, at) => {
    if (id || made[at] <= before) return id;
    highest = Math.max(highest, made[at]);
    return own + made[at];
  });
  const seen = new Set<string>();
  const ids = numbered.map((id) => {
    const said = id && !seen.has(id) ? id : `${own}${++highest}`;
    seen.add(said);
    return said;
  });
  return {
    ids,
    highest,
    anew: highest > before && !kept.some((id) => id?.startsWith(own)),
  };
}

/**
 * A page's annotations, each by its number there. One that was published somewhere else
 * says where it came from (`via`, the Web Annotation model's word for it), as it may be
 * someone else's: each address it has had but the one it has, as one that went to another
 * site, and then to another set there, had only the first to go back to (2027-01-01). What
 * it says of that already is kept as it says it.
 */
function numbered(
  whole: Json,
  json: Json,
  ids: readonly string[],
  folder: string,
) {
  const before = annotationsIn(whole).map(idOf);
  let at = 0;
  return withAnnotations(json, (annotation) => {
    const [own, from] = [ids[at], before[at]];
    at += 1;
    const { via: said, ...rest } = annotation;
    delete rest.id;
    delete rest["@id"];
    const came = new Map(
      listOf(said).map((each) => [addressIn(each) ?? each, each]),
    );
    if (
      isPublished(from, folder) &&
      !isNowhere(from, folder) &&
      !came.has(from)
    )
      came.set(from, from);
    came.delete(own);
    const via = [...came.values()];
    return {
      [annotation["@type"] ? "@id" : "id"]: own,
      ...rest,
      ...(via.length > 0 && { via: via.length > 1 ? via : via[0] }),
    };
  });
}
