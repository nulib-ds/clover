/*
 * The navbar's way into the docs (Mat, 2026-12-13: "I want to rework this area up here as
 * an entry point to docs. I want to see Viewer Composing AI + MCP as three primary
 * items."), after its link home (`docs/components/SiteNav.tsx`). AI + MCP
 * (`/docs/agents`) joins them once it has been walked through in Claude and ChatGPT
 * (Mat, 2026-12-21: "I'm not ready. we need some end to end tests. lets hide ai/mcp
 * pages for now").
 */
export const SITE_NAV = [
  { href: "/docs/viewer", label: "Viewer" },
  { href: "/docs/composing", label: "Composing" },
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
