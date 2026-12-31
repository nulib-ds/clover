import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readViewerFile } from "./viewer-files";
import { FILE_PREFIX, fileUri } from "./wire";

/* Two folders, as the package's: files beside the server, and the web components'. */
let root: string;
let folders: URL[];
const WORKER = "pdfjs-worker-AbC_123-.js";
const DATA = "pdfjs-cmaps-9f.mjs";

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "clover-viewer-files-"));
  await mkdir(join(root, "assets"));
  await writeFile(join(root, WORKER), "export const worker = 'é';");
  await writeFile(join(root, "assets", DATA), "export default 1;");
  await writeFile(join(root, "secret.js"), "SECRET");
  await writeFile(join(root, "pdfjs-notes.txt"), "SECRET");
  folders = ["./", "assets/"].map(
    (folder) => new URL(folder, `${pathToFileURL(root).href}/`),
  );
});

afterAll(() => rm(root, { recursive: true }));

/** A read's answer: what came of it, and the file. */
const read = async (uri: string) => {
  const { contents } = await readViewerFile(uri, folders);
  const [first, file] = contents as Array<{
    uri: string;
    mimeType?: string;
    text?: string;
    blob?: string;
  }>;
  expect(contents.every((each) => each.uri === uri)).toBe(true);
  return {
    answer: JSON.parse(first.text!) as unknown,
    type: file?.mimeType,
    text: file?.blob && Buffer.from(file.blob, "base64").toString(),
  };
};

describe("the viewer app's own files", () => {
  it("are given by name, from whichever of its folders has one, as they are", async () => {
    expect(await read(fileUri(WORKER))).toEqual({
      answer: { status: 200, bytes: 27 },
      type: "text/javascript",
      text: "export const worker = 'é';",
    });
    expect(await read(fileUri(DATA))).toMatchObject({
      answer: { status: 200 },
      text: "export default 1;",
    });
  });

  it("say a file is not there, as one from another version is not", async () => {
    expect(await read(fileUri("pdfjs-worker-OLD.js"))).toEqual({
      answer: { status: 404, bytes: 0 },
      type: undefined,
      text: undefined,
    });
  });

  it("are PDF.js's alone: no other file, and none by a path", async () => {
    for (const name of [
      "secret.js",
      "pdfjs-notes.txt",
      "../secret.js",
      `../${WORKER}`,
      `assets/${DATA}`,
      "pdfjs-/../secret.js",
      "pdfjs-%2e%2e%2fsecret.js",
      `${WORKER}?x=1`,
      `${WORKER}\n`,
      "",
    ])
      expect(await read(`${FILE_PREFIX}${name}`), name).toEqual({
        answer: { refused: "address" },
        type: undefined,
        text: undefined,
      });
  });
});
