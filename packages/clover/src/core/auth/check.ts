/**
 * IIIF Authorization Flow 2.0's algorithm, once for each probe on the page: ask the probe
 * with no token, then with each token held for it, then try its access services in turn
 * (external, kiosk, then active), until the probe says the resource would answer or there
 * is nothing left to try. The gate of every Body that shows a resource under the probe
 * watches it, each told where it stands.
 *
 * Tokens are kept in memory for the page and never stored, one for each token service, so
 * access granted through an access service is granted to every probe that uses it:
 * Wellcome's book of 42 pages asks once. Before an active service's page is offered, its
 * token service is asked quietly, so a user who has been through that page before (a
 * cookie from an earlier visit) is not asked again; a user who logs out is asked again
 * before any token is.
 *
 * A picture of an image under a probe that no Body shows (Document's other pages,
 * `watchThumbnail`) has a quiet check: its probe is asked only with a token the page holds
 * for it, now and as one is had, or with none where a probe of the same access services
 * let the user in with none, never the user, nor an access service's page. So a book of
 * many pages asks nothing for its pictures until the user is let in to one of them.
 *
 * A probe's `location` (for a 30x) and `substitute` (shown while access is not granted)
 * are not followed yet: the resource waits for access.
 *
 * @see https://iiif.io/api/auth/2.0/#authorization-flow-algorithm
 */

import type { CloverRequest } from "../request";
import type { LanguageMapLike } from "../value";
import { setAccess } from "./access";
import { askAwaiting, askedAgain } from "./awaiting";
import { type AccessService, type Probe, describeProbe } from "./describe";
import {
  type ProbeResult,
  type TokenAnswer,
  TOKEN_WAIT,
  openAccess,
  openLogout,
  requestToken,
  runProbe,
  untilBack,
} from "./flow";
import type { ProbeEntry } from "./probes";

/** Words that say why access was not granted. */
export interface Failure {
  heading?: LanguageMapLike;
  note?: LanguageMapLike;
}

export type ProbeState =
  /** Being asked, before anything is known: the Body waits. */
  | { kind: "checking" }
  /** The resource would answer. `service`: the access service whose token granted it. */
  | { kind: "granted"; credentials: boolean; service?: AccessService }
  /**
   * The user's call: an access service to open, with why the last try failed. `stage`:
   * `ready` to open; `waiting` while its tab is open; `checking` as the user comes back.
   * `blocked`: the browser did not open its tab.
   */
  | {
      kind: "prompt";
      service: AccessService;
      stage: "ready" | "waiting" | "checking";
      failure?: Failure;
      blocked?: boolean;
    }
  /** Nothing is left to try. */
  | { kind: "denied"; failure?: Failure };

type Listener = (state: ProbeState) => void;

interface Check {
  probe: Probe;
  request?: CloverRequest;
  state: ProbeState;
  listeners: Set<Listener>;
  /**
   * The resources it guards (an image service's address, or an image's), told where they
   * stand (`access.ts`) as it changes, watched or not: a Body that shows one later finds
   * it as the check left it, a logout too.
   */
  addresses: Set<string>;
  /** The run in progress, to cancel. */
  run?: AbortController;
  /**
   * A picture's alone (`awaitPicture`), which no Body has watched: asked only quietly,
   * never in full, until one does.
   */
  quiet?: boolean;
}

interface Session {
  token: string;
  expires: number;
  timer?: ReturnType<typeof setTimeout>;
}

const checks = new Map<string, Check>();
/** Tokens held, by their token service. */
const sessions = new Map<string, Session>();
/** Token services the user logged out of: asked again only once the user opens access. */
const loggedOut = new Set<string>();

/** How long a token service asked quietly has, before the user is asked instead. */
const QUIET_WAIT = 4_000;
/** A token is taken to expire this long before it says, so no probe refuses it. */
const EARLY = 10_000;
/** The longest a timer waits (about 24 days); a token that lives longer is not timed. */
const LONGEST = 2 ** 31 - 1;

/** Where an address stands, by its check's state. */
const accessOf = (state: ProbeState) =>
  state.kind === "granted"
    ? { granted: true, credentials: state.credentials }
    : { granted: false, credentials: false };

function set(check: Check, state: ProbeState): void {
  check.state = state;
  for (const address of check.addresses) setAccess(address, accessOf(state));
  for (const listener of [...check.listeners]) listener(state);
}

const isAbort = (error: unknown) =>
  (error as Error | null)?.name === "AbortError";

const abortError = () => new DOMException("Aborted", "AbortError");

const usesToken = (probe: Probe, tokenId: string) =>
  probe.access.some((service) => service.token.id === tokenId);

/** Two probes share an access service, by the token service each names. */
const shares = (probe: Probe, other: Probe) =>
  other.access.some((service) => usesToken(probe, service.token.id));

/**
 * A probe of the same access services let the user in with no token (an address the
 * provider knows): so a picture's is asked with none too.
 */
const openTo = (probe: Probe) =>
  [...checks.values()].some(
    ({ quiet, state, probe: other }) =>
      !quiet &&
      state.kind === "granted" &&
      !state.credentials &&
      shares(probe, other),
  );

/** The tokens held for a probe: those of its access services' token services. */
function heldTokens(probe: Probe) {
  const now = Date.now();
  return probe.access.flatMap((service) => {
    const session = sessions.get(service.token.id);
    return session && session.expires > now
      ? [{ token: session.token, service }]
      : [];
  });
}

/** Why a probe said no: in its answer's words, else in its own defaults. */
const probeFailure = (result: ProbeResult, probe: Probe): Failure =>
  result.heading || result.note
    ? { heading: result.heading, note: result.note }
    : { heading: probe.errorHeading, note: probe.errorNote };

/** Why a token service gave no token: in its answer's words, else in its defaults. */
function tokenFailure(answer: TokenAnswer, service: AccessService): Failure {
  const said = "error" in answer ? answer : undefined;
  return said?.heading || said?.note
    ? { heading: said.heading, note: said.note }
    : { heading: service.token.errorHeading, note: service.token.errorNote };
}

function grant(
  check: Check,
  credentials: boolean,
  service?: AccessService,
): void {
  check.run?.abort();
  check.run = undefined;
  set(check, { kind: "granted", credentials, service });
  // Let in with no token: a picture's of the same access services is asked with none.
  if (!credentials && !check.quiet)
    for (const other of checks.values())
      if (
        other.quiet &&
        other.state.kind !== "granted" &&
        shares(other.probe, check.probe)
      )
        void tryHeld(other, true);
}

/**
 * A held token's life is over: the probes it granted are asked again, quietly. A picture's
 * keeps its image meanwhile, then is asked with the token they had, else let go: never
 * granted by a token the page no longer holds.
 */
function expire(tokenId: string): void {
  sessions.delete(tokenId);
  const runs: Promise<void>[] = [];
  const pictures: Check[] = [];
  for (const check of checks.values())
    if (
      check.state.kind === "granted" &&
      check.state.service?.token.id === tokenId
    ) {
      if (check.quiet) pictures.push(check);
      else runs.push(run(check, { quietly: true }));
    }
  if (pictures.length)
    void Promise.all(runs).then(() => {
      for (const check of pictures) {
        const was = check.state;
        if (was.kind !== "granted" || was.service?.token.id !== tokenId)
          continue;
        void tryHeld(check).then(() => {
          if (check.state === was) set(check, { kind: "checking" });
        });
      }
    });
}

/**
 * Hold a token for its token service, and ask every other probe that service serves,
 * which waits on the user or for a picture, again with it.
 */
function keep(
  service: AccessService,
  answer: { accessToken: string; expiresIn?: number },
  from: Check,
): void {
  const tokenId = service.token.id;
  const old = sessions.get(tokenId);
  if (old?.timer) clearTimeout(old.timer);
  const life = answer.expiresIn
    ? Math.max(0, answer.expiresIn * 1000 - EARLY)
    : Infinity;
  const session: Session = {
    token: answer.accessToken,
    expires: Date.now() + life,
  };
  if (life < LONGEST) session.timer = setTimeout(() => expire(tokenId), life);
  sessions.set(tokenId, session);
  loggedOut.delete(tokenId);
  for (const other of checks.values())
    if (
      other !== from &&
      (other.quiet
        ? other.state.kind !== "granted"
        : other.state.kind === "prompt" || other.state.kind === "denied") &&
      usesToken(other.probe, tokenId)
    )
      void tryHeld(other);
}

/**
 * Ask a probe with the tokens held for it, leaving where it stands unless one works: a
 * token let go meanwhile (a logout) grants nothing. `open`: with no token first. What waits
 * for a picture under it waits for this answer.
 */
function tryHeld(check: Check, open = false): Promise<void> {
  const answer = askHeld(check, open);
  for (const address of check.addresses) askedAgain(address, answer);
  return answer;
}

async function askHeld(check: Check, open: boolean): Promise<void> {
  const { probe, request } = check;
  if (open) {
    const result = await runProbe(probe.id, undefined, request).catch(
      () => null,
    );
    if (result?.status === 200) return grant(check, false);
  }
  for (const { token, service } of heldTokens(probe)) {
    const result = await runProbe(probe.id, token, request).catch(() => null);
    if (
      result?.status === 200 &&
      sessions.get(service.token.id)?.token === token
    )
      return grant(check, true, service);
  }
}

/**
 * A picture of an image under a probe waits for access to it (`awaitAccess`): its probe
 * has a check, a quiet one where no Body has asked for it, asked at once with what the
 * page holds for it, and again as a token is had (`keep`).
 */
function awaitPicture(
  address: string,
  probes: ProbeEntry[],
  request?: CloverRequest,
): Promise<void> | void {
  const [entry] = probes;
  if (!entry) return;
  let check = checks.get(entry.id);
  if (!check) {
    check = {
      probe: describeProbe(entry),
      request,
      state: { kind: "checking" },
      listeners: new Set(),
      addresses: new Set(),
      quiet: true,
    };
    checks.set(entry.id, check);
  }
  if (!check.addresses.has(address)) {
    check.addresses.add(address);
    setAccess(address, accessOf(check.state));
  }
  if (check.quiet && check.state.kind !== "granted")
    return tryHeld(check, openTo(check.probe));
}

/** The pictures waiting are asked about from the first probe a Body watches. */
let asking = false;

/**
 * Ask an access service's token service for a token, then the probe with it: `true` where
 * the probe grants access, else why not.
 */
async function attempt(
  check: Check,
  service: AccessService,
  signal: AbortSignal,
  wait = TOKEN_WAIT,
): Promise<true | Failure> {
  const answer = await requestToken(service.token, { signal, wait });
  if (signal.aborted) throw abortError();
  if (!("accessToken" in answer)) return tokenFailure(answer, service);
  keep(service, answer, check);
  const result = await runProbe(
    check.probe.id,
    answer.accessToken,
    check.request,
    signal,
  );
  if (result.status === 200) {
    grant(check, true, service);
    return true;
  }
  return probeFailure(result, check.probe);
}

/**
 * The algorithm, from the start. `quietly`, where access is granted already (a token's
 * life over), the probe keeps where it stands until the end.
 */
async function run(
  check: Check,
  { quietly = false }: { quietly?: boolean } = {},
): Promise<void> {
  check.run?.abort();
  const control = new AbortController();
  check.run = control;
  const { signal } = control;
  const { probe, request } = check;
  if (!quietly) set(check, { kind: "checking" });
  try {
    const first = await runProbe(probe.id, undefined, request, signal);
    if (first.status === 200) return grant(check, false);
    for (const { token, service } of heldTokens(probe)) {
      const result = await runProbe(probe.id, token, request, signal);
      if (result.status === 200) return grant(check, true, service);
    }
    let failure = probeFailure(first, probe);
    for (const service of probe.access) {
      if (service.profile === "active") {
        // Its token service first: a user who has been through its page has its cookie.
        if (!loggedOut.has(service.token.id)) {
          const outcome = await attempt(check, service, signal, QUIET_WAIT);
          if (outcome === true) return;
        }
        // Then the user's call, its words first: why a try failed shows after one.
        return set(check, { kind: "prompt", service, stage: "ready" });
      }
      if (service.profile === "kiosk") {
        // Opened at once, with no press: a browser that blocks it leaves it to the user.
        const opened = openAccess(service.id!);
        if (!opened)
          return set(check, {
            kind: "prompt",
            service,
            stage: "ready",
            blocked: true,
          });
        await untilBack(opened, signal);
        if (signal.aborted) return;
      }
      const outcome = await attempt(check, service, signal);
      if (outcome === true) return;
      failure = outcome;
    }
    set(check, { kind: "denied", failure });
  } catch (error) {
    if (!isAbort(error)) set(check, { kind: "denied" });
  } finally {
    if (check.run === control) check.run = undefined;
  }
}

/** The active service after `service` in a probe's, to try once `service` has failed. */
function nextActive(probe: Probe, service: AccessService) {
  const after = probe.access.slice(probe.access.indexOf(service) + 1);
  return after.find((other) => other.profile === "active");
}

/**
 * Wait for the user to come back from an access service's tab, then ask for a token. A
 * return while the tab is still open is asked about quietly, and the wait goes on where
 * it fails.
 */
async function waitFor(
  check: Check,
  service: AccessService,
  opened: Window,
  failure: Failure | undefined,
): Promise<void> {
  check.run?.abort();
  const control = new AbortController();
  check.run = control;
  const { signal } = control;
  try {
    for (;;) {
      const { final } = await untilBack(opened, signal);
      if (signal.aborted) return;
      set(check, { kind: "prompt", service, stage: "checking", failure });
      const outcome = await attempt(check, service, signal);
      if (outcome === true) return;
      if (final)
        return set(check, {
          kind: "prompt",
          service: nextActive(check.probe, service) ?? service,
          stage: "ready",
          failure: outcome,
        });
      set(check, { kind: "prompt", service, stage: "waiting", failure });
    }
  } catch (error) {
    if (!isAbort(error)) set(check, { kind: "denied" });
  } finally {
    if (check.run === control) check.run = undefined;
  }
}

/**
 * Watch the check of a probe, told where it stands at once and whenever that changes.
 * The first to watch a probe begins its check; it goes on for the page, so a Body that
 * comes back to the resource finds it where it was. `address`: the resource it guards,
 * kept in step with it (`access.ts`).
 */
export function watchProbe(
  entry: ProbeEntry,
  {
    services,
    request,
    address,
  }: { services?: unknown; request?: CloverRequest; address?: string },
  listener: Listener,
): () => void {
  if (!asking) {
    asking = true;
    askAwaiting(awaitPicture);
  }
  let check = checks.get(entry.id);
  if (!check) {
    check = {
      probe: describeProbe(entry, services),
      request,
      state: { kind: "checking" },
      listeners: new Set(),
      addresses: new Set(),
    };
    checks.set(entry.id, check);
    void run(check);
  } else if (check.quiet) {
    // A picture's until now, and a Body's: asked in full, read with the Manifest's words.
    check.quiet = false;
    check.probe = describeProbe(entry, services);
    check.request = request ?? check.request;
    if (check.state.kind !== "granted") void run(check);
  }
  const watched = check;
  if (address && !watched.addresses.has(address)) {
    watched.addresses.add(address);
    setAccess(address, accessOf(watched.state));
  }
  watched.listeners.add(listener);
  listener(watched.state);
  return () => {
    watched.listeners.delete(listener);
  };
}

/**
 * The user pressed the prompt's button: its access service's page opens in a new tab,
 * now, as a browser opens one only in a press, and the probe is asked again as the user
 * comes back.
 */
export function confirm(probeId: string): void {
  const check = checks.get(probeId);
  const state = check?.state;
  if (!check || state?.kind !== "prompt") return;
  const { service, failure } = state;
  const opened = openAccess(service.id!);
  if (!opened) return set(check, { ...state, stage: "ready", blocked: true });
  set(check, { kind: "prompt", service, stage: "waiting", failure });
  void waitFor(check, service, opened, failure);
}

/**
 * Log out of an access service: its logout page opens in a new tab, where it has one, its
 * token is let go, and every probe it serves is asked again, its token service no longer
 * asked quietly, so the user is asked before any token is had again. A picture's is let
 * go, to be asked again only as a token is had.
 */
export function logOut(service: AccessService): void {
  if (service.logout) openLogout(service.logout);
  const tokenId = service.token.id;
  const session = sessions.get(tokenId);
  if (session?.timer) clearTimeout(session.timer);
  sessions.delete(tokenId);
  loggedOut.add(tokenId);
  for (const check of checks.values()) {
    const { state } = check;
    // Access granted with no token is none of the token's doing.
    if (state.kind === "granted" && !state.credentials) continue;
    if (!usesToken(check.probe, tokenId)) continue;
    if (check.quiet) set(check, { kind: "checking" });
    else void run(check);
  }
}

/** Test seam: forget every check and token. */
export function resetChecks(): void {
  for (const check of checks.values()) check.run?.abort();
  for (const session of sessions.values())
    if (session.timer) clearTimeout(session.timer);
  checks.clear();
  sessions.clear();
  loggedOut.clear();
}
