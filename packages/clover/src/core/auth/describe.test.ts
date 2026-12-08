import { describeProbe } from "./describe";

const PROBE = "https://example.org/auth/v2/probe/page-1";
const ACCESS = "https://example.org/auth/v2/access/clickthrough";
const TOKEN = "https://example.org/auth/v2/access/token";
const LOGOUT = "https://example.org/auth/v2/access/clickthrough/logout";

/** As Wellcome writes it: the access service once, in the Manifest's `services`. */
const services = [
  { id: "https://example.org/presentation/b1#tracking", type: "Text" },
  {
    id: ACCESS,
    type: "AuthAccessService2",
    profile: "active",
    label: { en: ["Content advisory"] },
    heading: { en: ["Content advisory"] },
    note: { en: ["<p>This material may be upsetting.</p>"] },
    confirmLabel: { en: ["Accept Terms and Open"] },
    service: [
      { id: TOKEN, type: "AuthAccessTokenService2" },
      {
        id: LOGOUT,
        type: "AuthLogoutService2",
        label: { en: ["Log out of Example"] },
      },
    ],
  },
];

describe("describeProbe", () => {
  it("reads an access service a probe refers to from the Manifest's services", () => {
    const probe = describeProbe(
      {
        id: PROBE,
        type: "AuthProbeService2",
        service: [{ id: ACCESS, type: "AuthAccessService2" }],
      },
      services,
    );
    expect(probe).toEqual({
      id: PROBE,
      access: [
        {
          id: ACCESS,
          profile: "active",
          label: { en: ["Content advisory"] },
          heading: { en: ["Content advisory"] },
          note: { en: ["<p>This material may be upsetting.</p>"] },
          confirmLabel: { en: ["Accept Terms and Open"] },
          token: { id: TOKEN, errorHeading: undefined, errorNote: undefined },
          logout: { id: LOGOUT, label: { en: ["Log out of Example"] } },
        },
      ],
      errorHeading: undefined,
      errorNote: undefined,
    });
  });

  it("reads one described in place, as an info.json gives it, its service a bare object", () => {
    const probe = describeProbe({
      id: PROBE,
      type: "AuthProbeService2",
      errorHeading: { en: ["No access"] },
      service: {
        id: ACCESS,
        type: "AuthAccessService2",
        profile: "active",
        label: { en: ["Log in to Example"] },
        service: {
          id: TOKEN,
          type: "AuthAccessTokenService2",
          errorNote: { en: ["Try again later."] },
        },
      },
    });
    expect(probe.errorHeading).toEqual({ en: ["No access"] });
    expect(probe.access).toHaveLength(1);
    expect(probe.access[0]).toMatchObject({
      id: ACCESS,
      label: { en: ["Log in to Example"] },
      token: { id: TOKEN, errorNote: { en: ["Try again later."] } },
      logout: undefined,
    });
  });

  it("orders its access services as a client tries them: external, kiosk, active", () => {
    const service = (profile: string, id?: string) => ({
      ...(id ? { id } : {}),
      type: "AuthAccessService2",
      profile,
      service: [{ id: `${TOKEN}/${profile}`, type: "AuthAccessTokenService2" }],
    });
    const probe = describeProbe({
      id: PROBE,
      type: "AuthProbeService2",
      service: [
        service("active", `${ACCESS}/active`),
        service("kiosk", `${ACCESS}/kiosk`),
        service("external", `${ACCESS}/external`),
      ],
    });
    expect(probe.access.map(({ profile, id }) => [profile, id])).toEqual([
      // An external service has no page: its id is ignored.
      ["external", undefined],
      ["kiosk", `${ACCESS}/kiosk`],
      ["active", `${ACCESS}/active`],
    ]);
  });

  it("leaves out an access service it cannot use", () => {
    const token = [{ id: TOKEN, type: "AuthAccessTokenService2" }];
    const probe = describeProbe({
      id: PROBE,
      type: "AuthProbeService2",
      service: [
        // A profile Authorization Flow 2.0 does not define.
        {
          id: ACCESS,
          type: "AuthAccessService2",
          profile: "login",
          service: token,
        },
        // No page to open.
        { type: "AuthAccessService2", profile: "active", service: token },
        // No token service.
        { id: ACCESS, type: "AuthAccessService2", profile: "active" },
        // Auth 1.0's, which this version does not read.
        {
          "@id": ACCESS,
          "@type": "AuthCookieService1",
          profile: "http://iiif.io/api/auth/1/clickthrough",
        },
      ],
    });
    expect(probe.access).toEqual([]);
  });
});
