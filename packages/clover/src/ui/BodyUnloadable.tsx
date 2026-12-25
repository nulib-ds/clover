import React from "react";

import { useCloverTranslation } from "../i18n/useCloverTranslation";
import { languageProps } from "../i18n/direction";

/** What a Body draws: an image, a video, a recording, a 3D model, or a PDF. */
export type BodyMediaKind = "image" | "video" | "audio" | "model" | "pdf";

// One string a kind, as a language may write the words around each noun its own way.
const KEYS: Record<BodyMediaKind, string> = {
  image: "bodyUnloadableImage",
  video: "bodyUnloadableVideo",
  audio: "bodyUnloadableAudio",
  model: "bodyUnloadableModel",
  pdf: "bodyUnloadablePdf",
};

/**
 * What a Body was to draw could not be loaded (an address that answers with an error):
 * a small note in the middle of the Body, "This image could not be loaded.", in place of
 * a picture, a film, a recording or a model that will not come, where a broken one would
 * say nothing. Its live region is always there, so the words are announced as they come
 * (WCAG 4.1.3), and what it is given goes beside them, out of the region. `room` keeps it
 * clear of a transport at the Body's foot.
 */
export function BodyUnloadable({
  kind,
  shown,
  room = false,
  children,
}: {
  kind: BodyMediaKind;
  shown: boolean;
  room?: boolean;
  children?: React.ReactNode;
}) {
  const { t, langOf } = useCloverTranslation();
  const key = KEYS[kind];
  return (
    <div className="clover-body-unloadable" data-room={room || undefined}>
      <div role="status">
        {shown && <p {...languageProps(langOf(key))}>{t(key)}</p>}
      </div>
      {shown && children}
    </div>
  );
}

/**
 * Words of the resource's own in the middle of a Body, drawn as the note above is: the
 * name of a Canvas that paints nothing (Cookbook 0283, a page missing from a book). For
 * the eye alone, as the viewport carries the same name.
 */
export function BodyNote({ text, lang }: { text: string; lang?: string }) {
  return (
    <div className="clover-body-note" aria-hidden="true">
      <p {...languageProps(lang)}>{text}</p>
    </div>
  );
}
