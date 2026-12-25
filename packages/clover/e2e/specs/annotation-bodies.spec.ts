import { type Locator, type Page, expect, test } from "@playwright/test";

import { manifestOf, openPanel, serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * What an annotation says, its parts apart (DESIGN.md §3): a transcription's paragraphs,
 * headings and lists, and a picture and the words beside it, `xs` from one another, in the
 * Annotations list and in a Canvas's information, with React and as elements. The Canvas's
 * menu and a hotspot's Tip say the same as plain words, a line each, which none of it
 * reaches. Until 2026-12-23 all of it ran together, and a list whose items are spaced out
 * by blank lines, as Maktaba's translations have them, was as many lists of one item.
 */
const CONTENT = "https://fixtures.test/bodies.json";

const TEXT = [
  "*Translated by a reader*",
  "In the name of God, the Compassionate, the Merciful.",
  "**The first chapter**",
  "- All praise belongs to God",
  "  - who led us to the truth",
  "- and denied us",
  "  - what the best of us forbade.",
  "# Notes",
  "The end.",
].join("\n\n");

/** One page: the text on a part of it, a line on another, and a picture and the text on it whole. */
function bodies() {
  const manifest = manifestOf(1) as Record<string, any>;
  const canvas = manifest.items[0];
  const text = (value: string) => ({
    type: "TextualBody",
    format: "text/markdown",
    language: "en",
    value,
  });
  const on = (name: string, region: string, body: object | object[]) => ({
    id: `${canvas.id}/said/${name}`,
    type: "Annotation",
    motivation: "commenting",
    body,
    target: `${canvas.id}${region}`,
  });
  canvas.annotations = [
    {
      id: `${canvas.id}/said`,
      type: "AnnotationPage",
      items: [
        on("part", "#xywh=100,100,300,200", text(TEXT)),
        on("line", "#xywh=100,600,300,200", text("One line.")),
        on("whole", "", [
          { type: "Image", id: "https://images.test/picture.png" },
          text(TEXT),
        ]),
      ],
    },
  ];
  return { ...manifest, id: CONTENT, label: { en: ["Annotated page"] } };
}

async function open(page: Page, how: "react" | "element") {
  await serveIIIF(page);
  // Registered last, so it answers before the fixtures' own route.
  await page.route(CONTENT, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(bodies()),
    }),
  );
  if (how === "react") {
    await page.goto(`/?content=${CONTENT}`);
    return;
  }
  await page.goto(ELEMENTS_URL);
  await page.evaluate((content) => {
    document.querySelector("main")!.innerHTML =
      `<clover-viewer iiif-content="${content}"></clover-viewer>`;
  }, CONTENT);
}

/**
 * Each block of a text, and the picture before one, with what stands over it, in rem: from
 * the block before, or for the first, from the top of what holds them.
 */
const apart = (holder: Locator) =>
  holder.evaluate((box) => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const place = (each: Element) => each.getBoundingClientRect();
    return [...box.children].map((each) => {
      const over = each.previousElementSibling
        ? place(each.previousElementSibling).bottom
        : place(box).top;
      return `${each.tagName} ${((place(each).top - over) / rem).toFixed(2)}`;
    });
  });

const BLOCKS = ["P 0.00", "P 0.38", "P 0.38", "UL 0.38", "P 0.38", "P 0.38"];

/** Its lines, each as far from the one before as any: none stands apart. */
const evenly = async (words: Locator) => {
  const lines = await words.evaluate((box) => {
    const range = document.createRange();
    range.selectNodeContents(box);
    const tops = [...range.getClientRects()].map(({ top }) => Math.round(top));
    return [...new Set(tops)].sort((a, b) => a - b);
  });
  const from = lines.slice(1).map((top, index) => top - lines[index]);
  expect(from.length).toBeGreaterThan(5);
  expect(Math.max(...from) - Math.min(...from)).toBeLessThanOrEqual(1);
  await expect(words.locator("p, ul, ol, div")).toHaveCount(0);
};

for (const how of ["react", "element"] as const) {
  test(`in the list, a text's paragraphs, headings and lists stand apart, and a spaced-out list is one list (${how}; WCAG 1.3.1)`, async ({
    page,
    isMobile,
  }) => {
    await open(page, how);
    await openPanel(page, isMobile);
    const panel = page.locator(".clover-panel");
    await panel.getByRole("button", { name: "Annotations" }).click();
    const entries = panel.locator(".clover-annotations-body");
    await expect(entries).toHaveCount(3);

    const text = entries.nth(0).locator(".clover-annotations-text");
    await expect(text.locator("> ul > li")).toHaveCount(2);
    await expect(text.locator("> ul > li > ul > li")).toHaveCount(2);
    expect(await apart(text)).toEqual(BLOCKS);
    // Nothing under its last, and a line alone is no taller than its line.
    for (const each of [text, entries.nth(1)])
      expect(
        await each.evaluate((box) => {
          const paragraphs = box.querySelectorAll("p");
          const last = paragraphs[paragraphs.length - 1];
          return Math.abs(
            box.getBoundingClientRect().bottom -
              last.getBoundingClientRect().bottom,
          );
        }),
      ).toBeLessThan(1);

    // A picture and the text beside it, as far apart.
    await entries.nth(2).scrollIntoViewIfNeeded();
    expect(await apart(entries.nth(2))).toEqual(["IMG 0.00", "DIV 0.38"]);
  });

  test(`in a Canvas's information they stand as far apart, its lists set as the list's are (${how})`, async ({
    page,
  }) => {
    await open(page, how);
    const canvas = page.locator("figure.clover-canvas");
    await canvas.getByRole("button", { name: "About" }).click();
    const said = canvas.locator(".clover-canvas-caption-annotations > ul > li");
    const text = said.locator(".clover-annotations-text");
    await expect(text.locator("> ul > li")).toHaveCount(2);
    expect(await apart(text)).toEqual(BLOCKS);
    expect(await apart(said)).toEqual(["IMG 0.00", "DIV 0.38"]);
    const list = text.locator("> ul");
    await expect(list).toHaveCSS("list-style-type", "disc");
    await expect(list.locator("ul").first()).toHaveCSS(
      "list-style-type",
      "circle",
    );
    expect(
      await list.evaluate(
        (ul) =>
          parseFloat(getComputedStyle(ul).paddingInlineStart) /
          parseFloat(getComputedStyle(document.documentElement).fontSize),
      ),
    ).toBeCloseTo(1.618, 2);
  });

  test(`the Canvas's menu and a hotspot's Tip say it in even lines, with none of that space (${how})`, async ({
    page,
    isMobile,
  }) => {
    await open(page, how);
    const canvas = page.locator("figure.clover-canvas");
    const spot = canvas.locator(".clover-canvas-annotation").first();
    // On a phone, where no pointer rests on it, as a keyboard shows it.
    if (isMobile) await spot.locator("input").focus();
    else await spot.hover();
    await evenly(spot.locator("> .clover-tip"));
    await canvas.getByRole("button", { name: "Annotations" }).click();
    await evenly(
      canvas
        .locator(".clover-canvas-annotation-menu .clover-annotations-text")
        .first(),
    );
  });
}
