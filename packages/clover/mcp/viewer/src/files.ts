/*
 * The files `clover_export_layout` writes for a layout, as the viewer app lists them
 * (Mat, 2026-12-21: "there should be download features"): each by its name, what it is,
 * and its size, as Clover's Download part lists a work's files, with its text to read and
 * copy, and, where the host saves files, a press of its name to save it, and one to save
 * them all. A host saves a file as Claude's guide for MCP Apps has it: `ui/download-file`,
 * with the file's text given whole, named by its address's last segment
 * (`file:///index.html`), one request for all of them at once. Where a host saves none,
 * each has a press to copy its text.
 *
 * Over them, how they go online (Mat, 2026-12-31: "how can clover mcp set them up for
 * easy success here without being overly technical?"): a link that opens the work, or a few
 * annotations on it, to send now, with a press to copy it, which is all there is where only
 * a link was asked for; each step for the place the person named, in order, its name a link
 * to where it is done, or, where none was named, what to tell the assistant for an address
 * of their own; or, where no other site may show the work, that. The docs say each step in
 * full (`export.mdx`).
 *
 * What a result holds is data: a file is listed only as the engine writes one, a plain
 * name, a media type it knows, text, and no more of it than an answer holds; and a step
 * only as its words and a web address.
 */

/** A file, as the engine writes it (`docs/lib/compose/export.ts`). */
export interface ListedFile {
  path: string;
  type: string;
  about: string;
  content: string;
}

/**
 * The names the engine gives its files: a plain name, with an extension it writes, or as a
 * person has theirs already (`details.JSON`).
 */
const PATH = /^[A-Za-z0-9][\w.-]{0,63}\.(?:jsx|html|css|mjs|json)$/i;

/** And the media types it names them by. */
const TYPES = new Set([
  "text/javascript",
  "text/html",
  "text/css",
  "application/json",
]);

/**
 * The most files a result lists, and the most text they hold together. Annotations in a set
 * for each page of a book are a file each: past sixteen, none was listed, and the assistant
 * was told that the person had them all (2026-12-31).
 */
const MOST_FILES = 500;
const MOST_TEXT = 200_000;
/** Room for what a file is, with its address, which may be 300 characters by itself. */
const MOST_ABOUT = 1_000;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/**
 * The files a result holds, where it holds an export's, as the engine writes them: none,
 * where a link is all that was asked for.
 */
export const filesIn = (result: {
  structuredContent?: unknown;
}): ListedFile[] | null => {
  const answer = asRecord(result.structuredContent);
  if (answer?.ok !== true || !Array.isArray(answer.files)) return null;
  const given = answer.files;
  const online = onlineIn(result);
  if (!given.length && !(online && online.open)) return null;
  if (given.length > MOST_FILES) return null;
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

/** A thing to do, as the engine writes it (`docs/lib/compose/online.ts`). */
export interface ListedStep {
  do: string;
  at?: string;
  says: string;
}

/** How an export's files go online: its steps, for how many of them, or a link for now. */
export interface ListedOnline {
  steps?: ListedStep[];
  goes?: number;
  open?: string;
}

/** The most steps a result lists, the most each says, and the longest address of one. */
const MOST_STEPS = 8;
/** Room for the addresses of as many sets of annotations as there are files listed. */
const MOST_SAID = 6_000;
const MOST_ADDRESS = 2_100;

/** A web address, whole, or nothing: what a link here may open, and as whom, no one. */
const webAddress = (value: unknown): string | undefined => {
  if (typeof value !== "string" || value.length > MOST_ADDRESS)
    return undefined;
  try {
    const { protocol, username, password } = new URL(value);
    return /^https?:$/.test(protocol) && !username && !password
      ? value
      : undefined;
  } catch {
    return undefined;
  }
};

/**
 * How a result says its files go online, where it does, as the engine writes it; `false`
 * where it says that nothing would show there (`src/closed.ts`).
 */
export const onlineIn = (result: {
  structuredContent?: unknown;
}): ListedOnline | false | null => {
  const said = asRecord(result.structuredContent)?.online;
  if (said === false) return false;
  const online = asRecord(said);
  if (!online) return null;
  const open = webAddress(online.open);
  const given = Array.isArray(online.steps) ? online.steps : [];
  if (given.length > MOST_STEPS) return null;
  const steps = given.flatMap((each): ListedStep[] => {
    const step = asRecord(each);
    if (typeof step?.do !== "string" || typeof step.says !== "string")
      return [];
    const at = webAddress(step.at);
    return [
      {
        do: step.do.slice(0, MOST_SAID),
        ...(at && { at }),
        says: step.says.slice(0, MOST_SAID),
      },
    ];
  });
  if (!steps.length && !open) return null;
  const goes = Object.keys(asRecord(online.addresses) ?? {}).length;
  return {
    ...(steps.length && { steps, ...(goes && { goes }) }),
    ...(open && { open }),
  };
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

/** The list's heading, for one file or several, in figures, or for a link alone. */
export const filesTitle = (count: number): string =>
  count === 0 ? "A link to send" : count === 1 ? "1 file" : `${count} files`;

/** Where the host saves no file: what to do with one. */
export const COPY_THE_TEXT =
  "To keep a file, press Copy beside it, paste it into a new file, and save that under the same name.";

/**
 * Where Clover's docs take a person through it, from a conversation to a page online with
 * GitHub, and back to change it: for anyone, not only a developer (Mat, 2026-12-21, "make
 * it full circle. wholistic. someone show be able to understand fully the workflow.";
 * `content/docs/agents/export.mdx`), at the stage its first step is, "Save the files".
 */
export const ONLINE_GUIDE =
  "https://clover.iiif.library.northwestern.edu/docs/agents/export";
export const ONLINE_STEPS = `${ONLINE_GUIDE}#save-the-files`;

/** Where a person makes an account on GitHub, free. */
export const SIGN_UP = "https://github.com/signup";

/** A sentence as it is written, with its links: a word or more, and where each goes. */
export type Sentence = (string | { text: string; href: string })[];

/** The steps' heading, for one file or several. */
export const onlineTitle = (count: number): string =>
  `Put ${count === 1 ? "it" : "them"} online`;

/**
 * Whether a file is annotations, by what it holds and never by its name: an export keeps
 * the one a person's are online under, `details.json`.
 */
const ofAnnotations = ({ type, content }: ListedFile): boolean => {
  if (type !== "application/json") return false;
  try {
    return /^Annotation/.test(String(asRecord(JSON.parse(content))?.type));
  } catch {
    return false;
  }
};

/** What the link opens, now: the work, or a few annotations with no address yet, on it. */
export const openNow = (files: ListedFile[]): string =>
  files.length
    ? `Open the ${files.some(ofAnnotations) ? "annotations" : "work"} in Clover`
    : "Open in Clover";

/** What the link is for, what a press of the button beside it does, and what it then says. */
export const TO_SEND = "Send the link to anyone, with nothing to put online.";
export const COPY_LINK = "Copy link";
export const COPIED = "Copied.";
export const LINK_NOT_COPIED =
  "Not copied. Open the link, then copy that page's address.";
/** And of a file's text, whose box selects all of it, and no more, by the usual keys. */
export const FILE_NOT_COPIED =
  "Not copied. Open Contents, select all of the text there, and copy that.";

/**
 * Text copied, with something on the page that stands for it (`shown`). The browser's own
 * copy first: a host's frame may refuse the newer call (`clipboard-write`), and Clover asks
 * no host for it. It takes what a listener writes in place of what is selected, and Safari
 * copies nothing where nothing is, so the words there are for that moment. Focus stays
 * where it is.
 */
export const copyText = async (
  copied: string,
  shown: Element,
): Promise<boolean> => {
  const doc = shown.ownerDocument;
  const selection = doc.getSelection();
  const before = selection?.rangeCount ? selection.getRangeAt(0) : null;
  let wrote = false;
  const write = (event: ClipboardEvent) => {
    event.clipboardData?.setData("text/plain", copied);
    event.preventDefault();
    wrote = Boolean(event.clipboardData);
  };
  doc.addEventListener("copy", write, true);
  try {
    selection?.selectAllChildren(shown);
    wrote = Boolean(doc.execCommand?.("copy")) && wrote;
  } catch {
    wrote = false;
  } finally {
    doc.removeEventListener("copy", write, true);
    selection?.removeAllRanges();
    if (before) selection?.addRange(before);
  }
  if (wrote) return true;
  try {
    await doc.defaultView!.navigator.clipboard.writeText(copied);
    return true;
  } catch {
    return false;
  }
};

/** What of the files would go online, in a person's words: nothing of code alone. */
const whatGoes = (files: ListedFile[]) =>
  files.some(({ path }) => path === "index.html")
    ? "this page"
    : files.some(ofAnnotations)
      ? "these annotations"
      : undefined;

/** Where the whole of it is told: GitHub's steps, or all the ways there are. */
export const guide = (address: string): Sentence => [
  { text: "Clover's guide", href: address },
  " goes through each step.",
];

/** What to say of files whose work no other site may show (`online: false`). */
export const notShown = (files: ListedFile[]): Sentence | null => {
  const what = whatGoes(files);
  return what
    ? [
        `Online, ${what} would open on an error: the site the work is on lets no other page show it. Your assistant can say what to do instead.`,
      ]
    : null;
};

/**
 * What to say of files that could go online and have no place to yet: what the person
 * needs, and what they tell their assistant, which exports again with the steps for it.
 */
export const placeAsked = (files: ListedFile[]): Sentence | null => {
  const what = whatGoes(files);
  return what
    ? [
        `To put ${what} online for free, make an account on `,
        { text: "GitHub", href: SIGN_UP },
        ", then tell your assistant your username there. If you have web space where you can add files, tell it that address instead. ",
        ...guide(ONLINE_STEPS),
      ]
    : null;
};

/**
 * The list, built by the DOM's own calls, never from markup: a heading, a press to save
 * all where the host saves files, how they go online (`online`), its link with a press to
 * copy it, then each file, its name a press to save it there, and elsewhere plain text with
 * a press beside it to copy what it holds, what it is, its size, and its contents, shown on
 * a press. `save` is how the page asks the host.
 */
export const buildFiles = (
  doc: Document,
  files: ListedFile[],
  save: ((files: ListedFile[]) => void) | null,
  online: ListedOnline | false | null = null,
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
  if (!save && files.length)
    section.append(make("p", "clover-files-note", COPY_THE_TEXT));
  // The way online: each link opens through the host, as every link out does, and in a
  // window of its own where the host opens none, never in this frame.
  const linkTo = (address: string, words: string) => {
    const link = make("a", undefined, words);
    link.href = address;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  };
  const say = (sentence: Sentence) => {
    const line = make("p");
    line.append(
      ...sentence.map((each) =>
        typeof each === "string" ? each : linkTo(each.href, each.text),
      ),
    );
    return line;
  };
  /** Words as they are written, what is between backticks set as code. */
  const coded = (words: string) =>
    words
      .split("`")
      .map((each, index) => (index % 2 ? make("code", undefined, each) : each));
  /** Where each press that copies says so: of the last one pressed, and no other. */
  const saying: HTMLElement[] = [];
  /** A press that copies, and where it says so: there before it was pressed (WCAG 4.1.3). */
  const copying = (
    button: HTMLButtonElement,
    text: string,
    shown: Element,
    refused: string,
  ) => {
    button.type = "button";
    const said = make("span", "clover-files-said");
    said.setAttribute("role", "status");
    saying.push(said);
    button.addEventListener("click", async () => {
      for (const each of saying) each.textContent = "";
      said.textContent = (await copyText(text, shown)) ? COPIED : refused;
    });
    return [button, said];
  };
  const way = make("div", "clover-files-online");
  if (online && online.open) {
    const { open } = online;
    const line = make("p", "clover-files-open");
    const link = linkTo(open, openNow(files));
    const copy = make("button", "clover-files-save", COPY_LINK);
    line.append(link, ...copying(copy, open, link, LINK_NOT_COPIED));
    way.append(line, make("p", undefined, TO_SEND));
  }
  if (online && online.steps) {
    const steps = make("ol");
    steps.append(
      ...online.steps.map((each) => {
        const step = make("li");
        const name = make("strong");
        name.append(each.at ? linkTo(each.at, each.do) : each.do);
        step.append(name, ". ", ...coded(each.says));
        return step;
      }),
    );
    const onGitHub = online.steps.some(({ at }) =>
      at?.startsWith("https://github.com/"),
    );
    way.append(
      make("h3", undefined, onlineTitle(online.goes ?? files.length)),
      steps,
      say(guide(onGitHub ? ONLINE_STEPS : ONLINE_GUIDE)),
    );
  } else {
    const said = online === false ? notShown(files) : placeAsked(files);
    if (said) way.append(say(said));
  }
  if (way.childElementCount) section.append(way);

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
    if (!save) {
      const copy = make("button", "clover-files-save clover-file-copy", "Copy");
      copy.setAttribute("aria-label", `Copy ${file.path}`);
      line.append(
        ...copying(
          copy,
          file.content,
          line.firstElementChild!,
          FILE_NOT_COPIED,
        ),
      );
    }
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
    // And the keys that select all take its text, not the list's: by them alone it was
    // not to be had, and whoever pressed them in it copied the whole list. On a keyboard
    // whose letters are not Latin, by where the key is: "ф" is where "a" would be.
    text.addEventListener("keydown", (event) => {
      if (event.altKey || event.shiftKey) return;
      if (!event.metaKey && !event.ctrlKey) return;
      const key = event.key.toLowerCase();
      if (key !== "a" && (event.code !== "KeyA" || /^[a-z]$/.test(key))) return;
      event.preventDefault();
      doc.getSelection()?.selectAllChildren(text);
    });
    details.append(summary, text);
    item.append(details);
    list.append(item);
  }
  if (files.length) section.append(list);
  return section;
};
