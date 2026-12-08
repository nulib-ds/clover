import {
  TOKEN_WAIT,
  openAccess,
  openLogout,
  requestToken,
  runProbe,
  untilBack,
  withQuery,
} from "./flow";

const PROBE = "https://example.org/auth/v2/probe/page-1";
const TOKEN = { id: "https://example.org/auth/v2/access/token" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("withQuery", () => {
  it("adds to an address's query, keeping what it has", () => {
    expect(withQuery("https://example.org/token", { messageId: "1" })).toBe(
      "https://example.org/token?messageId=1",
    );
    expect(
      withQuery("https://example.org/login?realm=a", {
        origin: "https://viewer.example.com",
      }),
    ).toBe(
      "https://example.org/login?realm=a&origin=https%3A%2F%2Fviewer.example.com",
    );
  });
});

describe("runProbe", () => {
  it("reads what the probe says, sending the token as a bearer", async () => {
    const fetch = vi.fn(async () =>
      json({
        type: "AuthProbeResult2",
        status: 401,
        heading: { en: ["Missing credentials"] },
        note: { en: ["Authorising credentials not found"] },
      }),
    );
    const result = await runProbe(PROBE, "abc", {
      fetch,
      credentials: "include",
      headers: { Authorization: "Basic host" },
    });
    expect(result).toEqual({
      status: 401,
      heading: { en: ["Missing credentials"] },
      note: { en: ["Authorising credentials not found"] },
      substitute: undefined,
      location: undefined,
    });
    // The host's `fetch`, but neither its credentials nor its headers.
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(PROBE);
    expect(init.credentials).toBeUndefined();
    expect(init.headers).toEqual({
      Accept: "application/ld+json, application/json",
      Authorization: "Bearer abc",
    });
  });

  it("sends no token where there is none", async () => {
    const fetch = vi.fn(async () =>
      json({ type: "AuthProbeResult2", status: 200 }),
    );
    expect(await runProbe(PROBE, undefined, { fetch })).toMatchObject({
      status: 200,
    });
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("takes an error the probe answers with for the status, and anything else for none", async () => {
    expect(
      await runProbe(PROBE, undefined, { fetch: async () => json({}, 403) }),
    ).toEqual({
      status: 403,
    });
    expect(
      await runProbe(PROBE, undefined, {
        fetch: async () => json({ status: 200 }),
      }),
    ).toEqual({
      status: 0,
    });
    expect(
      await runProbe(PROBE, undefined, {
        fetch: async () => new Response("<html>"),
      }),
    ).toEqual({ status: 0 });
    expect(
      await runProbe(PROBE, undefined, {
        fetch: async () => {
          throw new TypeError("Failed to fetch");
        },
      }),
    ).toEqual({ status: 0 });
  });

  it("rejects once cancelled", async () => {
    const controller = new AbortController();
    const fetch = vi.fn(async () => {
      controller.abort();
      throw new DOMException("Aborted", "AbortError");
    });
    await expect(
      runProbe(PROBE, undefined, { fetch }, controller.signal),
    ).rejects.toThrow("Aborted");
  });
});

describe("requestToken", () => {
  const frameOf = () => document.querySelector("iframe")!;
  const post = (
    data: unknown,
    source: Window | null = frameOf().contentWindow,
  ) => window.dispatchEvent(new MessageEvent("message", { data, source }));
  const messageId = () => new URL(frameOf().src).searchParams.get("messageId");

  afterEach(() => vi.useRealTimers());

  it("reads the token its frame posts, then takes the frame away", async () => {
    const answer = requestToken(TOKEN);
    const frame = frameOf();
    expect(frame.hidden).toBe(true);
    expect(frame.getAttribute("aria-hidden")).toBe("true");
    const url = new URL(frame.src);
    expect(url.origin + url.pathname).toBe(TOKEN.id);
    expect(url.searchParams.get("origin")).toBe(location.origin);
    post({
      type: "AuthAccessToken2",
      accessToken: "token-1",
      expiresIn: 3600,
      messageId: messageId(),
    });
    await expect(answer).resolves.toEqual({
      accessToken: "token-1",
      expiresIn: 3600,
    });
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("reads only its own frame's message, with its own messageId, as text too", async () => {
    const answer = requestToken(TOKEN);
    const id = messageId();
    post({ accessToken: "from-elsewhere", messageId: id }, window);
    post({ accessToken: "another-request", messageId: "clover-0" });
    post(JSON.stringify({ accessToken: "token-2", messageId: id }));
    await expect(answer).resolves.toEqual({
      accessToken: "token-2",
      expiresIn: undefined,
    });
  });

  it("reads a token service's error, with its words", async () => {
    const answer = requestToken(TOKEN);
    post({
      type: "AuthAccessTokenError2",
      profile: "missingAspect",
      heading: { en: ["Missing cookie"] },
      note: { en: ["Authorising cookie not found"] },
      messageId: messageId(),
    });
    await expect(answer).resolves.toEqual({
      error: "missingAspect",
      heading: { en: ["Missing cookie"] },
      note: { en: ["Authorising cookie not found"] },
    });
  });

  it("answers unavailable where the service says nothing in time, or is cancelled", async () => {
    vi.useFakeTimers();
    const silent = requestToken(TOKEN);
    vi.advanceTimersByTime(TOKEN_WAIT);
    await expect(silent).resolves.toEqual({ error: "unavailable" });
    expect(document.querySelector("iframe")).toBeNull();

    const controller = new AbortController();
    const cancelled = requestToken(TOKEN, { signal: controller.signal });
    controller.abort();
    await expect(cancelled).resolves.toEqual({ error: "unavailable" });
    expect(document.querySelector("iframe")).toBeNull();
  });
});

describe("the access service's tab", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("opens with this page's origin, keeping the link to it", () => {
    const tab = { closed: false } as Window;
    const open = vi.spyOn(window, "open").mockReturnValue(tab);
    expect(openAccess("https://example.org/login")).toBe(tab);
    expect(open).toHaveBeenCalledWith(
      `https://example.org/login?origin=${encodeURIComponent(location.origin)}`,
      "_blank",
    );
  });

  it("is back once the tab closes while this page is in front", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const tab = { closed: false };
    const back = untilBack(tab as Window);
    tab.closed = true;
    vi.advanceTimersByTime(500);
    await expect(back).resolves.toEqual({ final: true });
  });

  it("is back, not for good, as this page has its focus again while the tab is open", async () => {
    const tab = { closed: false };
    const back = untilBack(tab as Window);
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
    await expect(back).resolves.toEqual({ final: false });
  });

  it("takes a tab that reads closed while this page is behind it as closed when the user is back", async () => {
    vi.useFakeTimers();
    const focused = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    // A page with `Cross-Origin-Opener-Policy` cuts the link: it reads closed at once.
    const tab = { closed: true };
    const done = vi.fn();
    void untilBack(tab as Window).then(done);
    window.dispatchEvent(new Event("blur"));
    vi.advanceTimersByTime(2000);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    focused.mockReturnValue(true);
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => expect(done).toHaveBeenCalledWith({ final: true }));
  });
});

describe("openLogout", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens the logout page in a new tab with no link back", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    openLogout({ id: "https://example.org/logout" });
    expect(open).toHaveBeenCalledWith(
      "https://example.org/logout",
      "_blank",
      "noopener",
    );
  });
});
