import type { Presentation4Collection, Manifest } from "./presentation";
import { followable } from "./followable";
import { selectSequence } from "./selectors";
import { type LanguageMapLike, hrefLangOf, localize } from "./value";
import { paintedBodies } from "./painted-bodies";
import { asArray } from "../lib/asArray";
import type { ThumbnailSource } from "./thumbnail";

/**
 * What `Items` shows: light models of a Manifest's views or a Collection's members, never
 * the resources themselves, so a long sequence costs a few fields per item.
 *
 * Memoized on the resource object, as the selectors are.
 */

export interface ItemPart {
  id: string;
  type: string;
  label?: LanguageMapLike;
  /** The resource, for a thumbnail and for `renderItem`. */
  resource: unknown;
  /** Seconds, for video and sound. */
  duration?: number;
  /** What it mostly paints: `Image`, `Video`, `Audio` (`Sound` in Presentation 3) or `Model`. */
  media?: string;
  /**
   * Its picture, where it is not the resource's own: a region of its Canvas (a content
   * state's target, Cookbook 0540). Null for none.
   */
  source?: ThumbnailSource | null;
}

export interface ItemModel {
  /** The first Canvas of a view, or a member's id. What selecting it goes to. */
  id: string;
  /** A Canvas view: one Canvas, or a spread. A member: itself. */
  parts: ItemPart[];
  label?: LanguageMapLike;
  summary?: LanguageMapLike;
  /** A member's date for navigation, as written (Cookbook 0318). */
  navDate?: string;
  /** Where a link to a member goes: its `homepage`, else its id. */
  href?: string;
  /** That homepage's own language, where its `language` gives one. */
  hrefLang?: string;
}

type Json = Record<string, any>;

/** The kind of content a Canvas paints first: `Image`, `Video` or `Sound`. */
function paintedType(container: Json): string | undefined {
  return paintedBodies(container).find(({ body }) => body.type)?.body.type;
}

function part(resource: Json): ItemPart {
  const media =
    paintedType(resource) ??
    (resource.type === "Timeline" ? "Sound" : undefined);
  return {
    id: resource.id,
    type: resource.type,
    label: resource.label,
    resource,
    duration: Number(resource.duration) || undefined,
    media,
  };
}

const viewItems = new WeakMap<Manifest, ItemModel[]>();

/** One item per view: a Canvas, or a spread of two. */
export function itemsOfManifest(manifest: Manifest | null): ItemModel[] {
  if (!manifest) return [];
  let items = viewItems.get(manifest);
  if (!items) {
    const { canvases, views } = selectSequence(manifest);
    items = views.map((view) => {
      const parts = view.map((index) => part(canvases[index] as Json));
      return {
        id: parts[0].id,
        parts,
        // A spread is named by its pages: "Frontispiece – Title page".
        label:
          parts.length === 1
            ? parts[0].label
            : {
                none: [
                  parts
                    .map((p) => localize(p.label).text)
                    .filter(Boolean)
                    .join(" – "),
                ],
              },
      };
    });
    viewItems.set(manifest, items);
  }
  return items;
}

const memberItems = new WeakMap<object, ItemModel[]>();

/**
 * One item per Manifest or Collection in a Collection, linking to each: to its homepage,
 * else to its own address, by a scheme Clover follows (`followable`). A member with
 * neither has nowhere to link, nor an address Clover could open, and is left out.
 */
export function itemsOfCollection(
  collection: Presentation4Collection | null,
): ItemModel[] {
  if (!collection) return [];
  let items = memberItems.get(collection);
  if (!items) {
    items = (asArray(collection.items) as Json[]).flatMap((member) => {
      if (!member?.id) return [];
      const page = asArray(member.homepage)[0] as Json | undefined;
      const homepage = followable(page?.id);
      const href = homepage ?? followable(member.id);
      if (!href) return [];
      return [
        {
          id: member.id,
          parts: [part(member)],
          label: member.label,
          summary: member.summary,
          ...(typeof member.navDate === "string"
            ? { navDate: member.navDate }
            : {}),
          href,
          // The page's language, where the link is to its homepage.
          ...(homepage && hrefLangOf(page)
            ? { hrefLang: hrefLangOf(page) }
            : {}),
        },
      ];
    });
    memberItems.set(collection, items);
  }
  return items;
}
