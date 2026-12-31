/*
 * Which work the Viewer displays, and who put it there.
 *
 * The app hands Clover what a tool returned and loads nothing itself. To know what is on
 * screen it gives Clover a `fetch` of its own (`request.fetch`) that lets every answer
 * through as it came and keeps the resources the Viewer shows among them, then reads the
 * Manifest's id from Clover's content state. So a resource is requested once, a content
 * state is followed wherever it leads, and the Viewer shows its own loading and errors.
 *
 * What is kept is what Clover's loader opens (`packages/clover/src/core/load.ts`), in
 * whichever version of IIIF it came (`src/iiif.ts`): Manifests and Collections, the pages
 * of a Collection that lists its members in pages, and what the Viewer may be given in a
 * Manifest's place, which it shows as a Manifest of its own making: a Canvas, Timeline or
 * Scene, annotations made apart from any Manifest, or an image service.
 */
import {
  asRecord,
  itemsOf,
  projectWork,
  resourceId,
  resourceType,
  type IIIFResource,
  type WorkSummary,
} from "../../src/iiif";

/**
 * How the displayed work came to be on screen:
 *
 * - `content`: it is the resource the Viewer was given.
 * - `collection-default`: the Viewer opened it as the Collection it was given, or one
 *   entered from it, loaded. Nobody chose it.
 * - `collection-selection`: someone moved to it within that Collection.
 * - `annotations`: the Viewer was given annotations, an AnnotationPage or an
 *   AnnotationCollection, and opened the Manifest their Canvas is part of to show them.
 */
export type DisplaySource =
  | "content"
  | "collection-default"
  | "collection-selection"
  | "annotations";

export type DisplayedWork = {
  work: WorkSummary;
  source: DisplaySource;
  /** With `annotations`: the annotations the Viewer was given. */
  annotations?: WorkSummary;
};

export type Displayed = {
  /** For Clover's `request.fetch`: the page's `fetch`, keeping what it sees pass. */
  fetch: typeof fetch;
  /** The Viewer shows this Manifest: its content state names it, or someone moved to it. */
  shows(manifestId: string): void;
  /**
   * The Viewer is in the Gallery template, which shows a grid of what it was given and
   * the Manifest its Root holds only as a cell is opened in its lightbox: `true` while
   * the grid is all that is on screen, `false` while the lightbox is open over it.
   */
  grid(shown: boolean): void;
  /**
   * What Clover says of what it was asked for (`clover-status-change`): it is `loading`,
   * it is `ready` and shown, or an `error` is shown in its place.
   */
  status(status: string): void;
  /**
   * The Viewer was given something else: forget what was kept. Given a resource itself,
   * and not its address, as an object or as JSON's text, there is nothing for Clover to
   * ask for, so it is kept here, unless it only names one, which Clover then asks for.
   */
  reset(content?: unknown): void;
};

/** Manifests kept at once, by id and by address: those someone moved through lately. */
const MOST_MANIFESTS = 48;
/** Collections kept at once: the one given, and those entered from it. */
const MOST_COLLECTIONS = 8;
/** Pages of a Collection's members kept at once: as many as Clover follows. */
const MOST_PAGES = 50;

/** Annotations made apart from any Manifest, as the content. */
const ANNOTATIONS = /^Annotation(Page|Collection)$/;

/**
 * What the Viewer shows where it is given in a Manifest's place: annotations, an image
 * service, or a Canvas, Timeline or Scene given itself.
 */
const STANDS_ALONE =
  /^(Annotation(Page|Collection)|ImageService\d|Canvas|Timeline|Scene)$/;

/** What a resource may be named as, where it is not given whole. */
const NAMED = /^(Manifest|Collection|Canvas|Timeline|Scene|Range)$/;

/**
 * Whether a resource is only named: Clover's loader follows it to what it names, and
 * what answers is kept in its turn. As the loader tells (`isContentState`,
 * `packages/clover/src/core/load.ts`): by its `id` and `type` with nothing of its own
 * listed, unless it is all its own address answers with and it says no more of where it
 * is found, which is then shown as it is. Presentation 2 names no resource this way.
 */
const onlyNamed = (resource: IIIFResource, addresses: string[]): boolean =>
  typeof resource.type === "string" &&
  NAMED.test(resource.type) &&
  typeof resource.id === "string" &&
  resource.id !== "" &&
  !resource.items &&
  !resource.first &&
  (!addresses.includes(resource.id) || Boolean(resource.partOf));

/** A IIIF resource asked for as Clover asks for one, or answered as JSON. */
const isJson = (response: Response, init: RequestInit | undefined): boolean => {
  const type = response.headers.get("content-type") ?? "";
  if (/^application\/(ld\+)?json\b/i.test(type)) return true;
  // A Manifest served as plain text, say: what was asked for decides.
  const accept = new Headers(init?.headers).get("accept") ?? "";
  return /\bapplication\/ld\+json\b/i.test(accept);
};

/**
 * What a Viewer was given, where it is a resource itself: as an object, or as JSON's
 * text, as a layout's code writes one given whole in the attribute that names what to
 * show. An address, or a content state as base64url, is none.
 */
const resourceIn = (content: unknown): IIIFResource | null => {
  if (typeof content !== "string")
    return asRecord(content) as IIIFResource | null;
  const text = content.trim();
  if (!text.startsWith("{")) return null;
  try {
    return asRecord(JSON.parse(text)) as IIIFResource | null;
  } catch {
    return null;
  }
};

const addressOf = (input: RequestInfo | URL): string =>
  typeof input === "string"
    ? input
    : input instanceof URL
      ? input.href
      : input.url;

/**
 * Keeps track of the displayed work, and tells `onChange` as it changes: null once the
 * Viewer has been given something else and nothing of it has loaded, and where it could
 * not show what it was asked for.
 */
export const trackDisplayed = (
  onChange: (displayed: DisplayedWork | null) => void,
  fetcher: typeof fetch = (input, init) => fetch(input, init),
  /** Told of each resource read, and the addresses that answered with it. */
  onRead: (resource: unknown, addresses: string[]) => void = () => undefined,
): Displayed => {
  const manifests = new Map<string, IIIFResource>();
  let collections: IIIFResource[] = [];
  /** A Collection's members a page at a time, where it lists none of its own. */
  let pages: IIIFResource[] = [];
  /** The first resource to load that the Viewer shows: what it was given. */
  let given: IIIFResource | null = null;
  /** What was given stands in a Manifest's place (`standsAlone`). */
  let alone = false;
  /** A Collection has loaded since a Manifest was last shown: the next is its default. */
  let entered = false;
  let current: { id: string; source: DisplaySource } | null = null;
  /**
   * The Gallery's (`grid`): its grid, or a cell opened over it in the lightbox. Null in
   * every other template and layout, which show the Manifest the Root holds.
   */
  let gallery: "grid" | "open" | null = null;
  /** A Collection entered from the Gallery's lightbox: the grid behind it is its members. */
  let gridOf: IIIFResource | null = null;
  /** Clover says it has what it was last asked for shown. */
  let ready = false;
  /** An error is on screen, until Clover has something shown again. */
  let failed = false;
  let said = "";

  /** A Collection's own entry for a Manifest: all there is until the Manifest loads. */
  const member = (id: string): IIIFResource | undefined => {
    for (const holder of [...collections, ...pages]) {
      // A Collection in pages may come with its first.
      for (const list of [holder, asRecord(holder.first)]) {
        const found = itemsOf(list)?.find((item) => resourceId(item) === id);
        if (found) return found as IIIFResource;
      }
    }
    return undefined;
  };

  const resolve = (): DisplayedWork | null => {
    // In place of what the Viewer was asked for: nothing is displayed.
    if (failed) return null;
    /*
     * The Gallery's grid is of what the Viewer was given, or of a Collection entered from
     * its lightbox. The Manifest its Root holds behind the grid, such as a Collection's
     * first member, is not on screen until a cell opens it.
     */
    if (gallery === "grid" && gridOf) {
      const work = projectWork(gridOf);
      if (work) return { work, source: "collection-selection" };
    }
    if (current && gallery !== "grid") {
      const work = projectWork(manifests.get(current.id) ?? member(current.id));
      // Annotations the Viewer was given, on the Manifest their Canvas is part of.
      const annotations =
        work && given && ANNOTATIONS.test(resourceType(given))
          ? projectWork(given)
          : null;
      if (work && annotations)
        return { work, source: "annotations", annotations };
      if (work) return { work, source: current.source };
    }
    /*
     * Before a Manifest is open, what the Viewer was given is what it displays: a
     * Manifest or a Collection once it has answered, as it is then on its way to the
     * screen. What stands in a Manifest's place is said once Clover has it shown, since
     * it may be one Clover cannot show (annotations that name no Manifest, say).
     */
    if (alone && !ready) return null;
    const work = projectWork(given);
    return work ? { work, source: "content" } : null;
  };

  const report = () => {
    const displayed = resolve();
    const saying = displayed ? JSON.stringify(displayed) : "";
    if (saying === said) return;
    said = saying;
    onChange(displayed);
  };

  const keep = (resource: IIIFResource, addresses: string[]) => {
    // Nothing is displayed of it yet: what it names is, once that has answered.
    if (onlyNamed(resource, addresses)) return;
    const type = resourceType(resource);
    if (type === "Manifest") {
      // By its id, as a content state names it, and by where it was asked for.
      for (const key of new Set([resourceId(resource), ...addresses])) {
        if (!key) continue;
        // Asked for again, it is the latest.
        manifests.delete(key);
        manifests.set(key, resource);
      }
      for (const key of manifests.keys()) {
        if (manifests.size <= MOST_MANIFESTS) break;
        if (key !== current?.id) manifests.delete(key);
      }
    } else if (type === "Collection") {
      /*
       * Entered from the Gallery's lightbox, from a member Collection's cell or its
       * Panel: the first Collection since a Manifest was shown is the one entered, whose
       * members the grid behind the lightbox then shows. Any after it are on Clover's
       * way to that Collection's first Manifest.
       */
      if (gallery === "open" && !entered) gridOf = resource;
      collections = [...collections, resource].slice(-MOST_COLLECTIONS);
      entered = true;
    } else if (type === "CollectionPage") {
      pages = [...pages, resource].slice(-MOST_PAGES);
      report();
      return;
    } else if (given || !STANDS_ALONE.test(type)) {
      // What follows what was given (an image's sizes, a page of annotations) is its own.
      return;
    } else {
      alone = true;
    }
    given ??= resource;
    report();
  };

  return {
    fetch: async (input, init) => {
      const response = await fetcher(input, init);
      if (!response.ok || !isJson(response, init)) return response;
      try {
        // A copy is read, so Clover has the answer as it came.
        const resource: unknown = await response.clone().json();
        if (resource && typeof resource === "object") {
          onRead(resource, [addressOf(input), response.url]);
          keep(resource as IIIFResource, [addressOf(input), response.url]);
        }
      } catch {
        // Not JSON after all. Clover reads the same answer, and says so.
      }
      return response;
    },

    shows(manifestId) {
      // The same Manifest, as its view moves: nothing to say. Once it loads, `keep` says.
      // A Collection entered since opened on it again: the next one is someone's choice.
      if (current?.id === manifestId) {
        entered = false;
        return;
      }
      current = {
        id: manifestId,
        source: !collections.length
          ? "content"
          : entered
            ? "collection-default"
            : "collection-selection",
      };
      entered = false;
      report();
    },

    grid(shown) {
      const next = shown ? "grid" : "open";
      if (gallery === next) return;
      /*
       * A cell opened: what the lightbox shows is someone's choice. That includes the
       * Manifest the Root opened by default, which the first cell opens with nothing
       * more to load, and so with nothing more said of it. Pressed as the grid appears,
       * before that Manifest is said, it is as much a choice: the Collection behind it no
       * longer has a default to open. One entered by the press has its own, as it loads.
       */
      if (next === "open") {
        entered = false;
        if (current?.source === "collection-default")
          current = { ...current, source: "collection-selection" };
      }
      gallery = next;
      report();
    },

    status(status) {
      ready = status === "ready";
      if (ready) {
        failed = false;
      } else if (status === "error") {
        failed = true;
        // The member last shown is no longer: the next shown says so itself.
        current = null;
      }
      report();
    },

    reset(content) {
      manifests.clear();
      collections = [];
      pages = [];
      given = null;
      alone = false;
      entered = false;
      current = null;
      // Whether the Gallery's lightbox is open is the page's to say, not the content's.
      gridOf = null;
      ready = false;
      failed = false;
      const resource = resourceIn(content);
      if (resource) keep(resource, []);
      report();
    },
  };
};
