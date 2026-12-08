/**
 * Where a resource says that access to it is controlled, by IIIF Authorization Flow 2.0:
 * its probe services (`AuthProbeService2`). A probe is in the resource's own `service`, or
 * in its image service's: Presentation 3 writes an image service into a painting body's
 * `service` with a `service` of its own inside, and an `info.json` declares its probe in
 * its `service`, the one place the Image API requires it.
 *
 * Each probe is kept as the resource writes it, and merged where it is written twice
 * (Wellcome's bodies give it beside their image service and inside it). The gate reads it
 * whole (`describe.ts`), once there is one to show. This module is apart from the rest of
 * the flow because every Canvas reads its bodies with it: the rest loads with the first
 * resource that has a probe.
 *
 * @see https://iiif.io/api/auth/2.0/#probe-service
 */

import { asArray } from "../../lib/asArray";

/** A probe service as the resource writes it: its `id`, and whatever else it gives. */
export interface ProbeEntry {
  id: string;
  [key: string]: unknown;
}

type Json = Record<string, unknown>;

/** A service's `id`, by Presentation 3's name or JSON-LD's older one. */
export const serviceId = (service: Json): unknown =>
  service.id ?? service["@id"];

/** A service's `type`, by Presentation 3's name or JSON-LD's older one. */
export const serviceType = (service: Json): unknown =>
  service.type ?? service["@type"];

/**
 * The probe services in a `service` property, and in the services it holds (an image
 * service's own `service`), each once.
 */
export function probesOf(service: unknown): ProbeEntry[] {
  const found = new Map<string, ProbeEntry>();
  const read = (value: unknown, inner: boolean) => {
    for (const entry of asArray(value)) {
      if (!entry || typeof entry !== "object") continue;
      const described = entry as Json;
      const id = serviceId(described);
      if (serviceType(described) === "AuthProbeService2") {
        // The first written wins, filled out by any later one that says more.
        if (typeof id === "string")
          found.set(id, { ...described, ...found.get(id), id });
      } else if (!inner) read(described.service, true);
    }
  };
  read(service, false);
  return [...found.values()];
}
