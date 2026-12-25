import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { type Page, expect, test } from "@playwright/test";

import type * as Engine from "../../src/components/Pdf/engine";
import type * as Config from "../../src/core/pdf-config";

/*
 * What opens a PDF (`components/Pdf/engine.ts`), where PDF.js and its worker run: the unit
 * tests have stand-ins for both. Whatever shows a PDF goes through it.
 */
const source = (path: string) => `/@fs${resolve(__dirname, "../../src", path)}`;
const PDFS = "https://fixtures.test/pdf";

type Proof = typeof globalThis & {
  engine: typeof Engine;
  config: typeof Config;
  /** Each PDF held open, by its file's name. */
  open: Record<string, Engine.OpenPdf>;
  unread: Engine.UnreadPicture[];
  /** Paints a PDF's one page, and counts the dark points on it. */
  ink(name: string): Promise<number>;
};

/** A PDF of one page, 200 by 200: its content, what else it has, and the objects from 5 on. */
const pdfOf = (content: string, page: string, ...objects: string[]) =>
  fileOf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R ${page} >>`,
    stream("", content),
    ...objects,
  ]);
/** A PDF of its objects, the first its catalog. */
function fileOf(all: string[]) {
  let file = "%PDF-1.7\n";
  const starts = all.map((object, index) => {
    const start = String(file.length).padStart(10, "0");
    file += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${start} 00000 n \n`;
  });
  const size = all.length + 1;
  return Buffer.from(
    `${file}xref\n0 ${size}\n0000000000 65535 f \n${starts.join("")}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${file.length}\n%%EOF\n`,
    "latin1",
  );
}
/** A stream, its data a character to a byte. */
const stream = (head: string, data: string) =>
  `<< ${head} /Length ${data.length} >>\nstream\n${data}\nendstream`;

/** A page with one picture on it, 64 by 64 points in black and white, and what follows it. */
const scanOf = (filter: string, data: string, rest = "") =>
  pdfOf(
    `q 100 0 0 100 50 50 cm /Im1 Do Q ${rest}`,
    "/Resources << /XObject << /Im1 5 0 R >> >>",
    stream(
      `/Type /XObject /Subtype /Image /Width 64 /Height 64 /BitsPerComponent 1 /ColorSpace /DeviceGray /Filter ${filter}`,
      data,
    ),
  );
/*
 * All black, in CCITT Group 4: on the first line no white and then 64 black, on each of
 * the 63 after it the same as the line before, and the end.
 */
const BLACK = [
  "001",
  "00110101",
  "0000001111",
  "0000110111",
  "11".repeat(63),
  "000000000001".repeat(2),
].join("");
/** A black square of 50 by 50, after a picture that can't be read. */
const SQUARE = "0 0 50 50 re f";
const HELVETICA = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
/** A link over a part of its page. */
const linkOver = (rect: string) =>
  `<< /Type /Annot /Subtype /Link /Rect [${rect}] /A << /S /URI /URI (https://example.org/) >> >>`;
const FILES: Record<string, Buffer> = {
  "words.pdf": pdfOf(
    "BT /F1 24 Tf 20 100 Td (Words) Tj ET",
    "/Resources << /Font << /F1 5 0 R >> >>",
    HELVETICA,
  ),
  "scan.pdf": scanOf(
    "/CCITTFaxDecode /DecodeParms << /K -1 /Columns 64 /Rows 64 >>",
    BLACK.replace(/.{1,8}/g, (byte) =>
      String.fromCharCode(parseInt(byte.padEnd(8, "0"), 2)),
    ),
  ),
  "damaged.pdf": scanOf("/JBIG2Decode", "no picture at all", SQUARE),
  // The same in the page's own content, as a mask.
  "mask.pdf": pdfOf(
    `q 100 0 0 100 50 50 cm BI /W 64 /H 64 /IM true /BPC 1 /F /JBIG2Decode ID no picture at all\nEI Q ${SQUARE}`,
    "/Resources << >>",
  ),
  // Words at a quarter of their size, along the page, turned up it, and written down it.
  "links.pdf": pdfOf(
    `q .25 0 0 .25 0 85 cm BT /F1 80 Tf 40 400 Td (See this page now) Tj ET Q
q 0 .25 -.25 0 200 0 cm BT /F1 80 Tf 40 400 Td (See this page now) Tj ET Q
q .25 0 0 .25 0 0 cm BT /F2 80 Tf 640 680 Td <3053306130893078> Tj ET Q`,
    "/Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Annots [9 0 R 10 0 R 11 0 R]",
    HELVETICA,
    "<< /Type /Font /Subtype /Type0 /BaseFont /Mincho /Encoding /UniJIS-UTF16-V /DescendantFonts [7 0 R] >>",
    "<< /Type /Font /Subtype /CIDFontType0 /BaseFont /Mincho /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 6 >> /FontDescriptor 8 0 R >>",
    "<< /Type /FontDescriptor /FontName /Mincho /Flags 4 /FontBBox [0 -120 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 >>",
    linkOver("51 180 132.5 199"),
    linkOver("85 51 105 132.5"),
    linkOver("145 111 175 149"),
  ),
};
/** The scan's 100 by 100 on the page. */
const SCAN = 10_000;
/** A PDF of three pages, 200 kB before the words of each. */
const LONG = fileOf([
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [4 0 R 6 0 R 8 0 R] /Count 3 >>",
  HELVETICA,
  ...[1, 2, 3].flatMap((number) => [
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents ${3 + 2 * number} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
    stream(
      "",
      `%${"x".repeat(200_000)}\nBT /F1 12 Tf 20 100 Td (Words of page ${number}) Tj ET`,
    ),
  ]),
]);

/** A page with the engine on it, under a policy where it has one, and the PDFs above. */
async function engineOn(page: Page, policy?: string) {
  await page.route(`${PDFS}/*`, (route) =>
    route.fulfill({
      body: FILES[route.request().url().split("/").at(-1)!],
      contentType: "application/pdf",
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  await page.route("**/engine.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `import * as engine from "${source("components/Pdf/engine.ts")}";
import * as config from "${source("core/pdf-config.ts")}";
Object.assign(window, { engine, config, open: {}, unread: [] });`,
    }),
  );
  await page.route("**/engine.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      headers: policy ? { "Content-Security-Policy": policy } : {},
      body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>PDFs</title></head><body><script type="module" src="/engine.js"></script></body></html>`,
    }),
  );
  await page.goto("/engine.html");
  await page.waitForFunction(() => "engine" in window);
  await page.evaluate(() => {
    const proof = window as unknown as Proof;
    proof.ink = async (name) => {
      const page = await proof.open[name].pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      document.body.append(canvas);
      await page.render({ canvas, viewport }).promise;
      // WebKit gives a canvas half painted to who reads it just after a frame, not in one.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const { data } = canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height);
      let ink = 0;
      for (let at = 0; at < data.length; at += 4)
        if (data[at + 3] && data[at] < 128) ink += 1;
      canvas.remove();
      return ink;
    };
  });
}

/** Opens a PDF and holds it open, or says why it could not. */
const open = (page: Page, name: string) =>
  page.evaluate(
    async ([url, name]) => {
      const { engine, open, unread } = window as unknown as Proof;
      // Firefox lets what a test runs past the page's policy, until its first wait.
      await new Promise((resolve) => setTimeout(resolve));
      try {
        open[name] = await engine.openPdf({
          url,
          onUnread: (picture) => unread.push(picture),
        });
        return "open";
      } catch (error) {
        return (error as Engine.PdfError).reason;
      }
    },
    [`${PDFS}/${name}`, name],
  );
const ink = (page: Page, name: string) =>
  page.evaluate((name) => (window as unknown as Proof).ink(name), name);
const close = (page: Page, name: string) =>
  page.evaluate(
    (name) => (window as unknown as Proof).open[name].close(),
    name,
  );

test("two PDFs share one worker: a scan paints though the first closes while its decoder loads", async ({
  page,
}) => {
  await engineOn(page);
  let give!: () => void;
  const given = new Promise<void>((resolve) => (give = resolve));
  let asked!: () => void;
  const wanted = new Promise<void>((resolve) => (asked = resolve));
  await page.route("**/pdfjs-jbig2.mjs*", async (route) => {
    asked();
    await given;
    await route.continue();
  });

  expect(await open(page, "words.pdf")).toBe("open");
  expect(await ink(page, "words.pdf")).toBeGreaterThan(100);
  expect(await open(page, "scan.pdf")).toBe("open");
  await expect.poll(() => page.workers().length).toBe(1);
  const painted = ink(page, "scan.pdf");
  await wanted;
  await close(page, "words.pdf");
  give();
  expect(await painted).toBe(SCAN);
  expect(page.workers()).toHaveLength(1);

  // The next one has the worker too, and it ends with the last.
  expect(await open(page, "words.pdf")).toBe("open");
  await close(page, "scan.pdf");
  expect(await ink(page, "words.pdf")).toBeGreaterThan(100);
  await close(page, "words.pdf");
  await expect.poll(() => page.workers().length).toBe(0);
});

test("a scan paints under a policy that refuses WebAssembly", async ({
  page,
}) => {
  await engineOn(
    page,
    "default-src 'none'; script-src 'self'; worker-src blob:; connect-src https://fixtures.test",
  );
  expect(await open(page, "scan.pdf")).toBe("open");
  expect(await ink(page, "scan.pdf")).toBe(SCAN);
});

for (const [what, name] of [
  ["picture", "damaged.pdf"],
  ["mask", "mask.pdf"],
])
  test(`a ${what} that can't be read is told of, with its page and its size, and the rest of the page paints`, async ({
    page,
  }) => {
    await engineOn(page);
    expect(await open(page, name)).toBe("open");
    expect(await ink(page, name)).toBe(2500);
    expect(
      await page.evaluate(() => (window as unknown as Proof).unread),
    ).toMatchObject([{ pageIndex: 0, width: 64, height: 64 }]);
  });

test("a link has the words it covers, on a page whose content is scaled, turned or written down", async ({
  page,
}) => {
  await engineOn(page);
  expect(await open(page, "links.pdf")).toBe("open");
  expect(
    await page.evaluate(async () => {
      const { pdf } = (window as unknown as Proof).open["links.pdf"];
      const links = await (await pdf.getPage(1)).getAnnotations();
      return links.map(({ overlaidText }) => overlaidText);
    }),
  ).toEqual(["this page", "this page", "ちら"]);
});

/**
 * Reads the words of the second page twice and of the third, once the server fares as it
 * says with the parts of the file, whose whole stops at its head for a second.
 */
async function wordsOnABadLine(page: Page, fares: "down" | "refused") {
  await engineOn(page);
  return page.evaluate(
    async ({ url, bytes, fares }) => {
      const { engine } = window as unknown as Proof;
      const file = Uint8Array.from(atob(bytes), (at) => at.charCodeAt(0));
      let isDown = false;
      window.fetch = async (_, options) => {
        if (isDown) throw new TypeError("Failed to fetch");
        const range = new Headers(options?.headers).get("Range");
        if (range && fares === "refused")
          return new Response("", { status: 403 });
        if (range) {
          const [from, to] = range.match(/\d+/g)!.map(Number);
          return new Response(file.slice(from, to + 1), { status: 206 });
        }
        return new Response(
          new ReadableStream({
            start(line) {
              line.enqueue(file.slice(0, 1024));
              if (fares === "down") return;
              setTimeout(() => {
                line.enqueue(file.slice(1024));
                line.close();
              }, 1000);
            },
          }),
          {
            headers: {
              "Accept-Ranges": "bytes",
              "Content-Length": String(file.length),
            },
          },
        );
      };
      const { pdf } = await engine.openPdf({ url });
      const wordsOf = async (number: number) => {
        const { items } = await (await pdf.getPage(number)).getTextContent();
        return items.map((item) => ("str" in item ? item.str : "")).join("");
      };
      isDown = fares === "down";
      setTimeout(() => {
        isDown = false;
      }, 500);
      return Promise.all([wordsOf(2), wordsOf(2), wordsOf(3)]);
    },
    { url: `${PDFS}/long.pdf`, bytes: LONG.toString("base64"), fares },
  );
}
const WORDS = ["Words of page 2", "Words of page 2", "Words of page 3"];

test("a part of a PDF that gets no answer for a moment comes all the same, to all that wait for it", async ({
  page,
}) => {
  expect(await wordsOnABadLine(page, "down")).toEqual(WORDS);
});

test("a part of a PDF that its server refuses comes with the whole file", async ({
  page,
}) => {
  expect(await wordsOnABadLine(page, "refused")).toEqual(WORDS);
});

test("a PDF closed as it loads leaves nothing in the console, nor in the next one's way", async ({
  page,
  browserName,
}) => {
  const said: string[] = [];
  page.on("pageerror", ({ message }) => said.push(message));
  page.on("console", (message) => {
    if (message.type() === "error") said.push(message.text());
  });
  await engineOn(page);
  // Another keeps the worker, which would say so in the console.
  expect(await open(page, "words.pdf")).toBe("open");
  const closed = await page.evaluate(async (url) => {
    const { engine } = window as unknown as Proof;
    const closing = new AbortController();
    // A long file on a slow line: its head comes, and it closes as PDF.js asks for its end.
    window.fetch = async (_, options) => {
      if (new Headers(options?.headers).has("Range")) {
        closing.abort();
        return new Promise<Response>(() => {});
      }
      const head = new TextEncoder().encode("%PDF-1.7\n");
      return new Response(
        new ReadableStream({ start: (line) => line.enqueue(head) }),
        { headers: { "Accept-Ranges": "bytes", "Content-Length": "200000" } },
      );
    };
    return engine.openPdf({ url, signal: closing.signal }).then(
      () => "open",
      (error: Error) => error.name,
    );
  }, `${PDFS}/long.pdf`);
  expect(closed).toBe("AbortError");
  expect(await ink(page, "words.pdf")).toBeGreaterThan(100);
  // Firefox's console has PDF.js's own unheard promises whatever its worker does of them.
  if (browserName !== "firefox") expect(said).toEqual([]);
});

test("a PDF that could not be fetched leaves no error unheard", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const unheard: string[] = [];
    Object.assign(window, { unheard });
    addEventListener("unhandledrejection", ({ reason }) =>
      unheard.push(String(reason)),
    );
    /*
     * PDF.js's worker asks for the file, then for its first bytes and how it went. Those
     * two are held back, as on a busy page, so the request has failed before anyone asks.
     */
    const { addEventListener: listen } = EventTarget.prototype;
    Worker.prototype.addEventListener = function (
      type: string,
      hear: any,
      options?: any,
    ) {
      const late = (event: any) => {
        const { action, stream } = event.data ?? {};
        setTimeout(
          () => hear.call(this, event),
          stream || action === "ReaderHeadersReady" ? 500 : 0,
        );
      };
      listen.call(this, type, type === "message" ? late : hear, options);
    };
  });
  await engineOn(page);
  await page.route(`${PDFS}/missing.pdf`, (route) =>
    route.fulfill({
      status: 404,
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  expect(await open(page, "missing.pdf")).toBe("request");
  expect(
    await page.evaluate(
      () => (window as unknown as { unheard: string[] }).unheard,
    ),
  ).toEqual([]);
});

test("a worker that never starts is given up on, and never replaced by the page's own thread", async ({
  page,
}) => {
  await page.clock.install();
  await page.route("**/silent.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" }),
  );
  await engineOn(page);
  await page.evaluate(() =>
    (window as unknown as Proof).config.setPdfWorkerUrl("/silent.js"),
  );
  const opened = open(page, "words.pdf");
  await expect.poll(() => page.workers().length).toBe(1);
  await page.clock.fastForward(30_000);
  expect(await opened).toBe("engine");
  await expect.poll(() => page.workers().length).toBe(0);

  // The next PDF tries again.
  await page.evaluate(() =>
    (window as unknown as Proof).config.setPdfWorkerUrl(undefined),
  );
  expect(await open(page, "words.pdf")).toBe("open");
});

test("a site's own worker of an earlier version opens no PDF, which the console explains", async ({
  page,
}) => {
  const said: string[] = [];
  page.on("console", (message) => said.push(message.text()));
  const worker = readFileSync(
    resolve(__dirname, "../../src/components/Pdf/pdfjs/pdfjs-worker.js"),
    "utf8",
  );
  await page.route("**/old.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: worker.replaceAll(/\b6\.\d+\.\d+\b/g, "6.0.0"),
    }),
  );
  await engineOn(page);
  await page.evaluate(() =>
    (window as unknown as Proof).config.setPdfWorkerUrl("/old.js"),
  );
  expect(await open(page, "words.pdf")).toBe("engine");
  expect(said.filter((text) => text.includes("setPdfWorkerUrl"))).toEqual([
    expect.stringContaining("is not of the installed version"),
  ]);
});

test("a worker that stops answering is ended, and the PDF that waits for it opens on another", async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const given: string[] = [];
    Object.assign(window, { given });
    const { postMessage } = Worker.prototype;
    Worker.prototype.postMessage = function (...message: [any, any]) {
      given.push(message[0]?.action);
      return postMessage.apply(this, message);
    };
  });
  await page.route("**/stuck.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: "postMessage('It runs.')",
    }),
  );
  await engineOn(page);
  await page.evaluate((url) => {
    const { engine, config } = window as unknown as Proof;
    config.setPdfWorkerUrl("/stuck.js");
    const closing = new AbortController();
    engine.openPdf({ url, signal: closing.signal }).catch(() => {});
    Object.assign(window, { closing });
  }, `${PDFS}/scan.pdf`);
  const opened = open(page, "words.pdf");
  // It has them both, and answers neither.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { given: string[] }).given.filter(
            (action) => action === "GetDocRequest",
          ).length,
      ),
    )
    .toBe(2);
  const [stuck] = page.workers();
  await page.evaluate(() => {
    (window as unknown as Proof).config.setPdfWorkerUrl(undefined);
    (window as unknown as { closing: AbortController }).closing.abort();
  });
  await page.clock.fastForward(5_000);
  expect(await opened).toBe("open");
  expect(await ink(page, "words.pdf")).toBeGreaterThan(100);
  // Its last PDF had as long to close.
  await page.clock.fastForward(5_000);
  await expect.poll(() => page.workers().includes(stuck)).toBe(false);
  expect(page.workers()).toHaveLength(1);
});

test("a page's own PDF.js, and its globals, are left as they are", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, { pdfjsLib: "the page's own" });
    // As in a browser without it, which Clover does not mend for the page.
    delete (Promise as { withResolvers?: unknown }).withResolvers;
  });
  await engineOn(page);
  const before = await page.evaluate(() => Object.keys(window).length);
  expect(await open(page, "words.pdf")).toBe("open");
  expect(await ink(page, "words.pdf")).toBeGreaterThan(100);
  expect(
    await page.evaluate(() => [
      (window as unknown as { pdfjsLib: unknown }).pdfjsLib,
      "withResolvers" in Promise,
      Object.keys(window).length,
    ]),
  ).toEqual(["the page's own", false, before]);
});
