/*
 * The navbar's way into the docs (Mat, 2026-12-13: "I want to rework this area up here as
 * an entry point to docs. I want to see Viewer Composing AI + MCP as three primary
 * items."), after its link home (`docs/components/SiteNav.tsx`). AI + MCP
 * (`/docs/agents`) was held back until Clover's MCP server had been tried in real
 * conversations, and is the third since its pages came back into view (Mat, 2026-12-24:
 * "the AI MCP page comes back into view. in menus and for search engines / agents").
 */
export const SITE_NAV = [
  { href: "/docs/viewer", label: "Viewer" },
  { href: "/docs/composing", label: "Composing" },
  { href: "/docs/agents", label: "AI + MCP" },
] as const;

/**
 * What a link is to the page shown, as `aria-current` says it: `page` on its own page,
 * `true` on a page under it (a template's under the Viewer, Helpers under Composing), else
 * nothing.
 */
export function currentOf(
  pathname: string,
  href: string,
): "page" | "true" | undefined {
  const path = pathname.replace(/(.)\/$/, "$1");
  if (path === href) return "page";
  if (path.startsWith(`${href}/`)) return "true";
  return undefined;
}
