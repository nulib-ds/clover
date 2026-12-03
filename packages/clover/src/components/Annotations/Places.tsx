import React from "react";

import { PlaceGlyph } from "../../ui/glyphs/Place";
import { overlayItems } from "../Map/overlayItems";
import { canvasGeoreferences, georeferencesOf } from "../../core/geo";
import type { Manifest } from "../../core/presentation";
import type { ThumbnailSource } from "../../core/thumbnail";
import { type LocalizedValue, localize } from "../../core/value";
import type { CloverRequest } from "../../core/request";
import { languageProps } from "../../i18n/direction";
import { EntryPicture } from "../../ui/EntryPicture";
import { pointedAt, radioPick } from "../../ui/radioPick";
import { useUniqueId } from "../../ui/useUniqueId";

/**
 * The georeferenced images of the Root's resource (Georeference Extension annotations), as
 * Annotations lists them: under their Canvas with its annotations, as every annotation is
 * listed, by sheet, never by the page it was published on or what it is for (Mat,
 * 2026-11-16: "make it so georeferencing annotations are handled by Page on other items.
 * don't categorize these annotations differently", then "don't organize by motivation.
 * always just organize by sheet"; listed first, apart, under no title, from 2026-11-13).
 * Each is named and pictured as the Map's own list names and pictures it
 * (`overlayItems`): by its label, its picture the map it is, with the map control's pin
 * over its corner ("do leave the map … map icon"). Places (`navPlace`, a property of a
 * resource, never an annotation) are About's (`Panel/NavPlaces`), and an annotation's own
 * place is listed with its annotation.
 *
 * A press on one asks the Body for the Root's map, filling it, framed on that one
 * (`clover.place`); one on another Canvas goes there first. Its own module, loaded only
 * where the Root has a georeference, with their reader (`core/geo.ts`).
 */

/** A georeferenced image, as Annotations lists it: keyed as the map's list keys it. */
export interface Place {
  /** `overlay-<id>`, as the map's list keys it, and as `clover.place` asks for it. */
  key: string;
  /** Its annotation's id: what the Root's highlight names, so its map outlines it. */
  overlay: string;
  /** The Canvas it is on. */
  canvasId: string;
  name: LocalizedValue;
  picture: ThumbnailSource | null | undefined;
}

/**
 * The resource's georeferenced images, in the Manifest's order, each with its Canvas, so
 * Annotations lists it there. Those it cannot lay on a map (`readGeoreference`) are left
 * out, as the map leaves them out.
 */
export function placesOf(
  manifest: Manifest | null,
  language: string | undefined,
  untitled: (number: number) => LocalizedValue,
): Place[] {
  return listPlaces(georeferencesOf(manifest), language, untitled);
}

/**
 * The georeferenced images of the Canvases shown, as the Canvas's annotations menu lists
 * them under their Canvas, keyed as the Annotations section keys them.
 */
export function placesOfCanvases(
  canvases: ReadonlyArray<Record<string, any>>,
  language: string | undefined,
  untitled: (number: number) => LocalizedValue,
): Place[] {
  return listPlaces(canvases.flatMap(canvasGeoreferences), language, untitled);
}

function listPlaces(
  overlays: ReturnType<typeof georeferencesOf>,
  language: string | undefined,
  untitled: (number: number) => LocalizedValue,
): Place[] {
  if (!overlays.length) return [];
  return overlayItems(
    overlays,
    language,
    (index) => untitled(index + 1),
    "overlay-",
  ).flatMap((item, index): Place[] => {
    const { id, canvasId } = overlays[index];
    if (!canvasId) return [];
    return [
      {
        key: item.id,
        overlay: id,
        canvasId,
        name: localize(item.label, language),
        picture: (item.parts[0] as { source?: ThumbnailSource | null }).source,
      },
    ];
  });
}

/**
 * A georeferenced image's picture and name, as the Annotations section and the Canvas's
 * annotations menu show it: its picture, the map it is, with the map control's pin over
 * its corner (Mat, 2026-11-13: "overlay map icon in corner of thumbnail"), decorative, as
 * the entry says it is on the map; then its name.
 */
export function PlaceContent({
  place,
  request,
  nameId,
}: {
  place: Place;
  request?: CloverRequest;
  /** An id for its name, where a radio beside it is named by it. */
  nameId?: string;
}) {
  return (
    <>
      <span className="clover-annotations-place-picture">
        <EntryPicture source={place.picture} request={request} />
        <svg
          className="clover-annotations-place-glyph"
          viewBox="0 0 512 512"
          aria-hidden="true"
          focusable="false"
        >
          <PlaceGlyph />
        </svg>
      </span>
      <div className="clover-annotations-body clover-cue-text">
        <span
          id={nameId}
          className="clover-annotations-text"
          {...languageProps(place.name.lang)}
        >
          {place.name.text}
        </span>
      </div>
    </>
  );
}

/**
 * One georeferenced image in the list, as an annotation is: pressed anywhere to show it on
 * the map, and a radio of the list's group, out of sight, named by the image's name and
 * saying, before it is chosen, that it opens the map ("Find on the map", `onMap`; WCAG
 * 3.2.2). Shown as it is picked (a press, Space or Enter), never on an arrow key's move,
 * which only moves to it, as the Canvas's annotations menu has it; checked while the map
 * shows it (`asked`), and picked again, asked for again.
 */
export function PlaceEntry({
  place,
  name,
  onMap,
  asked,
  pointed,
  request,
  onAsk,
  onHighlight,
}: {
  place: Place;
  /** The list's radio group. */
  name: string;
  /** The id of the words saying a choice opens the map. */
  onMap: string;
  /** The one the map shows (`clover.place`), checked as a picked annotation is. */
  asked: boolean;
  /** Pointed at, in the list or on the map. */
  pointed: boolean;
  request?: CloverRequest;
  onAsk: (place: Place) => void;
  onHighlight: (id: string | null) => void;
}) {
  const nameId = useUniqueId();
  return (
    <li
      className="clover-annotations-entry clover-annotations-place"
      data-entry={place.key}
      data-selected={asked}
      data-highlighted={pointed}
      // Pointed at, or in focus: the Root's, so its map outlines it.
      {...pointedAt(pointed, (on) => onHighlight(on ? place.overlay : null))}
      // A press anywhere on it; its radio is the keyboard's way in.
      onClick={(event) => {
        if ((event.target as Element).closest("a, button, input")) return;
        onAsk(place);
      }}
    >
      <input
        type="radio"
        name={name}
        aria-labelledby={nameId}
        aria-describedby={onMap}
        {...radioPick({ checked: asked, onPick: () => onAsk(place) })}
      />
      <PlaceContent place={place} request={request} nameId={nameId} />
    </li>
  );
}
