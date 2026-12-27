import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * Focus on a view as a container of another kind, or another resource, takes its place
 * (WCAG 2.4.3; N85, `hooks/useKeptFocus.ts`). It goes to what comes next as that comes, the
 * view or what says there is none, and waits meanwhile on what stays: the Body, the view kept
 * up, empty, or a Root that has no Body. Until December 23, 2026 it was left on the page. In
 * React and as elements, under Preact, which renders one part at a time.
 */
const FIXTURES = resolve(__dirname, "../../src/fixtures");
const read = (name: string, folder = "iiif-cookbook") =>
  JSON.parse(readFileSync(resolve(FIXTURES, folder, `${name}.json`), "utf8"));
const url = (name: string) => `https://fixtures.test/${name}.json`;

const PICTURE = url("0009-book-1");
const RECORDING = url("0002-mvm-audio-v4");
const MODEL = url("0608-mvm-3d-v4");
/** A Canvas that paints a PDF, which its own view shows. */
const PDF =
  "https://clover.iiif.library.northwestern.edu/mocks/pdf/manifest.json";
/** A film that opens on a still, its `placeholderCanvas`. */
const FILM = url("0013-placeholderCanvas");
/** A Manifest of nothing to show, and one that is not there. */
const NOTHING = url("nothing");
const MISSING = url("missing");
/** A picture, a recording, a model and a PDF, the picture's annotations linking to the others. */
const MIXED = url("mixed");
/** The same, the picture behind a still. */
const BEHIND = url("behind");
/** A picture with a file and a place of its own, which go with its view, and a recording. */
const OWN = url("own");
/** A film, then sound alone. */
const PLAYLIST = url("playlist");

const [picture, recording, model, pdf] = [
  read("0009-book-1").items[0],
  read("0002-mvm-audio-v4").items[0],
  read("0608-mvm-3d-v4").items[0],
  read("manifest", "mocks/pdf").items[0],
];
const link = (text: string, to: { id: string }) => ({
  id: `https://example.org/link/${text}`,
  type: "Annotation",
  motivation: "linking",
  body: [
    { type: "TextualBody", format: "text/plain", language: "en", value: text },
    { type: "SpecificResource", source: { id: to.id, type: "Canvas" } },
  ],
  target: `${picture.id}#xywh=100,100,400,400`,
});
const mixed = {
  ...read("0608-mvm-3d-v4"),
  label: { en: ["A picture, a recording, a model and a PDF"] },
  items: [
    {
      ...picture,
      annotations: [
        {
          id: "https://example.org/links",
          type: "AnnotationPage",
          items: [
            link("To the recording", recording),
            link("To the model", model),
            link("To the PDF", pdf),
          ],
        },
      ],
    },
    recording,
    model,
    pdf,
  ],
};
const [linking, ...others] = mixed.items;
const still = { ...picture, id: "https://example.org/still" };
const written: Record<string, object> = {
  mixed,
  behind: {
    ...mixed,
    items: [{ ...linking, placeholderContainer: still }, ...others],
  },
  own: {
    ...read("0009-book-1"),
    items: [
      {
        ...picture,
        rendering: [
          {
            id: "https://example.org/page-1.pdf",
            type: "Text",
            format: "application/pdf",
            label: { en: ["The picture, to print"] },
          },
        ],
        navPlace: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { label: { en: ["Evanston"] } },
              geometry: { type: "Point", coordinates: [-87.68, 42.05] },
            },
          ],
        },
      },
      recording,
    ],
  },
  nothing: { ...read("0009-book-1"), items: [] },
  // Each lays its transport out in its own way.
  playlist: { ...mixed, items: [read("0003-mvm-video").items[0], recording] },
};

declare global {
  interface Window {
    /** Each time focus was on the page itself, once `watch` said it was somewhere. */
    __lost: string[];
  }
}

const serve = async (page: Page) => {
  await serveIIIF(page);
  await page.route(
    /^https:\/\/fixtures\.test\/(mixed|behind|own|nothing|playlist|missing)/,
    (route) => {
      const address = route.request().url();
      const [, name] = /test\/(\w+)/.exec(address)!;
      return route.fulfill({
        status: name === "missing" ? 404 : 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ ...written[name], id: address }),
      });
    },
  );
  // No sound is served here: what is, as the recording's, is silence.
  await page.route(/\.mp4$/, (route) =>
    route.fulfill({
      contentType: "audio/wav",
      body: silence(),
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
};

/** One second of silence, as a WAV. */
function silence() {
  const rate = 8000;
  const wav = Buffer.alloc(44 + rate, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + rate, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(rate, 40);
  return wav;
}

/**
 * From here, focus on the page itself is kept in `window.__lost`: looked for each frame, and
 * as each turn that changes the page is over, every part having rendered by then.
 */
const watch = (page: Page) =>
  page.evaluate(() => {
    window.__lost = [];
    const look = () => {
      if (document.activeElement === document.body)
        window.__lost.push(
          document
            .querySelector(".clover-body")
            ?.getAttribute("data-renderer") ?? "?",
        );
    };
    new MutationObserver(() => setTimeout(look)).observe(document.body, {
      attributes: true,
      childList: true,
      subtree: true,
    });
    const frame = () => {
      look();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
const lost = (page: Page) => page.evaluate(() => window.__lost);

/** What `pattern` matches is held back until the function given is called. */
const hold = async (page: Page, pattern: RegExp) => {
  let come = () => {};
  const held = new Promise<void>((go) => (come = go));
  await page.route(pattern, async (route) => {
    await held;
    return route.fallback();
  });
  return come;
};

/** A layout or a part, in React or as an element: opened, then given another resource. */
type Place = {
  open: (page: Page, content: string) => Promise<unknown>;
  give: (page: Page, content: string) => Promise<unknown>;
};
/** A view in sight, or the Gallery's items, however long the first page takes to come. */
const up = (page: Page) =>
  page.locator(":is(.clover-canvas, [role=option]):visible").first().waitFor();
const inReact = (scene: string): Place => ({
  open: async (page, content) => {
    await page.goto(`/?scene=${scene}&content=${encodeURIComponent(content)}`);
    await up(page);
    await page.evaluate(() =>
      document.body.insertAdjacentHTML("beforeend", "<button>Outside</button>"),
    );
  },
  give: (page, content) =>
    page.evaluate(
      (detail) => void dispatchEvent(new CustomEvent("content", { detail })),
      content,
    ),
});
const asElement = (tag: string, attributes = "", inside = ""): Place => ({
  open: async (page, content) => {
    const element = `<${tag} ${attributes} iiif-content="${content}">${inside}</${tag}>`;
    await page.addInitScript(
      (html) =>
        addEventListener("DOMContentLoaded", () => {
          document.querySelector("main")!.innerHTML = html;
        }),
      // Alone, a part is as tall as what it is in, as the React scenes have it.
      `${tag === "clover-viewer" ? element : `<div style="height: 60vh">${element}</div>`}
       <button>Outside</button>`,
    );
    await page.goto(ELEMENTS_URL);
    await up(page);
  },
  give: (page, content) =>
    page
      .locator(tag)
      .first()
      .evaluate(
        (element, next) => element.setAttribute("iiif-content", next),
        content,
      ),
});
/** The view moved by the page itself, in the `rooted` scene or a `<clover-root>`. */
const move = (page: Page, canvas: { id: string }) =>
  page.evaluate((id) => {
    const element = document.querySelector("clover-root") as
      | (Element & { clover: { goTo(id: string): void } })
      | null;
    if (element) element.clover.goTo(id);
    else dispatchEvent(new CustomEvent("view", { detail: id }));
  }, canvas.id);
/** Another resource, whole: its Manifest here, and its Body, where it has one, done with it. */
let count = 0;
const give = async (page: Page, place: Place, content: string) => {
  const another = `${content}?${++count}`;
  const here = page.waitForResponse(another);
  await place.give(page, another);
  await here;
  await expect(page.locator('.clover-body[aria-busy="true"]')).toHaveCount(0);
};

const view = (page: Page) => page.locator(".clover-canvas-viewport");
const body = (page: Page) => page.locator(".clover-body");
const root = (page: Page) => page.locator(".clover-root");
/** The Gallery's grid is one stop: its first item, where none is chosen. */
const item = (page: Page) => page.getByRole("option").first();
const outside = (page: Page) => page.getByRole("button", { name: "Outside" });
/** What says a resource could not be loaded, or holds nothing to show; a lightbox's last. */
const alert = (page: Page) =>
  page.getByRole("alert").filter({ hasText: /./ }).last();
/** A recording's Play, behind a still or among Document's pages. */
const play = (page: Page) => page.getByRole("button", { name: "Play" });
/** The Body shows a view of this kind, waiting for nothing. */
const shows = async (page: Page, kind: string) => {
  await expect(body(page)).toHaveAttribute("data-renderer", kind);
  await expect(body(page)).toHaveAttribute("aria-busy", "false");
  await expect(view(page)).toBeVisible();
};

// Each opens a page of its own and shows several resources: longer than most, where busy.
test.describe.configure({ timeout: 120_000 });

test.beforeEach(({}, { project, title, titlePath }) => {
  test.skip(
    project.name === "react19" && [...titlePath, title].join().includes("<"),
    "the elements, once",
  );
});

for (const [where, place] of Object.entries({
  "the Viewer in React": inReact("viewer"),
  "a <clover-viewer>": asElement("clover-viewer"),
})) {
  test.describe(where, () => {
    /** The Panel's Annotations, open, and the link of one of them. */
    const linkTo = async (page: Page, name: string) => {
      const panel = page.getByRole("complementary", {
        name: "Information panel",
      });
      await panel.getByRole("button", { name: "Annotations" }).focus();
      await page.keyboard.press("Enter");
      return panel
        .getByRole("listitem")
        .filter({ hasText: name })
        .getByRole("button", { name: "Open" });
    };

    for (const [kind, name] of [
      ["Timeline", "To the recording"],
      ["Scene", "To the model"],
    ]) {
      test(`an annotation's link, followed to a ${kind} whose code has not come, takes focus to its view`, async ({
        page,
        isMobile,
      }) => {
        test.skip(isMobile, "a phone's panel is a drawer");
        await serve(page);
        const come = await hold(page, RegExp(`components/${kind}/Connected`));
        await place.open(page, MIXED);
        await shows(page, "canvas");
        await (await linkTo(page, name)).focus();
        await watch(page);
        await page.keyboard.press("Enter");
        await expect(body(page)).toBeFocused();
        await expect(body(page)).toHaveAttribute("aria-busy", "true");
        come();
        await shows(page, kind.toLowerCase());
        await expect(view(page)).toBeFocused();
        expect(await lost(page)).toEqual([]);
      });
    }

    test("an annotation's link, followed to a PDF whose view's code has not come, takes focus to its Canvas, which waits", async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "a phone's panel is a drawer");
      await serve(page);
      const come = await hold(page, /components\/Pdf\/PdfView/);
      await place.open(page, MIXED);
      await shows(page, "canvas");
      await (await linkTo(page, "To the PDF")).focus();
      await watch(page);
      await page.keyboard.press("Enter");
      await shows(page, "pdf");
      await expect(view(page)).toBeFocused();
      await expect(view(page)).toHaveAttribute("aria-busy", "true");
      come();
      await expect(view(page)).toHaveAttribute("aria-busy", "false");
      await expect(view(page)).toBeFocused();
      expect(await lost(page)).toEqual([]);
    });

    test("an annotation's link takes focus from behind a still too", async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "a phone's panel is a drawer");
      await serve(page);
      await place.open(page, BEHIND);
      await expect(
        page.getByRole("button", { name: "Expand viewer controls" }),
      ).toBeVisible();
      await (await linkTo(page, "To the recording")).focus();
      await watch(page);
      await page.keyboard.press("Enter");
      await shows(page, "timeline");
      await expect(view(page)).toBeFocused();
      expect(await lost(page)).toEqual([]);
    });

    test("another resource takes focus from view to view, or to what says why there is none", async ({
      page,
    }) => {
      await serve(page);
      await place.open(page, PICTURE);
      await shows(page, "canvas");
      await view(page).focus();
      await watch(page);
      for (const [content, next] of [
        [RECORDING, view],
        [RECORDING, view],
        [PICTURE, view],
        [PDF, view],
        [PDF, view],
        [MODEL, view],
        [MODEL, view],
        [PDF, view],
        [RECORDING, view],
        [PDF, view],
        [MISSING, alert],
        [PDF, view],
        // Its view is behind a still.
        [FILM, play],
        // Nothing to show: the Body, until something is.
        [NOTHING, body],
        [RECORDING, view],
        [MISSING, alert],
        [PICTURE, view],
      ] as const) {
        await give(page, place, content);
        await expect(next(page), content).toBeFocused();
      }
      expect(await lost(page)).toEqual([]);
    });

    test("focus elsewhere in it, on what goes with its resource, goes on to the next's view", async ({
      page,
      isMobile,
    }) => {
      await serve(page);
      await place.open(page, PICTURE);
      await shows(page, "canvas");
      await page.getByRole("option").nth(1).focus();
      await give(page, place, RECORDING);
      await expect(view(page)).toBeFocused();
      if (isMobile) return; // Its panel is a drawer.
      await page.getByRole("button", { name: "About" }).focus();
      await give(page, place, MISSING);
      await expect(alert(page)).toBeFocused();
    });

    test("focus put somewhere else meanwhile stays there, and a view never takes what it did not have", async ({
      page,
    }) => {
      await serve(page);
      await place.open(page, PICTURE);
      await shows(page, "canvas");
      await view(page).focus();
      const come = await hold(page, /0002-mvm-audio-v4\.json/);
      await place.give(page, RECORDING);
      await expect(body(page)).toHaveAttribute("aria-busy", "true");
      await outside(page).focus();
      come();
      await shows(page, "timeline");
      await expect(outside(page)).toBeFocused();
      await outside(page).blur();
      for (const content of [MODEL, PDF, MISSING, FILM, PICTURE]) {
        await give(page, place, content);
        await expect(page.locator("body"), content).toBeFocused();
      }
    });
  });
}

for (const [where, place] of Object.entries({
  "Document in React": inReact("document"),
  'a <clover-viewer template="document">': asElement(
    "clover-viewer",
    'template="document"',
  ),
})) {
  test.describe(where, () => {
    test("another resource takes focus to its page's view, or its Play", async ({
      page,
    }) => {
      await serve(page);
      await place.open(page, PICTURE);
      await view(page).focus();
      await watch(page);
      for (const [content, next] of [
        [RECORDING, play],
        [RECORDING, play],
        [MODEL, view],
        [RECORDING, play],
        [MISSING, alert],
        [RECORDING, play],
        [PICTURE, view],
      ] as const) {
        await give(page, place, content);
        await expect(next(page), content).toBeFocused();
      }
      expect(await lost(page)).toEqual([]);
    });

    test("the arrow keys take focus from one kind of page to the next", async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "keys");
      await serve(page);
      await place.open(page, MIXED);
      await view(page).focus();
      await watch(page);
      for (const [key, next] of [
        ["ArrowDown", play],
        ["ArrowDown", view],
        ["ArrowUp", play],
        ["ArrowUp", view],
      ] as const) {
        await page.keyboard.press(key);
        await expect(next(page), key).toBeFocused();
      }
      expect(await lost(page)).toEqual([]);
    });
  });
}

for (const [where, place] of Object.entries({
  "Gallery in React": inReact("gallery"),
  'a <clover-viewer template="gallery">': asElement(
    "clover-viewer",
    'template="gallery"',
  ),
})) {
  test(`${where}: another resource takes focus from one view to the next in its lightbox`, async ({
    page,
  }) => {
    await serve(page);
    await place.open(page, PICTURE);
    await item(page).focus();
    await page.keyboard.press("Enter");
    await shows(page, "canvas");
    await view(page).focus();
    await watch(page);
    for (const [content, next] of [
      [RECORDING, view],
      [PDF, view],
      [MODEL, view],
      [MISSING, alert],
      [PICTURE, view],
    ] as const) {
      await give(page, place, content);
      await expect(next(page), content).toBeFocused();
    }
    expect(await lost(page)).toEqual([]);
  });
}

/*
 * A page too narrow for the Panel beside the Body, as a phone's is, or one zoomed to 400%: its
 * drawer keeps what is under it out of reach, and was left open, empty, once the last of its
 * sections had gone (2.1.1, 4.1.3).
 */
for (const [where, place, toggle] of [
  ["the Viewer in React", inReact("viewer"), "More information"],
  ["a <clover-viewer>", asElement("clover-viewer"), "More information"],
  ["Document in React", inReact("document"), "About"],
  [
    'a <clover-viewer template="document">',
    asElement("clover-viewer", 'template="document"'),
    "About",
  ],
] as const) {
  test.describe(`${where}, on a narrow page`, () => {
    const drawer = (page: Page) =>
      page.locator('[data-float="over"][data-open="true"]');
    const close = (page: Page) =>
      drawer(page).getByRole("button", { name: "Close information panel" });
    const status = (page: Page, now: string) =>
      expect(root(page)).toHaveAttribute("data-status", now);
    const open = async (page: Page, content: string) => {
      await page.setViewportSize({ width: 390, height: 760 });
      await serve(page);
      await place.open(page, content);
      await page.getByRole("button", { name: toggle }).first().click();
      await expect(close(page)).toBeVisible();
    };

    test("its drawer waits, with its close button, while another resource loads, and goes where there is none", async ({
      page,
    }) => {
      await open(page, PICTURE);
      await close(page).focus();
      await watch(page);
      const come = await hold(page, /0002-mvm-audio-v4\.json/);
      await place.give(page, RECORDING);
      await status(page, "loading");
      await expect(close(page)).toBeFocused();
      come();
      await status(page, "ready");
      await expect(close(page)).toBeFocused();
      await give(page, place, MISSING);
      await expect(alert(page)).toBeFocused();
      await expect(drawer(page)).toHaveCount(0);
      await expect(page.locator("[inert]")).toHaveCount(0);
      // Shut for good: the next resource shows its view, focus on it.
      await give(page, place, PICTURE);
      await expect(view(page)).toBeFocused();
      await expect(drawer(page)).toHaveCount(0);
      expect(await lost(page)).toEqual([]);
    });

    test("focus on what its panel says of the last view goes to its close button", async ({
      page,
    }) => {
      await open(page, OWN);
      await placed(page).focus();
      await watch(page);
      await choose(page, 1);
      await expect(placed(page)).toHaveCount(0);
      await expect(close(page)).toBeFocused();
      expect(await lost(page)).toEqual([]);
    });
  });
}

/** A place that About names of the picture's Canvas alone, which goes with its view. */
const placed = (page: Page) => page.getByRole("button", { name: /Evanston/ });
/** A thumbnail pressed as a script presses it, focus left where it is. */
const choose = (page: Page, at: number) =>
  page
    .getByRole("option", { includeHidden: true })
    .nth(at)
    .evaluate((option: HTMLElement) => option.click());

for (const [where, place, next] of [
  ["the Viewer in React", inReact("viewer"), view],
  ["a <clover-viewer>", asElement("clover-viewer"), view],
  ["Document in React", inReact("document"), play],
  [
    'a <clover-viewer template="document">',
    asElement("clover-viewer", 'template="document"'),
    play,
  ],
] as const) {
  test(`${where}: focus on what its panel says of the last view goes to the next view`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a phone's panel is a drawer");
    await serve(page);
    await place.open(page, OWN);
    if (/document/i.test(where))
      await page.getByRole("button", { name: "About" }).first().click();
    await placed(page).focus();
    await watch(page);
    await choose(page, 1);
    await expect(placed(page)).toHaveCount(0);
    await expect(next(page)).toBeFocused();
    expect(await lost(page)).toEqual([]);
  });
}

for (const [where, place] of Object.entries({
  "Document in React": inReact("document"),
  'a <clover-viewer template="document">': asElement(
    "clover-viewer",
    'template="document"',
  ),
})) {
  // Its Next and Previous are in one place over a picture, in another over a recording.
  test(`${where}: focus stays on its full viewer's Next and Previous, from one kind of view to the next`, async ({
    page,
  }) => {
    await serve(page);
    await place.open(page, MIXED);
    await view(page).focus();
    await page.keyboard.press("Enter");
    const controls = page.locator(".clover-template-document-view");
    const step = (name: string) => controls.getByRole("button", { name });
    await expect(step("Next")).toBeVisible();
    await step("Next").focus();
    await watch(page);
    for (const [name, kind] of [
      ["Next", "timeline"],
      ["Next", "scene"],
      ["Previous", "timeline"],
      ["Previous", "canvas"],
    ] as const) {
      await step(name).focus();
      await page.keyboard.press("Enter");
      await expect(body(page)).toHaveAttribute("data-renderer", kind);
      await expect(body(page)).toHaveAttribute("aria-busy", "false");
      await expect(step(name)).toBeFocused();
    }
    expect(await lost(page)).toEqual([]);
  });
}

/*
 * A part that shows one kind of view goes, beside a Body, as the view turns to another; and
 * so does a link of the last view's own.
 */
for (const [where, beside] of Object.entries({
  "in a Root": (part: string) => inReact(`rooted&body=1&part=${part}`),
  "in a <clover-root>": (part: string) =>
    asElement(
      "clover-root",
      'style="display: block; height: 60vh"',
      `<clover-body style="height: 30vh"></clover-body>
       <clover-${part.toLowerCase()} of="canvas"></clover-${part.toLowerCase()}>`,
    ),
})) {
  for (const [part, on] of [
    ["Timeline", recording],
    ["Scene", model],
    ["Pdf", pdf],
    ["Rendering", picture],
  ] as const) {
    test(`a ${part} beside a Body ${where}: its focus goes to the Body's view as it goes`, async ({
      page,
    }) => {
      await serve(page);
      await beside(part).open(page, part === "Rendering" ? OWN : MIXED);
      const inBody = body(page).locator(".clover-canvas-viewport");
      await expect(inBody).toBeVisible();
      await move(page, on);
      const own =
        part === "Rendering"
          ? page.getByRole("link", { name: /The picture, to print/ })
          : view(page).nth(1);
      await expect(own).toBeVisible();
      await expect(body(page)).toHaveAttribute("aria-busy", "false");
      await own.focus();
      await expect(own).toBeFocused();
      await watch(page);
      await move(page, part === "Rendering" ? recording : picture);
      await expect(own).toHaveCount(0);
      await expect(inBody).toBeFocused();
      expect(await lost(page)).toEqual([]);
    });
  }
}

/*
 * A part in a Root shows the Root's view until it is given a resource of its own, which
 * another of its views shows, as it does again once that is taken away. That view's code
 * comes only then, and meanwhile a box in the part's place holds focus: the last view goes
 * at once (`key="loads"`), as React would else keep it, out of sight, with focus in it.
 */
for (const [where, rooted] of Object.entries({
  "in a Root": (part: string) => inReact(`rooted&part=${part}`),
  "in a <clover-root>": (part: string) =>
    inRoot(`<clover-${part.toLowerCase()}></clover-${part.toLowerCase()}>`),
})) {
  for (const [part, resource] of [
    ["Canvas", PICTURE],
    ["Timeline", RECORDING],
    ["Scene", MODEL],
    ["Pdf", PDF],
  ] as const) {
    test(`a ${part} ${where}: its focus goes to its view of a resource of its own, and back`, async ({
      page,
    }) => {
      await serve(page);
      await rooted(part).open(page, resource);
      await expect(view(page)).toBeVisible();
      await view(page).focus();
      await watch(page);
      const come = await hold(page, /\/(LoadedCanvas|Loaded)\.tsx/);
      for (const content of [`${resource}?own`, null, MISSING]) {
        const last = await view(page).elementHandle();
        await page.evaluate(
          ([tag, next]) => {
            const element = document.querySelector(tag!);
            if (!element)
              dispatchEvent(new CustomEvent("own", { detail: next }));
            else if (next) element.setAttribute("iiif-content", next);
            else element.removeAttribute("iiif-content");
          },
          [`clover-${part.toLowerCase()}`, content],
        );
        await expect
          .poll(() => last!.evaluate((element) => element.isConnected))
          .toBe(false);
        if (content?.endsWith("?own")) {
          await expect(
            page.locator('.clover-canvas[data-status="loading"]:focus'),
          ).toBeVisible();
          come();
        }
        await expect(
          content === MISSING ? alert(page) : view(page),
        ).toBeFocused();
      }
      expect(await lost(page)).toEqual([]);
    });
  }
}

/** With no Body in sight to wait on: a Gallery's grid, and one part in a Root. */
const rooted = (Part: string) => inReact(`rooted&part=${Part}`);
const inRoot = (part: string) =>
  asElement("clover-root", 'style="display: block; height: 60vh"', part);
for (const [where, place, content, stop] of [
  ["a Gallery's grid in React", inReact("gallery"), PICTURE, item],
  [
    "a Gallery's grid in a <clover-viewer>",
    asElement("clover-viewer", 'template="gallery"'),
    PICTURE,
    item,
  ],
  ["a Canvas in a Root", rooted("Canvas"), PICTURE, view],
  [
    "a <clover-canvas> in a <clover-root>",
    inRoot("<clover-canvas></clover-canvas>"),
    PICTURE,
    view,
  ],
  ["a Timeline in a Root", rooted("Timeline"), RECORDING, view],
  [
    "a <clover-timeline> in a <clover-root>",
    inRoot("<clover-timeline></clover-timeline>"),
    RECORDING,
    view,
  ],
  ["a Scene in a Root", rooted("Scene"), MODEL, view],
  [
    "a <clover-scene> in a <clover-root>",
    inRoot("<clover-scene></clover-scene>"),
    MODEL,
    view,
  ],
] as const) {
  test(`${where}: focus waits on the Root where nothing shows, for what the next resource shows`, async ({
    page,
  }) => {
    await serve(page);
    await place.open(page, content);
    await expect(stop(page)).toBeVisible();
    await stop(page).focus();
    await watch(page);
    for (const [another, next] of [
      [content, stop],
      [MISSING, root],
      [content, stop],
      [NOTHING, root],
      [content, stop],
    ] as const) {
      await give(page, place, another);
      await expect(next(page), another).toBeFocused();
    }
    expect(await lost(page)).toEqual([]);
    // Waiting done, it takes no press to itself, as Safari's of a button beside would go.
    await expect(root(page)).not.toHaveAttribute("tabindex");
    // It is seen there (2.4.7), and Tab goes on from it to what is in the Root, or after it.
    await give(page, place, MISSING);
    await expect(root(page)).toBeFocused();
    await expect(root(page)).toHaveCSS("outline-style", "auto");
    await page.keyboard.press("Tab");
    await expect(outside(page)).toBeFocused();
  });
}

test("a <clover-root>: a press of a button in it leaves focus off its view, once that has come back", async ({
  page,
}) => {
  await serve(page);
  const place = inRoot(
    "<button>Its own</button><clover-canvas></clover-canvas>",
  );
  await place.open(page, PICTURE);
  await view(page).focus();
  await give(page, place, MISSING);
  await expect(root(page)).toBeFocused();
  await give(page, place, PICTURE);
  await expect(view(page)).toBeFocused();
  await page.getByRole("button", { name: "Its own" }).click();
  // On it, or on the page in Safari, which focuses no button for a press.
  await move(page, read("0009-book-1").items[1]);
  await expect(view(page)).toHaveAccessibleName(/Frontispiece/);
  await expect(view(page)).not.toBeFocused();
  await expect(root(page)).not.toBeFocused();
});

for (const [what, tag, inside] of [
  ["a <clover-root>'s", "clover-root", "<clover-body></clover-body>"],
  ["a <clover-canvas>'s own", "clover-canvas", ""],
] as const) {
  test(`a <clover-root>: focus never goes to ${what} resource inside it`, async ({
    page,
  }) => {
    await serve(page);
    const place = inRoot(
      `<${tag} iiif-content="${RECORDING}">${inside}</${tag}><clover-items layout="grid"></clover-items>`,
    );
    await place.open(page, PICTURE);
    await expect(view(page)).toBeVisible();
    await item(page).focus();
    await watch(page);
    await give(page, place, PICTURE);
    await expect(item(page)).toBeFocused();
    await give(page, place, MISSING);
    await expect(root(page).first()).toBeFocused();
    await give(page, place, PICTURE);
    await expect(item(page)).toBeFocused();
    expect(await lost(page)).toEqual([]);
  });
}

for (const [where, place] of Object.entries({
  "a Canvas in a Root": rooted("Canvas"),
  "a <clover-canvas> in a <clover-root>": inRoot(
    "<clover-canvas></clover-canvas>",
  ),
})) {
  test(`${where}: focus on a film's transport goes to the Play of the sound after it`, async ({
    page,
  }) => {
    await serve(page);
    await place.open(page, PLAYLIST);
    await play(page).focus();
    await watch(page);
    await move(page, recording);
    await expect(page.locator(".clover-canvas[data-player]")).toBeVisible();
    await expect(play(page)).toBeFocused();
    expect(await lost(page)).toEqual([]);
  });
}

for (const [where, place, content] of [
  ["a Canvas in React", inReact("canvas"), PICTURE],
  ["a <clover-canvas>", asElement("clover-canvas"), PICTURE],
  ["a Timeline in React", inReact("timeline"), RECORDING],
  ["a <clover-timeline>", asElement("clover-timeline"), RECORDING],
  ["a Scene in React", inReact("scene"), MODEL],
  ["a <clover-scene>", asElement("clover-scene"), MODEL],
] as const) {
  test(`${where}, by itself: another resource takes focus to its view, or to what says there is none`, async ({
    page,
  }) => {
    await serve(page);
    await place.open(page, content);
    await expect(view(page)).toBeVisible();
    await view(page).focus();
    await watch(page);
    for (const [another, next] of [
      [content, view],
      [NOTHING, alert],
      [content, view],
      [MISSING, alert],
      [content, view],
    ] as const) {
      await give(page, place, another);
      await expect(next(page), another).toBeFocused();
    }
    expect(await lost(page)).toEqual([]);
  });
}

for (const [where, place] of Object.entries({
  "a Canvas in React": inReact("canvas"),
  "a <clover-canvas>": asElement("clover-canvas"),
})) {
  // A picture's toggle goes among the controls that open with its view; a film's Play goes.
  test(`${where}, by itself: focus stays on a still's toggle as it is pressed, or goes to what plays`, async ({
    page,
  }) => {
    await serve(page);
    await place.open(page, BEHIND);
    const toggle = (name: string) => page.getByRole("button", { name });
    await toggle("Expand viewer controls").focus();
    await watch(page);
    for (const name of [
      "Collapse viewer controls",
      "Expand viewer controls",
      "Collapse viewer controls",
    ]) {
      await page.keyboard.press("Enter");
      await expect(toggle(name)).toBeFocused();
    }
    await give(page, place, FILM);
    await expect(play(page)).toBeFocused();
    const still = page.locator(".clover-canvas-placeholder-toggle");
    await page.keyboard.press("Enter");
    await expect(still).toHaveCount(0);
    await expect(
      page.locator(
        ":is(.clover-canvas-viewport, .clover-canvas-transport button):focus",
      ),
    ).toHaveCount(1);
    expect(await lost(page)).toEqual([]);
  });

  test(`${where}, by itself: focus goes from a picture to a PDF, and back`, async ({
    page,
  }) => {
    await serve(page);
    const come = await hold(page, /components\/Pdf\/PdfView/);
    await place.open(page, PICTURE);
    await view(page).focus();
    await watch(page);
    await give(page, place, PDF);
    // The Canvas waits for the view's code, focus with it.
    await expect(view(page)).toHaveAccessibleName("PDF");
    await expect(view(page)).toBeFocused();
    come();
    await expect(view(page)).toHaveAccessibleName(/^Science and the public/);
    for (const [content, next] of [
      [PDF, view],
      [PICTURE, view],
      [PDF, view],
      [NOTHING, alert],
      [PDF, view],
      [MISSING, alert],
      [PDF, view],
    ] as const) {
      await give(page, place, content);
      await expect(next(page), content).toBeFocused();
    }
    expect(await lost(page)).toEqual([]);
  });
}
