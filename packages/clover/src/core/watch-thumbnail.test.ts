import { clearInfoCache } from "../lib/renderer/sources/imageService";
import { resetAccess, setAccess } from "./auth/access";
import { askAwaiting, resetAwaiting } from "./auth/awaiting";
import { answer, FALLBACK, PROBE, RESTRICTED, settled } from "./auth/testing";
import { watchThumbnail } from "./watch-thumbnail";

afterEach(() => {
  clearInfoCache();
  resetAccess();
  resetAwaiting();
});

describe("watchThumbnail", () => {
  it("gives the fallback until access is granted, then the service's own, and back as it is let go", async () => {
    const waiting = vi.fn();
    askAwaiting(waiting);
    const fetch = vi.fn(answer);
    const onPicture = vi.fn();
    const stop = watchThumbnail(
      { service: RESTRICTED, fallback: FALLBACK },
      200,
      { fetch },
      onPicture,
    );
    await vi.waitFor(() =>
      expect(onPicture).toHaveBeenLastCalledWith(FALLBACK),
    );
    // Its probe waits, for the flow to ask quietly once a token is had.
    expect(waiting).toHaveBeenCalledWith(RESTRICTED, [PROBE], { fetch });

    setAccess(RESTRICTED, { granted: true, credentials: true });
    await vi.waitFor(() =>
      expect(onPicture).toHaveBeenLastCalledWith(
        `${RESTRICTED}/full/200,150/0/default.jpg`,
      ),
    );
    setAccess(RESTRICTED, { granted: false, credentials: false });
    await vi.waitFor(() =>
      expect(onPicture).toHaveBeenLastCalledWith(FALLBACK),
    );
    // Each URL once, its info.json read once, and its probe handed over once.
    expect(onPicture).toHaveBeenCalledTimes(3);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(waiting).toHaveBeenCalledTimes(1);

    // Stopped, it gives nothing more.
    stop();
    setAccess(RESTRICTED, { granted: true, credentials: true });
    await settled();
    expect(onPicture).toHaveBeenCalledTimes(3);
  });

  it("gives an open image's URL once, its access never asked about", async () => {
    const waiting = vi.fn();
    askAwaiting(waiting);
    const open = "https://example.org/iiif/open";
    const onPicture = vi.fn();
    watchThumbnail({ service: open }, 200, { fetch: vi.fn(answer) }, onPicture);
    await vi.waitFor(() =>
      expect(onPicture).toHaveBeenCalledWith(
        `${open}/full/200,150/0/default.jpg`,
      ),
    );
    setAccess(RESTRICTED, { granted: true, credentials: true });
    await settled();
    expect(onPicture).toHaveBeenCalledTimes(1);
    expect(waiting).not.toHaveBeenCalled();
  });
});
