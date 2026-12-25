/**
 * A file PDF.js asks for as a PDF needs it, by its name: a character map, the Symbol or the
 * Dingbats font, or an image decoder. Clover carries each in a chunk of JavaScript, as
 * base64, which every bundler and a CDN load alike, with nothing for a page to set up.
 */
export async function pdfData(name: string): Promise<Uint8Array> {
  const { chunkOf } = await import("./pdfjs/pdfjs-data.mjs");
  const file = (await chunkOf(name)?.())?.default[name];
  if (!file) throw new Error(`Clover carries no ${name} for PDF.js`);
  return Uint8Array.from(atob(file), (character) => character.charCodeAt(0));
}
