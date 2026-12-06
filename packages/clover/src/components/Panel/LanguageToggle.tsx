import React, { Suspense, lazy, useEffect } from "react";

import { cloverI18n } from "../../i18n/config";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { useClover } from "../../react/context";
import { useReadingLanguages } from "../../react/readingLanguages";

/*
 * The row, loaded only where there is a choice: most resources come in one language,
 * and most visitors' is the site's. About's fits beside the section's label
 * (`besideHeading`), which loads with it.
 */
const LanguageChoice = lazy(() =>
  import("../../ui/LanguageChoice").then(
    ({ LanguageChoice: Choice, besideHeading }) => ({
      default: (props: React.ComponentProps<typeof Choice>) => (
        <Choice {...props} fit={besideHeading} />
      ),
    }),
  ),
);

const chooseInterface = (tag: string) =>
  void cloverI18n.chooseInterfaceLanguage(tag);

/**
 * Clover's interface languages to offer, and the one in use: the visitor's, where Clover
 * has strings for it, and the languages the site configured (`initCloverI18n`'s
 * `languages`, and the page's `<html lang>`). Null where they agree.
 */
export function useInterfaceLanguages() {
  // Read again as the interface language or its strings change.
  useCloverTranslation();
  const { languages, chosen } = cloverI18n.interfaceLanguages();
  return languages.length > 1 ? { languages, chosen } : null;
}

/**
 * About's one language choice (Mat, 2026-11-05: "we should [not] be seeing multiple `en`
 * values"): the languages the resource comes in, then the interface languages it does
 * not already name (`zh-CN` names `zh-Hans`, `en-GB` names `en`), each once. A language
 * the resource has sets the Root's reading (`chooseLanguage`), which moves Clover's
 * interface language with it where Clover has strings for it; one only the site offers
 * sets the interface language alone. The one shown chosen is the one a press would leave
 * as it is: the interface language in use where the resource has none of it, chosen, or
 * by default where Clover has strings for the language read (Mat, 2026-12-03: "Yes, mark
 * FR"; a French visitor to an English and Japanese resource saw EN marked over a French
 * interface, and EN did nothing); else the Root's reading (a German visitor reading
 * German keeps DE, as Clover has no German strings). Null under two languages.
 * `values` and `interfaceLanguages` leave either set out (the Panel's `languages` and
 * `interfaceLanguages`).
 */
export function useLanguageToggle({
  values = true,
  interfaceLanguages = true,
}: { values?: boolean; interfaceLanguages?: boolean } = {}) {
  const reading = useReadingLanguages();
  const spoken = useInterfaceLanguages();
  const own = values ? (reading?.languages ?? []) : [];
  const names = (tag: string) =>
    own.some((each) => each === tag || cloverI18n.stringsFor(each) === tag);
  const languages = [
    ...own,
    ...(interfaceLanguages ? (spoken?.languages ?? []) : []).filter(
      (tag) => !names(tag),
    ),
  ];
  if (languages.length < 2) return null;
  // The interface language in use, marked where the resource has none of it: one chosen,
  // or the default where a press on the language read would move the interface. Where
  // Clover has no strings for the language read, a press on it changes nothing either,
  // and the language read keeps the mark.
  const read = values && reading?.chosen;
  const inUse =
    !read || cloverI18n.chosenLanguage || cloverI18n.stringsFor(read)
      ? spoken?.chosen
      : undefined;
  const chosen =
    inUse && languages.includes(inUse) && !names(inUse)
      ? inUse
      : read || spoken?.chosen || languages[0];
  const onChange = (tag: string) =>
    own.includes(tag) && reading ? reading.onChange(tag) : chooseInterface(tag);
  return { languages, chosen, onChange };
}

/**
 * About's language toggle, Clover's one choice of languages (`ui/LanguageChoice`): a
 * A and 文, then the codes of the languages to read in ("EN", "FR", "FI"), or, past
 * five, the glyph and the code in use, which opens them. Nothing under two languages. Drawn,
 * it tells the Root so (`drawsToggle`), and an annotation set or a Transcript follows it
 * rather than offering its own. Its classes are `clover-about-languages` and the rest.
 */
export function LanguageToggle({
  values,
  interfaceLanguages,
  menu,
  name = "About",
}: {
  values?: boolean;
  interfaceLanguages?: boolean;
  /** Folded into the glyph and the code in use however few there are. */
  menu?: boolean;
  /** The part that draws it, for the message outside a Root. */
  name?: string;
}) {
  const choice = useLanguageToggle({ values, interfaceLanguages });
  const { drawsToggle } = useClover(name);
  const drawn = !!choice;
  useEffect(() => (drawn ? drawsToggle?.() : undefined), [drawn, drawsToggle]);
  if (!choice) return null;
  return (
    <Suspense fallback={null}>
      <LanguageChoice
        {...choice}
        nameKey="readingLanguage"
        part="clover-about"
        menu={menu}
      />
    </Suspense>
  );
}
