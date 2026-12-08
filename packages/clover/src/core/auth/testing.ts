/**
 * For tests: image services as their servers answer `info.json`, one whose provider
 * controls access (IIIF Authorization Flow 2.0) and any other open, for `request.fetch`
 * (`vi.fn(answer)`).
 */

/** An image service under a probe. */
export const RESTRICTED = "https://example.org/iiif/restricted";
/** Its probe service. */
export const PROBE = { id: `${RESTRICTED}/probe`, type: "AuthProbeService2" };
/** What its provider leaves open: the resource's own small picture. */
export const FALLBACK = "https://example.org/small.jpg";

/** An Image API 3 service at level 2, this size. */
export const level2 = (id: string, width = 4000, height = 3000) => ({
  "@context": "http://iiif.io/api/image/3/context.json",
  id,
  type: "ImageService3",
  protocol: "http://iiif.io/api/image",
  profile: "level2",
  width,
  height,
});

/**
 * A server's answer to `info.json`: for `RESTRICTED`, 401 and the info.json itself with
 * its probe, as a provider that controls access answers; for any other, the service open.
 */
export async function answer(input: RequestInfo | URL): Promise<Response> {
  const id = (input instanceof Request ? input.url : String(input)).replace(
    /\/info\.json$/,
    "",
  );
  return id === RESTRICTED
    ? new Response(JSON.stringify({ ...level2(id), service: [PROBE] }), {
        status: 401,
      })
    : new Response(JSON.stringify(level2(id)));
}

/** Long enough for every picture under way to be made. */
export const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
