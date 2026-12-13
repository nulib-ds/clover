/**
 * IIIF Authorization Flow 2.0 as a provider offers it, for trying Clover's gate in
 * `npm run dev`, live only: a session needs a server, which the published docs are not.
 * Four ways in, each a Manifest of two of the `paged` catalog's pages, whose images are
 * served under the mock's own image services, answering only a browser with the mock's
 * cookie for that way in (2026-12-07):
 *
 * - `clickthrough`: an active service whose page asks the user to accept its terms;
 * - `login`: an active service whose page stands in for a library's login, with no
 *   credentials: a button logs in as the test reader;
 * - `kiosk`: a kiosk service, opened with no press, whose page lets the user in at once;
 * - `external`: an external service, which grants access only to a browser "on the
 *   library's network", one that has opened the mock's `network` page.
 *
 * The active and kiosk services are described once, in the Manifest's `services`, and
 * named by each image's probe, as Wellcome Collection's are; the external service, which
 * has no page and so no `id` to name it by, is described in full in each probe. Every
 * `info.json` describes its probe and access service in full, as the Image API requires,
 * and answers 401 without the cookie, the image described all the same. Each Canvas's
 * `thumbnail` and its image's own `id` are Northwestern's, and open, as Wellcome's are.
 *
 * `app/api/mocks/auth/[...path]/route.dev.ts` serves it, at `/api/mocks/auth/…`,
 * fetching the tiles from Northwestern's IIIF Image API for a request with the cookie.
 * Documented at /docs/mocks.
 *
 * @see https://iiif.io/api/auth/2.0/
 */

const UPSTREAM = "https://iiif.dc.library.northwestern.edu/iiif/3";

/** The catalog's pages each way in shows: its label, its image, and its size. */
const PAGES = {
  "page-24": ["Page 24", "afc3271d-008d-4eb5-9751-df5ec20c8204", 4734, 4654],
  "page-25": ["Page 25", "6372c738-8e4d-4a02-abb1-f28efb3ec5dd", 4726, 4657],
  "page-26": ["Page 26", "426eb296-f63a-4d1a-b470-4b2d87e329b1", 4745, 4652],
  "page-27": ["Page 27", "4c361bcc-d098-4575-a658-85336819324d", 4736, 4672],
  "front-cover": [
    "Front Cover",
    "7ff31828-e562-4cbe-b517-74baace7745c",
    4756,
    4700,
  ],
  "page-3": ["Page 3", "c9eae5ed-1021-4e71-a81f-3ae39341927c", 4721, 4663],
};

const en = (text) => ({ en: [text] });

/** Each way in: its pages, its access service's profile, and the words it gives. */
export const WAYS = {
  clickthrough: {
    pages: ["page-24", "page-25"],
    profile: "active",
    label: "Clover's mock library",
    heading: "Sensitive material",
    note: "<p>This catalog is shown behind a clickthrough, as a library shows material some may find upsetting.</p><ul><li>Accept the terms to view it.</li><li>Your acceptance lasts until you log out.</li></ul>",
    confirmLabel: "Accept terms and open",
    page: {
      title: "Terms of use",
      words:
        "This page stands in for a library's terms of use. Accept them to view the catalog in Clover.",
      button: "Accept terms",
    },
    errorHeading: "The terms were not accepted",
    errorNote: "Accept the terms in the new tab, then come back here.",
  },
  login: {
    pages: ["page-26", "page-27"],
    profile: "active",
    label: "Clover's mock library",
    heading: "Log in to view this item",
    note: "<p>Only the library's registered readers may view this catalog.</p>",
    confirmLabel: "Log in",
    page: {
      title: "Log in",
      words:
        "This page stands in for a library's login. It asks for no name or password: the button logs in as the test reader.",
      button: "Log in as the test reader",
    },
    errorHeading: "You are not logged in",
    errorNote: "Log in in the new tab, then come back here.",
  },
  kiosk: {
    pages: ["front-cover", "page-3"],
    profile: "kiosk",
    label: "Clover's mock reading room",
    page: {
      title: "Reading room",
      words:
        "This page stands in for a reading room's computer, which lets anyone in.",
      button: "Continue",
      at: true,
    },
    errorHeading: "Not in the reading room",
    errorNote: "This catalog can be viewed only in the library's reading room.",
  },
  external: {
    pages: ["page-24", "page-25"],
    profile: "external",
    label: "Clover's mock library network",
    errorHeading: "Not on the library's network",
    errorNote:
      "This catalog can be viewed only on the library's network. Join the mock's network at /api/mocks/auth/external/network, then load this page again.",
  },
};

/** The cookie that stands for a session of `way`, as the access service sets it. */
export const cookieName = (way) => `clover-mock-auth-${way}`;

const serviceOf = (base, way, key) => `${base}/${way}/iiif/${key}`;
const probeOf = (base, way, key) => `${base}/${way}/probe/${key}`;

/** A way in's access service, in full, with its token and logout services. */
export function accessService(base, way) {
  const said = WAYS[way];
  const external = said.profile === "external";
  return {
    ...(external ? {} : { id: `${base}/${way}/access` }),
    type: "AuthAccessService2",
    profile: said.profile,
    label: en(said.label),
    ...(said.heading ? { heading: en(said.heading) } : {}),
    ...(said.note ? { note: en(said.note) } : {}),
    ...(said.confirmLabel ? { confirmLabel: en(said.confirmLabel) } : {}),
    service: [
      {
        id: `${base}/${way}/token`,
        type: "AuthAccessTokenService2",
        errorHeading: en(said.errorHeading),
        errorNote: en(said.errorNote),
      },
      ...(external
        ? []
        : [
            {
              id: `${base}/${way}/logout`,
              type: "AuthLogoutService2",
              label: en(`Log out of ${said.label}`),
            },
          ]),
    ],
  };
}

/** A page's probe: in full, else naming its access service, described once. */
function probe(base, way, key, full) {
  const service = accessService(base, way);
  return {
    id: probeOf(base, way, key),
    type: "AuthProbeService2",
    errorHeading: en(WAYS[way].errorHeading),
    errorNote: en(WAYS[way].errorNote),
    service: [
      full || !service.id
        ? service
        : { id: service.id, type: "AuthAccessService2" },
    ],
  };
}

/** A way in's Manifest: its two pages, each image under the mock's image service. */
export function manifest(base, way) {
  const said = WAYS[way];
  const id = `${base}/${way}/manifest.json`;
  const access = accessService(base, way);
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id,
    type: "Manifest",
    label: en(`White bicycles catalog, ${way}`),
    summary: en(
      `Two pages of the White Sewing Machine Company's 1896 bicycle catalog, shown behind a mock ${said.profile} access service of IIIF Authorization Flow 2.0.`,
    ),
    requiredStatement: {
      label: en("Attribution"),
      value: en(
        "Courtesy of Northwestern University Libraries. Shown behind a mock access service for testing Clover.",
      ),
    },
    ...(access.id ? { services: [access] } : {}),
    items: said.pages.map((key) => {
      const [label, image, width, height] = PAGES[key];
      const canvas = `${base}/${way}/canvas/${key}`;
      const upstream = `${UPSTREAM}/${image}`;
      return {
        id: canvas,
        type: "Canvas",
        label: en(label),
        width,
        height,
        thumbnail: [
          {
            id: `${upstream}/full/!300,300/0/default.jpg`,
            type: "Image",
            format: "image/jpeg",
            service: [
              {
                id: upstream,
                type: "ImageService3",
                profile: "level2",
              },
            ],
          },
        ],
        items: [
          {
            id: `${canvas}/page`,
            type: "AnnotationPage",
            items: [
              {
                id: `${canvas}/page/image`,
                type: "Annotation",
                motivation: "painting",
                target: canvas,
                body: {
                  id: `${upstream}/full/!200,200/0/default.jpg`,
                  type: "Image",
                  format: "image/jpeg",
                  width,
                  height,
                  service: [
                    probe(base, way, key, !access.id),
                    {
                      id: serviceOf(base, way, key),
                      type: "ImageService3",
                      profile: "level2",
                    },
                  ],
                },
              },
            ],
          },
        ],
      };
    }),
  };
}

/** The image a page of a way in shows, upstream: its address, to fetch tiles from. */
export const upstreamOf = (key) =>
  PAGES[key] ? `${UPSTREAM}/${PAGES[key][1]}` : null;

/** Whether `way` shows `key`. */
export const shows = (way, key) => Boolean(WAYS[way]?.pages.includes(key));

/**
 * A page's `info.json`, from its image's own upstream: its id the mock's, and its probe
 * described in full.
 */
export function info(base, way, key, upstream) {
  return {
    ...upstream,
    id: serviceOf(base, way, key),
    service: [probe(base, way, key, true)],
  };
}

/** What a probe says: 200 with a token the token service gave, else why not. */
export function probeResult(way, granted) {
  return granted
    ? {
        "@context": "http://iiif.io/api/auth/2/context.json",
        type: "AuthProbeResult2",
        status: 200,
      }
    : {
        "@context": "http://iiif.io/api/auth/2/context.json",
        type: "AuthProbeResult2",
        status: 401,
        heading: en(WAYS[way].errorHeading),
        note: en(WAYS[way].errorNote),
      };
}

/** What a token service posts: a token, or the error that says why there is none. */
export function tokenAnswer(way, token, messageId) {
  return token
    ? {
        "@context": "http://iiif.io/api/auth/2/context.json",
        type: "AuthAccessToken2",
        accessToken: token,
        expiresIn: 3600,
        messageId,
      }
    : {
        "@context": "http://iiif.io/api/auth/2/context.json",
        type: "AuthAccessTokenError2",
        profile: "missingAspect",
        heading: en(WAYS[way].errorHeading),
        note: en(WAYS[way].errorNote),
        messageId,
      };
}

const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );

/** A page of the provider's own, in its words, plain and accessible. */
function page(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escape(title)} – Clover's mock library</title>
<style>
  body { font: 1rem/1.5 system-ui, sans-serif; margin: 0; padding: 2rem 1rem; color: #1a1a1a; background: #fff; }
  main { max-width: 32rem; margin: 0 auto; }
  button { font: inherit; min-height: 2.75rem; padding: 0 1.25rem; border: 2px solid #1a1a1a; border-radius: 1.375rem; background: #1a1a1a; color: #fff; cursor: pointer; }
  button:focus-visible { outline: 2px solid #4e2a84; outline-offset: 2px; }
  p.note { color: #4a4a4a; }
</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>`;
}

/** The token service's page, in its hidden frame: it posts its answer to the page. */
export function tokenPage(answer, origin) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Token</title></head>
<body><script>window.parent.postMessage(${JSON.stringify(answer).replace(/</g, "\\u003c")}, ${JSON.stringify(origin).replace(/</g, "\\u003c")});</script></body></html>`;
}

/** An access service's page: what it asks of the user, and the button that does it. */
export function accessPage(way, origin) {
  const { page: said } = WAYS[way];
  // A kiosk lets the user in as its page opens.
  const at = said.at ? `<script>document.forms[0].submit();</script>` : "";
  return page(
    said.title,
    `<h1>${escape(said.title)}</h1>
<p>${escape(said.words)}</p>
<form method="get" action="access">
<input type="hidden" name="origin" value="${escape(origin ?? "")}">
<input type="hidden" name="accept" value="1">
<button type="submit">${escape(said.button)}</button>
</form>
${at}`,
  );
}

/** Access granted: the tab closes itself, and says so where it cannot. */
export function grantedPage() {
  return page(
    "Access granted",
    `<h1>Access granted</h1>
<p>Go back to the tab you came from. This one closes by itself.</p>
<script>window.close();</script>`,
  );
}

/** Logged out: the session gone. */
export function loggedOutPage(way) {
  return page(
    "Logged out",
    `<h1>Logged out</h1>
<p>You have logged out of ${escape(WAYS[way].label)}. You can close this tab.</p>`,
  );
}

/** The external service's network, joined or left. */
export function networkPage(joined) {
  return page(
    "Library network",
    `<h1>${joined ? "On the library's network" : "Library network"}</h1>
<p>${
      joined
        ? "This browser is on the mock library's network now. Load the page with Clover again."
        : "This page stands in for a library's network: join it, and the external access service grants access."
    }</p>
<form method="get" action="network">
<input type="hidden" name="join" value="${joined ? "0" : "1"}">
<button type="submit">${joined ? "Leave the network" : "Join the network"}</button>
</form>`,
  );
}
