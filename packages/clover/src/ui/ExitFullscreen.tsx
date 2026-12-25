import React, { useEffect, useRef } from "react";
import { ExitFullScreenGlyph } from "./glyphs/ExitFullScreen";
import { takeTabStop } from "./noTabStop";
import { getFullscreenElement, toggleFullscreen } from "../lib/fullscreen";
import { useIsomorphicLayoutEffect } from "../hooks/useIsomorphicLayoutEffect";
import { useCloverTranslation } from "../i18n/useCloverTranslation";
import { languageProps } from "../i18n/direction";

/**
 * The way out of full screen. `hidden` unless its root is full screen, so it stays out of
 * the way without the stylesheet too; the stylesheet only dresses it. Its glyph is the
 * Full screen control's way out, two arrows in, so the one action looks the same wherever
 * it sits (WCAG 3.2.4; a left arrow before, which read as Back).
 */
const ExitFullscreen: React.FC<{ hidden?: boolean }> = ({ hidden }) => {
  const { t, langOf } = useCloverTranslation();
  const label = t("imageExitFullScreen");
  const ref = useRef<HTMLButtonElement>(null);

  /*
   * Its width, on the Body it sits in, so the Canvas's row of controls starts clear of it
   * (`Canvas.css`): its label is as long as the language makes it, and on a phone the row
   * reached under it. Written as it comes, before the page is laid out. Left to the
   * observer, it sized the row again once the row's own observers had been told, which
   * Safari 15.4 gives the page as an error ("ResizeObserver loop…").
   */
  useIsomorphicLayoutEffect(() => {
    const button = ref.current;
    const host = button?.parentElement;
    if (hidden || !button || !host) return;
    const write = () =>
      host.style.setProperty(
        "--clover-canvas-exit-width",
        `${button.offsetWidth}px`,
      );
    write();
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(write);
    observer?.observe(button);
    return () => {
      observer?.disconnect();
      host.style.removeProperty("--clover-canvas-exit-width");
    };
  }, [hidden]);

  /*
   * A Root in full screen scrolls where the screen is too short for what it holds
   * (`ExitFullscreen.css`): no Tab stop of its own for that, as this is one in it.
   */
  useEffect(() => {
    const shown = hidden ? null : getFullscreenElement();
    return shown ? takeTabStop(shown as HTMLElement) : undefined;
  }, [hidden]);

  return (
    <button
      aria-label={label}
      {...languageProps(langOf("imageExitFullScreen"))}
      className="clover-canvas-exit-full-screen"
      hidden={hidden}
      ref={ref}
      onClick={(event) => void toggleFullscreen(event.currentTarget)}
      type="button"
    >
      <svg
        viewBox="0 0 512 512"
        width="16"
        height="16"
        aria-hidden="true"
        focusable="false"
      >
        <ExitFullScreenGlyph />
      </svg>
      {label}
    </button>
  );
};

export default ExitFullscreen;
