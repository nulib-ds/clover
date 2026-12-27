import { useEffect, useState } from "react";

import { type PdfColumn, pdfColumn } from "./column";
import { type OpenPdf, openPdf } from "./engine";
import { languageOf } from "./text/tags";
import { type CloverRequest, requestKey } from "../../core/request";

interface PdfState {
  /** The PDF, open, and the pages it shows, once its first can be painted. */
  doc?: OpenPdf;
  column?: PdfColumn;
  /** It can't be read. */
  failed?: boolean;
  /** Its pages' own labels ("iii"), where it has them. */
  labels?: string[] | null;
  /** The language it is in, where it says so. */
  language?: string;
}

/**
 * Opens a PDF once it is `wanted`, and closes it as another takes its place: one a
 * placeholder covers again stays open. What it says of itself is asked beside its first
 * page, which never waits for it.
 */
export function useDocument(
  url: string | undefined,
  request: CloverRequest | undefined,
  wanted: boolean,
): PdfState {
  const [state, setState] = useState<PdfState & { of?: string }>({});
  const pdf = url && `${url} ${requestKey(request)}`;
  const key = wanted || state.of === pdf ? pdf : undefined;

  useEffect(() => {
    if (!key) return;
    const gone = new AbortController();
    const { signal } = gone;
    const is = (now: PdfState) => {
      if (!signal.aborted) setState((last) => ({ ...last, ...now }));
    };
    const open = async () => {
      let column: PdfColumn | undefined = undefined;
      const doc = await openPdf({
        url: url!,
        request,
        signal,
        // As its pages are painted, which the column does.
        onUnread: (picture) => column!.unread(picture),
        // It opens still, once its file comes.
        onLost: () => (column ? column.lost() : is({ failed: true })),
      });
      const { pdf } = doc;
      column = pdfColumn(doc, await pdf.getPage(1));
      is({ doc, column, failed: undefined });
      pdf.getPageLabels().then((labels) => is({ labels }), ignored);
      pdf.getMetadata().then(({ info }: { info: { Language?: unknown } }) => {
        is({ language: languageOf({ lang: info.Language }) });
      }, ignored);
    };
    setState({ of: key });
    open().catch(() => is({ failed: true }));
    return () => {
      gone.abort();
      // Closed, it is opened again only once it is wanted.
      setState({});
    };
    // `key` stands for the address and the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Nothing of the last one, from the first render that asks for another.
  return key && state.of === key ? state : {};
}

const ignored = () => {};
