import { accessTo, resetAccess, subscribeAccess } from "./access";
import { awaitAccess, resetAwaiting } from "./awaiting";
import {
  type ProbeState,
  confirm,
  logOut,
  resetChecks,
  watchProbe,
} from "./check";
import {
  openAccess,
  openLogout,
  requestToken,
  runProbe,
  untilBack,
} from "./flow";

vi.mock("./flow", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./flow")>()),
  runProbe: vi.fn(),
  requestToken: vi.fn(),
  openAccess: vi.fn(),
  untilBack: vi.fn(),
  openLogout: vi.fn(),
}));

const TOKEN_ID = "https://example.org/auth/token";
const LOGOUT_ID = "https://example.org/auth/logout";

const service = (
  profile: string,
  id = `https://example.org/auth/${profile}`,
) => ({
  id,
  type: "AuthAccessService2",
  profile,
  label: { en: [`Log in (${profile})`] },
  service: [
    {
      id: profile === "active" ? TOKEN_ID : `${TOKEN_ID}/${profile}`,
      type: "AuthAccessTokenService2",
      errorHeading: { en: ["No token"] },
    },
    { id: LOGOUT_ID, type: "AuthLogoutService2", label: { en: ["Log out"] } },
  ],
});

const probe = (name: string, ...access: unknown[]) => ({
  id: `https://example.org/probe/${name}`,
  type: "AuthProbeService2",
  errorHeading: { en: ["Not for you"] },
  service: access.length ? access : [service("active")],
});

/** Watch a probe, keeping every state it is told. */
function watch(entry: ReturnType<typeof probe>) {
  const states: ProbeState[] = [];
  const stop = watchProbe(entry, {}, (state) => states.push(state));
  return { states, stop, last: () => states[states.length - 1] };
}

const tab = { closed: false } as Window;

beforeEach(() => {
  // A resource that answers only with the token the access service grants.
  vi.mocked(runProbe).mockImplementation(async (_id, token) => ({
    status: token === "granted" ? 200 : 401,
  }));
  // No cookie yet: asked quietly, the token service has nothing to give.
  vi.mocked(requestToken).mockResolvedValue({ error: "missingAspect" });
  vi.mocked(openAccess).mockReturnValue(tab);
  vi.mocked(untilBack).mockResolvedValue({ final: true });
});

afterEach(() => {
  resetChecks();
  vi.clearAllMocks();
});

/** The user goes through the access service's page: its token service has a token now. */
const accept = () =>
  vi
    .mocked(requestToken)
    .mockResolvedValue({ accessToken: "granted", expiresIn: 3600 });

describe("watchProbe", () => {
  it("grants an open resource at once, with no credentials", async () => {
    vi.mocked(runProbe).mockResolvedValue({ status: 200 });
    const watched = watch(probe("open"));
    await vi.waitFor(() =>
      expect(watched.last()).toEqual({
        kind: "granted",
        credentials: false,
        service: undefined,
      }),
    );
    expect(watched.states[0]).toEqual({ kind: "checking" });
    expect(requestToken).not.toHaveBeenCalled();
  });

  it("asks the user, with the access service's own words first", async () => {
    const watched = watch(probe("page-1"));
    await vi.waitFor(() => expect(watched.last().kind).toBe("prompt"));
    expect(watched.last()).toMatchObject({
      kind: "prompt",
      stage: "ready",
      service: { profile: "active", label: { en: ["Log in (active)"] } },
    });
    // Why a try failed is said only once one has.
    expect(watched.last()).not.toHaveProperty("failure");
    // Its token service was asked quietly first, for a cookie from an earlier visit.
    expect(requestToken).toHaveBeenCalledTimes(1);
    expect(openAccess).not.toHaveBeenCalled();
  });

  it("grants a returning user whose token service has a token, never asking", async () => {
    accept();
    const watched = watch(probe("page-1"));
    await vi.waitFor(() => expect(watched.last().kind).toBe("granted"));
    expect(watched.last()).toMatchObject({
      credentials: true,
      service: { profile: "active" },
    });
    expect(watched.states.map((state) => state.kind)).toEqual([
      "checking",
      "granted",
    ]);
  });

  it("finds a resource the user has no way into denied, in the probe's words", async () => {
    vi.mocked(runProbe).mockResolvedValue({
      status: 403,
      heading: { en: ["Restricted"] },
    });
    const watched = watch({
      id: "https://example.org/probe/closed",
      type: "AuthProbeService2",
    } as never);
    await vi.waitFor(() =>
      expect(watched.last()).toEqual({
        kind: "denied",
        failure: { heading: { en: ["Restricted"] }, note: undefined },
      }),
    );
  });

  it("tries an external service's token at once, and says why it failed", async () => {
    const watched = watch(probe("external", service("external")));
    await vi.waitFor(() => expect(watched.last().kind).toBe("denied"));
    expect(watched.last()).toEqual({
      kind: "denied",
      failure: { heading: { en: ["No token"] }, note: undefined },
    });
    expect(openAccess).not.toHaveBeenCalled();
  });

  it("opens a kiosk's page with no press, leaving it to the user where it is blocked", async () => {
    vi.mocked(openAccess).mockReturnValue(null);
    const watched = watch(probe("kiosk", service("kiosk")));
    await vi.waitFor(() => expect(watched.last().kind).toBe("prompt"));
    expect(watched.last()).toMatchObject({ stage: "ready", blocked: true });
    expect(openAccess).toHaveBeenCalledWith("https://example.org/auth/kiosk");
  });
});

describe("confirm", () => {
  it("opens the access service's tab, then asks again as the user comes back", async () => {
    const watched = watch(probe("page-1"));
    await vi.waitFor(() => expect(watched.last().kind).toBe("prompt"));
    accept();
    confirm(probe("page-1").id);
    expect(openAccess).toHaveBeenCalledWith("https://example.org/auth/active");
    expect(watched.states.at(-1)).toMatchObject({
      kind: "prompt",
      stage: "waiting",
    });
    await vi.waitFor(() => expect(watched.last().kind).toBe("granted"));
    expect(
      watched.states.map((state) =>
        state.kind === "prompt" ? state.stage : state.kind,
      ),
    ).toEqual(["checking", "ready", "waiting", "checking", "granted"]);
    expect(runProbe).toHaveBeenLastCalledWith(
      probe("page-1").id,
      "granted",
      undefined,
      expect.anything(),
    );
  });

  it("says why, in the token service's words, where the user comes back without access", async () => {
    const watched = watch(probe("page-1"));
    await vi.waitFor(() => expect(watched.last().kind).toBe("prompt"));
    vi.mocked(requestToken).mockResolvedValue({
      error: "missingAspect",
      heading: { en: ["Missing cookie"] },
      note: { en: ["Authorising cookie not found"] },
    });
    confirm(probe("page-1").id);
    await vi.waitFor(() =>
      expect(watched.last()).toMatchObject({
        kind: "prompt",
        stage: "ready",
        failure: {
          heading: { en: ["Missing cookie"] },
          note: { en: ["Authorising cookie not found"] },
        },
      }),
    );
  });

  it("waits on while the tab is still open, and says why only once it closes", async () => {
    const watched = watch(probe("page-1"));
    await vi.waitFor(() => expect(watched.last().kind).toBe("prompt"));
    vi.mocked(untilBack)
      .mockResolvedValueOnce({ final: false })
      .mockResolvedValueOnce({ final: true });
    confirm(probe("page-1").id);
    await vi.waitFor(() => expect(untilBack).toHaveBeenCalledTimes(2));
    await vi.waitFor(() =>
      expect(watched.last()).toMatchObject({ stage: "ready" }),
    );
    const stages = watched.states.flatMap((state) =>
      state.kind === "prompt" ? [state.stage] : [],
    );
    expect(stages).toEqual([
      "ready",
      "waiting",
      "checking",
      "waiting",
      "checking",
      "ready",
    ]);
  });

  it("leaves a prompt as it is where the browser blocks the tab", async () => {
    const watched = watch(probe("page-1"));
    await vi.waitFor(() => expect(watched.last().kind).toBe("prompt"));
    vi.mocked(openAccess).mockReturnValue(null);
    confirm(probe("page-1").id);
    expect(watched.last()).toMatchObject({
      kind: "prompt",
      stage: "ready",
      blocked: true,
    });
    expect(untilBack).not.toHaveBeenCalled();
  });
});

describe("tokens held for the page", () => {
  it("grant every probe their token service serves: one press for a whole book", async () => {
    const first = watch(probe("page-1"));
    const second = watch(probe("page-2"));
    await vi.waitFor(() => expect(second.last().kind).toBe("prompt"));
    accept();
    confirm(probe("page-1").id);
    await vi.waitFor(() => expect(first.last().kind).toBe("granted"));
    await vi.waitFor(() => expect(second.last().kind).toBe("granted"));
    expect(openAccess).toHaveBeenCalledTimes(1);

    // A page watched afterward is granted by the token held, with none asked for.
    const asked = vi.mocked(requestToken).mock.calls.length;
    const third = watch(probe("page-3"));
    await vi.waitFor(() => expect(third.last().kind).toBe("granted"));
    expect(requestToken).toHaveBeenCalledTimes(asked);
  });

  it("go as the user logs out, who is then asked before any token is had again", async () => {
    accept();
    const watched = watch(probe("page-1"));
    await vi.waitFor(() => expect(watched.last().kind).toBe("granted"));
    const granted = watched.last();
    if (granted.kind !== "granted" || !granted.service)
      throw new Error("not granted");
    const asked = vi.mocked(requestToken).mock.calls.length;
    logOut(granted.service);
    expect(openLogout).toHaveBeenCalledWith({
      id: LOGOUT_ID,
      label: { en: ["Log out"] },
    });
    await vi.waitFor(() =>
      expect(watched.last()).toMatchObject({ kind: "prompt", stage: "ready" }),
    );
    // Not asked quietly: the cookie may outlive the token until the logout page clears it.
    expect(requestToken).toHaveBeenCalledTimes(asked);
  });
});

describe("the resources a probe guards", () => {
  afterEach(() => resetAccess());

  it("stand where the probe stands, watched or not", async () => {
    const address = "https://example.org/image/page-1";
    accept();
    const stop = watchProbe(probe("page-1"), { address }, () => undefined);
    expect(accessTo(address)).toEqual({ granted: false, credentials: false });
    await vi.waitFor(() =>
      expect(accessTo(address)).toEqual({ granted: true, credentials: true }),
    );
    // No Body shows it now: a logout elsewhere still closes it.
    stop();
    const other = watch(probe("page-1"));
    const granted = other.last();
    if (granted.kind !== "granted" || !granted.service)
      throw new Error("not granted");
    logOut(granted.service);
    expect(accessTo(address)).toEqual({ granted: false, credentials: false });
  });
});

describe("pictures of images no Body shows", () => {
  afterEach(() => {
    resetAccess();
    resetAwaiting();
  });

  const PAGE_2 = "https://example.org/image/page-2";
  /** What a probe was asked with. */
  const askedOf = (name: string) =>
    vi
      .mocked(runProbe)
      .mock.calls.filter(([id]) => id === probe(name).id)
      .map(([, token]) => token);
  const granted = (watched: ReturnType<typeof watch>) => {
    const state = watched.last();
    if (state.kind !== "granted" || !state.service)
      throw new Error("not granted");
    return state.service;
  };

  it("are asked about with a token once the user is let in, and never before", async () => {
    awaitAccess(PAGE_2, [probe("page-2")]);
    const first = watch(probe("page-1"));
    await vi.waitFor(() => expect(first.last().kind).toBe("prompt"));
    // Not its probe, nor its token service, while no token is had.
    expect(askedOf("page-2")).toEqual([]);
    expect(requestToken).toHaveBeenCalledTimes(1);
    expect(accessTo(PAGE_2)).toEqual({ granted: false, credentials: false });

    accept();
    confirm(probe("page-1").id);
    await vi.waitFor(() =>
      expect(accessTo(PAGE_2)).toEqual({ granted: true, credentials: true }),
    );
    expect(askedOf("page-2")).toEqual(["granted"]);
    expect(openAccess).toHaveBeenCalledTimes(1);
    expect(requestToken).toHaveBeenCalledTimes(2);
  });

  it("are asked at once where a token is held", async () => {
    accept();
    const first = watch(probe("page-1"));
    await vi.waitFor(() => expect(first.last().kind).toBe("granted"));
    // Told once each has been, for one that waits on the answer (`Download/print.ts`).
    await awaitAccess(PAGE_2, [probe("page-2")]);
    expect(accessTo(PAGE_2)?.granted).toBe(true);
    expect(requestToken).toHaveBeenCalledTimes(1);
  });

  it("tell each that waits as the answer under way comes, asked once", async () => {
    accept();
    const first = watch(probe("page-1"));
    await vi.waitFor(() => expect(first.last().kind).toBe("granted"));
    let answer: (result: { status: number }) => void = () => undefined;
    vi.mocked(runProbe).mockImplementationOnce(
      () => new Promise((resolve) => (answer = resolve)),
    );
    void awaitAccess(PAGE_2, [probe("page-2")]);
    const second = awaitAccess(PAGE_2, [probe("page-2")]);
    answer({ status: 200 });
    await second;
    expect(accessTo(PAGE_2)?.granted).toBe(true);
    expect(askedOf("page-2")).toHaveLength(1);
  });

  it("tell one that waits as they are asked again with a token just had", async () => {
    // A still that asked before the user was let in, then Print pressed as they are.
    await awaitAccess(PAGE_2, [probe("page-2")]);
    const first = watch(probe("page-1"));
    await vi.waitFor(() => expect(first.last().kind).toBe("prompt"));
    accept();
    let answer: (result: { status: number }) => void = () => undefined;
    vi.mocked(runProbe).mockImplementation((id) =>
      id === probe("page-2").id
        ? new Promise((resolve) => (answer = resolve))
        : Promise.resolve({ status: 200 }),
    );
    confirm(probe("page-1").id);
    await vi.waitFor(() => expect(first.last().kind).toBe("granted"));
    expect(accessTo(PAGE_2)?.granted).toBe(false);
    const waiting = awaitAccess(PAGE_2, [probe("page-2")]);
    answer({ status: 200 });
    await waiting;
    expect(accessTo(PAGE_2)?.granted).toBe(true);
  });

  it("never open an access service's page, nor ask its token service, a kiosk's neither", async () => {
    accept();
    awaitAccess(PAGE_2, [probe("kiosk-2", service("kiosk"))]);
    const first = watch(probe("page-1"));
    await vi.waitFor(() => expect(first.last().kind).toBe("granted"));
    await vi.waitFor(() => expect(runProbe).toHaveBeenCalledTimes(2));
    // The active service's token serves no kiosk.
    expect(askedOf("kiosk-2")).toEqual([]);
    expect(openAccess).not.toHaveBeenCalled();
    expect(requestToken).toHaveBeenCalledTimes(1);
    expect(accessTo(PAGE_2)?.granted).toBe(false);
  });

  it("are let go as the user logs out, and asked again once a token is had", async () => {
    accept();
    const first = watch(probe("page-1"));
    awaitAccess(PAGE_2, [probe("page-2")]);
    await vi.waitFor(() => expect(accessTo(PAGE_2)?.granted).toBe(true));
    logOut(granted(first));
    expect(accessTo(PAGE_2)).toEqual({ granted: false, credentials: false });
    await vi.waitFor(() => expect(first.last().kind).toBe("prompt"));
    confirm(probe("page-1").id);
    await vi.waitFor(() => expect(accessTo(PAGE_2)?.granted).toBe(true));
  });

  it("are not granted by a token let go while they were asked with it", async () => {
    accept();
    const first = watch(probe("page-1"));
    await vi.waitFor(() => expect(first.last().kind).toBe("granted"));
    let answer: (result: { status: number }) => void = () => undefined;
    vi.mocked(runProbe).mockImplementationOnce(
      () => new Promise((resolve) => (answer = resolve)),
    );
    awaitAccess(PAGE_2, [probe("page-2")]);
    logOut(granted(first));
    answer({ status: 200 });
    await vi.waitFor(() => expect(first.last().kind).toBe("prompt"));
    expect(accessTo(PAGE_2)?.granted).toBe(false);
  });

  it("are asked with no token where a probe of their access service let the user in with none", async () => {
    // A provider that knows the user's address: every probe answers 200 with no token.
    vi.mocked(runProbe).mockResolvedValue({ status: 200 });
    awaitAccess(PAGE_2, [probe("page-2")]);
    const first = watch(probe("page-1"));
    await vi.waitFor(() =>
      expect(accessTo(PAGE_2)).toEqual({ granted: true, credentials: false }),
    );
    expect(first.last()).toMatchObject({ kind: "granted", credentials: false });
    // One made afterward, too.
    const PAGE_3 = "https://example.org/image/page-3";
    awaitAccess(PAGE_3, [probe("page-3")]);
    await vi.waitFor(() => expect(accessTo(PAGE_3)?.granted).toBe(true));
    expect(requestToken).not.toHaveBeenCalled();
  });

  it("are asked in full once a Body shows them", async () => {
    awaitAccess(PAGE_2, [probe("page-2")]);
    const shown = watch(probe("page-2"));
    await vi.waitFor(() => expect(shown.last().kind).toBe("prompt"));
    // Its token service asked quietly first, as for any probe a Body shows.
    expect(requestToken).toHaveBeenCalledTimes(1);
  });

  it("keep their images as a token's life ends and another is had, else are let go", async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(requestToken).mockResolvedValue({
        accessToken: "granted",
        expiresIn: 60,
      });
      const first = watch(probe("page-1"));
      awaitAccess(PAGE_2, [probe("page-2")]);
      await vi.waitFor(() => expect(accessTo(PAGE_2)?.granted).toBe(true));
      expect(first.last().kind).toBe("granted");
      const changes = vi.fn();
      const stop = subscribeAccess(changes);

      // Its life over, another is had quietly: the picture is never let go.
      await vi.advanceTimersByTimeAsync(50_000);
      await vi.waitFor(() => expect(askedOf("page-2")).toHaveLength(2));
      expect(accessTo(PAGE_2)?.granted).toBe(true);
      expect(changes).not.toHaveBeenCalled();

      // Over again, and none to be had: let go, as the Body's prompt shows.
      vi.mocked(requestToken).mockResolvedValue({ error: "missingAspect" });
      await vi.advanceTimersByTimeAsync(50_000);
      await vi.waitFor(() => expect(first.last().kind).toBe("prompt"));
      await vi.waitFor(() => expect(accessTo(PAGE_2)?.granted).toBe(false));
      stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
