import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

import {
  type Failure,
  type ProbeState,
  confirm,
  logOut,
  watchProbe,
} from "../../core/auth/check";
import type { AccessService } from "../../core/auth/describe";
import type { ProbeEntry } from "../../core/auth/probes";
import { type CloverRequest, requestKey } from "../../core/request";
import { toPlainText } from "../../core/text";
import { type LanguageMapLike, localize } from "../../core/value";
import { languageProps } from "../../i18n/direction";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { ExternalGlyph } from "../../ui/glyphs/External";
import { LogOutGlyph } from "../../ui/glyphs/LogOut";
import { Markup } from "../../ui/Markup";
import { useUniqueId } from "../../ui/useUniqueId";
import { visuallyHidden } from "../../ui/visuallyHidden";
import type { LogOutControl } from "./Controls";

/** A resource the renderer found under a probe: its address, and the probes it names. */
export interface Guarded {
  address: string;
  probes: ProbeEntry[];
}

interface AccessGateProps {
  /** What the Body shows that waits for access, as the renderer found it. */
  guarded: Guarded[];
  /** The Manifest's `services`, where a probe's access service may be described once. */
  services?: unknown;
  request?: CloverRequest;
  /** Its words shown: not while a placeholder's still holds the Body back. */
  shown: boolean;
  /** The language to read the provider's words in; the defined language by default. */
  language?: string;
  /** Whether it shows anything: a prompt, or why access was not granted. */
  onShown: (shown: boolean) => void;
  /** Access granted, as focus was on the gate, which goes: focus to the view. */
  onGranted: () => void;
  /**
   * The access services that let the view show and can be logged out of, for the
   * controls' Log out (`Controls`): pressed, the gate asks again, focus on it.
   */
  onLogOuts: (logOuts: LogOutControl[]) => void;
}

type Prompt = Extract<ProbeState, { kind: "prompt" }>;

/** How far a prompt has come, so a group shows the probe furthest along. */
const STAGES: Record<Prompt["stage"], number> = {
  ready: 0,
  waiting: 1,
  checking: 2,
};

/** Words to say, in their language, once; `n` tells the same words said again apart. */
interface Said {
  text: string;
  lang?: string;
  n: number;
}

/**
 * What waits for access, in place of the view: IIIF Authorization Flow 2.0's prompt, one
 * for each access service, whatever number of the Body's images it guards, so one press
 * opens a book's every page (`core/auth/check.ts`). Each shows the service's heading and
 * note before anything opens, as the specification requires, in the provider's words and
 * languages, its lists kept; then its button, which opens the service's page in a new tab
 * and says so; and, once a try has failed, why, in the provider's words. A probe that
 * leaves nothing to try says why access was not granted.
 *
 * Nothing in it is timed (WCAG 2.2.1): a prompt waits for as long as the user takes, and
 * the check runs again as the user comes back to the page. Each step is said as it comes
 * (4.1.3), but a check that needs nothing of the user, which is silent. Granted while focus
 * was on it, focus goes to the view, which takes the prompt's place (2.4.3). Long words
 * scroll within the Body, the box taking focus to scroll by keyboard (1.4.10, 2.1.1).
 */
export default function AccessGate({
  guarded,
  services,
  request,
  shown,
  language,
  onShown,
  onGranted,
  onLogOuts,
}: AccessGateProps) {
  const { t, langOf } = useCloverTranslation();
  const id = useUniqueId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [states, setStates] = useState<ReadonlyMap<string, ProbeState>>(
    () => new Map(),
  );
  // Focus was on the gate as its state changed: put back where the change takes it away.
  const holding = useRef(false);

  // Each resource's first probe watched (the specification gives a resource one).
  const watched = guarded
    .map(({ address, probes }) => `${address}\n${probes[0]?.id ?? ""}`)
    .join("\n");
  const guardedRef = useRef(guarded);
  guardedRef.current = guarded;
  useEffect(() => {
    const stops = guardedRef.current.flatMap(({ address, probes }) => {
      const [entry] = probes;
      if (!entry) return [];
      const listener = (state: ProbeState) => {
        if (rootRef.current?.contains(document.activeElement))
          holding.current = true;
        setStates((last) =>
          last.get(entry.id) === state
            ? last
            : new Map(last).set(entry.id, state),
        );
      };
      return [watchProbe(entry, { services, request, address }, listener)];
    });
    return () => stops.forEach((stop) => stop());
    // By what the request says, as a page may write it anew at every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watched, services, requestKey(request)]);

  // A prompt for each access service, the probe furthest along standing for the rest.
  const prompts = new Map<string, { probeId: string; state: Prompt }>();
  const denials = new Map<string, Failure | undefined>();
  for (const [probeId, state] of states) {
    if (state.kind === "prompt") {
      const key = state.service.id ?? state.service.token.id;
      const other = prompts.get(key);
      if (!other || STAGES[state.stage] > STAGES[other.state.stage])
        prompts.set(key, { probeId, state });
    } else if (state.kind === "denied")
      denials.set(JSON.stringify(state.failure ?? null), state.failure);
  }
  const visible = shown && prompts.size + denials.size > 0;
  useEffect(() => onShown(visible), [visible, onShown]);

  /*
   * What can be logged out of: each access service that let a resource show, by a token,
   * where it has a logout service. Its press is the gate's, so the logout page opens in
   * the click itself, as a browser opens a tab only then.
   */
  const granting = new Map<string, AccessService>();
  for (const state of states.values())
    if (state.kind === "granted" && state.credentials && state.service?.logout)
      granting.set(state.service.token.id, state.service);
  const grantingKey = [...granting.keys()].join("\n");
  // Logged out from the controls: the gate takes focus as it asks again (WCAG 2.4.3).
  const loggedOut = useRef(false);
  const grantingRef = useRef(granting);
  grantingRef.current = granting;
  useEffect(() => {
    onLogOuts(
      [...grantingRef.current.values()].map((service) => ({
        label: service.logout?.label,
        onLogOut: () => {
          loggedOut.current = true;
          logOut(service);
        },
        glyph: <LogOutGlyph />,
      })),
    );
  }, [grantingKey, onLogOuts]);
  useEffect(() => () => onLogOuts([]), [onLogOuts]);

  // Where its state took away what had focus, focus to what takes its place.
  useLayoutEffect(() => {
    /*
     * Logged out, the control pressed gone with the view: once the gate asks again, focus
     * to it, where focus is still in the Canvas or nowhere.
     */
    if (loggedOut.current && visible) {
      loggedOut.current = false;
      const focused = document.activeElement;
      const canvas = rootRef.current?.closest(".clover-canvas");
      if (!focused || focused === document.body || canvas?.contains(focused))
        rootRef.current?.focus();
      return;
    }
    if (!holding.current) return;
    holding.current = false;
    const focused = document.activeElement;
    if (focused && focused !== document.body) return;
    if (visible) rootRef.current?.focus();
    else onGranted();
  });

  // Each step as it comes, in the words the user sees.
  const [said, setSaid] = useState<Said | null>(null);
  const previous = useRef<ReadonlyMap<string, ProbeState>>(new Map());
  useEffect(() => {
    const before = previous.current;
    previous.current = states;
    let next: Omit<Said, "n"> | null = null;
    const own = (key: string) => ({ text: t(key), lang: langOf(key) });
    const provider = (value?: LanguageMapLike) => {
      const { text, lang } = localize(value, language);
      return text ? { text: toPlainText(text), lang } : null;
    };
    for (const [probeId, state] of states) {
      const old = before.get(probeId);
      if (old === state) continue;
      if (state.kind === "granted") {
        if (old?.kind === "prompt") next = own("accessGranted");
      } else if (state.kind === "denied") {
        if (old?.kind !== "denied")
          next = provider(state.failure?.heading) ?? own("accessDenied");
      } else if (state.kind === "prompt") {
        const was = old?.kind === "prompt" ? old : undefined;
        if (state.blocked && !was?.blocked) next = own("accessBlocked");
        else if (state.stage === "checking" && was?.stage !== "checking")
          next = own("accessChecking");
        else if (state.failure && state.failure !== was?.failure)
          next = provider(state.failure.heading) ?? own("accessDenied");
        else if (!was)
          next =
            provider(state.service.heading) ??
            provider(state.service.label) ??
            own("accessRequired");
      }
    }
    if (next) {
      const found = next;
      setSaid((last) => ({ ...found, n: (last?.n ?? 0) + 1 }));
    }
    // What it says is in the language it is drawn in, read as each step comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states]);

  // Taller than the Body leaves it, the box scrolls, and takes focus to scroll by keyboard.
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !visible || typeof ResizeObserver === "undefined") {
      setOverflows(false);
      return;
    }
    const measure = () =>
      setOverflows(root.scrollHeight > root.clientHeight + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const child of root.children) observer.observe(child);
    measure();
    return () => observer.disconnect();
  }, [visible, states]);

  // One group, named by its titles: each of several a group of its own inside it.
  const count = prompts.size + denials.size;
  const titles = Array.from({ length: count }, (_, at) => `${id}-${at}-title`);
  return (
    <div
      ref={rootRef}
      className="clover-access"
      data-shown={visible || undefined}
      role={visible ? "group" : undefined}
      aria-labelledby={visible ? titles.join(" ") : undefined}
      tabIndex={visible ? (overflows ? 0 : -1) : undefined}
      // Its keys are its own: none moves the view it stands in for.
      onKeyDown={(event) => event.stopPropagation()}
    >
      {visible && (
        <div className="clover-access-box">
          {[...prompts.values()].map(({ probeId, state }, index) => (
            <AccessPrompt
              key={probeId}
              id={`${id}-${index}`}
              grouped={count > 1}
              probeId={probeId}
              state={state}
              language={language}
            />
          ))}
          {[...denials.values()].map((failure, index) => (
            <AccessDenied
              key={index}
              id={`${id}-${prompts.size + index}`}
              grouped={count > 1}
              failure={failure}
              language={language}
            />
          ))}
        </div>
      )}
      <p role="status" style={visuallyHidden}>
        {said && (
          <span key={said.n} {...languageProps(said.lang)}>
            {said.text}
          </span>
        )}
      </p>
    </div>
  );
}

/**
 * An access service's prompt: its heading (else its name), its name where neither the
 * heading nor the button says it (the institution the user meets, which the
 * specification requires the name to make clear), its note, why the last try failed,
 * and the button that opens its page, with what happens now under it.
 */
function AccessPrompt({
  id,
  grouped,
  probeId,
  state,
  language,
}: {
  id: string;
  /** One of several in the gate: a group of its own, named by its title. */
  grouped: boolean;
  probeId: string;
  state: Prompt;
  language?: string;
}) {
  const { t, langOf } = useCloverTranslation();
  const { service, stage, failure, blocked } = state;
  const own = (key: string) => ({ text: t(key), lang: langOf(key) });
  const heading = localize(service.heading, language);
  const label = localize(service.label, language);
  const confirmLabel = localize(service.confirmLabel, language);
  const title = heading.text ? heading : label.text ? label : null;
  const button = confirmLabel.text
    ? confirmLabel
    : label.text
      ? label
      : own("accessContinue");
  const named =
    Boolean(label.text) &&
    label.text !== title?.text &&
    label.text !== button.text;
  const hint =
    stage === "waiting"
      ? own("accessWaiting")
      : stage === "checking"
        ? own("accessChecking")
        : blocked
          ? own("accessBlocked")
          : own("accessNewTab");
  const failed = stage === "ready" && failure;
  const shownTitle = title ?? own("accessRequired");
  return (
    <div
      className="clover-access-prompt"
      role={grouped ? "group" : undefined}
      aria-labelledby={grouped ? `${id}-title` : undefined}
    >
      <p
        className="clover-access-title"
        id={`${id}-title`}
        {...languageProps(shownTitle.lang)}
      >
        {shownTitle.text}
      </p>
      {named && (
        <p className="clover-access-label" {...languageProps(label.lang)}>
          {label.text}
        </p>
      )}
      <Markup
        as="div"
        className="clover-access-note"
        markup={service.note}
        language={language}
        lists
      />
      {failed && (
        <AccessFailure
          id={`${id}-failure`}
          failure={failure}
          language={language}
        />
      )}
      <button
        type="button"
        className="clover-access-open"
        aria-describedby={failed ? `${id}-failure ${id}-hint` : `${id}-hint`}
        onClick={() => confirm(probeId)}
        {...languageProps(button.lang)}
      >
        {button.text}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          focusable="false"
          width="16"
          height="16"
          viewBox="0 0 512 512"
        >
          <ExternalGlyph />
        </svg>
      </button>
      <p
        className="clover-access-hint"
        id={`${id}-hint`}
        {...languageProps(hint.lang)}
      >
        {hint.text}
      </p>
    </div>
  );
}

/** Why a try failed, in the provider's words: its heading, then its note. */
function AccessFailure({
  id,
  failure,
  language,
}: {
  id: string;
  failure: Failure;
  language?: string;
}) {
  const { t, langOf } = useCloverTranslation();
  const heading = localize(failure.heading, language);
  return (
    <div className="clover-access-failure" id={id}>
      <p
        {...languageProps(heading.text ? heading.lang : langOf("accessDenied"))}
      >
        {heading.text || t("accessDenied")}
      </p>
      <Markup as="div" markup={failure.note} language={language} lists />
    </div>
  );
}

/** Nothing is left to try: why, in the provider's words, else Clover's. */
function AccessDenied({
  id,
  grouped,
  failure,
  language,
}: {
  id: string;
  grouped: boolean;
  failure?: Failure;
  language?: string;
}) {
  const { t, langOf } = useCloverTranslation();
  const heading = localize(failure?.heading, language);
  return (
    <div
      className="clover-access-prompt"
      data-denied=""
      role={grouped ? "group" : undefined}
      aria-labelledby={grouped ? `${id}-title` : undefined}
    >
      <p
        className="clover-access-title"
        id={`${id}-title`}
        {...languageProps(heading.text ? heading.lang : langOf("accessDenied"))}
      >
        {heading.text || t("accessDenied")}
      </p>
      <Markup
        as="div"
        className="clover-access-note"
        markup={failure?.note}
        language={language}
        lists
      />
    </div>
  );
}
