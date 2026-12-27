import { onTestFinished } from "vitest";

/** Test helper: for the rest of a test, a browser with no `inert` of its own. */
export function withoutInert() {
  const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "inert")!;
  delete (HTMLElement.prototype as { inert?: boolean }).inert;
  onTestFinished(() => {
    Object.defineProperty(HTMLElement.prototype, "inert", own);
  });
}
