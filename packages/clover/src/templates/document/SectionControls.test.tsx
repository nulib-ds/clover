import {
  act,
  fireEvent,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";

import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import renderingJson from "../../fixtures/iiif-cookbook/0046-rendering.json";
import { initCloverI18n } from "../../i18n";
import { Document } from "./Document";

/*
 * The toolbar's Download button asks the resource whether there is anything to download,
 * and its links' code (`DownloadLinks.tsx`) comes only where there is, as the button
 * first draws: a first view with nothing to download never loads it, which the size the
 * site states for Document counts on (`build/first-view.mjs`). In a file of its own, as
 * the code comes once for the page: each test here follows the one before.
 */

/** Each try at the links' code, held until the test lets it come. */
const coming = vi.hoisted(() => ({
  tries: 0,
  release: () => undefined as void,
}));
vi.mock("./DownloadLinks", async (importOriginal) => {
  coming.tries += 1;
  await new Promise<void>((resolve) => {
    coming.release = resolve;
  });
  return importOriginal();
});

beforeEach(() => initCloverI18n({ lng: "en" }));

/** The toolbar, once the resource has loaded: About is offered for every one here. */
const toolbarOf = () =>
  waitFor(() => {
    const found = document.querySelector<HTMLElement>(
      ".clover-template-document-toolbar",
    );
    expect(
      within(found!).getByRole("button", { name: "About" }),
    ).toBeInTheDocument();
    return found!;
  });

const downloadIn = (toolbar: HTMLElement) =>
  within(toolbar).queryByRole("button", { name: "Download" });

describe("Document's Download button, as its links come", () => {
  it("draws no button, and never loads the links, with nothing to download", async () => {
    render(<Document iiifContent={bookJson} />);
    const toolbar = await toolbarOf();
    // Past every effect the toolbar's first draw sets off.
    await act(async () => undefined);
    expect(downloadIn(toolbar)).toBeNull();
    expect(
      document.querySelector(".clover-template-document-download"),
    ).toBeNull();
    expect(coming.tries).toBe(0);
  });

  it("draws no button, and never loads the links, where the page leaves the downloads out", async () => {
    render(<Document iiifContent={renderingJson} download={false} />);
    const toolbar = await toolbarOf();
    await act(async () => undefined);
    expect(downloadIn(toolbar)).toBeNull();
    expect(coming.tries).toBe(0);
  });

  it("draws its button before the links have come, and opens as they do", async () => {
    render(<Document iiifContent={renderingJson} />);
    const toolbar = await toolbarOf();
    // With the toolbar's sections, never after the links' code.
    const button = downloadIn(toolbar)!;
    expect(button).toBeVisible();
    await waitFor(() => expect(coming.tries).toBe(1));
    const menu = document.getElementById(
      button.getAttribute("aria-controls")!,
    )!;
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveAttribute("hidden");
    // Pressed before they have come: nothing to show yet, and it says so (WCAG 4.1.2).
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveAttribute("hidden");
    expect(menu).toBeEmptyDOMElement();
    // They come: it opens, as it was pressed to.
    await act(async () => coming.release());
    await waitFor(() =>
      expect(button).toHaveAttribute("aria-expanded", "true"),
    );
    expect(menu).not.toHaveAttribute("hidden");
    expect(
      within(menu).getByRole("link", { name: /PDF version/ }),
    ).toBeVisible();
    // Pressed again, it closes, its links kept for the next press.
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveAttribute("hidden");
    expect(menu).not.toBeEmptyDOMElement();
  });

  it("holds the links from then on: a press opens it at once", async () => {
    render(<Document iiifContent={renderingJson} />);
    const toolbar = await toolbarOf();
    const button = downloadIn(toolbar)!;
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(
      within(
        document.getElementById(button.getAttribute("aria-controls")!)!,
      ).getByRole("link", { name: /PDF version/ }),
    ).toBeVisible();
    expect(coming.tries).toBe(1);
  });
});
