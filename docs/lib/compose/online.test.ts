import { describe, expect, it } from "vitest";

import { type Place, listed, placeOf, siteOf, stepsFor } from "./online";

function placed(given: unknown) {
  const answer = placeOf(given);
  if (!answer.ok) throw new Error(`${String(given)}: ${answer.says}`);
  return answer;
}

/** A place, as the folder it is on the web, what keeps it, and where GitHub has it. */
const read = (given: unknown) => {
  const { folder, kept, github, file } = placed(given).place;
  return {
    folder,
    kept,
    ...(github && {
      github: [github.repository, github.branch, github.path].join(" "),
    }),
    ...(file && { file }),
  };
};

const VAN_GOGH = {
  folder: "https://nulib.github.io/van-gogh/",
  kept: "nulib/van-gogh",
  github: "nulib.github.io main van-gogh",
};

describe("placeOf", () => {
  it("reads a folder of a person's website on GitHub, however they say it", () => {
    for (const given of [
      "nulib/van-gogh",
      " @nulib/van-gogh/ ",
      "NULIB/van-gogh",
      "https://nulib.github.io/van-gogh/",
      "nulib.github.io/van-gogh",
      "https://nulib.github.io/van-gogh/index.html",
      "https://github.com/nulib/nulib.github.io/tree/main/van-gogh",
      "https://github.com/nulib/nulib.github.io/upload/main/van-gogh",
      "https://github.com/nulib/nulib.github.io/blob/main/van-gogh/index.html",
      // By the repository GitHub names it, and by a file of its own.
      "nulib/nulib.github.io/van-gogh",
      "Nulib/Nulib.github.io/van-gogh/",
      "nulib/van-gogh/index.html",
      "nulib/van-gogh/clover-layout.json",
      // The layout's own file is the page's, and no annotations take its name.
      "https://nulib.github.io/van-gogh/clover-layout.json",
    ])
      expect(read(given), given).toEqual(VAN_GOGH);
    // The annotations' own address says their file's name too.
    for (const given of [
      "nulib/van-gogh/details.json",
      "https://nulib.github.io/van-gogh/details.json",
      "https://github.com/nulib/nulib.github.io/blob/main/van-gogh/details.json",
    ])
      expect(read(given), given).toEqual({ ...VAN_GOGH, file: "details.json" });
    // A folder's name may have a point in it, and no file's end.
    expect(read("nulib/van-gogh-v1.2").folder).toBe(
      "https://nulib.github.io/van-gogh-v1.2/",
    );
  });

  /*
   * `…/exhibits/st.ives` was read as a file in `…/exhibits/`, whose own front page the
   * new one would have replaced, and `…/van-gogh.html` as the same folder (2026-12-31).
   */
  it("takes a name with a point in it for a folder's, and asks for the folder of a file", () => {
    for (const [given, folder] of [
      ["nulib/st.ives", "https://nulib.github.io/st.ives/"],
      ["https://nulib.github.io/mt.fuji", "https://nulib.github.io/mt.fuji/"],
      [
        "https://library.example.org/exhibits/st.ives",
        "https://library.example.org/exhibits/st.ives/",
      ],
    ])
      expect(read(given).folder, given).toBe(folder);
    const library = "https://library.example.org/exhibits/";
    for (const [given, folder] of [
      [`${library}van-gogh.html`, `${library}van-gogh/`],
      [`${library}van-gogh.php`, `${library}van-gogh/`],
      [`${library}poster.pdf`, library],
      [
        "https://library.example.org/van-gogh.html",
        "https://library.example.org/van-gogh/",
      ],
      [
        "https://nulib.github.io/van-gogh.html",
        "https://nulib.github.io/van-gogh/",
      ],
      ["nulib/van-gogh.html", "nulib/van-gogh"],
      // A front page by another name says no more than where a new page may go.
      [`${library}index.php`, `${library}van-gogh/`],
      [
        "https://library.example.org/default.htm",
        "https://library.example.org/van-gogh/",
      ],
      ["nulib/exhibits/README.md", "nulib/exhibits"],
    ]) {
      const answer = placeOf(given);
      expect(!answer.ok && answer.says, given).toMatch(
        /^`[\w.-]+` is a file, and a page made here has a folder of its own/,
      );
      expect(!answer.ok && answer.says, given).toContain(`: \`${folder}\`.`);
      expect(placeOf(folder).ok, folder).toBe(true);
    }
  });

  it("keeps the branch of a person's website that is on another than main", () => {
    const base = "https://github.com/nulib/nulib.github.io";
    expect(read(`${base}/tree/master/van-gogh`)).toEqual({
      folder: "https://nulib.github.io/van-gogh/",
      kept: `${base}/tree/master/van-gogh`,
      github: "nulib.github.io master van-gogh",
    });
    expect(read(`${base}/blob/master/index.html`)).toEqual({
      folder: "https://nulib.github.io/",
      kept: `${base}/blob/master/index.html`,
      github: "nulib.github.io master ",
    });
  });

  it("reads a repository that is a site of its own, its branch and its folder", () => {
    const base = "https://github.com/nulib/exhibits";
    expect(read(base)).toEqual({
      folder: "https://nulib.github.io/exhibits/",
      kept: base,
      github: "exhibits main ",
    });
    expect(read(`${base}.git`)).toEqual(read(base));
    // A page of the repository's as a whole is the repository.
    expect(read(`${base}/settings/pages`)).toEqual(read(base));
    expect(read(`${base}/tree/main/curtis`)).toEqual({
      folder: "https://nulib.github.io/exhibits/curtis/",
      kept: `${base}/tree/main/curtis`,
      github: "exhibits main curtis",
    });
    expect(read(`${base}/tree/gh-pages`)).toEqual({
      folder: "https://nulib.github.io/exhibits/",
      kept: `${base}/tree/gh-pages`,
      github: "exhibits gh-pages ",
    });
  });

  it("reads a folder of any other site, or of a person's part of one", () => {
    for (const given of [
      "https://library.example.org/van-gogh",
      "https://library.example.org/van-gogh/",
      "library.example.org/van-gogh/index.html",
    ])
      expect(read(given), given).toEqual({
        folder: "https://library.example.org/van-gogh/",
        kept: "https://library.example.org/van-gogh/",
      });
    const own = "https://people.example.edu/~ahalloran/kalighat/";
    expect(read(own)).toEqual({ folder: own, kept: own });
  });

  it("is kept as words that are read as the same place, with nothing more to say", () => {
    for (const given of [
      "nulib/van-gogh",
      "https://nulib.github.io/van-gogh/",
      "https://nulib.github.io/index.html",
      "https://github.com/nulib/exhibits",
      "https://github.com/nulib/exhibits/tree/gh-pages/curtis",
      "https://github.com/nulib/nulib.github.io/tree/master/van-gogh",
      "https://github.com/nulib/nulib.github.io/blob/master/index.html",
      "https://library.example.org/van-gogh",
      "https://library.example.org/index.html",
      "https://people.example.edu/~ahalloran/index.html",
    ]) {
      const { place } = placed(given);
      const again = placed(place.kept);
      expect(again, given).toEqual({
        ok: true,
        place: { ...place, file: undefined },
        notes: [],
      });
    }
  });

  /*
   * A folder is named, never made from a title: titles that begin alike would share one,
   * and a title put right would move the page and every annotation's address with it.
   */
  it("asks for a folder where a site's front address is given, and takes the front page said outright", () => {
    for (const [given, example, front] of [
      ["nulib", "nulib/van-gogh", "https://nulib.github.io/index.html"],
      [
        "https://github.com/nulib",
        "nulib/van-gogh",
        "https://nulib.github.io/index.html",
      ],
      [
        "https://github.com/orgs/nulib-ds",
        "nulib-ds/van-gogh",
        "https://nulib-ds.github.io/index.html",
      ],
      // A page of an organization's is no repository named for the page's tab.
      [
        "https://github.com/orgs/nulib-ds/repositories",
        "nulib-ds/van-gogh",
        "https://nulib-ds.github.io/index.html",
      ],
      [
        "nulib/nulib.github.io",
        "nulib/van-gogh",
        "https://nulib.github.io/index.html",
      ],
      [
        "https://github.com/nulib/nulib.github.io",
        "nulib/van-gogh",
        "https://nulib.github.io/index.html",
      ],
      [
        "https://nulib.github.io/",
        "nulib/van-gogh",
        "https://nulib.github.io/index.html",
      ],
      [
        "https://library.example.org",
        "https://library.example.org/van-gogh/",
        "https://library.example.org/index.html",
      ],
      [
        "https://people.example.edu/~ahalloran/",
        "https://people.example.edu/~ahalloran/van-gogh/",
        "https://people.example.edu/~ahalloran/index.html",
      ],
      // Wherever in the site theirs is.
      [
        "https://www.example.edu/people/~ahalloran",
        "https://www.example.edu/people/~ahalloran/van-gogh/",
        "https://www.example.edu/people/~ahalloran/index.html",
      ],
    ]) {
      const answer = placeOf(given);
      expect(answer, given).toMatchObject({
        ok: false,
        says: expect.stringMatching(/^Which folder there\?/),
      });
      if (answer.ok) continue;
      expect(answer.says, given).toContain(`\`${example}\``);
      expect(answer.says, given).toContain(`\`${front}\``);
      expect(placeOf(example).ok).toBe(true);
      expect(placed(front).place.folder).toBe(front.replace("index.html", ""));
    }
  });

  it("refuses what is no one's, or can hold no page, and says what to give", () => {
    for (const [given, says] of [
      // Words that stand in for a name, which would send someone to a stranger's site.
      ["your-username/van-gogh", /is nobody's username\. Ask the user/],
      ["username/van-gogh", /is nobody's username/],
      ["your-github-username/van-gogh", /is nobody's username/],
      ["YourName/van-gogh", /is nobody's username/],
      ["github/van-gogh", /is nobody's username/],
      ["octocat", /is nobody's username/],
      ["https://your-name.github.io/van-gogh/", /is nobody's username/],
      ["Rosa Martinez", /reads as a full name/],
      ["José Núñez", /reads as a full name/],
      // GitHub's own pages.
      ["https://github.com/", /a page of GitHub's own/],
      ["https://github.com/settings/pages", /a page of GitHub's own/],
      ["https://github.com/new?name=van-gogh", /a page of GitHub's own/],
      ["https://github.com/orgs/", /a page of GitHub's own/],
      // What GitHub leaves out of a site, or has no such name for.
      ["nulib/_drafts", /A folder's name is letters, digits and hyphens/],
      ["nulib/.well-known", /A folder's name is letters, digits and hyphens/],
      ["nulib/van gogh", /with no spaces/],
      ["nu_lib/van-gogh", /is not a GitHub username/],
      ["-nulib/van-gogh", /is not a GitHub username/],
      ["xn--nulb-jpa/van-gogh", /is not a GitHub username/],
      [`${"n".repeat(40)}/van-gogh`, /is not a GitHub username/],
      // Services that keep files, or write pages, and put none of these online as one.
      ["https://drive.google.com/drive/folders/1a2b", /can't put files/],
      ["https://www.dropbox.com/scl/fo/1a2b", /can't put files/],
      ["https://nulib.sharepoint.com/sites/exhibits", /can't put files/],
      ["https://nulib.wordpress.com/van-gogh/", /can't put files/],
      ["https://van-gogh.weebly.com/letters/", /can't put files/],
      ["https://nulib.wixsite.com/van-gogh", /can't put files/],
      ["https://van-gogh.blogspot.com/2027/01/", /can't put files/],
      ["https://medium.com/@nulib/van-gogh", /can't put files/],
      ["https://nulib.notion.site/van-gogh", /can't put files/],
      ["https://nulib.omeka.net/exhibits/van-gogh", /can't put files/],
      ["https://nulib.libguides.com/van-gogh", /can't put files/],
      ["https://claude.ai/public/artifacts/1a2b", /can't put files/],
      ["https://gist.github.com/nulib/1a2b", /can't put files/],
      // Only their own computer or network.
      ["http://localhost:3000/van-gogh/", /Only their own computer/],
      ["https://192.168.1.20/van-gogh/", /Only their own computer/],
      ["https://nas.local/van-gogh/", /Only their own computer/],
      ["https://library/van-gogh/", /Only their own computer/],
      // What is no place on the web, or has more in it than one.
      ["javascript:alert(1)", /no web address/],
      ["file:///Users/rosa/van-gogh/", /no web address/],
      ["rosa@example.org", /an email address/],
      ["https://rosa:pw@example.org/van-gogh/", /Leave the name and the pass/],
      ["https://library.example.org/?page_id=12", /has a `\?` in it/],
      ["https://library.example.org/a%2F..%2Fb/", /no folder has/],
      ['https://library.example.org/"><script>/', /with no spaces/],
      ["", /is text/],
      [undefined, /is text/],
      [{ folder: "van-gogh" }, /is text/],
    ] as const)
      expect(placeOf(given), JSON.stringify(given)).toMatchObject({
        ok: false,
        says: expect.stringMatching(says),
      });
    // A name that only has one of those words in it is someone's.
    for (const name of [
      "my-library",
      "username-books",
      "newberry",
      "exploration",
    ])
      expect(placeOf(`${name}/van-gogh`).ok, name).toBe(true);
  });

  it("notes what an address alone cannot say", () => {
    // Clover's own steps made a repository for each page, until 2027.
    expect(placed("https://nulib.github.io/van-gogh/").notes).toEqual([
      expect.stringContaining("https://github.com/nulib/van-gogh:"),
    ]);
    // And the address it has them give next is this page's still, and not one above it.
    const { folder } = placed("https://nulib.github.io/exhibits/curtis/").place;
    const [note] = placed(folder).notes;
    const [address] = /https:\/\/github\.com\/[^:\s]+/.exec(note)!;
    expect(address).toBe("https://github.com/nulib/exhibits/tree/main/curtis");
    expect(placed(address).place.folder).toBe(folder);
    expect(placed("nulib/van-gogh").notes).toEqual([]);
    expect(placed("http://library.example.org/van-gogh/").notes).toEqual([
      expect.stringContaining("give the `https:` address"),
    ]);
  });
});

describe("listed", () => {
  it("says a few names whole, and of many the first three and how many more", () => {
    const names = (many: number) =>
      Array.from({ length: many }, (_, at) => `${at + 1}.json`);
    expect(listed(names(1))).toBe("1.json");
    expect(listed(names(2))).toBe("1.json and 2.json");
    expect(listed(names(3))).toBe("1.json, 2.json, and 3.json");
    expect(listed(names(8))).toMatch(/^1\.json, .*, and 8\.json$/);
    expect(listed(names(9))).toBe("1.json, 2.json, 3.json, and 6 more");
    expect(listed(names(82))).toBe("1.json, 2.json, 3.json, and 79 more");
  });
});

describe("stepsFor", () => {
  const files = ["index.html", "annotations.json", "clover-layout.json"];
  const share = (place: Place) => ({
    what: "annotations",
    addresses: [`${place.folder}annotations.json`],
    open: "https://clover.example.org/?iiif-content=…",
  });
  const steps = (given: string, going = {}) => {
    const { place } = placed(given);
    return stepsFor(place, {
      files,
      page: true,
      share: share(place),
      ...going,
    });
  };

  it("takes a person from no site to the annotations' own address, in GitHub's words", () => {
    const all = steps("nulib/van-gogh");
    expect(all.map(({ do: does, at }) => [does, at])).toEqual([
      ["Save the files", undefined],
      ["Keep your email address private", "https://github.com/settings/emails"],
      [
        "Make your website on GitHub",
        "https://github.com/new?name=nulib.github.io&owner=nulib&visibility=public",
      ],
      [
        "Upload the files",
        "https://github.com/nulib/nulib.github.io/upload/main/van-gogh",
      ],
      ["Open your page", "https://nulib.github.io/van-gogh/"],
      ["Share the annotations", "https://clover.example.org/?iiif-content=…"],
    ]);
    const said = all.map(({ says }) => says).join("\n");
    // What is pressed, by the names GitHub's site has on 2026-12-31.
    for (const pressed of [
      "Keep my email addresses private",
      "Owner",
      "Add README",
      "Create repository",
      "choose your files",
      "Commit changes",
    ])
      expect(said).toContain(pressed);
    // By name as they are saved, and again as they are picked.
    for (const step of [all[0], all[3]])
      expect(step.says).toContain(
        "index.html, annotations.json, and clover-layout.json",
      );
    expect(all[0].says).toContain("move those out first");
    expect(all[5].says).toContain(
      "https://nulib.github.io/van-gogh/annotations.json",
    );
    // For someone who has never made a web page: no command, no token, no settings file.
    expect(said).not.toMatch(
      /\b(?:git|npm|npx|terminal|command|token|YAML|workflow|deploy|push|clone|CORS)\b/,
    );
    expect(siteOf("nulib")).toBe("nulib.github.io");
    // Their name as they gave it, which is how GitHub shows it there: told in small letters,
    // a person with capitals in theirs was to stop at their own (2027-01-01).
    expect(steps("NULIB/van-gogh")[2].says).toContain("Owner is NULIB: if");
    expect(steps("NULIB/van-gogh").map(({ at }) => at)).toEqual(
      all.map(({ at }) => at),
    );
  });

  it("goes straight to the upload for a repository that is there, and says how its site is turned on", () => {
    const all = steps("https://github.com/nulib/exhibits/tree/gh-pages/curtis");
    expect(all.map(({ do: does }) => does)).toEqual([
      "Save the files",
      "Upload the files",
      "Open your page",
      "Share the annotations",
    ]);
    expect(all[1].at).toBe(
      "https://github.com/nulib/exhibits/upload/gh-pages/curtis",
    );
    // On the branch the files went to: another would turn off a site that is on it.
    expect(all[2].says).toContain(
      "Settings, then Pages, choose Deploy from a branch, then gh-pages, and press Save.",
    );
    // And only where that turns off nothing: it is how all of a repository is published.
    expect(all[2].says).toContain(
      "If it never opens, and nothing else is online from this repository,",
    );
  });

  /*
   * A website made there before 2021 may be on `master`, where the upload page for `main`
   * goes to its list of files, whose own button puts a new `index.html` over the site's
   * front page (2026-12-31: 152 of 292 websites made from 2015 to 2023 were).
   */
  it("says what to do where a website they had already is on another branch", () => {
    const upload = (given: string) =>
      steps(given).find(({ do: does }) => does === "Upload the files")!.says;
    expect(upload("nulib/van-gogh")).toMatch(
      /If it lists your website's files instead, say in your conversation the name on the button over them, such as master\.$/,
    );
    for (const known of [
      "https://github.com/nulib/nulib.github.io/tree/master/van-gogh",
      "https://github.com/nulib/exhibits",
    ])
      expect(upload(known)).not.toContain("such as");
  });

  it("says of the first thing opened there how long GitHub takes, and what is seen until then", () => {
    const wait = "Give it a minute or two, though GitHub says it can take ten:";
    const said = (going = {}, given = "nulib/van-gogh") =>
      steps(given, going)
        .filter(({ says }) => says.includes(wait))
        .map(({ do: does, says }) => [does, says.split(`${wait} `)[1]]);
    // A page changed is not a 404: it is last month's, and looks as if nothing was done.
    expect(said()).toEqual([
      [
        "Open your page",
        "until then it says 404, or shows the page as it was.",
      ],
    ]);
    // With no page, the annotations are what is opened first.
    const alone = { files: ["annotations.json"], page: false };
    expect(said(alone)).toEqual([
      [
        "Share the annotations",
        'until then Clover says "Error loading resource."',
      ],
    ]);
    // Another host's are there as they are put there.
    expect(said({}, "https://library.example.org/van-gogh/")).toEqual([]);
  });

  it("says what a server of their own has to send, last and as what the page does without", () => {
    const all = steps("https://library.example.org/van-gogh/");
    expect(all.map(({ do: does, at }) => [does, at])).toEqual([
      ["Save the files", undefined],
      ["Put the files online", undefined],
      ["Open your page", "https://library.example.org/van-gogh/"],
      ["Let other sites read the annotations", undefined],
      ["Share the annotations", "https://clover.example.org/?iiif-content=…"],
    ]);
    // The link that opens them is on Clover's own site, so it waits for this too.
    expect(all[3].says).toBe(
      "Your page works without this. Other sites and viewers, and the link in the next step, can open the annotations only once the server lets them: ask whoever runs it to send `Access-Control-Allow-Origin: *` with the files in that folder.",
    );
    // An app of their own reads them from somewhere else too, and has no page there.
    const [, put, asked] = steps("https://library.example.org/van-gogh/", {
      files: ["annotations.json"],
      page: false,
      coded: true,
    });
    expect(put.says).toContain("or send it to whoever looks after the site.");
    expect(asked.do).toBe("Let other sites read the annotations");
    expect(asked.says).toMatch(
      /^Other sites .* your own computer's included\.$/,
    );
  });

  it("has only what there is: annotations with no page, a page with none, or several files of them", () => {
    const { place } = placed("nulib/van-gogh");
    const alone = steps("nulib/van-gogh", {
      files: ["annotations.json"],
      page: false,
    });
    expect(alone.map(({ do: does }) => does)).not.toContain("Open your page");
    expect(alone[0]).toEqual({
      do: "Save the file",
      says: "Save annotations.json from your conversation to your computer, under that name. If your Downloads folder has an older one, move it out first, so that the new one keeps its name.",
    });
    expect(alone[3]).toMatchObject({
      do: "Upload the file",
      says: expect.stringContaining("pick annotations.json."),
    });
    const page = steps("nulib/van-gogh", { share: undefined });
    expect(page.at(-1)?.do).toBe("Open your page");
    const [last] = steps("nulib/van-gogh", {
      share: {
        ...share(place),
        addresses: [1, 2].map((each) => `${place.folder}${each}.json`),
      },
    }).slice(-1);
    expect(last.says).toContain(
      "Their own addresses are https://nulib.github.io/van-gogh/1.json and https://nulib.github.io/van-gogh/2.json,",
    );
    expect(last.says).toContain("This opens the first in Clover.");
    // A Manifest given whole, with the annotations in it.
    const [whole] = steps("nulib/van-gogh", {
      share: {
        what: "Manifest",
        annotated: true,
        addresses: [`${place.folder}manifest.json`],
      },
    }).slice(-1);
    expect(whole).toEqual({
      do: "Share the Manifest",
      says: "Its own address is https://nulib.github.io/van-gogh/manifest.json, with the annotations in it, for other sites and viewers to read.",
    });
  });
});
