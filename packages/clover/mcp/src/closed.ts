/*
 * Whether a page on another site can read a work's record. A conversation shows a record
 * its server read; a page Clover exports has no server, and a browser gives it only what
 * the record's own site lets others read (CORS). So an export says where that is refused,
 * or the page opens on an error and nobody was told.
 *
 * What a site says of its record is all a server can ask, and one that answers a server may
 * still stop a browser: the Art Institute of Chicago's record is open to every site, and
 * the bot check before it refused it to two browsers here (2026-12-30). So a page is also
 * said to be worth opening once where it will be (`index.html`'s `about`,
 * `docs/lib/compose/export.ts`).
 */
import {
  type Issue,
  type Layout,
  type Step,
  aboutKept,
  addressSaid,
  annotationsGiven,
  decodeContentState,
  isUntilOnline,
  layoutGiven,
  onlyNamed,
  placeOf,
  toTry,
  unlinked,
  unnamed,
  unopened,
  unsent,
  wholeOf,
  worksGiven,
  worksRead,
} from "./engine";

/** A site no work is on, named as a browser names the page that asks. */
const ELSEWHERE = "https://example.org";

/** How long a record's site is given to answer: the files are written either way. */
export const CLOSED_WAIT = 6_000;

/**
 * How many addresses are asked for at the most. What is at one may name thousands more, on
 * as many sites, and whoever wrote it would have the server for everyone ask them all: a
 * call of 74 bytes asked for 10,539, and one of 215 took 21 seconds of its processor
 * (2027-01-01). It is more than a preview shows, a Collection of 20 or a story of 13, with
 * the annotations beside them.
 */
export const MOST_ASKED = 24;

/**
 * What a record's site answers a page that would read it: that it may, may not, or may
 * there alone (`own`, the page's own site); that none is there; or that it gave Clover's
 * server none (`refused`), and may a browser.
 */
type Said = "open" | "closed" | "own" | "gone" | "refused";

/** The same, where it answered; and the works that what is there is on, if annotations. */
interface Answer {
  said?: Said;
  on: string[];
}

/** How much of what is at an address is read, in characters, where that is annotations. */
const MOST_READ = 1_000_000;

/** A resource's `type`, as its JSON says it, and more than one is long. */
const TYPED = /"@?type"\s*:\s*"(?:sc:)?(\w+)"/;
const TYPED_MOST = 60;

/**
 * The works that annotations at an address are on, which a page of them opens, and nothing
 * of anything else, whose first `type` says so: a Manifest is let go as soon as that has
 * come. Named by their address alone, annotations on a work its museum keeps to itself had
 * a link for anyone, and steps to a page that opens on an error (2027-01-01).
 */
async function worksUnder(response: Response): Promise<string[]> {
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let last = "";
  let type: string | undefined;
  try {
    while (reader && text.length <= MOST_READ) {
      const { done, value } = await reader.read();
      const part = decoder.decode(value, { stream: !done });
      text += part;
      // Each piece is searched once, with the end of the one before, however small they are.
      last += part;
      type ??= TYPED.exec(last)?.[1];
      last = last.slice(-TYPED_MOST);
      if (type && !type.startsWith("Annotation")) return [];
      if (done) return type ? worksRead({ resource: text }) : [];
    }
  } catch {
    // What could not be read is as it was: nothing is said of it.
  } finally {
    await reader?.cancel().catch(() => undefined);
  }
  return [];
}

/**
 * What the record's site answers a page at `origin`. Nothing where it did not answer, or
 * could not just then.
 */
async function askedFrom(
  origin: string,
  address: string,
  fetch: typeof globalThis.fetch,
  signal: AbortSignal,
): Promise<Answer> {
  try {
    const response = await fetch(address, { headers: { origin }, signal });
    const lets = (
      response.headers.get("access-control-allow-origin") ?? ""
    ).trim();
    const { status, ok } = response;
    const said: Said | undefined = ok
      ? lets === "*" || lets === origin
        ? "open"
        : "closed"
      : status === 404 || status === 410
        ? "gone"
        : status === 401 || status === 403
          ? "refused"
          : undefined;
    const on = ok ? await worksUnder(response) : [];
    await response.body?.cancel().catch(() => undefined);
    return { said, on };
  } catch {
    return { on: [] };
  }
}

/**
 * What it answers this page: as any other site's, and, only where that is refused, as the
 * page's own (`website`), as a library's may let its own website read its records. That is
 * never a GitHub site's, whose address is a person's username: it is told to nobody. A page
 * reads what is on its own site, whoever else that lets.
 */
async function answerOf(
  address: string,
  website: string | undefined,
  fetch: typeof globalThis.fetch,
  signal: AbortSignal,
): Promise<Answer> {
  const answer = await askedFrom(ELSEWHERE, address, fetch, signal);
  const { said } = answer;
  if ((said !== "closed" && said !== "refused") || !website) return answer;
  const isThere = new URL(address).origin === website;
  if (isThere && said === "closed") return { ...answer, said: "own" };
  const own = await askedFrom(website, address, fetch, signal);
  return own.said === "open" || (isThere && own.said === "closed")
    ? { ...own, said: "own" }
    : answer;
}

const siteOf = (address: string) => new URL(address).origin;

/** The first of them for each key: for each site, whose rule is for all it has. */
const firstBy = (
  addresses: readonly string[],
  keyOf: (address: string) => string = siteOf,
) => {
  const found = new Map<string, string>();
  for (const each of addresses) {
    const key = keyOf(each);
    if (!found.has(key)) found.set(key, each);
  }
  return [...found.values()];
};

/**
 * What a page reads as it opens, or goes on to, as far as its sites are to be asked. Each
 * work the layout names itself (`worksGiven`), as one may be gone and the next there: of a
 * story's three on one site only the last was asked for, and nothing was said where the one
 * it opens on was gone (2027-01-01). One for each site of those that what it holds names
 * (`worksRead`), as a gallery has many. And the annotations beside them that it reads at an
 * address (`marks`). One on the page's own site (`site`) is asked for too, as a link opens
 * it from Clover's: but on GitHub's, which lets any site read, and what goes there with the
 * page, which is not there to ask for yet. `shows`, whether the page has a work whatever
 * those sites say: one there, or one it holds whole.
 */
function readBy(input: unknown) {
  const layout = layoutGiven(input);
  const placed = placeOf(layout.site);
  const { folder, github } = placed.ok
    ? placed.place
    : { folder: undefined, github: undefined };
  const own = folder && new URL(folder).origin;
  const isOwn = (work: string) => new URL(work).origin === own;
  const isAsked = (each: string) =>
    !isOwn(each) || !(github || each.startsWith(folder!));
  const beside: unknown[] = Array.isArray(layout.resources)
    ? layout.resources
    : [];
  const named = new Set(
    worksGiven(layout).flatMap((resource) => {
      const [work, ...more] = worksRead({ resource });
      return work && !more.length ? [work] : [];
    }),
  );
  const read = worksRead(layout);
  const given = annotationsGiven(layout as unknown as Layout);
  const held = [layout.resource, ...beside].some((each) => {
    const whole = wholeOf(each);
    return /Manifest|Canvas|\bimage\b/i.test(
      JSON.stringify([whole?.type ?? whole?.["@type"] ?? whole?.protocol]),
    );
  });
  return {
    website: github ? undefined : own,
    read,
    isItsOwn: (work: string) => named.has(work),
    /** Of some works, those to ask for. */
    asking: (works: readonly string[]) =>
      firstBy(works.filter(isAsked), (work) =>
        named.has(work) ? work : siteOf(work),
      ),
    marks: [
      ...new Set(
        given.flatMap((each) => worksRead({ resource: onlyNamed(each) })),
      ),
    ].filter(isAsked),
    /** The works that annotations of this address, given whole, are on. */
    under: (address: string) =>
      [layout.resource, ...beside, ...given]
        .map(wholeOf)
        .filter((whole) => (whole?.id ?? whole?.["@id"]) === address)
        .flatMap((resource) => worksRead({ resource })),
    shows: read.some(isOwn) || held,
  };
}

/** What Clover's own site may not read, and so no link opens: there or anywhere, or but there. */
const SHUT = /^(?:closed|own)$/;

/**
 * What those sites answer, and so what opens nothing: of the page's works, of the
 * annotations it reads beside them, and of what its links alone open (`opens`, the works
 * that one to send now does, and one that shares what the page holds; and `named`, the
 * address that a person's annotations have already).
 */
async function askedOf(
  input: unknown,
  { opens, named }: { opens: readonly string[]; named?: string },
  fetch: typeof globalThis.fetch,
  signal?: AbortSignal,
) {
  const { website, read, isItsOwn, asking, marks, under, shows } =
    readBy(input);
  const wait = AbortSignal.timeout(CLOSED_WAIT);
  const until = signal ? AbortSignal.any([signal, wait]) : wait;
  const answers = new Map<string, Answer>();
  const left = (addresses: readonly string[]) =>
    [...new Set(addresses)].filter((each) => !answers.has(each));
  const ask = async (addresses: readonly string[]) => {
    const asked = left(addresses).slice(0, MOST_ASKED - answers.size);
    const said = await Promise.all(
      asked.map((each) => answerOf(each, website, fetch, until)),
    );
    asked.forEach((each, at) => answers.set(each, said[at]));
  };
  const first = asking(read);
  // The works the layout names itself, then the annotations, as a gallery has many works.
  await ask([
    ...(named ? [named] : []),
    ...first.filter(isItsOwn),
    ...marks,
    ...first,
  ]);
  /** What the page reads at an address: of annotations it may, the works they are on. */
  const openedAt = (address: string) => {
    const { said, on = [] } = answers.get(address) ?? {};
    if (said === "own") return [address, ...on];
    return said === "open" && on.length ? on : [address];
  };
  /** With each asked for already, as its site's first may be another, under annotations. */
  const works = [
    ...new Set([
      ...asking(first.flatMap(openedAt)),
      ...first.filter((each) => openedAt(each).includes(each)),
    ]),
  ];
  const theirs = named ? under(named) : [];
  /** What only a link opens: of a site asked for already, one may still not be there. */
  const beyond = left(asking([...opens, ...theirs])).filter(
    (each) => !works.includes(each),
  );
  const all = [...works, ...beyond];
  await ask(all);

  /**
   * What each site said of the first of its works that is there: its rule for them, which
   * annotations there (`on`) may not share.
   */
  const rules = new Map<string, Said>();
  for (const each of all) {
    const { said, on = [] } = answers.get(each) ?? {};
    if (said && said !== "gone" && !on.length && !rules.has(siteOf(each)))
      rules.set(siteOf(each), said);
  }
  /** What its site said of a work, or else of another there. */
  const saidOf = (work: string) =>
    answers.has(work) ? answers.get(work)!.said : rules.get(siteOf(work));
  const among = (addresses: readonly string[], said: RegExp) =>
    addresses.filter((each) => said.test(saidOf(each) ?? ""));
  /** What a link to these opens, and goes on to, on Clover's own site. */
  const linkedBy = (addresses: readonly string[]) =>
    addresses.flatMap((each) =>
      among([each], SHUT).length ? [each] : openedAt(each),
    );
  /** What that site may not read of it. */
  const shutOf = (addresses: readonly string[]) =>
    among(linkedBy(addresses), SHUT);
  /** The first of it, where it is that: the link opens there, and so on an error. */
  const lostOf = (addresses: readonly string[]) =>
    among(linkedBy(addresses).slice(0, 1), SHUT);
  const shut = among(works, /^closed$/);
  const gone = among(works, /^gone$/);
  const isNamedRead = !named || !among([named], /^(?:closed|own|gone)$/).length;
  /** How many there was no room to ask for. */
  const unasked = left([...marks, ...first, ...all]).length;
  return {
    closed: firstBy(shut),
    own: firstBy(among(works, /^own$/)),
    gone,
    /** Those that gave Clover's server none, and what only a link opens and is not there. */
    refused: [...firstBy(among(all, /^refused$/)), ...among(beyond, /^gone$/)],
    unasked,
    /** Whether that is all the page has: works whose sites let no other read them. */
    none: !shows && works.length > 0 && shut.length === works.length,
    /** The annotations it reads at an address, and may not have. */
    unseen: among(
      marks.filter((each) => answers.has(each)),
      /^(?:closed|gone|refused)$/,
    ),
    /** The works that only a link opens, and may not. */
    beyond: firstBy(among(all, SHUT)).filter((each) => beyond.includes(each)),
    /** Those that a link of their own would open on an error. */
    linkless: [...gone, ...first.filter((each) => lostOf([each]).length)],
    /** Whether the annotations that have an address can be read there, and opened from it. */
    isNamedRead,
    isNamedOpen: isNamedRead && !lostOf(theirs).length,
    saidOf,
    shutOf,
    lostOf,
  };
}

/** An export, as far as what its works' sites refuse changes it. */
interface Exported {
  ok?: unknown;
  issues?: Issue[];
  notes?: Issue[];
  online?: unknown;
  files?: { path?: string; about?: string; content?: string }[];
}

/** What an export says of going online, as far as it has links that open Clover's site. */
interface Links {
  open?: string;
  steps?: Step[];
  addresses?: Record<string, string>;
}

/** What a link opens on Clover's site: an address, or the annotations or the place it carries. */
const openedBy = (link: string) => {
  const opened = new URL(link).searchParams.get("iiif-content");
  return (opened && decodeContentState(opened)) || opened;
};

/** What is said of a link to a work its site keeps to itself, or has nothing of. */
const linkTo = (work: string, said: Said): Issue => ({
  level: said === "refused" ? "note" : "error",
  at: "resource",
  says:
    said === "closed"
      ? `${new URL(work).origin} lets no other site read its record, so a link to it opens on "Error loading resource." The conversation shows it because Clover's server reads it. Give the user the address of the work's own page to send.`
      : said === "own"
        ? `${new URL(work).origin} lets the page's own site read its record, and no other, so a link to it, which opens on Clover's site, says "Error loading resource." Give the user the page's address to send in its place, or the work's own page.`
        : said === "gone"
          ? `Nothing is at ${new URL(work).href}, its site answered, so a link to it opens on "Error loading resource." Check that address with the user before they send it.`
          : `${new URL(work).origin} gave Clover's server no record, which may be only a check on servers. ${OPEN_FIRST}`,
});
/**
 * Two of three that did so to Clover's server opened for anyone in a browser, and the third
 * on an error, from a link said to open for anyone (2027-01-01): only a browser can tell, so
 * no more is claimed.
 */
const OPEN_FIRST =
  'Have the user open the page, or the link, once before they send it: if it says "Error loading resource.", they send the address of the work\'s own page in its place.';

/**
 * What is said of annotations a page reads at an address that gives it none: it shows its
 * work without them, and says nothing (2027-01-01).
 */
const markedAt = (address: string, said: Said | undefined): Issue => ({
  level: "note",
  at: "annotations",
  says:
    said === "gone"
      ? `Nothing is at ${address}, its site answered, so a page that reads annotations there shows none of them, and says nothing of it. Check that address with the user before they publish it.`
      : said === "refused"
        ? `${gaveNone(address)} Have the user open the page once before they send it: where it shows none of them, it says nothing of it.`
        : `${closedTo(address)}, so a page that reads them there shows none of them, and says nothing of it. The conversation shows them because Clover's server reads them. Give their JSON in place of that address, and the page holds them, or ${LET_OTHERS}`,
});
const closedTo = (address: string) =>
  `${new URL(address).origin} lets no other site read the annotations at ${address}`;
const gaveNone = (address: string) =>
  `${new URL(address).origin} gave Clover's server none of the annotations at ${address}, which may be only a check on servers.`;
const LET_OTHERS =
  "have whoever runs that site let others read them: it sends `Access-Control-Allow-Origin: *` with them.";

/**
 * What is said where there are more addresses than are asked for. A page opens on the first
 * of its works, which was asked for, so it is each of them that is to be opened.
 */
const notAsked = (count: number): Issue => ({
  level: "note",
  at: "resource",
  says: `Clover's server asks for ${MOST_ASKED} addresses at the most in one call, and had no room for ${count} more. A work at one of those may open on "Error loading resource.", and annotations there may not show. Have the user open every work in the page, or from the link, once before they send it.`,
});

/** And of a person's own, which an answer sends by that address, or would have. */
const namedAt = (address: string, said?: Said): Issue[] => {
  const says =
    said === "closed"
      ? `${closedTo(address)}, so nobody can open them from there, in Clover or in a Manifest of their own. To share them by it, ${LET_OTHERS}`
      : said === "refused" &&
        `${gaveNone(address)} Have the user open them from there in Clover once before they send that address.`;
  return says ? [{ level: "note", at: "annotations", says }] : [];
};

/**
 * An export with the works said, before anything else, whose sites keep their records to
 * themselves. Where that is all a page has, it would open online on nothing but an error,
 * and so would a link to its annotations: the steps to put it there are left out, the link,
 * and what the notes and the files say of them. `online: false` says so to the app, which
 * asks for no place to put them either (`files.ts`). One that does not hold is as it was,
 * but where it is refused a link until it is online: a person asked for a GitHub username
 * for two prints that their museum keeps to itself was told only then that they could go
 * nowhere. A link opens on Clover's own site, so where that may not read what it opens, it
 * alone is left out: annotations on the one of two prints that is closed had a link to send
 * to anyone, and so had a record for its library's own page alone (all 2027-01-01). What it
 * opens is the first work of what it holds, and it goes on from there: where a later one is
 * closed it stays, to be tried first, and that one is said (2027-01-02).
 */
export async function closedSaid<T extends Exported>(
  answer: T,
  input: unknown,
  fetch: typeof globalThis.fetch,
  signal?: AbortSignal,
): Promise<T | { ok: false; issues: Issue[] }> {
  const { issues = [], online, notes = [], files = [] } = answer;
  const isRefused = answer.ok === false;
  if (isRefused && !issues.some(({ says }) => isUntilOnline(says)))
    return answer;
  const { open, steps, addresses } = (online || {}) as Links;
  /** The works that a link opens now, and the one in the steps, once what it names is online. */
  const opens = worksRead({ resource: open && openedBy(open) });
  const shared = steps?.flatMap(({ at }) => (at && openedBy(at)) || [])[0];
  const sharing = worksRead({
    resource:
      shared &&
      files.find(({ path = "" }) => addresses?.[path] === shared)?.content,
  });
  const named: string | undefined = (isRefused ? issues : notes).flatMap(
    ({ says }) => addressSaid(says) ?? [],
  )[0];
  const {
    closed,
    own,
    gone,
    refused,
    unasked,
    none,
    unseen,
    beyond,
    linkless,
    isNamedRead,
    isNamedOpen,
    saidOf,
    shutOf,
    lostOf,
  } = await askedOf(
    input,
    { opens: [...opens, ...sharing], named },
    fetch,
    signal,
  );
  const linked = (work: string) => linkTo(work, saidOf(work)!);
  const noted = (work: string): Issue => ({ ...linked(work), level: "note" });
  const more = unasked ? [notAsked(unasked)] : [];

  // A link that opens it now would open on the error too (2026-12-31).
  const shut = none ? closed : lostOf(opens);
  const isUnsent = open !== undefined && shut.length > 0;
  const isUnopened = lostOf(sharing).length > 0;
  const said = [...closed, ...own, ...gone, ...refused];
  const addressed = named ? namedAt(named, saidOf(named)) : [];
  if (
    ![...said, ...unseen, ...beyond, ...addressed].length &&
    !unasked &&
    isNamedOpen
  )
    return answer;

  // No link is given to what none would open, whatever else the answer has.
  const without = ({ says, ...each }: Issue): Issue => ({
    ...each,
    says: isNamedOpen
      ? unlinked(says, linkless)
      : unnamed(unlinked(says, linkless), named!, isNamedRead),
  });
  if (isRefused)
    return {
      ok: false,
      issues: none
        ? [
            ...closed.map(linked),
            ...issues.filter(({ says }) => !isUntilOnline(says)),
          ]
        : [
            ...issues.map(without),
            ...[...said, ...beyond].map(linked),
            ...addressed,
            ...more,
          ],
    };
  // Asked for by itself, there is nothing left to give.
  if (isUnsent && !files.length) return { ok: false, issues: shut.map(linked) };
  const links: Links = {
    ...(online as Links),
    ...(isUnsent && { open: undefined }),
    ...(isUnopened && { steps: unopened(steps!) }),
  };
  const told = notes.map(without);
  const isLeftOut =
    isUnsent ||
    isUnopened ||
    told.some(({ says }, at) => says !== notes[at].says);
  /** Whether the link, where it stays, goes on to what it can't open. */
  const isPartly = shutOf(opens).length > 0;
  const left =
    none && online && open === undefined
      ? "how to put it online"
      : (isUnsent || isUnopened) && "the link that would open it";
  // Before the notes, and those before the files, as a long answer is cut at its end.
  return {
    ...("ok" in answer && { ok: answer.ok }),
    ...(none && { online: false }),
    ...answer,
    ...(none
      ? { online: false }
      : (isUnsent || isUnopened) && {
          online: links.open || links.steps ? links : undefined,
        }),
    notes: [
      ...closed.map(
        (work): Issue => ({
          level: "note",
          at: "resource",
          says: `${new URL(work).origin} lets no other site read its record, so a page with it opens on "Error loading resource." The conversation shows it because Clover's server reads it. Tell the user before they publish: link to the work's own page, or use a copy of the record and its images from a site that allows it.${left ? ` So this answer leaves out ${left}.` : ""}`,
        }),
      ),
      ...(isLeftOut || shutOf([...opens, ...sharing]).length ? own : []).map(
        noted,
      ),
      ...beyond.map(noted),
      ...gone.map(
        (work): Issue => ({
          level: "note",
          at: "resource",
          says: `Nothing is at ${new URL(work).href}, its site answered, so a page with it opens on "Error loading resource." Check that address with the user before they publish it or send a link.`,
        }),
      ),
      ...refused.map(noted),
      ...(none ? [] : more),
      ...(none ? [] : unseen.map((each) => markedAt(each, saidOf(each)))),
      ...addressed,
      ...(none
        ? notes.filter(({ at }) => at !== "site")
        : told
            .map(({ says, ...each }) => ({
              ...each,
              says: isUnsent
                ? unsent(says)
                : gone.length || refused.length || unasked || isPartly
                  ? toTry(says)
                  : says,
            }))
            .filter(({ says }) => says)),
    ],
    ...(none &&
      answer.files && {
        files: files.map((file) =>
          file.about ? { ...file, about: aboutKept(file.about) } : file,
        ),
      }),
  };
}
