import { useLayoutEffect, useRef } from "react";

import { textIn, useReadMore } from "../../ui/ReadMore";
import type { HostedProps } from "../host";
import { useWatched } from "./nodes";

/**
 * `<clover-read-more>` (`specs/read-more.ts`): `ReadMore` for the page's own text. The
 * element is ReadMore's box, `clover-read-more`, and all else is `useReadMore`'s, but for
 * letting the page's text go as the page wrote it.
 */
export function ReadMoreElement({ hosted }: HostedProps) {
  const element = hosted.element;
  useLayoutEffect(() => {
    element.classList.add("clover-read-more");
    return () => element.classList.remove("clover-read-more");
  }, [element]);
  const text = useWatched(element, () => textIn(element), Object.is);
  // Before `useReadMore`, whose effect gives the text an id where the page gave none.
  useLayoutEffect(() => {
    if (!text) return;
    const given = text.id;
    return () => {
      if (!given) text.removeAttribute("id");
      text.removeAttribute("data-read-more");
    };
  }, [text]);
  return useReadMore(useRef(element));
}
