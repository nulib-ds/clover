import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";

import CaptionDetails from "../Body/CaptionDetails";
import * as Clover from "../../parts";
import { Summary, Thumbnail } from "./Primitives";

const manifest = {
  id: "https://example.org/manifest",
  type: "Manifest",
  label: { fr: ["Carte d'Evanston"] },
  thumbnail: [{ id: "https://example.org/thumb.jpg", type: "Image" }],
};

describe("Thumbnail", () => {
  it("marks its default alt, the label, with the label's language", () => {
    render(<Thumbnail value={manifest} />);
    expect(
      screen.getByRole("img", { name: "Carte d'Evanston" }),
    ).toHaveAttribute("lang", "fr");
  });

  it("falls back to its thumbnail's own URL where the one made from its service fails", async () => {
    const thumbs = "https://example.org/thumbs/primitive";
    const own = `${thumbs}/full/67,100/0/default.jpg`;
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            "@context": "http://iiif.io/api/image/2/context.json",
            "@id": "https://example.org/image/primitive",
            protocol: "http://iiif.io/api/image",
            profile: ["http://iiif.io/api/image/2/level0.json"],
            width: 133,
            height: 200,
            sizes: [{ width: 133, height: 200 }],
          }),
        ),
    );
    const onError = vi.fn();
    const resource = {
      ...manifest,
      thumbnail: [
        {
          id: own,
          type: "Image",
          width: 67,
          height: 100,
          service: [
            {
              "@id": thumbs,
              "@type": "ImageService2",
              profile: "http://iiif.io/api/image/2/level0.json",
            },
          ],
        },
      ],
    };
    render(
      <Clover.Root iiifContent={manifest} request={{ fetch }}>
        <Thumbnail value={resource} size={200} onError={onError} />
      </Clover.Root>,
    );
    const image = await screen.findByRole("img", { name: "Carte d'Evanston" });
    await waitFor(() =>
      expect(image.getAttribute("src")).toMatch(
        /^https:\/\/example\.org\/image\/primitive\//,
      ),
    );
    fireEvent.error(image);
    expect(image).toHaveAttribute("src", own);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("leaves a consumer's own alt unmarked", () => {
    render(<Thumbnail value={manifest} alt="" />);
    const img = document.querySelector("img.clover-thumbnail");
    expect(img).toHaveAttribute("alt", "");
    expect(img).not.toHaveAttribute("lang");
  });

  // Its room from the first, so nothing beside it moves as its image comes (2026-11-20).
  it("keeps its shape's room, unseen and unheard, while its image is found", async () => {
    let answer!: (response: Response) => void;
    const fetch = vi.fn(
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
    const service = "https://example.org/iiif/thumbnail-room";
    const canvas = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/canvas",
      type: "Canvas",
      label: { en: ["Plate"] },
      width: 3000,
      height: 2000,
      items: [
        {
          id: "https://example.org/page",
          type: "AnnotationPage",
          items: [
            {
              id: "https://example.org/painting",
              type: "Annotation",
              motivation: "painting",
              target: "https://example.org/canvas",
              body: {
                id: `${service}/full/max/0/default.jpg`,
                type: "Image",
                service: [{ id: service, type: "ImageService3" }],
              },
            },
          ],
        },
      ],
    };
    render(
      <Clover.Root iiifContent={canvas} request={{ fetch }}>
        <Thumbnail of="canvas" size={300} className="mine" />
      </Clover.Root>,
    );
    const room = await waitFor(() => {
      const found = document.querySelector("svg.clover-thumbnail.mine");
      expect(found).not.toBeNull();
      return found!;
    });
    expect(room).toHaveAttribute("aria-hidden", "true");
    expect(room).toHaveAttribute("width", "300");
    expect(room).toHaveAttribute("height", "200");
    expect(room).toHaveAttribute("viewBox", "0 0 300 200");
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    answer(
      new Response(
        JSON.stringify({
          id: service,
          type: "ImageService3",
          protocol: "http://iiif.io/api/image",
          profile: "level2",
          width: 3000,
          height: 2000,
        }),
      ),
    );
    const img = await screen.findByRole("img", { name: "Plate" });
    expect(img).toHaveAttribute("width", "300");
    expect(img).toHaveAttribute("height", "200");
    expect(document.querySelector("svg.clover-thumbnail")).toBeNull();
  });
});

/*
 * A Canvas's information box draws its summary with a copy of Summary's, in the Canvas's
 * `language` (`Body/CaptionDetails.tsx`): a shared component cost more than the copy
 * (2026-10-29), so this holds the two to the same markup.
 */
describe("Summary and a Canvas's information box", () => {
  const shape = (root: HTMLElement) => {
    const summary = root.querySelector(".clover-summary")!;
    return {
      element: summary.tagName,
      lang: summary.getAttribute("lang"),
      dir: summary.getAttribute("dir"),
      html: summary.innerHTML,
      around: summary.parentElement?.className,
    };
  };

  it("draw a summary alike: its element, language, markup and Read more", async () => {
    // Paragraphs of its own (Cookbook 0007), in a language written right to left.
    const summary = { ar: ["<p>الأول</p><p>الثاني</p>"] };
    const part = render(<Summary value={summary} />).container;
    const box = render(<CaptionDetails summary={summary} />).container;
    await waitFor(() =>
      expect(part.querySelector(".clover-summary")?.tagName).toBe("DIV"),
    );
    await waitFor(() =>
      expect(box.querySelector(".clover-summary")?.tagName).toBe("DIV"),
    );
    expect(shape(box)).toEqual(shape(part));
    expect(shape(part)).toMatchObject({ lang: "ar", dir: "rtl" });
  });

  it("draw nothing at all without one", () => {
    expect(
      render(<Summary value={{ en: [""] }} />).container,
    ).toBeEmptyDOMElement();
    expect(
      render(<CaptionDetails summary={{ en: [""] }} />).container.querySelector(
        ".clover-read-more",
      ),
    ).toBeNull();
  });
});

/*
 * An address a resource gives is linked only by http, https or mailto (`followable`):
 * React 19 replaces a script's address in an `href` itself, but React 18 and Preact write
 * it as given, so these hold in all three (`npm run test:ci`).
 */
describe("Metadata", () => {
  it("lists what pairs there are, passing over a null among them", () => {
    const pair = { label: { en: ["Creator"] }, value: { en: ["Hokusai"] } };
    const { rerender } = render(
      <Clover.Metadata value={[null, pair] as never} />,
    );
    expect(screen.getAllByRole("term")).toHaveLength(1);
    expect(screen.getByRole("definition")).toHaveTextContent("Hokusai");
    rerender(<Clover.Metadata value={[null] as never} />);
    expect(document.querySelector("dl")).toBeNull();
  });
});

describe("Rights, Id and the link lists", () => {
  const SCRIPT = "javascript:alert(document.domain)";

  it("link an address by http, https or mailto", () => {
    render(
      <>
        <Clover.Rights value="https://creativecommons.org/licenses/by/4.0/" />
        <Clover.Id value="https://example.org/manifest" />
        <Clover.Homepage
          value={[
            {
              id: "mailto:archives@example.org",
              type: "Text",
              label: { en: ["Write to the archives"] },
            },
          ]}
        />
      </>,
    );
    expect(
      screen.getByRole("link", {
        name: "https://creativecommons.org/licenses/by/4.0/",
      }),
    ).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
    expect(
      screen.getByRole("link", { name: "https://example.org/manifest" }),
    ).toHaveAttribute("target", "_blank");
    expect(
      screen.getByRole("link", { name: "Write to the archives" }),
    ).toHaveAttribute("href", "mailto:archives@example.org");
  });

  it("show the words of an address by any other scheme, unlinked", () => {
    // In its language, which a link gives as `hreflang` and the words do not.
    const page = {
      id: SCRIPT,
      type: "Text",
      label: { en: ["The item's page"] },
      language: ["en"],
    };
    const { container } = render(
      <>
        <Clover.Rights value={SCRIPT} />
        <Clover.Id value={` ${SCRIPT}`} />
        <Clover.Homepage value={[page]} />
        <Clover.SeeAlso
          value={[
            {
              id: "data:text/html,<script>alert(1)</script>",
              type: "Dataset",
              label: { en: ["Its record"] },
              format: "text/html",
            },
          ]}
        />
        <Clover.Rendering
          value={[
            {
              id: "vbscript:msgbox(1)",
              type: "Text",
              label: { en: ["PDF version"] },
              format: "application/pdf",
            },
          ]}
        />
        <Clover.PartOf
          value={[
            {
              id: "urn:nbn:de:0000-1234",
              type: "Collection",
              label: { en: ["The collection"] },
            },
          ]}
        />
      </>,
    );
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    // Its words, in its class, with none of a link's attributes.
    expect(
      container.querySelector("a, [href], [target], [rel], [hreflang]"),
    ).toBeNull();
    expect(container.querySelector("span.clover-rights")).toHaveTextContent(
      SCRIPT,
    );
    expect(container.querySelector("span.clover-id")).toHaveTextContent(SCRIPT);
    expect(container.querySelector(".clover-homepage li")).toHaveTextContent(
      "The item's page",
    );
    expect(container.querySelector(".clover-see-also li")).toHaveTextContent(
      "Its record (text/html)",
    );
    expect(container.querySelector(".clover-rendering li")).toHaveTextContent(
      "PDF version (application/pdf)",
    );
    expect(container.querySelector(".clover-part-of li")).toHaveTextContent(
      "The collection",
    );
  });
});

// JSDOM lays nothing out, so the stylesheet is read (WCAG 1.4.10, C33).
describe("Primitives.css", () => {
  it("wraps an address in the link lists, Id and Rights, linked or not", () => {
    const css = readFileSync(resolve(__dirname, "Primitives.css"), "utf8");
    expect(css).toMatch(
      /:is\(\.clover-homepage, \.clover-rendering, \.clover-see-also, \.clover-part-of\)\s*> li,\s*:is\(\.clover-id, \.clover-rights\) \{\s*overflow-wrap: anywhere;/,
    );
  });

  it("wraps long unbroken values in Summary, Metadata and RequiredStatement", () => {
    const css = readFileSync(resolve(__dirname, "Primitives.css"), "utf8");
    expect(css).toMatch(
      /\.clover-summary,\s*:is\(\.clover-metadata, \.clover-required-statement\) :is\(dt, dd\) \{\s*overflow-wrap: anywhere;/,
    );
  });
});
