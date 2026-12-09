import {
  AccessError,
  accessTo,
  isAccessError,
  resetAccess,
  setAccess,
  subscribeAccess,
} from "./access";

const SERVICE = "https://example.org/image/page-1";

afterEach(resetAccess);

describe("accessTo", () => {
  it("knows nothing of an address no probe covers", () => {
    expect(accessTo(SERVICE)).toBeUndefined();
    expect(accessTo(undefined)).toBeUndefined();
  });

  it("reads an image service's access for its requests and its info.json", () => {
    setAccess(SERVICE, { granted: true, credentials: true });
    const granted = { granted: true, credentials: true };
    expect(accessTo(SERVICE)).toEqual(granted);
    expect(accessTo(`${SERVICE}/info.json`)).toEqual(granted);
    expect(accessTo(`${SERVICE}/0,0,512,512/512,/0/default.jpg`)).toEqual(
      granted,
    );
    expect(accessTo(`${SERVICE}/full/max/0/default.webp`)).toEqual(granted);
    expect(
      accessTo("https://example.org/image/page-2/full/max/0/default.jpg"),
    ).toBeUndefined();
  });

  it("reads another resource's access by its own address", () => {
    const image = "https://example.org/files/page-1.jpg";
    setAccess(image, { granted: false, credentials: false });
    expect(accessTo(image)).toEqual({ granted: false, credentials: false });
  });
});

describe("setAccess", () => {
  it("tells its listeners when what is known changes, and only then", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAccess(listener);
    setAccess(SERVICE, { granted: true, credentials: false });
    setAccess(SERVICE, { granted: true, credentials: false });
    expect(listener).toHaveBeenCalledTimes(1);
    setAccess(SERVICE, { granted: true, credentials: true });
    setAccess(SERVICE, null);
    setAccess(SERVICE, null);
    expect(listener).toHaveBeenCalledTimes(3);
    expect(accessTo(SERVICE)).toBeUndefined();
    unsubscribe();
    setAccess(SERVICE, { granted: false, credentials: false });
    expect(listener).toHaveBeenCalledTimes(3);
  });
});

describe("AccessError", () => {
  it("says where access waits, by its name", () => {
    const probes = [
      { id: "https://example.org/probe", type: "AuthProbeService2" },
    ];
    const error = new AccessError(SERVICE, probes, "image-1");
    expect(isAccessError(error)).toBe(true);
    expect(error).toMatchObject({ address: SERVICE, probes, image: "image-1" });
    expect(isAccessError(new Error("other"))).toBe(false);
    expect(isAccessError(null)).toBe(false);
  });
});
