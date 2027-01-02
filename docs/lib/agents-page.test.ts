import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { relative, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  EXAMPLES,
  type ExampleKey,
  FIRST,
  PREVIEW_TOOL,
} from "docs/components/Agents/focuses";
import { WAYS } from "docs/components/Agents/ways";
import { exportedFor } from "docs/components/Agents/served";
import { PAGES as MOVED } from "docs/components/Clover4/MovedSections";
import {
  CALLS,
  EXPORT_CALLS,
  COPIED_ADDRESSES,
  FOOTAGE,
  PHOTOGRAPHS,
  PUBLISHED,
  SERIES,
  SERIES_ADDRESSES,
  TURNER,
} from "./agents-calls";
import { ONLINE_STEPS } from "../../packages/clover/mcp/viewer/src/files";
import { fileOf } from "./agents-read";
import { placeOf, stepsFor } from "./compose/online";
import { runTool } from "./compose/run";
import { MCP_ADDRESS } from "./mcp-server";
import { agentTools } from "./webmcp/tools";

// What keeps the pages' server modules from a browser, which a test is not.
vi.mock("server-only", () => ({}));

/** What goes online of the page about the three boats, the example of both pages. */
const GOING = ["index.html", "annotations.json", "clover-layout.json"];

const read = (file: string) =>
  readFileSync(resolve(__dirname, "../../content/docs/agents", file), "utf8");

/* AI + MCP, one long scroll of stories (`Story.tsx`), and the pages under it. */
const landing = read("index.mdx");
const connect = read("connect.mdx");
const exporting = read("export.mdx");
const build = read("build.mdx");
const pages = {
  landing,
  connect,
  export: exporting,
  build,
  privacy: read("privacy.mdx"),
};

/** A heading's address, as the site makes one from its words. */
const slug = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, "")
    .trim()
    .replace(/ +/g, "-");
const slugsOf = (page: string) =>
  [...page.matchAll(/^#{2,4} (.+)$/gm)].map(([, words]) => slug(words));

/** One of AI + MCP's stories, by its address, from its opening to its close. */
const story = (id: string) => {
  const start = landing.indexOf(`<Story id="${id}"`);
  expect(start, `AI + MCP has no story "${id}"`).toBeGreaterThan(-1);
  return landing.slice(start, landing.indexOf("</Story>", start));
};

/** A part of a page under AI + MCP, from its heading to the next of its level or higher. */
const part = (page: string, heading: string) => {
  const start = page.indexOf(`\n${heading}\n`);
  expect(start, `no "${heading}"`).toBeGreaterThan(-1);
  const level = heading.indexOf(" ");
  const next = page
    .slice(start + heading.length + 2)
    .search(new RegExp(`\\n#{2,${level}} `));
  return page.slice(
    start,
    next < 0 ? undefined : start + heading.length + 2 + next,
  );
};

/** Each example's turns: a story's, then the follow-ups asked of what it shows. */
const turnsOf = (example: (typeof EXAMPLES)[number]) =>
  Object.values(example.focuses).flatMap((conversation) => [
    conversation,
    ...(conversation.then ?? []),
  ]);

/**
 * The tools a conversation calls, by the titles it gives them: each a title alone, or a
 * title with what the tool is given (`given`), which is no title.
 */
const calledIn = (text: string) =>
  [...text.matchAll(/calls=\{\[([^\]]*)\]\}/g)].flatMap(([, list]) =>
    [...list.matchAll(/(given:\s*)?"([^"]+)"/g)]
      .filter(([, given]) => !given)
      .map(([, , title]) => title),
  );

/*
 * AI + MCP names the tools by their titles, the names a person reads (Mat, 2026-12-18:
 * "name the tools but make it human named like the original plan."), each where a story
 * shows it at work, as the call that answers: the preview in Present, Answer and Compose,
 * and the suggestion and the export in Export (Mat, 2026-12-21: "name this export instead
 * of build"). The code a coding agent writes is at work where its card shows a coding
 * agent writing a page, the scene of the card for building a site, as Export took Build's
 * place. It gives their names once, on Connect, for settings that list a server's tools.
 * A tool renamed or added fails here until the pages say so.
 */
describe("the tools, as AI + MCP names them", () => {
  const tools = agentTools();

  it("shows each at work in a story, as the call that answers", () => {
    const called = [
      PREVIEW_TOOL,
      ...calledIn(story("export")),
      // Where a card's scene shows a place a tool is at work, never the docs' page,
      // which shows every tool a page offers.
      ...WAYS.filter(({ scene }) => scene.place !== "docs").flatMap(
        ({ scene }) => scene.tools,
      ),
    ];
    for (const { title } of tools)
      expect(called, `no story calls ${title}`).toContain(title);
  });

  it("calls a tool in a conversation by its title", () => {
    const titles = tools.map(({ title }) => title);
    const calls = calledIn(landing);
    expect(calls.length).toBeGreaterThan(0);
    for (const title of calls) expect(titles).toContain(title);
  });

  it("names each on Build, where a page of the docs offers all four", () => {
    const more = part(build, "## In your browser");
    for (const { title } of tools)
      expect(more, `Build's In your browser has no ${title}`).toContain(
        `**${title}**`,
      );
  });

  it("gives each one's name once, on Connect", () => {
    const named = part(connect, "## Its tools");
    for (const { name, title } of tools) {
      expect(named, `Its tools has no ${name}`).toContain(`\`${name}\``);
      expect(named, `Its tools has no ${title}`).toContain(title);
      for (const [key, page] of Object.entries(pages))
        expect(
          page.split(name).length - 1,
          `${name}, ${key === "connect" ? "more than once" : `on ${key}`}`,
        ).toBe(key === "connect" ? 1 : 0);
    }
  });

  it("shows the preview's title as each example's call", () => {
    expect(
      tools.find(({ name }) => name === "clover_preview_layout")?.title,
    ).toBe(PREVIEW_TOOL);
  });
});

/**
 * Exporting is one whole workflow, for anyone, not only a developer (Mat, 2026-12-21:
 * "what ever we do, it must be fairly simple. someone who isn't a developer should be
 * able to do this.", then "make it full circle. wholistic. someone show be able to
 * understand fully the workflow."), and each degree of it a choice of its own (Mat,
 * 2026-12-31: "I also want degrees of export/deploy."): a link to send, a page online,
 * annotations at an address of their own, and a site a person has already. A page online
 * is four numbered stages, from a conversation to the web and back to the conversation
 * with the layout's file, with no code to write, no command and no token, and its steps
 * on GitHub's website few.
 */
describe("exporting, as Export tells it", () => {
  const ONLINE = "## Put a page online";
  const GITHUB = "### Put the page online with GitHub";
  /** A conversation's first step, and the stage of the page's own that takes it. */
  const SAVED = "Save the files";

  it("offers each degree of it first, a card for each, to a part of the page", () => {
    const cards = part(exporting, "## Choose how far to go");
    const hrefs = [...cards.matchAll(/href="#([^"]+)"/g)].map(([, to]) => to);
    expect(hrefs).toEqual([
      "send-a-link-now",
      "put-a-page-online",
      "share-your-annotations",
      "use-a-site-you-already-have",
    ]);
    for (const href of hrefs) expect(slugsOf(exporting)).toContain(href);
    // Each says what comes of it, as an address.
    expect(cards.match(/ gives="[^"]+"/g)?.length).toBe(hrefs.length);
  });

  it("puts a page online as one workflow that comes full circle", () => {
    const exported = part(exporting, ONLINE);
    const stages = [...exported.matchAll(/^### (.+)$/gm)].map(
      ([, name]) => name,
    );
    expect(stages).toEqual([
      "Make your layout in a conversation",
      SAVED,
      "Put the page online with GitHub",
      "Change the page later",
    ]);
    expect(exported, "its stages are not numbered").toContain(
      '<div className="docs-steps">',
    );
    // The page and the layout's own file go online together, and the file brings it back.
    for (const file of GOING)
      for (const stage of [GITHUB, "### Change the page later"])
        expect(
          part(exporting, stage),
          `${file} is not in "${stage}"`,
        ).toContain(`\`${file}\``);
  });

  it("asks for no code, no command and no token, anywhere on the page", () => {
    expect(exporting.replace(/^---[\s\S]*?---/, "")).not.toMatch(
      /```|\btoken\b|terminal|\bcommand\b|\bgit\b|npm|npx/i,
    );
  });

  /*
   * The steps the page gives are the ones a conversation does, by the same names and in
   * the same order (`stepsFor`), so a person following either knows where they are: the
   * first, saving the files, is the stage before GitHub's.
   */
  it("gives the steps that a conversation gives, by name", () => {
    const { site } = EXPORT_CALLS.boats;
    const placed = placeOf(site);
    if (!placed.ok) throw new Error(placed.says);
    const { folder } = placed.place;
    const steps = stepsFor(placed.place, {
      files: GOING,
      page: true,
      share: {
        what: "annotations",
        addresses: [`${folder}annotations.json`],
      },
    });
    const online = part(exporting, GITHUB);
    const named = [...online.matchAll(/^\d+\. \*\*([^*]+)\.\*\*/gm)].map(
      ([, name]) => name,
    );
    expect([SAVED, ...named]).toEqual(steps.map((step) => step.do));
    expect(named.length, "more than five steps").toBeLessThanOrEqual(5);
    // And each button they name, the page names too, as GitHub's site has it.
    for (const pressed of [
      "Keep my email addresses private",
      "Add README",
      "Create repository",
      "choose your files",
      "Commit changes",
    ]) {
      expect(steps.map(({ says }) => says).join(" ")).toContain(pressed);
      expect(online.replace(/\s+/g, " ")).toContain(`**${pressed}**`);
    }
    // Its addresses are the export's own.
    expect(online).toContain(folder);
    const shared = part(exporting, "## Share your annotations");
    expect(shared).toContain(`\`${folder}\``);
    expect(shared).toContain(`\`${folder}annotations.json\``);
  });

  /*
   * Each stage that happens in a conversation gives the words to say in it, to copy
   * (`Say.tsx`; Mat, 2026-12-21: "make sure things are clear to researchers and workflows
   * make sense"), the last with the layout's own file attached; and so does each other
   * degree.
   */
  it("says what to ask, at each stage and for each degree", () => {
    for (const heading of [
      "## Send a link now",
      "### Make your layout in a conversation",
      `### ${SAVED}`,
      "### Change the page later",
      "## Share your annotations",
      "## Use a site you already have",
    ])
      expect(part(exporting, heading), heading).toMatch(
        /<Say text="[A-Z][^"]+" \/>/,
      );
    const asked = (heading: string) =>
      /<Say text="([^"]+)" \/>/.exec(part(exporting, heading))?.[1] ?? "";
    // A username and a name for the page, which is all Clover needs, and no file's name.
    const saved = asked(`### ${SAVED}`);
    const [name, folder] = EXPORT_CALLS.boats.site.split("/");
    expect(saved).toContain(name);
    expect(saved).toContain(folder);
    expect(saved).not.toMatch(/\.(html|json)\b/);
  });

  /** An address in what is said to an assistant is one Clover takes as a site. */
  it("names a folder Clover can write for, where it uses a site there is", () => {
    const own = part(exporting, "## Use a site you already have");
    const [address] =
      /https:\/\/[^\s"]+[^\s".,]/.exec(
        /<Say text="([^"]+)" \/>/.exec(own)?.[1] ?? "",
      ) ?? [];
    expect(placeOf(address)).toMatchObject({
      ok: true,
      place: { folder: address },
    });
  });

  /*
   * What a developer is told of an export's files is every file it writes, by its name,
   * on Build: a layout with styles of its own, annotations made for it and a Manifest
   * given as JSON has one of each.
   */
  it("names every file an export writes on Build, for a developer", async () => {
    const exported = (await runTool("clover_export_layout", {
      title: "A page",
      resource: { id: "https://example.org/1", type: "Manifest", items: [] },
      root: {
        annotations: {
          id: "https://example.org/1/notes",
          type: "AnnotationPage",
          items: [
            {
              id: "https://example.org/1/notes/1",
              type: "Annotation",
              motivation: "commenting",
              body: { type: "TextualBody", value: "A name on the flyleaf." },
              target: "https://example.org/1/canvas#xywh=1,2,3,4",
            },
          ],
        },
      },
      parts: [
        { part: "Label", props: { style: { padding: "1rem" } } },
        { part: "Body" },
      ],
    })) as { files: { path: string }[] };
    const files = exported.files.map(({ path }) => path);
    expect(files.length).toBe(8);
    const code = part(build, "## A layout as code");
    for (const file of files)
      expect(code, `Build never names ${file}`).toContain(`\`${file}\``);
  });

  /**
   * Clover's list of an export's files, in a conversation, links the steps that put them
   * online (`ONLINE_STEPS`): an address on this site, so a heading renamed on Export would
   * leave the link going nowhere in every conversation. Releases before it had a page of
   * its own link Build's, which sends them on (`MovedSections.tsx`).
   */
  it("links the steps online from Clover's list of files, to a heading Export has", () => {
    const steps = new URL(ONLINE_STEPS);
    expect(steps.origin).toBe(new URL(MCP_ADDRESS).origin);
    expect(steps.pathname).toBe("/docs/agents/export");
    expect(slugsOf(exporting)).toContain(steps.hash.slice(1));
  });

  it("sends a link to a part that was on Build on to where it is now", () => {
    expect(build).toContain('<MovedSections page="build" />');
    const { moved, renamed } = MOVED.build;
    for (const old of [
      "export-a-layout",
      "make-your-layout-in-a-conversation",
      "download-its-files",
      "put-the-page-online-with-github",
      "change-the-page-later",
      "the-same-layout-as-code",
    ]) {
      const page = moved[old] === "/docs/agents/export" ? exporting : build;
      expect(moved[old], old).toMatch(/^\/docs\/agents\/(export|build)$/);
      expect(slugsOf(page), old).toContain(renamed[old] ?? old);
      // Nothing of its own is there to be sent away from.
      expect(slugsOf(build), old).not.toContain(old);
    }
  });
});

/*
 * Connect takes a researcher from an address to a Manifest open in a conversation (Mat,
 * 2026-12-21: "make sure things are clear to researchers and workflows make sense"):
 * Claude and ChatGPT each in a few numbered steps with no command, then what to paste,
 * where a Manifest's address is found, and what the assistant is not told. The commands
 * come after, for coding agents and for a server of one's own.
 */
describe("connecting, as Connect tells it", () => {
  it("adds Clover to Claude and to ChatGPT in a few steps, with no command", () => {
    for (const host of ["## Claude", "## ChatGPT"]) {
      const steps = part(connect, host);
      const count = steps.match(/^\d+\. /gm)?.length ?? 0;
      expect(count, `${host} has no steps`).toBeGreaterThan(2);
      expect(count, `${host} has more than five steps`).toBeLessThanOrEqual(5);
      expect(steps, host).toContain("(#open-your-first-manifest)");
      expect(steps, host).not.toMatch(/```|npx|terminal/);
    }
  });

  it("opens a first Manifest before any command", () => {
    const first = part(connect, "## Open your first Manifest");
    expect(first).toMatch(/<Say text="[^"]+https:\/\/[^"]+" \/>/);
    expect(first).toContain("https://iiif.io/guides/finding_resources/");
    // An assistant is given a Manifest's words, never its pictures (`describeWork`).
    expect(first.replace(/\s+/g, " ")).toContain(
      "never what its pictures show",
    );
    expect(connect.indexOf("## Open your first Manifest")).toBeLessThan(
      connect.indexOf("```bash"),
    );
  });

  /*
   * A server a person runs reads the public web alone until it is told where else, so the
   * command for a Manifest on their own computer says so (`--allow-origin`): without it,
   * the server refuses the address Connect sends them there for.
   */
  it("says how a server of one's own reads a Manifest that isn't on the web", () => {
    expect(part(connect, "### A Manifest that isn't on the web")).toMatch(
      /```bash\n.* mcp --allow-origin http:\/\/localhost:\d+\n```/,
    );
  });
});

/*
 * Every conversation on AI + MCP shows what comes back (Mat, 2026-12-18: "make it show
 * results in all cases where conversations occur"): what Clover shows for a call, or what
 * it writes, each one of the page's calls (`agents-calls.ts`), and each prompt to copy
 * working as written, its addresses the call's own.
 */
describe("what AI + MCP's conversations show", () => {
  /** What a call reads: a page's call, or a coding agent's. */
  interface Reading {
    resource?: string;
    resources?: readonly string[];
    made?: { of: readonly string[] };
    told?: { of: readonly string[] };
    page?: { of: readonly string[] };
  }
  const addresses = (call: Reading) => [
    ...(call.resource ? [call.resource] : []),
    ...(call.resources ?? []),
    ...(call.made?.of ?? []),
    ...(call.told?.of ?? []),
    ...(call.page?.of ?? []),
  ];
  const ADDRESS = /https?:\/\/[^\s]*[^\s.,;:!?)]/g;

  /** Each answer on AI + MCP and the pages under it, by its component, and its call. */
  const answers = Object.values(pages)
    .flatMap((page) => [
      ...page.matchAll(
        /<(Result|ExportedFiles|PageOnline|GivenSummary|KeptLine) call="([^"]+)"/g,
      ),
    ])
    .map(([, of, call]) => ({ of, call }));

  it("names a call of the page's for each", () => {
    expect(answers.length).toBeGreaterThan(2);
    for (const { of, call } of answers) {
      const calls = /^(ExportedFiles|PageOnline)$/.test(of)
        ? EXPORT_CALLS
        : CALLS;
      expect(Object.keys(calls), `<${of} call="${call}">`).toContain(call);
    }
  });

  /*
   * A call the page keeps is one it shows (Mat, 2026-12-19, of the examples the outline
   * took off the page: "Remove them"): an example's turn, or an answer on a page. One taken
   * off the page fails here until it is taken out of `agents-calls.ts` too.
   */
  it("keeps no call it does not show", () => {
    const turns = EXAMPLES.flatMap((example) =>
      turnsOf(example).map(({ call }) => call as string),
    );
    const named = (components: string[]) =>
      answers
        .filter(({ of }) => components.includes(of))
        .map(({ call }) => call);
    // A page online is its call's result, at its address (`PageOnline.tsx`).
    const shown = [
      ...turns,
      ...named(["Result", "PageOnline", "GivenSummary", "KeptLine"]),
    ];
    for (const key of Object.keys(CALLS))
      expect(shown, `no page shows the call "${key}"`).toContain(key);
    for (const key of Object.keys(EXPORT_CALLS))
      expect(
        named(["ExportedFiles"]),
        `no page shows the files for "${key}"`,
      ).toContain(key);
  });

  /*
   * What the server reads and keeps is on Privacy, shown (Mat, 2026-12-18, of its story on
   * AI + MCP: "remove this section. we may want to handle this in the privacy page so just
   * move it there for now.").
   */
  it("shows on Privacy what the server reads and keeps", () => {
    expect(pages.privacy).toMatch(/<GivenSummary call=/);
    expect(pages.privacy).toMatch(/<KeptLine call=/);
    expect(landing).not.toMatch(/<(GivenSummary|KeptLine) /);
  });

  /*
   * A person with work not yet published may attach its Manifest's JSON, which goes to
   * the server whole: Privacy says so, and Connect, where it offers it, points there. What
   * the line keeps of one is `record.test.ts`'s ("json").
   */
  it("says where a Manifest attached as JSON goes, where it offers to attach one", () => {
    expect(pages.connect.replace(/\s+/g, " ")).toMatch(
      /attached to the conversation as its JSON file[^#]*\(\/docs\/agents\/privacy#manifests-that-arent-public\)/,
    );
    const [, unpublished] =
      /\n## Manifests that aren't public\n([\s\S]*?)\n## /.exec(
        pages.privacy,
      ) ?? [];
    expect(unpublished.replace(/\s+/g, " ")).toMatch(
      /attach as a JSON file does pass through it, the whole of it.*\(\/docs\/agents\/connect#run-it-on-your-computer\)/,
    );
  });

  it("answers every exchange with what comes back", () => {
    const exchanges = landing.split("<Exchange").slice(1);
    expect(exchanges.length).toBeGreaterThan(0);
    for (const exchange of exchanges) {
      const body = exchange.slice(0, exchange.indexOf("</Exchange>"));
      expect(body, "an exchange with nothing to show").toMatch(
        /<(Result|ExportedFiles|PageOnline) call=/,
      );
    }
  });

  /*
   * The page has three examples (Mat, 2026-12-19: "above this, show three examples. 1
   * hokusai, 2 nuremburg trials, 3, james turner"; Hokusai's Thirty-six Views of Mount
   * Fuji alone that morning, "all exaamples on ai mcp page should be the thirty six
   * viewers."), and each reads its own resources alone: the series' Collection and its
   * prints' Manifests, the judgment's film, and James Turner's AnnotationPage with the
   * photographs it tags him in.
   */
  const READS: Record<ExampleKey, readonly string[]> = {
    hokusai: SERIES_ADDRESSES,
    nuremberg: [FOOTAGE],
    turner: [TURNER, ...Object.values(PHOTOGRAPHS)],
  };

  it("offers its three examples, the first the one a page opens on", () => {
    expect(EXAMPLES.map(({ key }) => key)).toEqual(Object.keys(READS));
    expect(EXAMPLES.map(({ name }) => name)).toEqual([
      "Hokusai",
      "Nuremberg trials",
      "James Turner",
    ]);
    expect(FIRST).toBe("hokusai");
    for (const { name, holds, thumbnail } of EXAMPLES) {
      // A few words of IIIF: its type first, as the resource's own.
      expect(holds, name).toMatch(/^(Collection|Manifest|AnnotationPage) /);
      // A picture linked from its publisher, never a copy the site keeps.
      expect(thumbnail, name).toMatch(/^https:\/\//);
      expect(thumbnail.startsWith(PUBLISHED), name).toBe(false);
    }
  });

  it("chooses among them above the stories they change", () => {
    const picker = landing.indexOf("<ExamplePicker />");
    expect(picker, "AI + MCP has no examples to choose").toBeGreaterThan(-1);
    expect(picker).toBeGreaterThan(landing.indexOf("</div>"));
    expect(picker).toBeLessThan(landing.indexOf('<Story id="present"'));
    expect(landing.split("<ExamplePicker").length - 1).toBe(1);
  });

  it("reads each example's own resources, and no other", () => {
    for (const example of EXAMPLES)
      for (const { asked, call } of turnsOf(example)) {
        const read = addresses(CALLS[call]);
        expect(read.length, `${call} reads nothing`).toBeGreaterThan(0);
        for (const address of read)
          expect(READS[example.key], `${call} reads ${address}`).toContain(
            address,
          );
        for (const [address] of asked.matchAll(ADDRESS))
          expect(READS[example.key], `"${asked}"`).toContain(address);
      }
    // Export's is The Great Wave, a print of Hokusai's series, as its conversation asks.
    for (const [key, call] of Object.entries(EXPORT_CALLS))
      for (const address of addresses(call))
        expect(SERIES_ADDRESSES, `${key} reads ${address}`).toContain(address);
    const all = Object.values(READS).flat();
    // What each page asks, and gives to say (`Say.tsx`): one of these, or where a
    // person's own files will be, which is nobody's (RFC 2606).
    for (const page of Object.values(pages))
      for (const [, asked] of page.matchAll(/ (?:ask|text)="([^"]+)"/g))
        for (const [address] of asked.matchAll(ADDRESS))
          if (!/^https:\/\/library\.example\.edu\//.test(address))
            expect(all, `"${asked}"`).toContain(address);
  });

  /* Compose's words end on refining a layout, so each example's shows one refined. */
  it("refines each example's layout in a turn of its own", () => {
    for (const { name, focuses } of EXAMPLES)
      expect(
        focuses.compose.then?.length ?? 0,
        `${name}'s layout is never refined`,
      ).toBeGreaterThan(0);
  });

  /*
   * The build reads what its publishers serve from copies the repository keeps, as each
   * answered (`agents-read.ts`), never the web: each address has its copy, which is that
   * resource, and each print is one the Collection lists.
   */
  const copy = (address: string) => {
    const file = fileOf(address);
    expect(file && existsSync(file), `no copy of ${address}`).toBe(true);
    return JSON.parse(readFileSync(file!, "utf8")) as {
      id: string;
      type: string;
      items: { id: string; type: string }[];
    };
  };

  it("keeps a copy of the Collection and of each print it asks about", () => {
    const series = copy(SERIES);
    expect(series).toMatchObject({ id: SERIES, type: "Collection" });
    const listed = series.items.map(({ id }) => id);
    const prints = SERIES_ADDRESSES.filter((address) => address !== SERIES);
    expect(prints.length).toBeGreaterThan(3);
    for (const address of prints) {
      expect(address.startsWith(PUBLISHED), address).toBe(true);
      expect(copy(address)).toMatchObject({ id: address, type: "Manifest" });
      expect(listed, `${address} is no print of the series`).toContain(address);
    }
  });

  it("keeps a copy of each photograph's Manifest, as Northwestern serves it", () => {
    const photographs = Object.values(PHOTOGRAPHS);
    expect(photographs.length).toBeGreaterThan(1);
    for (const address of photographs)
      expect(copy(address)).toMatchObject({ id: address, type: "Manifest" });
  });

  /* The film's Manifest and the AnnotationPage are the site's own files, as they are. */
  it("reads the film and the annotations from the site's own files", () => {
    expect(copy(FOOTAGE)).toMatchObject({ id: FOOTAGE, type: "Manifest" });
    expect(copy(TURNER)).toMatchObject({ type: "AnnotationPage" });
  });

  /* And no other: a resource no call asks about has no copy left behind. */
  it("keeps no copy of a resource it does not ask about", () => {
    const kept = ["thirty-six-views", "digital-collections"].map((folder) =>
      resolve(__dirname, "../fixtures", folder),
    );
    const files = kept.flatMap((folder) =>
      (readdirSync(folder, { recursive: true }) as string[])
        .map((path) => resolve(folder, path))
        .filter((path) => statSync(path).isFile()),
    );
    const root = resolve(__dirname, "../fixtures");
    expect(files.map((file) => relative(root, file)).sort()).toEqual(
      COPIED_ADDRESSES.map((address) =>
        relative(root, fileOf(address)!),
      ).sort(),
    );
  });

  /*
   * What an example says of its numbers is the resource's own count: the series' prints,
   * the AnnotationPage's annotations and the Manifests they are on, and the moment the
   * film opens at.
   */
  const example = (key: ExampleKey) =>
    EXAMPLES.find((each) => each.key === key)!;

  it("counts the series' prints as the Collection does", () => {
    const prints = copy(SERIES).items.filter(
      ({ type }) => type === "Manifest",
    ).length;
    expect(prints).toBeGreaterThan(36);
    const { holds, focuses } = example("hokusai");
    expect(holds).toBe(`Collection of ${prints} Manifests`);
    expect(focuses.present.reply).toContain(`${prints} prints`);
  });

  it("counts James Turner's annotations, and their Manifests, as the page has them", () => {
    const { items } = JSON.parse(readFileSync(fileOf(TURNER)!, "utf8")) as {
      items: { target: { source: { partOf: { id: string }[] } } }[];
    };
    const manifests = new Set(
      items.flatMap(({ target }) => target.source.partOf.map(({ id }) => id)),
    );
    const { holds, focuses } = example("turner");
    expect(holds).toBe(`AnnotationPage across ${manifests.size} Manifests`);
    expect(focuses.present.reply).toContain(`${items.length} annotations`);
    // Each photograph its calls open is one the page tags him in.
    for (const address of Object.values(PHOTOGRAPHS))
      expect(manifests, address).toContain(address);
  });

  it("says when the film opens, as its annotation's time has it", () => {
    const [from] = CALLS.dock.annotations[0].time;
    const clock = `${Math.floor(from / 60)}:${String(Math.floor(from % 60)).padStart(2, "0")}`;
    expect(example("nuremberg").focuses.answer.reply).toContain(clock);
  });

  /*
   * James Turner's article says what the photographs' records say, and each place in it is
   * on its photograph (`TURNER_STORY`): a sign's words as the sheet's own record quotes them,
   * in the article and in the annotation on it alike.
   */
  it("quotes a sign as the photograph's record has it", () => {
    const record = JSON.stringify(copy(PHOTOGRAPHS.sheet));
    const sign =
      "Black students occupy this building because the administration has turned a deaf ear.";
    expect(record).toContain(sign);
    expect(JSON.stringify(CALLS.article)).toContain(`“${sign}”`);
    expect(CALLS.signs.annotations[0].text).toBe(`“${sign}”`);
    for (const said of ["Laura Murray", "athletes", "lead negotiator"]) {
      expect(record).toContain(said);
      expect(JSON.stringify(CALLS.article)).toContain(said);
    }
  });

  it("asks for what its call shows, each address the call's own", () => {
    for (const exchange of landing.split("<Exchange").slice(1)) {
      const ask = /ask="([^"]+)"/.exec(exchange)?.[1] ?? "";
      const [, of, key] =
        /<(Result|ExportedFiles|PageOnline) call="([^"]+)"/.exec(exchange) ??
        [];
      const call: Reading =
        of === "Result"
          ? CALLS[key as keyof typeof CALLS]
          : EXPORT_CALLS[key as keyof typeof EXPORT_CALLS];
      for (const [address] of ask.matchAll(ADDRESS))
        expect(addresses(call), `"${ask}"`).toContain(address);
    }
  });

  /*
   * The story of a page put online says where it will be and where its annotations will,
   * which are the addresses the export gives them (`PageOnline.tsx` shows the first), and
   * goes on to the page that says how (Mat, 2026-12-31: "we should always make sure the
   * annotation share is available to them at whatever URI they will host.").
   */
  it("says where the page and its annotations will be, as the export has it", async () => {
    const told = story("export");
    const reply = / reply="([^"]+)"/.exec(told)?.[1] ?? "";
    const { site } = EXPORT_CALLS.boats;
    const placed = placeOf(site);
    if (!placed.ok) throw new Error(placed.says);
    const shown = placed.place.folder.replace(/^https:\/\/|\/$/g, "");
    expect(reply).toContain(`at ${shown}.`);
    expect(reply).toContain(`${shown}/annotations.json`);
    // And how many files there are to save: the ones Export has a person upload, by name.
    const { files } = await exportedFor("boats");
    expect(files.map(({ path }) => path)).toEqual(GOING);
    const counted = ["no", "one", "two", "three", "four", "five"];
    expect(reply).toContain(`Save its ${counted[files.length]} files, `);
    expect(told).toContain(`given: "for ${site}"`);
    // Its ask names the username, and nothing Clover would have to guess.
    expect(/ ask="([^"]+)"/.exec(told)?.[1]).toContain(
      `username is ${site.split("/")[0]}`,
    );
    expect(told).toContain('<More href="/docs/agents/export">');
  });

  /*
   * The page's outline, each thing said once (Mat, 2026-12-19: "build out an outline so
   * that we do not repeat things. we can summarize at the end, but shouldn't go heavy
   * there. the whole page can be about half as long."): what Clover does, a story and one
   * example each, then where to use it, the page's close. How each way in is set up is
   * Connect's and Build's, and none of it is said here. A story or an example added fails
   * here until the outline has a place for it (AGENTS.md, "AI + MCP").
   */
  it("keeps to its outline, a story and one example for each thing Clover does", () => {
    const stories = [...landing.matchAll(/<Story id="([^"]+)"/g)].map(
      ([, id]) => id,
    );
    expect(stories).toEqual([
      "present",
      "answer",
      "compose",
      "export",
      "use-clover-mcp",
    ]);
    expect(landing.split("<FocusExample").length - 1).toBe(3);
    expect(landing.split("<Exchange").length - 1).toBe(1);
    expect(story("export")).toContain("<Exchange");
    // The close: the server's address once, then a card for each place Clover is used.
    const close = story("use-clover-mcp");
    expect(close).toContain("<ServerAddress />");
    expect(close.indexOf("<Ways />")).toBeGreaterThan(
      close.indexOf("<ServerAddress />"),
    );
    expect(close).not.toMatch(/<(Chat|Exchange|FocusExample|Result) /);
  });

  /*
   * A story's title is a whole sentence that says what Clover does there (Mat,
   * 2026-12-19: "make each of these Apple marketing language. highly human.
   * conversational. don't use generic words. don't use fragments. say exactly what it is
   * trying to do."): never a fragment, as "Right in the conversation." was, nor a label
   * and a colon. Its last words are under the stroke.
   */
  it("titles each story with a whole sentence", () => {
    const titled = [
      ...landing.matchAll(
        /<Story\s+id="([^"]+)"\s+label="([^"]+)"\s+title="([^"]+)"\s+mark="([^"]+)"/g,
      ),
    ];
    expect(titled.length).toBe(5);
    for (const [, id, , title, mark] of titled) {
      expect(title, id).toMatch(/^[A-Z][^:]*\.$/);
      expect(title.split(" ").length, `"${title}"`).toBeGreaterThanOrEqual(5);
      expect(title.endsWith(`${mark}.`), `"${mark}" ends "${title}"`).toBe(
        true,
      );
    }
  });

  /*
   * A story's words are short (Mat, 2026-12-19: "get this down a bit shorter. about 4-5
   * lines max.", then "do the same for other section body text"): four lines where he
   * marked them, a column 488px wide in a window of 841px, and five beside the sidebar at
   * its narrowest. There, 234 characters were four lines and 266 five.
   */
  it("keeps each story's words to four or five lines", () => {
    const STORY_MOST = 240;
    for (const [, id] of landing.matchAll(/<Story id="([^"]+)"/g)) {
      const words = story(id).split("\n\n")[1].replace(/\s+/g, " ").trim();
      expect(words, `${id} opens on its words`).toMatch(/^[A-Z]/);
      expect(
        words.length,
        `${id}'s words are ${words.length} characters`,
      ).toBeLessThanOrEqual(STORY_MOST);
    }
  });

  it("leaves how each way in is set up to Connect and Build", () => {
    for (const setup of [MCP_ADDRESS, "mcp add", "npm install", "<AddToClaude"])
      expect(landing, `AI + MCP says "${setup}"`).not.toContain(setup);
  });

  /*
   * Use Clover MCP offers each place Clover is used with the job it suits (Mat,
   * 2026-12-19: "make it more clear the different options. perhaps show better how each
   * of these could benefit a use case."), each a card as the homepage's stories near its
   * foot are ("we don't need to go conversation motif for this section. handle it more
   * like the homepage cards near the bottom."): its job, a title that is a whole
   * sentence, its action word under the hero's stroke (Mat, 2026-12-21: "place the clover
   * underlne in the heading under an important action word.", where a figure of what
   * setting it up takes had it: "the numbers do not mean much."), its words, and a link
   * to the part of Connect or Build that sets it up.
   */
  it("offers each way in with its job, linked to where it is set up", () => {
    expect(WAYS.length).toBe(4);
    for (const way of WAYS) {
      const [, name, anchor] =
        /^\/docs\/agents\/(connect|build)#(.+)$/.exec(way.href) ?? [];
      expect(
        slugsOf(pages[name as "connect" | "build"]),
        `${way.href} is no part of its page`,
      ).toContain(anchor);
      const { scene, ...said } = way;
      for (const [key, words] of Object.entries(said))
        expect(words.trim(), `${way.job}'s ${key}`).not.toBe("");
      // Its action word is a word of its title, whole, the stroke under it alone.
      expect(way.title, way.job).toMatch(new RegExp(`\\b${way.mark}\\b`));
      expect(way.mark, way.job).toMatch(/^\p{L}+$/u);
      // Each tool in its scene is one of Clover's, so it has a title.
      for (const title of scene.tools)
        expect(title.trim(), `${way.job}'s scene`).not.toBe("");
      // Whole sentences: the title one, and the words under it a few.
      expect(way.title, way.job).toMatch(/^[A-Z][^:]*\.$/);
      expect(way.words, way.job).toMatch(/^[A-Z].*[.?]$/);
      expect(way.job, way.job).toMatch(/^For /);
    }
    for (const key of ["href", "job", "title", "go"] as const)
      expect(new Set(WAYS.map((way) => way[key])).size, key).toBe(WAYS.length);
  });

  /*
   * Each card shows the example chosen above in the place it is about (Mat, 2026-12-19:
   * "we need some offset image or media for each of these. it can be the iiif resource
   * that was selected above. it should somehow relate, may in a diagram."): a scene of
   * its own, with Clover's tools at work there, each by its title, from the tools
   * themselves. A scene is decoration, so it says nothing its card's words do not: it is
   * out of what is read, its picture has no words of its own, and none of the setup is
   * in it, which is Connect's and Build's.
   */
  it("shows the example chosen in a scene of each place, with the tools at work there", () => {
    const titled = Object.fromEntries(
      agentTools().map(({ name, title }) => [name, title]),
    );
    expect(
      WAYS.map(({ href, scene }) => [href.split("#")[1], scene.place]),
    ).toEqual([
      ["claude", "conversation"],
      ["claude-code-and-codex", "page"],
      ["these-docs-for-agents", "docs"],
      ["in-your-own-server", "server"],
    ]);
    const tools = Object.fromEntries(
      WAYS.map(({ scene }) => [scene.place, scene.tools]),
    );
    // In a conversation, the tool that shows a layout there, as Present's call is.
    expect(tools.conversation).toEqual([titled.clover_preview_layout]);
    expect(tools.conversation).toEqual([PREVIEW_TOOL]);
    // A coding agent writes a page with the tool that writes a layout's code.
    expect(tools.page).toEqual([titled.clover_compose_layout]);
    // A page of these docs offers every tool.
    expect(tools.docs).toEqual(agentTools().map(({ title }) => title));
    // A server of one's own has its own tools, and takes Clover's Viewer.
    expect(tools.server).toEqual([]);

    const scene = readFileSync(
      resolve(__dirname, "../components/Agents/WayScene.tsx"),
      "utf8",
    );
    expect(scene).toContain('aria-hidden="true"');
    expect(scene).toContain('alt=""');
    expect(scene).toContain("{...example()}");
    expect(scene).toContain("useChosen()");
    for (const setup of [MCP_ADDRESS, "npx", "mcp add", "npm install"])
      expect(scene, `a scene says "${setup}"`).not.toContain(setup);
  });

  /*
   * The docs are a way in of their own (Mat, 2026-12-19: "explain that webmcp is a way
   * for you to use the docs efficiently. clover's docs are highly agent capable and
   * should be able to guide builds."): their card says so, and Build says each in full
   * where the card links.
   */
  it("says these docs guide a build, and WebMCP is how to use them efficiently", () => {
    const docs = WAYS.find(({ href }) =>
      href.endsWith("#these-docs-for-agents"),
    );
    expect(docs, "no card for these docs").toBeDefined();
    expect(docs!.words).toContain("WebMCP");
    expect(docs!.words).toContain("Markdown");
    expect(part(build, "## These docs, for agents")).toContain(
      "guide your build",
    );
    expect(part(build, "## In your browser")).toMatch(
      /WebMCP is how an agent in your browser uses these docs efficiently/,
    );
  });

  /*
   * Present, Answer and Compose each show a turn of a conversation over the example
   * chosen, before where to use Clover (Mat, 2026-12-18: "above this, do three examples.
   * present. answer. compose."; 2026-12-19: "each example should adjust the
   * present/answer/compose sections accordingly."), Compose a follow-up too ("add a
   * second step"), each asking for what its call shows.
   */
  it("shows each story's example, before where to use Clover", () => {
    const close = landing.indexOf("<Ways");
    expect(close, "AI + MCP never says where to use Clover").toBeGreaterThan(
      -1,
    );
    for (const example of EXAMPLES)
      for (const [focus, conversation] of Object.entries(example.focuses)) {
        expect(story(focus)).toContain(`<FocusExample focus="${focus}"`);
        expect(landing.indexOf(`<Story id="${focus}"`)).toBeLessThan(close);
        // Its turn, and the follow-ups asked of what it shows, where there are any.
        for (const { asked, call, given, reply } of [
          conversation,
          ...(conversation.then ?? []),
        ]) {
          expect(Object.keys(CALLS), `${focus}'s call`).toContain(call);
          for (const [address] of asked.matchAll(ADDRESS))
            expect(addresses(CALLS[call]), `"${asked}"`).toContain(address);
          // What the call is given reads on after its tool's title, and Clover's words
          // on what it shows are whole sentences.
          expect(given, call).toMatch(/^with /);
          expect(reply, call).toMatch(/^[A-Z].*\.$/);
        }
      }
  });
});
