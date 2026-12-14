/*
 * The navbar's way into the docs (Mat, 2026-12-13: "I want to rework this area up here as
 * an entry point to docs. I want to see Viewer Composing AI + MCP as three primary
 * items."), after its link home (`docs/components/SiteNav.tsx`). AI + MCP
 * (`/docs/agents`) joins them with Mat's docs update, once he has tried Clover's MCP
 * server at its address (Mat, 2026-12-14: "remove ai + mcp from menus and search index
 * until the end. that should be the final PR. keep all of other docs changes.", then
 * "still keep ai + mcp out of the menus. I will handle a docs update after testing the
 * server.").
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
