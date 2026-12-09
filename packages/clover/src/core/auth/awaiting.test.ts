import { askAwaiting, awaitAccess, resetAwaiting } from "./awaiting";

const SERVICE = "https://example.org/image/page-1";

afterEach(resetAwaiting);

describe("awaitAccess", () => {
  it("hands each picture waiting to the flow once, as it begins and as one comes", () => {
    const probes = [
      { id: "https://example.org/probe", type: "AuthProbeService2" },
    ];
    const request = { fetch: vi.fn() };
    awaitAccess(SERVICE, probes, request);
    awaitAccess(SERVICE, probes, request);
    const asked = vi.fn();
    askAwaiting(asked);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(asked).toHaveBeenCalledWith(SERVICE, probes, request);
    const other = "https://example.org/image/page-2";
    awaitAccess(other, probes);
    expect(asked).toHaveBeenLastCalledWith(other, probes, undefined);
    expect(asked).toHaveBeenCalledTimes(2);
  });
});
