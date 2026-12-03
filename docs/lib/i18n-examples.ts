/*
 * The i18n page's live examples (`content/docs/i18n.mdx`, `LanguageExample`; Mat,
 * 2026-12-02: "show example for this", of each call the page gives): one call to
 * `initCloverI18n` each, on a page of its own in a frame (`app/examples/i18n/[page]`).
 * Clover's translator is one for a page, so a call on the docs' own page would change
 * every example on it, the languages demo's too; a frame's page has its own. Each call
 * is the elements', written as the page's code under the frame gives it for web
 * components, line for line (`i18n-examples.test.ts`), so what a frame runs is what its
 * code says.
 */

/**
 * What every example opens (Mat, 2026-12-02: "use a manifest from mt fuji collect (great
 * wave)"): Hokusai's The Great Wave off Kanagawa, a Manifest of the Thirty-six Views of
 * Mount Fuji Collection as Northwestern's Understory publishes it, the playground's
 * Prints. It is labeled in English and Japanese, so About's toggle offers the resource's
 * languages beside the interface's. Its server sends CORS headers.
 */
export const GREAT_WAVE =
  "https://iiif-understory.dc.library.northwestern.edu/published/presentation/manifest/12e964fd-532c-4c17-8f09-da8ec9d3bbe1/manifest.json";

/**
 * The German strings the page gives for a language Clover does not include (Mat,
 * 2026-12-02: "expand de values"): some of what the Default template shows over The Great
 * Wave, the rest left out (Reset zoom, Part of), so those show the fallback to English.
 */
export const GERMAN: Record<string, string> = {
  imageZoomIn: "Vergrößern",
  imageZoomOut: "Verkleinern",
  imageRotateRight: "Nach rechts drehen",
  imageRotateLeft: "Nach links drehen",
  imageFullScreen: "Vollbild",
  informationPanelTabsAbout: "Informationen",
  aboutDate: "Datum",
  aboutRights: "Rechte",
};

export interface LanguageExample {
  /** The frame's page's title. */
  title: string;
  /** What the frame's name says it shows, after "Example: ". */
  name: string;
  /** The call its page makes, as the page's code for web components writes it. */
  call: string;
  /** Whether the call adds the Viewer itself, so the frame's page holds none to start. */
  adds?: boolean;
}

/** Each example, by its page's file (`languages.html`). */
export const LANGUAGE_EXAMPLES: Record<string, LanguageExample> = {
  languages: {
    title: "The Viewer on a site that offers French, English and Japanese",
    name: "the Viewer on a site that offers French, English and Japanese",
    call: `initCloverI18n({ languages: ["fr", "en", "ja"] });`,
  },
  choose: {
    title: "The Viewer in French",
    name: "the Viewer in French, whatever the browser's language",
    call: `initCloverI18n().then((i18n) => i18n.chooseInterfaceLanguage("fr"));`,
  },
  ready: {
    title: "The Viewer, added once its interface language has loaded",
    name: "the Viewer, added once its interface language has loaded",
    call: [
      'const i18n = await initCloverI18n({ languages: ["fr"] });',
      "await i18n.ready();",
      "",
      'const viewer = document.createElement("clover-viewer");',
      "viewer.setAttribute(",
      '  "iiif-content",',
      `  "${GREAT_WAVE}",`,
      ");",
      "document.body.append(viewer);",
    ].join("\n"),
    adds: true,
  },
  strings: {
    title: "The Viewer with German strings",
    name: "the Viewer on a site that gives its own German strings",
    call: [
      "initCloverI18n({",
      '  languages: ["de"],',
      "  resources: {",
      "    de: {",
      "      clover: {",
      ...Object.entries(GERMAN).map(
        ([key, value]) => `        ${key}: ${JSON.stringify(value)},`,
      ),
      "      },",
      "    },",
      "  },",
      "});",
    ].join("\n"),
  },
};
