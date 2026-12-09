import { resetAccess, setAccess } from "../../core/auth/access";
import { resetAwaiting } from "../../core/auth/awaiting";
import { answer, FALLBACK, RESTRICTED, settled } from "../../core/auth/testing";
import type { Clover } from "../../core/clover";
import { clearInfoCache } from "../../lib/renderer/sources/imageService";
import { cloverApi } from "./api";

/** A root's API over a Clover that fetches with `fetch`, all `thumbnail()` reads. */
const apiFetching = (fetch: typeof answer) =>
  cloverApi(
    { request: { fetch } } as unknown as Clover,
    () => undefined,
    () => undefined,
  );

afterEach(() => {
  clearInfoCache();
  resetAccess();
  resetAwaiting();
});

describe("root.clover.thumbnail()", () => {
  it("hands over what the provider leaves open until access is granted, then the image itself, as useThumbnail gives React", async () => {
    const onPicture = vi.fn();
    const stop = apiFetching(vi.fn(answer)).thumbnail(
      { service: RESTRICTED, fallback: FALLBACK },
      200,
      onPicture,
    );
    await vi.waitFor(() =>
      expect(onPicture).toHaveBeenLastCalledWith(FALLBACK),
    );

    setAccess(RESTRICTED, { granted: true, credentials: true });
    await vi.waitFor(() =>
      expect(onPicture).toHaveBeenLastCalledWith(
        `${RESTRICTED}/full/200,150/0/default.jpg`,
      ),
    );

    // Stopped, it hands over nothing more.
    stop();
    setAccess(RESTRICTED, { granted: false, credentials: false });
    await settled();
    expect(onPicture).toHaveBeenCalledTimes(2);
  });

  it("hands over nothing when stopped before its code has loaded", async () => {
    const fetch = vi.fn(answer);
    const onPicture = vi.fn();
    apiFetching(fetch).thumbnail(
      { service: "https://example.org/iiif/open" },
      200,
      onPicture,
    )();
    await vi.dynamicImportSettled();
    await settled();
    expect(onPicture).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});
