/*
 * The viewer app's own files that its page does not hold (`wire.ts`): PDF.js, which reads
 * a PDF, its worker, its decoders and its data, as Clover's web components load them. The
 * package has them once, among those (`dist/web-components/`), and this server reads each
 * from there as the app asks for it, so they are not in the package again for the app. The
 * function on AWS Lambda has no package round it: the deploy puts them beside it
 * (`build/deploy.mjs`).
 *
 * Clover's build names each with a hash of what it holds. So a page a host has kept from
 * an earlier version is given the file it was built with, or none: never one of another
 * version of PDF.js.
 */
import { readFile } from "node:fs/promises";
import type { ReadResourceResult } from "@modelcontextprotocol/server";
import { fileOf, type WebAnswer } from "./wire";

/** Where a file may be, from this one built: beside it, or among the web components. */
const FOLDERS = ["./", "../web-components/", "../web-components/assets/"].map(
  (folder) => new URL(folder, import.meta.url),
);

/**
 * A read of one of them (`fileUri`), answered as a read of the web is (`readWeb`), so the
 * app reads both alike: what came of it first, then the file. One the server does not have
 * is a 404, and an address that names none is refused.
 */
export const readViewerFile = async (
  uri: string,
  folders: readonly URL[] = FOLDERS,
): Promise<ReadResourceResult> => {
  const answered = (answer: WebAnswer, file?: Buffer): ReadResourceResult => ({
    contents: [
      { uri, mimeType: "application/json", text: JSON.stringify(answer) },
      ...(file
        ? [{ uri, mimeType: "text/javascript", blob: file.toString("base64") }]
        : []),
    ],
  });
  const name = fileOf(uri);
  if (!name) return answered({ refused: "address" });
  for (const folder of folders) {
    const file = await readFile(new URL(name, folder)).catch(() => undefined);
    if (file) return answered({ status: 200, bytes: file.byteLength }, file);
  }
  return answered({ status: 404, bytes: 0 });
};
