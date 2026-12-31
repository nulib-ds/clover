import { saysWhose, siteOnly } from "docs/lib/compose/personal-sites";
import { rootAddress } from "docs/lib/resource-content";

/** The public ID of a Tag Manager web container; an unset ID leaves it off. */
export function tagManagerId(value?: string) {
  const id = value?.trim();
  if (!id) return undefined;
  if (!/^GTM-[A-Z0-9]+$/.test(id))
    throw new Error("NEXT_PUBLIC_GTM_ID must be a Tag Manager ID (GTM-…).");
  return id;
}

/** A web address without its query or fragment, which may name a reader's IIIF resource. */
const withoutQuery = (value: string) => {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return `${url.origin}${url.pathname}`;
  } catch {
    return "";
  }
};

/**
 * The page a visit came from. A person's own page links here for its annotations
 * (`docs/lib/compose/carried.ts`), so of one whose address says whose it is, its service
 * or its site alone is said.
 */
export function pageReferrer(value: string) {
  const address = withoutQuery(value);
  if (!address || !saysWhose(new URL(address))) return address;
  const site = siteOnly(new URL(address));
  return site ? `https://${site}/` : "";
}

/**
 * The homepage's explicit resource choices, separate from visits to the page. A person's
 * own annotations are shared by a link here (`docs/lib/compose/online.ts`), so an address
 * that says whose it is is never sent: at a service that gives people sites, and at a
 * person's own part of a site (`/~name/`), the site is counted alone, and annotations or
 * a layout that Clover wrote for someone, anywhere else, not at all.
 */
export function resourceOpen(content: string, siteUrl: string) {
  const address = rootAddress(content);
  if (!address) return undefined;
  const given = new URL(address);
  const site = siteOnly(given);
  if (!site) return undefined;
  const resource = saysWhose(given) ? new URL(`https://${site}/`) : given;
  resource.username = "";
  resource.password = "";
  resource.hash = "";
  const location = new URL(siteUrl);
  location.search = "";
  location.hash = "";
  // Escape only what would change the value as it is read back, so GA4 shows the
  // address as written (`?iiif-content=https://…?as=iiif`), as iiif.io's links give it.
  const value = resource.href.replace(/[%&+]/g, encodeURIComponent);
  return {
    // GA4 allows 1,000 characters for page_location, versus 100 for custom parameters.
    // Use this only on the resource event; the page-view URL stays free of queries.
    resource_location: `${location.href}?iiif-content=${value}`,
    // The address alone, a dimension to count each resource by (GA4 keeps 100 characters).
    resource_url: resource.href,
    resource_host: resource.hostname,
    resource_input: /^https?:/i.test(content) ? "url" : "content_state",
  };
}

export type CtaSection = "templates" | "components" | "why_clover" | "install";

/** Only the homepage's marked section links; hidden arrows are not part of the label. */
export function ctaClick(link: HTMLAnchorElement) {
  const section = link.dataset.ctaSection;
  if (
    !section ||
    !["templates", "components", "why_clover", "install"].includes(section)
  )
    return undefined;
  const destination = withoutQuery(link.href);
  if (!destination) return undefined;
  const label = link.cloneNode(true) as HTMLAnchorElement;
  label
    .querySelectorAll('[aria-hidden="true"]')
    .forEach((node) => node.remove());
  return {
    cta_section: section,
    cta_label: label.textContent?.replace(/\s+/g, " ").trim() ?? "",
    link_url: destination,
  };
}
