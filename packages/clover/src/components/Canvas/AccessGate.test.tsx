import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";

import Canvas from ".";
import AccessGate from "./AccessGate";
import { Root } from "../Root/Root";
import { p4 } from "../../fixtures/presentation4";
import { AccessError, accessTo, resetAccess } from "../../core/auth/access";
import { resetChecks, watchProbe } from "../../core/auth/check";
import {
  openAccess,
  openLogout,
  requestToken,
  runProbe,
  untilBack,
} from "../../core/auth/flow";
import { stubViewport } from "./testing/viewport";

/*
 * IIIF Authorization Flow 2.0's gate, alone and in the Canvas it holds back. The flow's
 * steps that reach the browser (a probe's request, a token's frame, a tab) are stood in
 * for, as `core/auth/check.test.ts` stands in for them.
 */
vi.mock("../../core/auth/flow", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../core/auth/flow")>()),
  runProbe: vi.fn(),
  requestToken: vi.fn(),
  openAccess: vi.fn(),
  untilBack: vi.fn(),
  openLogout: vi.fn(),
}));

// The rest is its own: only how often the gate begins to watch is counted.
vi.mock("../../core/auth/check", async (importOriginal) => {
  const own = await importOriginal<typeof import("../../core/auth/check")>();
  return { ...own, watchProbe: vi.fn(own.watchProbe) };
});

const TOKEN_ID = "https://example.org/auth/token";
const ACCESS_ID = "https://example.org/auth/clickthrough";

/** An active access service, as Wellcome's clickthrough writes one. */
const access = {
  id: ACCESS_ID,
  type: "AuthAccessService2",
  profile: "active",
  label: { en: ["Example Library"] },
  heading: { en: ["Restricted material"] },
  note: {
    en: [
      "<p>This item may contain sensitive material.</p><ul><li>Read the terms</li><li>Accept them to view it</li></ul>",
    ],
  },
  confirmLabel: { en: ["Accept terms and open"] },
  service: [
    {
      id: TOKEN_ID,
      type: "AuthAccessTokenService2",
      errorHeading: { en: ["The terms were not accepted"] },
      errorNote: { en: ["Accept the terms in the new tab to view this item."] },
    },
    {
      id: "https://example.org/auth/logout",
      type: "AuthLogoutService2",
      label: { en: ["Log out of Example Library"] },
    },
  ],
};

const probe = (name: string, service: unknown = access) => ({
  id: `https://example.org/probe/${name}`,
  type: "AuthProbeService2",
  service: [service],
});

const guarded = (...names: string[]) =>
  names.map((name) => ({
    address: `https://example.org/iiif/${name}`,
    probes: [probe(name)],
  }));

/** The new tab, and the user coming back from it, once `back()` is called. */
let back: (final?: boolean) => void;
const tab = { closed: false } as Window;

beforeEach(() => {
  // Only the token the access service grants opens the resource.
  vi.mocked(runProbe).mockImplementation(async (_id, token) => ({
    status: token === "granted" ? 200 : 401,
  }));
  // No cookie yet: asked quietly, the token service has nothing to give.
  vi.mocked(requestToken).mockResolvedValue({ error: "missingAspect" });
  vi.mocked(openAccess).mockReturnValue(tab);
  vi.mocked(untilBack).mockImplementation(
    () =>
      new Promise((resolve) => {
        back = (final = true) => resolve({ final });
      }),
  );
});

afterEach(() => {
  // Unmounted first: a Canvas still mounted would follow the access forgotten.
  cleanup();
  resetChecks();
  resetAccess();
  vi.clearAllMocks();
});

/** The user accepts in the new tab: its token service has a token now. */
const accept = () =>
  vi.mocked(requestToken).mockResolvedValue({
    accessToken: "granted",
    expiresIn: 3600,
  });

const gate = (props: Partial<React.ComponentProps<typeof AccessGate>> = {}) => {
  const onShown = vi.fn();
  const onGranted = vi.fn();
  const onLogOuts = vi.fn();
  const view = render(
    <AccessGate
      guarded={guarded("page-1")}
      shown
      onShown={onShown}
      onGranted={onGranted}
      onLogOuts={onLogOuts}
      {...props}
    />,
  );
  return { ...view, onShown, onGranted, onLogOuts };
};

describe("AccessGate", () => {
  it("says what access takes before anything opens, in the provider's words", async () => {
    const { onShown } = gate();
    const group = await screen.findByRole("group", {
      name: "Restricted material",
    });
    // The note's lists are kept, its words the provider's, once they are made safe.
    const items = await within(group).findAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Read the terms",
      "Accept them to view it",
    ]);
    // Named by the institution, which neither the heading nor the button says.
    expect(within(group).getByText("Example Library")).toBeInTheDocument();
    const button = within(group).getByRole("button", {
      name: "Accept terms and open",
    });
    expect(button).toHaveAccessibleDescription("Opens in a new tab.");
    expect(button).toHaveAttribute("lang", "en");
    // Why a try failed is said only once one has.
    expect(group).not.toHaveTextContent("The terms were not accepted");
    // Said as it comes, a moment after it shows.
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Restricted material",
      ),
    );
    expect(onShown).toHaveBeenLastCalledWith(true);
    // Nothing opens before the press.
    expect(openAccess).not.toHaveBeenCalled();
  });

  it("watches a probe once where the page writes its request in place", async () => {
    const given = (token: string) => ({
      guarded: guarded("page-1"),
      shown: true,
      request: { headers: { "X-Token": token } },
      onShown: vi.fn(),
      onGranted: vi.fn(),
      onLogOuts: vi.fn(),
    });
    const { rerender } = render(<AccessGate {...given("one")} />);
    await screen.findByRole("group", { name: "Restricted material" });
    rerender(<AccessGate {...given("one")} />);
    expect(watchProbe).toHaveBeenCalledTimes(1);

    rerender(<AccessGate {...given("two")} />);
    expect(watchProbe).toHaveBeenCalledTimes(2);
  });

  it("opens the access service in a new tab, and grants each resource it serves with one press", async () => {
    const { onShown, onGranted } = gate({
      guarded: guarded("page-1", "page-2"),
    });
    // One prompt for the access service, however many resources it guards.
    const button = await screen.findByRole("button", {
      name: "Accept terms and open",
    });
    expect(screen.getAllByRole("button")).toHaveLength(1);
    button.focus();
    fireEvent.click(button);
    expect(openAccess).toHaveBeenCalledWith(ACCESS_ID);
    expect(button).toHaveAccessibleDescription(
      "Finish in the new tab, then come back here.",
    );
    // No time limit: it waits for the user as long as they take (WCAG 2.2.1).
    accept();
    await act(async () => back());
    await waitFor(() => expect(onShown).toHaveBeenLastCalledWith(false));
    expect(screen.queryByRole("button")).toBeNull();
    // Said as it comes, a moment after it shows.
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Access granted."),
    );
    // Focus was on the prompt, which goes: to the view it opened (WCAG 2.4.3).
    expect(onGranted).toHaveBeenCalledTimes(1);
    for (const name of ["page-1", "page-2"])
      expect(accessTo(`https://example.org/iiif/${name}`)).toEqual({
        granted: true,
        credentials: true,
      });
  });

  it("offers to log out of the access service that let it show, then asks again", async () => {
    const { onLogOuts } = gate();
    fireEvent.click(
      await screen.findByRole("button", { name: "Accept terms and open" }),
    );
    accept();
    await act(async () => back());
    await waitFor(() =>
      expect(onLogOuts).toHaveBeenLastCalledWith([
        expect.objectContaining({
          label: { en: ["Log out of Example Library"] },
        }),
      ]),
    );
    // Pressed in the controls: its logout page opens in a new tab, its token goes.
    const { onLogOut } = onLogOuts.mock.lastCall![0][0];
    vi.mocked(requestToken).mockResolvedValue({ error: "missingAspect" });
    act(() => onLogOut());
    expect(openLogout).toHaveBeenCalledWith(
      expect.objectContaining({ id: "https://example.org/auth/logout" }),
    );
    // Asked again, its token service not asked quietly first: focus to the gate.
    const group = await screen.findByRole("group", {
      name: "Restricted material",
    });
    await waitFor(() => expect(group).toHaveFocus());
    expect(accessTo("https://example.org/iiif/page-1")).toEqual({
      granted: false,
      credentials: false,
    });
    expect(onLogOuts).toHaveBeenLastCalledWith([]);
  });

  it("says when the browser blocks the new tab", async () => {
    vi.mocked(openAccess).mockReturnValue(null);
    gate();
    const button = await screen.findByRole("button", {
      name: "Accept terms and open",
    });
    fireEvent.click(button);
    const blocked =
      "Your browser blocked the new tab. Allow pop-ups for this page, then try again.";
    await waitFor(() => expect(button).toHaveAccessibleDescription(blocked));
    // Said as it comes, a moment after it shows.
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(blocked),
    );
  });

  it("says why a try failed once it has, in the provider's words", async () => {
    gate();
    const button = await screen.findByRole("button", {
      name: "Accept terms and open",
    });
    fireEvent.click(button);
    // Back from the tab, with no token: the terms were not accepted.
    await act(async () => back());
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Accept terms and open" }),
      ).toHaveAccessibleDescription(
        "The terms were not accepted Accept the terms in the new tab to view this item. Opens in a new tab.",
      ),
    );
    // Said as it comes, a moment after it shows.
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "The terms were not accepted",
      ),
    );
  });

  it("says when nothing is left to try, in the provider's words", async () => {
    const external = {
      type: "AuthAccessService2",
      profile: "external",
      label: { en: ["Example network"] },
      service: [
        {
          id: `${TOKEN_ID}/external`,
          type: "AuthAccessTokenService2",
          errorHeading: { en: ["Not on the network"] },
        },
      ],
    };
    gate({
      guarded: [
        {
          address: "https://example.org/iiif/staff",
          probes: [probe("staff", external)],
        },
      ],
    });
    expect(
      await screen.findByRole("group", { name: "Not on the network" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    // Said as it comes, a moment after it shows.
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Not on the network",
      ),
    );
  });

  it("shows nothing while a placeholder holds the view back", async () => {
    const { onShown } = gate({ shown: false });
    await waitFor(() => expect(runProbe).toHaveBeenCalled());
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(onShown).not.toHaveBeenCalledWith(true);
  });

  it("keeps its keys to itself, so none moves the view it stands in for", async () => {
    const onKeyDown = vi.fn();
    render(
      <div onKeyDown={onKeyDown}>
        <AccessGate
          guarded={guarded("page-1")}
          shown
          onShown={vi.fn()}
          onGranted={vi.fn()}
          onLogOuts={vi.fn()}
        />
      </div>,
    );
    const button = await screen.findByRole("button", {
      name: "Accept terms and open",
    });
    fireEvent.keyDown(button, { key: "ArrowLeft" });
    expect(onKeyDown).not.toHaveBeenCalled();
  });
});

/*
 * The Canvas, its renderer stood in for as the Canvas's own tests do: the renderer finds
 * the image under a probe (`AccessError`) as it reads its `info.json`.
 */
const listeners: Record<string, (detail?: unknown) => void> = {};
let renderer: Record<string, any>;

vi.mock("../../lib/renderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/renderer")>()),
  CanvasRenderer: vi.fn().mockImplementation(() => renderer),
}));

const SERVICE = "https://example.org/iiif/page-1";

/** A book of one page under a probe, its access service described once, as Wellcome's. */
const book = p4({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: "https://example.org/manifest",
  type: "Manifest",
  label: { en: ["A restricted book"] },
  services: [access],
  items: [
    {
      id: "https://example.org/canvas/1",
      type: "Canvas",
      label: { en: ["Page 1"] },
      width: 1000,
      height: 1500,
      items: [
        {
          id: "https://example.org/canvas/1/page",
          type: "AnnotationPage",
          items: [
            {
              id: "https://example.org/canvas/1/image",
              type: "Annotation",
              motivation: "painting",
              target: "https://example.org/canvas/1",
              body: {
                id: `${SERVICE}/full/max/0/default.jpg`,
                type: "Image",
                format: "image/jpeg",
                width: 1000,
                height: 1500,
                service: [
                  {
                    id: "https://example.org/probe/page-1",
                    type: "AuthProbeService2",
                    service: [{ id: ACCESS_ID, type: "AuthAccessService2" }],
                  },
                  { id: SERVICE, type: "ImageService3", profile: "level1" },
                ],
              },
            },
          ],
        },
      ],
    },
  ],
});

/** The view opens; the controls it loads on demand arrive (`index.test.tsx`'s `open`). */
const open = async () => {
  act(() => listeners.open());
  await act(async () => {
    await Promise.all([
      import("./ImageControls"),
      import("./ChoiceMenu"),
      import("./ControlsFade"),
      import("../../core/content-state"),
    ]);
  });
};

describe("Canvas, under a probe", () => {
  let viewport: ReturnType<typeof stubViewport>;
  beforeEach(() => {
    viewport = stubViewport();
    // Nothing here reaches the network.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 })),
    );
    renderer = {
      host: document.createElement("div"),
      setImages: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn(),
      setGestures: vi.fn(),
      setDismiss: vi.fn(),
      dispose: vi.fn(),
      isOpen: false,
      backendKind: "webgl2",
      getBounds: () => ({ x: 0, y: 0, width: 1000, height: 1500 }),
      viewLimits: () => ({ atMax: false, atMin: false, atHome: true }),
      zoomBy: vi.fn(),
      rotateBy: vi.fn(),
      home: vi.fn(),
      invalidate: vi.fn(),
      fitItemRect: vi.fn(),
      fitBounds: vi.fn(),
      fitAnnotation: vi.fn(),
      attachNavigator: vi.fn(() => vi.fn()),
      itemRectToWorld: vi.fn((_: number, rect: any) => rect),
      overlays: {
        container: document.createElement("div"),
        add: vi.fn(() => vi.fn()),
      },
      on: (event: string, listener: (detail?: unknown) => void) => {
        listeners[event] = listener;
        return () => delete listeners[event];
      },
    };
  });
  afterEach(() => {
    viewport.restore();
    vi.unstubAllGlobals();
  });

  it("holds the Body back behind the gate, then draws it once access is granted", async () => {
    render(
      <Root iiifContent={book}>
        <Canvas />
      </Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalledTimes(1));
    const [[image]] = renderer.setImages.mock.calls[0];
    // The probe the body declares goes with its image.
    expect(image.probes).toEqual([
      expect.objectContaining({ id: "https://example.org/probe/page-1" }),
    ]);
    // Its info.json says so: the renderer asks for nothing more of it.
    act(() =>
      listeners.error([new AccessError(SERVICE, image.probes, image.id)]),
    );
    const button = await screen.findByRole("button", {
      name: "Accept terms and open",
    });
    // The access service the Manifest describes once, read through the probe's reference.
    expect(
      screen.getByRole("group", { name: "Restricted material" }),
    ).toBeInTheDocument();
    const viewportElement = screen.getByTestId("clover-canvas-viewport");
    // Nothing to move or zoom: no role, keys or loading mark of a view.
    expect(viewportElement).not.toHaveAttribute("aria-roledescription");
    expect(viewportElement).not.toHaveAttribute("aria-keyshortcuts");
    // The gate says what the Body waits for, in place of the loading mark.
    await waitFor(() =>
      expect(viewportElement).toHaveAttribute("aria-busy", "false"),
    );
    expect(document.querySelector(".clover-loading")).toBeNull();
    expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
    expect(
      document.querySelector(".clover-body-unloadable [role=status]"),
    ).toBeEmptyDOMElement();

    button.focus();
    fireEvent.click(button);
    accept();
    await act(async () => back());
    // Granted: the view is asked for again, and focus goes to it.
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalledTimes(2));
    expect(
      screen.queryByRole("button", { name: "Accept terms and open" }),
    ).toBeNull();
    expect(viewportElement).toHaveFocus();
    await open();
    expect(viewportElement).toHaveAttribute(
      "aria-roledescription",
      "zoomable image",
    );
  });

  it("offers Log out in its controls once access is granted, and lets the view go as it is pressed", async () => {
    render(
      <Root iiifContent={book}>
        <Canvas />
      </Root>,
    );
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalledTimes(1));
    const [[image]] = renderer.setImages.mock.calls[0];
    act(() =>
      listeners.error([new AccessError(SERVICE, image.probes, image.id)]),
    );
    // Nothing to log out of while the view waits.
    const accept_ = await screen.findByRole("button", {
      name: "Accept terms and open",
    });
    expect(screen.queryByRole("button", { name: /Log out/ })).toBeNull();
    fireEvent.click(accept_);
    accept();
    await act(async () => back());
    await waitFor(() => expect(renderer.setImages).toHaveBeenCalledTimes(2));
    await open();
    // Named by its logout service, in the Body's controls.
    const logOut = await screen.findByRole("button", {
      name: "Log out of Example Library",
    });
    expect(logOut).toHaveAttribute("data-button", "log-out");
    renderer.clear.mockClear();
    vi.mocked(requestToken).mockResolvedValue({ error: "missingAspect" });
    logOut.focus();
    fireEvent.click(logOut);
    // Its page in a new tab, in the press itself; the view gone, and the gate back.
    expect(openLogout).toHaveBeenCalledWith(
      expect.objectContaining({ id: "https://example.org/auth/logout" }),
    );
    const group = await screen.findByRole("group", {
      name: "Restricted material",
    });
    expect(renderer.clear).toHaveBeenCalled();
    expect(renderer.setImages).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: /Log out/ })).toBeNull();
    // Focus, on the control gone, to the gate asking again (WCAG 2.4.3).
    await waitFor(() => expect(group).toHaveFocus());
  });
});
