import { useLayoutEffect, useRef } from "react";

import { usePassage } from "../../components/Passage/Passage";
import type { About } from "../../components/Passage/passages";
import type { HostedProps } from "../host";

/**
 * `<clover-passage>` (`specs/passage.ts`): `Passage` for the page's own words, which stay
 * where the page wrote them. The element is its box, `clover-passage`.
 */
export function PassageElement({ hosted, props }: HostedProps) {
  const element = hosted.element;
  useLayoutEffect(() => {
    element.classList.add("clover-passage");
    return () => element.classList.remove("clover-passage");
  }, [element]);
  const { target, manifestId } = props as About;
  usePassage(useRef(element), { target, manifestId });
  return null;
}
