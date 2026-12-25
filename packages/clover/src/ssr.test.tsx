// @vitest-environment node
import { Writable } from "node:stream";

import React from "react";
import { renderToPipeableStream, renderToString } from "react-dom/server";

import bookJson from "./fixtures/iiif-cookbook/0009-book-1.json";
import pdfJson from "./fixtures/mocks/pdf/manifest.json";
import * as Clover from "./index";
import * as Templates from "./templates";
import { Map } from "./map";
import { Pdf } from "./pdf";

/*
 * Server rendering: no DOM, no window. Every entry must import and render to a string
 * without touching the browser; the content loads once the page hydrates.
 */
describe("server rendering", () => {
  it("has no browser to touch", () => {
    expect(typeof window).toBe("undefined");
    expect(typeof document).toBe("undefined");
  });

  it("renders a Root with Label, Items and Body from object content", () => {
    const html = renderToString(
      <Clover.Root iiifContent={bookJson}>
        <Clover.Label as="h1" />
        <Clover.Body />
        <Clover.Items />
        <Clover.Panel />
      </Clover.Root>,
    );
    expect(html).toContain("clover-root");
    expect(html).toContain("clover-body");
  });

  it("renders the Viewer in every template, and the Map", () => {
    for (const element of [
      <Clover.Viewer
        key="v"
        iiifContent={bookJson}
        template={Templates.Default}
      />,
      <Clover.Viewer
        key="d"
        iiifContent={bookJson}
        template={Templates.Document}
      />,
      <Clover.Viewer
        key="g"
        iiifContent={bookJson}
        template={Templates.Gallery}
      />,
      <Map key="m" iiifContent={bookJson} />,
    ]) {
      expect(() => renderToString(element)).not.toThrow();
    }
  });

  it("draws Default on the server only when it is passed", () => {
    // Passed, it is there up front: its layout is in the markup.
    expect(
      renderToString(
        <Clover.Viewer iiifContent={bookJson} template={Templates.Default} />,
      ),
    ).toContain("clover-template-default");
    // Left to the Viewer, it loads on the client, so the server draws nothing yet.
    expect(
      renderToString(<Clover.Viewer iiifContent={bookJson} />),
    ).not.toContain("clover-template-default");
  });

  it("renders standalone parts outside a Root", () => {
    const html = renderToString(
      <>
        <Clover.Label label={{ en: ["A label"] }} />
        <Clover.Items
          iiifContent={{
            "@context": "http://iiif.io/api/presentation/3/context.json",
            id: "https://example.org/shelf",
            type: "Collection",
            label: { en: ["Shelf"] },
            items: [
              { id: bookJson.id, type: "Manifest", label: bookJson.label },
            ],
          }}
        />
        <Clover.Canvas src="https://example.org/image.jpg" />
      </>,
    );
    expect(html).toContain("A label");
  });

  // Its view, and PDF.js, load once the page hydrates.
  it("renders the box a PDF's view waits in, which says it loads", () => {
    const html = renderToString(
      <Clover.Canvas canvases={pdfJson.items as never} />,
    );
    expect(html).toMatch(
      /<div[^>]* class="clover-canvas-viewport"[^>]* aria-label="PDF"[^>]* aria-busy="true"[^>]* tabindex="0"/,
    );
    expect(html).toContain("clover-loading");
    expect(html).not.toContain("<figure");
  });

  // No server can tell whether a view is near the window, and a browser's first draw has
  // yet to: one that said so gave React a page that didn't match, and it drew it again.
  it("says of a view what the browser's first draw says, so the page takes it up", () => {
    const html = renderToString(
      <Clover.Canvas canvases={bookJson.items as never} />,
    );
    expect(html).toContain('class="clover-canvas-viewport"');
    expect(html).toContain('aria-busy="false"');
    expect(html).not.toContain("clover-loading");
  });

  describe("a PDF", () => {
    const id = "https://example.org/report";
    const body = { id: `${id}.pdf`, type: "Text", format: "application/pdf" };
    const page = {
      type: "AnnotationPage",
      items: [{ type: "Annotation", motivation: "painting", target: id, body }],
    };
    const canvas = { id, type: "Canvas", items: [page] };

    // Its view, and what opens one, load in the browser.
    it("is given the box it waits in, with its Loading line", () => {
      for (const element of [
        <Pdf key="handed" canvas={canvas as never} />,
        <Pdf key="named" iiifContent={id} />,
        <Clover.Root key="root" iiifContent={canvas}>
          <Pdf />
        </Clover.Root>,
      ])
        expect(renderToString(element)).toMatch(
          /class="clover-canvas" [^>]*data-status="loading"[^>]*aria-busy="true".*class="clover-loading"/,
        );
    });

    // As a framework's server does, which waits for the view's code.
    it("is given its view where the server waits for it, and React says nothing", async () => {
      const error = vi.spyOn(console, "error");
      const html = await new Promise<string>((done, fail) => {
        let html = "";
        const { pipe } = renderToPipeableStream(
          <Pdf canvas={canvas as never} />,
          {
            onAllReady: () =>
              pipe(
                new Writable({
                  write(chunk, _encoding, next) {
                    html += chunk;
                    next();
                  },
                }).on("finish", () => done(html)),
              ),
            onError: fail,
          },
        );
      });
      expect(html).toContain('class="clover-canvas clover-pdf"');
      expect(html).toContain('aria-busy="false"');
      expect(error).not.toHaveBeenCalled();
      error.mockRestore();
    });
  });
});
