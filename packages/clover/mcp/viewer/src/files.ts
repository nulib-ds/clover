/*
 * The files `clover_export_layout` writes for a layout, as the viewer app lists them
 * (Mat, 2026-12-21: "there should be download features"): each by its name, what it is,
 * and its size, as Clover's Download part lists a work's files, with its text to read and
 * copy, and, where the host saves files, a press of its name to save it, and one to save
 * them all. A host saves a file as Claude's guide for MCP Apps has it: `ui/download-file`,
 * with the file's text given whole, named by its address's last segment
 * (`file:///index.html`), one request for all of them at once. A host that saves none
 * leaves the text to copy.
 *
 * What a result holds is data: a file is listed only as the engine writes one, a plain
 * name, a media type it knows, text, and no more of it than an answer holds.
 */

/** A file, as the engine writes it (`docs/lib/compose/export.ts`). */
export interface ListedFile {
  path: string;
  type: string;
  about: string;
  content: string;
}

/** The names the engine gives its files: a plain name, with an extension it writes. */
const PATH = /^[A-Za-z0-9][\w.-]{0,63}\.(?:jsx|html|css|mjs|json)$/;

/** And the media types it names them by. */
const TYPES = new Set([
  "text/javascript",
  "text/html",
  "text/css",
  "application/json",
]);

/** The most files a result lists, and the most text they hold together. */
const MOST_FILES = 16;
const MOST_TEXT = 200_000;
const MOST_ABOUT = 400;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** The files a result holds, where it holds an export's, as the engine writes them. */
export const filesIn = (result: {
  structuredContent?: unknown;
}): ListedFile[] | null => {
  const answer = asRecord(result.structuredContent);
  if (answer?.ok !== true || !Array.isArray(answer.files)) return null;
  const given = answer.files;
  if (!given.length || given.length > MOST_FILES) return null;
  const files: ListedFile[] = [];
  let text = 0;
  for (const each of given) {
    const file = asRecord(each);
    const { path, type, about, content } = file ?? {};
    if (
      typeof path !== "string" ||
      !PATH.test(path) ||
      typeof type !== "string" ||
      !TYPES.has(type) ||
      typeof content !== "string" ||
      (about !== undefined && typeof about !== "string")
    )
      return null;
    text += content.length;
    if (text > MOST_TEXT) return null;
    files.push({
      path,
      type,
      about: typeof about === "string" ? about.slice(0, MOST_ABOUT) : "",
      content,
    });
  }
  return files;
};

/**
 * A file's size as the docs give one (`docs/lib/sizes.ts`): kilobytes of its text in
 * UTF-8, a whole number, or under 1 kB its tenth ("0.6 kB").
 */
export const sizeOf = (text: string): string => {
  const kilobytes = new TextEncoder().encode(text).length / 1000;
  return kilobytes < 1
    ? `${Math.max(0.1, Math.round(kilobytes * 10) / 10)} kB`
    : `${Math.round(kilobytes)} kB`;
};

/** Files as a host saves them: each one's text given whole, named by its address. */
export const savedAs = (files: ListedFile[]) => ({
  contents: files.map((file) => ({
    type: "resource" as const,
    resource: {
      uri: `file:///${file.path}`,
      mimeType: file.type,
      text: file.content,
    },
  })),
});

/** The list's heading, for one file or several, in figures. */
export const filesTitle = (count: number): string =>
  count === 1 ? "1 file" : `${count} files`;

/** Where the host saves no file: what to do with one. */
export const COPY_THE_TEXT = "To keep a file, copy its contents.";

/**
 * Where Clover's docs give the steps that put an exported page online with GitHub, and
 * bring it back later to change it: for anyone, not only a developer (Mat, 2026-12-21,
 * "make it full circle. wholistic. someone show be able to understand fully the
 * workflow."; `content/docs/agents/build.mdx`, "Put the page online with GitHub").
 */
export const ONLINE_STEPS =
  "https://clover.iiif.library.northwestern.edu/docs/agents/build#put-the-page-online-with-github";

/**
 * What to do with the page an export wrote, where it wrote one (`index.html`): the files
 * to download, its layout's own too, which brings it back, then the steps, the link's
 * words between the sentence's two halves. The docs' list says the same (`Files.tsx`).
 */
export const onlineOf = (
  paths: string[],
): { before: string; link: string; after: string } | null => {
  if (!paths.includes("index.html")) return null;
  const keep = paths.includes("clover-layout.json")
    ? "index.html and clover-layout.json"
    : "index.html";
  return {
    before: `To put this page online, download ${keep}, then follow `,
    link: "Clover's steps for GitHub",
    after: ".",
  };
};

/**
 * The list, built by the DOM's own calls, never from markup: a heading, a press to save
 * all where the host saves files, then each file, its name a press to save it there and
 * plain text elsewhere, what it is, its size, and its contents, shown on a press. `save`
 * is how the page asks the host.
 */
export const buildFiles = (
  doc: Document,
  files: ListedFile[],
  save: ((files: ListedFile[]) => void) | null,
): HTMLElement => {
  const make = <K extends keyof HTMLElementTagNameMap>(
    name: K,
    className?: string,
    text?: string,
  ) => {
    const element = doc.createElement(name);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const section = make("section", "clover-files");
  section.setAttribute("aria-labelledby", "clover-files-title");
  const head = make("div", "clover-files-head");
  const title = make("h2", "clover-files-title", filesTitle(files.length));
  title.id = "clover-files-title";
  head.append(title);
  if (save && files.length > 1) {
    const all = make("button", "clover-files-save", "Download all");
    all.type = "button";
    all.addEventListener("click", () => save(files));
    head.append(all);
  }
  section.append(head);
  if (!save) section.append(make("p", "clover-files-note", COPY_THE_TEXT));
  // The page's way online, and back: its link opens through the host, as every link out
  // does, and in a window of its own where the host opens none, never in this frame.
  const online = onlineOf(files.map(({ path }) => path));
  if (online) {
    const steps = make("p", "clover-files-online", online.before);
    const link = make("a", undefined, online.link);
    link.href = ONLINE_STEPS;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    steps.append(link, online.after);
    section.append(steps);
  }

  const list = make("ul", "clover-files-list");
  for (const file of files) {
    const item = make("li", "clover-file");
    const line = make("p", "clover-file-line");
    if (save) {
      const name = make("button", "clover-file-name clover-files-save");
      name.type = "button";
      // Its name as it shows, after the word for what a press does (WCAG 2.5.3).
      name.setAttribute("aria-label", `Download ${file.path}`);
      name.append(make("code", undefined, file.path));
      name.addEventListener("click", () => save([file]));
      line.append(name);
    } else line.append(make("code", "clover-file-name", file.path));
    // A comma read between its name and its size, which only the layout sets apart.
    line.append(
      make("span", "clover-files-hidden", ", "),
      make("span", "clover-file-size", sizeOf(file.content)),
    );
    item.append(line);
    if (file.about) item.append(make("p", "clover-file-about", file.about));
    const details = make("details", "clover-file-contents");
    const contents = `Contents of ${file.path}`;
    const summary = make("summary", undefined, "Contents");
    summary.setAttribute("aria-label", contents);
    // Its text in a box that scrolls, which the keyboard reaches and names (WCAG 2.1.1).
    const text = make("pre", undefined, file.content);
    text.tabIndex = 0;
    text.setAttribute("role", "region");
    text.setAttribute("aria-label", contents);
    details.append(summary, text);
    item.append(details);
    list.append(item);
  }
  section.append(list);
  return section;
};
