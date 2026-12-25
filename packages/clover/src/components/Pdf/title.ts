import type { Json } from "../../core/json";
import {
  type LanguageMapLike,
  type LocalizedValue,
  localize,
} from "../../core/value";

const decoded = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** A file's own name, as its address ends: "Annual report.pdf". */
export function fileName(address: unknown): string {
  try {
    const { pathname } = new URL(String(address));
    return decoded(pathname.split("/").filter(Boolean).pop() ?? "");
  } catch {
    return "";
  }
}

/**
 * What a painted PDF is called: the label the page gives its view, else the first with a
 * letter or a digit in it among the PDF's own, its Canvas's and its Manifest's, else the
 * file's name. Never the PDF's label where that only repeats the end of its address, as a
 * Manifest made by a program often has it: the Canvas's or the Manifest's says more.
 */
export function pdfTitle({
  label,
  body,
  canvas,
  partOf,
  language,
}: {
  /** The page's own, for its view. */
  label?: unknown;
  body: Json | undefined;
  canvas: Json | undefined;
  /** The Manifest's. */
  partOf?: unknown;
  language?: string;
}): LocalizedValue | undefined {
  const read = (value: unknown) => localize(value as LanguageMapLike, language);
  const file = fileName(body?.id);
  const own = read(body?.label);
  const named = [
    ...(decoded(own.text.trim()) === file ? [] : [own]),
    read(canvas?.label),
    read(partOf),
    { text: file },
  ].find(({ text }) => /[\p{L}\p{N}]/u.test(text));
  const given = read(label);
  return given.text.trim() ? given : named;
}
