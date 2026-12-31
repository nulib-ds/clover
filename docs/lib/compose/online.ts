/**
 * Where exported files will be online, and what puts them there (Mat, 2026-12-31: "we
 * should always make sure the annotation share is available to them at whatever URI they
 * will host. with github, we would know this."): the place a person gives, read as they
 * say it, a GitHub username and a folder or a web address; and each step to it, for
 * GitHub with a link to where it is done. For `clover_export_layout`
 * (`export.ts`). It asks nothing of any site: an address is worked out, never looked up.
 *
 * GitHub's own rule makes that possible: a public repository named `<name>.github.io` is
 * a website, at `https://<name>.github.io/`, as soon as it has a file, with nothing to
 * set, and a folder of it is a page's (its docs, "Creating a GitHub Pages site", read
 * 2026-12-31; 303 of 304 made two days before were online by themselves). A page's
 * folder is always named, never made from its title: titles that begin alike would share
 * one, each page there replacing the last, and a title put right would move the page and
 * every annotation's address with it.
 */

/** Where files go, by the web address of the folder they are in. */
export interface Place {
  /** `https://nulib.github.io/van-gogh/`: it ends in "/". */
  folder: string;
  /** Where GitHub keeps that folder, for an address that is GitHub's. */
  github?: {
    name: string;
    /** The name as they gave it, where that has capitals: GitHub shows a person theirs. */
    given?: string;
    repository: string;
    branch: string;
    /** The folder in it, or `""` for its first. */
    path: string;
  };
  /** What the annotations' file is called, where the address names a file. */
  file?: string;
  /** As a layout keeps it (`clover-layout.json`), to be read again as the same place. */
  kept: string;
}

export type Placed =
  | { ok: true; place: Place; notes: string[] }
  | { ok: false; says: string };

/**
 * A person's name on GitHub: letters, digits and hyphens, 39 at the most, none first, and
 * never another alphabet's letters as an address writes them, which only look like a name.
 */
const NAME = /^(?!xn--)[a-z\d][a-z\d-]{0,38}$/i;

/** What stands in for a name before anyone was asked for theirs, and GitHub's own. */
const NOBODYS =
  /^(?:(?:your|my|their)-?)?(?:git-?hub-?)?(?:user-?name|user|name|account)$|^(?:github|example|octocat)$/i;

/** The first pieces of GitHub's own pages, which are nobody's: `github.com/settings/pages`. */
const GITHUBS =
  /^(?:about|apps|codespaces|collections|contact|dashboard|enterprise|explore|features|issues|join|login|marketplace|new|notifications|organizations|pricing|pulls|search|security|sessions|settings|signup|site|sponsors|stars|topics|trending)$/i;

/**
 * A folder's or a repository's name, a piece of its address: nothing to escape, and no
 * point or underscore first, as GitHub leaves such a folder out of a site.
 */
const PIECE = /^[a-z\d][\w.~-]*$/i;

/** The layout's own file, which brings a page back to change: no annotations take its name. */
export const LAYOUT_FILE = "clover-layout.json";

/** What GitHub calls the repository that is a person's website. */
export const siteOf = (name: string) => `${name}.github.io`;

/**
 * What a place is given as, for each error that says so. The username in every example is
 * Northwestern University Libraries' own: one that is nobody's is anyone's to take.
 */
const GIVEN =
  "Give a GitHub username and a folder for the page (`nulib/van-gogh`), or the web address of a folder they can add files to (`https://library.example.org/van-gogh/`).";

const NEARBY =
  /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|test|invalid|onion)$|(?:^|\.)home\.arpa$/;

/** Whether only a person's own computer or network answers for a host: an IP address too. */
export const isNearby = (host: string) =>
  !/\.(?:[a-z]{2,}|xn--[a-z\d-]+)$/.test(host) || NEARBY.test(host);

/**
 * Services that keep files or write pages, and put none of these online as a page: each
 * was given steps for a folder that no one can add a file to.
 */
const NO_PAGES = new RegExp(
  `(?:^|\\.)(?:${[
    "1drv.ms",
    "blogspot.com",
    "box.com",
    "chatgpt.com",
    "claude.ai",
    "docs.google.com",
    "drive.google.com",
    "dropbox.com",
    "gist.github.com",
    "githubusercontent.com",
    "icloud.com",
    "libguides.com",
    "medium.com",
    "notion.site",
    "notion.so",
    "omeka.net",
    "onedrive.live.com",
    "sharepoint.com",
    "sites.google.com",
    "squarespace.com",
    "substack.com",
    "tumblr.com",
    "weebly.com",
    "wixsite.com",
    "wordpress.com",
  ]
    .join("|")
    .replaceAll(".", "\\.")})$`,
);

const no = (says: string): Placed => ({ ok: false, says });

/** The files an address may name that say which folder: its front page, and the data. */
const FRONT_OR_DATA = /^index\.html?$|\.json$/i;

/** And any other's, a page's or not, by its end: a folder may have a point in it, `st.ives`. */
const A_PAGE = /\.(?:[xs]?html?|php|aspx?|jsp|cgi|cfm)$/i;
const A_FILE =
  /\.(?:[xs]?html?|php|aspx?|jsp|cgi|cfm|xml|txt|md|js|css|pdf|zip|jpe?g|png|gif|tiff?|mp[34])$/i;

/**
 * Said where an address names another file, `…/exhibits/van-gogh.html`: the page would be
 * at its folder's, and over whatever is there, and nothing said so (2026-12-31).
 */
function aFile(path: string[], base: string, end = "") {
  const name = path.at(-1)!;
  const within = path.slice(0, -1);
  // A page's folder is named as the page is, and another file's is the one it is in: but a
  // site's front page says no more of a page made here than where it may go.
  const folder = /^(?:index|default|home)\./i.test(name)
    ? [...within, "van-gogh"]
    : A_PAGE.test(name) || !within.length
      ? [...within, name.replace(A_FILE, "")]
      : within;
  return no(
    `\`${name}\` is a file, and a page made here has a folder of its own, with its files in it. Give the folder: \`${base}${folder.join("/")}${end}\`.`,
  );
}

/**
 * A path's file, taken off its end where its last piece ends as one: the site's front page,
 * or the annotations' own name, which the layout's file never is.
 */
function fileOff(path: string[], ends: RegExp) {
  const file = ends.test(path.at(-1) ?? "") ? path.pop()! : "";
  return {
    front: /^index\.html?$/i.test(file),
    ...(/^[a-z\d][\w.-]{0,58}\.json$/i.test(file) &&
      file !== LAYOUT_FILE && { file }),
  };
}

/** Said where a site's front address is given, with no folder: how to name one. */
const noFolder = (example: string, front: string) =>
  no(
    `Which folder there? Each page has one of its own, named in two or three words for the work: \`${example}\`. To make it the site's front page, give \`${front}index.html\`.`,
  );

/** A folder on GitHub: in a person's website there, or in a repository of its own. */
function onGitHub(
  given: string,
  path: string[],
  {
    repository,
    branch = "main",
    front = false,
    file,
  }: {
    repository?: string;
    branch?: string;
    front?: boolean;
    file?: string;
  } = {},
): Placed {
  const name = given.toLowerCase();
  if (NOBODYS.test(name))
    return no(
      `\`${given}\` is nobody's username. Ask the user for theirs: it is in their profile's address, https://github.com/…. With no account, they make one, free, at https://github.com/signup.`,
    );
  if (!NAME.test(name))
    return no(
      `\`${given}\` is not a GitHub username: those are letters, digits and hyphens. ${GIVEN}`,
    );
  const site = siteOf(name);
  const own = !repository || repository.toLowerCase() === site;
  if (path.some((each) => !PIECE.test(each)))
    return no(
      `A folder's name is letters, digits and hyphens, with no spaces: \`${name}/van-gogh\`.`,
    );
  if (own && !path.length && !front)
    return noFolder(`${name}/van-gogh`, `https://${site}/`);
  const at = own ? site : repository!;
  const within = path.join("/");
  const folder = `https://${site}/${own ? "" : `${at}/`}${within && `${within}/`}`;
  // Its name and its folder say where it is, unless its files are on another branch.
  const there = `https://github.com/${name}/${at}`;
  const tree = `${there}/tree/${branch}${within && `/${within}`}`;
  const main = branch === "main";
  const kept = own
    ? within
      ? main
        ? `${name}/${within}`
        : tree
      : main
        ? `${folder}index.html`
        : `${there}/blob/${branch}/index.html`
    : within || !main
      ? tree
      : there;
  return {
    ok: true,
    place: {
      folder,
      github: {
        name,
        ...(given !== name && { given }),
        repository: at,
        branch,
        path: within,
      },
      ...(file && { file }),
      kept,
    },
    notes: [],
  };
}

/**
 * The place a person's words name: their GitHub username with a folder, or an address of
 * GitHub's or of the site it gives; or any other site's address, of a folder, or of a file
 * in one. What can hold no page, or is no one's, is said with what to give in its place.
 */
export function placeOf(given: unknown): Placed {
  const said =
    typeof given === "string" ? given.trim().replace(/^<(.*)>$/, "$1") : "";
  if (!said) return no(`Where the files will be is text. ${GIVEN}`);
  if (/^[\p{L}\p{M}'’.-]+(?: [\p{L}\p{M}'’.-]+)+$/u.test(said))
    return no(
      `\`${said.slice(0, 80)}\` reads as a full name. A username is the one in their profile's address, https://github.com/…. ${GIVEN}`,
    );
  if (/\s|[\u0000-\u001f\u007f<>"`\\]/.test(said) || said.length > 300)
    return no(`\`site\` is a name or an address, with no spaces. ${GIVEN}`);
  if (!/^https?:\/\//i.test(said)) {
    if (
      /^[a-z][a-z\d+.-]*:\/\/|^(?:mailto|javascript|data|file|blob):/i.test(
        said,
      )
    )
      return no(`That is no web address. ${GIVEN}`);
    const [first, ...rest] = said.replace(/^@/, "").split("/");
    if (!/[.:@]/.test(first)) {
      const path = rest.filter(Boolean);
      // Their website as GitHub writes a repository: `nulib/nulib.github.io/van-gogh`.
      if (path[0]?.toLowerCase() === siteOf(first).toLowerCase()) path.shift();
      const file = fileOff(path, FRONT_OR_DATA);
      if (A_FILE.test(path.at(-1) ?? "")) return aFile(path, `${first}/`);
      return onGitHub(first, path, file);
    }
    if (said.includes("@"))
      return no(`That is an email address, and no place on the web. ${GIVEN}`);
  }
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(said) ? said : `https://${said}`);
  } catch {
    return no(`That is no web address. ${GIVEN}`);
  }
  if (url.username || url.password)
    return no(
      "Leave the name and the password out of the address: it is where the files will be read, by anyone.",
    );
  const host = url.hostname.toLowerCase().replace(/^www\.(?=github\.com$)/, "");
  if (isNearby(host))
    return no(
      "Only their own computer or network answers at that address. Give the one the files will have online, or leave `site` out.",
    );
  if (NO_PAGES.test(host))
    return no(
      `That service can't put files like these online as a page. GitHub can, for free, and a link to the page goes anywhere. ${GIVEN}`,
    );
  const pieces = url.pathname.split("/").filter(Boolean);

  if (host === "github.com") {
    // Of an organization's own pages, `/orgs/nulib/repositories` say, its name alone.
    const [name, repository, view, ...within] = /^(?:orgs|users)$/i.test(
      pieces[0] ?? "",
    )
      ? pieces.slice(1, 2)
      : pieces;
    if (!name || GITHUBS.test(name))
      return no(`That is a page of GitHub's own, and no one's. ${GIVEN}`);
    // Its other pages, `…/settings/pages` say, are of the repository as a whole.
    const [branch, ...path] = /^(?:blob|edit|new|tree|upload)$/.test(view ?? "")
      ? within
      : [];
    const named = repository?.replace(/\.git$/, "");
    if (named && !PIECE.test(named))
      return no(`\`${named}\` is no repository's name. ${GIVEN}`);
    // A file's page there says its folder too: `…/blob/main/van-gogh/index.html`.
    const file = fileOff(path, /^(?:blob|edit)$/.test(view ?? "") ? /./ : /$^/);
    return onGitHub(name, path, {
      repository: named,
      branch: branch && PIECE.test(branch) ? branch : undefined,
      ...file,
    });
  }

  if (url.search)
    return no(
      `That address has a \`?\` in it, so it is a page some site writes, and no folder. ${GIVEN}`,
    );
  if (/%(?:2f|5c|[01][\da-f]|7f)/i.test(url.pathname))
    return no(`That address has a character in it no folder has. ${GIVEN}`);
  // A file's address names the folder it is in, and the annotations' own its name.
  const ended = url.pathname.endsWith("/");
  const { front, file } = fileOff(pieces, ended ? /$^/ : FRONT_OR_DATA);
  if (!ended && A_FILE.test(pieces.at(-1) ?? ""))
    return aFile(pieces, `${url.protocol}//${url.host}/`, "/");
  const [, name] = /^([a-z\d-]+)\.github\.io$/.exec(host) ?? [];
  if (name) {
    const placed = onGitHub(name, pieces, { front, file });
    if (!placed.ok) return placed;
    /*
     * A page's own address there is the same whether its folder is in their website or is
     * a repository by itself, as each was by the steps Clover's docs gave until 2027.
     */
    if (pieces.length) {
      const [repository, ...within] = pieces;
      placed.notes.push(
        `A page made by Clover's earlier steps is in a repository of its own. Have the user open https://github.com/${name}/${repository}${within.length ? `/tree/main/${within.join("/")}` : ""}: if their files are there, export again with that address as \`site\`.`,
      );
    }
    return placed;
  }

  const base = `${url.protocol}//${url.host}/${pieces.map((each) => `${each}/`).join("")}`;
  // The front page of a site, or of a person's own part of one: `/people/~ahalloran/`.
  const first = !pieces.length || /^(?:~|%7e)/i.test(pieces.at(-1)!);
  if (first && !front) return noFolder(`${base}van-gogh/`, base);
  return {
    ok: true,
    place: {
      folder: base,
      ...(file && { file }),
      kept: first ? `${base}index.html` : base,
    },
    notes:
      url.protocol === "http:"
        ? [
            "A page at a secure address (`https:`), Clover's among them, may not read a file at an `http:` one: give the `https:` address if the site has one.",
          ]
        : [],
  };
}

/** One thing to do, for whoever puts the files online: where, and what is pressed there. */
export interface Step {
  /** What it does, as its heading says it. */
  do: string;
  /** The page it is done on, or what it opens. */
  at?: string;
  says: string;
}

/** The most names a sentence says whole: of more, it says the first three. */
const MOST_NAMED = 8;

/**
 * Names as a sentence lists them, "index.html, annotations.json, and clover-layout.json";
 * or, of a set of annotations for each of eighty pages, the first three and how many more.
 */
export const listed = (names: readonly string[], left = names.length - 3) =>
  names.length > MOST_NAMED
    ? `${names.slice(0, 3).join(", ")}, and ${left} more`
    : names.length > 2
      ? `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`
      : names.join(" and ");

/** Where GitHub is told to keep a person's email address out of what they upload. */
export const EMAILS = "https://github.com/settings/emails";

/** GitHub's form for a new site, filled in but for its one switch: a public repository. */
export const newSite = (name: string) =>
  `https://github.com/new?${new URLSearchParams({
    name: siteOf(name),
    owner: name,
    visibility: "public",
  })}`;

/** GitHub's page to upload files to a folder, which it makes as they are saved. */
export const uploadTo = ({
  name,
  repository,
  branch,
  path,
}: NonNullable<Place["github"]>) =>
  `https://github.com/${name}/${repository}/upload/${branch}${path && `/${path}`}`;

/** What others open by an address of its own, before any other file: what a person made. */
export interface Share {
  /** What it is: "annotations", or the IIIF type of another resource. */
  what: string;
  /** Whether that other resource has annotations in it. */
  annotated?: boolean;
  /** Its own, or one each, for annotations in several files. */
  addresses: readonly string[];
  /** Clover's site, opened on the first, where it opens by itself. */
  open?: string;
}

/** What goes online, as its steps say it. */
export interface Going {
  /** The files to put there, by name. */
  files: readonly string[];
  /** Whether a page is among them. */
  page: boolean;
  /** Whether code of their own reads them there too, from an app at another address. */
  coded?: boolean;
  share?: Share;
}

/**
 * What a person does to put these files at their place, in order, and what they have then:
 * the page, and what is theirs to share by its own address (Mat, 2026-12-31: "we should
 * always make sure the annotation share is available to them"). In GitHub's own words for
 * what is pressed, as its site has them, with what stops a newcomer there: an email
 * address GitHub writes into every upload unless it is told not to (300 of 348 uploads
 * showed one, 2026-12-28 to 30), a form that ignores an owner who is someone else, an
 * upload page that is not there until the repository has a file, nor on a branch it has
 * not (of 292 websites made there from 2015 to 2023, 152 are on `master`), and a new page
 * that is "404" at first. Before any of it, the files are saved, by the names they go by
 * there: no step said so at first, and a browser names a second `index.html`
 * `index (1).html`. Where a page never opens, GitHub's setting for it is changed only
 * where nothing else is online from there: it says how the whole site is published.
 */
export function stepsFor(
  place: Place,
  { files, page, coded, share }: Going,
): Step[] {
  const { folder, github } = place;
  const names = listed(files);
  const what = files.length > 1 ? "files" : "file";
  const own = github?.repository === siteOf(github?.name ?? "");
  /** Said once, of the first thing opened there: GitHub takes a while to publish it. */
  const waits = (until: string) =>
    github
      ? ` Give it a minute or two, though GitHub says it can take ten: until then ${until}${
          own
            ? ""
            : ` If it never opens, and nothing else is online from this repository, go to its Settings, then Pages, choose Deploy from a branch, then ${github.branch}, and press Save.`
        }`
      : "";
  const steps: Step[] = [
    {
      do: `Save the ${what}`,
      says:
        files.length > 1
          ? `Save ${names} from your conversation to your computer, each under its own name. If your Downloads folder has older ones, move those out first, so that the new ones keep their names.`
          : `Save ${names} from your conversation to your computer, under that name. If your Downloads folder has an older one, move it out first, so that the new one keeps its name.`,
    },
  ];
  if (github && own)
    steps.push(
      {
        do: "Keep your email address private",
        at: EMAILS,
        says: "The first time only. Turn on Keep my email addresses private: without it, GitHub shows your address with everything you upload.",
      },
      {
        do: "Make your website on GitHub",
        at: newSite(github.name),
        says: `The first time only: every page you make goes in it, for anyone to see. Check that Owner is ${github.given ?? github.name}: if it is someone else, stop, and say who in your conversation. Then turn on Add README, which the next step needs, and press Create repository. If GitHub says it already exists, go on.`,
      },
    );
  steps.push(
    github
      ? {
          do: `Upload the ${what}`,
          at: uploadTo(github),
          says: `Press choose your files, and pick ${names}. Then press Commit changes, which is how GitHub says save. If it says uploads are disabled, sign in, and open this again.${
            own && github.branch === "main"
              ? " If it lists your website's files instead, say in your conversation the name on the button over them, such as master."
              : ""
          }`,
        }
      : {
          do: `Put the ${what} online`,
          says: `Put ${names} in the folder ${folder}, as you put other files there, or send ${files.length > 1 ? "them" : "it"} to whoever looks after the site. Anyone can read what is in it.`,
        },
  );
  if (page)
    steps.push({
      do: "Open your page",
      at: folder,
      says: `${folder} is the address to send people.${waits("it says 404, or shows the page as it was.")}`,
    });
  if (share) {
    const { what: shared, annotated, addresses, open } = share;
    const many = shared === "annotations";
    const several = addresses.length > 1;
    if (!github)
      steps.push({
        do: `Let other sites read the ${shared}`,
        says: [
          page && "Your page works without this.",
          `Other sites and viewers${open ? NEXT_OPENS : ""} can open the ${shared} only once the server lets them: ask whoever runs it to send \`Access-Control-Allow-Origin: *\` with the files in that folder.`,
          coded &&
            "So can an app of your own at any other address, your own computer's included.",
        ]
          .filter(Boolean)
          .join(" "),
      });
    steps.push({
      do: SHARE + shared,
      ...(open && { at: open }),
      says: `${many ? "Their" : "Its"} own ${several ? "addresses are" : "address is"} ${listed(addresses)}, ${annotated ? "with the annotations in it, " : ""}for other sites and viewers to read.${open ? ` This opens ${several ? "the first" : many ? "them" : "it"} in Clover.` : ""}${page ? "" : waits(open ? NOT_OPEN : NOT_THERE)}`,
    });
  }
  return steps;
}

/** How the step that shares what a person made is headed, before what that is. */
const SHARE = "Share the ";
/** What the steps say of a link there, which opens it in Clover. */
const NEXT_OPENS = ", and the link in the next step,";
const OPENS = / This opens (?:the first|them|it) in Clover\./;
/** What is seen until it is online: in Clover, by that link, or else at its own address. */
const NOT_OPEN = 'Clover says "Error loading resource."';
const NOT_THERE = "it says 404.";

/**
 * The same steps with no such link, where Clover's own site could not read the work that
 * what is shared is on, which only a server can tell (`closed.ts` there). Its address is
 * said all the same, for others to read.
 */
export const unopened = (steps: readonly Step[]): Step[] =>
  steps.map(({ do: does, at, says }) => ({
    do: does,
    ...(at && !does.startsWith(SHARE) && { at }),
    says: says
      .replace(NEXT_OPENS, "")
      .replace(OPENS, "")
      .replace(NOT_OPEN, NOT_THERE),
  }));
