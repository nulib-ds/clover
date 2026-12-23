import React, { useLayoutEffect, useMemo, useRef } from "react";

import { JoinedNumbers } from "./JoinedNumbers";
import {
  type NumberPlace,
  clipUnder,
  numberPlaced,
  stackNumbers,
  useNumberMarks,
} from "./marks";
import type { PlacedAnnotation } from "../Annotations";
import type { IIIFCanvas } from "../layout";
import type { CloverRequest } from "../../../core/request";
import type { CanvasRenderer, Rect } from "../../../lib/renderer";
import { IdPrefixContext } from "../../../ui/useUniqueId";

export { numberAnnotations } from "./marks";
export { selectAnnotationNumbers } from "../../../core/annotation-numbers";

/** What the hotspots hand their numbers, drawn after them in the same layer. */
export interface HotspotsState {
  /** The hotspots' own id, which the numbers' start with. */
  id: string;
  renderer: CanvasRenderer;
  placed: readonly PlacedAnnotation[];
  /** The recording the Canvas plays (`Annotations`' `media`). */
  media?: HTMLMediaElement | null;
  active: string | null;
  selected: string | null;
  /** Each hotspot's element, by its annotation. */
  hotspots: ReadonlyMap<string, HTMLElement>;
  /** Where each that follows a recording is now, or null as it goes. */
  positions: ReadonlyMap<string, Rect | null>;
  onActivate: (id: string | null) => void;
  onSelect: (annotation: PlacedAnnotation) => void;
  /** What each hotspot shows of the numbers, as it changes; null as the numbers go. */
  onMarks: (marks: NumberMarks | null) => void;
}

export interface NumbersProps extends HotspotsState {
  numbers: ReadonlyMap<string, number>;
  /** The pages the list leaves out, which have none: a search's results, say. */
  unlisted?: readonly string[];
  /**
   * For the list that joined numbers open, which shows each annotation as the Canvas's
   * menu does: its picture from its Canvas, its words in this language.
   */
  canvases?: readonly IIIFCanvas[];
  language?: string;
  request?: CloverRequest;
}

/** What one hotspot shows of the numbers. */
export interface NumberMark {
  /** First in the hotspot's name, as it is seen (WCAG 2.5.3). */
  number: number;
  /** The number itself; none where others it would overlap show it for it. */
  shown: React.ReactNode;
  /** Where its number stands, or the joined numbers that stand by it (`Numbers.css`). */
  props: {
    "data-number"?: number;
    "data-number-at"?: string;
    "data-number-pin"?: string;
    style: React.CSSProperties;
  };
}

/** What the hotspots read of their numbers, from the code that places those. */
export interface NumberMarks {
  /** Nothing for an annotation without a number: a search's result, say. */
  of: (entry: PlacedAnnotation) => NumberMark | undefined;
  /** The order the hotspots stack in, from their order by size (`stackNumbers`). */
  stack: (bySize: readonly PlacedAnnotation[]) => PlacedAnnotation[];
  /**
   * A hotspot beneath the active one (`under`: itself, then that one, each where it is), or
   * no longer: its `mask`, with a layer for its number, which stands outside its box and so
   * past its mask (`Numbers.css`), but for what of it lies on the active one.
   */
  beneath: (
    hotspot: HTMLElement,
    mask: string | null,
    under: readonly [PlacedAnnotation, PlacedAnnotation] | null,
  ) => string | null;
  /** One that follows a recording has moved, or is not there. */
  follow: (entry: PlacedAnnotation, world: Rect | null) => void;
}

/**
 * The annotations' numbers on the picture, where the page numbers them
 * (`annotationNumbers`): loaded then alone, with their styles (`AnnotationState`). It says
 * what each hotspot shows (`onMarks`), and draws those that would overlap, joined.
 */
export function Numbers({ id, onMarks, unlisted, ...given }: NumbersProps) {
  const { renderer, placed, media, hotspots, positions } = given;
  const numbers = useMemo(
    () => numberPlaced(placed, given.numbers, unlisted),
    [placed, given.numbers, unlisted],
  );
  const {
    places,
    joined: lots,
    longerThanRound,
    measure,
    follow,
  } = useNumberMarks(renderer, placed, numbers, media, positions);
  // What joined numbers stand by, by its annotation, which it moves with.
  const pins = useRef(new Map<string, HTMLElement>());

  const marks = useMemo<NumberMarks>(() => {
    const joinedBy = new Map(lots.map((one) => [one.by, one]));
    const joined = new Set(lots.flatMap(({ members }) => members));
    return {
      of(entry) {
        const number = numbers.get(entry);
        if (number === undefined) return undefined;
        const together = joined.has(entry);
        const lot = joinedBy.get(entry);
        // None for a point's own, which is its marker, but where it is turned about it.
        const { at, from, side, pin }: Partial<NumberPlace> =
          (together ? lot?.place : places.get(entry.id)) ?? {};
        const width = together ? lot?.width : longerThanRound(number);
        return {
          number,
          // Heard in the hotspot's name, not twice.
          shown: !together && (
            <span
              className="clover-canvas-annotation-number"
              aria-hidden="true"
            >
              {number}
            </span>
          ),
          props: {
            "data-number": together ? undefined : number,
            "data-number-at": pin ? undefined : at,
            "data-number-pin": pin,
            style: {
              "--clover-number-from": from,
              "--clover-number-side": side,
              "--clover-number-width": width && `${width}px`,
            } as React.CSSProperties,
          },
        };
      },
      stack: (bySize) => stackNumbers(bySize, places, joined),
      beneath(hotspot, mask, under) {
        const own = hotspot.dataset.number !== undefined;
        hotspot.style.clipPath = (own && under && clipUnder(...under)) || "";
        return own && mask ? `${mask}, linear-gradient(#000 0 0)` : mask;
      },
      follow(entry, world) {
        const pin = pins.current.get(entry.id);
        if (pin && world) renderer.overlays?.move(pin, world);
        follow();
      },
    };
  }, [lots, numbers, places, longerThanRound, follow, renderer]);

  // Before paint, so the hotspots show what goes with what is drawn here.
  useLayoutEffect(() => onMarks(marks), [marks, onMarks]);
  useLayoutEffect(
    () => () => {
      onMarks(null);
      hotspots.forEach((hotspot) => (hotspot.style.clipPath = ""));
    },
    [hotspots, onMarks],
  );

  return (
    // Ids of its own: Preact counts them from the first again in each portal.
    <IdPrefixContext.Provider value={`${id}-numbers`}>
      <JoinedNumbers
        {...given}
        joined={lots}
        measure={measure}
        pins={pins.current}
      />
    </IdPrefixContext.Provider>
  );
}
