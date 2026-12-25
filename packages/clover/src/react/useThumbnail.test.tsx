import { act, render, screen } from "@testing-library/react";
import React from "react";

import { resetAccess, setAccess } from "../core/auth/access";
import { resetAwaiting } from "../core/auth/awaiting";
import { answer, FALLBACK, RESTRICTED, settled } from "../core/auth/testing";
import type { ThumbnailSource } from "../core/thumbnail";
import manifest from "../fixtures/iiif-cookbook/0009-book-1.json";
import { initCloverI18n } from "../i18n";
import * as Clover from "../index";
import { clearInfoCache } from "../lib/renderer/sources/imageService";

const OPEN = "https://example.org/iiif/open";
const OTHER = "https://example.org/iiif/other";

/** What `useThumbnail` gives, as text. */
function Picture({ source }: { source: ThumbnailSource | null }) {
  return <p>{Clover.useThumbnail(source, 200) ?? "None"}</p>;
}

function inRoot(fetch: typeof answer, source: ThumbnailSource | null) {
  return (
    <Clover.Root iiifContent={manifest} request={{ fetch }}>
      <Picture source={source} />
    </Clover.Root>
  );
}

beforeEach(() => initCloverI18n({ lng: "en" }));

afterEach(() => {
  clearInfoCache();
  resetAccess();
  resetAwaiting();
});

describe("useThumbnail", () => {
  it("gives an image's own URL at once, and a service's once its info.json is read", async () => {
    const fetch = vi.fn(answer);
    const { rerender } = render(
      inRoot(fetch, { src: "https://example.org/own.jpg" }),
    );
    expect(screen.getByText("https://example.org/own.jpg")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();

    rerender(inRoot(fetch, { service: OPEN }));
    expect(
      await screen.findByText(`${OPEN}/full/200,150/0/default.jpg`),
    ).toBeInTheDocument();
  });

  it("gives what the provider leaves open until access is granted, then the image itself, and back as it is let go", async () => {
    render(inRoot(vi.fn(answer), { service: RESTRICTED, fallback: FALLBACK }));
    expect(await screen.findByText(FALLBACK)).toBeInTheDocument();

    act(() => setAccess(RESTRICTED, { granted: true, credentials: true }));
    expect(
      await screen.findByText(`${RESTRICTED}/full/200,150/0/default.jpg`),
    ).toBeInTheDocument();

    act(() => setAccess(RESTRICTED, { granted: false, credentials: false }));
    expect(await screen.findByText(FALLBACK)).toBeInTheDocument();
  });

  it("asks nothing for no source, reads a source by what it holds, and puts another image's URL away at once", async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith(OTHER)) await held;
      return answer(input);
    });
    const { rerender } = render(inRoot(fetch, null));
    await act(settled);
    expect(screen.getByText("None")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();

    rerender(inRoot(fetch, { service: OPEN }));
    const open = `${OPEN}/full/200,150/0/default.jpg`;
    expect(await screen.findByText(open)).toBeInTheDocument();
    // The same image in a new object keeps its URL.
    rerender(inRoot(fetch, { service: OPEN }));
    expect(screen.getByText(open)).toBeInTheDocument();

    // Another image: the last one's URL goes at once, before the new one's is read.
    rerender(inRoot(fetch, { service: OTHER }));
    expect(screen.getByText("None")).toBeInTheDocument();
    release();
    expect(
      await screen.findByText(`${OTHER}/full/200,150/0/default.jpg`),
    ).toBeInTheDocument();
  });

  it("makes a picture once where the page writes its request in place, and again for another request", async () => {
    const asked: string[] = [];
    const headed = (token: string) => (
      <Clover.Root
        iiifContent={manifest}
        request={{
          headers: { Authorization: token },
          fetch: async (input, init) => {
            asked.push(new Headers(init?.headers).get("Authorization")!);
            return answer(input);
          },
        }}
      >
        <Picture source={{ service: OPEN }} />
      </Clover.Root>
    );
    const { rerender } = render(headed("one"));
    const open = `${OPEN}/full/200,150/0/default.jpg`;
    expect(await screen.findByText(open)).toBeInTheDocument();
    // Read already, it would be asked of no server.
    clearInfoCache();
    rerender(headed("one"));
    await act(settled);
    expect(asked).toEqual(["one"]);

    rerender(headed("two"));
    await act(settled);
    expect(asked).toEqual(["one", "two"]);
  });
});
