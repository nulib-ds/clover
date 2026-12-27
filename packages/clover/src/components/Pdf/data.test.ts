/*
 * The data PDF.js asks for as a PDF needs it. That each file is in the chunk its name leads
 * to, byte for byte, is the build's own test (`build/pdfjs.test.mjs`).
 */
vi.mock("./pdfjs/pdfjs-data.mjs", () => ({
  chunkOf: (name: string) =>
    name === "78-H.bcmap"
      ? async () => ({ default: { "78-H.bcmap": btoa("\x00\xe0map") } })
      : undefined,
}));

it("gives a file's bytes from the chunk it comes in", async () => {
  const { pdfData } = await import("./data");
  const file = await pdfData("78-H.bcmap");
  expect(file).toBeInstanceOf(Uint8Array);
  expect([...file]).toEqual([0, 0xe0, 0x6d, 0x61, 0x70]);
});

it("says which file it has not, so PDF.js goes on without it", async () => {
  const { pdfData } = await import("./data");
  await expect(pdfData("LiberationSans-Regular.ttf")).rejects.toThrow(
    "LiberationSans-Regular.ttf",
  );
});
