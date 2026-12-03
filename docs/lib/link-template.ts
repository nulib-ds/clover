import type { TemplateKey } from "docs/components/Playground/playground-config";
import { resourceType, rootAddress, rootType } from "./resource-content";

/**
 * The template a publisher's resources open in on the homepage, where the link names none
 * (`t`): a link to one of GlamScribe's Manifests, books of transcribed pages, opens in
 * Document (Mat, 2026-12-03: "if a Manifest resource is the `iiif-content` and comes from
 * glamscribe and the `t` query param is not set, the default viewer should instead be
 * Document"). A publisher is its resources' host, its subdomains with it.
 */
export const PUBLISHER_TEMPLATES: {
  host: string;
  type: "Manifest" | "Collection";
  template: TemplateKey;
}[] = [{ host: "glamscribe.com", type: "Manifest", template: "document" }];

/** The publisher whose resource a link opens (its root's host), where it has a rule. */
export function publisherRule(content: string) {
  const address = rootAddress(content);
  if (!address) return undefined;
  const { hostname } = new URL(address);
  return PUBLISHER_TEMPLATES.find(
    (rule) => hostname === rule.host || hostname.endsWith(`.${rule.host}`),
  );
}

/** A resource's type, read from it: one request, which the Viewer makes too. */
const readType = (address: string) =>
  fetch(address)
    .then((response) => (response.ok ? response.json() : undefined))
    .then(resourceType)
    .catch(() => undefined);

/**
 * The template a link that names none opens in: its publisher's, where what it opens is
 * of the rule's type, else none (Default). The type is the one a content state declares,
 * else the resource's own, read from it (`read`).
 */
export async function publisherTemplate(
  content: string,
  read: (address: string) => Promise<string | undefined> = readType,
): Promise<TemplateKey | undefined> {
  const rule = publisherRule(content);
  if (!rule) return undefined;
  const type = rootType(content) ?? (await read(rootAddress(content)!));
  return type === rule.type ? rule.template : undefined;
}
