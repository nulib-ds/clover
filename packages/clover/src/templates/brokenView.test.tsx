import { act, render, screen, waitFor } from "@testing-library/react";
import React from "react";

import bookJson from "../fixtures/iiif-cookbook/0009-book-1.json";
import { initCloverI18n } from "../i18n";
import type { PanelSection } from "../parts";
import * as Templates from "./index";

// A view that breaks as it renders: what says so stands in its place (`ErrorBoundary`).
vi.mock("../components/Canvas/Controls", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: () => {
    throw new Error("It broke");
  },
}));

beforeEach(() => initCloverI18n({ lng: "en" }));

// Its alert is no Body's own (`BodyAlert`), so nothing was found to take the focus.
it("Default: focus in a panel that goes from beside a broken view goes to what says so", async () => {
  // React says each error it catches on the console too.
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const viewer = (panelSections: PanelSection[]) => (
    <Templates.Default
      iiifContent={bookJson}
      panelSections={panelSections}
      defaultPanelOpen
    />
  );
  const { container, rerender } = render(viewer(["about"]));
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("It broke");
  const held = await waitFor(() => {
    const found = container.querySelector<HTMLElement>(
      ".clover-template-panel button",
    );
    expect(found).not.toBeNull();
    return found!;
  });
  act(() => held.focus());
  // The page asks for a section this book has nothing for.
  rerender(viewer(["transcript"]));
  expect(container.querySelector(".clover-template-panel")).toBeNull();
  await waitFor(() => expect(alert).toHaveFocus());
  said.mockRestore();
});
