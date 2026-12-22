// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import {
  buildFiles,
  filesIn,
  filesTitle,
  ONLINE_STEPS,
  onlineOf,
  savedAs,
  sizeOf,
} from "./files";

const FILE = {
  path: "index.html",
  format: "html",
  type: "text/html",
  about: "A whole page that works by itself.",
  content: "<!doctype html>\n",
};

const answered = (files: unknown, ok: unknown = true) => ({
  structuredContent: { ok, files, notes: [] },
});

describe("filesIn", () => {
  it("lists an export's files, each its name, its type, what it is and its text", () => {
    expect(filesIn(answered([FILE]))).toEqual([
      {
        path: "index.html",
        type: "text/html",
        about: "A whole page that works by itself.",
        content: "<!doctype html>\n",
      },
    ]);
  });

  it("finds none in another result, or in a failed export", () => {
    expect(filesIn({ structuredContent: { iiifContentUrl: "x" } })).toBeNull();
    expect(filesIn({})).toBeNull();
    expect(filesIn(answered([FILE], false))).toBeNull();
    expect(filesIn(answered([]))).toBeNull();
  });

  it("lists only what the engine writes: plain names, types it knows, text", () => {
    for (const file of [
      { ...FILE, path: "../index.html" },
      { ...FILE, path: "/etc/index.html" },
      { ...FILE, path: "index.js" },
      { ...FILE, path: "index.html.exe" },
      { ...FILE, type: "application/octet-stream" },
      { ...FILE, content: { text: "<p>" } },
      { ...FILE, about: 3 },
    ])
      expect(filesIn(answered([file])), JSON.stringify(file)).toBeNull();
  });

  it("holds to the most files, and the most text, an answer gives", () => {
    expect(filesIn(answered(Array(17).fill(FILE)))).toBeNull();
    expect(
      filesIn(answered([{ ...FILE, content: "x".repeat(200_001) }])),
    ).toBeNull();
    // What a file is, kept to what a line or two says.
    const [file] = filesIn(answered([{ ...FILE, about: "a".repeat(500) }]))!;
    expect(file.about).toHaveLength(400);
  });
});

describe("sizeOf", () => {
  it("says kilobytes of the text in UTF-8, as the docs give a size", () => {
    expect(sizeOf("")).toBe("0.1 kB");
    expect(sizeOf("x".repeat(640))).toBe("0.6 kB");
    expect(sizeOf("x".repeat(1_400))).toBe("1 kB");
    expect(sizeOf("x".repeat(12_600))).toBe("13 kB");
    // Each character by its bytes: 神 is three.
    expect(sizeOf("神".repeat(300))).toBe("0.9 kB");
  });
});

describe("savedAs", () => {
  it("gives each file's text whole, named by its address's last segment", () => {
    expect(savedAs(filesIn(answered([FILE]))!)).toEqual({
      contents: [
        {
          type: "resource",
          resource: {
            uri: "file:///index.html",
            mimeType: "text/html",
            text: "<!doctype html>\n",
          },
        },
      ],
    });
  });
});

describe("filesTitle", () => {
  it("counts in figures", () => {
    expect(filesTitle(1)).toBe("1 file");
    expect(filesTitle(6)).toBe("6 files");
  });
});

describe("onlineOf", () => {
  it("says which files put a page online, and keep its layout, then links the steps", () => {
    expect(
      onlineOf(["CloverLayout.jsx", "index.html", "clover-layout.json"]),
    ).toEqual({
      before:
        "To put this page online, download index.html and clover-layout.json, then follow ",
      link: "Clover's steps for GitHub",
      after: ".",
    });
    expect(onlineOf(["index.html"])?.before).toBe(
      "To put this page online, download index.html, then follow ",
    );
  });

  it("says nothing of an export with no page", () => {
    expect(onlineOf(["CloverLayout.jsx", "clover-layout.json"])).toBeNull();
  });
});

describe("buildFiles", () => {
  const listed = (paths: string[]) =>
    buildFiles(
      document,
      paths.map((path) => ({ ...FILE, path })),
      () => {},
    );

  it("points the way online under its heading, its link opening apart from the frame", () => {
    const section = listed(["index.html", "clover-layout.json"]);
    const online = section.querySelector(".clover-files-online");
    expect(online?.textContent).toBe(
      "To put this page online, download index.html and clover-layout.json, then follow Clover's steps for GitHub.",
    );
    const link = online?.querySelector("a");
    expect(link?.href).toBe(ONLINE_STEPS);
    expect(link?.target).toBe("_blank");
    expect(link?.rel).toBe("noopener noreferrer");
    // Under the heading, before the list.
    expect(online?.previousElementSibling?.className).toBe("clover-files-head");
  });

  it("points nowhere where the files hold no page", () => {
    expect(
      listed(["CloverLayout.jsx"]).querySelector(".clover-files-online"),
    ).toBeNull();
  });
});
