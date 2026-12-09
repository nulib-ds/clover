import { probesOf } from "./probes";

const PROBE = "https://example.org/auth/v2/probe/page-1";
const ACCESS = "https://example.org/auth/v2/access/clickthrough";

describe("probesOf", () => {
  it("finds a probe beside an image service and inside it once (Wellcome's bodies)", () => {
    const reference = {
      id: PROBE,
      type: "AuthProbeService2",
      service: [{ id: ACCESS, type: "AuthAccessService2" }],
    };
    const probes = probesOf([
      {
        "@id": "https://example.org/image/page-1",
        "@type": "ImageService2",
        profile: "http://iiif.io/api/image/2/level1.json",
        service: [
          {
            "@id": "https://example.org/auth/clickthrough",
            "@type": "AuthCookieService1",
          },
          reference,
        ],
      },
      {
        "@id": "https://example.org/auth/clickthrough",
        "@type": "AuthCookieService1",
      },
      reference,
    ]);
    expect(probes).toEqual([reference]);
  });

  it("reads an info.json's own service, a bare object, and JSON-LD's names", () => {
    expect(probesOf({ "@id": PROBE, "@type": "AuthProbeService2" })).toEqual([
      { "@id": PROBE, "@type": "AuthProbeService2", id: PROBE },
    ]);
  });

  it("fills a probe written twice from the one that says more", () => {
    const probes = probesOf([
      { id: PROBE, type: "AuthProbeService2" },
      {
        id: PROBE,
        type: "AuthProbeService2",
        errorHeading: { en: ["No access"] },
      },
    ]);
    expect(probes).toEqual([
      {
        id: PROBE,
        type: "AuthProbeService2",
        errorHeading: { en: ["No access"] },
      },
    ]);
  });

  it("finds nothing where no probe is declared, or deeper than an image service", () => {
    expect(probesOf(undefined)).toEqual([]);
    expect(
      probesOf([{ id: "https://example.org/image", type: "ImageService3" }]),
    ).toEqual([]);
    expect(
      probesOf([
        {
          id: "https://example.org/image",
          type: "ImageService3",
          service: [
            {
              id: "https://example.org/other",
              type: "Service",
              service: [{ id: PROBE, type: "AuthProbeService2" }],
            },
          ],
        },
      ]),
    ).toEqual([]);
  });
});
