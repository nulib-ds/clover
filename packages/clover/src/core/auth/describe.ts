/**
 * A probe service read whole, by IIIF Authorization Flow 2.0: its access services, in the
 * order a client tries them (external, then kiosk, then active), each with its token
 * service, its logout service where it has one, and the words it gives to show.
 *
 * A service written as a reference, its `id` and `type` alone, is read from the
 * Manifest's `services`, where Presentation 3 describes a service once for every resource
 * that uses it: Wellcome describes one access service there for all 42 pages of a book,
 * and each page's probe refers to it.
 *
 * @see https://iiif.io/api/auth/2.0/#access-service
 * @see https://iiif.io/api/presentation/3.0/#services
 */

import { asArray } from "../../lib/asArray";
import { followable } from "../followable";
import type { LanguageMapLike } from "../value";
import { type ProbeEntry, serviceId, serviceType } from "./probes";

/** How the user and an access service meet, in the order a client tries them. */
export const PROFILES = ["external", "kiosk", "active"] as const;
export type AccessProfile = (typeof PROFILES)[number];

export interface TokenService {
  id: string;
  /** Words to show if the token service answers with an error that gives none. */
  errorHeading?: LanguageMapLike;
  errorNote?: LanguageMapLike;
}

export interface LogoutService {
  id: string;
  label?: LanguageMapLike;
}

export interface AccessService {
  /** Its page, opened in a new tab; none for `external`, which has no page. */
  id?: string;
  profile: AccessProfile;
  /** Its name, which says to whom the user authenticates. */
  label?: LanguageMapLike;
  /** Words that must be shown before its page opens, where it gives them. */
  heading?: LanguageMapLike;
  note?: LanguageMapLike;
  /** The words on the button that opens its page. */
  confirmLabel?: LanguageMapLike;
  token: TokenService;
  logout?: LogoutService;
}

export interface Probe {
  id: string;
  /** In the order a client tries them: external, kiosk, then active. */
  access: AccessService[];
  /** Words to show if the probe says access would not be granted and gives none. */
  errorHeading?: LanguageMapLike;
  errorNote?: LanguageMapLike;
}

type Json = Record<string, unknown>;

/** A language map as written, or nothing where the value is not one. */
function words(value: unknown): LanguageMapLike {
  return typeof value === "string" || (value && typeof value === "object")
    ? (value as LanguageMapLike)
    : undefined;
}

/** The Manifest's `services`, by their ids. */
function definitionsOf(services: unknown): Map<string, Json> {
  const defined = new Map<string, Json>();
  for (const entry of asArray(services)) {
    if (!entry || typeof entry !== "object") continue;
    const id = serviceId(entry as Json);
    if (typeof id === "string") defined.set(id, entry as Json);
  }
  return defined;
}

/** A service as written, filled out from its description in `services` where it has one. */
function resolve(entry: unknown, defined: Map<string, Json>): Json | null {
  if (!entry || typeof entry !== "object") return null;
  const id = serviceId(entry as Json);
  const definition = typeof id === "string" ? defined.get(id) : undefined;
  return definition ? { ...definition, ...(entry as Json) } : (entry as Json);
}

/**
 * An access service and the services it holds, or nothing where it cannot be used. Each
 * page Clover opens for it, its own, its token service's and its logout service's, is by
 * an address Clover follows (`followable`): one by any other scheme, a script's above
 * all, would run in this page's origin in the tab or frame it opens, and is left out as
 * a service Clover cannot use.
 */
function accessService(
  service: Json,
  defined: Map<string, Json>,
): AccessService | null {
  const profile = service.profile as AccessProfile;
  if (!PROFILES.includes(profile)) return null;
  const id = serviceId(service);
  // An external service has no page: its `id`, if any, is ignored.
  if (profile !== "external" && !followable(id)) return null;
  let token: TokenService | undefined;
  let logout: LogoutService | undefined;
  for (const entry of asArray(service.service)) {
    const inner = resolve(entry, defined);
    const innerId = inner ? followable(serviceId(inner)) : undefined;
    if (!inner || !innerId) continue;
    const type = serviceType(inner);
    if (type === "AuthAccessTokenService2" && !token)
      token = {
        id: innerId,
        errorHeading: words(inner.errorHeading),
        errorNote: words(inner.errorNote),
      };
    else if (type === "AuthLogoutService2" && !logout)
      logout = { id: innerId, label: words(inner.label) };
  }
  // Every access service has one token service: without it, no token can be had.
  if (!token) return null;
  return {
    id: profile === "external" ? undefined : (id as string),
    profile,
    label: words(service.label),
    heading: words(service.heading),
    note: words(service.note),
    confirmLabel: words(service.confirmLabel),
    token,
    logout,
  };
}

/**
 * A probe and its access services, those it refers to read from the Manifest's
 * `services`. An access service that cannot be used (a profile this version of the
 * specification does not define, no token service) is left out.
 */
export function describeProbe(entry: ProbeEntry, services?: unknown): Probe {
  const defined = definitionsOf(services);
  const probe = resolve(entry, defined) ?? entry;
  const access: AccessService[] = [];
  for (const candidate of asArray(probe.service)) {
    const service = resolve(candidate, defined);
    if (!service || serviceType(service) !== "AuthAccessService2") continue;
    const described = accessService(service, defined);
    if (described) access.push(described);
  }
  access.sort(
    (a, b) => PROFILES.indexOf(a.profile) - PROFILES.indexOf(b.profile),
  );
  return {
    id: entry.id,
    access,
    errorHeading: words(probe.errorHeading),
    errorNote: words(probe.errorNote),
  };
}
