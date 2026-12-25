import { act, render, screen, waitFor } from "@testing-library/react";
import React from "react";

import bookJson from "../../fixtures/iiif-cookbook/0009-book-1.json";
import { initCloverI18n } from "../../i18n";
import { Root } from "../Root/Root";
import Canvas from "../Canvas";
import { Items } from "../Items/Items";
import { CloverMap } from "../Map/Map";
import { Pdf } from "../Pdf/Pdf";
import { Scene } from "../Scene/Scene";
import { Timeline } from "../Timeline/Timeline";

/*
 * A part by itself, whose code never comes: offline, or a file the page's host or its
 * policy keeps back. What it would have shown is one alert, and the page keeps the rest.
 */
const { gone } = vi.hoisted(() => ({
  gone: () => {
    throw new Error("It was not loaded.");
  },
}));
vi.mock("../Canvas/Connected", gone);
vi.mock("../Canvas/LoadedCanvas", gone);
vi.mock("../Items/StandaloneItems", gone);
vi.mock("../Map/LoadedMap", gone);
vi.mock("../Pdf/Connected", gone);
vi.mock("../Pdf/Loaded", gone);
vi.mock("../Scene/Connected", gone);
vi.mock("../Scene/Loaded", gone);
vi.mock("../Timeline/Connected", gone);

beforeEach(() => {
  initCloverI18n({ lng: "en" });
});

const content = bookJson as Record<string, unknown>;
const inRoot = (part: React.ReactNode) => (
  <Root iiifContent={content}>{part}</Root>
);

describe("a part by itself, whose code could not be loaded", () => {
  it.each([
    ["Canvas", <Canvas key="0" iiifContent={content} />],
    ["Timeline", <Timeline key="0" iiifContent={content} />],
    ["Scene", <Scene key="0" iiifContent={content} />],
    ["Pdf", <Pdf key="0" iiifContent={content} />],
    ["Map", <CloverMap key="0" iiifContent={content} />],
    ["Items", <Items key="0" iiifContent={content} />],
    ["Canvas in a Root", inRoot(<Canvas />)],
    ["Timeline in a Root", inRoot(<Timeline />)],
    ["Scene in a Root", inRoot(<Scene />)],
    ["Pdf in a Root", inRoot(<Pdf />)],
  ])("says so in the place of a %s, and leaves the page", async (_, part) => {
    render(
      <>
        <p>The page</p>
        {part}
      </>,
    );
    const alert = await screen.findByRole("alert", {}, { timeout: 30_000 });
    expect(alert).toHaveTextContent(/^Error loading resource\./);
    expect(screen.getByText("The page")).toBeInTheDocument();
    expect(document.querySelector("[aria-busy]")).toBeNull();
  });

  it.each([
    ["Canvas", <Canvas key="its" iiifContent={content} />],
    ["Timeline", <Timeline key="its" iiifContent={content} />],
    ["Scene", <Scene key="its" iiifContent={content} />],
    ["Pdf", <Pdf key="its" iiifContent={content} />],
  ])(
    "takes no focus for a Root whose resource a %s beside its list is not showing",
    async (_, part) => {
      const page = (id: string) => (
        <Root iiifContent={{ ...content, id }}>
          {part}
          <Items layout="grid" />
        </Root>
      );
      const { rerender } = render(page("https://example.org/one"));
      await screen.findByRole("alert", {}, { timeout: 30_000 });
      const last = (await screen.findAllByRole("option")).at(-1)!;
      act(() => last.focus());
      rerender(page("https://example.org/two"));
      await waitFor(() =>
        expect(screen.getAllByRole("option")[0]).toHaveFocus(),
      );
      expect(last).not.toBeInTheDocument();
    },
  );
});
