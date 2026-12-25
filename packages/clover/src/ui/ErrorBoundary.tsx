import React from "react";

import { useIsomorphicLayoutEffect } from "../hooks/useIsomorphicLayoutEffect";
import { giveFocus, type ViewHost } from "../hooks/useKeptFocus";
import { languageProps } from "../i18n/direction";
import { useCloverTranslation } from "../i18n/useCloverTranslation";

interface ErrorBoundaryProps {
  /** What the view below it shows: the next is another try, whatever broke the last. */
  shown: unknown;
  /** The element of the view that takes focus, then the alert in its place. */
  host: ViewHost;
  children?: React.ReactNode;
}

interface ErrorBoundaryState {
  shown?: unknown;
  error: Error | null;
  /** What had focus as it broke, read then: by the time `Fallen` renders it may have gone. */
  had?: Element | null;
}

/**
 * Catches a render error below it and shows what went wrong in place of the part, so one
 * broken Canvas cannot take the page with it, nor the Canvases after it.
 */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  // Assigned, as the renderer's fields are (`lib/renderer/tsconfig.json`), not a field.
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error, had: document.activeElement };
  }

  static getDerivedStateFromProps(
    { shown }: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): ErrorBoundaryState | null {
    return shown === state.shown ? null : { shown, error: null };
  }

  render() {
    const { error, had } = this.state;
    if (!error) return this.props.children;
    return <Fallen error={error} had={had} host={this.props.host} />;
  }
}

/**
 * What went wrong, said as a Body says what it could not load (`BodyAlert`): Clover's
 * words in its language, then the error's own, in English as the browser writes them
 * (WCAG 3.1.2, 3.2.4). It takes the focus that went with what broke, which would be left on
 * the page (2.4.3). A function, since a class cannot call the hooks.
 */
function Fallen({
  error,
  had,
  host,
}: {
  error: Error;
  had?: Element | null;
  host: ViewHost;
}) {
  const { t, langOf } = useCloverTranslation();
  useIsomorphicLayoutEffect(() => {
    if (!had?.isConnected) giveFocus(host.current, true);
  }, [had, host]);
  return (
    <div ref={host} className="clover-canvas-error" role="alert" tabIndex={-1}>
      <p
        className="clover-canvas-error-headline"
        data-testid="headline"
        {...languageProps(langOf("statusError"))}
      >
        {t("statusError")}
      </p>
      {error.message && (
        <span className="clover-canvas-error-body" lang="en">
          {error.message}
        </span>
      )}
    </div>
  );
}
