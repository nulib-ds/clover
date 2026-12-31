/*
 * The app's own files that its page does not hold (`src/wire.ts`): PDF.js, which reads a
 * PDF, and what it needs of its data. The page asks its server for each as a view first
 * needs it, by the ways it asks for the web, and the loader runs what comes as it runs
 * what the page holds (`build/loader.js`).
 */
import { fileUri } from "../../src/wire";
import { bytesOf, passedOf, type Reads } from "./through-server";

declare global {
  interface Window {
    /** Gives the loader the text of a file the page does not hold, by its name. */
    __cloverMcpFile?: (name: string) => Promise<string>;
  }
}

/**
 * What no PDF is shown without: PDF.js, its worker, and the decoders the worker starts with
 * where no WebAssembly runs. The rest is data that some PDFs take, and one is shown without
 * it: letters or a picture may be missing.
 */
const READS_PDFS = /^pdfjs-(display|worker|decoders)-/;

/**
 * Reads each file once: PDF.js's worker starts again with each PDF opened after the last
 * was closed. One that did not come, and no PDF is shown without, is `missing`, by its name,
 * until it is asked for again, as it is when it is next needed, and comes.
 */
export const ownFiles = (reads: Reads, missing: Set<string>) => {
  const files = new Map<string, Promise<string>>();
  const read = async (name: string) => {
    const { status, blob } = passedOf(await reads(fileUri(name)));
    if (status !== 200) throw new Error(`The viewer's server has no ${name}.`);
    return new TextDecoder().decode(bytesOf(blob));
  };
  return (name: string): Promise<string> => {
    let file = files.get(name);
    if (!file) {
      file = read(name);
      files.set(name, file);
      file.then(
        () => missing.delete(name),
        () => {
          files.delete(name);
          if (READS_PDFS.test(name)) missing.add(name);
        },
      );
    }
    return file;
  };
};
