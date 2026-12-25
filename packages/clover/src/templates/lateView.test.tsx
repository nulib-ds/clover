import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React from "react";

import recordingJson from "../fixtures/iiif-cookbook/0002-mvm-audio.json";
import { initCloverI18n } from "../i18n";
import * as Templates from "./index";

/** A recording's view, its code held back until a test lets it come. */
const recording = vi.hoisted(() => {
  let come!: () => void;
  const here = new Promise<void>((resolve) => (come = resolve));
  return { here, come };
});
vi.mock("../components/Timeline/Connected", async (importOriginal) => {
  await recording.here;
  return importOriginal();
});

beforeEach(() => initCloverI18n({ lng: "en" }));

/*
 * Shut, the panel has its toggle among the controls of the view, which is there once its
 * code is: until then focus on it had nowhere to go but the page.
 */
it("Default: focus on the toggle of a panel shut before its view has come waits on the Body, for the view (WCAG 2.4.3)", async () => {
  const { container } = render(
    <Templates.Default iiifContent={recordingJson} defaultPanelOpen />,
  );
  const toggle = await screen.findByRole("button", {
    name: "More information",
  });
  act(() => toggle.focus());
  fireEvent.click(toggle);
  expect(toggle).not.toBeInTheDocument();
  const body = container.querySelector<HTMLElement>(".clover-body")!;
  await waitFor(() => expect(document.activeElement).not.toBe(document.body), {
    timeout: 3000,
  });
  expect(body).toContainElement(document.activeElement as HTMLElement);
  recording.come();
  await waitFor(() =>
    expect(body.querySelector(".clover-canvas-viewport")).toHaveFocus(),
  );
});
