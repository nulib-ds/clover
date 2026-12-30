import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";

import { type Page, expect } from "@playwright/test";

import { eased } from "./fixtures";

/*
 * What the specs of a painted PDF share: Manifests around the package's test PDFs
 * (`src/fixtures/pdf`, which `serveIIIF` serves), PDFs written here where a test needs one of
 * many pages, and a server of this machine's for what a route can't do.
 */

/** The docs' mock: one Canvas that paints a PDF, `tagged.pdf` in its place here. */
export const PDF =
  "https://clover.iiif.library.northwestern.edu/mocks/pdf/manifest.json";

/** A test PDF's address, by its file's name. */
export const pdfAt = (name: string) => `https://fixtures.test/pdf/${name}.pdf`;

/**
 * The address of a Manifest whose Canvases each paint one of these: a PDF, by its address, or
 * a picture (`"picture"`). `serveManifests` answers it.
 */
export const paintedBy = (...these: string[]) =>
  `https://fixtures.test/painted.json?by=${these.map(encodeURIComponent).join("&by=")}`;

const nameOf = (address: string) =>
  address.replace(/^.*\/|\.pdf$/g, "").replace(/-/g, " ");

function manifestOf(id: string, these: string[]) {
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id,
    type: "Manifest",
    label: { en: [`Painted by ${these.map(nameOf).join(", ")}`] },
    items: these.map((address, at) => {
      const canvas = `https://fixtures.test/painted/canvas/${at + 1}`;
      const isPicture = address === "picture";
      return {
        id: canvas,
        type: "Canvas",
        label: { en: [`Canvas ${at + 1}, ${nameOf(address)}`] },
        width: 595,
        height: 842,
        items: [
          {
            id: `${canvas}/page`,
            type: "AnnotationPage",
            items: [
              {
                id: `${canvas}/painting`,
                type: "Annotation",
                motivation: "painting",
                body: isPicture
                  ? {
                      id: "https://images.test/picture.png",
                      type: "Image",
                      format: "image/png",
                      width: 595,
                      height: 842,
                    }
                  : { id: address, type: "Text", format: "application/pdf" },
                target: canvas,
              },
            ],
          },
        ],
      };
    }),
  };
}

const CORS = { "Access-Control-Allow-Origin": "*" };

/**
 * Answers `paintedBy`'s addresses, and those of the PDFs given, by name: a file, or the
 * status that says there is none. After `serveIIIF`.
 */
export async function serveManifests(
  page: Page,
  pdfs: Record<string, Buffer | number> = {},
) {
  await page.route("https://fixtures.test/painted.json?*", (route) => {
    const address = route.request().url();
    return route.fulfill({
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify(
        manifestOf(address, new URL(address).searchParams.getAll("by")),
      ),
    });
  });
  for (const [name, answer] of Object.entries(pdfs))
    await page.route(pdfAt(name), (route) =>
      route.fulfill({
        contentType: "application/pdf",
        headers: CORS,
        ...(typeof answer === "number" ? { status: answer } : { body: answer }),
      }),
    );
}

/** Whether the words over a PDF's pages leave any mark of their own, its pictures taken away. */
export async function wordsShow(page: Page) {
  const words = page.locator(".clover-pdf-text").first();
  await expect(words).toContainText("How a sheet of paper");
  const box = (await page.locator(".clover-canvas-viewport").boundingBox())!;
  // Within its edge, where a phone's part of a pixel is a shade lighter or darker by the layers there.
  const clip = {
    x: box.x + 1,
    y: box.y + 1,
    width: box.width - 2,
    height: box.height - 2,
  };
  await page.addStyleTag({ content: ".clover-pdf canvas { display: none }" });
  const look = async (visibility: string) => {
    await words.evaluate((layer, visibility) => {
      layer.parentElement!.style.visibility = visibility;
    }, visibility);
    return page.screenshot({ clip, animations: "disabled" });
  };
  // Its pages fade in as they arrive, and may still be scrolling: until, but for the words, it
  // holds still.
  for (;;) {
    const without = await look("hidden");
    const shown = await look("");
    if ((await look("hidden")).equals(without)) return !shown.equals(without);
  }
}

const axePath = createRequire(__filename).resolve("axe-core/axe.min.js");
/** What axe finds that is serious or critical, as `axe.spec.ts` asks of the other views. */
export async function violations(page: Page) {
  await page.addScriptTag({ path: axePath });
  await eased(page);
  return page.evaluate(async () => {
    const { violations: found } = await (window as any).axe.run(document, {
      resultTypes: ["violations"],
    });
    return found
      .filter(({ impact }: any) => /serious|critical/.test(impact))
      .map(({ id, nodes }: any) => ({
        id,
        // Axe 4.11 does not know that a table may have a `caption` of its own (ARIA 1.2).
        nodes: nodes
          .filter(
            ({ failureSummary }: any) =>
              !/not allowed: \[role=caption\]$/.test(failureSummary.trim()),
          )
          .map(({ html }: any) => html.slice(0, 120)),
      }))
      .filter(({ nodes }: any) => nodes.length);
  });
}

/** A page of a PDF written here, measured from its lower left corner. */
export interface PageOf {
  width?: number;
  height?: number;
  /** How many points its unit is. */
  unit?: number;
  /** How tall its words are: 14, or this. */
  size?: number;
  /** Words, each line from a point, and of its letters' own width, in percent. */
  words?: [text: string, x: number, y: number, wide?: number][];
  /** Words typed on it, none of its own, in boxes by their corners. */
  typed?: [text: string, box: [number, number, number, number]][];
  /** Links over boxes, by their corners, to addresses, with a border so wide, in red. */
  links?: [to: string, box: [number, number, number, number], wide?: number][];
  /** How long it is in the file, at least: what a slow server is slow over. */
  bytes?: number;
}

/** Pages to a node of the tree they are in: the last is found with no other node's read. */
const NODE = 5;

/** A PDF of these pages, each beside its content in the file, after the tree they are in. */
export function pdfOf(pages: PageOf[], lang = "en-US"): Buffer {
  const nodes = Math.ceil(pages.length / NODE);
  // The catalog, the tree's root and its nodes, a font, then two for each page.
  const nodeOf = (index: number) => 4 + Math.floor(index / NODE);
  const pageOf = (index: number) => 4 + nodes + 2 * index;
  const all = [
    `<< /Type /Catalog /Pages 2 0 R /Lang (${lang}) >>`,
    `<< /Type /Pages /Count ${pages.length} /Kids [${Array.from({ length: nodes }, (_, at) => `${4 + at} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...Array.from({ length: nodes }, (_, at) => {
      const kids = pages
        .map((_, index) => index)
        .filter((index) => nodeOf(index) === 4 + at);
      return `<< /Type /Pages /Parent 2 0 R /Count ${kids.length} /Kids [${kids.map((index) => `${pageOf(index)} 0 R`).join(" ")}] >>`;
    }),
    ...pages.flatMap(
      (
        {
          width = 595,
          height = 842,
          unit = 1,
          size = 14,
          words = [],
          typed = [],
          links = [],
          bytes = 0,
        },
        at,
      ) => {
        const annotations = [
          ...links.map(
            ([to, box, wide = 0]) =>
              `<< /Type /Annot /Subtype /Link /Border [0 0 ${wide}] /C [1 0 0] /Rect [${box.join(" ")}] /A << /S /URI /URI (${to}) >> >>`,
          ),
          ...typed.map(
            ([text, box]) =>
              `<< /Type /Annot /Subtype /FreeText /F 4 /Rect [${box.join(" ")}] /Contents (${text}) /DA (/F1 ${size} Tf 0 g) >>`,
          ),
        ];
        const content = words
          .map(
            ([text, x, y, wide = 100]) =>
              `BT /F1 ${size} Tf ${wide} Tz ${x} ${y} Td (${text}) Tj ET`,
          )
          .join("\n")
          .padEnd(bytes);
        return [
          `<< /Type /Page /Parent ${nodeOf(at)} 0 R /MediaBox [0 0 ${width} ${height}] /UserUnit ${unit} /Contents ${pageOf(at) + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> /Annots [${annotations.join(" ")}] >>`,
          `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
        ];
      },
    ),
  ];
  const parts = ["%PDF-1.7\n"];
  let length = parts[0].length;
  const starts = all.map((object, at) => {
    const part = `${at + 1} 0 obj\n${object}\nendobj\n`;
    const start = String(length).padStart(10, "0");
    parts.push(part);
    length += part.length;
    return `${start} 00000 n \n`;
  });
  const size = all.length + 1;
  parts.push(
    `xref\n0 ${size}\n0000000000 65535 f \n${starts.join("")}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`,
  );
  return Buffer.from(parts.join(""), "latin1");
}

/**
 * A PDF on a server of this machine's own, as a slow one gives it: its two ends at once, and
 * what lies between only once it is let go. Every request it had is kept, with its headers.
 */
export async function serveSlowly(pdf: Buffer) {
  const asked: { method?: string; headers: NodeJS.Dict<string | string[]> }[] =
    [];
  // Three of PDF.js's ranges: its pages come in 64 KB each.
  const ENDS = 3 * 2 ** 16;
  let letGo = () => {};
  const free = new Promise<void>((resolve) => (letGo = resolve));
  const server = createServer(async ({ method, headers }, response) => {
    asked.push({ method, headers });
    const answer = {
      "Access-Control-Allow-Origin": headers.origin ?? "*",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "range, x-clover",
      "Access-Control-Expose-Headers":
        "accept-ranges, content-length, content-range",
      "Accept-Ranges": "bytes",
      "Content-Type": "application/pdf",
    };
    if (method === "OPTIONS") return response.writeHead(204, answer).end();
    const [, from, to] = /bytes=(\d+)-(\d+)/.exec(headers.range ?? "") ?? [];
    if (!from) {
      response.writeHead(200, { ...answer, "Content-Length": pdf.length });
      response.write(pdf.subarray(0, ENDS));
      await free;
      return response.end(pdf.subarray(ENDS));
    }
    const [start, end] = [Number(from), Math.min(Number(to), pdf.length - 1)];
    if (start >= ENDS && start < pdf.length - ENDS) await free;
    return response
      .writeHead(206, {
        ...answer,
        "Content-Range": `bytes ${start}-${end}/${pdf.length}`,
        "Content-Length": end - start + 1,
      })
      .end(pdf.subarray(start, end + 1));
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://localhost:${port}/slow.pdf`,
    asked,
    letGo: () => letGo(),
    close: () => {
      letGo();
      server.closeAllConnections();
      server.close();
    },
  };
}
