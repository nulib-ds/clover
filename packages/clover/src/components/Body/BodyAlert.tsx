import React from "react";

import type { ViewHost } from "../../hooks/useKeptFocus";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { join } from "../../lib/classnames";
import { languageProps } from "../../i18n/direction";

/**
 * What a Body could not load, said in the middle of the Body: Clover's interface words,
 * larger, then, smaller and muted, the error's own, in English as the browser and Clover
 * write them (where a server would not let the page read it, an issue with its CORS
 * headers). An alert, so it is announced as it comes. Always loaded with the Body, as the
 * failure it says may be the network's, which would keep a module of its own from coming.
 * There it can take focus from what the failure took away, never a tab stop: `host` is
 * its element, for what gives it (`useKeptFocus`). `center={false}` leaves where it sits to
 * its parent, and focus to the view it is said over (a Scene's foot, clear of its controls).
 */
export function BodyAlert({
  error,
  className,
  center = true,
  host,
}: {
  error: Error;
  className?: string;
  center?: boolean;
  host?: ViewHost;
}) {
  const { t, langOf } = useCloverTranslation();
  return (
    <div
      ref={host}
      className={join("clover-status clover-body-alert", className)}
      data-status="error"
      data-center={center || undefined}
      role="alert"
      tabIndex={center ? -1 : undefined}
    >
      <p
        className="clover-body-alert-headline"
        {...languageProps(langOf("statusError"))}
      >
        {t("statusError")}
      </p>
      <p className="clover-status-detail" lang="en">
        {error.message}
      </p>
    </div>
  );
}

/** Why there is no view, in its place: the alert, on a view's own background. */
export const NoView = ({
  error,
  className,
  host,
}: {
  error: Error;
  className?: string;
  host?: ViewHost;
}) => (
  <div className={join("clover-canvas", className)} data-status="error">
    <BodyAlert error={error} host={host} />
  </div>
);

/** What stands for a module that never came: typed as nothing, so the one asked for is the type. */
const standIn = (
  part: React.ComponentType<{ host?: ViewHost; iiifContent?: unknown }>,
) => ({
  default: part as never,
});

/**
 * A view's module that could not be loaded (`import(…).catch(unloadable)`): one that says so
 * in the view's place, where `useLoaded` alone would leave it waiting for good, and `lazy`
 * would throw through the page. What was to load a resource of its own (`iiifContent`) is
 * marked as it would have been, so its Root gives the alert no focus (`useRootFocus`).
 */
export const unloadable = (error: Error) =>
  standIn(({ host, iiifContent }) => (
    <NoView
      error={error}
      host={host}
      className={iiifContent !== undefined ? "clover-loaded" : undefined}
    />
  ));

/** The same for a part that is no view, a list or a map: the alert alone, where it would be. */
export const unloadablePart = (error: Error) =>
  standIn(() => <BodyAlert error={error} center={false} />);
