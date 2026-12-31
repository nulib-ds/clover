import { describe, expect, it, vi } from "vitest";
import { ownFiles } from "./own-files";
import { NotPassed, type Reads } from "./through-server";

const WORKER = "pdfjs-worker-abc.js";

/** The server's answer to a read of one of the app's files (`src/viewer-files.ts`). */
const answered = (text?: string) => ({
  contents: [
    {
      text: JSON.stringify(
        text === undefined
          ? { status: 404, bytes: 0 }
          : { status: 200, bytes: Buffer.byteLength(text) },
      ),
    },
    ...(text === undefined
      ? []
      : [
          {
            mimeType: "text/javascript",
            blob: Buffer.from(text).toString("base64"),
          },
        ]),
  ],
});

describe("the app's own files that its page does not hold", () => {
  it("are read by name, once, as the text they are", async () => {
    const reads = vi.fn<Reads>(async () => answered("System.register('é')"));
    const missing = new Set<string>();
    const file = ownFiles(reads, missing);
    // Asked for by two at once, and again by a second PDF.
    expect(await Promise.all([file(WORKER), file(WORKER)])).toEqual([
      "System.register('é')",
      "System.register('é')",
    ]);
    await file(WORKER);
    expect(reads).toHaveBeenCalledOnce();
    expect(reads.mock.calls[0][0]).toBe(`clover-mcp://viewer/${WORKER}`);
    expect(missing.size).toBe(0);
  });

  it("are missing where they do not come, until one is asked for again and does", async () => {
    const reads = vi.fn<Reads>(async () => answered("ok"));
    const missing = new Set<string>();
    const file = ownFiles(reads, missing);
    // From a server of another version, which has none by its name; then a host's refusal.
    reads.mockResolvedValueOnce(answered());
    await expect(file(WORKER)).rejects.toThrow(
      `The viewer's server has no ${WORKER}.`,
    );
    expect([...missing]).toEqual([WORKER]);
    reads.mockRejectedValueOnce(new NotPassed("host"));
    await expect(file(WORKER)).rejects.toMatchObject({ why: "host" });
    expect([...missing]).toEqual([WORKER]);
    await expect(file(WORKER)).resolves.toBe("ok");
    expect(missing.size).toBe(0);
    expect(reads).toHaveBeenCalledTimes(3);
  });

  it("are missing only where no PDF is shown without them", async () => {
    const missing = new Set<string>();
    const file = ownFiles(async () => answered(), missing);
    const needed = [
      "pdfjs-display-abc.mjs",
      "pdfjs-worker-abc.js",
      "pdfjs-decoders-abc.js",
    ];
    // Data, which some PDFs take: one is shown without it, so it is never the reason.
    const data = [
      "pdfjs-data-abc.mjs",
      "pdfjs-cmaps-japan-abc.mjs",
      "pdfjs-openjpeg-abc.mjs",
    ];
    for (const name of [...needed, ...data])
      await expect(file(name), name).rejects.toThrow();
    expect([...missing]).toEqual(needed);
  });
});
